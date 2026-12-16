import type { ProductionPack } from '../types';
import { MOTION_DIAGRAM_ASSETS } from './assets';
import { MOTION_DIAGRAM_AUDIO } from './audioPreset';
import { MOTION_DIAGRAM_CAPTIONS } from './captionPreset';
import { MOTION_DIAGRAM_META, MOTION_DIAGRAM_SKILL } from './manifest';
import { MOTION_DIAGRAM_SCRIPT_RULES } from './scriptRules';
import { MOTION_DIAGRAM_CHARACTER, MOTION_DIAGRAM_ENGINE } from './visualPreset';

export const MOTION_DIAGRAM_PACK: ProductionPack = {
  id: 'motion-diagram',
  version: '1.0.0',
  meta: MOTION_DIAGRAM_META,
  skill: MOTION_DIAGRAM_SKILL,
  engine: MOTION_DIAGRAM_ENGINE,
  character: MOTION_DIAGRAM_CHARACTER,
  captions: MOTION_DIAGRAM_CAPTIONS,
  audio: MOTION_DIAGRAM_AUDIO,
  assets: MOTION_DIAGRAM_ASSETS,
  scriptRules: MOTION_DIAGRAM_SCRIPT_RULES,
};
