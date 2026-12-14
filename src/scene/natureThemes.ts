import type { CustomBackground } from '../shared/schemas';

export type NatureEnvironmentKind = 'ocean' | 'meadow-wind' | 'forest' | 'default';

export interface NatureThemeDetection {
  kind: NatureEnvironmentKind;
  hasStrongWind: boolean;
  isCoastal: boolean;
}

function stripVietnamese(input: string): string {
  return input
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .toLowerCase();
}

function parseRgb(hex: string | undefined): { r: number; g: number; b: number } | null {
  if (!hex) return null;
  const clean = hex.replace('#', '').trim();
  if (clean.length !== 6) return null;
  const n = Number.parseInt(clean, 16);
  if (Number.isNaN(n)) return null;
  return { r: (n >> 16) & 0xff, g: (n >> 8) & 0xff, b: n & 0xff };
}

function isOceanBlueColor(hex: string | undefined): boolean {
  const rgb = parseRgb(hex);
  if (!rgb) return false;
  return rgb.b >= 115 && rgb.b - rgb.r >= 32;
}

function isWarmSandColor(hex: string | undefined): boolean {
  const rgb = parseRgb(hex);
  if (!rgb) return false;
  return rgb.r >= 185 && rgb.g >= 150 && rgb.b <= 155 && rgb.r - rgb.b >= 42;
}

const OCEAN_RE =
  /\b(bien|bo[\s_-]?bien|bai[\s_-]?bien|dai[\s_-]?duong|song[\s_-]?bien|hai[\s_-]?au|vinh|dao|hai[\s_-]?cang|ocean|beach|sea|coast|coastal|shore|shoreline|island|wave|waves|surf|tropical|seaside|harbor)\b/i;

const WIND_RE =
  /\b(gio|gio[\s_-]?bien|gio[\s_-]?mua|con[\s_-]?gio|bao|luong[\s_-]?gio|wind|windy|breeze|gust|storm|gale|airflow|thao[\s_-]?nguyen|canh[\s_-]?dong|dong[\s_-]?co|meadow|prairie)\b/i;

const FOREST_RE =
  /\b(rung|cay|cong[\s_-]?vien|vuon|nui|doi|thien[\s_-]?nhien|forest|woods|tree|trees|park|garden|hill|hills|mountain|jungle|nature)\b/i;

/**
 * Nhận diện ngữ nghĩa thiên nhiên (biển/đại dương, đồng cỏ lộng gió, rừng cây/đồi núi)
 * từ mã bối cảnh, phụ đề hoặc bảng màu customBackground để dựng hình 2D/2.5D/3D trực quan, sống động.
 */
export function detectNatureTheme(
  backgroundId: string,
  customBg?: CustomBackground,
): NatureThemeDetection {
  const rawCombined = [backgroundId, customBg?.id ?? '', customBg?.subtitle ?? ''].join(' ');
  const text = stripVietnamese(rawCombined);

  const isOceanKeyword = OCEAN_RE.test(text);
  const isWindKeyword = WIND_RE.test(text);
  const isForestKeyword = FOREST_RE.test(text);

  const isOutdoorStyle = customBg?.style === 'nature' || customBg?.style === 'outdoor';
  const colorHintsOcean =
    isOutdoorStyle &&
    (isOceanBlueColor(customBg?.floor) ||
      (isWarmSandColor(customBg?.floor) && (isOceanBlueColor(customBg?.accent) || isOceanBlueColor(customBg?.skyBottom))));

  if (isOceanKeyword || colorHintsOcean) {
    return {
      kind: 'ocean',
      hasStrongWind: true,
      isCoastal: true,
    };
  }

  if (backgroundId === 'canh-dong-lua' || isWindKeyword) {
    return {
      kind: 'meadow-wind',
      hasStrongWind: true,
      isCoastal: false,
    };
  }

  if (customBg?.style === 'nature' || isForestKeyword) {
    return {
      kind: 'forest',
      hasStrongWind: true,
      isCoastal: false,
    };
  }

  return {
    kind: 'default',
    hasStrongWind: false,
    isCoastal: false,
  };
}
