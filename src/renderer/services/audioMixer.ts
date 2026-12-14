import {
  mixProjectAudioPcm48k,
  SHARED_AUDIO_SAMPLE_RATE,
  type DuckingQaMetrics,
  type VoiceClipInput,
} from '../../shared/audio';
import { DEFAULT_PROJECT_STYLE, type Project, type Timeline } from '../../shared/schemas';
import { resolveProjectStyles } from '../../styles';
import { studioApi } from './apiClient';

/**
 * Trộn toàn bộ tệp WAV từng câu thoại + nhạc nền tất định (auto-ducking) + SFX
 * bằng bộ trộn dùng chung 48kHz (`src/shared/audio`), khớp tuyệt đối với bản xuất FFmpeg phía máy chủ.
 */
export async function buildMixedPreviewWav(
  project: Project,
  timeline: Timeline,
): Promise<{
  blob: Blob;
  url: string;
  hasVoice: boolean;
  hasMusic: boolean;
  sfxCount: number;
  sampleRate: number;
  duckingMetrics: DuckingQaMetrics;
}> {
  const voiceClips: VoiceClipInput[] = [];

  // 1. Tải toàn bộ tệp WAV thoại hiện có dưới dạng byte thuần (giải mã bằng bộ giải mã dùng chung)
  for (const shot of timeline.shots) {
    for (const line of shot.lines) {
      const meta = project.audioMap[line.key];
      if (!meta) continue;
      try {
        const res = await fetch(studioApi.audioUrl(project.id, meta.fileName));
        if (!res.ok) continue;
        const arrBuf = await res.arrayBuffer();
        voiceClips.push({
          startMs: line.startMs,
          wavBytes: new Uint8Array(arrBuf),
        });
      } catch {
        // Bỏ qua câu thoại lỗi đọc
      }
    }
  }

  const projectStyle = project.style ?? DEFAULT_PROJECT_STYLE;
  const resolvedStyles = resolveProjectStyles(project.script, projectStyle);
  const musicPackId =
    project.settings.musicId === 'none'
      ? 'none'
      : (projectStyle.music?.pack ?? project.settings.musicId);

  const mixed = mixProjectAudioPcm48k({
    script: project.script,
    timeline,
    voiceClips,
    musicPackId,
    musicVolume: project.settings.musicVolume,
    musicSeed: projectStyle.music?.seed ?? project.script.meta.seed,
    sfxEnabled: Boolean(projectStyle.sfx),
    resolvedShots: resolvedStyles.shots,
    sampleRate: SHARED_AUDIO_SAMPLE_RATE,
  });

  const blob = new Blob([mixed.wavBytes.buffer as ArrayBuffer], { type: 'audio/wav' });
  const url = URL.createObjectURL(blob);
  return {
    blob,
    url,
    hasVoice: mixed.hasVoice,
    hasMusic: mixed.hasMusic,
    sfxCount: mixed.sfxEvents.length,
    sampleRate: mixed.sampleRate,
    duckingMetrics: mixed.duckingMetrics,
  };
}
