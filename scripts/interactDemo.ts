/**
 * Golden Interaction Demo Runner (`npm run interact:demo`)
 * Deterministically simulates and renders the 4 Golden Shots:
 *  1. Living Room: walk -> sit_sofa_L -> pick up ceramic cup -> drink
 *  2. Two-Character Dialogue: enter -> hand tea cup -> turn-taking talk (facing + 1.9m spacing)
 *  3. Bus Stop: read_timetable -> sit_bench_L -> board_bus as door slides open
 *  4. Lake Shore: walk dry grassy shore -> gaze across stylized water -> skip flat pebble
 *
 * Outputs PNG preview strips + verified LogicLinter trace JSON to `docs/look/demos/`.
 */
import fs from 'node:fs';
import path from 'node:path';
import { lintShotActors, type LogicActorSnapshot, type LogicLintIssue } from '../src/interaction/LogicLinter';
import { getScenePlacementContract } from '../src/scene3d/core/PlacementContract';
import { encodeRgbaToPng, renderSceneSoftwarePreview } from './lookTools';
import type { Pose, TimeOfDay } from '../src/shared/schemas';

export interface GoldenDemoBeat {
  beatId: string;
  timeSec: number;
  label: string;
  actors: LogicActorSnapshot[];
  issues: LogicLintIssue[];
}

export interface GoldenDemoScenario {
  id: string;
  title: string;
  sceneId: string;
  timeOfDay: TimeOfDay;
  outputPng: string;
  beats: GoldenDemoBeat[];
  passed: boolean;
}

function makeActorAtAnchor(params: {
  sceneId: string;
  actorId: string;
  anchorId: string;
  pose: Pose;
  facing: 'left' | 'right';
  isSpeaking: boolean;
}): LogicActorSnapshot {
  const contract = getScenePlacementContract(params.sceneId);
  const anchor = contract.anchors.find((a) => a.id === params.anchorId) ?? contract.anchors[0]!;
  const stageX = Math.round(anchor.stageNormX * 1080);
  const stageY = Math.round(anchor.stageNormY * 1920);
  return {
    actorId: params.actorId,
    anchorId: anchor.id,
    worldPos: [...anchor.position] as [number, number, number],
    stageX,
    stageY,
    scaleRatio: 1.0,
    pose: params.pose,
    facing: params.facing,
    isSpeaking: params.isSpeaking,
    depthZIndex: stageY,
  };
}

/** Draw a clean stylized actor silhouette marker onto a preview tile so reviewers verify grounded placement visually. */
function drawActorMarkerOnTile(
  rgba: Uint8Array,
  w: number,
  h: number,
  stageX: number,
  stageY: number,
  colorRgb: [number, number, number],
  isSeated: boolean,
): void {
  const cx = Math.round((stageX / 1080) * w);
  const footY = Math.round((stageY / 1920) * h);
  const bodyH = Math.round(h * (isSeated ? 0.30 : 0.42));
  const bodyW = Math.max(8, Math.round(w * 0.14));
  const headR = Math.max(4, Math.round(bodyW * 0.46));

  const paintPx = (px: number, py: number, r: number, g: number, b: number, a: number) => {
    if (px < 0 || px >= w || py < 0 || py >= h) return;
    const idx = (py * w + px) * 4;
    rgba[idx] = Math.round(r * a + rgba[idx]! * (1 - a));
    rgba[idx + 1] = Math.round(g * a + rgba[idx + 1]! * (1 - a));
    rgba[idx + 2] = Math.round(b * a + rgba[idx + 2]! * (1 - a));
  };

  // Ground contact shadow ellipse right under feet
  for (let dy = -3; dy <= 3; dy += 1) {
    for (let dx = -bodyW; dx <= bodyW; dx += 1) {
      if ((dx * dx) / (bodyW * bodyW) + (dy * dy) / 9 <= 1) {
        paintPx(cx + dx, footY + dy, 8, 12, 22, 0.48);
      }
    }
  }

  // Torso + legs
  const topBodyY = footY - bodyH + headR * 2;
  for (let py = topBodyY; py <= footY; py += 1) {
    const halfW = py > footY - bodyH * 0.42 ? Math.round(bodyW * 0.36) : Math.round(bodyW * 0.5);
    for (let px = cx - halfW; px <= cx + halfW; px += 1) {
      paintPx(px, py, colorRgb[0], colorRgb[1], colorRgb[2], 0.92);
    }
  }

  // Head
  const headCy = topBodyY - headR;
  for (let dy = -headR; dy <= headR; dy += 1) {
    for (let dx = -headR; dx <= headR; dx += 1) {
      if (dx * dx + dy * dy <= headR * headR) {
        paintPx(cx + dx, headCy + dy, 245, 210, 182, 0.96);
      }
    }
  }
}

export function buildGoldenDemoScenarios(): GoldenDemoScenario[] {
  const specs: Array<{
    id: string;
    title: string;
    sceneId: string;
    timeOfDay: TimeOfDay;
    outputPng: string;
    beats: Array<{ beatId: string; timeSec: number; label: string; actors: LogicActorSnapshot[] }>;
  }> = [
    {
      id: 'demo-1-living-room',
      title: 'Living Room: Walk -> Sit Sofa -> Drink Tea',
      sceneId: 'living-room',
      timeOfDay: 'day',
      outputPng: 'demo-1-living-room.png',
      beats: [
        {
          beatId: 'B1_WALK',
          timeSec: 0.5,
          label: 'Walk onto living room rug',
          actors: [
            makeActorAtAnchor({
              sceneId: 'living-room',
              actorId: 'minh',
              anchorId: 'stand_default',
              pose: 'walk-1',
              facing: 'right',
              isSpeaking: false,
            }),
          ],
        },
        {
          beatId: 'B2_SIT',
          timeSec: 2.0,
          label: 'Sit comfortably on sofa left cushion',
          actors: [
            makeActorAtAnchor({
              sceneId: 'living-room',
              actorId: 'minh',
              anchorId: 'sit_sofa_L',
              pose: 'sit',
              facing: 'right',
              isSpeaking: true,
            }),
          ],
        },
        {
          beatId: 'B3_DRINK',
          timeSec: 3.8,
          label: 'Pick up ceramic tea cup & sip',
          actors: [
            makeActorAtAnchor({
              sceneId: 'living-room',
              actorId: 'minh',
              anchorId: 'sit_sofa_L',
              pose: 'hold',
              facing: 'right',
              isSpeaking: false,
            }),
          ],
        },
      ],
    },
    {
      id: 'demo-2-two-char-dialogue',
      title: 'Two-Character Dialogue: Enter -> Give Cup -> Turn-Taking Talk',
      sceneId: 'living-room',
      timeOfDay: 'sunset',
      outputPng: 'demo-2-two-char-dialogue.png',
      beats: [
        {
          beatId: 'B1_ENTER',
          timeSec: 0.6,
          label: 'Lan enters door_entry, Minh waits on right rug',
          actors: [
            makeActorAtAnchor({
              sceneId: 'living-room',
              actorId: 'lan',
              anchorId: 'door_entry',
              pose: 'walk-1',
              facing: 'right',
              isSpeaking: false,
            }),
            makeActorAtAnchor({
              sceneId: 'living-room',
              actorId: 'minh',
              anchorId: 'stand_right_rug',
              pose: 'idle',
              facing: 'left',
              isSpeaking: false,
            }),
          ],
        },
        {
          beatId: 'B2_GIVE',
          timeSec: 2.2,
          label: 'Lan hands warm tea cup to Minh (1.90m spacing, facing)',
          actors: [
            makeActorAtAnchor({
              sceneId: 'living-room',
              actorId: 'lan',
              anchorId: 'stand_left_rug',
              pose: 'hold',
              facing: 'right',
              isSpeaking: true,
            }),
            makeActorAtAnchor({
              sceneId: 'living-room',
              actorId: 'minh',
              anchorId: 'stand_right_rug',
              pose: 'idle',
              facing: 'left',
              isSpeaking: false,
            }),
          ],
        },
        {
          beatId: 'B3_REPLY',
          timeSec: 4.0,
          label: 'Minh replies while Lan listens cleanly',
          actors: [
            makeActorAtAnchor({
              sceneId: 'living-room',
              actorId: 'lan',
              anchorId: 'stand_left_rug',
              pose: 'idle',
              facing: 'right',
              isSpeaking: false,
            }),
            makeActorAtAnchor({
              sceneId: 'living-room',
              actorId: 'minh',
              anchorId: 'stand_right_rug',
              pose: 'talk',
              facing: 'left',
              isSpeaking: true,
            }),
          ],
        },
      ],
    },
    {
      id: 'demo-3-bus-stop',
      title: 'Bus Stop: Read Timetable -> Sit Bench -> Board Bus',
      sceneId: 'bus-stop',
      timeOfDay: 'sunset',
      outputPng: 'demo-3-bus-stop.png',
      beats: [
        {
          beatId: 'B1_TIMETABLE',
          timeSec: 0.6,
          label: 'Inspect backlit bus timetable inside shelter',
          actors: [
            makeActorAtAnchor({
              sceneId: 'bus-stop',
              actorId: 'an',
              anchorId: 'read_timetable',
              pose: 'think',
              facing: 'right',
              isSpeaking: true,
            }),
          ],
        },
        {
          beatId: 'B2_BENCH',
          timeSec: 2.2,
          label: 'Wait seated on bus shelter bench',
          actors: [
            makeActorAtAnchor({
              sceneId: 'bus-stop',
              actorId: 'an',
              anchorId: 'sit_bench_L',
              pose: 'sit',
              facing: 'left',
              isSpeaking: false,
            }),
          ],
        },
        {
          beatId: 'B3_BOARD',
          timeSec: 4.1,
          label: 'Step from curb to board city bus door',
          actors: [
            makeActorAtAnchor({
              sceneId: 'bus-stop',
              actorId: 'an',
              anchorId: 'board_bus',
              pose: 'walk-1',
              facing: 'left',
              isSpeaking: false,
            }),
          ],
        },
      ],
    },
    {
      id: 'demo-4-lake-shore',
      title: 'Lake Shore: Dry Grass Path Walk -> Look Across Water -> Skip Stone',
      sceneId: 'lake-shore',
      timeOfDay: 'day',
      outputPng: 'demo-4-lake-shore.png',
      beats: [
        {
          beatId: 'B1_SHORE_WALK',
          timeSec: 0.6,
          label: 'Walk along dry grassy lakeside shore (zero water standing)',
          actors: [
            makeActorAtAnchor({
              sceneId: 'lake-shore',
              actorId: 'huy',
              anchorId: 'stand_shore_left',
              pose: 'walk-1',
              facing: 'right',
              isSpeaking: false,
            }),
          ],
        },
        {
          beatId: 'B2_LOOK_LAKE',
          timeSec: 2.2,
          label: 'Pause at shore center and gaze toward mountains',
          actors: [
            makeActorAtAnchor({
              sceneId: 'lake-shore',
              actorId: 'huy',
              anchorId: 'stand_shore_center',
              pose: 'idle',
              facing: 'right',
              isSpeaking: true,
            }),
          ],
        },
        {
          beatId: 'B3_SKIP_STONE',
          timeSec: 3.9,
          label: 'Skip flat pebble from dry shore over lake water',
          actors: [
            makeActorAtAnchor({
              sceneId: 'lake-shore',
              actorId: 'huy',
              anchorId: 'stand_shore_left',
              pose: 'throw',
              facing: 'right',
              isSpeaking: false,
            }),
          ],
        },
      ],
    },
  ];

  return specs.map((spec) => {
    const validatedBeats: GoldenDemoBeat[] = spec.beats.map((b) => {
      const issues = lintShotActors({
        sceneId: spec.sceneId,
        shotId: `${spec.id}:${b.beatId}`,
        actors: b.actors,
        captionsEnabled: true,
      });
      return { ...b, issues };
    });
    const hasErrors = validatedBeats.some((b) => b.issues.some((i) => i.severity === 'error'));
    return {
      ...spec,
      beats: validatedBeats,
      passed: !hasErrors,
    };
  });
}

function runDemoCli(): void {
  const outDir = path.resolve(process.cwd(), 'docs/look/demos');
  fs.mkdirSync(outDir, { recursive: true });

  const scenarios = buildGoldenDemoScenarios();
  const tileW = 162;
  const tileH = 288;
  const pad = 8;

  const palette: Array<[number, number, number]> = [
    [37, 99, 235],
    [217, 119, 6],
  ];

  let allPassed = true;
  for (const sc of scenarios) {
    const cols = sc.beats.length;
    const stripW = cols * (tileW + pad) + pad;
    const stripH = tileH + pad * 2;
    const strip = new Uint8Array(stripW * stripH * 4);
    for (let i = 0; i < stripW * stripH; i += 1) {
      strip[i * 4] = 15;
      strip[i * 4 + 1] = 23;
      strip[i * 4 + 2] = 42;
      strip[i * 4 + 3] = 255;
    }

    const baseRender = renderSceneSoftwarePreview(sc.sceneId, sc.timeOfDay, 'default', tileW, tileH, 1024);

    sc.beats.forEach((beat, idx) => {
      const tile = new Uint8Array(baseRender.rgba);
      beat.actors.forEach((actor, aIdx) => {
        drawActorMarkerOnTile(
          tile,
          tileW,
          tileH,
          actor.stageX,
          actor.stageY,
          palette[aIdx % palette.length]!,
          actor.pose === 'sit',
        );
      });
      const destX = pad + idx * (tileW + pad);
      const destY = pad;
      for (let y = 0; y < tileH; y += 1) {
        const srcOff = y * tileW * 4;
        const dstOff = ((destY + y) * stripW + destX) * 4;
        strip.set(tile.subarray(srcOff, srcOff + tileW * 4), dstOff);
      }
    });

    const pngPath = path.join(outDir, sc.outputPng);
    fs.writeFileSync(pngPath, encodeRgbaToPng(strip, stripW, stripH));
    const status = sc.passed ? 'PASS' : 'FAIL';
    console.log(`[${status}] ${sc.title} -> ${pngPath}`);
    if (!sc.passed) {
      allPassed = false;
      for (const b of sc.beats) {
        for (const err of b.issues.filter((i) => i.severity === 'error')) {
          console.error(`       ERROR [${b.beatId}]: ${err.messageVi}`);
        }
      }
    }
  }

  fs.writeFileSync(
    path.join(outDir, 'demos-report.json'),
    JSON.stringify({ totalScenarios: scenarios.length, allPassed, scenarios }, null, 2),
  );

  if (!allPassed) {
    process.exit(1);
  }
  console.log(`\n[interact:demo] All ${scenarios.length} Golden Interaction Demos passed & saved to ${outDir}`);
}

const invokedDirect =
  typeof process !== 'undefined' &&
  process.argv[1] &&
  process.argv[1].endsWith('interactDemo.ts');

if (invokedDirect) {
  runDemoCli();
}
