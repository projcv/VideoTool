import type { ProductionPack } from '../types';
import { PAINTED_2D_PARALLAX_ASSETS } from './assets';
import { PAINTED_2D_PARALLAX_AUDIO } from './audioPreset';
import { PAINTED_2D_PARALLAX_CAPTIONS } from './captionPreset';
import { PAINTED_2D_PARALLAX_META, PAINTED_2D_PARALLAX_SKILL } from './manifest';
import { PAINTED_2D_PARALLAX_SCRIPT_RULES } from './scriptRules';
import { PAINTED_2D_PARALLAX_CHARACTER, PAINTED_2D_PARALLAX_ENGINE } from './visualPreset';

export const PAINTED_2D_PARALLAX_PACK: ProductionPack = {
  id: 'painted-2d-parallax',
  version: '1.0.0',
  meta: PAINTED_2D_PARALLAX_META,
  skill: PAINTED_2D_PARALLAX_SKILL,
  engine: PAINTED_2D_PARALLAX_ENGINE,
  character: PAINTED_2D_PARALLAX_CHARACTER,
  captions: PAINTED_2D_PARALLAX_CAPTIONS,
  audio: PAINTED_2D_PARALLAX_AUDIO,
  assets: PAINTED_2D_PARALLAX_ASSETS,
  scriptRules: PAINTED_2D_PARALLAX_SCRIPT_RULES,
};
