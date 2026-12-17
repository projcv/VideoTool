import { Container, Graphics, type Filter } from 'pixi.js';
import type {
  AgeGroup,
  BottomStyle,
  Character,
  Emotion,
  FacialHair,
  FootwearStyle,
  MouthShape,
  Pose,
  TopStyle,
} from '../shared/schemas';
import { computeDeterministicIdle, interpolatePose, POSES, type PoseData } from './poses';
import {
  buildChibiRig,
  buildFlatMinimalRig,
  buildStickStickerRig,
  drawChibiFace,
  drawExtraClassicTop,
  drawExtraHeadAccessory,
  drawFlatMinimalFace,
  drawStickStickerFace,
} from './rigStyles';
import { createStickerOutlineFilter } from './stickerFilter';

const OUTLINE = 0x1e293b;
const STROKE_W = 5;

function hexToNum(hex: string): number {
  return parseInt(hex.replace('#', ''), 16);
}

export interface CharacterRigView {
  root: Container;
  bodyPivot: Container;
  backHairPivot: Container;
  headPivot: Container;
  faceLayer: Graphics;
  leftArmPivot: Container;
  leftForearmPivot: Container;
  leftHandAnchor: Container;
  rightArmPivot: Container;
  rightForearmPivot: Container;
  rightHandAnchor: Container;
  leftLegPivot: Container;
  rightLegPivot: Container;
  character: Character;
  effectiveHeightScale: number;
  baseBodyY?: number;
  actorContent?: Container;
  stickerFilter?: Filter | null;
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

/** Vẽ phần chân + kiểu quần (quần dài / quần đùi / quần lửng / váy) + kiểu giày dép (kể cả dép tổ ong!) */
function drawLegGraphics(params: {
  legG: Graphics;
  skin: number;
  pants: number;
  shoes: number;
  accent: number;
  bottomStyle: BottomStyle;
  footwearStyle: FootwearStyle;
}): void {
  const { legG, skin, pants, shoes, accent, bottomStyle, footwearStyle } = params;

  // 1. Phần chân & ống quần
  if (bottomStyle === 'long-pants') {
    legG
      .roundRect(-19, -4, 38, 148, 16)
      .fill({ color: pants })
      .stroke({ width: STROKE_W, color: OUTLINE });
  } else if (bottomStyle === 'shorts') {
    // Cẳng chân lộ da bên dưới quần đùi
    legG
      .roundRect(-15, 44, 30, 102, 12)
      .fill({ color: skin })
      .stroke({ width: STROKE_W, color: OUTLINE });
    // Ống quần đùi rộng mát phía trên
    legG
      .roundRect(-22, -6, 44, 64, 12)
      .fill({ color: pants })
      .stroke({ width: STROKE_W, color: OUTLINE });
    // Đường gấu quần đùi nhẹ
    legG.moveTo(-18, 48).lineTo(18, 48).stroke({ width: 2.5, color: 0xffffff, alpha: 0.25 });
  } else if (bottomStyle === 'cargo-shorts') {
    // Cẳng chân lộ da từ dưới đầu gối
    legG
      .roundRect(-15, 74, 30, 72, 12)
      .fill({ color: skin })
      .stroke({ width: STROKE_W, color: OUTLINE });
    // Quần lửng / quần ngố qua gối + túi hộp
    legG
      .roundRect(-21, -6, 42, 92, 12)
      .fill({ color: pants })
      .stroke({ width: STROKE_W, color: OUTLINE });
    legG
      .roundRect(-16, 36, 22, 26, 4)
      .fill({ color: pants })
      .stroke({ width: 3, color: OUTLINE });
    legG.moveTo(-16, 44).lineTo(6, 44).stroke({ width: 2.5, color: OUTLINE });
  } else {
    // Váy ngắn hoặc váy dài: vẽ chân màu da sạch (thân váy phủ phía trên trong bodyPivot)
    legG
      .roundRect(-15, -4, 30, 150, 12)
      .fill({ color: skin })
      .stroke({ width: STROKE_W, color: OUTLINE });
  }

  // 2. Giày / Dép
  switch (footwearStyle) {
    case 'dep-to-ong': {
      // Bàn chân màu da phía sau & mũi ngón chân
      legG
        .roundRect(-18, 136, 48, 22, 10)
        .fill({ color: skin })
        .stroke({ width: 4, color: OUTLINE });
      // Đế dép tổ ong dày êm
      legG
        .roundRect(-23, 152, 58, 15, 7)
        .fill({ color: shoes })
        .stroke({ width: 4.5, color: OUTLINE });
      // Quai dép tổ ong bản to trùm mu bàn chân
      legG
        .roundRect(-14, 135, 36, 21, 9)
        .fill({ color: shoes })
        .stroke({ width: 4, color: OUTLINE });
      // 2 hàng lỗ tròn tổ ong huyền thoại Việt Nam!
      for (const hx of [-6, 4, 14]) {
        legG.circle(hx, 142, 2.7).fill({ color: OUTLINE });
        legG.circle(hx, 150, 2.7).fill({ color: OUTLINE });
      }
      break;
    }

    case 'flip-flops': {
      // Bàn chân lộ rõ trên dép tông
      legG
        .roundRect(-18, 136, 46, 20, 10)
        .fill({ color: skin })
        .stroke({ width: 4, color: OUTLINE });
      // Đế dép tông mỏng
      legG
        .roundRect(-22, 155, 56, 11, 5)
        .fill({ color: shoes })
        .stroke({ width: 4, color: OUTLINE });
      // Quai kẹp chữ Y đặc trưng
      legG
        .moveTo(-6, 154)
        .lineTo(10, 138)
        .lineTo(20, 154)
        .stroke({ width: 5, color: accent, cap: 'round', join: 'round' });
      break;
    }

    case 'sandals': {
      legG
        .roundRect(-18, 136, 46, 20, 10)
        .fill({ color: skin })
        .stroke({ width: 4, color: OUTLINE });
      legG
        .roundRect(-22, 153, 56, 13, 6)
        .fill({ color: shoes })
        .stroke({ width: 4, color: OUTLINE });
      // Quai ngang mũi + quai hậu ôm cổ chân
      legG
        .roundRect(2, 139, 16, 16, 4)
        .fill({ color: shoes })
        .stroke({ width: 3.5, color: OUTLINE });
      legG
        .roundRect(-18, 136, 14, 18, 4)
        .fill({ color: shoes })
        .stroke({ width: 3.5, color: OUTLINE });
      break;
    }

    case 'leather-shoes': {
      legG
        .roundRect(-22, 140, 56, 26, 10)
        .fill({ color: shoes })
        .stroke({ width: STROKE_W, color: OUTLINE });
      // Gót giày tây + vệt bóng da
      legG.rect(-20, 160, 18, 8).fill({ color: 0x0f172a });
      legG.moveTo(4, 146).lineTo(22, 147).stroke({ width: 3.5, color: 0xffffff, alpha: 0.35, cap: 'round' });
      break;
    }

    case 'barefoot': {
      legG
        .roundRect(-18, 140, 48, 24, 12)
        .fill({ color: skin })
        .stroke({ width: STROKE_W, color: OUTLINE });
      break;
    }

    case 'sneakers':
    default: {
      legG
        .roundRect(-22, 138, 52, 30, 12)
        .fill({ color: shoes })
        .stroke({ width: STROKE_W, color: OUTLINE });
      legG.roundRect(-18, 158, 44, 7, 3).fill({ color: 0xf8fafc });
      break;
    }
  }
}

/** Dựng cây khung xương vector PixiJS v8 hỗ trợ 4 phong cách hoạt hình (classic, stick-sticker, chibi, flat-minimal), 5 lứa tuổi, râu ria và trang phục đa chủ đề */
export interface BuildCharacterViewOptions {
  stickerOutlinePx?: number;
  rigStyleOverride?: Character['rigStyle'];
  dedicatedStickerFilter?: boolean;
  hideBuiltInShadow?: boolean;
}

export function buildCharacterView(
  character: Character,
  options?: BuildCharacterViewOptions,
): CharacterRigView {
  const rigStyle = options?.rigStyleOverride ?? character.rigStyle ?? 'classic';
  if (rigStyle === 'stick-sticker') {
    return buildStickStickerRig(character, options);
  }
  if (rigStyle === 'chibi') {
    return buildChibiRig(character, options);
  }
  if (rigStyle === 'flat-minimal') {
    return buildFlatMinimalRig(character, options);
  }

  const root = new Container();
  const { palette, proportions, parts } = character;

  const ageGroup: AgeGroup = character.ageGroup ?? 'adult';
  const ageMul = getAgeScaleMultipliers(ageGroup);
  const topStyle: TopStyle = parts.topStyle ?? 't-shirt';
  const bottomStyle: BottomStyle = parts.bottomStyle ?? 'long-pants';
  const footwearStyle: FootwearStyle = parts.footwearStyle ?? 'sneakers';

  const skin = hexToNum(palette.skin);
  const hair = hexToNum(palette.hair);
  const shirt = hexToNum(palette.shirt);
  const pants = hexToNum(palette.pants);
  const shoes = hexToNum(palette.shoes);
  const accent = hexToNum(palette.accent);

  const shoulderW = Math.round(58 * proportions.shoulderScale * ageMul.shoulder);
  const headScale = proportions.headScale * ageMul.head;
  const effectiveHeightScale = proportions.heightScale * ageMul.height;

  const isSleeveless = topStyle === 'tank-top';
  const isLongSleeve =
    topStyle === 'dress-shirt' ||
    topStyle === 'jacket' ||
    topStyle === 'ao-ba-ba' ||
    topStyle === 'ao-dai' ||
    topStyle === 'royal-guard' ||
    topStyle === 'inventor-vest' ||
    topStyle === 'lab-coat' ||
    topStyle === 'royal-cape';

  // Bóng chân tiếp đất cố định dưới bàn chân (nằm ngoài vùng viền trắng sticker nếu có)
  const shadow = new Graphics();
  if (!options?.hideBuiltInShadow) {
    shadow.ellipse(0, 0, 82, 18).fill({ color: 0x0f172a, alpha: 0.22 });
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
    if (stickerFilter) {
      actorContent.filters = [stickerFilter];
    }
  }
  root.addChild(actorContent);

  // Khớp thân trên gốc đặt ở hông (y = -175 so với mặt đất)
  const bodyPivot = new Container();
  bodyPivot.y = -175;
  actorContent.addChild(bodyPivot);

  // Lớp tóc dài / búi / hai chùm phía sau (luôn nằm sau thân áo, vai và cổ)
  const backHairPivot = new Container();
  backHairPivot.y = -170;
  backHairPivot.scale.set(headScale);
  bodyPivot.addChild(backHairPivot);

  if (parts.hairStyle === 'long-straight') {
    const backHair = new Graphics();
    backHair
      .moveTo(-76, -138)
      .bezierCurveTo(-84, -40, -94, 48, -90, 118)
      .quadraticCurveTo(-48, 134, 0, 128)
      .quadraticCurveTo(48, 134, 90, 118)
      .bezierCurveTo(94, 48, 84, -40, 76, -138)
      .quadraticCurveTo(0, -182, -76, -138)
      .closePath()
      .fill({ color: hair })
      .stroke({ width: STROKE_W, color: OUTLINE, join: 'round' });
    backHair
      .moveTo(-66, -10)
      .lineTo(-74, 102)
      .stroke({ width: 5, color: 0xffffff, alpha: 0.12, cap: 'round' });
    backHair
      .moveTo(66, -10)
      .lineTo(74, 102)
      .stroke({ width: 5, color: 0xffffff, alpha: 0.12, cap: 'round' });
    backHairPivot.addChild(backHair);
  } else if (parts.hairStyle === 'ponytail') {
    const backHair = new Graphics();
    backHair
      .moveTo(-54, -124)
      .bezierCurveTo(-116, -118, -128, -22, -96, 48)
      .quadraticCurveTo(-72, 22, -62, -32)
      .bezierCurveTo(-56, -72, -46, -104, -54, -124)
      .closePath()
      .fill({ color: hair })
      .stroke({ width: STROKE_W, color: OUTLINE, join: 'round' });
    backHair
      .roundRect(-72, -126, 22, 16, 7)
      .fill({ color: accent })
      .stroke({ width: 3.5, color: OUTLINE });
    backHairPivot.addChild(backHair);
  } else if (parts.hairStyle === 'bob') {
    const backHair = new Graphics();
    backHair
      .roundRect(-80, -132, 160, 132, 42)
      .fill({ color: hair })
      .stroke({ width: STROKE_W, color: OUTLINE });
    backHairPivot.addChild(backHair);
  } else if (parts.hairStyle === 'bun') {
    // Búi tóc củ tỏi / búi sau gáy quen thuộc với các bà, các cô Việt Nam
    const backHair = new Graphics();
    backHair
      .circle(0, -186, 36)
      .fill({ color: hair })
      .stroke({ width: STROKE_W, color: OUTLINE });
    backHair
      .roundRect(-24, -158, 48, 12, 6)
      .fill({ color: accent })
      .stroke({ width: 3.5, color: OUTLINE });
    backHairPivot.addChild(backHair);
  } else if (parts.hairStyle === 'pigtails') {
    // Tóc buộc hai chùm dễ thương cho trẻ em / học sinh
    const backHair = new Graphics();
    for (const side of [-1, 1]) {
      backHair
        .ellipse(side * 94, -102, 26, 46)
        .fill({ color: hair })
        .stroke({ width: STROKE_W, color: OUTLINE });
      backHair
        .circle(side * 74, -128, 11)
        .fill({ color: accent })
        .stroke({ width: 3.5, color: OUTLINE });
    }
    backHairPivot.addChild(backHair);
  }

  // Lớp tà sau / áo choàng sau (nằm sau 2 chân để tạo chiều sâu tự nhiên)
  const backFlapLayer = new Container();
  bodyPivot.addChild(backFlapLayer);
  if (topStyle === 'ao-dai') {
    const backFlap = new Graphics();
    backFlap
      .poly([-shoulderW + 4, 0, shoulderW - 4, 0, shoulderW + 10, 118, -shoulderW - 10, 118])
      .fill({ color: shirt, alpha: 0.86 })
      .stroke({ width: 4.5, color: OUTLINE, join: 'round' });
    backFlapLayer.addChild(backFlap);
  }

  // --- CHÂN TRÁI & PHẢI ---
  const buildLeg = (offsetX: number): Container => {
    const legPivot = new Container();
    legPivot.x = offsetX;
    legPivot.y = 0;
    const legG = new Graphics();
    drawLegGraphics({ legG, skin, pants, shoes, accent, bottomStyle, footwearStyle });
    legPivot.addChild(legG);
    return legPivot;
  };

  const leftLegPivot = buildLeg(-24);
  const rightLegPivot = buildLeg(24);
  bodyPivot.addChild(leftLegPivot, rightLegPivot);

  // Lớp váy ngắn / váy dài phủ gọn qua hông phía trên 2 chân
  if (bottomStyle === 'skirt' || bottomStyle === 'long-skirt') {
    const skirtG = new Graphics();
    const skirtLen = bottomStyle === 'long-skirt' ? 124 : 72;
    const flare = bottomStyle === 'long-skirt' ? 24 : 18;
    skirtG
      .poly([-shoulderW + 6, -6, shoulderW - 6, -6, shoulderW + flare, skirtLen, -shoulderW - flare, skirtLen])
      .fill({ color: pants })
      .stroke({ width: STROKE_W, color: OUTLINE, join: 'round' });
    // Đường nếp xếp ly nhẹ trên chân váy
    skirtG.moveTo(-16, 4).lineTo(-24, skirtLen - 6).stroke({ width: 3, color: 0x000000, alpha: 0.14 });
    skirtG.moveTo(16, 4).lineTo(24, skirtLen - 6).stroke({ width: 3, color: 0x000000, alpha: 0.14 });
    bodyPivot.addChild(skirtG);
  }

  // --- CÁNH TAY PHẢI (VẼ PHÍA SAU THÂN) ---
  const buildArm = (
    offsetX: number,
  ): { armPivot: Container; forearmPivot: Container; handAnchor: Container } => {
    const armPivot = new Container();
    armPivot.x = offsetX;
    armPivot.y = -138;

    const upperG = new Graphics();
    if (isSleeveless) {
      // Áo ba lỗ: toàn bộ cánh tay để trần màu da
      upperG
        .roundRect(-15, -10, 30, 84, 14)
        .fill({ color: skin })
        .stroke({ width: STROKE_W, color: OUTLINE });
    } else if (isLongSleeve) {
      // Tay dài: phủ kín màu áo toàn bộ cánh tay trên (áo khoác hơi rộng form hơn một chút)
      const sleeveW = topStyle === 'jacket' ? 36 : 32;
      upperG
        .roundRect(-sleeveW / 2, -12, sleeveW, 86, 14)
        .fill({ color: shirt })
        .stroke({ width: STROKE_W, color: OUTLINE });
    } else {
      // Áo cộc tay (t-shirt / polo): phần dưới lộ da bắp tay, phần trên là tay áo cộc gọn gàng
      upperG
        .roundRect(-14, 24, 28, 50, 12)
        .fill({ color: skin })
        .stroke({ width: STROKE_W, color: OUTLINE });
      upperG
        .roundRect(-18, -12, 36, 46, 13)
        .fill({ color: shirt })
        .stroke({ width: STROKE_W, color: OUTLINE });
      upperG
        .moveTo(-15, 27)
        .lineTo(15, 27)
        .stroke({ width: 2.5, color: 0xffffff, alpha: 0.25, cap: 'round' });
    }
    armPivot.addChild(upperG);

    const forearmPivot = new Container();
    forearmPivot.y = 66;

    const foreG = new Graphics();
    if (isLongSleeve) {
      // Tay áo dài phủ xuống gần cổ tay + bo cổ tay áo
      const foreW = topStyle === 'jacket' ? 34 : 30;
      foreG
        .roundRect(-foreW / 2, -8, foreW, 66, 12)
        .fill({ color: shirt })
        .stroke({ width: STROKE_W, color: OUTLINE });
      if (topStyle === 'jacket') {
        foreG
          .roundRect(-foreW / 2 + 1, 44, foreW - 2, 14, 6)
          .fill({ color: 0x0f172a, alpha: 0.24 })
          .stroke({ width: 3, color: OUTLINE });
      } else {
        foreG.moveTo(-13, 50).lineTo(13, 50).stroke({ width: 3, color: 0xffffff, alpha: 0.3 });
      }
    } else {
      foreG
        .roundRect(-14, -8, 28, 76, 12)
        .fill({ color: skin })
        .stroke({ width: STROKE_W, color: OUTLINE });
    }
    // Bàn tay tròn màu da
    foreG
      .circle(0, 68, 17)
      .fill({ color: skin })
      .stroke({ width: STROKE_W, color: OUTLINE });
    forearmPivot.addChild(foreG);

    const handAnchor = new Container();
    handAnchor.y = 68;
    forearmPivot.addChild(handAnchor);

    armPivot.addChild(forearmPivot);

    return { armPivot, forearmPivot, handAnchor };
  };

  const rightArm = buildArm(shoulderW);
  bodyPivot.addChild(rightArm.armPivot);

  // --- THÂN ÁO THEO ĐÚNG KIỂU TRANG PHỤC ---
  const torsoG = new Graphics();
  const drewExtraTop = drawExtraClassicTop({
    torsoG,
    backFlapContainer: backFlapLayer,
    topStyle,
    shoulderW,
    shirt,
    skin,
    accent,
    outline: OUTLINE,
    strokeW: STROKE_W,
  });
  if (drewExtraTop) {
    // Đã vẽ 1 trong 4 kiểu trang phục lịch sử/khoa học mở rộng
  } else if (topStyle === 'tank-top') {
    // Áo ba lỗ (áo may-ô): vai hở hai bên + cổ khoét tròn sâu lộ phần da ngực trên
    torsoG
      .roundRect(-shoulderW, -156, shoulderW * 2, 164, 24)
      .fill({ color: skin })
      .stroke({ width: STROKE_W, color: OUTLINE });
    torsoG
      .poly([
        -shoulderW + 14,
        -156,
        -shoulderW + 30,
        -156,
        -22,
        -122,
        22,
        -122,
        shoulderW - 30,
        -156,
        shoulderW - 14,
        -156,
        shoulderW - 8,
        -108,
        shoulderW,
        -100,
        shoulderW,
        8,
        -shoulderW,
        8,
        -shoulderW,
        -100,
        -shoulderW + 8,
        -108,
      ])
      .fill({ color: shirt })
      .stroke({ width: STROKE_W, color: OUTLINE, join: 'round' });
    // Đường gân dọc mảnh đặc trưng áo may-ô
    torsoG.moveTo(-18, -110).lineTo(-18, 0).stroke({ width: 2.5, color: 0x000000, alpha: 0.08 });
    torsoG.moveTo(18, -110).lineTo(18, 0).stroke({ width: 2.5, color: 0x000000, alpha: 0.08 });
  } else if (topStyle === 'jacket') {
    // Áo khoác ngoài chuẩn form: thân khoác hơi rộng + áo phông trắng bên trong + cổ bẻ hai vạt + bo gấu + 2 túi chéo
    const jacketW = shoulderW + 4;
    torsoG
      .roundRect(-jacketW, -164, jacketW * 2, 176, 26)
      .fill({ color: shirt })
      .stroke({ width: STROKE_W, color: OUTLINE });

    // Lớp áo phông trắng bên trong chạy thẳng gọn giữa ngực
    torsoG
      .rect(-20, -162, 40, 172)
      .fill({ color: 0xf8fafc })
      .stroke({ width: 3.5, color: OUTLINE });
    // Cổ tròn áo phông bên trong (dùng đường cong đóng kín, không dùng arc hở)
    torsoG
      .moveTo(-16, -162)
      .quadraticCurveTo(0, -142, 16, -162)
      .closePath()
      .fill({ color: skin })
      .stroke({ width: 3.5, color: OUTLINE, join: 'round' });

    // Đường khóa kéo dọc hai mép vạt áo khoác
    torsoG.moveTo(-20, -158).lineTo(-20, 8).stroke({ width: 4, color: accent });
    torsoG.moveTo(20, -158).lineTo(20, 8).stroke({ width: 4, color: accent });

    // Ve cổ áo khoác bẻ gọn hai bên
    torsoG
      .poly([-38, -164, -20, -164, -20, -126, -42, -140])
      .fill({ color: shirt })
      .stroke({ width: 4, color: OUTLINE, join: 'round' });
    torsoG
      .poly([38, -164, 20, -164, 20, -126, 42, -140])
      .fill({ color: shirt })
      .stroke({ width: 4, color: OUTLINE, join: 'round' });

    // 2 túi chéo gọn trên vạt trái & phải áo khoác
    torsoG
      .moveTo(-jacketW + 12, -46)
      .lineTo(-28, -32)
      .stroke({ width: 4.5, color: OUTLINE, cap: 'round' });
    torsoG
      .moveTo(jacketW - 12, -46)
      .lineTo(28, -32)
      .stroke({ width: 4.5, color: OUTLINE, cap: 'round' });

    // Bo gấu áo khoác hai bên đáy vạt
    torsoG
      .roundRect(-jacketW + 2, -6, jacketW - 22, 18, 8)
      .fill({ color: 0x0f172a, alpha: 0.22 })
      .stroke({ width: 3.5, color: OUTLINE });
    torsoG
      .roundRect(20, -6, jacketW - 22, 18, 8)
      .fill({ color: 0x0f172a, alpha: 0.22 })
      .stroke({ width: 3.5, color: OUTLINE });
  } else {
    // Thân áo cơ bản
    torsoG
      .roundRect(-shoulderW, -162, shoulderW * 2, 172, 26)
      .fill({ color: shirt })
      .stroke({ width: STROKE_W, color: OUTLINE });

    if (topStyle === 't-shirt') {
      // Cổ tròn áo phông cộc tay (đóng kín sạch sẽ, tuyệt đối không nối về gốc tọa độ)
      torsoG
        .moveTo(-24, -162)
        .quadraticCurveTo(0, -134, 24, -162)
        .closePath()
        .fill({ color: skin })
        .stroke({ width: 4, color: OUTLINE, join: 'round' });
      // Viền bo cổ áo phông mềm mại
      torsoG
        .moveTo(-28, -160)
        .quadraticCurveTo(0, -126, 28, -160)
        .stroke({ width: 4, color: 0x0f172a, alpha: 0.22, cap: 'round' });
      // Đường may gấu áo phông nhẹ ở đáy áo
      torsoG
        .moveTo(-shoulderW + 14, -2)
        .lineTo(shoulderW - 14, -2)
        .stroke({ width: 2.5, color: 0xffffff, alpha: 0.25, cap: 'round' });
    } else if (topStyle === 'polo') {
      // Cổ bẻ Polo + hàng 2 cúc ngắn
      torsoG.poly([-28, -160, -8, -134, 0, -148]).fill({ color: 0xf8fafc }).stroke({ width: 3.5, color: OUTLINE });
      torsoG.poly([28, -160, 8, -134, 0, -148]).fill({ color: 0xf8fafc }).stroke({ width: 3.5, color: OUTLINE });
      torsoG.moveTo(0, -146).lineTo(0, -104).stroke({ width: 3.5, color: OUTLINE });
      torsoG.circle(0, -126, 3.5).fill({ color: 0xf8fafc }).stroke({ width: 2, color: OUTLINE });
      torsoG.circle(0, -112, 3.5).fill({ color: 0xf8fafc }).stroke({ width: 2, color: OUTLINE });
    } else if (topStyle === 'dress-shirt') {
      // Cổ sơ mi công sở + hàng cúc dài giữa áo
      torsoG.poly([-28, -160, -10, -132, 0, -152]).fill({ color: 0xf8fafc }).stroke({ width: 3.5, color: OUTLINE });
      torsoG.poly([28, -160, 10, -132, 0, -152]).fill({ color: 0xf8fafc }).stroke({ width: 3.5, color: OUTLINE });
      torsoG.moveTo(0, -150).lineTo(0, 6).stroke({ width: 3, color: OUTLINE, alpha: 0.55 });
      for (let by = -124; by <= -24; by += 32) {
        torsoG.circle(0, by, 3.5).fill({ color: 0xf8fafc }).stroke({ width: 2, color: OUTLINE });
      }
    } else if (topStyle === 'ao-ba-ba') {
      // Áo bà ba Nam Bộ: cổ tròn gọn (đóng kín sạch) + hàng cúc giữa + 2 túi vuông lớn phía dưới
      torsoG
        .moveTo(-20, -162)
        .quadraticCurveTo(0, -140, 20, -162)
        .closePath()
        .fill({ color: skin })
        .stroke({ width: 3.5, color: OUTLINE, join: 'round' });
      torsoG.moveTo(0, -146).lineTo(0, 8).stroke({ width: 3, color: OUTLINE, alpha: 0.65 });
      for (let by = -126; by <= -14; by += 28) {
        torsoG.circle(0, by, 3.8).fill({ color: accent }).stroke({ width: 2, color: OUTLINE });
      }
      // 2 túi vuông đặc trưng áo bà ba
      torsoG
        .roundRect(-shoulderW + 12, -52, 34, 38, 6)
        .fill({ color: shirt })
        .stroke({ width: 3.5, color: OUTLINE });
      torsoG
        .roundRect(shoulderW - 46, -52, 34, 38, 6)
        .fill({ color: shirt })
        .stroke({ width: 3.5, color: OUTLINE });
    } else if (topStyle === 'ao-dai') {
      // Áo dài truyền thống Việt Nam: cổ đứng thanh lịch + đường khuy chéo + tà áo dài rũ qua gối
      torsoG
        .roundRect(-22, -172, 44, 22, 8)
        .fill({ color: shirt })
        .stroke({ width: 4, color: OUTLINE });
      // Đường viền cổ & khuy chéo sang phải
      torsoG
        .moveTo(0, -150)
        .quadraticCurveTo(22, -138, 36, -110)
        .stroke({ width: 3.5, color: accent, cap: 'round' });
      // Tà trước áo dài mềm mại rũ xuống quá gối
      torsoG
        .poly([-shoulderW + 12, -4, shoulderW - 12, -4, shoulderW - 4, 114, -shoulderW + 4, 114])
        .fill({ color: shirt })
        .stroke({ width: STROKE_W, color: OUTLINE, join: 'round' });
      // Điểm nhấn họa tiết hoa/viền nhỏ trên ngực áo dài
      torsoG.circle(-16, -98, 7).fill({ color: accent, alpha: 0.85 });
      torsoG.circle(-6, -86, 5).fill({ color: 0xfef08a, alpha: 0.9 });
    }
  }

  // Nếp đổ bóng nhẹ ở sườn áo
  if (topStyle !== 'jacket') {
    torsoG.roundRect(-shoulderW + 8, -142, 16, 134, 8).fill({ color: 0x000000, alpha: 0.09 });
  }

  // Phụ kiện vùng cổ & ngực: cà vạt, khăn choàng, khăn quàng đỏ học sinh!
  if (parts.accessory === 'tie') {
    torsoG
      .poly([-8, -138, 8, -138, 12, -55, 0, -38, -12, -55])
      .fill({ color: accent })
      .stroke({ width: 3.5, color: OUTLINE });
  } else if (parts.accessory === 'scarf') {
    torsoG
      .roundRect(-42, -164, 84, 28, 12)
      .fill({ color: accent })
      .stroke({ width: 4, color: OUTLINE });
    torsoG
      .roundRect(12, -142, 24, 68, 8)
      .fill({ color: accent })
      .stroke({ width: 4, color: OUTLINE });
  } else if (parts.accessory === 'red-scarf') {
    // Khăn quàng đỏ Đội viên Việt Nam
    torsoG
      .poly([-42, -158, 42, -158, 10, -124, -10, -124])
      .fill({ color: 0xdc2626 })
      .stroke({ width: 4, color: OUTLINE, join: 'round' });
    torsoG
      .poly([-10, -126, 2, -126, -4, -64, -22, -78])
      .fill({ color: 0xdc2626 })
      .stroke({ width: 3.5, color: OUTLINE, join: 'round' });
    torsoG
      .poly([0, -126, 12, -126, 22, -78, 4, -64])
      .fill({ color: 0xef4444 })
      .stroke({ width: 3.5, color: OUTLINE, join: 'round' });
    torsoG.circle(0, -126, 9).fill({ color: 0xb91c1c }).stroke({ width: 3, color: OUTLINE });
  }
  bodyPivot.addChild(torsoG);

  // --- CÁNH TAY TRÁI (VẼ PHÍA TRƯỚC THÂN) ---
  const leftArm = buildArm(-shoulderW);
  bodyPivot.addChild(leftArm.armPivot);

  // --- KHỚP ĐẦU & CỔ ---
  const headPivot = new Container();
  headPivot.y = -170;
  headPivot.scale.set(headScale);
  bodyPivot.addChild(headPivot);

  // Cổ + Đầu + Tai
  const headG = new Graphics();
  headG
    .roundRect(-18, -28, 36, 36, 10)
    .fill({ color: skin })
    .stroke({ width: STROKE_W, color: OUTLINE });
  headG
    .circle(-72, -84, 16)
    .fill({ color: skin })
    .stroke({ width: STROKE_W, color: OUTLINE });
  headG
    .circle(72, -84, 16)
    .fill({ color: skin })
    .stroke({ width: STROKE_W, color: OUTLINE });
  headG
    .roundRect(-72, -162, 144, 146, 62)
    .fill({ color: skin })
    .stroke({ width: STROKE_W, color: OUTLINE });

  // Má hồng (đậm hơn một chút ở lứa tuổi trẻ em cho dễ thương)
  const blushAlpha = ageGroup === 'kid' ? 0.28 : 0.16;
  headG.ellipse(-42, -62, 14, 8).fill({ color: 0xf43f5e, alpha: blushAlpha });
  headG.ellipse(42, -62, 14, 8).fill({ color: 0xf43f5e, alpha: blushAlpha });

  // Nếp nhăn tự nhiên theo độ tuổi (trung niên & người lớn tuổi)
  if (ageGroup === 'middle-aged' || ageGroup === 'senior') {
    const wrinkleAlpha = ageGroup === 'senior' ? 0.42 : 0.24;
    headG.moveTo(-26, -134).quadraticCurveTo(0, -138, 26, -134).stroke({ width: 2.5, color: OUTLINE, alpha: wrinkleAlpha, cap: 'round' });
    if (ageGroup === 'senior') {
      headG.moveTo(-20, -142).quadraticCurveTo(0, -146, 20, -142).stroke({ width: 2.2, color: OUTLINE, alpha: wrinkleAlpha, cap: 'round' });
      // Vết chân chim hiền hậu khóe mắt
      headG.moveTo(-54, -92).lineTo(-44, -88).stroke({ width: 2.2, color: OUTLINE, alpha: wrinkleAlpha, cap: 'round' });
      headG.moveTo(54, -92).lineTo(44, -88).stroke({ width: 2.2, color: OUTLINE, alpha: wrinkleAlpha, cap: 'round' });
      // Nếp cười hai bên má
      headG.moveTo(-42, -52).quadraticCurveTo(-36, -42, -32, -34).stroke({ width: 2.2, color: OUTLINE, alpha: wrinkleAlpha, cap: 'round' });
      headG.moveTo(42, -52).quadraticCurveTo(36, -42, 32, -34).stroke({ width: 2.2, color: OUTLINE, alpha: wrinkleAlpha, cap: 'round' });
    }
  }
  headPivot.addChild(headG);

  // Lớp khuôn mặt động (mắt, chân mày, mũi, râu ria, miệng lip-sync) vẽ lại sạch mỗi frame
  const faceLayer = new Graphics();
  headPivot.addChild(faceLayer);

  // Tóc mái phía trên đầu (10 kiểu tóc)
  const frontHair = new Graphics();
  switch (parts.hairStyle) {
    case 'short-neat':
      frontHair
        .roundRect(-76, -178, 152, 68, 34)
        .fill({ color: hair })
        .stroke({ width: STROKE_W, color: OUTLINE });
      break;
    case 'spiky':
      frontHair
        .poly([-74, -124, -64, -184, -28, -162, 0, -196, 30, -160, 66, -182, 74, -124])
        .fill({ color: hair })
        .stroke({ width: STROKE_W, color: OUTLINE });
      break;
    case 'bob':
      frontHair
        .moveTo(-78, -96)
        .bezierCurveTo(-80, -164, -46, -184, 0, -184)
        .bezierCurveTo(46, -184, 80, -164, 78, -96)
        .lineTo(60, -104)
        .quadraticCurveTo(28, -130, -12, -124)
        .lineTo(-22, -138)
        .quadraticCurveTo(-46, -124, -62, -104)
        .closePath()
        .fill({ color: hair })
        .stroke({ width: STROKE_W, color: OUTLINE, join: 'round' });
      frontHair
        .moveTo(-78, -106)
        .bezierCurveTo(-82, -62, -76, -24, -58, -16)
        .bezierCurveTo(-60, -48, -62, -78, -58, -108)
        .closePath()
        .fill({ color: hair })
        .stroke({ width: 4.5, color: OUTLINE, join: 'round' });
      frontHair
        .moveTo(78, -106)
        .bezierCurveTo(82, -62, 76, -24, 58, -16)
        .bezierCurveTo(60, -48, 62, -78, 58, -108)
        .closePath()
        .fill({ color: hair })
        .stroke({ width: 4.5, color: OUTLINE, join: 'round' });
      break;
    case 'long-straight':
      frontHair
        .moveTo(-77, -96)
        .bezierCurveTo(-78, -164, -44, -184, 0, -184)
        .bezierCurveTo(44, -184, 78, -164, 77, -96)
        .lineTo(62, -106)
        .quadraticCurveTo(32, -134, -14, -126)
        .lineTo(-24, -142)
        .quadraticCurveTo(-46, -126, -62, -106)
        .closePath()
        .fill({ color: hair })
        .stroke({ width: STROKE_W, color: OUTLINE, join: 'round' });
      frontHair
        .moveTo(-77, -108)
        .bezierCurveTo(-82, -52, -80, 4, -68, 42)
        .bezierCurveTo(-60, 4, -58, -48, -60, -106)
        .closePath()
        .fill({ color: hair })
        .stroke({ width: 4.5, color: OUTLINE, join: 'round' });
      frontHair
        .moveTo(77, -108)
        .bezierCurveTo(82, -52, 80, 4, 68, 42)
        .bezierCurveTo(60, 4, 58, -48, 60, -106)
        .closePath()
        .fill({ color: hair })
        .stroke({ width: 4.5, color: OUTLINE, join: 'round' });
      frontHair
        .moveTo(-36, -162)
        .quadraticCurveTo(0, -172, 36, -160)
        .stroke({ width: 5, color: 0xffffff, alpha: 0.16, cap: 'round' });
      break;
    case 'ponytail':
    case 'bun':
    case 'pigtails':
      frontHair
        .moveTo(-75, -104)
        .bezierCurveTo(-76, -164, -42, -182, 0, -182)
        .bezierCurveTo(42, -182, 76, -164, 75, -104)
        .lineTo(60, -112)
        .quadraticCurveTo(26, -134, -16, -126)
        .lineTo(-24, -140)
        .quadraticCurveTo(-48, -124, -60, -112)
        .closePath()
        .fill({ color: hair })
        .stroke({ width: STROKE_W, color: OUTLINE, join: 'round' });
      frontHair
        .moveTo(-32, -160)
        .quadraticCurveTo(0, -170, 32, -158)
        .stroke({ width: 4.5, color: 0xffffff, alpha: 0.16, cap: 'round' });
      break;
    case 'curly':
      for (let i = -3; i <= 3; i += 1) {
        frontHair
          .circle(i * 22, -156 - (i % 2 === 0 ? 12 : 0), 26)
          .fill({ color: hair })
          .stroke({ width: 4, color: OUTLINE });
      }
      break;
    case 'receding':
      // Tóc thưa / hói trán trung niên & ông lão: giữ hai mảng tóc mai bên thái dương + ít sợi mỏng trên đỉnh
      frontHair
        .ellipse(-66, -120, 18, 28)
        .fill({ color: hair })
        .stroke({ width: 4.5, color: OUTLINE });
      frontHair
        .ellipse(66, -120, 18, 28)
        .fill({ color: hair })
        .stroke({ width: 4.5, color: OUTLINE });
      frontHair
        .moveTo(-18, -164)
        .quadraticCurveTo(0, -176, 16, -162)
        .stroke({ width: 4.5, color: hair, cap: 'round' });
      break;
    case 'bald-cap':
      // Đầu trọc gọn bóng nhẹ (không vẽ mũ che nếu có phụ kiện khác)
      frontHair
        .moveTo(-26, -146)
        .quadraticCurveTo(-10, -154, 12, -148)
        .stroke({ width: 5, color: 0xffffff, alpha: 0.35, cap: 'round' });
      break;
  }
  headPivot.addChild(frontHair);

  // Phụ kiện trên đầu (kính cận, kính râm, mũ lưỡi trai, nón lá Việt Nam, mũ tai bèo, tai nghe)
  if (parts.accessory === 'glasses') {
    const accG = new Graphics();
    accG
      .roundRect(-56, -108, 44, 34, 10)
      .fill({ color: 0xffffff, alpha: 0.2 })
      .stroke({ width: 4.5, color: OUTLINE });
    accG
      .roundRect(12, -108, 44, 34, 10)
      .fill({ color: 0xffffff, alpha: 0.2 })
      .stroke({ width: 4.5, color: OUTLINE });
    accG.moveTo(-12, -92).lineTo(12, -92).stroke({ width: 4.5, color: OUTLINE });
    headPivot.addChild(accG);
  } else if (parts.accessory === 'sunglasses') {
    const accG = new Graphics();
    accG
      .roundRect(-58, -108, 48, 34, 10)
      .fill({ color: 0x0f172a, alpha: 0.92 })
      .stroke({ width: 4.5, color: OUTLINE });
    accG
      .roundRect(10, -108, 48, 34, 10)
      .fill({ color: 0x0f172a, alpha: 0.92 })
      .stroke({ width: 4.5, color: OUTLINE });
    accG.moveTo(-10, -94).lineTo(10, -94).stroke({ width: 5, color: OUTLINE });
    // Vệt sáng chéo trên tròng kính râm
    accG.moveTo(-48, -102).lineTo(-34, -84).stroke({ width: 3.5, color: 0xffffff, alpha: 0.38, cap: 'round' });
    accG.moveTo(20, -102).lineTo(34, -84).stroke({ width: 3.5, color: 0xffffff, alpha: 0.38, cap: 'round' });
    headPivot.addChild(accG);
  } else if (parts.accessory === 'cap') {
    const capG = new Graphics();
    capG
      .roundRect(-76, -182, 152, 48, 26)
      .fill({ color: accent })
      .stroke({ width: STROKE_W, color: OUTLINE });
    capG
      .roundRect(10, -148, 84, 18, 9)
      .fill({ color: accent })
      .stroke({ width: STROKE_W, color: OUTLINE });
    headPivot.addChild(capG);
  } else if (parts.accessory === 'non-la') {
    // Nón lá Việt Nam hình chóp vàng rơm + vòng nan tre + quai nón vòng qua cằm
    const nonG = new Graphics();
    // Quai nón màu accent vòng nhẹ dưới cằm
    nonG
      .moveTo(-58, -138)
      .quadraticCurveTo(-56, -24, 0, -10)
      .quadraticCurveTo(56, -24, 58, -138)
      .stroke({ width: 4.5, color: accent, alpha: 0.9 });
    // Thân chóp nón lá rộng che nắng
    nonG
      .poly([0, -248, 128, -132, 0, -118, -128, -132])
      .fill({ color: 0xfde68a })
      .stroke({ width: STROKE_W, color: OUTLINE, join: 'round' });
    // Các vòng nan tre ngang
    nonG.moveTo(-42, -206).quadraticCurveTo(0, -198, 42, -206).stroke({ width: 3, color: 0xd97706, alpha: 0.55 });
    nonG.moveTo(-78, -174).quadraticCurveTo(0, -162, 78, -174).stroke({ width: 3, color: 0xd97706, alpha: 0.55 });
    nonG.moveTo(-108, -146).quadraticCurveTo(0, -132, 108, -146).stroke({ width: 3, color: 0xd97706, alpha: 0.55 });
    headPivot.addChild(nonG);
  } else if (parts.accessory === 'bucket-hat') {
    // Mũ tai bèo / mũ vải đi nắng quen thuộc
    const hatG = new Graphics();
    hatG
      .poly([-58, -148, -46, -194, 46, -194, 58, -148])
      .fill({ color: accent })
      .stroke({ width: STROKE_W, color: OUTLINE, join: 'round' });
    hatG
      .poly([-94, -126, -56, -152, 56, -152, 94, -126, 0, -134])
      .fill({ color: accent })
      .stroke({ width: STROKE_W, color: OUTLINE, join: 'round' });
    hatG.moveTo(-54, -154).lineTo(54, -154).stroke({ width: 4, color: OUTLINE });
    headPivot.addChild(hatG);
  } else if (parts.accessory === 'headset') {
    const hsG = new Graphics();
    hsG.moveTo(-78, -110).arc(0, -110, 78, Math.PI, 0).stroke({ width: 9, color: accent });
    hsG.roundRect(-84, -106, 20, 44, 8).fill({ color: OUTLINE });
    hsG.roundRect(64, -106, 20, 44, 8).fill({ color: OUTLINE });
    headPivot.addChild(hsG);
  } else {
    drawExtraHeadAccessory({
      headPivot,
      accessory: parts.accessory,
      headRadius: 72,
      headCenterY: -90,
      eyeY: -94,
      accent,
      hair,
      outline: OUTLINE,
      strokeW: STROKE_W,
    });
  }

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
    baseBodyY: -175,
    actorContent,
    stickerFilter,
  };
}

function rotate2D(x: number, y: number, rad: number): { x: number; y: number } {
  const c = Math.cos(rad);
  const s = Math.sin(rad);
  return { x: x * c - y * s, y: x * s + y * c };
}

/**
 * Tính tọa độ sân khấu (world space của actorsLayer) chính xác 100% của bàn tay nhân vật
 * bằng động học thuận 2D thuần (tương thích cả headless test không cần render WebGL).
 */
export function computeHandStagePosition(
  view: CharacterRigView,
  hand: 'right' | 'left' = 'right',
): { x: number; y: number } {
  const armPivot = hand === 'left' ? view.leftArmPivot : view.rightArmPivot;
  const forearmPivot = hand === 'left' ? view.leftForearmPivot : view.rightForearmPivot;
  const handAnchor = hand === 'left' ? view.leftHandAnchor : view.rightHandAnchor;

  const p1 = rotate2D(handAnchor.x, handAnchor.y, forearmPivot.rotation);
  const p2 = rotate2D(p1.x + forearmPivot.x, p1.y + forearmPivot.y, armPivot.rotation);
  const p3 = rotate2D(p2.x + armPivot.x, p2.y + armPivot.y, view.bodyPivot.rotation);
  const localX = p3.x + view.bodyPivot.x;
  const localY = p3.y + view.bodyPivot.y;

  const scaledX = localX * view.root.scale.x;
  const scaledY = localY * view.root.scale.y;
  const worldOffset = rotate2D(scaledX, scaledY, view.root.rotation);
  return {
    x: view.root.x + worldOffset.x,
    y: view.root.y + worldOffset.y,
  };
}

/** Áp dụng trực tiếp dữ liệu góc khớp của tư thế lên rig */
export function applyPoseData(view: CharacterRigView, pose: PoseData): void {
  view.bodyPivot.y = (view.baseBodyY ?? -175) + pose.torsoY;
  view.bodyPivot.rotation = pose.torsoRot;
  view.headPivot.rotation = pose.headRot;
  view.backHairPivot.rotation = pose.headRot * 0.65;
  view.leftArmPivot.rotation = pose.leftArmRot;
  view.rightArmPivot.rotation = pose.rightArmRot;
  view.leftForearmPivot.rotation = pose.leftForearmRot;
  view.rightForearmPivot.rotation = pose.rightForearmRot;
  view.leftLegPivot.rotation = pose.leftLegRot;
  view.rightLegPivot.rotation = pose.rightLegRot;
}

export function applyPose(view: CharacterRigView, poseA: Pose, poseB: Pose, t: number): void {
  const blended = interpolatePose(POSES[poseA], POSES[poseB], t);
  applyPoseData(view, blended);
}

/** Vẽ phần râu ria nằm hài hòa quanh miệng (không che khẩu hình lip-sync) */
function drawFacialHair(g: Graphics, facialHair: FacialHair, hairColor: number): void {
  if (facialHair === 'none') return;

  switch (facialHair) {
    case 'stubble': {
      // Bóng râu lún phún ôm sát đường hàm & cằm (khép kín tuyệt đối, không lan lên má/mắt)
      g.moveTo(-50, -52)
        .bezierCurveTo(-48, -22, -24, -17, 0, -17)
        .bezierCurveTo(24, -17, 48, -22, 50, -52)
        .lineTo(38, -52)
        .quadraticCurveTo(28, -32, 0, -32)
        .quadraticCurveTo(-28, -32, -38, -52)
        .closePath()
        .fill({ color: hairColor, alpha: 0.18 });
      // Bóng râu nhẹ phía trên môi
      g.roundRect(-20, -66, 40, 8, 4).fill({ color: hairColor, alpha: 0.14 });
      const dots = [
        [-34, -36], [-24, -28], [-12, -23], [0, -22], [12, -23], [24, -28], [34, -36],
        [-42, -44], [42, -44], [-14, -62], [-5, -62], [5, -62], [14, -62],
      ];
      for (const [dx, dy] of dots) {
        g.circle(dx!, dy!, 1.9).fill({ color: hairColor, alpha: 0.52 });
      }
      break;
    }

    case 'mustache': {
      // Ria mép chú / bác kiểu Việt Nam rõ nét phía trên môi
      g.moveTo(0, -64)
        .quadraticCurveTo(-18, -70, -32, -57)
        .quadraticCurveTo(-16, -54, 0, -58)
        .quadraticCurveTo(16, -54, 32, -57)
        .quadraticCurveTo(18, -70, 0, -64)
        .closePath()
        .fill({ color: hairColor })
        .stroke({ width: 3.5, color: OUTLINE, join: 'round' });
      break;
    }

    case 'goatee': {
      // Ria mép + chòm râu cằm gọn
      g.moveTo(0, -64)
        .quadraticCurveTo(-16, -69, -28, -58)
        .quadraticCurveTo(-12, -55, 0, -59)
        .quadraticCurveTo(12, -55, 28, -58)
        .quadraticCurveTo(16, -69, 0, -64)
        .closePath()
        .fill({ color: hairColor })
        .stroke({ width: 3, color: OUTLINE, join: 'round' });
      g.poly([-18, -34, 18, -34, 10, -10, 0, -6, -10, -10])
        .fill({ color: hairColor })
        .stroke({ width: 3.5, color: OUTLINE, join: 'round' });
      break;
    }

    case 'full-beard': {
      // Râu quai nón ôm gọn hàm & cằm, chừa vùng miệng ở giữa
      g.moveTo(-66, -74)
        .bezierCurveTo(-70, -24, -40, -6, 0, -6)
        .bezierCurveTo(40, -6, 70, -24, 66, -74)
        .lineTo(54, -74)
        .bezierCurveTo(52, -40, 32, -30, 0, -30)
        .bezierCurveTo(-32, -30, -52, -40, -54, -74)
        .closePath()
        .fill({ color: hairColor })
        .stroke({ width: 4, color: OUTLINE, join: 'round' });
      // Ria mép đi kèm râu quai nón
      g.moveTo(0, -65)
        .quadraticCurveTo(-18, -70, -32, -58)
        .quadraticCurveTo(-14, -55, 0, -59)
        .quadraticCurveTo(14, -55, 32, -58)
        .quadraticCurveTo(18, -70, 0, -65)
        .closePath()
        .fill({ color: hairColor })
        .stroke({ width: 3, color: OUTLINE, join: 'round' });
      break;
    }

    case 'long-beard': {
      // Râu dài hiền hậu của ông lão / cụ ông rủ dài qua cằm
      g.moveTo(-58, -68)
        .bezierCurveTo(-60, -10, -40, 44, 0, 56)
        .bezierCurveTo(40, 44, 60, -10, 58, -68)
        .lineTo(44, -68)
        .bezierCurveTo(42, -36, 26, -30, 0, -30)
        .bezierCurveTo(-26, -30, -42, -36, -44, -68)
        .closePath()
        .fill({ color: hairColor })
        .stroke({ width: 4, color: OUTLINE, join: 'round' });
      // Sợi râu tạo khối nhẹ
      g.moveTo(-14, -18).lineTo(-10, 34).stroke({ width: 3, color: 0xffffff, alpha: 0.22, cap: 'round' });
      g.moveTo(14, -18).lineTo(10, 34).stroke({ width: 3, color: 0xffffff, alpha: 0.22, cap: 'round' });
      // Ria mép rậm phía trên môi
      g.moveTo(0, -66)
        .quadraticCurveTo(-22, -72, -38, -56)
        .quadraticCurveTo(-16, -54, 0, -59)
        .quadraticCurveTo(16, -54, 38, -56)
        .quadraticCurveTo(22, -72, 0, -66)
        .closePath()
        .fill({ color: hairColor })
        .stroke({ width: 3.5, color: OUTLINE, join: 'round' });
      break;
    }
  }
}

/** Vẽ mắt, chân mày (7 cảm xúc), râu ria và miệng (5 khẩu hình lip-sync) */
function drawFace(
  g: Graphics,
  emotion: Emotion,
  mouthShape: MouthShape,
  isBlinking: boolean,
  facialHair: FacialHair,
  hairColor: number,
  ageGroup: AgeGroup,
  gazeOffset?: { x: number; y: number },
): void {
  g.clear();

  // 1. Mắt trái & phải (có dịch chuyển con ngươi theo hướng nhìn gazeYawRad/gazePitchRad)
  const eyeY = -92;
  const eyeOffsets = [-28, 28];
  const gx = Math.max(-5, Math.min(5, gazeOffset?.x ?? 0));
  const gy = Math.max(-4, Math.min(4, gazeOffset?.y ?? 0));
  for (const ex of eyeOffsets) {
    if (isBlinking || emotion === 'happy') {
      if (emotion === 'happy' && !isBlinking) {
        g.moveTo(ex - 12, eyeY + 2)
          .quadraticCurveTo(ex, eyeY - 12, ex + 12, eyeY + 2)
          .stroke({ width: 5, color: OUTLINE, cap: 'round' });
      } else {
        g.moveTo(ex - 12, eyeY).lineTo(ex + 12, eyeY).stroke({ width: 5, color: OUTLINE, cap: 'round' });
      }
    } else {
      const r = emotion === 'surprised' ? 11 : ageGroup === 'kid' ? 9.8 : 8.5;
      g.circle(ex + gx, eyeY + gy, r).fill({ color: OUTLINE });
      g.circle(ex + 3 + gx, eyeY - 3 + gy, 2.8).fill({ color: 0xffffff });
    }
  }

  // 2. Chân mày theo 7 cảm xúc (lông mày rậm bạc hơn với người lớn tuổi)
  const browY = -114;
  const browColor = ageGroup === 'senior' ? hairColor : OUTLINE;
  const browWidth = ageGroup === 'senior' ? 6 : 4.8;
  switch (emotion) {
    case 'angry':
      g.moveTo(-44, browY - 5).lineTo(-14, browY + 6).stroke({ width: browWidth, color: browColor, cap: 'round' });
      g.moveTo(44, browY - 5).lineTo(14, browY + 6).stroke({ width: browWidth, color: browColor, cap: 'round' });
      break;
    case 'sad':
    case 'worried':
      g.moveTo(-44, browY + 6).lineTo(-14, browY - 5).stroke({ width: browWidth, color: browColor, cap: 'round' });
      g.moveTo(44, browY + 6).lineTo(14, browY - 5).stroke({ width: browWidth, color: browColor, cap: 'round' });
      break;
    case 'surprised':
      g.moveTo(-42, browY - 8).quadraticCurveTo(-28, browY - 16, -14, browY - 8).stroke({ width: browWidth, color: browColor, cap: 'round' });
      g.moveTo(14, browY - 8).quadraticCurveTo(28, browY - 16, 42, browY - 8).stroke({ width: browWidth, color: browColor, cap: 'round' });
      break;
    case 'thinking':
      g.moveTo(-42, browY - 6).lineTo(-14, browY - 2).stroke({ width: browWidth, color: browColor, cap: 'round' });
      g.moveTo(14, browY + 2).lineTo(42, browY + 2).stroke({ width: browWidth, color: browColor, cap: 'round' });
      break;
    default:
      g.moveTo(-42, browY).quadraticCurveTo(-28, browY - 5, -14, browY).stroke({ width: browWidth, color: browColor, cap: 'round' });
      g.moveTo(14, browY).quadraticCurveTo(28, browY - 5, 42, browY).stroke({ width: browWidth, color: browColor, cap: 'round' });
      break;
  }

  // 3. Râu ria vẽ phía dưới miệng để miệng luôn nổi rõ khi nói
  drawFacialHair(g, facialHair, hairColor);

  // 4. Mũi nhỏ gọn
  g.moveTo(0, -82).lineTo(-4, -71).lineTo(4, -70).stroke({ width: 3.5, color: OUTLINE, cap: 'round', join: 'round' });

  // 5. Miệng theo 5 khẩu hình lip-sync + sắc thái cảm xúc
  const mouthY = -48;
  switch (mouthShape) {
    case 'closed':
      if (emotion === 'happy') {
        g.moveTo(-18, mouthY - 2).quadraticCurveTo(0, mouthY + 14, 18, mouthY - 2).stroke({ width: 4.5, color: OUTLINE, cap: 'round' });
      } else if (emotion === 'sad' || emotion === 'worried' || emotion === 'angry') {
        g.moveTo(-16, mouthY + 6).quadraticCurveTo(0, mouthY - 8, 16, mouthY + 6).stroke({ width: 4.5, color: OUTLINE, cap: 'round' });
      } else {
        g.moveTo(-15, mouthY).lineTo(15, mouthY).stroke({ width: 4.5, color: OUTLINE, cap: 'round' });
      }
      break;
    case 'small':
      g.ellipse(0, mouthY, 12, 6).fill({ color: 0x7f1d1d }).stroke({ width: 4, color: OUTLINE });
      break;
    case 'medium':
      g.roundRect(-16, mouthY - 8, 32, 18, 8).fill({ color: 0x7f1d1d }).stroke({ width: 4, color: OUTLINE });
      g.rect(-12, mouthY - 6, 24, 5).fill({ color: 0xffffff });
      break;
    case 'round':
      g.circle(0, mouthY + 2, 13).fill({ color: 0x7f1d1d }).stroke({ width: 4, color: OUTLINE });
      break;
    case 'wide':
      g.roundRect(-22, mouthY - 10, 44, 24, 10).fill({ color: 0x7f1d1d }).stroke({ width: 4, color: OUTLINE });
      g.rect(-17, mouthY - 8, 34, 6).fill({ color: 0xffffff });
      g.ellipse(0, mouthY + 10, 12, 5).fill({ color: 0xfb7185 });
      break;
  }
}

const MOUTH_EMPHASIS: Record<MouthShape, number> = {
  closed: 0,
  small: 0.35,
  medium: 0.65,
  round: 0.8,
  wide: 1.0,
};

interface EmotionBodyMod {
  torsoY: number;
  torsoRot: number;
  headRot: number;
  gestureScale: number;
  nodScale: number;
}

function getEmotionBodyMod(emotion: Emotion): EmotionBodyMod {
  switch (emotion) {
    case 'happy':
      return { torsoY: -2.5, torsoRot: 0.01, headRot: -0.02, gestureScale: 1.15, nodScale: 1.15 };
    case 'angry':
      return { torsoY: 3, torsoRot: 0.045, headRot: 0.055, gestureScale: 1.25, nodScale: 1.2 };
    case 'sad':
      return { torsoY: 5, torsoRot: 0.025, headRot: 0.11, gestureScale: 0.38, nodScale: 0.45 };
    case 'worried':
      return { torsoY: 3.5, torsoRot: 0.015, headRot: 0.075, gestureScale: 0.55, nodScale: 0.6 };
    case 'surprised':
      return { torsoY: -5.5, torsoRot: -0.02, headRot: -0.065, gestureScale: 1.1, nodScale: 0.9 };
    case 'thinking':
      return { torsoY: 1, torsoRot: -0.015, headRot: -0.03, gestureScale: 0.35, nodScale: 0.5 };
    case 'neutral':
    default:
      return { torsoY: 0, torsoRot: 0, headRot: 0, gestureScale: 0.9, nodScale: 0.85 };
  }
}

/** Cập nhật hoàn toàn tất định tư thế, nhịp thở, cảm xúc cơ thể, ngữ điệu nói và khẩu hình của nhân vật */
export function updateCharacterView(
  view: CharacterRigView,
  params: {
    pose: Pose;
    prevPose?: Pose;
    poseBlend?: number;
    emotion: Emotion;
    mouthShape: MouthShape;
    timeMs: number;
    isSpeaking: boolean;
    isListening?: boolean;
    listenerLookBias?: number;
    facing: 'left' | 'right';
    walkBlend?: number;
    /** When true (e.g. sticker-diorama-25d), snap pose transitions crisply on beat without sluggish interpolation lag */
    snappyTransitions?: boolean;
    /** Head/eye horizontal gaze yaw in radians (from GazeController) */
    gazeYawRad?: number;
    /** Head/eye vertical gaze pitch in radians (from GazeController) */
    gazePitchRad?: number;
    /** Optional 2-bone IK arm reach override for right arm */
    ikRightArm?: { shoulderRot: number; forearmRot: number; blend?: number };
    /** Optional 2-bone IK arm reach override for left arm */
    ikLeftArm?: { shoulderRot: number; forearmRot: number; blend?: number };
    /** Explicit seated flag (from sit anchor) to reinforce seated hip/leg readability */
    isSeated?: boolean;
  },
): void {
  const idle = computeDeterministicIdle(view.character.seed, params.timeMs);
  const isWalking =
    params.walkBlend !== undefined || params.pose === 'walk-1' || params.pose === 'walk-2';

  // Nội suy mượt 30fps hoặc chuyển tư thế dứt khoát theo nhịp beat khi bật snappyTransitions
  const effectivePoseBlend =
    params.poseBlend !== undefined && params.snappyTransitions
      ? params.poseBlend >= 0.18
        ? 1
        : Math.min(1, params.poseBlend / 0.18)
      : params.poseBlend;
  const effectivePoseKey: Pose = params.isSeated && !isWalking ? 'sit' : params.pose;
  const basePose: PoseData =
    params.walkBlend !== undefined
      ? interpolatePose(POSES['walk-1'], POSES['walk-2'], params.walkBlend)
      : params.prevPose && effectivePoseBlend !== undefined && effectivePoseBlend < 1
        ? interpolatePose(POSES[params.prevPose], POSES[effectivePoseKey], effectivePoseBlend)
        : POSES[effectivePoseKey];

  const emoMod = getEmotionBodyMod(params.emotion);
  const emphasis = params.isSpeaking ? Math.max(0.32, MOUTH_EMPHASIS[params.mouthShape]) : 0;
  const speechDrive = emphasis * emoMod.gestureScale;
  const primaryWave = idle.talkGestureWave * speechDrive;
  const accentWave = idle.secondaryWave * speechDrive;

  // Phản ứng tự nhiên khi lắng nghe & chuyển trọng tâm nhẹ ở trạng thái nghỉ (loại bỏ dáng A-pose cứng)
  const timeSec = params.timeMs / 1000;
  const seedPhase = ((view.character.seed * 73) % 628) / 100;
  const listenerNod =
    params.isListening && !params.isSpeaking && !isWalking
      ? Math.max(0, Math.sin(timeSec * 1.45 + seedPhase) - 0.55) * 0.11 +
        (params.listenerLookBias ?? 0) * 0.04
      : 0;
  const listenerWeightShift =
    params.isListening && !params.isSpeaking && !isWalking
      ? Math.sin(timeSec * 0.85 + seedPhase) * 0.016
      : !isWalking && effectivePoseKey === 'idle'
        ? Math.sin(timeSec * 0.62 + seedPhase) * 0.014
        : 0;

  // GazeController: hướng đầu & ánh mắt nhẹ nhàng về phía vật thể hoặc người đối thoại
  const gazeYaw = Math.max(-0.85, Math.min(0.85, params.gazeYawRad ?? 0));
  const gazePitch = Math.max(-0.55, Math.min(0.55, params.gazePitchRad ?? 0));
  const gazeHeadTilt = -gazePitch * 0.28 + gazeYaw * 0.08;

  // Nhịp gật đầu tinh tế theo ngữ điệu khi nói (khớp độ mở khẩu hình + sóng điều hòa)
  const headCadence = params.isSpeaking
    ? (idle.talkGestureWave * 0.24 + idle.secondaryWave * 0.16) * emoMod.nodScale * emphasis
    : idle.secondaryWave * 0.1 + listenerNod;

  let torsoY = basePose.torsoY + idle.breatheY + (isWalking ? 0 : emoMod.torsoY) - emphasis * 1.5;
  let torsoRot =
    basePose.torsoRot + (isWalking ? 0 : emoMod.torsoRot) + accentWave * 0.1 + listenerWeightShift;
  let headRot = basePose.headRot + emoMod.headRot + headCadence + gazeHeadTilt;
  let leftArmRot = basePose.leftArmRot;
  let rightArmRot = basePose.rightArmRot;
  let leftForearmRot = basePose.leftForearmRot;
  let rightForearmRot = basePose.rightForearmRot;

  // Giữ chuẩn logic giải phẫu & ngữ điệu cho từng nhóm tư thế cụ thể (biên độ gọn, không vung tay cứng/loạn)
  if (isWalking) {
    // Đang bước/chạy: bảo toàn sải chân & đánh tay tự nhiên, thêm nhún nhịp bước nhẹ
    if (params.walkBlend !== undefined) {
      torsoY += -Math.sin(params.walkBlend * Math.PI) * 5.0;
    }
  } else if (effectivePoseKey === 'think') {
    // Chống cằm suy nghĩ: giữ chặt tay trái ở đúng cằm, chỉ rung rất nhẹ theo nhịp thở/gật đầu
    leftArmRot += idle.breatheY * 0.005;
    leftForearmRot -= idle.breatheY * 0.005;
    rightArmRot += accentWave * 0.2;
  } else if (effectivePoseKey === 'point') {
    // Chỉ tay giải thích: giữ thẳng hướng chỉ, thêm nhịp nhấn cổ tay/cẳng tay gọn theo ngữ điệu
    rightArmRot += primaryWave * 0.22;
    rightForearmRot += accentWave * 0.34 - emphasis * 0.05;
    leftArmRot -= accentWave * 0.26;
    leftForearmRot += accentWave * 0.3;
  } else if (effectivePoseKey === 'shrug') {
    // Nhún vai: nhún đều hai tay và vai nhịp nhàng theo sắc thái bối rối
    const shrugPulse = primaryWave * 0.42;
    leftArmRot += shrugPulse;
    rightArmRot -= shrugPulse;
    leftForearmRot += accentWave * 0.48;
    rightForearmRot -= accentWave * 0.48;
  } else if (effectivePoseKey === 'wave') {
    // Vẫy tay chào sôi nổi nhưng tự nhiên, cổ tay/cẳng tay phải lắc nhịp đều
    const waveOsc = Math.sin(timeSec * 8.4 + seedPhase) * 0.42;
    rightArmRot += Math.sin(timeSec * 4.2 + seedPhase) * 0.08;
    rightForearmRot += waveOsc;
    leftArmRot += idle.breatheY * 0.008;
  } else if (effectivePoseKey === 'cheer') {
    // Ăn mừng giơ hai tay hân hoan
    const cheerBounce = Math.sin(timeSec * 7.2 + seedPhase);
    torsoY -= Math.abs(cheerBounce) * 7;
    leftArmRot += cheerBounce * 0.14;
    rightArmRot -= cheerBounce * 0.14;
    leftForearmRot += cheerBounce * 0.12;
    rightForearmRot -= cheerBounce * 0.12;
  } else if (
    effectivePoseKey === 'hold' ||
    effectivePoseKey === 'throw-windup' ||
    effectivePoseKey === 'throw' ||
    effectivePoseKey === 'crouch-pickup'
  ) {
    // Tư thế cầm vật thể / lấy đà / ném / cúi nhặt: giữ tay cầm ổn định, chỉ thở nhẹ
    rightArmRot += idle.breatheY * 0.006;
    rightForearmRot += idle.breatheY * 0.005;
    leftArmRot += accentWave * 0.18;
  } else {
    // talk / idle / sit: cử chỉ mở tay mềm mại, tự nhiên theo ngữ điệu lời thoại & cảm xúc
    rightArmRot += primaryWave * 0.65 - emphasis * 0.055;
    rightForearmRot += primaryWave * 0.56 + accentWave * 0.65 - emphasis * 0.08;
    leftArmRot -= primaryWave * 0.42 - emphasis * 0.035;
    leftForearmRot -= primaryWave * 0.38 - accentWave * 0.52;
    if (!params.isSpeaking) {
      // Thả lỏng nhẹ hai cánh tay theo nhịp thở khi nghỉ/lắng nghe
      leftArmRot += idle.breatheY * 0.01;
      rightArmRot -= idle.breatheY * 0.008;
      leftForearmRot += Math.sin(timeSec * 0.9 + seedPhase) * 0.03;
    }
  }

  // Áp dụng góc 2-bone IK khi nhân vật đang chạm/cầm/dùng đạo cụ trong bối cảnh
  if (params.ikRightArm && Number.isFinite(params.ikRightArm.shoulderRot) && Number.isFinite(params.ikRightArm.forearmRot)) {
    const b = Math.max(0, Math.min(1, params.ikRightArm.blend ?? 1));
    rightArmRot = rightArmRot + (params.ikRightArm.shoulderRot - rightArmRot) * b;
    rightForearmRot = rightForearmRot + (params.ikRightArm.forearmRot - rightForearmRot) * b;
  }
  if (params.ikLeftArm && Number.isFinite(params.ikLeftArm.shoulderRot) && Number.isFinite(params.ikLeftArm.forearmRot)) {
    const b = Math.max(0, Math.min(1, params.ikLeftArm.blend ?? 1));
    leftArmRot = leftArmRot + (params.ikLeftArm.shoulderRot - leftArmRot) * b;
    leftForearmRot = leftForearmRot + (params.ikLeftArm.forearmRot - leftForearmRot) * b;
  }

  // Giới hạn góc khớp giải phẫu để cẳng tay không bẻ ngược bất thường khi cảm xúc mạnh
  leftForearmRot = Math.max(-2.15, Math.min(2.15, leftForearmRot));
  rightForearmRot = Math.max(-2.15, Math.min(2.15, rightForearmRot));

  const finalPose: PoseData = {
    torsoY,
    torsoRot,
    headRot,
    leftArmRot,
    rightArmRot,
    leftForearmRot,
    rightForearmRot,
    leftLegRot: basePose.leftLegRot,
    rightLegRot: basePose.rightLegRot,
  };

  applyPoseData(view, finalPose);

  const gazeOffset = {
    x: (params.facing === 'left' ? -1 : 1) * gazeYaw * 5.2,
    y: -gazePitch * 5.0,
  };
  const rigStyle = view.character.rigStyle ?? 'classic';
  if (rigStyle === 'stick-sticker') {
    drawStickStickerFace(
      view.faceLayer,
      params.emotion,
      params.mouthShape,
      idle.isBlinking,
      view.character.parts.facialHair ?? 'none',
      hexToNum(view.character.palette.hair),
      gazeOffset,
    );
  } else if (rigStyle === 'chibi') {
    drawChibiFace(view.faceLayer, params.emotion, params.mouthShape, idle.isBlinking, gazeOffset);
  } else if (rigStyle === 'flat-minimal') {
    drawFlatMinimalFace(
      view.faceLayer,
      params.emotion,
      params.mouthShape,
      idle.isBlinking,
      view.character.parts.facialHair ?? 'none',
      hexToNum(view.character.palette.hair),
      gazeOffset,
    );
  } else {
    drawFace(
      view.faceLayer,
      params.emotion,
      params.mouthShape,
      idle.isBlinking,
      view.character.parts.facialHair ?? 'none',
      hexToNum(view.character.palette.hair),
      view.character.ageGroup ?? 'adult',
      gazeOffset,
    );
  }

  const scaleMag = view.effectiveHeightScale;
  view.root.scale.set(params.facing === 'left' ? -scaleMag : scaleMag, scaleMag);
}
