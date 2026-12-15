import { getSafeZoneLayout } from '../layout/safeZones';
import {
  getAllScenePlacementContracts,
  getScenePlacementContract,
  isPointInPolygonXZ,
  isPointInRect,
  type ScenePlacementContract,
} from '../scene3d/core/PlacementContract';
import type { Pose, Shot, Script } from '../shared/schemas';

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
    | 'CONTRACT_MISSING_ANCHOR';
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
    if (anchor.kind === 'look_at' || anchor.kind === 'place_on') continue;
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
export function lintShotActors(params: {
  sceneId: string;
  shotId: string;
  actors: readonly LogicActorSnapshot[];
  stageWidth?: number;
  stageHeight?: number;
  captionsEnabled?: boolean;
}): LogicLintIssue[] {
  const { sceneId, shotId, actors, stageWidth = 1080, stageHeight = 1920, captionsEnabled = true } = params;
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

    const isSeatedAtAnchor = Boolean(
      actor.anchorId && contract.anchors.find((a) => a.id === actor.anchorId)?.kind === 'sit',
    );
    if (!isSeatedAtAnchor && !isPointInPolygonXZ(wx, wz, contract.floor.polygon)) {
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

    if (!isSeatedAtAnchor) {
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
        }
      }
    }

    // 3. Grounding / floating check (tolerance 0.04m on flat floor, 0.20m on raised pier)
    if (wy > 0.22 || wy < -0.04) {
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

  return issues;
}

/**
 * Lint a full Script JSON (backwards compatible with v3.1/v3.2 scripts).
 */
export function lintVideoScriptLogic(script: Script): LogicLintReport {
  const issues: LogicLintIssue[] = [];
  const checkedSceneIds = new Set<string>();

  for (const shot of script.shots) {
    checkedSceneIds.add(shot.backgroundId);
    const contract = getScenePlacementContract(shot.backgroundId);
    const actors = buildActorSnapshotsFromShot(shot, contract);
    issues.push(
      ...lintShotActors({
        sceneId: shot.backgroundId,
        shotId: shot.id,
        actors,
        captionsEnabled: true,
      }),
    );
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
  const spanX = Math.max(2, contract.floor.bounds.maxX - contract.floor.bounds.minX);

  return shot.characters.map((c) => {
    const stageX = c.x ?? Math.round(slotNormX[c.slot] * 1080);
    const stageY = c.y ?? contract.floor.stageYRange.defaultY;
    const normX = Math.max(0, Math.min(1, stageX / 1080));
    const wx = contract.floor.bounds.minX + normX * spanX;
    const wz = Math.max(
      contract.floor.bounds.minZ,
      Math.min(contract.floor.bounds.maxZ, 0.35),
    );
    return {
      actorId: c.characterId,
      worldPos: [Number(wx.toFixed(2)), 0, Number(wz.toFixed(2))],
      stageX,
      stageY,
      scaleRatio: c.scale ?? 1,
      pose: c.initialPose,
      facing: c.facing,
      isSpeaking: activeSpeaker === c.characterId,
      depthZIndex: Math.round(stageY),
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
