import { CLASSIC_2D_CARTOON_PACK } from './classic-2d-cartoon';
import { INK_CROSSHATCH_PACK } from './ink-crosshatch';
import { MOTION_DIAGRAM_PACK } from './motion-diagram';
import { PAINTED_2D_PARALLAX_PACK } from './painted-2d-parallax';
import { PAPERCUT_25D_PACK } from './papercut-25d';
import { RISO_EDITORIAL_PACK } from './riso-editorial';
import { STICKER_DIORAMA_25D_PACK } from './sticker-diorama-25d';
import { PACK_ID_VALUES, type PackId, type ProductionPack } from './types';

export const PACK_IDS: readonly PackId[] = PACK_ID_VALUES;

export const DEFAULT_PACK_ID: PackId = 'classic-2d-cartoon';

export const PRODUCTION_PACKS: Readonly<Record<PackId, ProductionPack>> = {
  'sticker-diorama-25d': STICKER_DIORAMA_25D_PACK,
  'classic-2d-cartoon': CLASSIC_2D_CARTOON_PACK,
  'painted-2d-parallax': PAINTED_2D_PARALLAX_PACK,
  'papercut-25d': PAPERCUT_25D_PACK,
  'riso-editorial': RISO_EDITORIAL_PACK,
  'ink-crosshatch': INK_CROSSHATCH_PACK,
  'motion-diagram': MOTION_DIAGRAM_PACK,
};

export const PRODUCTION_PACK_LIST: readonly ProductionPack[] = PACK_IDS.map(
  (id) => PRODUCTION_PACKS[id],
);

const PACK_ID_SET = new Set<string>(PACK_IDS);

export function isValidPackId(id: unknown): id is PackId {
  return typeof id === 'string' && PACK_ID_SET.has(id);
}

export function getPackById(id: string): ProductionPack | undefined {
  if (!isValidPackId(id)) return undefined;
  return PRODUCTION_PACKS[id];
}

export function getDefaultPack(): ProductionPack {
  return PRODUCTION_PACKS[DEFAULT_PACK_ID];
}
