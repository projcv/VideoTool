import fs from 'node:fs';
import path from 'node:path';
import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { buildThreeScene } from '../../../scene/threeScenes';
import { STARTER_CC0_PROP_SIDECARS, searchPropSidecars } from '../../../scene3d/assets/PropLibrary';
import {
  getAllScenePlacementContracts,
  getScenePlacementContract,
  resolveSafeCharacterPlacement,
} from '../../../scene3d/core/PlacementContract';
import {
  lintAllRegisteredScenesLogic,
  lintShotActors,
} from '../../../interaction/LogicLinter';
import { buildGoldenDemoScenarios } from '../../../../scripts/interactDemo';

const ROOT = process.cwd();

describe('Master Upgrade — CC0 Assets, PlacementContract, LogicLinter & Hero Scenes', () => {
  it('bundles all 17 valid binary glTF 2.0 (.glb) starter assets with Appendix A sidecars and CC0 license logs', () => {
    expect(STARTER_CC0_PROP_SIDECARS.length).toBeGreaterThanOrEqual(17);
    const licenseDoc = fs.readFileSync(path.join(ROOT, 'docs/ASSETS_LICENSES.md'), 'utf-8');

    for (const spec of STARTER_CC0_PROP_SIDECARS) {
      const glbPath = path.join(ROOT, spec.relativePath);
      const sidecarPath = glbPath.replace(/\.glb$/i, '.json');
      expect(fs.existsSync(glbPath)).toBe(true);
      expect(fs.existsSync(sidecarPath)).toBe(true);

      // Verify genuine glTF 2.0 binary magic ('glTF' = 0x46546C67) and version = 2
      const bytes = fs.readFileSync(glbPath);
      expect(bytes.byteLength).toBeGreaterThan(200);
      expect(bytes.readUInt32LE(0)).toBe(0x46546c67);
      expect(bytes.readUInt32LE(4)).toBe(2);

      const sidecar = JSON.parse(fs.readFileSync(sidecarPath, 'utf-8')) as {
        id: string;
        license: { type: string };
        boundsM: { h: number };
      };
      expect(sidecar.id).toBe(spec.id);
      expect(sidecar.license.type).toBe('CC0');
      expect(sidecar.boundsM.h).toBeGreaterThan(0);
      expect(licenseDoc).toContain(spec.relativePath);
    }

    expect(searchPropSidecars({ category: 'urban' }).length).toBeGreaterThanOrEqual(4);
    expect(searchPropSidecars({ text: 'bus' }).length).toBeGreaterThanOrEqual(1);
  });

  it('provides PlacementContracts for all 40 scenes and passes LogicLinter with zero errors', () => {
    const contracts = getAllScenePlacementContracts();
    expect(contracts.length).toBe(40);

    const report = lintAllRegisteredScenesLogic();
    expect(report.checkedScenes).toBe(40);
    expect(report.errors).toEqual([]);
    expect(report.passed).toBe(true);
  });

  it('prevents characters from standing on water in lake-shore and clamps onto dry shore', () => {
    const res = resolveSafeCharacterPlacement({
      sceneId: 'lake-shore',
      stageWidth: 1080,
      stageHeight: 1920,
      requestedX: 540,
      requestedY: 900, // high up over the lake water!
      pose: 'wave',
      facing: 'right',
      isSpeaking: false,
      isListening: false,
      captionsEnabled: true,
      explicitScriptedPose: false,
    });

    const contract = getScenePlacementContract('lake-shore');
    expect(res.wasClamped).toBe(true);
    expect(res.stageY).toBeGreaterThanOrEqual(contract.floor.stageYRange.minY);
    expect(res.worldPosition[2]).toBeGreaterThan(-1.8); // Strictly on dry shore, never on water!
    expect(res.resolvedPose).toBe('idle'); // Replaced meaningless unscripted wave
  });

  it('LogicLinter catches water standing, duplicate anchors, simultaneous speakers, and bad scale', () => {
    const waterErrs = lintShotActors({
      sceneId: 'lake-shore',
      shotId: 'TEST_WATER',
      actors: [
        {
          actorId: 'a1',
          worldPos: [0, 0, -5.0],
          stageX: 540,
          stageY: 1400,
          scaleRatio: 1.0,
          pose: 'idle',
          facing: 'right',
          isSpeaking: true,
          depthZIndex: 1400,
        },
      ],
    });
    expect(waterErrs.some((e) => e.code === 'FEET_IN_WATER')).toBe(true);

    const multiErrs = lintShotActors({
      sceneId: 'living-room',
      shotId: 'TEST_CONFLICT',
      actors: [
        {
          actorId: 'a1',
          anchorId: 'sit_sofa_L',
          worldPos: [-0.52, 0, -2.35],
          stageX: 400,
          stageY: 1370,
          scaleRatio: 1.48,
          pose: 'sit',
          facing: 'right',
          isSpeaking: true,
          depthZIndex: 1370,
        },
        {
          actorId: 'a2',
          anchorId: 'sit_sofa_L',
          worldPos: [-0.52, 0, -2.35],
          stageX: 400,
          stageY: 1370,
          scaleRatio: 1.0,
          pose: 'sit',
          facing: 'right',
          isSpeaking: true,
          depthZIndex: 1370,
        },
      ],
    });
    expect(multiErrs.some((e) => e.code === 'DUPLICATE_ANCHOR')).toBe(true);
    expect(multiErrs.some((e) => e.code === 'SIMULTANEOUS_SPEAKING')).toBe(true);
    expect(multiErrs.some((e) => e.code === 'SCALE_OUT_OF_RANGE')).toBe(true);
  });

  it('rebuilt hero scenes (lake-shore, bus-stop, living-room) eliminate all audited artifacts', () => {
    // 1. lake-shore: stylized water shader, instanced grass, zero wind streak tubes, zero flat gray sun sphere
    const lake = buildThreeScene({
      backgroundId: 'lake-shore',
      timeOfDay: 'day',
      seed: 1024,
      includeForegroundDesk: false,
      maxAnisotropy: 8,
      enableShadows: true,
    });
    let hasWater = false;
    let hasInstancedGrass = false;
    let hasWindTube = false;
    let hasGiantSunSphere = false;
    lake.bgGroup.traverse((o) => {
      if (o.name === 'lake_water_surface' && o.userData?.isWaterSurface) hasWater = true;
      if (o instanceof THREE.InstancedMesh && o.name === 'lake_instanced_grass') hasInstancedGrass = true;
      if (o instanceof THREE.Mesh && o.geometry instanceof THREE.TubeGeometry) hasWindTube = true;
      if (
        o instanceof THREE.Mesh &&
        o.geometry instanceof THREE.SphereGeometry &&
        o.geometry.parameters.radius >= 1.5 &&
        o.geometry.parameters.radius < 10
      ) {
        hasGiantSunSphere = true;
      }
    });
    expect(hasWater).toBe(true);
    expect(hasInstancedGrass).toBe(true);
    expect(hasWindTube).toBe(false);
    expect(hasGiantSunSphere).toBe(false);
    lake.dispose();

    // 2. bus-stop: dedicated architectural shelter + city bus hero + animated sliding door
    const bus = buildThreeScene({
      backgroundId: 'bus-stop',
      timeOfDay: 'sunset',
      seed: 1024,
      includeForegroundDesk: false,
      maxAnisotropy: 8,
      enableShadows: true,
    });
    expect(bus.bgGroup.getObjectByName('bus_shelter')).toBeDefined();
    expect(bus.bgGroup.getObjectByName('city_bus_hero')).toBeDefined();
    expect(bus.bgGroup.getObjectByName('city_bus_door')).toBeDefined();
    expect(Math.abs(bus.defaultYawOffsetRad)).toBeGreaterThanOrEqual(0.12);
    bus.dispose();

    // 3. living-room: orphan bare sphere teapot replaced by composite tea set affordance
    const living = buildThreeScene({
      backgroundId: 'living-room',
      timeOfDay: 'day',
      seed: 1024,
      includeForegroundDesk: false,
      maxAnisotropy: 8,
      enableShadows: true,
    });
    expect(living.bgGroup.getObjectByName('living_teapot')).toBeUndefined();
    expect(living.bgGroup.getObjectByName('living_tea_set_affordance')).toBeDefined();
    expect(living.bgGroup.getObjectByName('tea_cup_left')).toBeDefined();
    living.dispose();
  });

  it('all 4 Golden Interaction Demos pass LogicLinter deterministically', () => {
    const demosA = buildGoldenDemoScenarios();
    const demosB = buildGoldenDemoScenarios();
    expect(demosA.length).toBe(4);
    for (const demo of demosA) {
      expect(demo.passed).toBe(true);
    }
    expect(demosA).toEqual(demosB);
  });
});
