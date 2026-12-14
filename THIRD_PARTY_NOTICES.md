# THIRD-PARTY NOTICES & LICENSING

Cartoon Studio (`RenderVideoTool`) respects open-source licenses and maintains full provenance for all style recipes, procedural DSP synthesizers, typography, and runtime dependencies.

---

## 1. Style Pack Visual & Workflow Inspirations (MIT License)

The visual direction, shader architecture, multi-look choreography, and story-formula taxonomy in `src/styles/` are inspired by the following open-source repositories under the **MIT License** (no GPL/AGPL code or third-party binary media assets are bundled):

1. **`cth9191/animate`** — *MIT License*
   - Reference for procedural 2D animation aesthetics: craft paper-cut lighting/textures (`paper-cut`), clean technical/mathematical diagram grids (`diagram-math`), two-color screenprint/risograph registration (`riso`), multi-layer 2.5D parallax depth (`painted-depth`), and ink crosshatching (`crosshatch`).
   - All PixiJS v8 GLSL fragment shaders and TypeScript renderers in `src/styles/looks/` were implemented from scratch in-house to run single-pass within 4GB VRAM budgets and maintain strict frame determinism.

2. **`fahniazz/claude-shorts-skills`** — *MIT License*
   - Reference for short-form vertical (9:16) storytelling cadence, topic pack taxonomy, story formulas (`problem-agitate-solve`, `weird-choice-right`, `evolution-ladder`, `true-process-beats`, `myth-vs-fact`), Vietnamese karaoke caption timing, and factual claims review (`claims[]`).

---

## 2. Procedural Audio & SFX (100% In-House, Zero External Media)

- **Background Music (`src/shared/audio/synthMusic.ts`)**: All 6 procedural music presets (`lofi-daily`, `upbeat-story`, `warm-ambient`, `minimal-pulse`, `dramatic-tension`, `none`) are synthesized mathematically in pure TypeScript at **48 kHz PCM** using seeded deterministic oscillators and envelopes. **License**: Internal / Royalty-Free.
- **Sound Effects (`src/shared/audio/sfxSynth.ts`)**: All 7 cues (`pop`, `chime`, `ding`, `click`, `paper-flip`, `swoosh`, `whoosh-fast`) are synthesized deterministically in pure TypeScript at **48 kHz PCM**. **License**: Internal / Royalty-Free.

---

## 3. Vietnamese Typography (Self-Hosted, Zero CDN — SIL Open Font License 1.1)

Self-hosted in `/public/fonts/` (`latin` + `vietnamese` WOFF2 subsets, declared via `/public/fonts/fonts.css`):
- **Be Vietnam Pro** (400, 500, 600, 700) — SIL Open Font License 1.1 (OFL-1.1)
- **JetBrains Mono** (400, 500, 600) — SIL Open Font License 1.1 (OFL-1.1)

---

## 4. Core Runtime & Build Dependencies

| Package | License | Purpose |
| :--- | :--- | :--- |
| `react`, `react-dom` | MIT | Frontend SPA UI |
| `pixi.js` (v8) | MIT | Deterministic 2D WebGL rendering & custom GLSL filters |
| `zod` (v4) | MIT | Strict schema validation for Script JSON v3.2, Style Packs & QA Reports |
| `tailwindcss` (v4) | MIT | Styling system |
| `lucide-react` | ISC | UI icons |
| `express` | MIT | Local backend server & REST API |
| `vite`, `vitest`, `tsx`, `typescript` | MIT / Apache-2.0 | Dev server, test runner, bundler & typechecker |
| `@google/genai` | Apache-2.0 | Optional server-side Gemini TTS fallback |
| `FFmpeg` / `ffprobe` (external CLI binary, user-installed) | LGPL / GPL (invoked as external subprocess) | Video H.264/AAC encoding, loudnorm & QA probing |

---

## 5. Scene Realism, Procedural Backgrounds & External Images (v3.3)

- **Zero New Dependencies**: The v3.3 scene realism, world-scale, perspective camera, and 16 multi-layer procedural background engines (`src/scene/`) were built entirely in-house with TypeScript + PixiJS v8 — **no additional npm packages** were added.
- **Architectural Scale References (`docs/scene-refs/REFERENCE.md`, `src/scene/refs/`)**: All real-world dimensional anchors (Vietnamese residential doors, ceiling heights, furniture, vehicles, and lighting profiles) are factual measurements compiled internally under **CC0 / Public Domain**; no third-party copyrighted reference photos are bundled in the repository.
- **User-Uploaded External Backgrounds (R7)**: Users may optionally upload their own `PNG`, `JPG`, or `WEBP` background images per shot (stored locally inside each project's `backgrounds/` directory). Users are responsible for ensuring they hold valid copyright, CC0, or commercial usage rights for any images they upload, and may record provenance in `externalBackground.licenseNote`.

