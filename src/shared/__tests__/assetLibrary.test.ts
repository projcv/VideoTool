import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { buildPropView } from '../../scene/props';
import { StudioLibraryStore } from '../../server/libraryStore';
import { STARTER_CHARACTERS } from '../assets';
import {
  CustomBackgroundSchema,
  CustomObjectSchema,
  StudioLibrarySchema,
} from '../schemas';
import {
  CUSTOM_BACKGROUND_PRESETS,
  CUSTOM_OBJECT_PRESETS,
  createCloneFromBuiltinBackground,
  createCloneFromBuiltinProp,
  slugifyAssetId,
} from '../../renderer/features/assets/assetPresets';

const tmpDirs: string[] = [];

afterEach(() => {
  while (tmpDirs.length > 0) {
    const dir = tmpDirs.pop();
    if (dir && fs.existsSync(dir)) {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  }
});

describe('Asset Library & Creative Studio (Bối cảnh, Nhân vật, Vật thể)', () => {
  it('kiểm chứng schema an toàn cho đường dẫn ảnh tài nguyên nội bộ và chặn URL/traversal nguy hiểm', () => {
    const validBg = CustomBackgroundSchema.safeParse({
      id: 'bo-bien-rieng',
      label: 'Bờ biển riêng',
      style: 'nature',
      imagePath: '/api/library/assets/bg-bien-1234567890.png',
    });
    expect(validBg.success).toBe(true);

    const traversalBg = CustomBackgroundSchema.safeParse({
      id: 'bad-bg',
      imagePath: '/api/library/assets/../../etc/passwd',
    });
    expect(traversalBg.success).toBe(false);

    const jsUrlObj = CustomObjectSchema.safeParse({
      id: 'bad-obj',
      imagePath: 'javascript:alert(1)',
    });
    expect(jsUrlObj.success).toBe(false);
  });

  it('lưu & đọc Kho tài nguyên dùng chung trên đĩa + xác thực magic bytes ảnh PNG và chặn path traversal', () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'cartoon-lib-test-'));
    tmpDirs.push(tmpDir);

    const store = new StudioLibraryStore(tmpDir);
    expect(store.loadLibrary().characters).toHaveLength(0);

    const sampleBg = createCloneFromBuiltinBackground('living-room', new Set(['living-room']));
    const sampleObj = createCloneFromBuiltinProp('coffee-cup', new Set(['coffee-cup']));

    const saved = store.saveLibrary(
      StudioLibrarySchema.parse({
        version: 1,
        characters: [STARTER_CHARACTERS[0]!],
        customBackgrounds: [sampleBg],
        customObjects: [sampleObj],
      }),
    );

    expect(saved.characters).toHaveLength(1);
    expect(saved.customBackgrounds[0]?.id).toBe(sampleBg.id);
    expect(saved.customObjects[0]?.basePropId).toBe('coffee-cup');

    const reloaded = store.loadLibrary();
    expect(reloaded.customObjects[0]?.id).toBe(sampleObj.id);

    // Ảnh giả mạo (không đúng magic bytes PNG) phải bị từ chối
    expect(() =>
      store.saveLibraryAssetImage({
        kind: 'prop',
        fileName: 'fake.png',
        mimeType: 'image/png',
        dataBase64: Buffer.from('not-a-real-png-file-contents').toString('base64'),
      }),
    ).toThrow(/khớp định dạng/i);

    // Ảnh PNG có header hợp lệ được lưu an toàn & truy xuất được
    const minimalPng = Buffer.from([
      0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a,
      0x00, 0x00, 0x00, 0x0d, 0x49, 0x48, 0x44, 0x52,
      0x00, 0x00, 0x00, 0x01, 0x00, 0x00, 0x00, 0x01,
    ]);
    const uploaded = store.saveLibraryAssetImage({
      kind: 'prop',
      fileName: 'Cúp Vàng 2026.png',
      mimeType: 'image/png',
      dataBase64: minimalPng.toString('base64'),
    });
    expect(uploaded.imagePath).toMatch(/^\/api\/library\/assets\/prop-cup-vang-2026-[a-f0-9]{10}\.png$/);

    const resolved = store.resolveLibraryAssetFile(uploaded.fileName);
    expect(resolved.contentType).toBe('image/png');
    expect(fs.existsSync(resolved.filePath)).toBe(true);

    // Chặn path traversal khi đọc tệp
    expect(() => store.resolveLibraryAssetFile('../_studio_library.json')).toThrow();
  });

  it('tất cả mẫu sáng tạo bối cảnh & vật thể đều hợp lệ schema và dựng được trong PixiJS không lỗi', () => {
    expect(slugifyAssetId('Bờ Biển Phú Quốc #1!')).toBe('bo-bien-phu-quoc-1');

    for (const preset of CUSTOM_BACKGROUND_PRESETS) {
      const parsed = CustomBackgroundSchema.safeParse({ id: preset.id, ...preset.template });
      expect(parsed.success, `preset bg ${preset.id}`).toBe(true);
    }

    for (const preset of CUSTOM_OBJECT_PRESETS) {
      const parsed = CustomObjectSchema.safeParse({ id: preset.id, ...preset.template });
      expect(parsed.success, `preset obj ${preset.id}`).toBe(true);
      if (parsed.success) {
        const view = buildPropView(preset.id, {
          customObject: parsed.data,
          timeSec: 1.2,
          isMovingFast: true,
        });
        expect(view.children.length).toBeGreaterThan(0);
      }
    }

    // Biến thể từ vật thể sẵn có (basePropId) + phát sáng
    const variant = createCloneFromBuiltinProp('rocket', new Set(['rocket']));
    const variantView = buildPropView(variant.id, {
      customObject: { ...variant, glow: true, primaryColor: '#10B981' },
      timeSec: 0.5,
    });
    expect(variantView.children.length).toBeGreaterThan(0);
  });
});
