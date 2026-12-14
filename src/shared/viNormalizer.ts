// Chuẩn hóa văn bản tiếng Việt trước khi gửi tới VieNeu-TTS hoặc Gemini TTS
// Mục tiêu: tránh TTS đọc từng chữ số rời rạc hoặc bỏ qua đơn vị tiền tệ/viết tắt

const DIGITS = ['không', 'một', 'hai', 'ba', 'bốn', 'năm', 'sáu', 'bảy', 'tám', 'chín'];

function readThreeDigits(num: number, fullHundred: boolean): string {
  const hundred = Math.floor(num / 100);
  const ten = Math.floor((num % 100) / 10);
  const unit = num % 10;
  const parts: string[] = [];

  if (hundred > 0 || fullHundred) {
    parts.push(`${DIGITS[hundred]} trăm`);
    if (ten === 0 && unit > 0) {
      parts.push('linh');
    }
  }

  if (ten > 1) {
    parts.push(`${DIGITS[ten]} mươi`);
    if (unit === 1) {
      parts.push('mốt');
    } else if (unit === 4) {
      parts.push('tư');
    } else if (unit === 5) {
      parts.push('lăm');
    } else if (unit > 0) {
      parts.push(DIGITS[unit]);
    }
  } else if (ten === 1) {
    parts.push('mười');
    if (unit === 5) {
      parts.push('lăm');
    } else if (unit > 0) {
      parts.push(DIGITS[unit]);
    }
  } else if (unit > 0) {
    parts.push(DIGITS[unit]);
  }

  return parts.join(' ').trim();
}

/** Đọc số nguyên không âm sang tiếng Việt tự nhiên */
export function numberToVietnamese(value: number): string {
  if (!Number.isFinite(value)) return '';
  if (value < 0) return `âm ${numberToVietnamese(Math.abs(value))}`;
  const n = Math.floor(value);
  if (n === 0) return 'không';

  const units = ['', 'nghìn', 'triệu', 'tỷ', 'nghìn tỷ'];
  const groups: number[] = [];
  let remaining = n;
  while (remaining > 0) {
    groups.push(remaining % 1000);
    remaining = Math.floor(remaining / 1000);
  }

  const parts: string[] = [];
  for (let i = groups.length - 1; i >= 0; i -= 1) {
    const group = groups[i] ?? 0;
    if (group === 0) continue;
    const isHighest = i === groups.length - 1;
    const text = readThreeDigits(group, !isHighest);
    const suffix = units[i] ?? '';
    parts.push(suffix ? `${text} ${suffix}` : text);
  }
  return parts.join(' ').replace(/\s+/g, ' ').trim();
}

function readDecimalString(raw: string): string {
  const cleaned = raw.replace(/\./g, '').replace(',', '.');
  if (!cleaned.includes('.')) {
    return numberToVietnamese(Number(cleaned));
  }
  const [intPart = '0', decPart = '0'] = cleaned.split('.');
  const intText = numberToVietnamese(Number(intPart));
  if (decPart === '5') {
    return `${intText} phẩy năm`;
  }
  const decText = decPart
    .split('')
    .map((ch) => DIGITS[Number(ch)] ?? ch)
    .join(' ');
  return `${intText} phẩy ${decText}`;
}

const ABBREVIATIONS: Array<[RegExp, string]> = [
  [/\bTP\.?\s*HCM\b/gi, 'Thành phố Hồ Chí Minh'],
  [/\bTPHCM\b/gi, 'Thành phố Hồ Chí Minh'],
  [/\bVNĐ\b/gi, 'việt nam đồng'],
  [/\bVND\b/gi, 'việt nam đồng'],
  [/\bUSD\b/gi, 'đô la Mỹ'],
  [/\bBHXH\b/gi, 'bảo hiểm xã hội'],
  [/\bBĐS\b/gi, 'bất động sản'],
  [/\bKPI\b/gi, 'kây pi ai'],
  [/\bCEO\b/gi, 'giám đốc điều hành'],
  [/\bATM\b/gi, 'cây rút tiền'],
];

function escapeRegExp(raw: string): string {
  return raw.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/**
 * Áp dụng bản đồ phát âm riêng cho chuỗi đưa vào TTS (ví dụ: Boong -> Bong).
 * Quy tắc Mục 9 (cartoon-studio-production): CHỈ áp dụng cho văn bản gửi TTS,
 * tuyệt đối không sửa chính tả gốc ở phụ đề, bóng thoại hay tiêu đề.
 */
export function applyPronunciationMap(
  input: string,
  pronunciationMap?: Record<string, string>,
): string {
  if (!pronunciationMap) return input;
  const entries = Object.entries(pronunciationMap)
    .map(([src, dst]) => [src.trim(), dst.trim()] as const)
    .filter(([src, dst]) => src.length > 0 && dst.length > 0)
    .sort((a, b) => b[0].length - a[0].length);
  if (entries.length === 0) return input;

  let text = input;
  for (const [src, dst] of entries) {
    const escaped = escapeRegExp(src);
    const re = new RegExp(`(^|[^\\p{L}\\p{N}_])(${escaped})(?=$|[^\\p{L}\\p{N}_])`, 'giu');
    text = text.replace(re, (_match, prefix: string) => `${prefix}${dst}`);
  }
  return text;
}

/** Chuẩn hóa toàn diện câu thoại tiếng Việt trước khi tổng hợp giọng nói */
export function normalizeVietnameseForTts(
  input: string,
  pronunciationMap?: Record<string, string>,
): string {
  let text = input.trim().replace(/\s+/g, ' ');
  if (!text) return '';

  // 0. Bản đồ phát âm riêng cho TTS (giữ nguyên chính tả gốc trên phụ đề)
  text = applyPronunciationMap(text, pronunciationMap);

  // 1. Ngày tháng dạng dd/mm/yyyy hoặc dd/mm
  text = text.replace(/\b(\d{1,2})\/(\d{1,2})\/(\d{4})\b/g, (_m, d, mo, y) => {
    return `ngày ${numberToVietnamese(Number(d))} tháng ${numberToVietnamese(Number(mo))} năm ${numberToVietnamese(Number(y))}`;
  });
  text = text.replace(/\b(\d{1,2})\/(\d{1,2})\b/g, (_m, d, mo) => {
    return `ngày ${numberToVietnamese(Number(d))} tháng ${numberToVietnamese(Number(mo))}`;
  });

  // 2. Viết tắt tiền tệ phổ biến: 10tr, 500k, 2,5 tỷ, 500.000đ
  text = text.replace(/\b(\d+(?:[.,]\d+)?)\s*(tỷ|tỉ)\b/gi, (_m, num) => `${readDecimalString(num)} tỷ`);
  text = text.replace(/\b(\d+(?:[.,]\d+)?)\s*(tr|triệu)\b/gi, (_m, num) => `${readDecimalString(num)} triệu`);
  text = text.replace(/\b(\d+(?:[.,]\d+)?)\s*k\b/gi, (_m, num) => `${readDecimalString(num)} nghìn`);
  text = text.replace(/\b(\d{1,3}(?:\.\d{3})+|\d+)\s*(đ|đồng)\b/gi, (_m, num) => {
    const plain = String(num).replace(/\./g, '');
    return `${numberToVietnamese(Number(plain))} đồng`;
  });

  // 3. Phần trăm: 15%, 7,5%
  text = text.replace(/\b(\d+(?:[.,]\d+)?)\s*%/g, (_m, num) => `${readDecimalString(num)} phần trăm`);

  // 4. Đơn vị thông dụng: m2, km, kg, h
  text = text.replace(/\b(\d+(?:[.,]\d+)?)\s*m2\b/gi, (_m, num) => `${readDecimalString(num)} mét vuông`);
  text = text.replace(/\b(\d+(?:[.,]\d+)?)\s*km\b/gi, (_m, num) => `${readDecimalString(num)} ki lô mét`);
  text = text.replace(/\b(\d+(?:[.,]\d+)?)\s*kg\b/gi, (_m, num) => `${readDecimalString(num)} ki lô gam`);
  text = text.replace(/\b(\d{1,2})\s*h(\d{2})?\b/gi, (_m, h, min) => {
    const base = `${numberToVietnamese(Number(h))} giờ`;
    return min && Number(min) > 0 ? `${base} ${numberToVietnamese(Number(min))} phút` : base;
  });

  // 5. Viết tắt thông dụng
  for (const [pattern, replacement] of ABBREVIATIONS) {
    text = text.replace(pattern, replacement);
  }

  // 6. Số phân cách hàng nghìn (500.000) hoặc số nguyên/thập phân còn lại
  text = text.replace(/\b\d{1,3}(?:\.\d{3})+\b/g, (m) => {
    return numberToVietnamese(Number(m.replace(/\./g, '')));
  });
  text = text.replace(/\b\d+,\d+\b/g, (m) => readDecimalString(m));
  text = text.replace(/\b\d+\b/g, (m) => numberToVietnamese(Number(m)));

  return text.replace(/\s+/g, ' ').trim();
}
