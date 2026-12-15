import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import {
  getProceduralPbrMaps,
  harmonizeThreeColor,
  type LookProfile,
} from '../../render/look';

export type PropAffordance =
  | 'sit'
  | 'place_on'
  | 'hold'
  | 'open'
  | 'use'
  | 'lean'
  | 'look_at'
  | 'board';

export interface PropSidecarAnchor {
  pos: [number, number, number];
  facing?: [number, number, number];
  seatHeight?: number;
}

export interface PropSidecarSpec {
  id: string;
  pack: string;
  model: string;
  relativePath: string;
  license: {
    pack: string;
    type: 'CC0' | 'CC-BY-4.0' | 'MIT';
    url: string;
  };
  scale: number;
  pivot: 'bottom-center';
  category: 'urban' | 'furniture' | 'nature' | 'vehicle' | 'handheld';
  tags: string[];
  boundsM: { w: number; h: number; d: number };
  anchors: Record<string, PropSidecarAnchor>;
  blocker: { type: 'box'; size: [number, number, number] } | null;
  affordances: PropAffordance[];
  grip: { pos: [number, number, number]; rot: [number, number, number] } | null;
}

/**
 * Curated manifest of CC0 starter glTF 2.0 (.glb) assets bundled in `assets/models/`
 * with normalized meter dimensions, bottom-center pivots, and Appendix A sidecar metadata.
 */
export const STARTER_CC0_PROP_SIDECARS: readonly PropSidecarSpec[] = [
  // --- City & Roads Pack ---
  {
    id: 'bus_shelter',
    pack: 'city-roads',
    model: 'bus_shelter.glb',
    relativePath: 'assets/models/city-roads/bus_shelter.glb',
    license: { pack: 'Kenney City Kit (Roads) Compatible Starter', type: 'CC0', url: 'https://kenney.nl/assets/city-kit-roads' },
    scale: 1.0,
    pivot: 'bottom-center',
    category: 'urban',
    tags: ['bus_stop', 'shelter', 'urban', 'street'],
    boundsM: { w: 3.4, h: 2.55, d: 1.55 },
    anchors: {
      stand_shelter: { pos: [0, 0, 0.35], facing: [0, 0, 1] },
      read_timetable: { pos: [1.35, 0, 0.45], facing: [0, 0, -1] },
    },
    blocker: { type: 'box', size: [3.4, 2.55, 0.5] },
    affordances: ['lean', 'look_at', 'use'],
    grip: null,
  },
  {
    id: 'bus_stop_sign',
    pack: 'city-roads',
    model: 'bus_stop_sign.glb',
    relativePath: 'assets/models/city-roads/bus_stop_sign.glb',
    license: { pack: 'Kenney City Kit (Roads) Compatible Starter', type: 'CC0', url: 'https://kenney.nl/assets/city-kit-roads' },
    scale: 1.0,
    pivot: 'bottom-center',
    category: 'urban',
    tags: ['bus_stop', 'sign', 'pole', 'street'],
    boundsM: { w: 0.55, h: 2.65, d: 0.16 },
    anchors: {
      lean_pole: { pos: [0.35, 0, 0.12], facing: [-1, 0, 0] },
      read_sign: { pos: [0, 0, 0.65], facing: [0, 0, -1] },
    },
    blocker: { type: 'box', size: [0.22, 2.65, 0.22] },
    affordances: ['lean', 'look_at'],
    grip: null,
  },
  {
    id: 'city_bus',
    pack: 'city-roads',
    model: 'city_bus.glb',
    relativePath: 'assets/models/city-roads/city_bus.glb',
    license: { pack: 'Kenney City Kit (Roads) Compatible Starter', type: 'CC0', url: 'https://kenney.nl/assets/city-kit-roads' },
    scale: 1.0,
    pivot: 'bottom-center',
    category: 'vehicle',
    tags: ['bus', 'vehicle', 'transit', 'urban'],
    boundsM: { w: 11.2, h: 3.15, d: 2.5 },
    anchors: {
      board_bus: { pos: [-3.1, 0, 1.55], facing: [0, 0, -1] },
      look_at_bus: { pos: [0, 1.5, 0] },
    },
    blocker: { type: 'box', size: [11.2, 3.15, 2.5] },
    affordances: ['open', 'board', 'look_at'],
    grip: null,
  },
  {
    id: 'street_lamp_glb',
    pack: 'city-roads',
    model: 'street_lamp.glb',
    relativePath: 'assets/models/city-roads/street_lamp.glb',
    license: { pack: 'Kenney City Kit (Roads) Compatible Starter', type: 'CC0', url: 'https://kenney.nl/assets/city-kit-roads' },
    scale: 1.0,
    pivot: 'bottom-center',
    category: 'urban',
    tags: ['lamp', 'light', 'street', 'urban'],
    boundsM: { w: 0.72, h: 4.1, d: 0.35 },
    anchors: {
      lean_lamp: { pos: [0.32, 0, 0.1], facing: [1, 0, 0] },
    },
    blocker: { type: 'box', size: [0.28, 4.1, 0.28] },
    affordances: ['lean', 'use'],
    grip: null,
  },
  {
    id: 'bench_urban',
    pack: 'city-roads',
    model: 'bench_urban.glb',
    relativePath: 'assets/models/city-roads/bench_urban.glb',
    license: { pack: 'Kenney City Kit (Roads) Compatible Starter', type: 'CC0', url: 'https://kenney.nl/assets/city-kit-roads' },
    scale: 1.0,
    pivot: 'bottom-center',
    category: 'urban',
    tags: ['bench', 'seat', 'park', 'bus_stop'],
    boundsM: { w: 1.8, h: 0.85, d: 0.62 },
    anchors: {
      sit_bench_L: { pos: [-0.46, 0.44, 0.08], facing: [0, 0, 1], seatHeight: 0.44 },
      sit_bench_R: { pos: [0.46, 0.44, 0.08], facing: [0, 0, 1], seatHeight: 0.44 },
    },
    blocker: { type: 'box', size: [1.8, 0.85, 0.62] },
    affordances: ['sit', 'lean'],
    grip: null,
  },
  {
    id: 'trash_bin',
    pack: 'city-roads',
    model: 'trash_bin.glb',
    relativePath: 'assets/models/city-roads/trash_bin.glb',
    license: { pack: 'Kenney City Kit (Roads) Compatible Starter', type: 'CC0', url: 'https://kenney.nl/assets/city-kit-roads' },
    scale: 1.0,
    pivot: 'bottom-center',
    category: 'urban',
    tags: ['bin', 'street', 'urban'],
    boundsM: { w: 0.44, h: 0.92, d: 0.44 },
    anchors: {
      use_bin: { pos: [0, 0, 0.52], facing: [0, 0, -1] },
    },
    blocker: { type: 'box', size: [0.44, 0.92, 0.44] },
    affordances: ['use'],
    grip: null,
  },

  // --- Furniture Pack ---
  {
    id: 'sofa_3seat_glb',
    pack: 'furniture',
    model: 'sofa_3seat.glb',
    relativePath: 'assets/models/furniture/sofa_3seat.glb',
    license: { pack: 'Kenney Furniture Kit Compatible Starter', type: 'CC0', url: 'https://kenney.nl/assets/furniture-kit' },
    scale: 1.0,
    pivot: 'bottom-center',
    category: 'furniture',
    tags: ['sofa', 'living_room', 'seating', 'indoor'],
    boundsM: { w: 2.26, h: 0.85, d: 0.92 },
    anchors: {
      sit_sofa_L: { pos: [-0.55, 0.45, 0.08], facing: [0, 0, 1], seatHeight: 0.45 },
      sit_sofa_R: { pos: [0.55, 0.45, 0.08], facing: [0, 0, 1], seatHeight: 0.45 },
      lean_armrest: { pos: [-1.18, 0, 0.1], facing: [1, 0, 0] },
    },
    blocker: { type: 'box', size: [2.26, 0.85, 0.92] },
    affordances: ['sit', 'lean'],
    grip: null,
  },
  {
    id: 'coffee_table_glb',
    pack: 'furniture',
    model: 'coffee_table.glb',
    relativePath: 'assets/models/furniture/coffee_table.glb',
    license: { pack: 'Kenney Furniture Kit Compatible Starter', type: 'CC0', url: 'https://kenney.nl/assets/furniture-kit' },
    scale: 1.0,
    pivot: 'bottom-center',
    category: 'furniture',
    tags: ['table', 'living_room', 'indoor'],
    boundsM: { w: 1.24, h: 0.45, d: 0.66 },
    anchors: {
      place_on: { pos: [0, 0.45, 0] },
      stand_front: { pos: [0, 0, 0.72], facing: [0, 0, -1] },
    },
    blocker: { type: 'box', size: [1.24, 0.45, 0.66] },
    affordances: ['place_on', 'use'],
    grip: null,
  },
  {
    id: 'tea_cup',
    pack: 'furniture',
    model: 'tea_cup.glb',
    relativePath: 'assets/models/furniture/tea_cup.glb',
    license: { pack: 'Kenney Furniture Kit Compatible Starter', type: 'CC0', url: 'https://kenney.nl/assets/furniture-kit' },
    scale: 1.0,
    pivot: 'bottom-center',
    category: 'handheld',
    tags: ['cup', 'drink', 'kitchen', 'living_room'],
    boundsM: { w: 0.09, h: 0.1, d: 0.09 },
    anchors: {
      use_cup: { pos: [0, 0, 0.45], facing: [0, 0, -1] },
    },
    blocker: null,
    affordances: ['hold', 'use'],
    grip: { pos: [0.045, 0.055, 0], rot: [0, 0, 0] },
  },
  {
    id: 'reading_desk_glb',
    pack: 'furniture',
    model: 'reading_desk.glb',
    relativePath: 'assets/models/furniture/reading_desk.glb',
    license: { pack: 'Kenney Furniture Kit Compatible Starter', type: 'CC0', url: 'https://kenney.nl/assets/furniture-kit' },
    scale: 1.0,
    pivot: 'bottom-center',
    category: 'furniture',
    tags: ['desk', 'library', 'office', 'indoor'],
    boundsM: { w: 1.48, h: 0.76, d: 0.76 },
    anchors: {
      use_desk: { pos: [0, 0, 0.68], facing: [0, 0, -1] },
      place_on: { pos: [0, 0.76, 0] },
    },
    blocker: { type: 'box', size: [1.48, 0.76, 0.76] },
    affordances: ['place_on', 'use', 'lean'],
    grip: null,
  },
  {
    id: 'bookshelf_tall_glb',
    pack: 'furniture',
    model: 'bookshelf_tall.glb',
    relativePath: 'assets/models/furniture/bookshelf_tall.glb',
    license: { pack: 'Kenney Furniture Kit Compatible Starter', type: 'CC0', url: 'https://kenney.nl/assets/furniture-kit' },
    scale: 1.0,
    pivot: 'bottom-center',
    category: 'furniture',
    tags: ['bookshelf', 'library', 'indoor'],
    boundsM: { w: 1.24, h: 2.15, d: 0.42 },
    anchors: {
      browse: { pos: [0, 0, 0.62], facing: [0, 0, -1] },
    },
    blocker: { type: 'box', size: [1.24, 2.15, 0.42] },
    affordances: ['use', 'look_at'],
    grip: null,
  },
  {
    id: 'chair_wood_glb',
    pack: 'furniture',
    model: 'chair_wood.glb',
    relativePath: 'assets/models/furniture/chair_wood.glb',
    license: { pack: 'Kenney Furniture Kit Compatible Starter', type: 'CC0', url: 'https://kenney.nl/assets/furniture-kit' },
    scale: 1.0,
    pivot: 'bottom-center',
    category: 'furniture',
    tags: ['chair', 'seating', 'indoor'],
    boundsM: { w: 0.48, h: 0.88, d: 0.48 },
    anchors: {
      sit: { pos: [0, 0.45, 0.05], facing: [0, 0, 1], seatHeight: 0.45 },
      stand: { pos: [0, 0, 0.68], facing: [0, 0, -1] },
    },
    blocker: { type: 'box', size: [0.48, 0.88, 0.48] },
    affordances: ['sit', 'lean'],
    grip: null,
  },

  // --- Nature Pack ---
  {
    id: 'oak_tree',
    pack: 'nature',
    model: 'oak_tree.glb',
    relativePath: 'assets/models/nature/oak_tree.glb',
    license: { pack: 'Kenney Nature Kit / Quaternius Compatible Starter', type: 'CC0', url: 'https://kenney.nl/assets/nature-kit' },
    scale: 1.0,
    pivot: 'bottom-center',
    category: 'nature',
    tags: ['tree', 'nature', 'lake', 'park'],
    boundsM: { w: 2.8, h: 4.8, d: 2.8 },
    anchors: {
      lean_trunk: { pos: [0.42, 0, 0.12], facing: [1, 0, 0] },
    },
    blocker: { type: 'box', size: [0.7, 4.8, 0.7] },
    affordances: ['lean', 'look_at'],
    grip: null,
  },
  {
    id: 'pine_tree',
    pack: 'nature',
    model: 'pine_tree.glb',
    relativePath: 'assets/models/nature/pine_tree.glb',
    license: { pack: 'Kenney Nature Kit / Quaternius Compatible Starter', type: 'CC0', url: 'https://kenney.nl/assets/nature-kit' },
    scale: 1.0,
    pivot: 'bottom-center',
    category: 'nature',
    tags: ['tree', 'pine', 'forest', 'nature'],
    boundsM: { w: 2.3, h: 5.4, d: 2.3 },
    anchors: {
      lean_trunk: { pos: [0.4, 0, 0.1], facing: [1, 0, 0] },
    },
    blocker: { type: 'box', size: [0.65, 5.4, 0.65] },
    affordances: ['lean', 'look_at'],
    grip: null,
  },
  {
    id: 'mossy_rock',
    pack: 'nature',
    model: 'mossy_rock.glb',
    relativePath: 'assets/models/nature/mossy_rock.glb',
    license: { pack: 'Kenney Nature Kit / Quaternius Compatible Starter', type: 'CC0', url: 'https://kenney.nl/assets/nature-kit' },
    scale: 1.0,
    pivot: 'bottom-center',
    category: 'nature',
    tags: ['rock', 'stone', 'lake', 'nature'],
    boundsM: { w: 0.75, h: 0.45, d: 0.62 },
    anchors: {
      sit_rock: { pos: [0, 0.42, 0.05], facing: [0, 0, 1], seatHeight: 0.42 },
    },
    blocker: { type: 'box', size: [0.75, 0.45, 0.62] },
    affordances: ['sit', 'look_at'],
    grip: null,
  },
  {
    id: 'wooden_pier',
    pack: 'nature',
    model: 'wooden_pier.glb',
    relativePath: 'assets/models/nature/wooden_pier.glb',
    license: { pack: 'Kenney Nature Kit / Quaternius Compatible Starter', type: 'CC0', url: 'https://kenney.nl/assets/nature-kit' },
    scale: 1.0,
    pivot: 'bottom-center',
    category: 'nature',
    tags: ['pier', 'dock', 'lake', 'water'],
    boundsM: { w: 2.0, h: 1.15, d: 4.2 },
    anchors: {
      stand_pier: { pos: [0, 0.38, -1.2], facing: [0, 0, -1] },
      look_at_lake: { pos: [0, 0.38, -2.0], facing: [0, 0, -1] },
    },
    blocker: null,
    affordances: ['use', 'look_at'],
    grip: null,
  },
  {
    id: 'rowboat',
    pack: 'nature',
    model: 'rowboat.glb',
    relativePath: 'assets/models/nature/rowboat.glb',
    license: { pack: 'Kenney Nature Kit / Quaternius Compatible Starter', type: 'CC0', url: 'https://kenney.nl/assets/nature-kit' },
    scale: 1.0,
    pivot: 'bottom-center',
    category: 'vehicle',
    tags: ['boat', 'lake', 'river', 'nature'],
    boundsM: { w: 1.35, h: 0.56, d: 3.1 },
    anchors: {
      sit_boat: { pos: [0, 0.34, 0], facing: [0, 0, -1], seatHeight: 0.34 },
    },
    blocker: { type: 'box', size: [1.35, 0.56, 3.1] },
    affordances: ['sit', 'board', 'look_at'],
    grip: null,
  },
];

const SIDECAR_BY_ID = new Map<string, PropSidecarSpec>(
  STARTER_CC0_PROP_SIDECARS.map((s) => [s.id, s]),
);

const sharedGltfLoader = new GLTFLoader();

export function listPropSidecars(): readonly PropSidecarSpec[] {
  return STARTER_CC0_PROP_SIDECARS;
}

export function getPropSidecar(id: string): PropSidecarSpec | undefined {
  return SIDECAR_BY_ID.get(id);
}

export function searchPropSidecars(query: {
  category?: PropSidecarSpec['category'];
  tag?: string;
  affordance?: PropAffordance;
  text?: string;
}): PropSidecarSpec[] {
  const q = query.text?.trim().toLowerCase();
  return STARTER_CC0_PROP_SIDECARS.filter((item) => {
    if (query.category && item.category !== query.category) return false;
    if (query.tag && !item.tags.includes(query.tag)) return false;
    if (query.affordance && !item.affordances.includes(query.affordance)) return false;
    if (q) {
      const hay = `${item.id} ${item.pack} ${item.category} ${item.tags.join(' ')}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });
}

/**
 * Harmonizes any imported Kenney/CC0 GLB model so flat pack colors match our unified
 * stylized-realism PBR LookProfile (roughness variation, subtle bump, shadow flags, harmonized saturation).
 */
export function harmonizeImportedModelMaterials(
  root: THREE.Object3D,
  lookProfile: LookProfile,
  seed = 1024,
): void {
  const visited = new Set<string>();
  root.traverse((obj) => {
    if (!(obj instanceof THREE.Mesh)) return;
    obj.castShadow = true;
    obj.receiveShadow = true;

    const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
    const upgraded = mats.map((m) => {
      if (!m) return m;
      if (visited.has(m.uuid)) return m;
      visited.add(m.uuid);

      if (m instanceof THREE.MeshStandardMaterial || m instanceof THREE.MeshPhysicalMaterial) {
        if ((m.emissiveIntensity ?? 0) < 0.5) {
          harmonizeThreeColor(m.color, lookProfile.palette.maxSaturation);
        }
        if (Math.abs(m.roughness - 0.5) < 0.04 && m.metalness < 0.2) {
          m.roughness = 0.72;
        }
        if (!m.map && !m.roughnessMap && !m.bumpMap && !m.transparent) {
          const family = m.metalness > 0.45 ? 'metal' : m.roughness > 0.8 ? 'fabric' : 'plaster_warm';
          const maps = getProceduralPbrMaps(family, m.color.getHex(), seed, 1, 1);
          m.map = maps.map;
          m.roughnessMap = maps.roughnessMap;
          m.bumpMap = maps.bumpMap;
          m.bumpScale = 0.014;
          m.color.setHex(0xffffff);
        }
        m.needsUpdate = true;
        return m;
      }

      if (m instanceof THREE.MeshBasicMaterial || m instanceof THREE.MeshLambertMaterial) {
        const std = new THREE.MeshStandardMaterial({
          color: m.color.clone(),
          roughness: 0.76,
          metalness: 0.04,
        });
        harmonizeThreeColor(std.color, lookProfile.palette.maxSaturation);
        return std;
      }
      return m;
    });

    obj.material = Array.isArray(obj.material) ? upgraded : upgraded[0]!;
  });
}

/**
 * Loads a local CC0 GLB model via Three.js GLTFLoader (relative to app root, zero external network)
 * and harmonizes its materials to the active LookProfile.
 */
export async function loadNormalizedGlbProp(
  propId: string,
  lookProfile: LookProfile,
  baseUrl = '/',
): Promise<{ group: THREE.Group; sidecar: PropSidecarSpec } | null> {
  const sidecar = getPropSidecar(propId);
  if (!sidecar) return null;
  const url = `${baseUrl.replace(/\/$/, '')}/${sidecar.relativePath}`;
  try {
    const gltf = await sharedGltfLoader.loadAsync(url);
    const group = new THREE.Group();
    group.name = `glb_${sidecar.id}`;
    const scene = gltf.scene;
    scene.scale.setScalar(sidecar.scale);
    // Re-verify bottom-center pivot
    const box = new THREE.Box3().setFromObject(scene);
    const center = new THREE.Vector3();
    box.getCenter(center);
    scene.position.set(-center.x, -box.min.y, -center.z);
    harmonizeImportedModelMaterials(scene, lookProfile);
    group.add(scene);
    return { group, sidecar };
  } catch {
    return null;
  }
}
