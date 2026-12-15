import { describe, expect, it } from 'vitest';
import {
  COASTAL_VALLEY_01,
  WorldCameraRigSchema,
  WorldHeightmap,
  applyPortalToWorldState,
  buildWorldThreeScene,
  createInitialWorldState,
  defaultWorldRegistry,
  planWorldRoute,
  validateWorldContinuity,
  validateWorldDefinition,
} from '../index';

describe('P6: Linked & Continuous 3D World Engine', () => {
  it('validates coastal_valley_01 with 0 errors and deterministic terrain heightmap sampling', () => {
    expect(defaultWorldRegistry.get('coastal_valley_01')).toBeDefined();
    const issues = validateWorldDefinition(COASTAL_VALLEY_01);
    const errors = issues.filter((i) => i.severity === 'error');
    expect(errors).toHaveLength(0);

    const hmA = new WorldHeightmap(COASTAL_VALLEY_01);
    const hmB = new WorldHeightmap(COASTAL_VALLEY_01);
    const sampleA = hmA.sampleTerrain(0, 0);
    const sampleB = hmB.sampleTerrain(0, 0);
    expect(sampleA).toEqual(sampleB);
    expect(sampleA.biome).toBe('village');

    const mountainSample = hmA.sampleTerrain(-50, -64);
    expect(mountainSample.heightM).toBeGreaterThan(sampleA.heightM);
  });

  it('plans deterministic multi-region routes across village, beach, forest, mountain, and city', () => {
    const routeBeach = planWorldRoute(COASTAL_VALLEY_01, 'village_gate', 'beach_pier', 'walk');
    expect(routeBeach).not.toBeNull();
    expect(routeBeach!.regionPath).toEqual(['village', 'beach']);
    expect(routeBeach!.distanceM).toBeGreaterThan(25);

    const routeMountain = planWorldRoute(COASTAL_VALLEY_01, 'village_gate', 'mountain_pass', 'bicycle');
    expect(routeMountain).not.toBeNull();
    expect(routeMountain!.regionPath).toEqual(['village', 'forest', 'mountain']);

    const routeCity = planWorldRoute(COASTAL_VALLEY_01, 'beach_pier', 'city_square', 'motorbike');
    expect(routeCity).not.toBeNull();
    expect(routeCity!.regionPath).toEqual(['beach', 'village', 'city']);
  });

  it('traverses bidirectional indoor/outdoor portals while preserving outfit, held items, and synced clock', () => {
    const initial = createInitialWorldState(COASTAL_VALLEY_01, [
      {
        actorId: 'an',
        regionId: 'village',
        position: [2, 2.2, -4],
        facingRad: 0,
        outfitId: 'student_uniform',
        heldItemIds: ['backpack_01'],
      },
    ]);

    const enter = applyPortalToWorldState(COASTAL_VALLEY_01, initial, 'an', 'house_01_door');
    expect(enter).not.toBeNull();
    expect(enter!.nextState.actors.an.indoorSceneId).toBe('living-room');
    expect(enter!.nextState.actors.an.outfitId).toBe('student_uniform');
    expect(enter!.nextState.actors.an.heldItemIds).toEqual(['backpack_01']);
    expect(enter!.syncedTimeOfDay).toBe('day');

    const exit = applyPortalToWorldState(
      COASTAL_VALLEY_01,
      enter!.nextState,
      'an',
      'house_01_door',
      [2, 2.2, -3.5],
    );
    expect(exit).not.toBeNull();
    expect(exit!.nextState.actors.an.indoorSceneId).toBeUndefined();
    expect(exit!.nextState.actors.an.regionId).toBe('village');
    expect(exit!.nextState.actors.an.heldItemIds).toEqual(['backpack_01']);
  });

  it('catches continuity errors (unexplained dropped items, outfit jumps, impossible teleports)', () => {
    const s1 = createInitialWorldState(COASTAL_VALLEY_01, [
      {
        actorId: 'an',
        regionId: 'village',
        position: [0, 2.2, 0],
        facingRad: 0,
        outfitId: 'casual',
        heldItemIds: ['umbrella'],
      },
    ]);
    const s2 = createInitialWorldState(COASTAL_VALLEY_01, [
      {
        actorId: 'an',
        regionId: 'city',
        position: [80, 2.6, -10],
        facingRad: 0,
        outfitId: 'suit',
        heldItemIds: [],
      },
    ]);

    const warnings = validateWorldContinuity([
      { shotId: 'SH001', state: s1, durationSec: 3 },
      { shotId: 'SH002', state: s2, durationSec: 3 },
    ]);
    expect(warnings.some((w) => w.code === 'UNEXPLAINED_ITEM_DROP')).toBe(true);
    expect(warnings.some((w) => w.code === 'OUTFIT_JUMP')).toBe(true);
    expect(warnings.some((w) => w.code === 'IMPOSSIBLE_TELEPORT')).toBe(true);
  });

  it('builds a preload-barrier 3D world scene within triangle, draw-call, and instance budgets with collision-safe cameras', () => {
    const built = buildWorldThreeScene(COASTAL_VALLEY_01, {
      hour24: 17.5,
      terrainResolution: 40,
    });

    expect(built.preloadedRegionIds).toHaveLength(5);
    expect(built.stats.triangles).toBeGreaterThan(0);
    expect(built.stats.triangles).toBeLessThanOrEqual(COASTAL_VALLEY_01.budget.maxTriangles);
    expect(built.stats.drawCalls).toBeLessThanOrEqual(COASTAL_VALLEY_01.budget.maxDrawCalls);
    expect(built.totalInstances).toBeLessThanOrEqual(COASTAL_VALLEY_01.budget.maxInstances);

    for (const rig of WorldCameraRigSchema.options) {
      const pose = built.evaluateCameraPose(rig, [0, 0], 1.5);
      const groundAtCam = built.heightmap.sampleTerrain(pose.position[0], pose.position[2]).heightM;
      expect(pose.position[1], `Camera rig '${rig}' must never clip below terrain`).toBeGreaterThan(
        groundAtCam + 0.5,
      );
    }

    built.dispose();
  });
});
