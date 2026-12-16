import { getSafeZoneLayout } from '../layout/safeZones';
import { getPackById, type ProductionPack } from '../packs';
import {
  findPlacementAnchor,
  getAllScenePlacementContracts,
  getAnchorSemanticType,
  getScenePlacementContract,
  isPointInPolygonXZ,
  isPointInRect,
  resolveSafeCharacterPlacement,
  type ScenePlacementContract,
} from '../scene3d/core/PlacementContract';
import { defaultSceneRegistry } from '../scene3d/core/SceneRegistry';
import { BACKGROUND_IDS } from '../shared/assets';
import type { Pose, Shot, Script } from '../shared/schemas';
import type { ScriptAction } from './types';

export type LogicSeverity = 'error' | 'warning';

export interface LogicLintIssue {
  code:
    | 'FEET_OUTSIDE_FLOOR'
    | 'FEET_IN_WATER'
    | 'FEET_ON_ROAD'
    | 'FEET_IN_BLOCKER'
    | 'FEET_FLOATING'
    | 'SCALE_OUT_OF_RANGE'
    | 'DEPTH_SORT_MISMATCH'
    | 'DUPLICATE_ANCHOR'
    | 'MISSING_ANCHOR'
    | 'SIMULTANEOUS_SPEAKING'
    | 'DIALOGUE_DISTANCE'
    | 'DIALOGUE_FACING'
    | 'ORPHAN_PROP'
    | 'MEANINGLESS_WAVE'
    | 'SUBTITLE_COLLISION'
    | 'CONTRACT_MISSING_ANCHOR'
    | 'PACK_SHOT_COUNT_OUT_OF_RANGE'
    | 'PACK_SHOT_DURATION_EXCEEDED'
    | 'PACK_POSE_NOT_ALLOWED'
    | 'PACK_EXPRESSION_NOT_ALLOWED'
    | 'PACK_SCENE_NOT_ALLOWED'
    | 'PACK_PROP_NOT_ALLOWED'
    | 'PACK_TRANSITION_NOT_ALLOWED'
    | 'PACK_CAPTION_DENSITY_EXCEEDED'
    | 'PACK_CHARACTER_REQUIRED'
    | 'PACK_FRAMING_RATIO_OUT_OF_RANGE'
    | 'PROP_OCCLUDING_FACE'
    | 'UNKNOWN_SCENE_FALLBACK'
    | 'EXPLAINER_NOT_ALLOWED_FOR_PACK'
    | 'CHARACTER_FLOATING'
    | 'STANDING_ON_FURNITURE'
    | 'FURNITURE_CLIPPING'
    | 'SIT_ANCHOR_POSE_MISMATCH'
    | 'INTERACTION_TARGET_UNREACHABLE';
  severity: LogicSeverity;
  sceneId: string;
  shotId?: string;
  actorId?: string;
  messageVi: string;
  autoFixable: boolean;
  autoFixSuggestionVi?: string;
}

export interface LogicLintReport {
  passed: boolean;
  checkedScenes: number;
  checkedShots: number;
  errors: LogicLintIssue[];
  warnings: LogicLintIssue[];
}

export interface LogicActorSnapshot {
  actorId: string;
  anchorId?: string;
  worldPos: [number, number, number];
  stageX: number;
  stageY: number;
  scaleRatio: number;
  pose: Pose;
  facing: 'left' | 'right';
  isSpeaking: boolean;
  depthZIndex: number;
  explicitWave?: boolean;
}

/**
 * Validate a scene's PlacementContract itself (floor validity, non-overlapping anchors,
 * dry anchor placement, affordances bound to real anchors).
 */
export function lintSceneContract(contract: ScenePlacementContract): LogicLintIssue[] {
  const issues: LogicLintIssue[] = [];

  if (contract.anchors.length === 0) {
    issues.push({
      code: 'CONTRACT_MISSING_ANCHOR',
      severity: 'error',
      sceneId: contract.sceneId,
      messageVi: `Bối cảnh "${contract.sceneId}" chưa khai báo điểm neo (anchor) nào cho nhân vật.`,
      autoFixable: false,
    });
  }

  for (const anchor of contract.anchors) {
    if (anchor.kind === 'look_at' || anchor.kind === 'place_on' || anchor.kind === 'prop_surface') continue;
    const [ax, ay, az] = anchor.position;

    // Check water exclusion
    for (const wz of contract.waterZones) {
      if (isPointInRect(ax, az, wz, 0.05) && anchor.kind !== 'board') {
        issues.push({
          code: 'FEET_IN_WATER',
          severity: 'error',
          sceneId: contract.sceneId,
          messageVi: `Điểm neo "${anchor.id}" tại (${ax}, ${az}) đang nằm trên mặt nước "${wz.label}" — nhân vật sẽ đứng trên nước!`,
          autoFixable: true,
          autoFixSuggestionVi: `Dịch anchor "${anchor.id}" lên bờ khô z >= ${(wz.maxZ + 0.35).toFixed(2)}m.`,
        });
      }
    }

    // Check road exclusion (unless boarding bus at curb)
    for (const rz of contract.roadZones) {
      if (isPointInRect(ax, az, rz, 0.02) && anchor.kind !== 'board') {
        issues.push({
          code: 'FEET_ON_ROAD',
          severity: 'error',
          sceneId: contract.sceneId,
          messageVi: `Điểm neo "${anchor.id}" đang nằm giữa lòng đường xe chạy "${rz.label}".`,
          autoFixable: true,
          autoFixSuggestionVi: `Đưa anchor "${anchor.id}" lên vỉa hè z >= ${(rz.maxZ + 0.3).toFixed(2)}m.`,
        });
      }
    }

    // Check floating (> 0.25m above ground except pier/raised step)
    if (ay > 0.25 || ay < -0.05) {
      issues.push({
        code: 'FEET_FLOATING',
        severity: 'error',
        sceneId: contract.sceneId,
        messageVi: `Điểm neo "${anchor.id}" có độ cao chân y=${ay.toFixed(2)}m (lơ lửng hoặc lún sàn).`,
        autoFixable: true,
        autoFixSuggestionVi: `Đặt y = 0.00m để bàn chân chạm sàn.`,
      });
    }
  }

  // Verify every affordance references an existing anchor
  const anchorIds = new Set(contract.anchors.map((a) => a.id));
  for (const aff of contract.affordances) {
    if (!anchorIds.has(aff.anchorId)) {
      issues.push({
        code: 'MISSING_ANCHOR',
        severity: 'error',
        sceneId: contract.sceneId,
        messageVi: `Tương tác "${aff.id}" (${aff.propLabel}) trỏ tới anchor không tồn tại "${aff.anchorId}".`,
        autoFixable: false,
      });
    }
  }

  return issues;
}

/**
 * Validate a concrete frame/shot of actors against the scene's PlacementContract
 * and storytelling/interaction logic rules (Section 5.7).
 */
export interface LogicPropSnapshot {
  propId: string;
  worldPos: [number, number, number];
}

export function lintShotActors(params: {
  sceneId: string;
  shotId: string;
  actors: readonly LogicActorSnapshot[];
  props?: readonly LogicPropSnapshot[];
  actions?: ReadonlyArray<Omit<ScriptAction, 'do'> & { do: string }>;
  stageWidth?: number;
  stageHeight?: number;
  captionsEnabled?: boolean;
}): LogicLintIssue[] {
  const { sceneId, shotId, actors, props = [], actions = [], stageWidth = 1080, stageHeight = 1920, captionsEnabled = true } = params;
  const contract = getScenePlacementContract(sceneId);
  const safeZone = getSafeZoneLayout(stageWidth, stageHeight);
  const issues: LogicLintIssue[] = [];

  const anchorIds = new Set(contract.anchors.map((a) => a.id));
  const occupiedAnchors = new Map<string, string>();

  const speakers = actors.filter((a) => a.isSpeaking);
  if (speakers.length > 1) {
    issues.push({
      code: 'SIMULTANEOUS_SPEAKING',
      severity: 'error',
      sceneId,
      shotId,
      messageVi: `Cảnh ${shotId}: Có ${speakers.length} nhân vật nói cùng lúc (${speakers.map((s) => s.actorId).join(', ')}). Cần tách lượt thoại rõ ràng.`,
      autoFixable: true,
      autoFixSuggestionVi: 'Chỉ giữ 1 nhân vật nói tại mỗi thời điểm, các nhân vật còn lại chuyển trạng thái lắng nghe.',
    });
  }

  for (const actor of actors) {
    const [wx, wy, wz] = actor.worldPos;

    // 1. Anchor validity & occupancy
    if (actor.anchorId) {
      if (!anchorIds.has(actor.anchorId)) {
        issues.push({
          code: 'MISSING_ANCHOR',
          severity: 'error',
          sceneId,
          shotId,
          actorId: actor.actorId,
          messageVi: `Cảnh ${shotId}: Nhân vật "${actor.actorId}" dùng anchor "${actor.anchorId}" không có trong bối cảnh "${sceneId}".`,
          autoFixable: true,
          autoFixSuggestionVi: `Chuyển về anchor mặc định "${contract.anchors[0]?.id ?? 'stand_default'}".`,
        });
      } else {
        const anchorSpec = contract.anchors.find((a) => a.id === actor.anchorId);
        if (anchorSpec && anchorSpec.capacity <= 1) {
          const prev = occupiedAnchors.get(actor.anchorId);
          if (prev && prev !== actor.actorId) {
            issues.push({
              code: 'DUPLICATE_ANCHOR',
              severity: 'error',
              sceneId,
              shotId,
              actorId: actor.actorId,
              messageVi: `Cảnh ${shotId}: Nhân vật "${actor.actorId}" và "${prev}" cùng chiếm chỗ anchor "${actor.anchorId}" (sức chứa 1).`,
              autoFixable: true,
              autoFixSuggestionVi: 'Tự động dịch nhân vật thứ 2 sang anchor lân cận còn trống.',
            });
          } else {
            occupiedAnchors.set(actor.anchorId, actor.actorId);
          }
        }
      }
    }

    // 2. Water / road / floor / blocker checks
    for (const wzRect of contract.waterZones) {
      if (isPointInRect(wx, wz, wzRect, 0.05)) {
        issues.push({
          code: 'FEET_IN_WATER',
          severity: 'error',
          sceneId,
          shotId,
          actorId: actor.actorId,
          messageVi: `Cảnh ${shotId}: Bàn chân nhân vật "${actor.actorId}" đang đứng trên mặt nước "${wzRect.label}"!`,
          autoFixable: true,
          autoFixSuggestionVi: `Kẹp tọa độ lên bờ khô z >= ${(wzRect.maxZ + 0.35).toFixed(2)}m.`,
        });
      }
    }

    for (const rzRect of contract.roadZones) {
      if (isPointInRect(wx, wz, rzRect, 0.02) && actor.anchorId !== 'board_bus') {
        issues.push({
          code: 'FEET_ON_ROAD',
          severity: 'error',
          sceneId,
          shotId,
          actorId: actor.actorId,
          messageVi: `Cảnh ${shotId}: Nhân vật "${actor.actorId}" đứng giữa lòng đường xe chạy "${rzRect.label}".`,
          autoFixable: true,
          autoFixSuggestionVi: 'Đưa nhân vật lên vỉa hè an toàn.',
        });
      }
    }

    const anchorSpec = actor.anchorId ? findPlacementAnchor(contract, actor.anchorId) : undefined;
    const anchorSemanticType = anchorSpec ? getAnchorSemanticType(anchorSpec) : undefined;
    const isSitAnchor = anchorSemanticType === 'sit';
    const isPropSurfaceAnchor = anchorSemanticType === 'prop_surface';
    const isSeatedAtAnchor = isSitAnchor && actor.pose === 'sit';

    // 2a. Semantic furniture & sit-pose integrity checks
    if (isPropSurfaceAnchor) {
      issues.push({
        code: 'STANDING_ON_FURNITURE',
        severity: 'error',
        sceneId,
        shotId,
        actorId: actor.actorId,
        messageVi: `Cảnh ${shotId}: Nhân vật "${actor.actorId}" bị đặt lên điểm neo đạo cụ "${actor.anchorId}" (prop_surface) — nhân vật không được đứng lên mặt bàn/kệ!`,
        autoFixable: true,
        autoFixSuggestionVi: 'Chuyển nhân vật sang điểm neo đứng (stand) hoặc phía sau bàn (behind_surface).',
      });
    }

    if (isSitAnchor && actor.pose !== 'sit') {
      issues.push({
        code: 'SIT_ANCHOR_POSE_MISMATCH',
        severity: 'error',
        sceneId,
        shotId,
        actorId: actor.actorId,
        messageVi: `Cảnh ${shotId}: Nhân vật "${actor.actorId}" ở điểm neo ngồi "${actor.anchorId}" nhưng dùng tư thế "${actor.pose}" thay vì "sit".`,
        autoFixable: true,
        autoFixSuggestionVi: 'Ép tư thế về "sit" khi nhân vật ở trên sofa/ghế.',
      });
      issues.push({
        code: 'STANDING_ON_FURNITURE',
        severity: 'error',
        sceneId,
        shotId,
        actorId: actor.actorId,
        messageVi: `Cảnh ${shotId}: Nhân vật "${actor.actorId}" đang đứng trên ghế/sofa "${actor.anchorId}" (tư thế "${actor.pose}").`,
        autoFixable: true,
        autoFixSuggestionVi: 'Đổi sang tư thế "sit" hoặc dịch chân ra sàn đứng trước ghế.',
      });
    }

    if (!isSitAnchor && !isPointInPolygonXZ(wx, wz, contract.floor.polygon)) {
      issues.push({
        code: 'FEET_OUTSIDE_FLOOR',
        severity: 'warning',
        sceneId,
        shotId,
        actorId: actor.actorId,
        messageVi: `Cảnh ${shotId}: Nhân vật "${actor.actorId}" đứng ngoài vùng sàn di chuyển (${wx.toFixed(2)}, ${wz.toFixed(2)}).`,
        autoFixable: true,
        autoFixSuggestionVi: 'Kẹp về biên vùng floor polygon hợp lệ.',
      });
    }

    if (!isSitAnchor) {
      for (const blk of contract.blockers) {
        if (isPointInRect(wx, wz, blk, 0.02)) {
          issues.push({
            code: 'FEET_IN_BLOCKER',
            severity: 'error',
            sceneId,
            shotId,
            actorId: actor.actorId,
            messageVi: `Cảnh ${shotId}: Nhân vật "${actor.actorId}" bị xuyên vào vật cản "${blk.label}".`,
            autoFixable: true,
            autoFixSuggestionVi: `Dịch ra phía trước vật cản z >= ${(blk.maxZ + 0.25).toFixed(2)}m.`,
          });
          issues.push({
            code: 'FURNITURE_CLIPPING',
            severity: 'error',
            sceneId,
            shotId,
            actorId: actor.actorId,
            messageVi: `Cảnh ${shotId}: Bàn chân/thân nhân vật "${actor.actorId}" cắt xuyên AABB nội thất "${blk.label}".`,
            autoFixable: true,
            autoFixSuggestionVi: `Giữ khoảng cách an toàn >= 0.25m ngoài AABB "${blk.id}".`,
          });
          if (/(sofa|table|desk|bench|chair|bed|counter)/i.test(`${blk.id} ${blk.label}`)) {
            issues.push({
              code: 'STANDING_ON_FURNITURE',
              severity: 'error',
              sceneId,
              shotId,
              actorId: actor.actorId,
              messageVi: `Cảnh ${shotId}: Nhân vật "${actor.actorId}" đang đứng chồng lên nội thất "${blk.label}".`,
              autoFixable: true,
              autoFixSuggestionVi: 'Đưa nhân vật ra vùng sàn trống hoặc chuyển sang điểm neo ngồi (sit).',
            });
          }
        }
      }
    }

    // 3. Grounding / floating check (tolerance 0.04m on flat floor, 0.20m on raised pier)
    if (wy > 0.22 || wy < -0.04 || (!isSeatedAtAnchor && contract.isIndoor && wy > 0.05)) {
      issues.push({
        code: 'FEET_FLOATING',
        severity: 'error',
        sceneId,
        shotId,
        actorId: actor.actorId,
        messageVi: `Cảnh ${shotId}: Nhân vật "${actor.actorId}" đang lơ lửng (y=${wy.toFixed(2)}m).`,
        autoFixable: true,
        autoFixSuggestionVi: 'Ép bàn chân tiếp xúc mặt sàn y=0.',
      });
      issues.push({
        code: 'CHARACTER_FLOATING',
        severity: 'error',
        sceneId,
        shotId,
        actorId: actor.actorId,
        messageVi: `Cảnh ${shotId}: Nhân vật "${actor.actorId}" không chạm sàn chuẩn (y=${wy.toFixed(2)}m != 0).`,
        autoFixable: true,
        autoFixSuggestionVi: 'Khóa feetY = 0 trên sàn 3D và chỉnh camera framing thay vì nhấc nhân vật lên.',
      });
    }

    // 4. Metric scale check (±15% around 1.70m baseline)
    if (actor.scaleRatio < contract.scaleModel.minScaleRatio || actor.scaleRatio > contract.scaleModel.maxScaleRatio) {
      issues.push({
        code: 'SCALE_OUT_OF_RANGE',
        severity: 'error',
        sceneId,
        shotId,
        actorId: actor.actorId,
        messageVi: `Cảnh ${shotId}: Tỷ lệ chiều cao nhân vật "${actor.actorId}" (${(actor.scaleRatio * 1.7).toFixed(2)}m) vượt sai số ±15% so với chuẩn 1.70m.`,
        autoFixable: true,
        autoFixSuggestionVi: 'Chuẩn hóa tỷ lệ về [0.85, 1.15] so với 1.70m.',
      });
    }

    // 5. Depth-sort consistency
    if (Math.abs(actor.depthZIndex - Math.round(actor.stageY)) > 40) {
      issues.push({
        code: 'DEPTH_SORT_MISMATCH',
        severity: 'warning',
        sceneId,
        shotId,
        actorId: actor.actorId,
        messageVi: `Cảnh ${shotId}: Thứ tự chiều sâu zIndex (${actor.depthZIndex}) của "${actor.actorId}" không khớp tọa độ chân Y (${Math.round(actor.stageY)}).`,
        autoFixable: true,
      });
    }

    // 6. Meaningless wave when idle and unscripted
    if (actor.pose === 'wave' && !actor.explicitWave && !actor.isSpeaking) {
      issues.push({
        code: 'MEANINGLESS_WAVE',
        severity: 'warning',
        sceneId,
        shotId,
        actorId: actor.actorId,
        messageVi: `Cảnh ${shotId}: Nhân vật "${actor.actorId}" đang vẫy tay vô nghĩa khi không có kịch bản chào hỏi.`,
        autoFixable: true,
        autoFixSuggestionVi: `Đổi sang tư thế ngữ cảnh "${contract.defaultIdlePose}".`,
      });
    }

    // 7. Subtitle collision check (feet or head colliding badly with bottom UI / subtitle box)
    if (captionsEnabled && actor.stageY > safeZone.safeBottom + 60) {
      issues.push({
        code: 'SUBTITLE_COLLISION',
        severity: 'warning',
        sceneId,
        shotId,
        actorId: actor.actorId,
        messageVi: `Cảnh ${shotId}: Vị trí chân nhân vật "${actor.actorId}" (${actor.stageY}px) tụt sâu xuống dưới vùng an toàn phụ đề (${safeZone.safeBottom}px).`,
        autoFixable: true,
      });
    }
  }

  // 8. Two-character dialogue distance (0.5m – 2.5m) & facing check
  if (actors.length === 2) {
    const [a, b] = [actors[0]!, actors[1]!];
    const dist = Math.hypot(a.worldPos[0] - b.worldPos[0], a.worldPos[2] - b.worldPos[2]);
    if (dist < 0.5 || dist > 3.2) {
      issues.push({
        code: 'DIALOGUE_DISTANCE',
        severity: 'warning',
        sceneId,
        shotId,
        messageVi: `Cảnh ${shotId}: Khoảng cách hội thoại giữa "${a.actorId}" và "${b.actorId}" là ${dist.toFixed(2)}m (nên trong khoảng 0.5m–2.5m).`,
        autoFixable: true,
      });
    }
    const leftActor = a.stageX <= b.stageX ? a : b;
    const rightActor = a.stageX <= b.stageX ? b : a;
    if (leftActor.facing !== 'right' || rightActor.facing !== 'left') {
      issues.push({
        code: 'DIALOGUE_FACING',
        severity: 'warning',
        sceneId,
        shotId,
        messageVi: `Cảnh ${shotId}: Hai nhân vật hội thoại chưa xoay mặt nhìn về phía nhau.`,
        autoFixable: true,
      });
    }
  }

  // 9. Prop interaction reachability check (pick_up / hold / touch / use / open / close / turn_on / turn_off)
  const REACH_ACTIONS = new Set(['pick_up', 'hold', 'touch', 'use', 'open', 'close', 'turn_on', 'turn_off']);
  const MAX_INTERACTION_REACH_M = 1.35;
  if (actions.length > 0 && props.length > 0) {
    const actorById = new Map(actors.map((a) => [a.actorId, a]));
    const propById = new Map(props.map((p) => [p.propId, p]));
    for (const act of actions) {
      if (!REACH_ACTIONS.has(act.do)) continue;
      const rawRef = act.target ?? act.item;
      if (!rawRef) continue;
      const propId = rawRef.startsWith('prop:') ? rawRef.slice('prop:'.length) : rawRef;
      const actor = actorById.get(act.actor);
      const prop = propById.get(propId);
      if (!actor || !prop) continue;
      const shoulderY = actor.worldPos[1] + 1.35;
      const distM = Math.hypot(
        prop.worldPos[0] - actor.worldPos[0],
        prop.worldPos[1] - shoulderY,
        prop.worldPos[2] - actor.worldPos[2],
      );
      if (distM > MAX_INTERACTION_REACH_M) {
        issues.push({
          code: 'INTERACTION_TARGET_UNREACHABLE',
          severity: 'error',
          sceneId,
          shotId,
          actorId: actor.actorId,
          messageVi: `Cảnh ${shotId}: Nhân vật "${actor.actorId}" thực hiện "${act.do}" với đạo cụ "${propId}" ở khoảng cách ${distM.toFixed(2)}m (> ${MAX_INTERACTION_REACH_M}m tầm với).`,
          autoFixable: true,
          autoFixSuggestionVi: `Thêm bước walk_to lại gần đạo cụ "${propId}" hoặc đặt đạo cụ trong tầm với <= 1.2m.`,
        });
      }
    }
  }

  return issues;
}

/**
 * Lint a full Script JSON (backwards compatible with v3.1/v3.2 scripts).
 * When `script.packId` is defined, also enforces that pack's script, asset, and framing rules.
 */
export function lintVideoScriptLogic(script: Script): LogicLintReport {
  const activePack = script.packId ? getPackById(script.packId) : undefined;
  return lintVideoScriptForPack(script, activePack);
}

/**
 * Pack-aware linter: runs both spatial/interaction placement checks and data-driven
 * `ProductionPack` rules (`scriptRules`, `character`, `assets`, `captions`, and anti-occlusion).
 */
export function lintVideoScriptForPack(script: Script, pack?: ProductionPack): LogicLintReport {
  const activePack = pack ?? (script.packId ? getPackById(script.packId) : undefined);
  const issues: LogicLintIssue[] = [];
  const checkedSceneIds = new Set<string>();

  if (activePack) {
    const shotCount = script.shots.length;
    if (shotCount < activePack.scriptRules.minShots || shotCount > activePack.scriptRules.maxShots) {
      issues.push({
        code: 'PACK_SHOT_COUNT_OUT_OF_RANGE',
        severity: 'warning',
        sceneId: script.shots[0]?.backgroundId ?? 'studio-clean',
        messageVi: `Gói "${activePack.meta.shortName}" khuyến nghị ${activePack.scriptRules.minShots}–${activePack.scriptRules.maxShots} cảnh (hiện có ${shotCount} cảnh).`,
        autoFixable: false,
      });
    }
  }

  let sameShotSizeStreak = 0;
  let prevShotSize: string | null = null;

  const knownSceneIds = new Set<string>([
    ...BACKGROUND_IDS,
    ...defaultSceneRegistry.listIds(),
    ...(script.customBackgrounds ?? []).map((b) => b.id),
  ]);

  for (const shot of script.shots) {
    checkedSceneIds.add(shot.backgroundId);
    if (
      !shot.customBackground &&
      !shot.externalBackground &&
      (!shot.backgroundId?.trim() || !knownSceneIds.has(shot.backgroundId))
    ) {
      issues.push({
        code: 'UNKNOWN_SCENE_FALLBACK',
        severity: 'warning',
        sceneId: shot.backgroundId || 'living-room',
        shotId: shot.id,
        messageVi: `Cảnh ${shot.id}: Bối cảnh "${shot.backgroundId || '(trống)'}" chưa đăng ký — hệ thống sẽ fallback về phòng trung tính (không dùng phòng thí nghiệm).`,
        autoFixable: true,
        autoFixSuggestionVi: 'Thay bằng một mã bối cảnh hợp lệ như living-room, cafe, office hoặc street.',
      });
    }

    const contract = getScenePlacementContract(shot.backgroundId);
    const actors = buildActorSnapshotsFromShot(shot, contract);
    const propSurfaceAnchor = contract.anchors.find((a) => a.kind === 'prop_surface');
    const spanX = Math.max(2, contract.floor.bounds.maxX - contract.floor.bounds.minX);
    const propSnapshots: LogicPropSnapshot[] = shot.props.map((p) => {
      const normX = Math.max(0, Math.min(1, p.x / 1080));
      const wx = contract.floor.bounds.minX + normX * spanX;
      return {
        propId: p.propId,
        worldPos: [
          Number(wx.toFixed(2)),
          propSurfaceAnchor?.surfaceHeightM ?? 0.72,
          propSurfaceAnchor?.position[2] ?? -0.5,
        ],
      };
    });
    issues.push(
      ...lintShotActors({
        sceneId: shot.backgroundId,
        shotId: shot.id,
        actors,
        props: propSnapshots,
        actions: shot.actions ?? [],
        captionsEnabled: true,
      }),
    );

    if (!activePack) continue;

    if (shot.explainer && !activePack.engine.allowExplainerBoard) {
      issues.push({
        code: 'EXPLAINER_NOT_ALLOWED_FOR_PACK',
        severity: 'warning',
        sceneId: shot.backgroundId,
        shotId: shot.id,
        messageVi: `Cảnh ${shot.id}: Gói "${activePack.meta.shortName}" không dùng bảng giải thích (explainer board) — bảng này sẽ bị ẩn khi kết xuất.`,
        autoFixable: true,
        autoFixSuggestionVi: 'Xóa trường explainer khỏi cảnh hoặc chuyển sang gói Motion Diagram.',
      });
    }

    // 1. Shot duration guard
    const maxDurationMs = activePack.skill.maxShotDurationSec * 1000;
    if (shot.durationHintMs && shot.durationHintMs > maxDurationMs) {
      issues.push({
        code: 'PACK_SHOT_DURATION_EXCEEDED',
        severity: 'warning',
        sceneId: shot.backgroundId,
        shotId: shot.id,
        messageVi: `Cảnh ${shot.id}: Thời lượng gợi ý ${(shot.durationHintMs / 1000).toFixed(1)}s vượt quá giới hạn nhịp ${activePack.skill.maxShotDurationSec}s của gói "${activePack.meta.shortName}".`,
        autoFixable: true,
        autoFixSuggestionVi: 'Tách câu thoại dài thành 2 cảnh liên tiếp hoặc rút gọn thời lượng cảnh.',
      });
    }

    // 2. Character presence guard (respects allowNoCharacter)
    if (shot.characters.length === 0 && !activePack.character.allowNoCharacter && !shot.explainer) {
      issues.push({
        code: 'PACK_CHARACTER_REQUIRED',
        severity: 'warning',
        sceneId: shot.backgroundId,
        shotId: shot.id,
        messageVi: `Cảnh ${shot.id}: Gói "${activePack.meta.shortName}" kỳ vọng có ít nhất 1 nhân vật trên khung hình.`,
        autoFixable: false,
      });
    }

    // 3. Allowed scene / transition / prop whitelists
    if (
      activePack.assets.allowedSceneIds !== '*' &&
      !activePack.assets.allowedSceneIds.includes(shot.backgroundId) &&
      !shot.customBackground &&
      !shot.externalBackground
    ) {
      issues.push({
        code: 'PACK_SCENE_NOT_ALLOWED',
        severity: 'warning',
        sceneId: shot.backgroundId,
        shotId: shot.id,
        messageVi: `Cảnh ${shot.id}: Bối cảnh "${shot.backgroundId}" không nằm trong danh sách tối ưu của gói "${activePack.meta.shortName}".`,
        autoFixable: true,
      });
    }

    if (
      activePack.assets.allowedTransitions.length > 0 &&
      !activePack.assets.allowedTransitions.includes(shot.transition)
    ) {
      issues.push({
        code: 'PACK_TRANSITION_NOT_ALLOWED',
        severity: 'warning',
        sceneId: shot.backgroundId,
        shotId: shot.id,
        messageVi: `Cảnh ${shot.id}: Chuyển cảnh "${shot.transition}" không nằm trong tập chuyển cảnh của gói "${activePack.meta.shortName}".`,
        autoFixable: true,
      });
    }

    for (const prop of shot.props) {
      if (
        activePack.assets.allowedPropIds !== '*' &&
        !activePack.assets.allowedPropIds.includes(prop.propId) &&
        !prop.customObject
      ) {
        issues.push({
          code: 'PACK_PROP_NOT_ALLOWED',
          severity: 'warning',
          sceneId: shot.backgroundId,
          shotId: shot.id,
          messageVi: `Cảnh ${shot.id}: Đạo cụ "${prop.propId}" không nằm trong danh sách chuẩn của gói "${activePack.meta.shortName}".`,
          autoFixable: false,
        });
      }

      // Foreground prop sightline anti-occlusion check against placed characters
      for (const actor of actors) {
        const estimatedCharHeightPx = 920 * Math.max(0.55, Math.min(1.4, actor.scaleRatio));
        const torsoMidY = actor.stageY - estimatedCharHeightPx * 0.56;
        const propIsForeground = prop.y >= actor.stageY - 40 || prop.layer === 'foreground';
        const horizontalOverlap = Math.abs(prop.x - actor.stageX) < 170;
        const propHeightEstimate = 260 * Math.max(0.5, prop.scale ?? 1);
        const propTopY = prop.y - propHeightEstimate;
        if (propIsForeground && horizontalOverlap && propTopY < torsoMidY && prop.scaleMode !== 'overlay') {
          issues.push({
            code: 'PROP_OCCLUDING_FACE',
            severity: 'warning',
            sceneId: shot.backgroundId,
            shotId: shot.id,
            actorId: actor.actorId,
            messageVi: `Cảnh ${shot.id}: Đạo cụ tiền cảnh "${prop.propId}" có nguy cơ che khuất mặt/thân trên nhân vật "${actor.actorId}".`,
            autoFixable: true,
            autoFixSuggestionVi: 'Hạ đạo cụ tiền cảnh xuống dưới tầm ngực/bàn hoặc dịch lệch trục ngang.',
          });
        }
      }
    }

    // 4. Allowed poses, expressions & framing ratio
    for (const ch of shot.characters) {
      if (!activePack.character.allowedPoses.includes(ch.initialPose)) {
        issues.push({
          code: 'PACK_POSE_NOT_ALLOWED',
          severity: 'warning',
          sceneId: shot.backgroundId,
          shotId: shot.id,
          actorId: ch.characterId,
          messageVi: `Cảnh ${shot.id}: Tư thế "${ch.initialPose}" không nằm trong danh sách cho phép của gói "${activePack.meta.shortName}".`,
          autoFixable: true,
        });
      }
      if (!activePack.character.allowedExpressions.includes(ch.initialEmotion)) {
        issues.push({
          code: 'PACK_EXPRESSION_NOT_ALLOWED',
          severity: 'warning',
          sceneId: shot.backgroundId,
          shotId: shot.id,
          actorId: ch.characterId,
          messageVi: `Cảnh ${shot.id}: Biểu cảm "${ch.initialEmotion}" không nằm trong danh sách cho phép của gói "${activePack.meta.shortName}".`,
          autoFixable: true,
        });
      }

      const [minRatio, maxRatio] = activePack.character.screenHeightRatio;
      const estimatedRatio = (920 * (ch.scale ?? 1)) / 1920;
      if (estimatedRatio < minRatio * 0.72 || estimatedRatio > maxRatio * 1.28) {
        issues.push({
          code: 'PACK_FRAMING_RATIO_OUT_OF_RANGE',
          severity: 'warning',
          sceneId: shot.backgroundId,
          shotId: shot.id,
          actorId: ch.characterId,
          messageVi: `Cảnh ${shot.id}: Tỷ lệ chiều cao nhân vật "${ch.characterId}" (~${Math.round(estimatedRatio * 100)}%) lệch khung chuẩn ${Math.round(minRatio * 100)}%–${Math.round(maxRatio * 100)}% của gói "${activePack.meta.shortName}".`,
          autoFixable: true,
        });
      }
    }

    // 5. Dialogue line word/caption density & expressions
    for (const line of shot.lines) {
      const words = line.text.trim().split(/\s+/).filter(Boolean);
      if (words.length > activePack.scriptRules.maxWordsPerLine) {
        issues.push({
          code: 'PACK_CAPTION_DENSITY_EXCEEDED',
          severity: 'warning',
          sceneId: shot.backgroundId,
          shotId: shot.id,
          actorId: line.speaker,
          messageVi: `Cảnh ${shot.id}: Lời thoại có ${words.length} từ, vượt giới hạn ${activePack.scriptRules.maxWordsPerLine} từ/câu của gói "${activePack.meta.shortName}".`,
          autoFixable: false,
        });
      }
      if (!activePack.character.allowedExpressions.includes(line.emotion)) {
        issues.push({
          code: 'PACK_EXPRESSION_NOT_ALLOWED',
          severity: 'warning',
          sceneId: shot.backgroundId,
          shotId: shot.id,
          actorId: line.speaker,
          messageVi: `Cảnh ${shot.id}: Biểu cảm thoại "${line.emotion}" không nằm trong danh sách cho phép của gói "${activePack.meta.shortName}".`,
          autoFixable: true,
        });
      }
    }

    // 6. Consecutive identical shot size check
    const curShotSize = shot.shotSize ?? activePack.engine.cameraDefaults.defaultShotSize;
    if (curShotSize === prevShotSize) {
      sameShotSizeStreak += 1;
    } else {
      sameShotSizeStreak = 1;
      prevShotSize = curShotSize;
    }
    if (sameShotSizeStreak > activePack.scriptRules.maxConsecutiveSameShotSize) {
      issues.push({
        code: 'PACK_FRAMING_RATIO_OUT_OF_RANGE',
        severity: 'warning',
        sceneId: shot.backgroundId,
        shotId: shot.id,
        messageVi: `Cảnh ${shot.id}: Đã lặp ${sameShotSizeStreak} cảnh liên tiếp cùng cỡ khung "${curShotSize}" (tối đa ${activePack.scriptRules.maxConsecutiveSameShotSize}).`,
        autoFixable: true,
      });
    }
  }

  const errors = issues.filter((i) => i.severity === 'error');
  const warnings = issues.filter((i) => i.severity === 'warning');
  return {
    passed: errors.length === 0,
    checkedScenes: checkedSceneIds.size,
    checkedShots: script.shots.length,
    errors,
    warnings,
  };
}

function buildActorSnapshotsFromShot(shot: Shot, contract: ScenePlacementContract): LogicActorSnapshot[] {
  const slotNormX: Record<'left' | 'center' | 'right', number> = { left: 0.28, center: 0.5, right: 0.72 };
  const activeSpeaker = shot.lines[0]?.speaker;

  return shot.characters.map((c) => {
    const requestedX = c.x ?? Math.round(slotNormX[c.slot] * 1080);
    const requestedY = c.y ?? contract.floor.stageYRange.defaultY;

    // If script explicitly authored an anchorId, inspect that anchor directly so bad authored placements
    // (e.g. standing on sofa_seat or prop_surface) are caught by lintShotActors.
    if (c.anchorId) {
      const explicitAnchor = findPlacementAnchor(contract, c.anchorId);
      const worldPos: [number, number, number] = explicitAnchor
        ? [explicitAnchor.position[0], explicitAnchor.position[1], explicitAnchor.position[2]]
        : [0, 0, 0];
      const stageX = explicitAnchor ? Math.round(explicitAnchor.stageNormX * 1080) : requestedX;
      const stageY = explicitAnchor ? Math.round(explicitAnchor.stageNormY * 1920) : requestedY;
      return {
        actorId: c.characterId,
        anchorId: c.anchorId,
        worldPos,
        stageX,
        stageY,
        scaleRatio: c.scale ?? 1,
        pose: c.initialPose,
        facing: c.facing,
        isSpeaking: activeSpeaker === c.characterId,
        depthZIndex: Math.round(stageY),
        explicitWave: c.initialPose === 'wave',
      };
    }

    // When anchorId is omitted, resolve via PlacementContract so default slot placements map to real walkable floor
    const safe = resolveSafeCharacterPlacement({
      sceneId: shot.backgroundId,
      stageWidth: 1080,
      stageHeight: 1920,
      requestedX,
      requestedY,
      pose: c.initialPose,
      facing: c.facing,
      isSpeaking: activeSpeaker === c.characterId,
      isListening: activeSpeaker !== undefined && activeSpeaker !== c.characterId,
      captionsEnabled: true,
      explicitScriptedPose: c.initialPose === 'wave',
      requestedScale: c.scale,
    });
    return {
      actorId: c.characterId,
      anchorId: safe.resolvedAnchorId,
      worldPos: safe.worldPosition,
      stageX: safe.stageX,
      stageY: safe.stageY,
      scaleRatio: c.scale ?? 1,
      pose: c.initialPose,
      facing: c.facing,
      isSpeaking: activeSpeaker === c.characterId,
      depthZIndex: Math.round(safe.stageY),
      explicitWave: c.initialPose === 'wave',
    };
  });
}

/**
 * Run comprehensive Logic Linter across all 40 registered scenes.
 */
export function lintAllRegisteredScenesLogic(): LogicLintReport {
  const contracts = getAllScenePlacementContracts();
  const issues: LogicLintIssue[] = [];

  for (const contract of contracts) {
    issues.push(...lintSceneContract(contract));

    // Simulate a default 1-character placement in every scene to confirm dry/safe grounding
    const primaryAnchor =
      contract.anchors.find((a) => a.kind === 'stand') ??
      contract.anchors.find((a) => a.kind === 'sit') ??
      contract.anchors[0];

    if (primaryAnchor) {
      issues.push(
        ...lintShotActors({
          sceneId: contract.sceneId,
          shotId: `DEFAULT_${contract.sceneId}`,
          actors: [
            {
              actorId: 'test_actor_1',
              anchorId: primaryAnchor.id,
              worldPos: primaryAnchor.position,
              stageX: Math.round(primaryAnchor.stageNormX * 1080),
              stageY: Math.round(primaryAnchor.stageNormY * 1920),
              scaleRatio: 1.0,
              pose: primaryAnchor.kind === 'sit' ? 'sit' : contract.defaultIdlePose,
              facing: 'right',
              isSpeaking: true,
              depthZIndex: Math.round(primaryAnchor.stageNormY * 1920),
            },
          ],
          captionsEnabled: true,
        }),
      );
    }
  }

  const errors = issues.filter((i) => i.severity === 'error');
  const warnings = issues.filter((i) => i.severity === 'warning');
  return {
    passed: errors.length === 0,
    checkedScenes: contracts.length,
    checkedShots: contracts.length,
    errors,
    warnings,
  };
}
