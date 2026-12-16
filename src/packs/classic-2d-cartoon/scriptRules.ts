import type { PackScriptRules } from '../types';

export const CLASSIC_2D_CARTOON_SCRIPT_RULES: PackScriptRules = {
  minShots: 3,
  maxShots: 40,
  minWordsPerMin: 85,
  maxWordsPerMin: 220,
  sweetWordsPerMin: [120, 165],
  maxWordsPerLine: 26,
  maxCharsPerCaptionLine: 38,
  maxConsecutiveSameShotSize: 3,
  requireIntroOpening: true,
  requireSubscribeOutro: true,
  requireVisualContract: true,
  forbidBouncyOnDramatic: true,
};
