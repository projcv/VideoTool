"""
Dịch vụ cầu nối FastAPI cho VieNeu-TTS chạy cục bộ (mặc định http://127.0.0.1:8000).
Cung cấp 3 endpoint chuẩn của Cartoon Studio (RenderVidTool):
  - GET  /health
  - GET  /voices
  - POST /synthesize  { text, voice, speed, return_format } -> audio/wav hoặc JSON

Cấu hình qua biến môi trường:
  - VIENEU_MODE: v3turbo | v3nano (mặc định v3turbo)
  - VIENEU_BACKEND: auto | ...
  - VIENEU_DEVICE: auto | cuda | cpu
  - VIENEU_MAX_QUEUE: số yêu cầu chờ tối đa trước khi trả 429 (mặc định 6)
  - VIENEU_QUEUE_TIMEOUT_SEC: thời gian chờ hàng đợi tối đa (mặc định 90)

Cách chạy độc lập bằng venv nội bộ của dự án:
  services/tts/.venv/Scripts/python.exe -m uvicorn services.tts.app:app --host 127.0.0.1 --port 8000
"""

from __future__ import annotations

import base64
import hmac
import io
import logging
import os
import sys
import threading
import time
import wave
from contextlib import asynccontextmanager
from pathlib import Path
from typing import Any, Optional

import numpy as np
from fastapi import Depends, FastAPI, HTTPException, Request, Response
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, Field

log = logging.getLogger("rendervid.vieneu_bridge")
logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s %(levelname)s %(name)s: %(message)s",
)

TTS_SERVICE_DIR = Path(__file__).resolve().parent
LEGACY_VOICE_HINTS: dict[str, tuple[str, ...]] = {
    "nam-mien-bac": ("Thiện Minh", "Hải Đăng", "Quang Sơn"),
    "nu-mien-bac": ("Mai Anh", "Ngọc Huyền", "Trúc Ly"),
    "nam-mien-nam": ("Quang Sơn", "Thiện Minh", "Hải Đăng"),
    "nu-mien-nam": ("Thùy Dung", "Ngọc Trân", "Mai Anh"),
}


class TtsQueueFullError(RuntimeError):
    pass


class TtsQueueTimeoutError(RuntimeError):
    pass


def _read_positive_int(env_key: str, default_val: int, min_val: int, max_val: int) -> int:
    try:
        parsed = int(os.environ.get(env_key, str(default_val)))
        return max(min_val, min(max_val, parsed))
    except ValueError:
        return default_val


class SynthesizeRequest(BaseModel):
    text: str = Field(..., min_length=1, max_length=5000)
    voice: str = Field(default="default")
    speed: float = Field(default=1.0, ge=0.6, le=1.6)
    return_format: Optional[str] = Field(default="wav")  # "wav" | "json"


class _VieNeuBridge:
    def __init__(self) -> None:
        self.tts: Any = None
        self.backend: str = "uninitialized"
        self.mode: str = os.environ.get("VIENEU_MODE", "v3turbo")
        self.sample_rate: int = 48000
        self.error: Optional[str] = None
        self.max_queue: int = _read_positive_int("VIENEU_MAX_QUEUE", 6, 1, 32)
        self.queue_timeout_sec: int = _read_positive_int("VIENEU_QUEUE_TIMEOUT_SEC", 90, 5, 300)
        self._infer_lock = threading.Lock()
        self._load_lock = threading.Lock()
        self._queue_counter_lock = threading.Lock()
        self._pending_requests: int = 0

    @property
    def pending_requests(self) -> int:
        with self._queue_counter_lock:
            return self._pending_requests

    def ensure_loaded(self) -> Any:
        if self.tts is not None:
            return self.tts
        with self._load_lock:
            if self.tts is not None:
                return self.tts
            if str(TTS_SERVICE_DIR) not in sys.path:
                sys.path.insert(0, str(TTS_SERVICE_DIR))

            try:
                from vieneu import Vieneu

                backend = os.environ.get("VIENEU_BACKEND", "auto")
                device = os.environ.get("VIENEU_DEVICE", "auto")
                log.info("Đang nạp VieNeu-TTS (mode=%s, backend=%s, device=%s)...", self.mode, backend, device)
                kwargs: dict[str, Any] = {}
                if self.mode in ("v3turbo", "v3nano"):
                    kwargs["backend"] = backend
                    kwargs["device"] = device
                self.tts = Vieneu(mode=self.mode, **kwargs)
                self.backend = getattr(self.tts, "backend", self.mode)
                self.sample_rate = int(getattr(self.tts, "sample_rate", 48000))
                self.error = None
                log.info(
                    "VieNeu-TTS sẵn sàng: backend=%s, sample_rate=%d, voices=%d",
                    self.backend,
                    self.sample_rate,
                    len(getattr(self.tts, "_preset_voices", {})),
                )
                return self.tts
            except Exception as exc:
                self.error = str(exc)
                log.exception("Không thể nạp VieNeu-TTS")
                raise

    def resolve_voice(self, requested: str) -> Optional[str]:
        tts = self.ensure_loaded()
        presets: dict[str, Any] = getattr(tts, "_preset_voices", {}) or {}
        if not presets:
            return None

        cleaned = (requested or "").strip()
        if not cleaned or cleaned == "default":
            default_v = getattr(tts, "_default_voice", None)
            if default_v and default_v in presets:
                return default_v
            return next(iter(presets))

        if cleaned in presets:
            return cleaned

        resolver = getattr(tts, "resolve_voice_name", None)
        if callable(resolver):
            resolved = resolver(cleaned)
            if resolved:
                return resolved

        for candidate in LEGACY_VOICE_HINTS.get(cleaned, ()):
            if candidate in presets:
                return candidate

        lowered = cleaned.lower()
        for name in presets:
            if name.lower() == lowered:
                return name

        return getattr(tts, "_default_voice", None) or next(iter(presets))

    def list_voices(self) -> list[dict[str, Any]]:
        tts = self.ensure_loaded()
        presets: dict[str, Any] = getattr(tts, "_preset_voices", {}) or {}
        default_v = getattr(tts, "_default_voice", None) or (next(iter(presets)) if presets else "")
        region_order = {"Bắc": 0, "Nam": 1, "Trung": 2}

        def _sort_key(item: tuple[str, Any]) -> tuple[int, int, int, str]:
            name, meta = item
            if not isinstance(meta, dict):
                return (1, 3, 9999, name)
            featured = meta.get("featured")
            is_featured = 0 if featured is not None else 1
            region_rank = region_order.get(str(meta.get("region") or "").strip(), 3)
            try:
                feat_rank = int(featured) if featured is not None else 9999
            except (TypeError, ValueError):
                feat_rank = 9999
            return (is_featured, region_rank, feat_rank, name)

        items: list[dict[str, Any]] = [
            {
                "id": "default",
                "name": "default",
                "label": f"Mặc định ({default_v})" if default_v else "Giọng mặc định",
            }
        ]
        for name, meta in sorted(presets.items(), key=_sort_key):
            if isinstance(meta, dict):
                desc = meta.get("description", "")
                gender = meta.get("gender")
                region = meta.get("region")
                featured = meta.get("featured")
            else:
                desc, gender, region, featured = "", None, None, None
            prefix = "⭐ " if featured is not None else ""
            label = f"{prefix}{name} — {desc}" if desc else f"{prefix}{name}"
            entry: dict[str, Any] = {"id": name, "name": name, "label": label}
            if gender in ("male", "female"):
                entry["gender"] = gender
            if region:
                entry["region"] = str(region)
            if featured is not None:
                entry["featured"] = featured
            items.append(entry)
        return items

    def synthesize_wav_bytes(self, text: str, voice: str, speed: float) -> tuple[bytes, int, int]:
        with self._queue_counter_lock:
            if self._pending_requests >= self.max_queue:
                raise TtsQueueFullError(
                    f"Hàng đợi VieNeu-TTS đã đầy ({self._pending_requests}/{self.max_queue})."
                )
            self._pending_requests += 1

        wait_started = time.monotonic()
        acquired = False
        try:
            tts = self.ensure_loaded()
            resolved_voice = self.resolve_voice(voice)
            acquired = self._infer_lock.acquire(timeout=float(self.queue_timeout_sec))
            if not acquired:
                raise TtsQueueTimeoutError("Quá thời gian chờ hàng đợi tổng hợp giọng nói.")
            queue_wait_ms = round((time.monotonic() - wait_started) * 1000)

            infer_started = time.monotonic()
            wav = tts.infer(text, voice=resolved_voice)
            infer_ms = round((time.monotonic() - infer_started) * 1000)
        finally:
            if acquired:
                self._infer_lock.release()
            with self._queue_counter_lock:
                self._pending_requests = max(0, self._pending_requests - 1)

        audio = np.asarray(wav, dtype=np.float32).reshape(-1)
        if audio.size == 0:
            raise RuntimeError("VieNeu-TTS trả về audio rỗng.")

        if abs(speed - 1.0) > 0.02:
            try:
                import librosa

                audio = librosa.effects.time_stretch(audio, rate=float(speed))
            except Exception as exc:
                log.warning("Bỏ qua điều chỉnh tốc độ (speed=%.2f): %s", speed, exc)

        pcm16 = (np.clip(audio, -1.0, 1.0) * 32767.0).astype("<i2")
        buf = io.BytesIO()
        with wave.open(buf, "wb") as wf:
            wf.setnchannels(1)
            wf.setsampwidth(2)
            wf.setframerate(self.sample_rate)
            wf.writeframes(pcm16.tobytes())

        wav_bytes = buf.getvalue()
        duration_ms = max(100, round((len(pcm16) / max(1, self.sample_rate)) * 1000))
        log.info(
            "Tổng hợp hoàn tất: chars=%d duration_ms=%d queue_wait_ms=%d infer_ms=%d",
            len(text),
            duration_ms,
            queue_wait_ms,
            infer_ms,
        )
        return wav_bytes, duration_ms, self.sample_rate


BRIDGE = _VieNeuBridge()


@asynccontextmanager
async def _lifespan(_app: FastAPI):
    # Nạp model trong luồng nền để cổng 8000 mở ngay lập tức (<1s)
    threading.Thread(target=BRIDGE.ensure_loaded, daemon=True, name="vieneu-loader").start()
    yield


app = FastAPI(
    title="Cartoon Studio VieNeu-TTS Bridge",
    version="3.1.0",
    lifespan=_lifespan,
)

VIENEU_API_TOKEN = os.environ.get("VIENEU_API_TOKEN", "").strip()


def _verify_local_token(request: Request) -> None:
    if not VIENEU_API_TOKEN:
        return
    token = (request.headers.get("x-local-token") or "").strip()
    if not token:
        auth = (request.headers.get("authorization") or "").strip()
        if auth.lower().startswith("bearer "):
            token = auth[7:].strip()
    if not token or not hmac.compare_digest(token, VIENEU_API_TOKEN):
        raise HTTPException(status_code=401, detail="Thiếu hoặc sai token truy cập dịch vụ TTS cục bộ.")


# Khi chạy cùng Cartoon Studio có VIENEU_API_TOKEN, khóa CORS về loopback; khi chạy độc lập thủ công giữ tương thích cũ
_cors_origins = (
    ["http://127.0.0.1:3000", "http://localhost:3000"]
    if VIENEU_API_TOKEN
    else ["*"]
)
app.add_middleware(
    CORSMiddleware,
    allow_origins=_cors_origins,
    allow_credentials=False,
    allow_methods=["GET", "POST", "OPTIONS"],
    allow_headers=["Content-Type", "Authorization", "X-Local-Token"],
)


@app.get("/health", dependencies=[Depends(_verify_local_token)])
def health():
    if BRIDGE.tts is None:
        return {
            "status": "loading" if BRIDGE.error is None else "error",
            "engine": "vieneu-tts",
            "mode": BRIDGE.mode,
            "sample_rate": BRIDGE.sample_rate,
            "queue_depth": BRIDGE.pending_requests,
            "max_queue": BRIDGE.max_queue,
            "error": BRIDGE.error,
        }
    return {
        "status": "ok",
        "engine": "vieneu-tts",
        "mode": BRIDGE.mode,
        "backend": BRIDGE.backend,
        "sample_rate": BRIDGE.sample_rate,
        "queue_depth": BRIDGE.pending_requests,
        "max_queue": BRIDGE.max_queue,
    }


@app.get("/voices", dependencies=[Depends(_verify_local_token)])
def list_voices():
    try:
        return {"voices": BRIDGE.list_voices()}
    except Exception as exc:
        raise HTTPException(status_code=503, detail=f"VieNeu-TTS chưa sẵn sàng: {exc}") from exc


@app.post("/synthesize", dependencies=[Depends(_verify_local_token)])
def synthesize(req: SynthesizeRequest):
    text = req.text.strip()
    if not text:
        raise HTTPException(status_code=400, detail="Văn bản tổng hợp không được rỗng")

    try:
        wav_bytes, duration_ms, sample_rate = BRIDGE.synthesize_wav_bytes(
            text=text,
            voice=req.voice,
            speed=req.speed,
        )
    except TtsQueueFullError as exc:
        raise HTTPException(status_code=429, detail=str(exc)) from exc
    except TtsQueueTimeoutError as exc:
        raise HTTPException(status_code=504, detail=str(exc)) from exc
    except Exception as exc:
        log.exception("Lỗi tổng hợp giọng nói VieNeu-TTS")
        raise HTTPException(status_code=500, detail=f"Lỗi VieNeu-TTS: {exc}") from exc

    if req.return_format == "json":
        return {
            "duration_ms": duration_ms,
            "sample_rate": sample_rate,
            "audio_base64": base64.b64encode(wav_bytes).decode("ascii"),
        }

    return Response(
        content=wav_bytes,
        media_type="audio/wav",
        headers={
            "X-Duration-Ms": str(duration_ms),
            "X-Sample-Rate": str(sample_rate),
        },
    )
