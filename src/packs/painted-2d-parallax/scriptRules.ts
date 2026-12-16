import type { PackScriptRules } from '../types';

export const PAINTED_2D_PARALLAX_SCRIPT_RULES: PackScriptRules = {
  minShots: 3,
  maxShots: 36,
  minWordsPerMin: 85,
  maxWordsPerMin: 205,
  sweetWordsPerMin: [115, 155],
  maxWordsPerLine: 26,
  maxCharsPerCaptionLine: 38,
  maxConsecutiveSameShotSize: 3,
  requireIntroOpening: true,
  requireSubscribeOutro: true,
  requireVisualContract: true,
  forbidBouncyOnDramatic: true,
};
