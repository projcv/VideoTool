# Pack Skill: Paper-Cut 2.5D Craft (`papercut-25d`)

## 1. Visual Craft & Layered Pop-Up Aesthetics
- **Stage Architecture (`three-25d` + `paper-cut`):** Warm handcrafted paper layers with subtle deckle edges (`stickerOutlinePx: 4`), soft drop shadows between depth planes, and cozy studio illumination (`lightingPreset: indoor_warm`).
- **Tactile Depth Staging:** Treat each shot like a page in a pop-up storybook — separate background paper hills/walls, mid-ground actors (`34%–52%` screen height), and clean foreground paper props so shadow depth shines.
- **Cozy Color Discipline:** Favor warm paper creams, terracotta, sage, and ochre moods (`indoor_warm`, `day`, `dusk`) over harsh neon contrast.
- **Scene Authenticity & No Explainer Boards (`allowExplainerBoard: false`):** Always match `scene:` to the narrative setting — **never** default to `science-lab`, `inventor-workshop`, or `studio-board`. **Never** inject explainer boards or chart overlays; convey ideas via handcrafted paper props and storybook staging.

## 2. Storytelling Cadence & Tactile Transitions
- **Page-Turn Pacing:** Keep shots warm and unhurried at **2.8–5.5 seconds** (max `7.5s`), revealing one clear crafted idea per page.
- **Signature Transitions:** Lead scene changes with `paper-wipe` (auto-paired with warm `paper-flip` foley) or gentle `slide` / `fade`. Keep consecutive identical shot sizes to `≤3`.
- **Staggered Visual Reveals:** Introduce a fresh prop or concept cleanly on each page turn (e.g., `open-book` → `house-model` → `gear`) and clear old clutter via `- prop: clear` when turning to a new chapter.

## 3. Acting & Craft Prop Blocking
- **Gentle Storybook Motion:** Use warm expressive poses (`talk`, `hold`, `point`, `think`, `sit`, `wave`, `cheer`) with smooth transitions (`snappyTransitions: false`) so movement feels handcrafted rather than abrupt.
- **Anti-Occlusion & Sightlines:** Place hero paper props to the left or right of the narrator so paper edges frame the actor rather than blocking facial expressions.

## 4. Captions, Safe Zones & Foley Audio
- **Paper-Tag Captions (`paper-tag`):** Tactile card captions (`≤6` words/beat, `≤24` words/line, `120–160 WPM`), seated cleanly above the `22%` bottom safe zone.
- **Craft Audio:** Trim silence (`trimSilenceMs: 140`), lean on `paper-flip` and warm `chime` cues (`sfxPackId: paper-craft`), auto-duck gentle lo-fi BGM, and master to `-14 LUFS`.

## 5. Exact `.vscript.md` Contract
```markdown
---
pack: papercut-25d
title: Short Handcrafted Story Title
ratio: 9:16
cast:
  - thu: Chị Thư (female)
---

## SH001 | scene: ancient-library | cam: zoom-in | light: indoor_warm | size: wide | duration: 4.0s
- thu [left]: pose=hold, mood=happy, facing=right
- prop: open-book [right] state=float
- sfx: paper-flip
- transition: paper-wipe
> Chào các bạn! Mỗi trang giấy mở ra đều giấu một câu chuyện nhỏ thú vị đang chờ ta khám phá.
```
