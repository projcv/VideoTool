# Character–Scene Grounding, 3D Depth Occlusion & Logical Environment Interaction Audit

## 1. Root-Cause Audit (Before Fix)

| Symptom | Root Cause (`file:line` before fix) | Architectural Fix |
| :--- | :--- | :--- |
| **Floating 2D/2.5D sticker characters above 3D floor** | `src/scene/composer.ts` (`composeSceneOnStage`) drew 2D PixiJS characters in a flat screen-space layer using lifted `stageY` offsets (`enforceCharacterScreenHeightRatio`) disconnected from the Three.js floor plane `y = 0`. | Added `computeGroundedCameraFraming` in `src/scene/threeStageRenderer.ts` to achieve the 40%–55% framing ratio via **3D camera distance, FOV, and target Y** while keeping feet strictly locked to `y = 0` (or furniture seat support). Preserved `enforceCharacterScreenHeightRatio` for backward compatibility. |
| **Zero 3D Z-depth occlusion against foreground furniture** | Three.js rendered the entire 3D room to a background canvas first, and PixiJS stamped all characters on top in 2D (`src/render/frameRenderer.ts`), making characters always appear in front of foreground tables/desks/workbenches regardless of Z coordinate. | Implemented `createStickerBillboardMesh` & `syncStickerBillboards` in `src/scene/threeStageRenderer.ts` (`depthTest: true`, `depthWrite: true`, `transparent: true`, `alphaTest: 0.42`, `toneMapped: false`, plus grounded contact shadow at `y = 0.005`). `src/render/frameRenderer.ts` extracts each PixiJS character offscreen (`520×576`, feet at `y = 560`) into a 3D billboard mesh so foreground tables/desks occlude legs naturally via the WebGL Z-buffer, and skips duplicate 2D character draw in `src/scene/composer.ts` (`actorsRenderedInThree3D: true`). |
| **Characters standing on sofa, coffee table, or inside furniture AABBs** | `src/scene3d/core/SceneRegistry.ts` and `src/scene3d/core/PlacementContract.ts` lacked explicit semantic anchor gating (`stand` / `sit` / `behind_surface` / `prop_surface`), clearance-snapped spawn anchors in `inventor-workshop`, and `anchorId` forwarding through `src/scene/composer.ts` & `src/render/frameRenderer.ts`. | Added semantic anchor types (`stand`, `sit`, `behind_surface`, `prop_surface`), enforced `MIN_FOOT_CLEARANCE_M` snapping against `walkable.obstacles` in `SceneRegistry.seedBuiltins()`, added clear `stand_default` / `stand_front` anchors for `inventor-workshop`, rejected `prop_surface` anchors for characters, enforced `sit` pose on `sit` anchors with `seatHeightM`, and forwarded `anchorId` end-to-end. |
| **Stiff symmetric A-pose default & uncoupled interactions** | `src/character/poses.ts` defined `POSES.idle` with `torsoRot = 0` and symmetric arm angles; `src/interaction/InteractionSystem.ts` was not invoked by `frameRenderer.ts` / `composer.ts`, and `rig.ts` / `rigStyles.ts` lacked 2-bone arm IK, pupil gaze tracking, and live prop glow updates. | Upgraded `POSES.idle` (relaxed asymmetric conversational stance) and `POSES.sit` (readable seated leg geometry); added `solveCharacterArmReach2D` in `src/interaction/InverseKinematics.ts`; added `'touch'` / `'use'` / `'lean_on'` + `initialState` in `InteractionSystem.ts` & `PropStateMachine.ts`; wired `evaluateInteractionsAtTime` into both `frameRenderer.ts` and `composer.ts` driving `gazeOffset`, `ikRightArm`/`ikLeftArm`, `isSeated`, and prop emissive state. |
| **Missing spatial logic validation codes** | `src/interaction/LogicLinter.ts` and `src/scene/sceneValidator.ts` did not explicitly flag floating indoor characters, standing on furniture/prop surfaces, furniture AABB clipping, sit-anchor pose mismatches, or out-of-reach prop interactions. | Added 5 dedicated rules (`CHARACTER_FLOATING`, `STANDING_ON_FURNITURE`, `FURNITURE_CLIPPING`, `SIT_ANCHOR_POSE_MISMATCH`, `INTERACTION_TARGET_UNREACHABLE`) to both `LogicLinter.ts` and `sceneValidator.ts`, plus `anchorId`-aware shot snapshot construction. |

---

## 2. Before / After: `living-room` `SH001` Grounding & Framing

- **Before:** Character was drawn as a flat 2D PixiJS overlay at `stageY` lifted upward to clear captions without matching the Three.js floor plane, could visually float above the rug or overlap the coffee table/sofa footprint, and rendered in front of the coffee table even at deeper Z positions.
- **After:**
  - `resolveSafeCharacterPlacement({ sceneId: 'living-room', ... })` locks `feetY = 0` (`worldPosition[1] = 0`), `anchorType = 'stand'`, strictly inside `WalkableMap` with `>= 0.25m` clearance from both sofa and coffee table AABBs.
  - `computeGroundedCameraFraming` positions the Three.js perspective camera so `groundedFeetY === 0`, `screenHeightRatioActual` falls in `40%–55%` (`0.42–0.54` target band), and projected feet stay above the `24%` bottom subtitle safe zone (`projectedFeet.y <= 1920 * 0.80`).
  - Seated shots (`anchorId: 'sofa_seat'` / `'sit_sofa_L'`) lock `anchorType = 'sit'`, enforce `resolvedPose = 'sit'`, report `seatHeightM > 0.35`, and place hips on the cushion with feet grounded (`feetY = 0`).
  - Behind-furniture shots (`behind_coffee_table`, `behind_workbench`) position the 3D sticker billboard strictly behind the furniture AABB (`anchor.z < blocker.minZ`) with `depthTest: true` and `depthWrite: true` so the table occludes the character's lower body naturally.

---

## 3. Summary of Modified & Created Files

### Core 3D Grounding, Placement & Framing
- `src/scene/threeStageRenderer.ts` — `computeGroundedCameraFraming`, `createStickerBillboardMesh`, `syncStickerBillboards`, grounded camera update, `projectedActors` screen projection, and full resource disposal.
- `src/render/frameRenderer.ts` — Offscreen PixiJS character extraction (`520×576`, feet at `y = 560`) to 3D sticker billboards, `anchorId`-aware safe placement, `evaluateInteractionsAtTime`, grounded camera framing, and live prop glow updates.
- `src/scene/composer.ts` — `projectedActors` / `actorsRenderedInThree3D` support (avoiding duplicate 2D character draw when rendered in Three.js), `anchorId` forwarding, and live interaction/gaze/IK/prop state wiring.
- `src/scene3d/core/Anchors.ts`, `src/scene3d/core/PlacementContract.ts`, `src/scene3d/core/SceneDefinition.ts`, `src/scene3d/core/SceneRegistry.ts`, `src/scene3d/core/WalkableMap.ts` — Semantic anchor types (`stand`, `sit`, `behind_surface`, `prop_surface`), clearance-snapped spawn anchors across registered scenes (including `inventor-workshop`), and `anchorId`-driven safe resolution.
- `src/shared/schemas.ts`, `src/packs/scriptCompiler/compiler.ts`, `SCRIPT_JSON_GUIDE.md` — `anchorId` schema & compiler support and synchronized script reference guide.

### Natural Poses, 2-Bone IK, Gaze & Prop Coupling
- `src/character/poses.ts` — Relaxed asymmetric conversational `POSES.idle` and readable seated `POSES.sit`.
- `src/interaction/InverseKinematics.ts` — `solveCharacterArmReach2D` bounded 2-bone arm IK solver.
- `src/interaction/types.ts`, `src/interaction/PropStateMachine.ts`, `src/interaction/InteractionSystem.ts` — `'touch'` / `'use'` / `'lean_on'` actions, `initialState` on props, `ActorArmIKPose`, and synchronized gaze + IK + prop transitions.
- `src/character/rigStyles.ts`, `src/character/rig.ts` — Pupil gaze tracking (`gazeOffset`) across character rig styles, `ikRightArm`/`ikLeftArm` blending, seated posture adjustment (`isSeated`), and subtle idle weight shift.

### Spatial Logic Linter, Validator & Regression Tests
- `src/interaction/LogicLinter.ts` — Added 5 spatial rules (`CHARACTER_FLOATING`, `STANDING_ON_FURNITURE`, `FURNITURE_CLIPPING`, `SIT_ANCHOR_POSE_MISMATCH`, `INTERACTION_TARGET_UNREACHABLE`), `prop_surface` exclusion on scene-contract foot check, prop reach distance check (`> 1.35m`), and `anchorId`-aware shot snapshot evaluation.
- `src/scene/sceneValidator.ts` — Added the 5 matching spatial warning codes and semantic `anchorId` checks.
- `scripts/interactDemo.ts` — Updated `demo-1-living-room:B3_DRINK` on `sit_sofa_L` to keep seated `pose: 'sit'`.
- `src/interaction/__tests__/groundingAndInteraction.test.ts` *(new)* — 5 targeted regression tests covering `living-room` `SH001` grounding/framing, 3D billboard Z-depth occlusion, seat logic & furniture safety, 2-bone IK/gaze/prop state coupling + unreachable prop detection, and all 40 scenes + all 7 ProductionPack sample scripts.

---

## 4. Verification Results

- **Full Test Suite (`npx vitest run`):** **24 / 24 test files passed — 205 / 205 tests passed** (0 failed, 0 skipped), including all 5 new grounding/occlusion/interaction tests, all 40 registered scenes, all 7 ProductionPacks, and all 4 Golden Interaction Demos.
- **Typecheck & Lint (`npm run lint` / `tsc --noEmit`):** 0 errors.
- **Production Build (`npm run build` / `vite build`):** Clean build with 0 errors.

---

## 5. Manual Visual Smoke-Check Steps (Studio Preview)

1. **`living-room` `SH001` Grounding & Framing:** Open `3. Xem trước` on a `living-room` shot and confirm the character's shoes rest firmly on the rug (`y = 0`) with a soft contact shadow directly underneath, natural asymmetric idle posture, and 40%–55% framing above the bottom subtitle zone.
2. **3D Foreground Occlusion (`behind_coffee_table` / `behind_workbench`):** Place a character at `behind_coffee_table` (in `living-room`) or `behind_workbench` (in `inventor-workshop`) and verify the table/workbench cleanly occludes the character's lower legs while the upper torso and face remain crisp.
3. **Seated Furniture Alignment (`sofa_seat` / `sit_sofa_L`):** Assign `anchorId: sofa_seat` and verify the character renders in the seated `sit` posture resting on the sofa cushion rather than standing on top of the sofa.
4. **Live Prop Interaction (`desk_lamp` / `tea_cup`):** Trigger `turn_on` on `prop:desk_lamp` or `pick_up` on `prop:tea_cup` and confirm the character's pupils track the prop, the arm reaches toward the prop via 2-bone IK, and the lamp's warm emissive glow switches on.
