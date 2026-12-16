import type { QuickFixField, QuickFixProposal } from './types';

function normalizeToken(raw: string): string {
  return raw
    .trim()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/gi, 'd')
    .toLowerCase()
    .replace(/[_\s]+/g, '-')
    .replace(/[^a-z0-9-]/g, '')
    .replace(/-+/g, '-')
    .replace(/^-+|-+$/g, '');
}

const FIELD_ALIASES: Record<QuickFixField, Record<string, string>> = {
  scene: {
    'phong-khach': 'living-room',
    'van-phong': 'office',
    'duong-pho': 'street',
    'ngan-hang': 'bank',
    'chung-cu': 'apartment',
    'quan-ca-phe': 'cafe',
    'ca-phe': 'cafe',
    'phong-ngu': 'bedroom',
    'cho': 'market',
    'bang-giai-thich': 'studio-board',
    'bang': 'studio-board',
    'bo-ho': 'lake-shore',
    'bai-bien': 'beach-coast',
    'rung-thong': 'forest-camp',
    'lop-hoc': 'classroom',
    'benh-vien': 'hospital-clinic',
    'phong-thi-nghiem': 'science-lab',
    'tram-vu-tru': 'space-station',
    'thu-vien': 'ancient-library',
    'cung-dien': 'palace-hall',
    'xuong-phat-minh': 'inventor-workshop',
    'workshop': 'inventor-workshop',
    'library': 'ancient-library',
    'lab': 'science-lab',
    'lake': 'lake-shore',
    'beach': 'beach-coast',
    'forest': 'forest-camp',
    'board': 'studio-board',
  },
  prop: {
    'heo-dat': 'piggy-bank',
    'ngoi-nha': 'house-model',
    'ly-ca-phe': 'coffee-cup',
    'ca-phe': 'coffee-cup',
    'may-tinh': 'laptop',
    'vi-tien': 'wallet',
    'the-ngan-hang': 'bank-card',
    'thoi-vang': 'gold-bar',
    'xe-may': 'motorbike',
    'dien-thoai': 'smartphone',
    'phone': 'smartphone',
    'bong-den': 'lightbulb',
    'bulb': 'lightbulb',
    'dong-xu': 'coin-stack',
    'coins': 'coin-stack',
    'banh-rang': 'gear',
    'dong-ho': 'clock',
    'sach': 'open-book',
    'book': 'open-book',
    'kinh-lup': 'magnifying-glass',
    'den-long': 'lantern',
    'vien-da': 'skipping-stone',
    'stone': 'skipping-stone',
    'can-cau': 'fishing-rod',
    'trai-dat': 'earth',
    'mat-troi': 'sun',
    'mat-trang': 'moon',
    'ten-lua': 'rocket',
    'meo': 'cat',
    'cho': 'dog',
    'chim': 'bird',
    'ca': 'fish',
    'o-to': 'car',
    'may-bay': 'airplane',
    'xe-dap': 'bicycle',
    'nam-cham': 'magnet',
    'pin': 'battery',
  },
  pose: {
    'dung': 'idle',
    'stand': 'idle',
    'noi': 'talk',
    'speak': 'talk',
    'speaking': 'talk',
    'chi-tay': 'point',
    'pointing': 'point',
    'nhun-vai': 'shrug',
    'di-bo': 'walk-1',
    'walk': 'walk-1',
    'ngoi': 'sit',
    'sitting': 'sit',
    'suy-nghi': 'think',
    'thinking': 'think',
    'cam': 'hold',
    'holding': 'hold',
    'nem': 'throw',
    'vay-tay': 'wave',
    'chao': 'wave',
    'an-mung': 'cheer',
    'celebrate': 'cheer',
  },
  mood: {
    'binh-thuong': 'neutral',
    'calm': 'neutral',
    'vui': 'happy',
    'cuoi': 'happy',
    'excited': 'happy',
    'buon': 'sad',
    'lo-lang': 'worried',
    'scared': 'worried',
    'anxious': 'worried',
    'ngac-nhien': 'surprised',
    'shocked': 'surprised',
    'tuc-gian': 'angry',
    'gian': 'angry',
    'mad': 'angry',
    'suy-tu': 'thinking',
    'curious': 'thinking',
  },
  fx: {
    'mua': 'rain',
    'tuyet': 'snow',
    'la-bay': 'leaves',
    'nang': 'sunbeams',
    'phao-hoa': 'fireworks',
    'dem': 'night-vignette',
    'vignette': 'night-vignette',
    'clear': 'none',
  },
  transition: {
    'cat': 'cut',
    'mo': 'fade',
    'crossfade': 'fade',
    'truot': 'slide',
    'quet': 'wipe',
    'xe-giay': 'paper-wipe',
    'chop': 'color-flash',
    'flash': 'color-flash',
    'lia-nhanh': 'whip-pan',
  },
  cam: {
    'tinh': 'static',
    'still': 'static',
    'zoom': 'zoom-in',
    'push': 'push-in',
    'pull': 'pull-out',
    'pan': 'pan-right',
    'rung': 'shake',
    'troi': 'drift',
  },
  pack: {
    'sticker': 'sticker-diorama-25d',
    'diorama': 'sticker-diorama-25d',
    'classic': 'classic-2d-cartoon',
    '2d': 'classic-2d-cartoon',
    'painted': 'painted-2d-parallax',
    'parallax': 'painted-2d-parallax',
    'papercut': 'papercut-25d',
    'paper-cut': 'papercut-25d',
    'riso': 'riso-editorial',
    'editorial': 'riso-editorial',
    'noir': 'ink-crosshatch',
    'ink': 'ink-crosshatch',
    'crosshatch': 'ink-crosshatch',
    'diagram': 'motion-diagram',
    'manim': 'motion-diagram',
  },
  speaker: {},
};

export function levenshteinDistance(a: string, b: string): number {
  if (a === b) return 0;
  if (a.length === 0) return b.length;
  if (b.length === 0) return a.length;

  const prev = new Array<number>(b.length + 1);
  const curr = new Array<number>(b.length + 1);
  for (let j = 0; j <= b.length; j += 1) prev[j] = j;

  for (let i = 1; i <= a.length; i += 1) {
    curr[0] = i;
    const ca = a.charCodeAt(i - 1);
    for (let j = 1; j <= b.length; j += 1) {
      const cost = ca === b.charCodeAt(j - 1) ? 0 : 1;
      curr[j] = Math.min(prev[j]! + 1, curr[j - 1]! + 1, prev[j - 1]! + cost);
    }
    for (let j = 0; j <= b.length; j += 1) prev[j] = curr[j]!;
  }
  return prev[b.length]!;
}

/**
 * Finds the best deterministic suggestion (alias table first, then Levenshtein edit distance)
 * against the active pack's allowed values. NEVER mutates input — only proposes a `QuickFixProposal`.
 */
export function proposeFuzzyQuickFix(params: {
  field: QuickFixField;
  original: string;
  allowedValues: readonly string[];
  shotId?: string;
  lineNumber?: number;
}): QuickFixProposal | null {
  const { field, original, allowedValues, shotId, lineNumber } = params;
  if (allowedValues.length === 0) return null;

  const norm = normalizeToken(original);
  if (!norm) return null;

  const allowedSet = new Set(allowedValues);
  const idPrefix = `fix:${shotId ?? 'global'}:${field}:${norm}`;

  // 1. Exact normalized match (e.g. casing/whitespace mismatch)
  if (allowedSet.has(norm) && norm !== original) {
    return {
      id: `${idPrefix}->${norm}`,
      shotId,
      lineNumber,
      field,
      original,
      suggested: norm,
      reason: `Chuẩn hóa định dạng "${original}" → "${norm}"`,
      confidence: 0.99,
    };
  }

  // 2. Deterministic alias match (Vietnamese/English synonyms)
  const aliasTarget = FIELD_ALIASES[field]?.[norm];
  if (aliasTarget && allowedSet.has(aliasTarget)) {
    return {
      id: `${idPrefix}->${aliasTarget}`,
      shotId,
      lineNumber,
      field,
      original,
      suggested: aliasTarget,
      reason: `Ánh xạ bí danh "${original}" → "${aliasTarget}"`,
      confidence: 0.95,
    };
  }

  // 3. Levenshtein distance match against allowed values
  let bestCandidate: string | null = null;
  let bestDist = Infinity;
  for (const candidate of allowedValues) {
    const dist = levenshteinDistance(norm, candidate);
    if (dist < bestDist) {
      bestDist = dist;
      bestCandidate = candidate;
    }
  }

  if (!bestCandidate) return null;
  const maxLen = Math.max(norm.length, bestCandidate.length);
  const maxAllowedDist = maxLen <= 4 ? 1 : maxLen <= 8 ? 2 : Math.min(4, Math.floor(maxLen * 0.4));
  if (bestDist > maxAllowedDist) return null;

  const confidence = Number(Math.max(0.55, 1 - bestDist / Math.max(1, maxLen)).toFixed(2));
  return {
    id: `${idPrefix}->${bestCandidate}`,
    shotId,
    lineNumber,
    field,
    original,
    suggested: bestCandidate,
    reason: `Gợi ý sửa chính tả gần nhất (khoảng cách ${bestDist}): "${original}" → "${bestCandidate}"`,
    confidence,
  };
}
