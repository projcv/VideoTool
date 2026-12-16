import {
  createAnchorOccupancyState,
  findAnchorById,
  findNearestAvailableAnchor,
  occupyAnchor,
  releaseActorAnchors,
} from '../scene3d/core/Anchors';
import type { SceneDefinition, Vec3 } from '../scene3d/core/SceneDefinition';
import { WalkableMap, type Point2D } from '../scene3d/core/WalkableMap';
import { solveGazeAngles } from './GazeController';
import {
  evaluateThrowTrajectory,
  resolveCapsuleAabbCollision,
  solveCharacterArmReach2D,
} from './InverseKinematics';
import { createInitialPropStates, transitionPropState } from './PropStateMachine';
import {
  InteractionActionTypeSchema,
  type ActorRuntimeState,
  type InteractionFrameSnapshot,
  type InteractionValidationIssue,
  type PropRuntimeState,
  type ScriptAction,
} from './types';

export interface InteractionActorSpawn {
  actorId: string;
  anchorId?: string;
  position?: Vec3;
  facingRad?: number;
  heightM?: number;
}

export interface InteractionPropInit {
  id: string;
  position: Vec3;
  holdable?: boolean;
  initialState?: PropRuntimeState['state'];
}

export type InteractionActionInput = Omit<ScriptAction, 'do'> & { do: string };

export interface InteractionEvaluationContext {
  scene: SceneDefinition;
  actors: readonly InteractionActorSpawn[];
  props?: readonly InteractionPropInit[];
  actions: readonly InteractionActionInput[];
  dialogue?: ReadonlyArray<{ speaker: string; startSec: number; endSec: number; emotion?: string }>;
}

const WALK_SPEED_MPS = 1.25;
const RUN_SPEED_MPS = 2.6;
const PERSONAL_SPACE_M = 0.55;

function stripPrefix(ref: string | undefined, prefix: string): string | undefined {
  if (!ref) return undefined;
  return ref.startsWith(prefix) ? ref.slice(prefix.length) : ref;
}

function samplePolyline(points: readonly Point2D[], progress01: number): { pos: Point2D; facingRad: number } {
  if (points.length === 0) return { pos: { x: 0, z: 0 }, facingRad: 0 };
  if (points.length === 1) return { pos: points[0], facingRad: 0 };

  const segLens: number[] = [];
  let totalLen = 0;
  for (let i = 0; i < points.length - 1; i += 1) {
    const len = Math.hypot(points[i + 1].x - points[i].x, points[i + 1].z - points[i].z);
    segLens.push(len);
    totalLen += len;
  }

  if (totalLen < 1e-5) {
    return { pos: points[points.length - 1], facingRad: 0 };
  }

  const targetDist = Math.max(0, Math.min(1, progress01)) * totalLen;
  let accum = 0;
  for (let i = 0; i < segLens.length; i += 1) {
    const segLen = segLens[i];
    if (accum + segLen >= targetDist || i === segLens.length - 1) {
      const localT = segLen > 1e-5 ? (targetDist - accum) / segLen : 1;
      const a = points[i];
      const b = points[i + 1];
      return {
        pos: {
          x: a.x + (b.x - a.x) * localT,
          z: a.z + (b.z - a.z) * localT,
        },
        facingRad: Math.atan2(b.x - a.x, b.z - a.z),
      };
    }
    accum += segLen;
  }

  const last = points[points.length - 1];
  return { pos: last, facingRad: 0 };
}

/**
 * Infers natural talk_to / look_at turn-taking actions from dialogue lines when a shot
 * does not explicitly specify `actions`, keeping characters expressive and alive.
 */
export function inferActionsFromDialogue(
  actorIds: readonly string[],
  dialogue: ReadonlyArray<{ speaker: string; startSec: number; endSec: number }>,
): ScriptAction[] {
  const inferred: ScriptAction[] = [];
  for (const line of dialogue) {
    const listeners = actorIds.filter((id) => id !== line.speaker);
    const primaryListener = listeners[0];
    if (primaryListener) {
      inferred.push({
        t: line.startSec,
        durationSec: Math.max(0.4, line.endSec - line.startSec),
        actor: line.speaker,
        do: 'talk_to',
        target: primaryListener,
      });
      for (const listener of listeners) {
        inferred.push({
          t: line.startSec,
          durationSec: Math.max(0.4, line.endSec - line.startSec),
          actor: listener,
          do: 'look_at',
          target: line.speaker,
        });
      }
    }
  }
  return inferred;
}

/**
 * Deterministic frame-level InteractionSystem evaluator.
 * Calling this function twice with identical inputs & timeSec ALWAYS produces bit-identical output.
 */
export function evaluateInteractionsAtTime(
  context: InteractionEvaluationContext,
  timeSec: number,
): InteractionFrameSnapshot {
  const tNow = Math.max(0, timeSec);
  const warnings: string[] = [];
  const walkableMap = new WalkableMap(context.scene.walkable);
  const occupancy = createAnchorOccupancyState();

  // Initialize actor runtime states from anchors or fallback positions
  const actors: Record<string, ActorRuntimeState> = {};
  const actorHeights: Record<string, number> = {};

  for (let idx = 0; idx < context.actors.length; idx += 1) {
    const spawn = context.actors[idx];
    actorHeights[spawn.actorId] = spawn.heightM ?? 1.7;
    let anchor = spawn.anchorId ? findAnchorById(context.scene.anchors, spawn.anchorId) : undefined;
    if (anchor && !occupyAnchor(occupancy, anchor.id, spawn.actorId)) {
      const fallback = findNearestAvailableAnchor(context.scene.anchors, anchor.position, occupancy, {
        kind: anchor.kind,
        actorId: spawn.actorId,
      });
      warnings.push(
        `Anchor '${anchor.id}' already occupied; auto-reassigned '${spawn.actorId}' to '${fallback?.id ?? 'free floor'}'.`,
      );
      anchor = fallback;
      if (anchor) occupyAnchor(occupancy, anchor.id, spawn.actorId);
    } else if (anchor) {
      occupyAnchor(occupancy, anchor.id, spawn.actorId);
    }

    const pos: Vec3 = spawn.position
      ? ([...spawn.position] as Vec3)
      : anchor
        ? ([...anchor.position] as Vec3)
        : [idx * 1.1 - (context.actors.length - 1) * 0.55, 0, 0.3];

    const isSit = anchor?.kind === 'sit';
    actors[spawn.actorId] = {
      actorId: spawn.actorId,
      position: pos,
      facingRad: spawn.facingRad ?? anchor?.facingRad ?? 0,
      clip: isSit ? 'sit' : 'idle',
      occupiedAnchorId: anchor?.id,
      gazeYawRad: 0,
      gazePitchRad: 0,
      isSitting: isSit,
      seatHeightM: isSit ? (anchor?.surfaceHeightM ?? 0.45) : 0,
    };
  }

  // Initialize prop states
  const props = createInitialPropStates(
    (context.props ?? []).map((p) => ({
      id: p.id,
      position: p.position,
      initialState: p.initialState,
    })),
  );

  // Merge explicit actions with inferred dialogue gaze/talk actions if no explicit actions given
  const effectiveActions: readonly InteractionActionInput[] =
    context.actions.length > 0
      ? context.actions
      : context.dialogue
        ? inferActionsFromDialogue(
            context.actors.map((a) => a.actorId),
            context.dialogue,
          )
        : [];

  // Pre-compute sync group timings so paired actions (give/receive, handshake, hug) start & finish together
  const syncDurationMap = new Map<string, number>();
  for (const act of effectiveActions) {
    if (!act.sync) continue;
    const dur = act.durationSec ?? 1.2;
    syncDurationMap.set(act.sync, Math.max(syncDurationMap.get(act.sync) ?? 0, dur));
  }

  // Sort actions deterministically by start time t
  const sortedActions = [...effectiveActions].sort((a, b) => a.t - b.t);
  let suggestedCameraPreset: InteractionFrameSnapshot['suggestedCameraPreset'];

  for (const action of sortedActions) {
    if (action.t > tNow) continue;
    const actor = actors[action.actor];
    if (!actor) continue;

    const elapsed = tNow - action.t;
    const defaultDur = action.sync ? (syncDurationMap.get(action.sync) ?? 1.2) : (action.durationSec ?? 1.5);

    switch (action.do) {
      case 'walk_to':
      case 'run_to': {
        const anchorId = stripPrefix(action.target, 'anchor:');
        const targetAnchor = anchorId ? findAnchorById(context.scene.anchors, anchorId) : undefined;
        const targetActor = action.target ? actors[action.target] : undefined;
        const goalPt: Point2D = targetAnchor
          ? { x: targetAnchor.position[0], z: targetAnchor.position[2] }
          : targetActor
            ? { x: targetActor.position[0] - 0.7, z: targetActor.position[2] }
            : { x: actor.position[0], z: actor.position[2] };

        const path = walkableMap.findPath({ x: actor.position[0], z: actor.position[2] }, goalPt);
        let pathLen = 0;
        for (let i = 0; i < path.length - 1; i += 1) {
          pathLen += Math.hypot(path[i + 1].x - path[i].x, path[i + 1].z - path[i].z);
        }

        const speed = action.do === 'run_to' ? RUN_SPEED_MPS : WALK_SPEED_MPS;
        const travelDur = action.durationSec ?? Math.max(0.25, pathLen / speed);
        const progress = Math.min(1, elapsed / travelDur);
        const sampled = samplePolyline(path, progress);

        releaseActorAnchors(occupancy, actor.actorId);
        actor.occupiedAnchorId = undefined;
        actor.isSitting = false;
        actor.seatHeightM = 0;
        actor.position = [sampled.pos.x, 0, sampled.pos.z];
        actor.facingRad = progress >= 1 && targetAnchor ? targetAnchor.facingRad : sampled.facingRad;
        actor.activePath = path;
        actor.activeAction = action.do;
        actor.clip = progress < 1 ? (action.do === 'run_to' ? 'run' : 'walk') : 'idle';
        break;
      }

      case 'sit_on': {
        const anchorId = stripPrefix(action.target, 'anchor:');
        let anchor = anchorId ? findAnchorById(context.scene.anchors, anchorId) : undefined;
        if (anchor && !occupyAnchor(occupancy, anchor.id, actor.actorId)) {
          const alt = findNearestAvailableAnchor(context.scene.anchors, anchor.position, occupancy, {
            kind: 'sit',
            actorId: actor.actorId,
          });
          warnings.push(`Seat anchor '${anchor.id}' occupied; '${actor.actorId}' auto-fallback to '${alt?.id ?? 'stand'}'.`);
          anchor = alt;
          if (anchor) occupyAnchor(occupancy, anchor.id, actor.actorId);
        } else if (anchor) {
          occupyAnchor(occupancy, anchor.id, actor.actorId);
        }
        if (anchor) {
          actor.position = [anchor.position[0], 0, anchor.position[2]];
          actor.facingRad = anchor.facingRad;
          actor.occupiedAnchorId = anchor.id;
          actor.isSitting = true;
          actor.seatHeightM = anchor.surfaceHeightM ?? 0.45;
          actor.clip = 'sit';
          actor.activeAction = 'sit_on';
        }
        break;
      }

      case 'stand_up':
      case 'stand_at': {
        const anchorId = stripPrefix(action.target, 'anchor:');
        const anchor = anchorId ? findAnchorById(context.scene.anchors, anchorId) : undefined;
        releaseActorAnchors(occupancy, actor.actorId);
        if (anchor && occupyAnchor(occupancy, anchor.id, actor.actorId)) {
          actor.position = [anchor.position[0], 0, anchor.position[2]];
          actor.facingRad = anchor.facingRad;
          actor.occupiedAnchorId = anchor.id;
        }
        actor.isSitting = false;
        actor.seatHeightM = 0;
        actor.clip = 'idle';
        actor.activeAction = action.do;
        break;
      }

      case 'pick_up':
      case 'hold': {
        const propId = stripPrefix(action.target ?? action.item, 'prop:');
        if (propId && props[propId]) {
          const origPropPos: Vec3 = [...props[propId].position] as Vec3;
          const handPos: Vec3 = [
            actor.position[0] + Math.sin(actor.facingRad) * 0.34,
            actor.position[1] + actorHeights[actor.actorId] * 0.56,
            actor.position[2] + Math.cos(actor.facingRad) * 0.34,
          ];
          const reachTarget = elapsed < Math.min(0.45, defaultDur * 0.4) ? origPropPos : handPos;
          const ik = solveCharacterArmReach2D({
            actorWorldPos: actor.position,
            actorHeightM: actorHeights[actor.actorId],
            facingRad: actor.facingRad,
            targetWorldPos: reachTarget,
            hand: 'right',
          });
          actor.ikArm = {
            hand: 'right',
            shoulderRot: ik.shoulderRot,
            forearmRot: ik.forearmRot,
            reachable: ik.reachable,
            distanceM: ik.distanceM,
            targetPropId: propId,
          };
          const eyePos: Vec3 = [actor.position[0], actorHeights[actor.actorId] * 0.9, actor.position[2]];
          const gaze = solveGazeAngles(eyePos, actor.facingRad, reachTarget, Math.min(1, elapsed / 0.25 + 0.35));
          actor.gazeYawRad = gaze.yawRad;
          actor.gazePitchRad = gaze.pitchRad;
          actor.gazeTargetId = `prop:${propId}`;

          props[propId] = transitionPropState(props[propId], 'pick_up', {
            actorId: actor.actorId,
            hand: 'right',
            targetPos: handPos,
          });
          actor.heldPropId = propId;
          actor.handReachTarget = reachTarget;
          actor.activeAction = action.do;
          if (elapsed <= defaultDur) {
            suggestedCameraPreset = 'closeup';
          }
        }
        break;
      }

      case 'put_down': {
        const propId = stripPrefix(action.item, 'prop:') ?? actor.heldPropId;
        const anchorId = stripPrefix(action.target, 'anchor:');
        const anchor = anchorId ? findAnchorById(context.scene.anchors, anchorId) : undefined;
        if (propId && props[propId]) {
          const dropPos: Vec3 = anchor
            ? [anchor.position[0], anchor.surfaceHeightM ?? anchor.position[1], anchor.position[2]]
            : [actor.position[0] + 0.4, 0.45, actor.position[2]];
          props[propId] = transitionPropState(props[propId], 'put_down', { targetPos: dropPos });
          actor.heldPropId = undefined;
          actor.activeAction = 'put_down';
        }
        break;
      }

      case 'give': {
        const receiver = action.target ? actors[action.target] : undefined;
        const propId = stripPrefix(action.item, 'prop:') ?? actor.heldPropId;
        if (receiver && propId && props[propId]) {
          const progress = Math.min(1, elapsed / Math.max(0.25, defaultDur));
          const midX = (actor.position[0] + receiver.position[0]) * 0.5;
          const midZ = (actor.position[2] + receiver.position[2]) * 0.5;
          actor.facingRad = Math.atan2(receiver.position[0] - actor.position[0], receiver.position[2] - actor.position[2]);
          if (progress >= 0.5) {
            const rxHand: Vec3 = [
              receiver.position[0] + Math.sin(receiver.facingRad) * 0.32,
              actorHeights[receiver.actorId] * 0.56,
              receiver.position[2] + Math.cos(receiver.facingRad) * 0.32,
            ];
            props[propId] = transitionPropState(props[propId], 'give', {
              actorId: receiver.actorId,
              hand: 'right',
              targetPos: rxHand,
            });
            actor.heldPropId = undefined;
            receiver.heldPropId = propId;
          } else {
            props[propId].position = [midX, 1.0, midZ];
          }
          actor.handReachTarget = [midX, 1.0, midZ];
          actor.activeAction = 'give';
          suggestedCameraPreset = 'two_shot';
        }
        break;
      }

      case 'receive': {
        const sender = action.from ? actors[action.from] : undefined;
        if (sender) {
          actor.facingRad = Math.atan2(sender.position[0] - actor.position[0], sender.position[2] - actor.position[2]);
          actor.activeAction = 'receive';
          suggestedCameraPreset = 'two_shot';
        }
        break;
      }

      case 'throw': {
        const propId = stripPrefix(action.item, 'prop:') ?? actor.heldPropId;
        const targetAnchor = action.target
          ? findAnchorById(context.scene.anchors, stripPrefix(action.target, 'anchor:') ?? '')
          : undefined;
        if (propId && props[propId]) {
          const progress = Math.min(1, elapsed / Math.max(0.4, defaultDur));
          const startPos: Vec3 = [actor.position[0], actorHeights[actor.actorId] * 0.72, actor.position[2]];
          const endPos: Vec3 = targetAnchor
            ? [targetAnchor.position[0], targetAnchor.position[1] + 0.1, targetAnchor.position[2]]
            : [actor.position[0] + Math.sin(actor.facingRad) * 2.2, 0.1, actor.position[2] + Math.cos(actor.facingRad) * 2.2];
          const pos = evaluateThrowTrajectory(startPos, endPos, progress, 0.9);
          props[propId] = transitionPropState(props[propId], 'throw', { targetPos: pos, progress01: progress });
          actor.heldPropId = undefined;
          actor.activeAction = 'throw';
        }
        break;
      }

      case 'open':
      case 'close':
      case 'turn_on':
      case 'turn_off':
      case 'use':
      case 'touch': {
        const propId = stripPrefix(action.target ?? action.item, 'prop:');
        if (propId && props[propId]) {
          const targetPos: Vec3 = [...props[propId].position] as Vec3;
          const progress = Math.min(1, elapsed / Math.max(0.2, defaultDur));
          props[propId] = transitionPropState(props[propId], action.do, { progress01: progress });
          const ik = solveCharacterArmReach2D({
            actorWorldPos: actor.position,
            actorHeightM: actorHeights[actor.actorId],
            facingRad: actor.facingRad,
            targetWorldPos: targetPos,
            hand: 'right',
          });
          actor.handReachTarget = targetPos;
          actor.ikArm = {
            hand: 'right',
            shoulderRot: ik.shoulderRot,
            forearmRot: ik.forearmRot,
            reachable: ik.reachable,
            distanceM: ik.distanceM,
            targetPropId: propId,
          };
          const eyePos: Vec3 = [actor.position[0], actorHeights[actor.actorId] * 0.9, actor.position[2]];
          const gaze = solveGazeAngles(eyePos, actor.facingRad, targetPos, Math.min(1, elapsed / 0.25 + 0.4));
          actor.gazeYawRad = gaze.yawRad;
          actor.gazePitchRad = gaze.pitchRad;
          actor.gazeTargetId = `prop:${propId}`;
          actor.activeAction = action.do;
        }
        break;
      }

      case 'lean_on': {
        const anchorId = stripPrefix(action.target, 'anchor:');
        const anchor = anchorId ? findAnchorById(context.scene.anchors, anchorId) : undefined;
        if (anchor && occupyAnchor(occupancy, anchor.id, actor.actorId)) {
          actor.position = [anchor.position[0], 0, anchor.position[2]];
          actor.facingRad = anchor.facingRad;
          actor.occupiedAnchorId = anchor.id;
        }
        actor.isSitting = false;
        actor.seatHeightM = 0;
        actor.clip = 'idle';
        actor.activeAction = 'lean_on';
        break;
      }

      case 'look_at':
      case 'talk_to':
      case 'face_each_other':
      case 'handshake':
      case 'hug':
      case 'high_five': {
        const other = action.target ? actors[action.target] : undefined;
        const propId = !other ? stripPrefix(action.target, 'prop:') : undefined;
        const targetProp = propId ? props[propId] : undefined;
        const targetAnchor = !other && !targetProp && action.target
          ? findAnchorById(context.scene.anchors, stripPrefix(action.target, 'anchor:') ?? '')
          : undefined;
        const targetPos: Vec3 | undefined = other
          ? [other.position[0], actorHeights[other.actorId] * 0.88, other.position[2]]
          : targetProp
            ? [...targetProp.position] as Vec3
            : targetAnchor
              ? [targetAnchor.position[0], targetAnchor.position[1] + 1.2, targetAnchor.position[2]]
              : undefined;

        if (targetPos) {
          if (action.do !== 'look_at') {
            actor.facingRad = Math.atan2(targetPos[0] - actor.position[0], targetPos[2] - actor.position[2]);
          }
          if (other && action.do === 'face_each_other') {
            other.facingRad = Math.atan2(actor.position[0] - other.position[0], actor.position[2] - other.position[2]);
          }
          const eyePos: Vec3 = [actor.position[0], actorHeights[actor.actorId] * 0.9, actor.position[2]];
          const gaze = solveGazeAngles(eyePos, actor.facingRad, targetPos, Math.min(1, elapsed / 0.35 + 0.35));
          actor.gazeYawRad = gaze.yawRad;
          actor.gazePitchRad = gaze.pitchRad;
          actor.gazeTargetId = action.target;
        }

        if (elapsed <= defaultDur) {
          if (action.do === 'talk_to') actor.clip = 'talk';
          else if (action.do === 'handshake' || action.do === 'high_five') {
            actor.clip = 'point';
            suggestedCameraPreset = 'two_shot';
          } else if (action.do === 'hug') {
            actor.clip = 'wave';
            suggestedCameraPreset = 'two_shot';
          }
        }
        actor.activeAction = action.do;
        break;
      }

      case 'wave':
        if (elapsed <= defaultDur) actor.clip = 'wave';
        actor.activeAction = 'wave';
        break;

      case 'point_at':
      case 'show': {
        const propId = stripPrefix(action.target ?? action.item, 'prop:');
        const targetProp = propId ? props[propId] : undefined;
        const targetAnchor = !targetProp && action.target
          ? findAnchorById(context.scene.anchors, stripPrefix(action.target, 'anchor:') ?? '')
          : undefined;
        const targetPos: Vec3 | undefined = targetProp
          ? ([...targetProp.position] as Vec3)
          : targetAnchor
            ? [targetAnchor.position[0], targetAnchor.position[1] + 1.0, targetAnchor.position[2]]
            : undefined;
        if (targetPos) {
          const ik = solveCharacterArmReach2D({
            actorWorldPos: actor.position,
            actorHeightM: actorHeights[actor.actorId],
            facingRad: actor.facingRad,
            targetWorldPos: targetPos,
            hand: 'right',
          });
          actor.handReachTarget = targetPos;
          actor.ikArm = {
            hand: 'right',
            shoulderRot: ik.shoulderRot,
            forearmRot: ik.forearmRot,
            reachable: ik.reachable,
            distanceM: ik.distanceM,
            targetPropId: propId,
          };
          const eyePos: Vec3 = [actor.position[0], actorHeights[actor.actorId] * 0.9, actor.position[2]];
          const gaze = solveGazeAngles(eyePos, actor.facingRad, targetPos, Math.min(1, elapsed / 0.25 + 0.4));
          actor.gazeYawRad = gaze.yawRad;
          actor.gazePitchRad = gaze.pitchRad;
          actor.gazeTargetId = action.target;
        }
        if (elapsed <= defaultDur) actor.clip = 'point';
        actor.activeAction = action.do;
        break;
      }

      case 'react_to':
        if (elapsed <= defaultDur) actor.clip = action.reaction ?? 'surprise';
        actor.activeAction = 'react_to';
        break;

      default: {
        const parsedAction = InteractionActionTypeSchema.safeParse(action.do);
        if (parsedAction.success) {
          actor.activeAction = parsedAction.data;
        }
        break;
      }
    }
  }

  // Enforce collision safety (capsule vs AABB) + minimum personal space between standing actors
  const actorList = Object.values(actors);
  for (const actor of actorList) {
    if (actor.isSitting) continue;
    const resolved = resolveCapsuleAabbCollision(
      actor.position[0],
      actor.position[2],
      0.26,
      context.scene.walkable.obstacles,
      {
        minX: context.scene.walkable.minX,
        maxX: context.scene.walkable.maxX,
        minZ: context.scene.walkable.minZ,
        maxZ: context.scene.walkable.maxZ,
      },
    );
    actor.position = [resolved.x, actor.position[1], resolved.z];
  }

  for (let i = 0; i < actorList.length; i += 1) {
    for (let j = i + 1; j < actorList.length; j += 1) {
      const a = actorList[i];
      const b = actorList[j];
      if (a.isSitting || b.isSitting) continue;
      if (a.activeAction === 'hug' || b.activeAction === 'hug') continue;
      const dx = b.position[0] - a.position[0];
      const dz = b.position[2] - a.position[2];
      const dist = Math.hypot(dx, dz);
      if (dist < PERSONAL_SPACE_M) {
        const push = (PERSONAL_SPACE_M - dist) * 0.5;
        const nx = dist > 1e-4 ? dx / dist : 1;
        const nz = dist > 1e-4 ? dz / dist : 0;
        a.position = [a.position[0] - nx * push, a.position[1], a.position[2] - nz * push];
        b.position = [b.position[0] + nx * push, b.position[1], b.position[2] + nz * push];
      }
    }
  }

  return {
    timeSec: tNow,
    actors,
    props,
    warnings,
    suggestedCameraPreset,
  };
}

/**
 * Static script validator checking actor existence, anchor validity, prop existence,
 * simultaneous anchor occupancy conflicts, sync group pairing, and timing alignment.
 */
export function validateInteractionScript(
  context: InteractionEvaluationContext,
  shotDurationSec?: number,
): InteractionValidationIssue[] {
  const issues: InteractionValidationIssue[] = [];
  const actorSet = new Set(context.actors.map((a) => a.actorId));
  const anchorSet = new Set(context.scene.anchors.map((a) => a.id));
  const propSet = new Set((context.props ?? []).map((p) => p.id));

  const syncGroups = new Map<string, number[]>();
  const sitBookings = new Map<string, Array<{ actor: string; t: number; idx: number }>>();

  context.actions.forEach((act, idx) => {
    if (!actorSet.has(act.actor)) {
      issues.push({
        severity: 'error',
        code: 'UNKNOWN_ACTOR',
        actionIndex: idx,
        message: `Action #${idx} references unknown actor '${act.actor}'.`,
      });
    }

    if (act.target?.startsWith('anchor:')) {
      const anchorId = act.target.slice('anchor:'.length);
      if (!anchorSet.has(anchorId)) {
        issues.push({
          severity: 'error',
          code: 'UNKNOWN_ANCHOR',
          actionIndex: idx,
          message: `Action #${idx} references unknown anchor '${anchorId}' in scene '${context.scene.id}'.`,
        });
      } else if (act.do === 'sit_on') {
        const list = sitBookings.get(anchorId) ?? [];
        const conflict = list.find((b) => b.actor !== act.actor && Math.abs(b.t - act.t) < 0.5);
        if (conflict) {
          issues.push({
            severity: 'warning',
            code: 'ANCHOR_CONFLICT',
            actionIndex: idx,
            message: `Seat anchor '${anchorId}' requested by '${act.actor}' and '${conflict.actor}' at t≈${act.t}s.`,
          });
        }
        list.push({ actor: act.actor, t: act.t, idx });
        sitBookings.set(anchorId, list);
      }
    }

    const propRef = act.target?.startsWith('prop:')
      ? act.target.slice('prop:'.length)
      : act.item?.startsWith('prop:')
        ? act.item.slice('prop:'.length)
        : undefined;
    if (propRef && propSet.size > 0 && !propSet.has(propRef)) {
      issues.push({
        severity: 'error',
        code: 'UNKNOWN_PROP',
        actionIndex: idx,
        message: `Action #${idx} references unknown prop '${propRef}'.`,
      });
    }

    if (act.sync) {
      const indices = syncGroups.get(act.sync) ?? [];
      indices.push(idx);
      syncGroups.set(act.sync, indices);
    }

    if (shotDurationSec !== undefined && act.t > shotDurationSec + 0.5) {
      issues.push({
        severity: 'warning',
        code: 'TIMING_OVERFLOW',
        actionIndex: idx,
        message: `Action #${idx} starts at t=${act.t}s which exceeds shot duration (${shotDurationSec}s).`,
      });
    }
  });

  for (const [syncId, indices] of syncGroups.entries()) {
    if (indices.length < 2) {
      issues.push({
        severity: 'warning',
        code: 'UNMATCHED_SYNC',
        actionIndex: indices[0],
        message: `Sync group '${syncId}' only has 1 action; expected >= 2 coordinated actors.`,
      });
    }
  }

  return issues;
}
