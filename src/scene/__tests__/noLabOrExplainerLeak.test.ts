import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { Container } from 'pixi.js';
import { describe, expect, it } from 'vitest';
import { lintVideoScriptForPack } from '../../interaction/LogicLinter';
import {
  buildPackAssetCatalog,
  compileInputScript,
  getPackById,
  LAB_SCENE_IDS,
  pickNeutralFallbackScene,
  resolveAssetForPack,
  type PackId,
} from '../../packs';
import { EphemeralSessionStore } from '../../server/sessionStore';
import { DEFAULT_SETTINGS, STARTER_CHARACTERS } from '../../shared/assets';
import { ScriptSchema, type ExplainerBlock, type Script } from '../../shared/schemas';
import { buildTimeline, resolveStateAt } from '../../shared/timeline';
import { resolveProjectStyles } from '../../styles';
import { resolveAutoDirectForScript } from '../autoDirect';
import { composeSceneOnStage } from '../composer';
import {
  buildExplainerGraphic,
  canRenderExplainerBoard,
  hasRenderableExplainerContent,
} from '../explainer';
import { validateSceneLogic } from '../sceneValidator';
import { buildThreeScene } from '../threeScenes';

const STORYTELLING_PACKS: readonly PackId[] = [
  'sticker-diorama-25d',
  'classic-2d-cartoon',
  'painted-2d-parallax',
  'papercut-25d',
  'ink-crosshatch',
];

const SAMPLE_EXPLAINER: ExplainerBlock = {
  type: 'bar-chart',
  title: 'Tỷ lệ tăng trưởng 2026',
  unit: '%',
  items: [
    { label: 'Quý 1', value: 35, color: '#38BDF8' },
    { label: 'Quý 2', value: 65, color: '#22C55E' },
  ],
};

function makeStoryScript(packId: PackId, overrides?: { backgroundId?: string; explainer?: ExplainerBlock; emptyCharacters?: boolean }): Script {
  const hostId = STARTER_CHARACTERS[0]!.id;
  return ScriptSchema.parse({
    version: '3.2',
    packId,
    meta: {
      topic: 'Câu chuyện đời thường ở quán cà phê',
      language: 'vi',
      targetDurationMs: 30000,
      seed: 2026,
    },
    shots: [
      {
        id: 'SH001',
        title: 'Mở đầu câu chuyện',
        backgroundId: overrides?.backgroundId ?? 'cafe',
        characters: overrides?.emptyCharacters
          ? []
          : [
              {
                characterId: hostId,
                slot: 'center',
                facing: 'right',
                initialPose: 'talk',
                initialEmotion: 'happy',
                scale: 1,
                motion: 'none',
                startAtMs: 0,
              },
            ],
        props: [],
        explainer: overrides?.explainer,
        lines: [
          {
            speaker: hostId,
            text: 'Chào các bạn! Hôm nay chúng ta có 3 câu chuyện thú vị và hơn 200 chi tiết đời thường rất đáng nhớ.',
            emotion: 'happy',
            pose: 'talk',
          },
        ],
        camera: 'static',
        transition: 'cut',
      },
    ],
  });
}

describe('Regression: No Silent Laboratory Fallback & No Unwanted Explainer Board Leaks', () => {
  // ---------------------------------------------------------------------------
  // 1. NO LAB FALLBACK
  // ---------------------------------------------------------------------------
  describe('1. No silent laboratory or tech-stage fallback', () => {
    it('never falls back to science-lab, inventor-workshop, or studio-board for unknown scenes in storytelling packs', () => {
      for (const packId of STORYTELLING_PACKS) {
        const pack = getPackById(packId)!;
        const catalog = buildPackAssetCatalog(packId);
        const neutralFallback = pickNeutralFallbackScene(catalog, pack);

        expect(LAB_SCENE_IDS.has(neutralFallback)).toBe(false);
        expect(neutralFallback).not.toBe('studio-board');

        const res = resolveAssetForPack('scene', 'unregistered-neighborhood-alley', packId, catalog);
        expect(res.found).toBe(false);
        expect(res.usedFallback).toBe(true);
        expect(LAB_SCENE_IDS.has(res.resolvedId)).toBe(false);
        expect(res.resolvedId).not.toBe('studio-board');
        expect(res.diagnostics.length).toBeGreaterThan(0);
      }
    });

    it('uses a neutral non-lab scene and emits UNKNOWN_SCENE_FALLBACK when SH001 omits scene: in .vscript.md', () => {
      const vscriptNoScene = [
        '---',
        'pack: sticker-diorama-25d',
        'title: Chuyện nhà hàng xóm',
        'ratio: 9:16',
        'cast:',
        '  - host: Anh Minh (male)',
        '---',
        '',
        '## SH001 | cam: desk_medium | light: day | duration: 3.0s',
        '- host [center]: pose=talk, mood=happy',
        '> Chào các bạn! Hôm nay mình kể chuyện buổi sáng ở nhà.',
      ].join('\n');

      const compiled = compileInputScript(vscriptNoScene, 'sticker-diorama-25d');
      expect(compiled.ok).toBe(true);
      expect(compiled.script).not.toBeNull();
      const firstBg = compiled.script!.shots[0]!.backgroundId;
      expect(LAB_SCENE_IDS.has(firstBg)).toBe(false);
      expect(firstBg).not.toBe('studio-board');
      expect(compiled.diagnostics.some((d) => d.code === 'UNKNOWN_SCENE_FALLBACK')).toBe(true);
    });

    it('creates fresh ephemeral sessions without defaulting to laboratory scenes across all 7 packs', () => {
      const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'cartoon-session-test-'));
      try {
        const store = new EphemeralSessionStore(tmpDir);
        const allPacks: PackId[] = [...STORYTELLING_PACKS, 'riso-editorial', 'motion-diagram'];
        for (const packId of allPacks) {
          const project = store.createFreshSession(packId);
          const bgId = project.script.shots[0]!.backgroundId;
          expect(LAB_SCENE_IDS.has(bgId)).toBe(false);
          if (STORYTELLING_PACKS.includes(packId)) {
            expect(bgId).not.toBe('studio-board');
          }
          store.disposeSession(project.id);
        }
      } finally {
        fs.rmSync(tmpDir, { recursive: true, force: true });
      }
    });

    it('routes unknown 3D backgroundId to a neutral warm indoor room instead of neon studio-board', () => {
      const unknownBuilt = buildThreeScene({
        backgroundId: 'completely-unknown-custom-room',
        timeOfDay: 'day',
        seed: 42,
        includeForegroundDesk: false,
        maxAnisotropy: 1,
        enableShadows: false,
      });
      const unknownChildNames = unknownBuilt.bgGroup.children.map((c) => c.name);
      expect(
        unknownChildNames.includes('living_floor') || unknownChildNames.includes('neutral_fallback_floor'),
      ).toBe(true);
      expect(unknownBuilt.backgroundHex).not.toBe(0x0a1326);
      unknownBuilt.dispose();

      // Explicit 'studio-board' must remain intact for diagram mode
      const studioBuilt = buildThreeScene({
        backgroundId: 'studio-board',
        timeOfDay: 'day',
        seed: 42,
        includeForegroundDesk: false,
        maxAnisotropy: 1,
        enableShadows: false,
      });
      expect(studioBuilt.backgroundHex).toBe(0x0a1326);
      studioBuilt.dispose();
    });

    it('emits UNKNOWN_SCENE_FALLBACK in both sceneValidator and LogicLinter for unrecognized backgroundId', () => {
      const script = makeStoryScript('classic-2d-cartoon', {
        backgroundId: 'nonexistent-fantasy-attic',
      });
      const validatorWarnings = validateSceneLogic(script, STARTER_CHARACTERS, {
        activePack: getPackById('classic-2d-cartoon'),
      });
      expect(validatorWarnings.some((w) => w.code === 'UNKNOWN_SCENE_FALLBACK')).toBe(true);

      const lintReport = lintVideoScriptForPack(script, getPackById('classic-2d-cartoon'));
      expect(lintReport.warnings.some((w) => w.code === 'UNKNOWN_SCENE_FALLBACK')).toBe(true);
    });
  });

  // ---------------------------------------------------------------------------
  // 2. NO AUTO-EXPLAINER
  // ---------------------------------------------------------------------------
  describe('2. No automatic explainer injection for storytelling scripts', () => {
    it('never spawns shot.explainer or explainer sceneType on storytelling scripts with numbers and long narration', () => {
      const storyVscript = [
        '---',
        'pack: classic-2d-cartoon',
        'title: Ba bài học quản lý thời gian',
        'ratio: 9:16',
        'cast:',
        '  - minh: Anh Minh (male)',
        '---',
        '',
        '## SH001 | scene: living-room | cam: static | light: day | duration: 4.5s',
        '- minh [center]: pose=talk, mood=happy',
        '> Chào các bạn! 80 phần trăm hiệu suất đến từ 20 phần trăm công việc quan trọng nhất mỗi buổi sáng.',
        '',
        '## SH002 | scene: cafe | cam: zoom-in | light: day | duration: 4.2s',
        '- minh [center]: pose=point, mood=thinking',
        '> Chỉ cần 3 bước đơn giản trong 15 phút đầu ngày là bạn tiết kiệm được 2 giờ làm việc.',
      ].join('\n');

      const compiled = compileInputScript(storyVscript, 'classic-2d-cartoon');
      expect(compiled.ok).toBe(true);
      expect(compiled.script).not.toBeNull();
      for (const shot of compiled.script!.shots) {
        expect(shot.explainer).toBeUndefined();
      }

      const resolved = resolveProjectStyles(compiled.script!);
      expect(resolved.allowExplainerBoard).toBe(false);
      for (const s of resolved.shots) {
        expect(s.allowExplainerBoard).toBe(false);
        expect(s.sceneType).toBe('story');
      }
    });

    it('does not classify 0-character shots as explainer or trigger explainer autoDirect when allowExplainerBoard is false', () => {
      const zeroCharScript = makeStoryScript('painted-2d-parallax', {
        backgroundId: 'forest-camp',
        emptyCharacters: true,
      });
      const resolved = resolveProjectStyles(zeroCharScript);
      expect(resolved.allowExplainerBoard).toBe(false);
      expect(resolved.shots[0]!.sceneType).toBe('story');

      const strayExplainerScript = makeStoryScript('sticker-diorama-25d', {
        backgroundId: 'living-room',
        explainer: SAMPLE_EXPLAINER,
      });
      const decisions = resolveAutoDirectForScript(strayExplainerScript, true, {
        allowExplainerBoard: false,
      });
      expect(decisions.get('SH001')?.shotSize).toBe('establishing');
    });
  });

  // ---------------------------------------------------------------------------
  // 3. HARD STYLE GATE
  // ---------------------------------------------------------------------------
  describe('3. Hard allowExplainerBoard style gate across compiler, resolver, linter, and renderer', () => {
    it('sets allowExplainerBoard=false on all 5 storytelling packs and true on diagram/editorial packs', () => {
      for (const packId of STORYTELLING_PACKS) {
        expect(getPackById(packId)!.engine.allowExplainerBoard).toBe(false);
      }
      expect(getPackById('motion-diagram')!.engine.allowExplainerBoard).toBe(true);
      expect(getPackById('riso-editorial')!.engine.allowExplainerBoard).toBe(true);
    });

    it('strips stray legacy explainer blocks during JSON compilation for non-diagram packs with a diagnostic warning', () => {
      for (const packId of STORYTELLING_PACKS) {
        const legacyScript = makeStoryScript(packId, {
          backgroundId: 'living-room',
          explainer: SAMPLE_EXPLAINER,
        });
        const compiled = compileInputScript(JSON.stringify(legacyScript), packId);
        expect(compiled.ok).toBe(true);
        expect(compiled.script!.shots[0]!.explainer).toBeUndefined();
        expect(compiled.diagnostics.some((d) => d.code === 'EXPLAINER_SUPPRESSED_FOR_PACK')).toBe(true);
      }
    });

    it('suppresses explainer board rendering in buildExplainerGraphic and composeSceneOnStage even if stray explainer exists', () => {
      expect(canRenderExplainerBoard(SAMPLE_EXPLAINER, false)).toBe(false);
      expect(
        hasRenderableExplainerContent({
          type: 'bar-chart',
          title: '   ',
          unit: '',
          items: [],
        }),
      ).toBe(false);

      const blockedNode = buildExplainerGraphic({
        block: SAMPLE_EXPLAINER,
        shotLocalTimeMs: 500,
        shotDurationMs: 4000,
        hasCharacters: true,
        allowExplainerBoard: false,
      });
      expect(blockedNode.children.length).toBe(0);
      blockedNode.destroy({ children: true });

      const emptyNode = buildExplainerGraphic({
        block: { type: 'flow-steps', title: '   ', unit: '', items: [] },
        shotLocalTimeMs: 500,
        shotDurationMs: 4000,
        hasCharacters: false,
        allowExplainerBoard: true,
      });
      expect(emptyNode.children.length).toBe(0);
      emptyNode.destroy({ children: true });

      // Compose a shot that carries a stray explainer under sticker-diorama-25d:
      // stage child count MUST equal the identical shot without explainer!
      const pack = getPackById('sticker-diorama-25d')!;
      const withStray = makeStoryScript('sticker-diorama-25d', {
        backgroundId: 'living-room',
        explainer: SAMPLE_EXPLAINER,
      });
      const withoutStray = makeStoryScript('sticker-diorama-25d', {
        backgroundId: 'living-room',
      });

      const tlWith = buildTimeline(withStray, {}, DEFAULT_SETTINGS);
      const tlWithout = buildTimeline(withoutStray, {}, DEFAULT_SETTINGS);
      const stateWith = resolveStateAt(tlWith, withStray, STARTER_CHARACTERS, 400, 1080)!;
      const stateWithout = resolveStateAt(tlWithout, withoutStray, STARTER_CHARACTERS, 400, 1080)!;

      const stageWith = new Container();
      const stageWithout = new Container();

      composeSceneOnStage(stageWith, stateWith, {
        seed: 2026,
        captionsEnabled: false,
        captionStyle: 'bold-outline',
        showSafeArea: false,
        showShotCodeHud: false,
        activePack: pack,
        sceneQuality: 'standard',
      });
      composeSceneOnStage(stageWithout, stateWithout, {
        seed: 2026,
        captionsEnabled: false,
        captionStyle: 'bold-outline',
        showSafeArea: false,
        showShotCodeHud: false,
        activePack: pack,
        sceneQuality: 'standard',
      });

      expect(stageWith.children.length).toBe(stageWithout.children.length);
      stageWith.destroy({ children: true });
      stageWithout.destroy({ children: true });

      // Linter also flags stray explainer on storytelling pack
      const lint = lintVideoScriptForPack(withStray, pack);
      expect(lint.warnings.some((w) => w.code === 'EXPLAINER_NOT_ALLOWED_FOR_PACK')).toBe(true);
    });
  });

  // ---------------------------------------------------------------------------
  // 4. INTENTIONAL DIAGRAM MODE PRESERVED & SKILL HYGIENE
  // ---------------------------------------------------------------------------
  describe('4. Intentional motion-diagram mode preserved & pack SKILL hygiene', () => {
    it('preserves explicit non-empty explainer blocks for motion-diagram across compiler, resolver, and renderer', () => {
      const diagramPack = getPackById('motion-diagram')!;
      const diagramScript = makeStoryScript('motion-diagram', {
        backgroundId: 'studio-board',
        explainer: SAMPLE_EXPLAINER,
      });

      const compiled = compileInputScript(JSON.stringify(diagramScript), 'motion-diagram');
      expect(compiled.ok).toBe(true);
      expect(compiled.script!.shots[0]!.explainer).toBeDefined();
      expect(compiled.diagnostics.some((d) => d.code === 'EXPLAINER_SUPPRESSED_FOR_PACK')).toBe(false);

      const resolved = resolveProjectStyles(compiled.script!);
      expect(resolved.allowExplainerBoard).toBe(true);
      expect(resolved.shots[0]!.allowExplainerBoard).toBe(true);

      expect(canRenderExplainerBoard(SAMPLE_EXPLAINER, true)).toBe(true);

      // Provide minimal headless canvas stub so PixiJS CanvasTextMetrics runs cleanly in Node Vitest
      const prevDocument = (globalThis as { document?: unknown }).document;
      const prevCtx2d = (globalThis as { CanvasRenderingContext2D?: unknown }).CanvasRenderingContext2D;
      if (typeof prevCtx2d === 'undefined') {
        (globalThis as { CanvasRenderingContext2D?: unknown }).CanvasRenderingContext2D = class {};
      }
      if (typeof prevDocument === 'undefined') {
        const fakeCtx = {
          font: '',
          measureText: (txt: string) => ({
            width: Math.max(8, String(txt ?? '').length * 14),
            actualBoundingBoxAscent: 22,
            actualBoundingBoxDescent: 6,
            fontBoundingBoxAscent: 24,
            fontBoundingBoxDescent: 8,
          }),
          fillText: () => {},
          strokeText: () => {},
          clearRect: () => {},
          fillRect: () => {},
          save: () => {},
          restore: () => {},
          scale: () => {},
          translate: () => {},
          getImageData: () => ({ data: new Uint8ClampedArray(16) }),
        };
        (globalThis as { document?: unknown }).document = {
          createElement: () => ({
            width: 512,
            height: 128,
            style: {},
            getContext: () => fakeCtx,
          }),
        };
      }

      try {
        const renderedNode = buildExplainerGraphic({
          block: SAMPLE_EXPLAINER,
          shotLocalTimeMs: 600,
          shotDurationMs: 4000,
          hasCharacters: true,
          allowExplainerBoard: true,
        });
        expect(renderedNode.children.length).toBeGreaterThan(0);
        renderedNode.destroy({ children: true });

        // Compose with vs without explainer in motion-diagram: explainer adds a dedicated board layer
        const tlWith = buildTimeline(diagramScript, {}, DEFAULT_SETTINGS);
        const plainDiagram = makeStoryScript('motion-diagram', { backgroundId: 'studio-board' });
        const tlWithout = buildTimeline(plainDiagram, {}, DEFAULT_SETTINGS);
        const stateWith = resolveStateAt(tlWith, diagramScript, STARTER_CHARACTERS, 400, 1080)!;
        const stateWithout = resolveStateAt(tlWithout, plainDiagram, STARTER_CHARACTERS, 400, 1080)!;

        const stageWith = new Container();
        const stageWithout = new Container();
        composeSceneOnStage(stageWith, stateWith, {
          seed: 2026,
          captionsEnabled: false,
          captionStyle: 'math-plate',
          showSafeArea: false,
          showShotCodeHud: false,
          activePack: diagramPack,
          sceneQuality: 'standard',
        });
        composeSceneOnStage(stageWithout, stateWithout, {
          seed: 2026,
          captionsEnabled: false,
          captionStyle: 'math-plate',
          showSafeArea: false,
          showShotCodeHud: false,
          activePack: diagramPack,
          sceneQuality: 'standard',
        });
        expect(stageWith.children.length).toBeGreaterThan(stageWithout.children.length);
        stageWith.destroy({ children: true });
        stageWithout.destroy({ children: true });
      } finally {
        if (typeof prevDocument === 'undefined') {
          delete (globalThis as { document?: unknown }).document;
        }
        if (typeof prevCtx2d === 'undefined') {
          delete (globalThis as { CanvasRenderingContext2D?: unknown }).CanvasRenderingContext2D;
        }
      }
    });

    it('ensures storytelling pack SKILL.md files do not teach inventor-workshop/science-lab examples and document allowExplainerBoard: false', () => {
      for (const packId of STORYTELLING_PACKS) {
        const skillPath = path.resolve(process.cwd(), 'src', 'packs', packId, 'SKILL.md');
        const content = fs.readFileSync(skillPath, 'utf8');
        expect(content).toContain('allowExplainerBoard: false');
        expect(content).not.toMatch(/scene:\s*(inventor-workshop|science-lab)/);
      }
    });
  });
});
