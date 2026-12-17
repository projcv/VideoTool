import { Application, Container, Rectangle, RenderTexture, Texture } from 'pixi.js';
import { buildCharacterView, updateCharacterView, type CharacterRigView } from '../character/rig';
import {
  computeCharacterLightingTint,
  computeProportionalStickerOutlinePx,
  updateStickerOutlineFilter,
} from '../character/stickerFilter';
import { evaluateInteractionsAtTime } from '../interaction/InteractionSystem';
import { computeDynamicPropLightIntensity } from '../interaction/PropStateMachine';
import { getPackById, resolveAssetForPack } from '../packs';
import {
  composeSceneOnStage,
  resolveCharacterInteractionState,
  STAGE_H,
  STAGE_W,
  type ComposeResult,
  type ComposeSceneOptions,
} from '../scene/composer';
import { getSceneReference } from '../scene/refs';
import {
  computeGroundedCameraFraming,
  ThreeStageRenderer,
  type ProjectedActorScreenRect,
  type StickerBillboardStats,
  type ThreePropGlowLight,
  type ThreeStickerBillboardSpec,
} from '../scene/threeStageRenderer';
import { CHARACTER_HEIGHT_SPECS } from '../scene/worldScale';
import { resolvePackLightingPreset } from '../scene3d/core/LightingPresets';
import {
  getScenePlacementContract,
  resolveSafeCharacterPlacement,
} from '../scene3d/core/PlacementContract';
import { defaultSceneRegistry } from '../scene3d/core/SceneRegistry';
import type { CameraAngle, Character, SceneQuality, Script, ShotSize, Timeline } from '../shared/schemas';
import { frameToMs, resolveStateAt } from '../shared/timeline';
import { StyleResourceCache } from '../styles/cache';

const SLOT_X_NORM: Record<'left' | 'center' | 'right', number> = {
  left: 300 / STAGE_W,
  center: 0.5,
  right: 780 / STAGE_W,
};

const BASE_BILLBOARD_EXTRACT_W = 520;
const BASE_BILLBOARD_EXTRACT_H = 576;
const BASE_BILLBOARD_FEET_Y = 560;

export interface DynamicStickerExtractSize {
  width: number;
  height: number;
  feetY: number;
  rigScale: number;
}

/**
 * Compute crisp quantized sticker extraction resolution scaled to projected on-screen height:
 * ~512px for wide shots, 768px for medium shots, and 1024–1120px for close-ups.
 */
export function computeDynamicStickerExtractSize(projectedHeightPx: number): DynamicStickerExtractSize {
  const safeH = Math.max(240, Number.isFinite(projectedHeightPx) ? projectedHeightPx : 640);
  let height = 512;
  if (safeH > 1040) {
    height = 1120;
  } else if (safeH > 800) {
    height = 1024;
  } else if (safeH > 580) {
    height = 768;
  }
  const width = Math.round(height * (BASE_BILLBOARD_EXTRACT_W / BASE_BILLBOARD_EXTRACT_H));
  const feetY = Math.round(height * (BASE_BILLBOARD_FEET_Y / BASE_BILLBOARD_EXTRACT_H));
  const rigScale = Number((height / BASE_BILLBOARD_EXTRACT_H).toFixed(4));
  return { width, height, feetY, rigScale };
}

export interface StickerPoseHashInput {
  characterId: string;
  pose: string;
  prevPose?: string;
  poseBlend?: number;
  emotion: string;
  mouthShape: string;
  isSpeaking: boolean;
  isListening: boolean;
  listenerLookBias?: number;
  facing: 'left' | 'right';
  isSeated: boolean;
  timeMs: number;
  gazeYawRad?: number;
  gazePitchRad?: number;
  ikHand?: string;
  ikShoulderRot?: number;
  ikForearmRot?: number;
  outlinePx: number;
  bodyTintHex: number;
  rimColorHex: number;
  rimIntensity: number;
  rimDirX: number;
  extractW: number;
  extractH: number;
}

/**
 * Deterministic pose/lighting/resolution dirty-check hash for skipping redundant GPU->CPU sticker
 * extractions and Three.js CanvasTexture uploads when the actor silhouette did not visibly change.
 */
export function computeStickerPoseDirtyHash(input: StickerPoseHashInput): string {
  const blendQ = Math.round((input.poseBlend ?? 1) * 12);
  const gazeYawQ = Math.round((input.gazeYawRad ?? 0) * 16);
  const gazePitchQ = Math.round((input.gazePitchRad ?? 0) * 16);
  const ikShQ = Math.round((input.ikShoulderRot ?? 0) * 16);
  const ikFaQ = Math.round((input.ikForearmRot ?? 0) * 16);
  const rimIntQ = Math.round(input.rimIntensity * 20);
  const rimDirQ = Math.round(input.rimDirX * 10);
  // Quantize ambient idle breath/blink cadence so consecutive static frames share the cached canvas
  // (~70%+ GPU readback & texture upload savings at 30fps while keeping idle breathing fluid).
  const timeBucket = Math.floor(Math.max(0, input.timeMs) / (input.isSpeaking ? 96 : 140));
  return [
    input.characterId,
    input.pose,
    input.prevPose ?? '',
    blendQ,
    input.emotion,
    input.mouthShape,
    input.isSpeaking ? 1 : 0,
    input.isListening ? 1 : 0,
    Math.round((input.listenerLookBias ?? 0) * 10),
    input.facing,
    input.isSeated ? 1 : 0,
    timeBucket,
    gazeYawQ,
    gazePitchQ,
    input.ikHand ?? '',
    ikShQ,
    ikFaQ,
    Math.round(input.outlinePx * 2),
    input.bodyTintHex.toString(16),
    input.rimColorHex.toString(16),
    rimIntQ,
    rimDirQ,
    input.extractW,
    input.extractH,
  ].join('|');
}

function computeCharacterRigSignature(character: Character, hasStickerOutline: boolean): string {
  return [
    character.id,
    character.rigStyle,
    character.gender,
    character.ageGroup,
    JSON.stringify(character.parts),
    character.palette.skin,
    character.palette.hair,
    character.palette.shirt,
    character.palette.pants,
    character.palette.shoes,
    character.palette.accent,
    character.proportions.heightScale.toFixed(2),
    character.proportions.headScale.toFixed(2),
    character.proportions.shoulderScale.toFixed(2),
    hasStickerOutline ? 'stk1' : 'stk0',
  ].join('|');
}

interface CachedStickerRigEntry {
  signature: string;
  rig: CharacterRigView;
  holder: Container;
  renderTexture: RenderTexture | null;
  scratchCanvas: HTMLCanvasElement;
  scratchCtx: CanvasRenderingContext2D | null;
  extractW: number;
  extractH: number;
  lastPoseHash: string;
}

export interface StickerRenderStats {
  rigRebuilds: number;
  extractRuns: number;
  dirtySkips: number;
  billboards: StickerBillboardStats;
}

export interface RendererDimensions {
  width: number;
  height: number;
  /** Distinguish preview (720p short side) vs final export (1080p short side) for Three.js diorama resolution */
  renderMode?: 'preview' | 'export';
}

export interface WebGlGpuInfo {
  vendor: string;
  renderer: string;
  label: string;
}

/**
 * Bộ kết xuất khung hình tất định dùng PixiJS v8 (tắt hoàn toàn Pixi ticker),
 * tích hợp động cơ bối cảnh 3D Three.js cho chế độ chiều sâu nâng cao.
 * Cùng frameIndex và dữ liệu đầu vào luôn cho ra đúng một ảnh RGBA byte-for-byte.
 */
export class DeterministicFrameRenderer {
  private app: Application | null = null;
  private logicalStage: Container | null = null;
  private readbackCanvas: HTMLCanvasElement | null = null;
  private readbackCtx: CanvasRenderingContext2D | null = null;
  private dims: RendererDimensions = { width: STAGE_W, height: STAGE_H };
  private readonly styleCache = new StyleResourceCache(32);

  private threeStage: ThreeStageRenderer | null = null;
  private threeStageInitAttempted = false;
  private threeBgTex: Texture | null = null;
  private threeFgTex: Texture | null = null;
  private readonly cachedStickerRigs = new Map<string, CachedStickerRigEntry>();
  private stickerRigRebuilds = 0;
  private stickerExtractRuns = 0;
  private stickerDirtySkips = 0;
  private contextLost = false;
  private onContextLost: ((evt: Event) => void) | null = null;
  private onContextRestored: (() => void) | null = null;

  async init(dims: RendererDimensions): Promise<HTMLCanvasElement> {
    this.dims = dims;
    // Chờ tải xong phông tiếng Việt (đủ các trọng số 400–800) trước khung hình đầu tiên
    if (typeof document !== 'undefined' && document.fonts) {
      await Promise.allSettled([
        document.fonts.load('400 28px "Be Vietnam Pro"', 'Tiếng Việt đầy đủ dấu ế ắ ố ữ'),
        document.fonts.load('600 28px "Be Vietnam Pro"', 'Tiếng Việt đầy đủ dấu ế ắ ố ữ'),
        document.fonts.load('700 32px "Be Vietnam Pro"', 'Tiếng Việt đầy đủ dấu ế ắ ố ữ'),
        document.fonts.load('800 38px "Be Vietnam Pro"', 'Tiếng Việt đầy đủ dấu ế ắ ố ữ'),
        document.fonts.load('700 28px "JetBrains Mono"', '0123456789%'),
      ]);
      await document.fonts.ready;
    }

    const app = new Application();
    await app.init({
      width: dims.width,
      height: dims.height,
      backgroundColor: 0x0b0e14,
      antialias: true,
      autoStart: false,
      preserveDrawingBuffer: true,
      resolution: 1,
    });

    const stageW = dims.width > dims.height ? 1920 : STAGE_W;
    const stageH = dims.width > dims.height ? 1080 : STAGE_H;
    const logicalStage = new Container();
    logicalStage.scale.set(dims.width / stageW, dims.height / stageH);
    app.stage.addChild(logicalStage);

    this.app = app;
    this.logicalStage = logicalStage;
    this.contextLost = false;

    this.onContextLost = (evt: Event) => {
      evt.preventDefault();
      this.contextLost = true;
    };
    this.onContextRestored = () => {
      this.contextLost = false;
    };
    app.canvas.addEventListener('webglcontextlost', this.onContextLost, false);
    app.canvas.addEventListener('webglcontextrestored', this.onContextRestored, false);

    const rb = document.createElement('canvas');
    rb.width = dims.width;
    rb.height = dims.height;
    this.readbackCanvas = rb;
    this.readbackCtx = rb.getContext('2d', { willReadFrequently: true });

    return app.canvas;
  }

  getCanvas(): HTMLCanvasElement | null {
    return this.app?.canvas ?? null;
  }

  getStyleCache(): StyleResourceCache {
    return this.styleCache;
  }

  getStickerRenderStats(): StickerRenderStats {
    return {
      rigRebuilds: this.stickerRigRebuilds,
      extractRuns: this.stickerExtractRuns,
      dirtySkips: this.stickerDirtySkips,
      billboards: this.threeStage?.getStickerBillboardStats() ?? {
        meshCreations: 0,
        meshDisposals: 0,
        textureUploads: 0,
        dirtySkips: 0,
      },
    };
  }

  resetStickerRenderStats(): void {
    this.stickerRigRebuilds = 0;
    this.stickerExtractRuns = 0;
    this.stickerDirtySkips = 0;
    this.threeStage?.resetStickerBillboardStats();
  }

  /** Đọc tên GPU/driver WebGL hiện tại để đính kèm khi lưu/đối chiếu Golden Frames */
  getWebGlRendererInfo(): WebGlGpuInfo {
    const fallback: WebGlGpuInfo = {
      vendor: 'unknown',
      renderer: 'unknown',
      label: 'WebGL / Unknown GPU',
    };
    const canvas = this.app?.canvas;
    if (!canvas) return fallback;
    try {
      const gl =
        (canvas.getContext('webgl2') as WebGL2RenderingContext | null) ??
        (canvas.getContext('webgl') as WebGLRenderingContext | null);
      if (!gl) return fallback;
      const debugInfo = gl.getExtension('WEBGL_debug_renderer_info');
      const vendor = String(
        debugInfo ? gl.getParameter(debugInfo.UNMASKED_VENDOR_WEBGL) : gl.getParameter(gl.VENDOR),
      );
      const renderer = String(
        debugInfo ? gl.getParameter(debugInfo.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER),
      );
      return {
        vendor,
        renderer,
        label: `${vendor} · ${renderer}`,
      };
    } catch {
      return fallback;
    }
  }

  private ensureThreeStageReady(): boolean {
    if (this.threeStage?.isReady()) return true;
    if (this.threeStageInitAttempted || typeof document === 'undefined') return false;
    this.threeStageInitAttempted = true;
    const stage3d = new ThreeStageRenderer();
    if (stage3d.init(this.dims.width, this.dims.height, { renderMode: this.dims.renderMode })) {
      this.threeStage = stage3d;
      return true;
    }
    return false;
  }

  private disposeStickerRigEntry(entry: CachedStickerRigEntry): void {
    try {
      if (entry.rig.actorContent) {
        entry.rig.actorContent.filters = null;
      }
      entry.rig.stickerFilter?.destroy();
    } catch {
      // Ignore if already destroyed
    }
    try {
      entry.renderTexture?.destroy(true);
    } catch {
      // Ignore if already destroyed
    }
    try {
      entry.holder.destroy({ children: true });
    } catch {
      // Ignore if already destroyed
    }
  }

  private getOrCreateStickerRigEntry(
    character: Character,
    stickerOutlinePx: number,
    extractSize: DynamicStickerExtractSize,
  ): CachedStickerRigEntry {
    const hasStickerOutline = stickerOutlinePx > 0;
    const signature = computeCharacterRigSignature(character, hasStickerOutline);
    let entry = this.cachedStickerRigs.get(character.id);

    if (!entry || entry.signature !== signature) {
      if (entry) {
        this.disposeStickerRigEntry(entry);
      }
      const rig = buildCharacterView(character, {
        stickerOutlinePx,
        dedicatedStickerFilter: hasStickerOutline,
        hideBuiltInShadow: true,
      });
      const holder = new Container();
      holder.addChild(rig.root);

      const scratchCanvas = document.createElement('canvas');
      scratchCanvas.width = extractSize.width;
      scratchCanvas.height = extractSize.height;
      const scratchCtx = scratchCanvas.getContext('2d');

      let renderTexture: RenderTexture | null = null;
      try {
        renderTexture = RenderTexture.create({
          width: extractSize.width,
          height: extractSize.height,
          resolution: 1,
        });
      } catch {
        renderTexture = null;
      }

      entry = {
        signature,
        rig,
        holder,
        renderTexture,
        scratchCanvas,
        scratchCtx,
        extractW: extractSize.width,
        extractH: extractSize.height,
        lastPoseHash: '',
      };
      this.cachedStickerRigs.set(character.id, entry);
      this.stickerRigRebuilds += 1;
      return entry;
    }

    // Resize reused RenderTexture & scratchCanvas only when dynamic resolution bucket changes
    if (entry.extractW !== extractSize.width || entry.extractH !== extractSize.height) {
      entry.extractW = extractSize.width;
      entry.extractH = extractSize.height;
      entry.scratchCanvas.width = extractSize.width;
      entry.scratchCanvas.height = extractSize.height;
      try {
        entry.renderTexture?.destroy(true);
      } catch {
        // Ignore
      }
      try {
        entry.renderTexture = RenderTexture.create({
          width: extractSize.width,
          height: extractSize.height,
          resolution: 1,
        });
      } catch {
        entry.renderTexture = null;
      }
      entry.lastPoseHash = '';
    }

    return entry;
  }

  /** Kết xuất chính xác theo thời điểm tuyệt đối timeMs */
  renderAtTime(
    timeMs: number,
    timeline: Timeline,
    script: Script,
    characters: readonly Character[],
    options: ComposeSceneOptions,
  ): ComposeResult | null {
    if (!this.app || !this.logicalStage) return null;
    const stageW = this.dims.width > this.dims.height ? 1920 : STAGE_W;
    const stageH = this.dims.width > this.dims.height ? 1080 : STAGE_H;
    const state = resolveStateAt(timeline, script, characters, timeMs, stageW);
    if (!state) return null;

    let threeBackdropTexture = options.threeBackdropTexture ?? null;
    let threeForegroundTexture = options.threeForegroundTexture ?? null;
    let projectedActors: Record<string, ProjectedActorScreenRect> | undefined = options.projectedActors;
    let actorsRenderedInThree3D = Boolean(options.actorsRenderedInThree3D);

    const activePack = options.activePack ?? (script.packId ? getPackById(script.packId) : undefined);
    const effectiveSceneQuality: SceneQuality =
      activePack?.engine.stageMode === 'three-25d'
        ? 'enhanced'
        : activePack?.engine.stageMode === 'pixi-2d' || activePack?.engine.stageMode === 'remotion-diagram'
          ? 'standard'
          : (options.sceneQuality ?? 'standard');

    // Khi bật chế độ chiều sâu nâng cao (enhanced) hoặc pack dùng stageMode='three-25d', kết xuất không gian 3D thật bằng Three.js
    if (
      effectiveSceneQuality === 'enhanced' &&
      !state.shot.externalBackground &&
      !threeBackdropTexture &&
      this.ensureThreeStageReady() &&
      this.threeStage
    ) {
      const resolvedSceneId =
        activePack && !state.customBackground
          ? resolveAssetForPack('scene', state.shot.backgroundId, activePack.id).resolvedId
          : state.shot.backgroundId;
      const sceneRef = getSceneReference(resolvedSceneId, state.customBackground);
      const sceneDef = defaultSceneRegistry.get(resolvedSceneId);
      const placementContract = getScenePlacementContract(resolvedSceneId);
      const autoDecision = options.autoDirectByShotId?.get(state.shot.id);
      const cameraAngle: CameraAngle =
        state.shot.cameraAngle ??
        autoDecision?.cameraAngle ??
        activePack?.engine.cameraDefaults.defaultAngle ??
        'eye-level';
      const shotSize: ShotSize =
        state.shot.shotSize ??
        autoDecision?.shotSize ??
        activePack?.engine.cameraDefaults.defaultShotSize ??
        'wide';
      const effectiveCameraMove =
        state.shot.camera !== 'static'
          ? state.shot.camera
          : (autoDecision?.cameraMove ?? state.camera);
      const timeOfDay = state.shot.timeOfDay ?? state.customBackground?.timeOfDay ?? sceneRef.defaultTimeOfDay;
      const isIndoor = sceneDef?.isIndoor ?? true;
      const resolvedLightingCfg = resolvePackLightingPreset(
        activePack?.engine.lightingPreset,
        timeOfDay,
        isIndoor,
        state.shot.lightingPreset,
      );

      // Bàn gỗ 3D tiền cảnh tự động xuất hiện ở xưởng phát minh khi khung hình trung/cận cảnh
      const includeForegroundDesk =
        resolvedSceneId === 'inventor-workshop' &&
        !state.customBackground &&
        (shotSize === 'medium' || shotSize === 'close-up' || state.shot.cameraPreset === 'desk_medium');

      const speakingChar = state.characters.find((c) => c.isSpeaking) ?? state.characters[0];
      const focusXNorm = speakingChar
        ? speakingChar.placement.x !== undefined
          ? Math.max(0.1, Math.min(0.9, speakingChar.placement.x / stageW))
          : SLOT_X_NORM[speakingChar.placement.slot]
        : 0.5;

      // 1. Resolve floor-locked world placement for every character via unified PlacementContract
      const approxCharX = state.characters.map(
        (cs) => cs.placement.x ?? Math.round(SLOT_X_NORM[cs.placement.slot] * stageW),
      );
      const resolvedActors = state.characters.map((chState, idx) => {
        const pl = chState.placement;
        const reqX = pl.x ?? Math.round(SLOT_X_NORM[pl.slot] * stageW);
        const reqY = pl.y ?? Math.round(stageH * 0.76);
        const partnerX = state.characters.length === 2 ? approxCharX[idx === 0 ? 1 : 0] : undefined;
        const safe = resolveSafeCharacterPlacement({
          sceneId: resolvedSceneId,
          stageWidth: stageW,
          stageHeight: stageH,
          requestedX: reqX,
          requestedY: reqY,
          anchorId: pl.anchorId,
          pose: chState.pose,
          facing: pl.facing,
          isSpeaking: chState.isSpeaking,
          isListening: chState.isListening,
          partnerX,
          captionsEnabled: options.captionsEnabled,
          explicitScriptedPose: pl.initialPose === 'wave',
          requestedScale: pl.scale,
        });
        const ageSpec = CHARACTER_HEIGHT_SPECS[chState.character.ageGroup] ?? CHARACTER_HEIGHT_SPECS.adult;
        const charHeightM = Math.max(
          0.95,
          Math.min(2.15, ageSpec.realHeightM * chState.character.proportions.heightScale * (pl.scale ?? 1)),
        );
        return { chState, safe, charHeightM };
      });

      // 2. Evaluate InteractionSystem (IK, Gaze, PropStateMachine) at shot local time
      const shotTimeSec = state.shotLocalTimeMs / 1000;
      const interactionSnapshot =
        sceneDef && ((state.shot.actions?.length ?? 0) > 0 || state.characters.length >= 2)
          ? evaluateInteractionsAtTime(
              {
                scene: sceneDef,
                actors: resolvedActors.map(({ chState, safe, charHeightM }) => ({
                  actorId: chState.character.id,
                  anchorId: safe.resolvedAnchorId ?? chState.placement.anchorId,
                  position: safe.worldPosition,
                  facingRad: safe.facing === 'left' ? -Math.PI * 0.5 : Math.PI * 0.5,
                  heightM: charHeightM,
                })),
                props: state.shot.props.map((p) => {
                  const normX = Math.max(0, Math.min(1, p.x / Math.max(1, stageW)));
                  const spanX = Math.max(2, placementContract.floor.bounds.maxX - placementContract.floor.bounds.minX);
                  const wx = placementContract.floor.bounds.minX + normX * spanX;
                  const surfaceAnchor = placementContract.anchors.find((a) => a.kind === 'prop_surface');
                  return {
                    id: p.propId,
                    position: [
                      wx,
                      surfaceAnchor?.surfaceHeightM ?? 0.72,
                      surfaceAnchor?.position[2] ?? -0.5,
                    ] as [number, number, number],
                    initialState:
                      p.state === 'on' || p.state === 'off' || p.state === 'open' || p.state === 'closed'
                        ? p.state
                        : 'idle',
                  };
                }),
                actions: state.shot.actions ?? [],
                dialogue: state.shot.lines.map((ln, idx) => ({
                  speaker: ln.speaker,
                  startSec: idx * 1.6,
                  endSec: (idx + 1) * 1.6,
                  emotion: ln.emotion,
                })),
              },
              shotTimeSec,
            )
          : null;

      // 3. Collect active glowing prop lights before sticker extraction (used for both 3D room PointLights & character rim light)
      const dynamicPropLightEnabled = Boolean(activePack?.engine.dynamicPropLight);
      const timeSec = state.timeMs / 1000;
      const glowLights: ThreePropGlowLight[] = [];
      const WARM_GLOW_PROPS = new Set([
        'lightbulb',
        'lantern',
        'sun',
        'house-model',
        'amber-spark',
        'gold-bar',
        'coin-stack',
      ]);
      for (const prop of state.shot.props) {
        const liveState = interactionSnapshot?.props[prop.propId]?.state ?? prop.state;
        const lightInfo = computeDynamicPropLightIntensity({
          state: liveState,
          explicitGlow: prop.glow,
          dynamicPropLightEnabled,
          timeSec,
        });
        if (!lightInfo.emitting) continue;
        const defaultGlowHex = WARM_GLOW_PROPS.has(prop.propId) ? '#FDE047' : '#38BDF8';
        glowLights.push({
          xNorm: Math.max(0.05, Math.min(0.95, prop.x / stageW)),
          yNorm: Math.max(0.05, Math.min(0.95, prop.y / stageH)),
          colorHex: prop.glowColor ?? prop.color ?? defaultGlowHex,
          intensity: lightInfo.lightIntensity,
          bloomBoost: lightInfo.bloomBoost,
        });
        if (glowLights.length >= 2) break;
      }

      // 4. Solve grounded telephoto 3D camera framing BEFORE sticker extraction so we know exact on-screen character height
      const packFovDeg = activePack?.engine.cameraDefaults.fovDeg;
      const primaryActor =
        resolvedActors.find((a) => a.chState.isSpeaking) ?? resolvedActors[0];
      const groundedFraming =
        primaryActor && !state.customBackground
          ? computeGroundedCameraFraming({
              anchorWorldPos: primaryActor.safe.worldPosition,
              characterHeightM:
                primaryActor.safe.anchorType === 'sit'
                  ? primaryActor.charHeightM * 0.84
                  : primaryActor.charHeightM,
              stageWidth: stageW,
              stageHeight: stageH,
              screenHeightRatio: activePack?.character.screenHeightRatio,
              safeZoneBottomPct: activePack?.captions.safeZoneBottomPct,
              cameraPreset: state.shot.cameraPreset,
              shotSize,
              cameraAngle,
              isIndoor,
              packFovDeg,
            })
          : undefined;

      // 5. Extract cached transparent 2D sticker character rigs into depth-tested crisp 3D billboard specs
      const stickerBillboards: ThreeStickerBillboardSpec[] = [];
      const extractApi = (this.app.renderer as unknown as {
        extract?: { canvas?: (opts: unknown) => HTMLCanvasElement };
      })?.extract;
      if (extractApi && typeof extractApi.canvas === 'function' && !this.isGlContextLost()) {
        const projectedHeightPx = groundedFraming
          ? groundedFraming.screenHeightRatioActual * stageH
          : shotSize === 'close-up'
            ? stageH * 0.6
            : shotSize === 'medium'
              ? stageH * 0.48
              : stageH * 0.36;
        const extractSize = computeDynamicStickerExtractSize(projectedHeightPx);

        for (const { chState, safe, charHeightM } of resolvedActors) {
          const pl = chState.placement;
          const actorInt = interactionSnapshot?.actors[chState.character.id];
          const isSeated = safe.anchorType === 'sit' || actorInt?.isSitting === true || safe.resolvedPose === 'sit';
          const interactionRes = resolveCharacterInteractionState({
            placement: pl,
            basePose: safe.resolvedPose,
            baseEmotion: chState.emotion,
            shotLocalTimeMs: state.shotLocalTimeMs,
            shotDurationMs: state.timelineShot.durationMs,
            charX: safe.stageX,
            charY: safe.stageY,
            facing: safe.facing,
          });
          try {
            const baseStickerFlag =
              (activePack ? activePack.character.stickerOutlinePx > 0 : false) ||
              (chState.character.stickerOutline ?? chState.character.rigStyle === 'stick-sticker');
            // Proportional outline thickness in RenderTexture pixels (~1.1% of rendered actor height)
            const proportionalOutlinePx = baseStickerFlag
              ? computeProportionalStickerOutlinePx(extractSize.height * 0.86)
              : 0;

            const lightingTint = computeCharacterLightingTint({
              keyColorHex: resolvedLightingCfg.keyColorHex,
              lightingPresetId: resolvedLightingCfg.id,
              actorScreenXNorm: safe.stageX / Math.max(1, stageW),
              actorScreenYNorm: safe.stageY / Math.max(1, stageH),
              glowLights,
            });

            const entry = this.getOrCreateStickerRigEntry(
              chState.character,
              proportionalOutlinePx,
              extractSize,
            );

            const effectivePose = isSeated ? 'sit' : interactionRes.pose;
            const poseHash = computeStickerPoseDirtyHash({
              characterId: chState.character.id,
              pose: effectivePose,
              prevPose: interactionRes.prevPose ?? chState.prevPose,
              poseBlend: interactionRes.poseBlend ?? chState.poseBlend,
              emotion: interactionRes.emotion,
              mouthShape: chState.mouthShape,
              isSpeaking: chState.isSpeaking,
              isListening: chState.isListening,
              listenerLookBias: chState.listenerLookBias,
              facing: safe.facing,
              isSeated,
              timeMs: state.timeMs,
              gazeYawRad: actorInt?.gazeYawRad,
              gazePitchRad: actorInt?.gazePitchRad,
              ikHand: actorInt?.ikArm?.hand,
              ikShoulderRot: actorInt?.ikArm?.shoulderRot,
              ikForearmRot: actorInt?.ikArm?.forearmRot,
              outlinePx: proportionalOutlinePx,
              bodyTintHex: lightingTint.bodyTintHex,
              rimColorHex: lightingTint.rimColorHex,
              rimIntensity: lightingTint.rimIntensity,
              rimDirX: lightingTint.rimDirX,
              extractW: extractSize.width,
              extractH: extractSize.height,
            });

            const isDirty = poseHash !== entry.lastPoseHash;
            if (isDirty) {
              if (entry.rig.stickerFilter) {
                updateStickerOutlineFilter(entry.rig.stickerFilter, {
                  thicknessPx: proportionalOutlinePx,
                  bodyTintHex: lightingTint.bodyTintHex,
                  rimColorHex: lightingTint.rimColorHex,
                  rimIntensity: lightingTint.rimIntensity,
                  rimDirX: lightingTint.rimDirX,
                  rimDirY: lightingTint.rimDirY,
                });
              } else if (lightingTint.bodyTintHex !== 0xffffff) {
                entry.rig.bodyPivot.tint = lightingTint.bodyTintHex;
              }

              updateCharacterView(entry.rig, {
                pose: effectivePose,
                prevPose: interactionRes.prevPose ?? chState.prevPose,
                poseBlend: interactionRes.poseBlend ?? chState.poseBlend,
                emotion: interactionRes.emotion,
                mouthShape: chState.mouthShape,
                timeMs: state.timeMs,
                isSpeaking: chState.isSpeaking,
                isListening: chState.isListening,
                listenerLookBias: chState.listenerLookBias,
                facing: safe.facing,
                snappyTransitions: activePack?.character.snappyTransitions,
                gazeYawRad: actorInt?.gazeYawRad,
                gazePitchRad: actorInt?.gazePitchRad,
                ikRightArm:
                  actorInt?.ikArm && actorInt.ikArm.hand === 'right'
                    ? {
                        shoulderRot: actorInt.ikArm.shoulderRot,
                        forearmRot: actorInt.ikArm.forearmRot,
                        blend: 0.9,
                      }
                    : undefined,
                ikLeftArm:
                  actorInt?.ikArm && actorInt.ikArm.hand === 'left'
                    ? {
                        shoulderRot: actorInt.ikArm.shoulderRot,
                        forearmRot: actorInt.ikArm.forearmRot,
                        blend: 0.9,
                      }
                    : undefined,
                isSeated,
              });

              entry.rig.root.position.set(extractSize.width * 0.5, extractSize.feetY);
              entry.rig.root.scale.set(
                entry.rig.root.scale.x * extractSize.rigScale,
                entry.rig.root.scale.y * extractSize.rigScale,
              );

              let extracted: HTMLCanvasElement;
              if (entry.renderTexture) {
                this.app.renderer.render({
                  container: entry.holder,
                  target: entry.renderTexture,
                  clear: true,
                  clearColor: 'rgba(0,0,0,0)',
                });
                extracted = extractApi.canvas({
                  target: entry.renderTexture,
                  frame: new Rectangle(0, 0, extractSize.width, extractSize.height),
                  clearColor: 'rgba(0,0,0,0)',
                });
              } else {
                extracted = extractApi.canvas({
                  target: entry.holder,
                  frame: new Rectangle(0, 0, extractSize.width, extractSize.height),
                  clearColor: 'rgba(0,0,0,0)',
                });
              }

              // Blit into reused per-character scratchCanvas so CanvasTexture keeps stable identity
              if (entry.scratchCtx) {
                entry.scratchCtx.clearRect(0, 0, extractSize.width, extractSize.height);
                entry.scratchCtx.drawImage(extracted, 0, 0, extractSize.width, extractSize.height);
              }
              entry.lastPoseHash = poseHash;
              this.stickerExtractRuns += 1;
            } else {
              this.stickerDirtySkips += 1;
            }

            const effectiveBillboardH = isSeated ? charHeightM * 0.84 : charHeightM;
            stickerBillboards.push({
              id: chState.character.id,
              worldPosition: [safe.worldPosition[0], 0, safe.worldPosition[2]],
              widthM: Number((effectiveBillboardH * (BASE_BILLBOARD_EXTRACT_W / BASE_BILLBOARD_EXTRACT_H)).toFixed(3)),
              heightM: Number(effectiveBillboardH.toFixed(3)),
              feetOffsetY: 0,
              canvas: entry.scratchCanvas,
              textureDirty: isDirty,
              isSeated,
              seatHeightM: safe.seatHeightM,
              feetElevationM: safe.feetY,
            });
          } catch {
            // Fall back cleanly to 2D composite if offscreen extraction fails on software WebGL
          }
        }
      }

      const stageOut = this.threeStage.renderStage({
        backgroundId: resolvedSceneId,
        customBackground: state.customBackground,
        timeOfDay,
        cameraAngle,
        shotSize,
        cameraPreset: state.shot.cameraPreset,
        cameraMove: effectiveCameraMove,
        shotProgress: state.shotProgress,
        shotLocalTimeMs: state.shotLocalTimeMs,
        shotDurationMs: state.timelineShot.durationMs,
        timeMs: state.timeMs,
        seed: options.seed,
        shotId: state.shot.id,
        focusXNorm,
        includeForegroundDesk,
        enableDust: Boolean(state.shot.fx?.dust),
        lightingPreset: activePack?.engine.lightingPreset,
        shotLightingPreset: state.shot.lightingPreset,
        dynamicPropLight: dynamicPropLightEnabled,
        glowLights,
        stickerBillboards: stickerBillboards.length > 0 ? stickerBillboards : undefined,
        groundedFraming: stickerBillboards.length > 0 ? groundedFraming : undefined,
        logicalStageWidth: stageW,
        logicalStageHeight: stageH,
        packFovDeg,
        avgShotDurationSec: activePack?.skill.avgShotDurationSec,
        snappyCamera: activePack?.character.snappyTransitions,
        dioramaDofEnabled: activePack?.id === 'sticker-diorama-25d' || activePack?.engine.stageMode === 'three-25d',
      });

      if (stageOut) {
        if (!this.threeBgTex) {
          this.threeBgTex = Texture.from(stageOut.bgCanvas);
        } else {
          this.threeBgTex.source.update();
        }
        threeBackdropTexture = this.threeBgTex;

        if (stageOut.fgCanvas) {
          if (!this.threeFgTex) {
            this.threeFgTex = Texture.from(stageOut.fgCanvas);
          } else {
            this.threeFgTex.source.update();
          }
          threeForegroundTexture = this.threeFgTex;
        } else {
          threeForegroundTexture = null;
        }

        if (stickerBillboards.length > 0 && Object.keys(stageOut.projectedActors).length > 0) {
          projectedActors = stageOut.projectedActors;
          actorsRenderedInThree3D = true;
        }
      }
    }

    const result = composeSceneOnStage(this.logicalStage, state, {
      ...options,
      activePack,
      skipExplainer: options.skipExplainer || (activePack ? !activePack.engine.allowExplainerBoard : false),
      sceneQuality: effectiveSceneQuality,
      renderer: options.renderer ?? this.app.renderer,
      stageWidth: options.stageWidth ?? stageW,
      stageHeight: options.stageHeight ?? stageH,
      viewportWidth: options.viewportWidth ?? this.dims.width,
      viewportHeight: options.viewportHeight ?? this.dims.height,
      styleCache: options.styleCache ?? this.styleCache,
      threeBackdropTexture,
      threeForegroundTexture,
      projectedActors,
      actorsRenderedInThree3D,
    });

    if (this.isGlContextLost()) {
      return result;
    }
    try {
      this.app.render();
    } catch (err) {
      if (this.isGlContextLost()) {
        return result;
      }
      throw err;
    }
    return result;
  }

  private isGlContextLost(): boolean {
    if (this.contextLost) return true;
    const gl = (this.app?.renderer as { gl?: WebGLRenderingContext | WebGL2RenderingContext | null } | undefined)?.gl;
    if (!gl) return true;
    if (typeof gl.isContextLost === 'function' && gl.isContextLost()) {
      this.contextLost = true;
      return true;
    }
    return false;
  }

  /** Kết xuất chính xác theo chỉ số khung hình nguyên (frameIndex = 0..totalFrames-1) */
  renderFrame(
    frameIndex: number,
    timeline: Timeline,
    script: Script,
    characters: readonly Character[],
    options: ComposeSceneOptions,
  ): ComposeResult | null {
    const timeMs = frameToMs(frameIndex, timeline.fps);
    return this.renderAtTime(timeMs, timeline, script, characters, {
      ...options,
      frameIndex,
    });
  }

  /** Trích xuất chính xác bộ đệm raw RGBA (width × height × 4 byte) để pipe vào FFmpeg hoặc kiểm thử hash */
  extractRgba(): Uint8Array {
    if (!this.app || !this.readbackCanvas || !this.readbackCtx) {
      throw new Error('Bộ kết xuất chưa được khởi tạo.');
    }
    this.readbackCtx.clearRect(0, 0, this.dims.width, this.dims.height);
    this.readbackCtx.drawImage(this.app.canvas, 0, 0, this.dims.width, this.dims.height);
    const imgData = this.readbackCtx.getImageData(0, 0, this.dims.width, this.dims.height);
    return new Uint8Array(imgData.data.buffer);
  }

  /** Tính mã băm FNV-1a 32-bit của khung hình hiện tại để kiểm chứng tính tất định (Golden-frame) */
  computeFrameChecksum(): string {
    const bytes = this.extractRgba();
    return computeRgbaChecksum(bytes);
  }

  destroy(): void {
    for (const entry of this.cachedStickerRigs.values()) {
      this.disposeStickerRigEntry(entry);
    }
    this.cachedStickerRigs.clear();
    if (this.logicalStage) {
      this.styleCache.detachFiltersFromTree(this.logicalStage);
    }
    this.styleCache.dispose();
    if (this.threeBgTex) {
      this.threeBgTex.destroy(true);
      this.threeBgTex = null;
    }
    if (this.threeFgTex) {
      this.threeFgTex.destroy(true);
      this.threeFgTex = null;
    }
    if (this.threeStage) {
      this.threeStage.destroy();
      this.threeStage = null;
    }
    this.threeStageInitAttempted = false;
    if (this.app) {
      const canvas = this.app.canvas;
      if (canvas && this.onContextLost) {
        canvas.removeEventListener('webglcontextlost', this.onContextLost, false);
      }
      if (canvas && this.onContextRestored) {
        canvas.removeEventListener('webglcontextrestored', this.onContextRestored, false);
      }
      this.onContextLost = null;
      this.onContextRestored = null;
      const gl = (this.app.renderer as { gl?: WebGLRenderingContext | WebGL2RenderingContext | null } | undefined)?.gl;
      try {
        this.app.destroy(true, { children: true });
      } catch {
        // Tránh lỗi dọn dẹp nếu WebGL context đã bị thu hồi trước đó
      }
      try {
        if (gl && typeof gl.isContextLost === 'function' && !gl.isContextLost()) {
          gl.getExtension('WEBGL_lose_context')?.loseContext();
        }
      } catch {
        // Bỏ qua nếu trình duyệt đã giải phóng context
      }
      this.app = null;
    }
    this.contextLost = false;
    this.logicalStage = null;
    this.readbackCanvas = null;
    this.readbackCtx = null;
  }
}

/** Hàm thuần tính mã băm FNV-1a 32-bit trên mảng RGBA (dùng chung cho Golden Frames & kiểm thử) */
export function computeRgbaChecksum(bytes: Uint8Array): string {
  let hash = 2166136261 >>> 0;
  for (let i = 0; i < bytes.length; i += 4) {
    hash ^= bytes[i] ?? 0;
    hash = Math.imul(hash, 16777619);
    hash ^= bytes[i + 1] ?? 0;
    hash = Math.imul(hash, 16777619);
    hash ^= bytes[i + 2] ?? 0;
    hash = Math.imul(hash, 16777619);
  }
  return (hash >>> 0).toString(16).padStart(8, '0');
}
