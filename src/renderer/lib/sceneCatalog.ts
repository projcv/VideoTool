import type { SceneGenre } from '../../scene3d/core/SceneDefinition';
import { defaultSceneRegistry } from '../../scene3d/core/SceneRegistry';
import { BACKGROUND_MANIFEST, type BackgroundAssetMeta } from '../../shared/assets';
import type { TimeOfDay } from '../../shared/schemas';

export interface Builtin3DSceneCatalogItem {
  id: string;
  label: string;
  enName: string;
  isIndoor: boolean;
  genres: SceneGenre[];
  tags: string[];
  defaultTimeOfDay: TimeOfDay;
  palette: BackgroundAssetMeta['palette'];
  legacyMeta?: BackgroundAssetMeta;
}

const GENRE_DEFAULT_PALETTES: Record<SceneGenre, BackgroundAssetMeta['palette']> = {
  residential: { skyTop: '#FDE68A', skyBottom: '#FEF3C7', wall: '#F5EFE6', floor: '#C8A98E', accent: '#D97706' },
  school: { skyTop: '#93C5FD', skyBottom: '#DBEAFE', wall: '#F1F5F9', floor: '#CBD5E1', accent: '#2563EB' },
  office_business: { skyTop: '#BFDBFE', skyBottom: '#E0F2FE', wall: '#E2E8F0', floor: '#64748B', accent: '#0EA5E9' },
  urban_street: { skyTop: '#60A5FA', skyBottom: '#BAE6FD', wall: '#CBD5E1', floor: '#475569', accent: '#F59E0B' },
  nature_rural: { skyTop: '#38BDF8', skyBottom: '#BAE6FD', wall: '#86EFAC', floor: '#65A30D', accent: '#16A34A' },
  food_leisure: { skyTop: '#FDBA74', skyBottom: '#FEF3C7', wall: '#FDE68A', floor: '#92400E', accent: '#EA580C' },
  medical_public: { skyTop: '#E0F2FE', skyBottom: '#F8FAFC', wall: '#F1F5F9', floor: '#CBD5E1', accent: '#0D9488' },
  historical: { skyTop: '#F59E0B', skyBottom: '#FDE68A', wall: '#991B1B', floor: '#78350F', accent: '#FACC15' },
  science_education: { skyTop: '#0F172A', skyBottom: '#1E293B', wall: '#1E293B', floor: '#0F172A', accent: '#38BDF8' },
  scifi_fantasy: { skyTop: '#090D1F', skyBottom: '#1E1B4B', wall: '#1E293B', floor: '#0F172A', accent: '#A855F7' },
};

let cachedCatalog: Builtin3DSceneCatalogItem[] | null = null;

/**
 * Returns all 40 registered 3D scenes from SceneRegistry enriched with UI labels and swatch palettes.
 */
export function getAllBuiltin3DScenes(): readonly Builtin3DSceneCatalogItem[] {
  if (cachedCatalog) return cachedCatalog;

  const manifestById = new Map(BACKGROUND_MANIFEST.map((m) => [m.id, m]));
  cachedCatalog = defaultSceneRegistry.list().map((scene) => {
    const legacy = manifestById.get(scene.id);
    const primaryGenre = scene.genres[0] ?? 'residential';
    const defaultTimeOfDay: TimeOfDay =
      scene.lighting === 'night' || scene.lighting === 'neon' || scene.lighting === 'candlelight'
        ? 'night'
        : scene.lighting === 'dusk'
          ? 'sunset'
          : 'day';

    return {
      id: scene.id,
      label: scene.name.vi,
      enName: scene.name.en,
      isIndoor: scene.isIndoor,
      genres: [...scene.genres],
      tags: Array.from(new Set([...scene.tags, ...(legacy?.tags ?? []), scene.id])),
      defaultTimeOfDay,
      palette: legacy?.palette ?? GENRE_DEFAULT_PALETTES[primaryGenre],
      legacyMeta: legacy,
    };
  });

  return cachedCatalog;
}

export function getBuiltin3DSceneById(id: string): Builtin3DSceneCatalogItem | undefined {
  return getAllBuiltin3DScenes().find((s) => s.id === id);
}
