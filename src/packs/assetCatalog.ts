import { BACKGROUND_MANIFEST, PROP_MANIFEST } from '../shared/assets';
import type {
  Character,
  NamedCustomBackground,
  NamedCustomObject,
  StudioLibrary,
} from '../shared/schemas';
import { defaultSceneRegistry } from '../scene3d/core/SceneRegistry';
import { STARTER_CC0_PROP_SIDECARS } from '../scene3d/assets/PropLibrary';
import { getDefaultPack, getPackById } from './registry';
import type { AssetRepresentations, PackId, ProductionPack } from './types';

export interface CatalogSceneEntry {
  id: string;
  label: string;
  source: 'builtin' | 'expanded-3d' | 'custom';
  tags: string[];
  anchors: string[];
  states: string[];
  compatiblePacks: readonly PackId[] | readonly ['*'];
  representations: AssetRepresentations;
}

export interface CatalogPropEntry {
  id: string;
  label: string;
  source: 'builtin' | 'glb-sidecar' | 'custom';
  tags: string[];
  anchors: string[];
  states: string[];
  compatiblePacks: readonly PackId[] | readonly ['*'];
  representations: AssetRepresentations;
}

export interface CatalogCharacterEntry {
  id: string;
  name: string;
  gender: 'male' | 'female';
  rigStyle: string;
  voiceId: string;
  source: 'library' | 'local';
}

export interface CatalogVoiceEntry {
  id: string;
  label: string;
  gender?: 'male' | 'female' | 'neutral';
  source: 'local-voices' | 'tts-engine';
}

export interface PackAssetCatalog {
  packId: PackId;
  packName: string;
  stageMode: ProductionPack['engine']['stageMode'];
  scenes: CatalogSceneEntry[];
  props: CatalogPropEntry[];
  characters: CatalogCharacterEntry[];
  voices: CatalogVoiceEntry[];
  overlayFx: string[];
  transitions: string[];
  cameraRigs: string[];
  poses: string[];
  expressions: string[];
}

export interface BuildPackAssetCatalogOptions {
  library?: Partial<StudioLibrary>;
  localCharacters?: readonly Character[];
  localVoices?: readonly CatalogVoiceEntry[];
}

const DEFAULT_PROP_STATES = ['none', 'float', 'spin', 'bounce', 'pulse', 'shake', 'glow', 'skip-water'];
const DEFAULT_SCENE_STATES = ['day', 'sunset', 'night'];
const DEFAULT_SCENE_ANCHORS = ['left', 'center', 'right', 'spawn_left', 'spawn_center', 'spawn_right'];

function isPackCompatible(
  compatiblePacks: readonly PackId[] | readonly ['*'] | undefined,
  packId: PackId,
): boolean {
  if (!compatiblePacks || compatiblePacks.length === 0) return true;
  if ((compatiblePacks as readonly string[]).includes('*')) return true;
  return (compatiblePacks as readonly string[]).includes(packId);
}

function isAllowedByPackFilter(allowed: readonly string[] | '*', assetId: string): boolean {
  if (allowed === '*') return true;
  return allowed.includes(assetId);
}

export function buildPackAssetCatalog(
  packId: PackId,
  options: BuildPackAssetCatalogOptions = {},
): PackAssetCatalog {
  const pack = getPackById(packId) ?? getDefaultPack();
  const sceneMap = new Map<string, CatalogSceneEntry>();
  const propMap = new Map<string, CatalogPropEntry>();

  // 1. Built-in backgrounds + 3D anchors from SceneRegistry
  for (const bg of BACKGROUND_MANIFEST) {
    if (!isPackCompatible(bg.compatiblePacks, pack.id)) continue;
    if (!isAllowedByPackFilter(pack.assets.allowedSceneIds, bg.id)) continue;
    const regDef = defaultSceneRegistry.get(bg.id);
    const anchors = Array.from(
      new Set([
        'left',
        'center',
        'right',
        ...(bg.anchors ?? []),
        ...(regDef?.anchors.map((a) => a.id) ?? []),
      ]),
    );
    sceneMap.set(bg.id, {
      id: bg.id,
      label: bg.label,
      source: 'builtin',
      tags: [...bg.tags],
      anchors,
      states: bg.states ? [...bg.states] : [...DEFAULT_SCENE_STATES],
      compatiblePacks: bg.compatiblePacks ?? ['*'],
      representations: {
        three3d: regDef ? `scene3d:${regDef.id}` : undefined,
        pixi2d: `bg2d:${bg.id}`,
        sticker2d: `bg2d:${bg.id}`,
        vectorIcon: `bg2d:${bg.id}`,
        ...bg.representations,
      },
    });
  }

  // 2. Expanded 3D scenes from SceneRegistry
  for (const sceneDef of defaultSceneRegistry.list()) {
    if (sceneMap.has(sceneDef.id)) continue;
    if (!isAllowedByPackFilter(pack.assets.allowedSceneIds, sceneDef.id)) continue;
    sceneMap.set(sceneDef.id, {
      id: sceneDef.id,
      label: sceneDef.name.vi || sceneDef.name.en,
      source: 'expanded-3d',
      tags: [...sceneDef.tags],
      anchors: Array.from(new Set(['left', 'center', 'right', ...sceneDef.anchors.map((a) => a.id)])),
      states: [...DEFAULT_SCENE_STATES],
      compatiblePacks: ['*'],
      representations: {
        three3d: `scene3d:${sceneDef.id}`,
        pixi2d: `bg2d:${sceneDef.legacyId ?? 'living-room'}`,
      },
    });
  }

  // 3. Persisted custom backgrounds from StudioLibrary
  const customBgs: readonly NamedCustomBackground[] = options.library?.customBackgrounds ?? [];
  for (const customBg of customBgs) {
    sceneMap.set(customBg.id, {
      id: customBg.id,
      label: customBg.label || customBg.id,
      source: 'custom',
      tags: ['custom', customBg.style],
      anchors: [...DEFAULT_SCENE_ANCHORS],
      states: [customBg.timeOfDay || 'day'],
      compatiblePacks: ['*'],
      representations: {
        three3d: customBg.imagePath ?? `custom-bg:${customBg.id}`,
        pixi2d: customBg.imagePath ?? `custom-bg:${customBg.id}`,
        sticker2d: customBg.imagePath ?? `custom-bg:${customBg.id}`,
      },
    });
  }

  // 4. Built-in vector/sticker props
  for (const prop of PROP_MANIFEST) {
    if (!isPackCompatible(prop.compatiblePacks, pack.id)) continue;
    if (!isAllowedByPackFilter(pack.assets.allowedPropIds, prop.id)) continue;
    propMap.set(prop.id, {
      id: prop.id,
      label: prop.label,
      source: 'builtin',
      tags: [...prop.tags],
      anchors: prop.anchors ? [...prop.anchors] : ['left', 'center', 'right'],
      states: prop.states ? [...prop.states] : [...DEFAULT_PROP_STATES],
      compatiblePacks: prop.compatiblePacks ?? ['*'],
      representations: {
        pixi2d: `prop2d:${prop.id}`,
        sticker2d: `sticker-prop:${prop.id}`,
        vectorIcon: `vector-prop:${prop.id}`,
        ...prop.representations,
      },
    });
  }

  // 5. Built-in 3D GLB prop sidecars
  for (const sidecar of STARTER_CC0_PROP_SIDECARS) {
    const kebabId = sidecar.id.replace(/_/g, '-');
    if (propMap.has(kebabId)) {
      const existing = propMap.get(kebabId)!;
      existing.representations.three3d = sidecar.relativePath;
      existing.anchors = Array.from(new Set([...existing.anchors, ...Object.keys(sidecar.anchors)]));
      continue;
    }
    if (!isAllowedByPackFilter(pack.assets.allowedPropIds, kebabId)) continue;
    propMap.set(kebabId, {
      id: kebabId,
      label: `${sidecar.id} (${sidecar.category})`,
      source: 'glb-sidecar',
      tags: [...sidecar.tags],
      anchors: Array.from(new Set(['center', ...Object.keys(sidecar.anchors)])),
      states: ['none', 'float', 'pulse'],
      compatiblePacks: ['*'],
      representations: {
        three3d: sidecar.relativePath,
        pixi2d: `prop2d:${kebabId}`,
        sticker2d: `sticker-prop:${kebabId}`,
      },
    });
  }

  // 6. Persisted custom objects/props from StudioLibrary
  const customObjs: readonly NamedCustomObject[] = options.library?.customObjects ?? [];
  for (const customObj of customObjs) {
    propMap.set(customObj.id, {
      id: customObj.id,
      label: customObj.label || customObj.id,
      source: 'custom',
      tags: ['custom', customObj.kind],
      anchors: ['left', 'center', 'right'],
      states: [...DEFAULT_PROP_STATES],
      compatiblePacks: ['*'],
      representations: {
        pixi2d: customObj.imagePath ?? `custom-prop:${customObj.id}`,
        sticker2d: customObj.imagePath ?? `custom-prop:${customObj.id}`,
        vectorIcon: customObj.imagePath ?? `custom-prop:${customObj.id}`,
      },
    });
  }

  // 7. Persisted reusable characters (local-characters/ + library)
  const charMap = new Map<string, CatalogCharacterEntry>();
  for (const c of options.library?.characters ?? []) {
    charMap.set(c.id, {
      id: c.id,
      name: c.name,
      gender: c.gender,
      rigStyle: c.rigStyle ?? pack.character.rigStyle,
      voiceId: c.voiceId,
      source: 'library',
    });
  }
  for (const c of options.localCharacters ?? []) {
    charMap.set(c.id, {
      id: c.id,
      name: c.name,
      gender: c.gender,
      rigStyle: c.rigStyle ?? pack.character.rigStyle,
      voiceId: c.voiceId,
      source: 'local',
    });
  }

  return {
    packId: pack.id,
    packName: pack.meta.name,
    stageMode: pack.engine.stageMode,
    scenes: Array.from(sceneMap.values()),
    props: Array.from(propMap.values()),
    characters: Array.from(charMap.values()),
    voices: [...(options.localVoices ?? [])],
    overlayFx: [...pack.assets.allowedOverlayFx],
    transitions: [...pack.assets.allowedTransitions],
    cameraRigs: [...pack.assets.allowedCameraRigs],
    poses: [...pack.character.allowedPoses],
    expressions: [...pack.character.allowedExpressions],
  };
}

/**
 * Formats a compact Markdown asset catalog block ready to pair with a pack's SKILL.md
 * when prompting an external LLM or built-in Gemini generator.
 */
export function formatAssetCatalogForPrompt(catalog: PackAssetCatalog): string {
  const customScenes = catalog.scenes.filter((s) => s.source === 'custom');
  const builtinScenes = catalog.scenes.filter((s) => s.source !== 'custom');
  const customProps = catalog.props.filter((p) => p.source === 'custom');
  const builtinProps = catalog.props.filter((p) => p.source !== 'custom');

  const lines: string[] = [
    `## Active Pack Asset Catalog: \`${catalog.packId}\` (${catalog.packName})`,
    `- **Stage Mode:** \`${catalog.stageMode}\``,
    `- **Allowed Poses:** ${catalog.poses.map((p) => `\`${p}\``).join(', ')}`,
    `- **Allowed Moods/Expressions:** ${catalog.expressions.map((e) => `\`${e}\``).join(', ')}`,
    `- **Allowed Overlay FX:** ${catalog.overlayFx.map((f) => `\`${f}\``).join(', ')}`,
    `- **Allowed Transitions:** ${catalog.transitions.map((t) => `\`${t}\``).join(', ')}`,
    `- **Allowed Camera Rigs:** ${catalog.cameraRigs.map((c) => `\`${c}\``).join(', ')}`,
    '',
    `### Scenes (${catalog.scenes.length})`,
    builtinScenes.map((s) => `\`${s.id}\` (${s.label})`).join(' · '),
  ];

  if (customScenes.length > 0) {
    lines.push(
      '',
      `### Reusable Custom Scenes (${customScenes.length})`,
      customScenes.map((s) => `\`${s.id}\` (${s.label})`).join(' · '),
    );
  }

  lines.push(
    '',
    `### Props (${catalog.props.length})`,
    builtinProps.map((p) => `\`${p.id}\``).join(', '),
  );

  if (customProps.length > 0) {
    lines.push(
      '',
      `### Reusable Custom Props (${customProps.length})`,
      customProps.map((p) => `\`${p.id}\` (${p.label})`).join(' · '),
    );
  }

  if (catalog.characters.length > 0) {
    lines.push(
      '',
      `### Persisted Cast / Characters (${catalog.characters.length})`,
      ...catalog.characters.map(
        (c) => `- \`${c.id}\`: ${c.name} (${c.gender}, voice=\`${c.voiceId}\`, rig=\`${c.rigStyle}\`)`,
      ),
    );
  }

  if (catalog.voices.length > 0) {
    lines.push(
      '',
      `### Persisted Local Voices (${catalog.voices.length})`,
      catalog.voices.map((v) => `\`${v.id}\` (${v.label})`).join(' · '),
    );
  }

  return lines.join('\n');
}
