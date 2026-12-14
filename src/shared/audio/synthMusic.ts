import { createPrng, hashStringToSeed } from '../prng';

export const SHARED_AUDIO_SAMPLE_RATE = 48000;

export type MusicMoodId =
  | 'lofi-daily'
  | 'upbeat-story'
  | 'warm-ambient'
  | 'minimal-pulse'
  | 'dramatic-tension'
  | 'none';

export function normalizeMusicMoodId(rawId?: string): MusicMoodId {
  const clean = (rawId ?? '').trim().toLowerCase().replace(/^music[.-]/, '').replace(/[._\s]+/g, '-');
  if (clean === 'none' || clean === '') return 'none';
  if (clean === 'upbeat-story') return 'upbeat-story';
  if (clean === 'warm-ambient' || clean === 'calm-finance') return 'warm-ambient';
  if (clean === 'minimal-pulse') return 'minimal-pulse';
  if (clean === 'dramatic-tension') return 'dramatic-tension';
  return 'lofi-daily';
}

interface MusicMoodSpec {
  bpm: number;
  chords: number[][];
  arpGain: number;
  bassGain: number;
  padGain: number;
  pulseGain: number;
}

const MOOD_SPECS: Record<Exclude<MusicMoodId, 'none'>, MusicMoodSpec> = {
  'lofi-daily': {
    bpm: 86,
    chords: [
      [261.63, 329.63, 392.0, 493.88], // Cmaj7
      [220.0, 261.63, 329.63, 392.0], // Am7
      [174.61, 220.0, 261.63, 329.63], // Fmaj7
      [196.0, 246.94, 293.66, 349.23], // G7
    ],
    arpGain: 0.08,
    bassGain: 0.17,
    padGain: 0.11,
    pulseGain: 0.035,
  },
  'upbeat-story': {
    bpm: 112,
    chords: [
      [293.66, 369.99, 440.0], // D
      [246.94, 293.66, 369.99], // Bm
      [196.0, 246.94, 293.66], // G
      [220.0, 277.18, 329.63], // A
    ],
    arpGain: 0.12,
    bassGain: 0.18,
    padGain: 0.1,
    pulseGain: 0.055,
  },
  'warm-ambient': {
    bpm: 74,
    chords: [
      [220.0, 261.63, 329.63], // Am
      [174.61, 220.0, 261.63], // F
      [261.63, 329.63, 392.0], // C
      [196.0, 246.94, 293.66], // G
    ],
    arpGain: 0.045,
    bassGain: 0.15,
    padGain: 0.14,
    pulseGain: 0.012,
  },
  'minimal-pulse': {
    bpm: 102,
    chords: [
      [261.63, 311.13, 392.0], // Cm
      [233.08, 293.66, 349.23], // Bb
      [207.65, 261.63, 311.13], // Ab
      [196.0, 246.94, 293.66], // G
    ],
    arpGain: 0.13,
    bassGain: 0.16,
    padGain: 0.08,
    pulseGain: 0.06,
  },
  'dramatic-tension': {
    bpm: 96,
    chords: [
      [146.83, 220.0, 261.63, 349.23], // Dm7 trầm kịch tính
      [116.54, 174.61, 233.08, 293.66], // Bbmaj
      [196.0, 233.08, 293.66, 349.23], // Gm7
      [164.81, 220.0, 277.18, 329.63], // A7 dẫn căng thẳng
    ],
    arpGain: 0.095,
    bassGain: 0.21,
    padGain: 0.125,
    pulseGain: 0.07,
  },
};

/**
 * Tổng hợp nhạc nền hoàn toàn tất định bằng sóng âm thuần TypeScript (48 kHz mono Float32).
 * Không dùng asset bên ngoài nên không vướng bản quyền và khớp tuyệt đối giữa trình duyệt & máy chủ.
 */
export function synthesizeDeterministicMusic(params: {
  musicPackId: string;
  durationMs: number;
  seed: number;
  sampleRate?: number;
}): Float32Array {
  const sampleRate = params.sampleRate ?? SHARED_AUDIO_SAMPLE_RATE;
  const totalSamples = Math.max(sampleRate, Math.ceil((params.durationMs / 1000) * sampleRate));
  const out = new Float32Array(totalSamples);

  const mood = normalizeMusicMoodId(params.musicPackId);
  if (mood === 'none') return out;

  const spec = MOOD_SPECS[mood];
  const rng = createPrng(hashStringToSeed(`music:${mood}:${params.seed}`));
  const detune = rng.range(0.9985, 1.0015);
  const arpOrder = [0, 1, 2, 1, 0, 2, 1, 2];
  const beatSec = 60 / spec.bpm;
  const barSec = beatSec * 4;
  const eighthSec = beatSec * 0.5;
  const fadeSamples = Math.min(Math.floor(totalSamples / 4), Math.round(sampleRate * 1.1));
  const twoPi = Math.PI * 2;

  for (let i = 0; i < totalSamples; i += 1) {
    const t = i / sampleRate;
    const barIdx = Math.floor(t / barSec);
    const chord = spec.chords[barIdx % spec.chords.length]!;
    const beatPos = (t % beatSec) / beatSec;
    const eighthIdx = Math.floor(t / eighthSec);
    const eighthPos = (t % eighthSec) / eighthSec;

    // 1. Lớp hợp âm nền ấm áp (pad)
    let pad = 0;
    for (let c = 0; c < chord.length; c += 1) {
      const freq = chord[c]! * detune;
      pad += Math.sin(twoPi * freq * t) * (1 / chord.length);
    }
    const padEnv = 0.72 + 0.28 * Math.sin(twoPi * (t / barSec));

    // 2. Bass ấm theo nhịp phách
    const bassFreq = chord[0]! * 0.5;
    const bassEnv = Math.exp(-beatPos * 2.4) * 0.62 + 0.38;
    const bass =
      (Math.sin(twoPi * bassFreq * t) * 0.8 + Math.sin(twoPi * bassFreq * 2 * t) * 0.2) * bassEnv;

    // 3. Arpeggio / pluck tinh tế tạo nhịp kể chuyện
    const arpNote = chord[arpOrder[eighthIdx % arpOrder.length]! % chord.length]! * 2;
    const arpEnv = Math.exp(-eighthPos * 6.5);
    const arp = Math.sin(twoPi * arpNote * detune * t) * arpEnv;

    // 4. Nhịp gõ siêu nhẹ hoàn toàn tất định theo bước nhịp beatPos
    const kickEnv = Math.exp(-beatPos * 22);
    const kickFreq = 58 + 72 * kickEnv;
    const pulse = Math.sin(twoPi * kickFreq * beatPos * beatSec) * kickEnv;

    let sample =
      pad * spec.padGain * padEnv +
      bass * spec.bassGain +
      arp * spec.arpGain +
      pulse * spec.pulseGain;

    // Fade in / fade out mượt ở hai đầu video
    let fade = 1;
    if (i < fadeSamples) fade = i / Math.max(1, fadeSamples);
    else if (i > totalSamples - fadeSamples) {
      fade = Math.max(0, (totalSamples - i) / Math.max(1, fadeSamples));
    }

    sample *= fade;
    out[i] = Math.max(-0.9, Math.min(0.9, sample));
  }

  return out;
}
