import type { CharacterBuild, CharacterRenderStyle, CharacterSpecies, ProceduralClipId } from '../CharacterSpec';

export interface BodyProportionProfile {
  heightM: number;
  headRadiusM: number;
  torsoHeightM: number;
  torsoWidthM: number;
  torsoDepthM: number;
  legLengthM: number;
  armLengthM: number;
  hipHeightM: number;
}

export interface BonePoseEuler {
  rotX: number;
  rotY: number;
  rotZ: number;
}

export interface ProceduralRigPose {
  clip: ProceduralClipId;
  hipOffsetY: number;
  hips: BonePoseEuler;
  spine: BonePoseEuler;
  neck: BonePoseEuler;
  head: BonePoseEuler;
  shoulderL: BonePoseEuler;
  elbowL: BonePoseEuler;
  shoulderR: BonePoseEuler;
  elbowR: BonePoseEuler;
  hipL: BonePoseEuler;
  kneeL: BonePoseEuler;
  hipR: BonePoseEuler;
  kneeR: BonePoseEuler;
  mouthOpenRatio: number;
}

const ZERO_ROT: BonePoseEuler = { rotX: 0, rotY: 0, rotZ: 0 };

/**
 * Computes deterministic body proportions (in meters) from species, build, heightM, and render style.
 * Chibi and realistic share the exact same bone skeleton with different proportion ratios.
 */
export function computeProportionProfile(
  species: CharacterSpecies,
  build: CharacterBuild,
  heightM: number,
  style: CharacterRenderStyle,
): BodyProportionProfile {
  const h = Math.max(0.6, Math.min(2.3, heightM));
  const widthMul =
    build === 'slim' ? 0.86 : build === 'stocky' ? 1.22 : build === 'round' ? 1.3 : 1.0;

  if (style === 'chibi' || species === 'mascot') {
    const headRadiusM = h * 0.21;
    const legLengthM = h * 0.27;
    const torsoHeightM = h * 0.31;
    return {
      heightM: h,
      headRadiusM,
      torsoHeightM,
      torsoWidthM: h * 0.24 * widthMul,
      torsoDepthM: h * 0.16 * widthMul,
      legLengthM,
      armLengthM: h * 0.28,
      hipHeightM: legLengthM,
    };
  }

  const headRatio = species === 'child' ? 0.12 : 0.088;
  const legRatio = species === 'child' ? 0.42 : 0.47;
  const torsoRatio = 1 - headRatio * 2.1 - legRatio;

  return {
    heightM: h,
    headRadiusM: h * headRatio,
    torsoHeightM: Math.max(0.2, h * torsoRatio),
    torsoWidthM: h * 0.22 * widthMul,
    torsoDepthM: h * 0.13 * widthMul,
    legLengthM: h * legRatio,
    armLengthM: h * 0.36,
    hipHeightM: h * legRatio,
  };
}

/**
 * Deterministic procedural animation clip evaluator (pure function of clip + timeSec + audioLevel).
 */
export function evaluateProceduralClip(
  clip: ProceduralClipId,
  timeSec: number,
  audioEnvelope = 0,
): ProceduralRigPose {
  const t = Math.max(0, timeSec);
  const breathe = Math.sin(t * 2.2) * 0.012;
  const base: ProceduralRigPose = {
    clip,
    hipOffsetY: breathe,
    hips: { ...ZERO_ROT },
    spine: { rotX: breathe * 1.5, rotY: 0, rotZ: 0 },
    neck: { ...ZERO_ROT },
    head: { rotX: 0, rotY: Math.sin(t * 0.9) * 0.04, rotZ: 0 },
    shoulderL: { rotX: 0, rotY: 0, rotZ: 0.12 },
    elbowL: { rotX: -0.15, rotY: 0, rotZ: 0 },
    shoulderR: { rotX: 0, rotY: 0, rotZ: -0.12 },
    elbowR: { rotX: -0.15, rotY: 0, rotZ: 0 },
    hipL: { ...ZERO_ROT },
    kneeL: { ...ZERO_ROT },
    hipR: { ...ZERO_ROT },
    kneeR: { ...ZERO_ROT },
    mouthOpenRatio: Math.max(0, Math.min(1, audioEnvelope)),
  };

  switch (clip) {
    case 'walk': {
      const phase = t * 6.4;
      const swing = Math.sin(phase) * 0.55;
      base.hipOffsetY = Math.abs(Math.sin(phase)) * 0.045;
      base.hipL.rotX = swing;
      base.hipR.rotX = -swing;
      base.kneeL.rotX = Math.max(0, -swing * 0.85);
      base.kneeR.rotX = Math.max(0, swing * 0.85);
      base.shoulderL.rotX = -swing * 0.65;
      base.shoulderR.rotX = swing * 0.65;
      base.spine.rotY = Math.sin(phase) * 0.08;
      break;
    }
    case 'run': {
      const phase = t * 10.5;
      const swing = Math.sin(phase) * 0.9;
      base.hipOffsetY = Math.abs(Math.sin(phase)) * 0.085;
      base.spine.rotX = 0.22;
      base.hipL.rotX = swing;
      base.hipR.rotX = -swing;
      base.kneeL.rotX = Math.max(0.15, -swing * 1.1);
      base.kneeR.rotX = Math.max(0.15, swing * 1.1);
      base.shoulderL.rotX = -swing * 0.95;
      base.shoulderR.rotX = swing * 0.95;
      base.elbowL.rotX = -1.15;
      base.elbowR.rotX = -1.15;
      break;
    }
    case 'sit': {
      base.hipOffsetY = -0.34;
      base.hipL.rotX = -1.48;
      base.hipR.rotX = -1.48;
      base.kneeL.rotX = 1.48;
      base.kneeR.rotX = 1.48;
      base.shoulderL.rotX = -0.35;
      base.shoulderR.rotX = -0.35;
      base.elbowL.rotX = -0.65;
      base.elbowR.rotX = -0.65;
      break;
    }
    case 'wave': {
      base.shoulderR.rotZ = -2.45;
      base.shoulderR.rotX = -0.25;
      base.elbowR.rotZ = -0.35 + Math.sin(t * 8.5) * 0.42;
      base.head.rotZ = -0.08;
      break;
    }
    case 'point': {
      base.shoulderR.rotX = -1.42;
      base.shoulderR.rotZ = -0.18;
      base.elbowR.rotX = -0.08;
      base.spine.rotY = -0.14;
      break;
    }
    case 'nod': {
      base.head.rotX = Math.sin(t * 6.5) * 0.26;
      break;
    }
    case 'shake_head': {
      base.head.rotY = Math.sin(t * 7.2) * 0.34;
      break;
    }
    case 'talk': {
      const gesture = Math.sin(t * 4.2);
      base.shoulderR.rotX = -0.65 + gesture * 0.25;
      base.elbowR.rotX = -0.85 + Math.cos(t * 4.2) * 0.2;
      base.shoulderL.rotX = -0.45 - gesture * 0.15;
      base.elbowL.rotX = -0.7;
      base.head.rotX = Math.sin(t * 3.1) * 0.08;
      base.mouthOpenRatio = Math.max(
        audioEnvelope,
        0.18 + Math.abs(Math.sin(t * 11.5)) * 0.65,
      );
      break;
    }
    case 'shrug': {
      base.shoulderL.rotZ = 0.65;
      base.shoulderR.rotZ = -0.65;
      base.elbowL.rotX = -1.1;
      base.elbowR.rotX = -1.1;
      base.head.rotZ = 0.14;
      break;
    }
    case 'cry': {
      base.spine.rotX = 0.18;
      base.head.rotX = 0.25 + Math.sin(t * 7.0) * 0.05;
      base.shoulderL.rotX = -1.35;
      base.shoulderR.rotX = -1.35;
      base.elbowL.rotX = -1.4;
      base.elbowR.rotX = -1.4;
      break;
    }
    case 'laugh': {
      base.hipOffsetY = Math.abs(Math.sin(t * 9.0)) * 0.03;
      base.spine.rotX = -0.1 + Math.sin(t * 9.0) * 0.07;
      base.head.rotX = -0.18 + Math.sin(t * 9.0) * 0.1;
      base.mouthOpenRatio = 0.75;
      break;
    }
    case 'surprise': {
      base.hipOffsetY = 0.04;
      base.spine.rotX = -0.12;
      base.shoulderL.rotZ = 0.9;
      base.shoulderR.rotZ = -0.9;
      base.elbowL.rotX = -0.8;
      base.elbowR.rotX = -0.8;
      base.mouthOpenRatio = 0.9;
      break;
    }
    case 'idle':
    default:
      break;
  }

  return base;
}

export type VisemeId = 'rest' | 'aa' | 'ee' | 'oo' | 'fv' | 'mbp';

/**
 * Deterministic audio-envelope-to-viseme mapper for lip-sync.
 */
export function evaluateDeterministicViseme(
  envelopeValue: number,
  timeSec: number,
): VisemeId {
  if (envelopeValue < 0.08) return 'rest';
  if (envelopeValue < 0.22) return 'mbp';
  const bucket = Math.floor(timeSec * 9.5) % 4;
  if (envelopeValue > 0.62) return 'aa';
  if (bucket === 0) return 'ee';
  if (bucket === 1) return 'oo';
  if (bucket === 2) return 'fv';
  return 'aa';
}
