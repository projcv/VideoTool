# Pack Skill: Risograph / Editorial Motion (`riso-editorial`)

## 1. Visual Craft & Print-Poster Hierarchy
- **Stage Architecture (`pixi-2d` + `riso`):** Limited 2–3 ink Risograph palette (warm cream stock, cobalt/teal ink, coral-vermilion accent) with subtle paper grain and halftone depth.
- **90% Graphic Craft / 10% Text Discipline:** Keep every frame clean like a magazine cover. Use bold geometric focal props (`chart-up`, `document`, `magnifying-glass`, `clock`, `gear`) and flat-minimal character silhouettes (`34%–52%` screen height) with generous breathing margins — zero visual clutter or overlapping labels.
- **Strict Margin Containment:** Keep actors, props, and callouts comfortably inside vertical margins so bold editorial captions never collide with graphic focal elements.
- **Opt-In Data Cards & Scene Authenticity (`allowExplainerBoard: true`):** Only include an `explainer` data block when a shot genuinely presents quantitative metrics or comparisons — **never** auto-insert explainer boards on narrative commentary shots, and **never** default to `science-lab` or `inventor-workshop` unless the topic is explicitly scientific.

## 2. Editorial Pacing & Punchy Cuts
- **Argument-Driven Rhythm:** Move decisively at **2.4–4.8 seconds/shot** (max `7.0s`). Structure scripts as: provocative thesis (`SH001`) → contrasting evidence → structural insight → crisp takeaway & subscribe callout.
- **Graphic Transitions:** Punctuate topic pivots with `color-flash`, `slide`, or `wipe`; use `cut` for rapid point-counterpoint beats. Avoid repeating the same shot size more than **2 shots in a row**.
- **Alpha-Clean Layering:** Introduce 1 clear symbolic prop per claim and clear previous props (`- prop: clear`) before introducing a new comparison so silhouettes remain unmistakable.

## 3. Acting & Flat-Minimal Blocking
- **Snappy Graphic Poses:** Pair concise claims with decisive poses (`point`, `talk`, `shrug`, `think`, `hold`, `cheer`) and snappy state changes (`snappyTransitions: true`).
- **Optional Narrator-Free Cutaways:** Because `allowNoCharacter: true`, you can drop the character for a single high-impact graphic card shot (`- actor: clear`) when showcasing a headline chart or key object.

## 4. Captions, Safe Zones & Audio Polish
- **Bold Editorial Captions (`karaoke`, uppercase):** Auto-chunked to `≤4` words per beat (`≤22` words/line, `125–170 WPM` sweet spot) seated cleanly above the `24%` bottom safe zone so each punchy keyword pops like a magazine pull-quote.
- **Tactile Print Audio:** Trim silence (`trimSilenceMs: 120`), accentuate beats with crisp `click`, `chime`, and `pop` cues (`sfxPackId: editorial-clicks`), auto-duck minimal-pulse BGM, and normalize to `-14 LUFS`.

## 5. Exact `.vscript.md` Contract
```markdown
---
pack: riso-editorial
title: Short Editorial Commentary Title
ratio: 9:16
cast:
  - khoa: Anh Khoa (male)
---

## SH001 | scene: studio-board | cam: zoom-in | light: studio | size: medium | duration: 3.4s
- khoa [left]: pose=point, mood=surprised, facing=right
- prop: chart-up [right] state=pulse
- sfx: click
- transition: color-flash
> Vì sao một thiết kế càng ít chi tiết lại càng khiến người xem nhớ lâu hơn?
```
