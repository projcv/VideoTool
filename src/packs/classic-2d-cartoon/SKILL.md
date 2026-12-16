# Pack Skill: Classic Flat 2D Cartoon (`classic-2d-cartoon`)

## 1. Visual Craft & 2D Staging Discipline
- **Stage Architecture (`pixi-2d`):** Clean flat-shaded 2D cartoon world (`lookId: classic`, `rigStyle: classic`, `stickerOutlinePx: 0`) optimized for crisp silhouettes, fast readability, and zero visual clutter.
- **Multi-Character Dialogue Blocking (180° Rule):**
  - Keep two speaking characters on consistent sides within the same location: left actor uses `[left]` with `facing=right`; right actor uses `[right]` with `facing=left`.
  - Never flip left/right positions mid-conversation in the same scene.
  - Only **one character speaks at a time** per dialogue beat; the listener shifts pose/mood reactively (`idle`, `think`, `surprised`, `happy`).
- **Character Screen Presence:** Maintain `36%–56%` vertical screen height on `9:16` (`1080x1920`, `30fps`), grounded cleanly on walkable floor zones.
- **Scene Authenticity & No Explainer Boards (`allowExplainerBoard: false`):** Match `scene:` to the real story location (`cafe`, `living-room`, `office`, `street`, `park`, etc.) — **never** default to `science-lab`, `inventor-workshop`, or `studio-board`. **Never** add explainer boards, whiteboards, or chart overlays in this storytelling pack.

## 2. Directing Cadence & Narrative Flow
- **One Idea Per Shot:** Keep shots crisp at **2.5–5.5 seconds** (max `8.5s`). Follow the 4-beat arc: hook (`SH001`) → friction/question → clear proof/example → warm payoff & subscribe call-to-action.
- **Shot Size Variety:** Alternate `wide` (establish both speakers) → `medium` (dialogue exchange) → `close-up` (reaction punchline). Never repeat the same shot size more than **3 times consecutively**.
- **Transitions & Performance Discipline:**
  - Use clean `cut` inside the same location; use `fade` or `slide` when jumping to a new room or time of day.
  - Keep props focused (1–2 active story props per shot) so every object earns its place via the Visual Contract.
  - Never pair `bounce`/`hop`/`spin` motions with `sad` or `worried` emotions.

## 3. Acting, Props & State Inheritance
- **Expressive Silhouette Poses:** Match spoken intent to readable poses (`talk`, `point`, `shrug`, `think`, `hold`, `wave`, `cheer`, `sit`).
- **State Inheritance:** Omit repeating unchanged `scene`, `light`, actors, or props in consecutive shots. Clear props explicitly with `- prop: clear` or individual actors with `- <id>: clear` when resetting the frame.

## 4. Captions, Safe Zones & Audio Polish
- **Captions (`bold-outline`):** Up to `6` words per beat, `≤26` words per line (`120–165 WPM` sweet spot), anchored safely above the bottom `22%` vertical UI zone.
- **Broadcast Audio:** Trim leading/trailing silence (`trimSilenceMs: 140`), layer light cartoon SFX (`pop`, `swoosh`, `ding`), auto-duck BGM under dialogue, and normalize to `-14 LUFS`.

## 5. Exact `.vscript.md` Contract
```markdown
---
pack: classic-2d-cartoon
title: Short Topic-Agnostic Dialogue Title
ratio: 9:16
cast:
  - minh: Anh Minh (male)
  - lan: Chị Lan (female)
---

## SH001 | scene: cafe | cam: static | light: day | size: wide | duration: 3.6s
- minh [left]: pose=talk, mood=happy, facing=right
- lan [right]: pose=think, mood=thinking, facing=left
- prop: coffee-cup [center] state=none
- transition: cut
> minh: Chào các bạn! Vì sao có người làm ít việc hơn nhưng kết quả lại cao gấp đôi?
```
