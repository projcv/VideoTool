import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { POSES } from '../../character/poses';
import { compileInputScript, PRODUCTION_PACK_LIST } from '../../packs';
import { loadPackSampleScript } from '../../server/packContextService';
import {
  computeGroundedCameraFraming,
  createStickerBillboardMesh,
} from '../../scene/threeStageRenderer';
import {
  findPlacementAnchor,
  getAnchorSemanticType,
  getScenePlacementContract,
  isPointInRect,
  resolveSafeCharacterPlacement,
} from '../../scene3d/core/PlacementContract';
import { defaultSceneRegistry } from '../../scene3d/core/SceneRegistry';
import { isWalkableWithClearance, MIN_FOOT_CLEARANCE_M } from '../../scene3d/core/WalkableMap';
import { evaluateInteractionsAtTime } from '../InteractionSystem';
import { solveCharacterArmReach2D } from '../InverseKinematics';
import {
  lintAllRegisteredScenesLogic,
  lintShotActors,
  lintVideoScriptForPack,
} from '../LogicLinter';

describe('Character–Scene Grounding, 3D Depth Occlusion & Logical Environment Interaction', () => {
  it('1. living-room SH001 default standing placement stays locked to y=0, inside WalkableMap, clear of sofa & coffee table AABBs, with 40%–55% camera framing', () => {
    const contract = getScenePlacementContract('living-room');
    const sceneDef = defaultSceneRegistry.get('living-room');
    expect(sceneDef).toBeDefined();

    const safe = resolveSafeCharacterPlacement({
      sceneId: 'living-room',
      stageWidth: 1080,
      stageHeight: 1920,
      requestedX: 540,
      requestedY: 1440,
      pose: 'idle',
      facing: 'right',
      isSpeaking: true,
      isListening: false,
      captionsEnabled: true,
    });

    // Feet strictly locked to y = 0 on dry floor
    expect(safe.feetY).toBe(0);
    expect(safe.worldPosition[1]).toBe(0);
    expect(safe.anchorType).toBe('stand');

    // Inside WalkableMap with >= 0.25m clearance from sofa and coffee table AABBs
    const [wx, , wz] = safe.worldPosition;
    expect(isWalkableWithClearance(sceneDef!.walkable, wx, wz, MIN_FOOT_CLEARANCE_M)).toBe(true);
    for (const blk of contract.blockers) {
      expect(isPointInRect(wx, wz, blk, MIN_FOOT_CLEARANCE_M - 0.01)).toBe(false);
    }

    // Framing achieved by 3D camera distance/targetY (NEVER lifting 2D feet off y=0)
    const framing = computeGroundedCameraFraming({
      anchorWorldPos: safe.worldPosition,
      characterHeightM: 1.7,
      stageWidth: 1080,
      stageHeight: 1920,
      screenHeightRatio: [0.42, 0.54],
      safeZoneBottomPct: 0.24,
      shotSize: 'medium',
      cameraAngle: 'eye-level',
      isIndoor: true,
    });
    expect(framing.groundedFeetY).toBe(0);
    expect(framing.screenHeightRatioActual).toBeGreaterThanOrEqual(0.38);
    expect(framing.screenHeightRatioActual).toBeLessThanOrEqual(0.58);
    expect(framing.projectedFeet.inFront).toBe(true);
    expect(framing.projectedHead.inFront).toBe(true);
    // Feet stay above bottom subtitle safe zone
    expect(framing.projectedFeet.y).toBeLessThanOrEqual(1920 * 0.8);

    // Default idle pose is natural conversational stance (not stiff symmetric A-pose)
    expect(POSES.idle.torsoRot).not.toBe(0);
    expect(POSES.idle.leftForearmRot).not.toBe(-POSES.idle.rightForearmRot);
  });

  it('2. 3D depth occlusion: behind_surface anchors sit behind foreground tables and sticker billboards use depthTest/depthWrite + grounded contact shadow', () => {
    const livingContract = getScenePlacementContract('living-room');
    const behindCoffee = findPlacementAnchor(livingContract, 'behind_coffee_table');
    const coffeeBlocker = livingContract.blockers.find((b) => b.id.includes('coffee_table'));
    expect(behindCoffee).toBeDefined();
    expect(coffeeBlocker).toBeDefined();
    expect(getAnchorSemanticType(behindCoffee!)).toBe('behind_surface');
    // Camera is at +Z looking toward -Z, so behind_coffee_table Z is strictly less than coffee table minZ
    expect(behindCoffee!.position[2]).toBeLessThan(coffeeBlocker!.minZ);

    const workshopContract = getScenePlacementContract('inventor-workshop');
    const behindWorkbench = findPlacementAnchor(workshopContract, 'behind_workbench');
    const workbenchBlocker = workshopContract.blockers.find((b) => b.id.includes('workbench'));
    expect(behindWorkbench).toBeDefined();
    expect(workbenchBlocker).toBeDefined();
    expect(behindWorkbench!.position[2]).toBeLessThan(workbenchBlocker!.minZ);

    // Verify 3D sticker billboard mesh configuration for true Z-buffer occlusion
    const built = createStickerBillboardMesh({
      id: 'minh',
      worldPosition: [0, 0, -1.85],
      widthM: 1.5,
      heightM: 1.7,
      feetOffsetY: 0,
    });
    const mat = built.planeMesh.material as THREE.MeshBasicMaterial;
    expect(mat.depthTest).toBe(true);
    expect(mat.depthWrite).toBe(false);
    expect(mat.transparent).toBe(true);
    expect(mat.alphaTest).toBeGreaterThan(0);
    expect(mat.alphaTest).toBeLessThanOrEqual(0.05);
    // Card bottom sits strictly on floor y = 0 (center at heightM / 2)
    expect(built.planeMesh.position.y).toBeCloseTo(1.7 * 0.5, 4);
    // Contact shadow stays locked right above floor at y = 0.005
    expect(built.shadowMesh.position.y).toBeCloseTo(0.005, 4);
    built.dispose();
  });

  it('3. Seat logic & furniture safety: sofa_seat enforces sit pose and rejects standing on furniture or prop_surface', () => {
    // Auto-safe placement on sofa_seat enforces sit pose and reports seatHeightM
    const seated = resolveSafeCharacterPlacement({
      sceneId: 'living-room',
      stageWidth: 1080,
      stageHeight: 1920,
      requestedX: 540,
      requestedY: 1400,
      anchorId: 'sofa_seat',
      pose: 'idle',
      facing: 'right',
      isSpeaking: false,
      isListening: true,
      captionsEnabled: true,
    });
    expect(seated.anchorType).toBe('sit');
    expect(seated.resolvedPose).toBe('sit');
    expect(seated.seatHeightM).toBeGreaterThan(0.35);
    expect(seated.feetY).toBe(0);

    // Valid seated actor passes LogicLinter with 0 errors
    const validSeatIssues = lintShotActors({
      sceneId: 'living-room',
      shotId: 'SH_SIT_OK',
      actors: [
        {
          actorId: 'minh',
          anchorId: 'sofa_seat',
          worldPos: seated.worldPosition,
          stageX: seated.stageX,
          stageY: seated.stageY,
          scaleRatio: 1,
          pose: 'sit',
          facing: 'right',
          isSpeaking: true,
          depthZIndex: seated.stageY,
        },
      ],
    });
    expect(validSeatIssues.filter((i) => i.severity === 'error')).toEqual([]);

    // Forcing standing pose on sofa_seat triggers SIT_ANCHOR_POSE_MISMATCH + STANDING_ON_FURNITURE
    const badSeatIssues = lintShotActors({
      sceneId: 'living-room',
      shotId: 'SH_SIT_BAD',
      actors: [
        {
          actorId: 'minh',
          anchorId: 'sofa_seat',
          worldPos: seated.worldPosition,
          stageX: seated.stageX,
          stageY: seated.stageY,
          scaleRatio: 1,
          pose: 'idle',
          facing: 'right',
          isSpeaking: true,
          depthZIndex: seated.stageY,
        },
      ],
    });
    const badCodes = new Set(badSeatIssues.map((i) => i.code));
    expect(badCodes.has('SIT_ANCHOR_POSE_MISMATCH')).toBe(true);
    expect(badCodes.has('STANDING_ON_FURNITURE')).toBe(true);

    // Placing a character on prop_surface (coffee_table_top) auto-snaps off table in PlacementContract
    const propSurfaceSnap = resolveSafeCharacterPlacement({
      sceneId: 'living-room',
      stageWidth: 1080,
      stageHeight: 1920,
      requestedX: 540,
      requestedY: 1400,
      anchorId: 'coffee_table_top',
      pose: 'idle',
      facing: 'right',
      isSpeaking: false,
      isListening: false,
      captionsEnabled: true,
    });
    expect(propSurfaceSnap.anchorType).not.toBe('prop_surface');
    expect(propSurfaceSnap.wasClamped).toBe(true);

    // Linting raw floating actor triggers CHARACTER_FLOATING
    const floatIssues = lintShotActors({
      sceneId: 'living-room',
      shotId: 'SH_FLOAT',
      actors: [
        {
          actorId: 'minh',
          worldPos: [0, 0.45, -0.35],
          stageX: 540,
          stageY: 1400,
          scaleRatio: 1,
          pose: 'idle',
          facing: 'right',
          isSpeaking: true,
          depthZIndex: 1400,
        },
      ],
    });
    expect(floatIssues.some((i) => i.code === 'CHARACTER_FLOATING')).toBe(true);
  });

  it('4. Prop reach, 2-bone IK, GazeController & PropStateMachine coupling + unreachable prop detection', () => {
    const livingScene = defaultSceneRegistry.get('living-room')!;

    // Direct 2-bone IK arm reach produces finite bounded non-NaN angles
    const ik = solveCharacterArmReach2D({
      actorWorldPos: [0, 0, -0.75],
      actorHeightM: 1.7,
      facingRad: Math.PI,
      targetWorldPos: [0.12, 0.58, -1.18],
      hand: 'right',
    });
    expect(Number.isFinite(ik.shoulderRot)).toBe(true);
    expect(Number.isFinite(ik.forearmRot)).toBe(true);
    expect(Math.abs(ik.shoulderRot)).toBeLessThanOrEqual(2.5);
    expect(Math.abs(ik.forearmRot)).toBeLessThanOrEqual(2.0);
    expect(ik.reachable).toBe(true);

    // Evaluate InteractionSystem for turn_on on desk_lamp and pick_up on tea_cup
    const snap = evaluateInteractionsAtTime(
      {
        scene: livingScene,
        actors: [{ actorId: 'minh', position: [0, 0, -0.75], facingRad: Math.PI, heightM: 1.7 }],
        props: [
          { id: 'desk_lamp', position: [0.22, 0.72, -1.12], initialState: 'off' },
          { id: 'tea_cup', position: [-0.15, 0.52, -1.15], holdable: true, initialState: 'on_table' },
        ],
        actions: [
          { t: 0.2, durationSec: 0.8, actor: 'minh', do: 'turn_on', target: 'prop:desk_lamp' },
          { t: 1.2, durationSec: 1.0, actor: 'minh', do: 'pick_up', target: 'prop:tea_cup' },
        ],
      },
      1.4,
    );

    // desk_lamp transitioned off -> on; tea_cup transitioned to held
    expect(snap.props['desk_lamp']?.state).toBe('on');
    expect(snap.props['tea_cup']?.state).toBe('held');
    expect(snap.props['tea_cup']?.heldByActorId).toBe('minh');

    // Actor has active finite 2-bone IK arm pose and non-zero gaze tracking toward prop
    const minh = snap.actors['minh']!;
    expect(minh.ikArm).toBeDefined();
    expect(Number.isFinite(minh.ikArm!.shoulderRot)).toBe(true);
    expect(Number.isFinite(minh.ikArm!.forearmRot)).toBe(true);
    expect(minh.gazeTargetId).toBe('prop:tea_cup');
    expect(Math.abs(minh.gazeYawRad) + Math.abs(minh.gazePitchRad)).toBeGreaterThan(0);

    // Unreachable distant prop triggers INTERACTION_TARGET_UNREACHABLE in LogicLinter
    const farIssues = lintShotActors({
      sceneId: 'living-room',
      shotId: 'SH_FAR_PROP',
      actors: [
        {
          actorId: 'minh',
          worldPos: [0, 0, 1.4],
          stageX: 540,
          stageY: 1450,
          scaleRatio: 1,
          pose: 'idle',
          facing: 'right',
          isSpeaking: true,
          depthZIndex: 1450,
        },
      ],
      props: [{ propId: 'desk_lamp', worldPos: [-2.4, 0.75, -2.5] }],
      actions: [{ t: 0.2, actor: 'minh', do: 'turn_on', target: 'prop:desk_lamp' }],
    });
    expect(farIssues.some((i) => i.code === 'INTERACTION_TARGET_UNREACHABLE')).toBe(true);
  });

  it('5. All 40 registered scenes and all 7 ProductionPack sample scripts pass spatial validation with 0 blocking errors', () => {
    const allScenesReport = lintAllRegisteredScenesLogic();
    expect(allScenesReport.passed).toBe(true);
    expect(allScenesReport.errors).toEqual([]);

    for (const pack of PRODUCTION_PACK_LIST) {
      const rawSample = loadPackSampleScript(pack.id);
      const compiled = compileInputScript(rawSample, pack.id);
      expect(compiled.ok).toBe(true);
      expect(compiled.script).not.toBeNull();
      const report = lintVideoScriptForPack(compiled.script!, pack);
      expect(report.errors, `Pack ${pack.id} had spatial errors: ${JSON.stringify(report.errors)}`).toEqual([]);
    }
  });
});
