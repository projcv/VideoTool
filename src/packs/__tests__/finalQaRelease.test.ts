import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  buildPackAssetCatalog,
  compileInputScript,
  DEFAULT_PACK_ID,
  formatErrorsForAgent,
  getPackById,
  PACK_IDS,
  PRODUCTION_PACK_LIST,
  PRODUCTION_PACKS,
  serializeScriptToVscript,
  type PackId,
} from '../index';
import { loadPackSampleScript, loadPackSkillMarkdown } from '../../server/packContextService';
import { EphemeralSessionStore } from '../../server/sessionStore';
import { StudioLibraryStore, createEmptyLibrary } from '../../server/libraryStore';
import { loadLocalCharacters, saveLocalCharacter } from '../../server/localCharactersService';
import { archiveProductExport, PRODUCT_ROOT } from '../../server/productOutputService';
import { lintVideoScriptForPack } from '../../interaction/LogicLinter';
import { computeDynamicPropLightIntensity, isPropEmittingLight } from '../../interaction/PropStateMachine';
import { validateSceneLogic } from '../../scene/sceneValidator';
import { enforceCharacterScreenHeightRatio } from '../../scene3d/core/PlacementContract';
import { getRemotionCaptionBoxStyle, getSafeZoneLayout } from '../../layout/safeZones';
import { STARTER_CHARACTERS } from '../../shared/assets';
import { getStageDimensionsForAspectRatio } from '../../shared/schemas';

const REQUIRED_PACK_FILES = [
  'index.ts',
  'manifest.ts',
  'SKILL.md',
  'scriptRules.ts',
  'visualPreset.ts',
  'captionPreset.ts',
  'audioPreset.ts',
  'assets.ts',
  'sampleScript.vscript.md',
] as const;

describe('Final QA Release Verification — Checks 3, 4 & 5', () => {
  describe('Check 3: All 7 Production Packs Contract, Round-Trip & Legacy JSON Compatibility', () => {
    it('registers exactly 7 packs and never exposes world-3d-cinema', () => {
      expect(PACK_IDS).toHaveLength(7);
      expect(PRODUCTION_PACK_LIST).toHaveLength(7);
      expect(Object.keys(PRODUCTION_PACKS)).toHaveLength(7);
      expect((PACK_IDS as readonly string[]).includes('world-3d-cinema')).toBe(false);
      expect(getPackById('world-3d-cinema' as PackId)).toBeUndefined();
    });

    it('verifies all 9 required files, topic-agnostic SKILL.md, valid SVG thumbnails, and deduplicated asset catalogs across all 7 packs', () => {
      for (const pack of PRODUCTION_PACK_LIST) {
        const packDir = path.resolve(process.cwd(), 'src', 'packs', pack.id);
        for (const fileName of REQUIRED_PACK_FILES) {
          const filePath = path.join(packDir, fileName);
          expect(fs.existsSync(filePath), `Missing ${pack.id}/${fileName}`).toBe(true);
        }

        const skillMd = loadPackSkillMarkdown(pack.id);
        expect(skillMd.trim().length, `SKILL.md too short for ${pack.id}`).toBeGreaterThan(500);
        // Must stay topic-agnostic (no hard-coded single-topic lock)
        expect(skillMd.toLowerCase()).not.toContain('chỉ dùng cho chủ đề tài chính');

        // Thumbnail referenced in manifest.ts exists on disk and is valid SVG
        expect(pack.meta.thumbnail).toBe(`/packs/${pack.id}.svg`);
        const thumbPath = path.resolve(process.cwd(), 'public', pack.meta.thumbnail.replace(/^\/+/, ''));
        expect(fs.existsSync(thumbPath), `Missing thumbnail on disk: ${thumbPath}`).toBe(true);
        const svgContent = fs.readFileSync(thumbPath, 'utf8');
        expect(svgContent).toContain('<svg');
        expect(svgContent).toContain('</svg>');

        // buildPackAssetCatalog returns canonical non-duplicated entries
        const catalog = buildPackAssetCatalog(pack.id);
        expect(catalog.packId).toBe(pack.id);
        expect(catalog.scenes.length).toBeGreaterThan(0);
        expect(catalog.props.length).toBeGreaterThan(0);

        const sceneIds = catalog.scenes.map((s) => s.id);
        expect(new Set(sceneIds).size, `Duplicate scene IDs in ${pack.id}`).toBe(sceneIds.length);
        const propIds = catalog.props.map((p) => p.id);
        expect(new Set(propIds).size, `Duplicate prop IDs in ${pack.id}`).toBe(propIds.length);
      }
    });

    it('compiles, lints, validates, and round-trips every sampleScript.vscript.md with 0 blocking errors', () => {
      for (const pack of PRODUCTION_PACK_LIST) {
        const rawSample = loadPackSampleScript(pack.id);
        const compiled = compileInputScript(rawSample, pack.id);
        const blockingErrors = compiled.diagnostics.filter((d) => d.severity === 'error');
        expect(blockingErrors, `Compile errors in ${pack.id}: ${JSON.stringify(blockingErrors)}`).toEqual([]);
        expect(compiled.ok).toBe(true);
        expect(compiled.script).not.toBeNull();

        // LogicLinter check
        const lintReport = lintVideoScriptForPack(compiled.script!, pack);
        expect(lintReport.passed, `LogicLinter errors in ${pack.id}: ${JSON.stringify(lintReport.errors)}`).toBe(true);
        expect(lintReport.errors).toEqual([]);

        // sceneValidator check (0 severe framing/occlusion warnings)
        const sceneIssues = validateSceneLogic(compiled.script!, compiled.characters, { activePack: pack });
        const severeIssues = sceneIssues.filter(
          (w) => w.code === 'PROP_OCCLUDING_FACE' || w.code === 'PROP_FORBIDDEN_FOR_SCENE',
        );
        expect(severeIssues, `sceneValidator severe issues in ${pack.id}: ${JSON.stringify(severeIssues)}`).toEqual([]);

        // Full round-trip through vscriptSerializer -> compileInputScript
        const serialized = serializeScriptToVscript(compiled.script!, {
          packId: pack.id,
          characters: compiled.characters,
          aspectRatio: pack.meta.defaultAspectRatio,
          title: compiled.script!.meta.topic,
        });
        expect(serialized).toContain(`pack: ${pack.id}`);
        expect(serialized).toContain('## SH001');

        const roundTripped = compileInputScript(serialized, pack.id);
        const rtErrors = roundTripped.diagnostics.filter((d) => d.severity === 'error');
        expect(rtErrors, `Round-trip errors in ${pack.id}: ${JSON.stringify(rtErrors)}`).toEqual([]);
        expect(roundTripped.ok).toBe(true);
        expect(roundTripped.script?.shots.length).toBe(compiled.script!.shots.length);
        expect(roundTripped.script?.packId).toBe(pack.id);
      }
    });

    it('compiles legacy .json scripts cleanly and defaults safely when packId is omitted', () => {
      const legacyJsonWithoutPackId = JSON.stringify({
        version: '3.2',
        meta: {
          topic: 'Kịch bản JSON cũ không khai báo packId',
          language: 'vi',
          targetDurationMs: 25000,
          seed: 777,
        },
        shots: [
          {
            id: 'SH001',
            backgroundId: 'living-room',
            characters: [
              {
                characterId: 'minh-nv',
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
            lines: [
              {
                speaker: 'minh-nv',
                text: 'Kịch bản định dạng JSON cũ vẫn phải tương thích an toàn.',
                emotion: 'happy',
                pose: 'talk',
              },
            ],
            camera: 'static',
            transition: 'cut',
          },
        ],
      });

      const compiled = compileInputScript(legacyJsonWithoutPackId, DEFAULT_PACK_ID);
      expect(compiled.format).toBe('legacy-json');
      expect(compiled.ok).toBe(true);
      expect(compiled.diagnostics.filter((d) => d.severity === 'error')).toEqual([]);
      expect(compiled.script?.packId).toBe(DEFAULT_PACK_ID);
      expect(compiled.script?.shots).toHaveLength(1);
    });
  });

  describe('Check 4: Stateless Sessions, Reusable Asset Vault, Manual Review Safety & product/ Dual-File Export', () => {
    it('starts stateless fresh sessions cleanly and never resurrects previous session history across restarts', () => {
      const tempSessionsRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'videotool-qa-sessions-'));
      try {
        const storeRun1 = new EphemeralSessionStore(tempSessionsRoot);
        const s1 = storeRun1.createFreshSession('sticker-diorama-25d', { title: 'Phiên tạm 1' });
        expect(storeRun1.getActiveSessionCount()).toBe(1);
        expect(storeRun1.hasSession(s1.id)).toBe(true);
        expect(fs.existsSync(path.join(tempSessionsRoot, s1.id))).toBe(true);

        // Simulate server restart: brand-new EphemeralSessionStore + cleanupStaleSessions()
        const storeRun2 = new EphemeralSessionStore(tempSessionsRoot);
        expect(storeRun2.getActiveSessionCount()).toBe(0);
        expect(storeRun2.hasSession(s1.id)).toBe(false);
        const removedCount = storeRun2.cleanupStaleSessions();
        expect(removedCount).toBe(1);
        expect(fs.existsSync(path.join(tempSessionsRoot, s1.id))).toBe(false);

        const s2 = storeRun2.createFreshSession('motion-diagram');
        expect(s2.id).not.toBe(s1.id);
        expect(s2.packId).toBe('motion-diagram');
        expect(s2.script.shots).toHaveLength(1);
      } finally {
        fs.rmSync(tempSessionsRoot, { recursive: true, force: true });
      }
    });

    it('persists Reusable Asset Vault characters & custom props across store re-initialization and exposes them in buildPackAssetCatalog', () => {
      const tempVaultRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'videotool-qa-vault-'));
      const tempCharsDir = path.join(tempVaultRoot, 'local-characters');
      const tempLibDir = path.join(tempVaultRoot, 'projects');
      try {
        // Save a reusable character into local-characters
        const customChar = {
          ...STARTER_CHARACTERS[0]!,
          id: 'qa-reusable-host',
          name: 'QA Reusable Host',
        };
        saveLocalCharacter(customChar, tempCharsDir);

        // Save a reusable custom prop into StudioLibraryStore
        const libStore1 = new StudioLibraryStore(tempLibDir);
        const lib = createEmptyLibrary();
        lib.customObjects.push({
          id: 'qa-custom-lantern',
          label: 'Đèn lồng QA',
          description: 'Vật thể kiểm thử tái sử dụng',
          kind: 'composite',
          primaryColor: '#F59E0B',
          secondaryColor: '#FEF3C7',
          accentColor: '#EA580C',
          parts: [
            { shape: 'circle', x: 0, y: 0, width: 64, height: 64, fill: '#F59E0B' },
          ],
        });
        libStore1.saveLibrary(lib);

        // Simulate restart: load from brand-new store instances
        const reloadedChars = loadLocalCharacters(tempCharsDir);
        const libStore2 = new StudioLibraryStore(tempLibDir);
        const reloadedLib = libStore2.loadLibrary();

        expect(reloadedChars.characters.some((c) => c.id === 'qa-reusable-host')).toBe(true);
        expect(reloadedLib.customObjects.some((o) => o.id === 'qa-custom-lantern')).toBe(true);

        // Verify both appear in buildPackAssetCatalog
        const catalog = buildPackAssetCatalog('sticker-diorama-25d', {
          localCharacters: reloadedChars.characters,
          library: reloadedLib,
        });
        expect(catalog.characters.some((c) => c.id === 'qa-reusable-host')).toBe(true);
        expect(catalog.props.some((p) => p.id === 'qa-custom-lantern')).toBe(true);
      } finally {
        fs.rmSync(tempVaultRoot, { recursive: true, force: true });
      }
    });

    it('returns explicit QuickFixProposal[] on typos without mutating active session and produces a clean formatErrorsForAgent report', () => {
      const tempSessionsRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'videotool-qa-review-'));
      try {
        const store = new EphemeralSessionStore(tempSessionsRoot);
        const activeSession = store.createFreshSession('sticker-diorama-25d', { title: 'Phiên đang mở' });
        const beforeSnapshot = JSON.stringify(activeSession.script);

        const typoVscript = [
          '---',
          'pack: sticker-diorama-25d',
          'ratio: 9:16',
          'title: Kiểm thử gõ nhầm',
          'cast:',
          '  - minh: Anh Minh (male)',
          '---',
          '',
          '## SH001 | scene: inventor-workshopp | cam: desk_medium | duration: 3.0s',
          '- minh [center]: pose=talk, mood=happy',
          '- prop: lightbulbb [right] state=powered',
          '> Xin chào, đây là kịch bản có lỗi chính tả cần gợi ý sửa.',
        ].join('\n');

        const compiled = compileInputScript(typoVscript, 'sticker-diorama-25d');
        expect(compiled.ok).toBe(false);
        expect(compiled.quickFixes.length).toBeGreaterThanOrEqual(2);
        expect(
          compiled.quickFixes.some((qf) => qf.original === 'inventor-workshopp' && qf.suggested === 'inventor-workshop'),
        ).toBe(true);
        expect(
          compiled.quickFixes.some((qf) => qf.original === 'lightbulbb' && qf.suggested === 'lightbulb'),
        ).toBe(true);

        // Active session MUST remain 100% untouched (non-destructive review)
        const afterSnapshot = JSON.stringify(store.getSession(activeSession.id).script);
        expect(afterSnapshot).toBe(beforeSnapshot);

        // Agent error report is structured and actionable
        const agentReport = formatErrorsForAgent(compiled);
        expect(agentReport).toContain('SH001');
        expect(agentReport).toContain('inventor-workshopp');
      } finally {
        fs.rmSync(tempSessionsRoot, { recursive: true, force: true });
      }
    });

    it('archives dual-file product/<timestamp>_<slug>/ output (.mp4 + matching .vscript.md) and cleans up cleanly', () => {
      const tempExportRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'videotool-qa-export-'));
      const tempSessionsRoot = path.join(tempExportRoot, 'sessions');
      let createdProductDir: string | null = null;
      try {
        const store = new EphemeralSessionStore(tempSessionsRoot);
        const session = store.createFreshSession('sticker-diorama-25d', { title: 'QA Dual File Export' });
        const sample = loadPackSampleScript('sticker-diorama-25d');
        const compiled = compileInputScript(sample, 'sticker-diorama-25d');
        expect(compiled.ok).toBe(true);

        const project = store.saveSession({
          ...session,
          name: 'QA Dual File Export',
          sourceVscript: sample,
          script: compiled.script!,
          characters: compiled.characters,
        });

        // Create a non-empty synthetic MP4 artifact in temp dir
        const fakeMp4Path = path.join(tempExportRoot, 'rendered.mp4');
        fs.writeFileSync(fakeMp4Path, Buffer.from('00000018667479706d703432000000006d70343269736f6d', 'hex'));

        // Archive directly into workspace PRODUCT_ROOT and clean up in finally
        const archived = archiveProductExport({
          project,
          sourceVideoPath: fakeMp4Path,
          sourceVscript: sample,
          productRootDir: PRODUCT_ROOT,
        });
        createdProductDir = archived.outputDir;

        expect(archived.folderName).toMatch(/^\d{8}-\d{6}_mot-cong-tac-nho-lam-thay-doi-ca-goc-nhin$/);
        expect(archived.videoFileName).toBe(`${archived.slug}.mp4`);
        expect(archived.scriptFileName).toBe(`${archived.slug}.vscript.md`);
        expect(fs.existsSync(archived.videoPath)).toBe(true);
        expect(fs.existsSync(archived.scriptPath)).toBe(true);
        expect(fs.statSync(archived.videoPath).size).toBeGreaterThan(0);

        const archivedVscript = fs.readFileSync(archived.scriptPath, 'utf8');
        const recompiled = compileInputScript(archivedVscript, 'sticker-diorama-25d');
        expect(recompiled.ok).toBe(true);
        expect(recompiled.script?.shots.length).toBe(project.script.shots.length);
      } finally {
        if (createdProductDir && fs.existsSync(createdProductDir)) {
          fs.rmSync(createdProductDir, { recursive: true, force: true });
        }
        fs.rmSync(tempExportRoot, { recursive: true, force: true });
      }
    });
  });

  describe('Check 5: Visual & Framing Sanity Check (Flagship sticker-diorama-25d)', () => {
    it('enforces 9:16 default resolution, 40%-55% character ratio, white sticker outline, 22%-26% safe zone, and active/on dynamic prop light coupling', () => {
      const pack = getPackById('sticker-diorama-25d')!;
      expect(pack.meta.defaultAspectRatio).toBe('9:16');
      const dims = getStageDimensionsForAspectRatio(pack.meta.defaultAspectRatio, 'final-1080p');
      expect(dims).toEqual({ width: 1080, height: 1920 });

      // Character height ratio 40%-55%
      expect(pack.character.screenHeightRatio).toEqual([0.40, 0.55]);
      const lowClamp = enforceCharacterScreenHeightRatio({
        rawScale: 0.25,
        baseRigHeightPx: 920,
        stageHeight: dims.height,
        screenHeightRatio: pack.character.screenHeightRatio,
      });
      const highClamp = enforceCharacterScreenHeightRatio({
        rawScale: 2.2,
        baseRigHeightPx: 920,
        stageHeight: dims.height,
        screenHeightRatio: pack.character.screenHeightRatio,
      });
      expect(lowClamp.screenRatio).toBeGreaterThanOrEqual(0.40);
      expect(highClamp.screenRatio).toBeLessThanOrEqual(0.55);

      // White sticker outline enabled (8-12px)
      expect(pack.character.rigStyle).toBe('stick-sticker');
      expect(pack.character.stickerOutlinePx).toBeGreaterThanOrEqual(8);
      expect(pack.character.stickerOutlinePx).toBeLessThanOrEqual(12);

      // Safe-zone caption bottom offset 22%-26%
      expect(pack.captions.safeZoneBottomPct).toBeGreaterThanOrEqual(22);
      expect(pack.captions.safeZoneBottomPct).toBeLessThanOrEqual(26);
      const safeLayout = getSafeZoneLayout(dims.width, dims.height, {
        safeZoneBottomPct: pack.captions.safeZoneBottomPct,
      });
      expect(safeLayout.bands.bottomMarginRatio).toBeGreaterThanOrEqual(0.22);
      expect(safeLayout.bands.bottomMarginRatio).toBeLessThanOrEqual(0.26);
      const remotionBox = getRemotionCaptionBoxStyle(dims.width, dims.height, {
        safeZoneBottomPct: pack.captions.safeZoneBottomPct,
      });
      expect(Number.parseFloat(remotionBox.bottomPct)).toBeGreaterThanOrEqual(22);
      expect(Number.parseFloat(remotionBox.bottomPct)).toBeLessThanOrEqual(26);

      // Dynamic prop-light coupling for active / on / powered vs off
      expect(pack.engine.dynamicPropLight).toBe(true);
      expect(isPropEmittingLight('active', false)).toBe(true);
      expect(isPropEmittingLight('on', false)).toBe(true);
      expect(isPropEmittingLight('off', false)).toBe(false);

      const onLight = computeDynamicPropLightIntensity({
        state: 'on',
        explicitGlow: false,
        dynamicPropLightEnabled: pack.engine.dynamicPropLight,
        timeSec: 0.4,
      });
      const activeLight = computeDynamicPropLightIntensity({
        state: 'active',
        explicitGlow: false,
        dynamicPropLightEnabled: pack.engine.dynamicPropLight,
        timeSec: 0.4,
      });
      const offLight = computeDynamicPropLightIntensity({
        state: 'off',
        explicitGlow: false,
        dynamicPropLightEnabled: pack.engine.dynamicPropLight,
        timeSec: 0.4,
      });
      expect(onLight.emitting).toBe(true);
      expect(onLight.lightIntensity).toBeGreaterThan(1.0);
      expect(onLight.bloomBoost).toBeGreaterThan(0);
      expect(activeLight.emitting).toBe(true);
      expect(activeLight.lightIntensity).toBeGreaterThan(1.0);
      expect(offLight.emitting).toBe(false);
      expect(offLight.lightIntensity).toBe(0);
    });
  });
});
