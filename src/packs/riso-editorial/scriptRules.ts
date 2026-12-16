import type { PackScriptRules } from '../types';

export const RISO_EDITORIAL_SCRIPT_RULES: PackScriptRules = {
  minShots: 3,
  maxShots: 36,
  minWordsPerMin: 85,
  maxWordsPerMin: 220,
  sweetWordsPerMin: [125, 170],
  maxWordsPerLine: 22,
  maxCharsPerCaptionLine: 32,
  maxConsecutiveSameShotSize: 2,
  requireIntroOpening: true,
  requireSubscribeOutro: true,
  requireVisualContract: true,
  forbidBouncyOnDramatic: true,
  snappyCloseUps: true,
};
