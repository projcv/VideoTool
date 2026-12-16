import { getPackById, type ProductionPack } from '../packs';
import {
  findPlacementAnchor,
  getAnchorSemanticType,
  getScenePlacementContract,
} from '../scene3d/core/PlacementContract';
import { defaultSceneRegistry } from '../scene3d/core/SceneRegistry';
import { BACKGROUND_IDS } from '../shared/assets';
import type { Character, Script, Shot } from '../shared/schemas';
import {
  computeHorizonY,
  computePerspectiveScaleAtY,
  resolveStandAtToStage,
  SAFE_BOTTOM_REF,
  SAFE_TOP_REF,
  STAGE_H_REF,
  STAGE_W_REF,
  type CameraAngle,
} from './cameraModel';
import { getSceneReference } from './refs';
import {
  CHARACTER_HEIGHT_SPECS,
  computeCharacterHeightPx,
  computeCharacterRealHeightM,
  computePropRenderScale,
  getWorldPropSpec,
  REF_GROUND_Y,
  RIG_EYE_HEIGHT_RATIO,
} from './worldScale';

export type SceneLogicWarningCode =
  | 'CHAR_TALLER_THAN_ANCHOR'
  | 'PROP_SCALE_DEVIATION'
  | 'PROP_FLOATING_GROUND_BOUND'
  | 'OBJECT_OUT_OF_FRAME'
  | 'CHAR_HEIGHT_JUMP'
  | 'CHAR_OUTSIDE_STAND_ZONE'
  | 'DIALOGUE_FACING_MISMATCH'
  | 'RULE_180_VIOLATION'
  | 'PROP_FORBIDDEN_FOR_SCENE'
  | 'CHAR_FACE_IN_UNSAFE_AREA'
  | 'WEATHER_LIGHTING_CONFLICT'
  | 'ABRUPT_LOCATION_CUT'
  | 'PACK_FRAMING_RATIO_OUT_OF_RANGE'
  | 'PROP_OCCLUDING_FACE'
  | 'UNKNOWN_SCENE_FALLBACK'
  | 'CHARACTER_FLOATING'
  | 'STANDING_ON_FURNITURE'
  | 'FURNITURE_CLIPPING'
  | 'SIT_ANCHOR_POSE_MISMATCH'
  | 'INTERACTION_TARGET_UNREACHABLE';

export interface SceneLogicWarning {
  code: SceneLogicWarningCode;
  severity: 'warn';
  shotId: string;
  targetType: 'shot' | 'character' | 'prop';
  targetId?: string;
  message: string;
  suggestion: string;
}

export interface SceneValidationOptions {
  enhanced?: boolean;
  /** Ngưỡng lệch kích thước tối đa cho đạo cụ world (mặc định 0.30 = ±30%) */
  maxScaleDeviationRatio?: number;
  /** Gói sản xuất hiện hành để kiểm tra tỷ lệ khung hình & chống che khuất */
  activePack?: ProductionPack;
}

const SLOT_X_FALLBACK: Record<'left' | 'center' | 'right', number> = {
  left: 300,
  center: 540,
  right: 780,
};

const AIRBORNE_MOTIONS = new Set(['float', 'fly', 'arc-jump', 'orbit']);

function getCustomBgForShot(script: Script, shot: Shot) {
  return shot.customBackground ?? script.customBackgrounds.find((b) => b.id === shot.backgroundId);
}

/**
 * Bộ kiểm tra tỷ lệ thế giới & logic cảnh (Mục 3.4 & 4.3).
 * Hàm thuần tất định 100%, không chặn người dùng (chỉ phát cảnh báo tiếng Việt kèm hướng xử lý).
 */
export function validateSceneLogic(
  script: Script,
  characters: readonly Character[],
  options: SceneValidationOptions = {},
): SceneLogicWarning[] {
  const warnings: SceneLogicWarning[] = [];
  const activePack = options.activePack ?? (script.packId ? getPackById(script.packId) : undefined);
  const enhanced =
    options.enhanced ??
    (activePack ? activePack.engine.stageMode === 'three-25d' : script.style?.sceneQuality === 'enhanced');
  const maxDev = options.maxScaleDeviationRatio ?? 0.3;
  const charMap = new Map(characters.map((c) => [c.id, c]));

  let prevShot: Shot | null = null;
  const prevCharHeightPx = new Map<string, { shotId: string; heightPx: number; bgId: string }>();
  const prevPairOrder = new Map<string, { shotId: string; bgId: string; leftId: string; rightId: string }>();

  const knownSceneIds = new Set<string>([...BACKGROUND_IDS, ...defaultSceneRegistry.listIds()]);

  for (const shot of script.shots) {
    const customBg = getCustomBgForShot(script, shot);
    if (!customBg && !shot.externalBackground && (!shot.backgroundId?.trim() || !knownSceneIds.has(shot.backgroundId))) {
      warnings.push({
        code: 'UNKNOWN_SCENE_FALLBACK',
        severity: 'warn',
        shotId: shot.id,
        targetType: 'shot',
        message: `Cảnh ${shot.id}: Bối cảnh "${shot.backgroundId || '(trống)'}" không có trong danh mục có sẵn — sẽ tự dùng bối cảnh phòng trung tính (living-room).`,
        suggestion: 'Chọn một mã bối cảnh hợp lệ trong thư viện (vd: living-room, cafe, office, street, park) hoặc tạo CustomBackground riêng.',
      });
    }
    const ref = getSceneReference(shot.backgroundId, customBg);
    const cameraAngle: CameraAngle = shot.cameraAngle ?? 'eye-level';
    const horizonY = computeHorizonY({
      cameraAngle,
      cameraHeightM: shot.cameraHeightM,
      sceneHorizonOverride: ref.horizonByAngle,
    });
    const timeOfDay = shot.timeOfDay ?? customBg?.timeOfDay ?? ref.defaultTimeOfDay;
    const primaryZone = ref.standZones[0]!;

    // 1. Kiểm tra chuyển bối cảnh đột ngột không có chuyển cảnh (cut)
    if (
      prevShot &&
      prevShot.backgroundId !== shot.backgroundId &&
      shot.transition === 'cut' &&
      !shot.explainer &&
      !prevShot.explainer &&
      ref.category !== 'studio' &&
      ref.category !== 'abstract'
    ) {
      warnings.push({
        code: 'ABRUPT_LOCATION_CUT',
        severity: 'warn',
        shotId: shot.id,
        targetType: 'shot',
        message: `Cảnh ${shot.id} đổi bối cảnh (${prevShot.backgroundId} → ${shot.backgroundId}) bằng cắt trực tiếp (cut).`,
        suggestion: 'Nên dùng chuyển cảnh "fade", "slide" hoặc "whip-pan" để chuyển địa điểm tự nhiên hơn.',
      });
    }

    // 2. Kiểm tra mâu thuẫn Thời điểm – Ánh sáng – Thời tiết
    const weather = shot.weather ?? 'none';
    if (timeOfDay === 'night' && weather === 'sunbeams') {
      warnings.push({
        code: 'WEATHER_LIGHTING_CONFLICT',
        severity: 'warn',
        shotId: shot.id,
        targetType: 'shot',
        message: `Cảnh ${shot.id} đặt buổi tối (night) nhưng lại bật hiệu ứng tia nắng (sunbeams).`,
        suggestion: 'Đổi thời điểm sang "day"/"sunset" hoặc chuyển thời tiết sang "night-vignette" / "none".',
      });
    } else if (timeOfDay === 'day' && weather === 'night-vignette') {
      warnings.push({
        code: 'WEATHER_LIGHTING_CONFLICT',
        severity: 'warn',
        shotId: shot.id,
        targetType: 'shot',
        message: `Cảnh ${shot.id} đang là ban ngày (day) nhưng bật hiệu ứng bóng đêm (night-vignette).`,
        suggestion: 'Chuyển thời điểm sang "night" hoặc tắt hiệu ứng "night-vignette" để ánh sáng nhất quán.',
      });
    } else if (ref.category === 'indoor' && (weather === 'rain' || weather === 'snow' || weather === 'fireworks')) {
      warnings.push({
        code: 'WEATHER_LIGHTING_CONFLICT',
        severity: 'warn',
        shotId: shot.id,
        targetType: 'shot',
        message: `Cảnh ${shot.id} ở trong nhà (${ref.name}) nhưng lại có hiệu ứng ngoài trời "${weather}".`,
        suggestion: 'Tắt thời tiết ngoài trời trong cảnh nội thất hoặc đổi sang bối cảnh ngoài trời.',
      });
    }

    // 3. Đánh giá từng nhân vật: vùng đứng, tỷ lệ chiều cao, vùng an toàn & tính liên tục
    const placedChars: Array<{
      id: string;
      x: number;
      yFeet: number;
      facing: 'left' | 'right';
      heightPx: number;
      realM: number;
      pScale: number;
    }> = [];

    for (const pl of shot.characters) {
      const ch = charMap.get(pl.characterId);
      const ageGroup = ch?.ageGroup ?? 'adult';
      const heightScale = ch?.proportions.heightScale ?? 1;
      const ageSpec = CHARACTER_HEIGHT_SPECS[ageGroup] ?? CHARACTER_HEIGHT_SPECS.adult;

      let x = pl.x ?? SLOT_X_FALLBACK[pl.slot];
      let yFeet = pl.y ?? REF_GROUND_Y;
      let pScale = 1;

      if (pl.standAt) {
        const resolved = resolveStandAtToStage({
          standAt: pl.standAt,
          zone: primaryZone,
          horizonY,
          cameraAngle,
        });
        x = resolved.x;
        yFeet = resolved.yFeet;
        pScale = resolved.perspectiveScale;
      } else if (enhanced) {
        pScale = computePerspectiveScaleAtY({ yFeet, horizonY, cameraAngle });
      }

      const effectiveScale = pScale * (pl.scale ?? 1);
      const heightPx = computeCharacterHeightPx({
        ageGroup,
        heightScale,
        perspectiveScale: effectiveScale,
        enhanced,
      });
      const realM = computeCharacterRealHeightM(ageGroup, heightScale * (pl.scale ?? 1));

      placedChars.push({
        id: pl.characterId,
        x,
        yFeet,
        facing: pl.facing,
        heightPx,
        realM,
        pScale,
      });

      // Kiểm tra chiều cao nhân vật vượt ngưỡng hợp lý theo nhóm tuổi
      if (realM < ageSpec.minReasonableM * 0.85 || realM > ageSpec.maxReasonableM * 1.15) {
        warnings.push({
          code: 'PROP_SCALE_DEVIATION',
          severity: 'warn',
          shotId: shot.id,
          targetType: 'character',
          targetId: pl.characterId,
          message: `Cảnh ${shot.id}: Nhân vật "${ch?.name ?? pl.characterId}" có chiều cao quy đổi ~${realM.toFixed(2)} m (lệch ngưỡng ${ageSpec.minReasonableM}–${ageSpec.maxReasonableM} m).`,
          suggestion: 'Đưa hệ số scale nhân vật về gần 1.0 hoặc điều chỉnh heightScale trong tab Nhân vật.',
        });
      }

      // Kiểm tra điểm neo ngữ nghĩa (không đứng trên prop_surface hoặc đứng trên điểm neo ngồi sit)
      if (pl.anchorId) {
        const contract = getScenePlacementContract(shot.backgroundId);
        const anchorSpec = findPlacementAnchor(contract, pl.anchorId);
        if (anchorSpec) {
          const sem = getAnchorSemanticType(anchorSpec);
          if (sem === 'prop_surface') {
            warnings.push({
              code: 'STANDING_ON_FURNITURE',
              severity: 'warn',
              shotId: shot.id,
              targetType: 'character',
              targetId: pl.characterId,
              message: `Cảnh ${shot.id}: Nhân vật "${ch?.name ?? pl.characterId}" dùng điểm neo đạo cụ "${pl.anchorId}" (prop_surface).`,
              suggestion: 'Đổi sang điểm neo đứng (stand) hoặc phía sau bàn (behind_surface) để bàn chân chạm sàn.',
            });
          } else if (sem === 'sit' && pl.initialPose !== 'sit') {
            warnings.push({
              code: 'SIT_ANCHOR_POSE_MISMATCH',
              severity: 'warn',
              shotId: shot.id,
              targetType: 'character',
              targetId: pl.characterId,
              message: `Cảnh ${shot.id}: Nhân vật "${ch?.name ?? pl.characterId}" ở điểm neo ngồi "${pl.anchorId}" nhưng tư thế lại là "${pl.initialPose}".`,
              suggestion: 'Đổi initialPose thành "sit" để ngồi đúng lên ghế/sofa.',
            });
          }
        }
      }

      // Kiểm tra đứng ngoài standZones (bỏ qua nếu có motion bay/lơ lửng hoặc cảnh abstract)
      if (ref.category !== 'abstract' && pl.motion !== 'float') {
        const inAnyZone = ref.standZones.some(
          (z) => x >= z.minX - 40 && x <= z.maxX + 40 && yFeet >= z.minY - 50 && yFeet <= z.maxY + 60,
        );
        if (!inAnyZone) {
          warnings.push({
            code: 'CHAR_OUTSIDE_STAND_ZONE',
            severity: 'warn',
            shotId: shot.id,
            targetType: 'character',
            targetId: pl.characterId,
            message: `Cảnh ${shot.id}: Nhân vật "${ch?.name ?? pl.characterId}" đứng tại (${Math.round(x)}, ${Math.round(yFeet)}) nằm ngoài vùng mặt đất "${primaryZone.label}".`,
            suggestion: `Đặt nhân vật bằng standAt hoặc đưa tọa độ Y vào khoảng ${primaryZone.minY}–${primaryZone.maxY} px.`,
          });
        }
      }

      // Kiểm tra nhân vật sát mép khung hoặc mặt lọt vùng UI Shorts / phụ đề
      const eyeY = yFeet - heightPx * RIG_EYE_HEIGHT_RATIO;
      const headTopY = yFeet - heightPx;
      if (x < 95 || x > STAGE_W_REF - 95) {
        warnings.push({
          code: 'OBJECT_OUT_OF_FRAME',
          severity: 'warn',
          shotId: shot.id,
          targetType: 'character',
          targetId: pl.characterId,
          message: `Cảnh ${shot.id}: Nhân vật "${ch?.name ?? pl.characterId}" quá sát mép khung ngang (x = ${Math.round(x)} px).`,
          suggestion: 'Đưa vị trí ngang X vào khoảng an toàn 160–920 px.',
        });
      }
      if (headTopY < SAFE_TOP_REF - 40 || eyeY > SAFE_BOTTOM_REF - 110) {
        warnings.push({
          code: 'CHAR_FACE_IN_UNSAFE_AREA',
          severity: 'warn',
          shotId: shot.id,
          targetType: 'character',
          targetId: pl.characterId,
          message: `Cảnh ${shot.id}: Mặt/đầu nhân vật "${ch?.name ?? pl.characterId}" chạm vùng che UI Shorts hoặc phụ đề.`,
          suggestion: 'Điều chỉnh vị trí đứng (standAt.depth) hoặc đổi cỡ cảnh (wide/medium) để giữ khoảng đầu thoáng.',
        });
      }

      if (activePack) {
        const [minRatio, maxRatio] = activePack.character.screenHeightRatio;
        const heightRatio = heightPx / STAGE_H_REF;
        if (heightRatio < minRatio * 0.72 || heightRatio > maxRatio * 1.28) {
          warnings.push({
            code: 'PACK_FRAMING_RATIO_OUT_OF_RANGE',
            severity: 'warn',
            shotId: shot.id,
            targetType: 'character',
            targetId: pl.characterId,
            message: `Cảnh ${shot.id}: Tỷ lệ chiều cao nhân vật "${ch?.name ?? pl.characterId}" (~${Math.round(heightRatio * 100)}%) lệch ngưỡng chuẩn ${Math.round(minRatio * 100)}%–${Math.round(maxRatio * 100)}% của gói "${activePack.meta.shortName}".`,
            suggestion: 'Điều chỉnh scale nhân vật hoặc cỡ khung hình để giữ nhân vật nổi bật rõ ràng trong khung dọc.',
          });
        }
      }

      // Kiểm tra biến thiên kích thước nhân vật bất hợp lý giữa 2 cảnh liên tiếp cùng bối cảnh & cùng cỡ cảnh
      const prevH = prevCharHeightPx.get(pl.characterId);
      if (
        prevH &&
        prevShot &&
        prevH.bgId === shot.backgroundId &&
        (prevShot.shotSize ?? 'wide') === (shot.shotSize ?? 'wide') &&
        Math.abs(heightPx - prevH.heightPx) / Math.max(1, prevH.heightPx) > 0.35
      ) {
        warnings.push({
          code: 'CHAR_HEIGHT_JUMP',
          severity: 'warn',
          shotId: shot.id,
          targetType: 'character',
          targetId: pl.characterId,
          message: `Cảnh ${shot.id}: Chiều cao nhân vật "${ch?.name ?? pl.characterId}" thay đổi đột ngột so với ${prevH.shotId} (${Math.round(prevH.heightPx)} → ${Math.round(heightPx)} px) dù cùng bối cảnh.`,
          suggestion: 'Giữ đồng nhất scale/depth hoặc đổi shotSize rõ ràng (vd wide → close-up).',
        });
      }
      prevCharHeightPx.set(pl.characterId, { shotId: shot.id, heightPx, bgId: shot.backgroundId });
    }

    // 4. Kiểm tra hướng nhìn đối thoại & quy tắc 180 độ khi có 2 nhân vật
    if (placedChars.length === 2) {
      const sorted = [...placedChars].sort((a, b) => a.x - b.x);
      const leftChar = sorted[0]!;
      const rightChar = sorted[1]!;

      const speakersInShot = new Set(shot.lines.map((l) => l.speaker));
      const isDialogue = speakersInShot.size >= 2;
      if (isDialogue && (leftChar.facing === 'left' || rightChar.facing === 'right')) {
        warnings.push({
          code: 'DIALOGUE_FACING_MISMATCH',
          severity: 'warn',
          shotId: shot.id,
          targetType: 'shot',
          message: `Cảnh ${shot.id}: Hai nhân vật đang đối thoại nhưng không quay mặt về phía nhau (trái quay "${leftChar.facing}", phải quay "${rightChar.facing}").`,
          suggestion: 'Đặt nhân vật bên trái facing: "right" và nhân vật bên phải facing: "left".',
        });
      }

      // Quy tắc 180°: kiểm tra đổi vị trí trái/phải trong cùng bối cảnh ở 2 cảnh liên tiếp
      const pairKey = [leftChar.id, rightChar.id].sort().join('::');
      const prevPair = prevPairOrder.get(pairKey);
      if (prevPair && prevShot && prevPair.bgId === shot.backgroundId && prevPair.leftId !== leftChar.id) {
        warnings.push({
          code: 'RULE_180_VIOLATION',
          severity: 'warn',
          shotId: shot.id,
          targetType: 'shot',
          message: `Cảnh ${shot.id}: Vi phạm quy tắc 180° — hai nhân vật đổi vị trí trái/phải so với cảnh ${prevPair.shotId} trong cùng bối cảnh.`,
          suggestion: 'Giữ nguyên vị trí trái/phải của cặp nhân vật khi giữ cùng bối cảnh.',
        });
      }
      prevPairOrder.set(pairKey, {
        shotId: shot.id,
        bgId: shot.backgroundId,
        leftId: leftChar.id,
        rightId: rightChar.id,
      });
    }

    // 5. Kiểm tra từng đạo cụ: tỷ lệ thế giới, đạo cụ trái bối cảnh, lơ lửng, ngoài khung, người cao hơn nhà/cây
    for (const prop of shot.props) {
      const spec = getWorldPropSpec(prop.propId);
      const isAirborne = AIRBORNE_MOTIONS.has(prop.motion);

      let propX = prop.x;
      let propY = prop.y;
      let pScale = 1;

      if (prop.standAt) {
        const resolved = resolveStandAtToStage({
          standAt: prop.standAt,
          zone: primaryZone,
          horizonY,
          cameraAngle,
        });
        propX = resolved.x;
        propY = resolved.yFeet;
        pScale = resolved.perspectiveScale;
      } else if (enhanced) {
        pScale = computePerspectiveScaleAtY({ yFeet: propY, horizonY, cameraAngle });
      }

      const scaleRes = computePropRenderScale({
        propId: prop.propId,
        enhanced,
        requestedScaleMode: prop.scaleMode,
        realSizeM: prop.realSizeM,
        userScale: prop.scale,
        perspectiveScale: pScale,
      });

      // 5a. Đạo cụ trái bối cảnh (vd xe hơi/xe máy trong phòng khách)
      if (
        scaleRes.effectiveScaleMode !== 'overlay' &&
        ref.forbiddenPropCategories.includes(spec.category)
      ) {
        warnings.push({
          code: 'PROP_FORBIDDEN_FOR_SCENE',
          severity: 'warn',
          shotId: shot.id,
          targetType: 'prop',
          targetId: prop.propId,
          message: `Cảnh ${shot.id}: Đạo cụ "${prop.propId}" (${spec.category}) không phù hợp trong bối cảnh "${ref.name}".`,
          suggestion: 'Đổi sang bối cảnh ngoài trời hoặc chuyển scaleMode thành "overlay" nếu chỉ dùng làm biểu tượng minh họa.',
        });
      }

      // 5b. Đạo cụ ngoài khung hình
      if (propX < -40 || propX > STAGE_W_REF + 40 || propY < -40 || propY > STAGE_H_REF + 40) {
        warnings.push({
          code: 'OBJECT_OUT_OF_FRAME',
          severity: 'warn',
          shotId: shot.id,
          targetType: 'prop',
          targetId: prop.propId,
          message: `Cảnh ${shot.id}: Đạo cụ "${prop.propId}" nằm ngoài khung hình (${Math.round(propX)}, ${Math.round(propY)}).`,
          suggestion: 'Đưa tọa độ X vào [80..1000] và Y vào [260..1500].',
        });
      }

      // 5c. Đạo cụ cần chạm đất nhưng đang lơ lửng không có chuyển động bay/nhảy
      if (
        spec.groundBound &&
        scaleRes.effectiveScaleMode === 'world' &&
        ref.category !== 'abstract' &&
        !isAirborne &&
        propY < primaryZone.minY - 80
      ) {
        warnings.push({
          code: 'PROP_FLOATING_GROUND_BOUND',
          severity: 'warn',
          shotId: shot.id,
          targetType: 'prop',
          targetId: prop.propId,
          message: `Cảnh ${shot.id}: Đạo cụ "${prop.propId}" đang lơ lửng trên cao (y = ${Math.round(propY)} px) nhưng không có chuyển động bay/lơ lửng.`,
          suggestion: 'Đặt xuống mặt đất qua standAt / y ≥ ' + primaryZone.minY + ' hoặc chuyển scaleMode thành "overlay".',
        });
      }

      // 5d. Lệch tỷ lệ thế giới > ±30% hoặc người cao hơn nhà/cây ở cùng độ sâu
      if (scaleRes.effectiveScaleMode === 'world') {
        const userFactor = prop.scale ?? 1;
        if (Math.abs(userFactor - 1) > maxDev) {
          warnings.push({
            code: 'PROP_SCALE_DEVIATION',
            severity: 'warn',
            shotId: shot.id,
            targetType: 'prop',
            targetId: prop.propId,
            message: `Cảnh ${shot.id}: Đạo cụ "${prop.propId}" đang chỉnh hệ số scale = ${userFactor}× (lệch quá ±${Math.round(maxDev * 100)}% so với kích thước thực ${scaleRes.expectedRealHeightM} m).`,
            suggestion: 'Đưa hệ số scale về khoảng 0.7–1.3 để giữ tỷ lệ thế giới tự nhiên.',
          });
        }

        if (spec.category === 'building' || prop.propId === 'tree') {
          for (const ch of placedChars) {
            const sameDepth = Math.abs(ch.yFeet - propY) < 160;
            if (sameDepth && ch.heightPx > scaleRes.renderedHeightPx) {
              warnings.push({
                code: 'CHAR_TALLER_THAN_ANCHOR',
                severity: 'warn',
                shotId: shot.id,
                targetType: 'prop',
                targetId: prop.propId,
                message: `Cảnh ${shot.id}: Nhân vật (${Math.round(ch.heightPx)} px) đang cao hơn "${prop.propId}" (${Math.round(scaleRes.renderedHeightPx)} px) ở cùng độ sâu.`,
                suggestion: 'Bật chế độ bối cảnh Enhanced hoặc đặt scaleMode: "world" với realSizeM ≥ 3.5 m.',
              });
            }
          }
        }
      }

      // 5e. Chống che khuất mặt/thân trên nhân vật bởi đạo cụ tiền cảnh (đặc biệt bàn/đạo cụ 2.5D)
      if (scaleRes.effectiveScaleMode !== 'overlay') {
        const propTopY = propY - scaleRes.renderedHeightPx;
        for (const ch of placedChars) {
          const isForeground = propY >= ch.yFeet - 35 || prop.layer === 'foreground';
          const horizontalOverlap = Math.abs(propX - ch.x) < 165;
          const torsoMidY = ch.yFeet - ch.heightPx * 0.56;
          if (isForeground && horizontalOverlap && propTopY < torsoMidY) {
            warnings.push({
              code: 'PROP_OCCLUDING_FACE',
              severity: 'warn',
              shotId: shot.id,
              targetType: 'prop',
              targetId: prop.propId,
              message: `Cảnh ${shot.id}: Đạo cụ tiền cảnh "${prop.propId}" đang che tầm nhìn mặt/thân trên của nhân vật "${ch.id}".`,
              suggestion: 'Hạ chiều cao/scale đạo cụ tiền cảnh xuống dưới tầm ngực hoặc dịch sang mép bàn.',
            });
          }
        }
      }
    }

    prevShot = shot;
  }

  return warnings;
}
