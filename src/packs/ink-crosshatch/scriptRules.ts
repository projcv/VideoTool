import type { PackScriptRules } from '../types';

export const INK_CROSSHATCH_SCRIPT_RULES: PackScriptRules = {
  minShots: 3,
  maxShots: 36,
  minWordsPerMin: 85,
  maxWordsPerMin: 205,
  sweetWordsPerMin: [115, 155],
  maxWordsPerLine: 24,
  maxCharsPerCaptionLine: 36,
  maxConsecutiveSameShotSize: 3,
  requireIntroOpening: true,
  requireSubscribeOutro: true,
  requireVisualContract: true,
  forbidBouncyOnDramatic: true,
};
