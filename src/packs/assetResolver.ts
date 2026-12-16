import {
  buildPackAssetCatalog,
  type BuildPackAssetCatalogOptions,
  type PackAssetCatalog,
} from './assetCatalog';
import { getDefaultPack, getPackById } from './registry';
import type { AssetRepresentations, PackId, ProductionPack } from './types';

export type ResolvableAssetType = 'scene' | 'prop' | 'character' | 'fx' | 'transition';

export interface ResolvedAssetStyleOverrides {
  lookId: string;
  stageMode: ProductionPack['engine']['stageMode'];
  lightingPreset: ProductionPack['engine']['lightingPreset'];
  stickerOutlinePx?: number;
  dynamicPropLight?: boolean;
  rigStyle?: ProductionPack['character']['rigStyle'];
}

export interface ResolvedAssetResult {
  assetType: ResolvableAssetType;
  requestedId: string;
  resolvedId: string;
  packId: PackId;
  found: boolean;
  usedFallback: boolean;
  representationKey: keyof AssetRepresentations | 'preset';
  representationRef: string;
  styleOverrides: ResolvedAssetStyleOverrides;
  diagnostics: string[];
}

function pickRepresentation(
  pack: ProductionPack,
  assetType: 'scene' | 'prop',
  reps: AssetRepresentations,
  fallbackId: string,
): { key: keyof AssetRepresentations; ref: string; note?: string } {
  const order: Array<keyof AssetRepresentations> =
    pack.engine.stageMode === 'three-25d'
      ? assetType === 'prop' && pack.character.stickerOutlinePx > 0
        ? ['sticker2d', 'three3d', 'pixi2d', 'vectorIcon']
        : ['three3d', 'pixi2d', 'sticker2d', 'vectorIcon']
      : pack.engine.stageMode === 'remotion-diagram'
        ? ['vectorIcon', 'pixi2d', 'sticker2d', 'three3d']
        : ['pixi2d', 'sticker2d', 'vectorIcon', 'three3d'];

  for (let i = 0; i < order.length; i += 1) {
    const key = order[i]!;
    const ref = reps[key];
    if (ref) {
      return {
        key,
        ref,
        note: i > 0 ? `Preferred "${order[0]}" representation unavailable; fell back to "${key}".` : undefined,
      };
    }
  }
  return {
    key: 'pixi2d',
    ref: `${assetType}:${fallbackId}`,
    note: `No explicit representation found; synthesized default ${assetType} reference.`,
  };
}

export function resolveAssetForPack(
  assetType: ResolvableAssetType,
  assetId: string,
  packId: PackId,
  catalogOrOptions?: PackAssetCatalog | BuildPackAssetCatalogOptions,
): ResolvedAssetResult {
  const pack = getPackById(packId) ?? getDefaultPack();
  const catalog: PackAssetCatalog =
    catalogOrOptions && 'packId' in catalogOrOptions
      ? catalogOrOptions
      : buildPackAssetCatalog(pack.id, catalogOrOptions);

  const normalizedId = assetId.trim().toLowerCase();
  const baseStyle: ResolvedAssetStyleOverrides = {
    lookId: pack.engine.lookId,
    stageMode: pack.engine.stageMode,
    lightingPreset: pack.engine.lightingPreset,
    stickerOutlinePx: pack.character.stickerOutlinePx,
    dynamicPropLight: pack.engine.dynamicPropLight,
    rigStyle: pack.character.rigStyle,
  };
  const diagnostics: string[] = [];

  if (assetType === 'scene') {
    const match = catalog.scenes.find((s) => s.id === normalizedId);
    if (match) {
      const picked = pickRepresentation(pack, 'scene', match.representations, match.id);
      if (picked.note) diagnostics.push(picked.note);
      return {
        assetType,
        requestedId: assetId,
        resolvedId: match.id,
        packId: pack.id,
        found: true,
        usedFallback: false,
        representationKey: picked.key,
        representationRef: picked.ref,
        styleOverrides: baseStyle,
        diagnostics,
      };
    }

    const fallbackScene = catalog.scenes[0]?.id ?? 'living-room';
    diagnostics.push(
      `Scene "${assetId}" is not available in pack "${pack.id}"; falling back to "${fallbackScene}".`,
    );
    return {
      assetType,
      requestedId: assetId,
      resolvedId: fallbackScene,
      packId: pack.id,
      found: false,
      usedFallback: true,
      representationKey: pack.engine.stageMode === 'three-25d' ? 'three3d' : 'pixi2d',
      representationRef: `scene:${fallbackScene}`,
      styleOverrides: baseStyle,
      diagnostics,
    };
  }

  if (assetType === 'prop') {
    const match = catalog.props.find((p) => p.id === normalizedId);
    if (match) {
      const picked = pickRepresentation(pack, 'prop', match.representations, match.id);
      if (picked.note) diagnostics.push(picked.note);
      return {
        assetType,
        requestedId: assetId,
        resolvedId: match.id,
        packId: pack.id,
        found: true,
        usedFallback: false,
        representationKey: picked.key,
        representationRef: picked.ref,
        styleOverrides: baseStyle,
        diagnostics,
      };
    }

    const fallbackProp = catalog.props[0]?.id ?? 'lightbulb';
    diagnostics.push(
      `Prop "${assetId}" is not registered in pack "${pack.id}"; falling back to "${fallbackProp}".`,
    );
    return {
      assetType,
      requestedId: assetId,
      resolvedId: fallbackProp,
      packId: pack.id,
      found: false,
      usedFallback: true,
      representationKey: pack.character.stickerOutlinePx > 0 ? 'sticker2d' : 'pixi2d',
      representationRef: `prop:${fallbackProp}`,
      styleOverrides: baseStyle,
      diagnostics,
    };
  }

  if (assetType === 'character') {
    const match = catalog.characters.find((c) => c.id === normalizedId);
    const repKey: keyof AssetRepresentations =
      pack.character.stickerOutlinePx > 0 ? 'sticker2d' : 'pixi2d';
    if (match) {
      return {
        assetType,
        requestedId: assetId,
        resolvedId: match.id,
        packId: pack.id,
        found: true,
        usedFallback: false,
        representationKey: repKey,
        representationRef: `character:${match.id}:${pack.character.rigStyle}`,
        styleOverrides: baseStyle,
        diagnostics,
      };
    }
    diagnostics.push(
      `Character "${assetId}" not found in persisted vault; will synthesize procedural "${pack.character.rigStyle}" character.`,
    );
    return {
      assetType,
      requestedId: assetId,
      resolvedId: normalizedId || 'host',
      packId: pack.id,
      found: false,
      usedFallback: true,
      representationKey: repKey,
      representationRef: `character-procedural:${normalizedId || 'host'}:${pack.character.rigStyle}`,
      styleOverrides: baseStyle,
      diagnostics,
    };
  }

  if (assetType === 'fx') {
    const allowed = catalog.overlayFx.includes(normalizedId);
    const resolved = allowed ? normalizedId : 'none';
    if (!allowed) {
      diagnostics.push(`Overlay FX "${assetId}" is not allowed in pack "${pack.id}"; falling back to "none".`);
    }
    return {
      assetType,
      requestedId: assetId,
      resolvedId: resolved,
      packId: pack.id,
      found: allowed,
      usedFallback: !allowed,
      representationKey: 'preset',
      representationRef: `fx:${resolved}`,
      styleOverrides: baseStyle,
      diagnostics,
    };
  }

  // transition
  const allowedTr = catalog.transitions.includes(normalizedId);
  const fallbackTr = catalog.transitions[0] ?? 'cut';
  if (!allowedTr) {
    diagnostics.push(
      `Transition "${assetId}" is not allowed in pack "${pack.id}"; falling back to "${fallbackTr}".`,
    );
  }
  return {
    assetType,
    requestedId: assetId,
    resolvedId: allowedTr ? normalizedId : fallbackTr,
    packId: pack.id,
    found: allowedTr,
    usedFallback: !allowedTr,
    representationKey: 'preset',
    representationRef: `transition:${allowedTr ? normalizedId : fallbackTr}`,
    styleOverrides: baseStyle,
    diagnostics,
  };
}
