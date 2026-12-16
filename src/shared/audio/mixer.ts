import type { Script, Timeline } from '../schemas';
import { encodePcm16ToWav, parseWavHeader } from '../wav';
import {
  collectTimelineSfxCues,
  synthesizeSfxCue,
  type MinimalResolvedShotForSfx,
  type ScheduledSfxEvent,
} from './sfxSynth';
import {
  normalizeMusicMoodId,
  SHARED_AUDIO_SAMPLE_RATE,
  synthesizeDeterministicMusic,
} from './synthMusic';

export interface VoiceClipInput {
  startMs: number;
  wavBytes: Uint8Array;
}

export interface DuckingQaMetrics {
  avgMusicGainDuringSpeech: number;
  avgMusicGainDuringSilence: number;
  duckingDeltaDb: number;
  speechSampleRatio: number;
  duckingPassed: boolean;
}

export interface MixedAudioResult {
  wavBytes: Uint8Array;
  pcm16: Int16Array;
  sampleRate: number;
  totalSamples: number;
  hasVoice: boolean;
  hasMusic: boolean;
  sfxEvents: ScheduledSfxEvent[];
  peakAmplitude: number;
  rmsOverall: number;
  duckingMetrics: DuckingQaMetrics;
}

/**
 * Giải mã tệp WAV PCM (8/16/32-bit, mono/stereo) thành Float32 mono ở tần số mục tiêu (mặc định 48kHz).
 * Chạy đồng nhất trên cả trình duyệt và Node.js mà không phụ thuộc Web Audio API.
 */
export function decodeWavToMonoFloat32(
  wavBytes: Uint8Array,
  targetSampleRate = SHARED_AUDIO_SAMPLE_RATE,
): Float32Array {
  const info = parseWavHeader(wavBytes);
  const view = new DataView(wavBytes.buffer, wavBytes.byteOffset, wavBytes.byteLength);
  const bytesPerSample = Math.max(1, info.bitsPerSample / 8);
  const frameStride = bytesPerSample * info.numChannels;
  const srcFrameCount = Math.floor(info.dataSize / frameStride);

  if (srcFrameCount <= 0) return new Float32Array(0);

  const monoSrc = new Float32Array(srcFrameCount);
  for (let i = 0; i < srcFrameCount; i += 1) {
    let sum = 0;
    for (let ch = 0; ch < info.numChannels; ch += 1) {
      const bytePos = info.dataOffset + i * frameStride + ch * bytesPerSample;
      let val = 0;
      if (info.bitsPerSample === 16 && bytePos + 2 <= wavBytes.byteLength) {
        val = view.getInt16(bytePos, true) / 32768;
      } else if (info.bitsPerSample === 8 && bytePos + 1 <= wavBytes.byteLength) {
        val = ((wavBytes[bytePos] ?? 128) - 128) / 128;
      } else if (info.bitsPerSample === 32 && bytePos + 4 <= wavBytes.byteLength) {
        val = view.getFloat32(bytePos, true);
      }
      sum += val;
    }
    monoSrc[i] = sum / info.numChannels;
  }

  if (info.sampleRate === targetSampleRate) {
    return monoSrc;
  }

  // Nội suy tuyến tính tất định về targetSampleRate (48kHz)
  const ratio = info.sampleRate / targetSampleRate;
  const outLen = Math.max(1, Math.round(srcFrameCount / ratio));
  const resampled = new Float32Array(outLen);
  for (let i = 0; i < outLen; i += 1) {
    const srcPos = i * ratio;
    const i0 = Math.min(srcFrameCount - 1, Math.floor(srcPos));
    const i1 = Math.min(srcFrameCount - 1, i0 + 1);
    const frac = srcPos - i0;
    resampled[i] = monoSrc[i0]! * (1 - frac) + monoSrc[i1]! * frac;
  }
  return resampled;
}

/**
 * Tính đường bao giảm nhạc nền tự động (auto-ducking) tất định trực tiếp từ Timeline lời thoại.
 * Đảm bảo kết quả khớp 100% giữa bản xuất FFmpeg (server) và bản nghe trước/WebM (trình duyệt).
 */
export function computeDeterministicDuckingCurve(params: {
  timeline: Timeline;
  totalSamples: number;
  sampleRate?: number;
  duckLevel?: number;
  attackMs?: number;
  releaseMs?: number;
}): { curve: Float32Array; metrics: DuckingQaMetrics } {
  const sampleRate = params.sampleRate ?? SHARED_AUDIO_SAMPLE_RATE;
  const duckLevel = params.duckLevel ?? 0.26;
  const attackMs = params.attackMs ?? 45;
  const releaseMs = params.releaseMs ?? 260;
  const lookaheadMs = 35;

  const speechMask = new Uint8Array(params.totalSamples);
  for (const shot of params.timeline.shots) {
    for (const line of shot.lines) {
      const startSample = Math.max(
        0,
        Math.floor(((line.startMs - lookaheadMs) / 1000) * sampleRate),
      );
      const endSample = Math.min(
        params.totalSamples,
        Math.ceil(((line.endMs + 40) / 1000) * sampleRate),
      );
      for (let i = startSample; i < endSample; i += 1) {
        speechMask[i] = 1;
      }
    }
  }

  const attackCoeff = 1 - Math.exp(-1 / Math.max(1, (attackMs / 1000) * sampleRate));
  const releaseCoeff = 1 - Math.exp(-1 / Math.max(1, (releaseMs / 1000) * sampleRate));

  const curve = new Float32Array(params.totalSamples);
  let gain = 1.0;
  let speechSum = 0;
  let speechCount = 0;
  let silenceSum = 0;
  let silenceCount = 0;

  for (let i = 0; i < params.totalSamples; i += 1) {
    const isSpeech = speechMask[i] === 1;
    const target = isSpeech ? duckLevel : 1.0;
    const coeff = target < gain ? attackCoeff : releaseCoeff;
    gain += (target - gain) * coeff;
    curve[i] = gain;

    if (isSpeech) {
      speechSum += gain;
      speechCount += 1;
    } else {
      silenceSum += gain;
      silenceCount += 1;
    }
  }

  const avgSpeech = speechCount > 0 ? speechSum / speechCount : 1.0;
  const avgSilence = silenceCount > 0 ? silenceSum / silenceCount : 1.0;
  const duckingDeltaDb =
    speechCount > 0 && silenceCount > 0
      ? Number((20 * Math.log10(Math.max(0.001, avgSpeech / Math.max(0.001, avgSilence)))).toFixed(2))
      : 0;

  return {
    curve,
    metrics: {
      avgMusicGainDuringSpeech: Number(avgSpeech.toFixed(3)),
      avgMusicGainDuringSilence: Number(avgSilence.toFixed(3)),
      duckingDeltaDb,
      speechSampleRatio: Number((speechCount / Math.max(1, params.totalSamples)).toFixed(3)),
      // Đạt khi không có lời thoại hoặc nhạc giảm ít nhất 6 dB khi đang nói
      duckingPassed: speechCount === 0 || silenceCount === 0 || duckingDeltaDb <= -6,
    },
  };
}

/**
 * Cắt gọn khoảng lặng thừa ở đầu/cuối clip thoại theo cấu hình `pack.audio.trimSilenceMs`
 * mà vẫn chừa đệm 15ms + fade mượt 5ms để không cắt mất phụ âm đầu/cuối.
 */
export function trimLeadingTrailingSilencePcm(
  pcm: Float32Array,
  sampleRate: number,
  trimSilenceMs: number,
  silenceThreshold = 0.012,
): Float32Array {
  if (pcm.length === 0 || trimSilenceMs <= 0) return pcm;
  const maxTrimSamples = Math.min(Math.floor(pcm.length * 0.4), Math.round((trimSilenceMs / 1000) * sampleRate));
  if (maxTrimSamples <= 0) return pcm;

  const padSamples = Math.round(0.015 * sampleRate);
  let firstLoud = 0;
  while (firstLoud < pcm.length && Math.abs(pcm[firstLoud]!) < silenceThreshold) {
    firstLoud += 1;
  }
  if (firstLoud >= pcm.length) return pcm;

  let lastLoud = pcm.length - 1;
  while (lastLoud > firstLoud && Math.abs(pcm[lastLoud]!) < silenceThreshold) {
    lastLoud -= 1;
  }

  const trimStart = Math.min(maxTrimSamples, Math.max(0, firstLoud - padSamples));
  const trailingSilent = Math.max(0, pcm.length - 1 - lastLoud - padSamples);
  const trimEnd = Math.min(maxTrimSamples, trailingSilent);
  const endIdx = Math.max(trimStart + 1, pcm.length - trimEnd);
  if (trimStart === 0 && endIdx === pcm.length) return pcm;

  const trimmed = pcm.slice(trimStart, endIdx);
  const fadeSamples = Math.min(Math.floor(trimmed.length / 4), Math.round(0.005 * sampleRate));
  for (let i = 0; i < fadeSamples; i += 1) {
    const g = i / Math.max(1, fadeSamples);
    trimmed[i] = trimmed[i]! * g;
    trimmed[trimmed.length - 1 - i] = trimmed[trimmed.length - 1 - i]! * g;
  }
  return trimmed;
}

/**
 * Bộ trộn PCM 48kHz dùng chung duy nhất cho cả trình duyệt và máy chủ:
 * Voice clips (48kHz) + Nhạc nền tổng hợp tất định × Auto-ducking + SFX cues → WAV 16-bit 48kHz.
 */
export function mixProjectAudioPcm48k(params: {
  script: Script;
  timeline: Timeline;
  voiceClips: readonly VoiceClipInput[];
  musicPackId: string;
  musicVolume: number;
  musicSeed: number;
  sfxEnabled: boolean;
  resolvedShots?: readonly MinimalResolvedShotForSfx[];
  sampleRate?: number;
  /** Optional decoded 48kHz WAV bytes of a real local BGM track (loops smoothly with auto-ducking). */
  customMusicWavBytes?: Uint8Array;
  /** Optional silence trim budget (ms) from ProductionPack audio preset */
  trimSilenceMs?: number;
  /** Optional pack SFX flavor ID from ProductionPack audio preset */
  sfxPackId?: string;
}): MixedAudioResult {
  const sampleRate = params.sampleRate ?? SHARED_AUDIO_SAMPLE_RATE;
  const totalSamples = Math.max(sampleRate, Math.ceil((params.timeline.totalDurationMs / 1000) * sampleRate));
  const mix = new Float32Array(totalSamples);
  const trimSilenceMs = Math.max(0, params.trimSilenceMs ?? 0);

  // 1. Trộn toàn bộ clip lời thoại vào đúng mốc thời gian tuyệt đối
  let hasVoice = false;
  for (const clip of params.voiceClips) {
    try {
      const rawPcm = decodeWavToMonoFloat32(clip.wavBytes, sampleRate);
      const pcm = trimSilenceMs > 0 ? trimLeadingTrailingSilencePcm(rawPcm, sampleRate, trimSilenceMs) : rawPcm;
      if (pcm.length === 0) continue;
      const startSample = Math.max(0, Math.round((clip.startMs / 1000) * sampleRate));
      for (let i = 0; i < pcm.length; i += 1) {
        const dst = startSample + i;
        if (dst >= totalSamples) break;
        mix[dst] = (mix[dst] ?? 0) + pcm[i]!;
      }
      hasVoice = true;
    } catch {
      // Bỏ qua clip WAV lỗi định dạng
    }
  }

  // 2. Đường bao auto-ducking tất định theo timeline lời thoại
  const { curve: duckCurve, metrics: duckingMetrics } = computeDeterministicDuckingCurve({
    timeline: params.timeline,
    totalSamples,
    sampleRate,
  });

  // 3. Nhạc nền (tệp nhạc cục bộ thực tế từ máy hoặc nhạc tổng hợp tất định) áp auto-ducking
  const hasCustomMusic = Boolean(params.customMusicWavBytes && params.customMusicWavBytes.length > 44);
  const mood = normalizeMusicMoodId(params.musicPackId);
  const hasMusic = (hasCustomMusic || mood !== 'none') && params.musicVolume > 0.005;
  if (hasMusic) {
    const vol = Math.max(0, Math.min(1, params.musicVolume));
    if (hasCustomMusic && params.customMusicWavBytes) {
      const customPcm = decodeWavToMonoFloat32(params.customMusicWavBytes, sampleRate);
      if (customPcm.length > 0) {
        const fadeOutSamples = Math.min(sampleRate, Math.floor(totalSamples * 0.15));
        for (let i = 0; i < totalSamples; i += 1) {
          const duckGain = hasVoice ? duckCurve[i]! : 1.0;
          const tailFade =
            i >= totalSamples - fadeOutSamples
              ? Math.max(0, (totalSamples - i) / Math.max(1, fadeOutSamples))
              : 1.0;
          mix[i] = (mix[i] ?? 0) + (customPcm[i % customPcm.length] ?? 0) * vol * duckGain * tailFade;
        }
      }
    } else {
      const music = synthesizeDeterministicMusic({
        musicPackId: mood,
        durationMs: params.timeline.totalDurationMs,
        seed: params.musicSeed,
        sampleRate,
      });
      for (let i = 0; i < totalSamples; i += 1) {
        const duckGain = hasVoice ? duckCurve[i]! : 1.0;
        mix[i] = (mix[i] ?? 0) + (music[i] ?? 0) * vol * duckGain;
      }
    }
  }

  // 4. Trộn các hiệu ứng SFX tất định (từ shot.sfx[] + chuyển cảnh/biểu đồ nếu bật)
  const sfxEvents = collectTimelineSfxCues({
    script: params.script,
    timeline: params.timeline,
    sfxEnabled: params.sfxEnabled,
    resolvedShots: params.resolvedShots,
    sfxPackId: params.sfxPackId,
  });
  const sfxCache = new Map<string, Float32Array>();
  for (const ev of sfxEvents) {
    let sfxBuf = sfxCache.get(ev.cue);
    if (!sfxBuf) {
      sfxBuf = synthesizeSfxCue(ev.cue, params.musicSeed, sampleRate);
      sfxCache.set(ev.cue, sfxBuf);
    }
    const startSample = Math.max(0, Math.round((ev.atMs / 1000) * sampleRate));
    const gain = Math.max(0, Math.min(1, ev.volume)) * 0.45;
    for (let i = 0; i < sfxBuf.length; i += 1) {
      const dst = startSample + i;
      if (dst >= totalSamples) break;
      mix[dst] = (mix[dst] ?? 0) + sfxBuf[i]! * gain;
    }
  }

  // 5. Soft limiter chống vỡ tiếng (clipping) + đo peak & RMS + đóng gói PCM16 WAV 48kHz
  const pcm16 = new Int16Array(totalSamples);
  let peak = 0;
  let sumSq = 0;
  for (let i = 0; i < totalSamples; i += 1) {
    const limited = Math.tanh((mix[i] ?? 0) * 0.96);
    const absV = Math.abs(limited);
    if (absV > peak) peak = absV;
    sumSq += limited * limited;
    pcm16[i] = Math.round(limited * 32000);
  }

  const wavBytes = encodePcm16ToWav(pcm16, sampleRate);
  return {
    wavBytes,
    pcm16,
    sampleRate,
    totalSamples,
    hasVoice,
    hasMusic,
    sfxEvents,
    peakAmplitude: Number(peak.toFixed(4)),
    rmsOverall: Number(Math.sqrt(sumSq / Math.max(1, totalSamples)).toFixed(4)),
    duckingMetrics,
  };
}
