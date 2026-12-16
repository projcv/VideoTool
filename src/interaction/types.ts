import { z } from 'zod';
import type { ProceduralClipId } from '../characters/CharacterSpec';
import type { Vec3 } from '../scene3d/core/SceneDefinition';

export const InteractionActionTypeSchema = z.enum([
  // Scene actions
  'walk_to',
  'run_to',
  'stand_at',
  'sit_on',
  'stand_up',
  'lie_on',
  'lean_on',
  'enter',
  'exit',
  'open',
  'close',
  'turn_on',
  'turn_off',
  // Object actions
  'pick_up',
  'hold',
  'put_down',
  'give',
  'receive',
  'throw',
  'use',
  'touch',
  'point_at',
  'show',
  // Character-to-character actions
  'face_each_other',
  'look_at',
  'talk_to',
  'wave',
  'handshake',
  'hug',
  'high_five',
  'follow',
  'walk_together',
  'push',
  'pull',
  'react_to',
  // World traversal
  'travel_to',
]);
export type InteractionActionType = z.infer<typeof InteractionActionTypeSchema>;

export const ScriptActionSchema = z.object({
  /** Start time in seconds within the shot */
  t: z.number().min(0),
  /** Optional explicit duration in seconds */
  durationSec: z.number().positive().max(60).optional(),
  /** Actor character ID */
  actor: z.string().min(1),
  /** Action verb */
  do: InteractionActionTypeSchema,
  /** Target reference: "anchor:<id>", "prop:<id>", "portal:<id>", "landmark:<id>", or another actorId */
  target: z.string().min(1).optional(),
  /** Optional secondary item reference (e.g. for give/put_down/throw) */
  item: z.string().optional(),
  /** Optional sender actor ID for receive */
  from: z.string().optional(),
  /** Sync group identifier so dual-actor interactions align start/end timestamps */
  sync: z.string().optional(),
  /** Optional travel mode for travel_to */
  mode: z.enum(['walk', 'run', 'bicycle', 'motorbike', 'bus', 'boat', 'train']).optional(),
  /** Optional reaction mood for react_to */
  reaction: z.enum(['surprise', 'laugh', 'cry', 'nod', 'shake_head', 'shrug']).optional(),
});
export type ScriptAction = z.infer<typeof ScriptActionSchema>;

export interface PropRuntimeState {
  id: string;
  position: Vec3;
  state: 'idle' | 'closed' | 'opening' | 'open' | 'off' | 'on' | 'on_table' | 'held' | 'in_flight';
  heldByActorId?: string;
  heldHand?: 'left' | 'right';
}

export interface ActorArmIKPose {
  hand: 'left' | 'right';
  shoulderRot: number;
  forearmRot: number;
  reachable: boolean;
  distanceM: number;
  targetPropId?: string;
}

export interface ActorRuntimeState {
  actorId: string;
  position: Vec3;
  facingRad: number;
  clip: ProceduralClipId;
  activeAction?: InteractionActionType;
  occupiedAnchorId?: string;
  heldPropId?: string;
  gazeYawRad: number;
  gazePitchRad: number;
  gazeTargetId?: string;
  handReachTarget?: Vec3;
  ikArm?: ActorArmIKPose;
  activePath?: Array<{ x: number; z: number }>;
  isSitting: boolean;
  seatHeightM: number;
}

export interface InteractionValidationIssue {
  severity: 'warning' | 'error';
  code:
    | 'UNKNOWN_ACTOR'
    | 'UNKNOWN_ANCHOR'
    | 'UNKNOWN_PROP'
    | 'ANCHOR_CONFLICT'
    | 'UNMATCHED_SYNC'
    | 'TIMING_OVERFLOW';
  actionIndex: number;
  message: string;
}

export interface InteractionFrameSnapshot {
  timeSec: number;
  actors: Record<string, ActorRuntimeState>;
  props: Record<string, PropRuntimeState>;
  warnings: string[];
  suggestedCameraPreset?: 'wide' | 'medium' | 'closeup' | 'over_shoulder' | 'two_shot';
}
