# Phase 0 — Render Pipeline, Reuse & Artifact Root-Cause Audit

## 1. Current Render Pipeline Architecture
- **Dual-stage renderer**:
  - `ThreeStageRenderer` (`src/scene/threeStageRenderer.ts`) renders the 3D scene (`bgScene` + optional `fgScene` for foreground occluders) via Three.js `WebGLRenderer` (`ACESFilmicToneMapping`, `SRGBColorSpace`, `PCFSoftShadowMap`, `ProceduralIBLCache`, `LookPostPipeline`).
  - `composeFrame` (`src/scene/composer.ts`) composites the Three.js `bgCanvas` -> PixiJS v8 actors/props -> optional `fgCanvas` -> weather/captions -> raw RGBA frames piped to FFmpeg (`1080x1920 @ 30fps`).
- **Identified Pipeline Bottlenecks & Visual Defects (Root Causes)**:
  1. **Blurry output**: `ThreeStageRenderer.init()` hard-capped WebGL target resolution via `computeSafeThreeTargetSize(width, height, 540)` (`540x960` = 25% pixel area of `1080x1920`), and `ProceduralPbrTextures` generated `96x96` maps with `anisotropy <= 8`.
     - *Fix*: Raise hardware-GPU render resolution to `720–1080` short side (keeping `540` strictly for software WebGL), raise `anisotropy` to `min(16, maxAniso)`, and upgrade procedural PBR textures to `256x256`.
  2. **Giant flat gray sun disc (`lake-shore`, `beach-coast`, `street`)**: `addSkyCelestials()` in `src/scene/threeScenes.ts` created an opaque `SphereGeometry(1.8..2.4)` with `MeshBasicMaterial`, and `SceneLookUpgrader` attached a gray `plaster` texture to large untextured `MeshBasicMaterial` meshes.
     - *Fix*: Replace solid daytime/sunset sun spheres with a real `DirectionalLight` + layered additive radial glow sprites (`userData.isSkyElement = true`), and exempt `isSkyElement` / `isWaterSurface` from `SceneLookUpgrader` plaster texturing.
  3. **Long white horizontal streaks across trees/sky (`lake-shore`, `beach-coast`)**: `addWindRibbons3D()` (`src/scene/threeScenes.ts:567-638`) spawned 4–5 white `TubeGeometry` splines drifting horizontally across the viewport.
     - *Fix*: Disable `addWindRibbons3D` visual tubes and communicate wind organically via instanced grass sway, reeds, foliage gusting, and animated water ripples.
  4. **Characters standing on water (`lake-shore`, `beach-coast`)**: `addLivingWorldAmbience()` (`src/scene/threeScenes.ts:1237-1281`) spawned background pedestrian meshes at `z = -7.8..-14` in every `!isIndoor` scene — directly over the lake/ocean water plane.
     - *Fix*: Restrict ambient pedestrians strictly to urban street scenes (`street`, `market`, `cho-que`, `pho-co`, `apartment`, `tra-da-via-he`) along sidewalk lanes, and enforce walkable dry-ground `PlacementContract` for all player actors.
  5. **Floating dark smoky smudge (`lake-shore`, `bus-stop`)**: `SceneLookUpgrader.ts:293-298` injected an unanchored `2.4x1.6m` dark radial blob at `(0, 0.004, -0.4)` on scenes lacking AO, and gathered shadows for elevated meshes.
     - *Fix*: Remove the unanchored center fallback blob and restrict automatic contact shadows strictly to grounded indoor/furniture meshes (`min.y in [-0.05, 0.06]`).
  6. **Orphan gray sphere on living-room table**: `threeScenes.ts:2572` built `'living_teapot'` as a single `SphereGeometry(0.095)` with no spout, handle, saucer, or affordance.
     - *Fix*: Replace with a composite ceramic tea set (serving tray, sculpted teapot, 2 cups with `hold`/`use` affordances, open magazine).
  7. **Character scale, floating & subtitle collisions (`living-room` SH001)**: Characters were positioned without a unified `PlacementContract`, leading to ~2.3m apparent height relative to the 0.85m sofa, floating feet in the sofa-table gap, missing table occlusion, and subtitle band collisions.
     - *Fix*: Introduce `PlacementContract` across all 40 scenes, calibrate actor scale to 1.70m metric height, snap feet strictly onto walkable `floor` outside `blockers`, add in-world 3D actor support, and enforce `npm run logic:lint`.

## 2. Asset & Code Reuse Inventory

| Module / Builder | Scope | Metric Scale | Anchors | Rating | Decision |
| :--- | :--- | :---: | :---: | :--- | :--- |
| `src/render/look/*` | Unified LookProfile, ProceduralIBL, LookPostPipeline, LookGeometry, ProceduralPbrTextures | Yes | N/A | **Keep & Upgrade** | Upgrade PBR maps to `256x256`, add `WaterAndSkyShaders.ts`, remove floating center blob |
| `src/scene3d/kits/materials/MaterialLibrary.ts` | Shared PBR material tracker & beveled boxes | Yes | N/A | **Keep** | Reuse across all parametric & GLB-dressed scenes |
| `src/scene3d/kits/shell/RoomShellGenerator.ts` | Parametric indoor walls, windows, doors, molding, ceiling pendant | Yes | Partial | **Keep** | Reuse for all indoor parametric rooms |
| `src/scene3d/kits/props/PropKit.ts` (13 props) | Sofa, dining table, chair, kitchen counter, bed, instanced bookshelf, desk, plant, bench, tree, lamp, pedestal, boat | Yes | Yes | **Keep & Expand** | Reuse & pair with GLB + sidecar `PropLibrary` |
| `src/scene3d/core/WalkableMap.ts` & `Anchors.ts` | Deterministic A* pathfinding + anchor occupancy | Yes | Yes | **Keep** | Extend with `PlacementContract` (blockers, occluders, water/road zones, affordances) |
| `src/characters/CharacterFactory.ts` | Procedural 3D rigged character + PBR + contact shadow | Yes | Sockets | **Keep** | Wire directly into in-world 3D stage & golden demos |
| `src/interaction/InteractionSystem.ts` | A*, 2-bone IK, GazeController, PropStateMachine, sync | Yes | Yes | **Keep & Extend** | Add `LogicLinter` (`npm run logic:lint`) + `interact:demo` |
| `src/scene/threeScenes.ts` `ancient-library` | Rebuilt hero library (3/4, Persian rug, arched window, banker lamps) | Yes | Yes | **Keep** | Pair with full `PlacementContract` |
| `src/scene/threeScenes.ts` `living-room` | Modern apartment living room | Partial | Partial | **Fix** | Replace orphan sphere teapot with multi-part tea set, refine rug/coffee-table blockers & occluders |
| `src/scene/threeScenes.ts` `lake-shore` | Flat green box + flat blue box + identical stones + walkers on water | Partial | Missing | **Replace** | Full rebuild: fbm terrain, custom GLSL water shader, instanced grass, mossy deformed rocks, pier + boat, framed trees |
| `src/scene3d/scenes/expandedScenes.ts` `bus-stop` | Bare bench + 2 noise cubes | Wrong | Partial | **Replace** | Full rebuild: shelter, timetable, route sign pole, curb/crosswalk, city bus with openable door, shopfront buildings |
| Legacy `addWindRibbons3D` / `addSkyCelestials` / `addLivingWorldAmbience` | Shared outdoor helpers duplicated across 15+ outdoor scenes | N/A | N/A | **Fix** | Remove white ribbon tubes, replace sun disc with glow sprite, restrict walkers to urban sidewalks |
| Legacy 2D `backgrounds.ts` / `enhancedBackgrounds.ts` | 2D fallback painters | 2D only | None | **Keep as fallback** | Migrated to 3D via `SceneRegistry`; kept only for backwards-compatible legacy tests |

## 3. Per-Scene Strategy (All 40 Scenes)
- **Golden Rebuilds (Phase 4.1)**: `ancient-library` (rebuilt), `lake-shore` (full rebuild), `bus-stop` (full rebuild), `living-room` (polished + tea set + PlacementContract).
- **GLB + Sidecar CC0 Prop Library (Phase 2)**: Normalized metric `.glb` + Appendix A `.json` sidecars under `assets/models/{city-roads,furniture,nature}/` managed by `PropLibrary`, harmonized to each scene's `LookProfile`.
- **All Remaining 36 Scenes**: Receive global Phase 1 sharpness/lighting/artifact fixes, `PlacementContract` grounding + occluders + affordances, `look:lint`, and `logic:lint` validation.
