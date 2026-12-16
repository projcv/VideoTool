import { createPrng, hashStringToSeed } from '../prng';
import type { Script, Timeline, TransitionType } from '../schemas';
import { SHARED_AUDIO_SAMPLE_RATE } from './synthMusic';

export interface ScheduledSfxEvent {
  cue: string;
  atMs: number;
  volume: number;
  source: 'script' | 'auto-transition' | 'auto-explainer';
}

export interface MinimalResolvedShotForSfx {
  shotId: string;
  effectiveTransition: TransitionType;
  isLookSwitch: boolean;
}

export const BUILT_IN_SFX_CUES = [
  'swoosh',
  'whoosh-fast',
  'paper-flip',
  'pop',
  'chime',
  'ding',
  'click',
  'spark',
  'thud',
] as const;

export type BuiltInSfxCue = (typeof BUILT_IN_SFX_CUES)[number];

/**
 * Tổng hợp âm thanh hiệu ứng (SFX) tất định bằng PCM thuần TS ở 48kHz.
 * Hỗ trợ: swoosh, whoosh-fast, paper-flip, pop, chime, ding, click, spark, thud.
 */
export function synthesizeSfxCue(
  cue: string,
  seed: number,
  sampleRate = SHARED_AUDIO_SAMPLE_RATE,
): Float32Array {
  const norm = cue.trim().toLowerCase();
  const rng = createPrng(hashStringToSeed(`sfx:${norm}:${seed}`));
  const twoPi = Math.PI * 2;

  if (norm === 'pop') {
    const len = Math.round(sampleRate * 0.14);
    const buf = new Float32Array(len);
    for (let i = 0; i < len; i += 1) {
      const t = i / sampleRate;
      const p = i / len;
      const freq = 240 + 520 * Math.exp(-p * 7);
      const env = Math.sin(Math.min(1, p * 8) * Math.PI * 0.5) * Math.exp(-p * 9.5);
      buf[i] = Math.sin(twoPi * freq * t) * env * 0.65;
    }
    return buf;
  }

  if (norm === 'spark') {
    const len = Math.round(sampleRate * 0.16);
    const buf = new Float32Array(len);
    for (let i = 0; i < len; i += 1) {
      const t = i / sampleRate;
      const p = i / len;
      const env = Math.min(1, p * 35) * Math.exp(-p * 11);
      const freq = 1480 + 920 * Math.exp(-p * 6);
      const crackle = (rng.next() * 2 - 1) * 0.22 * Math.exp(-p * 14);
      buf[i] = (Math.sin(twoPi * freq * t) * 0.58 + Math.sin(twoPi * freq * 1.5 * t) * 0.24 + crackle) * env * 0.52;
    }
    return buf;
  }

  if (norm === 'thud') {
    const len = Math.round(sampleRate * 0.18);
    const buf = new Float32Array(len);
    for (let i = 0; i < len; i += 1) {
      const t = i / sampleRate;
      const p = i / len;
      const freq = 135 * Math.exp(-p * 4.5) + 48;
      const env = Math.min(1, p * 30) * Math.exp(-p * 10);
      buf[i] = Math.sin(twoPi * freq * t) * env * 0.72;
    }
    return buf;
  }

  if (norm === 'ding') {
    // Chuông báo sáng gọn (C6 + họa âm sáng) dùng khi chốt ý hoặc bật điểm nhấn
    const len = Math.round(sampleRate * 0.3);
    const buf = new Float32Array(len);
    for (let i = 0; i < len; i += 1) {
      const t = i / sampleRate;
      const p = i / len;
      const env = Math.min(1, p * 40) * Math.exp(-p * 7.2);
      const tone =
        Math.sin(twoPi * 1046.5 * t) * 0.62 +
        Math.sin(twoPi * 2093.0 * t) * 0.26 +
        Math.sin(twoPi * 3135.96 * t) * 0.12;
      buf[i] = tone * env * 0.48;
    }
    return buf;
  }

  if (norm === 'chime') {
    const len = Math.round(sampleRate * 0.36);
    const buf = new Float32Array(len);
    for (let i = 0; i < len; i += 1) {
      const t = i / sampleRate;
      const p = i / len;
      const env = Math.min(1, p * 25) * Math.exp(-p * 5.2);
      const tone =
        Math.sin(twoPi * 880 * t) * 0.55 +
        Math.sin(twoPi * 1318.5 * t) * 0.32 +
        Math.sin(twoPi * 1760 * t) * 0.18;
      buf[i] = tone * env * 0.45;
    }
    return buf;
  }

  if (norm === 'click') {
    const len = Math.round(sampleRate * 0.06);
    const buf = new Float32Array(len);
    for (let i = 0; i < len; i += 1) {
      const t = i / sampleRate;
      const p = i / len;
      const env = Math.exp(-p * 18);
      buf[i] = (Math.sin(twoPi * 1650 * t) * 0.6 + (rng.next() * 2 - 1) * 0.25) * env * 0.5;
    }
    return buf;
  }

  if (norm === 'paper-flip') {
    // Tiếng lật giấy ấm, lọc thông thấp đơn giản từ nhiễu PRNG
    const len = Math.round(sampleRate * 0.28);
    const buf = new Float32Array(len);
    let lp = 0;
    for (let i = 0; i < len; i += 1) {
      const p = i / len;
      const noise = rng.next() * 2 - 1;
      lp = lp * 0.78 + noise * 0.22;
      const env = Math.sin(p * Math.PI) * Math.exp(-Math.abs(p - 0.35) * 3.2);
      buf[i] = lp * env * 0.75;
    }
    return buf;
  }

  // Mặc định: swoosh / whoosh-fast (gió quét chuyển cảnh)
  const isFast = norm === 'whoosh-fast';
  const len = Math.round(sampleRate * (isFast ? 0.22 : 0.3));
  const buf = new Float32Array(len);
  let lp = 0;
  for (let i = 0; i < len; i += 1) {
    const t = i / sampleRate;
    const p = i / len;
    const noise = rng.next() * 2 - 1;
    const alpha = 0.08 + 0.32 * Math.sin(p * Math.PI);
    lp += (noise - lp) * alpha;
    const env = Math.sin(p * Math.PI);
    const sweepFreq = isFast ? 180 + 480 * Math.sin(p * Math.PI) : 140 + 260 * Math.sin(p * Math.PI);
    buf[i] = (lp * 0.8 + Math.sin(twoPi * sweepFreq * t) * 0.16) * env * 0.62;
  }
  return buf;
}

function resolvePackTransitionCue(transition: TransitionType, sfxPackId?: string): BuiltInSfxCue {
  const packNorm = (sfxPackId ?? '').trim().toLowerCase();
  if (packNorm.includes('papercut') || packNorm.includes('paper')) {
    return transition === 'whip-pan' ? 'whoosh-fast' : 'paper-flip';
  }
  if (packNorm.includes('diagram') || packNorm.includes('minimal') || packNorm.includes('editorial') || packNorm.includes('riso')) {
    return transition === 'color-flash' ? 'chime' : 'click';
  }
  if (packNorm.includes('diorama') || packNorm.includes('snappy')) {
    return transition === 'whip-pan' ? 'whoosh-fast' : transition === 'color-flash' ? 'spark' : 'pop';
  }
  if (packNorm.includes('noir') || packNorm.includes('ink')) {
    return transition === 'paper-wipe' ? 'paper-flip' : 'swoosh';
  }
  return transition === 'paper-wipe'
    ? 'paper-flip'
    : transition === 'color-flash'
      ? 'chime'
      : transition === 'whip-pan'
        ? 'whoosh-fast'
        : 'swoosh';
}

function resolvePackExplainerCue(sfxPackId?: string): BuiltInSfxCue {
  const packNorm = (sfxPackId ?? '').trim().toLowerCase();
  if (packNorm.includes('diagram') || packNorm.includes('minimal')) return 'click';
  if (packNorm.includes('papercut') || packNorm.includes('paper')) return 'paper-flip';
  if (packNorm.includes('diorama') || packNorm.includes('snappy')) return 'spark';
  return 'pop';
}

/**
 * Thu thập toàn bộ mốc SFX từ kịch bản (shot.sfx[]) và (nếu bật style.sfx) tự động gắn SFX chuyển cảnh/biểu đồ.
 */
export function collectTimelineSfxCues(params: {
  script: Script;
  timeline: Timeline;
  sfxEnabled: boolean;
  resolvedShots?: readonly MinimalResolvedShotForSfx[];
  sfxPackId?: string;
}): ScheduledSfxEvent[] {
  const events: ScheduledSfxEvent[] = [];
  const resById = new Map((params.resolvedShots ?? []).map((r) => [r.shotId, r]));

  for (let i = 0; i < params.timeline.shots.length; i += 1) {
    const tShot = params.timeline.shots[i]!;
    const shot = params.script.shots[i];
    if (!shot) continue;

    // 1. Các mốc SFX khai báo tường minh trong kịch bản v3.2
    for (const cue of shot.sfx ?? []) {
      events.push({
        cue: cue.cue,
        atMs: tShot.startMs + Math.max(0, cue.atMs),
        volume: cue.volume,
        source: 'script',
      });
    }

    if (!params.sfxEnabled) continue;

    // 2. SFX tự động cho chuyển cảnh (đặc biệt chuyển cảnh liên-look)
    const resolved = resById.get(shot.id);
    const tr = resolved?.effectiveTransition ?? shot.transition;
    if (i > 0 && tr !== 'cut') {
      const autoCue = resolvePackTransitionCue(tr, params.sfxPackId);
      events.push({
        cue: autoCue,
        atMs: tShot.startMs,
        volume: resolved?.isLookSwitch ? 0.55 : 0.36,
        source: 'auto-transition',
      });
    }

    // 3. SFX pop/click/spark nhẹ khi thẻ đồ họa giải thích xuất hiện
    if (shot.explainer) {
      events.push({
        cue: resolvePackExplainerCue(params.sfxPackId),
        atMs: tShot.startMs + 140,
        volume: 0.38,
        source: 'auto-explainer',
      });
    }
  }

  return events.sort((a, b) => a.atMs - b.atMs);
}
