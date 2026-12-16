import type { ProductionPack } from '../types';
import { RISO_EDITORIAL_ASSETS } from './assets';
import { RISO_EDITORIAL_AUDIO } from './audioPreset';
import { RISO_EDITORIAL_CAPTIONS } from './captionPreset';
import { RISO_EDITORIAL_META, RISO_EDITORIAL_SKILL } from './manifest';
import { RISO_EDITORIAL_SCRIPT_RULES } from './scriptRules';
import { RISO_EDITORIAL_CHARACTER, RISO_EDITORIAL_ENGINE } from './visualPreset';

export const RISO_EDITORIAL_PACK: ProductionPack = {
  id: 'riso-editorial',
  version: '1.0.0',
  meta: RISO_EDITORIAL_META,
  skill: RISO_EDITORIAL_SKILL,
  engine: RISO_EDITORIAL_ENGINE,
  character: RISO_EDITORIAL_CHARACTER,
  captions: RISO_EDITORIAL_CAPTIONS,
  audio: RISO_EDITORIAL_AUDIO,
  assets: RISO_EDITORIAL_ASSETS,
  scriptRules: RISO_EDITORIAL_SCRIPT_RULES,
};
