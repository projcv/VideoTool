import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { auditSceneLook, renderSceneSoftwarePreview } from '../../../../scripts/lookTools';
import { CharacterFactory } from '../../../characters/CharacterFactory';
import { defaultSceneRegistry } from '../../../scene3d/core/SceneRegistry';
import {
  deterministicFrameNoiseSeed,
  getProceduralPbrMaps,
  harmonizeHexColor,
  resolveLookProfile,
} from '../index';

describe('Stylized Realism Look System (40 Scenes)', () => {
  const allScenes = defaultSceneRegistry.list();

  it('registers all 40 3D scenes', () => {
    expect(allScenes.length).toBeGreaterThanOrEqual(40);
  });

  it('produces deterministic LookProfile, PBR maps, and frame noise seeds', () => {
    const p1 = resolveLookProfile({ sceneId: 'ancient-library', timeOfDay: 'night', isIndoor: true });
    const p2 = resolveLookProfile({ sceneId: 'ancient-library', timeOfDay: 'night', isIndoor: true });
    expect(p1).toEqual(p2);
    expect(p1.envPreset).toBe('candlelight');

    const s1 = deterministicFrameNoiseSeed(1024, 42);
    const s2 = deterministicFrameNoiseSeed(1024, 42);
    const s3 = deterministicFrameNoiseSeed(1024, 43);
    expect(s1).toBe(s2);
    expect(s1).not.toBe(s3);

    const m1 = getProceduralPbrMaps('wood_dark', 0x5c3c24, 1024, 2, 2);
    const m2 = getProceduralPbrMaps('wood_dark', 0x5c3c24, 1024, 2, 2);
    expect(m1.map).toBe(m2.map);
    expect(m1.roughnessMap.colorSpace).toBe(THREE.NoColorSpace);
    expect(m1.bumpMap.colorSpace).toBe(THREE.NoColorSpace);
    expect(m1.map.colorSpace).toBe(THREE.SRGBColorSpace);

    // Oversaturated toy primary red gets softened while keeping hue identity
    const rawCol = new THREE.Color(0xff0000);
    const harmCol = new THREE.Color(harmonizeHexColor(0xff0000, 0.56, 0.78));
    const hslRaw = { h: 0, s: 0, l: 0 };
    const hslHarm = { h: 0, s: 0, l: 0 };
    rawCol.getHSL(hslRaw);
    harmCol.getHSL(hslHarm);
    expect(hslHarm.s).toBeLessThanOrEqual(0.57);
    expect(hslHarm.s).toBeLessThan(hslRaw.s);
  });

  it('passes look:lint on 100% of 40 scenes with rubric >= 7.5 and ancient-library >= 8.0', () => {
    const results = allScenes.map((def) => auditSceneLook(def, 1024));
    const failures = results.filter((r) => r.errors.length > 0);
    expect(
      failures.map((f) => ({ id: f.id, errors: f.errors })),
      'All 40 scenes must pass look:lint with zero errors',
    ).toEqual([]);

    const avgRubric = results.reduce((acc, r) => acc + r.rubric.total, 0) / Math.max(1, results.length);
    expect(avgRubric).toBeGreaterThanOrEqual(7.5);

    const belowTarget = results.filter((r) => r.rubric.total < 7.5);
    expect(
      belowTarget.map((r) => ({ id: r.id, total: r.rubric.total, rubric: r.rubric })),
      'Every scene must achieve rubric >= 7.5/10',
    ).toEqual([]);

    const library = results.find((r) => r.id === 'ancient-library');
    expect(library).toBeDefined();
    expect(library!.rubric.total).toBeGreaterThanOrEqual(8.0);
    expect(library!.practicalNightLights).toBeGreaterThanOrEqual(2);
    expect(library!.hasContactAoOrShadow).toBe(true);

    // Performance budget guard across all 40 scenes
    for (const r of results) {
      expect(r.triangles, `${r.id} triangle budget`).toBeLessThanOrEqual(120_000);
      expect(r.meshCount, `${r.id} mesh count budget`).toBeLessThanOrEqual(1200);
    }
  }, 30_000);

  it('renders byte-for-byte deterministic frames for identical seed and frame settings', () => {
    const libA = renderSceneSoftwarePreview('ancient-library', 'night', 'default', 90, 160, 1024);
    const libB = renderSceneSoftwarePreview('ancient-library', 'night', 'default', 90, 160, 1024);
    expect(Buffer.compare(Buffer.from(libA.rgba), Buffer.from(libB.rgba))).toBe(0);

    const roomA = renderSceneSoftwarePreview('living-room', 'day', 'three_quarter', 90, 160, 2048);
    const roomB = renderSceneSoftwarePreview('living-room', 'day', 'three_quarter', 90, 160, 2048);
    expect(Buffer.compare(Buffer.from(roomA.rgba), Buffer.from(roomB.rgba))).toBe(0);

    // No giant flat single-color slab (> 45% in night library or day living room)
    expect(libA.flatColorRatio).toBeLessThan(0.45);
    expect(roomA.flatColorRatio).toBeLessThan(0.45);
  }, 20_000);

  it('grounds 3D characters with contact shadows, shadow flags, and PBR material separation', () => {
    const spec = CharacterFactory.fromSeed(777, { species: 'human' });
    const built = CharacterFactory.buildThreeCharacter(spec);

    let hasContactShadow = false;
    let bodyCastShadowCount = 0;
    const roughnessValues = new Set<number>();

    built.root.traverse((obj) => {
      if (obj instanceof THREE.Mesh) {
        if (obj.name === 'character_contact_shadow' || obj.userData?.isContactShadow) {
          hasContactShadow = true;
        } else if (obj.castShadow && obj.receiveShadow) {
          bodyCastShadowCount += 1;
        }
        const mat = obj.material as THREE.MeshStandardMaterial;
        if (typeof mat.roughness === 'number') {
          roughnessValues.add(Number(mat.roughness.toFixed(2)));
        }
      }
    });

    expect(hasContactShadow).toBe(true);
    expect(bodyCastShadowCount).toBeGreaterThanOrEqual(8);
    // Distinct roughness across skin (0.62), hair (0.44), cloth (0.88/0.90), leather shoes (0.46)
    expect(roughnessValues.size).toBeGreaterThanOrEqual(4);

    built.dispose();
  });
});
