import type { PackId, ProductionPack } from '../../../packs';

export type AssetVaultSourceFilter = 'all' | 'builtin' | 'saved';

export interface FilterableVaultAsset {
  id: string;
  label: string;
  source: 'builtin' | 'saved';
  tags?: readonly string[];
  compatiblePacks?: readonly PackId[] | readonly ['*'];
}

export const ASSET_VAULT_FILTER_LABELS: Record<AssetVaultSourceFilter, string> = {
  all: 'Tất cả',
  builtin: 'Dựng sẵn',
  saved: 'Tự lưu dùng lại',
};

/**
 * Checks if an asset (scene or prop) is compatible with the currently active Production Pack.
 * Custom/saved assets are always compatible unless explicitly constrained.
 */
export function isAssetCompatibleWithPack(
  asset: Pick<FilterableVaultAsset, 'id' | 'source' | 'compatiblePacks'>,
  kind: 'scene' | 'prop',
  activePack?: ProductionPack | null,
): boolean {
  if (!activePack) return true;
  if (asset.source === 'saved') return true;

  if (asset.compatiblePacks && asset.compatiblePacks.length > 0) {
    const packs = asset.compatiblePacks as readonly string[];
    if (!packs.includes('*') && !packs.includes(activePack.id)) {
      return false;
    }
  }

  const allowList =
    kind === 'scene' ? activePack.assets.allowedSceneIds : activePack.assets.allowedPropIds;
  if (allowList === '*') return true;
  return allowList.includes(asset.id);
}

/**
 * Pure filter function shared across Asset Vault tabs (and unit-tested in uiLogic.test.ts).
 */
export function filterVaultAssets<T extends FilterableVaultAsset>(
  items: readonly T[],
  options: {
    sourceFilter: AssetVaultSourceFilter;
    query: string;
    kind: 'scene' | 'prop';
    activePack?: ProductionPack | null;
    showOtherPacks: boolean;
    categoryPredicate?: (item: T) => boolean;
  },
): T[] {
  const q = options.query.trim().toLowerCase();
  return items.filter((item) => {
    if (options.sourceFilter !== 'all' && item.source !== options.sourceFilter) {
      return false;
    }
    if (
      options.activePack &&
      !options.showOtherPacks &&
      !isAssetCompatibleWithPack(item, options.kind, options.activePack)
    ) {
      return false;
    }
    if (options.categoryPredicate && !options.categoryPredicate(item)) {
      return false;
    }
    if (!q) return true;
    const tagMatch = item.tags?.some((t) => t.toLowerCase().includes(q)) ?? false;
    return item.id.toLowerCase().includes(q) || item.label.toLowerCase().includes(q) || tagMatch;
  });
}
