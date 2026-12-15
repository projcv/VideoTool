import { describe, expect, it } from 'vitest';
import { defaultSceneRegistry } from '../../scene3d';
import {
  evaluateInteractionsAtTime,
  evaluateThrowTrajectory,
  inferActionsFromDialogue,
  solveGazeAngles,
  solveTwoBoneIK,
  validateInteractionScript,
  type InteractionEvaluationContext,
} from '../index';

describe('P5: Deterministic Interaction System, IK, Gaze & Prop State Machine', () => {
  const livingRoom = defaultSceneRegistry.get('living-room')!;

  it('evaluates identical frame snapshots across repeated runs (100% deterministic)', () => {
    const ctx: InteractionEvaluationContext = {
      scene: livingRoom,
      actors: [
        { actorId: 'an', anchorId: 'door_entry', heightM: 1.72 },
        { actorId: 'bo', anchorId: 'sofa_right', heightM: 1.78 },
      ],
      props: [
        { id: 'cup_01', position: [0.0, 0.45, 0.1], holdable: true },
        { id: 'tv_01', position: [0.0, 0.9, -2.5] },
      ],
      actions: [
        { t: 0.0, actor: 'an', do: 'walk_to', target: 'anchor:sofa_left', durationSec: 2.0 },
        { t: 2.0, actor: 'an', do: 'sit_on', target: 'anchor:sofa_left', durationSec: 0.8 },
        { t: 3.0, actor: 'an', do: 'pick_up', target: 'prop:cup_01', durationSec: 0.6 },
        { t: 4.0, actor: 'an', do: 'give', target: 'bo', item: 'prop:cup_01', sync: 'handoff_1', durationSec: 0.8 },
        { t: 4.0, actor: 'bo', do: 'receive', target: 'an', item: 'prop:cup_01', sync: 'handoff_1', durationSec: 0.8 },
        { t: 5.0, actor: 'bo', do: 'turn_on', target: 'prop:tv_01', durationSec: 0.5 },
      ],
    };

    const snapA = evaluateInteractionsAtTime(ctx, 4.9);
    const snapB = evaluateInteractionsAtTime(ctx, 4.9);
    expect(snapA).toEqual(snapB);

    // At t=4.9, handoff is complete: bo holds cup_01, an does not
    expect(snapA.props.cup_01.heldByActorId).toBe('bo');
    expect(snapA.actors.an.heldPropId).toBeUndefined();
    expect(snapA.actors.bo.heldPropId).toBe('cup_01');
    expect(snapA.actors.an.isSitting).toBe(true);

    // At t=5.6, tv_01 is turned on
    const snapTv = evaluateInteractionsAtTime(ctx, 5.6);
    expect(snapTv.props.tv_01.state).toBe('on');
  });

  it('auto-falls back to a free seat anchor without crashing when two actors request the same seat', () => {
    const ctx: InteractionEvaluationContext = {
      scene: livingRoom,
      actors: [
        { actorId: 'an', anchorId: 'door_entry' },
        { actorId: 'bo', anchorId: 'stand_center_right' },
      ],
      actions: [
        { t: 0.5, actor: 'an', do: 'sit_on', target: 'anchor:sofa_left', durationSec: 0.6 },
        { t: 0.6, actor: 'bo', do: 'sit_on', target: 'anchor:sofa_left', durationSec: 0.6 },
      ],
    };

    const issues = validateInteractionScript(ctx, 5);
    expect(issues.some((i) => i.code === 'ANCHOR_CONFLICT')).toBe(true);

    const snap = evaluateInteractionsAtTime(ctx, 1.5);
    expect(snap.actors.an.isSitting).toBe(true);
    expect(snap.actors.bo.isSitting).toBe(true);
    expect(snap.actors.an.occupiedAnchorId).not.toBe(snap.actors.bo.occupiedAnchorId);
  });

  it('solves 2-bone IK reach, parabolic throw trajectories, and natural clamped gaze angles', () => {
    const ik = solveTwoBoneIK([0, 1.4, 0], [0.25, 1.15, 0.35], 0.3, 0.28);
    expect(ik.reachable).toBe(true);
    expect(Number.isFinite(ik.elbowBendRad)).toBe(true);
    expect(Number.isFinite(ik.shoulderPitchRad)).toBe(true);

    const midAir = evaluateThrowTrajectory([0, 1.2, 0], [2, 0.5, 0], 0.5, 1.0);
    expect(midAir[0]).toBeCloseTo(1.0, 2);
    expect(midAir[1]).toBeGreaterThan(1.5);

    const gaze = solveGazeAngles([0, 1.6, 0], 0, [5, 1.6, -5]);
    expect(Math.abs(gaze.yawRad)).toBeLessThanOrEqual((58 * Math.PI) / 180 + 1e-6);
    expect(Math.abs(gaze.pitchRad)).toBeLessThanOrEqual((32 * Math.PI) / 180 + 1e-6);
  });

  it('infers natural talk_to and look_at turn-taking from dialogue and validates script errors', () => {
    const inferred = inferActionsFromDialogue(['an', 'bo'], [
      { speaker: 'an', startSec: 0, endSec: 2.2 },
      { speaker: 'bo', startSec: 2.4, endSec: 4.5 },
    ]);
    expect(inferred.some((a) => a.actor === 'an' && a.do === 'talk_to' && a.target === 'bo')).toBe(true);
    expect(inferred.some((a) => a.actor === 'bo' && a.do === 'look_at' && a.target === 'an')).toBe(true);

    const badIssues = validateInteractionScript(
      {
        scene: livingRoom,
        actors: [{ actorId: 'an' }],
        props: [{ id: 'cup_01', position: [0, 0.5, 0] }],
        actions: [
          { t: 0, actor: 'ghost', do: 'wave', sync: 'lonely_sync' },
          { t: 1, actor: 'an', do: 'walk_to', target: 'anchor:nonexistent_anchor' },
          { t: 2.5, actor: 'an', do: 'pick_up', target: 'prop:missing_prop' },
        ],
      },
      1.5,
    );
    expect(badIssues.some((i) => i.code === 'UNKNOWN_ACTOR')).toBe(true);
    expect(badIssues.some((i) => i.code === 'UNKNOWN_ANCHOR')).toBe(true);
    expect(badIssues.some((i) => i.code === 'UNKNOWN_PROP')).toBe(true);
    expect(badIssues.some((i) => i.code === 'UNMATCHED_SYNC')).toBe(true);
    expect(badIssues.some((i) => i.code === 'TIMING_OVERFLOW')).toBe(true);
  });
});
