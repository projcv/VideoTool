import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  compileInputScript,
  getPackById,
  PACK_IDS,
  PRODUCTION_PACK_LIST,
} from '../index';
import { loadPackSampleScript } from '../../server/packContextService';
import { lintVideoScriptForPack } from '../../interaction/LogicLinter';
import { computeDynamicPropLightIntensity, isPropEmittingLight } from '../../interaction/PropStateMachine';
import { getRemotionCaptionBoxStyle, getSafeZoneLayout } from '../../layout/safeZones';
import {
  clampForegroundPropBelowSightline,
  enforceCharacterScreenHeightRatio,
} from '../../scene3d/core/PlacementContract';
import { resolvePackLightingPreset } from '../../scene3d/core/LightingPresets';
import { buildBeatOverlaysLayer } from '../../scene/beatOverlays';
import { validateSceneLogic } from '../../scene/sceneValidator';
import {
  collectTimelineSfxCues,
  SHARED_AUDIO_SAMPLE_RATE,
  synthesizeSfxCue,
  trimLeadingTrailingSilencePcm,
} from '../../shared/audio';
import { buildTimeline } from '../../shared/timeline';
import { DEFAULT_SETTINGS } from '../../shared/assets';
import { DEFAULT_PROJECT_STYLE } from '../../shared/schemas';
import { buildProjectStyleFromPack, partitionKaraokePages, resolveProjectStyles } from '../../styles';
import { resolveVoiceForCharacter } from '../../renderer/services/ttsClient';

describe('Phase 3: ProductionPack Engine Sync, Flagship 2.5D Polish & 7-Pack Readiness', () => {
  it('compiles and lints all 7 packs sampleScript.vscript.md with zero blocking errors', () => {
    for (const packId of PACK_IDS) {
      const pack = getPackById(packId)!;
      const sample = loadPackSampleScript(packId);
      const compiled = compileInputScript(sample, packId);
      const compileErrors = compiled.diagnostics.filter((d) => d.severity === 'error');
      expect(compileErrors, `Compile errors for ${packId}: ${JSON.stringify(compileErrors)}`).toEqual([]);
      expect(compiled.ok).toBe(true);
      expect(compiled.script).not.toBeNull();

      const lintReport = lintVideoScriptForPack(compiled.script!, pack);
      expect(lintReport.passed, `LogicLinter errors for ${packId}: ${JSON.stringify(lintReport.errors)}`).toBe(true);
      expect(lintReport.errors).toEqual([]);
    }
  });

  it('has deterministic bespoke SVG thumbnails on disk in public/packs/<packId>.svg matching every manifest', () => {
    for (const pack of PRODUCTION_PACK_LIST) {
      expect(pack.meta.thumbnail).toBe(`/packs/${pack.id}.svg`);
      const svgPath = path.resolve(process.cwd(), 'public', 'packs', `${pack.id}.svg`);
      expect(fs.existsSync(svgPath), `Missing SVG thumbnail ${svgPath}`).toBe(true);
      const raw = fs.readFileSync(svgPath, 'utf8');
      expect(raw).toContain('<svg');
      expect(raw).toContain('viewBox="0 0 640 360"');
    }
  });

  it('prioritizes script.packId baseline in resolveProjectStyles while honoring per-shot overrides', () => {
    const risoPack = getPackById('riso-editorial')!;
    const compiled = compileInputScript(loadPackSampleScript('riso-editorial'), 'riso-editorial');
    expect(compiled.script).not.toBeNull();

    const styleFromPack = buildProjectStyleFromPack(risoPack);
    expect(styleFromPack.primaryLook).toBe('riso');
    expect(styleFromPack.caption).toBe('caption-karaoke');

    // Even if a stale DEFAULT_PROJECT_STYLE (classic) is passed, script.packId drives baseline
    const resolved = resolveProjectStyles(compiled.script!, DEFAULT_PROJECT_STYLE);
    expect(resolved.config.primaryLook).toBe('riso');
    expect(resolved.shots[0]!.lookId).toBe('riso');
  });

  it('enforces vertical 9:16 caption safe zones (22%-26%) and pack maxWordsPerBeat', () => {
    const diorama = getPackById('sticker-diorama-25d')!;
    expect(diorama.captions.safeZoneBottomPct).toBeGreaterThanOrEqual(22);
    expect(diorama.captions.safeZoneBottomPct).toBeLessThanOrEqual(26);
    expect(diorama.captions.maxWordsPerBeat).toBeLessThanOrEqual(3);
    expect(diorama.captions.uppercase).toBe(true);

    const safeDefault = getSafeZoneLayout(1080, 1920);
    const safePack = getSafeZoneLayout(1080, 1920, { safeZoneBottomPct: 25 });
    expect(safePack.safeBottom).toBeLessThan(safeDefault.safeBottom);
    expect(safePack.captionBand.y).toBeLessThan(safeDefault.captionBand.y);

    const box = getRemotionCaptionBoxStyle(1080, 1920, { safeZoneBottomPct: 24 });
    expect(Number.parseFloat(box.bottomPct)).toBeGreaterThanOrEqual(24);
    expect(box.maxHeightPx).toBeGreaterThanOrEqual(80);

    const sampleWords = ['Một', 'công', 'tắc', 'nhỏ', 'làm', 'sáng', 'cả', 'phòng'].map((text, idx) => ({
      text,
      startMs: idx * 200,
      endMs: (idx + 1) * 200,
      emphasis: false,
    }));
    const pages = partitionKaraokePages(sampleWords, 3);
    expect(pages.length).toBeGreaterThanOrEqual(3);
    for (const p of pages) {
      expect(p.endIdx - p.startIdx).toBeLessThanOrEqual(3);
    }
  });

  it('enforces flagship Sticker Diorama 2.5D framing (40%-55%), anti-occlusion, prop dynamic lights, and 2D beat overlays', () => {
    const diorama = getPackById('sticker-diorama-25d')!;
    expect(diorama.character.screenHeightRatio).toEqual([0.40, 0.55]);
    expect(diorama.character.stickerOutlinePx).toBeGreaterThanOrEqual(8);
    expect(diorama.character.stickerOutlinePx).toBeLessThanOrEqual(12);
    expect(diorama.character.snappyTransitions).toBe(true);
    expect(diorama.engine.dynamicPropLight).toBe(true);

    // 40%-55% height clamping
    const clampedTooSmall = enforceCharacterScreenHeightRatio({
      rawScale: 0.4,
      baseRigHeightPx: 920,
      stageHeight: 1920,
      screenHeightRatio: diorama.character.screenHeightRatio,
    });
    expect(clampedTooSmall.wasClamped).toBe(true);
    expect(clampedTooSmall.screenRatio).toBeCloseTo(0.40, 2);

    const clampedTooLarge = enforceCharacterScreenHeightRatio({
      rawScale: 1.8,
      baseRigHeightPx: 920,
      stageHeight: 1920,
      screenHeightRatio: diorama.character.screenHeightRatio,
    });
    expect(clampedTooLarge.wasClamped).toBe(true);
    expect(clampedTooLarge.screenRatio).toBeCloseTo(0.55, 2);

    // Foreground prop anti-occlusion below torso sightline
    const clampedProp = clampForegroundPropBelowSightline({
      propY: 1200,
      propHeightPx: 420,
      characters: [{ yFeet: 1520, heightPx: 920 }],
      stageHeight: 1920,
    });
    expect(clampedProp.wasAdjusted).toBe(true);
    expect(clampedProp.safeY).toBeGreaterThan(1200);

    // Dynamic prop light coupling
    expect(isPropEmittingLight('off', false)).toBe(false);
    expect(isPropEmittingLight('powered', false)).toBe(true);
    expect(isPropEmittingLight('active', false)).toBe(true);
    expect(isPropEmittingLight('on', false)).toBe(true);

    const offLight = computeDynamicPropLightIntensity({
      state: 'off',
      explicitGlow: false,
      dynamicPropLightEnabled: true,
      timeSec: 0.5,
    });
    const poweredLight = computeDynamicPropLightIntensity({
      state: 'powered',
      explicitGlow: true,
      dynamicPropLightEnabled: true,
      timeSec: 0.5,
    });
    expect(offLight.emitting).toBe(false);
    expect(offLight.lightIntensity).toBe(0);
    expect(poweredLight.emitting).toBe(true);
    expect(poweredLight.lightIntensity).toBeGreaterThan(1.2);
    expect(poweredLight.bloomBoost).toBeGreaterThan(0.2);

    // Lighting preset resolution
    const candlePreset = resolvePackLightingPreset('candlelight', 'sunset', true);
    expect(candlePreset.id).toBe('candlelight');

    // Beat overlays deterministic build
    const overlayLayer = buildBeatOverlaysLayer({
      overlays: ['spark-burst', 'shock-lines', 'pulse-rings', 'wave-line', 'sweat-drop', 'exclamation'],
      anchorX: 540,
      anchorY: 820,
      stageWidth: 1080,
      stageHeight: 1920,
      shotLocalTimeMs: 450,
    });
    expect(overlayLayer).not.toBeNull();
    expect(overlayLayer!.children.length).toBe(1);
    expect(
      buildBeatOverlaysLayer({
        overlays: [],
        anchorX: 540,
        anchorY: 820,
        stageWidth: 1080,
        stageHeight: 1920,
        shotLocalTimeMs: 450,
      }),
    ).toBeNull();

    // Compiler preserves diorama cameraPreset, prop state, and beatOverlays from sampleScript
    const compiled = compileInputScript(loadPackSampleScript('sticker-diorama-25d'), 'sticker-diorama-25d');
    expect(compiled.script?.shots[0]?.cameraPreset).toBe('desk_medium');
    expect(compiled.script?.shots[0]?.props[0]?.state).toBe('off');
    expect(compiled.script?.shots[1]?.cameraPreset).toBe('reaction_closeup');
    expect(compiled.script?.shots[1]?.props[0]?.state).toBe('powered');
    expect(compiled.script?.shots[1]?.fx?.beatOverlays).toContain('spark-burst');
  });

  it('trims leading/trailing silence, maps pack-specific SFX flavors, and respects pack defaultVoiceId', () => {
    // Leading + trailing silence trim
    const sr = SHARED_AUDIO_SAMPLE_RATE;
    const total = Math.round(sr * 0.5);
    const pcm = new Float32Array(total);
    // Speech signal only between 150ms and 350ms
    const startSpeech = Math.round(sr * 0.15);
    const endSpeech = Math.round(sr * 0.35);
    for (let i = startSpeech; i < endSpeech; i += 1) {
      pcm[i] = Math.sin((2 * Math.PI * 440 * i) / sr) * 0.5;
    }
    const trimmed = trimLeadingTrailingSilencePcm(pcm, sr, 120);
    expect(trimmed.length).toBeLessThan(pcm.length);
    expect(trimmed.length).toBeGreaterThan(endSpeech - startSpeech);

    // Pack-specific SFX flavors
    const compiledPaper = compileInputScript(loadPackSampleScript('papercut-25d'), 'papercut-25d');
    const tl = buildTimeline(compiledPaper.script!, {}, DEFAULT_SETTINGS);
    const paperCues = collectTimelineSfxCues({
      script: compiledPaper.script!,
      timeline: tl,
      sfxEnabled: true,
      sfxPackId: 'paper-craft',
    });
    expect(paperCues.some((c) => c.cue === 'paper-flip')).toBe(true);

    // Spark & thud SFX synthesis
    expect(synthesizeSfxCue('spark', 42).length).toBeGreaterThan(1000);
    expect(synthesizeSfxCue('thud', 42).length).toBeGreaterThan(1000);

    // Pack defaultVoiceId fallback
    const resolvedVoice = resolveVoiceForCharacter({
      settings: { ...DEFAULT_SETTINGS, ttsMaleVoice: 'auto', ttsFemaleVoice: 'auto', ttsVoice: 'default' },
      localVoices: [
        { id: 'voice-custom-pack', label: 'Pack Voice', source: 'vieneu-local', gender: 'male' },
        { id: 'voice-other', label: 'Other Voice', source: 'vieneu-local', gender: 'male' },
      ],
      packAudio: { defaultVoiceId: 'voice-custom-pack' },
    });
    expect(resolvedVoice.localVoice).toBe('voice-custom-pack');
  });

  it('detects foreground prop face occlusion in both LogicLinter and sceneValidator', () => {
    const compiled = compileInputScript(loadPackSampleScript('sticker-diorama-25d'), 'sticker-diorama-25d');
    const script = compiled.script!;
    const diorama = getPackById('sticker-diorama-25d')!;
    // Intentionally place a huge foreground prop directly over the center character's face
    const mutatedScript = {
      ...script,
      shots: [
        {
          ...script.shots[0]!,
          characters: [
            {
              ...script.shots[0]!.characters[0]!,
              x: 540,
              y: 1520,
              scale: 1,
            },
          ],
          props: [
            {
              propId: 'house-model',
              layer: 'foreground' as const,
              x: 540,
              y: 1540,
              scale: 2.5,
              scaleMode: 'world' as const,
              realSizeM: 1.8,
              motion: 'none' as const,
              startAtMs: 0,
            },
          ],
        },
      ],
    };

    const linterReport = lintVideoScriptForPack(mutatedScript, diorama);
    expect(linterReport.warnings.some((w) => w.code === 'PROP_OCCLUDING_FACE')).toBe(true);

    const validatorWarnings = validateSceneLogic(mutatedScript, compiled.characters, { activePack: diorama });
    expect(validatorWarnings.some((w) => w.code === 'PROP_OCCLUDING_FACE')).toBe(true);
  });
});
