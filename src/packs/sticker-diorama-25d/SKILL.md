# Pack Skill: 2.5D Sticker Diorama (`sticker-diorama-25d`)

## 1. Visual Craft & 3D-to-2D Contrast
- **Stage Architecture (`three-25d`):** Depth-layered 3D diorama rooms (warm key light + cool shadow fill + atmospheric vignette) paired with crisp flat-shaded 2D sticker characters (`rigStyle: stick-sticker`, `stickerOutlinePx: 10`).
- **Character Screen Presence (40%–55% Rule):** In vertical `9:16` (`1080x1920`, `30fps`), characters must occupy **40%–55%** of frame height. Never push actors so far back that facial expressions become unreadable.
- **Anti-Occlusion Rule:** Foreground desks, tables, and counters stay strictly below the character's mid-torso/face sightline. Place hero props slightly left or right of center so faces remain 100% unobstructed.
- **Light-to-Dark Storytelling (`dynamicPropLight: true`):** Start tension beats in dim/moody lighting (`light: night` or `candlelight` with `state=off`), then trigger a clear illumination jump (`state=active` / `state=powered` / `state=glow`) to spike the scene `PointLight` and selective bloom right on the realization beat.
- **Scene Authenticity & No Explainer Boards (`allowExplainerBoard: false`):** Always choose a `scene:` that genuinely matches the story's setting (`living-room`, `cafe`, `office`, `street`, `park`, `classroom`, `forest-camp`, etc.). **Never** default to `science-lab`, `inventor-workshop`, or `studio-board` unless the narrative explicitly takes place in a lab/workshop. **Never** emit explainer boards, whiteboards, or chart overlays — tell the story visually through characters, props, and diorama staging.

## 2. Beat Pacing & Cause-Effect Momentum
- **One Idea Per Shot:** Keep each shot focused on a single visual reveal or emotional reaction (**1.8–3.5 seconds** average; hard ceiling **5.5 seconds**).
- **Hook-Proof-Payoff Arc:**
  1. **0–3s Hook (`SH001`):** Open with an immediate visual curiosity gap (dim room, surprising prop, or bold question).
  2. **Cause → Effect Beats (`SH002`–`SH00N-1`):** Every spoken claim triggers an instant visual answer — a prop lighting up, a snappy pose snap (`snappyTransitions: true`), or a 2D beat overlay.
  3. **Payoff & Outro:** Close with bright resolution (`light: day` or `studio`), triumphant reaction, and a clean call to subscribe.
- **Camera Pattern Interrupts:** Never repeat the same shot size more than **2 shots in a row**. Rotate reusable diorama presets:
  - `desk_medium` — hero behind workbench/table with clear prop sightlines.
  - `reaction_closeup` — tight chest-up punch-in for surprise, realization, or punchlines.
  - `cutaway_overview` — elevated pullback to reveal the full room or cause-effect setup.
- **Snappy Cuts & Motion Curves:** Prefer crisp `cut` or `whip-pan` between beats within the same room; reserve `color-flash` for eureka moments and `fade` for location/time shifts. Never use bouncy motion (`bounce`/`hop`/`spin`) on `sad` or `worried` beats.

## 3. 2D Beat Overlays & Acting Discipline
- **2D Comic Beat FX:** Accentuate peak moments via `- fx:` with lightweight vector beat overlays (`spark-burst`, `shock-lines`, `pulse-rings`, `wave-line`, `sweat-drop`, `exclamation`). Limit to 1–2 beat overlays per shot so the frame never feels cluttered.
- **Snappy Pose/Expression Switching:** Change pose (`point`, `think`, `shrug`, `hold`, `cheer`) and mood (`surprised`, `thinking`, `worried`, `happy`) cleanly on shot boundaries so each beat reads in <0.25 seconds.
- **State Inheritance:** Omit repeating `scene`, `light`, actors, or props when they persist across consecutive shots. Use `- prop: clear` or `- actor: clear` only when intentionally resetting the stage.

## 4. Captions, Safe Zones & Broadcast Audio
- **Punchy 1–3 Word Captions (`bold-outline`, uppercase):** Keep dialogue crisp (`≤22` words/line, `130–175 WPM` sweet spot) so auto-chunked 1–3 word beats pop cleanly without stacking into walls of text.
- **Vertical Safe Zone (`24%` bottom):** Keep captions strictly above the bottom `24%` TikTok/Shorts chrome zone and clear of the right-edge action bar (`14%`). Never overlap cues or bleed captions across shot cuts.
- **Audio Polish:** Trim dead air (`trimSilenceMs: 120`), punctuate transitions and prop toggles with snappy SFX (`pop`, `spark`, `whoosh-fast`, `ding`), auto-duck BGM under speech, and normalize final output to `-14 LUFS`.

## 5. Exact `.vscript.md` Contract
```markdown
---
pack: sticker-diorama-25d
title: Short Topic-Agnostic Title
ratio: 9:16
cast:
  - host: Người Dẫn (male)
---

## SH001 | scene: living-room | cam: desk_medium | light: night | duration: 3.0s
- host [center]: pose=think, mood=worried
- prop: lightbulb [right] state=off
- sfx: click
- transition: cut
> Câu mở đầu ngắn gọn, đánh thẳng vào nghịch lý trong ba giây đầu tiên!

## SH002 | cam: reaction_closeup | light: candlelight | duration: 2.6s
- host [center]: pose=point, mood=surprised
- prop: lightbulb [right] state=powered
- fx: spark-burst
- sfx: spark
- transition: color-flash
> Ngay khi công tắc bật lên, toàn bộ căn phòng bừng sáng ngay lập tức!
```
