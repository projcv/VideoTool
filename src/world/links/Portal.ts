import type { TimeOfDay } from '../../shared/schemas';
import type { PortalAnchorRef, WorldDefinition, WorldPortal } from '../WorldDefinition';
import { worldHourToTimeOfDay } from './Transitions';

export interface PortalTraversalResult {
  portal: WorldPortal;
  from: PortalAnchorRef;
  to: PortalAnchorRef;
  syncedTimeOfDay: TimeOfDay;
}

export function findPortalById(world: WorldDefinition, portalId: string): WorldPortal | undefined {
  return world.portals.find((p) => p.id === portalId);
}

/**
 * Resolves bidirectional traversal across a portal (e.g., village outdoor house_01_door <-> indoor living-room)
 * while synchronizing indoor lighting with the current continuous outdoor world hour.
 */
export function resolvePortalTraversal(
  world: WorldDefinition,
  portalId: string,
  currentlyInSceneId: string | undefined,
  currentHour24: number,
): PortalTraversalResult | undefined {
  const portal = findPortalById(world, portalId);
  if (!portal) return undefined;

  const isAtB =
    currentlyInSceneId !== undefined && portal.b.sceneId === currentlyInSceneId;

  return {
    portal,
    from: isAtB ? portal.b : portal.a,
    to: isAtB ? portal.a : portal.b,
    syncedTimeOfDay: worldHourToTimeOfDay(currentHour24),
  };
}
