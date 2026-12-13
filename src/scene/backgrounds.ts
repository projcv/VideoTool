import { Container, Graphics } from 'pixi.js';
import { BACKGROUND_MANIFEST } from '../shared/assets';

const OUTLINE = 0x1e293b;

function hex(color: string): number {
  return parseInt(color.replace('#', ''), 16);
}

/** Vẽ 8 bối cảnh đời sống Việt Nam chuẩn 1080×1920 bằng PixiJS v8 Graphics */
export function buildBackgroundLayer(backgroundId: string): Container {
  const meta = BACKGROUND_MANIFEST.find((b) => b.id === backgroundId);
  if (!meta) {
    throw new Error(`Bối cảnh "${backgroundId}" không tồn tại trong thư viện tài nguyên.`);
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
  }

  container.addChild(g);
  return container;
}
