import fs from 'node:fs';
import path from 'node:path';
import type { Character, NamedCustomBackground } from '../shared/schemas';
import type { StudioLibraryStore } from './libraryStore';

interface BoongBgPlateSpec {
  id: string;
  label: string;
  relPath: string;
  style: NamedCustomBackground['style'];
  timeOfDay: NamedCustomBackground['timeOfDay'];
  skyTop: string;
  skyBottom: string;
  wall: string;
  floor: string;
  accent: string;
}

const BOONG_25D_PLATES: readonly BoongBgPlateSpec[] = [
  {
    id: 'boong-cafe-street',
    label: 'Boong 2.5D · Phố Cà Phê',
    relPath: 'yt-earth-stops/bg-cafe-street.jpg',
    style: 'outdoor',
    timeOfDay: 'day',
    skyTop: '#93C5FD',
    skyBottom: '#FEF3C7',
    wall: '#FDE68A',
    floor: '#78716C',
    accent: '#D97706',
  },
  {
    id: 'boong-cafe-clean',
    label: 'Boong 2.5D · Quán Cà Phê Boong',
    relPath: 'yt-earth-stops/bg-cafe-clean.jpg',
    style: 'outdoor',
    timeOfDay: 'day',
    skyTop: '#BAE6FD',
    skyBottom: '#FEF3C7',
    wall: '#F5EFE6',
    floor: '#94A3B8',
    accent: '#D97706',
  },
  {
    id: 'boong-storm-avenue',
    label: 'Boong 2.5D · Đại Lộ Bão Gió',
    relPath: 'yt-earth-stops/bg-storm-avenue.jpg',
    style: 'outdoor',
    timeOfDay: 'day',
    skyTop: '#64748B',
    skyBottom: '#CBD5E1',
    wall: '#94A3B8',
    floor: '#475569',
    accent: '#38BDF8',
  },
  {
    id: 'boong-tsunami-coast',
    label: 'Boong 2.5D · Bờ Biển Hải Đăng',
    relPath: 'yt-earth-stops/bg-tsunami-coast.jpg',
    style: 'nature',
    timeOfDay: 'day',
    skyTop: '#38BDF8',
    skyBottom: '#E0F2FE',
    wall: '#0284C7',
    floor: '#D6D3D1',
    accent: '#F59E0B',
  },
  {
    id: 'boong-arctic-station',
    label: 'Boong 2.5D · Trạm Bắc Cực',
    relPath: 'yt-earth-stops/bg-arctic-station.jpg',
    style: 'nature',
    timeOfDay: 'day',
    skyTop: '#BAE6FD',
    skyBottom: '#F8FAFC',
    wall: '#E2E8F0',
    floor: '#CBD5E1',
    accent: '#0EA5E9',
  },
  {
    id: 'boong-night-desk',
    label: 'Boong 2.5D · Bàn Đèn Đêm Muộn',
    relPath: 'whatif-bome/bg-night-desk.jpg',
    style: 'room',
    timeOfDay: 'night',
    skyTop: '#131E36',
    skyBottom: '#1E293B',
    wall: '#222E44',
    floor: '#3B2B26',
    accent: '#FFE09E',
  },
  {
    id: 'boong-kitchen-morning',
    label: 'Boong 2.5D · Bếp Sáng Ấm Áp',
    relPath: 'whatif-bome/bg-kitchen-morning.jpg',
    style: 'room',
    timeOfDay: 'day',
    skyTop: '#FDE68A',
    skyBottom: '#FEF3C7',
    wall: '#F5EFE6',
    floor: '#A8A29E',
    accent: '#F59E0B',
  },
  {
    id: 'boong-living-room',
    label: 'Boong 2.5D · Phòng Khách Việt',
    relPath: 'whatif-bome/bg-living-room.jpg',
    style: 'room',
    timeOfDay: 'day',
    skyTop: '#FEF3C7',
    skyBottom: '#FFFBEB',
    wall: '#F5EFE6',
    floor: '#C8A98E',
    accent: '#D97706',
  },
  {
    id: 'boong-vn-market',
    label: 'Boong 2.5D · Chợ Việt Nam',
    relPath: 'whatif-bome/bg-vn-market.jpg',
    style: 'outdoor',
    timeOfDay: 'day',
    skyTop: '#FDE68A',
    skyBottom: '#FEF9C3',
    wall: '#FED7AA',
    floor: '#78716C',
    accent: '#EA580C',
  },
  {
    id: 'boong-vn-office',
    label: 'Boong 2.5D · Văn Phòng Việt',
    relPath: 'whatif-bome/bg-vn-office.jpg',
    style: 'room',
    timeOfDay: 'day',
    skyTop: '#BFDBFE',
    skyBottom: '#EFF6FF',
    wall: '#E2E8F0',
    floor: '#94A3B8',
    accent: '#2563EB',
  },
  {
    id: 'boong-vn-school-street',
    label: 'Boong 2.5D · Cổng Trường Phố Việt',
    relPath: 'whatif-bome/bg-vn-school-street.jpg',
    style: 'outdoor',
    timeOfDay: 'day',
    skyTop: '#38BDF8',
    skyBottom: '#E0F2FE',
    wall: '#FEF08A',
    floor: '#64748B',
    accent: '#EF4444',
  },
];

// Private character casts live outside Git in LOCAL_CHARACTERS_DIR (loaded via localCharactersService).
const BOONG_SHARED_CHARACTERS: readonly Character[] = [];

/**
 * Tự động đồng bộ kho ảnh nền 2.5D và nhân vật chuẩn Boong Studio vào Kho dùng chung
 * khi khởi động server (chỉ thêm mục còn thiếu, không ghi đè chỉnh sửa của người dùng).
 */
export function seedBoongAssetsIntoLibrary(libraryStore: StudioLibraryStore): void {
  const envAssets = process.env.BOONG_ASSETS_DIR?.trim();
  const imagesRoot = envAssets
    ? path.resolve(envAssets)
    : path.resolve(process.cwd(), '..', 'shared', 'boong-remotion-3d', 'public', 'images');
  const library = libraryStore.loadLibrary();
  let changed = false;

  const existingCharIds = new Set(library.characters.map((c) => c.id));
  for (const ch of BOONG_SHARED_CHARACTERS) {
    if (!existingCharIds.has(ch.id)) {
      library.characters.push(ch);
      existingCharIds.add(ch.id);
      changed = true;
    }
  }

  const existingBgIds = new Set(library.customBackgrounds.map((b) => b.id));
  if (fs.existsSync(imagesRoot)) {
    for (const plate of BOONG_25D_PLATES) {
      if (existingBgIds.has(plate.id)) continue;
      const srcPath = path.join(imagesRoot, plate.relPath);
      if (!fs.existsSync(srcPath)) continue;
      try {
        const buf = fs.readFileSync(srcPath);
        const saved = libraryStore.saveLibraryAssetImage({
          kind: 'background',
          fileName: path.basename(srcPath),
          mimeType: srcPath.endsWith('.png') ? 'image/png' : 'image/jpeg',
          dataBase64: buf.toString('base64'),
        });
        library.customBackgrounds.push({
          id: plate.id,
          label: plate.label,
          description: 'Ảnh nền 2.5D chuẩn Boong Studio (tự động nạp từ shared/boong-remotion-3d)',
          style: plate.style,
          skyTop: plate.skyTop,
          skyBottom: plate.skyBottom,
          wall: plate.wall,
          floor: plate.floor,
          accent: plate.accent,
          timeOfDay: plate.timeOfDay,
          imagePath: saved.imagePath,
        });
        existingBgIds.add(plate.id);
        changed = true;
      } catch (err) {
        console.warn(`[BoongSeeder] Bỏ qua ${plate.relPath}:`, err);
      }
    }
  }

  if (changed) {
    libraryStore.saveLibrary(library);
    console.log(
      `[BoongSeeder] Đã nạp kho dùng chung: ${library.characters.length} nhân vật, ${library.customBackgrounds.length} bối cảnh 2.5D.`,
    );
  }
}
