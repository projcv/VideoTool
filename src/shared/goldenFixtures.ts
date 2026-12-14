import { generateCharacter } from '../character/poses';
import { DEFAULT_SETTINGS, STARTER_CHARACTERS, STARTER_SCRIPT } from './assets';
import { DEFAULT_PROJECT_STYLE, ScriptSchema, type Character, type Script } from './schemas';
import { buildSrt, buildTimeline, resolveStateAt } from './timeline';
import { resolveProjectStyles } from '../styles/resolver';

export interface GoldenFixture {
  id: string;
  label: string;
  characters: Character[];
  script: Script;
  sampleTimesMs: readonly number[];
}

export interface GoldenSceneSnapshot {
  fixtureId: string;
  totalDurationMs: number;
  totalFrames: number;
  shotCount: number;
  resolvedLooks: string[];
  srtChecksum: string;
  stateChecksum: string;
  samples: Array<{
    timeMs: number;
    shotId: string;
    lookId: string;
    camera: string;
    transition: string;
    charCount: number;
    activeText: string;
  }>;
}

export interface PixelToleranceOptions {
  maxChannelDiff?: number;
  maxMeanAbsError?: number;
}

export interface PixelDiffResult {
  passed: boolean;
  maxChannelDiff: number;
  meanAbsError: number;
  diffPixelRatio: number;
}

export interface GoldenWebGlFrameRecord {
  fixtureId: string;
  timeMs: number;
  hash: string;
  thumbWidth: number;
  thumbHeight: number;
  thumbBase64: string;
}

export interface GoldenWebGlBaseline {
  version: 'classic-golden-v1';
  createdAt: string;
  gpuVendor: string;
  gpuRenderer: string;
  gpuLabel: string;
  renderWidth: number;
  renderHeight: number;
  frames: GoldenWebGlFrameRecord[];
}

function fnv1aString(input: string): string {
  let hash = 2166136261 >>> 0;
  for (let i = 0; i < input.length; i += 1) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return (hash >>> 0).toString(16).padStart(8, '0');
}

/**
 * 3 kịch bản JSON chuẩn v3.1 cố định dùng làm bộ Golden Frames bất biến
 * để chứng minh gói classic không thay đổi sau mọi giai đoạn nâng cấp.
 */
export function createClassicGoldenFixtures(): GoldenFixture[] {
  const spaceHost = generateCharacter(
    { id: 'co-minh-thu', name: 'Cô Minh Thư', gender: 'female', hairStyle: 'bob', topStyle: 'dress-shirt' },
    3001,
  );
  const chuBay = generateCharacter(
    {
      id: 'chu-bay',
      name: 'Chú Bảy',
      gender: 'male',
      ageGroup: 'middle-aged',
      hairStyle: 'short-neat',
      facialHair: 'mustache',
      topStyle: 'tank-top',
      bottomStyle: 'shorts',
      footwearStyle: 'dep-to-ong',
    },
    3002,
  );
  const ongNoi = generateCharacter(
    {
      id: 'ong-noi',
      name: 'Ông Nội',
      gender: 'male',
      ageGroup: 'senior',
      hairStyle: 'receding',
      facialHair: 'long-beard',
      accessory: 'glasses',
      topStyle: 'ao-ba-ba',
      bottomStyle: 'long-pants',
      footwearStyle: 'dep-to-ong',
    },
    3003,
  );

  const spaceScript = ScriptSchema.parse({
    meta: {
      topic: 'Nguyên lý Trái Đất quay quanh Mặt Trời',
      language: 'vi',
      targetDurationMs: 62000,
      seed: 4101,
    },
    customBackgrounds: [
      {
        id: 'khong-gian-sao',
        label: 'Không gian sao',
        style: 'space',
        skyTop: '#020617',
        skyBottom: '#0F172A',
        wall: '#1E1B4B',
        floor: '#020617',
        accent: '#38BDF8',
        timeOfDay: 'night',
        subtitle: 'HỆ MẶT TRỜI',
      },
    ],
    customObjects: [],
    shots: [
      {
        id: 'SH001',
        title: 'Quỹ đạo Trái Đất',
        backgroundId: 'khong-gian-sao',
        characters: [
          {
            characterId: 'co-minh-thu',
            slot: 'left',
            facing: 'right',
            initialPose: 'point',
            initialEmotion: 'happy',
            scale: 1,
            motion: 'none',
            startAtMs: 0,
          },
        ],
        props: [
          {
            propId: 'earth',
            layer: 'mid',
            x: 540,
            y: 820,
            scale: 1.4,
            motion: 'orbit',
            orbitCenterX: 540,
            orbitCenterY: 820,
            orbitRadiusX: 180,
            orbitRadiusY: 95,
            selfSpin: true,
            startAtMs: 0,
          },
        ],
        lines: [
          {
            speaker: 'co-minh-thu',
            text: 'Trái Đất vừa tự quay quanh trục vừa chuyển động theo quỹ đạo quanh Mặt Trời.',
            emotion: 'happy',
            pose: 'point',
          },
        ],
        camera: 'zoom-in',
        transition: 'fade',
      },
      {
        id: 'SH002',
        title: 'Sơ đồ chu kỳ',
        backgroundId: 'studio-board',
        characters: [],
        props: [{ propId: 'gear', layer: 'mid', x: 240, y: 1260, scale: 0.9, motion: 'spin', startAtMs: 0 }],
        explainer: {
          type: 'counter',
          title: 'Chu kỳ quay quanh Mặt Trời',
          unit: 'ngày',
          items: [{ label: 'Một năm Trái Đất', value: 365, color: '#38BDF8' }],
        },
        lines: [
          {
            speaker: 'co-minh-thu',
            text: 'Một vòng quay hoàn chỉnh kéo dài khoảng ba trăm sáu mươi lăm ngày.',
            emotion: 'neutral',
            pose: 'talk',
          },
        ],
        camera: 'static',
        transition: 'slide',
      },
    ],
  });

  const vnVillageScript = ScriptSchema.parse({
    meta: {
      topic: 'Buổi sáng ở xóm nhỏ Việt Nam',
      language: 'vi',
      targetDurationMs: 62000,
      seed: 4202,
    },
    customBackgrounds: [],
    customObjects: [],
    shots: [
      {
        id: 'SH001',
        title: 'Trò chuyện đầu ngõ',
        backgroundId: 'cafe',
        characters: [
          {
            characterId: 'chu-bay',
            slot: 'left',
            facing: 'right',
            initialPose: 'talk',
            initialEmotion: 'happy',
            scale: 1,
            motion: 'walk-in-left',
            startAtMs: 0,
            durationMs: 900,
          },
          {
            characterId: 'ong-noi',
            slot: 'right',
            facing: 'left',
            initialPose: 'idle',
            initialEmotion: 'happy',
            scale: 1,
            motion: 'none',
            startAtMs: 0,
          },
        ],
        props: [{ propId: 'coffee-cup', layer: 'foreground', x: 540, y: 1240, scale: 0.95, motion: 'none', startAtMs: 0 }],
        lines: [
          {
            speaker: 'chu-bay',
            text: 'Chào ông, sáng nay trời mát quá, cháu mời ông ly trà nóng nhé!',
            emotion: 'happy',
            pose: 'talk',
          },
          {
            speaker: 'ong-noi',
            text: 'Cảm ơn chú Bảy, cứ ngồi xuống đây trò chuyện một chút cho vui.',
            emotion: 'happy',
            pose: 'talk',
          },
        ],
        camera: 'pan-left',
        transition: 'fade',
      },
    ],
  });

  return [
    {
      id: 'classic-finance-v31',
      label: 'Tài chính cá nhân (Starter v3.1)',
      characters: STARTER_CHARACTERS,
      script: STARTER_SCRIPT,
      sampleTimesMs: [0, 1800, 9500],
    },
    {
      id: 'classic-space-explainer-v31',
      label: 'Vũ trụ & Biểu đồ nguyên lý (v3.1)',
      characters: [spaceHost],
      script: spaceScript,
      sampleTimesMs: [0, 1200, 5200],
    },
    {
      id: 'classic-vn-village-v31',
      label: 'Nhân vật người Việt đa lứa tuổi (v3.1)',
      characters: [chuBay, ongNoi],
      script: vnVillageScript,
      sampleTimesMs: [0, 600, 3200],
    },
  ];
}

/**
 * Lớp chính (Vitest CLI): dựng snapshot tất định trạng thái cảnh, style đã giải mã và phụ đề SRT
 * cho một fixture v3.1 ở gói classic.
 */
export function buildGoldenSceneSnapshot(fixture: GoldenFixture): GoldenSceneSnapshot {
  const timeline = buildTimeline(fixture.script, {}, DEFAULT_SETTINGS);
  const resolvedStyles = resolveProjectStyles(fixture.script, DEFAULT_PROJECT_STYLE);
  const srt = buildSrt(timeline, fixture.characters);

  const samples = fixture.sampleTimesMs.map((rawTime) => {
    const timeMs = Math.min(Math.max(0, rawTime), Math.max(0, timeline.totalDurationMs - 1));
    const state = resolveStateAt(timeline, fixture.script, fixture.characters, timeMs);
    const shotStyle = state
      ? resolvedStyles.shots.find((s) => s.shotId === state.shot.id)
      : undefined;
    return {
      timeMs,
      shotId: state?.shot.id ?? 'NONE',
      lookId: shotStyle?.lookId ?? 'classic',
      camera: state?.camera ?? 'static',
      transition: state?.transition ?? 'cut',
      charCount: state?.characters.length ?? 0,
      activeText: state?.activeLine?.text ?? '',
    };
  });

  const payload = JSON.stringify({
    fixtureId: fixture.id,
    totalDurationMs: timeline.totalDurationMs,
    totalFrames: timeline.totalFrames,
    resolvedLooks: resolvedStyles.shots.map((s) => s.lookId),
    samples,
  });

  return {
    fixtureId: fixture.id,
    totalDurationMs: timeline.totalDurationMs,
    totalFrames: timeline.totalFrames,
    shotCount: fixture.script.shots.length,
    resolvedLooks: resolvedStyles.shots.map((s) => s.lookId),
    srtChecksum: fnv1aString(srt),
    stateChecksum: fnv1aString(payload),
    samples,
  };
}

/**
 * Thu nhỏ ảnh RGBA về kích thước thumbnail nhỏ gọn (mặc định 36×64) bằng lấy mẫu trung bình khối
 * để lưu đối chiếu sai số pixel khi hash WebGL khác nhau giữa các GPU/driver.
 */
export function downsampleRgbaThumbnail(
  rgba: Uint8Array,
  srcW: number,
  srcH: number,
  dstW = 36,
  dstH = 64,
): Uint8Array {
  const out = new Uint8Array(dstW * dstH * 4);
  for (let y = 0; y < dstH; y += 1) {
    const sy0 = Math.floor((y * srcH) / dstH);
    const sy1 = Math.max(sy0 + 1, Math.floor(((y + 1) * srcH) / dstH));
    for (let x = 0; x < dstW; x += 1) {
      const sx0 = Math.floor((x * srcW) / dstW);
      const sx1 = Math.max(sx0 + 1, Math.floor(((x + 1) * srcW) / dstW));
      let r = 0;
      let g = 0;
      let b = 0;
      let a = 0;
      let count = 0;
      for (let sy = sy0; sy < sy1; sy += 1) {
        for (let sx = sx0; sx < sx1; sx += 1) {
          const idx = (sy * srcW + sx) * 4;
          r += rgba[idx] ?? 0;
          g += rgba[idx + 1] ?? 0;
          b += rgba[idx + 2] ?? 0;
          a += rgba[idx + 3] ?? 255;
          count += 1;
        }
      }
      const dIdx = (y * dstW + x) * 4;
      const denom = Math.max(1, count);
      out[dIdx] = Math.round(r / denom);
      out[dIdx + 1] = Math.round(g / denom);
      out[dIdx + 2] = Math.round(b / denom);
      out[dIdx + 3] = Math.round(a / denom);
    }
  }
  return out;
}

/**
 * So sánh 2 buffer RGBA với ngưỡng sai số nhỏ (chống báo lỗi giả do làm tròn MSAA/GPU/driver khác nhau).
 */
export function compareRgbaFramesWithTolerance(
  actual: Uint8Array,
  expected: Uint8Array,
  options: PixelToleranceOptions = {},
): PixelDiffResult {
  const maxAllowedChannel = options.maxChannelDiff ?? 6;
  const maxAllowedMae = options.maxMeanAbsError ?? 1.5;

  if (actual.length !== expected.length || actual.length === 0) {
    return {
      passed: false,
      maxChannelDiff: 255,
      meanAbsError: 255,
      diffPixelRatio: 1,
    };
  }

  let maxDiff = 0;
  let totalAbsDiff = 0;
  let diffPixels = 0;
  const pixelCount = Math.floor(actual.length / 4);

  for (let i = 0; i < actual.length; i += 4) {
    const dr = Math.abs((actual[i] ?? 0) - (expected[i] ?? 0));
    const dg = Math.abs((actual[i + 1] ?? 0) - (expected[i + 1] ?? 0));
    const db = Math.abs((actual[i + 2] ?? 0) - (expected[i + 2] ?? 0));
    const localMax = Math.max(dr, dg, db);
    if (localMax > maxDiff) maxDiff = localMax;
    if (localMax > 0) diffPixels += 1;
    totalAbsDiff += dr + dg + db;
  }

  const meanAbsError = totalAbsDiff / Math.max(1, pixelCount * 3);
  const diffPixelRatio = diffPixels / Math.max(1, pixelCount);
  const passed = maxDiff <= maxAllowedChannel && meanAbsError <= maxAllowedMae;

  return {
    passed,
    maxChannelDiff: maxDiff,
    meanAbsError: Number(meanAbsError.toFixed(4)),
    diffPixelRatio: Number(diffPixelRatio.toFixed(4)),
  };
}
