import type { ProductionPack } from '../types';
import { CLASSIC_2D_CARTOON_ASSETS } from './assets';
import { CLASSIC_2D_CARTOON_AUDIO } from './audioPreset';
import { CLASSIC_2D_CARTOON_CAPTIONS } from './captionPreset';
import { CLASSIC_2D_CARTOON_META, CLASSIC_2D_CARTOON_SKILL } from './manifest';
import { CLASSIC_2D_CARTOON_SCRIPT_RULES } from './scriptRules';
import { CLASSIC_2D_CARTOON_CHARACTER, CLASSIC_2D_CARTOON_ENGINE } from './visualPreset';

export const CLASSIC_2D_CARTOON_PACK: ProductionPack = {
  id: 'classic-2d-cartoon',
  version: '1.0.0',
  meta: CLASSIC_2D_CARTOON_META,
  skill: CLASSIC_2D_CARTOON_SKILL,
  engine: CLASSIC_2D_CARTOON_ENGINE,
  character: CLASSIC_2D_CARTOON_CHARACTER,
  captions: CLASSIC_2D_CARTOON_CAPTIONS,
  audio: CLASSIC_2D_CARTOON_AUDIO,
  assets: CLASSIC_2D_CARTOON_ASSETS,
  scriptRules: CLASSIC_2D_CARTOON_SCRIPT_RULES,
};
