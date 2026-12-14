import { Texture } from 'pixi.js';
import type { Script } from '../../shared/schemas';

/**
 * Tải toàn bộ ảnh nền ngoài (`shot.externalBackground.imagePath`) thành Pixi Texture
 * để dùng chung cho Preview và Export. Mọi lỗi tải từng ảnh được bỏ qua an toàn (fallback nền procedural).
 */
export async function loadExternalBackgroundTextures(
  script: Script,
  existingMap?: ReadonlyMap<string, Texture>,
): Promise<Map<string, Texture>> {
  const result = new Map<string, Texture>(existingMap ?? []);
  const paths = new Set<string>();
  for (const shot of script.shots) {
    const p = shot.externalBackground?.imagePath?.trim();
    if (p && !result.has(p)) {
      paths.add(p);
    }
  }

  for (const url of paths) {
    try {
      const tex = await loadImageAsTexture(url);
      if (tex) {
        result.set(url, tex);
      }
    } catch {
      // Nếu ảnh nền ngoài không tải được, composer tự fallback về bối cảnh đa lớp có sẵn
    }
  }

  return result;
}

function loadImageAsTexture(url: string): Promise<Texture | null> {
  if (typeof Image === 'undefined') return Promise.resolve(null);
  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      try {
        resolve(Texture.from(img));
      } catch {
        resolve(null);
      }
    };
    img.onerror = () => resolve(null);
    img.src = url;
  });
}

/** Đọc File người dùng chọn thành chuỗi base64 thuần (bỏ tiền tố data:image/...;base64,) */
export function readFileAsBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const str = typeof reader.result === 'string' ? reader.result : '';
      const idx = str.indexOf(',');
      resolve(idx >= 0 ? str.slice(idx + 1) : str);
    };
    reader.onerror = () => reject(new Error('Không thể đọc tệp ảnh đã chọn.'));
    reader.readAsDataURL(file);
  });
}
