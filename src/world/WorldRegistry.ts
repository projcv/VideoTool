import { defaultSceneRegistry, type SceneRegistry } from '../scene3d/core/SceneRegistry';
import { COASTAL_VALLEY_01 } from './regions/coastalValley01';
import { WorldHeightmap } from './terrain/Heightmap';
import { WorldDefinitionSchema, type WorldDefinition } from './WorldDefinition';

export interface WorldValidationIssue {
  severity: 'error' | 'warning';
  code:
    | 'ORPHAN_REGION'
    | 'BROKEN_EDGE'
    | 'BROKEN_PORTAL_REGION'
    | 'BROKEN_PORTAL_SCENE'
    | 'LANDMARK_UNWALKABLE';
  message: string;
}

export class WorldRegistry {
  private readonly worlds = new Map<string, WorldDefinition>();

  constructor() {
    this.register(COASTAL_VALLEY_01);
  }

  register(world: WorldDefinition): void {
    const validated = WorldDefinitionSchema.parse(world);
    this.worlds.set(validated.id, validated);
  }

  get(id: string): WorldDefinition | undefined {
    return this.worlds.get(id);
  }

  list(): WorldDefinition[] {
    return Array.from(this.worlds.values());
  }
}

export const defaultWorldRegistry = new WorldRegistry();

/**
 * Validates world topology, region connectivity (no orphan regions), bidirectional portal endpoints,
 * and landmark terrain safety (not submerged in deep water or steep cliffs).
 */
export function validateWorldDefinition(
  world: WorldDefinition,
  sceneRegistry: SceneRegistry = defaultSceneRegistry,
): WorldValidationIssue[] {
  const issues: WorldValidationIssue[] = [];
  const regionIds = new Set(world.regions.map((r) => r.id));
  const adj = new Map<string, Set<string>>();
  for (const r of world.regions) adj.set(r.id, new Set());

  for (const edge of world.edges) {
    if (!regionIds.has(edge.from) || !regionIds.has(edge.to)) {
      issues.push({
        severity: 'error',
        code: 'BROKEN_EDGE',
        message: `Edge '${edge.from} -> ${edge.to}' references missing region.`,
      });
      continue;
    }
    adj.get(edge.from)!.add(edge.to);
    adj.get(edge.to)!.add(edge.from);
  }

  // BFS reachability check from first region
  if (world.regions.length > 1) {
    const visited = new Set<string>([world.regions[0].id]);
    const queue = [world.regions[0].id];
    while (queue.length > 0) {
      const cur = queue.shift()!;
      for (const nb of adj.get(cur) ?? []) {
        if (!visited.has(nb)) {
          visited.add(nb);
          queue.push(nb);
        }
      }
    }
    for (const r of world.regions) {
      if (!visited.has(r.id)) {
        issues.push({
          severity: 'error',
          code: 'ORPHAN_REGION',
          message: `Region '${r.id}' is disconnected from the world graph.`,
        });
      }
    }
  }

  // Validate portals
  for (const portal of world.portals) {
    for (const end of [portal.a, portal.b]) {
      if (end.regionId && !regionIds.has(end.regionId)) {
        issues.push({
          severity: 'error',
          code: 'BROKEN_PORTAL_REGION',
          message: `Portal '${portal.id}' references missing region '${end.regionId}'.`,
        });
      }
      if (end.sceneId && !sceneRegistry.has(end.sceneId)) {
        issues.push({
          severity: 'error',
          code: 'BROKEN_PORTAL_SCENE',
          message: `Portal '${portal.id}' references unregistered indoor scene '${end.sceneId}'.`,
        });
      }
    }
  }

  // Validate landmarks sit on walkable terrain (not deep water / vertical cliffs)
  const heightmap = new WorldHeightmap(world);
  for (const r of world.regions) {
    for (const lm of r.landmarks) {
      const sample = heightmap.sampleTerrain(lm.position[0], lm.position[1]);
      if (!sample.walkable) {
        issues.push({
          severity: 'warning',
          code: 'LANDMARK_UNWALKABLE',
          message: `Landmark '${lm.id}' in '${r.id}' sits on unwalkable terrain (waterDepth=${sample.waterDepthM}m, slope=${sample.slopeDeg}°).`,
        });
      }
    }
  }

  return issues;
}
