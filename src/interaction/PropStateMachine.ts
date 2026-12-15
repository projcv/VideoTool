import type { Vec3 } from '../scene3d/core/SceneDefinition';
import type { PropRuntimeState } from './types';

export function createInitialPropStates(
  props: ReadonlyArray<{ id: string; position: Vec3; initialState?: PropRuntimeState['state'] }>,
): Record<string, PropRuntimeState> {
  const map: Record<string, PropRuntimeState> = {};
  for (const p of props) {
    map[p.id] = {
      id: p.id,
      position: [...p.position] as Vec3,
      state: p.initialState ?? 'idle',
    };
  }
  return map;
}

export function transitionPropState(
  prop: PropRuntimeState,
  action: 'open' | 'close' | 'turn_on' | 'turn_off' | 'pick_up' | 'put_down' | 'give' | 'throw',
  options?: {
    actorId?: string;
    hand?: 'left' | 'right';
    targetPos?: Vec3;
    progress01?: number;
  },
): PropRuntimeState {
  switch (action) {
    case 'open':
      return {
        ...prop,
        state: (options?.progress01 ?? 1) < 0.85 ? 'opening' : 'open',
      };
    case 'close':
      return { ...prop, state: 'closed' };
    case 'turn_on':
      return { ...prop, state: 'on' };
    case 'turn_off':
      return { ...prop, state: 'off' };
    case 'pick_up':
    case 'give':
      return {
        ...prop,
        state: 'held',
        heldByActorId: options?.actorId,
        heldHand: options?.hand ?? 'right',
        position: options?.targetPos ? ([...options.targetPos] as Vec3) : prop.position,
      };
    case 'put_down':
      return {
        ...prop,
        state: 'on_table',
        heldByActorId: undefined,
        heldHand: undefined,
        position: options?.targetPos ? ([...options.targetPos] as Vec3) : prop.position,
      };
    case 'throw':
      return {
        ...prop,
        state: (options?.progress01 ?? 1) < 1 ? 'in_flight' : 'idle',
        heldByActorId: undefined,
        heldHand: undefined,
        position: options?.targetPos ? ([...options.targetPos] as Vec3) : prop.position,
      };
  }
}
