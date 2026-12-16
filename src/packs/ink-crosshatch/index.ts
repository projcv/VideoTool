import type { ProductionPack } from '../types';
import { INK_CROSSHATCH_ASSETS } from './assets';
import { INK_CROSSHATCH_AUDIO } from './audioPreset';
import { INK_CROSSHATCH_CAPTIONS } from './captionPreset';
import { INK_CROSSHATCH_META, INK_CROSSHATCH_SKILL } from './manifest';
import { INK_CROSSHATCH_SCRIPT_RULES } from './scriptRules';
import { INK_CROSSHATCH_CHARACTER, INK_CROSSHATCH_ENGINE } from './visualPreset';

export const INK_CROSSHATCH_PACK: ProductionPack = {
  id: 'ink-crosshatch',
  version: '1.0.0',
  meta: INK_CROSSHATCH_META,
  skill: INK_CROSSHATCH_SKILL,
  engine: INK_CROSSHATCH_ENGINE,
  character: INK_CROSSHATCH_CHARACTER,
  captions: INK_CROSSHATCH_CAPTIONS,
  audio: INK_CROSSHATCH_AUDIO,
  assets: INK_CROSSHATCH_ASSETS,
  scriptRules: INK_CROSSHATCH_SCRIPT_RULES,
};
