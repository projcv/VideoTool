import { Container, Graphics } from 'pixi.js';
import type { Character, Emotion, MouthShape, Pose } from '../shared/schemas';
import { computeDeterministicIdle, interpolatePose, POSES, type PoseData } from './poses';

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
  rightArmPivot: Container;
  rightForearmPivot: Container;
  leftLegPivot: Container;
  rightLegPivot: Container;
  character: Character;
}

/** Dựng cây khung xương vector PixiJS v8 với điểm khớp (pivot) đặt đúng khớp cổ/vai/khuỷu/hông */
export function buildCharacterView(character: Character): CharacterRigView {
  const root = new Container();
  const { palette, proportions, parts } = character;

  const skin = hexToNum(palette.skin);
  const hair = hexToNum(palette.hair);
  const shirt = hexToNum(palette.shirt);
  const pants = hexToNum(palette.pants);
  const shoes = hexToNum(palette.shoes);
  const accent = hexToNum(palette.accent);

  const shoulderW = Math.round(58 * proportions.shoulderScale);

  // Bóng chân tiếp đất cố định dưới bàn chân
  const shadow = new Graphics();
  shadow.ellipse(0, 0, 82, 18).fill({ color: 0x0f172a, alpha: 0.22 });
  root.addChild(shadow);

  // Khớp thân trên gốc đặt ở hông (y = -175 so với mặt đất)
  const bodyPivot = new Container();
  bodyPivot.y = -175;
  root.addChild(bodyPivot);

  // Lớp tóc dài phía sau đặt ở đáy cùng của bodyPivot để luôn nằm SAU thân áo, vai và cổ
  const backHairPivot = new Container();
  backHairPivot.y = -170;
  backHairPivot.scale.set(proportions.headScale);
  bodyPivot.addChild(backHairPivot);

  if (parts.hairStyle === 'long-straight') {
    const backHair = new Graphics();
    // Dáng tóc dài suôn thẳng rũ qua vai xuống lưng (mở nhẹ ở đuôi tóc)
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
    // Ánh bóng tóc thẳng nhẹ để tách lớp rõ trên nền tối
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
    // Đuôi ngựa rủ mềm phía sau vai trái
    backHair
      .moveTo(-54, -124)
      .bezierCurveTo(-116, -118, -128, -22, -96, 48)
      .quadraticCurveTo(-72, 22, -62, -32)
      .bezierCurveTo(-56, -72, -46, -104, -54, -124)
      .closePath()
      .fill({ color: hair })
      .stroke({ width: STROKE_W, color: OUTLINE, join: 'round' });
    // Dây buộc tóc điểm nhấn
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
  }

  // --- CHÂN TRÁI & PHẢI ---
  const buildLeg = (offsetX: number): Container => {
    const legPivot = new Container();
    legPivot.x = offsetX;
    legPivot.y = 0;

    const legG = new Graphics();
    legG
      .roundRect(-19, -4, 38, 152, 16)
      .fill({ color: pants })
      .stroke({ width: STROKE_W, color: OUTLINE });
    // Giày
    legG
      .roundRect(-22, 138, 52, 30, 12)
      .fill({ color: shoes })
      .stroke({ width: STROKE_W, color: OUTLINE });
    // Viền đế giày trắng
    legG.roundRect(-18, 158, 44, 7, 3).fill({ color: 0xf8fafc });

    legPivot.addChild(legG);
    return legPivot;
  };

  const leftLegPivot = buildLeg(-24);
  const rightLegPivot = buildLeg(24);
  bodyPivot.addChild(leftLegPivot, rightLegPivot);

  // --- CÁNH TAY PHẢI (VẼ PHÍA SAU THÂN) ---
  const buildArm = (offsetX: number): { armPivot: Container; forearmPivot: Container } => {
    const armPivot = new Container();
    armPivot.x = offsetX;
    armPivot.y = -138;

    const upperG = new Graphics();
    upperG
      .roundRect(-16, -12, 32, 86, 14)
      .fill({ color: shirt })
      .stroke({ width: STROKE_W, color: OUTLINE });
    armPivot.addChild(upperG);

    const forearmPivot = new Container();
    forearmPivot.y = 66;

    const foreG = new Graphics();
    foreG
      .roundRect(-14, -8, 28, 76, 12)
      .fill({ color: skin })
      .stroke({ width: STROKE_W, color: OUTLINE });
    // Bàn tay tròn
    foreG
      .circle(0, 68, 17)
      .fill({ color: skin })
      .stroke({ width: STROKE_W, color: OUTLINE });
    forearmPivot.addChild(foreG);
    armPivot.addChild(forearmPivot);

    return { armPivot, forearmPivot };
  };

  const rightArm = buildArm(shoulderW);
  bodyPivot.addChild(rightArm.armPivot);

  // --- THÂN ÁO ---
  const torsoG = new Graphics();
  torsoG
    .roundRect(-shoulderW, -162, shoulderW * 2, 172, 28)
    .fill({ color: shirt })
    .stroke({ width: STROKE_W, color: OUTLINE });
  // Cổ áo chữ V sáng nhẹ
  torsoG
    .poly([-24, -160, 0, -128, 24, -160])
    .fill({ color: 0xf8fafc })
    .stroke({ width: 4, color: OUTLINE });
  // Nếp đổ bóng nhẹ ở sườn áo
  torsoG.roundRect(-shoulderW + 8, -145, 18, 140, 8).fill({ color: 0x000000, alpha: 0.1 });

  // Phụ kiện cà vạt hoặc khăn choàng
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
  }
  bodyPivot.addChild(torsoG);

  // --- CÁNH TAY TRÁI (VẼ PHÍA TRƯỚC THÂN) ---
  const leftArm = buildArm(-shoulderW);
  bodyPivot.addChild(leftArm.armPivot);

  // --- KHỚP ĐẦU & CỔ ---
  const headPivot = new Container();
  headPivot.y = -170;
  headPivot.scale.set(proportions.headScale);
  bodyPivot.addChild(headPivot);

  // Cổ + Đầu + Tai
  const headG = new Graphics();
  headG
    .roundRect(-18, -28, 36, 36, 10)
    .fill({ color: skin })
    .stroke({ width: STROKE_W, color: OUTLINE });
  // Tai hai bên
  headG
    .circle(-72, -84, 16)
    .fill({ color: skin })
    .stroke({ width: STROKE_W, color: OUTLINE });
  headG
    .circle(72, -84, 16)
    .fill({ color: skin })
    .stroke({ width: STROKE_W, color: OUTLINE });
  // Mặt
  headG
    .roundRect(-72, -162, 144, 146, 62)
    .fill({ color: skin })
    .stroke({ width: STROKE_W, color: OUTLINE });
  // Má hồng nhẹ cho sinh động
  headG.ellipse(-42, -62, 14, 8).fill({ color: 0xf43f5e, alpha: 0.18 });
  headG.ellipse(42, -62, 14, 8).fill({ color: 0xf43f5e, alpha: 0.18 });
  headPivot.addChild(headG);

  // Lớp khuôn mặt động (mắt, chân mày, mũi, miệng) vẽ lại sạch mỗi frame
  const faceLayer = new Graphics();
  headPivot.addChild(faceLayer);

  // Tóc mái phía trên đầu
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
      // Hai lọn tóc bob ôm nhẹ hai bên má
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
      // Đỉnh tóc cong tự nhiên ôm đầu + mái rẽ ngôi mềm mại phía trên chân mày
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
      // Hai lọn tóc mai mảnh ôm dọc hai bên má xuống ngang vai (không che cằm/cổ)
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
      // Vệt bóng tóc cong nhẹ trên đỉnh đầu
      frontHair
        .moveTo(-36, -162)
        .quadraticCurveTo(0, -172, 36, -160)
        .stroke({ width: 5, color: 0xffffff, alpha: 0.16, cap: 'round' });
      break;
    case 'ponytail':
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
    case 'bald-cap':
      frontHair
        .roundRect(-76, -174, 152, 48, 24)
        .fill({ color: accent })
        .stroke({ width: STROKE_W, color: OUTLINE });
      break;
  }
  headPivot.addChild(frontHair);

  // Phụ kiện trên đầu (kính, mũ lưỡi trai, tai nghe)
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
  } else if (parts.accessory === 'headset') {
    const hsG = new Graphics();
    hsG
      .arc(0, -110, 78, Math.PI, 0)
      .stroke({ width: 9, color: accent });
    hsG
      .roundRect(-84, -106, 20, 44, 8)
      .fill({ color: OUTLINE });
    hsG
      .roundRect(64, -106, 20, 44, 8)
      .fill({ color: OUTLINE });
    headPivot.addChild(hsG);
  }

  root.scale.set(proportions.heightScale);

  return {
    root,
    bodyPivot,
    backHairPivot,
    headPivot,
    faceLayer,
    leftArmPivot: leftArm.armPivot,
    leftForearmPivot: leftArm.forearmPivot,
    rightArmPivot: rightArm.armPivot,
    rightForearmPivot: rightArm.forearmPivot,
    leftLegPivot,
    rightLegPivot,
    character,
  };
}

/** Áp dụng trực tiếp dữ liệu góc khớp của tư thế lên rig */
export function applyPoseData(view: CharacterRigView, pose: PoseData): void {
  view.bodyPivot.y = -175 + pose.torsoY;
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

/** Vẽ mắt, chân mày (7 cảm xúc) và miệng (5 khẩu hình lip-sync) */
function drawFace(
  g: Graphics,
  emotion: Emotion,
  mouthShape: MouthShape,
  isBlinking: boolean,
): void {
  g.clear();

  // 1. Mắt trái & phải
  const eyeY = -92;
  const eyeOffsets = [-28, 28];
  for (const ex of eyeOffsets) {
    if (isBlinking || emotion === 'happy') {
      // Mắt nhắm hoặc cười cong
      if (emotion === 'happy' && !isBlinking) {
        g.moveTo(ex - 12, eyeY + 2)
          .quadraticCurveTo(ex, eyeY - 12, ex + 12, eyeY + 2)
          .stroke({ width: 5, color: OUTLINE, cap: 'round' });
      } else {
        g.moveTo(ex - 12, eyeY).lineTo(ex + 12, eyeY).stroke({ width: 5, color: OUTLINE, cap: 'round' });
      }
    } else {
      const r = emotion === 'surprised' ? 11 : 8.5;
      g.circle(ex, eyeY, r).fill({ color: OUTLINE });
      g.circle(ex + 3, eyeY - 3, 2.8).fill({ color: 0xffffff });
    }
  }

  // 2. Chân mày theo 7 cảm xúc
  const browY = -114;
  switch (emotion) {
    case 'angry':
      g.moveTo(-44, browY - 5).lineTo(-14, browY + 6).stroke({ width: 5, color: OUTLINE, cap: 'round' });
      g.moveTo(44, browY - 5).lineTo(14, browY + 6).stroke({ width: 5, color: OUTLINE, cap: 'round' });
      break;
    case 'sad':
    case 'worried':
      g.moveTo(-44, browY + 6).lineTo(-14, browY - 5).stroke({ width: 5, color: OUTLINE, cap: 'round' });
      g.moveTo(44, browY + 6).lineTo(14, browY - 5).stroke({ width: 5, color: OUTLINE, cap: 'round' });
      break;
    case 'surprised':
      g.moveTo(-42, browY - 8).quadraticCurveTo(-28, browY - 16, -14, browY - 8).stroke({ width: 4.5, color: OUTLINE, cap: 'round' });
      g.moveTo(14, browY - 8).quadraticCurveTo(28, browY - 16, 42, browY - 8).stroke({ width: 4.5, color: OUTLINE, cap: 'round' });
      break;
    case 'thinking':
      g.moveTo(-42, browY - 6).lineTo(-14, browY - 2).stroke({ width: 4.5, color: OUTLINE, cap: 'round' });
      g.moveTo(14, browY + 2).lineTo(42, browY + 2).stroke({ width: 4.5, color: OUTLINE, cap: 'round' });
      break;
    default:
      g.moveTo(-42, browY).quadraticCurveTo(-28, browY - 5, -14, browY).stroke({ width: 4.5, color: OUTLINE, cap: 'round' });
      g.moveTo(14, browY).quadraticCurveTo(28, browY - 5, 42, browY).stroke({ width: 4.5, color: OUTLINE, cap: 'round' });
      break;
  }

  // 3. Mũi nhỏ gọn
  g.moveTo(0, -82).lineTo(-4, -71).lineTo(4, -70).stroke({ width: 3.5, color: OUTLINE, cap: 'round', join: 'round' });

  // 4. Miệng theo 5 khẩu hình lip-sync + sắc thái cảm xúc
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

/** Cập nhật hoàn toàn tất định tư thế, nhịp thở, chớp mắt và khẩu hình của nhân vật */
export function updateCharacterView(
  view: CharacterRigView,
  params: {
    pose: Pose;
    emotion: Emotion;
    mouthShape: MouthShape;
    timeMs: number;
    isSpeaking: boolean;
    facing: 'left' | 'right';
  },
): void {
  const idle = computeDeterministicIdle(view.character.seed, params.timeMs);
  const basePose = POSES[params.pose];

  const finalPose: PoseData = {
    ...basePose,
    torsoY: basePose.torsoY + idle.breatheY,
    rightArmRot: basePose.rightArmRot + (params.isSpeaking ? idle.talkGestureWave : 0),
    leftArmRot: basePose.leftArmRot - (params.isSpeaking ? idle.talkGestureWave * 0.6 : 0),
    headRot: basePose.headRot + (params.isSpeaking ? idle.talkGestureWave * 0.25 : 0),
  };

  applyPoseData(view, finalPose);
  drawFace(view.faceLayer, params.emotion, params.mouthShape, idle.isBlinking);

  const scaleMag = view.character.proportions.heightScale;
  view.root.scale.set(params.facing === 'left' ? -scaleMag : scaleMag, scaleMag);
}
