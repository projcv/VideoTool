import { Container, Graphics } from 'pixi.js';
import { PROP_IDS } from '../shared/assets';

const OUTLINE = 0x1e293b;

/** Vẽ 18 đạo cụ vector nhất quán phong cách hoạt hình bằng PixiJS v8 */
export function buildPropView(propId: string): Container {
  if (!PROP_IDS.includes(propId)) {
    throw new Error(`Đạo cụ "${propId}" không tồn tại trong thư viện tài nguyên.`);
  }

  const container = new Container();
  const g = new Graphics();

  switch (propId) {
    case 'piggy-bank':
      g.ellipse(0, 0, 74, 54).fill({ color: 0xfb7185 }).stroke({ width: 5, color: OUTLINE });
      g.ellipse(66, -4, 18, 22).fill({ color: 0xfda4af }).stroke({ width: 5, color: OUTLINE });
      g.roundRect(-24, -56, 48, 12, 5).fill({ color: 0xf59e0b }).stroke({ width: 3.5, color: OUTLINE });
      g.circle(32, -16, 6).fill({ color: OUTLINE });
      g.roundRect(-42, 42, 20, 24, 6).fill({ color: 0xfb7185 }).stroke({ width: 4, color: OUTLINE });
      g.roundRect(18, 42, 20, 24, 6).fill({ color: 0xfb7185 }).stroke({ width: 4, color: OUTLINE });
      break;

    case 'house-model':
      g.rect(-62, -10, 124, 86).fill({ color: 0xfef3c7 }).stroke({ width: 5, color: OUTLINE });
      g.poly([-80, -8, 0, -76, 80, -8]).fill({ color: 0xef4444 }).stroke({ width: 5, color: OUTLINE });
      g.roundRect(-18, 22, 36, 54, 6).fill({ color: 0x92400e }).stroke({ width: 4, color: OUTLINE });
      g.rect(-48, 8, 24, 24).fill({ color: 0x38bdf8 }).stroke({ width: 3.5, color: OUTLINE });
      g.rect(24, 8, 24, 24).fill({ color: 0x38bdf8 }).stroke({ width: 3.5, color: OUTLINE });
      break;

    case 'coffee-cup':
      g.poly([-34, -46, 34, -46, 26, 48, -26, 48]).fill({ color: 0x78350f }).stroke({ width: 5, color: OUTLINE });
      g.roundRect(-38, -56, 76, 16, 6).fill({ color: 0xf8fafc }).stroke({ width: 4, color: OUTLINE });
      g.rect(8, -88, 9, 44).fill({ color: 0x22c55e }).stroke({ width: 3, color: OUTLINE });
      break;

    case 'laptop':
      g.roundRect(-64, -52, 128, 82, 10).fill({ color: 0x334155 }).stroke({ width: 5, color: OUTLINE });
      g.roundRect(-54, -42, 108, 62, 5).fill({ color: 0x38bdf8 });
      g.poly([-80, 30, 80, 30, 92, 48, -92, 48]).fill({ color: 0x94a3b8 }).stroke({ width: 5, color: OUTLINE });
      break;

    case 'wallet':
      g.roundRect(-62, -38, 124, 76, 14).fill({ color: 0x92400e }).stroke({ width: 5, color: OUTLINE });
      g.roundRect(14, -14, 52, 28, 8).fill({ color: 0xb45309 }).stroke({ width: 4, color: OUTLINE });
      g.circle(32, 0, 6).fill({ color: 0xfde047 });
      break;

    case 'bank-card':
      g.roundRect(-68, -42, 136, 84, 12).fill({ color: 0x2563eb }).stroke({ width: 5, color: OUTLINE });
      g.roundRect(-48, -14, 26, 20, 4).fill({ color: 0xfbbf24 }).stroke({ width: 3, color: OUTLINE });
      g.rect(-48, 18, 90, 8).fill({ color: 0xffffff, alpha: 0.7 });
      break;

    case 'gold-bar':
      g.poly([-58, 28, -40, -28, 40, -28, 58, 28]).fill({ color: 0xfacc15 }).stroke({ width: 5, color: OUTLINE });
      g.poly([-40, -28, 40, -28, 30, -8, -30, -8]).fill({ color: 0xfef08a });
      break;

    case 'motorbike':
      g.circle(-54, 34, 26).fill({ color: 0x1e293b }).stroke({ width: 5, color: OUTLINE });
      g.circle(54, 34, 26).fill({ color: 0x1e293b }).stroke({ width: 5, color: OUTLINE });
      g.roundRect(-64, -14, 118, 38, 16).fill({ color: 0xef4444 }).stroke({ width: 5, color: OUTLINE });
      g.moveTo(30, -14).lineTo(48, -56).lineTo(66, -56).stroke({ width: 7, color: OUTLINE, cap: 'round' });
      break;

    case 'calendar':
      g.roundRect(-56, -60, 112, 118, 12).fill({ color: 0xffffff }).stroke({ width: 5, color: OUTLINE });
      g.roundRect(-56, -60, 112, 34, 10).fill({ color: 0xef4444 }).stroke({ width: 5, color: OUTLINE });
      for (let r = 0; r < 3; r += 1) {
        for (let c = 0; c < 4; c += 1) {
          g.rect(-40 + c * 22, -12 + r * 20, 14, 12).fill({ color: 0xcbd5e1 });
        }
      }
      break;

    case 'chart-up':
      g.roundRect(-72, -58, 144, 116, 12).fill({ color: 0xffffff }).stroke({ width: 5, color: OUTLINE });
      g.rect(-48, 12, 22, 32).fill({ color: 0x60a5fa });
      g.rect(-14, -6, 22, 50).fill({ color: 0x3b82f6 });
      g.rect(20, -32, 22, 76).fill({ color: 0x16a34a });
      g.moveTo(-52, 8).lineTo(-6, -16).lineTo(46, -42).stroke({ width: 6, color: 0xef4444, cap: 'round' });
      break;

    case 'chart-down':
      g.roundRect(-72, -58, 144, 116, 12).fill({ color: 0xffffff }).stroke({ width: 5, color: OUTLINE });
      g.rect(-48, -28, 22, 72).fill({ color: 0x94a3b8 });
      g.rect(-14, -4, 22, 48).fill({ color: 0xf97316 });
      g.rect(20, 18, 22, 26).fill({ color: 0xdc2626 });
      g.moveTo(-50, -34).lineTo(0, -10).lineTo(48, 24).stroke({ width: 6, color: 0xdc2626, cap: 'round' });
      break;

    case 'smartphone':
      g.roundRect(-34, -62, 68, 124, 14).fill({ color: 0x0f172a }).stroke({ width: 5, color: OUTLINE });
      g.roundRect(-26, -48, 52, 92, 6).fill({ color: 0x38bdf8 });
      g.circle(0, 52, 4).fill({ color: 0x94a3b8 });
      break;

    case 'document':
      g.roundRect(-48, -62, 96, 124, 8).fill({ color: 0xffffff }).stroke({ width: 5, color: OUTLINE });
      for (let i = 0; i < 4; i += 1) {
        g.rect(-32, -36 + i * 22, 64, 8).fill({ color: 0x94a3b8 });
      }
      g.circle(22, 36, 12).fill({ color: 0xef4444, alpha: 0.75 });
      break;

    case 'keys':
      g.circle(-24, -18, 26).fill({ color: 0xfacc15 }).stroke({ width: 5, color: OUTLINE });
      g.circle(-24, -18, 9).fill({ color: 0xffffff }).stroke({ width: 3.5, color: OUTLINE });
      g.roundRect(0, -24, 62, 14, 5).fill({ color: 0xfacc15 }).stroke({ width: 4, color: OUTLINE });
      g.rect(36, -10, 10, 16).fill({ color: 0xfacc15 }).stroke({ width: 3.5, color: OUTLINE });
      g.rect(50, -10, 10, 12).fill({ color: 0xfacc15 }).stroke({ width: 3.5, color: OUTLINE });
      break;

    case 'clock':
      g.circle(0, 0, 56).fill({ color: 0xffffff }).stroke({ width: 6, color: OUTLINE });
      g.moveTo(0, 0).lineTo(0, -32).stroke({ width: 5, color: OUTLINE, cap: 'round' });
      g.moveTo(0, 0).lineTo(24, 10).stroke({ width: 5, color: 0xef4444, cap: 'round' });
      g.circle(0, 0, 5).fill({ color: OUTLINE });
      break;

    case 'shopping-bag':
      g.roundRect(-46, -24, 92, 84, 12).fill({ color: 0xf97316 }).stroke({ width: 5, color: OUTLINE });
      g.arc(0, -24, 24, Math.PI, 0).stroke({ width: 6, color: OUTLINE });
      break;

    case 'bowl-pho':
      g.arc(0, 0, 62, 0, Math.PI).fill({ color: 0xffffff }).stroke({ width: 5, color: OUTLINE });
      g.ellipse(0, 0, 62, 16).fill({ color: 0xfde68a }).stroke({ width: 5, color: OUTLINE });
      g.circle(-18, 0, 8).fill({ color: 0x16a34a });
      g.circle(16, -2, 8).fill({ color: 0xef4444 });
      g.moveTo(-36, -12).lineTo(44, -46).stroke({ width: 5, color: 0x78350f, cap: 'round' });
      g.moveTo(-28, -4).lineTo(52, -32).stroke({ width: 5, color: 0x78350f, cap: 'round' });
      break;

    case 'calculator':
      g.roundRect(-44, -60, 88, 120, 12).fill({ color: 0x334155 }).stroke({ width: 5, color: OUTLINE });
      g.roundRect(-32, -48, 64, 26, 5).fill({ color: 0x86efac }).stroke({ width: 3, color: OUTLINE });
      for (let r = 0; r < 3; r += 1) {
        for (let c = 0; c < 3; c += 1) {
          g.roundRect(-30 + c * 22, -10 + r * 20, 16, 14, 3).fill({ color: 0xe2e8f0 });
        }
      }
      break;

    case 'gear': {
      // Bánh răng 8 răng đối xứng tâm (0,0) để xoay mượt khi dùng motion='spin'
      const teeth = 8;
      const outerR = 62;
      const innerR = 46;
      const pts: number[] = [];
      for (let i = 0; i < teeth * 4; i += 1) {
        const angle = (i / (teeth * 4)) * Math.PI * 2;
        const r = i % 4 === 1 || i % 4 === 2 ? outerR : innerR;
        pts.push(Math.cos(angle) * r, Math.sin(angle) * r);
      }
      g.poly(pts).fill({ color: 0x64748b }).stroke({ width: 5, color: OUTLINE });
      g.circle(0, 0, 22).fill({ color: 0x0f172a }).stroke({ width: 5, color: OUTLINE });
      g.circle(0, 0, 10).fill({ color: 0x38bdf8 });
      break;
    }

    case 'lightbulb': {
      // Bóng đèn ý tưởng có hào quang và tia sáng
      g.circle(0, -14, 58).fill({ color: 0xfde047, alpha: 0.22 });
      for (let i = 0; i < 6; i += 1) {
        const a = -Math.PI + (i / 5) * Math.PI;
        g.moveTo(Math.cos(a) * 52, -14 + Math.sin(a) * 52)
          .lineTo(Math.cos(a) * 68, -14 + Math.sin(a) * 68)
          .stroke({ width: 5, color: 0xfacc15, cap: 'round' });
      }
      g.circle(0, -14, 42).fill({ color: 0xfef08a }).stroke({ width: 5, color: OUTLINE });
      g.roundRect(-20, 22, 40, 22, 6).fill({ color: 0x94a3b8 }).stroke({ width: 4.5, color: OUTLINE });
      g.roundRect(-14, 44, 28, 12, 5).fill({ color: 0x475569 }).stroke({ width: 4, color: OUTLINE });
      g.moveTo(-10, -4).lineTo(-4, -18).lineTo(4, -6).lineTo(10, -18).stroke({ width: 4, color: 0xd97706, cap: 'round' });
      break;
    }

    case 'arrow-right':
      // Mũi tên luồng quy trình hướng phải sắc nét
      g.poly([-64, -18, 12, -18, 12, -40, 66, 0, 12, 40, 12, 18, -64, 18])
        .fill({ color: 0x38bdf8 })
        .stroke({ width: 5, color: OUTLINE });
      break;

    case 'coin-stack':
      // Chồng đồng xu vàng nổi bật dùng cho dòng tiền & lãi kép
      for (let i = 0; i < 4; i += 1) {
        const cy = 34 - i * 20;
        g.ellipse(0, cy, 48, 18).fill({ color: 0xeab308 }).stroke({ width: 4.5, color: OUTLINE });
      }
      g.ellipse(0, -26, 48, 18).fill({ color: 0xfef08a }).stroke({ width: 4.5, color: OUTLINE });
      g.ellipse(0, -26, 30, 10).stroke({ width: 3, color: 0xca8a04 });
      break;

    case 'atom':
      // Mô hình nguyên tử với 3 quỹ đạo xoay chéo và hạt nhân phát sáng
      g.ellipse(0, 0, 62, 24).stroke({ width: 4.5, color: 0x38bdf8 });
      // Quỹ đạo chéo vẽ bằng đa giác ellipse xoay ±60° (tương thích hoàn toàn PixiJS v8)
      for (const deg of [60, -60]) {
        const rad = (deg * Math.PI) / 180;
        const cosA = Math.cos(rad);
        const sinA = Math.sin(rad);
        const orbitPts: number[] = [];
        for (let s = 0; s < 28; s += 1) {
          const t = (s / 28) * Math.PI * 2;
          const ox = Math.cos(t) * 62;
          const oy = Math.sin(t) * 24;
          orbitPts.push(ox * cosA - oy * sinA, ox * sinA + oy * cosA);
        }
        g.poly(orbitPts, true).stroke({ width: 4.5, color: 0x818cf8 });
      }
      g.circle(0, 0, 16).fill({ color: 0x22d3ee }).stroke({ width: 4, color: OUTLINE });
      g.circle(54, 0, 7).fill({ color: 0xfacc15 }).stroke({ width: 2.5, color: OUTLINE });
      g.circle(-28, 46, 7).fill({ color: 0xf472b6 }).stroke({ width: 2.5, color: OUTLINE });
      break;

    case 'battery':
      // Pin năng lượng với 3 vạch xanh sáng
      g.roundRect(-42, -52, 84, 114, 14).fill({ color: 0x1e293b }).stroke({ width: 5, color: OUTLINE });
      g.roundRect(-18, -68, 36, 16, 5).fill({ color: 0x94a3b8 }).stroke({ width: 4.5, color: OUTLINE });
      g.roundRect(-28, 22, 56, 24, 6).fill({ color: 0x22c55e });
      g.roundRect(-28, -8, 56, 24, 6).fill({ color: 0x4ade80 });
      g.roundRect(-28, -38, 56, 24, 6).fill({ color: 0x86efac });
      break;
  }

  container.addChild(g);
  return container;
}
