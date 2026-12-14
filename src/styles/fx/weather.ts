import { Container, Graphics } from 'pixi.js';
import { createPrng, hashStringToSeed } from '../../shared/prng';
import type { WeatherFx } from '../../shared/schemas';

export interface WeatherFxRenderParams {
  weather: WeatherFx;
  stageWidth: number;
  stageHeight: number;
  timeMs: number;
  seed: number;
  shotId: string;
}

/**
 * Dựng lớp hiệu ứng thời tiết & môi trường tất định 100% theo PRNG seed + timeMs.
 * Dùng Graphics thuần (0 Filter/RenderTexture phụ) nên an toàn tuyệt đối cho ngân sách 4GB VRAM.
 */
export function buildWeatherFxLayer(params: WeatherFxRenderParams): Container | null {
  const { weather, stageWidth: w, stageHeight: h, timeMs, seed, shotId } = params;
  if (weather === 'none') return null;

  const container = new Container();
  const g = new Graphics();
  const tSec = timeMs / 1000;
  const rng = createPrng(hashStringToSeed(`${seed}:${shotId}:weather:${weather}`));

  switch (weather) {
    case 'rain': {
      // Ám trời mát dịu + 54 hạt mưa rơi xiên tất định + vệt bắn dưới chân
      g.rect(0, 0, w, h).fill({ color: 0x0f172a, alpha: 0.14 });
      for (let i = 0; i < 54; i += 1) {
        const baseX = rng.range(0, w + 260);
        const baseY = rng.range(0, h);
        const speed = rng.range(920, 1480);
        const len = rng.range(28, 56);
        const y = (baseY + tSec * speed) % (h + 120) - 60;
        const x = (baseX - (y * 0.22) + w + 260) % (w + 260) - 100;
        g.moveTo(x, y)
          .lineTo(x - len * 0.22, y + len)
          .stroke({ width: 2.4, color: 0xbae6fd, alpha: 0.56 });
      }
      // Vệt gió lùa nhẹ đi cùng mưa
      for (let wi = 0; wi < 4; wi += 1) {
        const wx = ((w + 260 - ((tSec * (320 + wi * 45) + wi * 310) % (w + 420))) - 140);
        const wy = 280 + wi * 310 + Math.sin(tSec * 3.1 + wi) * 18;
        g.moveTo(wx, wy)
          .quadraticCurveTo(wx - 85, wy + 22, wx - 175, wy + 44)
          .stroke({ width: 3, color: 0xe0f2fe, alpha: 0.24, cap: 'round' });
      }
      // Vòng nước nhỏ dưới mặt đất
      for (let s = 0; s < 10; s += 1) {
        const sx = rng.range(90, w - 90);
        const sy = rng.range(1360, 1520);
        const phase = (tSec * 2.2 + rng.range(0, 1)) % 1;
        g.ellipse(sx, sy, 6 + phase * 22, 3 + phase * 6).stroke({
          width: 2,
          color: 0xe0f2fe,
          alpha: (1 - phase) * 0.45,
        });
      }
      break;
    }

    case 'snow': {
      g.rect(0, 0, w, h).fill({ color: 0xe0f2fe, alpha: 0.08 });
      for (let i = 0; i < 48; i += 1) {
        const baseX = rng.range(0, w);
        const baseY = rng.range(0, h);
        const speed = rng.range(85, 190);
        const sway = rng.range(18, 55);
        const phase = rng.range(0, Math.PI * 2);
        const r = rng.range(3, 8.5);
        const y = (baseY + tSec * speed) % (h + 60) - 30;
        const x = baseX + Math.sin(tSec * 1.4 + phase) * sway;
        g.circle(x, y, r).fill({ color: 0xffffff, alpha: rng.range(0.55, 0.92) });
      }
      break;
    }

    case 'leaves': {
      // Các luồng gió trong suốt uốn xoáy giúp người xem nhìn thấy rõ chiều gió cuốn lá bay
      for (let wi = 0; wi < 4; wi += 1) {
        const span = w + 460;
        const x0 = ((tSec * (220 + wi * 48) + wi * 340) % span) - 240;
        const y0 = 260 + wi * 320 + Math.sin(tSec * 2.2 + wi * 1.3) * 24;
        const fade = Math.sin(Math.max(0, Math.min(1, (x0 + 240) / span)) * Math.PI);
        if (fade > 0.05) {
          g.moveTo(x0, y0)
            .bezierCurveTo(x0 + 80, y0 - 28, x0 + 160, y0 + 26, x0 + 245, y0 - 10)
            .stroke({ width: 4.5, color: 0xf8fafc, alpha: 0.36 * fade, cap: 'round' });
          g.arc(x0 + 238, y0 - 22, 13, Math.PI * 0.35, Math.PI * 1.65)
            .stroke({ width: 3.4, color: 0xf8fafc, alpha: 0.3 * fade, cap: 'round' });
        }
      }

      // Lá hình thoi nhọn 2 đầu có gân lá xoay nghiêng sống động theo gió
      const leafColors = [0xf59e0b, 0xea580c, 0x22c55e, 0x84cc16, 0xfbbf24];
      for (let i = 0; i < 24; i += 1) {
        const baseX = rng.range(-80, w + 80);
        const baseY = rng.range(0, h);
        const speedY = rng.range(105, 220);
        const driftX = rng.range(110, 210);
        const phase = rng.range(0, Math.PI * 2);
        const color = leafColors[i % leafColors.length]!;
        const y = (baseY + tSec * speedY) % (h + 120) - 60;
        const x = (baseX + tSec * driftX + Math.sin(tSec * 2.3 + phase) * 52) % (w + 180) - 90;
        const angle = Math.sin(tSec * 3.1 + phase) * 0.95 + 0.35;
        const len = rng.range(14, 22);
        const wid = len * (0.38 + 0.14 * Math.abs(Math.cos(tSec * 3.8 + phase)));
        const cosA = Math.cos(angle);
        const sinA = Math.sin(angle);
        const tipX = x + cosA * len;
        const tipY = y + sinA * len;
        const tailX = x - cosA * len;
        const tailY = y - sinA * len;
        const side1X = x - sinA * wid;
        const side1Y = y + cosA * wid;
        const side2X = x + sinA * wid;
        const side2Y = y - cosA * wid;

        g.poly([tailX, tailY, side1X, side1Y, tipX, tipY, side2X, side2Y])
          .fill({ color, alpha: 0.9 })
          .stroke({ width: 1.5, color: 0x1e293b, alpha: 0.45 });
        g.moveTo(tailX, tailY).lineTo(tipX, tipY).stroke({ width: 1.4, color: 0xfef9c3, alpha: 0.65 });
      }
      break;
    }

    case 'sunbeams': {
      // Quầng nắng mềm nhiều vòng đồng tâm đặt ngoài góc trên-trái (không tạo đĩa tròn cắt cạnh)
      const pulse = 0.9 + 0.1 * Math.sin(tSec * 1.3);
      const originX = -60;
      const originY = -40;
      const haloSteps = 10;
      for (let step = haloSteps; step >= 1; step -= 1) {
        const frac = step / haloSteps;
        const r = 110 + frac * 460;
        const alpha = Math.pow(1 - frac, 1.8) * 0.095 * pulse;
        if (alpha > 0.002) {
          g.circle(originX + 110, originY + 90, r).fill({ color: 0xfef3c7, alpha });
        }
      }

      // Các tia nắng phân đoạn mờ dần cả theo chiều dài lẫn chiều ngang (không cắt ngang đột ngột)
      const beamSpecs = [
        { angleDeg: 58, spreadDeg: 8.5, length: h * 0.88, peakAlpha: 0.022 },
        { angleDeg: 47, spreadDeg: 7.0, length: h * 0.82, peakAlpha: 0.018 },
        { angleDeg: 36, spreadDeg: 6.0, length: h * 0.72, peakAlpha: 0.015 },
      ];
      const segments = 10;
      for (let bi = 0; bi < beamSpecs.length; bi += 1) {
        const spec = beamSpecs[bi]!;
        const swayDeg = Math.sin(tSec * 0.65 + bi * 1.7) * 1.2;
        const centerRad = ((spec.angleDeg + swayDeg) * Math.PI) / 180;
        // 3 lớp độ rộng lồng nhau tạo biên tia mềm tự nhiên
        const widthScales = [1.0, 0.66, 0.36];
        const widthWeights = [0.42, 0.68, 1.0];
        for (let wi = 0; wi < widthScales.length; wi += 1) {
          const halfSpread = ((spec.spreadDeg * widthScales[wi]!) * Math.PI) / 180;
          const a1 = centerRad - halfSpread;
          const a2 = centerRad + halfSpread;
          for (let s = 0; s < segments; s += 1) {
            const f0 = s / segments;
            const f1 = (s + 1) / segments;
            const r0 = 40 + f0 * spec.length;
            const r1 = 40 + f1 * spec.length;
            // Mờ mượt từ nguồn sáng về 0 trước khi kết thúc (không có đường cắt đáy)
            const fadeLen = Math.pow(1 - (f0 + f1) * 0.5, 1.85);
            const alpha = spec.peakAlpha * widthWeights[wi]! * fadeLen * pulse;
            if (alpha < 0.0012) continue;
            g.poly([
              originX + Math.cos(a1) * r0,
              originY + Math.sin(a1) * r0,
              originX + Math.cos(a2) * r0,
              originY + Math.sin(a2) * r0,
              originX + Math.cos(a2) * r1,
              originY + Math.sin(a2) * r1,
              originX + Math.cos(a1) * r1,
              originY + Math.sin(a1) * r1,
            ]).fill({ color: 0xfef9c3, alpha });
          }
        }
      }

      // Hạt bụi nắng lấp lánh mềm nhiều lớp
      for (let i = 0; i < 16; i += 1) {
        const px = rng.range(60, w - 60);
        const py = rng.range(120, h * 0.72);
        const phase = rng.range(0, Math.PI * 2);
        const r = rng.range(2.0, 4.5);
        const alpha = 0.16 + 0.26 * (0.5 + 0.5 * Math.sin(tSec * 2.1 + phase));
        const mx = px + Math.sin(tSec * 0.9 + phase) * 14;
        const my = py + Math.cos(tSec * 0.7 + phase) * 8;
        g.circle(mx, my, r * 2.4).fill({ color: 0xfef08a, alpha: alpha * 0.2 });
        g.circle(mx, my, r).fill({ color: 0xfffbeb, alpha });
      }
      break;
    }

    case 'fireworks': {
      const burstColors = [0xf43f5e, 0xfacc15, 0x38bdf8, 0xa855f7, 0x4ade80];
      for (let b = 0; b < 4; b += 1) {
        const cx = rng.range(190, w - 190);
        const cy = rng.range(280, 760);
        const offset = rng.range(0, 1.4);
        const period = 1.6;
        const phase = ((tSec + offset) % period) / period;
        const maxR = rng.range(120, 210);
        const color = burstColors[b % burstColors.length]!;
        const rays = 14;
        for (let r = 0; r < rays; r += 1) {
          const angle = (r / rays) * Math.PI * 2;
          const dist = maxR * Math.sin(phase * Math.PI * 0.5);
          const x = cx + Math.cos(angle) * dist;
          const y = cy + Math.sin(angle) * dist + phase * phase * 42;
          const alpha = Math.max(0, 1 - phase);
          g.circle(x, y, 4.5 * alpha + 1.5).fill({ color, alpha: alpha * 0.92 });
        }
      }
      break;
    }

    case 'night-vignette': {
      // Màn đêm xanh đậm + trăng lưỡi liềm góc trên + đom đóm ấm
      g.rect(0, 0, w, h).fill({ color: 0x090d1f, alpha: 0.36 });
      g.circle(880, 250, 56).fill({ color: 0xfef08a, alpha: 0.88 });
      g.circle(902, 238, 48).fill({ color: 0x0f172a, alpha: 0.85 });
      for (let i = 0; i < 20; i += 1) {
        const fx = rng.range(80, w - 80);
        const fy = rng.range(480, h * 0.8);
        const phase = rng.range(0, Math.PI * 2);
        const glow = 0.25 + 0.65 * (0.5 + 0.5 * Math.sin(tSec * 2.6 + phase));
        const mx = fx + Math.sin(tSec * 0.9 + phase) * 26;
        const my = fy + Math.cos(tSec * 0.7 + phase) * 18;
        g.circle(mx, my, 9).fill({ color: 0xfde047, alpha: glow * 0.22 });
        g.circle(mx, my, 3.5).fill({ color: 0xfef08a, alpha: glow });
      }
      break;
    }
  }

  container.addChild(g);
  return container;
}
