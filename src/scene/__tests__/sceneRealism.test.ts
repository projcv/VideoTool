import { Container } from 'pixi.js';
import { describe, expect, it } from 'vitest';
import {
  BACKGROUND_MANIFEST,
  DEFAULT_SETTINGS,
  STARTER_CHARACTERS,
  STARTER_SCRIPT,
} from '../../shared/assets';
import {
  CustomBackgroundStyleSchema,
  DEFAULT_PROJECT_STYLE,
  type CameraAngle,
  type Script,
  type Shot,
  type TimeOfDay,
} from '../../shared/schemas';
import { buildTimeline, resolveStateAt } from '../../shared/timeline';
import {
  buildKaraokeCaptionContainer,
  computeCameraTransform,
  getCaptionSafeHorizontalBounds,
  resolveProjectStyles,
} from '../../styles';
import { AUTO_DIRECT_RULES, resolveAutoDirectForScript } from '../autoDirect';
import {
  computeHorizonY,
  computePerspectiveScaleAtY,
  DEFAULT_HORIZON_BY_ANGLE,
  resolvePerspectiveCamera,
  resolveStandAtToStage,
} from '../cameraModel';
import { composeSceneOnStage, SAFE_BOTTOM, SAFE_TOP } from '../composer';
import { buildEnhancedBackgroundLayers } from '../enhancedBackgrounds';
import { detectNatureTheme } from '../natureThemes';
import { buildPropView } from '../props';
import { getSceneReference, SCENE_REFERENCE_MAP } from '../refs';
import { validateSceneLogic } from '../sceneValidator';
import { buildThreeScene } from '../threeScenes';
import {
  computeCharacterHeightPx,
  computePropRenderScale,
  REF_GROUND_Y,
  RIG_ADULT_EYE_PX,
} from '../worldScale';

function makeBaseShot(overrides: Partial<Shot> = {}): Shot {
  return {
    id: 'SH001',
    title: 'Cảnh kiểm thử',
    backgroundId: 'city-street',
    camera: 'static',
    transition: 'cut',
    weather: 'none',
    sceneType: 'story',
    showSpeechBubble: true,
    characters: [
      {
        characterId: STARTER_CHARACTERS[0]!.id,
        slot: 'left',
        facing: 'right',
        initialPose: 'talk',
        initialEmotion: 'neutral',
        scale: 1,
        motion: 'none',
        startAtMs: 0,
      },
    ],
    props: [],
    lines: [
      {
        speaker: STARTER_CHARACTERS[0]!.id,
        text: 'Xin chào cả nhà hôm nay trời rất đẹp.',
        emotion: 'neutral',
        pose: 'talk',
      },
    ],
    sfx: [],
    ...overrides,
  };
}

function makeScript(shots: Shot[], enhanced = true): Script {
  return {
    meta: { topic: 'Kiểm thử bối cảnh', language: 'vi', targetDurationMs: 60000, seed: 12345 },
    customBackgrounds: [],
    customObjects: [],
    style: {
      ...DEFAULT_PROJECT_STYLE,
      sceneQuality: enhanced ? 'enhanced' : 'standard',
    },
    shots,
  };
}

describe('Hệ thống Tỷ lệ Thế giới & Phối cảnh (World Scale & Camera Model)', () => {
  it('tỷ lệ phối cảnh tăng đơn điệu theo yFeet ở các góc ngang tầm mắt, góc thấp và góc cao', () => {
    const angles: CameraAngle[] = ['eye-level', 'low-angle', 'high-angle'];
    for (const cameraAngle of angles) {
      const horizonY = computeHorizonY({ cameraAngle });
      const yNearFar = [horizonY + 100, horizonY + 180, horizonY + 260, horizonY + 340];
      const scales = yNearFar.map((yFeet) =>
        computePerspectiveScaleAtY({ yFeet, horizonY, cameraAngle }),
      );
      for (let i = 1; i < scales.length; i += 1) {
        expect(scales[i]!).toBeGreaterThan(scales[i - 1]!);
      }
    }
  });

  it('bảo toàn bất biến tầm mắt trùng đường chân trời ở eye-level tại mọi độ sâu', () => {
    const horizonY = DEFAULT_HORIZON_BY_ANGLE['eye-level'];
    expect(horizonY).toBe(REF_GROUND_Y - RIG_ADULT_EYE_PX);

    for (const yFeet of [1120, 1260, 1410, 1540, 1620]) {
      const pScale = computePerspectiveScaleAtY({
        yFeet,
        horizonY,
        cameraAngle: 'eye-level',
      });
      const eyeY = yFeet - RIG_ADULT_EYE_PX * pScale;
      expect(Math.abs(eyeY - horizonY)).toBeLessThan(0.5);
    }
  });

  it('house-model & tree ở chế độ world luôn cao hơn người trưởng thành tại cùng độ sâu; overlay giữ khung gọn', () => {
    const adultPx = computeCharacterHeightPx({
      ageGroup: 'adult',
      heightScale: 1,
      perspectiveScale: 1,
      enhanced: true,
    });
    const houseWorld = computePropRenderScale({
      propId: 'house-model',
      enhanced: true,
      requestedScaleMode: 'world',
      perspectiveScale: 1,
    });
    const treeWorld = computePropRenderScale({
      propId: 'tree',
      enhanced: true,
      requestedScaleMode: 'world',
      perspectiveScale: 1,
    });
    const houseOverlay = computePropRenderScale({
      propId: 'house-model',
      enhanced: true,
      perspectiveScale: 1,
    });

    expect(houseWorld.renderedHeightPx).toBeGreaterThan(adultPx);
    expect(treeWorld.renderedHeightPx).toBeGreaterThan(adultPx);
    expect(houseOverlay.effectiveScaleMode).toBe('overlay');
    expect(houseOverlay.isOverlayCard).toBe(true);
    expect(houseOverlay.renderedHeightPx).toBeLessThan(adultPx);
  });

  it('resolveStandAtToStage trả về nhân vật đứng sâu hơn (depth lớn hơn) có yFeet nhỏ hơn và scale nhỏ hơn', () => {
    const ref = getSceneReference('city-street');
    const zone = ref.standZones[0]!;
    const horizonY = computeHorizonY({ cameraAngle: 'eye-level', sceneHorizonOverride: ref.horizonByAngle });
    const nearPos = resolveStandAtToStage({ standAt: { x: 0.3, depth: 0.1 }, zone, horizonY, cameraAngle: 'eye-level' });
    const farPos = resolveStandAtToStage({ standAt: { x: 0.7, depth: 0.9 }, zone, horizonY, cameraAngle: 'eye-level' });

    expect(farPos.yFeet).toBeLessThan(nearPos.yFeet);
    expect(farPos.perspectiveScale).toBeLessThan(nearPos.perspectiveScale);
    expect(farPos.depthZ).toBeGreaterThan(nearPos.depthZ);
  });

  it('resolvePerspectiveCamera điều chỉnh framingScale và backgroundBlurAmount rõ ràng theo shotSize', () => {
    const est = resolvePerspectiveCamera({ shotSize: 'establishing' });
    const wide = resolvePerspectiveCamera({ shotSize: 'wide' });
    const med = resolvePerspectiveCamera({ shotSize: 'medium' });
    const cu = resolvePerspectiveCamera({ shotSize: 'close-up' });

    expect(est.framingScale).toBeLessThan(wide.framingScale);
    expect(med.framingScale).toBeGreaterThan(wide.framingScale);
    expect(cu.framingScale).toBeGreaterThan(med.framingScale);
    expect(cu.backgroundBlurAmount).toBeGreaterThan(med.backgroundBlurAmount);
  });
});

describe('Hồ sơ Tham chiếu 16 Bối cảnh chuẩn & 7 Custom Style (SceneReference)', () => {
  it('phủ đủ 100% 16 bối cảnh trong BACKGROUND_MANIFEST với standZones, scaleAnchors và 3 thời điểm ánh sáng', () => {
    for (const bg of BACKGROUND_MANIFEST) {
      const ref = SCENE_REFERENCE_MAP.get(bg.id);
      expect(ref, `Thiếu SceneReference cho ${bg.id}`).toBeDefined();
      expect(ref!.standZones.length).toBeGreaterThanOrEqual(1);
      expect(ref!.scaleAnchors.length).toBeGreaterThanOrEqual(1);
      expect(ref!.lighting.day.skyTop).toMatch(/^#[0-9a-fA-F]{6}$/);
      expect(ref!.lighting.sunset.skyTop).toMatch(/^#[0-9a-fA-F]{6}$/);
      expect(ref!.lighting.night.skyTop).toMatch(/^#[0-9a-fA-F]{6}$/);
    }
  });

  it('phủ đủ cả 7 phong cách customBackgroundStyle (room, outdoor, nature, studio, tech, space, minimal)', () => {
    for (const style of CustomBackgroundStyleSchema.options) {
      const ref = getSceneReference(`custom-${style}`, {
        id: `custom-${style}`,
        label: `Bối cảnh ${style}`,
        style,
        skyTop: '#2563EB',
        skyBottom: '#DBEAFE',
        wall: '#E2E8F0',
        floor: '#64748B',
        accent: '#F59E0B',
        timeOfDay: 'day',
      });
      expect(ref.standZones.length).toBeGreaterThanOrEqual(1);
      expect(ref.scaleAnchors.length).toBeGreaterThanOrEqual(1);
    }
  });
});

describe('Bộ đạo diễn góc máy tự động (autoDirect)', () => {
  it('chọn toàn cảnh cho cảnh mới, cận cảnh cho cao trào cảm xúc, chống lặp > 3 cảnh và luôn tôn trọng ghi đè người dùng', () => {
    const script = makeScript([
      makeBaseShot({ id: 'SH001', backgroundId: 'city-street', transition: 'fade' }),
      makeBaseShot({ id: 'SH002', backgroundId: 'city-street' }),
      makeBaseShot({ id: 'SH003', backgroundId: 'city-street' }),
      makeBaseShot({ id: 'SH004', backgroundId: 'city-street' }),
      makeBaseShot({ id: 'SH005', backgroundId: 'city-street' }),
      makeBaseShot({
        id: 'SH006',
        backgroundId: 'city-street',
        lines: [{ speaker: STARTER_CHARACTERS[0]!.id, text: 'Không thể tin được!', emotion: 'angry', pose: 'shrug' }],
      }),
      makeBaseShot({
        id: 'SH007',
        backgroundId: 'city-street',
        explainer: {
          type: 'bar-chart',
          title: 'Biểu đồ',
          unit: '%',
          items: [{ label: 'A', value: 50, color: '#3B82F6' }],
        },
      }),
      makeBaseShot({
        id: 'SH008',
        backgroundId: 'city-street',
        cameraAngle: 'high-angle',
        shotSize: 'wide',
      }),
    ]);

    const decisions = resolveAutoDirectForScript(script, true);
    expect(decisions.get('SH001')?.shotSize).toBe('establishing');
    expect(decisions.get('SH006')?.shotSize).toBe('close-up');
    expect(decisions.get('SH006')?.cameraAngle).toBe('low-angle');
    expect(decisions.get('SH007')?.shotSize).toBe('wide');
    expect(decisions.get('SH008')?.cameraAngle).toBe('high-angle');
    expect(decisions.get('SH008')?.shotSize).toBe('wide');
    expect(decisions.get('SH008')?.wasOverriddenByUser).toBe(true);

    // Kiểm tra bất biến không lặp cùng shotSize quá maxConsecutiveSameShotSize trên chuỗi tự động SH002..SH005
    let streak = 1;
    const autoSeq = ['SH002', 'SH003', 'SH004', 'SH005'].map((id) => decisions.get(id)!.shotSize);
    for (let i = 1; i < autoSeq.length; i += 1) {
      if (autoSeq[i] === autoSeq[i - 1]) {
        streak += 1;
      } else {
        streak = 1;
      }
      expect(streak).toBeLessThanOrEqual(AUTO_DIRECT_RULES.maxConsecutiveSameShotSize);
    }
  });
});

describe('Bộ kiểm tra logic cảnh quay (validateSceneLogic)', () => {
  it('phát hiện chính xác các lỗi logic cốt lõi (thời tiết, hướng nhìn, 180°, đạo cụ trái cảnh, lơ lửng, cắt đột ngột, người cao hơn nhà)', () => {
    const c1 = STARTER_CHARACTERS[0]!.id;
    const c2 = STARTER_CHARACTERS[1]!.id;

    const script = makeScript([
      makeBaseShot({
        id: 'SH001',
        backgroundId: 'living-room',
        timeOfDay: 'night',
        weather: 'sunbeams',
        characters: [
          { characterId: c1, slot: 'left', facing: 'left', initialPose: 'talk', initialEmotion: 'neutral', scale: 1, motion: 'none', startAtMs: 0 },
          { characterId: c2, slot: 'right', facing: 'right', initialPose: 'idle', initialEmotion: 'neutral', scale: 1, motion: 'none', startAtMs: 0 },
        ],
        props: [
          { propId: 'car', layer: 'mid', x: 540, y: 1410, scale: 1, motion: 'none', startAtMs: 0, scaleMode: 'world' },
        ],
        lines: [
          { speaker: c1, text: 'Chào em.', emotion: 'neutral', pose: 'talk' },
          { speaker: c2, text: 'Chào anh.', emotion: 'neutral', pose: 'talk' },
        ],
      }),
      makeBaseShot({
        id: 'SH002',
        backgroundId: 'living-room',
        transition: 'cut',
        characters: [
          // Đổi trái-phải trong cùng bối cảnh -> vi phạm 180°
          { characterId: c2, slot: 'left', facing: 'right', initialPose: 'idle', initialEmotion: 'neutral', scale: 1, motion: 'none', startAtMs: 0 },
          { characterId: c1, slot: 'right', facing: 'left', initialPose: 'talk', initialEmotion: 'neutral', scale: 1, motion: 'none', startAtMs: 0 },
        ],
      }),
      makeBaseShot({
        id: 'SH003',
        backgroundId: 'city-street',
        transition: 'cut',
        characters: [
          { characterId: c1, slot: 'left', x: 300, y: 800, facing: 'right', initialPose: 'talk', initialEmotion: 'neutral', scale: 1, motion: 'none', startAtMs: 0 },
        ],
        props: [
          { propId: 'dog', layer: 'mid', x: 540, y: 500, scale: 1, motion: 'none', startAtMs: 0, scaleMode: 'world' },
          { propId: 'house-model', layer: 'mid', x: 300, y: 800, scale: 0.25, motion: 'none', startAtMs: 0, scaleMode: 'world' },
        ],
      }),
    ]);

    const warnings = validateSceneLogic(script, STARTER_CHARACTERS, { enhanced: true });
    const codes = new Set(warnings.map((w) => w.code));

    expect(codes.has('WEATHER_LIGHTING_CONFLICT')).toBe(true);
    expect(codes.has('DIALOGUE_FACING_MISMATCH')).toBe(true);
    expect(codes.has('PROP_FORBIDDEN_FOR_SCENE')).toBe(true);
    expect(codes.has('RULE_180_VIOLATION')).toBe(true);
    expect(codes.has('ABRUPT_LOCATION_CUT')).toBe(true);
    expect(codes.has('CHAR_OUTSIDE_STAND_ZONE')).toBe(true);
    expect(codes.has('PROP_FLOATING_GROUND_BOUND')).toBe(true);
    expect(codes.has('CHAR_TALLER_THAN_ANCHOR')).toBe(true);
  });
});

describe('Dựng 16 bối cảnh đa lớp Enhanced & Tương thích ngược Standard', () => {
  it('buildEnhancedBackgroundLayers dựng thành công toàn bộ 16 bối cảnh × 3 thời điểm × 4 góc máy không lỗi', () => {
    const times: TimeOfDay[] = ['day', 'sunset', 'night'];
    const angles: CameraAngle[] = ['eye-level', 'low-angle', 'high-angle', 'top-down'];

    for (const bg of BACKGROUND_MANIFEST) {
      for (const timeOfDay of times) {
        for (const cameraAngle of angles) {
          const built = buildEnhancedBackgroundLayers({
            backgroundId: bg.id,
            timeOfDay,
            cameraAngle,
            horizonY: computeHorizonY({ cameraAngle }),
            seed: 4242,
            timeMs: 1500,
          });
          expect(built.skyLayer).toBeDefined();
          expect(built.farLayer).toBeDefined();
          expect(built.midLayer).toBeDefined();
          expect(built.nearGroundLayer).toBeDefined();
          expect(built.dynamicLayer).toBeDefined();
          expect(built.fgOverlayLayer).toBeDefined();
          built.skyLayer.destroy({ children: true });
          built.farLayer.destroy({ children: true });
          built.midLayer.destroy({ children: true });
          built.nearGroundLayer.destroy({ children: true });
          built.dynamicLayer.destroy({ children: true });
          built.fgOverlayLayer.destroy({ children: true });
        }
      }
    }
  });

  it('composeSceneOnStage chạy ổn định ở cả standard và enhanced trên STARTER_SCRIPT; exportShowShotCodeHud mặc định false', () => {
    expect(DEFAULT_SETTINGS.exportShowShotCodeHud).toBe(false);
    expect(DEFAULT_PROJECT_STYLE.sceneQuality).toBe('standard');
    expect(DEFAULT_PROJECT_STYLE.autoDirect).toBe(false);

    const headlessScript: Script = {
      ...STARTER_SCRIPT,
      shots: STARTER_SCRIPT.shots.map((s) => ({ ...s, showSpeechBubble: false })),
    };
    const timeline = buildTimeline(headlessScript, {}, DEFAULT_SETTINGS);
    const state = resolveStateAt(timeline, headlessScript, STARTER_CHARACTERS, 500)!;
    const resolved = resolveProjectStyles(headlessScript, DEFAULT_PROJECT_STYLE);
    const autoDirectByShotId = resolveAutoDirectForScript(headlessScript, true);

    const stageStd = new Container();
    const resStd = composeSceneOnStage(stageStd, state, {
      showSafeArea: false,
      captionsEnabled: false,
      captionStyle: 'karaoke',
      showShotCodeHud: false,
      seed: headlessScript.meta.seed,
      frameIndex: 15,
      resolvedShotStyle: resolved.shots[0],
      sceneQuality: 'standard',
    });
    expect(resStd.summary.shotId).toBe(state.shot.id);
    stageStd.destroy({ children: true });

    const stageEnh = new Container();
    const resEnh = composeSceneOnStage(stageEnh, state, {
      showSafeArea: false,
      captionsEnabled: false,
      captionStyle: 'karaoke',
      showShotCodeHud: false,
      seed: headlessScript.meta.seed,
      frameIndex: 15,
      resolvedShotStyle: resolved.shots[0],
      sceneQuality: 'enhanced',
      autoDirectByShotId,
    });
    expect(resEnh.summary.shotId).toBe(state.shot.id);
    stageEnh.destroy({ children: true });
  });
});

describe('Động cơ bối cảnh 3D Three.js (buildThreeScene)', () => {
  it('dựng thành công toàn bộ 18 bối cảnh 3D × 3 thời điểm không lỗi và thu hồi bộ nhớ sạch', () => {
    const times: TimeOfDay[] = ['day', 'sunset', 'night'];
    for (const bg of BACKGROUND_MANIFEST) {
      for (const timeOfDay of times) {
        const built = buildThreeScene({
          backgroundId: bg.id,
          timeOfDay,
          seed: 777,
          includeForegroundDesk: bg.id === 'inventor-workshop',
          maxAnisotropy: 4,
          enableShadows: true,
        });
        expect(built.bgGroup.children.length).toBeGreaterThan(2);
        for (const anim of built.animables) {
          anim.update(1.25);
        }
        if (bg.id === 'palace-hall') {
          expect(built.defaultYawOffsetRad).not.toBe(0);
          expect(built.isIndoor).toBe(true);
        }
        if (bg.id === 'inventor-workshop') {
          expect(built.fgGroup.children.length).toBeGreaterThan(0);
          expect(built.isIndoor).toBe(true);
        }
        built.dispose();
      }
    }
  });

  it('dựng thành công đủ 7 phong cách customBackground ở dạng không gian 3D', () => {
    for (const style of CustomBackgroundStyleSchema.options) {
      const built = buildThreeScene({
        backgroundId: 'custom-test',
        customBackground: {
          label: `Test ${style}`,
          style,
          skyTop: '#0F172A',
          skyBottom: '#1E293B',
          wall: '#334155',
          floor: '#1E293B',
          accent: '#38BDF8',
          timeOfDay: 'night',
        },
        timeOfDay: 'night',
        seed: 999,
        includeForegroundDesk: false,
        maxAnisotropy: 2,
        enableShadows: false,
      });
      expect(built.bgGroup.children.length).toBeGreaterThan(1);
      built.dispose();
    }
  });

  it('toàn bộ GLSL fragment shader PixiJS v8 chỉ chứa ký tự ASCII chuẩn WebGL và không xung đột uniform với defaultFilterVert', async () => {
    const fs = await import('node:fs');
    const path = await import('node:path');
    const shaderFiles = [
      'src/character/stickerFilter.ts',
      'src/styles/looks/paperCut.ts',
      'src/styles/looks/riso.ts',
      'src/styles/looks/crosshatch.ts',
      'src/styles/looks/paintedDepth.ts',
      'src/styles/looks/diagramMath.ts',
    ];
    for (const rel of shaderFiles) {
      const content = fs.readFileSync(path.resolve(process.cwd(), rel), 'utf8');
      const match = content.match(/const\s+[A-Z0-9_]+_FRAGMENT\s*=\s*`([\s\S]*?)`;/);
      expect(match, `${rel} phải có chuỗi fragment shader`).not.toBeNull();
      const glsl = match![1]!;
      // WebGL Spec 6.20 từ chối mọi ký tự ngoài bảng ASCII 7-bit (kể cả trong comment)
      expect(/[^\x09\x0A\x0D\x20-\x7E]/.test(glsl), `${rel} chứa ký tự ngoài ASCII trong GLSL`).toBe(false);
      // Không khai báo lại uniform đã nằm trong defaultFilterVert để tránh lỗi lệch precision khi linkProgram
      expect(/\buniform\s+vec4\s+uInputSize\b/.test(glsl), `${rel} không được dùng uInputSize (hãy dùng uInputPixel)`).toBe(false);
      expect(/\buniform\s+vec4\s+uOutputFrame\b/.test(glsl), `${rel} không được khai báo lại uOutputFrame`).toBe(false);
      expect(/\buniform\s+vec4\s+uOutputTexture\b/.test(glsl), `${rel} không được khai báo lại uOutputTexture`).toBe(false);
    }
  });

  it('đạo cụ earth/hành tinh không dùng WebGL stencil mask (tránh lỗi gl.clear khi mất ngữ cảnh)', () => {
    const assertNoMask = (node: Container) => {
      expect(node.mask ?? null).toBeNull();
      for (const child of node.children) {
        if (child instanceof Container) {
          assertNoMask(child);
        }
      }
    };
    for (const propId of ['earth', 'planet-ring', 'moon'] as const) {
      const pv = buildPropView(propId, { timeSec: 1.5, speed: 1 });
      assertNoMask(pv);
      pv.destroy({ children: true });
    }
  });

  it('camera shake mượt liên tục, tắt dần nhanh và không nhảy giật hỗn loạn giữa các khung hình liền kề', () => {
    const a = computeCameraTransform({
      camera: 'shake',
      shotProgress: 0.05,
      shotLocalTimeMs: 100,
      seed: 42,
      shotId: 'SH004',
    });
    const b = computeCameraTransform({
      camera: 'shake',
      shotProgress: 0.06,
      shotLocalTimeMs: 133,
      seed: 42,
      shotId: 'SH004',
    });
    const settled = computeCameraTransform({
      camera: 'shake',
      shotProgress: 0.6,
      shotLocalTimeMs: 1800,
      seed: 42,
      shotId: 'SH004',
    });
    expect(Math.abs(a.camX - b.camX)).toBeLessThan(8);
    expect(Math.abs(a.camY - b.camY)).toBeLessThan(6);
    expect(Math.abs(settled.camX)).toBeLessThan(0.05);
    expect(Math.abs(settled.camY)).toBeLessThan(0.05);
  });

  it('phụ đề căn đúng tâm ngang 540px và không vẽ bong bóng thoại nhân vật', () => {
    const bounds = getCaptionSafeHorizontalBounds(1080);
    expect(bounds.centerX).toBe(540);

    const resolved = resolveProjectStyles(STARTER_SCRIPT, DEFAULT_PROJECT_STYLE);
    expect(resolved.shots.every((s) => s.showSpeechBubble === false)).toBe(true);

    const tl = buildTimeline(STARTER_SCRIPT, {}, DEFAULT_SETTINGS);
    const state = resolveStateAt(tl, STARTER_SCRIPT, STARTER_CHARACTERS, 500)!;
    const stageNoCap = new Container();
    composeSceneOnStage(stageNoCap, state, {
      captionsEnabled: false,
      captionStyle: 'classic-box',
      showSafeArea: false,
      showShotCodeHud: false,
      seed: 42,
      sceneQuality: 'standard',
    });
    // Không có bong bóng thoại nên stage chỉ còn duy nhất lớp world
    expect(stageNoCap.children.length).toBe(1);
    stageNoCap.destroy({ children: true });
  });

  it('resolveStateAt nội suy chuyển tư thế mượt và thả lỏng tư thế người nghe khi nhân vật khác đang nói', () => {
    const twoCharScript: Script = {
      ...STARTER_SCRIPT,
      shots: [
        {
          ...STARTER_SCRIPT.shots[0]!,
          characters: [
            {
              characterId: STARTER_CHARACTERS[0]!.id,
              slot: 'left',
              facing: 'right',
              initialPose: 'idle',
              initialEmotion: 'neutral',
              scale: 1,
              motion: 'none',
              startAtMs: 0,
            },
            {
              characterId: STARTER_CHARACTERS[1]!.id,
              slot: 'right',
              facing: 'left',
              initialPose: 'point',
              initialEmotion: 'neutral',
              scale: 1,
              motion: 'none',
              startAtMs: 0,
            },
          ],
          lines: [
            { speaker: STARTER_CHARACTERS[0]!.id, text: 'Xin chào các bạn hôm nay chúng ta cùng tìm hiểu.', emotion: 'happy', pose: 'talk' },
          ],
        },
      ],
    };
    const tl = buildTimeline(twoCharScript, {}, DEFAULT_SETTINGS);
    const firstLineStart = tl.shots[0]!.lines[0]!.startMs;
    const early = resolveStateAt(tl, twoCharScript, STARTER_CHARACTERS, firstLineStart + 80)!;
    const speaker = early.characters.find((c) => c.isSpeaking)!;
    const listener = early.characters.find((c) => !c.isSpeaking)!;

    expect(speaker.pose).toBe('talk');
    expect(speaker.prevPose).toBe('idle');
    expect(speaker.poseBlend).toBeGreaterThan(0);
    expect(speaker.poseBlend).toBeLessThan(1);

    expect(listener.isListening).toBe(true);
    expect(listener.pose).toBe('idle');
    expect(listener.listenerLookBias).toBeGreaterThan(0);
  });

  it('phụ đề karaoke mặc định nằm gọn ở vùng an toàn phía dưới (trên SAFE_BOTTOM, không che giữa khung 50%)', () => {
    const words = [
      { text: 'Gió', startMs: 0, endMs: 250, emphasis: false },
      { text: 'biển', startMs: 250, endMs: 500, emphasis: true },
      { text: 'mát', startMs: 500, endMs: 750, emphasis: false },
      { text: 'lành', startMs: 750, endMs: 1000, emphasis: false },
    ];
    const res = buildKaraokeCaptionContainer({
      text: 'Gió biển mát lành',
      words,
      timeMs: 320,
      stylePreset: 'karaoke',
      stageWidth: 1080,
      safeBottom: SAFE_BOTTOM,
      safeTop: SAFE_TOP,
    });
    const textChildren = res.container.children.filter((c) => c.y > 0);
    expect(textChildren.length).toBeGreaterThan(0);
    for (const child of textChildren) {
      expect(child.y).toBeGreaterThan(1200);
      expect(child.y).toBeLessThan(SAFE_BOTTOM);
    }
    res.container.destroy({ children: true });
  });

  it('nhận diện và dựng mượt bối cảnh biển/gió/cây cả 3D và 2.5D với hoạt ảnh sóng & cây đung đưa', () => {
    expect(detectNatureTheme('bo-bien-xanh').kind).toBe('ocean');
    expect(
      detectNatureTheme('custom-sea', {
        id: 'custom-sea',
        style: 'nature',
        skyTop: '#0EA5E9',
        skyBottom: '#BAE6FD',
        wall: '#0284C7',
        floor: '#EED19C',
        accent: '#06B6D4',
        subtitle: 'Gió biển và sóng xanh',
        timeOfDay: 'day',
      }).kind,
    ).toBe('ocean');

    const oceanScene = buildThreeScene({
      backgroundId: 'bo-bien',
      customBackground: {
        id: 'bo-bien',
        style: 'nature',
        skyTop: '#0EA5E9',
        skyBottom: '#BAE6FD',
        wall: '#0284C7',
        floor: '#EED19C',
        accent: '#06B6D4',
        subtitle: 'Bờ biển lộng gió',
        timeOfDay: 'day',
      },
      timeOfDay: 'day',
      seed: 42,
      includeForegroundDesk: false,
      maxAnisotropy: 2,
      enableShadows: false,
    });
    expect(oceanScene.isIndoor).toBe(false);
    expect(oceanScene.animables.length).toBeGreaterThanOrEqual(5);
    expect(() => {
      for (const a of oceanScene.animables) a.update(1.25);
    }).not.toThrow();
    oceanScene.dispose();

    const enhancedOcean = buildEnhancedBackgroundLayers({
      backgroundId: 'bo-bien',
      customBackground: {
        id: 'bo-bien',
        style: 'nature',
        skyTop: '#0EA5E9',
        skyBottom: '#BAE6FD',
        wall: '#0284C7',
        floor: '#EED19C',
        accent: '#06B6D4',
        subtitle: 'Bờ biển lộng gió',
        timeOfDay: 'sunset',
      },
      timeOfDay: 'sunset',
      cameraAngle: 'eye-level',
      horizonY: 940,
      timeMs: 1400,
      seed: 42,
    });
    expect(enhancedOcean.dynamicLayer.children.length).toBeGreaterThan(0);
    enhancedOcean.skyLayer.destroy({ children: true });
    enhancedOcean.farLayer.destroy({ children: true });
    enhancedOcean.midLayer.destroy({ children: true });
    enhancedOcean.nearGroundLayer.destroy({ children: true });
    enhancedOcean.dynamicLayer.destroy({ children: true });
    enhancedOcean.fgOverlayLayer.destroy({ children: true });

    const treeProp = buildPropView('tree', { timeSec: 0.85, color: '#22C55E' });
    expect(treeProp.children.length).toBeGreaterThan(0);
    treeProp.destroy({ children: true });
  });
});


