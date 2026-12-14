import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { StudioLibrarySchema, type StudioLibrary } from '../shared/schemas';
import { PROJECTS_ROOT, resolveInside, writeFileAtomic } from './projectStore';

const LIBRARY_FILE_NAME = '_studio_library.json';
const LIBRARY_ASSETS_DIR = '_library_assets';

const ALLOWED_IMAGE_MIMES: Record<string, { ext: string; check: (b: Buffer) => boolean }> = {
  'image/png': {
    ext: 'png',
    check: (b) => b.length >= 8 && b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47,
  },
  'image/jpeg': {
    ext: 'jpg',
    check: (b) => b.length >= 3 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff,
  },
  'image/webp': {
    ext: 'webp',
    check: (b) =>
      b.length >= 12 &&
      b.subarray(0, 4).toString('ascii') === 'RIFF' &&
      b.subarray(8, 12).toString('ascii') === 'WEBP',
  },
};

export function createEmptyLibrary(): StudioLibrary {
  return StudioLibrarySchema.parse({
    version: 1,
    updatedAt: new Date().toISOString(),
    characters: [],
    customBackgrounds: [],
    customObjects: [],
  });
}

export class StudioLibraryStore {
  constructor(private readonly rootDir: string = PROJECTS_ROOT) {
    fs.mkdirSync(this.rootDir, { recursive: true });
  }

  private getLibraryFilePath(): string {
    return resolveInside(this.rootDir, LIBRARY_FILE_NAME);
  }

  private getAssetsDir(): string {
    return resolveInside(this.rootDir, LIBRARY_ASSETS_DIR);
  }

  loadLibrary(): StudioLibrary {
    const filePath = this.getLibraryFilePath();
    if (!fs.existsSync(filePath)) {
      return createEmptyLibrary();
    }
    try {
      const raw = JSON.parse(fs.readFileSync(filePath, 'utf8'));
      const parsed = StudioLibrarySchema.safeParse(raw);
      if (parsed.success) {
        return parsed.data;
      }
      return createEmptyLibrary();
    } catch {
      return createEmptyLibrary();
    }
  }

  saveLibrary(incoming: StudioLibrary): StudioLibrary {
    const validated = StudioLibrarySchema.parse({
      ...incoming,
      version: 1,
      updatedAt: new Date().toISOString(),
    });
    writeFileAtomic(this.getLibraryFilePath(), JSON.stringify(validated, null, 2));
    return validated;
  }

  /** Lưu ảnh tài nguyên (bối cảnh hoặc vật thể PNG/JPG/WEBP) an toàn trong projects/_library_assets/ */
  saveLibraryAssetImage(params: {
    kind: 'background' | 'prop';
    fileName: string;
    mimeType: string;
    dataBase64: string;
  }): { fileName: string; imagePath: string; sizeBytes: number } {
    const spec = ALLOWED_IMAGE_MIMES[params.mimeType.toLowerCase()];
    if (!spec) {
      throw new Error('Chỉ hỗ trợ ảnh định dạng PNG, JPG/JPEG hoặc WEBP.');
    }

    const buffer = Buffer.from(params.dataBase64, 'base64');
    if (buffer.length < 16 || buffer.length > 10 * 1024 * 1024) {
      throw new Error('Dung lượng ảnh không hợp lệ (tối đa 10 MB).');
    }
    if (!spec.check(buffer)) {
      throw new Error('Nội dung tệp ảnh không khớp định dạng PNG/JPEG/WEBP hợp lệ.');
    }

    const prefix = params.kind === 'prop' ? 'prop' : 'bg';
    const stem =
      params.fileName
        .replace(/\.[^.]+$/, '')
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .replace(/đ/gi, 'd')
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-+|-+$/g, '')
        .slice(0, 36) || prefix;

    const shortHash = crypto.createHash('sha256').update(buffer).digest('hex').slice(0, 10);
    const safeFileName = `${prefix}-${stem}-${shortHash}.${spec.ext}`;
    const targetPath = resolveInside(this.getAssetsDir(), safeFileName);
    writeFileAtomic(targetPath, buffer);

    return {
      fileName: safeFileName,
      imagePath: `/api/library/assets/${encodeURIComponent(safeFileName)}`,
      sizeBytes: buffer.length,
    };
  }

  resolveLibraryAssetFile(fileName: string): { filePath: string; contentType: string } {
    if (!/^[a-z0-9][a-z0-9._-]{0,120}\.(png|jpg|jpeg|webp)$/i.test(fileName)) {
      throw new Error('Tên tệp tài nguyên không hợp lệ.');
    }
    const filePath = resolveInside(this.getAssetsDir(), fileName);
    if (!fs.existsSync(filePath)) {
      throw new Error(`Không tìm thấy tệp tài nguyên ${fileName}`);
    }
    const ext = path.extname(fileName).toLowerCase();
    const contentType = ext === '.png' ? 'image/png' : ext === '.webp' ? 'image/webp' : 'image/jpeg';
    return { filePath, contentType };
  }
}
