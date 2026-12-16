import { Container, Graphics, Text, TextStyle } from 'pixi.js';
import { BACKGROUND_MANIFEST } from '../shared/assets';
import { createPrng, hashStringToSeed } from '../shared/prng';
import type { CustomBackground } from '../shared/schemas';
import { detectNatureTheme } from './natureThemes';

const OUTLINE = 0x1e293b;

function hex(color: string): number {
  return parseInt(color.replace('#', ''), 16);
}

const FALLBACK_PALETTES = [
  { skyTop: '#38BDF8', skyBottom: '#BAE6FD', wall: '#F1F5F9', floor: '#64748B', accent: '#2563EB' },
  { skyTop: '#0F172A', skyBottom: '#1E293B', wall: '#111827', floor: '#0B1120', accent: '#38BDF8' },
  { skyTop: '#FDE68A', skyBottom: '#FEF3C7', wall: '#F5EFE6', floor: '#B08968', accent: '#D97706' },
  { skyTop: '#A7F3D0', skyBottom: '#ECFDF5', wall: '#F0FDF4', floor: '#64748B', accent: '#059669' },
  { skyTop: '#C4B5FD', skyBottom: '#EDE9FE', wall: '#1E1B4B', floor: '#312E81', accent: '#A855F7' },
] as const;

function drawCustomBackground(bg: CustomBackground, fallbackId: string, timeMs = 0): Container {
  const container = new Container();
  const g = new Graphics();

  const skyTop = hex(bg.skyTop);
  const skyBottom = hex(bg.skyBottom);
  const wall = hex(bg.wall);
  const floor = hex(bg.floor);
  const accent = hex(bg.accent);
  const isNight = bg.timeOfDay === 'night';
  const isSunset = bg.timeOfDay === 'sunset';

  // Lớp nền tường / trời
  g.rect(0, 0, 1080, 1920).fill({ color: wall });
  g.rect(0, 0, 1080, 680).fill({ color: skyTop, alpha: 0.72 });
  g.rect(0, 340, 1080, 420).fill({ color: skyBottom, alpha: 0.55 });

  // Sàn / mặt đất
  g.rect(0, 1320, 1080, 600).fill({ color: floor });
  g.moveTo(0, 1320).lineTo(1080, 1320).stroke({ width: 5, color: OUTLINE });

  switch (bg.style) {
    case 'room': {
      // Cửa sổ lấy sáng theo thời gian trong ngày
      const windowSky = isNight ? 0x0f172a : isSunset ? 0xfb923c : skyTop;
      g.roundRect(120, 320, 390, 350, 16).fill({ color: windowSky }).stroke({ width: 6, color: OUTLINE });
      if (isNight) {
        g.circle(420, 400, 30).fill({ color: 0xfef08a });
        g.circle(210, 390, 5).fill({ color: 0xffffff });
        g.circle(290, 460, 4).fill({ color: 0xffffff });
      } else {
        g.circle(420, 400, 34).fill({ color: isSunset ? 0xfde047 : 0xfef9c3 });
      }
      g.moveTo(315, 320).lineTo(315, 670).stroke({ width: 5, color: OUTLINE });
      g.moveTo(120, 495).lineTo(510, 495).stroke({ width: 5, color: OUTLINE });
      // Bảng trang trí / kệ accent bên phải
      g.roundRect(600, 360, 360, 240, 14).fill({ color: accent, alpha: 0.22 }).stroke({ width: 5, color: OUTLINE });
      g.roundRect(630, 395, 300, 170, 10).fill({ color: 0xffffff, alpha: 0.85 });
      g.moveTo(660, 520).lineTo(740, 470).lineTo(820, 495).lineTo(900, 430).stroke({ width: 6, color: accent });
      // Bàn / ghế hậu cảnh
      g.roundRect(120, 1110, 840, 210, 24).fill({ color: accent, alpha: 0.78 }).stroke({ width: 6, color: OUTLINE });
      break;
    }

    case 'outdoor':
    case 'nature': {
      const natureTheme = detectNatureTheme(bg.id ?? fallbackId, bg);
      const tSec = timeMs / 1000;

      g.rect(0, 0, 1080, 1320).fill({ color: skyTop });
      g.rect(0, 520, 1080, 800).fill({ color: skyBottom, alpha: 0.78 });
      // Mặt trời / trăng có quầng sáng mềm
      g.circle(840, 280, 118).fill({ color: isNight ? 0xbae6fd : isSunset ? 0xfb923c : 0xfef08a, alpha: 0.2 });
      g.circle(840, 280, 66).fill({ color: isNight ? 0xfef08a : isSunset ? 0xf97316 : 0xfde047 });

      // Mây bồng bềnh trôi chậm theo gió
      for (let ci = 0; ci < 3; ci += 1) {
        const cx = ((180 + ci * 360 + tSec * (18 + ci * 5)) % 1320) - 120;
        const cy = 240 + ci * 82;
        const col = isNight ? 0x334155 : isSunset ? 0xfed7aa : 0xffffff;
        g.circle(cx - 34, cy + 8, 30).fill({ color: col, alpha: 0.85 });
        g.circle(cx + 36, cy + 10, 26).fill({ color: col, alpha: 0.85 });
        g.circle(cx, cy - 8, 38).fill({ color: col, alpha: 0.92 });
      }

      if (natureTheme.kind === 'ocean') {
        // Mặt biển xanh nhiều lớp + gợn sóng trắng + đảo xa + thuyền buồm + bờ cát vàng + hàng dừa đung đưa + gió biển
        g.rect(0, 840, 1080, 480).fill({ color: isNight ? 0x0c3559 : 0x0284c7 });
        g.rect(0, 1060, 1080, 260).fill({ color: isNight ? 0x154b70 : 0x22d3ee, alpha: 0.72 });
        // Đảo xa
        g.ellipse(180, 845, 220, 62).fill({ color: isNight ? 0x0f2544 : 0x3b8299, alpha: 0.82 });
        g.ellipse(920, 850, 240, 74).fill({ color: isNight ? 0x0f2544 : 0x3b8299, alpha: 0.75 });
        // Sóng biển lăn tăn
        for (let wi = 0; wi < 5; wi += 1) {
          const wy = 900 + wi * 80;
          const phase = Math.sin(tSec * 2.2 + wi) * 14;
          g.moveTo(0, wy);
          for (let wx = 0; wx <= 1080; wx += 180) {
            g.quadraticCurveTo(wx + 90, wy - 14 + phase * 0.4, wx + 180, wy);
          }
          g.stroke({ width: 5, color: 0xe0f2fe, alpha: 0.55 });
        }
        // Thuyền buồm
        const bx = 300 + Math.sin(tSec * 0.5) * 24;
        const by = 995 + Math.sin(tSec * 2.0) * 6;
        g.poly([bx - 42, by, bx + 42, by, bx + 28, by + 18, bx - 28, by + 18]).fill({ color: 0x92400e });
        g.poly([bx, by - 68, bx + 42, by - 6, bx, by - 6]).fill({ color: 0xfffbeb });

        // Bãi cát vàng & dải bọt sóng vỗ bờ
        g.rect(0, 1320, 1080, 600).fill({ color: isNight ? 0x47423b : isSunset ? 0xd99b58 : 0xeed19c });
        const foamY = 1324 + Math.sin(tSec * 2.2) * 10;
        g.moveTo(0, foamY).quadraticCurveTo(270, foamY - 18, 540, foamY).quadraticCurveTo(810, foamY + 16, 1080, foamY - 4).stroke({
          width: 14,
          color: 0xffffff,
          alpha: 0.85,
        });

        // Hai cây dừa cong đung đưa hai bên
        for (const [px, lean] of [
          [110, 1],
          [970, -1],
        ] as const) {
          const sway = Math.sin(tSec * 2.0 + px) * 12;
          const tx = px + lean * 88 + sway;
          const ty = 920;
          g.moveTo(px, 1350).quadraticCurveTo(px + lean * 24, 1140, tx, ty).stroke({ width: 28, color: 0x784924, cap: 'round' });
          for (const ang of [-2.4, -1.7, -0.9, -0.2, 0.45]) {
            const ex = tx + Math.cos(ang) * 155;
            const ey = ty + Math.sin(ang) * 130 + 52;
            g.moveTo(tx, ty).quadraticCurveTo((tx + ex) * 0.5, (ty + ey) * 0.5 - 32, ex, ey).stroke({
              width: 18,
              color: isNight ? 0x14532d : 0x16a34a,
              cap: 'round',
            });
          }
        }
      } else if (bg.style === 'outdoor') {
        // Dãy công trình đô thị theo seed của id
        const rng = createPrng(hashStringToSeed(bg.id ?? fallbackId));
        for (let bx = 40; bx < 1020; bx += 205) {
          const bh = rng.int(420, 780);
          const bw = 185;
          const by = 1320 - bh;
          g.rect(bx, by, bw, bh).fill({ color: wall }).stroke({ width: 4.5, color: OUTLINE });
          for (let wy = by + 40; wy < 1240; wy += 78) {
            g.roundRect(bx + 26, wy, 48, 42, 4).fill({ color: accent, alpha: 0.5 });
            g.roundRect(bx + 106, wy, 48, 42, 4).fill({ color: accent, alpha: 0.5 });
          }
        }
        for (let rx = 70; rx < 1020; rx += 180) {
          g.roundRect(rx, 1540, 96, 22, 6).fill({ color: 0xf8fafc, alpha: 0.75 });
        }
      } else {
        // Đồi núi cong mềm mại 2 lớp thay cho tam giác cứng
        g.moveTo(0, 1320).quadraticCurveTo(260, 780, 560, 1080).quadraticCurveTo(840, 760, 1080, 1020).lineTo(1080, 1320).closePath().fill({
          color: accent,
          alpha: 0.52,
        });
        g.moveTo(0, 1320).quadraticCurveTo(320, 980, 680, 1140).quadraticCurveTo(920, 960, 1080, 1120).lineTo(1080, 1320).closePath().fill({
          color: isNight ? 0x14532d : 0x15803d,
          alpha: 0.72,
        });
        // Hàng cây hữu cơ nhiều tán ánh sáng & đung đưa nhẹ theo gió
        for (const [tx, hScale] of [
          [130, 1.0],
          [940, 1.08],
        ] as const) {
          const sway = Math.sin(tSec * 1.9 + tx) * 8;
          g.poly([tx - 24, 1330, tx - 12 + sway * 0.3, 1130, tx + 12 + sway * 0.3, 1130, tx + 24, 1330]).fill({ color: 0x6b4423 }).stroke({ width: 4, color: OUTLINE });
          const cx = tx + sway;
          g.ellipse(cx - 48, 1095, 62 * hScale, 50 * hScale).fill({ color: 0x14532d });
          g.ellipse(cx + 46, 1098, 60 * hScale, 48 * hScale).fill({ color: 0x14532d });
          g.ellipse(cx, 1068, 80 * hScale, 66 * hScale).fill({ color: 0x16a34a }).stroke({ width: 4.5, color: OUTLINE });
          g.ellipse(cx - 22, 1038, 42 * hScale, 30 * hScale).fill({ color: 0x4ade80, alpha: 0.78 });
        }
      }

      // Dải gió lượn mềm giúp cảnh biển/thiên nhiên sống động tức thì
      if (natureTheme.kind === 'ocean' || bg.style === 'nature') {
        for (let wi = 0; wi < 3; wi += 1) {
          const wx = ((tSec * (170 + wi * 45) + wi * 380) % 1460) - 240;
          const wy = 560 + wi * 210 + Math.sin(tSec * 2 + wi) * 16;
          g.moveTo(wx, wy)
            .bezierCurveTo(wx + 75, wy - 24, wx + 150, wy + 22, wx + 220, wy - 8)
            .stroke({ width: 4.5, color: 0xffffff, alpha: isNight ? 0.24 : 0.42, cap: 'round' });
        }
      }
      break;
    }

    case 'tech':
    case 'studio': {
      g.rect(0, 0, 1080, 1920).fill({ color: wall });
      for (let step = 7; step >= 1; step -= 1) {
        const frac = step / 7;
        g.circle(540, 860, 110 + frac * 390).fill({ color: accent, alpha: Math.pow(1 - frac * 0.88, 1.7) * 0.07 });
      }
      for (let gx = 60; gx < 1080; gx += 60) {
        g.moveTo(gx, 0).lineTo(gx, 1920).stroke({ width: 1.5, color: accent, alpha: 0.14 });
      }
      for (let gy = 0; gy < 1920; gy += 60) {
        g.moveTo(0, gy).lineTo(1080, gy).stroke({ width: 1.5, color: accent, alpha: 0.14 });
      }
      g.roundRect(56, 252, 968, 1260, 24).stroke({ width: 2.5, color: accent, alpha: 0.3 });
      g.rect(0, 1340, 1080, 580).fill({ color: floor, alpha: 0.78 });
      g.moveTo(0, 1340).lineTo(1080, 1340).stroke({ width: 3, color: accent, alpha: 0.45 });
      break;
    }

    case 'space': {
      // Nền vũ trụ sâu thẳm kèm tinh vân tỏa mềm nhiều lớp và 90 ngôi sao lấp lánh tất định
      g.rect(0, 0, 1080, 1920).fill({ color: skyTop });
      g.rect(0, 720, 1080, 1200).fill({ color: skyBottom, alpha: 0.65 });
      for (let step = 8; step >= 1; step -= 1) {
        const frac = step / 8;
        const a1 = Math.pow(1 - frac * 0.9, 1.8) * 0.055;
        const a2 = Math.pow(1 - frac * 0.9, 1.8) * 0.065;
        g.ellipse(260, 560, 100 + frac * 320, 70 + frac * 220).fill({ color: accent, alpha: a1 });
        g.ellipse(840, 1180, 120 + frac * 340, 80 + frac * 230).fill({ color: wall, alpha: a2 });
      }
      const rng = createPrng(hashStringToSeed(`space:${bg.id ?? fallbackId}`));
      const tSec = timeMs / 1000;
      for (let i = 0; i < 90; i += 1) {
        const sx = rng.range(18, 1062);
        const sy = rng.range(24, 1890);
        const sr = rng.range(1.4, 4.2);
        const phase = rng.range(0, Math.PI * 2);
        const twinkle = 0.45 + 0.55 * Math.abs(Math.sin(tSec * 1.8 + phase));
        g.circle(sx, sy, sr).fill({ color: i % 7 === 0 ? accent : 0xf8fafc, alpha: twinkle });
      }
      // Đường quỹ đạo mờ thẩm mỹ
      g.ellipse(540, 920, 390, 220).stroke({ width: 1.5, color: accent, alpha: 0.14 });
      break;
    }

    case 'minimal':
    default: {
      for (let step = 7; step >= 1; step -= 1) {
        const frac = step / 7;
        g.circle(540, 780, 100 + frac * 370).fill({ color: accent, alpha: Math.pow(1 - frac * 0.88, 1.7) * 0.065 });
      }
      g.roundRect(96, 300, 888, 920, 32).stroke({ width: 2.5, color: accent, alpha: 0.25 });
      break;
    }
  }

  container.addChild(g);

  // Tùy chọn tiêu đề bảng nền nếu JSON cung cấp subtitle
  if (bg.subtitle?.trim()) {
    const badge = new Graphics();
    badge
      .roundRect(220, 268, 640, 54, 14)
      .fill({ color: 0x0b0e14, alpha: 0.65 })
      .stroke({ width: 2, color: accent, alpha: 0.65 });
    const titleNode = new Text({
      text: bg.subtitle.trim(),
      style: new TextStyle({
        fontFamily: 'Be Vietnam Pro, Plus Jakarta Sans, sans-serif',
        fontSize: 24,
        fontWeight: '700',
        fill: 0xf8fafc,
      }),
    });
    titleNode.anchor.set(0.5, 0.5);
    titleNode.x = 540;
    titleNode.y = 295;
    container.addChild(badge, titleNode);
  }

  return container;
}

/** Vẽ 9 bối cảnh có sẵn hoặc bối cảnh tùy biến bất kỳ từ JSON chuẩn 1080×1920 bằng PixiJS v8 */
export function buildBackgroundLayer(backgroundId: string, customBg?: CustomBackground, timeMs = 0): Container {
  if (customBg) {
    return drawCustomBackground(customBg, backgroundId, timeMs);
  }

  const meta = BACKGROUND_MANIFEST.find((b) => b.id === backgroundId);
  if (!meta) {
    // Ưu tiên nhận diện ngữ nghĩa biển/gió/rừng cây cho các backgroundId tự đặt thay vì chọn ngẫu nhiên kiểu phòng
    const natureTheme = detectNatureTheme(backgroundId);
    if (natureTheme.kind !== 'default') {
      return drawCustomBackground(
        {
          id: backgroundId,
          style: 'nature',
          skyTop: natureTheme.kind === 'ocean' ? '#0EA5E9' : '#38BDF8',
          skyBottom: natureTheme.kind === 'ocean' ? '#BAE6FD' : '#E0F2FE',
          wall: natureTheme.kind === 'ocean' ? '#0284C7' : '#22C55E',
          floor: natureTheme.kind === 'ocean' ? '#EED19C' : '#4D9E3A',
          accent: natureTheme.kind === 'ocean' ? '#06B6D4' : '#16A34A',
          timeOfDay: 'day',
        },
        backgroundId,
        timeMs,
      );
    }

    // Fallback tất định trung tính cho mọi backgroundId tùy chỉnh (không bao giờ rơi về 'tech' phòng thí nghiệm hay 'studio' bảng giải thích)
    const rng = createPrng(hashStringToSeed(backgroundId));
    const picked = rng.pick(FALLBACK_PALETTES);
    const styles: CustomBackground['style'][] = ['room', 'outdoor', 'minimal'];
    return drawCustomBackground(
      {
        id: backgroundId,
        style: rng.pick(styles),
        skyTop: picked.skyTop,
        skyBottom: picked.skyBottom,
        wall: picked.wall,
        floor: picked.floor,
        accent: picked.accent,
        timeOfDay: 'day',
      },
      backgroundId,
      timeMs,
    );
  }

  const container = new Container();
  const g = new Graphics();
  const { palette } = meta;

  // Nền trời / tường tổng thể
  g.rect(0, 0, 1080, 1920).fill({ color: hex(palette.wall) });
  // Dải trời phía trên
  g.rect(0, 0, 1080, 620).fill({ color: hex(palette.skyTop), alpha: 0.45 });
  g.rect(0, 320, 1080, 320).fill({ color: hex(palette.skyBottom), alpha: 0.55 });

  // Sàn / mặt đường phía dưới (y từ 1320 đến 1920)
  g.rect(0, 1320, 1080, 600).fill({ color: hex(palette.floor) });
  g.moveTo(0, 1320).lineTo(1080, 1320).stroke({ width: 6, color: OUTLINE });

  // Chi tiết kiến trúc riêng biệt cho từng bối cảnh
  switch (backgroundId) {
    case 'living-room': {
      // Cửa sổ nắng + rèm
      g.roundRect(140, 340, 380, 340, 14).fill({ color: 0xe0f2fe }).stroke({ width: 6, color: OUTLINE });
      g.moveTo(330, 340).lineTo(330, 680).stroke({ width: 5, color: OUTLINE });
      g.moveTo(140, 510).lineTo(520, 510).stroke({ width: 5, color: OUTLINE });
      // Tranh treo tường
      g.roundRect(620, 380, 300, 220, 12).fill({ color: 0xfef3c7 }).stroke({ width: 6, color: OUTLINE });
      g.circle(730, 470, 34).fill({ color: 0xf59e0b });
      g.poly([630, 595, 760, 480, 910, 595]).fill({ color: 0x059669, alpha: 0.7 });
      // Ghế sofa ở hậu cảnh
      g.roundRect(120, 1080, 840, 240, 36).fill({ color: 0x3b82f6 }).stroke({ width: 6, color: OUTLINE });
      g.roundRect(150, 1180, 780, 140, 22).fill({ color: 0x60a5fa }).stroke({ width: 5, color: OUTLINE });
      break;
    }

    case 'office': {
      // Kính văn phòng nhìn ra các tòa nhà
      g.rect(70, 260, 940, 520).fill({ color: 0xdbeafe }).stroke({ width: 6, color: OUTLINE });
      // Đường chân trời tòa nhà mờ
      const towers = [
        [120, 420, 130, 360],
        [290, 340, 160, 440],
        [510, 460, 140, 320],
        [700, 310, 180, 470],
      ];
      for (const [tx, ty, tw, th] of towers) {
        g.rect(tx!, ty!, tw!, th!).fill({ color: 0x93c5fd, alpha: 0.65 });
      }
      // Bảng trắng kế hoạch
      g.roundRect(160, 850, 760, 260, 12).fill({ color: 0xffffff }).stroke({ width: 5, color: OUTLINE });
      g.moveTo(220, 1030).lineTo(380, 980).lineTo(540, 1005).lineTo(740, 910).stroke({ width: 6, color: 0x2563eb });
      break;
    }

    case 'apartment': {
      // Bầu trời đô thị rộng
      g.rect(0, 0, 1080, 1320).fill({ color: 0xbae6fd });
      g.circle(860, 290, 74).fill({ color: 0xfef08a });
      // 3 khối chung cư cao tầng đặc trưng
      const blocks = [
        { x: 60, y: 360, w: 280, h: 960, color: 0xf8fafc },
        { x: 390, y: 240, w: 320, h: 1080, color: 0xe2e8f0 },
        { x: 750, y: 420, w: 270, h: 900, color: 0xf1f5f9 },
      ];
      for (const b of blocks) {
        g.rect(b.x, b.y, b.w, b.h).fill({ color: b.color }).stroke({ width: 5, color: OUTLINE });
        for (let wy = b.y + 45; wy < 1240; wy += 82) {
          for (let wx = b.x + 28; wx < b.x + b.w - 40; wx += 62) {
            g.roundRect(wx, wy, 38, 46, 5).fill({ color: 0x38bdf8, alpha: 0.55 }).stroke({ width: 2.5, color: OUTLINE });
          }
        }
      }
      // Vỉa hè & hàng cây xanh
      g.rect(0, 1270, 1080, 55).fill({ color: 0x94a3b8 }).stroke({ width: 4, color: OUTLINE });
      break;
    }

    case 'bank': {
      // Biển hiệu quầy ngân hàng màu xanh ngọc
      g.roundRect(140, 270, 800, 130, 18).fill({ color: 0x059669 }).stroke({ width: 6, color: OUTLINE });
      g.roundRect(180, 312, 240, 44, 8).fill({ color: 0xd1fae5 });
      // Cột ốp đá & quầy giao dịch
      g.rect(80, 450, 920, 400).fill({ color: 0xf8fafc }).stroke({ width: 5, color: OUTLINE });
      g.rect(0, 1060, 1080, 260).fill({ color: 0x047857 }).stroke({ width: 6, color: OUTLINE });
      g.rect(0, 1060, 1080, 34).fill({ color: 0xf8fafc }).stroke({ width: 5, color: OUTLINE });
      break;
    }

    case 'street': {
      g.rect(0, 0, 1080, 1320).fill({ color: 0x93c5fd });
      // Dãy nhà ống phố Việt Nam
      const houses = [
        { x: 40, y: 520, w: 220, h: 800, color: 0xfef3c7 },
        { x: 260, y: 440, w: 240, h: 880, color: 0xfecdd3 },
        { x: 500, y: 560, w: 260, h: 760, color: 0xd1fae5 },
        { x: 760, y: 480, w: 280, h: 840, color: 0xe0e7ff },
      ];
      for (const h of houses) {
        g.rect(h.x, h.y, h.w, h.h).fill({ color: h.color }).stroke({ width: 5, color: OUTLINE });
        g.rect(h.x + 30, h.y + 70, h.w - 60, 90).fill({ color: 0x60a5fa, alpha: 0.45 }).stroke({ width: 3.5, color: OUTLINE });
      }
      // Vạch kẻ đường trắng đứt đoạn
      for (let rx = 60; rx < 1020; rx += 180) {
        g.roundRect(rx, 1540, 100, 24, 6).fill({ color: 0xf8fafc, alpha: 0.85 });
      }
      break;
    }

    case 'cafe': {
      // Mái hiên sọc ấm cúng + đèn thả
      g.rect(0, 240, 1080, 90).fill({ color: 0x92400e }).stroke({ width: 5, color: OUTLINE });
      for (let sx = 0; sx < 1080; sx += 120) {
        g.rect(sx, 240, 60, 90).fill({ color: 0xfef3c7 });
      }
      // Đèn thả vàng ấm
      for (const lx of [280, 540, 800]) {
        g.moveTo(lx, 330).lineTo(lx, 470).stroke({ width: 4, color: OUTLINE });
        g.circle(lx, 490, 26).fill({ color: 0xfde047 }).stroke({ width: 4, color: OUTLINE });
      }
      // Kệ gỗ hậu cảnh
      g.roundRect(140, 740, 800, 24, 8).fill({ color: 0x78350f }).stroke({ width: 4, color: OUTLINE });
      g.roundRect(140, 920, 800, 24, 8).fill({ color: 0x78350f }).stroke({ width: 4, color: OUTLINE });
      break;
    }

    case 'bedroom': {
      // Phông phòng trọ buổi tối có cửa sổ nhìn ra trăng sao
      g.rect(0, 0, 1080, 1320).fill({ color: 0x262f45 });
      g.roundRect(620, 320, 320, 360, 14).fill({ color: 0x0f172a }).stroke({ width: 6, color: OUTLINE });
      g.circle(820, 420, 34).fill({ color: 0xfef08a });
      g.circle(700, 390, 5).fill({ color: 0xffffff });
      g.circle(750, 480, 4).fill({ color: 0xffffff });
      // Đèn bàn tỏa quầng sáng ấm
      g.circle(260, 980, 170).fill({ color: 0xf59e0b, alpha: 0.14 });
      g.roundRect(120, 1140, 840, 180, 18).fill({ color: 0x475569 }).stroke({ width: 5, color: OUTLINE });
      break;
    }

    case 'market': {
      // Mái bạt chợ truyền thống + sạp hàng nhiều màu
      g.poly([0, 260, 1080, 260, 1020, 420, 60, 420]).fill({ color: 0xea580c }).stroke({ width: 6, color: OUTLINE });
      for (let mx = 100; mx < 980; mx += 220) {
        g.roundRect(mx, 1020, 180, 140, 16).fill({ color: 0xfef3c7 }).stroke({ width: 5, color: OUTLINE });
        g.circle(mx + 50, 1005, 24).fill({ color: 0x22c55e }).stroke({ width: 3.5, color: OUTLINE });
        g.circle(mx + 115, 1005, 24).fill({ color: 0xef4444 }).stroke({ width: 3.5, color: OUTLINE });
      }
      break;
    }

    case 'studio-board': {
      // Nền bảng giải thích nguyên lý tối tinh gọn dạng blueprint kỹ thuật
      g.rect(0, 0, 1080, 1920).fill({ color: 0x0b1120 });
      // Hào quang dịu ở vùng trung tâm để làm nổi bật sơ đồ & vật thể chuyển động
      g.circle(540, 880, 460).fill({ color: 0x1d4ed8, alpha: 0.16 });
      g.circle(540, 880, 280).fill({ color: 0x38bdf8, alpha: 0.08 });
      // Lưới tọa độ mảnh đều nhau
      for (let gx = 60; gx < 1080; gx += 60) {
        g.moveTo(gx, 0).lineTo(gx, 1920).stroke({ width: 1.5, color: 0x1e293b, alpha: 0.8 });
      }
      for (let gy = 60; gy < 1920; gy += 60) {
        g.moveTo(0, gy).lineTo(1080, gy).stroke({ width: 1.5, color: 0x1e293b, alpha: 0.8 });
      }
      // Khung viền góc kỹ thuật thanh mảnh trong vùng an toàn
      g.roundRect(56, 252, 968, 1260, 24).stroke({ width: 2, color: 0x38bdf8, alpha: 0.22 });
      // Mặt sàn tối mờ cho trường hợp kết hợp cùng nhân vật thuyết trình
      g.rect(0, 1340, 1080, 580).fill({ color: 0x090d16, alpha: 0.6 });
      g.moveTo(0, 1340).lineTo(1080, 1340).stroke({ width: 3, color: 0x334155, alpha: 0.65 });
      break;
    }

    case 'nha-cap-4': {
      // Bầu trời xanh quê & hàng tre xanh phía sau
      g.rect(0, 0, 1080, 1320).fill({ color: 0x93c5fd });
      g.circle(860, 260, 74).fill({ color: 0xfef08a });
      for (const tx of [90, 155, 920, 990]) {
        g.rect(tx - 6, 480, 12, 840).fill({ color: 0x15803d });
        g.circle(tx, 500, 68).fill({ color: 0x22c55e }).stroke({ width: 4, color: OUTLINE });
      }
      // Mái ngói đỏ đặc trưng nhà cấp 4 Việt Nam
      g.poly([120, 660, 540, 440, 960, 660]).fill({ color: 0xdc2626 }).stroke({ width: 6, color: OUTLINE });
      g.rect(170, 660, 740, 660).fill({ color: 0xfef3c7 }).stroke({ width: 6, color: OUTLINE });
      // Cửa gỗ 2 cánh + 2 cửa sổ chớp xanh lá
      g.roundRect(450, 860, 180, 460, 8).fill({ color: 0x92400e }).stroke({ width: 5, color: OUTLINE });
      g.roundRect(230, 860, 140, 190, 8).fill({ color: 0x15803d }).stroke({ width: 5, color: OUTLINE });
      g.roundRect(710, 860, 140, 190, 8).fill({ color: 0x15803d }).stroke({ width: 5, color: OUTLINE });
      // Sân gạch tàu đỏ ấm áp
      g.rect(0, 1320, 1080, 600).fill({ color: 0xb45309, alpha: 0.32 });
      break;
    }

    case 'cho-que': {
      // Nắng sớm chợ quê & hàng mái lá/bạt xanh đỏ
      g.rect(0, 0, 1080, 1320).fill({ color: 0xfef3c7 });
      g.poly([0, 320, 540, 240, 540, 440, 0, 470]).fill({ color: 0x16a34a }).stroke({ width: 5, color: OUTLINE });
      g.poly([540, 240, 1080, 320, 1080, 470, 540, 440]).fill({ color: 0xef4444 }).stroke({ width: 5, color: OUTLINE });
      // Cột tre chống mái & thúng mủng rau quả
      for (const cx of [140, 540, 940]) {
        g.rect(cx - 12, 430, 24, 890).fill({ color: 0xa16207 }).stroke({ width: 4, color: OUTLINE });
      }
      for (let bx = 110; bx < 980; bx += 220) {
        g.ellipse(bx + 70, 1210, 88, 36).fill({ color: 0xd97706 }).stroke({ width: 4, color: OUTLINE });
        g.circle(bx + 45, 1185, 22).fill({ color: 0x22c55e }).stroke({ width: 3, color: OUTLINE });
        g.circle(bx + 92, 1185, 22).fill({ color: 0xf97316 }).stroke({ width: 3, color: OUTLINE });
      }
      break;
    }

    case 'tra-da-via-he': {
      // Cây xanh bóng mát + tường phố cũ & ghế nhựa xanh đỏ
      g.rect(0, 0, 1080, 1320).fill({ color: 0xe0f2fe });
      g.rect(0, 460, 1080, 860).fill({ color: 0xf1f5f9 }).stroke({ width: 5, color: OUTLINE });
      // Tán cây bàng xanh rủ xuống góc trên
      g.circle(160, 260, 180).fill({ color: 0x16a34a }).stroke({ width: 5, color: OUTLINE });
      g.circle(340, 210, 140).fill({ color: 0x22c55e }).stroke({ width: 5, color: OUTLINE });
      // Biển "TRÀ ĐÁ" chữ nhật nền vàng viền đỏ
      g.roundRect(620, 560, 340, 130, 14).fill({ color: 0xfef08a }).stroke({ width: 6, color: 0xdc2626 });
      g.rect(660, 610, 260, 28).fill({ color: 0xdc2626, alpha: 0.78 });
      // Ghế nhựa thấp xanh dương đặc trưng trà đá vỉa hè
      for (const gx of [220, 780]) {
        g.roundRect(gx, 1220, 110, 24, 6).fill({ color: 0x2563eb }).stroke({ width: 4, color: OUTLINE });
        g.rect(gx + 14, 1244, 16, 76).fill({ color: 0x1d4ed8 }).stroke({ width: 3, color: OUTLINE });
        g.rect(gx + 80, 1244, 16, 76).fill({ color: 0x1d4ed8 }).stroke({ width: 3, color: OUTLINE });
      }
      // Gạch vỉa hè xám ô vuông
      for (let vx = 0; vx < 1080; vx += 135) {
        g.moveTo(vx, 1320).lineTo(vx, 1920).stroke({ width: 2, color: 0x475569, alpha: 0.45 });
      }
      break;
    }

    case 'cong-truong': {
      // Trời xanh nắng đẹp + hàng phượng vĩ đỏ
      g.rect(0, 0, 1080, 1320).fill({ color: 0x7dd3fc });
      g.circle(150, 420, 140).fill({ color: 0xef4444 }).stroke({ width: 5, color: OUTLINE });
      g.circle(930, 420, 140).fill({ color: 0x22c55e }).stroke({ width: 5, color: OUTLINE });
      // Tòa nhà lớp học tường vàng phía sau
      g.rect(140, 580, 800, 740).fill({ color: 0xfef08a }).stroke({ width: 5, color: OUTLINE });
      g.rect(120, 520, 840, 64).fill({ color: 0xdc2626 }).stroke({ width: 5, color: OUTLINE });
      // Hai trụ cổng trường + biển vòm đỏ
      g.rect(170, 340, 120, 980).fill({ color: 0xfef9c3 }).stroke({ width: 6, color: OUTLINE });
      g.rect(790, 340, 120, 980).fill({ color: 0xfef9c3 }).stroke({ width: 6, color: OUTLINE });
      g.roundRect(170, 290, 740, 110, 14).fill({ color: 0x1d4ed8 }).stroke({ width: 6, color: OUTLINE });
      g.roundRect(260, 326, 560, 36, 8).fill({ color: 0xfef08a, alpha: 0.92 });
      break;
    }

    case 'canh-dong-lua': {
      // Bầu trời rộng + dãy núi xa + mặt trời ấm
      g.rect(0, 0, 1080, 920).fill({ color: 0x7dd3fc });
      g.circle(540, 420, 92).fill({ color: 0xfef08a });
      g.poly([0, 920, 280, 640, 580, 920]).fill({ color: 0x60a5fa, alpha: 0.65 });
      g.poly([460, 920, 800, 610, 1080, 920]).fill({ color: 0x3b82f6, alpha: 0.55 });
      // Cánh đồng lúa chín vàng ươm trải rộng + bờ đê xanh
      g.rect(0, 920, 1080, 400).fill({ color: 0xfacc15 }).stroke({ width: 4, color: OUTLINE });
      for (let ry = 970; ry < 1310; ry += 48) {
        g.moveTo(0, ry).lineTo(1080, ry).stroke({ width: 3, color: 0xca8a04, alpha: 0.45 });
      }
      g.rect(0, 1320, 1080, 600).fill({ color: 0x65a30d });
      break;
    }

    case 'pho-co': {
      // Hoàng hôn phố cổ + tường vàng nghệ + mái ngói rêu + đèn lồng đỏ
      g.rect(0, 0, 1080, 1320).fill({ color: 0xfdba74 });
      const facades = [
        { x: 0, y: 460, w: 340, color: 0xfde047 },
        { x: 340, y: 400, w: 400, color: 0xfacc15 },
        { x: 740, y: 480, w: 340, color: 0xfef08a },
      ];
      for (const f of facades) {
        g.rect(f.x, f.y, f.w, 1320 - f.y).fill({ color: f.color }).stroke({ width: 5, color: OUTLINE });
        g.poly([f.x - 10, f.y, f.x + f.w / 2, f.y - 90, f.x + f.w + 10, f.y])
          .fill({ color: 0x92400e })
          .stroke({ width: 5, color: OUTLINE });
        g.roundRect(f.x + 60, f.y + 120, f.w - 120, 210, 10)
          .fill({ color: 0x78350f })
          .stroke({ width: 4, color: OUTLINE });
      }
      // Dây đèn lồng đỏ treo ngang phố cổ
      g.moveTo(0, 560).lineTo(1080, 560).stroke({ width: 4, color: OUTLINE });
      for (const lx of [190, 410, 650, 880]) {
        g.ellipse(lx, 610, 34, 46).fill({ color: 0xdc2626 }).stroke({ width: 4, color: OUTLINE });
        g.rect(lx - 14, 560, 28, 12).fill({ color: 0xfacc15 });
      }
      break;
    }

    case 'phong-tro': {
      // Tường sơn xanh nhạt phòng trọ + gác xép + quạt treo tường + bàn học gọn
      g.rect(0, 0, 1080, 1320).fill({ color: 0xe0f2fe });
      // Gác xép gỗ phía trên bên trái
      g.rect(0, 340, 560, 42).fill({ color: 0x92400e }).stroke({ width: 5, color: OUTLINE });
      g.rect(480, 382, 24, 938).fill({ color: 0x78350f }).stroke({ width: 4, color: OUTLINE });
      // Cửa sổ song sắt bên phải
      g.roundRect(650, 420, 310, 320, 10).fill({ color: 0xbae6fd }).stroke({ width: 6, color: OUTLINE });
      for (let bx = 710; bx <= 900; bx += 60) {
        g.moveTo(bx, 420).lineTo(bx, 740).stroke({ width: 4, color: OUTLINE });
      }
      // Bàn học nhỏ + lịch treo tường
      g.roundRect(120, 980, 420, 34, 8).fill({ color: 0xd97706 }).stroke({ width: 4, color: OUTLINE });
      g.rect(150, 1014, 24, 306).fill({ color: 0x92400e }).stroke({ width: 4, color: OUTLINE });
      g.rect(486, 1014, 24, 306).fill({ color: 0x92400e }).stroke({ width: 4, color: OUTLINE });
      g.roundRect(680, 830, 130, 170, 8).fill({ color: 0xffffff }).stroke({ width: 4, color: OUTLINE });
      g.rect(680, 830, 130, 44).fill({ color: 0xef4444 });
      break;
    }

    case 'palace-hall': {
      // Đại sảnh cung điện thảm đỏ: tường đỏ hoàng gia, khung tranh mạ vàng, đèn nến tường, sàn ca-rô & thảm đỏ
      g.rect(0, 0, 1080, 1320).fill({ color: 0x991b1b });
      // Cột gỗ vàng nâu hai bên tường + phào chân tường kem
      g.rect(110, 0, 74, 1260).fill({ color: 0x713f12 }).stroke({ width: 5, color: OUTLINE });
      g.rect(896, 0, 74, 1260).fill({ color: 0x713f12 }).stroke({ width: 5, color: OUTLINE });
      g.rect(0, 1180, 1080, 140).fill({ color: 0xd6bfa2 }).stroke({ width: 5, color: OUTLINE });
      // Khung tranh cổ điển mạ vàng chính giữa tường
      g.roundRect(270, 180, 540, 340, 8).fill({ color: 0x854d0e }).stroke({ width: 14, color: 0xca8a04 });
      g.rect(294, 204, 492, 292).fill({ color: 0x3f6212 });
      g.poly([294, 496, 460, 330, 620, 420, 786, 300, 786, 496]).fill({ color: 0x1a2e05, alpha: 0.72 });
      // 2 đèn nến tường tỏa ánh sáng ấm
      for (const sx of [146, 932]) {
        g.circle(sx, 260, 76).fill({ color: 0xfef08a, alpha: 0.2 });
        g.roundRect(sx - 20, 250, 14, 52, 4).fill({ color: 0xfef9c3 });
        g.roundRect(sx + 6, 250, 14, 52, 4).fill({ color: 0xfef9c3 });
        g.circle(sx - 13, 240, 11).fill({ color: 0xfacc15 });
        g.circle(sx + 13, 240, 11).fill({ color: 0xfacc15 });
      }
      // Sàn ca-rô vàng nâu + thảm đỏ viền vàng hoàng gia
      g.rect(0, 1320, 1080, 600).fill({ color: 0xa16207 });
      for (let r = 0; r < 6; r += 1) {
        for (let c = 0; c < 8; c += 1) {
          if ((r + c) % 2 === 0) {
            g.rect(c * 140, 1320 + r * 100, 140, 100).fill({ color: 0x713f12, alpha: 0.65 });
          }
        }
      }
      g.poly([120, 1320, 960, 1320, 1080, 1920, 0, 1920]).fill({ color: 0xdc2626 }).stroke({ width: 12, color: 0xfacc15 });
      break;
    }

    case 'inventor-workshop': {
      // Phòng thí nghiệm nhà phát minh: tường sọc cổ điển, cửa sổ rèm xanh, đồng hồ tròn, bóng đèn treo & bàn gỗ
      g.rect(0, 0, 1080, 1320).fill({ color: 0x4b533b });
      for (let sx = 0; sx < 1080; sx += 54) {
        g.rect(sx, 0, 26, 1320).fill({ color: 0x3b422d, alpha: 0.55 });
      }
      // Cửa sổ kính bên phải có rèm xanh cổ điển
      g.roundRect(620, 240, 380, 440, 8).fill({ color: 0x1e293b }).stroke({ width: 10, color: 0x451a03 });
      g.moveTo(810, 240).lineTo(810, 680).stroke({ width: 8, color: 0x451a03 });
      g.moveTo(620, 460).lineTo(1000, 460).stroke({ width: 8, color: 0x451a03 });
      g.poly([600, 220, 710, 220, 675, 720, 585, 720]).fill({ color: 0x1d4ed8 }).stroke({ width: 5, color: OUTLINE });
      g.poly([910, 220, 1020, 220, 1035, 720, 945, 720]).fill({ color: 0x1d4ed8 }).stroke({ width: 5, color: OUTLINE });
      // Đồng hồ tròn cổ điển treo tường bên trái
      g.circle(230, 420, 94).fill({ color: 0xfef9c3 }).stroke({ width: 12, color: 0x451a03 });
      g.moveTo(230, 420).lineTo(230, 360).stroke({ width: 7, color: 0x111827, cap: 'round' });
      g.moveTo(230, 420).lineTo(278, 442).stroke({ width: 6, color: 0x111827, cap: 'round' });
      // Bóng đèn sợi đốt treo trần tỏa ánh sáng vàng ấm
      g.moveTo(470, 0).lineTo(470, 250).stroke({ width: 6, color: 0x1e293b });
      g.circle(470, 290, 150).fill({ color: 0xfde047, alpha: 0.16 });
      g.circle(470, 286, 36).fill({ color: 0xfef08a }).stroke({ width: 5, color: OUTLINE });
      // Bàn thí nghiệm gỗ nâu ấm phía dưới
      g.rect(0, 1280, 1080, 640).fill({ color: 0x6b4423 }).stroke({ width: 6, color: OUTLINE });
      g.rect(0, 1280, 1080, 38).fill({ color: 0x854d0e });
      break;
    }

    case 'lake-shore': {
      // Bờ hồ yên bình: trời xanh, núi xa, mặt hồ gợn sóng, cầu tàu gỗ & bãi đá cuội
      g.rect(0, 0, 1080, 920).fill({ color: 0x7dd3fc });
      g.circle(840, 260, 74).fill({ color: 0xfef08a });
      g.poly([0, 920, 260, 620, 560, 920]).fill({ color: 0x3b82f6, alpha: 0.52 });
      g.poly([420, 920, 780, 590, 1080, 920]).fill({ color: 0x2563eb, alpha: 0.48 });
      // Mặt hồ xanh ngọc
      g.rect(0, 920, 1080, 400).fill({ color: 0x0284c7 }).stroke({ width: 4, color: OUTLINE });
      for (let wy = 970; wy < 1300; wy += 52) {
        g.moveTo(80, wy).lineTo(1000, wy).stroke({ width: 3, color: 0xbae6fd, alpha: 0.45 });
      }
      // Cầu tàu gỗ bên trái
      g.rect(0, 1140, 280, 32).fill({ color: 0x92400e }).stroke({ width: 4, color: OUTLINE });
      g.rect(60, 1172, 22, 130).fill({ color: 0x78350f }).stroke({ width: 3, color: OUTLINE });
      g.rect(220, 1172, 22, 130).fill({ color: 0x78350f }).stroke({ width: 3, color: OUTLINE });
      // Bờ cỏ & đá cuội
      g.rect(0, 1320, 1080, 600).fill({ color: 0x65a30d });
      for (const [rx, ry, rw] of [[180, 1360, 34], [320, 1390, 24], [790, 1370, 30], [920, 1410, 22]]) {
        g.ellipse(rx!, ry!, rw!, rw! * 0.5).fill({ color: 0x94a3b8 }).stroke({ width: 3, color: OUTLINE });
      }
      break;
    }

    case 'beach-coast': {
      // Bãi biển nhiệt đới: trời xanh, mặt biển, sóng trắng & bãi cát vàng + cây dừa
      g.rect(0, 0, 1080, 900).fill({ color: 0x38bdf8 });
      g.circle(860, 250, 78).fill({ color: 0xfef08a });
      g.rect(0, 900, 1080, 410).fill({ color: 0x0284c7 });
      g.rect(0, 1230, 1080, 80).fill({ color: 0x22d3ee });
      g.rect(0, 1310, 1080, 610).fill({ color: 0xf3d69c });
      g.moveTo(0, 1310).lineTo(1080, 1310).stroke({ width: 10, color: 0xffffff, alpha: 0.8 });
      // Thân dừa nghiêng bên trái
      g.moveTo(90, 1340).quadraticCurveTo(150, 980, 210, 680).stroke({ width: 28, color: 0x78350f, cap: 'round' });
      g.circle(210, 670, 110).fill({ color: 0x16a34a }).stroke({ width: 5, color: OUTLINE });
      break;
    }

    case 'forest-camp': {
      // Rừng thông & khu cắm trại: hoàng hôn, hàng thông, lều vải & lửa trại
      g.rect(0, 0, 1080, 1320).fill({ color: 0x312e81 });
      g.rect(0, 640, 1080, 680).fill({ color: 0xf97316, alpha: 0.45 });
      for (const tx of [120, 290, 820, 960]) {
        g.rect(tx - 16, 1060, 32, 260).fill({ color: 0x451a03 });
        g.poly([tx, 580, tx + 110, 1090, tx - 110, 1090]).fill({ color: 0x14532d }).stroke({ width: 4, color: OUTLINE });
      }
      // Lều tam giác cam ấm
      g.poly([310, 1320, 540, 920, 770, 1320]).fill({ color: 0xf59e0b }).stroke({ width: 5, color: OUTLINE });
      g.poly([470, 1320, 540, 1070, 610, 1320]).fill({ color: 0x451a03 });
      g.rect(0, 1320, 1080, 600).fill({ color: 0x365314 });
      // Đống lửa trại
      g.circle(540, 1390, 58).fill({ color: 0xf97316, alpha: 0.35 });
      g.poly([505, 1410, 540, 1325, 575, 1410]).fill({ color: 0xfacc15 }).stroke({ width: 4, color: 0xea580c });
      break;
    }

    case 'classroom': {
      // Lớp học hiện đại: tường kem, bảng xanh lớn, cửa sổ & bàn ghế
      g.rect(0, 0, 1080, 1320).fill({ color: 0xfef9c3 });
      g.roundRect(140, 320, 800, 440, 12).fill({ color: 0x14532d }).stroke({ width: 14, color: 0x92400e });
      g.moveTo(220, 430).lineTo(680, 430).stroke({ width: 5, color: 0xf8fafc, alpha: 0.55 });
      g.moveTo(220, 500).lineTo(560, 500).stroke({ width: 5, color: 0xf8fafc, alpha: 0.45 });
      g.circle(540, 210, 52).fill({ color: 0xffffff }).stroke({ width: 6, color: OUTLINE });
      g.rect(0, 1320, 1080, 600).fill({ color: 0xb4845c });
      break;
    }

    case 'hospital-clinic': {
      // Phòng khám & Y tế: tường trắng xanh, chữ thập y tế, màn hình ECG & giường khám
      g.rect(0, 0, 1080, 1320).fill({ color: 0xf0f9ff });
      g.rect(0, 960, 1080, 360).fill({ color: 0xe0f2fe });
      g.roundRect(470, 250, 140, 140, 20).fill({ color: 0xffffff }).stroke({ width: 5, color: 0x0ea5e9 });
      g.rect(522, 278, 36, 84).fill({ color: 0x0284c7 });
      g.rect(498, 302, 84, 36).fill({ color: 0x0284c7 });
      g.roundRect(700, 500, 260, 190, 12).fill({ color: 0x0f172a }).stroke({ width: 6, color: 0x475569 });
      g.moveTo(720, 595).lineTo(790, 595).lineTo(815, 540).lineTo(845, 645).lineTo(870, 595).lineTo(940, 595).stroke({ width: 5, color: 0x22c55e });
      g.rect(0, 1320, 1080, 600).fill({ color: 0xcbd5e1 });
      break;
    }

    case 'science-lab': {
      // Phòng thí nghiệm công nghệ cao: tường tối kỹ thuật, trụ mẫu sinh học & bảng hologram
      g.rect(0, 0, 1080, 1320).fill({ color: 0x0f172a });
      g.roundRect(140, 360, 210, 620, 20).fill({ color: 0x083344 }).stroke({ width: 6, color: 0x06b6d4 });
      g.roundRect(730, 360, 210, 620, 20).fill({ color: 0x2e1065 }).stroke({ width: 6, color: 0xa855f7 });
      g.circle(540, 560, 140).stroke({ width: 5, color: 0x22d3ee, alpha: 0.7 });
      g.rect(0, 1320, 1080, 600).fill({ color: 0x1e293b });
      break;
    }

    case 'space-station': {
      // Trạm vũ trụ ngoài không gian: cửa kính cong nhìn ra Trái Đất & sao
      g.rect(0, 0, 1080, 1320).fill({ color: 0x020617 });
      g.circle(540, 1080, 520).fill({ color: 0x1d4ed8 }).stroke({ width: 12, color: 0x38bdf8, alpha: 0.65 });
      g.ellipse(420, 900, 140, 80).fill({ color: 0x22c55e, alpha: 0.75 });
      g.ellipse(690, 960, 110, 65).fill({ color: 0x22c55e, alpha: 0.7 });
      // Khung khoang tàu vũ trụ
      g.rect(0, 0, 110, 1320).fill({ color: 0x1e293b }).stroke({ width: 5, color: 0x475569 });
      g.rect(970, 0, 110, 1320).fill({ color: 0x1e293b }).stroke({ width: 5, color: 0x475569 });
      g.rect(0, 1320, 1080, 600).fill({ color: 0x0f172a });
      break;
    }

    case 'ancient-library': {
      // Thư viện cổ điển: kệ sách gỗ nhiều tầng, đèn chụp xanh & sàn gỗ ấm
      g.rect(0, 0, 1080, 1320).fill({ color: 0x451a03 });
      for (let sy = 260; sy <= 1080; sy += 160) {
        g.rect(80, sy, 920, 18).fill({ color: 0x78350f }).stroke({ width: 3, color: OUTLINE });
        for (let bx = 100; bx < 950; bx += 42) {
          const bh = 95 + ((bx * 17 + sy) % 36);
          const col = (bx + sy) % 3 === 0 ? 0x991b1b : (bx + sy) % 3 === 1 ? 0x1e3a8a : 0x166534;
          g.rect(bx, sy - bh, 32, bh).fill({ color: col }).stroke({ width: 2, color: OUTLINE });
        }
      }
      g.circle(540, 1210, 90).fill({ color: 0xfde047, alpha: 0.25 });
      g.poly([490, 1220, 540, 1170, 590, 1220]).fill({ color: 0x10b981 }).stroke({ width: 4, color: OUTLINE });
      g.rect(0, 1320, 1080, 600).fill({ color: 0x5c3a21 });
      break;
    }
  }

  container.addChild(g);
  return container;
}
