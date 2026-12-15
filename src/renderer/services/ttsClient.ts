import { hashStringToSeed } from '../../shared/prng';
import type { AudioLineMeta, Character, Gender, Project } from '../../shared/schemas';
import { makeLineKey } from '../../shared/timeline';
import { normalizeVietnameseForTts } from '../../shared/viNormalizer';
import { studioApi } from './apiClient';

export type VoiceRegion = 'Bắc' | 'Nam' | 'Trung';

export interface TtsVoiceOption {
  id: string;
  label: string;
  source: 'vieneu-local' | 'gemini-tts';
  gender?: Gender;
  region?: VoiceRegion | string;
  featured?: number | null;
}

export interface LocalTtsHealth {
  reachable: boolean;
  engine?: string;
  sampleRate?: number;
  error?: string;
}

export const GEMINI_FALLBACK_VOICES: TtsVoiceOption[] = [
  { id: 'Kore', label: 'Kore — Giọng nữ rõ ràng (Dự phòng)', source: 'gemini-tts', gender: 'female' },
  { id: 'Zephyr', label: 'Zephyr — Giọng nữ nhẹ nhàng (Dự phòng)', source: 'gemini-tts', gender: 'female' },
  { id: 'Puck', label: 'Puck — Giọng nam năng động (Dự phòng)', source: 'gemini-tts', gender: 'male' },
  { id: 'Charon', label: 'Charon — Giọng nam trầm ấm (Dự phòng)', source: 'gemini-tts', gender: 'male' },
  { id: 'Fenrir', label: 'Fenrir — Giọng nam kể chuyện (Dự phòng)', source: 'gemini-tts', gender: 'male' },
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

export function inferVoiceRegion(voice: { id?: string; label?: string; region?: string }): VoiceRegion | null {
  const rawRegion = (voice.region ?? '').trim().toLowerCase();
  if (rawRegion === 'bắc' || rawRegion === 'bac' || rawRegion === 'north') return 'Bắc';
  if (rawRegion === 'nam' || rawRegion === 'south') return 'Nam';
  if (rawRegion === 'trung' || rawRegion === 'central') return 'Trung';

  const normalized = `${voice.id ?? ''} ${voice.label ?? ''}`
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();
  if (/\bmien\s+bac\b|·\s*bac\b|\(bac\)/.test(normalized)) return 'Bắc';
  if (/\bmien\s+nam\b|·\s*nam\b|\(nam\)/.test(normalized)) return 'Nam';
  if (/\bmien\s+trung\b|·\s*trung\b|\(trung\)/.test(normalized)) return 'Trung';
  return null;
}

function getVoicePriorityTuple(voice: TtsVoiceOption): [number, number, number] {
  const isFeatured = voice.featured !== undefined && voice.featured !== null ? 0 : 1;
  const region = inferVoiceRegion(voice);
  const regionRank = region === 'Bắc' ? 0 : region === 'Nam' ? 1 : region === 'Trung' ? 2 : 3;
  const featRank =
    typeof voice.featured === 'number' && Number.isFinite(voice.featured) ? voice.featured : 9999;
  return [isFeatured, regionRank, featRank];
}

/**
 * Sắp xếp danh sách giọng theo thứ tự ưu tiên:
 * 1) Có dấu sao (featured) trước
 * 2) Miền Bắc -> Miền Nam -> Miền Trung
 * 3) Thứ hạng dấu sao từ cao tới thấp
 */
export function rankVoicesByPriority(
  voices: readonly TtsVoiceOption[],
  gender?: Gender,
): TtsVoiceOption[] {
  const realVoices = voices.filter((v) => v.id !== 'default' && v.id !== 'auto');
  const genderMatched = gender
    ? realVoices.filter((v) => inferVoiceGender(v) === gender)
    : realVoices;
  const pool = genderMatched.length > 0 ? genderMatched : realVoices;

  return [...pool].sort((a, b) => {
    const pa = getVoicePriorityTuple(a);
    const pb = getVoicePriorityTuple(b);
    if (pa[0] !== pb[0]) return pa[0] - pb[0];
    if (pa[1] !== pb[1]) return pa[1] - pb[1];
    if (pa[2] !== pb[2]) return pa[2] - pb[2];
    return 0;
  });
}

/**
 * Chọn giọng đọc ưu tiên (có thể random theo seed nhân vật hoặc ngẫu nhiên hoàn toàn)
 * trong nhóm ưu tiên cao nhất: Có dấu sao -> Miền Bắc -> Miền Nam -> Miền Trung.
 */
export function pickPrioritizedVoice(params: {
  gender: Gender;
  localVoices: readonly TtsVoiceOption[];
  seedKey?: string;
  random?: boolean;
}): string | null {
  const ranked = rankVoicesByPriority(params.localVoices, params.gender);
  if (ranked.length === 0) return null;

  const topTuple = getVoicePriorityTuple(ranked[0]!);
  const topTier = ranked.filter((v) => {
    const t = getVoicePriorityTuple(v);
    return t[0] === topTuple[0] && t[1] === topTuple[1];
  });
  const candidates = topTier.length > 0 ? topTier : ranked;

  if (params.random) {
    const idx = Math.floor(Math.random() * candidates.length);
    return candidates[idx]!.id;
  }
  if (params.seedKey) {
    const idx = hashStringToSeed(params.seedKey) % candidates.length;
    return candidates[idx]!.id;
  }
  return candidates[0]!.id;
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

  // 1. Giọng VieNeu-TTS local chuẩn giới tính (ưu tiên có dấu sao & Bắc -> Nam -> Trung)
  let localVoice = settings.ttsVoice || 'default';
  if (explicitVoice && !isExplicitGemini) {
    localVoice = explicitVoice;
  } else {
    const genderDefault = gender === 'female' ? settings.ttsFemaleVoice : settings.ttsMaleVoice;
    if (genderDefault && genderDefault !== 'auto' && genderDefault !== 'default') {
      localVoice = genderDefault;
    } else if (localVoices.length > 0) {
      const seedKey = character ? `${character.id}:${character.seed}` : undefined;
      const picked = pickPrioritizedVoice({ gender, localVoices, seedKey });
      if (picked) {
        localVoice = picked;
      } else {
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

/** Lấy nhãn hiển thị gọn cho một mã giọng từ danh sách local hoặc Gemini dự phòng */
export function getVoiceDisplayLabel(voiceId: string, localVoices: readonly TtsVoiceOption[] = []): string {
  const localMatch = localVoices.find((v) => v.id === voiceId);
  if (localMatch) {
    return localMatch.label.replace(/\s*\(Cục bộ\)\s*$/i, '').trim();
  }
  const geminiMatch = GEMINI_FALLBACK_VOICES.find((v) => v.id === voiceId);
  if (geminiMatch) {
    return geminiMatch.label;
  }
  return voiceId;
}

/**
 * Tạo danh sách tùy chọn giọng đọc cho một nhân vật (dùng chung ở tab Kịch bản và tab Nhân vật).
 * Khi đang ở chế độ `auto`, hiển thị rõ tên giọng thực tế hệ thống sẽ chọn thay vì ẩn.
 */
export function buildCharacterVoiceOptions(params: {
  character?: Character;
  settings: Project['settings'];
  localVoices: readonly TtsVoiceOption[];
}): Array<{ value: string; label: string }> {
  const { character, settings, localVoices } = params;
  const autoChar = character ? { ...character, voiceId: 'auto' } : undefined;
  const autoResolved = resolveVoiceForCharacter({
    character: autoChar,
    settings,
    localVoices,
  });

  const hasLocalMatch =
    autoResolved.localVoice !== 'default' &&
    autoResolved.localVoice !== 'auto' &&
    (localVoices.some((v) => v.id === autoResolved.localVoice) ||
      Boolean(
        character &&
          ((character.gender === 'female' ? settings.ttsFemaleVoice : settings.ttsMaleVoice) ===
            autoResolved.localVoice),
      ));

  const autoPreviewLabel = hasLocalMatch
    ? getVoiceDisplayLabel(autoResolved.localVoice, localVoices)
    : `${autoResolved.geminiVoice} (Dự phòng)`;

  const primaryRankedLocal = character
    ? rankVoicesByPriority(localVoices, character.gender)
    : rankVoicesByPriority(localVoices);
  const primaryLocalIds = new Set(primaryRankedLocal.map((v) => v.id));
  const otherLocal = localVoices.filter(
    (v) => v.id !== 'default' && v.id !== 'auto' && !primaryLocalIds.has(v.id),
  );

  const primaryGemini = character
    ? GEMINI_FALLBACK_VOICES.filter((v) => v.gender === character.gender)
    : GEMINI_FALLBACK_VOICES;
  const primaryGeminiIds = new Set(primaryGemini.map((v) => v.id));
  const otherGemini = GEMINI_FALLBACK_VOICES.filter((v) => !primaryGeminiIds.has(v.id));

  const options: Array<{ value: string; label: string }> = [
    { value: 'auto', label: `Tự động — ${autoPreviewLabel}` },
    ...primaryRankedLocal.map((v) => ({ value: v.id, label: v.label })),
    ...otherLocal.map((v) => ({ value: v.id, label: v.label })),
    ...primaryGemini.map((v) => ({ value: v.id, label: v.label })),
    ...otherGemini.map((v) => ({ value: v.id, label: v.label })),
  ];

  const currentVoiceId = character?.voiceId;
  if (
    currentVoiceId &&
    currentVoiceId !== 'auto' &&
    currentVoiceId !== 'default' &&
    !options.some((opt) => opt.value === currentVoiceId)
  ) {
    options.splice(1, 0, { value: currentVoiceId, label: `${currentVoiceId} (Đang chọn)` });
  }

  return options;
}

/** Chọn ngẫu nhiên một giọng khác khớp giới tính (ưu tiên local, dự phòng Gemini nếu chưa có local) */
export function pickAlternateVoiceForCharacter(params: {
  character: Character;
  settings: Project['settings'];
  localVoices: readonly TtsVoiceOption[];
}): string {
  const { character, settings, localVoices } = params;
  const resolved = resolveVoiceForCharacter({ character, settings, localVoices });
  const currentActive =
    character.voiceId && character.voiceId !== 'auto' && character.voiceId !== 'default'
      ? character.voiceId
      : localVoices.length > 0
        ? resolved.localVoice
        : resolved.geminiVoice;

  const rankedLocal = rankVoicesByPriority(localVoices, character.gender);
  const pool =
    rankedLocal.length > 0
      ? rankedLocal.map((v) => v.id)
      : GEMINI_FALLBACK_VOICES.filter((v) => v.gender === character.gender).map((v) => v.id);

  if (pool.length === 0) return 'auto';
  const alternatives = pool.filter((id) => id !== currentActive);
  const candidates = alternatives.length > 0 ? alternatives : pool;
  return candidates[Math.floor(Math.random() * candidates.length)]!;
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

function isLoopbackBaseUrl(rawUrl: string): boolean {
  try {
    const parsed = new URL(cleanBaseUrl(rawUrl));
    return parsed.hostname === '127.0.0.1' || parsed.hostname === 'localhost' || parsed.hostname === '::1';
  } catch {
    return false;
  }
}

/** Kiểm tra kết nối tới dịch vụ VieNeu-TTS local (ưu tiên proxy qua máy chủ để bảo vệ token nội bộ) */
export async function checkLocalTtsHealth(baseUrl: string): Promise<LocalTtsHealth> {
  const url = cleanBaseUrl(baseUrl);
  if (!url) {
    return { reachable: false, error: 'Chưa nhập địa chỉ máy chủ giọng đọc cục bộ.' };
  }
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 3500);
  try {
    if (isLoopbackBaseUrl(url)) {
      const data = await studioApi.getLocalTtsProxyHealth(controller.signal);
      if (data.status === 'unreachable') {
        return { reachable: false, error: data.message ?? 'Không kết nối được tới dịch vụ giọng đọc cục bộ.' };
      }
      return {
        reachable: true,
        engine: 'local-tts',
        sampleRate: data.sample_rate ?? 24000,
      };
    }

    const res = await fetch(`${url}/health`, { signal: controller.signal });
    if (!res.ok) {
      return { reachable: false, error: `HTTP ${res.status} từ /health` };
    }
    const data = (await res.json().catch(() => ({}))) as { engine?: string; sample_rate?: number };
    return {
      reachable: true,
      engine: 'local-tts',
      sampleRate: data.sample_rate ?? 24000,
    };
  } catch (err) {
    return {
      reachable: false,
      error:
        err instanceof DOMException && err.name === 'AbortError'
          ? 'Hết thời gian kết nối (3.5s) — kiểm tra dịch vụ giọng đọc cục bộ đã chạy chưa.'
          : 'Không kết nối được tới máy chủ giọng đọc cục bộ (kiểm tra CORS hoặc cổng).',
    };
  } finally {
    clearTimeout(timer);
  }
}

function mapRawVoicesToOptions(
  list: Array<
    string | { id?: string; name?: string; label?: string; gender?: string; region?: string; featured?: number | null }
  >,
): TtsVoiceOption[] {
  return list.map((item) => {
    if (typeof item === 'string') {
      const inferred = inferVoiceGender({ id: item }) ?? undefined;
      const region = inferVoiceRegion({ id: item }) ?? undefined;
      return { id: item, label: `${item} (Cục bộ)`, source: 'vieneu-local' as const, gender: inferred, region };
    }
    const obj = item as {
      id?: string;
      name?: string;
      label?: string;
      gender?: string;
      region?: string;
      featured?: number | null;
    };
    const id = obj.id ?? obj.name ?? 'default';
    const rawLabel = obj.label ?? obj.name ?? id;
    const hasStar = obj.featured !== undefined && obj.featured !== null && !rawLabel.startsWith('⭐');
    const label = `${hasStar ? '⭐ ' : ''}${rawLabel} (Cục bộ)`;
    const inferred = inferVoiceGender({ id, label, gender: obj.gender }) ?? undefined;
    const region = inferVoiceRegion({ id, label, region: obj.region }) ?? undefined;
    return {
      id,
      label,
      source: 'vieneu-local' as const,
      gender: inferred,
      region,
      featured: obj.featured ?? null,
    };
  });
}

/** Tải danh sách giọng đọc từ VieNeu-TTS local */
export async function fetchLocalTtsVoices(baseUrl: string): Promise<TtsVoiceOption[]> {
  const url = cleanBaseUrl(baseUrl);
  if (!url) return [];
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 3500);
  try {
    if (isLoopbackBaseUrl(url)) {
      const data = await studioApi.getLocalTtsProxyVoices(controller.signal);
      const list = Array.isArray(data.voices) ? data.voices : [];
      return mapRawVoicesToOptions(list);
    }

    const res = await fetch(`${url}/voices`, { signal: controller.signal });
    if (!res.ok) return [];
    const data = (await res.json()) as {
      voices?: Array<
        string | { id?: string; name?: string; label?: string; gender?: string; region?: string; featured?: number | null }
      >;
    };
    const list = Array.isArray(data.voices) ? data.voices : Array.isArray(data) ? (data as unknown[]) : [];
    return mapRawVoicesToOptions(
      list as Array<
        string | { id?: string; name?: string; label?: string; gender?: string; region?: string; featured?: number | null }
      >,
    );
  } catch {
    return [];
  } finally {
    clearTimeout(timer);
  }
}

/** Gọi endpoint tổng hợp giọng VieNeu-TTS (qua proxy bảo mật cho loopback hoặc gọi thẳng cho URL tùy chỉnh) */
async function callLocalVieNeuSynthesize(
  baseUrl: string,
  params: { text: string; voice: string; speed: number },
  signal?: AbortSignal,
): Promise<string> {
  if (isLoopbackBaseUrl(baseUrl)) {
    const json = await studioApi.synthesizeLocalTtsProxy(params, signal);
    const b64 = json.audio_base64 ?? json.wav_base64 ?? json.audio;
    if (!b64) {
      throw new Error('Dịch vụ giọng đọc cục bộ trả về JSON nhưng thiếu trường audio_base64.');
    }
    return b64;
  }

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
    throw new Error(`Dịch vụ giọng đọc cục bộ trả về lỗi HTTP ${res.status}: ${errText.slice(0, 160)}`);
  }

  const contentType = res.headers.get('content-type') ?? '';
  if (contentType.includes('application/json')) {
    const json = (await res.json()) as { audio_base64?: string; wav_base64?: string; audio?: string };
    const b64 = json.audio_base64 ?? json.wav_base64 ?? json.audio;
    if (!b64) {
      throw new Error('Dịch vụ giọng đọc cục bộ trả về JSON nhưng thiếu trường audio_base64.');
    }
    return b64;
  }

  const buf = await res.arrayBuffer();
  if (buf.byteLength < 44) {
    throw new Error('Dịch vụ giọng đọc cục bộ trả về dữ liệu WAV không hợp lệ (< 44 byte).');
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
        `Lỗi dịch vụ giọng đọc cục bộ tại ${shotId} (câu ${lineIndex + 1}): ${localErr?.message ?? 'Không thể kết nối'}`,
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
