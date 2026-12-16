import type { ProductionPack } from '../types';
import { STICKER_DIORAMA_25D_ASSETS } from './assets';
import { STICKER_DIORAMA_25D_AUDIO } from './audioPreset';
import { STICKER_DIORAMA_25D_CAPTIONS } from './captionPreset';
import { STICKER_DIORAMA_25D_META, STICKER_DIORAMA_25D_SKILL } from './manifest';
import { STICKER_DIORAMA_25D_SCRIPT_RULES } from './scriptRules';
import { STICKER_DIORAMA_25D_CHARACTER, STICKER_DIORAMA_25D_ENGINE } from './visualPreset';

export const STICKER_DIORAMA_25D_PACK: ProductionPack = {
  id: 'sticker-diorama-25d',
  version: '1.0.0',
  meta: STICKER_DIORAMA_25D_META,
  skill: STICKER_DIORAMA_25D_SKILL,
  engine: STICKER_DIORAMA_25D_ENGINE,
  character: STICKER_DIORAMA_25D_CHARACTER,
  captions: STICKER_DIORAMA_25D_CAPTIONS,
  audio: STICKER_DIORAMA_25D_AUDIO,
  assets: STICKER_DIORAMA_25D_ASSETS,
  scriptRules: STICKER_DIORAMA_25D_SCRIPT_RULES,
};
