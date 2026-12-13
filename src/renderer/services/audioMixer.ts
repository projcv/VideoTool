import { createPrng, hashStringToSeed } from '../../shared/prng';
import type { Project, Timeline } from '../../shared/schemas';
import { encodePcm16ToWav } from '../../shared/wav';
import { studioApi } from './apiClient';

/**
 * Trộn toàn bộ tệp WAV từng câu thoại + nhạc nền (có tự động giảm âm lượng khi có lời thoại)
 * thành một tệp WAV thống nhất 48kHz để phát đồng bộ trên Preview Tab và xuất video phía trình duyệt.
 */
export async function buildMixedPreviewWav(
  project: Project,
  timeline: Timeline,
): Promise<{ blob: Blob; url: string; hasVoice: boolean; sampleRate: number }> {
  const sampleRate = 24000; // Cân bằng chất lượng rõ và tốc độ trộn mượt trên trình duyệt
  const totalSamples = Math.max(sampleRate, Math.ceil((timeline.totalDurationMs / 1000) * sampleRate));
  const mixFloat = new Float32Array(totalSamples);
  const voiceMask = new Float32Array(totalSamples);

  const audioCtx = new OfflineAudioContext(1, totalSamples, sampleRate);
  let hasVoice = false;

  // 1. Tải và đặt từng câu WAV vào đúng mốc startMs tuyệt đối
  for (const shot of timeline.shots) {
    for (const line of shot.lines) {
      const meta = project.audioMap[line.key];
      if (!meta) continue;
      try {
        const res = await fetch(studioApi.audioUrl(project.id, meta.fileName));
        if (!res.ok) continue;
        const arrBuf = await res.arrayBuffer();
        const decoded = await audioCtx.decodeAudioData(arrBuf.slice(0));
        const srcData = decoded.getChannelData(0);
        const ratio = decoded.sampleRate / sampleRate;
        const startIdx = Math.max(0, Math.round((line.startMs / 1000) * sampleRate));
        const targetLen = Math.floor(srcData.length / ratio);

        for (let i = 0; i < targetLen; i += 1) {
          const dstIdx = startIdx + i;
          if (dstIdx >= totalSamples) break;
          const srcIdx = Math.min(srcData.length - 1, Math.floor(i * ratio));
          const sample = srcData[srcIdx] ?? 0;
          mixFloat[dstIdx] = (mixFloat[dstIdx] ?? 0) + sample;
          voiceMask[dstIdx] = 1;
        }
        hasVoice = true;
      } catch {
        // Bỏ qua câu thoại lỗi đọc
      }
    }
  }

  // 2. Thêm nhạc nền tổng hợp tất định kèm ducking mượt dưới giọng nói
  const musicId = project.settings.musicId;
  const musicVol = project.settings.musicVolume;
  if (musicId !== 'none' && musicVol > 0.01) {
    const rng = createPrng(hashStringToSeed(`${musicId}:${project.script.meta.seed}`));
    const chords =
      musicId === 'upbeat-story'
        ? [
            [293.66, 369.99, 440],
            [246.94, 293.66, 369.99],
            [196, 246.94, 293.66],
            [220, 277.18, 329.63],
          ]
        : [
            [261.63, 329.63, 392],
            [220, 261.63, 329.63],
            [174.61, 220, 261.63],
            [196, 246.94, 293.66],
          ];
    const bpm = musicId === 'upbeat-story' ? 112 : musicId === 'calm-finance' ? 78 : 88;
    const barSec = (60 / bpm) * 4;
    const fadeSamples = Math.min(totalSamples / 4, sampleRate * 1.2);
    const jitter = rng.range(0.998, 1.002);

    let duckGain = 1.0;
    for (let i = 0; i < totalSamples; i += 1) {
      // Giảm xuống 28% khi đang có lời thoại (sidechain ducking mượt)
      const targetDuck = (voiceMask[i] ?? 0) > 0.5 ? 0.28 : 1.0;
      duckGain += (targetDuck - duckGain) * 0.0025;

      const t = i / sampleRate;
      const chord = chords[Math.floor(t / barSec) % chords.length]!;
      const beatPhase = (t % (60 / bpm)) / (60 / bpm);
      const env = Math.exp(-beatPhase * 2.2) * 0.55 + 0.45;

      let mVal = 0;
      for (const freq of chord) {
        mVal += Math.sin(2 * Math.PI * freq * jitter * t) * 0.14;
      }
      mVal += Math.sin(2 * Math.PI * (chord[0]! / 2) * t) * 0.16 * env;

      let fade = 1;
      if (i < fadeSamples) fade = i / fadeSamples;
      else if (i > totalSamples - fadeSamples) fade = Math.max(0, (totalSamples - i) / fadeSamples);

      mixFloat[i] = (mixFloat[i] ?? 0) + mVal * musicVol * duckGain * fade;
    }
  }

  // 3. Chống méo tiếng nhẹ (soft limiter) và đóng gói WAV 16-bit
  const pcm = new Int16Array(totalSamples);
  for (let i = 0; i < totalSamples; i += 1) {
    const v = Math.tanh((mixFloat[i] ?? 0) * 0.95);
    pcm[i] = Math.round(v * 32000);
  }

  const wavBytes = encodePcm16ToWav(pcm, sampleRate);
  const blob = new Blob([wavBytes.buffer as ArrayBuffer], { type: 'audio/wav' });
  const url = URL.createObjectURL(blob);
  return { blob, url, hasVoice, sampleRate };
}
