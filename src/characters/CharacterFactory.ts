import * as THREE from 'three';
import { createPrng } from '../shared/prng';
import type { Character as LegacyStudioCharacter } from '../shared/schemas';
import {
  CharacterBuildSchema,
  CharacterSpecSchema,
  EyeStyleSchema,
  HeadShapeSchema,
  ModularHairStyleSchema,
  type CharacterBuild,
  type CharacterRenderStyle,
  type CharacterSpec,
  type CharacterSpecies,
  type ProceduralClipId,
} from './CharacterSpec';
import { listPartsBySlot } from './parts/PartRegistry';
import { createCharacterFromRolePreset, ROLE_PRESETS, type RolePresetId } from './presets/rolePresets';
import { computeProportionProfile, evaluateProceduralClip, type BodyProportionProfile } from './rig/ProceduralRig';
import {
  createBeveledBoxGeometry,
  createContactShadowMesh,
  getProceduralPbrMaps,
  harmonizeHexColor,
} from '../render/look';

const SKIN_TONES = ['#F5D6B8', '#EFC6A2', '#E4B58D', '#D7A27A', '#C88E62', '#B57A4E'] as const;
const HAIR_COLORS = ['#181C24', '#262426', '#3D281A', '#563924', '#6E351B', '#8E99A8'] as const;
const OUTFIT_PALETTES: readonly [string, string, string][] = [
  ['#3B5F96', '#242E3D', '#C98A3A'],
  ['#3C7A57', '#353F4B', '#C9A449'],
  ['#A64343', '#272D36', '#D4BA7A'],
  ['#624B8A', '#26243D', '#4A8DA8'],
  ['#B86135', '#423E3B', '#D9CBA8'],
  ['#2D756E', '#25303E', '#C97B47'],
];

export interface CharacterGenerationConstraints {
  id?: string;
  name?: string;
  species?: CharacterSpecies;
  build?: CharacterBuild;
  style?: CharacterRenderStyle;
  lockedFields?: Partial<CharacterSpec>;
}

export interface BuiltThreeCharacter {
  root: THREE.Group;
  spec: CharacterSpec;
  profile: BodyProportionProfile;
  bones: {
    hips: THREE.Group;
    spine: THREE.Group;
    neck: THREE.Group;
    head: THREE.Group;
    shoulderL: THREE.Group;
    elbowL: THREE.Group;
    shoulderR: THREE.Group;
    elbowR: THREE.Group;
    hipL: THREE.Group;
    kneeL: THREE.Group;
    hipR: THREE.Group;
    kneeR: THREE.Group;
  };
  sockets: {
    hand_left: THREE.Group;
    hand_right: THREE.Group;
    head_top: THREE.Group;
    back: THREE.Group;
  };
  applyClip: (clip: ProceduralClipId, timeSec: number, audioEnvelope?: number) => void;
  dispose: () => void;
}

function hexInt(hex: string): number {
  const n = Number.parseInt(hex.replace('#', ''), 16);
  return Number.isNaN(n) ? 0x64748b : n;
}

export class CharacterFactory {
  /**
   * Deterministically synthesizes a CharacterSpec from a numeric seed and optional constraints/locks.
   */
  static fromSeed(seed: number, constraints: CharacterGenerationConstraints = {}): CharacterSpec {
    const rng = createPrng(seed);
    const pick = <T>(arr: readonly T[]): T => arr[Math.floor(rng.next() * arr.length)];

    const species: CharacterSpecies = constraints.species ?? 'human';
    const build: CharacterBuild = constraints.build ?? pick(CharacterBuildSchema.options);
    const style: CharacterRenderStyle = constraints.style ?? 'toon3d';

    const baseHeight =
      species === 'child'
        ? 1.1 + rng.next() * 0.25
        : species === 'elder'
          ? 1.56 + rng.next() * 0.14
          : 1.58 + rng.next() * 0.24;

    const tops = listPartsBySlot('top');
    const bottoms = listPartsBySlot('bottom');
    const shoes = listPartsBySlot('shoes');
    const accessories = listPartsBySlot('accessory');

    const palette = [...pick(OUTFIT_PALETTES)];
    const accessoryCount = rng.next() > 0.45 ? 1 : 0;
    const chosenAcc = accessoryCount > 0 ? [pick(accessories).id] : [];

    const draft: CharacterSpec = {
      id: constraints.id ?? `char-seed-${seed}`,
      name: constraints.name ?? `Nhân vật #${seed}`,
      seed,
      species,
      heightM: Number(baseHeight.toFixed(2)),
      build,
      skin: { tone: pick(SKIN_TONES) },
      head: { shape: pick(HeadShapeSchema.options) },
      face: {
        eyes: pick(EyeStyleSchema.options),
        brows: 'natural',
        nose: 'button',
        mouth: 'smile',
        extras: [],
      },
      hair: {
        style: pick(ModularHairStyleSchema.options),
        color: species === 'elder' ? '#CBD5E1' : pick(HAIR_COLORS),
      },
      outfit: {
        top: pick(tops).id,
        bottom: pick(bottoms).id,
        shoes: pick(shoes).id,
        palette,
      },
      accessories: chosenAcc,
      style,
    };

    const merged = {
      ...draft,
      ...(constraints.lockedFields ?? {}),
    };

    return CharacterSpecSchema.parse(merged);
  }

  static fromPreset(presetId: RolePresetId, seed = 1001, customId?: string): CharacterSpec {
    return createCharacterFromRolePreset(presetId, seed, customId);
  }

  static listPresets() {
    return Object.values(ROLE_PRESETS);
  }

  static exportJson(spec: CharacterSpec): string {
    return JSON.stringify(CharacterSpecSchema.parse(spec), null, 2);
  }

  static importJson(json: string): CharacterSpec {
    return CharacterSpecSchema.parse(JSON.parse(json));
  }

  /**
   * Builds a procedural 3D rigged Three.js character with bottom-center pivot at y = 0,
   * named hierarchical bones, and hand/head/back attachment sockets.
   */
  static buildThreeCharacter(specInput: CharacterSpec): BuiltThreeCharacter {
    const spec = CharacterSpecSchema.parse(specInput);
    const profile = computeProportionProfile(spec.species, spec.build, spec.heightM, spec.style);

    const geometries: THREE.BufferGeometry[] = [];
    const materials: THREE.Material[] = [];
    const trackGeo = <T extends THREE.BufferGeometry>(g: T): T => {
      geometries.push(g);
      return g;
    };
    const trackMat = <T extends THREE.Material>(m: T): T => {
      materials.push(m);
      return m;
    };

    const topHex = harmonizeHexColor(hexInt(spec.outfit.palette[0]), 0.56, 0.8);
    const bottomHex = harmonizeHexColor(hexInt(spec.outfit.palette[1] ?? '#242E3D'), 0.52, 0.78);
    const accentHex = harmonizeHexColor(hexInt(spec.outfit.palette[2] ?? '#C98A3A'), 0.62, 0.84);
    const topMaps = getProceduralPbrMaps('fabric', topHex, spec.seed, 2, 2);
    const bottomMaps = getProceduralPbrMaps('fabric', bottomHex, spec.seed + 17, 2, 2);
    const leatherMaps = getProceduralPbrMaps('leather', 0x262932, spec.seed + 31, 1, 1);

    const skinMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: hexInt(spec.skin.tone),
        roughness: 0.62,
        metalness: 0.0,
      }),
    );
    const hairMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: hexInt(spec.hair.color),
        roughness: 0.44,
        metalness: 0.06,
      }),
    );
    const topMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: 0xffffff,
        map: topMaps.map,
        roughnessMap: topMaps.roughnessMap,
        bumpMap: topMaps.bumpMap,
        bumpScale: 0.014,
        roughness: 0.88,
        metalness: 0.0,
      }),
    );
    const bottomMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: 0xffffff,
        map: bottomMaps.map,
        roughnessMap: bottomMaps.roughnessMap,
        bumpMap: bottomMaps.bumpMap,
        bumpScale: 0.016,
        roughness: 0.9,
        metalness: 0.0,
      }),
    );
    const accentMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: accentHex,
        roughness: 0.34,
        metalness: 0.48,
      }),
    );
    const shoeMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: 0xffffff,
        map: leatherMaps.map,
        roughnessMap: leatherMaps.roughnessMap,
        bumpMap: leatherMaps.bumpMap,
        bumpScale: 0.012,
        roughness: 0.46,
        metalness: 0.04,
      }),
    );

    const root = new THREE.Group();
    root.name = `character_${spec.id}`;

    // Grounded radial contact shadow right at y = 0.004 so feet never float on the 3D floor
    const contactShadow = createContactShadowMesh(
      profile.torsoWidthM * 1.5,
      profile.torsoWidthM * 1.15,
      0.38,
    );
    contactShadow.mesh.name = 'character_contact_shadow';
    contactShadow.mesh.position.set(0, 0.004, 0);
    trackGeo(contactShadow.geometry);
    trackMat(contactShadow.material);
    root.add(contactShadow.mesh);

    // Hips at hipHeightM above y = 0 ground
    const hips = new THREE.Group();
    hips.name = 'hips';
    hips.position.set(0, profile.hipHeightM, 0);
    root.add(hips);

    const pelvis = new THREE.Mesh(
      trackGeo(
        createBeveledBoxGeometry(
          profile.torsoWidthM * 0.94,
          profile.torsoHeightM * 0.24,
          profile.torsoDepthM,
          0.024,
        ),
      ),
      bottomMat,
    );
    hips.add(pelvis);

    // Spine & Torso
    const spine = new THREE.Group();
    spine.name = 'spine';
    spine.position.set(0, profile.torsoHeightM * 0.12, 0);
    hips.add(spine);

    const torso = new THREE.Mesh(
      trackGeo(
        createBeveledBoxGeometry(
          profile.torsoWidthM,
          profile.torsoHeightM * 0.88,
          profile.torsoDepthM,
          0.032,
        ),
      ),
      topMat,
    );
    torso.position.set(0, profile.torsoHeightM * 0.44, 0);
    spine.add(torso);

    const backSocket = new THREE.Group();
    backSocket.name = 'socket_back';
    backSocket.position.set(0, profile.torsoHeightM * 0.5, -profile.torsoDepthM * 0.65);
    spine.add(backSocket);

    if (spec.accessories.includes('backpack')) {
      const pack = new THREE.Mesh(
        trackGeo(createBeveledBoxGeometry(profile.torsoWidthM * 0.75, profile.torsoHeightM * 0.62, 0.14, 0.025)),
        accentMat,
      );
      backSocket.add(pack);
    }

    // Neck & Head
    const neck = new THREE.Group();
    neck.name = 'neck';
    neck.position.set(0, profile.torsoHeightM * 0.92, 0);
    spine.add(neck);

    const head = new THREE.Group();
    head.name = 'head';
    head.position.set(0, profile.headRadiusM * 1.05, 0);
    neck.add(head);

    const headGeo =
      spec.head.shape === 'box_robot'
        ? trackGeo(
            createBeveledBoxGeometry(
              profile.headRadiusM * 1.8,
              profile.headRadiusM * 1.8,
              profile.headRadiusM * 1.8,
              0.03,
            ),
          )
        : trackGeo(new THREE.SphereGeometry(profile.headRadiusM, 16, 14));
    const headMesh = new THREE.Mesh(headGeo, skinMat);
    head.add(headMesh);

    if (spec.hair.style !== 'bald') {
      const hairCap = new THREE.Mesh(
        trackGeo(new THREE.SphereGeometry(profile.headRadiusM * 1.06, 14, 12, 0, Math.PI * 2, 0, Math.PI * 0.58)),
        hairMat,
      );
      hairCap.position.set(0, profile.headRadiusM * 0.08, -profile.headRadiusM * 0.04);
      head.add(hairCap);
    }

    const headTopSocket = new THREE.Group();
    headTopSocket.name = 'socket_head_top';
    headTopSocket.position.set(0, profile.headRadiusM * 1.05, 0);
    head.add(headTopSocket);

    if (spec.accessories.includes('non_la')) {
      const cone = new THREE.Mesh(
        trackGeo(new THREE.ConeGeometry(profile.headRadiusM * 2.1, profile.headRadiusM * 1.15, 18)),
        trackMat(new THREE.MeshStandardMaterial({ color: 0xd9bf96, roughness: 0.86 })),
      );
      cone.position.set(0, profile.headRadiusM * 0.35, 0);
      headTopSocket.add(cone);
    } else if (spec.accessories.includes('chef_hat')) {
      const toque = new THREE.Mesh(
        trackGeo(new THREE.CylinderGeometry(profile.headRadiusM * 0.85, profile.headRadiusM * 0.75, profile.headRadiusM * 1.2, 14)),
        trackMat(new THREE.MeshStandardMaterial({ color: 0xebe8e1, roughness: 0.84 })),
      );
      toque.position.set(0, profile.headRadiusM * 0.6, 0);
      headTopSocket.add(toque);
    }

    // Arms (Shoulder -> Elbow -> Hand Socket)
    const upperArmLen = profile.armLengthM * 0.5;
    const lowerArmLen = profile.armLengthM * 0.5;
    const armRadius = profile.torsoWidthM * 0.14;

    const buildArm = (side: -1 | 1) => {
      const shoulder = new THREE.Group();
      shoulder.name = side < 0 ? 'shoulder_left' : 'shoulder_right';
      shoulder.position.set(
        side * (profile.torsoWidthM * 0.5 + armRadius * 0.9),
        profile.torsoHeightM * 0.82,
        0,
      );
      spine.add(shoulder);

      const upper = new THREE.Mesh(
        trackGeo(new THREE.CylinderGeometry(armRadius, armRadius * 0.92, upperArmLen, 10)),
        topMat,
      );
      upper.position.set(0, -upperArmLen * 0.5, 0);
      shoulder.add(upper);

      const elbow = new THREE.Group();
      elbow.name = side < 0 ? 'elbow_left' : 'elbow_right';
      elbow.position.set(0, -upperArmLen, 0);
      shoulder.add(elbow);

      const lower = new THREE.Mesh(
        trackGeo(new THREE.CylinderGeometry(armRadius * 0.9, armRadius * 0.82, lowerArmLen, 10)),
        skinMat,
      );
      lower.position.set(0, -lowerArmLen * 0.5, 0);
      elbow.add(lower);

      const handSocket = new THREE.Group();
      handSocket.name = side < 0 ? 'socket_hand_left' : 'socket_hand_right';
      handSocket.position.set(0, -lowerArmLen, 0);
      elbow.add(handSocket);

      const hand = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(armRadius * 1.05, 10, 10)), skinMat);
      handSocket.add(hand);

      return { shoulder, elbow, handSocket };
    };

    const leftArm = buildArm(-1);
    const rightArm = buildArm(1);

    // Legs (Hip -> Knee -> Foot resting cleanly at y = 0)
    const upperLegLen = profile.legLengthM * 0.48;
    const lowerLegLen = profile.legLengthM * 0.44;
    const footH = profile.legLengthM * 0.08;
    const legRadius = profile.torsoWidthM * 0.18;

    const buildLeg = (side: -1 | 1) => {
      const hip = new THREE.Group();
      hip.name = side < 0 ? 'hip_left' : 'hip_right';
      hip.position.set(side * (profile.torsoWidthM * 0.25), 0, 0);
      hips.add(hip);

      const thigh = new THREE.Mesh(
        trackGeo(new THREE.CylinderGeometry(legRadius, legRadius * 0.9, upperLegLen, 10)),
        bottomMat,
      );
      thigh.position.set(0, -upperLegLen * 0.5, 0);
      hip.add(thigh);

      const knee = new THREE.Group();
      knee.name = side < 0 ? 'knee_left' : 'knee_right';
      knee.position.set(0, -upperLegLen, 0);
      hip.add(knee);

      const shin = new THREE.Mesh(
        trackGeo(new THREE.CylinderGeometry(legRadius * 0.88, legRadius * 0.78, lowerLegLen, 10)),
        bottomMat,
      );
      shin.position.set(0, -lowerLegLen * 0.5, 0);
      knee.add(shin);

      const foot = new THREE.Mesh(
        trackGeo(createBeveledBoxGeometry(legRadius * 1.9, footH, legRadius * 3.1, 0.015)),
        shoeMat,
      );
      foot.position.set(0, -lowerLegLen - footH * 0.5, legRadius * 0.55);
      knee.add(foot);

      return { hip, knee };
    };

    const leftLeg = buildLeg(-1);
    const rightLeg = buildLeg(1);

    // Enable realistic shadow casting & reception on all character body meshes
    root.traverse((obj) => {
      if (obj instanceof THREE.Mesh && obj !== contactShadow.mesh) {
        obj.castShadow = true;
        obj.receiveShadow = true;
      }
    });

    const bones = {
      hips,
      spine,
      neck,
      head,
      shoulderL: leftArm.shoulder,
      elbowL: leftArm.elbow,
      shoulderR: rightArm.shoulder,
      elbowR: rightArm.elbow,
      hipL: leftLeg.hip,
      kneeL: leftLeg.knee,
      hipR: rightLeg.hip,
      kneeR: rightLeg.knee,
    };

    const applyClip = (clip: ProceduralClipId, timeSec: number, audioEnvelope = 0) => {
      const pose = evaluateProceduralClip(clip, timeSec, audioEnvelope);
      hips.position.y = profile.hipHeightM + pose.hipOffsetY;
      hips.rotation.set(pose.hips.rotX, pose.hips.rotY, pose.hips.rotZ);
      spine.rotation.set(pose.spine.rotX, pose.spine.rotY, pose.spine.rotZ);
      neck.rotation.set(pose.neck.rotX, pose.neck.rotY, pose.neck.rotZ);
      head.rotation.set(pose.head.rotX, pose.head.rotY, pose.head.rotZ);
      bones.shoulderL.rotation.set(pose.shoulderL.rotX, pose.shoulderL.rotY, pose.shoulderL.rotZ);
      bones.elbowL.rotation.set(pose.elbowL.rotX, pose.elbowL.rotY, pose.elbowL.rotZ);
      bones.shoulderR.rotation.set(pose.shoulderR.rotX, pose.shoulderR.rotY, pose.shoulderR.rotZ);
      bones.elbowR.rotation.set(pose.elbowR.rotX, pose.elbowR.rotY, pose.elbowR.rotZ);
      bones.hipL.rotation.set(pose.hipL.rotX, pose.hipL.rotY, pose.hipL.rotZ);
      bones.kneeL.rotation.set(pose.kneeL.rotX, pose.kneeL.rotY, pose.kneeL.rotZ);
      bones.hipR.rotation.set(pose.hipR.rotX, pose.hipR.rotY, pose.hipR.rotZ);
      bones.kneeR.rotation.set(pose.kneeR.rotX, pose.kneeR.rotY, pose.kneeR.rotZ);
    };

    return {
      root,
      spec,
      profile,
      bones,
      sockets: {
        hand_left: leftArm.handSocket,
        hand_right: rightArm.handSocket,
        head_top: headTopSocket,
        back: backSocket,
      },
      applyClip,
      dispose: () => {
        for (const g of geometries) g.dispose();
        for (const m of materials) m.dispose();
      },
    };
  }

  /**
   * Converts a modular CharacterSpec into the project's Studio Character record
   * so users can save Character Creator designs directly into their project cast.
   */
  static toLegacyStudioCharacter(spec: CharacterSpec): LegacyStudioCharacter {
    const safeId =
      spec.id
        .toLowerCase()
        .replace(/[^a-z0-9-]+/g, '-')
        .replace(/^-+|-+$/g, '')
        .slice(0, 40) || 'custom-char';

    const accessory: LegacyStudioCharacter['parts']['accessory'] = spec.accessories.includes('non_la')
      ? 'non-la'
      : spec.accessories.includes('glasses') || spec.accessories.includes('round_glasses')
        ? 'glasses'
        : spec.accessories.includes('cap') || spec.accessories.includes('helmet')
          ? 'cap'
          : spec.accessories.includes('tie')
            ? 'tie'
            : spec.accessories.includes('scarf')
              ? 'scarf'
              : 'none';

    const hairStyle: LegacyStudioCharacter['parts']['hairStyle'] =
      spec.hair.style === 'long_straight'
        ? 'long-straight'
        : spec.hair.style === 'ponytail'
          ? 'ponytail'
          : spec.hair.style === 'bob'
            ? 'bob'
            : spec.hair.style === 'spiky'
              ? 'spiky'
              : spec.hair.style === 'curly'
                ? 'curly'
                : spec.hair.style === 'bun'
                  ? 'bun'
                  : spec.hair.style === 'bald'
                    ? 'bald-cap'
                    : spec.hair.style === 'elder_parted'
                      ? 'receding'
                      : 'short-neat';

    const topStyle: LegacyStudioCharacter['parts']['topStyle'] =
      spec.outfit.top === 'ao_dai'
        ? 'ao-dai'
        : spec.outfit.top === 'ba_ba'
          ? 'ao-ba-ba'
          : spec.outfit.top === 'lab_coat'
            ? 'lab-coat'
            : spec.outfit.top === 'blazer' || spec.outfit.top === 'shipper_jacket'
              ? 'jacket'
              : spec.outfit.top === 'polo'
                ? 'polo'
                : spec.outfit.top === 'shirt' || spec.outfit.top === 'chef_jacket'
                  ? 'dress-shirt'
                  : spec.outfit.top === 'scholar_robe'
                    ? 'royal-cape'
                    : 't-shirt';

    const bottomStyle: LegacyStudioCharacter['parts']['bottomStyle'] =
      spec.outfit.bottom === 'skirt'
        ? 'skirt'
        : spec.outfit.bottom === 'shorts'
          ? 'shorts'
          : 'long-pants';

    const footwearStyle: LegacyStudioCharacter['parts']['footwearStyle'] =
      spec.outfit.shoes === 'dress_shoes' || spec.outfit.shoes === 'cloth_shoes'
        ? 'leather-shoes'
        : spec.outfit.shoes === 'sandals'
          ? 'sandals'
          : 'sneakers';

    const heightScale = Math.max(0.8, Math.min(1.2, Number((spec.heightM / 1.7).toFixed(2))));
    const headScale = spec.style === 'chibi' ? 1.22 : 1.0;
    const shoulderScale =
      spec.build === 'stocky' || spec.build === 'round'
        ? 1.15
        : spec.build === 'slim'
          ? 0.9
          : 1.0;

    return {
      id: safeId,
      name: spec.name.slice(0, 60),
      seed: spec.seed,
      rigStyle: spec.style === 'chibi' ? 'chibi' : spec.style === 'flat2_5d' ? 'flat-minimal' : 'classic',
      gender:
        spec.hair.style === 'long_straight' || spec.hair.style === 'ponytail' || spec.hair.style === 'bob'
          ? 'female'
          : 'male',
      ageGroup: spec.species === 'child' ? 'kid' : spec.species === 'elder' ? 'senior' : 'adult',
      voiceId: spec.voice?.ttsVoiceId ?? 'auto',
      parts: {
        hairStyle,
        facialHair: spec.face.extras.includes('mustache')
          ? 'mustache'
          : spec.face.extras.includes('beard_white')
            ? 'full-beard'
            : 'none',
        accessory,
        topStyle,
        bottomStyle,
        footwearStyle,
      },
      palette: {
        skin: spec.skin.tone,
        hair: spec.hair.color,
        shirt: spec.outfit.palette[0] ?? '#2563EB',
        pants: spec.outfit.palette[1] ?? '#1E293B',
        shoes: '#1E293B',
        accent: spec.outfit.palette[2] ?? '#F59E0B',
      },
      proportions: {
        heightScale,
        headScale,
        shoulderScale,
      },
    };
  }
}
