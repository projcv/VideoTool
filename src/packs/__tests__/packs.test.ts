import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  buildPackAssetCatalog,
  DEFAULT_PACK_ID,
  formatAssetCatalogForPrompt,
  getDefaultPack,
  getPackById,
  isValidPackId,
  PACK_IDS,
  PRODUCTION_PACK_LIST,
  PRODUCTION_PACKS,
  resolveAssetForPack,
  type PackId,
} from '../index';
import { loadPackContext, loadPackSampleScript, loadPackSkillMarkdown } from '../../server/packContextService';
import { BACKGROUND_IDS, PROP_IDS, STARTER_CHARACTERS } from '../../shared/assets';
import { defaultSceneRegistry } from '../../scene3d/core/SceneRegistry';
import { defaultStyleRegistry } from '../../styles';

const EXPECTED_PACK_IDS: PackId[] = [
  'sticker-diorama-25d',
  'classic-2d-cartoon',
  'painted-2d-parallax',
  'papercut-25d',
  'riso-editorial',
  'ink-crosshatch',
  'motion-diagram',
];

const UNIFORM_PACK_FILES = [
  'index.ts',
  'manifest.ts',
  'SKILL.md',
  'scriptRules.ts',
  'visualPreset.ts',
  'captionPreset.ts',
  'audioPreset.ts',
  'assets.ts',
  'sampleScript.vscript.md',
];

describe('Production Packs Registry & Isolation', () => {
  it('registers exactly the 7 required topic-agnostic packs and never exposes a World 3D pack', () => {
    expect([...PACK_IDS]).toEqual(EXPECTED_PACK_IDS);
    expect(PRODUCTION_PACK_LIST).toHaveLength(7);
    expect(Object.keys(PRODUCTION_PACKS).sort()).toEqual([...EXPECTED_PACK_IDS].sort());
    expect(isValidPackId('world-3d')).toBe(false);
    expect(isValidPackId('world-3d-explorer')).toBe(false);
    expect(isValidPackId(DEFAULT_PACK_ID)).toBe(true);
    expect(getDefaultPack().id).toBe(DEFAULT_PACK_ID);
  });

  it('has all 9 uniform module files on disk for every single pack', () => {
    const packsRoot = path.resolve(process.cwd(), 'src', 'packs');
    for (const packId of EXPECTED_PACK_IDS) {
      const packDir = path.join(packsRoot, packId);
      expect(fs.existsSync(packDir), `Missing pack directory ${packDir}`).toBe(true);
      for (const fileName of UNIFORM_PACK_FILES) {
        const fullPath = path.join(packDir, fileName);
        expect(fs.existsSync(fullPath), `Missing ${packId}/${fileName}`).toBe(true);
        const content = fs.readFileSync(fullPath, 'utf8').trim();
        expect(content.length, `Empty ${packId}/${fileName}`).toBeGreaterThan(20);
      }
    }
  });

  it('references only real Look IDs, valid scenes, valid props, and real SKILL.md + sampleScript content', () => {
    const validSceneIds = new Set([...BACKGROUND_IDS, ...defaultSceneRegistry.listIds()]);
    const validPropIds = new Set(PROP_IDS);

    for (const pack of PRODUCTION_PACK_LIST) {
      expect(getPackById(pack.id)).toBe(pack);
      expect(defaultStyleRegistry.getLook(pack.engine.lookId), `${pack.id} invalid lookId ${pack.engine.lookId}`).toBeDefined();

      if (pack.assets.allowedSceneIds !== '*') {
        for (const sceneId of pack.assets.allowedSceneIds) {
          expect(validSceneIds.has(sceneId), `${pack.id} references unknown scene "${sceneId}"`).toBe(true);
        }
      }
      if (pack.assets.allowedPropIds !== '*') {
        for (const propId of pack.assets.allowedPropIds) {
          expect(validPropIds.has(propId), `${pack.id} references unknown prop "${propId}"`).toBe(true);
        }
      }

      const skillMd = loadPackSkillMarkdown(pack.id);
      expect(skillMd).toContain(pack.id);
      const sampleScript = loadPackSampleScript(pack.id);
      expect(sampleScript).toContain(`pack: ${pack.id}`);
      expect(sampleScript).toContain('## SH001');
    }
  });

  it('builds filtered asset catalogs merging built-in and persisted reusable assets', () => {
    const customChar = {
      ...STARTER_CHARACTERS[0]!,
      id: 'reusable-host',
      name: 'Biên Tập Viên',
    };
    const ctx = loadPackContext('sticker-diorama-25d', {
      localCharacters: [customChar],
      localVoices: [
        { id: 'bac-nam-am', label: 'Giọng Nam Bắc Ấm', gender: 'male', source: 'local-voices' },
      ],
      library: {
        customBackgrounds: [
          {
            id: 'custom-rooftop-cafe',
            label: 'Sân thượng hoàng hôn',
            style: 'outdoor',
            skyTop: '#1E293B',
            skyBottom: '#F97316',
            wall: '#334155',
            floor: '#475569',
            accent: '#FACC15',
            timeOfDay: 'sunset',
          },
        ],
        customObjects: [
          {
            id: 'custom-espresso-cup',
            label: 'Ly Espresso',
            kind: 'badge',
            primaryColor: '#78350F',
            secondaryColor: '#FDE68A',
            accentColor: '#FFFFFF',
            parts: [],
          },
        ],
      },
    });

    expect(ctx.assetCatalog.packId).toBe('sticker-diorama-25d');
    expect(ctx.assetCatalog.scenes.some((s) => s.id === 'custom-rooftop-cafe' && s.source === 'custom')).toBe(true);
    expect(ctx.assetCatalog.props.some((p) => p.id === 'custom-espresso-cup' && p.source === 'custom')).toBe(true);
    expect(ctx.assetCatalog.characters.some((c) => c.id === 'reusable-host')).toBe(true);
    expect(ctx.assetCatalog.voices.some((v) => v.id === 'bac-nam-am')).toBe(true);

    const promptMd = formatAssetCatalogForPrompt(ctx.assetCatalog);
    expect(promptMd).toContain('custom-rooftop-cafe');
    expect(promptMd).toContain('custom-espresso-cup');
    expect(promptMd).toContain('reusable-host');
    expect(promptMd).toContain('bac-nam-am');
  });

  it('resolves pack-specific representations and returns diagnostic fallbacks for unknown assets', () => {
    const dioramaScene = resolveAssetForPack('scene', 'living-room', 'sticker-diorama-25d');
    expect(dioramaScene.found).toBe(true);
    expect(dioramaScene.representationKey).toBe('three3d');
    expect(dioramaScene.styleOverrides.stickerOutlinePx).toBeGreaterThan(0);

    const diagramProp = resolveAssetForPack('prop', 'chart-up', 'motion-diagram');
    expect(diagramProp.found).toBe(true);
    expect(diagramProp.representationKey).toBe('vectorIcon');

    const missingScene = resolveAssetForPack('scene', 'non-existent-mars-base', 'classic-2d-cartoon');
    expect(missingScene.found).toBe(false);
    expect(missingScene.usedFallback).toBe(true);
    expect(missingScene.diagnostics.length).toBeGreaterThan(0);

    const catalog = buildPackAssetCatalog('ink-crosshatch');
    const badFx = resolveAssetForPack('fx', 'rainbow-confetti', 'ink-crosshatch', catalog);
    expect(badFx.found).toBe(false);
    expect(badFx.resolvedId).toBe('none');
  });
});
