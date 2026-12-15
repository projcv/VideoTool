import type { Script } from '../../shared/schemas';
import { defaultSceneRegistry, type SceneRegistry } from './SceneRegistry';

/**
 * Maps legacy 2D environment identifiers, Vietnamese aliases, and older flat-background IDs
 * to canonical 3D scene IDs registered in SceneRegistry.
 */
export const LEGACY_2D_SCENE_MAP: Readonly<Record<string, string>> = {
  // Legacy 2D / generic room aliases
  room: 'living-room',
  '2d-living-room': 'living-room',
  home_living_room: 'living-room',
  home_living_room_01: 'living-room',
  'phong-khach': 'living-room',
  '2d-bedroom': 'bedroom',
  'phong-ngu': 'bedroom',
  '2d-office': 'office',
  'van-phong': 'office',
  workspace: 'office',
  // Legacy 2D urban & commercial aliases
  outdoor: 'street',
  city: 'street',
  '2d-street': 'street',
  'duong-pho': 'street',
  '2d-cafe': 'cafe',
  'quan-ca-phe': 'cafe',
  '2d-market': 'market',
  'cho-dan-sinh': 'market',
  '2d-bank': 'bank',
  'ngan-hang': 'bank',
  '2d-apartment': 'apartment',
  'chung-cu': 'apartment',
  // Legacy 2D nature / rural aliases
  nature: 'canh-dong-lua',
  farm: 'canh-dong-lua',
  village: 'nha-cap-4',
  beach: 'beach-coast',
  ocean: 'beach-coast',
  lake: 'lake-shore',
  forest: 'forest-camp',
  // Legacy 2D education / medical / abstract aliases
  school: 'classroom',
  'lop-hoc': 'classroom',
  hospital: 'hospital-clinic',
  clinic: 'hospital-clinic',
  lab: 'science-lab',
  space: 'space-station',
  library: 'ancient-library',
  palace: 'palace-hall',
  workshop: 'inventor-workshop',
  diagram: 'studio-board',
  abstract: 'studio-board',
  stage: 'studio-board',
  dark: 'studio-board',
  // Legacy custom style aliases
  'custom-room': 'living-room',
  'custom-outdoor': 'street',
  'custom-nature': 'lake-shore',
  'custom-diagram': 'studio-board',
  'custom-dark': 'studio-board',
  'custom-abstract': 'studio-board',
  'custom-stage': 'studio-board',
};

export interface LegacySceneMigrationResult {
  originalId: string;
  resolvedId: string;
  migrated: boolean;
  reason?: string;
}

/**
 * Resolves any legacy 2D or unknown background ID to a valid 3D scene ID.
 */
export function migrateLegacySceneId(
  backgroundId: string,
  registry: SceneRegistry = defaultSceneRegistry,
): LegacySceneMigrationResult {
  const trimmed = backgroundId.trim();
  if (registry.has(trimmed)) {
    const resolved = registry.get(trimmed)!.id;
    return {
      originalId: backgroundId,
      resolvedId: resolved,
      migrated: resolved !== trimmed,
    };
  }

  const normalized = trimmed.toLowerCase();
  const mapped = LEGACY_2D_SCENE_MAP[normalized];
  if (mapped && registry.has(mapped)) {
    return {
      originalId: backgroundId,
      resolvedId: mapped,
      migrated: true,
      reason: `Mapped legacy 2D scene '${backgroundId}' to 3D scene '${mapped}'.`,
    };
  }

  return {
    originalId: backgroundId,
    resolvedId: 'living-room',
    migrated: true,
    reason: `Unknown scene '${backgroundId}' defaulted to 3D scene 'living-room'.`,
  };
}

export interface MigratedScriptReport {
  script: Script;
  migratedShots: Array<{ shotId: string; from: string; to: string; reason?: string }>;
  upgradedSceneQuality: boolean;
}

/**
 * Pure, deterministic migrator that upgrades legacy 2D/v3.1 scripts to 3D scene IDs
 * without mutating the input object or breaking v3.1/v3.2 schema fields.
 */
export function migrateLegacyScriptTo3D(
  script: Script,
  registry: SceneRegistry = defaultSceneRegistry,
): MigratedScriptReport {
  const customBgIds = new Set((script.customBackgrounds ?? []).map((cb) => cb.id));
  const migratedShots: Array<{ shotId: string; from: string; to: string; reason?: string }> = [];

  const nextShots = script.shots.map((shot) => {
    // Preserve explicit project custom backgrounds (rendered in 3D via buildThreeScene customBackground)
    if (customBgIds.has(shot.backgroundId)) {
      return shot;
    }

    const res = migrateLegacySceneId(shot.backgroundId, registry);
    if (!res.migrated) {
      return shot;
    }

    migratedShots.push({
      shotId: shot.id,
      from: shot.backgroundId,
      to: res.resolvedId,
      reason: res.reason,
    });

    return {
      ...shot,
      backgroundId: res.resolvedId,
    };
  });

  const needsQualityUpgrade = script.style?.sceneQuality === 'standard';
  const nextStyle = script.style
    ? {
        ...script.style,
        sceneQuality: 'enhanced' as const,
      }
    : undefined;

  return {
    script: {
      ...script,
      shots: nextShots,
      ...(nextStyle ? { style: nextStyle } : {}),
    },
    migratedShots,
    upgradedSceneQuality: needsQualityUpgrade,
  };
}
