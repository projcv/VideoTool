import { defaultSceneRegistry } from './SceneRegistry';
import type { SceneDefinition } from './SceneDefinition';
import type { Pose } from '../../shared/schemas';

export interface PlacementRect {
  id: string;
  label: string;
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  heightM?: number;
}

export interface PlacementOccluder {
  id: string;
  label: string;
  minX: number;
  maxX: number;
  zM: number;
  heightM: number;
  /** Equivalent stage Y on 1080x1920 portrait canvas used for depth sorting against 2.5D actors */
  stageDepthY: number;
}

export type PlacementAnchorKind =
  | 'stand'
  | 'sit'
  | 'lean'
  | 'use'
  | 'read'
  | 'look_at'
  | 'enter'
  | 'exit'
  | 'board'
  | 'place_on';

export interface PlacementAnchor {
  id: string;
  kind: PlacementAnchorKind;
  position: [number, number, number];
  facingRad: number;
  surfaceHeightM?: number;
  /** Normalized horizontal position on stage (0..1) */
  stageNormX: number;
  /** Normalized vertical foot position on 9:16 portrait stage (0..1) */
  stageNormY: number;
  capacity: number;
  affordanceIds: string[];
}

export type AffordanceAction =
  | 'sit'
  | 'stand'
  | 'lean'
  | 'hold'
  | 'drink'
  | 'read'
  | 'use'
  | 'look_at'
  | 'board'
  | 'place_on'
  | 'give';

export interface PlacementAffordance {
  id: string;
  propId: string;
  propLabel: string;
  action: AffordanceAction;
  anchorId: string;
  gripPosition?: [number, number, number];
  recommendedPose: Pose;
  description: string;
}

export interface ScenePlacementContract {
  sceneId: string;
  isIndoor: boolean;
  scaleModel: {
    referenceHeightM: number;
    eyeHeightM: number;
    minScaleRatio: number;
    maxScaleRatio: number;
    /** Target 9:16 character visual scale multiplier so 1.70m matches 3D doorways/sofas (~42–46% of 1920px height) */
    portraitRigScale: number;
  };
  floor: {
    bounds: { minX: number; maxX: number; minZ: number; maxZ: number };
    /** Closed 2D polygon in world XZ meters */
    polygon: Array<[number, number]>;
    /** Safe foot Y band in 1080x1920 portrait stage pixels (strictly on dry walkable surface, above bottom UI) */
    stageYRange: { minY: number; maxY: number; defaultY: number };
  };
  blockers: PlacementRect[];
  waterZones: PlacementRect[];
  roadZones: PlacementRect[];
  occluders: PlacementOccluder[];
  anchors: PlacementAnchor[];
  affordances: PlacementAffordance[];
  defaultIdlePose: Pose;
  lookTargetAnchorId: string;
}

function rectToPolygon(b: { minX: number; maxX: number; minZ: number; maxZ: number }): Array<[number, number]> {
  return [
    [b.minX, b.minZ],
    [b.maxX, b.minZ],
    [b.maxX, b.maxZ],
    [b.minX, b.maxZ],
  ];
}

export function isPointInRect(x: number, z: number, rect: PlacementRect, margin = 0): boolean {
  return (
    x >= rect.minX - margin &&
    x <= rect.maxX + margin &&
    z >= rect.minZ - margin &&
    z <= rect.maxZ + margin
  );
}

export function isPointInPolygonXZ(x: number, z: number, polygon: ReadonlyArray<[number, number]>): boolean {
  if (polygon.length < 3) return true;
  let inside = false;
  for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
    const xi = polygon[i]![0];
    const zi = polygon[i]![1];
    const xj = polygon[j]![0];
    const zj = polygon[j]![1];
    const intersect = zi > z !== zj > z && x < ((xj - xi) * (z - zi)) / (zj - zi + 1e-9) + xi;
    if (intersect) inside = !inside;
  }
  return inside;
}

const HANDCRAFTED_CONTRACTS: Record<string, ScenePlacementContract> = {
  'living-room': {
    sceneId: 'living-room',
    isIndoor: true,
    scaleModel: {
      referenceHeightM: 1.7,
      eyeHeightM: 1.56,
      minScaleRatio: 0.85,
      maxScaleRatio: 1.15,
      portraitRigScale: 0.9,
    },
    floor: {
      bounds: { minX: -2.8, maxX: 2.8, minZ: -1.8, maxZ: 2.1 },
      polygon: rectToPolygon({ minX: -2.8, maxX: 2.8, minZ: -1.8, maxZ: 2.1 }),
      stageYRange: { minY: 1320, maxY: 1470, defaultY: 1415 },
    },
    blockers: [
      { id: 'living_sofa', label: 'Sofa', minX: -1.35, maxX: 1.35, minZ: -3.05, maxZ: -2.05, heightM: 0.84 },
      { id: 'living_coffee_table', label: 'Coffee Table', minX: -0.68, maxX: 0.68, minZ: -1.62, maxZ: -0.94, heightM: 0.45 },
      { id: 'living_low_cabinet', label: 'Credenza', minX: -2.95, maxX: -1.75, minZ: -2.8, maxZ: -2.1, heightM: 0.68 },
    ],
    waterZones: [],
    roadZones: [],
    occluders: [
      {
        id: 'coffee_table_occluder',
        label: 'Oak Coffee Table',
        minX: -0.66,
        maxX: 0.66,
        zM: -1.28,
        heightM: 0.45,
        stageDepthY: 1412,
      },
    ],
    anchors: [
      {
        id: 'stand_default',
        kind: 'stand',
        position: [0.0, 0, 0.25],
        facingRad: 0,
        stageNormX: 0.5,
        stageNormY: 0.735,
        capacity: 1,
        affordanceIds: ['aff_look_window'],
      },
      {
        id: 'stand_left_rug',
        kind: 'stand',
        position: [-0.95, 0, 0.28],
        facingRad: 0.35,
        stageNormX: 0.3,
        stageNormY: 0.74,
        capacity: 1,
        affordanceIds: ['aff_give_cup'],
      },
      {
        id: 'stand_right_rug',
        kind: 'stand',
        position: [0.95, 0, 0.28],
        facingRad: -0.35,
        stageNormX: 0.7,
        stageNormY: 0.74,
        capacity: 1,
        affordanceIds: ['aff_give_cup'],
      },
      {
        id: 'sit_sofa_L',
        kind: 'sit',
        position: [-0.52, 0, -2.35],
        facingRad: 0,
        surfaceHeightM: 0.45,
        stageNormX: 0.37,
        stageNormY: 0.715,
        capacity: 1,
        affordanceIds: ['aff_sit_sofa_l', 'aff_drink_tea'],
      },
      {
        id: 'sit_sofa_R',
        kind: 'sit',
        position: [0.52, 0, -2.35],
        facingRad: 0,
        surfaceHeightM: 0.45,
        stageNormX: 0.63,
        stageNormY: 0.715,
        capacity: 1,
        affordanceIds: ['aff_sit_sofa_r', 'aff_drink_tea'],
      },
      {
        id: 'use_coffee_table',
        kind: 'use',
        position: [0.0, 0, -0.58],
        facingRad: Math.PI,
        surfaceHeightM: 0.45,
        stageNormX: 0.5,
        stageNormY: 0.728,
        capacity: 1,
        affordanceIds: ['aff_drink_tea', 'aff_place_cup'],
      },
      {
        id: 'door_entry',
        kind: 'enter',
        position: [-2.45, 0, 0.35],
        facingRad: Math.PI * 0.45,
        stageNormX: 0.14,
        stageNormY: 0.74,
        capacity: 1,
        affordanceIds: [],
      },
      {
        id: 'look_at_window',
        kind: 'look_at',
        position: [2.4, 1.5, -2.2],
        facingRad: 0,
        stageNormX: 0.85,
        stageNormY: 0.42,
        capacity: 4,
        affordanceIds: ['aff_look_window'],
      },
    ],
    affordances: [
      {
        id: 'aff_sit_sofa_l',
        propId: 'sofa_3seat',
        propLabel: 'Linen Sofa (Left)',
        action: 'sit',
        anchorId: 'sit_sofa_L',
        recommendedPose: 'sit',
        description: 'Sit comfortably on the left cushion of the living room sofa.',
      },
      {
        id: 'aff_sit_sofa_r',
        propId: 'sofa_3seat',
        propLabel: 'Linen Sofa (Right)',
        action: 'sit',
        anchorId: 'sit_sofa_R',
        recommendedPose: 'sit',
        description: 'Sit comfortably on the right cushion of the living room sofa.',
      },
      {
        id: 'aff_drink_tea',
        propId: 'tea_cup_ceramic',
        propLabel: 'Ceramic Tea Cup',
        action: 'drink',
        anchorId: 'use_coffee_table',
        gripPosition: [0.18, 0.52, -1.24],
        recommendedPose: 'hold',
        description: 'Pick up the warm ceramic cup from the coffee table tray and sip.',
      },
      {
        id: 'aff_place_cup',
        propId: 'coffee_table_tray',
        propLabel: 'Wooden Tea Tray',
        action: 'place_on',
        anchorId: 'use_coffee_table',
        gripPosition: [0.0, 0.48, -1.28],
        recommendedPose: 'point',
        description: 'Place a cup or book neatly on the coffee table tray.',
      },
      {
        id: 'aff_give_cup',
        propId: 'tea_cup_ceramic',
        propLabel: 'Ceramic Tea Cup',
        action: 'give',
        anchorId: 'stand_left_rug',
        recommendedPose: 'hold',
        description: 'Hand a warm cup of tea to a partner standing across the rug.',
      },
      {
        id: 'aff_look_window',
        propId: 'living_window',
        propLabel: 'Living Room Window',
        action: 'look_at',
        anchorId: 'look_at_window',
        recommendedPose: 'idle',
        description: 'Gaze naturally toward the sunlit apartment window.',
      },
    ],
    defaultIdlePose: 'idle',
    lookTargetAnchorId: 'look_at_window',
  },

  'lake-shore': {
    sceneId: 'lake-shore',
    isIndoor: false,
    scaleModel: {
      referenceHeightM: 1.7,
      eyeHeightM: 1.56,
      minScaleRatio: 0.85,
      maxScaleRatio: 1.15,
      portraitRigScale: 0.88,
    },
    floor: {
      // Strictly dry grassy shoreline & timber pier — NEVER water!
      bounds: { minX: -4.2, maxX: 4.2, minZ: -1.45, maxZ: 3.1 },
      polygon: [
        [-4.2, -1.45],
        [-2.35, -1.45],
        [-2.35, -1.3],
        [4.2, -1.3],
        [4.2, 3.1],
        [-4.2, 3.1],
      ],
      stageYRange: { minY: 1365, maxY: 1475, defaultY: 1420 },
    },
    blockers: [
      { id: 'lake_rock_left', label: 'Mossy Boulder Left', minX: -4.6, maxX: -3.2, minZ: 0.4, maxZ: 1.7, heightM: 0.85 },
      { id: 'lake_rock_right', label: 'Mossy Boulder Right', minX: 3.1, maxX: 4.5, minZ: -0.6, maxZ: 0.9, heightM: 0.72 },
      { id: 'lake_tree_right', label: 'Shore Willow', minX: 2.8, maxX: 4.1, minZ: -1.6, maxZ: -0.5, heightM: 4.2 },
    ],
    waterZones: [
      {
        id: 'lake_water_surface',
        label: 'Open Lake Water',
        minX: -45,
        maxX: 45,
        minZ: -65,
        maxZ: -1.85,
      },
    ],
    roadZones: [],
    occluders: [
      {
        id: 'shore_reeds_fg',
        label: 'Foreground Shore Reeds',
        minX: -4.2,
        maxX: -2.4,
        zM: 1.85,
        heightM: 0.85,
        stageDepthY: 1458,
      },
    ],
    anchors: [
      {
        id: 'stand_shore_center',
        kind: 'stand',
        position: [0.0, 0, 0.35],
        facingRad: Math.PI,
        stageNormX: 0.5,
        stageNormY: 0.74,
        capacity: 1,
        affordanceIds: ['aff_look_lake'],
      },
      {
        id: 'stand_shore_left',
        kind: 'stand',
        position: [-1.15, 0, 0.45],
        facingRad: 0.35,
        stageNormX: 0.32,
        stageNormY: 0.742,
        capacity: 1,
        affordanceIds: ['aff_look_lake', 'aff_skip_stone'],
      },
      {
        id: 'stand_shore_right',
        kind: 'stand',
        position: [1.15, 0, 0.42],
        facingRad: -0.35,
        stageNormX: 0.68,
        stageNormY: 0.742,
        capacity: 1,
        affordanceIds: ['aff_look_lake'],
      },
      {
        id: 'sit_bench_lake',
        kind: 'sit',
        position: [1.85, 0, 0.8],
        facingRad: -Math.PI * 0.82,
        surfaceHeightM: 0.45,
        stageNormX: 0.74,
        stageNormY: 0.748,
        capacity: 1,
        affordanceIds: ['aff_sit_shore_bench'],
      },
      {
        id: 'stand_pier_head',
        kind: 'stand',
        position: [-2.75, 0.18, -1.4],
        facingRad: Math.PI,
        stageNormX: 0.22,
        stageNormY: 0.725,
        capacity: 1,
        affordanceIds: ['aff_look_lake'],
      },
      {
        id: 'look_at_lake',
        kind: 'look_at',
        position: [0.0, 1.4, -14.0],
        facingRad: 0,
        stageNormX: 0.5,
        stageNormY: 0.46,
        capacity: 4,
        affordanceIds: ['aff_look_lake'],
      },
    ],
    affordances: [
      {
        id: 'aff_look_lake',
        propId: 'lake_horizon',
        propLabel: 'Mountain Lake Horizon',
        action: 'look_at',
        anchorId: 'look_at_lake',
        recommendedPose: 'idle',
        description: 'Stand on the grassy lakeside path and look across the water toward the mountains.',
      },
      {
        id: 'aff_sit_shore_bench',
        propId: 'shore_bench',
        propLabel: 'Lakeside Wooden Bench',
        action: 'sit',
        anchorId: 'sit_bench_lake',
        recommendedPose: 'sit',
        description: 'Rest on the timber bench overlooking the tranquil lake.',
      },
      {
        id: 'aff_skip_stone',
        propId: 'flat_pebble',
        propLabel: 'Flat Shoreline Pebble',
        action: 'use',
        anchorId: 'stand_shore_left',
        recommendedPose: 'throw',
        description: 'Skip a flat pebble from the dry grassy shore out over the lake surface.',
      },
    ],
    defaultIdlePose: 'idle',
    lookTargetAnchorId: 'look_at_lake',
  },

  'bus-stop': {
    sceneId: 'bus-stop',
    isIndoor: false,
    scaleModel: {
      referenceHeightM: 1.7,
      eyeHeightM: 1.56,
      minScaleRatio: 0.85,
      maxScaleRatio: 1.15,
      portraitRigScale: 0.88,
    },
    floor: {
      // Raised sidewalk slab in front of bus shelter; traffic lane is strictly behind z <= -1.65
      bounds: { minX: -4.4, maxX: 4.4, minZ: -1.35, maxZ: 2.35 },
      polygon: rectToPolygon({ minX: -4.4, maxX: 4.4, minZ: -1.35, maxZ: 2.35 }),
      stageYRange: { minY: 1350, maxY: 1475, defaultY: 1418 },
    },
    blockers: [
      { id: 'bus_shelter_back', label: 'Shelter Glass Back', minX: -2.05, maxX: 2.05, minZ: 1.45, maxZ: 1.95, heightM: 2.55 },
      { id: 'bus_trash_bin', label: 'Street Trash Bin', minX: 2.25, maxX: 2.85, minZ: 0.75, maxZ: 1.35, heightM: 0.92 },
      { id: 'bus_route_pole', label: 'Bus Stop Sign Pole', minX: -2.55, maxX: -2.15, minZ: -0.75, maxZ: -0.35, heightM: 2.7 },
    ],
    waterZones: [],
    roadZones: [
      {
        id: 'bus_traffic_lane',
        label: 'City Asphalt Road Lane',
        minX: -24,
        maxX: 24,
        minZ: -9.5,
        maxZ: -1.65,
      },
    ],
    occluders: [
      {
        id: 'bus_shelter_post_fg',
        label: 'Shelter Canopy Post',
        minX: -2.0,
        maxX: -1.8,
        zM: 0.4,
        heightM: 2.5,
        stageDepthY: 1435,
      },
    ],
    anchors: [
      {
        id: 'stand_curb',
        kind: 'stand',
        position: [-0.35, 0, -0.78],
        facingRad: Math.PI,
        stageNormX: 0.46,
        stageNormY: 0.732,
        capacity: 1,
        affordanceIds: ['aff_look_road'],
      },
      {
        id: 'stand_shelter',
        kind: 'stand',
        position: [0.25, 0, 0.35],
        facingRad: 0,
        stageNormX: 0.54,
        stageNormY: 0.742,
        capacity: 1,
        affordanceIds: ['aff_read_timetable'],
      },
      {
        id: 'sit_bench_L',
        kind: 'sit',
        position: [-0.55, 0, 0.95],
        facingRad: 0,
        surfaceHeightM: 0.45,
        stageNormX: 0.38,
        stageNormY: 0.728,
        capacity: 1,
        affordanceIds: ['aff_sit_shelter_bench_l'],
      },
      {
        id: 'sit_bench_R',
        kind: 'sit',
        position: [0.55, 0, 0.95],
        facingRad: 0,
        surfaceHeightM: 0.45,
        stageNormX: 0.62,
        stageNormY: 0.728,
        capacity: 1,
        affordanceIds: ['aff_sit_shelter_bench_r'],
      },
      {
        id: 'lean_pole',
        kind: 'lean',
        position: [-2.02, 0, -0.52],
        facingRad: Math.PI * 0.35,
        stageNormX: 0.24,
        stageNormY: 0.735,
        capacity: 1,
        affordanceIds: ['aff_lean_sign_pole'],
      },
      {
        id: 'read_timetable',
        kind: 'read',
        position: [1.45, 0, 0.65],
        facingRad: 0.45,
        stageNormX: 0.72,
        stageNormY: 0.736,
        capacity: 1,
        affordanceIds: ['aff_read_timetable'],
      },
      {
        id: 'board_bus',
        kind: 'board',
        position: [-0.85, 0, -1.25],
        facingRad: Math.PI,
        stageNormX: 0.38,
        stageNormY: 0.724,
        capacity: 1,
        affordanceIds: ['aff_board_bus'],
      },
      {
        id: 'look_road',
        kind: 'look_at',
        position: [-4.5, 1.5, -2.8],
        facingRad: 0,
        stageNormX: 0.16,
        stageNormY: 0.56,
        capacity: 4,
        affordanceIds: ['aff_look_road'],
      },
    ],
    affordances: [
      {
        id: 'aff_read_timetable',
        propId: 'bus_timetable_board',
        propLabel: 'Illuminated Route Timetable',
        action: 'read',
        anchorId: 'read_timetable',
        recommendedPose: 'think',
        description: 'Inspect the bus departure schedule mounted inside the glass shelter.',
      },
      {
        id: 'aff_sit_shelter_bench_l',
        propId: 'bus_shelter_bench',
        propLabel: 'Bus Shelter Bench (Left)',
        action: 'sit',
        anchorId: 'sit_bench_L',
        recommendedPose: 'sit',
        description: 'Wait seated on the left side of the bus shelter bench.',
      },
      {
        id: 'aff_sit_shelter_bench_r',
        propId: 'bus_shelter_bench',
        propLabel: 'Bus Shelter Bench (Right)',
        action: 'sit',
        anchorId: 'sit_bench_R',
        recommendedPose: 'sit',
        description: 'Wait seated on the right side of the bus shelter bench.',
      },
      {
        id: 'aff_lean_sign_pole',
        propId: 'bus_route_pole',
        propLabel: 'Bus Route Sign Pole',
        action: 'lean',
        anchorId: 'lean_pole',
        recommendedPose: 'idle',
        description: 'Lean casually beside the blue bus stop sign pole.',
      },
      {
        id: 'aff_board_bus',
        propId: 'city_bus_door',
        propLabel: 'City Bus Passenger Door',
        action: 'board',
        anchorId: 'board_bus',
        recommendedPose: 'walk-1',
        description: 'Step forward from the raised curb through the open city bus sliding door.',
      },
      {
        id: 'aff_look_road',
        propId: 'bus_approach_lane',
        propLabel: 'Approaching Traffic Lane',
        action: 'look_at',
        anchorId: 'look_road',
        recommendedPose: 'idle',
        description: 'Watch down the avenue for the incoming city bus.',
      },
    ],
    defaultIdlePose: 'idle',
    lookTargetAnchorId: 'look_road',
  },

  'ancient-library': {
    sceneId: 'ancient-library',
    isIndoor: true,
    scaleModel: {
      referenceHeightM: 1.7,
      eyeHeightM: 1.56,
      minScaleRatio: 0.85,
      maxScaleRatio: 1.15,
      portraitRigScale: 0.9,
    },
    floor: {
      bounds: { minX: -3.2, maxX: 3.2, minZ: -1.6, maxZ: 2.1 },
      polygon: rectToPolygon({ minX: -3.2, maxX: 3.2, minZ: -1.6, maxZ: 2.1 }),
      stageYRange: { minY: 1335, maxY: 1470, defaultY: 1412 },
    },
    blockers: [
      { id: 'reading_table_main', label: 'Oak Reading Table', minX: -1.2, maxX: 1.2, minZ: -0.95, maxZ: -0.05, heightM: 0.78 },
      { id: 'back_bookcase_wall', label: 'Back Mahogany Bookcases', minX: -4.2, maxX: 4.2, minZ: -3.8, maxZ: -2.4, heightM: 3.2 },
    ],
    waterZones: [],
    roadZones: [],
    occluders: [
      {
        id: 'reading_table_occluder',
        label: 'Oak Reading Table',
        minX: -1.15,
        maxX: 1.15,
        zM: -0.5,
        heightM: 0.78,
        stageDepthY: 1405,
      },
    ],
    anchors: [
      {
        id: 'stand_default',
        kind: 'stand',
        position: [0, 0, 0.55],
        facingRad: 0,
        stageNormX: 0.5,
        stageNormY: 0.738,
        capacity: 1,
        affordanceIds: ['aff_read_tome'],
      },
      {
        id: 'sit_reading_L',
        kind: 'sit',
        position: [-0.62, 0, -0.45],
        facingRad: 0,
        surfaceHeightM: 0.45,
        stageNormX: 0.36,
        stageNormY: 0.725,
        capacity: 1,
        affordanceIds: ['aff_read_tome'],
      },
      {
        id: 'sit_reading_R',
        kind: 'sit',
        position: [0.62, 0, -0.45],
        facingRad: 0,
        surfaceHeightM: 0.45,
        stageNormX: 0.64,
        stageNormY: 0.725,
        capacity: 1,
        affordanceIds: ['aff_read_tome'],
      },
      {
        id: 'look_at_globe',
        kind: 'look_at',
        position: [1.55, 1.35, -1.6],
        facingRad: 0,
        stageNormX: 0.74,
        stageNormY: 0.52,
        capacity: 4,
        affordanceIds: ['aff_inspect_globe'],
      },
    ],
    affordances: [
      {
        id: 'aff_read_tome',
        propId: 'open_leather_tome',
        propLabel: 'Open Leather Tome',
        action: 'read',
        anchorId: 'sit_reading_L',
        gripPosition: [-0.25, 0.82, -0.5],
        recommendedPose: 'think',
        description: 'Study the open illustrated tome beneath the emerald banker lamp.',
      },
      {
        id: 'aff_inspect_globe',
        propId: 'antique_brass_globe',
        propLabel: 'Antique Brass Globe',
        action: 'look_at',
        anchorId: 'look_at_globe',
        recommendedPose: 'think',
        description: 'Examine the rotating brass meridian globe beside the tall bookcases.',
      },
    ],
    defaultIdlePose: 'think',
    lookTargetAnchorId: 'look_at_globe',
  },

  'beach-coast': {
    sceneId: 'beach-coast',
    isIndoor: false,
    scaleModel: {
      referenceHeightM: 1.7,
      eyeHeightM: 1.56,
      minScaleRatio: 0.85,
      maxScaleRatio: 1.15,
      portraitRigScale: 0.88,
    },
    floor: {
      bounds: { minX: -5.0, maxX: 5.0, minZ: -1.6, maxZ: 3.4 },
      polygon: rectToPolygon({ minX: -5.0, maxX: 5.0, minZ: -1.6, maxZ: 3.4 }),
      stageYRange: { minY: 1365, maxY: 1475, defaultY: 1420 },
    },
    blockers: [],
    waterZones: [
      { id: 'ocean_surf', label: 'Ocean Water', minX: -50, maxX: 50, minZ: -70, maxZ: -2.1 },
    ],
    roadZones: [],
    occluders: [],
    anchors: [
      {
        id: 'stand_beach_center',
        kind: 'stand',
        position: [0, 0, 0.5],
        facingRad: Math.PI,
        stageNormX: 0.5,
        stageNormY: 0.74,
        capacity: 1,
        affordanceIds: ['aff_look_ocean'],
      },
      {
        id: 'look_at_ocean',
        kind: 'look_at',
        position: [0, 1.5, -16],
        facingRad: 0,
        stageNormX: 0.5,
        stageNormY: 0.46,
        capacity: 4,
        affordanceIds: ['aff_look_ocean'],
      },
    ],
    affordances: [
      {
        id: 'aff_look_ocean',
        propId: 'ocean_horizon',
        propLabel: 'Ocean Horizon',
        action: 'look_at',
        anchorId: 'look_at_ocean',
        recommendedPose: 'idle',
        description: 'Stand on the warm sand and gaze out over the waves.',
      },
    ],
    defaultIdlePose: 'idle',
    lookTargetAnchorId: 'look_at_ocean',
  },
};

function deriveContractFromDefinition(def: SceneDefinition): ScenePlacementContract {
  const w = def.walkable;
  const floorBounds = {
    minX: w.minX,
    maxX: w.maxX,
    minZ: Math.max(w.minZ, def.isIndoor ? -2.2 : -1.6),
    maxZ: w.maxZ,
  };
  const blockers: PlacementRect[] = w.obstacles.map((o) => ({
    id: o.id,
    label: o.id.replace(/[_-]+/g, ' '),
    minX: o.minX,
    maxX: o.maxX,
    minZ: o.minZ,
    maxZ: o.maxZ,
  }));

  const isWaterScene =
    def.id.includes('river') || def.id.includes('lake') || def.id.includes('beach') || def.id.includes('harbor');
  const isStreetScene =
    def.id.includes('street') ||
    def.id.includes('bus') ||
    def.id.includes('crosswalk') ||
    def.id.includes('pho-co') ||
    def.id.includes('tra-da');

  const waterZones: PlacementRect[] = isWaterScene
    ? [{ id: `${def.id}_water`, label: 'Water Body', minX: -40, maxX: 40, minZ: -60, maxZ: -2.0 }]
    : [];
  const roadZones: PlacementRect[] = isStreetScene
    ? [{ id: `${def.id}_road`, label: 'Traffic Lane', minX: -24, maxX: 24, minZ: -10, maxZ: -2.2 }]
    : [];

  const spanX = Math.max(2, floorBounds.maxX - floorBounds.minX);
  const anchors: PlacementAnchor[] = def.anchors.map((a) => {
    const normX = Math.max(0.16, Math.min(0.84, 0.5 + (a.position[0] / spanX) * 0.72));
    const normY = a.kind === 'sit' ? 0.725 : 0.74;
    const isBoatDeck = a.id.toLowerCase().includes('boat') || a.id.toLowerCase().includes('pier');
    const resolvedKind: PlacementAnchorKind = isBoatDeck
      ? 'board'
      : a.kind === 'place_on'
        ? 'place_on'
        : (a.kind as PlacementAnchorKind);
    return {
      id: a.id,
      kind: resolvedKind,
      position: [...a.position] as [number, number, number],
      facingRad: a.facingRad,
      surfaceHeightM: a.surfaceHeightM,
      stageNormX: Number(normX.toFixed(3)),
      stageNormY: normY,
      capacity: 1,
      affordanceIds: [`aff_${def.id}_${a.id}`],
    };
  });

  if (!anchors.some((a) => a.kind === 'look_at')) {
    anchors.push({
      id: 'look_at_focal',
      kind: 'look_at',
      position: [0, 1.55, -4.0],
      facingRad: 0,
      stageNormX: 0.5,
      stageNormY: 0.45,
      capacity: 4,
      affordanceIds: [`aff_${def.id}_look`],
    });
  }

  const affordances: PlacementAffordance[] = anchors.slice(0, 6).map((a) => {
    const action: AffordanceAction =
      a.kind === 'sit'
        ? 'sit'
        : a.kind === 'use'
          ? 'use'
          : a.kind === 'look_at'
            ? 'look_at'
            : a.kind === 'place_on'
              ? 'place_on'
              : 'stand';
    const pose: Pose = a.kind === 'sit' ? 'sit' : a.kind === 'use' ? 'point' : 'idle';
    return {
      id: `aff_${def.id}_${a.id}`,
      propId: a.id,
      propLabel: a.id.replace(/[_-]+/g, ' '),
      action,
      anchorId: a.id,
      recommendedPose: pose,
      description: `Contextual ${action} interaction at ${a.id} in ${def.name.en}.`,
    };
  });

  return {
    sceneId: def.id,
    isIndoor: def.isIndoor,
    scaleModel: {
      referenceHeightM: 1.7,
      eyeHeightM: 1.56,
      minScaleRatio: 0.85,
      maxScaleRatio: 1.15,
      portraitRigScale: def.isIndoor ? 0.9 : 0.88,
    },
    floor: {
      bounds: floorBounds,
      polygon: rectToPolygon(floorBounds),
      stageYRange: { minY: 1335, maxY: 1475, defaultY: 1418 },
    },
    blockers,
    waterZones,
    roadZones,
    occluders: [],
    anchors,
    affordances,
    defaultIdlePose: 'idle',
    lookTargetAnchorId: anchors.find((a) => a.kind === 'look_at')?.id ?? 'look_at_focal',
  };
}

const contractCache = new Map<string, ScenePlacementContract>();

export function getScenePlacementContract(sceneId: string): ScenePlacementContract {
  const cached = contractCache.get(sceneId);
  if (cached) return cached;

  const handcrafted = HANDCRAFTED_CONTRACTS[sceneId];
  if (handcrafted) {
    contractCache.set(sceneId, handcrafted);
    return handcrafted;
  }

  const def = defaultSceneRegistry.get(sceneId);
  if (def) {
    const derived = deriveContractFromDefinition(def);
    contractCache.set(sceneId, derived);
    return derived;
  }

  // Fallback contract for custom user backgrounds
  const fallback: ScenePlacementContract = {
    sceneId,
    isIndoor: true,
    scaleModel: {
      referenceHeightM: 1.7,
      eyeHeightM: 1.56,
      minScaleRatio: 0.85,
      maxScaleRatio: 1.15,
      portraitRigScale: 0.9,
    },
    floor: {
      bounds: { minX: -3.2, maxX: 3.2, minZ: -1.8, maxZ: 2.2 },
      polygon: rectToPolygon({ minX: -3.2, maxX: 3.2, minZ: -1.8, maxZ: 2.2 }),
      stageYRange: { minY: 1335, maxY: 1475, defaultY: 1418 },
    },
    blockers: [],
    waterZones: [],
    roadZones: [],
    occluders: [],
    anchors: [
      {
        id: 'stand_default',
        kind: 'stand',
        position: [0, 0, 0.3],
        facingRad: 0,
        stageNormX: 0.5,
        stageNormY: 0.74,
        capacity: 1,
        affordanceIds: ['aff_default_look'],
      },
      {
        id: 'look_at_focal',
        kind: 'look_at',
        position: [0, 1.55, -4],
        facingRad: 0,
        stageNormX: 0.5,
        stageNormY: 0.45,
        capacity: 4,
        affordanceIds: ['aff_default_look'],
      },
    ],
    affordances: [
      {
        id: 'aff_default_look',
        propId: 'focal_point',
        propLabel: 'Scene Focal Point',
        action: 'look_at',
        anchorId: 'look_at_focal',
        recommendedPose: 'idle',
        description: 'Look naturally into the scene.',
      },
    ],
    defaultIdlePose: 'idle',
    lookTargetAnchorId: 'look_at_focal',
  };
  return fallback;
}

export function getAllScenePlacementContracts(): ScenePlacementContract[] {
  return defaultSceneRegistry.listIds().map((id) => getScenePlacementContract(id));
}

export interface SafePlacementInput {
  sceneId: string;
  stageWidth: number;
  stageHeight: number;
  requestedX: number;
  requestedY: number;
  anchorId?: string;
  pose: Pose;
  facing: 'left' | 'right';
  isSpeaking: boolean;
  isListening: boolean;
  partnerX?: number;
  captionsEnabled: boolean;
  explicitScriptedPose?: boolean;
  requestedScale?: number;
}

export interface SafePlacementResolution {
  stageX: number;
  stageY: number;
  worldPosition: [number, number, number];
  metricScaleFactor: number;
  resolvedPose: Pose;
  facing: 'left' | 'right';
  depthZIndex: number;
  wasClamped: boolean;
  warnings: string[];
}

/**
 * Clamp and ground a character placement against the scene's PlacementContract:
 * - Guarantees dry walkable floor grounding (never standing on lake/ocean water or traffic lanes)
 * - Calibrates metric 1.70m scale so characters never look like 2.3m giants
 * - Replaces unscripted meaningless 'wave' idle with contextual scene idle
 * - Faces conversation partner or scene focal anchor rather than blankly staring at camera
 */
export function resolveSafeCharacterPlacement(input: SafePlacementInput): SafePlacementResolution {
  const contract = getScenePlacementContract(input.sceneId);
  const warnings: string[] = [];
  const isLandscape = input.stageWidth >= input.stageHeight;
  const hScale = input.stageHeight / 1920;

  let stageX = input.requestedX;
  let stageY = input.requestedY;
  let wasClamped = false;

  // 1. If a known anchorId is requested, snap cleanly to that anchor
  const anchor = input.anchorId ? contract.anchors.find((a) => a.id === input.anchorId) : undefined;
  let worldPos: [number, number, number] = [0, 0, 0.35];

  if (anchor) {
    stageX = Math.round(anchor.stageNormX * input.stageWidth);
    stageY = Math.round(anchor.stageNormY * input.stageHeight);
    worldPos = [...anchor.position];
  } else {
    // Map stage X/Y back to approximate world XZ for contract validation
    const spanX = Math.max(2, contract.floor.bounds.maxX - contract.floor.bounds.minX);
    const normX = Math.max(0, Math.min(1, stageX / Math.max(1, input.stageWidth)));
    const wx = contract.floor.bounds.minX + normX * spanX;
    const minStageY = Math.round(contract.floor.stageYRange.minY * hScale);
    const maxStageY = Math.round(contract.floor.stageYRange.maxY * hScale);

    // Clamp feet into safe walkable band (strictly off water/sky and clear of bottom UI)
    if (stageY < minStageY) {
      stageY = minStageY;
      wasClamped = true;
      warnings.push(`Clamped feet Y up to dry walkable floor (${minStageY}px) in ${input.sceneId}`);
    } else if (stageY > maxStageY) {
      stageY = maxStageY;
      wasClamped = true;
    }

    // Keep within horizontal safe stage margins
    const minStageX = Math.round(input.stageWidth * 0.14);
    const maxStageX = Math.round(input.stageWidth * 0.86);
    if (stageX < minStageX || stageX > maxStageX) {
      stageX = Math.max(minStageX, Math.min(maxStageX, stageX));
      wasClamped = true;
    }

    const depthT = Math.max(0, Math.min(1, (stageY - minStageY) / Math.max(1, maxStageY - minStageY)));
    let wz = contract.floor.bounds.minZ + depthT * (contract.floor.bounds.maxZ - contract.floor.bounds.minZ);
    let safeWx = Math.max(contract.floor.bounds.minX, Math.min(contract.floor.bounds.maxX, wx));

    // Push out of waterZones and roadZones
    for (const wzRect of [...contract.waterZones, ...contract.roadZones]) {
      if (isPointInRect(safeWx, wz, wzRect, 0.15)) {
        wz = Math.max(wz, wzRect.maxZ + 0.35);
        wasClamped = true;
        warnings.push(`Pushed character out of forbidden zone '${wzRect.id}' onto dry walkable surface`);
      }
    }

    // Push out of solid blockers unless sitting/using an adjacent anchor
    for (const blk of contract.blockers) {
      if (isPointInRect(safeWx, wz, blk, 0.08)) {
        wz = blk.maxZ + 0.25;
        wasClamped = true;
      }
    }

    worldPos = [Number(safeWx.toFixed(2)), 0, Number(wz.toFixed(2))];
  }

  // 2. Calibrate 1.70m metric scale within +-15% bounds
  const basePortraitRatio = isLandscape ? 0.94 : contract.scaleModel.portraitRigScale;
  const reqScale = input.requestedScale ?? 1;
  const clampedReq = Math.max(
    contract.scaleModel.minScaleRatio,
    Math.min(contract.scaleModel.maxScaleRatio, reqScale),
  );
  const metricScaleFactor = Number((basePortraitRatio * (clampedReq / Math.max(0.01, reqScale))).toFixed(4));

  // 3. Contextual idle behavior: avoid unscripted meaningless 'wave'
  let resolvedPose: Pose = input.pose;
  if (!input.explicitScriptedPose && resolvedPose === 'wave' && !input.isSpeaking) {
    resolvedPose = input.isListening ? 'idle' : contract.defaultIdlePose;
  }

  // 4. Natural partner / look-at facing
  let facing: 'left' | 'right' = input.facing;
  if (input.partnerX !== undefined && Math.abs(input.partnerX - stageX) > 24) {
    facing = input.partnerX >= stageX ? 'right' : 'left';
  }

  return {
    stageX: Math.round(stageX),
    stageY: Math.round(stageY),
    worldPosition: worldPos,
    metricScaleFactor,
    resolvedPose,
    facing,
    depthZIndex: Math.round(stageY),
    wasClamped,
    warnings,
  };
}

/**
 * Summarize anchors, props, and affordances for a scene so LLM script generation (Gemini)
 * emits grounded, physically valid scene interactions.
 */
export function buildScenePromptContextSummary(sceneId: string): string {
  const c = getScenePlacementContract(sceneId);
  const anchorNames = c.anchors.map((a) => `${a.id}(${a.kind})`).join(', ');
  const affordanceNames = c.affordances.map((af) => `${af.action}:${af.propId}@${af.anchorId}`).join(', ');
  return `Scene "${c.sceneId}" (${c.isIndoor ? 'indoor' : 'outdoor'}): anchors=[${anchorNames}]; affordances=[${affordanceNames}]`;
}

/**
 * Enforce a ProductionPack's character screen-height ratio (e.g., 40%–55% in 9:16 portrait)
 * so characters never shrink into distant ants or blow up past the top safe edge.
 */
export function enforceCharacterScreenHeightRatio(params: {
  rawScale: number;
  baseRigHeightPx: number;
  stageHeight: number;
  screenHeightRatio: readonly [number, number];
  isLandscape?: boolean;
}): { clampedScale: number; renderedHeightPx: number; screenRatio: number; wasClamped: boolean } {
  const safeBase = Math.max(200, params.baseRigHeightPx);
  const safeStageH = Math.max(360, params.stageHeight);
  const minRatio = params.isLandscape ? Math.max(0.32, params.screenHeightRatio[0] * 0.85) : params.screenHeightRatio[0];
  const maxRatio = params.isLandscape ? Math.min(0.68, params.screenHeightRatio[1] * 1.08) : params.screenHeightRatio[1];

  const minScale = (safeStageH * minRatio) / safeBase;
  const maxScale = (safeStageH * maxRatio) / safeBase;
  const clampedScale = Math.max(minScale, Math.min(maxScale, params.rawScale));
  const renderedHeightPx = safeBase * clampedScale;
  return {
    clampedScale: Number(clampedScale.toFixed(4)),
    renderedHeightPx: Math.round(renderedHeightPx),
    screenRatio: Number((renderedHeightPx / safeStageH).toFixed(4)),
    wasClamped: Math.abs(clampedScale - params.rawScale) > 0.002,
  };
}

/**
 * Keep foreground desk/tabletop props strictly below the active character's torso/face sightline
 * so foreground elements frame the shot without blocking facial expressions.
 */
export function clampForegroundPropBelowSightline(params: {
  propY: number;
  propHeightPx: number;
  characters: ReadonlyArray<{ yFeet: number; heightPx: number }>;
  stageHeight: number;
}): { safeY: number; wasAdjusted: boolean; minSafePropTopY: number } {
  if (params.characters.length === 0) {
    return { safeY: params.propY, wasAdjusted: false, minSafePropTopY: 0 };
  }
  // Torso/chest sightline sits around 46% up from feet; keep foreground prop tops strictly below it
  let lowestAllowedTopY = 0;
  for (const ch of params.characters) {
    const chestSightlineY = ch.yFeet - ch.heightPx * 0.44;
    if (chestSightlineY > lowestAllowedTopY) {
      lowestAllowedTopY = chestSightlineY;
    }
  }
  const propTopY = params.propY - params.propHeightPx * 0.5;
  if (propTopY < lowestAllowedTopY) {
    const minCenterY = Math.min(
      Math.round(params.stageHeight * 0.86),
      Math.round(lowestAllowedTopY + params.propHeightPx * 0.5 + 12),
    );
    return {
      safeY: Math.max(params.propY, minCenterY),
      wasAdjusted: minCenterY > params.propY,
      minSafePropTopY: Math.round(lowestAllowedTopY),
    };
  }
  return {
    safeY: params.propY,
    wasAdjusted: false,
    minSafePropTopY: Math.round(lowestAllowedTopY),
  };
}

