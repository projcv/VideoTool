import { getPackById } from '../../packs';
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

  const activePackId = project.packId ?? project.script.packId;
  const activePack = activePackId ? getPackById(activePackId) : undefined;
  const projectStyle = project.style ?? DEFAULT_PROJECT_STYLE;
  const resolvedStyles = resolveProjectStyles(project.script, projectStyle);
  const isLocalMusic = project.settings.musicId.startsWith('local-music:');
  let customMusicWavBytes: Uint8Array | undefined;
  if (isLocalMusic) {
    const fileName = project.settings.musicId.slice('local-music:'.length);
    if (fileName) {
      try {
        const res = await fetch(studioApi.localMusicWavUrl(fileName));
        if (res.ok) {
          customMusicWavBytes = new Uint8Array(await res.arrayBuffer());
        }
      } catch {
        customMusicWavBytes = undefined;
      }
    }
  }
  const musicPackId =
    project.settings.musicId === 'none'
      ? 'none'
      : isLocalMusic
        ? project.settings.musicId
        : (projectStyle.music?.pack ??
          (project.settings.musicId && project.settings.musicId !== 'auto'
            ? project.settings.musicId
            : activePack?.audio.bgmMood) ??
          project.settings.musicId);

  const mixed = mixProjectAudioPcm48k({
    script: project.script,
    timeline,
    voiceClips,
    musicPackId,
    musicVolume: project.settings.musicVolume,
    musicSeed: projectStyle.music?.seed ?? project.script.meta.seed,
    sfxEnabled: Boolean(projectStyle.sfx || activePack?.audio.sfxPackId),
    resolvedShots: resolvedStyles.shots,
    sampleRate: SHARED_AUDIO_SAMPLE_RATE,
    customMusicWavBytes,
    trimSilenceMs: activePack?.audio.trimSilenceMs,
    sfxPackId: activePack?.audio.sfxPackId,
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
