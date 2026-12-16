import fs from 'node:fs';
import path from 'node:path';
import {
  buildPackAssetCatalog,
  formatAssetCatalogForPrompt,
  getPackById,
  isValidPackId,
  type BuildPackAssetCatalogOptions,
  type PackAssetCatalog,
  type PackId,
  type ProductionPack,
} from '../packs';
import { resolveInside } from './projectStore';

const PACKS_ROOT = path.resolve(process.cwd(), 'src', 'packs');

/**
 * Safely reads a pack's SKILL.md from `src/packs/<packId>/SKILL.md`
 * with strict PackId allowlist and path confinement.
 */
export function loadPackSkillMarkdown(packId: PackId): string {
  if (!isValidPackId(packId)) {
    throw new Error(`Mã gói sản xuất không hợp lệ: "${String(packId)}"`);
  }
  const skillPath = resolveInside(PACKS_ROOT, packId, 'SKILL.md');
  if (!fs.existsSync(skillPath)) {
    throw new Error(`Không tìm thấy tệp SKILL.md cho pack "${packId}".`);
  }
  return fs.readFileSync(skillPath, 'utf8');
}

/**
 * Safely reads a pack's `sampleScript.vscript.md` from `src/packs/<packId>/sampleScript.vscript.md`.
 */
export function loadPackSampleScript(packId: PackId): string {
  if (!isValidPackId(packId)) {
    throw new Error(`Mã gói sản xuất không hợp lệ: "${String(packId)}"`);
  }
  const samplePath = resolveInside(PACKS_ROOT, packId, 'sampleScript.vscript.md');
  if (!fs.existsSync(samplePath)) {
    return '';
  }
  return fs.readFileSync(samplePath, 'utf8');
}

export interface PackContextPayload {
  pack: ProductionPack;
  skillMarkdown: string;
  assetCatalog: PackAssetCatalog;
  assetCatalogMarkdown: string;
  sampleScript: string;
}

export function loadPackContext(
  packId: PackId,
  catalogOptions?: BuildPackAssetCatalogOptions,
): PackContextPayload {
  const pack = getPackById(packId);
  if (!pack) {
    throw new Error(`Không tìm thấy gói sản xuất "${String(packId)}".`);
  }
  const skillMarkdown = loadPackSkillMarkdown(pack.id);
  const sampleScript = loadPackSampleScript(pack.id);
  const assetCatalog = buildPackAssetCatalog(pack.id, catalogOptions);
  const assetCatalogMarkdown = formatAssetCatalogForPrompt(assetCatalog);

  return {
    pack,
    skillMarkdown,
    assetCatalog,
    assetCatalogMarkdown,
    sampleScript,
  };
}
