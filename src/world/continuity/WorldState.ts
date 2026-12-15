import type { Vec3 } from '../../scene3d/core/SceneDefinition';
import type { WorldDefinition, WorldWeatherSpec } from '../WorldDefinition';
import { resolvePortalTraversal } from '../links/Portal';

export interface ActorContinuityState {
  actorId: string;
  regionId: string;
  indoorSceneId?: string;
  position: Vec3;
  facingRad: number;
  outfitId: string;
  heldItemIds: string[];
  vehicleId?: string;
}

export interface WorldState {
  worldId: string;
  hour24: number;
  weather: WorldWeatherSpec;
  actors: Record<string, ActorContinuityState>;
  propStates: Record<string, string>;
}

export interface ContinuityWarning {
  shotFrom: string;
  shotTo: string;
  actorId: string;
  code: 'UNEXPLAINED_ITEM_DROP' | 'OUTFIT_JUMP' | 'IMPOSSIBLE_TELEPORT';
  message: string;
}

export function createInitialWorldState(
  world: WorldDefinition,
  actors: readonly ActorContinuityState[],
): WorldState {
  const actorMap: Record<string, ActorContinuityState> = {};
  for (const a of actors) {
    actorMap[a.actorId] = {
      ...a,
      position: [...a.position] as Vec3,
      heldItemIds: [...a.heldItemIds],
    };
  }
  return {
    worldId: world.id,
    hour24: world.timeOfDay.start,
    weather: { ...world.weather },
    actors: actorMap,
    propStates: {},
  };
}

/**
 * Pure transition stepping an actor through a portal while preserving outfit, held items,
 * prop states, weather, and world clock.
 */
export function applyPortalToWorldState(
  world: WorldDefinition,
  state: WorldState,
  actorId: string,
  portalId: string,
  returnOutdoorPos?: Vec3,
): { nextState: WorldState; syncedTimeOfDay: 'day' | 'sunset' | 'night' } | null {
  const actor = state.actors[actorId];
  if (!actor) return null;

  const traversal = resolvePortalTraversal(world, portalId, actor.indoorSceneId, state.hour24);
  if (!traversal) return null;

  const enteringIndoor = Boolean(traversal.to.sceneId);
  const nextActor: ActorContinuityState = {
    ...actor,
    regionId: traversal.to.regionId ?? actor.regionId,
    indoorSceneId: enteringIndoor ? traversal.to.sceneId : undefined,
    position: enteringIndoor ? [0, 0, 0.3] : (returnOutdoorPos ?? actor.position),
    heldItemIds: [...actor.heldItemIds],
  };

  return {
    nextState: {
      ...state,
      actors: {
        ...state.actors,
        [actorId]: nextActor,
      },
    },
    syncedTimeOfDay: traversal.syncedTimeOfDay,
  };
}

/**
 * Validates continuity across consecutive shots (flagging unexplained dropped held items,
 * sudden outfit jumps, or impossible teleportation without a time cut/portal).
 */
export function validateWorldContinuity(
  shots: ReadonlyArray<{
    shotId: string;
    state: WorldState;
    hasTimeCut?: boolean;
    usedPortal?: boolean;
    durationSec?: number;
  }>,
): ContinuityWarning[] {
  const warnings: ContinuityWarning[] = [];

  for (let i = 1; i < shots.length; i += 1) {
    const prev = shots[i - 1];
    const curr = shots[i];
    if (curr.hasTimeCut) continue;

    for (const actorId of Object.keys(prev.state.actors)) {
      const aPrev = prev.state.actors[actorId];
      const aCurr = curr.state.actors[actorId];
      if (!aCurr) continue;

      for (const item of aPrev.heldItemIds) {
        if (!aCurr.heldItemIds.includes(item)) {
          warnings.push({
            shotFrom: prev.shotId,
            shotTo: curr.shotId,
            actorId,
            code: 'UNEXPLAINED_ITEM_DROP',
            message: `Actor '${actorId}' held '${item}' in ${prev.shotId} but lost it in ${curr.shotId} without a put_down/give action.`,
          });
        }
      }

      if (aPrev.outfitId !== aCurr.outfitId) {
        warnings.push({
          shotFrom: prev.shotId,
          shotTo: curr.shotId,
          actorId,
          code: 'OUTFIT_JUMP',
          message: `Actor '${actorId}' changed outfit from '${aPrev.outfitId}' to '${aCurr.outfitId}' without a time cut.`,
        });
      }

      if (!curr.usedPortal && !aPrev.indoorSceneId && !aCurr.indoorSceneId) {
        const dist = Math.hypot(
          aCurr.position[0] - aPrev.position[0],
          aCurr.position[2] - aPrev.position[2],
        );
        const maxPossibleM = Math.max(25, (curr.durationSec ?? 5) * 18);
        if (dist > maxPossibleM) {
          warnings.push({
            shotFrom: prev.shotId,
            shotTo: curr.shotId,
            actorId,
            code: 'IMPOSSIBLE_TELEPORT',
            message: `Actor '${actorId}' moved ${dist.toFixed(1)}m between ${prev.shotId} and ${curr.shotId} without a travel transition or time cut.`,
          });
        }
      }
    }
  }

  return warnings;
}
