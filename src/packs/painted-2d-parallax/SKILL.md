# Pack Skill: Painted 2D Parallax (`painted-2d-parallax`)

## 1. Visual Craft & Atmospheric Depth
- **Stage Architecture (`three-25d` + `painted-depth`):** Painterly multi-layer environments with soft dusk/dawn color harmony, warm-to-cool depth separation, and organic ambient motion.
- **90% Atmosphere / 10% Text Principle:** Let painted scenery, lighting shifts (`day`, `dusk`, `night`), and subtle weather particles (`sunbeams`, `leaves`, `rain`, `snow`, `night-vignette`) carry the emotional weight rather than crowding the frame with stickers or text callouts.
- **Grounded Composition:** Frame characters at `32%–50%` vertical height so the sky, horizon, and painted background architecture breathe naturally around them.
- **Scene Authenticity & No Explainer Boards (`allowExplainerBoard: false`):** Match `scene:` authentically to the story environment — **never** default to `science-lab`, `inventor-workshop`, or `studio-board`. **Never** emit explainer boards, whiteboards, or chart overlays.

## 2. Cinematic Camera & Pacing Discipline
- **Contemplative Rhythm:** Hold shots for **3.0–6.0 seconds** (max `8.5s`) so parallax depth reads smoothly without jarring cuts.
- **Graceful Camera Moves:** Favor `drift`, `pan-right`, `pan-left`, `pull-out`, and gentle `zoom-in`. Avoid harsh `whip-pan` or jittery cuts unless punctuating a deliberate narrative turn.
- **Smooth Location Dissolves:** Use `fade` (cross-dissolve feel) whenever transitioning between outdoor environments or time-of-day moods; use `cut` only for intimate continuation inside the same setting.

## 3. Acting & Weather Coherence
- **Lighting-Weather Harmony:** Match weather FX logically to time of day and setting:
  - `sunbeams` belongs with `day` or `dusk` outdoors — never `night`.
  - `rain` and `leaves` belong outdoors — never inside indoor rooms.
  - `night-vignette` pairs cleanly with `night` scenes and warm handheld props like `lantern`.
- **Natural Acting:** Use unhurried poses (`idle`, `walk-1`, `sit`, `think`, `hold`, `talk`) and keep dramatic/reflective scenes strictly free of bouncy cartoon motions.

## 4. Captions, Safe Zones & Audio Polish
- **Captions (`classic-box`):** Clean readable cadence (`≤6` words/beat, `≤26` words/line, `115–155 WPM` sweet spot), kept comfortably above the `22%` bottom safe zone.
- **Ambient Audio:** Trim gentle silence (`trimSilenceMs: 160`), keep SFX subtle (`swoosh`, `chime`), auto-duck calm BGM cleanly under voiceover, and normalize to `-14 LUFS`.

## 5. Exact `.vscript.md` Contract
```markdown
---
pack: painted-2d-parallax
title: Short Atmospheric Story Title
ratio: 9:16
cast:
  - an: Minh An (female)
---

## SH001 | scene: forest-camp | cam: drift | light: dusk | size: wide | duration: 4.5s
- an [left]: pose=think, mood=thinking, facing=right
- prop: lantern [right] state=glow
- fx: sunbeams
- transition: fade
> Có những câu trả lời chỉ hiện ra khi ta chịu chậm lại một nhịp giữa chiều muộn.
```
