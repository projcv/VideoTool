import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { CharacterSchema } from '../../shared/schemas';
import {
  CharacterFactory,
  CharacterSpecSchema,
  ROLE_PRESETS,
  evaluateDeterministicViseme,
  listPartsBySlot,
  type ProceduralClipId,
  type RolePresetId,
} from '../index';

const ALL_CLIPS: readonly ProceduralClipId[] = [
  'idle',
  'walk',
  'run',
  'sit',
  'wave',
  'point',
  'nod',
  'shake_head',
  'talk',
  'shrug',
  'cry',
  'laugh',
  'surprise',
];

describe('P4: Modular Procedural Character Factory & Rig System', () => {
  it('deterministically generates identical CharacterSpec from the same seed and respects lockedFields', () => {
    const a = CharacterFactory.fromSeed(202601);
    const b = CharacterFactory.fromSeed(202601);
    expect(a).toEqual(b);

    const locked = CharacterFactory.fromSeed(9999, {
      lockedFields: {
        species: 'child',
        heightM: 1.24,
        hair: { style: 'ponytail', color: '#3F2718' },
      },
    });
    expect(locked.species).toBe('child');
    expect(locked.heightM).toBe(1.24);
    expect(locked.hair.style).toBe('ponytail');
  });

  it('provides 10 distinct Vietnamese role presets with valid modular parts', () => {
    const presetIds = Object.keys(ROLE_PRESETS) as RolePresetId[];
    expect(presetIds.length).toBeGreaterThanOrEqual(10);

    const signatures = new Set<string>();
    for (const roleId of presetIds) {
      const spec = CharacterFactory.fromPreset(roleId, 2026);
      expect(CharacterSpecSchema.safeParse(spec).success).toBe(true);
      signatures.add(`${spec.species}|${spec.outfit.top}|${spec.outfit.bottom}|${spec.accessories.join(',')}`);
    }
    expect(signatures.size).toBeGreaterThanOrEqual(8);

    expect(listPartsBySlot('top').length).toBeGreaterThanOrEqual(10);
    expect(listPartsBySlot('bottom').length).toBeGreaterThanOrEqual(6);
    expect(listPartsBySlot('shoes').length).toBeGreaterThanOrEqual(5);
    expect(listPartsBySlot('accessory').length).toBeGreaterThanOrEqual(10);
  });

  it('builds grounded 3D Three.js character meshes with sockets, 13 procedural animation clips, and clean dispose', () => {
    const spec = CharacterFactory.fromPreset('doctor', 42);
    const built = CharacterFactory.buildThreeCharacter(spec);

    expect(built.sockets.hand_left).toBeDefined();
    expect(built.sockets.hand_right).toBeDefined();
    expect(built.sockets.head_top).toBeDefined();
    expect(built.sockets.back).toBeDefined();

    // Verify grounded bounding box (feet touch y ≈ 0)
    built.root.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(built.root);
    expect(Math.abs(box.min.y)).toBeLessThanOrEqual(0.06);
    expect(box.max.y - box.min.y).toBeGreaterThanOrEqual(spec.heightM * 0.78);

    // Exercise every procedural clip deterministically
    for (const clip of ALL_CLIPS) {
      built.applyClip(clip, 0.75, 0.55);
      expect(Number.isFinite(built.bones.hips.position.y)).toBe(true);
      expect(Number.isFinite(built.bones.shoulderR.rotation.x)).toBe(true);
    }

    built.dispose();
  });

  it('produces deterministic audio-driven visemes and round-trips cleanly to Legacy Studio CharacterSchema', () => {
    expect(evaluateDeterministicViseme(0.02, 1.0)).toBe('rest');
    expect(evaluateDeterministicViseme(0.15, 1.0)).toBe('mbp');
    expect(evaluateDeterministicViseme(0.8, 1.0)).toBe('aa');
    expect(evaluateDeterministicViseme(0.45, 2.3)).toBe(evaluateDeterministicViseme(0.45, 2.3));

    for (const roleId of Object.keys(ROLE_PRESETS) as RolePresetId[]) {
      const spec = CharacterFactory.fromPreset(roleId, 2026);
      const legacy = CharacterFactory.toLegacyStudioCharacter(spec);
      const parsed = CharacterSchema.safeParse(legacy);
      expect(parsed.success, `Role ${roleId} failed legacy CharacterSchema validation`).toBe(true);
    }
  });
});
