import { describe, expect, it } from 'vitest';
import { buildThreeScene } from '../../scene/threeScenes';
import { BACKGROUND_MANIFEST } from '../../shared/assets';
import { DEFAULT_PROJECT_STYLE, ScriptSchema } from '../../shared/schemas';
import {
  EXPANDED_3D_SCENES,
  LEGACY_2D_SCENE_MAP,
  LIGHTING_PRESETS,
  SceneRegistry,
  WalkableMap,
  buildParametricRoomShell,
  buildSceneFromDefinition,
  buildThreePointLightRig,
  createAnchorOccupancyState,
  createSceneMaterialTracker,
  defaultSceneRegistry,
  evaluateCharacterFraming,
  findNearestAvailableAnchor,
  inspectSceneGeometryStats,
  listPropDefinitions,
  migrateLegacySceneId,
  migrateLegacyScriptTo3D,
  occupyAnchor,
  releaseActorAnchors,
  resolveCameraRigPose,
  resolveLightingPreset,
  scatterPropsInArea,
  validateBuiltThreeSceneScale,
} from '../index';

describe('P2: Modular src/scene3d Core Architecture & Legacy 2D -> 3D Migrator', () => {
  it('registers all built-in + expanded 3D scenes (40 total) covering >= 3 per genre', () => {
    expect(defaultSceneRegistry.list().length).toBe(BACKGROUND_MANIFEST.length + EXPANDED_3D_SCENES.length);
    expect(defaultSceneRegistry.list().length).toBeGreaterThanOrEqual(40);
    for (const bg of BACKGROUND_MANIFEST) {
      const def = defaultSceneRegistry.get(bg.id);
      expect(def).toBeDefined();
      expect(def!.units).toBe('meter');
      expect(def!.anchors.length).toBeGreaterThanOrEqual(5);
      expect(def!.cameraRigs.length).toBeGreaterThanOrEqual(5);
      expect(def!.bounds.w).toBeGreaterThan(0);
      expect(def!.bounds.d).toBeGreaterThan(0);
      expect(def!.bounds.h).toBeGreaterThan(0);
    }

    const coverage = defaultSceneRegistry.getGenresCoverage();
    expect(coverage.residential).toBeGreaterThanOrEqual(3);
    expect(coverage.nature_rural).toBeGreaterThanOrEqual(4);
    expect(defaultSceneRegistry.findByGenre('historical').length).toBeGreaterThanOrEqual(3);
    expect(defaultSceneRegistry.findByTag('cà phê').some((s) => s.id === 'cafe')).toBe(true);
  });

  it('supports registering custom 3D scenes with legacyId aliases without modifying core', () => {
    const reg = new SceneRegistry();
    reg.register({
      id: 'home_kitchen_01',
      legacyId: 'old_2d_kitchen',
      name: { vi: 'Nhà bếp gia đình', en: 'Family Kitchen' },
      genres: ['residential'],
      tags: ['indoor', 'cooking'],
      mode: 'full3d',
      isIndoor: true,
      units: 'meter',
      bounds: { w: 5.2, d: 4.6, h: 2.9 },
      props: [],
      anchors: [
        { id: 'counter_use', kind: 'use', position: [0, 0, -1.2], facingRad: Math.PI, tags: ['cook'] },
      ],
      walkable: { minX: -2, maxX: 2, minZ: -1.5, maxZ: 1.5, cellSizeM: 0.2, obstacles: [] },
      lighting: 'indoor_warm',
      cameraRigs: [{ id: 'cam_medium', preset: 'medium' }],
      variants: [{ timeOfDay: 'day' }],
      budget: { maxTriangles: 45000, maxDrawCalls: 120, maxTextureMB: 32 },
    });

    expect(reg.has('home_kitchen_01')).toBe(true);
    expect(reg.has('old_2d_kitchen')).toBe(true);
    expect(reg.get('old_2d_kitchen')?.id).toBe('home_kitchen_01');
  });

  it('manages deterministic anchor occupancy and fallback selection', () => {
    const living = defaultSceneRegistry.get('living-room')!;
    const occ = createAnchorOccupancyState();

    expect(occupyAnchor(occ, 'sofa_left', 'mom')).toBe(true);
    expect(occupyAnchor(occ, 'sofa_left', 'kid')).toBe(false);

    const nextSeat = findNearestAvailableAnchor(living.anchors, [-0.4, 0, -0.7], occ, {
      kind: 'sit',
      actorId: 'kid',
    });
    expect(nextSeat?.id).toBe('sofa_right');

    releaseActorAnchors(occ, 'mom');
    expect(occupyAnchor(occ, 'sofa_left', 'kid')).toBe(true);
  });

  it('computes deterministic A* paths around furniture obstacles in WalkableMap', () => {
    const living = defaultSceneRegistry.get('living-room')!;
    const map = new WalkableMap(living.walkable);

    // Center of coffee table (z = -1.28 in threeScenes.ts) is blocked
    expect(map.isWalkable(0, -1.28)).toBe(false);
    // Open walkways on left and right are walkable
    expect(map.isWalkable(-1.8, -1.28)).toBe(true);
    expect(map.isWalkable(1.8, -1.28)).toBe(true);

    const pathA = map.findPath({ x: -2.0, z: -1.28 }, { x: 2.0, z: -1.28 });
    const pathB = map.findPath({ x: -2.0, z: -1.28 }, { x: 2.0, z: -1.28 });

    expect(pathA).toEqual(pathB); // Deterministic
    expect(pathA.length).toBeGreaterThanOrEqual(2);
    for (const pt of pathA) {
      expect(map.isWalkable(pt.x, pt.z)).toBe(true);
    }
  });

  it('builds 3-point lighting rigs and verifies character framing + scene scale & geometry budgets', () => {
    const preset = resolveLightingPreset('day', true, 'indoor_warm');
    expect(preset.id).toBe('indoor_warm');
    expect(Object.keys(LIGHTING_PRESETS).length).toBe(8);

    const lightRig = buildThreePointLightRig(preset, false);
    expect(lightRig.children.length).toBe(4);

    const living = defaultSceneRegistry.get('living-room')!;
    const mediumRig = living.cameraRigs.find((r) => r.preset === 'medium')!;
    const posePortrait = resolveCameraRigPose(mediumRig, 1080, 1920, true);
    const poseLandscape = resolveCameraRigPose(mediumRig, 1920, 1080, true);

    expect(evaluateCharacterFraming(posePortrait, [0, 0, 0], 1.7, 1080, 1920).fullyVisible).toBe(true);
    expect(evaluateCharacterFraming(poseLandscape, [0, 0, 0], 1.7, 1920, 1080).fullyVisible).toBe(true);

    const built = buildThreeScene({
      backgroundId: 'living-room',
      timeOfDay: 'day',
      seed: 42,
      includeForegroundDesk: false,
      maxAnisotropy: 1,
      enableShadows: false,
    });

    const scaleWarnings = validateBuiltThreeSceneScale(built.bgGroup, {
      living_sofa: { specType: 'sofa', groundBound: true },
      living_coffee_table: { specType: 'coffee_table', groundBound: true },
      living_low_cabinet: { specType: 'cabinet_low', groundBound: true },
      wall_clock: { specType: 'wall_clock', groundBound: false },
    });
    expect(scaleWarnings).toHaveLength(0);

    const stats = inspectSceneGeometryStats(built.bgGroup);
    expect(stats.triangles).toBeGreaterThan(0);
    expect(stats.triangles).toBeLessThanOrEqual(living.budget.maxTriangles);
    expect(stats.drawCalls).toBeLessThanOrEqual(living.budget.maxDrawCalls);
    built.dispose();
  });

  it('migrates every legacy 2D environment ID and upgrades legacy scripts safely', () => {
    for (const [legacyId, expected3dId] of Object.entries(LEGACY_2D_SCENE_MAP)) {
      const result = migrateLegacySceneId(legacyId);
      expect(result.resolvedId).toBe(expected3dId);
      expect(defaultSceneRegistry.has(result.resolvedId)).toBe(true);
    }

    const unknown = migrateLegacySceneId('unknown-old-2d-backdrop');
    expect(unknown.resolvedId).toBe('living-room');
    expect(unknown.migrated).toBe(true);

    const legacyScript = ScriptSchema.parse({
      version: '3.2',
      meta: {
        topic: 'Test Legacy Migration',
        language: 'vi',
        targetDurationMs: 20000,
        seed: 2026,
      },
      style: { ...DEFAULT_PROJECT_STYLE, sceneQuality: 'standard' },
      customBackgrounds: [
        {
          id: 'custom-beach-sunset',
          label: 'Custom Sunset Beach',
          style: 'nature',
          timeOfDay: 'sunset',
          skyTop: '#F97316',
          skyBottom: '#FDE68A',
          wall: '#FB923C',
          floor: '#EED19C',
          accent: '#0EA5E9',
        },
      ],
      shots: [
        {
          id: 'SH001',
          backgroundId: '2d-living-room',
          characters: [],
          props: [],
          lines: [{ speaker: 'minh-an', text: 'Xin chào phòng khách cũ.' }],
        },
        {
          id: 'SH002',
          backgroundId: 'custom-beach-sunset',
          characters: [],
          props: [],
          lines: [{ speaker: 'minh-an', text: 'Hoàng hôn trên bãi biển.' }],
        },
      ],
    });

    const report = migrateLegacyScriptTo3D(legacyScript);
    expect(report.migratedShots).toHaveLength(1);
    expect(report.migratedShots[0]).toMatchObject({
      shotId: 'SH001',
      from: '2d-living-room',
      to: 'living-room',
    });
    expect(report.script.shots[0].backgroundId).toBe('living-room');
    // Preserves customBackgrounds rendered in 3D
    expect(report.script.shots[1].backgroundId).toBe('custom-beach-sunset');
    expect(report.upgradedSceneQuality).toBe(true);
    expect(report.script.style?.sceneQuality).toBe('enhanced');
    // Does not mutate original script
    expect(legacyScript.shots[0].backgroundId).toBe('2d-living-room');
  });
});

describe('P3: Prop Kits, RoomShellGenerator, MaterialLibrary & 40-Scene Library Coverage', () => {
  it('covers every one of the 10 required genres with at least 3 distinct 3D scenes', () => {
    const coverage = defaultSceneRegistry.getGenresCoverage();
    const requiredGenres = [
      'residential',
      'school',
      'office_business',
      'urban_street',
      'nature_rural',
      'food_leisure',
      'medical_public',
      'historical',
      'science_education',
      'scifi_fantasy',
    ] as const;

    for (const genre of requiredGenres) {
      expect(coverage[genre], `Genre '${genre}' must have >= 3 scenes`).toBeGreaterThanOrEqual(3);
    }
  });

  it('builds reusable architectural room shells, shared materials, and deterministic scattered props', () => {
    const tracker = createSceneMaterialTracker(2026);
    const shell = buildParametricRoomShell(
      {
        widthM: 5.4,
        depthM: 4.8,
        heightM: 2.9,
        floorMaterial: 'wood',
        wallMaterial: 'plaster_warm',
        windowCount: 1,
        hasDoor: true,
      },
      tracker,
    );
    expect(shell.children.length).toBeGreaterThanOrEqual(5);

    const propDefs = listPropDefinitions();
    expect(propDefs.length).toBeGreaterThanOrEqual(12);
    for (const def of propDefs) {
      const mesh = def.build(tracker, 42);
      expect(mesh.children.length).toBeGreaterThan(0);
    }

    const scatterA = scatterPropsInArea(['chair', 'plant_pot'], { minX: -2, maxX: 2, minZ: -2, maxZ: 2 }, 4, 2026);
    const scatterB = scatterPropsInArea(['chair', 'plant_pot'], { minX: -2, maxX: 2, minZ: -2, maxZ: 2 }, 4, 2026);
    expect(scatterA).toEqual(scatterB);
    expect(scatterA.length).toBeGreaterThan(0);
    tracker.dispose();
  });

  it('dispatches all expanded parametric 3D scenes through buildThreeScene within triangle & draw-call budgets', () => {
    for (const expanded of EXPANDED_3D_SCENES) {
      const def = defaultSceneRegistry.get(expanded.id)!;
      expect(def).toBeDefined();

      const builtViaRegistry = buildSceneFromDefinition(def, {
        timeOfDay: 'day',
        seed: 2026,
        enableShadows: false,
      });
      const stats = inspectSceneGeometryStats(builtViaRegistry.bgGroup);
      expect(stats.triangles).toBeGreaterThan(0);
      expect(stats.triangles).toBeLessThanOrEqual(def.budget.maxTriangles);
      expect(stats.drawCalls).toBeLessThanOrEqual(def.budget.maxDrawCalls);
      builtViaRegistry.dispose();

      const builtViaMain = buildThreeScene({
        backgroundId: expanded.id,
        timeOfDay: 'sunset',
        seed: 2026,
        includeForegroundDesk: false,
        maxAnisotropy: 1,
        enableShadows: false,
      });
      expect(builtViaMain.bgGroup.children.length).toBeGreaterThan(0);
      builtViaMain.dispose();
    }
  });
});
