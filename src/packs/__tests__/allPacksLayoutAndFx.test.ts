import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { buildPackAssetCatalog, compileInputScript, PACK_IDS, PRODUCTION_PACK_LIST } from '../index';
import { computeSweatDropFrameState } from '../../scene/beatOverlays';
import {
  buildCharacterProtectedBoxes,
  computePropVisualHalfExtents,
  computeRectIntersectionArea,
  computeScreenSpaceSpeakerAnchor,
  makeCenteredRect,
  resolveNonOverlappingPropPositions,
  type CharacterBoxInput,
  type PropLayoutInput,
} from '../../scene/layoutSolver';
import { buildPropView } from '../../scene/props';

const ELECTRICITY_VSCRIPT = `---
pack: sticker-diorama-25d
title: Dòng điện được tạo ra thế nào?
ratio: 9:16
cast:
- nam: Anh Nam (male)
---

## SH001 | scene: living-room | cam: desk_medium | light: night | duration: 3.0s
- nam [center]: pose=think, mood=worried
- prop: lightbulb [right] state=off
- fx: exclamation
- sfx: click
- transition: cut
> Bật công tắc, nhưng điện từ đâu ra?

## SH002 | cam: reaction_closeup | duration: 3.2s
- nam [center]: pose=shrug, mood=thinking
- prop: smartphone [left] state=off
- fx: sweat-drop
- sfx: pop
- transition: cut
> Mất điện một phút, mọi thứ đứng hình.

## SH003 | cam: cutaway_overview | light: candlelight | duration: 3.4s
- nam [left]: pose=point, mood=surprised
- prop: clear
- prop: magnet [right] state=active
- prop: coil-generator [right] state=active
- fx: pulse-rings
- sfx: spark
- transition: color-flash
> Bí mật nằm ở nam châm và cuộn dây.

## SH004 | cam: desk_medium | light: indoor_warm | duration: 3.4s
- nam [left]: pose=talk, mood=happy
- prop: gear [right] state=active
- fx: spark-burst
- sfx: whoosh-fast
- transition: whip-pan
> Nam châm quay nhanh, dòng điện liền sinh ra.

## SH005 | scene: river-bank | cam: cutaway_overview | light: day | duration: 3.4s
- nam [left]: pose=point, mood=happy
- prop: clear
- prop: water-drop [right] state=active
- prop: gear [right] state=active
- fx: wave-line
- sfx: pop
- transition: fade
> Sức nước chảy mạnh sẽ đẩy tua-bin quay đều.

## SH006 | scene: street | cam: desk_medium | light: day | duration: 3.2s
- nam [left]: pose=talk, mood=thinking
- prop: clear
- prop: transformer-box [right] state=powered
- prop: house-model [right] state=glow
- fx: spark-burst
- sfx: spark
- transition: slide
> Điện qua trạm biến áp, chạy thẳng về nhà.

## SH007 | scene: living-room | cam: reaction_closeup | light: day | duration: 3.0s
- nam [center]: pose=hold, mood=happy
- prop: clear
- prop: lightbulb [right] state=glow
- fx: shock-lines
- sfx: ding
- transition: color-flash
> Nhờ vậy, căn phòng lại bừng sáng ngay!

## SH008 | cam: desk_medium | duration: 3.4s
- nam [center]: pose=cheer, mood=happy
- sfx: chime
- transition: cut
> Đăng ký kênh để đón xem tập tiếp nhé!
`;

describe('All-Packs Layout, Prop Separation, Prop States & Beat Overlay Physics', () => {
  it('sweat-drop starts strictly on forehead/temple (below headTopY) and falls monotonically downward with gravity', () => {
    const headCenterX = 540;
    const headTopY = 580;
    const headRadiusPx = 68;

    const samples = [50, 200, 450, 700, 950, 1150, 1380].map((ms) =>
      computeSweatDropFrameState({
        headCenterX,
        headTopY,
        headRadiusPx,
        facing: 'right',
        stageWidth: 1080,
        stageHeight: 1920,
        shotLocalTimeMs: ms,
      }),
    );

    for (const s of samples) {
      // Must NEVER float above the crown of the head
      expect(s.foreheadStartY).toBeGreaterThan(headTopY);
      expect(s.y).toBeGreaterThanOrEqual(s.foreheadStartY);
      // Must hug the temple side (within 1.0 * headRadius horizontally of head center)
      expect(Math.abs(s.x - headCenterX)).toBeLessThanOrEqual(headRadiusPx);
    }

    // Strictly falling downward throughout the entire cycle (never flies upward!)
    for (let i = 1; i < samples.length; i += 1) {
      expect(samples[i]!.y).toBeGreaterThan(samples[i - 1]!.y);
    }

    // Smooth fade-in at forehead start and fade-out at cheek bottom so loop reset never snaps visibly
    const atStart = computeSweatDropFrameState({
      headCenterX,
      headTopY,
      headRadiusPx,
      facing: 'right',
      stageWidth: 1080,
      stageHeight: 1920,
      shotLocalTimeMs: 0,
    });
    const atMid = computeSweatDropFrameState({
      headCenterX,
      headTopY,
      headRadiusPx,
      facing: 'right',
      stageWidth: 1080,
      stageHeight: 1920,
      shotLocalTimeMs: 650,
    });
    const atEnd = computeSweatDropFrameState({
      headCenterX,
      headTopY,
      headRadiusPx,
      facing: 'right',
      stageWidth: 1080,
      stageHeight: 1920,
      shotLocalTimeMs: 1440,
    });
    expect(atStart.alpha).toBeLessThan(0.1);
    expect(atMid.alpha).toBeGreaterThan(0.85);
    expect(atEnd.alpha).toBeLessThan(0.1);
  });

  it('screen-space speaker anchor maps 2D camera zoom/pan accurately into stage coordinates', () => {
    const anchor = computeScreenSpaceSpeakerAnchor({
      world2D: {
        charX: 300,
        charYFeet: 1410,
        heightPx: 720,
        cameraTransform: {
          pivotX: 540,
          pivotY: 960,
          camX: 40,
          camY: -20,
          camScale: 1.2,
        },
      },
      facing: 'right',
      stageWidth: 1080,
      stageHeight: 1920,
    });

    // Expected screen X: 540 + 40 + (300 - 540) * 1.2 = 580 - 288 = 292
    expect(anchor.headCenterX).toBeCloseTo(292, 1);
    expect(anchor.headCenterY).toBeGreaterThan(anchor.headTopY);
    expect(anchor.headRadiusPx).toBeGreaterThan(60);
  });

  it('compiles the 8-shot science test script with zero prop-vs-prop overlap and coherent camera/lighting', () => {
    const compiled = compileInputScript(ELECTRICITY_VSCRIPT, 'sticker-diorama-25d');
    expect(compiled.ok).toBe(true);
    expect(compiled.script).not.toBeNull();
    const shots = compiled.script!.shots;
    expect(shots).toHaveLength(8);

    // Camera presets map coherently to shotSize (desk_medium -> medium, reaction_closeup -> close-up, cutaway_overview -> wide)
    expect(shots[0]!.shotSize).toBe('medium');
    expect(shots[1]!.shotSize).toBe('close-up');
    expect(shots[2]!.shotSize).toBe('wide');

    // Lighting inherits cleanly across shots on the same scene (SH001 light: night -> SH002 living-room stays night)
    expect(shots[0]!.lightingPreset).toBe('night');
    expect(shots[1]!.lightingPreset).toBe('night');
    expect(shots[2]!.lightingPreset).toBe('candlelight');
    expect(shots[3]!.lightingPreset).toBe('indoor_warm');
    expect(shots[4]!.lightingPreset).toBe('day');

    // Off props must NOT glow
    expect(shots[0]!.props[0]!.propId).toBe('lightbulb');
    expect(shots[0]!.props[0]!.state).toBe('off');
    expect(shots[0]!.props[0]!.glow).toBeFalsy();

    const sh2Phone = shots[1]!.props.find((p) => p.propId === 'smartphone');
    expect(sh2Phone?.state).toBe('off');
    expect(sh2Phone?.glow).toBeFalsy();

    // Multi-prop shots (SH003: 2 props, SH004: 3 props inherited+added, SH005: 2 props, SH006: 2 props) must have ZERO AABB overlap!
    for (const shot of shots) {
      const charBoxes: CharacterBoxInput[] = shot.characters.map((c) => ({
        x: c.slot === 'left' ? 300 : c.slot === 'right' ? 780 : 540,
        yFeet: 1410,
        heightPx: 860,
        scale: 1.5,
        facing: c.facing,
      }));
      const propInputs: PropLayoutInput[] = shot.props.map((p, idx) => ({
        id: `${idx}:${p.propId}`,
        propId: p.propId,
        x: p.x,
        y: p.y,
        scale: p.scale ?? 1,
      }));
      const resolved = resolveNonOverlappingPropPositions({
        props: propInputs,
        characters: charBoxes,
        stageWidth: 1080,
        stageHeight: 1920,
        safeTop: 230,
        captionTop: 1420,
      });

      // Verify zero prop-vs-prop overlaps
      for (let i = 0; i < resolved.length; i += 1) {
        for (let j = i + 1; j < resolved.length; j += 1) {
          const area = computeRectIntersectionArea(resolved[i]!.rect, resolved[j]!.rect);
          expect(area, `${shot.id} props ${resolved[i]!.propId} & ${resolved[j]!.propId} overlapped`).toBeLessThanOrEqual(1);
        }
      }

      // Verify zero prop-vs-character-head overlaps
      const { headBoxes } = buildCharacterProtectedBoxes(charBoxes);
      for (const rp of resolved) {
        for (const hb of headBoxes) {
          const headOverlap = computeRectIntersectionArea(rp.rect, hb);
          expect(headOverlap, `${shot.id} prop ${rp.propId} covered character head`).toBeLessThanOrEqual(1);
        }
      }
    }
  });

  it('guarantees zero prop overlaps and valid layouts across ALL 7 production packs (sample scripts + science test)', () => {
    const packs = PRODUCTION_PACK_LIST;
    expect(packs.map((p) => p.id).sort()).toEqual([...PACK_IDS].sort());

    for (const pack of packs) {
      // 1. Sample script of each pack
      const samplePath = path.resolve(process.cwd(), `src/packs/${pack.id}/sampleScript.vscript.md`);
      const sampleRaw = fs.readFileSync(samplePath, 'utf8');
      const sampleCompiled = compileInputScript(sampleRaw, pack.id);
      expect(sampleCompiled.ok, `sampleScript failed for ${pack.id}`).toBe(true);
      expect(sampleCompiled.script).not.toBeNull();

      const isLandscape = pack.meta.defaultAspectRatio === '16:9';
      const stageW = isLandscape ? 1920 : 1080;
      const stageH = isLandscape ? 1080 : 1920;

      for (const shot of sampleCompiled.script!.shots) {
        const charBoxes: CharacterBoxInput[] = shot.characters.map((c) => ({
          x:
            c.slot === 'left'
              ? Math.round(stageW * 0.28)
              : c.slot === 'right'
                ? Math.round(stageW * 0.72)
                : Math.round(stageW * 0.5),
          yFeet: Math.round(stageH * 0.78),
          heightPx: Math.round(stageH * pack.character.screenHeightRatio[0]),
          scale: 1,
        }));
        const propInputs: PropLayoutInput[] = shot.props.map((p, idx) => ({
          id: `${idx}:${p.propId}`,
          propId: p.propId,
          x: p.x,
          y: p.y,
          scale: p.scale ?? 1,
        }));
        const resolved = resolveNonOverlappingPropPositions({
          props: propInputs,
          characters: charBoxes,
          stageWidth: stageW,
          stageHeight: stageH,
          safeTop: isLandscape ? 70 : 230,
          captionTop: isLandscape ? 860 : 1420,
        });

        for (let i = 0; i < resolved.length; i += 1) {
          for (let j = i + 1; j < resolved.length; j += 1) {
            expect(
              computeRectIntersectionArea(resolved[i]!.rect, resolved[j]!.rect),
              `${pack.id} ${shot.id} prop overlap`,
            ).toBeLessThanOrEqual(1);
          }
        }
      }

      // 2. Motion-diagram specific: SH002 [left], [center], [right] single props align on a clean horizontal row
      if (pack.id === 'motion-diagram') {
        const sh2 = sampleCompiled.script!.shots[1]!;
        expect(sh2.props.length).toBe(3);
        expect(sh2.props[0]!.y).toBe(sh2.props[2]!.y);
      }

      // 3. Compile-time multi-prop check: 3 stacked props on [right] produce non-overlapping compiled coordinates
      const catalog = buildPackAssetCatalog(pack.id);
      const firstScene = catalog.scenes[0]!.id;
      const stackedScript = `---
pack: ${pack.id}
title: Stress Multi-Prop Test
ratio: ${pack.meta.defaultAspectRatio}
cast:
- host: Host (male)
---

## SH001 | scene: ${firstScene} | duration: 3.2s
- host [left]: pose=point, mood=happy
- prop: lightbulb [right] state=off
- prop: gear [right] state=active
- prop: magnet [right] state=active
- fx: sweat-drop, spark-burst
> Kiểm tra ba đạo cụ cùng bên phải không chồng đè nhau.
`;
      const stressCompiled = compileInputScript(stackedScript, pack.id);
      expect(stressCompiled.ok, `stress multi-prop failed for ${pack.id}`).toBe(true);
      const stressProps = stressCompiled.script!.shots[0]!.props;
      expect(stressProps).toHaveLength(3);
      for (let i = 0; i < stressProps.length; i += 1) {
        for (let j = i + 1; j < stressProps.length; j += 1) {
          const a = stressProps[i]!;
          const b = stressProps[j]!;
          const extA = computePropVisualHalfExtents(a.propId, a.scale ?? 1, 4);
          const extB = computePropVisualHalfExtents(b.propId, b.scale ?? 1, 4);
          const rectA = makeCenteredRect(a.x, a.y, extA.halfW, extA.halfH);
          const rectB = makeCenteredRect(b.x, b.y, extB.halfW, extB.halfH);
          expect(
            computeRectIntersectionArea(rectA, rectB),
            `${pack.id} compiled stacked props overlapped`,
          ).toBeLessThanOrEqual(1);
        }
      }
    }
  });

  it('builds prop views cleanly for off vs active/glow states without throwing', () => {
    const offBulb = buildPropView('lightbulb', { state: 'off', glow: false, timeSec: 1.0 });
    const glowBulb = buildPropView('lightbulb', { state: 'on', glow: true, timeSec: 1.0 });
    const offPhone = buildPropView('smartphone', { state: 'off', glow: false, timeSec: 1.0 });
    const activeGear = buildPropView('gear', { state: 'active', timeSec: 1.5 });
    const glowHouse = buildPropView('house-model', { state: 'powered', glow: true, timeSec: 1.0 });
    const poweredBox = buildPropView('transformer-box', { state: 'powered', glow: true, timeSec: 1.0 });

    expect(offBulb.children.length).toBeGreaterThan(0);
    expect(glowBulb.children.length).toBeGreaterThan(offBulb.children.length);
    expect(offPhone.children.length).toBeGreaterThan(0);
    expect(activeGear.children.length).toBeGreaterThan(0);
    expect(glowHouse.children.length).toBeGreaterThan(0);
    expect(poweredBox.children.length).toBeGreaterThan(0);

    offBulb.destroy({ children: true });
    glowBulb.destroy({ children: true });
    offPhone.destroy({ children: true });
    activeGear.destroy({ children: true });
    glowHouse.destroy({ children: true });
    poweredBox.destroy({ children: true });
  });

  it('verifies user attached science .vscript.md file on disk compiles cleanly if present', () => {
    const filePath = path.resolve(process.cwd(), 'public/assets/aistudio/update_khoa_h_c_58e0f7fa.md');
    if (!fs.existsSync(filePath)) return;
    const raw = fs.readFileSync(filePath, 'utf8');
    const res = compileInputScript(raw, 'sticker-diorama-25d');
    expect(res.ok).toBe(true);
    expect(res.script?.shots).toHaveLength(8);
  });
});
