import type {
  Character,
  Project,
  ProjectStyleConfig,
  Script,
  Shot,
  Timeline,
} from './schemas';
import { validateSceneLogic, type SceneLogicWarning } from '../scene/sceneValidator';

export type ProductionProfileId = 'general-shorts' | 'boong-storytelling' | 'explainer-top-n';

export interface ProductionProfile {
  id: ProductionProfileId;
  name: string;
  badge: string;
  shortDescription: string;
  tone: string;
  targetFormat: string;
  shotPacingLabel: string;
  minShotSec: number;
  maxShotSec: number;
  recommendedSceneQuality: 'standard' | 'enhanced';
  recommendedAutoDirect: boolean;
  defaultPronunciationMap: Record<string, string>;
  livingWorldHint: string;
  actingRule: string;
  forbiddenRules: string[];
  promptDirectives: string[];
}

export const PRODUCTION_PROFILES: Record<ProductionProfileId, ProductionProfile> = {
  'general-shorts': {
    id: 'general-shorts',
    name: 'Tiêu chuẩn Cartoon Studio',
    badge: '4 Luật Đạo diễn',
    shortDescription:
      'Áp dụng đầy đủ Core của skill cartoon-studio-production: hợp đồng hình ảnh từng câu, thế giới sống 3D, chiều sâu 3 lớp và nhịp cắt đa góc.',
    tone: 'Gần gũi, mạch lạc, sinh động, đọc rõ ngay trên màn hình điện thoại.',
    targetFormat: 'Shorts 9:16 (1080×1920, 60–90s)',
    shotPacingLabel: '2.5–6 giây/cảnh',
    minShotSec: 2.0,
    maxShotSec: 8.5,
    recommendedSceneQuality: 'enhanced',
    recommendedAutoDirect: true,
    defaultPronunciationMap: { Boong: 'Bong' },
    livingWorldHint: 'Cảnh ngoại cảnh có người đi lại hậu cảnh, chim bay, lá/bụi bay, phương tiện qua lại.',
    actingRule: 'Chân bám đất khi nói/giật mình; không vật cầm lơ lửng; không dùng bounce/hop ở nhịp buồn.',
    forbiddenRules: [
      'Không lặp ≥ 3 cảnh liên tiếp cùng cỡ cảnh, góc máy và máy tĩnh.',
      'Không để lời thoại nhắc vật thể/hành động cụ thể mà khung hình không hiển thị.',
      'Không để bản đồ phát âm TTS làm sai chính tả phụ đề hoặc tiêu đề.',
      'Không nhồi lời thoại vượt quá 220 từ/phút hoặc quá thưa dưới 85 từ/phút.',
    ],
    promptDirectives: [
      'Tuân thủ trọn vẹn 4 Luật Đạo diễn (cartoon-studio-production):',
      '  • Luật 1 (Hợp đồng hình ảnh): mỗi câu thoại phải gắn hành động nhân vật, đạo cụ (props/customObjects) hoặc sơ đồ explainer hiển thị đúng điều đang nói.',
      '  • Luật 2 (Thế giới sống): ưu tiên sceneQuality="enhanced" (3D chiều sâu) và thêm đạo cụ/thời tiết phù hợp ở cảnh ngoại cảnh; cấm sân khấu trống với 2 nhân vật đứng yên.',
      '  • Luật 3 (Chiều sâu 3 lớp thật): tận dụng bối cảnh 3D nhiều tầng, thêm vật khung tiền cảnh (layer="foreground") khi hợp lý để tạo parallax rõ rệt.',
      '  • Luật 4 (Nhịp cắt đa góc): luân phiên shotSize (establishing/wide/medium/close-up), cameraAngle (eye-level/low-angle/high-angle) và camera; tuyệt đối không lặp 3 cảnh liên tiếp cùng bố cục tĩnh.',
      '  • Diễn xuất chạm đất & 180°: giữ vị trí trái/phải nhân vật nhất quán trong cùng bối cảnh, hai nhân vật đối thoại quay mặt vào nhau, cấm bounce/hop ở cảnh xúc động hoặc buồn.',
      '  • Tốc độ lời thoại chuẩn 85–220 từ/phút (vùng vàng 120–165 từ/phút): viết câu ngắn gọn ~8–18 từ, có dấu phẩy/chấm ngắt nghỉ tự nhiên để giọng đọc chậm rãi, rõ chữ.',
      '  • Cấu trúc Mở đầu & Kết thúc bắt buộc: SH001 có lời chào/giới thiệu chủ đề ngắn gọn ngay 2–3 giây đầu; cảnh cuối cùng kết thúc bằng câu chốt + lời kêu gọi "đăng ký kênh để đón xem tập mới nhất".',
    ],
  },
  'boong-storytelling': {
    id: 'boong-storytelling',
    name: 'Kể chuyện & Văn học (Boong Style)',
    badge: 'Phụ lục B',
    shortDescription:
      'Pha hài duyên dáng, ngôn từ hiện đại nhưng giữ trọn giá trị nhân văn nguyên tác; diễn xuất tiết chế ở nhịp bi kịch; bản đồ phát âm Boong → Bong.',
    tone: 'Dí dỏm, ấm áp, hiện đại nhưng sâu lắng ở nhịp nhân văn; kết thúc bằng góc nhìn đọng lại và câu hỏi kéo bình luận.',
    targetFormat: 'Highlight Shorts 9:16 (45–75s) hoặc Kể chuyện đầy đủ',
    shotPacingLabel: '3–6 giây/cảnh',
    minShotSec: 2.2,
    maxShotSec: 8.0,
    recommendedSceneQuality: 'enhanced',
    recommendedAutoDirect: true,
    defaultPronunciationMap: { Boong: 'Bong' },
    livingWorldHint: 'Cảnh làng quê/chợ/phố có dân làng hậu cảnh, đàn chim/quạ bay, bụi nắng và lá bay.',
    actingRule:
      'Diễn xuất tiết chế (Restrained Literary Acting): nhịp buồn/nhân văn chỉ dùng emotion sad/worried/neutral, tuyệt đối không slapstick hoặc bounce/hop.',
    forbiddenRules: [
      'Cấm hài quá đà hoặc phép màu phi thực tế ở cảnh bi kịch/nhân văn.',
      'Bắt buộc áp bản đồ phát âm Boong → Bong cho TTS, giữ nguyên chữ Boong trong phụ đề.',
      'Không cắt vụn mạch truyện làm mất cao trào; luôn có mở đầu giới thiệu/hook trong 2 giây đầu.',
      'Không viết mật độ thoại ngoài chuẩn 85–220 từ/phút khiến giọng đọc bị gấp hoặc rời rạc.',
    ],
    promptDirectives: [
      'Áp dụng Hồ sơ Kể chuyện & Văn học (Phụ lục B — Boong Style):',
      '  • Mở đầu giới thiệu & Hook trong 2–3 giây đầu (SH001): chào ngắn gọn, giới thiệu chủ đề và nêu thẳng tình huống đắt giá hoặc câu hỏi gợi tò mò.',
      '  • Tốc độ lời thoại chuẩn 85–220 từ/phút (vùng vàng 120–165 từ/phút): ngắt câu tự nhiên để giọng kể trầm ấm, chậm rãi và rõ chữ.',
      '  • Trung thực hình ảnh theo nghĩa đen từng câu thoại (Luật 1): nhắc tới bát cháo, chiếc xe đẩy, con đường làng, mái ngói... phải dựng rõ đạo cụ/bối cảnh tương ứng.',
      '  • Diễn xuất tiết chế ở nhịp bi kịch/nhân văn: dùng emotion sad/worried/neutral và pose idle/think/talk chạm đất, CẤM dùng motion bounce/hop/spin trong cảnh xúc động.',
      '  • Chuyển sắc ánh sáng mạnh khi đổi không gian hoặc tâm trạng (timeOfDay: day ↔ sunset ↔ night) kèm đa góc máy (establishing → wide → medium → close-up).',
      '  • Kết thúc bằng một góc nhìn đọng lại + lời kêu gọi "đăng ký kênh để đón xem tập mới nhất"; giữ nguyên chính tả "Boong" trong thoại/phụ đề (bộ TTS tự đọc thành "Bong").',
    ],
  },
  'explainer-top-n': {
    id: 'explainer-top-n',
    name: 'Giải thích nhanh / Top N Shorts',
    badge: 'Nhịp cao',
    shortDescription:
      'Nhịp cắt nhanh, mỗi mệnh đề khớp đạo cụ/biểu đồ 3D theo nghĩa đen, luân phiên Stick-Sticker/3D và Explainer trực quan.',
    tone: 'Sắc bén, dí dỏm, so sánh hiện đại dễ hiểu, luôn có plot twist hoặc điểm nhấn bất ngờ.',
    targetFormat: 'Shorts 9:16 (60–75s, nhịp cắt nhanh)',
    shotPacingLabel: '2.5–5 giây/cảnh',
    minShotSec: 1.8,
    maxShotSec: 7.0,
    recommendedSceneQuality: 'enhanced',
    recommendedAutoDirect: true,
    defaultPronunciationMap: { Boong: 'Bong' },
    livingWorldHint: 'Mỗi mục/bước giải thích có đạo cụ nhận diện riêng (glow/motion) hoặc bối cảnh 3D chuyên biệt.',
    actingRule: 'Nhân vật chỉ điểm (point), giải thích rõ ràng; kết hợp cận cảnh vật thể/biểu đồ để đọc rõ trên điện thoại.',
    forbiddenRules: [
      'Cấm cảnh đứng nói chung chung không có đạo cụ hoặc biểu đồ minh họa đi kèm.',
      'Không nhồi quá 5 mục trong 1 explainer block; chữ ngắn gọn dưới 2 dòng.',
      'Không đẩy tốc độ lời thoại vượt quá 220 từ/phút hoặc tụt dưới 85 từ/phút.',
    ],
    promptDirectives: [
      'Áp dụng Hồ sơ Giải thích nhanh / Top N Shorts (Trung thực từng mệnh đề):',
      '  • Mở đầu giới thiệu (SH001) ngắn gọn, nêu ngay chủ đề và điều hấp dẫn khán giả sắp khám phá; cảnh cuối cùng kết thúc bằng câu chốt + lời kêu gọi "đăng ký kênh để đón xem tập mới nhất".',
      '  • Tốc độ lời thoại chuẩn 85–220 từ/phút (khuyên dùng 120–165 từ/phút) để lời giải thích chậm rãi, rõ ràng, không bị đọc lướt.',
      '  • Mỗi câu thoại/mệnh đề phải gắn đúng 1 hình ảnh/đạo cụ/biểu đồ (props, customObjects, explainer) xuất hiện đúng nhịp nói — cấm cảnh nói suông.',
      '  • Luân phiên cảnh nhân vật (shotSize: medium/close-up) với cảnh minh họa nguyên lý (0 nhân vật + explainer hoặc đạo cụ glow/motion).',
      '  • Đổi góc máy và bối cảnh rõ rệt giữa các mục đếm ngược hoặc các bước nguyên lý (Luật 4); bật sceneQuality="enhanced" để có chiều sâu 3D.',
      '  • Mọi số liệu hoặc sự kiện lịch sử quan trọng khai báo thêm vào mảng claims[] để kiểm chứng trước khi xuất.',
    ],
  },
};

export const PRODUCTION_PROFILE_LIST: ProductionProfile[] = Object.values(PRODUCTION_PROFILES);

export function resolveProductionProfile(id?: string): ProductionProfile {
  if (id && id in PRODUCTION_PROFILES) {
    return PRODUCTION_PROFILES[id as ProductionProfileId];
  }
  return PRODUCTION_PROFILES['general-shorts'];
}

export type AuditSeverity = 'pass' | 'warning' | 'error';

export interface ProductionAuditItem {
  id: string;
  law: string;
  title: string;
  severity: AuditSeverity;
  summary: string;
  details: string[];
  shotIds: string[];
  fixAction?: 'enable-3d' | 'enable-auto-direct' | 'open-script';
}

export interface ProductionAuditSummary {
  profile: ProductionProfile;
  passedCount: number;
  warningCount: number;
  errorCount: number;
  score: number;
  items: ProductionAuditItem[];
  sceneIssues: SceneLogicWarning[];
}

const OUTDOOR_BG_IDS = new Set([
  'street',
  'market',
  'cho-que',
  'pho-co',
  'tra-da-via-he',
  'cong-truong',
  'canh-dong-lua',
  'nha-cap-4',
  'apartment',
]);

function isOutdoorShot(shot: Shot): boolean {
  if (OUTDOOR_BG_IDS.has(shot.backgroundId)) return true;
  if (shot.customBackground && (shot.customBackground.style === 'outdoor' || shot.customBackground.style === 'nature')) {
    return true;
  }
  return false;
}

function getShotVisualSignature(shot: Shot): string {
  const chars = shot.characters
    .map((c) => `${c.characterId}:${c.slot}:${c.initialPose}:${c.motion}`)
    .sort()
    .join(',');
  return `${shot.backgroundId}|${chars}|p:${shot.props.length}|e:${shot.explainer?.type ?? 'none'}`;
}

/**
 * Kiểm định toàn bộ 4 Luật Đạo diễn + Diễn xuất + Tỷ lệ/Liên tục 180° + Khớp thời lượng
 * theo đúng Core (mục 4–9) của skill cartoon-studio-production.
 */
export function auditProductionStandards(params: {
  script: Script;
  characters: Character[];
  timeline: Timeline;
  style?: ProjectStyleConfig;
  profileId?: string;
}): ProductionAuditSummary {
  const { script, characters, timeline, style, profileId } = params;
  const profile = resolveProductionProfile(profileId);
  const sceneQuality = style?.sceneQuality ?? script.style?.sceneQuality ?? 'standard';
  const autoDirect = style?.autoDirect ?? script.style?.autoDirect ?? false;
  const primaryLook = style?.primaryLook ?? script.style?.primaryLook ?? 'classic';

  const items: ProductionAuditItem[] = [];

  // -------------------------------------------------------------------------
  // Luật 1: Hợp đồng hình ảnh theo nhịp (Literal Visual Contract)
  // -------------------------------------------------------------------------
  const weakVisualShots: string[] = [];
  const pacingOutlierShots: string[] = [];

  for (let i = 0; i < script.shots.length; i += 1) {
    const shot = script.shots[i]!;
    const prev = i > 0 ? script.shots[i - 1] : undefined;
    const timing = timeline.shots[i];
    const hasVisualAction =
      shot.props.length > 0 ||
      Boolean(shot.explainer) ||
      Boolean(shot.weather && shot.weather !== 'none') ||
      shot.characters.some((c) => c.motion !== 'none' || c.initialPose !== 'idle') ||
      shot.lines.some((l) => Boolean(l.pose && l.pose !== 'idle'));

    if (!hasVisualAction) {
      weakVisualShots.push(shot.id);
    } else if (prev && getShotVisualSignature(prev) === getShotVisualSignature(shot) && shot.camera === prev.camera) {
      weakVisualShots.push(shot.id);
    }

    if (timing) {
      const sec = timing.durationMs / 1000;
      if (sec > profile.maxShotSec + 3.5 && shot.props.length === 0 && !shot.explainer) {
        pacingOutlierShots.push(`${shot.id} (${sec.toFixed(1)}s)`);
      }
    }
  }

  const law1Shots = Array.from(new Set(weakVisualShots));
  if (law1Shots.length === 0 && pacingOutlierShots.length === 0) {
    items.push({
      id: 'law-1-visual-contract',
      law: 'Luật 1',
      title: 'Hợp đồng hình ảnh theo nhịp',
      severity: 'pass',
      summary: `${script.shots.length}/${script.shots.length} cảnh đều có hành động, đạo cụ hoặc sơ đồ minh họa khớp câu thoại.`,
      details: [],
      shotIds: [],
    });
  } else {
    const details: string[] = [];
    if (law1Shots.length > 0) {
      details.push(
        `Cảnh thiếu hành động/đạo cụ riêng hoặc lặp nguyên bố cục cảnh trước: ${law1Shots.join(', ')}. Hãy bổ sung props/explainer hoặc đổi tư thế/chuyển động nhân vật.`,
      );
    }
    if (pacingOutlierShots.length > 0) {
      details.push(
        `Cảnh kéo dài quá nhịp chuẩn (${profile.shotPacingLabel}) mà không có minh họa phụ: ${pacingOutlierShots.join(', ')}.`,
      );
    }
    items.push({
      id: 'law-1-visual-contract',
      law: 'Luật 1',
      title: 'Hợp đồng hình ảnh theo nhịp',
      severity: 'warning',
      summary: `${law1Shots.length + pacingOutlierShots.length} cảnh cần làm rõ hình ảnh khớp lời thoại.`,
      details,
      shotIds: law1Shots,
      fixAction: 'open-script',
    });
  }

  // -------------------------------------------------------------------------
  // Luật 2: Thế giới sống (Living World)
  // -------------------------------------------------------------------------
  const outdoorShots = script.shots.filter(isOutdoorShot);
  const emptyOutdoorShots =
    sceneQuality === 'enhanced'
      ? []
      : outdoorShots
          .filter((s) => s.props.length === 0 && (!s.weather || s.weather === 'none'))
          .map((s) => s.id);

  if (sceneQuality === 'enhanced') {
    items.push({
      id: 'law-2-living-world',
      law: 'Luật 2',
      title: 'Thế giới sống 3D',
      severity: 'pass',
      summary:
        outdoorShots.length > 0
          ? `Đã bật 3D Chiều sâu (Living World: người hậu cảnh, chim bay, hạt khí quyển tất định) cho ${outdoorShots.length} cảnh ngoại cảnh.`
          : 'Đã bật không gian 3D Chiều sâu kèm hiệu ứng ánh sáng & khí quyển sống động.',
      details: [],
      shotIds: [],
    });
  } else if (emptyOutdoorShots.length > 0) {
    items.push({
      id: 'law-2-living-world',
      law: 'Luật 2',
      title: 'Thế giới sống',
      severity: 'warning',
      summary: `${emptyOutdoorShots.length} cảnh ngoại cảnh đang ở chế độ 2D tiêu chuẩn và chưa có sự sống nền.`,
      details: [
        `Các cảnh: ${emptyOutdoorShots.join(', ')}. Bật chế độ 3D Chiều sâu để tự động có người hậu cảnh, đàn chim bay, bụi nắng/lá bay hoặc thêm đạo cụ/thời tiết nền.`,
      ],
      shotIds: emptyOutdoorShots,
      fixAction: 'enable-3d',
    });
  } else {
    items.push({
      id: 'law-2-living-world',
      law: 'Luật 2',
      title: 'Thế giới sống',
      severity: 'pass',
      summary: 'Các cảnh đều có đạo cụ/thời tiết nền hoặc là bối cảnh nội cảnh tập trung.',
      details: [],
      shotIds: [],
    });
  }

  // -------------------------------------------------------------------------
  // Luật 3: Chiều sâu ba lớp thật (3-Layer Depth & Parallax)
  // -------------------------------------------------------------------------
  const fgPropCount = script.shots.reduce(
    (sum, s) => sum + s.props.filter((p) => p.layer === 'foreground').length,
    0,
  );
  if (sceneQuality === 'enhanced') {
    items.push({
      id: 'law-3-three-layer-depth',
      law: 'Luật 3',
      title: 'Chiều sâu ba lớp thật',
      severity: 'pass',
      summary: 'Đang dùng sân khấu 3D thật (tiền cảnh khung biên + trung cảnh nhân vật + hậu cảnh kiến trúc & vòm trời).',
      details: [],
      shotIds: [],
    });
  } else if (primaryLook === 'painted-depth' || fgPropCount > 0) {
    items.push({
      id: 'law-3-three-layer-depth',
      law: 'Luật 3',
      title: 'Chiều sâu ba lớp',
      severity: 'pass',
      summary: `Đang phân tầng chiều sâu 2.5D (${fgPropCount} vật thể tiền cảnh / Look ${primaryLook}).`,
      details: [],
      shotIds: [],
    });
  } else {
    items.push({
      id: 'law-3-three-layer-depth',
      law: 'Luật 3',
      title: 'Chiều sâu ba lớp thật',
      severity: 'warning',
      summary: 'Đang dựng ở mặt phẳng 2D tiêu chuẩn và chưa có lớp tiền cảnh (foreground).',
      details: [
        'Nên bật chế độ Không gian 3D chiều sâu (enhanced) để có đủ 3 lớp tiền/trung/hậu cảnh kèm hiệu ứng parallax khi máy di chuyển.',
      ],
      shotIds: [],
      fixAction: 'enable-3d',
    });
  }

  // -------------------------------------------------------------------------
  // Luật 4: Nhịp cắt đa góc (Multi-Angle Rhythm)
  // -------------------------------------------------------------------------
  const repeatedAngleRuns: string[] = [];
  if (!autoDirect && script.shots.length >= 3) {
    let runStart = 0;
    const sigOf = (s: Shot) =>
      `${s.shotSize ?? 'default'}|${s.cameraAngle ?? 'eye-level'}|${s.camera}`;
    for (let i = 1; i <= script.shots.length; i += 1) {
      const same = i < script.shots.length && sigOf(script.shots[i]!) === sigOf(script.shots[runStart]!);
      if (!same) {
        const len = i - runStart;
        if (len >= 3) {
          const ids = script.shots.slice(runStart, i).map((s) => s.id);
          repeatedAngleRuns.push(`${ids.join(' → ')} (${len} cảnh cùng góc/chuyển động máy)`);
        }
        runStart = i;
      }
    }
  }

  const distinctCompositions = new Set(
    script.shots.map((s) => `${s.shotSize ?? 'default'}|${s.cameraAngle ?? 'eye-level'}|${s.camera}`),
  ).size;

  if (autoDirect) {
    items.push({
      id: 'law-4-multi-angle',
      law: 'Luật 4',
      title: 'Nhịp cắt đa góc',
      severity: 'pass',
      summary: 'Đạo diễn góc máy tự động (autoDirect) đang bật — tự phân bổ toàn cảnh, trung cảnh, cận cảnh và chống lặp góc máy.',
      details: [],
      shotIds: [],
    });
  } else if (repeatedAngleRuns.length > 0 || (script.shots.length >= 4 && distinctCompositions < 3)) {
    const details = [...repeatedAngleRuns];
    if (script.shots.length >= 4 && distinctCompositions < 3) {
      details.push(
        `Toàn tập chỉ có ${distinctCompositions} kiểu bố cục góc máy/chuyển động khác nhau (chuẩn yêu cầu ≥ 3 bố cục: thiết lập địa điểm, hành động, phản ứng/cận cảnh).`,
      );
    }
    items.push({
      id: 'law-4-multi-angle',
      law: 'Luật 4',
      title: 'Nhịp cắt đa góc',
      severity: 'warning',
      summary: 'Góc máy lặp đơn điệu ở một số đoạn liên tiếp.',
      details,
      shotIds: [],
      fixAction: 'enable-auto-direct',
    });
  } else {
    items.push({
      id: 'law-4-multi-angle',
      law: 'Luật 4',
      title: 'Nhịp cắt đa góc',
      severity: 'pass',
      summary: `Có ${distinctCompositions} tổ hợp cỡ cảnh/góc máy khác nhau, không bị lặp ≥ 3 cảnh tĩnh liên tiếp.`,
      details: [],
      shotIds: [],
    });
  }

  // -------------------------------------------------------------------------
  // Mục 8: Diễn xuất chạm đất & tiết chế
  // -------------------------------------------------------------------------
  const bouncyDramaticShots: string[] = [];
  for (const shot of script.shots) {
    const hasDramaticBeat =
      shot.lines.some((l) => l.emotion === 'sad' || l.emotion === 'worried') ||
      shot.characters.some((c) => c.initialEmotion === 'sad' || c.initialEmotion === 'worried');
    const hasBouncyMotion = shot.characters.some(
      (c) => c.motion === 'bounce' || c.motion === 'hop' || c.motion === 'spin',
    );
    if (hasDramaticBeat && hasBouncyMotion) {
      bouncyDramaticShots.push(shot.id);
    }
  }

  items.push(
    bouncyDramaticShots.length === 0
      ? {
          id: 'law-acting-grounded',
          law: 'Mục 8',
          title: 'Diễn xuất chạm đất & tiết chế',
          severity: 'pass',
          summary: 'Nhân vật diễn xuất chạm đất hợp lý, không nhảy bật lặp ở các nhịp buồn/xúc động.',
          details: [],
          shotIds: [],
        }
      : {
          id: 'law-acting-grounded',
          law: 'Mục 8',
          title: 'Diễn xuất chạm đất & tiết chế',
          severity: 'warning',
          summary: `${bouncyDramaticShots.length} cảnh buồn/lo lắng đang dùng chuyển động nhảy bật (bounce/hop/spin).`,
          details: [
            `Cảnh ${bouncyDramaticShots.join(', ')}: nên đổi motion sang "none" để giữ diễn xuất chạm đất tiết chế đúng cảm xúc.`,
          ],
          shotIds: bouncyDramaticShots,
          fixAction: 'open-script',
        },
  );

  // -------------------------------------------------------------------------
  // Mục 7: Tỷ lệ, đường chân trời & liên tục 180° (ủy thác sceneValidator)
  // -------------------------------------------------------------------------
  const sceneIssues = validateSceneLogic(script, characters, {
    enhanced: sceneQuality === 'enhanced',
  });
  const criticalCodes = new Set([
    'CHAR_TALLER_THAN_ANCHOR',
    'PROP_FLOATING_GROUND_BOUND',
    'OBJECT_OUT_OF_FRAME',
    'CHAR_OUTSIDE_STAND_ZONE',
  ]);
  const sceneErrors = sceneIssues.filter((i) => criticalCodes.has(i.code));
  const sceneWarnings = sceneIssues.filter((i) => !criticalCodes.has(i.code));

  items.push(
    sceneErrors.length > 0
      ? {
          id: 'law-scale-continuity',
          law: 'Mục 7',
          title: 'Tỷ lệ, góc máy & liên tục 180°',
          severity: 'error',
          summary: `Phát hiện ${sceneErrors.length} lỗi tỷ lệ/tiếp xúc và ${sceneWarnings.length} cảnh báo liên tục.`,
          details: sceneIssues.slice(0, 6).map((i) => `[${i.shotId}] ${i.message}`),
          shotIds: Array.from(new Set(sceneIssues.map((i) => i.shotId))),
          fixAction: 'open-script',
        }
      : sceneWarnings.length > 0
        ? {
            id: 'law-scale-continuity',
            law: 'Mục 7',
            title: 'Tỷ lệ, góc máy & liên tục 180°',
            severity: 'warning',
            summary: `Không có lỗi nghiêm trọng; có ${sceneWarnings.length} gợi ý liên tục/tỷ lệ.`,
            details: sceneWarnings.slice(0, 5).map((i) => `[${i.shotId}] ${i.message}`),
            shotIds: Array.from(new Set(sceneWarnings.map((i) => i.shotId))),
            fixAction: 'open-script',
          }
        : {
            id: 'law-scale-continuity',
            law: 'Mục 7',
            title: 'Tỷ lệ, góc máy & liên tục 180°',
            severity: 'pass',
            summary: 'Đạt chuẩn tỷ lệ thế giới, không vật thể lơ lửng và giữ đúng quy tắc 180°.',
            details: [],
            shotIds: [],
          },
  );

  // -------------------------------------------------------------------------
  // Mục 3: Khớp thời lượng Storyboard
  // -------------------------------------------------------------------------
  const targetMs = script.meta.targetDurationMs || 60000;
  const actualMs = timeline.totalDurationMs;
  const driftRatio = targetMs > 0 ? Math.abs(actualMs - targetMs) / targetMs : 0;
  items.push(
    driftRatio <= 0.35
      ? {
          id: 'law-duration-fit',
          law: 'Mục 3',
          title: 'Độ phủ thời lượng Storyboard',
          severity: 'pass',
          summary: `Tổng thời lượng ${(actualMs / 1000).toFixed(1)}s khớp mục tiêu ${(targetMs / 1000).toFixed(0)}s.`,
          details: [],
          shotIds: [],
        }
      : {
          id: 'law-duration-fit',
          law: 'Mục 3',
          title: 'Độ phủ thời lượng Storyboard',
          severity: 'warning',
          summary: `Thời lượng thực ${(actualMs / 1000).toFixed(1)}s lệch ${(driftRatio * 100).toFixed(0)}% so với mục tiêu ${(targetMs / 1000).toFixed(0)}s.`,
          details: [
            'Nên điều chỉnh độ dài lời thoại hoặc số lượng cảnh thay vì kéo giãn cảnh tĩnh.',
          ],
          shotIds: [],
          fixAction: 'open-script',
        },
  );

  // -------------------------------------------------------------------------
  // Chuẩn nhịp nói 85–220 từ/phút (tối ưu 120–165 từ/phút cho giọng đọc chậm rõ)
  // -------------------------------------------------------------------------
  const totalWords = script.shots.reduce(
    (sum, s) =>
      sum +
      s.lines.reduce(
        (lineSum, l) => lineSum + l.text.trim().split(/\s+/).filter(Boolean).length,
        0,
      ),
    0,
  );
  const effectiveDurationMin = Math.max(actualMs, 1000) / 60000;
  const avgWpm = Math.round(totalWords / effectiveDurationMin);
  items.push(
    avgWpm >= 85 && avgWpm <= 220
      ? {
          id: 'law-pacing-wpm',
          law: 'Nhịp đọc',
          title: 'Tốc độ lời thoại (85–220 từ/phút)',
          severity: 'pass',
          summary: `Nhịp nói trung bình ~${avgWpm} từ/phút (${totalWords} từ) — nằm chuẩn trong khoảng 85–220 từ/phút.`,
          details: [],
          shotIds: [],
        }
      : {
          id: 'law-pacing-wpm',
          law: 'Nhịp đọc',
          title: 'Tốc độ lời thoại (85–220 từ/phút)',
          severity: 'warning',
          summary:
            avgWpm > 220
              ? `Nhịp nói ~${avgWpm} từ/phút (nhanh hơn ngưỡng tối đa 220 từ/phút — giọng dễ bị gấp).`
              : `Nhịp nói ~${avgWpm} từ/phút (chậm hơn ngưỡng tối thiểu 85 từ/phút — lời thoại hơi thưa).`,
          details: [
            'Yêu cầu chuẩn: 85–220 từ/phút (tối ưu 120–165 từ/phút), mỗi câu 8–18 từ có dấu phẩy/chấm ngắt nghỉ để giọng đọc chậm rãi và rõ chữ.',
          ],
          shotIds: [],
          fixAction: 'open-script',
        },
  );

  // -------------------------------------------------------------------------
  // Cấu trúc Mở đầu giới thiệu (SH001) & Kết thúc đăng ký kênh (SH cuối)
  // -------------------------------------------------------------------------
  const firstShot = script.shots[0];
  const lastShot = script.shots[script.shots.length - 1];
  const lastShotText = (lastShot?.lines ?? []).map((l) => l.text).join(' ').toLowerCase();
  const hasSubscribeOutro =
    /(đăng\s*ký\s*kênh|đăng\s*kí\s*kênh|subscribe|theo\s*dõi\s*kênh|đón\s*xem\s*tập\s*mới)/i.test(lastShotText);
  const firstShotText = (firstShot?.lines ?? []).map((l) => l.text).join(' ').toLowerCase();
  const hasIntroOpening =
    firstShotText.trim().length >= 15 &&
    /(chào|hôm\s*nay|cùng\s*tìm\s*hiểu|cùng\s*khám\s*phá|giới\s*thiệu|bạn\s*có\s*biết|liệu|tại\s*sao|vì\s*sao|bí\s*mật|chào\s*mừng)/i.test(
      firstShotText,
    );

  if (hasIntroOpening && hasSubscribeOutro) {
    items.push({
      id: 'law-intro-outro-structure',
      law: 'Cấu trúc',
      title: 'Mở đầu giới thiệu & Kết thúc đăng ký kênh',
      severity: 'pass',
      summary: 'Đầy đủ phần mở đầu giới thiệu ở SH001 và lời kêu gọi đăng ký kênh đón xem tập mới nhất ở cảnh kết.',
      details: [],
      shotIds: [],
    });
  } else {
    const missingDetails: string[] = [];
    const flaggedIds: string[] = [];
    if (!hasIntroOpening && firstShot) {
      missingDetails.push(
        `Cảnh mở đầu (${firstShot.id}) nên có lời chào/giới thiệu chủ đề ngắn gọn (vd: "Xin chào các bạn, hôm nay chúng ta cùng khám phá...").`,
      );
      flaggedIds.push(firstShot.id);
    }
    if (!hasSubscribeOutro && lastShot) {
      missingDetails.push(
        `Cảnh kết thúc (${lastShot.id}) chưa có lời kêu gọi đăng ký kênh (vd: "Hãy bấm đăng ký kênh để đón xem tập mới nhất nhé!").`,
      );
      flaggedIds.push(lastShot.id);
    }
    items.push({
      id: 'law-intro-outro-structure',
      law: 'Cấu trúc',
      title: 'Mở đầu giới thiệu & Kết thúc đăng ký kênh',
      severity: 'warning',
      summary:
        !hasSubscribeOutro && !hasIntroOpening
          ? 'Thiếu mở đầu giới thiệu ở SH001 và lời kêu gọi đăng ký kênh ở cảnh kết.'
          : !hasSubscribeOutro
            ? 'Cảnh kết chưa có lời kêu gọi đăng ký kênh để đón xem tập mới nhất.'
            : 'Cảnh mở đầu SH001 nên bổ sung câu chào giới thiệu chủ đề rõ hơn.',
      details: missingDetails,
      shotIds: Array.from(new Set(flaggedIds)),
      fixAction: 'open-script',
    });
  }

  const passedCount = items.filter((i) => i.severity === 'pass').length;
  const warningCount = items.filter((i) => i.severity === 'warning').length;
  const errorCount = items.filter((i) => i.severity === 'error').length;
  const score = Math.round((passedCount / Math.max(1, items.length)) * 100);

  return {
    profile,
    passedCount,
    warningCount,
    errorCount,
    score,
    items,
    sceneIssues,
  };
}

function formatSecRange(startMs: number, endMs: number): string {
  const fmt = (ms: number) => {
    const totalSec = Math.max(0, Math.round(ms / 1000));
    const m = Math.floor(totalSec / 60);
    const s = totalSec % 60;
    return `${m}:${String(s).padStart(2, '0')}`;
  };
  return `${fmt(startMs)}–${fmt(endMs)}`;
}

function escapeMdCell(raw: string): string {
  return raw.replace(/\|/g, '\\|').replace(/\s+/g, ' ').trim();
}

/** Xuất file `episode.md` theo đúng mẫu Phụ lục E.1 của skill cartoon-studio-production */
export function buildEpisodeMarkdown(
  project: Project,
  timeline: Timeline,
  profileId?: string,
): string {
  const profile = resolveProductionProfile(profileId ?? project.settings.productionProfileId);
  const sceneQuality = project.style?.sceneQuality ?? 'standard';
  const durationSec = (timeline.totalDurationMs / 1000).toFixed(1);
  const pronunciationPairs = Object.entries(project.settings.ttsPronunciationMap ?? {})
    .map(([k, v]) => `\`${k} → ${v}\``)
    .join(', ');

  return [
    `# ${project.name}`,
    `- slug: ${project.id}`,
    `- profile: ${profile.id} (${profile.name})`,
    `- adapter: rendervideotool (${sceneQuality === 'enhanced' ? 'Three.js 3D + PixiJS v8' : 'PixiJS 2D Standard'})`,
    `- định dạng: Shorts 9:16 (${project.settings.width}×${project.settings.height}, ${project.settings.fps}fps), thời lượng thực: ${durationSec}s (mục tiêu ${(project.script.meta.targetDurationMs / 1000).toFixed(0)}s)`,
    `- chủ đề: ${project.script.meta.topic}`,
    `- bản đồ phát âm TTS (chỉ áp cho giọng đọc): ${pronunciationPairs || 'Không'}`,
    `- số cảnh: ${project.script.shots.length} cảnh · số nhân vật: ${project.characters.length}`,
    `- trạng thái: Chờ duyệt Contact Sheet`,
    '',
    '## Danh sách nhân vật (Character Bible)',
    ...project.characters.map(
      (c) => `- \`${c.id}\`: **${c.name}** (${c.gender === 'female' ? 'Nữ' : 'Nam'}, phong cách \`${c.rigStyle}\`, giọng \`${c.voiceId}\`, seed #${c.seed})`,
    ),
    '',
  ].join('\n');
}

/** Xuất file `shot-plan.md` theo đúng mẫu bảng Phụ lục E.2 của skill cartoon-studio-production */
export function buildShotPlanMarkdown(
  project: Project,
  timeline: Timeline,
  profileId?: string,
): string {
  const profile = resolveProductionProfile(profileId ?? project.settings.productionProfileId);
  const is3d = (project.style?.sceneQuality ?? 'standard') === 'enhanced';

  const header = [
    `# Shot Plan — ${project.name}`,
    '',
    `- **Profile:** ${profile.name} (\`${profile.id}\`)`,
    `- **Chế độ bối cảnh:** ${is3d ? '3D Chiều sâu + Thế giới sống (enhanced)' : '2D Tiêu chuẩn (standard)'}`,
    `- **Tổng thời lượng:** ${(timeline.totalDurationMs / 1000).toFixed(1)}s (${timeline.totalFrames} khung hình @ ${timeline.fps}fps)`,
    '',
    '| ID | Thời gian / frame | Câu thoại | Hình ảnh bắt buộc (hành động / hậu quả thấy được) | Cỡ cảnh & góc máy | Ý đồ máy | Đám đông & thế giới sống | Tài sản (ID) | Âm thanh/SFX | Trạng thái review |',
    '|---|---|---|---|---|---|---|---|---|---|',
  ];

  const rows = project.script.shots.map((shot, idx) => {
    const tShot = timeline.shots[idx];
    const timeStr = tShot
      ? `${formatSecRange(tShot.startMs, tShot.endMs)} (f${tShot.startFrame}–f${tShot.endFrame})`
      : '—';
    const dialogue = shot.lines.map((l) => `"${l.text}"`).join(' / ');
    const visualBits: string[] = [];
    if (shot.title) visualBits.push(shot.title);
    if (shot.characters.length > 0) {
      visualBits.push(
        shot.characters
          .map((c) => `${c.characterId}(${c.initialPose}/${c.initialEmotion}${c.motion !== 'none' ? `, ${c.motion}` : ''})`)
          .join(', '),
      );
    }
    if (shot.props.length > 0) {
      visualBits.push(`Đạo cụ: ${shot.props.map((p) => p.label || p.propId).join(', ')}`);
    }
    if (shot.explainer) {
      visualBits.push(`Sơ đồ ${shot.explainer.type}: ${shot.explainer.title}`);
    }
    const framing = `${shot.shotSize ?? (project.style?.autoDirect ? 'auto' : 'wide')} / ${shot.cameraAngle ?? 'eye-level'}`;
    const camIntent =
      shot.camera === 'static' ? 'Giữ khung rõ hành động' : `Chuyển động ${shot.camera} (${shot.transition})`;
    const living = is3d
      ? isOutdoorShot(shot)
        ? '3D Living World (người nền, chim bay, hạt khí quyển, khung tiền cảnh)'
        : '3D nội cảnh (ánh sáng volumetric, bụi sáng nhẹ)'
      : shot.weather && shot.weather !== 'none'
        ? `Thời tiết ${shot.weather}`
        : 'Bối cảnh 2D chuẩn';
    const assets = [
      `bg.${shot.backgroundId}`,
      ...shot.characters.map((c) => `char.${c.characterId}`),
      ...shot.props.map((p) => `prop.${p.propId}`),
    ].join(', ');
    const sfxStr =
      shot.sfx && shot.sfx.length > 0
        ? shot.sfx.map((s) => `${s.cue}@${s.atMs}ms`).join(', ')
        : project.style?.sfx
          ? 'Auto SFX theo nhịp'
          : '—';

    return `| ${shot.id} | ${escapeMdCell(timeStr)} | ${escapeMdCell(dialogue)} | ${escapeMdCell(visualBits.join(' · ') || '—')} | ${escapeMdCell(framing)} | ${escapeMdCell(camIntent)} | ${escapeMdCell(living)} | ${escapeMdCell(assets)} | ${escapeMdCell(sfxStr)} | Chưa xem |`;
  });

  return [...header, ...rows, ''].join('\n');
}

export interface ContactSheetReviewEntry {
  shotId: string;
  status: 'pending' | 'pass' | 'fix';
  note: string;
}

/** Xuất file `review-log.md` theo đúng mẫu Phụ lục E.3 & danh sách kiểm tra E.6 */
export function buildReviewLogMarkdown(params: {
  project: Project;
  timeline: Timeline;
  entries: ContactSheetReviewEntry[];
  checklist: {
    readableWithoutAudio: boolean;
    threeLayersClear: boolean;
    variedCompositions: boolean;
    scaleConsistent: boolean;
    lightingDistinct: boolean;
  };
}): string {
  const { project, timeline, entries, checklist } = params;
  const checkMark = (v: boolean) => (v ? 'x' : ' ');

  const lines = [
    `# Nhật ký Review Contact Sheet — ${project.name}`,
    '',
    '## Danh sách kiểm tra Contact Sheet (Phụ lục E.6)',
    `- [${checkMark(checklist.readableWithoutAudio)}] Nhận ra địa điểm, hành động chính, vật thể quan trọng, phản ứng nhân vật **không cần lời dẫn**.`,
    `- [${checkMark(checklist.threeLayersClear)}] Tiền cảnh / trung cảnh / hậu cảnh tách bạch.`,
    `- [${checkMark(checklist.variedCompositions)}] Các nhịp liên tiếp đổi bố cục thật sự (không chỉ dịch nhẹ).`,
    `- [${checkMark(checklist.scaleConsistent)}] Tỷ lệ nhân vật–nhà–cây–cửa hợp lý; chân trời nhất quán.`,
    `- [${checkMark(checklist.lightingDistinct)}] Bảng màu và ánh sáng riêng cho câu chuyện này.`,
    '',
    '## Bảng duyệt từng cảnh (`review-log.md` — Phụ lục E.3)',
    '',
    '| Thời điểm xem | Shot | Kiểm tra | Kết quả | Ghi chú / việc sửa | Đã sửa lại và xem lại? |',
    '|---|---|---|---|---|---|',
  ];

  entries.forEach((entry, idx) => {
    const tShot = timeline.shots[idx];
    const ts = tShot ? formatSecRange(tShot.startMs, tShot.endMs) : '—';
    const resultLabel = entry.status === 'pass' ? 'Pass' : entry.status === 'fix' ? 'Fix' : 'Chưa xem';
    lines.push(
      `| ${ts} | ${entry.shotId} | Contact Sheet & Lời thoại → hình ảnh | ${resultLabel} | ${escapeMdCell(entry.note || '—')} | ${entry.status === 'pass' ? 'Đạt' : 'Chưa'} |`,
    );
  });

  lines.push('');
  return lines.join('\n');
}
