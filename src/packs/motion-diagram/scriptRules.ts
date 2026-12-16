import type { PackScriptRules } from '../types';

export const MOTION_DIAGRAM_SCRIPT_RULES: PackScriptRules = {
  minShots: 3,
  maxShots: 36,
  minWordsPerMin: 85,
  maxWordsPerMin: 200,
  sweetWordsPerMin: [115, 155],
  maxWordsPerLine: 25,
  maxCharsPerCaptionLine: 40,
  maxConsecutiveSameShotSize: 4,
  requireIntroOpening: true,
  requireSubscribeOutro: true,
  requireVisualContract: true,
  forbidBouncyOnDramatic: true,
  preferStaticExplainer: true,
};
