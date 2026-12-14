import type { AudioLineMeta, Character, Gender, Project } from '../../shared/schemas';
import { makeLineKey } from '../../shared/timeline';
import { normalizeVietnameseForTts } from '../../shared/viNormalizer';
import { studioApi } from './apiClient';

export interface TtsVoiceOption {
  id: string;
  label: string;
  source: 'vieneu-local' | 'gemini-tts';
  gender?: Gender;
}

export interface LocalTtsHealth {
  reachable: boolean;
  engine?: string;
  sampleRate?: number;
  error?: string;
}

export const GEMINI_FALLBACK_VOICES: TtsVoiceOption[] = [
  { id: 'Kore', label: 'Kore — Giọng nữ rõ ràng (Gemini)', source: 'gemini-tts', gender: 'female' },
  { id: 'Zephyr', label: 'Zephyr — Giọng nữ nhẹ nhàng (Gemini)', source: 'gemini-tts', gender: 'female' },
  { id: 'Puck', label: 'Puck — Giọng nam năng động (Gemini)', source: 'gemini-tts', gender: 'male' },
  { id: 'Charon', label: 'Charon — Giọng nam trầm ấm (Gemini)', source: 'gemini-tts', gender: 'male' },
  { id: 'Fenrir', label: 'Fenrir — Giọng nam kể chuyện (Gemini)', source: 'gemini-tts', gender: 'male' },
];

export function inferVoiceGender(voice: { id: string; label?: string; gender?: string }): Gender | null {
  if (voice.gender === 'male' || voice.gender === 'female') return voice.gender;
  const normalized = `${voice.id} ${voice.label ?? ''}`
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();

  // Loại bỏ cụm vùng miền ("miền Nam", "miền Bắc", "miền Trung") để không nhầm chữ "Nam" vùng miền với giới tính Nam
  const withoutRegions = normalized.replace(/\bmien\s+(nam|bac|trung)\b/g, ' ');

  // 1. Ưu tiên nhãn giới tính tường minh trước (ví dụ: "(Nam miền Nam)", "(Nữ miền Bắc)", "female", "male")
  if (/(^|[^a-z])(female|woman|nu)([^a-z]|$)/.test(withoutRegions)) {
    return 'female';
  }
  if (/(^|[^a-z])(male|man|nam)([^a-z]|$)/.test(withoutRegions)) {
    return 'male';
  }

  // 2. Suy luận theo tên riêng phổ biến tiếng Việt / tên giọng Gemini
  if (/(^|[^a-z])(chi|co|lan|mai|linh|ngoc|huong|ly|thao|trinh|doan|kore|zephyr|aoede)([^a-z]|$)/.test(withoutRegions)) {
    return 'female';
  }
  if (/(^|[^a-z])(anh|ong|minh|hung|tuan|quoc|dung|son|vinh|khoa|huy|binh|tuyen|puck|charon|fenrir)([^a-z]|$)/.test(withoutRegions)) {
    return 'male';
  }
  return null;
}

/** Tự động chọn giọng VieNeu local & Gemini dự phòng chuẩn giới tính (Nam/Nữ) của nhân vật */
export function resolveVoiceForCharacter(params: {
  character?: Character;
  settings: Project['settings'];
  localVoices?: readonly TtsVoiceOption[];
}): { localVoice: string; geminiVoice: string } {
  const { character, settings, localVoices = [] } = params;
  const gender: Gender = character?.gender ?? 'male';
  const explicitVoice = character?.voiceId && character.voiceId !== 'default' && character.voiceId !== 'auto'
    ? character.voiceId
    : null;
  const isExplicitGemini = Boolean(explicitVoice && GEMINI_FALLBACK_VOICES.some((v) => v.id === explicitVoice));

  // 1. Giọng VieNeu-TTS local chuẩn giới tính
  let localVoice = settings.ttsVoice || 'default';
  if (explicitVoice && !isExplicitGemini) {
    localVoice = explicitVoice;
  } else {
    const genderDefault = gender === 'female' ? settings.ttsFemaleVoice : settings.ttsMaleVoice;
    if (genderDefault && genderDefault !== 'auto' && genderDefault !== 'default') {
      localVoice = genderDefault;
    } else if (localVoices.length > 0) {
      const matched = localVoices.find((v) => inferVoiceGender(v) === gender);
      if (matched) {
        localVoice = matched.id;
      } else {
        // Nếu danh sách local không gắn nhãn giới tính, tách giọng khác nhau cho Nam và Nữ
        localVoice = gender === 'female' ? (localVoices[1]?.id ?? localVoices[0]!.id) : localVoices[0]!.id;
      }
    }
  }

  // 2. Giọng Gemini TTS dự phòng chuẩn giới tính & độ tuổi
  let geminiVoice: string;
  if (isExplicitGemini && explicitVoice) {
    geminiVoice = explicitVoice;
  } else if (gender === 'female') {
    geminiVoice = character?.ageGroup === 'young' || character?.ageGroup === 'kid' ? 'Zephyr' : 'Kore';
  } else {
    geminiVoice =
      character?.ageGroup === 'senior' || character?.ageGroup === 'middle-aged' ? 'Charon' : 'Puck';
  }

  return { localVoice, geminiVoice };
}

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
    const data = (await res.json()) as {
      voices?: Array<string | { id?: string; name?: string; label?: string; gender?: string }>;
    };
    const list = Array.isArray(data.voices) ? data.voices : Array.isArray(data) ? (data as unknown[]) : [];
    return list.map((item) => {
      if (typeof item === 'string') {
        const inferred = inferVoiceGender({ id: item }) ?? undefined;
        return { id: item, label: `${item} (VieNeu local)`, source: 'vieneu-local' as const, gender: inferred };
      }
      const obj = item as { id?: string; name?: string; label?: string; gender?: string };
      const id = obj.id ?? obj.name ?? 'default';
      const label = `${obj.label ?? obj.name ?? id} (VieNeu local)`;
      const inferred = inferVoiceGender({ id, label, gender: obj.gender }) ?? undefined;
      return { id, label, source: 'vieneu-local' as const, gender: inferred };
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

/** Tổng hợp một câu thoại: ưu tiên cache -> VieNeu-TTS local (chuẩn giới tính) -> dự phòng Gemini TTS */
export async function synthesizeSingleLine(params: {
  project: Project;
  shotId: string;
  lineIndex: number;
  text: string;
  emotion: string;
  speakerId?: string;
  localVoices?: readonly TtsVoiceOption[];
  voiceOverride?: string;
  signal?: AbortSignal;
}): Promise<{ meta: AudioLineMeta; cacheHit: boolean; usedFallback: boolean }> {
  const { project, shotId, lineIndex, text, emotion, speakerId, localVoices, signal } = params;
  const settings = project.settings;
  const speakerChar = speakerId ? project.characters.find((c) => c.id === speakerId) : undefined;
  const resolved = resolveVoiceForCharacter({
    character: speakerChar,
    settings,
    localVoices,
  });
  const voice = params.voiceOverride && params.voiceOverride !== 'auto' ? params.voiceOverride : resolved.localVoice;
  const speed = settings.ttsSpeed || 1.0;
  const pronunciationMap = settings.ttsPronunciationMap;
  const normalizedText = normalizeVietnameseForTts(text, pronunciationMap);

  // 1. Thử VieNeu-TTS local nếu người dùng bật ưu tiên local
  if (settings.ttsPreferLocal && settings.ttsBaseUrl.trim()) {
    const cacheCheck = await studioApi.checkTtsCache(project.id, {
      text,
      voice,
      speed,
      provider: 'vieneu-local',
      pronunciationMap,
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
          { shotId, lineIndex, text, voice, speed, wavBase64, pronunciationMap },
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

  // 2. Dự phòng tự động sang Gemini TTS server-side chuẩn giới tính nhân vật
  const geminiVoice = GEMINI_FALLBACK_VOICES.some((v) => v.id === voice) ? voice : resolved.geminiVoice;

  const result = await studioApi.synthesizeGeminiTts(
    project.id,
    {
      shotId,
      lineIndex,
      text,
      voice: geminiVoice,
      speed,
      emotion,
      pronunciationMap,
    },
    signal,
  );
  return { meta: result.meta, cacheHit: result.cacheHit, usedFallback: true };
}

/** Tổng hợp toàn bộ các câu thoại trong kịch bản với báo tiến độ, gắn giọng chuẩn giới tính và thống kê cache */
export async function synthesizeWholeScript(params: {
  project: Project;
  localVoices?: readonly TtsVoiceOption[];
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
  const { project, localVoices, onProgress, signal } = params;
  const tasks: Array<{ shotId: string; lineIndex: number; text: string; emotion: string; speakerId: string }> = [];

  for (const shot of project.script.shots) {
    shot.lines.forEach((line, lineIndex) => {
      tasks.push({
        shotId: shot.id,
        lineIndex,
        text: line.text,
        emotion: line.emotion,
        speakerId: line.speaker,
      });
    });
  }

  // Khởi tạo sạch audioMap từ các câu thoại hiện tại để loại bỏ hoàn toàn audio mồ côi từ kịch bản cũ
  const nextAudioMap: Record<string, AudioLineMeta> = {};
  let done = 0;
  let cacheHits = 0;
  let fallbackCount = 0;

  for (const task of tasks) {
    if (signal?.aborted) {
      throw new Error('Đã hủy tổng hợp giọng đọc theo yêu cầu.');
    }
    const speakerChar = project.characters.find((c) => c.id === task.speakerId);
    const genderTag = speakerChar?.gender === 'female' ? 'Nữ' : 'Nam';
    onProgress({
      done,
      total: tasks.length,
      currentLabel: `Đang đọc ${task.shotId} (${speakerChar?.name ?? task.speakerId} · ${genderTag}) — ${done + 1}/${tasks.length}`,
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
      speakerId: task.speakerId,
      localVoices,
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
