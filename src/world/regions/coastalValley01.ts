import { WorldDefinitionSchema, type WorldDefinition } from '../WorldDefinition';

/**
 * Sample linked & continuous world: `coastal_valley_01`
 * Connects Village <-> Beach <-> Forest <-> Mountain <-> Small City via roads & trails,
 * with bidirectional portals into detailed indoor 3D scenes (`living-room`, `cafe`).
 */
export const COASTAL_VALLEY_01: WorldDefinition = WorldDefinitionSchema.parse({
  id: 'coastal_valley_01',
  name: {
    vi: 'Thung lũng Duyên hải (Làng – Biển – Rừng – Núi – Thành phố)',
    en: 'Coastal Valley World (Village, Beach, Forest, Mountain & City)',
  },
  seed: 2026,
  units: 'meter',
  mode: 'continuous',
  waterLevelM: 0.0,
  regions: [
    {
      id: 'village',
      name: { vi: 'Làng quê ven biển', en: 'Coastal Village' },
      biome: 'village',
      sceneId: 'nha-cap-4',
      origin: [0, 0],
      size: [50, 44],
      baseElevationM: 2.2,
      landmarks: [
        { id: 'village_gate', name: { vi: 'Cổng làng', en: 'Village Gate' }, position: [-16, 4], tags: ['entry'] },
        { id: 'house_01', name: { vi: 'Nhà gia đình số 1', en: 'Family House 01' }, position: [2, -4], tags: ['house', 'portal'] },
        { id: 'village_square', name: { vi: 'Sân đình làng', en: 'Village Square' }, position: [12, 2], tags: ['social'] },
      ],
    },
    {
      id: 'beach',
      name: { vi: 'Bãi biển cát vàng', en: 'Golden Sand Beach' },
      biome: 'beach',
      sceneId: 'beach-coast',
      origin: [0, 48],
      size: [58, 36],
      baseElevationM: 0.65,
      landmarks: [
        { id: 'beach_pier', name: { vi: 'Cầu gỗ ra biển', en: 'Wooden Beach Pier' }, position: [4, 42], tags: ['water', 'boat'] },
        { id: 'lighthouse_point', name: { vi: 'Mũi hải đăng', en: 'Lighthouse Point' }, position: [-20, 46], tags: ['viewpoint'] },
      ],
    },
    {
      id: 'forest',
      name: { vi: 'Rừng thông sườn đồi', en: 'Hillside Pine Forest' },
      biome: 'forest',
      sceneId: 'forest-camp',
      origin: [-56, -12],
      size: [52, 48],
      baseElevationM: 4.5,
      landmarks: [
        { id: 'forest_camp', name: { vi: 'Bãi cắm trại rừng thông', en: 'Pine Forest Campsite' }, position: [-54, -10], tags: ['camp'] },
      ],
    },
    {
      id: 'mountain',
      name: { vi: 'Đèo núi sương mù', en: 'Misty Mountain Pass' },
      biome: 'mountain',
      origin: [-52, -66],
      size: [56, 48],
      baseElevationM: 12.5,
      landmarks: [
        { id: 'mountain_pass', name: { vi: 'Đỉnh đèo ngắm biển', en: 'Scenic Mountain Overlook' }, position: [-50, -64], tags: ['overlook'] },
      ],
    },
    {
      id: 'city',
      name: { vi: 'Thành phố nhỏ ven vịnh', en: 'Bayfront Small City' },
      biome: 'city',
      sceneId: 'street',
      origin: [62, -10],
      size: [58, 50],
      baseElevationM: 2.6,
      landmarks: [
        { id: 'city_square', name: { vi: 'Quảng trường trung tâm', en: 'City Central Square' }, position: [60, -8], tags: ['urban'] },
        { id: 'city_cafe', name: { vi: 'Quán cà phê góc phố', en: 'Corner Cafe' }, position: [50, -14], tags: ['cafe', 'portal'] },
      ],
    },
  ],
  edges: [
    {
      from: 'village',
      to: 'beach',
      kind: 'walk',
      route: [
        [2, 16],
        [4, 30],
      ],
      transition: 'camera_fly',
    },
    {
      from: 'village',
      to: 'forest',
      kind: 'trail',
      route: [
        [-22, -4],
        [-38, -8],
      ],
      transition: 'fade',
    },
    {
      from: 'forest',
      to: 'mountain',
      kind: 'trail',
      route: [
        [-54, -34],
        [-52, -48],
      ],
      transition: 'camera_fly',
    },
    {
      from: 'village',
      to: 'city',
      kind: 'road',
      route: [
        [24, -4],
        [42, -8],
      ],
      transition: 'wipe',
    },
  ],
  portals: [
    {
      id: 'house_01_door',
      kind: 'door',
      transition: 'door_open',
      a: { regionId: 'village', landmarkId: 'house_01', anchorId: 'house_01_front_door' },
      b: { sceneId: 'living-room', anchorId: 'door_entry' },
    },
    {
      id: 'city_cafe_door',
      kind: 'door',
      transition: 'door_open',
      a: { regionId: 'city', landmarkId: 'city_cafe', anchorId: 'cafe_entrance' },
      b: { sceneId: 'cafe', anchorId: 'door_entry' },
    },
  ],
  timeOfDay: { start: 9.0, scale: 1.0 },
  weather: { type: 'clear', wind: 0.25, fogDensity: 0.08 },
  budget: {
    maxTriangles: 90000,
    maxDrawCalls: 180,
    maxInstances: 600,
  },
});
