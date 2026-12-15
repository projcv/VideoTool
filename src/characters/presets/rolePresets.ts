import { CharacterSpecSchema, type CharacterSpec } from '../CharacterSpec';

export type RolePresetId =
  | 'student'
  | 'teacher'
  | 'doctor'
  | 'farmer'
  | 'businessperson'
  | 'elder'
  | 'child'
  | 'shipper'
  | 'chef'
  | 'historical_scholar';

export interface RolePresetDefinition {
  id: RolePresetId;
  label: { vi: string; en: string };
  spec: Omit<CharacterSpec, 'id' | 'seed'>;
}

export const ROLE_PRESETS: Record<RolePresetId, RolePresetDefinition> = {
  student: {
    id: 'student',
    label: { vi: 'Học sinh / Sinh viên', en: 'Student' },
    spec: {
      name: 'Minh Khôi (Học sinh)',
      species: 'human',
      heightM: 1.62,
      build: 'slim',
      skin: { tone: '#F6CBA5' },
      head: { shape: 'oval' },
      face: { eyes: 'friendly', brows: 'natural', nose: 'button', mouth: 'cheerful', extras: [] },
      hair: { style: 'short_neat', color: '#1F2937' },
      outfit: { top: 'shirt', bottom: 'trousers', shoes: 'sneakers', palette: ['#FFFFFF', '#1E3A8A', '#EF4444'] },
      accessories: ['backpack', 'glasses'],
      style: 'toon3d',
      voice: { ttsVoiceId: 'Bình (nam miền Bắc)', mood: 'energetic' },
    },
  },
  teacher: {
    id: 'teacher',
    label: { vi: 'Giáo viên', en: 'Teacher' },
    spec: {
      name: 'Cô Lan Anh (Giáo viên)',
      species: 'human',
      heightM: 1.64,
      build: 'average',
      skin: { tone: '#F8D4B4' },
      head: { shape: 'heart' },
      face: { eyes: 'friendly', brows: 'arched', nose: 'button', mouth: 'smile', extras: ['blush'] },
      hair: { style: 'long_straight', color: '#1E1B18' },
      outfit: { top: 'ao_dai', bottom: 'silk_pants', shoes: 'dress_shoes', palette: ['#F472B6', '#FFFBEB', '#BE185D'] },
      accessories: ['glasses'],
      style: 'toon3d',
      voice: { ttsVoiceId: 'Ly (nữ miền Bắc)', mood: 'warm' },
    },
  },
  doctor: {
    id: 'doctor',
    label: { vi: 'Bác sĩ', en: 'Doctor' },
    spec: {
      name: 'Bác sĩ Quang Minh',
      species: 'human',
      heightM: 1.74,
      build: 'average',
      skin: { tone: '#F1C29B' },
      head: { shape: 'square' },
      face: { eyes: 'sharp', brows: 'thick', nose: 'straight', mouth: 'smile', extras: [] },
      hair: { style: 'short_neat', color: '#111827' },
      outfit: { top: 'lab_coat', bottom: 'trousers', shoes: 'dress_shoes', palette: ['#F8FAFC', '#0284C7', '#1E293B'] },
      accessories: ['stethoscope', 'glasses'],
      style: 'toon3d',
      voice: { ttsVoiceId: 'Tuyên (nam miền Bắc)', mood: 'calm' },
    },
  },
  farmer: {
    id: 'farmer',
    label: { vi: 'Nông dân Việt Nam', en: 'Vietnamese Farmer' },
    spec: {
      name: 'Chú Ba Nông Dân',
      species: 'human',
      heightM: 1.68,
      build: 'stocky',
      skin: { tone: '#D99B6C' },
      head: { shape: 'round' },
      face: { eyes: 'friendly', brows: 'thick', nose: 'rounded', mouth: 'cheerful', extras: [] },
      hair: { style: 'short_neat', color: '#292524' },
      outfit: { top: 'ba_ba', bottom: 'work_pants', shoes: 'boots', palette: ['#785A46', '#1C1917', '#D97706'] },
      accessories: ['non_la'],
      style: 'toon3d',
      voice: { ttsVoiceId: 'Vĩnh (nam miền Nam)', mood: 'friendly' },
    },
  },
  businessperson: {
    id: 'businessperson',
    label: { vi: 'Doanh nhân / Nhân viên văn phòng', en: 'Businessperson' },
    spec: {
      name: 'Anh Thành Đạt (Doanh nhân)',
      species: 'human',
      heightM: 1.78,
      build: 'tall',
      skin: { tone: '#F3C6A0' },
      head: { shape: 'square' },
      face: { eyes: 'sharp', brows: 'natural', nose: 'straight', mouth: 'neutral', extras: [] },
      hair: { style: 'short_neat', color: '#0F172A' },
      outfit: { top: 'blazer', bottom: 'trousers', shoes: 'dress_shoes', palette: ['#1E293B', '#334155', '#0EA5E9'] },
      accessories: ['tie'],
      style: 'toon3d',
      voice: { ttsVoiceId: 'Bình (nam miền Bắc)', mood: 'confident' },
    },
  },
  elder: {
    id: 'elder',
    label: { vi: 'Người cao tuổi', en: 'Elder' },
    spec: {
      name: 'Ông Tư (Cao tuổi)',
      species: 'elder',
      heightM: 1.62,
      build: 'short',
      skin: { tone: '#E8BC96' },
      head: { shape: 'oval' },
      face: { eyes: 'friendly', brows: 'soft', nose: 'rounded', mouth: 'smile', extras: ['beard_white'] },
      hair: { style: 'elder_parted', color: '#CBD5E1' },
      outfit: { top: 'shirt', bottom: 'trousers', shoes: 'sandals', palette: ['#D6C4AC', '#57534E', '#B45309'] },
      accessories: ['round_glasses', 'scarf'],
      style: 'toon3d',
      voice: { ttsVoiceId: 'Tuyên (nam miền Bắc)', mood: 'gentle' },
    },
  },
  child: {
    id: 'child',
    label: { vi: 'Trẻ em', en: 'Child' },
    spec: {
      name: 'Bé Bông (8 tuổi)',
      species: 'child',
      heightM: 1.22,
      build: 'short',
      skin: { tone: '#FAD7BA' },
      head: { shape: 'round' },
      face: { eyes: 'anime_soft', brows: 'soft', nose: 'button', mouth: 'cheerful', extras: ['blush'] },
      hair: { style: 'ponytail', color: '#27272A' },
      outfit: { top: 'tshirt', bottom: 'shorts', shoes: 'sneakers', palette: ['#FACC15', '#3B82F6', '#EF4444'] },
      accessories: ['cap', 'backpack'],
      style: 'toon3d',
      voice: { ttsVoiceId: 'Ngọc (nữ miền Bắc)', mood: 'playful' },
    },
  },
  shipper: {
    id: 'shipper',
    label: { vi: 'Tài xế giao hàng (Shipper)', en: 'Delivery Shipper' },
    spec: {
      name: 'Anh Hùng Shipper',
      species: 'human',
      heightM: 1.71,
      build: 'average',
      skin: { tone: '#E4B187' },
      head: { shape: 'oval' },
      face: { eyes: 'friendly', brows: 'natural', nose: 'straight', mouth: 'cheerful', extras: [] },
      hair: { style: 'spiky', color: '#18181B' },
      outfit: { top: 'shipper_jacket', bottom: 'jeans', shoes: 'sneakers', palette: ['#16A34A', '#1E3A8A', '#FACC15'] },
      accessories: ['helmet'],
      style: 'toon3d',
      voice: { ttsVoiceId: 'Vĩnh (nam miền Nam)', mood: 'lively' },
    },
  },
  chef: {
    id: 'chef',
    label: { vi: 'Đầu bếp', en: 'Chef' },
    spec: {
      name: 'Đầu bếp Hoàng Sơn',
      species: 'human',
      heightM: 1.72,
      build: 'round',
      skin: { tone: '#F3C7A3' },
      head: { shape: 'round' },
      face: { eyes: 'friendly', brows: 'thick', nose: 'rounded', mouth: 'cheerful', extras: ['mustache'] },
      hair: { style: 'curly', color: '#3F2718' },
      outfit: { top: 'chef_jacket', bottom: 'trousers', shoes: 'dress_shoes', palette: ['#FFFFFF', '#1E293B', '#DC2626'] },
      accessories: ['chef_hat', 'scarf'],
      style: 'toon3d',
      voice: { ttsVoiceId: 'Vĩnh (nam miền Nam)', mood: 'warm' },
    },
  },
  historical_scholar: {
    id: 'historical_scholar',
    label: { vi: 'Nho sĩ / Nhân vật cổ trang', en: 'Historical Scholar' },
    spec: {
      name: 'Trạng Nguyên Minh Trí',
      species: 'human',
      heightM: 1.7,
      build: 'slim',
      skin: { tone: '#F2C9A4' },
      head: { shape: 'oval' },
      face: { eyes: 'sharp', brows: 'arched', nose: 'straight', mouth: 'smile', extras: [] },
      hair: { style: 'bun', color: '#18181B' },
      outfit: { top: 'scholar_robe', bottom: 'silk_pants', shoes: 'cloth_shoes', palette: ['#991B1B', '#F59E0B', '#FEF3C7'] },
      accessories: ['scholar_turban'],
      style: 'toon3d',
      voice: { ttsVoiceId: 'Bình (nam miền Bắc)', mood: 'poetic' },
    },
  },
};

export function createCharacterFromRolePreset(
  presetId: RolePresetId,
  seed = 1001,
  customId?: string,
): CharacterSpec {
  const def = ROLE_PRESETS[presetId];
  return CharacterSpecSchema.parse({
    ...def.spec,
    id: customId ?? `char-${presetId}-${seed}`,
    seed,
  });
}
