import type { ProductionPack } from '../types';
import { PAPERCUT_25D_ASSETS } from './assets';
import { PAPERCUT_25D_AUDIO } from './audioPreset';
import { PAPERCUT_25D_CAPTIONS } from './captionPreset';
import { PAPERCUT_25D_META, PAPERCUT_25D_SKILL } from './manifest';
import { PAPERCUT_25D_SCRIPT_RULES } from './scriptRules';
import { PAPERCUT_25D_CHARACTER, PAPERCUT_25D_ENGINE } from './visualPreset';

export const PAPERCUT_25D_PACK: ProductionPack = {
  id: 'papercut-25d',
  version: '1.0.0',
  meta: PAPERCUT_25D_META,
  skill: PAPERCUT_25D_SKILL,
  engine: PAPERCUT_25D_ENGINE,
  character: PAPERCUT_25D_CHARACTER,
  captions: PAPERCUT_25D_CAPTIONS,
  audio: PAPERCUT_25D_AUDIO,
  assets: PAPERCUT_25D_ASSETS,
  scriptRules: PAPERCUT_25D_SCRIPT_RULES,
};
