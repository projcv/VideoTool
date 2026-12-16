# Pack Skill: Ink / Crosshatch Noir (`ink-crosshatch`)

## 1. Visual Craft & Chiaroscuro Contrast
- **Stage Architecture (`pixi-2d` + `crosshatch`):** Graphic pen-and-ink crosshatching with deep obsidian shadows, rim-lit silhouettes, and stark monochrome/sepia tension (`lightingPreset: night`).
- **Shadow-First Composition:** Favor moody settings (`night`, `candlelight`, `dusk`) with crisp focal props (`magnifying-glass`, `lantern`, `keys`, `clock`, `document`) that anchor the viewer's eye through high-contrast light pools.
- **Expressive Framing:** Keep actors at `36%–54%` screen height and leverage deliberate `low-angle` / `high-angle` perspectives to create authority, vulnerability, or suspense.
- **Scene Authenticity & No Explainer Boards (`allowExplainerBoard: false`):** Choose atmospheric noir locations matching the investigation — **never** default to `science-lab`, `inventor-workshop`, or `studio-board`. **Never** emit explainer boards or chart overlays; show evidence through props and noir framing.

## 2. Suspenseful Pacing & Reveal Structure
- **Deliberate Tension Cadence:** Hold shots for **2.8–5.5 seconds** (max `8.0s`) so atmospheric beats and dramatic pauses land with weight.
- **Clue-by-Clue Escalation:**
  1. **Mystery Hook (`SH001`):** Open with an unanswered question, anomaly, or looming shadow.
  2. **Clue Beats (`SH002`–`SH00N-1`):** Reveal one concrete detail per shot using slow `zoom-in`, `push-in`, or `drift` camera tension.
  3. **Twist / Resolution:** Break tension cleanly with a `color-flash` or `fade` reveal before closing with a grounded subscribe callout.
- **Zero Cartoon Slapstick:** Strictly forbid bouncy motions (`bounce`/`hop`/`spin`) on `worried`, `sad`, or suspense beats.

## 3. Weather, Transitions & Acting
- **Noir Atmosphere FX:** Pair outdoor night scenes with `rain` or `night-vignette`; keep indoor scenes dry (`none` or `night-vignette` only).
- **Clean Dramatic Cuts:** Use `fade` for time/location leaps, `cut` for tense beat-to-beat edits, and `wipe` for dossier/chapter shifts. Keep consecutive identical shot sizes to `≤3`.

## 4. Captions, Safe Zones & Audio Polish
- **Minimal Bar Captions (`minimal-bar`):** Crisp, understated captions (`≤6` words/beat, `≤24` words/line, `115–155 WPM`) positioned cleanly above the `22%` bottom safe zone so they never compete with crosshatched artwork.
- **Tension Audio:** Trim silence (`trimSilenceMs: 150`), punctuate turns with restrained `swoosh`, `click`, or `thud` cues (`sfxPackId: noir-tension`), auto-duck dramatic-tension BGM, and normalize to `-14 LUFS`.

## 5. Exact `.vscript.md` Contract
```markdown
---
pack: ink-crosshatch
title: Short Suspense Investigation Title
ratio: 9:16
cast:
  - hai: Thám Tử Hải (male)
---

## SH001 | scene: pho-co | cam: zoom-in | light: night | angle: low-angle | size: wide | duration: 4.0s
- hai [left]: pose=think, mood=worried, facing=right
- prop: lantern [right] state=glow
- fx: rain
- transition: fade
> Mười hai giờ đêm, con phố im bặt — nhưng chiếc đồng hồ cổ vẫn gõ sai đúng một nhịp.
```
