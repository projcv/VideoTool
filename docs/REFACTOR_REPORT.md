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
