import { BACKGROUND_MANIFEST } from '../../shared/assets';
import { EXPANDED_3D_SCENES } from '../scenes/expandedScenes';
import {
  SceneDefinitionSchema,
  type CameraRigSpec,
  type LightingPresetId,
  type SceneAnchor,
  type SceneDefinition,
  type SceneGenre,
  type WalkableSpec,
} from './SceneDefinition';

interface BuiltinSceneMeta {
  enName: string;
  genres: SceneGenre[];
  isIndoor: boolean;
  lighting: LightingPresetId;
  bounds: { w: number; d: number; h: number };
  extraAnchors?: SceneAnchor[];
  walkable?: WalkableSpec;
}

const DEFAULT_CAMERA_RIGS: CameraRigSpec[] = [
  { id: 'cam_wide', preset: 'wide' },
  { id: 'cam_medium', preset: 'medium' },
  { id: 'cam_closeup', preset: 'closeup' },
  { id: 'cam_two_shot', preset: 'two_shot' },
  { id: 'cam_over_shoulder', preset: 'over_shoulder' },
];

function makeStandardAnchors(isIndoor: boolean): SceneAnchor[] {
  return [
    { id: 'spawn_center', kind: 'stand', position: [0, 0, 0.3], facingRad: 0, tags: ['primary', 'talk'] },
    { id: 'spawn_left', kind: 'stand', position: [-1.1, 0, 0.35], facingRad: 0.25, tags: ['secondary', 'talk'] },
    { id: 'spawn_right', kind: 'stand', position: [1.1, 0, 0.35], facingRad: -0.25, tags: ['secondary', 'talk'] },
    {
      id: 'door_entry',
      kind: 'enter',
      position: [isIndoor ? -2.6 : -3.4, 0, isIndoor ? -1.4 : 0.0],
      facingRad: Math.PI * 0.45,
      tags: ['entry'],
    },
    {
      id: 'door_exit',
      kind: 'exit',
      position: [isIndoor ? 2.6 : 3.4, 0, isIndoor ? -1.4 : 0.0],
      facingRad: -Math.PI * 0.45,
      tags: ['exit'],
    },
  ];
}

function makeStandardWalkable(w: number, d: number): WalkableSpec {
  const halfW = Math.max(1.5, w * 0.42);
  const halfD = Math.max(1.2, d * 0.38);
  return {
    minX: -halfW,
    maxX: halfW,
    minZ: -halfD,
    maxZ: halfD,
    cellSizeM: 0.2,
    obstacles: [],
  };
}

const BUILTIN_SCENE_METADATA: Record<string, BuiltinSceneMeta> = {
  'living-room': {
    enName: 'Apartment Living Room',
    genres: ['residential'],
    isIndoor: true,
    lighting: 'indoor_warm',
    bounds: { w: 7.4, d: 6.4, h: 3.1 },
    extraAnchors: [
      { id: 'rug_center', kind: 'stand', position: [0, 0, 0.65], facingRad: 0, tags: ['center', 'talk'] },
      { id: 'sofa_left', kind: 'sit', position: [-0.45, 0, -0.75], facingRad: 0, surfaceHeightM: 0.44, tags: ['sofa'] },
      { id: 'sofa_right', kind: 'sit', position: [0.45, 0, -0.75], facingRad: 0, surfaceHeightM: 0.44, tags: ['sofa'] },
      { id: 'coffee_table_top', kind: 'place_on', position: [0, 0.45, 0.15], facingRad: 0, surfaceHeightM: 0.45, tags: ['table'] },
    ],
    walkable: {
      minX: -3.0,
      maxX: 3.0,
      minZ: -2.2,
      maxZ: 2.2,
      cellSizeM: 0.2,
      obstacles: [
        { id: 'living_sofa', minX: -1.1, maxX: 1.1, minZ: -1.35, maxZ: -0.45 },
        { id: 'living_coffee_table', minX: -0.62, maxX: 0.62, minZ: -0.2, maxZ: 0.48 },
        { id: 'living_low_cabinet', minX: -2.85, maxX: -1.4, minZ: -2.45, maxZ: -1.9 },
      ],
    },
  },
  office: {
    enName: 'Modern Office',
    genres: ['office_business'],
    isIndoor: true,
    lighting: 'day',
    bounds: { w: 8.0, d: 6.5, h: 3.2 },
    extraAnchors: [
      { id: 'desk_seat', kind: 'use', position: [0, 0, -0.6], facingRad: 0, surfaceHeightM: 0.46, tags: ['desk', 'work'] },
    ],
  },
  street: {
    enName: 'Saigon City Street',
    genres: ['urban_street'],
    isIndoor: false,
    lighting: 'day',
    bounds: { w: 14.0, d: 12.0, h: 8.0 },
  },
  bank: {
    enName: 'Bank Transaction Hall',
    genres: ['medical_public', 'office_business'],
    isIndoor: true,
    lighting: 'day',
    bounds: { w: 8.5, d: 7.0, h: 3.5 },
  },
  apartment: {
    enName: 'High-Rise Apartment Complex',
    genres: ['urban_street', 'residential'],
    isIndoor: false,
    lighting: 'day',
    bounds: { w: 14.0, d: 12.0, h: 12.0 },
  },
  cafe: {
    enName: 'Corner Coffee Shop',
    genres: ['food_leisure'],
    isIndoor: true,
    lighting: 'indoor_warm',
    bounds: { w: 7.6, d: 6.8, h: 3.2 },
    extraAnchors: [
      { id: 'table_left', kind: 'sit', position: [-1.1, 0, -0.35], facingRad: Math.PI * 0.4, surfaceHeightM: 0.45, tags: ['cafe_seat'] },
      { id: 'table_right', kind: 'sit', position: [1.1, 0, -0.35], facingRad: -Math.PI * 0.4, surfaceHeightM: 0.45, tags: ['cafe_seat'] },
    ],
  },
  bedroom: {
    enName: 'Evening Bedroom',
    genres: ['residential'],
    isIndoor: true,
    lighting: 'night',
    bounds: { w: 6.4, d: 5.8, h: 2.9 },
  },
  market: {
    enName: 'Local Wet Market',
    genres: ['urban_street', 'food_leisure'],
    isIndoor: false,
    lighting: 'day',
    bounds: { w: 12.0, d: 10.0, h: 5.5 },
  },
  'studio-board': {
    enName: 'Explainer Studio Stage',
    genres: ['science_education'],
    isIndoor: true,
    lighting: 'studio',
    bounds: { w: 8.0, d: 6.0, h: 3.4 },
  },
  'nha-cap-4': {
    enName: 'Vietnamese Red-Tile Country House',
    genres: ['residential', 'nature_rural'],
    isIndoor: false,
    lighting: 'day',
    bounds: { w: 12.0, d: 10.0, h: 6.5 },
  },
  'cho-que': {
    enName: 'Morning Rural Market',
    genres: ['nature_rural', 'historical'],
    isIndoor: false,
    lighting: 'day',
    bounds: { w: 12.0, d: 10.0, h: 6.0 },
  },
  'tra-da-via-he': {
    enName: 'Sidewalk Iced-Tea Stall',
    genres: ['food_leisure', 'urban_street'],
    isIndoor: false,
    lighting: 'day',
    bounds: { w: 10.0, d: 8.0, h: 5.0 },
  },
  'cong-truong': {
    enName: 'Vietnamese School Gate',
    genres: ['school'],
    isIndoor: false,
    lighting: 'day',
    bounds: { w: 13.0, d: 10.0, h: 7.0 },
  },
  'canh-dong-lua': {
    enName: 'Golden Rice Field',
    genres: ['nature_rural'],
    isIndoor: false,
    lighting: 'day',
    bounds: { w: 20.0, d: 18.0, h: 10.0 },
  },
  'pho-co': {
    enName: 'Ancient Moss-Roof Old Quarter',
    genres: ['historical', 'urban_street'],
    isIndoor: false,
    lighting: 'dusk',
    bounds: { w: 12.0, d: 10.0, h: 7.5 },
  },
  'phong-tro': {
    enName: 'Student & Worker Rental Room',
    genres: ['residential'],
    isIndoor: true,
    lighting: 'indoor_warm',
    bounds: { w: 5.6, d: 5.2, h: 2.8 },
  },
  'palace-hall': {
    enName: 'Imperial Red-Carpet Palace Hall',
    genres: ['historical'],
    isIndoor: true,
    lighting: 'candlelight',
    bounds: { w: 11.0, d: 12.0, h: 5.2 },
  },
  'inventor-workshop': {
    enName: 'Historical Inventor Workshop',
    genres: ['historical', 'science_education'],
    isIndoor: true,
    lighting: 'candlelight',
    bounds: { w: 8.0, d: 6.8, h: 3.4 },
  },
  'lake-shore': {
    enName: 'Peaceful Lakeside Shore',
    genres: ['nature_rural'],
    isIndoor: false,
    lighting: 'day',
    bounds: { w: 18.0, d: 16.0, h: 10.0 },
  },
  'beach-coast': {
    enName: 'Tropical Beach Coastline',
    genres: ['nature_rural', 'food_leisure'],
    isIndoor: false,
    lighting: 'day',
    bounds: { w: 20.0, d: 18.0, h: 10.0 },
  },
  'forest-camp': {
    enName: 'Pine Forest Campsite',
    genres: ['nature_rural'],
    isIndoor: false,
    lighting: 'dusk',
    bounds: { w: 18.0, d: 16.0, h: 11.0 },
  },
  classroom: {
    enName: 'Modern Classroom',
    genres: ['school', 'science_education'],
    isIndoor: true,
    lighting: 'day',
    bounds: { w: 8.6, d: 7.4, h: 3.3 },
  },
  'hospital-clinic': {
    enName: 'Medical Clinic & Hospital Room',
    genres: ['medical_public'],
    isIndoor: true,
    lighting: 'day',
    bounds: { w: 7.6, d: 6.4, h: 3.1 },
  },
  'science-lab': {
    enName: 'High-Tech Science Laboratory',
    genres: ['science_education', 'scifi_fantasy'],
    isIndoor: true,
    lighting: 'studio',
    bounds: { w: 8.4, d: 7.0, h: 3.4 },
  },
  'space-station': {
    enName: 'Orbital Space Station Deck',
    genres: ['scifi_fantasy', 'science_education'],
    isIndoor: true,
    lighting: 'neon',
    bounds: { w: 9.0, d: 8.0, h: 3.6 },
  },
  'ancient-library': {
    enName: 'Classical Knowledge Library',
    genres: ['historical', 'school'],
    isIndoor: true,
    lighting: 'candlelight',
    bounds: { w: 9.2, d: 8.0, h: 4.2 },
  },
};

export class SceneRegistry {
  private readonly scenes = new Map<string, SceneDefinition>();
  private readonly legacyAliasToId = new Map<string, string>();

  constructor() {
    this.seedBuiltins();
  }

  private seedBuiltins(): void {
    for (const bg of BACKGROUND_MANIFEST) {
      const meta = BUILTIN_SCENE_METADATA[bg.id] ?? {
        enName: bg.id,
        genres: ['residential'] as SceneGenre[],
        isIndoor: true,
        lighting: 'day' as LightingPresetId,
        bounds: { w: 8.0, d: 6.5, h: 3.2 },
      };

      const anchors = [...makeStandardAnchors(meta.isIndoor), ...(meta.extraAnchors ?? [])];
      const walkable = meta.walkable ?? makeStandardWalkable(meta.bounds.w, meta.bounds.d);

      const def = SceneDefinitionSchema.parse({
        id: bg.id,
        name: { vi: bg.label, en: meta.enName },
        genres: meta.genres,
        tags: [...bg.tags, meta.isIndoor ? 'indoor' : 'outdoor'],
        mode: bg.id === 'studio-board' ? '2.5d_layered' : 'full3d',
        isIndoor: meta.isIndoor,
        units: 'meter',
        bounds: meta.bounds,
        props: [],
        anchors,
        walkable,
        lighting: meta.lighting,
        cameraRigs: DEFAULT_CAMERA_RIGS,
        variants: [
          { timeOfDay: 'day', mood: 'warm' },
          { timeOfDay: 'sunset', mood: 'dramatic' },
          { timeOfDay: 'night', mood: 'calm' },
        ],
        budget: {
          maxTriangles: meta.isIndoor ? 45000 : 65000,
          maxDrawCalls: meta.isIndoor ? 140 : 420,
          maxTextureMB: 32,
        },
      });

      this.register(def);
    }

    for (const expanded of EXPANDED_3D_SCENES) {
      this.register(expanded);
    }
  }

  register(definition: SceneDefinition): void {
    const validated = SceneDefinitionSchema.parse(definition);
    this.scenes.set(validated.id, validated);
    if (validated.legacyId) {
      this.legacyAliasToId.set(validated.legacyId, validated.id);
    }
  }

  has(id: string): boolean {
    return this.scenes.has(id) || this.legacyAliasToId.has(id);
  }

  get(id: string): SceneDefinition | undefined {
    const direct = this.scenes.get(id);
    if (direct) return direct;
    const mapped = this.legacyAliasToId.get(id);
    return mapped ? this.scenes.get(mapped) : undefined;
  }

  list(): SceneDefinition[] {
    return Array.from(this.scenes.values());
  }

  listIds(): string[] {
    return Array.from(this.scenes.keys());
  }

  findByGenre(genre: SceneGenre): SceneDefinition[] {
    return this.list().filter((scene) => scene.genres.includes(genre));
  }

  findByTag(tag: string): SceneDefinition[] {
    const needle = tag.trim().toLowerCase();
    return this.list().filter(
      (scene) =>
        scene.tags.some((t) => t.toLowerCase().includes(needle)) ||
        scene.name.vi.toLowerCase().includes(needle) ||
        scene.name.en.toLowerCase().includes(needle),
    );
  }

  getGenresCoverage(): Record<SceneGenre, number> {
    const counts: Record<SceneGenre, number> = {
      residential: 0,
      school: 0,
      office_business: 0,
      urban_street: 0,
      nature_rural: 0,
      food_leisure: 0,
      medical_public: 0,
      historical: 0,
      science_education: 0,
      scifi_fantasy: 0,
    };
    for (const scene of this.scenes.values()) {
      for (const genre of scene.genres) {
        counts[genre] += 1;
      }
    }
    return counts;
  }
}

export const defaultSceneRegistry = new SceneRegistry();
