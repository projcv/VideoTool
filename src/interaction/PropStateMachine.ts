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
  action: 'open' | 'close' | 'turn_on' | 'turn_off' | 'pick_up' | 'put_down' | 'give' | 'throw' | 'use' | 'touch',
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
    case 'use':
    case 'touch':
      if (prop.state === 'closed') {
        return { ...prop, state: (options?.progress01 ?? 1) < 0.85 ? 'opening' : 'open' };
      }
      if (prop.state === 'on') {
        return { ...prop, state: 'on' };
      }
      return { ...prop, state: 'on' };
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

export type PropVisualLightState = 'idle' | 'active' | 'on' | 'off' | 'powered' | 'open' | 'closed' | PropRuntimeState['state'];

const EMITTING_STATES = new Set<string>(['active', 'on', 'powered']);

/**
 * Returns true when a prop's logical state or explicit glow flag should emit light
 * into the surrounding 3D diorama scene (e.g. lamp switched on, screen powered, plasma active).
 */
export function isPropEmittingLight(
  state?: PropVisualLightState,
  explicitGlow?: boolean,
): boolean {
  if (state === 'off' || state === 'closed') return false;
  if (state && EMITTING_STATES.has(state)) return true;
  return Boolean(explicitGlow);
}

/**
 * Compute deterministic dynamic PointLight intensity & selective bloom boost
 * coupled to active/powered prop states when `pack.engine.dynamicPropLight` is enabled.
 */
export function computeDynamicPropLightIntensity(params: {
  state?: PropVisualLightState;
  explicitGlow?: boolean;
  dynamicPropLightEnabled: boolean;
  timeSec?: number;
}): { emitting: boolean; lightIntensity: number; bloomBoost: number } {
  const emitting = isPropEmittingLight(params.state, params.explicitGlow);
  if (!emitting) {
    return { emitting: false, lightIntensity: 0, bloomBoost: 0 };
  }
  const t = params.timeSec ?? 0;
  const breathe = 0.94 + 0.08 * Math.sin(t * 4.5);
  const stateBoost = params.state === 'powered' ? 1.45 : params.state === 'active' || params.state === 'on' ? 1.3 : 1.15;
  if (!params.dynamicPropLightEnabled) {
    return {
      emitting: true,
      lightIntensity: Number((0.95 * breathe).toFixed(3)),
      bloomBoost: 0,
    };
  }
  return {
    emitting: true,
    lightIntensity: Number((stateBoost * breathe).toFixed(3)),
    bloomBoost: params.state === 'powered' ? 0.24 : 0.16,
  };
}

