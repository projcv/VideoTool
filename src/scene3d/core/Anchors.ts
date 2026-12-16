import type { AnchorKind, SceneAnchor, Vec3 } from './SceneDefinition';

export interface AnchorOccupancyState {
  /** Map from anchorId -> actorId currently occupying the anchor */
  occupiedBy: Map<string, string>;
}

export function createAnchorOccupancyState(): AnchorOccupancyState {
  return { occupiedBy: new Map() };
}

export function isAnchorOccupied(
  state: AnchorOccupancyState,
  anchorId: string,
  ignoreActorId?: string,
): boolean {
  const holder = state.occupiedBy.get(anchorId);
  if (!holder) return false;
  return holder !== ignoreActorId;
}

export function occupyAnchor(
  state: AnchorOccupancyState,
  anchorId: string,
  actorId: string,
): boolean {
  const existing = state.occupiedBy.get(anchorId);
  if (existing && existing !== actorId) {
    return false;
  }
  // Release any previous anchor held by this actor
  for (const [id, holder] of state.occupiedBy.entries()) {
    if (holder === actorId && id !== anchorId) {
      state.occupiedBy.delete(id);
    }
  }
  state.occupiedBy.set(anchorId, actorId);
  return true;
}

export function releaseActorAnchors(state: AnchorOccupancyState, actorId: string): void {
  for (const [id, holder] of state.occupiedBy.entries()) {
    if (holder === actorId) {
      state.occupiedBy.delete(id);
    }
  }
}

export function findAnchorById(
  anchors: readonly SceneAnchor[],
  anchorId: string,
): SceneAnchor | undefined {
  return anchors.find((a) => a.id === anchorId);
}

/**
 * Finds the nearest unoccupied anchor matching optional kind and tags.
 * Guarantees deterministic tie-breaking by anchor ID.
 */
export function findNearestAvailableAnchor(
  anchors: readonly SceneAnchor[],
  origin: Vec3,
  occupancy: AnchorOccupancyState,
  options?: {
    kind?: AnchorKind;
    tag?: string;
    actorId?: string;
  },
): SceneAnchor | undefined {
  const candidates = anchors.filter((anchor) => {
    if (options?.kind && anchor.kind !== options.kind) return false;
    if (options?.tag && !anchor.tags.includes(options.tag)) return false;
    if (isAnchorOccupied(occupancy, anchor.id, options?.actorId)) return false;
    return true;
  });

  if (candidates.length === 0) return undefined;

  candidates.sort((a, b) => {
    const da = (a.position[0] - origin[0]) ** 2 + (a.position[2] - origin[2]) ** 2;
    const db = (b.position[0] - origin[0]) ** 2 + (b.position[2] - origin[2]) ** 2;
    if (Math.abs(da - db) > 1e-6) return da - db;
    return a.id.localeCompare(b.id);
  });

  return candidates[0];
}

/**
 * Canonical 4-category semantic classification for scene anchors:
 * - `stand`: walkable floor spot (y = 0, >= 0.25m furniture clearance)
 * - `sit`: sofa/chair/bench (requires seatHeight, strictly enforces sitting pose)
 * - `behind_surface`: standing at y = 0 behind a desk/table/counter facing across it
 * - `prop_surface`: tabletop/shelf/pedestal strictly reserved for props (NEVER characters)
 */
export type SemanticAnchorType = 'stand' | 'sit' | 'behind_surface' | 'prop_surface';

export function classifySemanticAnchorType(
  kind: AnchorKind | 'read' | 'board' | 'behind_surface' | 'prop_surface',
): SemanticAnchorType {
  switch (kind) {
    case 'sit':
    case 'lie':
      return 'sit';
    case 'behind_surface':
      return 'behind_surface';
    case 'prop_surface':
    case 'place_on':
    case 'hold':
      return 'prop_surface';
    case 'stand':
    case 'lean':
    case 'use':
    case 'read':
    case 'look_at':
    case 'enter':
    case 'exit':
    case 'board':
    default:
      return 'stand';
  }
}

export function isCharacterEligibleAnchorKind(
  kind: AnchorKind | 'read' | 'board' | 'behind_surface' | 'prop_surface',
): boolean {
  return classifySemanticAnchorType(kind) !== 'prop_surface' && kind !== 'look_at';
}

