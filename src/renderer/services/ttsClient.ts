import type { AudioLineMeta, Project } from '../../shared/schemas';
import { makeLineKey } from '../../shared/timeline';
import { normalizeVietnameseForTts } from '../../shared/viNormalizer';
import { studioApi } from './apiClient';

export interface TtsVoiceOption {
  id: string;
  label: string;
  source: 'vieneu-local' | 'gemini-tts';
}

export interface LocalTtsHealth {
  reachable: boolean;
  engine?: string;
  sampleRate?: number;
  error?: string;
}

export const GEMINI_FALLBACK_VOICES: TtsVoiceOption[] = [
  { id: 'Kore', label: 'Kore — Giọng nữ rõ ràng (Gemini)', source: 'gemini-tts' },
  { id: 'Puck', label: 'Puck — Giọng nam năng động (Gemini)', source: 'gemini-tts' },
  { id: 'Charon', label: 'Charon — Giọng nam trầm ấm (Gemini)', source: 'gemini-tts' },
  { id: 'Fenrir', label: 'Fenrir — Giọng nam kể chuyện (Gemini)', source: 'gemini-tts' },
  { id: 'Zephyr', label: 'Zephyr — Giọng nữ nhẹ nhàng (Gemini)', source: 'gemini-tts' },
];

function cleanBaseUrl(raw: string): string {
  return raw.trim().replace(/\/+$/, '');
}

function arrayBufferToBase64(buffer: ArrayBuffer): string {
  const bytes = new Uint8Array(buffer);
  let binary = '';
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
  }
  return btoa(binary);
}

/** Kiểm tra kết nối trực tiếp từ trình duyệt tới dịch vụ VieNeu-TTS FastAPI local */
export async function checkLocalTtsHealth(baseUrl: string): Promise<LocalTtsHealth> {
  const url = cleanBaseUrl(baseUrl);
  if (!url) {
    return { reachable: false, error: 'Chưa nhập địa chỉ VieNeu-TTS local.' };
  }
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 3500);
  try {
    const res = await fetch(`${url}/health`, { signal: controller.signal });
    if (!res.ok) {
      return { reachable: false, error: `HTTP ${res.status} từ /health` };
    }
    const data = (await res.json().catch(() => ({}))) as { engine?: string; sample_rate?: number };
    return {
      reachable: true,
      engine: data.engine ?? 'vieneu-tts',
      sampleRate: data.sample_rate ?? 24000,
    };
  } catch (err) {
    return {
      reachable: false,
      error:
        err instanceof DOMException && err.name === 'AbortError'
          ? 'Hết thời gian kết nối (3.5s) — kiểm tra dịch vụ local đã chạy chưa.'
          : 'Không kết nối được tới máy chủ VieNeu-TTS local (kiểm tra CORS hoặc cổng).',
    };
  } finally {
    clearTimeout(timer);
  }
}

/** Tải danh sách giọng đọc từ VieNeu-TTS local */
export async function fetchLocalTtsVoices(baseUrl: string): Promise<TtsVoiceOption[]> {
  const url = cleanBaseUrl(baseUrl);
  if (!url) return [];
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 3500);
  try {
    const res = await fetch(`${url}/voices`, { signal: controller.signal });
    if (!res.ok) return [];
    const data = (await res.json()) as { voices?: Array<string | { id?: string; name?: string; label?: string }> };
    const list = Array.isArray(data.voices) ? data.voices : Array.isArray(data) ? (data as unknown[]) : [];
    return list.map((item) => {
      if (typeof item === 'string') {
        return { id: item, label: `${item} (VieNeu local)`, source: 'vieneu-local' as const };
      }
      const obj = item as { id?: string; name?: string; label?: string };
      const id = obj.id ?? obj.name ?? 'default';
      return { id, label: `${obj.label ?? obj.name ?? id} (VieNeu local)`, source: 'vieneu-local' as const };
    });
  } catch {
    return [];
  } finally {
    clearTimeout(timer);
  }
}

/** Gọi trực tiếp endpoint POST /synthesize của VieNeu-TTS FastAPI (hỗ trợ cả trả về WAV binary hoặc JSON base64) */
async function callLocalVieNeuSynthesize(
  baseUrl: string,
  params: { text: string; voice: string; speed: number },
  signal?: AbortSignal,
): Promise<string> {
  const url = `${cleanBaseUrl(baseUrl)}/synthesize`;
  const res = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      text: params.text,
      voice: params.voice,
      speed: params.speed,
    }),
    signal,
  });

  if (!res.ok) {
    const errText = await res.text().catch(() => '');
    throw new Error(`VieNeu-TTS trả về lỗi HTTP ${res.status}: ${errText.slice(0, 160)}`);
  }

  const contentType = res.headers.get('content-type') ?? '';
  if (contentType.includes('application/json')) {
    const json = (await res.json()) as { audio_base64?: string; wav_base64?: string; audio?: string };
    const b64 = json.audio_base64 ?? json.wav_base64 ?? json.audio;
    if (!b64) {
      throw new Error('VieNeu-TTS trả về JSON nhưng thiếu trường audio_base64.');
    }
    return b64;
  }

  const buf = await res.arrayBuffer();
  if (buf.byteLength < 44) {
    throw new Error('VieNeu-TTS trả về dữ liệu WAV không hợp lệ (< 44 byte).');
  }
  return arrayBufferToBase64(buf);
}

/** Tổng hợp một câu thoại: ưu tiên cache -> VieNeu-TTS local (thử lại 1 lần) -> dự phòng Gemini TTS */
export async function synthesizeSingleLine(params: {
  project: Project;
  shotId: string;
  lineIndex: number;
  text: string;
  emotion: string;
  voiceOverride?: string;
  signal?: AbortSignal;
}): Promise<{ meta: AudioLineMeta; cacheHit: boolean; usedFallback: boolean }> {
  const { project, shotId, lineIndex, text, emotion, signal } = params;
  const settings = project.settings;
  const voice = params.voiceOverride || settings.ttsVoice || 'default';
  const speed = settings.ttsSpeed || 1.0;
  const normalizedText = normalizeVietnameseForTts(text);

  // 1. Thử VieNeu-TTS local nếu người dùng bật ưu tiên local
  if (settings.ttsPreferLocal && settings.ttsBaseUrl.trim()) {
    const cacheCheck = await studioApi.checkTtsCache(project.id, {
      text,
      voice,
      speed,
      provider: 'vieneu-local',
    });
    if (cacheCheck.hit && cacheCheck.meta) {
      return { meta: cacheCheck.meta, cacheHit: true, usedFallback: false };
    }

    let localErr: Error | null = null;
    for (let attempt = 0; attempt < 2; attempt += 1) {
      if (signal?.aborted) throw new Error('Đã hủy tổng hợp giọng đọc.');
      try {
        const wavBase64 = await callLocalVieNeuSynthesize(
          settings.ttsBaseUrl,
          { text: normalizedText, voice, speed },
          signal,
        );
        const saved = await studioApi.saveLocalTtsWav(
          project.id,
          { shotId, lineIndex, text, voice, speed, wavBase64 },
          signal,
        );
        return { meta: saved.meta, cacheHit: false, usedFallback: false };
      } catch (err) {
        localErr = err instanceof Error ? err : new Error(String(err));
      }
    }

    if (!settings.ttsFallbackGemini) {
      throw new Error(
        `Lỗi VieNeu-TTS local tại ${shotId} (câu ${lineIndex + 1}): ${localErr?.message ?? 'Không thể kết nối'}`,
      );
    }
  }

  // 2. Dự phòng tự động sang Gemini TTS server-side (gemini-3.8-flash-lite-tts)
  const geminiVoice = GEMINI_FALLBACK_VOICES.some((v) => v.id === voice)
    ? voice
    : lineIndex % 2 === 0
      ? 'Puck'
      : 'Kore';

  const result = await studioApi.synthesizeGeminiTts(
    project.id,
    {
      shotId,
      lineIndex,
      text,
      voice: geminiVoice,
      speed,
      emotion,
    },
    signal,
  );
  return { meta: result.meta, cacheHit: result.cacheHit, usedFallback: true };
}

/** Tổng hợp toàn bộ các câu thoại trong kịch bản với báo tiến độ, hủy ngang và thống kê cache */
export async function synthesizeWholeScript(params: {
  project: Project;
  onProgress: (info: {
    done: number;
    total: number;
    currentLabel: string;
    cacheHits: number;
    fallbackCount: number;
    audioMap: Record<string, AudioLineMeta>;
  }) => void;
  signal?: AbortSignal;
}): Promise<{
  audioMap: Record<string, AudioLineMeta>;
  cacheHits: number;
  fallbackCount: number;
}> {
  const { project, onProgress, signal } = params;
  const tasks: Array<{ shotId: string; lineIndex: number; text: string; emotion: string; speakerVoice: string }> = [];
  const charVoiceMap = new Map(project.characters.map((c) => [c.id, c.voiceId]));

  for (const shot of project.script.shots) {
    shot.lines.forEach((line, lineIndex) => {
      const charVoice = charVoiceMap.get(line.speaker);
      const voice = charVoice && charVoice !== 'default' ? charVoice : project.settings.ttsVoice;
      tasks.push({
        shotId: shot.id,
        lineIndex,
        text: line.text,
        emotion: line.emotion,
        speakerVoice: voice,
      });
    });
  }

  const nextAudioMap: Record<string, AudioLineMeta> = { ...project.audioMap };
  let done = 0;
  let cacheHits = 0;
  let fallbackCount = 0;

  for (const task of tasks) {
    if (signal?.aborted) {
      throw new Error('Đã hủy tổng hợp giọng đọc theo yêu cầu.');
    }
    onProgress({
      done,
      total: tasks.length,
      currentLabel: `Đang đọc ${task.shotId} — câu ${task.lineIndex + 1}/${tasks.length}`,
      cacheHits,
      fallbackCount,
      audioMap: nextAudioMap,
    });

    const res = await synthesizeSingleLine({
      project,
      shotId: task.shotId,
      lineIndex: task.lineIndex,
      text: task.text,
      emotion: task.emotion,
      voiceOverride: task.speakerVoice,
      signal,
    });

    const key = makeLineKey(task.shotId, task.lineIndex);
    nextAudioMap[key] = res.meta;
    if (res.cacheHit) cacheHits += 1;
    if (res.usedFallback) fallbackCount += 1;
    done += 1;

    onProgress({
      done,
      total: tasks.length,
      currentLabel: `Hoàn tất ${task.shotId} (${res.meta.durationMs}ms${res.cacheHit ? ' · cache' : ''})`,
      cacheHits,
      fallbackCount,
      audioMap: { ...nextAudioMap },
    });
  }

  return { audioMap: nextAudioMap, cacheHits, fallbackCount };
}
