import type { PackScriptRules } from '../types';

export const STICKER_DIORAMA_25D_SCRIPT_RULES: PackScriptRules = {
  minShots: 4,
  maxShots: 36,
  minWordsPerMin: 85,
  maxWordsPerMin: 220,
  sweetWordsPerMin: [130, 175],
  maxWordsPerLine: 22,
  maxCharsPerCaptionLine: 34,
  maxConsecutiveSameShotSize: 2,
  requireIntroOpening: true,
  requireSubscribeOutro: true,
  requireVisualContract: true,
  forbidBouncyOnDramatic: true,
  snappyCloseUps: true,
};
