import type { PackScriptRules } from '../types';

export const PAPERCUT_25D_SCRIPT_RULES: PackScriptRules = {
  minShots: 3,
  maxShots: 36,
  minWordsPerMin: 85,
  maxWordsPerMin: 210,
  sweetWordsPerMin: [120, 160],
  maxWordsPerLine: 24,
  maxCharsPerCaptionLine: 36,
  maxConsecutiveSameShotSize: 3,
  requireIntroOpening: true,
  requireSubscribeOutro: true,
  requireVisualContract: true,
  forbidBouncyOnDramatic: true,
};
