import * as THREE from 'three';
import { createPrng, hashStringToSeed } from '../shared/prng';
import type { TimeOfDay } from '../shared/schemas';

const textureCache = new Map<string, THREE.CanvasTexture>();

function makeCanvas(w: number, h: number): { canvas: HTMLCanvasElement; ctx: CanvasRenderingContext2D } | null {
  if (typeof document === 'undefined') return null;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  return { canvas, ctx };
}

function finalizeTexture(
  key: string,
  canvas: HTMLCanvasElement,
  repeatX = 1,
  repeatY = 1,
  maxAnisotropy = 4,
  clampEdge = false,
): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = clampEdge ? THREE.ClampToEdgeWrapping : THREE.RepeatWrapping;
  tex.wrapT = clampEdge ? THREE.ClampToEdgeWrapping : THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.anisotropy = Math.max(1, maxAnisotropy);
  tex.needsUpdate = true;
  textureCache.set(key, tex);
  return tex;
}

/** Kết cấu vòm trời 3D (Sky Dome) có dải màu khí quyển giàu độ sâu, mây vẽ lớp và sao đêm */
export function getSkyDomeTexture(
  timeOfDay: TimeOfDay,
  seed = 101,
  anisotropy = 4,
): THREE.CanvasTexture | null {
  const key = `skydome:${timeOfDay}:${seed}`;
  const existing = textureCache.get(key);
  if (existing) return existing;

  const pack = makeCanvas(1024, 512);
  if (!pack) return null;
  const { canvas, ctx } = pack;
  const rng = createPrng(hashStringToSeed(key));

  // Dải chuyển sắc bầu trời từ đỉnh thiên đỉnh (y=0) xuống chân trời (y=290) và nền đất (y=512)
  const grad = ctx.createLinearGradient(0, 0, 0, 512);
  if (timeOfDay === 'night') {
    grad.addColorStop(0.0, '#040816');
    grad.addColorStop(0.32, '#0A1733');
    grad.addColorStop(0.52, '#172E5A');
    grad.addColorStop(0.60, '#1D3968');
    grad.addColorStop(0.75, '#0B1222');
    grad.addColorStop(1.0, '#050811');
  } else if (timeOfDay === 'sunset') {
    grad.addColorStop(0.0, '#1E1B4B');
    grad.addColorStop(0.24, '#5B2156');
    grad.addColorStop(0.42, '#C2413B');
    grad.addColorStop(0.53, '#F58529');
    grad.addColorStop(0.60, '#FDE07A');
    grad.addColorStop(0.72, '#4A251B');
    grad.addColorStop(1.0, '#241410');
  } else {
    grad.addColorStop(0.0, '#1A5FC2');
    grad.addColorStop(0.26, '#3890E8');
    grad.addColorStop(0.47, '#7EC8FA');
    grad.addColorStop(0.57, '#D4EEFF');
    grad.addColorStop(0.63, '#F4F8FC');
    grad.addColorStop(0.78, '#6B8CA6');
    grad.addColorStop(1.0, '#3D5263');
  }
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 1024, 512);

  if (timeOfDay === 'night') {
    // Dải sao trời lấp lánh khắp bán cầu trên
    for (let i = 0; i < 320; i += 1) {
      const sx = rng.range(0, 1024);
      const sy = rng.range(8, 255);
      const sr = rng.next() < 0.14 ? rng.range(1.6, 2.6) : rng.range(0.7, 1.4);
      ctx.fillStyle = i % 5 === 0 ? '#BAE6FD' : i % 7 === 0 ? '#FEF08A' : '#F8FAFC';
      ctx.globalAlpha = rng.range(0.42, 0.96);
      ctx.beginPath();
      ctx.arc(sx, sy, sr, 0, Math.PI * 2);
      ctx.fill();
    }
    // Mây đêm mờ nhẹ gần chân trời
    for (let c = 0; c < 8; c += 1) {
      const cx = rng.range(40, 980);
      const cy = rng.range(190, 260);
      const cw = rng.range(90, 180);
      ctx.globalAlpha = 0.16;
      ctx.fillStyle = '#3B82F6';
      ctx.beginPath();
      ctx.ellipse(cx, cy, cw, rng.range(12, 22), 0, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  } else {
    // Mây tích kiểu hoạt hình có bóng dưới mát và đỉnh nắng sáng rõ khối
    const cloudCount = timeOfDay === 'sunset' ? 14 : 16;
    for (let c = 0; c < cloudCount; c += 1) {
      const cx = (c / cloudCount) * 1024 + rng.range(-36, 36);
      const cy = rng.range(110, 245);
      const scale = rng.range(0.7, 1.45);
      const puffs = 5;

      // Lớp bóng đáy mây
      ctx.fillStyle = timeOfDay === 'sunset' ? 'rgba(130,45,75,0.48)' : 'rgba(124,166,214,0.42)';
      for (let p = 0; p < puffs; p += 1) {
        const px = cx + (p - 2) * 24 * scale;
        const py = cy + 8 * scale + Math.abs(p - 2) * 3;
        const rx = (28 - Math.abs(p - 2) * 4) * scale;
        const ry = (13 - Math.abs(p - 2) * 2) * scale;
        ctx.beginPath();
        ctx.ellipse(px, py, rx, ry, 0, 0, Math.PI * 2);
        ctx.fill();
      }

      // Lớp thân mây sáng
      ctx.fillStyle = timeOfDay === 'sunset' ? 'rgba(255,214,158,0.84)' : 'rgba(255,255,255,0.92)';
      for (let p = 0; p < puffs; p += 1) {
        const px = cx + (p - 2) * 22 * scale;
        const py = cy + Math.abs(p - 2) * 4 * scale - (p === 2 ? 9 * scale : 2 * scale);
        const rx = (26 - Math.abs(p - 2) * 3.5) * scale;
        const ry = (16 - Math.abs(p - 2) * 2.5) * scale;
        ctx.beginPath();
        ctx.ellipse(px, py, rx, ry, 0, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }

  return finalizeTexture(key, canvas, 1, 1, anisotropy, true);
}

/** Kết cấu mặt đường nhựa đô thị / đá lát phố cổ có hạt nhựa, vệt bánh xe và vạch sơn sắc nét */
export function getAsphaltRoadTexture(
  isNight: boolean,
  isOldTown = false,
  anisotropy = 4,
): THREE.CanvasTexture | null {
  const key = `road:${isNight ? 'n' : 'd'}:${isOldTown ? 'old' : 'asp'}`;
  const existing = textureCache.get(key);
  if (existing) return existing;

  const pack = makeCanvas(512, 512);
  if (!pack) return null;
  const { canvas, ctx } = pack;
  const rng = createPrng(hashStringToSeed(key));

  if (isOldTown) {
    // Đường lát đá chẻ phố cổ Việt Nam giàu sắc độ ấm-xám
    ctx.fillStyle = isNight ? '#1E2430' : '#4E4742';
    ctx.fillRect(0, 0, 512, 512);
    const rows = 16;
    const cols = 10;
    const rh = 512 / rows;
    const cw = 512 / cols;
    for (let r = 0; r < rows; r += 1) {
      const off = (r % 2) * (cw * 0.5);
      for (let c = -1; c <= cols; c += 1) {
        const shade = rng.range(-12, 14);
        const baseR = (isNight ? 48 : 112) + shade;
        const baseG = (isNight ? 52 : 104) + shade;
        const baseB = (isNight ? 62 : 96) + shade;
        ctx.fillStyle = `rgb(${Math.round(baseR)},${Math.round(baseG)},${Math.round(baseB)})`;
        ctx.fillRect(c * cw + off + 2, r * rh + 2, cw - 4, rh - 4);
      }
    }
  } else {
    // Mặt nhựa đường tối giàu tương phản để nhân vật và ánh đèn nổi bật
    ctx.fillStyle = isNight ? '#192130' : '#313946';
    ctx.fillRect(0, 0, 512, 512);

    // Vệt bánh xe hai làn đường tạo chiều sâu thực tế
    ctx.fillStyle = isNight ? 'rgba(0,0,0,0.22)' : 'rgba(15,23,42,0.16)';
    ctx.fillRect(102, 0, 96, 512);
    ctx.fillRect(314, 0, 96, 512);

    // Viền rãnh nước hai mép lòng đường
    ctx.fillStyle = isNight ? 'rgba(0,0,0,0.4)' : 'rgba(15,23,42,0.34)';
    ctx.fillRect(0, 0, 26, 512);
    ctx.fillRect(486, 0, 26, 512);

    // Vạch biên trắng sắc nét hai bên đường
    ctx.fillStyle = isNight ? '#94A3B8' : '#E2E8F0';
    ctx.fillRect(30, 0, 10, 512);
    ctx.fillRect(472, 0, 10, 512);

    // Hạt nhựa đường mịn
    for (let i = 0; i < 3200; i += 1) {
      ctx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.06)' : 'rgba(0,0,0,0.14)';
      ctx.fillRect(rng.range(0, 512), rng.range(0, 512), 2.5, 2.5);
    }
  }

  return finalizeTexture(key, canvas, 1, 9, anisotropy);
}

/** Kết cấu gạch lát vỉa hè terrazzo / gạch block đặc trưng đường phố Việt Nam */
export function getSidewalkPaverTexture(
  isNight: boolean,
  warmTone = false,
  anisotropy = 4,
): THREE.CanvasTexture | null {
  const key = `sidewalk:${isNight ? 'n' : 'd'}:${warmTone ? 'w' : 'c'}`;
  const existing = textureCache.get(key);
  if (existing) return existing;

  const pack = makeCanvas(512, 512);
  if (!pack) return null;
  const { canvas, ctx } = pack;
  const rng = createPrng(hashStringToSeed(key));

  ctx.fillStyle = isNight ? '#1E293B' : warmTone ? '#786B5E' : '#64748B';
  ctx.fillRect(0, 0, 512, 512);

  const cells = 4;
  const sz = 512 / cells;
  for (let r = 0; r < cells; r += 1) {
    for (let c = 0; c < cells; c += 1) {
      const alt = (r + c) % 2 === 0;
      const base = isNight
        ? alt ? '#334155' : '#2B374B'
        : warmTone
          ? alt ? '#D6C7B2' : '#C8B69E'
          : alt ? '#CBD5E1' : '#BAC6D4';
      const x0 = c * sz + 4;
      const y0 = r * sz + 4;
      ctx.fillStyle = base;
      ctx.fillRect(x0, y0, sz - 8, sz - 8);

      // Gờ vát sáng góc trên và bóng góc dưới từng viên gạch
      ctx.fillStyle = 'rgba(255,255,255,0.14)';
      ctx.fillRect(x0, y0, sz - 8, 4);
      ctx.fillStyle = 'rgba(15,23,42,0.14)';
      ctx.fillRect(x0, y0 + sz - 12, sz - 8, 4);

      // Hoa văn rãnh chéo viên gạch vỉa hè Sài Gòn / Hà Nội
      ctx.strokeStyle = isNight ? 'rgba(15,23,42,0.38)' : 'rgba(51,65,85,0.22)';
      ctx.lineWidth = 2;
      ctx.strokeRect(x0 + 16, y0 + 16, sz - 40, sz - 40);
    }
  }

  for (let i = 0; i < 900; i += 1) {
    ctx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.05)' : 'rgba(0,0,0,0.07)';
    ctx.fillRect(rng.range(0, 512), rng.range(0, 512), 3, 3);
  }

  return finalizeTexture(key, canvas, 2, 16, anisotropy);
}

/** Kết cấu mặt tiền nhà phố / chung cư / phố cổ nhiều tầng có khung cửa sổ, phào chỉ và ánh sáng nội thất */
export function getShophouseFacadeTexture(
  wallHex: string,
  trimHex: string,
  isNight: boolean,
  isSunset: boolean,
  isOldTown: boolean,
  seed: number,
  anisotropy = 4,
): THREE.CanvasTexture | null {
  const key = `facade:${wallHex}:${trimHex}:${isNight ? 'n' : isSunset ? 's' : 'd'}:${isOldTown ? 'old' : 'std'}:${seed}`;
  const existing = textureCache.get(key);
  if (existing) return existing;

  const pack = makeCanvas(512, 512);
  if (!pack) return null;
  const { canvas, ctx } = pack;
  const rng = createPrng(hashStringToSeed(key));

  // Tường sơn vôi/stucco giàu chiều sâu
  ctx.fillStyle = wallHex;
  ctx.fillRect(0, 0, 512, 512);

  // Hạt sơn tường + vệt thời gian nhẹ
  for (let i = 0; i < 1600; i += 1) {
    ctx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.045)' : 'rgba(0,0,0,0.065)';
    ctx.fillRect(rng.range(0, 512), rng.range(0, 512), rng.range(2, 6), rng.range(2, 4));
  }

  // Hai cột biên kiến trúc + phào chỉ phân tầng ngang rõ nét
  ctx.fillStyle = trimHex;
  ctx.fillRect(0, 0, 18, 512);
  ctx.fillRect(494, 0, 18, 512);

  const floors = 3;
  const floorH = 512 / floors;
  for (let f = 0; f < floors; f += 1) {
    const fy = f * floorH;
    // Phào chỉ phân tầng + bóng đổ dưới phào
    ctx.fillStyle = trimHex;
    ctx.fillRect(0, fy, 512, 14);
    ctx.fillStyle = 'rgba(15,23,42,0.22)';
    ctx.fillRect(0, fy + 14, 512, 6);

    const isGround = f === floors - 1;
    if (isGround) {
      // Tầng trệt: cửa tiệm lớn có kính sáng ấm + khung gỗ/nhôm đậm
      const doorX = 52;
      const doorW = 408;
      const doorY = fy + 28;
      const doorH = floorH - 34;
      ctx.fillStyle = '#1E293B';
      ctx.fillRect(doorX - 8, doorY - 6, doorW + 16, doorH + 6);

      const shopGrad = ctx.createLinearGradient(0, doorY, 0, doorY + doorH);
      if (isNight || isSunset) {
        shopGrad.addColorStop(0, '#FDE68A');
        shopGrad.addColorStop(0.55, '#F59E0B');
        shopGrad.addColorStop(1, '#78350F');
      } else {
        shopGrad.addColorStop(0, '#334155');
        shopGrad.addColorStop(0.5, '#1E3A5F');
        shopGrad.addColorStop(1, '#0F172A');
      }
      ctx.fillStyle = shopGrad;
      ctx.fillRect(doorX, doorY, doorW, doorH);

      // Thanh chia khung kính cửa tiệm
      ctx.fillStyle = isOldTown ? '#5C2D14' : '#334155';
      for (let d = 1; d < 4; d += 1) {
        ctx.fillRect(doorX + (doorW / 4) * d - 4, doorY, 8, doorH);
      }
      ctx.fillRect(doorX, doorY + 26, doorW, 6);
    } else {
      // Các tầng trên: 2 cửa sổ có khung sâu, bệ cửa, chấn song & cửa chớp gỗ (nếu phố cổ)
      for (const wx of [76, 304]) {
        const ww = 132;
        const wh = 104;
        const wy = fy + 38;
        const isLit = isNight ? rng.next() < 0.72 : isSunset ? rng.next() < 0.48 : false;

        // Hốc bóng cửa sổ
        ctx.fillStyle = 'rgba(15,23,42,0.34)';
        ctx.fillRect(wx - 8, wy - 6, ww + 16, wh + 18);

        // Cửa chớp xanh/nâu cho phố cổ
        if (isOldTown) {
          ctx.fillStyle = isNight ? '#0F3D28' : '#166534';
          ctx.fillRect(wx - 34, wy, 28, wh);
          ctx.fillRect(wx + ww + 6, wy, 28, wh);
          ctx.fillStyle = 'rgba(0,0,0,0.22)';
          for (let slat = wy + 8; slat < wy + wh - 4; slat += 12) {
            ctx.fillRect(wx - 32, slat, 24, 3);
            ctx.fillRect(wx + ww + 8, slat, 24, 3);
          }
        }

        // Khung cửa sổ
        ctx.fillStyle = isOldTown ? '#5C2D14' : '#1E293B';
        ctx.fillRect(wx - 6, wy - 6, ww + 12, wh + 12);

        // Mặt kính
        const winGrad = ctx.createLinearGradient(wx, wy, wx, wy + wh);
        if (isLit) {
          winGrad.addColorStop(0, '#FEF9C3');
          winGrad.addColorStop(0.6, '#F59E0B');
          winGrad.addColorStop(1, '#B45309');
        } else if (isNight) {
          winGrad.addColorStop(0, '#0F172A');
          winGrad.addColorStop(1, '#1E293B');
        } else {
          winGrad.addColorStop(0, '#1D4ED8');
          winGrad.addColorStop(0.5, '#38BDF8');
          winGrad.addColorStop(1, '#1E3A8A');
        }
        ctx.fillStyle = winGrad;
        ctx.fillRect(wx, wy, ww, wh);

        // Vệt phản quang kính chéo
        if (!isLit && !isNight) {
          ctx.fillStyle = 'rgba(255,255,255,0.26)';
          ctx.beginPath();
          ctx.moveTo(wx + 12, wy);
          ctx.lineTo(wx + 44, wy);
          ctx.lineTo(wx + 10, wy + wh);
          ctx.lineTo(wx, wy + wh);
          ctx.closePath();
          ctx.fill();
        }

        // Nan chia ô kính
        ctx.fillStyle = isOldTown ? '#5C2D14' : '#334155';
        ctx.fillRect(wx + ww * 0.5 - 3, wy, 6, wh);
        ctx.fillRect(wx, wy + wh * 0.5 - 3, ww, 6);

        // Bệ cửa sổ nổi sáng
        ctx.fillStyle = trimHex;
        ctx.fillRect(wx - 12, wy + wh + 4, ww + 24, 12);
      }
    }
  }

  return finalizeTexture(key, canvas, 1, 1, anisotropy, true);
}

/** Kết cấu biển hiệu cửa hàng Việt Nam sắc nét treo mặt tiền nhà phố */
export function getShopSignboardTexture(
  title: string,
  subtitle: string,
  bgHex: string,
  textHex: string,
  borderHex: string,
  anisotropy = 4,
): THREE.CanvasTexture | null {
  const key = `sign:${title}:${subtitle}:${bgHex}:${textHex}:${borderHex}`;
  const existing = textureCache.get(key);
  if (existing) return existing;

  const pack = makeCanvas(512, 160);
  if (!pack) return null;
  const { canvas, ctx } = pack;

  ctx.fillStyle = bgHex;
  ctx.fillRect(0, 0, 512, 160);

  // Viền đôi cổ điển
  ctx.strokeStyle = borderHex;
  ctx.lineWidth = 10;
  ctx.strokeRect(8, 8, 496, 144);
  ctx.lineWidth = 3;
  ctx.strokeRect(20, 20, 472, 120);

  ctx.fillStyle = textHex;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = '800 50px "Be Vietnam Pro", system-ui, sans-serif';
  ctx.fillText(title, 256, subtitle ? 64 : 82);

  if (subtitle) {
    ctx.font = '600 24px "Be Vietnam Pro", system-ui, sans-serif';
    ctx.globalAlpha = 0.88;
    ctx.fillText(subtitle, 256, 114);
    ctx.globalAlpha = 1;
  }

  return finalizeTexture(key, canvas, 1, 1, anisotropy, true);
}

/** Kết cấu bạt mái hiên kẻ sọc nổi bật (đỏ-trắng, xanh-trắng, cam-kem) */
export function getStripedAwningTexture(
  colA: string,
  colB: string,
  anisotropy = 4,
): THREE.CanvasTexture | null {
  const key = `awning:${colA}:${colB}`;
  const existing = textureCache.get(key);
  if (existing) return existing;

  const pack = makeCanvas(256, 256);
  if (!pack) return null;
  const { canvas, ctx } = pack;

  const stripes = 8;
  const sw = 256 / stripes;
  for (let i = 0; i < stripes; i += 1) {
    ctx.fillStyle = i % 2 === 0 ? colA : colB;
    ctx.fillRect(i * sw, 0, sw, 256);
  }
  // Bóng nếp vải nhẹ
  ctx.fillStyle = 'rgba(0,0,0,0.14)';
  ctx.fillRect(0, 224, 256, 32);

  return finalizeTexture(key, canvas, 2, 1, anisotropy);
}

/** Kết cấu mái ngói đỏ/nâu xếp vảy rồng cho phố cổ & nhà cấp 4 */
export function getRoofTileTexture(
  tileHex = '#B91C1C',
  darkHex = '#6E1111',
  anisotropy = 4,
): THREE.CanvasTexture | null {
  const key = `rooftile:${tileHex}:${darkHex}`;
  const existing = textureCache.get(key);
  if (existing) return existing;

  const pack = makeCanvas(256, 256);
  if (!pack) return null;
  const { canvas, ctx } = pack;

  ctx.fillStyle = darkHex;
  ctx.fillRect(0, 0, 256, 256);

  const rows = 8;
  const cols = 8;
  const rh = 256 / rows;
  const cw = 256 / cols;
  for (let r = 0; r < rows; r += 1) {
    const off = (r % 2) * (cw * 0.5);
    for (let c = -1; c <= cols; c += 1) {
      const x = c * cw + off;
      const y = r * rh;
      ctx.fillStyle = tileHex;
      ctx.beginPath();
      ctx.roundRect(x + 2, y + 2, cw - 4, rh - 2, [0, 0, 10, 10]);
      ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.12)';
      ctx.fillRect(x + 4, y + 4, cw - 8, 4);
    }
  }
  return finalizeTexture(key, canvas, 3, 2, anisotropy);
}

/** Bảng phấn thực đơn treo tường cho quán cà phê */
export function getChalkboardMenuTexture(anisotropy = 4): THREE.CanvasTexture | null {
  const key = 'cafe-chalkboard-menu';
  const existing = textureCache.get(key);
  if (existing) return existing;

  const pack = makeCanvas(512, 320);
  if (!pack) return null;
  const { canvas, ctx } = pack;

  ctx.fillStyle = '#182226';
  ctx.fillRect(0, 0, 512, 320);
  ctx.strokeStyle = '#D97706';
  ctx.lineWidth = 10;
  ctx.strokeRect(10, 10, 492, 300);

  ctx.fillStyle = '#FDE68A';
  ctx.textAlign = 'center';
  ctx.font = '800 38px "Be Vietnam Pro", system-ui, sans-serif';
  ctx.fillText('MENU CÀ PHÊ PHIN', 256, 62);

  ctx.strokeStyle = 'rgba(253,230,138,0.45)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(70, 84);
  ctx.lineTo(442, 84);
  ctx.stroke();

  const items = [
    ['Cà phê sữa đá', '25K'],
    ['Bạc xỉu nóng / đá', '29K'],
    ['Trà đào cam sả', '32K'],
    ['Cacao kem trứng', '35K'],
  ];
  ctx.font = '600 25px "Be Vietnam Pro", system-ui, sans-serif';
  items.forEach(([name, price], i) => {
    const y = 132 + i * 44;
    ctx.fillStyle = '#F1F5F9';
    ctx.textAlign = 'left';
    ctx.fillText(name!, 54, y);
    ctx.fillStyle = '#FBBF24';
    ctx.textAlign = 'right';
    ctx.fillText(price!, 458, y);
  });

  return finalizeTexture(key, canvas, 1, 1, anisotropy, true);
}

/** Kết cấu kệ sách gỗ nhiều cuốn sách nhiều màu (xưởng phát minh, phòng khách, quán cà phê) */
export function getBookshelfTexture(
  woodHex = '#4A2B15',
  seed = 404,
  anisotropy = 4,
): THREE.CanvasTexture | null {
  const key = `bookshelf:${woodHex}:${seed}`;
  const existing = textureCache.get(key);
  if (existing) return existing;

  const pack = makeCanvas(512, 512);
  if (!pack) return null;
  const { canvas, ctx } = pack;
  const rng = createPrng(hashStringToSeed(key));

  ctx.fillStyle = '#1E120A';
  ctx.fillRect(0, 0, 512, 512);

  const bookColors = ['#B91C1C', '#1D4ED8', '#15803D', '#B45309', '#7E22CE', '#0F766E', '#9A3412', '#334155'];
  const shelves = 4;
  const shelfH = 512 / shelves;

  for (let s = 0; s < shelves; s += 1) {
    const yBottom = (s + 1) * shelfH - 14;
    let x = 18;
    while (x < 484) {
      const bw = rng.range(18, 34);
      const bh = rng.range(shelfH * 0.56, shelfH * 0.8);
      if (x + bw > 494) break;
      ctx.fillStyle = bookColors[Math.floor(rng.next() * bookColors.length)]!;
      ctx.fillRect(x, yBottom - bh, bw - 2, bh);
      // Gáy sách mạ vàng nhỏ
      ctx.fillStyle = 'rgba(250,204,21,0.55)';
      ctx.fillRect(x + 2, yBottom - bh + 12, bw - 6, 4);
      ctx.fillRect(x + 2, yBottom - 18, bw - 6, 3);
      x += bw + (rng.next() < 0.16 ? 12 : 1);
    }

    // Thanh kệ gỗ ngang
    ctx.fillStyle = woodHex;
    ctx.fillRect(0, yBottom, 512, 16);
    ctx.fillStyle = 'rgba(255,255,255,0.1)';
    ctx.fillRect(0, yBottom, 512, 3);
  }

  // Khung gỗ ngoài kệ
  ctx.strokeStyle = woodHex;
  ctx.lineWidth = 22;
  ctx.strokeRect(0, 0, 512, 512);

  return finalizeTexture(key, canvas, 1, 1, anisotropy, true);
}

/** Kết cấu sàn gỗ / mặt bàn gỗ có vân gỗ, mắt gỗ và đường rãnh ghép tất định */
export function getWoodPlankTexture(
  baseHex: string,
  grainHex: string,
  seamHex: string,
  repeatX = 2,
  repeatY = 2,
  seed = 101,
  anisotropy = 4,
): THREE.CanvasTexture | null {
  const key = `wood:${baseHex}:${grainHex}:${seamHex}:${repeatX}:${repeatY}:${seed}`;
  const existing = textureCache.get(key);
  if (existing) return existing;

  const pack = makeCanvas(512, 512);
  if (!pack) return null;
  const { canvas, ctx } = pack;
  const rng = createPrng(hashStringToSeed(key));

  ctx.fillStyle = baseHex;
  ctx.fillRect(0, 0, 512, 512);

  const plankCount = 6;
  const plankH = 512 / plankCount;
  for (let p = 0; p < plankCount; p += 1) {
    const y0 = p * plankH;
    ctx.fillStyle = p % 2 === 0 ? 'rgba(255,255,255,0.05)' : 'rgba(0,0,0,0.08)';
    ctx.fillRect(0, y0, 512, plankH);

    for (let g = 0; g < 20; g += 1) {
      const gy = y0 + rng.range(3, plankH - 3);
      ctx.strokeStyle = grainHex;
      ctx.globalAlpha = rng.range(0.16, 0.38);
      ctx.lineWidth = rng.range(1.2, 3.4);
      ctx.beginPath();
      ctx.moveTo(0, gy);
      ctx.bezierCurveTo(
        170,
        gy + rng.range(-6, 6),
        340,
        gy + rng.range(-6, 6),
        512,
        gy + rng.range(-3, 3),
      );
      ctx.stroke();
    }

    if (rng.next() < 0.65) {
      ctx.globalAlpha = 0.28;
      ctx.fillStyle = seamHex;
      ctx.beginPath();
      ctx.ellipse(rng.range(60, 450), y0 + plankH * 0.5, rng.range(10, 22), rng.range(4, 8), 0, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.globalAlpha = 0.82;
    ctx.fillStyle = seamHex;
    ctx.fillRect(0, y0, 512, 3.5);
    const jointX = ((p * 173 + 90) % 440) + 36;
    ctx.fillRect(jointX, y0, 3.5, plankH);

    ctx.fillStyle = 'rgba(0,0,0,0.5)';
    ctx.beginPath();
    ctx.arc(jointX + 10, y0 + 14, 2.5, 0, Math.PI * 2);
    ctx.arc(jointX + 10, y0 + plankH - 14, 2.5, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
  return finalizeTexture(key, canvas, repeatX, repeatY, anisotropy);
}

/** Kết cấu sàn gỗ ca-rô cung điện (checkered parquet) có vân gỗ mịn */
export function getCheckeredParquetTexture(
  lightHex: string,
  darkHex: string,
  groutHex: string,
  repeatX = 4,
  repeatY = 4,
  anisotropy = 4,
): THREE.CanvasTexture | null {
  const key = `parquet:${lightHex}:${darkHex}:${groutHex}:${repeatX}:${repeatY}`;
  const existing = textureCache.get(key);
  if (existing) return existing;

  const pack = makeCanvas(512, 512);
  if (!pack) return null;
  const { canvas, ctx } = pack;
  const rng = createPrng(hashStringToSeed(key));
  const cells = 4;
  const cell = 512 / cells;

  for (let r = 0; r < cells; r += 1) {
    for (let c = 0; c < cells; c += 1) {
      const isLight = (r + c) % 2 === 0;
      const x0 = c * cell;
      const y0 = r * cell;
      ctx.fillStyle = isLight ? lightHex : darkHex;
      ctx.fillRect(x0, y0, cell, cell);

      ctx.strokeStyle = isLight ? darkHex : groutHex;
      ctx.globalAlpha = 0.2;
      ctx.lineWidth = 2;
      for (let i = 0; i < 9; i += 1) {
        const offset = (i + 0.5) * (cell / 9);
        ctx.beginPath();
        if (isLight) {
          ctx.moveTo(x0 + 4, y0 + offset);
          ctx.lineTo(x0 + cell - 4, y0 + offset + rng.range(-2, 2));
        } else {
          ctx.moveTo(x0 + offset, y0 + 4);
          ctx.lineTo(x0 + offset + rng.range(-2, 2), y0 + cell - 4);
        }
        ctx.stroke();
      }
      ctx.globalAlpha = 0.62;
      ctx.strokeStyle = groutHex;
      ctx.lineWidth = 3.5;
      ctx.strokeRect(x0 + 1, y0 + 1, cell - 2, cell - 2);
    }
  }
  ctx.globalAlpha = 1;
  return finalizeTexture(key, canvas, repeatX, repeatY, anisotropy);
}

/** Kết cấu thảm đỏ cung điện viền chỉ vàng 2 bên */
export function getRoyalCarpetTexture(
  carpetHex = '#C81E1E',
  goldHex = '#FACC15',
  anisotropy = 4,
): THREE.CanvasTexture | null {
  const key = `royal-carpet:${carpetHex}:${goldHex}`;
  const existing = textureCache.get(key);
  if (existing) return existing;

  const pack = makeCanvas(512, 512);
  if (!pack) return null;
  const { canvas, ctx } = pack;
  const rng = createPrng(hashStringToSeed(key));

  ctx.fillStyle = carpetHex;
  ctx.fillRect(0, 0, 512, 512);

  for (let i = 0; i < 900; i += 1) {
    ctx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.045)' : 'rgba(0,0,0,0.09)';
    ctx.fillRect(rng.range(0, 512), rng.range(0, 512), rng.range(2, 6), 2);
  }

  ctx.fillStyle = goldHex;
  ctx.fillRect(26, 0, 18, 512);
  ctx.fillRect(468, 0, 18, 512);
  ctx.fillStyle = 'rgba(120,53,15,0.5)';
  ctx.fillRect(22, 0, 4, 512);
  ctx.fillRect(44, 0, 4, 512);
  ctx.fillRect(464, 0, 4, 512);
  ctx.fillRect(486, 0, 4, 512);

  return finalizeTexture(key, canvas, 1, 3, anisotropy);
}

/** Kết cấu giấy dán tường sọc dọc cổ điển */
export function getStripedWallpaperTexture(
  colA: string,
  colB: string,
  repeatX = 4,
  repeatY = 2,
  seed = 303,
  anisotropy = 4,
): THREE.CanvasTexture | null {
  const key = `wallpaper-stripe:${colA}:${colB}:${repeatX}:${repeatY}:${seed}`;
  const existing = textureCache.get(key);
  if (existing) return existing;

  const pack = makeCanvas(256, 256);
  if (!pack) return null;
  const { canvas, ctx } = pack;
  const rng = createPrng(hashStringToSeed(key));

  ctx.fillStyle = colA;
  ctx.fillRect(0, 0, 256, 256);

  const stripes = 8;
  const sw = 256 / stripes;
  for (let i = 0; i < stripes; i += 1) {
    if (i % 2 === 0) {
      ctx.fillStyle = colB;
      ctx.fillRect(i * sw, 0, sw * 0.56, 256);
    }
    ctx.fillStyle = 'rgba(0,0,0,0.09)';
    ctx.fillRect(i * sw, 0, 2, 256);
  }

  for (let i = 0; i < 650; i += 1) {
    ctx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.04)' : 'rgba(0,0,0,0.055)';
    ctx.fillRect(rng.range(0, 256), rng.range(0, 256), 2, 2);
  }

  return finalizeTexture(key, canvas, repeatX, repeatY, anisotropy);
}

/** Kết cấu giấy dán tường chấm bi cổ điển cho phòng ngủ ấm cúng */
export function getDottedWallpaperTexture(
  bgHex: string,
  dotHex: string,
  repeatX = 4,
  repeatY = 3,
  anisotropy = 4,
): THREE.CanvasTexture | null {
  const key = `wallpaper-dots:${bgHex}:${dotHex}:${repeatX}:${repeatY}`;
  const existing = textureCache.get(key);
  if (existing) return existing;

  const pack = makeCanvas(256, 256);
  if (!pack) return null;
  const { canvas, ctx } = pack;

  ctx.fillStyle = bgHex;
  ctx.fillRect(0, 0, 256, 256);
  ctx.fillStyle = dotHex;
  ctx.globalAlpha = 0.28;
  for (let y = 16; y < 256; y += 32) {
    for (let x = 16; x < 256; x += 32) {
      const ox = (Math.floor(y / 32) % 2) * 16;
      ctx.beginPath();
      ctx.arc((x + ox) % 256, y, 4.5, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.globalAlpha = 1;
  return finalizeTexture(key, canvas, repeatX, repeatY, anisotropy);
}

/** Kết cấu thảm hình học đỏ-xanh-vàng */
export function getGeometricRugTexture(
  outerHex = '#B91C1C',
  midHex = '#1D4ED8',
  goldHex = '#FACC15',
  anisotropy = 4,
): THREE.CanvasTexture | null {
  const key = `geo-rug:${outerHex}:${midHex}:${goldHex}`;
  const existing = textureCache.get(key);
  if (existing) return existing;

  const pack = makeCanvas(512, 384);
  if (!pack) return null;
  const { canvas, ctx } = pack;

  ctx.fillStyle = outerHex;
  ctx.fillRect(0, 0, 512, 384);
  ctx.strokeStyle = goldHex;
  ctx.lineWidth = 14;
  ctx.strokeRect(24, 24, 464, 336);
  ctx.fillStyle = midHex;
  ctx.fillRect(54, 54, 404, 276);
  ctx.strokeStyle = goldHex;
  ctx.lineWidth = 8;
  ctx.strokeRect(66, 66, 380, 252);

  ctx.fillStyle = outerHex;
  ctx.beginPath();
  ctx.moveTo(256, 88);
  ctx.lineTo(410, 192);
  ctx.lineTo(256, 296);
  ctx.lineTo(102, 192);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = goldHex;
  ctx.lineWidth = 7;
  ctx.stroke();

  ctx.fillStyle = goldHex;
  ctx.beginPath();
  ctx.moveTo(256, 134);
  ctx.lineTo(340, 192);
  ctx.lineTo(256, 250);
  ctx.lineTo(172, 192);
  ctx.closePath();
  ctx.fill();

  return finalizeTexture(key, canvas, 1, 1, anisotropy, true);
}

/** Kết cấu chăn chần bông caro đan chéo */
export function getQuiltedBlanketTexture(
  baseHex = '#991B1B',
  stitchHex = '#F59E0B',
  anisotropy = 4,
): THREE.CanvasTexture | null {
  const key = `quilt:${baseHex}:${stitchHex}`;
  const existing = textureCache.get(key);
  if (existing) return existing;

  const pack = makeCanvas(256, 256);
  if (!pack) return null;
  const { canvas, ctx } = pack;

  ctx.fillStyle = baseHex;
  ctx.fillRect(0, 0, 256, 256);
  ctx.strokeStyle = stitchHex;
  ctx.lineWidth = 4;
  ctx.globalAlpha = 0.78;
  for (let i = -256; i < 512; i += 48) {
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i + 256, 256);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(i + 256, 0);
    ctx.lineTo(i, 256);
    ctx.stroke();
  }
  ctx.globalAlpha = 1;
  return finalizeTexture(key, canvas, 2, 2, anisotropy);
}

/** Kết cấu tường gạch ấm đậm tương phản */
export function getBrickWallTexture(
  brickHex: string,
  mortarHex: string,
  repeatX = 3,
  repeatY = 2,
  seed = 505,
  anisotropy = 4,
): THREE.CanvasTexture | null {
  const key = `brick:${brickHex}:${mortarHex}:${repeatX}:${repeatY}:${seed}`;
  const existing = textureCache.get(key);
  if (existing) return existing;

  const pack = makeCanvas(512, 512);
  if (!pack) return null;
  const { canvas, ctx } = pack;
  const rng = createPrng(hashStringToSeed(key));

  ctx.fillStyle = mortarHex;
  ctx.fillRect(0, 0, 512, 512);

  const rows = 12;
  const cols = 6;
  const bh = 512 / rows;
  const bw = 512 / cols;
  for (let r = 0; r < rows; r += 1) {
    const offset = (r % 2) * (bw * 0.5);
    for (let c = -1; c <= cols; c += 1) {
      const x = c * bw + offset;
      const y = r * bh;
      ctx.fillStyle = brickHex;
      ctx.fillRect(x + 3, y + 3, bw - 6, bh - 6);
      ctx.fillStyle = rng.next() > 0.5 ? 'rgba(255,255,255,0.08)' : 'rgba(0,0,0,0.14)';
      ctx.fillRect(x + 3, y + 3, bw - 6, bh - 6);
    }
  }
  return finalizeTexture(key, canvas, repeatX, repeatY, anisotropy);
}

/** Kết cấu gạch lát men / đá marble */
export function getTileGridTexture(
  tileHex: string,
  groutHex: string,
  cells = 4,
  repeatX = 4,
  repeatY = 4,
  anisotropy = 4,
): THREE.CanvasTexture | null {
  const key = `tile:${tileHex}:${groutHex}:${cells}:${repeatX}:${repeatY}`;
  const existing = textureCache.get(key);
  if (existing) return existing;

  const pack = makeCanvas(512, 512);
  if (!pack) return null;
  const { canvas, ctx } = pack;
  const rng = createPrng(hashStringToSeed(key));

  ctx.fillStyle = groutHex;
  ctx.fillRect(0, 0, 512, 512);
  const sz = 512 / cells;
  for (let r = 0; r < cells; r += 1) {
    for (let c = 0; c < cells; c += 1) {
      ctx.fillStyle = tileHex;
      ctx.fillRect(c * sz + 4, r * sz + 4, sz - 8, sz - 8);
      ctx.fillStyle = rng.next() > 0.5 ? 'rgba(255,255,255,0.07)' : 'rgba(0,0,0,0.07)';
      ctx.fillRect(c * sz + 4, r * sz + 4, sz - 8, sz - 8);
    }
  }
  return finalizeTexture(key, canvas, repeatX, repeatY, anisotropy);
}

/** Mặt tranh sơn dầu phong cảnh đặt trong khung vàng */
export function getLandscapePaintingTexture(seed = 777, anisotropy = 4): THREE.CanvasTexture | null {
  const key = `painting:${seed}`;
  const existing = textureCache.get(key);
  if (existing) return existing;

  const pack = makeCanvas(512, 320);
  if (!pack) return null;
  const { canvas, ctx } = pack;

  const skyGrad = ctx.createLinearGradient(0, 0, 0, 180);
  skyGrad.addColorStop(0, '#849B4E');
  skyGrad.addColorStop(1, '#E2CC7A');
  ctx.fillStyle = skyGrad;
  ctx.fillRect(0, 0, 512, 320);

  // Mặt trời nhỏ cổ điển
  ctx.fillStyle = '#FEF3C7';
  ctx.beginPath();
  ctx.arc(370, 74, 24, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = '#4E6B24';
  ctx.beginPath();
  ctx.moveTo(0, 220);
  ctx.quadraticCurveTo(130, 125, 250, 185);
  ctx.quadraticCurveTo(390, 95, 512, 170);
  ctx.lineTo(512, 320);
  ctx.lineTo(0, 320);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = '#263B13';
  ctx.beginPath();
  ctx.moveTo(0, 260);
  ctx.quadraticCurveTo(160, 185, 310, 240);
  ctx.quadraticCurveTo(430, 195, 512, 235);
  ctx.lineTo(512, 320);
  ctx.lineTo(0, 320);
  ctx.closePath();
  ctx.fill();

  return finalizeTexture(key, canvas, 1, 1, anisotropy, true);
}

/** Mặt đồng hồ cổ điển có vạch số */
export function getClockFaceTexture(anisotropy = 4): THREE.CanvasTexture | null {
  const key = 'clock-face-vintage';
  const existing = textureCache.get(key);
  if (existing) return existing;

  const pack = makeCanvas(256, 256);
  if (!pack) return null;
  const { canvas, ctx } = pack;

  ctx.fillStyle = '#FEF9C3';
  ctx.beginPath();
  ctx.arc(128, 128, 122, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#78350F';
  ctx.lineWidth = 10;
  ctx.stroke();

  ctx.strokeStyle = '#1E293B';
  for (let i = 0; i < 12; i += 1) {
    const ang = (i / 12) * Math.PI * 2;
    ctx.lineWidth = i % 3 === 0 ? 7 : 3.5;
    ctx.beginPath();
    ctx.moveTo(128 + Math.cos(ang) * 86, 128 + Math.sin(ang) * 86);
    ctx.lineTo(128 + Math.cos(ang) * 108, 128 + Math.sin(ang) * 108);
    ctx.stroke();
  }
  return finalizeTexture(key, canvas, 1, 1, anisotropy, true);
}

/** Kết cấu cánh đồng lúa chín vàng rực rỡ có sóng lúa và bờ ruộng */
export function getRiceFieldTexture(anisotropy = 4): THREE.CanvasTexture | null {
  const key = 'rice-field-golden-v2';
  const existing = textureCache.get(key);
  if (existing) return existing;

  const pack = makeCanvas(512, 512);
  if (!pack) return null;
  const { canvas, ctx } = pack;
  const rng = createPrng(hashStringToSeed(key));

  ctx.fillStyle = '#CA8A04';
  ctx.fillRect(0, 0, 512, 512);
  // Các dải màu luống lúa vàng-xanh xen kẽ
  for (let r = 0; r < 8; r += 1) {
    ctx.fillStyle = r % 2 === 0 ? 'rgba(250,204,21,0.22)' : 'rgba(101,163,13,0.18)';
    ctx.fillRect(0, r * 64, 512, 42);
  }
  for (let i = 0; i < 1600; i += 1) {
    const x = rng.range(0, 512);
    const y = rng.range(0, 512);
    ctx.strokeStyle = i % 3 === 0 ? '#FEF08A' : i % 3 === 1 ? '#A16207' : '#4D7C0F';
    ctx.globalAlpha = 0.62;
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + rng.range(-5, 5), y - rng.range(8, 18));
    ctx.stroke();
  }
  ctx.globalAlpha = 1;
  return finalizeTexture(key, canvas, 6, 6, anisotropy);
}

/** Kết cấu lưới sàn kỹ thuật cho Studio Board */
export function getTechGridTexture(anisotropy = 4): THREE.CanvasTexture | null {
  const key = 'studio-tech-grid-v2';
  const existing = textureCache.get(key);
  if (existing) return existing;

  const pack = makeCanvas(512, 512);
  if (!pack) return null;
  const { canvas, ctx } = pack;

  ctx.fillStyle = '#0A1020';
  ctx.fillRect(0, 0, 512, 512);
  ctx.strokeStyle = 'rgba(56,189,248,0.28)';
  ctx.lineWidth = 2.5;
  for (let i = 0; i <= 512; i += 64) {
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i, 512);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(0, i);
    ctx.lineTo(512, i);
    ctx.stroke();
  }
  ctx.strokeStyle = 'rgba(168,85,247,0.16)';
  ctx.lineWidth = 1;
  for (let i = 32; i < 512; i += 64) {
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i, 512);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(0, i);
    ctx.lineTo(512, i);
    ctx.stroke();
  }
  return finalizeTexture(key, canvas, 6, 6, anisotropy);
}

/** Kết cấu mặt nước biển trong xanh có gợn sóng, ánh phản quang và bọt trắng */
export function getOceanWaterTexture(
  timeOfDay: TimeOfDay,
  anisotropy = 4,
): THREE.CanvasTexture | null {
  const key = `ocean-water-v1:${timeOfDay}`;
  const existing = textureCache.get(key);
  if (existing) return existing;

  const pack = makeCanvas(512, 512);
  if (!pack) return null;
  const { canvas, ctx } = pack;
  const rng = createPrng(hashStringToSeed(key));

  const grad = ctx.createLinearGradient(0, 0, 0, 512);
  if (timeOfDay === 'night') {
    grad.addColorStop(0, '#071B34');
    grad.addColorStop(0.55, '#0B2F54');
    grad.addColorStop(1, '#12466E');
  } else if (timeOfDay === 'sunset') {
    grad.addColorStop(0, '#1D3557');
    grad.addColorStop(0.5, '#1D6A8A');
    grad.addColorStop(1, '#2B93A8');
  } else {
    grad.addColorStop(0, '#0369A1');
    grad.addColorStop(0.5, '#0284C7');
    grad.addColorStop(1, '#06B6D4');
  }
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 512, 512);

  // Dải gợn sóng lượn ngang liền mạch (tileable theo chiều X)
  for (let row = 0; row < 26; row += 1) {
    const yBase = (row / 26) * 512;
    const amp = rng.range(3.5, 8.5);
    const freq = rng.int(2, 4);
    const phase = rng.range(0, Math.PI * 2);

    ctx.beginPath();
    for (let x = 0; x <= 512; x += 8) {
      const t = (x / 512) * Math.PI * 2 * freq + phase;
      const y = yBase + Math.sin(t) * amp;
      if (x === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.strokeStyle =
      timeOfDay === 'night'
        ? 'rgba(147, 197, 253, 0.24)'
        : timeOfDay === 'sunset'
          ? 'rgba(253, 186, 116, 0.34)'
          : 'rgba(186, 230, 253, 0.42)';
    ctx.lineWidth = rng.range(2.2, 5.2);
    ctx.stroke();

    // Viền bóng rãnh sóng phía dưới tạo chiều sâu 3D
    ctx.beginPath();
    for (let x = 0; x <= 512; x += 8) {
      const t = (x / 512) * Math.PI * 2 * freq + phase;
      const y = yBase + 6 + Math.sin(t) * amp;
      if (x === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.strokeStyle = 'rgba(2, 18, 42, 0.24)';
    ctx.lineWidth = 3.2;
    ctx.stroke();
  }

  // Điểm lấp lánh bọt sóng trắng & tia nắng phản chiếu trên mặt biển
  for (let i = 0; i < 240; i += 1) {
    const sx = rng.range(0, 512);
    const sy = rng.range(0, 512);
    const sw = rng.range(10, 34);
    ctx.fillStyle =
      timeOfDay === 'sunset'
        ? 'rgba(254, 240, 138, 0.28)'
        : timeOfDay === 'night'
          ? 'rgba(224, 242, 254, 0.2)'
          : 'rgba(240, 249, 255, 0.36)';
    ctx.fillRect(sx, sy, sw, rng.range(1.6, 3.2));
  }

  return finalizeTexture(key, canvas, 6, 4, anisotropy);
}

/** Kết cấu cát biển vàng ấm có vân cát gió thổi, sỏi nhỏ và vùng cát ẩm ven bờ */
export function getBeachSandTexture(
  timeOfDay: TimeOfDay,
  anisotropy = 4,
): THREE.CanvasTexture | null {
  const key = `beach-sand-v1:${timeOfDay}`;
  const existing = textureCache.get(key);
  if (existing) return existing;

  const pack = makeCanvas(512, 512);
  if (!pack) return null;
  const { canvas, ctx } = pack;
  const rng = createPrng(hashStringToSeed(key));

  ctx.fillStyle =
    timeOfDay === 'night' ? '#47423B' : timeOfDay === 'sunset' ? '#D99B58' : '#EED19C';
  ctx.fillRect(0, 0, 512, 512);

  // Vân cát lượn sóng mềm do gió biển tạo thành
  for (let r = 0; r < 18; r += 1) {
    const yBase = (r / 18) * 512;
    ctx.beginPath();
    for (let x = 0; x <= 512; x += 12) {
      const y = yBase + Math.sin((x / 512) * Math.PI * 4 + r * 0.7) * 5;
      if (x === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.strokeStyle =
      timeOfDay === 'night' ? 'rgba(15, 23, 42, 0.24)' : 'rgba(161, 98, 7, 0.16)';
    ctx.lineWidth = 4;
    ctx.stroke();
  }

  // Hạt cát mịn & vỏ sò li ti
  for (let i = 0; i < 2400; i += 1) {
    const x = rng.range(0, 512);
    const y = rng.range(0, 512);
    ctx.fillStyle =
      i % 5 === 0
        ? 'rgba(255, 251, 235, 0.35)'
        : i % 3 === 0
          ? 'rgba(120, 53, 15, 0.16)'
          : 'rgba(180, 120, 60, 0.14)';
    ctx.fillRect(x, y, rng.range(1.5, 3.2), rng.range(1.5, 3.2));
  }

  return finalizeTexture(key, canvas, 6, 4, anisotropy);
}

/** Kết cấu vỏ cây gỗ tự nhiên có rãnh dọc và độ sâu sáng tối */
export function getBarkTexture(
  isNight: boolean,
  anisotropy = 4,
): THREE.CanvasTexture | null {
  const key = `tree-bark-v1:${isNight ? 'n' : 'd'}`;
  const existing = textureCache.get(key);
  if (existing) return existing;

  const pack = makeCanvas(256, 256);
  if (!pack) return null;
  const { canvas, ctx } = pack;
  const rng = createPrng(hashStringToSeed(key));

  ctx.fillStyle = isNight ? '#312014' : '#653E21';
  ctx.fillRect(0, 0, 256, 256);

  // Rãnh vỏ dọc đan xen
  for (let i = 0; i < 42; i += 1) {
    const x = rng.range(0, 256);
    const w = rng.range(3, 9);
    ctx.fillStyle = i % 2 === 0 ? 'rgba(28, 14, 6, 0.38)' : 'rgba(168, 118, 72, 0.24)';
    ctx.fillRect(x, 0, w, 256);
  }
  for (let k = 0; k < 280; k += 1) {
    ctx.fillStyle = k % 2 === 0 ? 'rgba(20, 10, 4, 0.32)' : 'rgba(196, 148, 96, 0.18)';
    ctx.fillRect(rng.range(0, 256), rng.range(0, 256), rng.range(2, 6), rng.range(10, 32));
  }

  return finalizeTexture(key, canvas, 2, 2, anisotropy);
}

/** Kết cấu tán lá cây mềm mại dạng cụm lá vẽ tay (giúp khối tán cây 3D có độ xốp tự nhiên thay vì khối đa giác cứng) */
export function getFoliageTexture(
  baseHex: string,
  isNight: boolean,
  anisotropy = 4,
): THREE.CanvasTexture | null {
  const key = `foliage-v1:${baseHex}:${isNight ? 'n' : 'd'}`;
  const existing = textureCache.get(key);
  if (existing) return existing;

  const pack = makeCanvas(256, 256);
  if (!pack) return null;
  const { canvas, ctx } = pack;
  const rng = createPrng(hashStringToSeed(key));

  ctx.fillStyle = baseHex;
  ctx.fillRect(0, 0, 256, 256);

  // Vẽ hàng trăm cụm lá nhỏ xếp lớp với sắc độ râm – trung – nắng
  for (let i = 0; i < 420; i += 1) {
    const cx = rng.range(0, 256);
    const cy = rng.range(0, 256);
    const rx = rng.range(6, 15);
    const ry = rng.range(4, 9);
    const ang = rng.range(0, Math.PI * 2);

    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(ang);
    ctx.beginPath();
    ctx.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2);
    if (i % 4 === 0) {
      ctx.fillStyle = isNight ? 'rgba(74, 222, 128, 0.14)' : 'rgba(187, 247, 208, 0.32)';
    } else if (i % 3 === 0) {
      ctx.fillStyle = 'rgba(5, 46, 22, 0.3)';
    } else {
      ctx.fillStyle = isNight ? 'rgba(15, 23, 42, 0.22)' : 'rgba(255, 255, 255, 0.12)';
    }
    ctx.fill();
    ctx.restore();
  }

  return finalizeTexture(key, canvas, 2, 2, anisotropy);
}

/**
 * Tạo texture quầng sáng tỏa tròn chuyển mờ mượt từ tâm về 0% ở mép (Gaussian falloff)
 * dùng cho tinh vân vũ trụ, quầng mặt trời/mặt trăng và hào quang khí quyển 3D (không lộ viền đĩa tròn cứng).
 */
export function getSoftRadialGlowTexture(
  colorHex: string,
  anisotropy = 2,
): THREE.CanvasTexture | null {
  const normHex = colorHex.trim().toUpperCase();
  const key = `soft-radial-glow:${normHex}`;
  const existing = textureCache.get(key);
  if (existing) return existing;

  const pack = makeCanvas(256, 256);
  if (!pack) return null;
  const { canvas, ctx } = pack;

  const clean = normHex.replace('#', '');
  const n = Number.parseInt(clean, 16);
  const r = Number.isNaN(n) ? 148 : (n >> 16) & 0xff;
  const g = Number.isNaN(n) ? 197 : (n >> 8) & 0xff;
  const b = Number.isNaN(n) ? 255 : n & 0xff;

  ctx.clearRect(0, 0, 256, 256);
  const grad = ctx.createRadialGradient(128, 128, 0, 128, 128, 124);
  grad.addColorStop(0.0, `rgba(${r}, ${g}, ${b}, 0.92)`);
  grad.addColorStop(0.22, `rgba(${r}, ${g}, ${b}, 0.56)`);
  grad.addColorStop(0.48, `rgba(${r}, ${g}, ${b}, 0.22)`);
  grad.addColorStop(0.75, `rgba(${r}, ${g}, ${b}, 0.05)`);
  grad.addColorStop(1.0, `rgba(${r}, ${g}, ${b}, 0.0)`);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 256, 256);

  return finalizeTexture(key, canvas, 1, 1, anisotropy, true);
}

export function disposeAllCachedThreeTextures(): void {
  for (const tex of textureCache.values()) {
    tex.dispose();
  }
  textureCache.clear();
}
