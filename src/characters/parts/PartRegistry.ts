export type PartSlot = 'head' | 'hair' | 'top' | 'bottom' | 'shoes' | 'accessory';
export type AttachSocket = 'head_top' | 'face' | 'torso' | 'hips' | 'feet' | 'back' | 'hand_right' | 'hand_left';

export interface BodyPartDefinition {
  id: string;
  slot: PartSlot;
  label: { vi: string; en: string };
  variants: string[];
  colorSlots: string[];
  attachSocket: AttachSocket;
  tags: string[];
}

const PART_REGISTRY = new Map<string, BodyPartDefinition>();

export function definePart(part: BodyPartDefinition): BodyPartDefinition {
  PART_REGISTRY.set(`${part.slot}:${part.id}`, part);
  return part;
}

export function getPart(slot: PartSlot, id: string): BodyPartDefinition | undefined {
  return PART_REGISTRY.get(`${slot}:${id}`);
}

export function listPartsBySlot(slot: PartSlot): BodyPartDefinition[] {
  return Array.from(PART_REGISTRY.values()).filter((p) => p.slot === slot);
}

export function listAllParts(): BodyPartDefinition[] {
  return Array.from(PART_REGISTRY.values());
}

// ============================================================================
// Built-in Modular Body Parts (extensible via definePart without editing core)
// ============================================================================

// Tops
for (const [id, vi, en, tags] of [
  ['tshirt', 'Áo thun năng động', 'T-Shirt', ['casual', 'daily']],
  ['shirt', 'Áo sơ mi', 'Button Shirt', ['office', 'school', 'formal']],
  ['polo', 'Áo polo', 'Polo Shirt', ['casual', 'delivery']],
  ['hoodie', 'Áo hoodie', 'Hoodie', ['casual', 'youth']],
  ['blazer', 'Áo vest công sở', 'Blazer Suit', ['business', 'formal']],
  ['lab_coat', 'Áo blouse bác sĩ', 'Doctor Lab Coat', ['medical', 'science']],
  ['chef_jacket', 'Áo đầu bếp', 'Chef Jacket', ['chef', 'food']],
  ['ao_dai', 'Áo dài truyền thống', 'Traditional Ao Dai', ['vietnam', 'historical', 'teacher']],
  ['ba_ba', 'Áo bà ba nông thôn', 'Rural Ba Ba Shirt', ['farmer', 'vietnam']],
  ['scholar_robe', 'Áo giao lĩnh cổ trang', 'Historical Scholar Robe', ['historical']],
  ['shipper_jacket', 'Áo khoác shipper', 'Delivery Rider Jacket', ['shipper', 'urban']],
] as const) {
  definePart({
    id,
    slot: 'top',
    label: { vi, en },
    variants: ['standard'],
    colorSlots: ['primary', 'accent'],
    attachSocket: 'torso',
    tags: [...tags],
  });
}

// Bottoms
for (const [id, vi, en, tags] of [
  ['jeans', 'Quần jeans', 'Jeans', ['casual']],
  ['trousers', 'Quần âu', 'Dress Trousers', ['office', 'formal', 'school']],
  ['shorts', 'Quần short', 'Shorts', ['casual', 'child']],
  ['skirt', 'Chân váy', 'Skirt', ['school', 'office']],
  ['silk_pants', 'Quần lụa ống rộng', 'Silk Pants', ['vietnam', 'historical']],
  ['work_pants', 'Quần lao động', 'Work Pants', ['farmer', 'shipper']],
] as const) {
  definePart({
    id,
    slot: 'bottom',
    label: { vi, en },
    variants: ['standard'],
    colorSlots: ['secondary'],
    attachSocket: 'hips',
    tags: [...tags],
  });
}

// Shoes
for (const [id, vi, en, tags] of [
  ['sneakers', 'Giày thể thao', 'Sneakers', ['casual', 'school']],
  ['dress_shoes', 'Giày tây', 'Dress Shoes', ['office', 'formal']],
  ['sandals', 'Dép quai hậu', 'Sandals', ['casual', 'rural']],
  ['boots', 'Ủng / bốt', 'Boots', ['farmer', 'outdoor']],
  ['cloth_shoes', 'Hài vải cổ trang', 'Cloth Shoes', ['historical']],
] as const) {
  definePart({
    id,
    slot: 'shoes',
    label: { vi, en },
    variants: ['standard'],
    colorSlots: ['shoe'],
    attachSocket: 'feet',
    tags: [...tags],
  });
}

// Accessories
for (const [id, vi, en, socket, tags] of [
  ['glasses', 'Kính cận', 'Glasses', 'face', ['office', 'teacher', 'student']],
  ['round_glasses', 'Kính tròn', 'Round Glasses', 'face', ['elder', 'scholar']],
  ['non_la', 'Nón lá Việt Nam', 'Vietnamese Conical Hat', 'head_top', ['farmer', 'vietnam']],
  ['chef_hat', 'Mũ đầu bếp', 'Chef Toque Hat', 'head_top', ['chef']],
  ['helmet', 'Mũ bảo hiểm', 'Rider Helmet', 'head_top', ['shipper', 'urban']],
  ['cap', 'Mũ lưỡi trai', 'Baseball Cap', 'head_top', ['casual', 'child']],
  ['scholar_turban', 'Khăn đóng cổ truyền', 'Traditional Turban', 'head_top', ['historical']],
  ['stethoscope', 'Ống nghe y tế', 'Stethoscope', 'torso', ['doctor']],
  ['backpack', 'Ba lô học sinh', 'Backpack', 'back', ['student', 'child']],
  ['scarf', 'Khăn quàng cổ', 'Scarf', 'torso', ['elder', 'casual']],
  ['tie', 'Cà vạt', 'Necktie', 'torso', ['business', 'office']],
] as const) {
  definePart({
    id,
    slot: 'accessory',
    label: { vi, en },
    variants: ['standard'],
    colorSlots: ['accent'],
    attachSocket: socket,
    tags: [...tags],
  });
}
