# THIRD-PARTY NOTICES & LICENSING

Cartoon Studio (`RenderVideoTool`) respects open-source licenses and maintains full provenance for all style recipes, procedural DSP synthesizers, typography, and runtime dependencies.

---

## 1. Style Pack Visual & Workflow Inspirations (MIT License)

The visual direction, shader architecture, multi-look choreography, and story-formula taxonomy in `src/styles/` are inspired by the following open-source repositories under the **MIT License** (no GPL/AGPL code or third-party binary media assets are bundled):

1. **`cth9191/animate`** — *MIT License*
   - Reference for procedural 2D animation aesthetics: craft paper-cut lighting/textures (`paper-cut`), clean technical/mathematical diagram grids (`diagram-math`), two-color screenprint/risograph registration (`riso`), multi-layer 2.5D parallax depth (`painted-depth`), and ink crosshatching (`crosshatch`).
   - All PixiJS v8 GLSL fragment shaders and TypeScript renderers in `src/styles/looks/` were implemented from scratch in-house to run single-pass within 4GB VRAM budgets and maintain strict frame determinism.

2. **`fahniazz/claude-shorts-skills`** — *MIT License*
   - Reference for short-form vertical (9:16) storytelling cadence, topic pack taxonomy, story formulas (`problem-agitate-solve`, `hook-3points-cta`, `myth-vs-fact`, `mini-story-twist`, `true-process-beats`), Vietnamese karaoke caption timing, and factual claims review (`claims[]`).

---

## 2. Procedural Audio & SFX (100% In-House, Zero External Media)

- **Background Music (`src/shared/audio/synthMusic.ts`)**: All 5 procedural music moods (`lofi-daily`, `upbeat-story`, `warm-ambient`, `minimal-pulse`, `none`) are synthesized mathematically in pure TypeScript at **48 kHz PCM** using seeded deterministic oscillators and envelopes. **License**: Internal / Royalty-Free.
- **Sound Effects (`src/shared/audio/sfxSynth.ts`)**: All 6 cues (`pop`, `chime`, `click`, `paper-flip`, `swoosh`, `whoosh-fast`) are synthesized deterministically in pure TypeScript at **48 kHz PCM**. **License**: Internal / Royalty-Free.

---

## 3. Vietnamese Typography (SIL Open Font License 1.1)

Loaded via Google Fonts in `index.html`:
- **Be Vietnam Pro** — SIL Open Font License 1.1 (OFL-1.1)
- **Plus Jakarta Sans** — SIL Open Font License 1.1 (OFL-1.1)
- **Noto Serif** — SIL Open Font License 1.1 (OFL-1.1)
- **JetBrains Mono** — SIL Open Font License 1.1 (OFL-1.1)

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
