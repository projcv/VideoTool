import type { WorldDefinition, WorldEdge } from '../WorldDefinition';

export type TravelMode = 'walk' | 'run' | 'bicycle' | 'motorbike' | 'bus' | 'boat' | 'train';

export const TRAVEL_SPEED_MPS: Record<TravelMode, number> = {
  walk: 1.35,
  run: 2.8,
  bicycle: 4.5,
  motorbike: 9.5,
  bus: 11.0,
  boat: 4.2,
  train: 16.0,
};

export interface PlannedWorldRoute {
  regionPath: string[];
  waypoints: Array<[number, number]>;
  distanceM: number;
  estimatedDurationSec: number;
  edgesUsed: WorldEdge[];
}

export function findLandmarkLocation(
  world: WorldDefinition,
  landmarkOrRegionId: string,
): { regionId: string; position: [number, number] } | undefined {
  for (const r of world.regions) {
    if (r.id === landmarkOrRegionId) {
      return { regionId: r.id, position: r.origin };
    }
    const lm = r.landmarks.find((l) => l.id === landmarkOrRegionId);
    if (lm) {
      return { regionId: r.id, position: lm.position };
    }
  }
  return undefined;
}

/**
 * Tier-1 hierarchical navigation planner across world regions & landmarks.
 * Uses deterministic Dijkstra shortest-path on the world edge graph.
 */
export function planWorldRoute(
  world: WorldDefinition,
  fromRef: string,
  toRef: string,
  mode: TravelMode = 'walk',
): PlannedWorldRoute | null {
  const start = findLandmarkLocation(world, fromRef);
  const goal = findLandmarkLocation(world, toRef);
  if (!start || !goal) return null;

  if (start.regionId === goal.regionId) {
    const dist = Math.hypot(goal.position[0] - start.position[0], goal.position[1] - start.position[1]);
    return {
      regionPath: [start.regionId],
      waypoints: [start.position, goal.position],
      distanceM: Number(dist.toFixed(2)),
      estimatedDurationSec: Number((dist / TRAVEL_SPEED_MPS[mode]).toFixed(2)),
      edgesUsed: [],
    };
  }

  // Build undirected weighted adjacency list between regions
  const regionMap = new Map(world.regions.map((r) => [r.id, r]));
  const adj = new Map<string, Array<{ to: string; weight: number; edge: WorldEdge; reversed: boolean }>>();

  for (const edge of world.edges) {
    const rA = regionMap.get(edge.from);
    const rB = regionMap.get(edge.to);
    if (!rA || !rB) continue;
    const w = Math.hypot(rB.origin[0] - rA.origin[0], rB.origin[1] - rA.origin[1]);
    adj.set(edge.from, [...(adj.get(edge.from) ?? []), { to: edge.to, weight: w, edge, reversed: false }]);
    adj.set(edge.to, [...(adj.get(edge.to) ?? []), { to: edge.from, weight: w, edge, reversed: true }]);
  }

  const distMap = new Map<string, number>([[start.regionId, 0]]);
  const prev = new Map<string, { node: string; edge: WorldEdge; reversed: boolean }>();
  const unvisited = new Set(world.regions.map((r) => r.id));

  while (unvisited.size > 0) {
    let cur: string | null = null;
    let bestD = Number.POSITIVE_INFINITY;
    for (const id of unvisited) {
      const d = distMap.get(id) ?? Number.POSITIVE_INFINITY;
      if (d < bestD || (d === bestD && cur !== null && id < cur)) {
        bestD = d;
        cur = id;
      }
    }
    if (!cur || !Number.isFinite(bestD)) break;
    if (cur === goal.regionId) break;
    unvisited.delete(cur);

    for (const nb of adj.get(cur) ?? []) {
      if (!unvisited.has(nb.to)) continue;
      const alt = bestD + nb.weight;
      if (alt < (distMap.get(nb.to) ?? Number.POSITIVE_INFINITY)) {
        distMap.set(nb.to, alt);
        prev.set(nb.to, { node: cur, edge: nb.edge, reversed: nb.reversed });
      }
    }
  }

  if (!prev.has(goal.regionId)) return null;

  const regionPath: string[] = [];
  const edgesUsed: WorldEdge[] = [];
  const reversedFlags: boolean[] = [];
  let cursor = goal.regionId;
  while (cursor !== start.regionId) {
    regionPath.push(cursor);
    const step = prev.get(cursor)!;
    edgesUsed.push(step.edge);
    reversedFlags.push(step.reversed);
    cursor = step.node;
  }
  regionPath.push(start.regionId);
  regionPath.reverse();
  edgesUsed.reverse();
  reversedFlags.reverse();

  const waypoints: Array<[number, number]> = [start.position];
  edgesUsed.forEach((edge, i) => {
    if (edge.route && edge.route.length > 0) {
      const pts = reversedFlags[i] ? [...edge.route].reverse() : edge.route;
      waypoints.push(...pts);
    } else {
      const nextReg = regionMap.get(regionPath[i + 1]);
      if (nextReg) waypoints.push(nextReg.origin);
    }
  });
  waypoints.push(goal.position);

  let totalDist = 0;
  for (let i = 0; i < waypoints.length - 1; i += 1) {
    totalDist += Math.hypot(waypoints[i + 1][0] - waypoints[i][0], waypoints[i + 1][1] - waypoints[i][1]);
  }

  return {
    regionPath,
    waypoints,
    distanceM: Number(totalDist.toFixed(2)),
    estimatedDurationSec: Number((totalDist / TRAVEL_SPEED_MPS[mode]).toFixed(2)),
    edgesUsed,
  };
}
