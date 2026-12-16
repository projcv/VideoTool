# Pack Skill: Motion Diagram (`motion-diagram`)

## 1. Visual Craft & Information Hierarchy
- **Stage Architecture (`remotion-diagram` + `diagram-math`):** Clean dark-blueprint grid canvas with deterministic step indicators, crisp vector iconography, and zero background noise.
- **Density Discipline ("Highest-Quality Move Is Deletion"):**
  - Keep every diagram frame lean: **≤9 visual nodes**, **≤12 directional links**, and **≤2 focal highlight accents**.
  - Maintain clear spatial separation between icons/blocks so labels never collide with arrows or grid lines.
  - Keep captions and visual elements strictly separated — visual transitions carry the structural transformation while captions provide concise verbal scaffolding.
- **Optional Zero-Character Mode (`allowNoCharacter: true`):** You may run full diagram-only shots (`- actor: clear`) or keep a subtle `flat-minimal` presenter (`24%–40%` height) anchored cleanly to the side so diagrams own the center canvas.

## 2. Step-by-Step Explainer Pacing
- **Stable Camera Framing:** Default to `cam: static` (`preferStaticExplainer: true`) so viewers can read relationships effortlessly. Use gentle `zoom-in` or `slide` transitions only when stepping into a sub-component.
- **Progressive Reveal Cadence:** Hold each conceptual step for **3.0–6.0 seconds** (max `8.5s`). Reveal one causal stage per shot: Input → Process/Mechanism → Output/Metric → Summary.
- **Allowed Clean Environments (`allowExplainerBoard: true`):** Default analytical canvas is `studio-board`; only select `science-lab` or `inventor-workshop` when the script explicitly discusses laboratory experiments or mechanical invention (`studio-board`, `classroom`, `office`, `bank`, `ancient-library`, `science-lab`, `space-station`, `inventor-workshop`). Only attach `explainer` blocks with intentional non-empty data items.

## 3. Props & Visual Contract
- Pair each explanation step with clean conceptual icons (`gear`, `arrow-right`, `chart-up`, `chart-down`, `atom`, `lightbulb`, `battery`, `calculator`, `document`, `clock`).
- Clear stale props via `- prop: clear` whenever shifting from one diagram model to the next so old elements never clutter the grid.

## 4. Captions, Safe Zones & Audio Polish
- **Math-Plate Captions (`math-plate`):** Structured clean caption strip (`≤6` words/beat, `≤25` words/line, `115–155 WPM` sweet spot) anchored strictly above the `23%` bottom safe zone.
- **Clean Technical Audio:** Trim silence (`trimSilenceMs: 140`), punctuate step transitions with minimal `click`, `ding`, or `chime` cues (`sfxPackId: diagram-clean`), auto-duck calm BGM, and normalize to `-14 LUFS`.

## 5. Exact `.vscript.md` Contract
```markdown
---
pack: motion-diagram
title: Short Conceptual Explainer Title
ratio: 9:16
cast:
  - host: Giảng Viên (male)
---

## SH001 | scene: studio-board | cam: static | light: studio | size: wide | duration: 4.0s
- host [left]: pose=point, mood=neutral, facing=right
- prop: gear [right] state=spin
- sfx: click
- transition: fade
> Mọi hệ thống hiệu quả đều vận hành theo ba bước rõ ràng: đầu vào, xử lý và phản hồi.
```
