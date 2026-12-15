import { z } from 'zod';

export const CharacterSpeciesSchema = z.enum([
  'human',
  'child',
  'elder',
  'animal',
  'robot',
  'mascot',
]);
export type CharacterSpecies = z.infer<typeof CharacterSpeciesSchema>;

export const CharacterBuildSchema = z.enum([
  'slim',
  'average',
  'stocky',
  'tall',
  'short',
  'round',
]);
export type CharacterBuild = z.infer<typeof CharacterBuildSchema>;

export const CharacterRenderStyleSchema = z.enum(['toon3d', 'flat2_5d', 'chibi']);
export type CharacterRenderStyle = z.infer<typeof CharacterRenderStyleSchema>;

export const HeadShapeSchema = z.enum(['oval', 'round', 'square', 'heart', 'box_robot', 'animal_snout']);
export type HeadShape = z.infer<typeof HeadShapeSchema>;

export const EyeStyleSchema = z.enum(['dot', 'anime_soft', 'sharp', 'friendly', 'sleepy', 'visor']);
export type EyeStyle = z.infer<typeof EyeStyleSchema>;

export const BrowStyleSchema = z.enum(['natural', 'thick', 'arched', 'soft', 'none']);
export type BrowStyle = z.infer<typeof BrowStyleSchema>;

export const NoseStyleSchema = z.enum(['button', 'straight', 'rounded', 'none']);
export type NoseStyle = z.infer<typeof NoseStyleSchema>;

export const MouthStyleSchema = z.enum(['smile', 'neutral', 'cheerful', 'cat', 'robot_line']);
export type MouthStyle = z.infer<typeof MouthStyleSchema>;

export const ModularHairStyleSchema = z.enum([
  'short_neat',
  'spiky',
  'bob',
  'long_straight',
  'ponytail',
  'bun',
  'curly',
  'bald',
  'elder_parted',
]);
export type ModularHairStyle = z.infer<typeof ModularHairStyleSchema>;

export const CharacterSpecSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1).default('Nhân vật mới'),
  seed: z.number().int().min(1),
  species: CharacterSpeciesSchema.default('human'),
  heightM: z.number().min(0.6).max(2.3).default(1.7),
  build: CharacterBuildSchema.default('average'),
  skin: z.object({
    tone: z.string().regex(/^#[0-9A-Fa-f]{6}$/),
  }),
  head: z.object({
    shape: HeadShapeSchema.default('oval'),
    ears: z.string().optional(),
  }),
  face: z.object({
    eyes: EyeStyleSchema.default('friendly'),
    brows: BrowStyleSchema.default('natural'),
    nose: NoseStyleSchema.default('button'),
    mouth: MouthStyleSchema.default('smile'),
    extras: z.array(z.string()).default([]),
  }),
  hair: z.object({
    style: ModularHairStyleSchema.default('short_neat'),
    color: z.string().regex(/^#[0-9A-Fa-f]{6}$/),
  }),
  outfit: z.object({
    top: z.string().min(1),
    bottom: z.string().min(1),
    shoes: z.string().min(1),
    palette: z.array(z.string().regex(/^#[0-9A-Fa-f]{6}$/)).min(1),
    layers: z.array(z.string()).optional(),
  }),
  accessories: z.array(z.string()).default([]),
  style: CharacterRenderStyleSchema.default('toon3d'),
  voice: z
    .object({
      ttsVoiceId: z.string().min(1),
      mood: z.string().optional(),
    })
    .optional(),
});

export type CharacterSpec = z.infer<typeof CharacterSpecSchema>;

export type ProceduralClipId =
  | 'idle'
  | 'walk'
  | 'run'
  | 'sit'
  | 'wave'
  | 'point'
  | 'nod'
  | 'shake_head'
  | 'talk'
  | 'shrug'
  | 'cry'
  | 'laugh'
  | 'surprise';
