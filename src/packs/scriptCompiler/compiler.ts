import { generateCharacter } from '../../character/poses';
import { resolveAutoDirectForScript } from '../../scene/autoDirect';
import { computeSlotPropCoordinates } from '../../scene/layoutSolver';
import { hashStringToSeed } from '../../shared/prng';
import {
  BeatOverlayTypeSchema,
  CameraAngleSchema,
  CameraMoveSchema,
  CameraPresetSchema,
  DEFAULT_PROJECT_STYLE,
  EmotionSchema,
  PoseSchema,
  PropMotionSchema,
  ScriptSchema,
  ShotSizeSchema,
  TransitionSchema,
  WeatherFxSchema,
  type BeatOverlayType,
  type CameraAngle,
  type CameraMove,
  type CameraPreset,
  type Character,
  type CharacterSlot,
  type Emotion,
  type Pose,
  type PropMotion,
  type Script,
  type Shot,
  type ShotCharacterPlacement,
  type ShotPropPlacement,
  type ShotSize,
  type TimeOfDay,
  type TransitionType,
  type WeatherFx,
} from '../../shared/schemas';
import { estimateLineDurationMs } from '../../shared/timeline';
import { normalizeVietnameseForTts } from '../../shared/viNormalizer';
import { buildPackAssetCatalog, type PackAssetCatalog } from '../assetCatalog';
import { pickNeutralFallbackScene } from '../assetResolver';
import { getDefaultPack, getPackById, isValidPackId, PACK_IDS } from '../registry';
import type { PackId, ProductionPack } from '../types';
import { proposeFuzzyQuickFix } from './fuzzyHeal';
import type {
  CompileInputScriptOptions,
  CompileScriptResult,
  CompilerDiagnostic,
  QuickFixField,
  QuickFixProposal,
} from './types';
import { parseVscriptMarkdown } from './vscriptParser';
import { serializeScriptToVscript } from './vscriptSerializer';

const LIGHT_TO_TIME_OF_DAY: Record<string, TimeOfDay> = {
  day: 'day',
  studio: 'day',
  indoor_warm: 'day',
  dusk: 'sunset',
  sunset: 'sunset',
  candlelight: 'sunset',
  night: 'night',
  neon: 'night',
};

function anchorToSlot(anchor: string | undefined, index: number): CharacterSlot {
  const norm = (anchor ?? '').trim().toLowerCase();
  if (norm.includes('left')) return 'left';
  if (norm.includes('right')) return 'right';
  if (norm.includes('center') || norm.includes('middle')) return 'center';
  return index === 0 ? 'left' : index === 1 ? 'right' : 'center';
}

function normalizePropAnchorSlot(anchor: string | undefined): 'left' | 'center' | 'right' {
  const norm = (anchor ?? '').trim().toLowerCase();
  if (norm.includes('left')) return 'left';
  if (norm.includes('right')) return 'right';
  return 'center';
}

function cameraPresetToDefaultShotSize(preset: CameraPreset): ShotSize {
  if (preset === 'reaction_closeup' || preset === 'closeup') return 'close-up';
  if (preset === 'desk_medium' || preset === 'medium' || preset === 'over_shoulder') return 'medium';
  return 'wide';
}

function stripCodeFences(raw: string): string {
  const trimmed = raw.trim();
  const fenced = /^```(?:json)?\s*\n([\s\S]*?)\n```$/i.exec(trimmed);
  return fenced ? fenced[1]!.trim() : trimmed;
}

function looksLikeJson(raw: string): boolean {
  const stripped = stripCodeFences(raw);
  return stripped.startsWith('{') && stripped.endsWith('}');
}

function countWords(text: string): number {
  return text
    .trim()
    .split(/\s+/)
    .filter(Boolean).length;
}

function estimateShotDurationMsFromLines(lines: ReadonlyArray<{ text: string }>): number {
  let total = 520; // shot lead + tail breathing room
  lines.forEach((line, idx) => {
    const normalized = normalizeVietnameseForTts(line.text);
    total += estimateLineDurationMs(normalized || line.text, 1.0);
    if (idx < lines.length - 1) total += 300;
  });
  return Math.max(2000, total);
}

function buildCharactersForCast(
  cast: ReadonlyArray<{ id: string; name: string; gender: 'male' | 'female'; voiceId?: string }>,
  existingCharacters: readonly Character[],
  pack: ProductionPack,
): Character[] {
  const existingMap = new Map(existingCharacters.map((c) => [c.id, c]));
  const result: Character[] = [];
  const seen = new Set<string>();

  for (const member of cast) {
    if (seen.has(member.id)) continue;
    seen.add(member.id);
    const existing = existingMap.get(member.id);
    if (existing) {
      result.push({
        ...existing,
        rigStyle: pack.character.rigStyle,
        stickerOutline: pack.character.stickerOutlinePx > 0,
      });
    } else {
      const seed = Math.max(1, (hashStringToSeed(member.id) % 90000) + 100);
      result.push(
        generateCharacter(
          {
            id: member.id,
            name: member.name,
            gender: member.gender,
            rigStyle: pack.character.rigStyle,
            stickerOutline: pack.character.stickerOutlinePx > 0,
            voiceId: member.voiceId ?? pack.audio.defaultVoiceId,
          },
          seed,
        ),
      );
    }
  }

  if (result.length === 0) {
    const fallback = existingCharacters[0];
    if (fallback) {
      result.push({
        ...fallback,
        rigStyle: pack.character.rigStyle,
        stickerOutline: pack.character.stickerOutlinePx > 0,
      });
    } else {
      result.push(
        generateCharacter(
          {
            id: 'host',
            name: 'Người dẫn',
            gender: 'male',
            rigStyle: pack.character.rigStyle,
            stickerOutline: pack.character.stickerOutlinePx > 0,
            voiceId: pack.audio.defaultVoiceId,
          },
          1024,
        ),
      );
    }
  }

  return result;
}

function validateAgainstPackRules(
  script: Script,
  pack: ProductionPack,
  estimatedDurationMs: number,
  diagnostics: CompilerDiagnostic[],
): number {
  const rules = pack.scriptRules;
  if (script.shots.length < rules.minShots) {
    diagnostics.push({
      severity: 'warning',
      code: 'PACK_SHOT_COUNT_LOW',
      message: `Pack "${pack.id}" khuyến nghị ít nhất ${rules.minShots} cảnh (hiện có ${script.shots.length}).`,
    });
  }
  if (script.shots.length > rules.maxShots) {
    diagnostics.push({
      severity: 'warning',
      code: 'PACK_SHOT_COUNT_HIGH',
      message: `Pack "${pack.id}" giới hạn tối đa ${rules.maxShots} cảnh (hiện có ${script.shots.length}).`,
    });
  }

  const totalWords = script.shots.reduce(
    (sum, shot) => sum + shot.lines.reduce((acc, l) => acc + countWords(l.text), 0),
    0,
  );
  const minutes = Math.max(1000, estimatedDurationMs) / 60000;
  const estimatedWpm = Math.round(totalWords / minutes);

  if (estimatedWpm < rules.minWordsPerMin || estimatedWpm > rules.maxWordsPerMin) {
    diagnostics.push({
      severity: 'warning',
      code: 'PACK_WPM_OUT_OF_RANGE',
      message: `Nhịp nói ước tính ~${estimatedWpm} từ/phút nằm ngoài ngưỡng chuẩn ${rules.minWordsPerMin}–${rules.maxWordsPerMin} từ/phút của pack "${pack.id}".`,
    });
  }

  for (const shot of script.shots) {
    if (rules.forbidBouncyOnDramatic) {
      const hasDramatic =
        shot.lines.some((l) => l.emotion === 'sad' || l.emotion === 'worried') ||
        shot.characters.some((c) => c.initialEmotion === 'sad' || c.initialEmotion === 'worried');
      const hasBouncy = shot.characters.some(
        (c) => c.motion === 'bounce' || c.motion === 'hop' || c.motion === 'spin',
      );
      if (hasDramatic && hasBouncy) {
        diagnostics.push({
          severity: 'warning',
          code: 'PACK_BOUNCY_ON_DRAMATIC',
          shotId: shot.id,
          message: `Cảnh ${shot.id} có cảm xúc buồn/lo lắng nhưng dùng motion bật nhảy (bounce/hop/spin).`,
        });
      }
    }

    if (rules.requireVisualContract) {
      const hasVisual =
        shot.props.length > 0 ||
        Boolean(shot.explainer) ||
        Boolean(shot.weather && shot.weather !== 'none') ||
        shot.characters.some((c) => c.initialPose !== 'idle' || c.motion !== 'none');
      if (!hasVisual) {
        diagnostics.push({
          severity: 'warning',
          code: 'PACK_WEAK_VISUAL_CONTRACT',
          shotId: shot.id,
          message: `Cảnh ${shot.id} chưa có đạo cụ, biểu đồ hoặc hành động nhân vật cụ thể khớp lời thoại.`,
        });
      }
    }
  }

  return estimatedWpm;
}

function applyPackAutoDirect(script: Script, pack: ProductionPack, enabled: boolean): Script {
  const decisions = resolveAutoDirectForScript(script, enabled, {
    maxConsecutiveSameShotSize: pack.scriptRules.maxConsecutiveSameShotSize,
    defaultAngle: pack.engine.cameraDefaults.defaultAngle,
    defaultMove: pack.engine.cameraDefaults.defaultMove,
    preferStaticExplainer: pack.scriptRules.preferStaticExplainer,
    snappyCloseUps: pack.scriptRules.snappyCloseUps,
    allowExplainerBoard: pack.engine.allowExplainerBoard,
    forbidBouncyOnDramatic: pack.scriptRules.forbidBouncyOnDramatic,
    avgShotDurationSec: pack.skill.avgShotDurationSec,
  });

  return {
    ...script,
    shots: script.shots.map((shot) => {
      const d = decisions.get(shot.id);
      if (!d) return shot;
      const sanitized = d.sanitizedCharacterMotions;
      return {
        ...shot,
        shotSize: shot.shotSize ?? d.shotSize,
        cameraAngle: shot.cameraAngle ?? d.cameraAngle,
        camera: shot.camera === 'static' && !d.wasOverriddenByUser ? d.cameraMove : shot.camera,
        ...(sanitized
          ? {
              characters: shot.characters.map((ch) =>
                sanitized[ch.characterId] ? { ...ch, motion: sanitized[ch.characterId]! } : ch,
              ),
            }
          : {}),
      };
    }),
  };
}

function compileLegacyJson(
  rawText: string,
  pack: ProductionPack,
  catalog: PackAssetCatalog,
  options: CompileInputScriptOptions,
): CompileScriptResult {
  const diagnostics: CompilerDiagnostic[] = [];
  const quickFixes: QuickFixProposal[] = [];
  const appliedFixIds: string[] = [];
  const acceptedSet = new Set(options.acceptedFixIds ?? []);
  const sceneIds = catalog.scenes.map((s) => s.id);
  const propIds = catalog.props.map((p) => p.id);

  let parsedRaw: unknown;
  try {
    parsedRaw = JSON.parse(stripCodeFences(rawText));
  } catch (err) {
    diagnostics.push({
      severity: 'error',
      code: 'JSON_PARSE_ERROR',
      message: `Không thể đọc JSON kịch bản: ${(err as Error).message}`,
    });
    return {
      ok: false,
      format: 'legacy-json',
      packId: pack.id,
      packVersion: pack.version,
      script: null,
      characters: [...(options.existingCharacters ?? [])],
      vscriptMarkdown: '',
      diagnostics,
      quickFixes,
      appliedFixIds,
      estimatedDurationMs: 0,
      estimatedWpm: 0,
    };
  }

  const rawObj =
    parsedRaw && typeof parsedRaw === 'object' ? (parsedRaw as Record<string, unknown>) : {};
  const candidateScript = {
    ...rawObj,
    packId: isValidPackId(rawObj.packId) ? rawObj.packId : pack.id,
    packVersion: typeof rawObj.packVersion === 'string' ? rawObj.packVersion : pack.version,
  };

  const validated = ScriptSchema.safeParse(candidateScript);
  if (!validated.success) {
    for (const issue of validated.error.issues) {
      diagnostics.push({
        severity: 'error',
        code: 'SCHEMA_VALIDATION_ERROR',
        message: `${issue.path.join('.') || 'root'}: ${issue.message}`,
      });
    }
    return {
      ok: false,
      format: 'legacy-json',
      packId: pack.id,
      packVersion: pack.version,
      script: null,
      characters: [...(options.existingCharacters ?? [])],
      vscriptMarkdown: '',
      diagnostics,
      quickFixes,
      appliedFixIds,
      estimatedDurationMs: 0,
      estimatedWpm: 0,
    };
  }

  const sceneSet = new Set([
    ...sceneIds,
    ...(validated.data.customBackgrounds ?? []).map((b) => b.id),
  ]);
  const propSet = new Set([
    ...propIds,
    ...(validated.data.customObjects ?? []).map((o) => o.id),
  ]);

  let hasBlockingError = false;
  const patchedShots: Shot[] = validated.data.shots.map((shot) => {
    let backgroundId = shot.backgroundId;
    if (!shot.customBackground && !sceneSet.has(backgroundId)) {
      const proposal = proposeFuzzyQuickFix({
        field: 'scene',
        original: backgroundId,
        allowedValues: sceneIds,
        shotId: shot.id,
      });
      if (proposal) {
        quickFixes.push(proposal);
        if (acceptedSet.has(proposal.id)) {
          backgroundId = proposal.suggested;
          appliedFixIds.push(proposal.id);
        } else {
          hasBlockingError = true;
          diagnostics.push({
            severity: 'error',
            code: 'UNKNOWN_SCENE_ID',
            shotId: shot.id,
            message: `Bối cảnh "${backgroundId}" không có trong pack "${pack.id}".`,
            quickFixId: proposal.id,
          });
        }
      } else {
        hasBlockingError = true;
        diagnostics.push({
          severity: 'error',
          code: 'UNKNOWN_SCENE_ID',
          shotId: shot.id,
          message: `Bối cảnh "${backgroundId}" không có trong pack "${pack.id}".`,
        });
      }
    }

    const patchedProps = shot.props.map((prop) => {
      if (prop.customObject || propSet.has(prop.propId)) return prop;
      const proposal = proposeFuzzyQuickFix({
        field: 'prop',
        original: prop.propId,
        allowedValues: propIds,
        shotId: shot.id,
      });
      if (proposal) {
        quickFixes.push(proposal);
        if (acceptedSet.has(proposal.id)) {
          appliedFixIds.push(proposal.id);
          return { ...prop, propId: proposal.suggested };
        }
        hasBlockingError = true;
        diagnostics.push({
          severity: 'error',
          code: 'UNKNOWN_PROP_ID',
          shotId: shot.id,
          message: `Đạo cụ "${prop.propId}" không có trong pack "${pack.id}".`,
          quickFixId: proposal.id,
        });
      } else {
        hasBlockingError = true;
        diagnostics.push({
          severity: 'error',
          code: 'UNKNOWN_PROP_ID',
          shotId: shot.id,
          message: `Đạo cụ "${prop.propId}" không có trong pack "${pack.id}".`,
        });
      }
      return prop;
    });

    const durationHintMs = shot.durationHintMs ?? estimateShotDurationMsFromLines(shot.lines);
    let effectiveExplainer = shot.explainer;
    if (effectiveExplainer && !pack.engine.allowExplainerBoard) {
      effectiveExplainer = undefined;
      diagnostics.push({
        severity: 'warning',
        code: 'EXPLAINER_SUPPRESSED_FOR_PACK',
        shotId: shot.id,
        message: `Cảnh ${shot.id}: Đã bỏ bảng giải thích (explainer) vì pack "${pack.id}" không cho phép chèn explainer board.`,
      });
    }
    return {
      ...shot,
      backgroundId,
      props: patchedProps,
      durationHintMs,
      explainer: effectiveExplainer,
    };
  });

  let finalScript: Script = {
    ...validated.data,
    packId: pack.id,
    packVersion: pack.version,
    shots: patchedShots,
  };

  if (options.applyAutoDirect !== false) {
    finalScript = applyPackAutoDirect(finalScript, pack, pack.engine.cameraDefaults.autoDirectEnabled);
  }

  const estimatedDurationMs = finalScript.shots.reduce(
    (sum, s) => sum + (s.durationHintMs ?? estimateShotDurationMsFromLines(s.lines)),
    0,
  );
  const estimatedWpm = validateAgainstPackRules(finalScript, pack, estimatedDurationMs, diagnostics);

  const castFromShots = Array.from(
    new Set(
      finalScript.shots.flatMap((s) => [
        ...s.characters.map((c) => c.characterId),
        ...s.lines.map((l) => l.speaker),
      ]),
    ),
  ).map((id) => ({ id, name: id, gender: 'male' as const }));

  const characters = buildCharactersForCast(
    castFromShots,
    options.existingCharacters ?? [],
    pack,
  );

  const vscriptMarkdown = serializeScriptToVscript(finalScript, {
    packId: pack.id,
    characters,
    aspectRatio: pack.meta.defaultAspectRatio,
  });

  return {
    ok: !hasBlockingError,
    format: 'legacy-json',
    packId: pack.id,
    packVersion: pack.version,
    script: hasBlockingError ? null : finalScript,
    characters,
    vscriptMarkdown,
    diagnostics,
    quickFixes,
    appliedFixIds,
    estimatedDurationMs,
    estimatedWpm,
  };
}

/**
 * Compiles either `.vscript.md` or legacy `.json` into a validated `Script` locked to `packId`.
 * Non-destructive: emits `QuickFixProposal[]` for unknown/misspelled IDs and ONLY applies fixes
 * whose IDs are explicitly listed in `options.acceptedFixIds`.
 */
export function compileInputScript(
  rawText: string,
  packId: PackId,
  options: CompileInputScriptOptions = {},
): CompileScriptResult {
  const pack = getPackById(packId) ?? getDefaultPack();
  const catalog = buildPackAssetCatalog(pack.id, options.catalogOptions);

  if (looksLikeJson(rawText)) {
    return compileLegacyJson(rawText, pack, catalog, options);
  }

  const parsed = parseVscriptMarkdown(rawText);
  const diagnostics: CompilerDiagnostic[] = [];
  const quickFixes: QuickFixProposal[] = [];
  const appliedFixIds: string[] = [];
  const acceptedSet = new Set(options.acceptedFixIds ?? []);

  for (const w of parsed.parseWarnings) {
    diagnostics.push({
      severity: 'warning',
      code: 'VSCRIPT_PARSE_WARNING',
      lineNumber: w.lineNumber,
      message: w.message,
    });
  }

  // Frontmatter pack check
  if (parsed.frontmatter.pack && parsed.frontmatter.pack !== pack.id) {
    if (!isValidPackId(parsed.frontmatter.pack)) {
      const proposal = proposeFuzzyQuickFix({
        field: 'pack',
        original: parsed.frontmatter.pack,
        allowedValues: PACK_IDS,
      });
      if (proposal) {
        quickFixes.push(proposal);
        if (acceptedSet.has(proposal.id)) {
          appliedFixIds.push(proposal.id);
        }
      }
      diagnostics.push({
        severity: 'warning',
        code: 'FRONTMATTER_UNKNOWN_PACK',
        message: `Frontmatter khai báo pack "${parsed.frontmatter.pack}" không tồn tại; đang biên dịch theo pack hiện hành "${pack.id}".`,
        quickFixId: proposal?.id,
      });
    } else {
      diagnostics.push({
        severity: 'info',
        code: 'FRONTMATTER_PACK_MISMATCH',
        message: `Frontmatter ghi pack "${parsed.frontmatter.pack}", phiên hiện tại khóa ở pack "${pack.id}".`,
      });
    }
  }

  if (parsed.shots.length === 0) {
    diagnostics.push({
      severity: 'error',
      code: 'NO_SHOTS_FOUND',
      message: 'Không tìm thấy cảnh nào (cần tiêu đề dạng "## SH001 | scene: ...").',
    });
    return {
      ok: false,
      format: 'vscript-md',
      packId: pack.id,
      packVersion: pack.version,
      script: null,
      characters: buildCharactersForCast(parsed.frontmatter.cast, options.existingCharacters ?? [], pack),
      vscriptMarkdown: rawText,
      diagnostics,
      quickFixes,
      appliedFixIds,
      estimatedDurationMs: 0,
      estimatedWpm: 0,
    };
  }

  const sceneIds = catalog.scenes.map((s) => s.id);
  const sceneSet = new Set(sceneIds);
  const propIds = catalog.props.map((p) => p.id);
  const propSet = new Set(propIds);
  const poseIds = catalog.poses;
  const poseSet = new Set(poseIds);
  const moodIds = catalog.expressions;
  const moodSet = new Set(moodIds);
  const fxIds = catalog.overlayFx;
  const fxSet = new Set(fxIds);
  const transitionIds = catalog.transitions;
  const transitionSet = new Set(transitionIds);
  const camIds = CameraMoveSchema.options;
  const camSet = new Set<string>(camIds);

  const resolveField = (params: {
    field: QuickFixField;
    rawValue: string;
    allowedSet: ReadonlySet<string>;
    allowedValues: readonly string[];
    shotId: string;
    lineNumber?: number;
    errorCode: string;
    labelVi: string;
    blocking?: boolean;
  }): { value: string; valid: boolean } => {
    const trimmed = params.rawValue.trim();
    if (params.allowedSet.has(trimmed)) {
      return { value: trimmed, valid: true };
    }
    const proposal = proposeFuzzyQuickFix({
      field: params.field,
      original: trimmed,
      allowedValues: params.allowedValues,
      shotId: params.shotId,
      lineNumber: params.lineNumber,
    });
    if (proposal) {
      quickFixes.push(proposal);
      if (acceptedSet.has(proposal.id)) {
        appliedFixIds.push(proposal.id);
        return { value: proposal.suggested, valid: true };
      }
    }
    diagnostics.push({
      severity: params.blocking === false ? 'warning' : 'error',
      code: params.errorCode,
      shotId: params.shotId,
      lineNumber: params.lineNumber,
      message: `${params.labelVi} "${trimmed}" không hợp lệ trong pack "${pack.id}".${proposal ? ` Gợi ý: "${proposal.suggested}".` : ''}`,
      quickFixId: proposal?.id,
    });
    return { value: trimmed, valid: false };
  };

  // Collect cast from frontmatter + any actors introduced in shots
  const castById = new Map(parsed.frontmatter.cast.map((c) => [c.id, c]));
  for (const shot of parsed.shots) {
    for (const actor of shot.actors) {
      if (!actor.clear && !castById.has(actor.actorId)) {
        castById.set(actor.actorId, {
          id: actor.actorId,
          name: actor.actorId,
          gender: 'male',
        });
      }
    }
  }
  const characters = buildCharactersForCast(
    Array.from(castById.values()),
    options.existingCharacters ?? [],
    pack,
  );
  const defaultSpeakerId = characters[0]?.id ?? 'host';

  // State inheritance across sequential shots (neutral non-lab default, never science-lab/inventor-workshop)
  let inheritedScene: string = pickNeutralFallbackScene(catalog, pack);
  let inheritedLight: string = pack.engine.lightingPreset;
  let inheritedExplicitLightingPreset: Shot['lightingPreset'] | undefined;
  let inheritedActors = new Map<string, ShotCharacterPlacement>();
  let inheritedProps = new Map<string, ShotPropPlacement>();
  let inheritedPropAnchors = new Map<string, 'left' | 'center' | 'right'>();
  let inheritedPropExplicitScale = new Set<string>();
  const ratio = parsed.frontmatter.ratio ?? pack.meta.defaultAspectRatio;
  let hasBlockingError = false;
  const compiledShots: Shot[] = [];

  for (let i = 0; i < parsed.shots.length; i += 1) {
    const pShot = parsed.shots[i]!;
    const shotId = pShot.id;

    // 1. Scene (inherits previous shot's scene if omitted; warns when SH001 omits scene)
    let resolvedScene = inheritedScene;
    if (pShot.scene) {
      const r = resolveField({
        field: 'scene',
        rawValue: pShot.scene,
        allowedSet: sceneSet,
        allowedValues: sceneIds,
        shotId,
        lineNumber: pShot.lineNumber,
        errorCode: 'UNKNOWN_SCENE_ID',
        labelVi: 'Bối cảnh',
      });
      if (r.valid) {
        resolvedScene = r.value;
      } else {
        hasBlockingError = true;
      }
    } else if (i === 0) {
      diagnostics.push({
        severity: 'warning',
        code: 'UNKNOWN_SCENE_FALLBACK',
        shotId,
        lineNumber: pShot.lineNumber,
        message: `Cảnh mở đầu ${shotId} chưa khai báo "scene:"; tự động dùng bối cảnh trung tính "${resolvedScene}" (không dùng phòng thí nghiệm).`,
      });
    }
    const sceneChanged = i > 0 && resolvedScene !== inheritedScene;
    inheritedScene = resolvedScene;

    // 2. Camera move or reusable diorama camera preset
    let resolvedCam: CameraMove = pack.engine.cameraDefaults.defaultMove;
    let resolvedCamPreset: CameraPreset | undefined;
    if (pShot.cam) {
      const camVal = pShot.cam.trim();
      if (CameraPresetSchema.safeParse(camVal).success) {
        resolvedCamPreset = camVal as CameraPreset;
        if (camVal === 'reaction_closeup') {
          resolvedCam = 'push-in';
        } else if (camVal === 'cutaway_overview') {
          resolvedCam = 'pull-out';
        }
      } else {
        const r = resolveField({
          field: 'cam',
          rawValue: camVal,
          allowedSet: camSet,
          allowedValues: camIds,
          shotId,
          lineNumber: pShot.lineNumber,
          errorCode: 'UNKNOWN_CAMERA_MOVE',
          labelVi: 'Chuyển động máy quay',
          blocking: false,
        });
        if (r.valid && CameraMoveSchema.safeParse(r.value).success) {
          resolvedCam = r.value as CameraMove;
        }
      }
    }

    // 3. Lighting / timeOfDay (inherits previous shot's lighting on the SAME scene; resets cleanly to pack default when scene changes without explicit `light:`)
    const explicitLightNorm = pShot.light ? pShot.light.trim().toLowerCase() : undefined;
    const VALID_LIGHTING_PRESETS = new Set([
      'day',
      'dusk',
      'night',
      'indoor_warm',
      'candlelight',
      'studio',
      'neon',
      'overcast',
    ]);
    if (explicitLightNorm) {
      inheritedLight = explicitLightNorm;
      inheritedExplicitLightingPreset = VALID_LIGHTING_PRESETS.has(explicitLightNorm)
        ? (explicitLightNorm as Shot['lightingPreset'])
        : undefined;
    } else if (sceneChanged) {
      inheritedLight = pack.engine.lightingPreset;
      inheritedExplicitLightingPreset = undefined;
    }
    const timeOfDay: TimeOfDay = LIGHT_TO_TIME_OF_DAY[inheritedLight] ?? 'day';
    const explicitShotLightingPreset = inheritedExplicitLightingPreset;

    // 4. Transition
    let resolvedTransition: TransitionType = pack.assets.allowedTransitions[0] ?? 'cut';
    if (pShot.transition) {
      const r = resolveField({
        field: 'transition',
        rawValue: pShot.transition,
        allowedSet: transitionSet,
        allowedValues: transitionIds,
        shotId,
        lineNumber: pShot.lineNumber,
        errorCode: 'UNKNOWN_TRANSITION',
        labelVi: 'Chuyển cảnh',
        blocking: false,
      });
      if (r.valid && TransitionSchema.safeParse(r.value).success) {
        resolvedTransition = r.value as TransitionType;
      }
    }

    // 5. Weather / Overlay FX & 2D Beat Overlays (comma-separated supported)
    let resolvedWeather: WeatherFx | undefined;
    const resolvedBeatOverlays: BeatOverlayType[] = [];
    if (pShot.fx) {
      const tokens = pShot.fx
        .split(',')
        .map((t) => t.trim())
        .filter(Boolean);
      for (const token of tokens) {
        if (BeatOverlayTypeSchema.safeParse(token).success) {
          resolvedBeatOverlays.push(token as BeatOverlayType);
          continue;
        }
        const r = resolveField({
          field: 'fx',
          rawValue: token,
          allowedSet: fxSet,
          allowedValues: fxIds,
          shotId,
          lineNumber: pShot.lineNumber,
          errorCode: 'UNKNOWN_OVERLAY_FX',
          labelVi: 'Hiệu ứng FX',
          blocking: false,
        });
        if (r.valid && WeatherFxSchema.safeParse(r.value).success) {
          resolvedWeather = r.value as WeatherFx;
        }
      }
    }

    // 6. Actors with state inheritance (anchor/slot, pose, mood persist unless updated or cleared)
    const nextActors = new Map<string, ShotCharacterPlacement>(inheritedActors);
    for (let aIdx = 0; aIdx < pShot.actors.length; aIdx += 1) {
      const a = pShot.actors[aIdx]!;
      if (a.clear) {
        if (a.actorId === 'clear') {
          nextActors.clear();
        } else {
          nextActors.delete(a.actorId);
        }
        continue;
      }

      const prev = nextActors.get(a.actorId);
      let pose: Pose = prev?.initialPose ?? 'idle';
      if (a.pose) {
        const r = resolveField({
          field: 'pose',
          rawValue: a.pose,
          allowedSet: poseSet,
          allowedValues: poseIds,
          shotId,
          lineNumber: a.lineNumber,
          errorCode: 'UNKNOWN_POSE',
          labelVi: 'Tư thế nhân vật',
        });
        if (r.valid && PoseSchema.safeParse(r.value).success) {
          pose = r.value as Pose;
        } else {
          hasBlockingError = true;
        }
      }

      let emotion: Emotion = prev?.initialEmotion ?? 'neutral';
      if (a.mood) {
        const r = resolveField({
          field: 'mood',
          rawValue: a.mood,
          allowedSet: moodSet,
          allowedValues: moodIds,
          shotId,
          lineNumber: a.lineNumber,
          errorCode: 'UNKNOWN_MOOD',
          labelVi: 'Cảm xúc nhân vật',
        });
        if (r.valid && EmotionSchema.safeParse(r.value).success) {
          emotion = r.value as Emotion;
        } else {
          hasBlockingError = true;
        }
      }

      const slot: CharacterSlot = a.anchor
        ? anchorToSlot(a.anchor, aIdx)
        : prev?.slot ?? anchorToSlot(undefined, nextActors.size);
      const rawAnchorNorm = a.anchor?.trim().toLowerCase();
      const semanticAnchorId =
        rawAnchorNorm && rawAnchorNorm !== 'left' && rawAnchorNorm !== 'right' && rawAnchorNorm !== 'center'
          ? a.anchor!.trim()
          : prev?.anchorId;
      const facing: 'left' | 'right' =
        a.facing ?? prev?.facing ?? (slot === 'right' ? 'left' : 'right');

      nextActors.set(a.actorId, {
        characterId: a.actorId,
        slot,
        ...(semanticAnchorId ? { anchorId: semanticAnchorId } : {}),
        facing,
        initialPose: pose,
        initialEmotion: emotion,
        scale: prev?.scale ?? 1,
        motion: (a.motion as ShotCharacterPlacement['motion']) ?? prev?.motion ?? 'none',
        startAtMs: 0,
        ...(a.heldProp ? { heldPropId: a.heldProp } : {}),
      });
    }
    inheritedActors = nextActors;

    // 7. Props with state inheritance (persist across shots until changed or `- prop: clear`)
    //    Distribute props grouped per anchor slot so 2–3 props sharing `[right]` NEVER stack on the same pixel.
    const nextProps = new Map<string, ShotPropPlacement>(inheritedProps);
    const nextPropAnchors = new Map<string, 'left' | 'center' | 'right'>(inheritedPropAnchors);
    const nextPropExplicitScale = new Set<string>(inheritedPropExplicitScale);

    for (let pIdx = 0; pIdx < pShot.props.length; pIdx += 1) {
      const p = pShot.props[pIdx]!;
      if (p.clear) {
        nextProps.clear();
        nextPropAnchors.clear();
        nextPropExplicitScale.clear();
        continue;
      }

      const r = resolveField({
        field: 'prop',
        rawValue: p.propId,
        allowedSet: propSet,
        allowedValues: propIds,
        shotId,
        lineNumber: p.lineNumber,
        errorCode: 'UNKNOWN_PROP_ID',
        labelVi: 'Đạo cụ',
      });
      if (!r.valid) {
        hasBlockingError = true;
        continue;
      }

      const prevProp = nextProps.get(r.value);
      const anchorSlot: 'left' | 'center' | 'right' = p.anchor
        ? normalizePropAnchorSlot(p.anchor)
        : nextPropAnchors.get(r.value) ?? 'right';
      nextPropAnchors.set(r.value, anchorSlot);
      if (p.scale !== undefined) {
        nextPropExplicitScale.add(r.value);
      }

      const stateLower = (p.state ?? '').toLowerCase();
      const PROP_SEMANTIC_STATES = new Set(['idle', 'active', 'on', 'off', 'powered', 'open', 'closed']);
      const semanticState = PROP_SEMANTIC_STATES.has(stateLower)
        ? (stateLower as ShotPropPlacement['state'])
        : prevProp?.state;
      const isExplicitOff = stateLower === 'off' || stateLower === 'idle' || stateLower === 'closed';
      const isGlow = isExplicitOff
        ? false
        : stateLower === 'glow' ||
            stateLower === 'lit' ||
            stateLower === 'active' ||
            stateLower === 'on' ||
            stateLower === 'powered' ||
            prevProp?.glow === true;
      const motionCandidate =
        stateLower &&
        stateLower !== 'glow' &&
        stateLower !== 'lit' &&
        !PROP_SEMANTIC_STATES.has(stateLower)
          ? stateLower
          : undefined;
      const motion: PropMotion =
        motionCandidate && PropMotionSchema.safeParse(motionCandidate).success
          ? (motionCandidate as PropMotion)
          : prevProp?.motion ?? 'none';

      nextProps.set(r.value, {
        propId: r.value,
        layer: p.layer ?? prevProp?.layer ?? 'mid',
        x: prevProp?.x ?? 540,
        y: prevProp?.y ?? 760,
        scale: p.scale ?? (nextPropExplicitScale.has(r.value) ? prevProp?.scale : undefined) ?? 1,
        motion,
        startAtMs: 0,
        ...(isGlow ? { glow: true } : {}),
        ...(semanticState ? { state: semanticState } : {}),
        ...(pack.character.stickerOutlinePx > 0 ? { stickerOutline: true } : {}),
        ...(p.label ? { label: p.label } : prevProp?.label ? { label: prevProp.label } : {}),
      });
    }

    // Re-distribute every active prop cleanly by its anchor slot so no two props ever overlap
    const hasCharacterInCenter = Array.from(inheritedActors.values()).some((a) => a.slot === 'center');
    const groupedBySlot: Record<'left' | 'center' | 'right', string[]> = {
      left: [],
      center: [],
      right: [],
    };
    for (const propKey of nextProps.keys()) {
      const slot = nextPropAnchors.get(propKey) ?? 'right';
      groupedBySlot[slot].push(propKey);
    }
    for (const slot of ['left', 'center', 'right'] as const) {
      const ids = groupedBySlot[slot];
      for (let slotIdx = 0; slotIdx < ids.length; slotIdx += 1) {
        const key = ids[slotIdx]!;
        const existing = nextProps.get(key);
        if (!existing) continue;
        const slotCoords = computeSlotPropCoordinates({
          anchorSlot: slot,
          slotIndex: slotIdx,
          slotCount: ids.length,
          ratio,
          hasCharacterInCenter,
        });
        const baseScale = nextPropExplicitScale.has(key) ? existing.scale : slotCoords.recommendedScaleMul;
        nextProps.set(key, {
          ...existing,
          x: slotCoords.x,
          y: slotCoords.y,
          scale: baseScale,
        });
      }
    }

    inheritedProps = nextProps;
    inheritedPropAnchors = nextPropAnchors;
    inheritedPropExplicitScale = nextPropExplicitScale;

    // 8. Dialogue lines
    const shotCharacters = Array.from(inheritedActors.values()).slice(0, 3);
    const primaryActor = shotCharacters[0];
    const lines =
      pShot.dialogue.length > 0
        ? pShot.dialogue.map((d) => {
            const speaker = d.speaker ?? primaryActor?.characterId ?? defaultSpeakerId;
            const speakerPlacement = shotCharacters.find((c) => c.characterId === speaker);
            return {
              speaker,
              text: d.text,
              emotion: speakerPlacement?.initialEmotion ?? ('neutral' as Emotion),
              pose: speakerPlacement?.initialPose ?? ('talk' as Pose),
            };
          })
        : [
            {
              speaker: primaryActor?.characterId ?? defaultSpeakerId,
              text: pShot.title || `Cảnh ${shotId}`,
              emotion: primaryActor?.initialEmotion ?? ('neutral' as Emotion),
              pose: primaryActor?.initialPose ?? ('idle' as Pose),
            },
          ];

    // 9. Duration estimation via viNormalizer + estimateLineDurationMs when omitted
    const estimatedShotMs = estimateShotDurationMsFromLines(lines);
    const durationHintMs = pShot.durationSec
      ? Math.max(1500, Math.min(60000, Math.round(pShot.durationSec * 1000)))
      : estimatedShotMs;

    const shotSize: ShotSize | undefined =
      pShot.shotSize && ShotSizeSchema.safeParse(pShot.shotSize).success
        ? (pShot.shotSize as ShotSize)
        : resolvedCamPreset
          ? cameraPresetToDefaultShotSize(resolvedCamPreset)
          : undefined;
    const cameraAngle: CameraAngle | undefined =
      pShot.angle && CameraAngleSchema.safeParse(pShot.angle).success
        ? (pShot.angle as CameraAngle)
        : undefined;

    const uniqueBeatOverlays = Array.from(new Set(resolvedBeatOverlays)).slice(0, 2);

    compiledShots.push({
      id: shotId,
      title: pShot.title,
      backgroundId: resolvedScene,
      characters: shotCharacters,
      props: Array.from(inheritedProps.values()).slice(0, 16),
      lines,
      camera: resolvedCam,
      ...(resolvedCamPreset ? { cameraPreset: resolvedCamPreset } : {}),
      transition: resolvedTransition,
      durationHintMs,
      look: pShot.look ?? pack.engine.lookId,
      timeOfDay,
      ...(explicitShotLightingPreset ? { lightingPreset: explicitShotLightingPreset } : {}),
      ...(resolvedWeather ? { weather: resolvedWeather } : {}),
      ...(uniqueBeatOverlays.length > 0
        ? {
            fx: {
              beatOverlays: uniqueBeatOverlays,
            },
          }
        : {}),
      ...(pShot.sfx.length > 0
        ? {
            sfx: pShot.sfx.slice(0, 8).map((s) => ({
              cue: s.cue,
              atMs: s.atMs ?? 0,
              volume: 0.8,
            })),
          }
        : {}),
      ...(shotSize ? { shotSize } : {}),
      ...(cameraAngle ? { cameraAngle } : {}),
    });
  }

  const estimatedDurationMs = compiledShots.reduce(
    (sum, s) => sum + (s.durationHintMs ?? estimateShotDurationMsFromLines(s.lines)),
    0,
  );

  const builtScript: Script = ScriptSchema.parse({
    version: '3.2',
    packId: pack.id,
    packVersion: pack.version,
    meta: {
      topic: parsed.frontmatter.title || compiledShots[0]?.title || 'Video mới',
      language: 'vi',
      targetDurationMs: Math.max(15000, Math.min(300000, estimatedDurationMs)),
      seed: parsed.frontmatter.seed ?? 1024,
    },
    style: {
      ...DEFAULT_PROJECT_STYLE,
      primaryLook: pack.engine.lookId,
      allowedLooks: [pack.engine.lookId],
      camera: pack.engine.cameraDefaults.cameraPackId,
      caption: `caption-${pack.captions.presetId}`,
      sceneQuality: pack.engine.stageMode === 'three-25d' ? 'enhanced' : 'standard',
      autoDirect: pack.engine.cameraDefaults.autoDirectEnabled,
    },
    customBackgrounds: [],
    customObjects: [],
    shots: compiledShots,
  });

  const directedScript =
    options.applyAutoDirect !== false
      ? applyPackAutoDirect(builtScript, pack, pack.engine.cameraDefaults.autoDirectEnabled)
      : builtScript;

  const estimatedWpm = validateAgainstPackRules(
    directedScript,
    pack,
    estimatedDurationMs,
    diagnostics,
  );

  const vscriptMarkdown = serializeScriptToVscript(directedScript, {
    packId: pack.id,
    characters,
    aspectRatio: ratio,
    title: directedScript.meta.topic,
  });

  return {
    ok: !hasBlockingError,
    format: 'vscript-md',
    packId: pack.id,
    packVersion: pack.version,
    script: hasBlockingError ? null : directedScript,
    characters,
    vscriptMarkdown,
    diagnostics,
    quickFixes,
    appliedFixIds,
    estimatedDurationMs,
    estimatedWpm,
  };
}

/**
 * Formats compiler diagnostics + Quick-Fix suggestions + allowed catalog excerpts
 * into a concise Markdown repair report ready to paste back into an LLM agent.
 */
export function formatErrorsForAgent(
  result: CompileScriptResult,
  catalog?: PackAssetCatalog,
): string {
  const resolvedCatalog = catalog ?? buildPackAssetCatalog(result.packId);
  const errors = result.diagnostics.filter((d) => d.severity === 'error');
  const warnings = result.diagnostics.filter((d) => d.severity === 'warning');

  if (errors.length === 0 && warnings.length === 0) {
    return `Script compiled cleanly for pack \`${result.packId}\` (${result.script?.shots.length ?? 0} shots, ~${(result.estimatedDurationMs / 1000).toFixed(1)}s, ${result.estimatedWpm} WPM).`;
  }

  const lines: string[] = [
    `# Script Repair Report (Pack: \`${result.packId}\`)`,
    `- Status: **${result.ok ? 'PASSED WITH WARNINGS' : 'FAILED'}** (${errors.length} errors, ${warnings.length} warnings)`,
    '',
  ];

  if (errors.length > 0) {
    lines.push('## Blocking Errors (Must Fix)');
    for (const err of errors) {
      const loc = [err.shotId, err.lineNumber ? `line ${err.lineNumber}` : null]
        .filter(Boolean)
        .join(' @ ');
      lines.push(`- **[${err.code}]** ${loc ? `(${loc}) ` : ''}${err.message}`);
    }
    lines.push('');
  }

  if (result.quickFixes.length > 0) {
    lines.push('## Suggested Quick-Fixes');
    for (const fix of result.quickFixes) {
      lines.push(
        `- \`${fix.id}\`: replace \`${fix.original}\` → \`${fix.suggested}\` (${fix.reason}, confidence ${Math.round(fix.confidence * 100)}%)`,
      );
    }
    lines.push('');
  }

  if (warnings.length > 0) {
    lines.push('## Pack Quality Warnings');
    for (const warn of warnings) {
      const loc = warn.shotId ? `(${warn.shotId}) ` : '';
      lines.push(`- **[${warn.code}]** ${loc}${warn.message}`);
    }
    lines.push('');
  }

  lines.push(
    '## Valid Reference IDs for This Pack',
    `- **Scenes:** ${resolvedCatalog.scenes.slice(0, 20).map((s) => `\`${s.id}\``).join(', ')}`,
    `- **Props:** ${resolvedCatalog.props.slice(0, 24).map((p) => `\`${p.id}\``).join(', ')}`,
    `- **Poses:** ${resolvedCatalog.poses.map((p) => `\`${p}\``).join(', ')}`,
    `- **Moods:** ${resolvedCatalog.expressions.map((e) => `\`${e}\``).join(', ')}`,
    `- **Transitions:** ${resolvedCatalog.transitions.map((t) => `\`${t}\``).join(', ')}`,
  );

  return lines.join('\n');
}
