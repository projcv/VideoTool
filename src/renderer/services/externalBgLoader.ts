import { Texture } from 'pixi.js';
import type { Script } from '../../shared/schemas';

/**
 * Tải toàn bộ ảnh tài nguyên tùy biến (ảnh nền ngoài `shot.externalBackground.imagePath`,
 * ảnh bối cảnh tùy biến `customBackgrounds[].imagePath`, và ảnh vật thể tùy biến `customObjects[].imagePath`)
 * thành Pixi Texture dùng chung cho Preview và Export. Mọi lỗi tải từng ảnh được bỏ qua an toàn.
 */
export async function loadExternalBackgroundTextures(
  script: Script,
  existingMap?: ReadonlyMap<string, Texture>,
): Promise<Map<string, Texture>> {
  const result = new Map<string, Texture>(existingMap ?? []);
  const paths = new Set<string>();
  const addPath = (raw?: string | null) => {
    const p = raw?.trim();
    if (p && !result.has(p)) {
      paths.add(p);
    }
  };

  for (const bg of script.customBackgrounds ?? []) {
    addPath(bg.imagePath);
  }
  for (const obj of script.customObjects ?? []) {
    addPath(obj.imagePath);
  }
  for (const shot of script.shots) {
    addPath(shot.externalBackground?.imagePath);
    addPath(shot.customBackground?.imagePath);
    for (const prop of shot.props) {
      addPath(prop.customObject?.imagePath);
    }
  }

  for (const url of paths) {
    try {
      const tex = await loadImageAsTexture(url);
      if (tex) {
        result.set(url, tex);
      }
    } catch {
      // Nếu ảnh không tải được, composer/props tự fallback về hình vector có sẵn
    }
  }

  return result;
}

export function loadImageAsTexture(url: string): Promise<Texture | null> {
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
