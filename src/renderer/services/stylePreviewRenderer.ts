import { DeterministicFrameRenderer } from '../../render/frameRenderer';
import { DEFAULT_SETTINGS, STARTER_CHARACTERS } from '../../shared/assets';
import {
  ScriptSchema,
  type CameraMove,
  type CaptionStyle,
  type Script,
} from '../../shared/schemas';
import { buildTimeline } from '../../shared/timeline';
import { defaultStyleRegistry, normalizeStylePackId, resolveProjectStyles } from '../../styles';

export type PreviewCardCategory = 'look' | 'caption' | 'camera';

const PREVIEW_W = 180;
const PREVIEW_H = 320;

const previewCache = new Map<string, string>();
let inflightBatch: Promise<Record<string, string>> | null = null;

function buildSamplePreviewScript(cameraMove: CameraMove, showBubble: boolean): Script {
  return ScriptSchema.parse({
    version: '3.2',
    meta: {
      topic: 'Cảnh mẫu xem trước phong cách',
      language: 'vi',
      targetDurationMs: 6000,
      seed: 2026,
    },
    shots: [
      {
        id: 'SH001',
        title: 'Khung mẫu Style Preview',
        backgroundId: 'living-room',
        characters: [
          {
            characterId: STARTER_CHARACTERS[0]!.id,
            slot: 'left',
            facing: 'right',
            initialPose: 'talk',
            initialEmotion: 'happy',
            scale: 1,
            motion: 'none',
            startAtMs: 0,
          },
        ],
        props: [
          {
            propId: 'piggy-bank',
            layer: 'mid',
            x: 800,
            y: 1260,
            scale: 1.05,
            motion: 'float',
            startAtMs: 0,
          },
        ],
        explainer: {
          type: 'counter',
          title: 'Lãi kép sau 5 năm',
          unit: 'tr',
          items: [{ label: 'Tích lũy', value: 125, color: '#38BDF8' }],
        },
        lines: [
          {
            speaker: STARTER_CHARACTERS[0]!.id,
            text: 'Tiết kiệm đều đặn tạo nên khác biệt lớn!',
            emotion: 'happy',
            pose: 'point',
          },
        ],
        camera: cameraMove,
        transition: 'cut',
        showSpeechBubble: showBubble,
      },
    ],
  });
}

function captionIdToPreset(packId: string): CaptionStyle {
  const norm = normalizeStylePackId(packId).replace(/^caption-/, '');
  const allowed: CaptionStyle[] = [
    'bold-outline',
    'classic-box',
    'minimal-bar',
    'karaoke',
    'paper-tag',
    'math-plate',
  ];
  return (allowed as string[]).includes(norm) ? (norm as CaptionStyle) : 'bold-outline';
}

export function getCachedStylePreviews(): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [k, v] of previewCache.entries()) {
    out[k] = v;
  }
  return out;
}

/**
 * Kết xuất hàng loạt ảnh thumbnail xem trước thật từ DeterministicFrameRenderer (PixiJS v8)
 * bằng DUY NHẤT 1 instance WebGL gọn (180×320) rồi hủy ngay để bảo vệ VRAM 4GB.
 */
export async function renderStyleGalleryPreviews(): Promise<Record<string, string>> {
  const looks = defaultStyleRegistry.listLooks();
  const captions = defaultStyleRegistry.listByKind('caption');
  const cameras = defaultStyleRegistry.listByKind('camera');

  const expectedKeys = [
    ...looks.map((l) => `look:${l.manifest.id}`),
    ...captions.map((c) => `caption:${c.id}`),
    ...cameras.map((cam) => `camera:${cam.id}`),
  ];

  if (expectedKeys.every((k) => previewCache.has(k))) {
    return getCachedStylePreviews();
  }

  if (inflightBatch) {
    return inflightBatch;
  }

  inflightBatch = (async () => {
    const renderer = new DeterministicFrameRenderer();
    try {
      const canvas = await renderer.init({ width: PREVIEW_W, height: PREVIEW_H });
      const baseScript = buildSamplePreviewScript('static', true);
      const baseTimeline = buildTimeline(baseScript, {}, DEFAULT_SETTINGS);
      const sampleTimeMs = Math.min(1800, Math.round(baseTimeline.totalDurationMs * 0.52));

      // 1. Render real previews for every registered LookAdapter
      for (const look of looks) {
        const key = `look:${look.manifest.id}`;
        if (previewCache.has(key)) continue;
        const resolved = resolveProjectStyles(baseScript, {
          primaryLook: look.manifest.id,
          allowedLooks: [look.manifest.id],
          maxLooks: 3,
          topicPack: 'personal-finance',
          storyFormula: 'problem-agitate-solve',
          camera: 'camera-static-clean',
          caption: `caption-${look.defaultCaptionStyle}`,
          music: { pack: 'music-lofi-daily', volume: 0.16, seed: 1 },
          sfx: false,
          paletteHarmony: 'inherit-primary',
          sceneQuality: 'standard',
          autoDirect: false,
        });
        renderer.renderAtTime(sampleTimeMs, baseTimeline, baseScript, STARTER_CHARACTERS, {
          showSafeArea: false,
          captionsEnabled: true,
          captionStyle: look.defaultCaptionStyle,
          showShotCodeHud: false,
          seed: baseScript.meta.seed,
          frameIndex: 54,
          resolvedShotStyle: resolved.shots[0],
        });
        previewCache.set(key, canvas.toDataURL('image/png'));
      }

      // 2. Render real previews for every Caption pack (hide speech bubble so caption shines clearly)
      const captionScript = buildSamplePreviewScript('static', false);
      const captionTimeline = buildTimeline(captionScript, {}, DEFAULT_SETTINGS);
      for (const capPack of captions) {
        const key = `caption:${capPack.id}`;
        if (previewCache.has(key)) continue;
        const capStyle = captionIdToPreset(capPack.id);
        renderer.renderAtTime(sampleTimeMs, captionTimeline, captionScript, STARTER_CHARACTERS, {
          showSafeArea: false,
          captionsEnabled: true,
          captionStyle: capStyle,
          showShotCodeHud: false,
          seed: captionScript.meta.seed,
          frameIndex: 54,
        });
        previewCache.set(key, canvas.toDataURL('image/png'));
      }

      // 3. Render real previews for every Camera pack at mid-shot framing
      for (const camPack of cameras) {
        const key = `camera:${camPack.id}`;
        if (previewCache.has(key)) continue;
        const sampleMove = (typeof camPack.params.sampleMove === 'string'
          ? camPack.params.sampleMove
          : 'static') as CameraMove;
        const camScript = buildSamplePreviewScript(sampleMove, false);
        const camTimeline = buildTimeline(camScript, {}, DEFAULT_SETTINGS);
        const camTimeMs = Math.round(camTimeline.totalDurationMs * 0.72);
        renderer.renderAtTime(camTimeMs, camTimeline, camScript, STARTER_CHARACTERS, {
          showSafeArea: true,
          captionsEnabled: false,
          captionStyle: 'bold-outline',
          showShotCodeHud: false,
          seed: camScript.meta.seed,
          frameIndex: 72,
        });
        previewCache.set(key, canvas.toDataURL('image/png'));
      }

      return getCachedStylePreviews();
    } finally {
      renderer.destroy();
      inflightBatch = null;
    }
  })();

  return inflightBatch;
}
