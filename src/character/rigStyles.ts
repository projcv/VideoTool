import { Container, Graphics, type Filter } from 'pixi.js';
import type {
  Accessory,
  AgeGroup,
  BottomStyle,
  Character,
  Emotion,
  FacialHair,
  FootwearStyle,
  MouthShape,
  TopStyle,
} from '../shared/schemas';
import type { CharacterRigView } from './rig';
import { createStickerOutlineFilter } from './stickerFilter';

const INK_DARK = 0x111827;
const CHIBI_INK = 0x2b1d35;

function hexToNum(hex: string): number {
  return parseInt(hex.replace('#', ''), 16);
}

function darkenHexNum(color: number, factor = 0.78): number {
  const r = Math.max(0, Math.min(255, Math.round(((color >> 16) & 0xff) * factor)));
  const g = Math.max(0, Math.min(255, Math.round(((color >> 8) & 0xff) * factor)));
  const b = Math.max(0, Math.min(255, Math.round((color & 0xff) * factor)));
  return (r << 16) | (g << 8) | b;
}

function getAgeScaleMultipliers(ageGroup: AgeGroup): { height: number; head: number; shoulder: number } {
  switch (ageGroup) {
    case 'kid':
      return { height: 0.78, head: 1.14, shoulder: 0.88 };
    case 'young':
      return { height: 0.96, head: 1.03, shoulder: 0.96 };
    case 'middle-aged':
      return { height: 1.02, head: 0.98, shoulder: 1.05 };
    case 'senior':
      return { height: 0.93, head: 1.0, shoulder: 0.95 };
    case 'adult':
    default:
      return { height: 1.0, head: 1.0, shoulder: 1.0 };
  }
}

/**
 * Vẽ 4 kiểu trang phục lịch sử / khoa học mở rộng cho rig Classic (đồng bộ với rigStyles).
 * Trả về true nếu đã vẽ một trong 4 kiểu mới.
 */
export function drawExtraClassicTop(params: {
  torsoG: Graphics;
  backFlapContainer: Container;
  topStyle: TopStyle;
  shoulderW: number;
  shirt: number;
  skin: number;
  accent: number;
  outline: number;
  strokeW: number;
}): boolean {
  const { torsoG, backFlapContainer, topStyle, shoulderW, shirt, skin, accent, outline, strokeW } = params;

  if (topStyle === 'royal-guard') {
    torsoG
      .roundRect(-shoulderW, -162, shoulderW * 2, 174, 24)
      .fill({ color: shirt })
      .stroke({ width: strokeW, color: outline });
    // Cổ đứng viền vàng hoàng gia
    torsoG
      .roundRect(-24, -172, 48, 22, 8)
      .fill({ color: darkenHexNum(shirt, 0.82) })
      .stroke({ width: 4, color: outline });
    torsoG.moveTo(-20, -160).lineTo(20, -160).stroke({ width: 3.5, color: 0xfacc15 });
    // Đai chéo chữ X màu trắng đặc trưng Lính gác Hoàng gia
    torsoG
      .poly([-shoulderW + 10, -156, -shoulderW + 28, -156, shoulderW - 10, 6, shoulderW - 28, 6])
      .fill({ color: 0xf8fafc })
      .stroke({ width: 3.5, color: outline });
    torsoG
      .poly([shoulderW - 10, -156, shoulderW - 28, -156, -shoulderW + 10, 6, -shoulderW + 28, 6])
      .fill({ color: 0xf8fafc })
      .stroke({ width: 3.5, color: outline });
    // Thắt lưng đen & khóa đồng vàng chính giữa chữ X
    torsoG.roundRect(-shoulderW + 2, -20, shoulderW * 2 - 4, 18, 4).fill({ color: 0x111827 }).stroke({ width: 3, color: outline });
    torsoG.roundRect(-12, -24, 24, 24, 5).fill({ color: 0xfacc15 }).stroke({ width: 3.5, color: outline });
    torsoG.circle(0, -76, 11).fill({ color: 0xfacc15 }).stroke({ width: 3, color: outline });
    return true;
  }

  if (topStyle === 'inventor-vest') {
    // Áo khoác nhà phát minh + áo ghi-lê tối màu bên trong + khăn cổ tam giác đỏ
    torsoG
      .roundRect(-shoulderW - 2, -162, (shoulderW + 2) * 2, 174, 24)
      .fill({ color: shirt })
      .stroke({ width: strokeW, color: outline });
    // Ghi-lê nâu/tối ở giữa ngực
    torsoG
      .poly([-28, -160, 28, -160, 32, 10, -32, 10])
      .fill({ color: darkenHexNum(shirt, 0.56) })
      .stroke({ width: 3.5, color: outline });
    // Cúc đồng ghi-lê
    for (let by = -110; by <= -26; by += 26) {
      torsoG.circle(0, by, 3.8).fill({ color: 0xfacc15 }).stroke({ width: 2, color: outline });
    }
    // Khăn choàng tam giác nhà phát minh màu accent (đỏ/cam nổi bật)
    torsoG
      .poly([-34, -160, 34, -160, 0, -116])
      .fill({ color: accent })
      .stroke({ width: 4, color: outline, join: 'round' });
    torsoG.circle(0, -148, 7).fill({ color: darkenHexNum(accent, 0.8) }).stroke({ width: 2.5, color: outline });
    return true;
  }

  if (topStyle === 'lab-coat') {
    // Áo blouse trắng khoa học / bác sĩ
    torsoG
      .roundRect(-shoulderW - 3, -162, (shoulderW + 3) * 2, 178, 24)
      .fill({ color: 0xf8fafc })
      .stroke({ width: strokeW, color: outline });
    // Áo cổ chữ V bên trong màu shirt
    torsoG
      .poly([-22, -162, 22, -162, 0, -104])
      .fill({ color: shirt })
      .stroke({ width: 3.5, color: outline });
    torsoG
      .moveTo(-14, -162)
      .quadraticCurveTo(0, -146, 14, -162)
      .closePath()
      .fill({ color: skin })
      .stroke({ width: 3, color: outline });
    // Ve áo blouse
    torsoG.poly([-36, -162, -20, -162, -4, -108, -32, -124]).fill({ color: 0xe2e8f0 }).stroke({ width: 3.5, color: outline });
    torsoG.poly([36, -162, 20, -162, 4, -108, 32, -124]).fill({ color: 0xe2e8f0 }).stroke({ width: 3.5, color: outline });
    // Đường khuy & túi ngực kèm bút
    torsoG.moveTo(0, -106).lineTo(0, 14).stroke({ width: 3, color: outline, alpha: 0.6 });
    torsoG.roundRect(14, -92, 26, 28, 5).fill({ color: 0xf1f5f9 }).stroke({ width: 3, color: outline });
    torsoG.rect(20, -102, 5, 14).fill({ color: accent });
    torsoG.rect(29, -100, 4, 12).fill({ color: 0x0284c7 });
    return true;
  }

  if (topStyle === 'royal-cape') {
    // Áo choàng dài phía sau lưng
    const capeBack = new Graphics();
    capeBack
      .poly([-shoulderW - 10, -156, shoulderW + 10, -156, shoulderW + 34, 118, -shoulderW - 34, 118])
      .fill({ color: accent })
      .stroke({ width: strokeW, color: outline, join: 'round' });
    capeBack
      .moveTo(-shoulderW - 26, 104)
      .lineTo(shoulderW + 26, 104)
      .stroke({ width: 7, color: 0xfacc15 });
    backFlapContainer.addChild(capeBack);

    // Áo quý tộc bên trong + dây xích vàng & khuy áo choàng
    torsoG
      .roundRect(-shoulderW, -162, shoulderW * 2, 172, 26)
      .fill({ color: shirt })
      .stroke({ width: strokeW, color: outline });
    torsoG
      .moveTo(-34, -148)
      .quadraticCurveTo(0, -122, 34, -148)
      .stroke({ width: 5, color: 0xfacc15, cap: 'round' });
    torsoG.circle(-36, -150, 9).fill({ color: 0xfacc15 }).stroke({ width: 3, color: outline });
    torsoG.circle(36, -150, 9).fill({ color: 0xfacc15 }).stroke({ width: 3, color: outline });
    torsoG.roundRect(-shoulderW + 4, -22, shoulderW * 2 - 8, 16, 4).fill({ color: 0xfacc15 }).stroke({ width: 3, color: outline });
    return true;
  }

  return false;
}

/**
 * Vẽ 5 phụ kiện đầu lịch sử / khoa học mới (dùng chung cho cả 4 rigStyle với tọa độ thích ứng theo bán kính đầu).
 */
export function drawExtraHeadAccessory(params: {
  headPivot: Container;
  accessory: Accessory;
  headRadius: number;
  headCenterY: number;
  eyeY: number;
  accent: number;
  hair: number;
  outline: number;
  strokeW: number;
}): boolean {
  const { headPivot, accessory, headRadius, headCenterY, eyeY, accent, hair, outline, strokeW } = params;
  const topY = headCenterY - headRadius;

  if (accessory === 'bearskin-hat') {
    // Mũ lông gấu cao màu đen chuẩn Lính gác Hoàng gia Anh (giống video tham chiếu)
    const hatG = new Graphics();
    const hw = headRadius * 1.06;
    const hatH = headRadius * 1.48;
    const brimY = headCenterY - headRadius * 0.56;
    hatG
      .moveTo(-hw, brimY)
      .bezierCurveTo(-hw * 1.08, brimY - hatH * 0.52, -hw * 0.84, brimY - hatH * 1.06, 0, brimY - hatH)
      .bezierCurveTo(hw * 0.84, brimY - hatH * 1.06, hw * 1.08, brimY - hatH * 0.52, hw, brimY)
      .quadraticCurveTo(0, brimY + 12, -hw, brimY)
      .closePath()
      .fill({ color: 0x14131c })
      .stroke({ width: Math.max(4, strokeW), color: outline, join: 'round' });
    // Vệt ánh tím/xám nhẹ tạo độ xù lông
    for (let i = -3; i <= 3; i += 1) {
      const fx = i * (hw * 0.24);
      const fy = brimY - hatH * (0.38 + (3 - Math.abs(i)) * 0.08);
      hatG.moveTo(fx - 6, fy).quadraticCurveTo(fx, fy - 12, fx + 8, fy - 4).stroke({ width: 2.4, color: 0x475569, alpha: 0.45, cap: 'round' });
    }
    // Quai da vàng mảnh vòng dưới cằm/mũ
    hatG
      .moveTo(-hw * 0.92, brimY + 2)
      .quadraticCurveTo(0, brimY + 10, hw * 0.92, brimY + 2)
      .stroke({ width: 4, color: 0xfacc15, alpha: 0.85 });
    headPivot.addChild(hatG);
    return true;
  }

  if (accessory === 'crown') {
    const crownG = new Graphics();
    const cw = headRadius * 0.72;
    const baseY = topY + 14;
    crownG
      .poly([
        -cw, baseY,
        -cw * 1.08, baseY - 52,
        -cw * 0.44, baseY - 22,
        0, baseY - 64,
        cw * 0.44, baseY - 22,
        cw * 1.08, baseY - 52,
        cw, baseY,
      ])
      .fill({ color: 0xfacc15 })
      .stroke({ width: Math.max(4, strokeW), color: outline, join: 'round' });
    crownG.roundRect(-cw, baseY - 12, cw * 2, 16, 6).fill({ color: 0xeab308 }).stroke({ width: 3.5, color: outline });
    crownG.circle(0, baseY - 4, 6).fill({ color: 0xef4444 }).stroke({ width: 2, color: outline });
    crownG.circle(-cw * 0.55, baseY - 4, 4.5).fill({ color: 0x38bdf8 });
    crownG.circle(cw * 0.55, baseY - 4, 4.5).fill({ color: 0x38bdf8 });
    headPivot.addChild(crownG);
    return true;
  }

  if (accessory === 'top-hat') {
    // Mũ chóp cao cổ điển thế kỷ 19 (thời Faraday / Edison)
    const hatG = new Graphics();
    const brimY = topY + 16;
    const crownW = headRadius * 0.74;
    hatG
      .poly([-crownW * 0.92, brimY, -crownW * 1.04, brimY - 82, crownW * 1.04, brimY - 82, crownW * 0.92, brimY])
      .fill({ color: 0x1e293b })
      .stroke({ width: Math.max(4, strokeW), color: outline, join: 'round' });
    hatG
      .rect(-crownW * 0.94, brimY - 20, crownW * 1.88, 16)
      .fill({ color: accent })
      .stroke({ width: 3, color: outline });
    hatG
      .roundRect(-headRadius * 1.08, brimY - 6, headRadius * 2.16, 16, 8)
      .fill({ color: 0x1e293b })
      .stroke({ width: Math.max(4, strokeW), color: outline });
    headPivot.addChild(hatG);
    return true;
  }

  if (accessory === 'goggles') {
    // Kính bảo hộ đồng thau nhà phát minh đeo ngay trán/mắt
    const gG = new Graphics();
    const gy = topY + 26;
    gG
      .roundRect(-headRadius * 0.98, gy - 8, headRadius * 1.96, 16, 6)
      .fill({ color: 0x78350f })
      .stroke({ width: 3.5, color: outline });
    for (const side of [-1, 1]) {
      gG.circle(side * 24, gy, 18).fill({ color: 0xd97706 }).stroke({ width: 4, color: outline });
      gG.circle(side * 24, gy, 12).fill({ color: 0x38bdf8, alpha: 0.85 }).stroke({ width: 2.5, color: outline });
      gG.circle(side * 24 - 4, gy - 4, 3.5).fill({ color: 0xffffff, alpha: 0.9 });
    }
    gG.moveTo(-6, gy).lineTo(6, gy).stroke({ width: 4.5, color: outline });
    headPivot.addChild(gG);
    return true;
  }

  if (accessory === 'spark-hair') {
    // Tóc dựng giật điện + 3 tia sét vàng xanh xung quanh đầu (cực hợp cảnh phát minh điện / hài hước)
    const spG = new Graphics();
    const baseY = topY + 18;
    spG
      .poly([
        -headRadius * 0.85, baseY + 10,
        -headRadius * 1.15, baseY - 36,
        -headRadius * 0.55, baseY - 18,
        -headRadius * 0.48, baseY - 72,
        -headRadius * 0.1, baseY - 28,
        headRadius * 0.14, baseY - 82,
        headRadius * 0.42, baseY - 26,
        headRadius * 0.88, baseY - 64,
        headRadius * 0.68, baseY - 12,
        headRadius * 1.12, baseY - 24,
        headRadius * 0.82, baseY + 12,
      ])
      .fill({ color: hair })
      .stroke({ width: Math.max(4, strokeW), color: outline, join: 'round' });
    // Tia sét mini quanh đầu
    const bolts: Array<[number, number, number]> = [
      [-headRadius * 1.12, eyeY - 26, -0.35],
      [headRadius * 1.12, eyeY - 30, 0.35],
      [0, topY - 62, 0],
    ];
    for (const [bx, by] of bolts) {
      spG
        .poly([bx - 8, by - 14, bx + 4, by - 4, bx - 3, by - 2, bx + 10, by + 12, bx - 4, by + 2, bx + 2, by])
        .fill({ color: 0xfef08a })
        .stroke({ width: 2.5, color: 0x38bdf8, join: 'round' });
    }
    headPivot.addChild(spG);
    return true;
  }

  return false;
}

/** Helper vẽ phụ kiện đầu tiêu chuẩn (kính, mũ, nón lá...) cho các rigStyle mới */
function drawCommonHeadAccessory(params: {
  headPivot: Container;
  accessory: Accessory;
  headRadius: number;
  headCenterY: number;
  eyeY: number;
  accent: number;
  hair: number;
  outline: number;
  strokeW: number;
}): void {
  const { headPivot, accessory, headRadius, headCenterY, eyeY, accent, outline, strokeW } = params;
  if (accessory === 'none' || accessory === 'tie' || accessory === 'scarf' || accessory === 'red-scarf') return;
  if (drawExtraHeadAccessory(params)) return;

  const topY = headCenterY - headRadius;
  const g = new Graphics();

  if (accessory === 'glasses') {
    g.roundRect(-48, eyeY - 16, 38, 30, 9).fill({ color: 0xffffff, alpha: 0.22 }).stroke({ width: 4, color: outline });
    g.roundRect(10, eyeY - 16, 38, 30, 9).fill({ color: 0xffffff, alpha: 0.22 }).stroke({ width: 4, color: outline });
    g.moveTo(-10, eyeY - 2).lineTo(10, eyeY - 2).stroke({ width: 4, color: outline });
  } else if (accessory === 'sunglasses') {
    g.roundRect(-50, eyeY - 16, 40, 30, 9).fill({ color: 0x0f172a, alpha: 0.92 }).stroke({ width: 4, color: outline });
    g.roundRect(10, eyeY - 16, 40, 30, 9).fill({ color: 0x0f172a, alpha: 0.92 }).stroke({ width: 4, color: outline });
    g.moveTo(-10, eyeY - 2).lineTo(10, eyeY - 2).stroke({ width: 4.5, color: outline });
  } else if (accessory === 'cap') {
    g.roundRect(-headRadius * 1.02, topY - 12, headRadius * 2.04, 42, 22).fill({ color: accent }).stroke({ width: strokeW, color: outline });
    g.roundRect(6, topY + 18, headRadius * 1.15, 16, 8).fill({ color: accent }).stroke({ width: strokeW, color: outline });
  } else if (accessory === 'non-la') {
    g.poly([0, topY - 76, headRadius * 1.72, topY + 24, 0, topY + 36, -headRadius * 1.72, topY + 24])
      .fill({ color: 0xfde68a })
      .stroke({ width: strokeW, color: outline, join: 'round' });
    g.moveTo(-headRadius * 0.72, topY - 18).quadraticCurveTo(0, topY - 10, headRadius * 0.72, topY - 18).stroke({ width: 2.5, color: 0xd97706, alpha: 0.55 });
  } else if (accessory === 'bucket-hat') {
    g.poly([-headRadius * 0.78, topY + 12, -headRadius * 0.62, topY - 30, headRadius * 0.62, topY - 30, headRadius * 0.78, topY + 12])
      .fill({ color: accent })
      .stroke({ width: strokeW, color: outline, join: 'round' });
    g.poly([-headRadius * 1.24, topY + 30, -headRadius * 0.76, topY + 8, headRadius * 0.76, topY + 8, headRadius * 1.24, topY + 30, 0, topY + 22])
      .fill({ color: accent })
      .stroke({ width: strokeW, color: outline, join: 'round' });
  } else if (accessory === 'headset') {
    g.moveTo(-headRadius * 1.06, eyeY - 12).arc(0, eyeY - 12, headRadius * 1.06, Math.PI, 0).stroke({ width: 8, color: accent });
    g.roundRect(-headRadius * 1.14, eyeY - 12, 18, 38, 8).fill({ color: outline });
    g.roundRect(headRadius * 0.96, eyeY - 12, 18, 38, 8).fill({ color: outline });
  }

  headPivot.addChild(g);
}

/**
 * ============================================================================
 * 1. STICK-BEAN STICKER RIG (Phong cách Shorts Khoa học / Lịch sử / Kể chuyện)
 * Đầu tròn viền đen đậm + đổ bóng má ấm + thân hạt đậu + tay chân que nét đậm
 * + Viền trắng cắt sticker sắc nét bao quanh toàn thân (trừ bóng đất!)
 * ============================================================================
 */
export function buildStickStickerRig(
  character: Character,
  options?: { stickerOutlinePx?: number; dedicatedStickerFilter?: boolean; hideBuiltInShadow?: boolean },
): CharacterRigView {
  const root = new Container();
  const { palette, proportions, parts } = character;
  const ageMul = getAgeScaleMultipliers(character.ageGroup ?? 'adult');
  const topStyle: TopStyle = parts.topStyle ?? 't-shirt';
  const bottomStyle: BottomStyle = parts.bottomStyle ?? 'long-pants';

  const skin = hexToNum(palette.skin);
  const hair = hexToNum(palette.hair);
  const shirt = hexToNum(palette.shirt);
  const pants = hexToNum(palette.pants);
  const shoes = hexToNum(palette.shoes);
  const accent = hexToNum(palette.accent);

  const torsoW = Math.round(44 * proportions.shoulderScale * ageMul.shoulder);
  const headScale = proportions.headScale * ageMul.head;
  const effectiveHeightScale = proportions.heightScale * ageMul.height;
  const baseBodyY = -168;

  // Bóng tiếp đất nằm trực tiếp trên root (NGOÀI vùng filter viền trắng sticker!)
  const shadow = new Graphics();
  if (!options?.hideBuiltInShadow) {
    shadow.ellipse(0, 0, 68, 15).fill({ color: 0x0f172a, alpha: 0.26 });
  }
  root.addChild(shadow);

  // Container nội dung nhân vật — nhận viền trắng Sticker khi bật
  const actorContent = new Container();
  const outlinePx = options?.stickerOutlinePx;
  const useSticker = outlinePx !== undefined ? outlinePx > 0 : (character.stickerOutline ?? true);
  let stickerFilter: Filter | null = null;
  if (useSticker) {
    stickerFilter = createStickerOutlineFilter(outlinePx ?? 10, 0xffffff, {
      uncached: options?.dedicatedStickerFilter,
    });
    if (stickerFilter) {
      actorContent.filters = [stickerFilter];
    }
  }
  root.addChild(actorContent);

  const bodyPivot = new Container();
  bodyPivot.y = baseBodyY;
  actorContent.addChild(bodyPivot);

  const backHairPivot = new Container();
  backHairPivot.y = -152;
  backHairPivot.scale.set(headScale);
  bodyPivot.addChild(backHairPivot);

  // Tóc dài / búi phía sau cho nhân vật nữ Stick-Sticker
  if (parts.hairStyle === 'long-straight' || parts.hairStyle === 'bob') {
    const bh = new Graphics();
    const len = parts.hairStyle === 'long-straight' ? 74 : 24;
    bh.roundRect(-64, -126, 128, 128 + len, 46).fill({ color: hair }).stroke({ width: 6, color: INK_DARK });
    backHairPivot.addChild(bh);
  } else if (parts.hairStyle === 'ponytail') {
    const bh = new Graphics();
    bh.moveTo(-46, -104)
      .bezierCurveTo(-102, -96, -106, -18, -78, 32)
      .quadraticCurveTo(-56, 8, -50, -34)
      .closePath()
      .fill({ color: hair })
      .stroke({ width: 6, color: INK_DARK, join: 'round' });
    backHairPivot.addChild(bh);
  } else if (parts.hairStyle === 'bun') {
    const bh = new Graphics();
    bh.circle(0, -158, 28).fill({ color: hair }).stroke({ width: 6, color: INK_DARK });
    backHairPivot.addChild(bh);
  } else if (parts.hairStyle === 'pigtails') {
    const bh = new Graphics();
    for (const s of [-1, 1]) {
      bh.ellipse(s * 76, -86, 20, 36).fill({ color: hair }).stroke({ width: 5.5, color: INK_DARK });
    }
    backHairPivot.addChild(bh);
  }

  // Lớp áo choàng sau nếu chọn royal-cape
  const backFlapLayer = new Container();
  bodyPivot.addChild(backFlapLayer);
  if (topStyle === 'royal-cape') {
    const cape = new Graphics();
    cape
      .poly([-torsoW - 6, -142, torsoW + 6, -142, torsoW + 26, 108, -torsoW - 26, 108])
      .fill({ color: accent })
      .stroke({ width: 6, color: INK_DARK, join: 'round' });
    cape.moveTo(-torsoW - 18, 96).lineTo(torsoW + 18, 96).stroke({ width: 6, color: 0xfacc15 });
    backFlapLayer.addChild(cape);
  }

  // --- CHÂN QUE (STICK LEGS) + BÀN CHÂN CHỮ L GỌN GÀNG ---
  const buildStickLeg = (offsetX: number): Container => {
    const legPivot = new Container();
    legPivot.x = offsetX;
    legPivot.y = -4;
    const g = new Graphics();

    // Đường chân que đặc trưng Shorts Stick-Bean
    const legColor = bottomStyle === 'shorts' || bottomStyle === 'cargo-shorts' ? INK_DARK : pants;
    if (bottomStyle === 'shorts' || bottomStyle === 'cargo-shorts') {
      g.roundRect(-14, -6, 28, 44, 10).fill({ color: pants }).stroke({ width: 5.5, color: INK_DARK });
      g.moveTo(0, 36).lineTo(0, 158).stroke({ width: 10, color: INK_DARK, cap: 'round' });
    } else {
      g.moveTo(0, 0).lineTo(0, 158).stroke({ width: 12, color: INK_DARK, cap: 'round' });
      g.moveTo(0, 2).lineTo(0, 154).stroke({ width: 5.5, color: legColor, cap: 'round' });
    }
    // Bàn chân chữ L hướng sang phải (tự lật theo facing!)
    g.roundRect(-6, 150, 34, 15, 7).fill({ color: shoes }).stroke({ width: 5.5, color: INK_DARK });
    legPivot.addChild(g);
    return legPivot;
  };

  const leftLegPivot = buildStickLeg(-17);
  const rightLegPivot = buildStickLeg(17);
  bodyPivot.addChild(leftLegPivot, rightLegPivot);

  if (bottomStyle === 'skirt' || bottomStyle === 'long-skirt') {
    const sk = new Graphics();
    const len = bottomStyle === 'long-skirt' ? 98 : 54;
    sk.poly([-torsoW + 6, -12, torsoW - 6, -12, torsoW + 14, len, -torsoW - 14, len])
      .fill({ color: pants })
      .stroke({ width: 6, color: INK_DARK, join: 'round' });
    bodyPivot.addChild(sk);
  }

  // --- TAY QUE (STICK ARMS) + BÀN TAY CHẤM TRÒN ---
  const buildStickArm = (
    offsetX: number,
  ): { armPivot: Container; forearmPivot: Container; handAnchor: Container } => {
    const armPivot = new Container();
    armPivot.x = offsetX;
    armPivot.y = -124;

    const upperG = new Graphics();
    const hasSleeve = topStyle !== 'tank-top';
    upperG.moveTo(0, 0).lineTo(0, 62).stroke({ width: 10.5, color: INK_DARK, cap: 'round' });
    if (hasSleeve) {
      upperG.moveTo(0, 2).lineTo(0, 48).stroke({ width: 5, color: shirt, cap: 'round' });
    }
    armPivot.addChild(upperG);

    const forearmPivot = new Container();
    forearmPivot.y = 60;

    const foreG = new Graphics();
    foreG.moveTo(0, 0).lineTo(0, 56).stroke({ width: 10, color: INK_DARK, cap: 'round' });
    if (topStyle === 'royal-guard' || topStyle === 'lab-coat' || topStyle === 'inventor-vest' || topStyle === 'jacket') {
      foreG.moveTo(0, 2).lineTo(0, 46).stroke({ width: 4.5, color: topStyle === 'lab-coat' ? 0xf8fafc : shirt, cap: 'round' });
    }
    // Bàn tay chấm tròn đặc trưng Stick-Bean
    foreG.circle(0, 60, 8.5).fill({ color: INK_DARK });
    foreG.circle(0, 60, 4.5).fill({ color: skin });
    forearmPivot.addChild(foreG);

    const handAnchor = new Container();
    handAnchor.y = 60;
    forearmPivot.addChild(handAnchor);

    armPivot.addChild(forearmPivot);
    return { armPivot, forearmPivot, handAnchor };
  };

  const rightArm = buildStickArm(torsoW - 2);
  bodyPivot.addChild(rightArm.armPivot);

  // --- THÂN HẠT ĐẬU (BEAN/PILL TORSO) VỚI ĐẦY ĐỦ TRANG PHỤC ---
  const torsoG = new Graphics();
  const torsoColor = topStyle === 'lab-coat' ? 0xf8fafc : shirt;
  torsoG
    .roundRect(-torsoW, -150, torsoW * 2, 152, torsoW)
    .fill({ color: torsoColor })
    .stroke({ width: 6.5, color: INK_DARK });

  // Đổ bóng khối nhẹ bên trái thân (tạo cảm giác 2.5D mềm giống video tham chiếu)
  torsoG
    .roundRect(-torsoW + 5, -138, 16, 124, 8)
    .fill({ color: 0x000000, alpha: 0.12 });

  if (topStyle === 'royal-guard') {
    // Đai chéo chữ X trắng + khóa vàng chính giữa giống hệt Lính gác Hoàng gia trong video!
    torsoG
      .moveTo(-torsoW + 14, -138)
      .lineTo(torsoW - 14, -16)
      .stroke({ width: 13, color: INK_DARK, cap: 'round' });
    torsoG
      .moveTo(-torsoW + 14, -138)
      .lineTo(torsoW - 14, -16)
      .stroke({ width: 8, color: 0xf8fafc, cap: 'round' });
    torsoG
      .moveTo(torsoW - 14, -138)
      .lineTo(-torsoW + 14, -16)
      .stroke({ width: 13, color: INK_DARK, cap: 'round' });
    torsoG
      .moveTo(torsoW - 14, -138)
      .lineTo(-torsoW + 14, -16)
      .stroke({ width: 8, color: 0xf8fafc, cap: 'round' });
    // Khóa đồng tròn ở tâm X + đai quần xanh đậm phía đáy
    torsoG.circle(0, -78, 9).fill({ color: 0xfacc15 }).stroke({ width: 3.5, color: INK_DARK });
    torsoG
      .moveTo(-torsoW + 12, -16)
      .quadraticCurveTo(0, -4, torsoW - 12, -16)
      .stroke({ width: 8, color: pants, cap: 'round' });
  } else if (topStyle === 'inventor-vest') {
    // Ghi-lê tối màu giữa thân + khăn cổ tam giác đỏ giống Nhà phát minh điện!
    torsoG
      .roundRect(-22, -138, 44, 128, 16)
      .fill({ color: darkenHexNum(shirt, 0.52) })
      .stroke({ width: 4, color: INK_DARK });
    for (let by = -98; by <= -34; by += 24) {
      torsoG.circle(0, by, 3.5).fill({ color: 0xfacc15 });
    }
    torsoG
      .poly([-28, -144, 28, -144, 0, -104])
      .fill({ color: accent })
      .stroke({ width: 4.5, color: INK_DARK, join: 'round' });
  } else if (topStyle === 'lab-coat') {
    torsoG.poly([-18, -146, 18, -146, 0, -96]).fill({ color: shirt }).stroke({ width: 3.5, color: INK_DARK });
    torsoG.moveTo(0, -96).lineTo(0, -4).stroke({ width: 3.5, color: INK_DARK });
    torsoG.roundRect(10, -86, 20, 22, 4).fill({ color: 0xe2e8f0 }).stroke({ width: 3, color: INK_DARK });
    torsoG.rect(16, -94, 4, 10).fill({ color: accent });
  } else if (topStyle === 'royal-cape') {
    torsoG.moveTo(-26, -138).quadraticCurveTo(0, -114, 26, -138).stroke({ width: 5, color: 0xfacc15, cap: 'round' });
    torsoG.circle(-28, -140, 7).fill({ color: 0xfacc15 }).stroke({ width: 3, color: INK_DARK });
    torsoG.circle(28, -140, 7).fill({ color: 0xfacc15 }).stroke({ width: 3, color: INK_DARK });
  } else if (topStyle === 'ao-dai') {
    torsoG.moveTo(0, -142).quadraticCurveTo(18, -128, 28, -104).stroke({ width: 4, color: accent, cap: 'round' });
    torsoG.poly([-torsoW + 10, -8, torsoW - 10, -8, torsoW - 4, 82, -torsoW + 4, 82])
      .fill({ color: shirt })
      .stroke({ width: 6, color: INK_DARK, join: 'round' });
  } else if (topStyle === 'dress-shirt' || topStyle === 'polo') {
    torsoG.moveTo(0, -144).lineTo(0, topStyle === 'polo' ? -92 : -10).stroke({ width: 3.5, color: INK_DARK, alpha: 0.7 });
    torsoG.circle(0, -116, 3.5).fill({ color: 0xf8fafc }).stroke({ width: 2, color: INK_DARK });
    torsoG.circle(0, -96, 3.5).fill({ color: 0xf8fafc }).stroke({ width: 2, color: INK_DARK });
  }

  // Phụ kiện cổ (cà vạt, khăn quàng đỏ, khăn choàng)
  if (parts.accessory === 'tie') {
    torsoG.poly([-7, -140, 7, -140, 10, -64, 0, -48, -10, -64]).fill({ color: accent }).stroke({ width: 3.5, color: INK_DARK });
  } else if (parts.accessory === 'red-scarf') {
    torsoG.poly([-30, -144, 30, -144, 0, -108]).fill({ color: 0xdc2626 }).stroke({ width: 4, color: INK_DARK, join: 'round' });
  } else if (parts.accessory === 'scarf') {
    torsoG.roundRect(-34, -150, 68, 22, 10).fill({ color: accent }).stroke({ width: 4, color: INK_DARK });
  }

  bodyPivot.addChild(torsoG);

  const leftArm = buildStickArm(-(torsoW - 2));
  bodyPivot.addChild(leftArm.armPivot);

  // --- ĐẦU TRÒN STICK-BEAN ĐẶC TRƯNG (ĐỔ BÓNG BÊN MÁ + VIỀN ĐEN DÀY) ---
  const headPivot = new Container();
  headPivot.y = -152;
  headPivot.scale.set(headScale);
  bodyPivot.addChild(headPivot);

  const headR = 64;
  const headCY = -76;
  const headG = new Graphics();
  headG.circle(0, headCY, headR).fill({ color: skin }).stroke({ width: 6.5, color: INK_DARK });
  // Vầng đổ bóng ấm bên viền dưới-trái khuôn mặt (tạo khối 2.5D mềm rất giống nhân vật Stick-Bean video!)
  headG
    .arc(0, headCY, headR - 5, Math.PI * 0.48, Math.PI * 1.18)
    .stroke({ width: 10, color: darkenHexNum(skin, 0.84), alpha: 0.55, cap: 'round' });
  headPivot.addChild(headG);

  const faceLayer = new Graphics();
  headPivot.addChild(faceLayer);

  // Tóc mái đặc trưng Stick-Bean (gọn, cá tính, nổi bật trên viền trắng sticker)
  const frontHair = new Graphics();
  if (parts.accessory !== 'bearskin-hat' && parts.accessory !== 'spark-hair') {
    switch (parts.hairStyle) {
      case 'spiky':
        // Chỏm tóc dựng biểu tượng nhà phát minh Stick-Bean!
        frontHair
          .poly([-28, headCY - 56, -18, headCY - 86, -4, headCY - 68, 8, headCY - 94, 22, headCY - 66, 36, headCY - 80, 34, headCY - 54])
          .fill({ color: hair })
          .stroke({ width: 5.5, color: INK_DARK, join: 'round' });
        break;
      case 'short-neat':
        frontHair
          .moveTo(-58, headCY - 22)
          .bezierCurveTo(-56, headCY - 68, -24, headCY - 76, 0, headCY - 74)
          .bezierCurveTo(28, headCY - 76, 56, headCY - 64, 58, headCY - 22)
          .quadraticCurveTo(18, headCY - 46, -58, headCY - 22)
          .closePath()
          .fill({ color: hair })
          .stroke({ width: 5.5, color: INK_DARK, join: 'round' });
        break;
      case 'curly':
        for (const [cx, cy, cr] of [[-34, headCY - 56, 18], [-12, headCY - 66, 20], [14, headCY - 66, 20], [36, headCY - 54, 17]]) {
          frontHair.circle(cx!, cy!, cr!).fill({ color: hair }).stroke({ width: 5, color: INK_DARK });
        }
        break;
      case 'bald-cap':
      case 'receding':
        // Chỉ vài sợi tóc lơ thơ hài hước ở đỉnh đầu
        frontHair.moveTo(-6, headCY - 64).quadraticCurveTo(-14, headCY - 84, -2, headCY - 88).stroke({ width: 4.5, color: hair, cap: 'round' });
        frontHair.moveTo(4, headCY - 64).quadraticCurveTo(16, headCY - 82, 10, headCY - 88).stroke({ width: 4.5, color: hair, cap: 'round' });
        break;
      default:
        // bob / long-straight / ponytail / bun / pigtails
        frontHair
          .moveTo(-62, headCY - 12)
          .bezierCurveTo(-60, headCY - 68, -26, headCY - 76, 0, headCY - 74)
          .bezierCurveTo(28, headCY - 76, 60, headCY - 68, 62, headCY - 12)
          .quadraticCurveTo(16, headCY - 42, -16, headCY - 38)
          .quadraticCurveTo(-40, headCY - 36, -62, headCY - 12)
          .closePath()
          .fill({ color: hair })
          .stroke({ width: 5.5, color: INK_DARK, join: 'round' });
        break;
    }
  }
  headPivot.addChild(frontHair);

  drawCommonHeadAccessory({
    headPivot,
    accessory: parts.accessory,
    headRadius: headR,
    headCenterY: headCY,
    eyeY: headCY - 4,
    accent,
    hair,
    outline: INK_DARK,
    strokeW: 5.5,
  });

  root.scale.set(effectiveHeightScale);

  return {
    root,
    bodyPivot,
    backHairPivot,
    headPivot,
    faceLayer,
    leftArmPivot: leftArm.armPivot,
    leftForearmPivot: leftArm.forearmPivot,
    leftHandAnchor: leftArm.handAnchor,
    rightArmPivot: rightArm.armPivot,
    rightForearmPivot: rightArm.forearmPivot,
    rightHandAnchor: rightArm.handAnchor,
    leftLegPivot,
    rightLegPivot,
    character,
    effectiveHeightScale,
    baseBodyY,
    actorContent,
    stickerFilter,
  };
}

/**
 * ============================================================================
 * 2. CHIBI RIG (Phong cách Chibi dễ thương — Đầu to, mắt long lanh, thân nhỏ)
 * ============================================================================
 */
export function buildChibiRig(
  character: Character,
  options?: { stickerOutlinePx?: number; dedicatedStickerFilter?: boolean; hideBuiltInShadow?: boolean },
): CharacterRigView {
  const root = new Container();
  const { palette, proportions, parts } = character;
  const ageMul = getAgeScaleMultipliers(character.ageGroup ?? 'adult');
  const topStyle: TopStyle = parts.topStyle ?? 't-shirt';
  const bottomStyle: BottomStyle = parts.bottomStyle ?? 'long-pants';
  const footwearStyle: FootwearStyle = parts.footwearStyle ?? 'sneakers';

  const skin = hexToNum(palette.skin);
  const hair = hexToNum(palette.hair);
  const shirt = hexToNum(palette.shirt);
  const pants = hexToNum(palette.pants);
  const shoes = hexToNum(palette.shoes);
  const accent = hexToNum(palette.accent);

  const shoulderW = Math.round(48 * proportions.shoulderScale * ageMul.shoulder);
  const headScale = proportions.headScale * ageMul.head * 1.18;
  const effectiveHeightScale = proportions.heightScale * ageMul.height;
  const baseBodyY = -126;

  const shadow = new Graphics();
  if (!options?.hideBuiltInShadow) {
    shadow.ellipse(0, 0, 74, 16).fill({ color: 0x0f172a, alpha: 0.22 });
  }
  root.addChild(shadow);

  const actorContent = new Container();
  const outlinePx = options?.stickerOutlinePx;
  const useSticker = outlinePx !== undefined ? outlinePx > 0 : character.stickerOutline === true;
  let stickerFilter: Filter | null = null;
  if (useSticker) {
    stickerFilter = createStickerOutlineFilter(outlinePx ?? 9.5, 0xffffff, {
      uncached: options?.dedicatedStickerFilter,
    });
    if (stickerFilter) actorContent.filters = [stickerFilter];
  }
  root.addChild(actorContent);

  const bodyPivot = new Container();
  bodyPivot.y = baseBodyY;
  actorContent.addChild(bodyPivot);

  const backHairPivot = new Container();
  backHairPivot.y = -116;
  backHairPivot.scale.set(headScale);
  bodyPivot.addChild(backHairPivot);

  if (parts.hairStyle === 'long-straight' || parts.hairStyle === 'bob') {
    const bh = new Graphics();
    bh.roundRect(-78, -138, 156, parts.hairStyle === 'long-straight' ? 210 : 148, 56)
      .fill({ color: hair })
      .stroke({ width: 5, color: CHIBI_INK });
    backHairPivot.addChild(bh);
  } else if (parts.hairStyle === 'pigtails') {
    const bh = new Graphics();
    for (const s of [-1, 1]) {
      bh.ellipse(s * 94, -84, 30, 48).fill({ color: hair }).stroke({ width: 5, color: CHIBI_INK });
      bh.circle(s * 72, -112, 12).fill({ color: accent }).stroke({ width: 3.5, color: CHIBI_INK });
    }
    backHairPivot.addChild(bh);
  } else if (parts.hairStyle === 'bun') {
    const bh = new Graphics();
    bh.circle(0, -172, 34).fill({ color: hair }).stroke({ width: 5, color: CHIBI_INK });
    backHairPivot.addChild(bh);
  } else if (parts.hairStyle === 'ponytail') {
    const bh = new Graphics();
    bh.ellipse(-86, -78, 28, 56).fill({ color: hair }).stroke({ width: 5, color: CHIBI_INK });
    backHairPivot.addChild(bh);
  }

  const backFlapLayer = new Container();
  bodyPivot.addChild(backFlapLayer);

  // Chân ngắn mũm mĩm kiểu Chibi
  const buildChibiLeg = (offsetX: number): Container => {
    const legPivot = new Container();
    legPivot.x = offsetX;
    legPivot.y = -4;
    const g = new Graphics();
    const isShort = bottomStyle === 'shorts' || bottomStyle === 'cargo-shorts' || bottomStyle === 'skirt';
    if (isShort) {
      g.roundRect(-16, 26, 32, 74, 15).fill({ color: skin }).stroke({ width: 4.5, color: CHIBI_INK });
      g.roundRect(-20, -6, 40, 44, 14).fill({ color: pants }).stroke({ width: 4.5, color: CHIBI_INK });
    } else {
      g.roundRect(-19, -4, 38, 102, 17).fill({ color: pants }).stroke({ width: 4.5, color: CHIBI_INK });
    }
    const shoeColor = footwearStyle === 'barefoot' ? skin : shoes;
    g.roundRect(-20, 92, 46, 26, 13).fill({ color: shoeColor }).stroke({ width: 4.5, color: CHIBI_INK });
    if (footwearStyle !== 'barefoot') {
      g.roundRect(-14, 110, 36, 5, 2.5).fill({ color: 0xffffff, alpha: 0.75 });
    }
    legPivot.addChild(g);
    return legPivot;
  };

  const leftLegPivot = buildChibiLeg(-21);
  const rightLegPivot = buildChibiLeg(21);
  bodyPivot.addChild(leftLegPivot, rightLegPivot);

  if (bottomStyle === 'skirt' || bottomStyle === 'long-skirt') {
    const sk = new Graphics();
    const len = bottomStyle === 'long-skirt' ? 78 : 48;
    sk.poly([-shoulderW + 4, -8, shoulderW - 4, -8, shoulderW + 20, len, -shoulderW - 20, len])
      .fill({ color: pants })
      .stroke({ width: 4.5, color: CHIBI_INK, join: 'round' });
    bodyPivot.addChild(sk);
  }

  // Tay ngắn tròn dễ thương kiểu Chibi
  const buildChibiArm = (
    offsetX: number,
  ): { armPivot: Container; forearmPivot: Container; handAnchor: Container } => {
    const armPivot = new Container();
    armPivot.x = offsetX;
    armPivot.y = -98;

    const uG = new Graphics();
    const sleeveCol = topStyle === 'tank-top' ? skin : topStyle === 'lab-coat' ? 0xf8fafc : shirt;
    uG.roundRect(-14, -8, 28, 48, 14).fill({ color: sleeveCol }).stroke({ width: 4.5, color: CHIBI_INK });
    armPivot.addChild(uG);

    const forearmPivot = new Container();
    forearmPivot.y = 36;
    const fG = new Graphics();
    const isLong =
      topStyle === 'jacket' ||
      topStyle === 'dress-shirt' ||
      topStyle === 'ao-ba-ba' ||
      topStyle === 'ao-dai' ||
      topStyle === 'royal-guard' ||
      topStyle === 'inventor-vest' ||
      topStyle === 'lab-coat' ||
      topStyle === 'royal-cape';
    fG.roundRect(-13, -6, 26, 40, 12).fill({ color: isLong ? sleeveCol : skin }).stroke({ width: 4.5, color: CHIBI_INK });
    fG.circle(0, 38, 14).fill({ color: skin }).stroke({ width: 4.5, color: CHIBI_INK });
    forearmPivot.addChild(fG);

    const handAnchor = new Container();
    handAnchor.y = 38;
    forearmPivot.addChild(handAnchor);

    armPivot.addChild(forearmPivot);
    return { armPivot, forearmPivot, handAnchor };
  };

  const rightArm = buildChibiArm(shoulderW);
  bodyPivot.addChild(rightArm.armPivot);

  // Thân Chibi tròn nhỏ nhắn
  const torsoG = new Graphics();
  const bodyCol = topStyle === 'lab-coat' ? 0xf8fafc : shirt;
  torsoG
    .roundRect(-shoulderW, -118, shoulderW * 2, 124, 34)
    .fill({ color: bodyCol })
    .stroke({ width: 5, color: CHIBI_INK });

  if (topStyle === 'royal-guard') {
    torsoG.moveTo(-shoulderW + 12, -108).lineTo(shoulderW - 12, -10).stroke({ width: 10, color: 0xf8fafc, cap: 'round' });
    torsoG.moveTo(shoulderW - 12, -108).lineTo(-shoulderW + 12, -10).stroke({ width: 10, color: 0xf8fafc, cap: 'round' });
    torsoG.circle(0, -60, 8).fill({ color: 0xfacc15 }).stroke({ width: 3, color: CHIBI_INK });
  } else if (topStyle === 'inventor-vest') {
    torsoG.roundRect(-22, -110, 44, 108, 12).fill({ color: darkenHexNum(shirt, 0.56) }).stroke({ width: 3.5, color: CHIBI_INK });
    torsoG.poly([-28, -116, 28, -116, 0, -82]).fill({ color: accent }).stroke({ width: 3.5, color: CHIBI_INK, join: 'round' });
  } else if (topStyle === 'royal-cape') {
    const cape = new Graphics();
    cape.poly([-shoulderW - 8, -112, shoulderW + 8, -112, shoulderW + 24, 72, -shoulderW - 24, 72])
      .fill({ color: accent })
      .stroke({ width: 4.5, color: CHIBI_INK, join: 'round' });
    backFlapLayer.addChild(cape);
    torsoG.moveTo(-26, -106).quadraticCurveTo(0, -86, 26, -106).stroke({ width: 4.5, color: 0xfacc15, cap: 'round' });
  } else if (topStyle === 'ao-dai') {
    torsoG.poly([-shoulderW + 10, -4, shoulderW - 10, -4, shoulderW - 4, 74, -shoulderW + 4, 74])
      .fill({ color: shirt })
      .stroke({ width: 4.5, color: CHIBI_INK, join: 'round' });
  } else {
    // Cổ áo bầu dễ thương
    torsoG
      .moveTo(-20, -116)
      .quadraticCurveTo(0, -96, 20, -116)
      .closePath()
      .fill({ color: skin })
      .stroke({ width: 3.5, color: CHIBI_INK });
  }

  if (parts.accessory === 'red-scarf') {
    torsoG.poly([-28, -116, 28, -116, 0, -82]).fill({ color: 0xdc2626 }).stroke({ width: 3.5, color: CHIBI_INK });
  } else if (parts.accessory === 'tie') {
    torsoG.poly([-6, -104, 6, -104, 9, -46, 0, -34, -9, -46]).fill({ color: accent }).stroke({ width: 3, color: CHIBI_INK });
  } else if (parts.accessory === 'scarf') {
    torsoG.roundRect(-34, -122, 68, 22, 10).fill({ color: accent }).stroke({ width: 3.5, color: CHIBI_INK });
  }

  bodyPivot.addChild(torsoG);
  const leftArm = buildChibiArm(-shoulderW);
  bodyPivot.addChild(leftArm.armPivot);

  // Đầu Chibi tròn mũm mĩm + má bầu
  const headPivot = new Container();
  headPivot.y = -116;
  headPivot.scale.set(headScale);
  bodyPivot.addChild(headPivot);

  const headR = 72;
  const headCY = -78;
  const headG = new Graphics();
  headG.circle(-headR + 2, headCY + 4, 14).fill({ color: skin }).stroke({ width: 4.5, color: CHIBI_INK });
  headG.circle(headR - 2, headCY + 4, 14).fill({ color: skin }).stroke({ width: 4.5, color: CHIBI_INK });
  headG
    .roundRect(-74, -150, 148, 138, 66)
    .fill({ color: skin })
    .stroke({ width: 5, color: CHIBI_INK });
  // Má hồng Chibi rạng rỡ
  headG.ellipse(-44, headCY + 24, 17, 10).fill({ color: 0xfb7185, alpha: 0.38 });
  headG.ellipse(44, headCY + 24, 17, 10).fill({ color: 0xfb7185, alpha: 0.38 });
  headPivot.addChild(headG);

  const faceLayer = new Graphics();
  headPivot.addChild(faceLayer);

  const frontHair = new Graphics();
  if (parts.accessory !== 'bearskin-hat' && parts.accessory !== 'spark-hair') {
    if (parts.hairStyle === 'spiky') {
      frontHair
        .poly([-74, -104, -64, -162, -24, -142, 0, -176, 26, -142, 66, -160, 74, -104, 34, -118, 0, -104, -34, -118])
        .fill({ color: hair })
        .stroke({ width: 5, color: CHIBI_INK, join: 'round' });
    } else if (parts.hairStyle === 'curly') {
      for (const [cx, cy, cr] of [[-52, -132, 24], [-22, -146, 26], [10, -148, 26], [42, -136, 24], [60, -116, 20]]) {
        frontHair.circle(cx!, cy!, cr!).fill({ color: hair }).stroke({ width: 4.5, color: CHIBI_INK });
      }
    } else {
      // Mái bồng dễ thương kiểu Chibi (có chẻ ngôi nhẹ + ánh tóc)
      frontHair
        .moveTo(-76, -88)
        .bezierCurveTo(-78, -152, -44, -164, 0, -164)
        .bezierCurveTo(44, -164, 78, -152, 76, -88)
        .quadraticCurveTo(46, -116, 16, -106)
        .lineTo(0, -124)
        .lineTo(-18, -104)
        .quadraticCurveTo(-48, -116, -76, -88)
        .closePath()
        .fill({ color: hair })
        .stroke({ width: 5, color: CHIBI_INK, join: 'round' });
      // Vệt sáng bóng trên mái tóc Chibi
      frontHair
        .moveTo(-36, -138)
        .quadraticCurveTo(-10, -148, 16, -140)
        .stroke({ width: 5, color: 0xffffff, alpha: 0.25, cap: 'round' });
    }
  }
  headPivot.addChild(frontHair);

  drawCommonHeadAccessory({
    headPivot,
    accessory: parts.accessory,
    headRadius: headR,
    headCenterY: headCY,
    eyeY: headCY + 2,
    accent,
    hair,
    outline: CHIBI_INK,
    strokeW: 4.5,
  });

  root.scale.set(effectiveHeightScale);

  return {
    root,
    bodyPivot,
    backHairPivot,
    headPivot,
    faceLayer,
    leftArmPivot: leftArm.armPivot,
    leftForearmPivot: leftArm.forearmPivot,
    leftHandAnchor: leftArm.handAnchor,
    rightArmPivot: rightArm.armPivot,
    rightForearmPivot: rightArm.forearmPivot,
    rightHandAnchor: rightArm.handAnchor,
    leftLegPivot,
    rightLegPivot,
    character,
    effectiveHeightScale,
    baseBodyY,
    actorContent,
    stickerFilter,
  };
}

/**
 * ============================================================================
 * 3. FLAT-MINIMAL RIG (Phong cách Minh họa phẳng tối giản / Infographic)
 * Không viền đen nặng — dùng hình khối vector sạch + đổ bóng cel 2 tông màu
 * ============================================================================
 */
export function buildFlatMinimalRig(
  character: Character,
  options?: { stickerOutlinePx?: number; dedicatedStickerFilter?: boolean; hideBuiltInShadow?: boolean },
): CharacterRigView {
  const root = new Container();
  const { palette, proportions, parts } = character;
  const ageMul = getAgeScaleMultipliers(character.ageGroup ?? 'adult');
  const topStyle: TopStyle = parts.topStyle ?? 't-shirt';
  const bottomStyle: BottomStyle = parts.bottomStyle ?? 'long-pants';

  const skin = hexToNum(palette.skin);
  const skinShade = darkenHexNum(skin, 0.9);
  const hair = hexToNum(palette.hair);
  const shirt = hexToNum(palette.shirt);
  const shirtShade = darkenHexNum(shirt, 0.85);
  const pants = hexToNum(palette.pants);
  const pantsShade = darkenHexNum(pants, 0.84);
  const shoes = hexToNum(palette.shoes);
  const accent = hexToNum(palette.accent);

  const shoulderW = Math.round(54 * proportions.shoulderScale * ageMul.shoulder);
  const headScale = proportions.headScale * ageMul.head;
  const effectiveHeightScale = proportions.heightScale * ageMul.height;
  const baseBodyY = -172;

  const shadow = new Graphics();
  if (!options?.hideBuiltInShadow) {
    shadow.ellipse(0, 0, 74, 14).fill({ color: 0x0f172a, alpha: 0.18 });
  }
  root.addChild(shadow);

  const actorContent = new Container();
  const outlinePx = options?.stickerOutlinePx;
  const useSticker = outlinePx !== undefined ? outlinePx > 0 : character.stickerOutline === true;
  let stickerFilter: Filter | null = null;
  if (useSticker) {
    stickerFilter = createStickerOutlineFilter(outlinePx ?? 8.5, 0xffffff, {
      uncached: options?.dedicatedStickerFilter,
    });
    if (stickerFilter) actorContent.filters = [stickerFilter];
  }
  root.addChild(actorContent);

  const bodyPivot = new Container();
  bodyPivot.y = baseBodyY;
  actorContent.addChild(bodyPivot);

  const backHairPivot = new Container();
  backHairPivot.y = -166;
  backHairPivot.scale.set(headScale);
  bodyPivot.addChild(backHairPivot);

  if (parts.hairStyle === 'long-straight' || parts.hairStyle === 'bob') {
    const bh = new Graphics();
    bh.roundRect(-64, -132, 128, parts.hairStyle === 'long-straight' ? 218 : 144, 42).fill({ color: darkenHexNum(hair, 0.82) });
    backHairPivot.addChild(bh);
  } else if (parts.hairStyle === 'bun') {
    const bh = new Graphics();
    bh.circle(0, -170, 30).fill({ color: darkenHexNum(hair, 0.85) });
    backHairPivot.addChild(bh);
  } else if (parts.hairStyle === 'ponytail') {
    const bh = new Graphics();
    bh.roundRect(-94, -124, 38, 126, 19).fill({ color: darkenHexNum(hair, 0.85) });
    backHairPivot.addChild(bh);
  } else if (parts.hairStyle === 'pigtails') {
    const bh = new Graphics();
    bh.roundRect(-96, -120, 32, 84, 16).fill({ color: darkenHexNum(hair, 0.85) });
    bh.roundRect(64, -120, 32, 84, 16).fill({ color: darkenHexNum(hair, 0.85) });
    backHairPivot.addChild(bh);
  }

  const backFlapLayer = new Container();
  bodyPivot.addChild(backFlapLayer);
  if (topStyle === 'royal-cape') {
    const cape = new Graphics();
    cape.poly([-shoulderW - 8, -154, shoulderW + 8, -154, shoulderW + 26, 114, -shoulderW - 26, 114]).fill({ color: accent });
    backFlapLayer.addChild(cape);
  }

  const buildFlatLeg = (offsetX: number, shaded: boolean): Container => {
    const legPivot = new Container();
    legPivot.x = offsetX;
    legPivot.y = 0;
    const g = new Graphics();
    const pCol = shaded ? pantsShade : pants;
    if (bottomStyle === 'shorts' || bottomStyle === 'cargo-shorts') {
      g.roundRect(-13, 44, 26, 108, 12).fill({ color: shaded ? skinShade : skin });
      g.roundRect(-18, -4, 36, 58, 10).fill({ color: pCol });
    } else {
      g.roundRect(-16, -4, 32, 152, 14).fill({ color: pCol });
    }
    g.roundRect(-16, 142, 46, 22, 10).fill({ color: shoes });
    legPivot.addChild(g);
    return legPivot;
  };

  const leftLegPivot = buildFlatLeg(-20, false);
  const rightLegPivot = buildFlatLeg(20, true);
  bodyPivot.addChild(leftLegPivot, rightLegPivot);

  if (bottomStyle === 'skirt' || bottomStyle === 'long-skirt') {
    const sk = new Graphics();
    const len = bottomStyle === 'long-skirt' ? 118 : 66;
    sk.poly([-shoulderW + 8, -4, shoulderW - 8, -4, shoulderW + 14, len, -shoulderW - 14, len]).fill({ color: pants });
    bodyPivot.addChild(sk);
  }

  const buildFlatArm = (
    offsetX: number,
    shaded: boolean,
  ): { armPivot: Container; forearmPivot: Container; handAnchor: Container } => {
    const armPivot = new Container();
    armPivot.x = offsetX;
    armPivot.y = -138;
    const baseSleeve = topStyle === 'lab-coat' ? 0xf8fafc : shirt;
    const sleeveCol = topStyle === 'tank-top' ? (shaded ? skinShade : skin) : shaded ? darkenHexNum(baseSleeve, 0.88) : baseSleeve;

    const uG = new Graphics();
    uG.roundRect(-13, -10, 26, 80, 13).fill({ color: sleeveCol });
    armPivot.addChild(uG);

    const forearmPivot = new Container();
    forearmPivot.y = 64;
    const isLong =
      topStyle === 'dress-shirt' ||
      topStyle === 'jacket' ||
      topStyle === 'ao-ba-ba' ||
      topStyle === 'ao-dai' ||
      topStyle === 'royal-guard' ||
      topStyle === 'inventor-vest' ||
      topStyle === 'lab-coat' ||
      topStyle === 'royal-cape';
    const fG = new Graphics();
    fG.roundRect(-12, -8, 24, 68, 12).fill({ color: isLong ? sleeveCol : shaded ? skinShade : skin });
    fG.circle(0, 64, 14).fill({ color: shaded ? skinShade : skin });
    forearmPivot.addChild(fG);

    const handAnchor = new Container();
    handAnchor.y = 64;
    forearmPivot.addChild(handAnchor);

    armPivot.addChild(forearmPivot);
    return { armPivot, forearmPivot, handAnchor };
  };

  const rightArm = buildFlatArm(shoulderW - 2, true);
  bodyPivot.addChild(rightArm.armPivot);

  // Thân hình học phẳng 2 tông (cel-shading sạch sẽ)
  const torsoG = new Graphics();
  const baseBody = topStyle === 'lab-coat' ? 0xf8fafc : shirt;
  torsoG.roundRect(-shoulderW, -158, shoulderW * 2, 166, 26).fill({ color: baseBody });
  // Mảng bóng cel nửa phải
  torsoG.roundRect(0, -158, shoulderW, 166, 24).fill({ color: topStyle === 'lab-coat' ? 0xe2e8f0 : shirtShade, alpha: 0.45 });

  if (topStyle === 'royal-guard') {
    torsoG.moveTo(-shoulderW + 12, -148).lineTo(shoulderW - 12, -4).stroke({ width: 14, color: 0xf8fafc });
    torsoG.moveTo(shoulderW - 12, -148).lineTo(-shoulderW + 12, -4).stroke({ width: 14, color: 0xf8fafc });
    torsoG.circle(0, -76, 10).fill({ color: 0xfacc15 });
  } else if (topStyle === 'inventor-vest') {
    torsoG.rect(-26, -154, 52, 160).fill({ color: darkenHexNum(shirt, 0.56) });
    torsoG.poly([-30, -156, 30, -156, 0, -114]).fill({ color: accent });
  } else if (topStyle === 'lab-coat') {
    torsoG.poly([-20, -158, 20, -158, 0, -100]).fill({ color: shirt });
    torsoG.roundRect(14, -92, 24, 24, 4).fill({ color: 0xcbd5e1 });
  } else if (topStyle === 'ao-dai') {
    torsoG.poly([-shoulderW + 10, -2, shoulderW - 10, -2, shoulderW - 4, 112, -shoulderW + 4, 112]).fill({ color: shirt });
  } else {
    torsoG.poly([-20, -158, 20, -158, 0, -138]).fill({ color: skin });
  }

  if (parts.accessory === 'tie') {
    torsoG.poly([-7, -140, 7, -140, 10, -52, 0, -38, -10, -52]).fill({ color: accent });
  } else if (parts.accessory === 'red-scarf') {
    torsoG.poly([-34, -156, 34, -156, 0, -116]).fill({ color: 0xdc2626 });
  } else if (parts.accessory === 'scarf') {
    torsoG.roundRect(-38, -162, 76, 24, 10).fill({ color: accent });
  }
  bodyPivot.addChild(torsoG);

  const leftArm = buildFlatArm(-(shoulderW - 2), false);
  bodyPivot.addChild(leftArm.armPivot);

  // Đầu phẳng tối giản (không viền đen, đổ bóng nửa mặt tinh tế)
  const headPivot = new Container();
  headPivot.y = -166;
  headPivot.scale.set(headScale);
  bodyPivot.addChild(headPivot);

  const headR = 60;
  const headCY = -82;
  const headG = new Graphics();
  headG.roundRect(-16, -28, 32, 36, 10).fill({ color: skinShade });
  headG.circle(-headR + 2, headCY + 4, 12).fill({ color: skin });
  headG.circle(headR - 2, headCY + 4, 12).fill({ color: skinShade });
  headG.roundRect(-60, -144, 120, 128, 56).fill({ color: skin });
  // Nửa bóng tối giản
  headG.roundRect(0, -144, 60, 128, 52).fill({ color: skinShade, alpha: 0.35 });
  headPivot.addChild(headG);

  const faceLayer = new Graphics();
  headPivot.addChild(faceLayer);

  const frontHair = new Graphics();
  if (parts.accessory !== 'bearskin-hat' && parts.accessory !== 'spark-hair') {
    if (parts.hairStyle === 'spiky') {
      frontHair.poly([-60, -112, -52, -164, -18, -146, 2, -176, 24, -144, 54, -162, 60, -112]).fill({ color: hair });
    } else if (parts.hairStyle === 'bald-cap' || parts.hairStyle === 'receding') {
      frontHair.ellipse(0, -142, 46, 14).fill({ color: hair, alpha: 0.8 });
    } else {
      frontHair.roundRect(-62, -158, 124, 56, 28).fill({ color: hair });
    }
  }
  headPivot.addChild(frontHair);

  drawCommonHeadAccessory({
    headPivot,
    accessory: parts.accessory,
    headRadius: headR,
    headCenterY: headCY,
    eyeY: headCY - 2,
    accent,
    hair,
    outline: darkenHexNum(hair, 0.6),
    strokeW: 3,
  });

  root.scale.set(effectiveHeightScale);

  return {
    root,
    bodyPivot,
    backHairPivot,
    headPivot,
    faceLayer,
    leftArmPivot: leftArm.armPivot,
    leftForearmPivot: leftArm.forearmPivot,
    leftHandAnchor: leftArm.handAnchor,
    rightArmPivot: rightArm.armPivot,
    rightForearmPivot: rightArm.forearmPivot,
    rightHandAnchor: rightArm.handAnchor,
    leftLegPivot,
    rightLegPivot,
    character,
    effectiveHeightScale,
    baseBodyY,
    actorContent,
    stickerFilter,
  };
}

/** Vẽ khuôn mặt siêu biểu cảm phong cách Stick-Bean Shorts (giống video mẫu) */
export function drawStickStickerFace(
  g: Graphics,
  emotion: Emotion,
  mouthShape: MouthShape,
  isBlinking: boolean,
  facialHair: FacialHair,
  hairColor: number,
  gazeOffset?: { x: number; y: number },
): void {
  g.clear();
  const eyeY = -80;
  const eyeX = 21;
  const mouthY = -46;
  const gx = Math.max(-5, Math.min(5, gazeOffset?.x ?? 0));
  const gy = Math.max(-4, Math.min(4, gazeOffset?.y ?? 0));

  // 1. Mắt & Chân mày siêu biểu cảm kiểu Shorts
  if (isBlinking && emotion !== 'surprised') {
    g.moveTo(-eyeX - 10, eyeY).lineTo(-eyeX + 10, eyeY).stroke({ width: 5, color: INK_DARK, cap: 'round' });
    g.moveTo(eyeX - 10, eyeY).lineTo(eyeX + 10, eyeY).stroke({ width: 5, color: INK_DARK, cap: 'round' });
  } else if (emotion === 'surprised') {
    // Mắt tròn trắng trợn to + con ngươi chấm nhỏ (giống cảnh giật điện/sốc trong video!)
    g.circle(-eyeX, eyeY - 2, 16).fill({ color: 0xffffff }).stroke({ width: 4.5, color: INK_DARK });
    g.circle(eyeX, eyeY - 2, 16).fill({ color: 0xffffff }).stroke({ width: 4.5, color: INK_DARK });
    g.circle(-eyeX + 2 + gx, eyeY - 2 + gy, 4.5).fill({ color: INK_DARK });
    g.circle(eyeX - 2 + gx, eyeY - 2 + gy, 4.5).fill({ color: INK_DARK });
    // Mày nhướng cao
    g.moveTo(-eyeX - 14, eyeY - 25).quadraticCurveTo(-eyeX, eyeY - 33, -eyeX + 12, eyeY - 24).stroke({ width: 4.5, color: INK_DARK, cap: 'round' });
    g.moveTo(eyeX - 12, eyeY - 24).quadraticCurveTo(eyeX, eyeY - 33, eyeX + 14, eyeY - 25).stroke({ width: 4.5, color: INK_DARK, cap: 'round' });
  } else if (emotion === 'angry') {
    // Mắt nheo sắc + chân mày chữ V gắt (giống hệt Lính gác Hoàng gia trong ảnh!)
    g.moveTo(-eyeX - 11, eyeY - 3).lineTo(-eyeX + 10, eyeY + 4).stroke({ width: 5.5, color: INK_DARK, cap: 'round' });
    g.moveTo(eyeX + 11, eyeY - 3).lineTo(eyeX - 10, eyeY + 4).stroke({ width: 5.5, color: INK_DARK, cap: 'round' });
    g.moveTo(-eyeX - 14, eyeY - 20).lineTo(-eyeX + 12, eyeY - 8).stroke({ width: 5.5, color: INK_DARK, cap: 'round' });
    g.moveTo(eyeX + 14, eyeY - 20).lineTo(eyeX - 12, eyeY - 8).stroke({ width: 5.5, color: INK_DARK, cap: 'round' });
  } else if (emotion === 'happy') {
    g.moveTo(-eyeX - 11, eyeY + 2).quadraticCurveTo(-eyeX, eyeY - 14, -eyeX + 11, eyeY + 2).stroke({ width: 5.5, color: INK_DARK, cap: 'round' });
    g.moveTo(eyeX - 11, eyeY + 2).quadraticCurveTo(eyeX, eyeY - 14, eyeX + 11, eyeY + 2).stroke({ width: 5.5, color: INK_DARK, cap: 'round' });
    g.moveTo(-eyeX - 12, eyeY - 18).quadraticCurveTo(-eyeX, eyeY - 24, -eyeX + 10, eyeY - 18).stroke({ width: 4, color: INK_DARK, cap: 'round' });
    g.moveTo(eyeX - 10, eyeY - 18).quadraticCurveTo(eyeX, eyeY - 24, eyeX + 12, eyeY - 18).stroke({ width: 4, color: INK_DARK, cap: 'round' });
  } else {
    // Mắt chấm đen đặc trưng Stick-Bean (neutral / thinking / worried / sad)
    g.circle(-eyeX + gx, eyeY + gy, 6.5).fill({ color: INK_DARK });
    g.circle(eyeX + gx, eyeY + gy, 6.5).fill({ color: INK_DARK });
    if (emotion === 'sad' || emotion === 'worried') {
      g.moveTo(-eyeX - 12, eyeY - 14).lineTo(-eyeX + 10, eyeY - 24).stroke({ width: 4.5, color: INK_DARK, cap: 'round' });
      g.moveTo(eyeX + 12, eyeY - 14).lineTo(eyeX - 10, eyeY - 24).stroke({ width: 4.5, color: INK_DARK, cap: 'round' });
    } else if (emotion === 'thinking') {
      g.moveTo(-eyeX - 12, eyeY - 18).lineTo(-eyeX + 10, eyeY - 16).stroke({ width: 4.5, color: INK_DARK, cap: 'round' });
      g.moveTo(eyeX - 10, eyeY - 24).quadraticCurveTo(eyeX, eyeY - 30, eyeX + 12, eyeY - 22).stroke({ width: 4.5, color: INK_DARK, cap: 'round' });
    } else {
      g.moveTo(-eyeX - 12, eyeY - 18).lineTo(-eyeX + 10, eyeY - 18).stroke({ width: 4.5, color: INK_DARK, cap: 'round' });
      g.moveTo(eyeX - 10, eyeY - 18).lineTo(eyeX + 12, eyeY - 18).stroke({ width: 4.5, color: INK_DARK, cap: 'round' });
    }
  }

  // Râu tối giản cho Stick-Bean (nếu có)
  if (facialHair === 'mustache' || facialHair === 'goatee' || facialHair === 'full-beard' || facialHair === 'long-beard') {
    g.moveTo(0, mouthY - 14)
      .quadraticCurveTo(-16, mouthY - 20, -26, mouthY - 8)
      .quadraticCurveTo(-12, mouthY - 7, 0, mouthY - 10)
      .quadraticCurveTo(12, mouthY - 7, 26, mouthY - 8)
      .quadraticCurveTo(16, mouthY - 20, 0, mouthY - 14)
      .closePath()
      .fill({ color: hairColor })
      .stroke({ width: 3, color: INK_DARK });
  }

  // 2. Miệng sắc nét khớp khẩu hình lip-sync
  switch (mouthShape) {
    case 'closed':
      if (emotion === 'happy') {
        g.moveTo(-16, mouthY - 2).quadraticCurveTo(0, mouthY + 12, 16, mouthY - 2).stroke({ width: 5, color: INK_DARK, cap: 'round' });
      } else if (emotion === 'angry' || emotion === 'sad' || emotion === 'worried') {
        g.moveTo(-14, mouthY + 6).quadraticCurveTo(0, mouthY - 6, 14, mouthY + 6).stroke({ width: 5, color: INK_DARK, cap: 'round' });
      } else {
        g.moveTo(-12, mouthY).lineTo(12, mouthY).stroke({ width: 5, color: INK_DARK, cap: 'round' });
      }
      break;
    case 'small':
      g.ellipse(0, mouthY + 2, 10, 6).fill({ color: 0x7f1d1d }).stroke({ width: 4, color: INK_DARK });
      break;
    case 'medium':
      g.roundRect(-14, mouthY - 6, 28, 16, 7).fill({ color: 0x7f1d1d }).stroke({ width: 4, color: INK_DARK });
      g.rect(-10, mouthY - 4, 20, 4.5).fill({ color: 0xffffff });
      break;
    case 'round':
      g.circle(0, mouthY + 2, 11).fill({ color: 0x7f1d1d }).stroke({ width: 4, color: INK_DARK });
      break;
    case 'wide':
      g.roundRect(-18, mouthY - 8, 36, 22, 9).fill({ color: 0x7f1d1d }).stroke({ width: 4, color: INK_DARK });
      g.rect(-14, mouthY - 6, 28, 5).fill({ color: 0xffffff });
      g.ellipse(0, mouthY + 9, 10, 4.5).fill({ color: 0xfb7185 });
      break;
  }
}

/** Vẽ khuôn mặt Chibi mắt to long lanh */
export function drawChibiFace(
  g: Graphics,
  emotion: Emotion,
  mouthShape: MouthShape,
  isBlinking: boolean,
  gazeOffset?: { x: number; y: number },
): void {
  g.clear();
  const eyeY = -76;
  const eyeX = 28;
  const mouthY = -40;
  const gx = Math.max(-4.5, Math.min(4.5, gazeOffset?.x ?? 0));
  const gy = Math.max(-3.5, Math.min(3.5, gazeOffset?.y ?? 0));

  if (isBlinking) {
    g.moveTo(-eyeX - 13, eyeY).quadraticCurveTo(-eyeX, eyeY + 8, -eyeX + 13, eyeY).stroke({ width: 4.5, color: CHIBI_INK, cap: 'round' });
    g.moveTo(eyeX - 13, eyeY).quadraticCurveTo(eyeX, eyeY + 8, eyeX + 13, eyeY).stroke({ width: 4.5, color: CHIBI_INK, cap: 'round' });
  } else if (emotion === 'happy') {
    g.moveTo(-eyeX - 13, eyeY + 4).quadraticCurveTo(-eyeX, eyeY - 14, -eyeX + 13, eyeY + 4).stroke({ width: 5, color: CHIBI_INK, cap: 'round' });
    g.moveTo(eyeX - 13, eyeY + 4).quadraticCurveTo(eyeX, eyeY - 14, eyeX + 13, eyeY + 4).stroke({ width: 5, color: CHIBI_INK, cap: 'round' });
  } else {
    // Mắt Chibi to tròn có 2 chấm sáng lung linh
    const rY = emotion === 'surprised' ? 18 : 16;
    for (const sx of [-eyeX, eyeX]) {
      g.ellipse(sx + gx * 0.6, eyeY + gy * 0.6, 13, rY).fill({ color: CHIBI_INK });
      g.circle(sx - 4 + gx, eyeY - 5 + gy, 5).fill({ color: 0xffffff });
      g.circle(sx + 4 + gx, eyeY + 5 + gy, 2.5).fill({ color: 0xffffff, alpha: 0.85 });
    }
    if (emotion === 'angry') {
      g.moveTo(-eyeX - 14, eyeY - 22).lineTo(-eyeX + 12, eyeY - 12).stroke({ width: 4.5, color: CHIBI_INK, cap: 'round' });
      g.moveTo(eyeX + 14, eyeY - 22).lineTo(eyeX - 12, eyeY - 12).stroke({ width: 4.5, color: CHIBI_INK, cap: 'round' });
    } else if (emotion === 'sad' || emotion === 'worried') {
      g.moveTo(-eyeX - 14, eyeY - 14).lineTo(-eyeX + 10, eyeY - 22).stroke({ width: 4, color: CHIBI_INK, cap: 'round' });
      g.moveTo(eyeX + 14, eyeY - 14).lineTo(eyeX - 10, eyeY - 22).stroke({ width: 4, color: CHIBI_INK, cap: 'round' });
    }
  }

  // Miệng nhỏ xinh kiểu Chibi
  switch (mouthShape) {
    case 'closed':
      if (emotion === 'happy') {
        g.moveTo(-12, mouthY - 2).quadraticCurveTo(0, mouthY + 10, 12, mouthY - 2).stroke({ width: 4, color: CHIBI_INK, cap: 'round' });
      } else if (emotion === 'sad' || emotion === 'worried' || emotion === 'angry') {
        g.moveTo(-10, mouthY + 5).quadraticCurveTo(0, mouthY - 4, 10, mouthY + 5).stroke({ width: 4, color: CHIBI_INK, cap: 'round' });
      } else {
        g.moveTo(-8, mouthY).quadraticCurveTo(0, mouthY + 5, 8, mouthY).stroke({ width: 3.8, color: CHIBI_INK, cap: 'round' });
      }
      break;
    case 'small':
      g.circle(0, mouthY + 2, 6).fill({ color: 0xbe123c }).stroke({ width: 3, color: CHIBI_INK });
      break;
    case 'medium':
      g.roundRect(-12, mouthY - 5, 24, 15, 7).fill({ color: 0xbe123c }).stroke({ width: 3.5, color: CHIBI_INK });
      g.ellipse(0, mouthY + 5, 7, 3.5).fill({ color: 0xfda4af });
      break;
    case 'round':
      g.circle(0, mouthY + 2, 10).fill({ color: 0xbe123c }).stroke({ width: 3.5, color: CHIBI_INK });
      break;
    case 'wide':
      g.roundRect(-16, mouthY - 6, 32, 20, 9).fill({ color: 0xbe123c }).stroke({ width: 3.5, color: CHIBI_INK });
      g.rect(-12, mouthY - 4, 24, 4.5).fill({ color: 0xffffff });
      g.ellipse(0, mouthY + 8, 9, 4).fill({ color: 0xfda4af });
      break;
  }
}

/** Vẽ khuôn mặt phẳng tối giản kiểu Infographic / Editorial */
export function drawFlatMinimalFace(
  g: Graphics,
  emotion: Emotion,
  mouthShape: MouthShape,
  isBlinking: boolean,
  facialHair: FacialHair,
  hairColor: number,
  gazeOffset?: { x: number; y: number },
): void {
  g.clear();
  const eyeY = -84;
  const eyeX = 22;
  const mouthY = -48;
  const ink = 0x1e293b;
  const gx = Math.max(-4.5, Math.min(4.5, gazeOffset?.x ?? 0));
  const gy = Math.max(-3.5, Math.min(3.5, gazeOffset?.y ?? 0));

  if (isBlinking) {
    g.moveTo(-eyeX - 8, eyeY).lineTo(-eyeX + 8, eyeY).stroke({ width: 3.5, color: ink, cap: 'round' });
    g.moveTo(eyeX - 8, eyeY).lineTo(eyeX + 8, eyeY).stroke({ width: 3.5, color: ink, cap: 'round' });
  } else if (emotion === 'happy') {
    g.moveTo(-eyeX - 9, eyeY + 2).quadraticCurveTo(-eyeX, eyeY - 9, -eyeX + 9, eyeY + 2).stroke({ width: 4, color: ink, cap: 'round' });
    g.moveTo(eyeX - 9, eyeY + 2).quadraticCurveTo(eyeX, eyeY - 9, eyeX + 9, eyeY + 2).stroke({ width: 4, color: ink, cap: 'round' });
  } else {
    const r = emotion === 'surprised' ? 8 : 5.5;
    g.circle(-eyeX + gx, eyeY + gy, r).fill({ color: ink });
    g.circle(eyeX + gx, eyeY + gy, r).fill({ color: ink });
  }

  // Chân mày phẳng gọn
  if (emotion === 'angry') {
    g.moveTo(-eyeX - 11, eyeY - 18).lineTo(-eyeX + 9, eyeY - 10).stroke({ width: 4, color: hairColor, cap: 'round' });
    g.moveTo(eyeX + 11, eyeY - 18).lineTo(eyeX - 9, eyeY - 10).stroke({ width: 4, color: hairColor, cap: 'round' });
  } else if (emotion === 'sad' || emotion === 'worried') {
    g.moveTo(-eyeX - 11, eyeY - 12).lineTo(-eyeX + 9, eyeY - 19).stroke({ width: 3.5, color: hairColor, cap: 'round' });
    g.moveTo(eyeX + 11, eyeY - 12).lineTo(eyeX - 9, eyeY - 19).stroke({ width: 3.5, color: hairColor, cap: 'round' });
  } else {
    g.moveTo(-eyeX - 10, eyeY - 16).lineTo(-eyeX + 10, eyeY - 16).stroke({ width: 3.5, color: hairColor, cap: 'round' });
    g.moveTo(eyeX - 10, eyeY - 16).lineTo(eyeX + 10, eyeY - 16).stroke({ width: 3.5, color: hairColor, cap: 'round' });
  }

  if (facialHair !== 'none') {
    g.roundRect(-20, mouthY - 14, 40, 7, 3.5).fill({ color: hairColor });
  }

  switch (mouthShape) {
    case 'closed':
      if (emotion === 'happy') {
        g.moveTo(-14, mouthY - 2).quadraticCurveTo(0, mouthY + 9, 14, mouthY - 2).stroke({ width: 3.5, color: ink, cap: 'round' });
      } else if (emotion === 'sad' || emotion === 'angry' || emotion === 'worried') {
        g.moveTo(-12, mouthY + 5).quadraticCurveTo(0, mouthY - 3, 12, mouthY + 5).stroke({ width: 3.5, color: ink, cap: 'round' });
      } else {
        g.moveTo(-11, mouthY).lineTo(11, mouthY).stroke({ width: 3.5, color: ink, cap: 'round' });
      }
      break;
    case 'small':
      g.ellipse(0, mouthY + 1, 9, 5).fill({ color: 0x991b1b });
      break;
    case 'medium':
      g.roundRect(-13, mouthY - 5, 26, 13, 6).fill({ color: 0x991b1b });
      g.rect(-9, mouthY - 4, 18, 4).fill({ color: 0xffffff });
      break;
    case 'round':
      g.circle(0, mouthY + 2, 9.5).fill({ color: 0x991b1b });
      break;
    case 'wide':
      g.roundRect(-17, mouthY - 6, 34, 18, 8).fill({ color: 0x991b1b });
      g.rect(-13, mouthY - 5, 26, 4.5).fill({ color: 0xffffff });
      break;
  }
}
