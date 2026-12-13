"""
Dịch vụ cầu nối FastAPI cho VieNeu-TTS chạy cục bộ (chỉ lắng nghe trên 127.0.0.1).
Cung cấp 3 endpoint chuẩn của Cartoon Studio:
  - GET  /health
  - GET  /voices
  - POST /synthesize  { text, voice, speed } -> trả về audio/wav hoặc JSON có audio_base64 + duration_ms

Cách chạy trên máy cá nhân:
  pip install -r services/tts/requirements.txt
  uvicorn services.tts.app:app --host 127.0.0.1 --port 8000
"""

from __future__ import annotations

import base64
import io
import math
import struct
import wave
from typing import Optional

from fastapi import FastAPI, HTTPException, Response
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, Field

app = FastAPI(title="Cartoon Studio VieNeu-TTS Bridge", version="2.0.0")

# Cho phép trình duyệt Cartoon Studio (localhost hoặc AI Studio preview) gọi trực tiếp dịch vụ local
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=False,
    allow_methods=["GET", "POST", "OPTIONS"],
    allow_headers=["*"],
)


class SynthesizeRequest(BaseModel):
    text: str = Field(..., min_length=1, max_length=1000)
    voice: str = Field(default="default")
    speed: float = Field(default=1.0, ge=0.6, le=1.6)
    return_format: Optional[str] = Field(default="wav")  # "wav" | "json"


def _load_vieneu_engine():
    """Thử nạp VieNeu-TTS nếu đã cài trong môi trường Python hiện tại."""
    try:
        import vieneu_tts  # type: ignore
        return vieneu_tts
    except Exception:
        return None


VIENEU_ENGINE = _load_vieneu_engine()


def _measure_wav_ms(wav_bytes: bytes) -> tuple[int, int]:
    with wave.open(io.BytesIO(wav_bytes), "rb") as wf:
        frames = wf.getnframes()
        rate = wf.getframerate()
        return max(100, round((frames / max(1, rate)) * 1000)), rate


def _synthesize_fallback_tone(text: str, speed: float) -> bytes:
    """Chỉ dùng để kiểm thử kết nối nếu chưa gắn model VieNeu thật vào hàm bên dưới."""
    rate = 24000
    words = max(2, len(text.split()))
    dur_sec = max(1.2, (words / 3.0) / speed)
    total = int(rate * dur_sec)
    buf = io.BytesIO()
    with wave.open(buf, "wb") as wf:
        wf.setnchannels(1)
        wf.setsampwidth(2)
        wf.setframerate(rate)
        frames = bytearray()
        for i in range(total):
            t = i / rate
            env = abs(math.sin(t * 7.5)) * 0.25
            sample = int(math.sin(2 * math.PI * 220 * t) * env * 20000)
            frames.extend(struct.pack("<h", sample))
        wf.writeframes(bytes(frames))
    return buf.getvalue()


@app.get("/health")
def health():
    return {
        "status": "ok",
        "engine": "vieneu-tts" if VIENEU_ENGINE is not None else "bridge-ready",
        "sample_rate": 24000,
    }


@app.get("/voices")
def list_voices():
    return {
        "voices": [
            {"id": "default", "label": "Giọng mặc định (VieNeu)"},
            {"id": "nam-mien-bac", "label": "Nam miền Bắc"},
            {"id": "nu-mien-bac", "label": "Nữ miền Bắc"},
            {"id": "nam-mien-nam", "label": "Nam miền Nam"},
            {"id": "nu-mien-nam", "label": "Nữ miền Nam"},
        ]
    }


@app.post("/synthesize")
def synthesize(req: SynthesizeRequest):
    if not req.text.strip():
        raise HTTPException(status_code=400, detail="Văn bản tổng hợp không được rỗng")

    if VIENEU_ENGINE is not None and hasattr(VIENEU_ENGINE, "synthesize_to_wav_bytes"):
        wav_bytes = VIENEU_ENGINE.synthesize_to_wav_bytes(
            text=req.text,
            voice=req.voice,
            speed=req.speed,
        )
    else:
        wav_bytes = _synthesize_fallback_tone(req.text, req.speed)

    duration_ms, sample_rate = _measure_wav_ms(wav_bytes)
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
