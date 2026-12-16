# VideoTool Phase 1 Refactor Report

## Progress Log

### Section 0 — Skill Bootstrap (Completed)
- Installed persistent Remotion skills into `.agents/skills/`: `remotion-best-practices`, `remotion-captions`, `remotion-render` (alongside `cartoon-studio-production`).
- Shallow-cloned and extracted best-practice rules from:
  - `https://github.com/remotion-dev/skills.git`
  - `https://github.com/kajisho5/ffmpeg-skill.git` (`-14 LUFS`, silence trimming, 9:16 safe zones, H.264 + AAC 48kHz CFR 30fps)
  - `https://github.com/kajisho5/subtitle-skill.git` (non-overlapping cues, Shorts bottom 22% / right 14% safe zone, reading speed bounds, non-destructive diagnostics)
  - `https://github.com/mohitagw15856/pm-claude-skills.git` (`short-form-script` & `youtube-script-writer` hook/pacing/pattern-interrupt rules)
- Cleaned up `.tmp-skill-refs/` and updated `.gitignore` to ignore `.tmp-skill-refs/` and `product/*` (preserving `product/.gitkeep`).

### Section 1.1 — Core Pack Contract & Registry (`src/packs/`) (Completed)
- Created `src/packs/types.ts` with exact 7-ID `PackId` union and full `ProductionPack` contract (`meta`, `skill`, `engine`, `character`, `captions`, `audio`, `assets`, `scriptRules`).
- Created `src/packs/registry.ts` exporting `PRODUCTION_PACKS`, `PRODUCTION_PACK_LIST`, `PACK_IDS`, `DEFAULT_PACK_ID`, `getPackById`, `getDefaultPack`, `isValidPackId`.
- Scaffolded all 7 topic-agnostic production packs under `src/packs/<packId>/` with 9 uniform files each (`index.ts`, `manifest.ts`, `SKILL.md`, `scriptRules.ts`, `visualPreset.ts`, `captionPreset.ts`, `audioPreset.ts`, `assets.ts`, `sampleScript.vscript.md`):
  1. `sticker-diorama-25d`
  2. `classic-2d-cartoon` (migrated baseline rules from `.agents/skills/cartoon-studio-production/SKILL.md`)
  3. `painted-2d-parallax`
  4. `papercut-25d`
  5. `riso-editorial`
  6. `ink-crosshatch`
  7. `motion-diagram`
- Left `src/world/` untouched and did NOT expose any World 3D pack in the Pack Registry.

### Section 1.2 — Persistent Reusable Asset Vault & Pack Adapter (Completed)
- Non-destructively extended `BackgroundAssetMeta` and `PropAssetMeta` in `src/shared/assets.ts` with optional `compatiblePacks`, `representations`, `anchors`, and `states`.
- Created `src/packs/assetCatalog.ts` (`buildPackAssetCatalog`, `formatAssetCatalogForPrompt`) merging built-in scenes/props + 3D GLB sidecars + persisted reusable characters, custom scenes, custom props, and local voices.
- Created `src/packs/assetResolver.ts` (`resolveAssetForPack`) resolving canonical asset IDs into pack-specific representations, style overrides, and fallback diagnostics.
- Created `src/server/localVoicesService.ts` for persistent reusable `local-voices/` profiles independent of ephemeral sessions.

### Section 1.3 — Stateless Sessions, `product/` Dual-File Archiver & Backend APIs (Completed)
- Created `product/.gitkeep` and `src/server/productOutputService.ts` (`archiveProductExport`, `sanitizeProductSlug`, `formatProductTimestamp`). Every completed export automatically creates `product/<YYYYMMDD-HHmmss>_<sanitized-slug>/` containing both `<slug>.mp4` and `<slug>.vscript.md` (with deterministic re-serialization whenever shots diverge from raw input or come from legacy JSON).
- Created `src/server/sessionStore.ts` (`EphemeralSessionStore`) keeping sessions purely in-memory with scratch temp directories under `projects/_sessions/<sessionId>/`. Calls `cleanupStaleSessions()` on server boot without touching persisted reusable assets (`local-characters/`, `local-voices/`, `projects/_studio_library.json`, `projects/_library_assets/`).
- Created `src/server/packContextService.ts` (`loadPackSkillMarkdown`, `loadPackSampleScript`, `loadPackContext`) with strict `isValidPackId` allowlist and path confinement.
- Wired `archiveProductExport` inside `finalizeVideoWithAudioAndQa` (`src/server/ffmpegService.ts`), so BOTH FFmpeg Direct and Remotion Renderer (`src/server/remotionRenderService.ts`) automatically archive `.mp4` + `.vscript.md` into `product/` and return `productOutput` metadata.
- Updated `src/server/geminiService.ts` to dynamically load the active pack's `SKILL.md` and filtered `PackAssetCatalog` into script generation and extension prompts.
- Updated `server.ts`:
  - `GET /api/packs`
  - `GET /api/packs/:packId/context`
  - `POST /api/sessions/fresh`
  - `POST /api/packs/:packId/compile-script`
  - `GET /api/local-voices`, `POST /api/local-voices`, `DELETE /api/local-voices/:id`
  - Made `GET /api/projects` stateless (`{ projects: [] }`) and routed `/api/projects/:id/*` (including TTS, backgrounds, FFmpeg export, Remotion export, downloads, publish) session-first via `EphemeralSessionStore` with safe fallback.

### Section 1.4 — `.vscript.md` Parser, Serializer, Fuzzy Quick-Fix & Pack Auto-Director (Completed)
- Updated `src/shared/schemas.ts` with `PackIdSchema` and optional `packId` / `packVersion` on `ScriptSchema` and `ProjectSchema`, plus optional `sourceVscript` on `ProjectSchema`.
- Extended `src/scene/autoDirect.ts` with optional 3rd parameter `packTuning?: AutoDirectPackTuning` while preserving full backward compatibility.
- Built `src/packs/scriptCompiler/` (`types.ts`, `vscriptParser.ts`, `vscriptSerializer.ts`, `fuzzyHeal.ts`, `compiler.ts`, `index.ts`):
  - Full `.vscript.md` parser supporting YAML frontmatter, `## SH001 | ...` shot headers, `- actor [anchor]: ...`, `- prop: ...`, `- fx:`, `- sfx:`, `- transition:`, and unescaped multi-line Vietnamese `>` dialogue.
  - State inheritance across consecutive shots + explicit `clear` directives.
  - Non-destructive Levenshtein fuzzy Quick-Fix proposals (`QuickFixProposal[]`) applied only when explicitly listed in `acceptedFixIds`.
  - Structured agent repair report (`formatErrorsForAgent`) and legacy `.json` backward-compatibility compiler.

### Section 1.5 — Tests, Security Review & Build Verification (Completed)
- Added 3 Vitest suites covering packs, compiler, stateless sessions, local voices, and `product/` dual-file archiving:
  - `src/packs/__tests__/packs.test.ts` (5 tests)
  - `src/packs/scriptCompiler/__tests__/vscriptCompiler.test.ts` (5 tests)
  - `src/server/__tests__/productOutput.test.ts` (4 tests)
- Verified all new/modified routes sit behind `createLocalApiGuard()` + `createRequireLicenseMiddleware()`, enforce strict Zod/allowlist validation (`PackIdSchema`, `KEBAB_ID_REGEX`), confine all filesystem paths via `resolveInside(...)`, and perform atomic writes.

---

## Phase 1 Summary

Phase 1 refactor is complete. `VideoTool` now operates on a **Stateless Session + 7 Isolated Production Packs + Persistent Reusable Asset Vault + `product/` Dual-File Output Archiver** architecture. Every server boot starts clean without retaining project history, while preserving reusable characters, custom scenes/props, and local voice profiles. Scripts can be authored in `.vscript.md` (with state inheritance, Vietnamese unescaped dialogue, and non-destructive fuzzy Quick-Fix proposals) or legacy JSON, compiled against the active pack's rules and asset catalog, and exported through either FFmpeg or Remotion with automatic dual-file archiving (`<slug>.mp4` + `<slug>.vscript.md`) into `product/<YYYYMMDD-HHmmss>_<slug>/`.

### Files Created / Modified

**Created:**
- `.agents/skills/remotion-best-practices/*`, `.agents/skills/remotion-captions/*`, `.agents/skills/remotion-render/*`
- `product/.gitkeep`
- `src/packs/types.ts`, `src/packs/registry.ts`, `src/packs/index.ts`
- `src/packs/assetCatalog.ts`, `src/packs/assetResolver.ts`
- `src/packs/<packId>/{index.ts,manifest.ts,SKILL.md,scriptRules.ts,visualPreset.ts,captionPreset.ts,audioPreset.ts,assets.ts,sampleScript.vscript.md}` for all 7 packs (`sticker-diorama-25d`, `classic-2d-cartoon`, `painted-2d-parallax`, `papercut-25d`, `riso-editorial`, `ink-crosshatch`, `motion-diagram`)
- `src/packs/scriptCompiler/{types.ts,vscriptParser.ts,vscriptSerializer.ts,fuzzyHeal.ts,compiler.ts,index.ts}`
- `src/server/localVoicesService.ts`, `src/server/packContextService.ts`, `src/server/sessionStore.ts`, `src/server/productOutputService.ts`
- `src/packs/__tests__/packs.test.ts`
- `src/packs/scriptCompiler/__tests__/vscriptCompiler.test.ts`
- `src/server/__tests__/productOutput.test.ts`
- `docs/REFACTOR_REPORT.md`

**Modified:**
- `.gitignore`
- `src/shared/schemas.ts`
- `src/shared/assets.ts`
- `src/scene/autoDirect.ts`
- `src/server/ffmpegService.ts`
- `src/server/remotionRenderService.ts`
- `src/server/geminiService.ts`
- `server.ts`

### Verification & Test Results
- **`npm test` (Vitest)**: **20/20 test files passed — 168/168 tests passed** (including 14 new Phase 1 unit/integration tests across packs, `.vscript.md` compiler, stateless sessions, local voices, and `product/` dual-file archiver).
- **`npm run lint` (`tsc --noEmit`)**: **Passed with 0 errors**.
- **`npm run build` (Vite production bundle)**: **Succeeded cleanly**.
- **Isolation Check**: `src/world/` untouched; no World 3D pack registered in `PRODUCTION_PACKS`; `.tmp-skill-refs/` removed and gitignored.

### Blockers, Assumptions & Handoff Notes for Prompt 2
- **No blockers**: All upstream skill repos were reachable and extracted; all tests, TypeScript checks, and builds pass.
- **Assumptions & Key Contracts for Prompt 2 (Frontend Studio UI Refactor)**:
  - **Pack Discovery & Boot**: On app boot, fetch `GET /api/packs` to render the 7-Pack selector landing screen, then call `POST /api/sessions/fresh` with `{ packId, aspectRatio?, title? }` to start a clean ephemeral session. Never render a "Recent Projects" list (`GET /api/projects` intentionally returns `{ projects: [] }`).
  - **Copy Context for External AI Agents**: Use `GET /api/packs/:packId/context` to retrieve `{ pack, skillMarkdown, assetCatalog, assetCatalogMarkdown, sampleScript }` for one-click "Copy Pack SKILL + Asset Catalog" workflows.
  - **Manual `.vscript.md` / JSON Ingestion & Quick-Fix UI**: Send pasted or uploaded script text to `POST /api/packs/:packId/compile-script` with `{ rawText, acceptedFixIds?, existingCharacters?, applyAutoDirect? }`. Display returned `diagnostics`, interactive checkboxes for `quickFixes` (re-submitting `acceptedFixIds` on click), and a "Copy Error Report for Agent" button bound to `agentErrorReport`.
  - **Export Result Banner**: Both FFmpeg (`POST /api/projects/:id/export/:jobId/finish`) and Remotion (`GET /api/projects/:id/export/remotion/:jobId/status`) now return `productOutput` (`{ relativeOutputDir, videoFileName, scriptFileName, folderName }`) so Prompt 2 can show the exact archived `product/<timestamp>_<slug>/` path directly in the Export completion card.
  - **Persistent Vault Tabs**: Character vault (`/api/local-characters`), Studio Library (`/api/library` for custom backgrounds/props), and Local Voices (`/api/local-voices`) all persist across stateless sessions and automatically appear inside every pack's filtered `assetCatalog`.

---

# VideoTool Phase 2 Refactor Report

## Phase 2 Summary

Phase 2 frontend refactor and minimalist Creative Studio Re-UI are complete. `VideoTool` now boots directly into a clean **7-Pack Production Style Launcher** (`PackLauncherView.tsx`) backed by `ActivePackContext`, starting a fresh ephemeral session via `POST /api/sessions/fresh` whenever a pack is chosen — with zero legacy project history, zero `ProjectTab`, and zero "Save Project" clutter. The workspace runs on a **Dark Creative Studio** default theme (`#090D16` / `#0F1523` surfaces, crisp 1px borders, tabular monospace specs, light/dark toggle) with a streamlined **4-Step Navigation Shell** (`1. Kịch bản`, `2. Tài nguyên`, `3. Xem trước`, `4. Xuất video`), a clutter-free 2-pane **Reusable Asset Vault** with real visual mini-thumbnails and Slide-Over creation drawers, a **100% Manual `.vscript.md` / `.json` Import & Non-Destructive Review Modal** with opt-in Quick-Fix checkboxes, and a pack-locked **Export View** showing the exact `product/<YYYYMMDD-HHmmss>_<slug>/` archive output and one-click `"Tạo video mới"` reset.

### Section 0 — UI Skill Reference Log
- **Status:** **Loaded and applied** (online clone succeeded).
- Shallow-cloned `https://github.com/anthropics/skills.git` into `.tmp-skill-refs/anthropics-skills` and read `skills/frontend-design/SKILL.md` (alongside workspace `frontend-design` guidelines) prior to finalizing Sections 2.1–2.4.
- Applied distinct dark creative-studio visual hierarchy, cohesive slate surface/border tokens, high-contrast preview stages, crisp Vietnamese typography (`Be Vietnam Pro` + `JetBrains Mono` tabular specs), and zero cramped/redundant panels across Launcher, AppShell, Asset Vault, Script Workspace, and Export views.
- Cleaned up `.tmp-skill-refs/` after completing the UI pass.

### Re-UI & Clutter Removal Highlights
- **Dark Creative Studio Default (`src/index.css`, `src/renderer/lib/theme.ts`):** Switched default theme to `'dark'` with deep slate canvas/surface tokens and an instant Dark/Light toggle in both the Launcher and Studio top bars.
- **Compact Single-Bar Shell & 4 Focused Steps (`src/renderer/layout/AppShell.tsx`, `src/App.tsx`, `src/renderer/lib/stepStatus.ts`):**
  - Single-bar header featuring Brand mark, Active Pack badge (`shortName · aspectRatio`), `"Phiên mới / Đổi thể loại"` (with confirmation dialog if unsaved shots exist), `"Skill & Mẫu"` modal trigger, Theme toggle, and Settings popover (system readiness, theme picker, license, shortcuts).
  - Replaced legacy 5-step + `ProjectTab` chrome with 4 focused steps (`1. Kịch bản`, `2. Tài nguyên`, `3. Xem trước`, `4. Xuất video`).
  - Eliminated noisy amber numeric step counters (`• 4`, `• 17`) and bottom-left orphan warnings; step indicators now show only active highlight, green checkmark when ready, or a red dot strictly when blocking errors exist. Validation warnings live inside a clean collapsible banner inside Step 1 (`Kịch bản`).
- **Fresh-Start 7-Pack Launcher (`src/renderer/context/ActivePackContext.tsx`, `src/renderer/features/launcher/PackLauncherView.tsx`, `PackSkillModal.tsx`):**
  - Displays all 7 Production Pack cards with bespoke vector preview artwork (+ optional thumbnail fallback), Vietnamese name, 1-line description, aspect ratio badge, technical spec readout, `"Xem Skill"`, and `"Bắt đầu"`.
  - Zero recent-project history; includes top-right `"Kho tài nguyên dùng lại"` shortcut so users can open and manage persistent assets directly from the Launcher.
- **Clutter-Free 2-Pane Reusable Asset Vault (`AssetsStudioView.tsx`, `CharactersView.tsx`, `BackgroundsManager.tsx`, `PropsManager.tsx`, `assetThumbnails.tsx`, `assetVaultFilter.ts`):**
  - Replaced generic blue dot placeholders with real mini-thumbnails (`CharacterMiniThumbnail`, `BackgroundMiniThumbnail`, `PropMiniThumbnail`).
  - Replaced clipped filter tabs (`Dự án ...`, `Sẵn (5...)`) with full-label filter pills (`Tất cả`, `Dựng sẵn`, `Tự lưu dùng lại`), search, category selector, and default `activePack` compatibility filtering with an explicit `"Hiện cả phong cách khác"` checkbox.
  - Killed the permanently docked 1/3 right-hand creation sidebar, removed the redundant `"Kho lưu lâu dài: 0 nhân vật..."` banner, and eliminated duplicate `"Nhân bản tùy biến"` buttons. Creation, 1-tap presets, and editing now live inside a clean **Slide-Over Drawer**, leaving a large centered preview stage + unified bottom control bar (`Phát sáng (Glow)`, `Viền Sticker trắng`, state/pose selector, single `Nhân bản tùy biến`, `Lưu dùng lại`, and `Thêm vào cảnh hiện tại`).
  - All character, background, and prop creations/edits persist immediately to `/api/local-characters` and `/api/library` and trigger pack context refresh.
- **Manual Script Workspace, Non-Destructive Import Review & Pack-Locked Export (`ScriptView.tsx`, `ShotDetailEditor.tsx`, `ScriptImportReviewModal.tsx`, `ExportView.tsx`):**
  - Step 1 toolbar exposes `"Nhập .vscript.md / .json"`, `"Copy Skill + Tài sản cho Agent"` (live bundle from `/api/packs/:packId/context`), and `"Tạo Prompt AI"` (topic-agnostic input + narrative structure picker).
  - `ShotDetailEditor.tsx` filters scene, prop, pose, expression, camera, transition, and overlay FX dropdowns to the active pack's catalog.
  - `ScriptImportReviewModal.tsx` provides drag-and-drop + file picker (`.vscript.md`, `.md`, `.json`) + paste tab -> `POST /api/packs/:packId/compile-script`, displaying format badge, shot count, duration, WPM, asset summary, collapsible shot preview table, explicit errors/warnings (Shot ID + line), interactive **opt-in Quick-Fix checkboxes** (re-compiles on toggle; never auto-mutates silently), `"Copy báo lỗi gửi Agent"`, and `"Nạp vào phiên làm việc"` (strictly disabled while blocking errors exist).
  - `ExportView.tsx` auto-locks resolution, aspect ratio, FPS (`activePack.meta.fps`), and loudness target (`activePack.audio.targetLufs`), previews the exact `product/<YYYYMMDD-HHmmss>_<slug>/` dual-file destination (`.mp4` + `.vscript.md`), and renders the post-export completion card with archived paths, one-click path copy, and `"Tạo video mới"` reset.

### Files Created / Modified

**Created:**
- `src/renderer/context/ActivePackContext.tsx`
- `src/renderer/features/launcher/PackLauncherView.tsx`
- `src/renderer/features/launcher/PackSkillModal.tsx`
- `src/renderer/features/assets/assetThumbnails.tsx`
- `src/renderer/features/assets/assetVaultFilter.ts`
- `src/renderer/features/script/ScriptImportReviewModal.tsx`

**Modified:**
- `src/index.css`
- `src/renderer/lib/theme.ts`
- `src/renderer/lib/stepStatus.ts`
- `src/renderer/i18n/vi.ts`
- `src/renderer/services/apiClient.ts`
- `src/renderer/layout/AppShell.tsx`
- `src/App.tsx`
- `src/renderer/features/assets/AssetsStudioView.tsx`
- `src/renderer/features/assets/BackgroundsManager.tsx`
- `src/renderer/features/assets/PropsManager.tsx`
- `src/renderer/features/characters/CharactersView.tsx`
- `src/renderer/features/script/ScriptView.tsx`
- `src/renderer/features/script/ShotDetailEditor.tsx`
- `src/renderer/features/export/ExportView.tsx`
- `src/renderer/__tests__/uiLogic.test.ts`
- `docs/REFACTOR_REPORT.md`

### Verification & Test Results
- **`npx vitest run`**: **20/20 test files passed — 172/172 tests passed** (including 8/8 tests in `src/renderer/__tests__/uiLogic.test.ts` verifying 4-step fresh-start launcher state, blocking error vs warning separation, 7-pack registry + agent bundle builder, pack-filtered Asset Vault + full non-truncated labels, manual Import Review opt-in Quick-Fix toggle & blocking-error guard with `compileInputScript`, and `product/` slug sanitization).
- **`npm run lint` (`tsc --noEmit`)**: **Passed with 0 errors**.
- **`npm run build` (Vite production bundle)**: **Succeeded cleanly**.
- **Cleanup Check**: `.tmp-skill-refs/` removed cleanly; `src/world/` untouched.

### Blockers, Assumptions & Handoff Notes for Prompt 3
- **No blockers:** TypeScript check, Vite production bundle, and all 172 unit/integration tests pass.
- **Handoff Notes for Prompt 3 (Engine / Visual Differentiation / Remotion Pack Renderers & QA):**
  - Every active session carries `project.packId` + `project.packVersion` + `project.sourceVscript`, and the active pack's full preset (`engine.stageMode`, `engine.lookId`, `engine.lightingPreset`, `character.rigStyle`, `character.stickerOutlinePx`, `captions`, `audio`) is synced on session creation and locked in `ExportView.tsx`.
  - `PackLauncherView.tsx` renders bespoke vector previews per pack and automatically overlays `pack.meta.thumbnail` whenever real rendered PNG/WEBP pack preview thumbnails are added in Prompt 3.
  - `PreviewView.tsx` and the 2D/2.5D/Remotion rendering pipelines can now read `project.packId` directly to dispatch pack-specific visual looks, lighting presets, sticker outlines, caption styles, and diagram rendering modes without modifying the Launcher or 4-step studio shell.

---

# VideoTool Phase 3 Refactor Report

## Phase 3 Summary

Phase 3 engine synchronization, flagship `sticker-diorama-25d` craft polish, full 7-pack completion, bespoke SVG pack preview generation, and documentation sync are complete. Every runtime subsystem — style resolution, 2D/2.5D stage rendering, character sticker & rig scaling, dynamic prop lighting & selective bloom, 2D beat overlays, Remotion & PixiJS captions, logic/scene linters, and 48kHz audio/SFX/voice mastering — is now **data-driven directly from `ProductionPack`** with zero scattered `if (packId === ...)` chains. All 7 production packs carry complete, topic-agnostic distilled `SKILL.md` directing guides, bespoke `public/packs/<packId>.svg` thumbnails, and 0-error `.vscript.md` sample scripts verified end-to-end across compiler, `LogicLinter`, `sceneValidator`, and the full 179-test Vitest suite.

### Section 0 — Pack-Specific External Skill Fetch & Distillation Log
- **Permanent Engine Skills Installed into `.agents/skills/`:**
  - `https://github.com/CloudAI-X/threejs-skills.git` → `.agents/skills/threejs-skills` (`lighting`, `materials`, `postprocessing`, `shaders`, `loaders`, `performance`)
  - `https://github.com/pixijs/pixijs-skills.git` → `.agents/skills/pixijs-skills` (PixiJS v8 render lifecycle, texture/filter memory hygiene, container batching)
- **All 12 Reference Skill Repositories Fetched (`git clone --depth 1` into `.tmp-skill-refs/`) & Distilled (12/12 succeeded, 0 failed):**
  1. `https://github.com/haidrrrry/claude-remotion-skill.git` — Distilled spring/bezier pacing curves, 3-property staggered entrances, `-14 LUFS` audio targets, and visual frame-check QA across all 7 packs.
  2. `https://github.com/CloudAI-X/threejs-skills.git` — Distilled physically plausible 3-point & practical `PointLight` staging, ACES Filmic tone mapping, selective bloom budgets, and shadow hygiene for `sticker-diorama-25d` & `ink-crosshatch`.
  3. `https://github.com/zocomputer/skills.git` (`External/threejs-shaders/SKILL.md`) — Distilled Fresnel rim highlights, branchless cel/crosshatch ink shading, and crisp silhouette contrast for `sticker-diorama-25d` & `ink-crosshatch`.
  4. `https://github.com/pixijs/pixijs-skills.git` — Distilled PixiJS v8 display-list layering, deterministic frame-time updates, and stroke/tint clarity for `classic-2d-cartoon`, `painted-2d-parallax`, and `papercut-25d`.
  5. `https://github.com/freshtechbro/claudedesignskills.git` (`.claude/skills/pixijs-2d/SKILL.md`) — Distilled filter-area bounding, particle budgeting, and parallax layer separation for 2D/2.5D packs.
  6. `https://github.com/BayramAnnakov/remotion-video-director.git` — Distilled shot-by-shot directing cadence, hook-to-payoff rhythm, and camera variety across 2D storytelling packs.
  7. `https://github.com/supermemoryai/skills.git` (`svg-animations/SKILL.md`) — Distilled layered bezier choreography and staggered reveal pacing for `papercut-25d` & `motion-diagram`.
  8. `https://github.com/anthropics/skills.git` (`canvas-design` & `algorithmic-art`) — Distilled limited 2–3 ink hex palettes, seeded risograph grain/halftone misregistration, and editorial composition grids for `riso-editorial` & `painted-2d-parallax`.
  9. `https://github.com/kajisho5/motion-graphics-skill.git` — Distilled clean alpha compositing, negative-space balance, and graphic kinetic typography for `riso-editorial` & `painted-2d-parallax`.
  10. `https://github.com/cathrynlavery/diagram-design.git` (`skills/diagram-design/SKILL.md`) — Distilled visual hierarchy, flow directionality, and visual anchor clarity for `motion-diagram`.
  11. `https://github.com/bybit-exchange/svg-diagram.git` (`SKILL.md`) — Distilled diagram layout linting, node spacing discipline, and zero-overlap label routing for `motion-diagram`.
  12. `https://github.com/awesome-skills/manim-skill.git` — Distilled mathematical/conceptual transformation pacing, sequential highlight focus, and non-overlapping vertical labels for `motion-diagram`.
- **Cleanup Verification:** `.tmp-skill-refs/` completely deleted after distillation (`CLEANUP_OK`), while `.agents/skills/threejs-skills` and `.agents/skills/pixijs-skills` remain installed cleanly.

### Files Created / Modified

**Created:**
- `src/scene/beatOverlays.ts` (deterministic PixiJS 2D beat overlays: `spark-burst`, `shock-lines`, `pulse-rings`, `wave-line`, `sweat-drop`, `exclamation`)
- `public/packs/sticker-diorama-25d.svg`
- `public/packs/classic-2d-cartoon.svg`
- `public/packs/painted-2d-parallax.svg`
- `public/packs/papercut-25d.svg`
- `public/packs/riso-editorial.svg`
- `public/packs/ink-crosshatch.svg`
- `public/packs/motion-diagram.svg`
- `src/packs/__tests__/phase3EngineAndPacks.test.ts`

**Modified:**
- **Engine & Render Pipeline:** `src/shared/schemas.ts`, `src/styles/resolver.ts`, `src/styles/combos.ts`, `src/styles/index.ts`, `src/layout/safeZones.ts`, `src/styles/captions.ts`, `src/remotion/RemotionCaptionOverlay.tsx`, `src/interaction/PropStateMachine.ts`, `src/render/look/LookPostPipeline.ts`, `src/scene3d/core/LightingPresets.ts`, `src/scene/threeStageRenderer.ts`, `src/scene3d/core/PlacementContract.ts`, `src/character/stickerFilter.ts`, `src/character/rigStyles.ts`, `src/character/rig.ts`, `src/render/frameRenderer.ts`, `src/scene/composer.ts`, `src/remotion/CartoonVideoComposition.tsx`, `src/remotion/PixiStageCanvas.tsx`, `src/renderer/services/exporter.ts`, `src/server/remotionRenderService.ts`, `src/packs/scriptCompiler/compiler.ts`
- **Validation & Audio:** `src/interaction/LogicLinter.ts`, `src/scene/sceneValidator.ts`, `src/renderer/services/ttsClient.ts`, `src/shared/audio/sfxSynth.ts`, `src/shared/audio/mixer.ts`, `src/shared/audio/index.ts`, `src/renderer/services/audioMixer.ts`, `src/server/ffmpegService.ts`
- **All 7 Production Packs:** `src/packs/{sticker-diorama-25d,classic-2d-cartoon,painted-2d-parallax,papercut-25d,riso-editorial,ink-crosshatch,motion-diagram}/{manifest.ts,visualPreset.ts,captionPreset.ts,audioPreset.ts,assets.ts,SKILL.md,sampleScript.vscript.md}`
- **Documentation & Report:** `PROJECT_ARCHITECTURE.md`, `docs/STYLE_PACK_DESIGN.md`, `docs/WRITING_STYLE_PACKS.md`, `docs/REFACTOR_REPORT.md`

### Pack-by-Pack Readiness Table

| Pack ID | Stage Mode | Look / Lighting | Character Framing & Rig | Captions (Words / Safe Bottom) | Audio (LUFS / SFX Flavor) | Thumbnail SVG | SKILL.md & Sample Script |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| `sticker-diorama-25d` *(Flagship)* | `three-25d` | `classic` · `candlelight` + Dynamic Prop `PointLight` + Selective Bloom | `stick-sticker` · 10px white border · **40–55%** height · snappy beats · anti-occlusion | `bold-outline` · ≤3 words · UPPERCASE · **24%** bottom | `-14 LUFS` · `diorama-pop` (`spark`, `thud`, `pop`, `whoosh`) | `/packs/sticker-diorama-25d.svg` | Distilled · 0-error `.vscript.md` |
| `classic-2d-cartoon` | `pixi-2d` | `classic` · `daylight-soft` | `classic-vector` · crisp ink outline · 38–52% height | `classic-box` · ≤6 words · **22%** bottom | `-14 LUFS` · `cartoon-soft` | `/packs/classic-2d-cartoon.svg` | Distilled · 0-error `.vscript.md` |
| `painted-2d-parallax` | `pixi-2d` | `painted-depth` · `golden-hour` | `painted-soft` · warm atmospheric rim · 36–50% height | `minimal-bar` · ≤6 words · **22%** bottom | `-14 LUFS` · `cinematic-subtle` | `/packs/painted-2d-parallax.svg` | Distilled · 0-error `.vscript.md` |
| `papercut-25d` | `pixi-2d` | `paper-cut` · `studio-paper` | `paper-craft` · layered drop shadow · 38–52% height | `paper-tag` · ≤5 words · **22%** bottom | `-14 LUFS` · `paper-craft` (`paper-flip`) | `/packs/papercut-25d.svg` | Distilled · 0-error `.vscript.md` |
| `riso-editorial` | `pixi-2d` | `riso` · `editorial-flat` | `editorial-ink` · limited 2–3 ink palette · 38–52% height | `karaoke` · ≤4 words · UPPERCASE · **23%** bottom | `-14 LUFS` · `editorial-click` | `/packs/riso-editorial.svg` | Distilled · 0-error `.vscript.md` |
| `ink-crosshatch` | `three-25d` | `crosshatch` · `dramatic-rim` | `ink-sketch` · hatched cel shading · 40–54% height | `bold-outline` · ≤4 words · **23%** bottom | `-14 LUFS` · `ink-dramatic` | `/packs/ink-crosshatch.svg` | Distilled · 0-error `.vscript.md` |
| `motion-diagram` | `pixi-2d` | `diagram-math` · `clean-slate` | `minimal-host` · diagram-first stage · 32–46% height | `math-plate` · ≤6 words · **22%** bottom | `-14 LUFS` · `tech-ui` | `/packs/motion-diagram.svg` | Distilled · 0-error `.vscript.md` |

### Verification & Test Results
- **`npx vitest run`**: **21/21 test files passed — 179/179 tests passed** (0 failures, including 7 new end-to-end Phase 3 tests covering all 7 pack sample scripts, SVG thumbnails, `buildProjectStyleFromPack` / `resolveProjectStyles`, vertical 9:16 safe zones, flagship 40–55% framing & anti-occlusion, dynamic prop `PointLight` + bloom coupling, 2D beat overlays, silence trimming, pack SFX flavors, `defaultVoiceId` resolution, and `PROP_OCCLUDING_FACE` linting in both `LogicLinter` and `sceneValidator`).
- **`compile_applet` (`npm run build`) & `lint_applet` (`tsc --noEmit`)**: Verified clean in final co-execution check.
- **Isolation & Hygiene Check**: `src/world/` untouched; no World 3D pack registered; `.tmp-skill-refs/` completely removed; every export archives `<slug>.mp4` + `<slug>.vscript.md` into `product/<YYYYMMDD-HHmmss>_<slug>/`.

### Remaining Known Limitations / Notes for Final QA
- **Headless Visual Snapshot Rendering**: Automated unit tests verify deterministic Three.js/PixiJS scene assembly, lighting presets, safe zones, audio curves, and `.vscript.md` compilation without launching a live Chromium GPU export. For final visual QA on real hardware, preview `sticker-diorama-25d` and `ink-crosshatch` in the browser to confirm WebGL2 bloom brightness and Vietnamese diacritic rendering (`Be Vietnam Pro`) at 1080×1920.
- **Local TTS Voice IDs**: `pack.audio.defaultVoiceId` activates automatically when a matching local VieNeu/reusable voice profile exists in `local-voices/`; otherwise it falls back cleanly to gender-matched or default TTS voices.

---

## Final QA Sign-Off

**Release Status:** **PASS — READY FOR RELEASE**
**Verification Date:** `2026-12-16`
**Executed Suites:** `npm run lint` (`tsc --noEmit`), `npm run build` (`vite build`), `npx vitest run` (22 test files / 188 tests), plus live HTTP API smoke checks against `http://127.0.0.1:3000`.

### Pass / Fail Verification Matrix (Checks 1–5)

| Check | Scope | Result | Verified Evidence / Command Output |
| :--- | :--- | :--- | :--- |
| **Check 1** | Static Analysis, Build Integrity & Dead UI Cleanup | **PASS** | `tsc --noEmit` exited `0` (0 errors); `vite build` succeeded cleanly; removed 8 orphaned pre-refactor legacy UI files (`ProjectTab.tsx`, `CharactersTab.tsx`, `ExportTab.tsx`, `PreviewTab.tsx`, `ScriptTab.tsx`, `StyleStudioPanel.tsx`, `CreateView.tsx`, `StyleStudioSection.tsx`); `src/world/` compiles & passes `worldSystem.test.ts` (5/5) while remaining excluded from `PRODUCTION_PACKS`. |
| **Check 2** | Full Automated Test Suite | **PASS** | `npx vitest run`: **22/22 test files passed — 188/188 tests passed** (0 skipped, 0 failed) across `packs`, `vscriptCompiler`, `phase3EngineAndPacks`, `finalQaRelease`, `productOutput`, `uiLogic`, `styles`, `studio`, `productionStandard`, `scene3dFramingAndScale`, `scene3dCore`, `sceneRealism`, `lookSystem`, `masterUpgrade`, `interactionSystem`, `exportPipeline`, `remotion`, `characters`, `assetLibrary`, `licenseSecurity`, `phase2`, and `worldSystem`. |
| **Check 3** | All 7 Production Packs Contract, Round-Trip & Legacy JSON | **PASS** | Verified exactly **7 packs** (`PACK_IDS.length === 7`, zero `world-3d-cinema`). All 9 required files exist per pack, `SKILL.md` is non-empty (>500 chars) and topic-agnostic, every `manifest.ts` thumbnail (`/packs/<packId>.svg`) exists on disk and serves HTTP `200` valid `<svg>`, `buildPackAssetCatalog(packId)` has 0 duplicate IDs, every `sampleScript.vscript.md` compiles with 0 blocking errors + passes `LogicLinter` & `validateSceneLogic` + round-trips cleanly through `serializeScriptToVscript()` → `compileInputScript()`. Legacy `.json` scripts omitting `packId` compile cleanly and default safely to `DEFAULT_PACK_ID`. |
| **Check 4** | Stateless Sessions, Reusable Asset Vault, Manual Review & `product/` Export | **PASS** | Live HTTP verified: `GET /api/packs` → `7` packs, `GET /api/projects` → `0` projects, `POST /api/sessions/fresh` → fresh ephemeral session (`sticker-diorama-25d`), `POST /api/packs/sticker-diorama-25d/compile-script` with typo `inventor-workshopp` → `ok: false`, `quickFixes: 1`, valid `agentErrorReport`, zero session mutation. Unit/integration verified: simulated restart clears `EphemeralSessionStore` & `cleanupStaleSessions()`; `local-characters` & `StudioLibraryStore` persist across store re-init and surface in `buildPackAssetCatalog()`; `archiveProductExport()` creates `product/<YYYYMMDD-HHmmss>_<slug>/` with non-empty `<slug>.mp4` + valid re-compilable `<slug>.vscript.md`, and temporary test artifacts were cleaned up leaving `product/` with `.gitkeep` only. |
| **Check 5** | Visual & Framing Sanity Check (Flagship `sticker-diorama-25d`) | **PASS** | Enforced 9:16 default resolution (`1080×1920`), character height ratio `[0.40, 0.55]` via `enforceCharacterScreenHeightRatio`, white sticker outline (`rigStyle: 'stick-sticker'`, `stickerOutlinePx: 10`), vertical caption safe zone (`safeZoneBottomPct: 24%`, verified within 22%–26% in `getSafeZoneLayout` & `getRemotionCaptionBoxStyle`), and dynamic prop light + selective bloom coupling (`active`/`on`/`powered` emitting with `lightIntensity > 1.0` and `bloomBoost > 0`; `off` emitting `0`). |

### Bugs & Dead Code Discovered and Fixed During QA
1. **Removed 8 orphaned pre-refactor UI components (Dead Code Cleanup):**
   - Deleted unused `src/renderer/components/{ProjectTab,CharactersTab,ExportTab,PreviewTab,ScriptTab,StyleStudioPanel}.tsx` and `src/renderer/features/create/{CreateView,StyleStudioSection}.tsx` so zero legacy Project History / 5-step UI files remain in the repository.
2. **Hardened `formatErrorsForAgent` defensive fallback (`src/packs/scriptCompiler/compiler.ts`):**
   - Made the second parameter `catalog?: PackAssetCatalog` optional with automatic fallback to `buildPackAssetCatalog(result.packId)`, eliminating a `TypeError: Cannot read properties of undefined (reading 'scenes')` when callers invoke `formatErrorsForAgent(compileResult)` directly.
3. **Added Permanent Release QA Suite (`src/packs/__tests__/finalQaRelease.test.ts`):**
   - Added 9 dedicated release-gate tests covering all 7 packs' 9-file contracts, `.vscript.md` round-trips, legacy JSON defaults, stateless restart cleanup, Reusable Asset Vault persistence, non-destructive typo Quick-Fix review, `product/` dual-file export archiving, and flagship `sticker-diorama-25d` framing & dynamic lighting.
4. **Aligned Flagship Rig Label in Phase 3 Readiness Table (`docs/REFACTOR_REPORT.md`):**
   - Updated `sticker-cutout` → `stick-sticker` to match the exact runtime `CharacterRigStyle` identifier.

### How to Start VideoTool Locally
- **Windows (Recommended 1-click launcher — auto-installs deps, prepares `.env`, opens browser & starts local VieNeu-TTS if configured):**
  ```bat
  start-local.bat
  ```
- **Development Server (macOS / Linux / Windows terminal — runs Express + Vite on `http://localhost:3000`):**
  ```bash
  npm run dev
  ```
- **Production Build & Server:**
  ```bash
  npm run build
  npm run start
  ```
- **Full Verification Commands:**
  ```bash
  npm run lint && npm test && npm run build
  ```

### 5-Click Manual Visual Smoke-Test Checklist (For User)
1. **Click 1 — Pack Launcher (`http://localhost:3000`):** Confirm the Dark Creative Studio launcher displays all **7 Production Pack cards** with bespoke SVG previews and **zero Recent Projects history**, then click **"Bắt đầu"** on **Sticker Diorama 2.5D** to open a clean fresh session.
2. **Click 2 — Manual Import Review (`1. Kịch bản` → `"Nhập .vscript.md / .json"`):** Paste a `.vscript.md` snippet with an intentional typo (e.g., `scene: inventor-workshopp`) to confirm the non-destructive modal shows the red blocking error, an interactive **opt-in Quick-Fix checkbox**, and `"Copy báo lỗi gửi Agent"` while keeping `"Nạp vào phiên làm việc"` disabled until fixed.
3. **Click 3 — Re-UI Reusable Asset Vault (`2. Tài nguyên`):** Confirm visual mini-thumbnails render for Characters, Backgrounds, and Props, filter tabs show full Vietnamese labels (`Tất cả`, `Dựng sẵn`, `Tự lưu dùng lại`), and clicking **"+ Tạo mới"** opens the clean Slide-Over drawer without cramping the central preview stage.
4. **Click 4 — Live Preview & Framing (`3. Xem trước`):** Load the `sticker-diorama-25d` sample script and visually verify 9:16 framing (~40%–55% character height), crisp white sticker cutout border, warm dynamic lamp glow when switching `state=off` → `state=powered`, and bold uppercase Vietnamese captions cleanly positioned above the 24% bottom safe zone.
5. **Click 5 — Export & `product/` Dual-File Output (`4. Xuất video`):** Run a short export, verify the completion banner displays the `product/<YYYYMMDD-HHmmss>_<slug>/` path containing both `<slug>.mp4` and `<slug>.vscript.md`, then click **"Tạo video mới"** to confirm a spotless reset back to the Launcher.

### Residual Risks / Manual Checks
- **Real GPU WebGL2 Visual Check:** Automated suites verify headless deterministic scene assembly, shader/lighting parameters, safe-zone math, and audio curves without launching a physical browser GPU. Performing Clicks 4–5 above on target local hardware completes final pixel-level sign-off (WebGL2 bloom intensity and Vietnamese font diacritics at 1080×1920).

---

### Post-Release Audit & Hardening — Laboratory Fallback & Explainer Board Remediation
- **Full Root-Cause Audit & Fix Report:** See [`docs/LAB_EXPLAINER_AUDIT.md`](./LAB_EXPLAINER_AUDIT.md) for the complete audit and verification of eliminating unintended laboratory/sci-fi tech-stage fallbacks (`science-lab`, `inventor-workshop`, `studio-board`) and enforcing pack-scoped `allowExplainerBoard` gating across all 7 packs, renderers, AI prompts, and UI editors (**23/23 test files — 200/200 Vitest tests passing**, `tsc --noEmit` & `vite build` clean).

### Post-Release Audit & Hardening — Character–Scene Grounding, 3D Depth Occlusion & Logical Interaction
- **Full Root-Cause Audit & Fix Report:** See [`docs/INTERACTION_GROUNDING_AUDIT.md`](./INTERACTION_GROUNDING_AUDIT.md) for the complete fix of grounded 3D camera framing (`y = 0`), Z-buffer depth-tested 3D sticker billboards (`depthTest`/`depthWrite` + contact shadows), semantic furniture/seat anchors, natural poses + 2-bone IK + pupil gaze + prop state coupling, and 5 new spatial linter rules (**24/24 test files — 205/205 Vitest tests passing**, `tsc --noEmit` & `vite build` clean).





