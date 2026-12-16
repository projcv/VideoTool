import { Application, Container, Rectangle, Texture } from 'pixi.js';
import { buildCharacterView, updateCharacterView } from '../character/rig';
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
  type ThreePropGlowLight,
  type ThreeStickerBillboardSpec,
} from '../scene/threeStageRenderer';
import { CHARACTER_HEIGHT_SPECS } from '../scene/worldScale';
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

const BILLBOARD_EXTRACT_W = 520;
const BILLBOARD_EXTRACT_H = 576;
const BILLBOARD_FEET_Y = 560;

export interface RendererDimensions {
  width: number;
  height: number;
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
    if (stage3d.init(this.dims.width, this.dims.height)) {
      this.threeStage = stage3d;
      return true;
    }
    return false;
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

      // 3. Extract transparent 2D sticker character rigs into depth-tested 3D billboard specs
      const stickerBillboards: ThreeStickerBillboardSpec[] = [];
      const extractApi = (this.app.renderer as unknown as {
        extract?: { canvas?: (opts: unknown) => HTMLCanvasElement };
      })?.extract;
      if (extractApi && typeof extractApi.canvas === 'function' && !this.isGlContextLost()) {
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
            const rig = buildCharacterView(
              chState.character,
              activePack ? { stickerOutlinePx: activePack.character.stickerOutlinePx } : undefined,
            );
            updateCharacterView(rig, {
              pose: isSeated ? 'sit' : interactionRes.pose,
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
            const holder = new Container();
            rig.root.position.set(BILLBOARD_EXTRACT_W * 0.5, BILLBOARD_FEET_Y);
            holder.addChild(rig.root);
            const canvas = extractApi.canvas({
              target: holder,
              frame: new Rectangle(0, 0, BILLBOARD_EXTRACT_W, BILLBOARD_EXTRACT_H),
              clearColor: 'rgba(0,0,0,0)',
            });
            holder.destroy({ children: true });
            const effectiveBillboardH = isSeated ? charHeightM * 0.84 : charHeightM;
            stickerBillboards.push({
              id: chState.character.id,
              worldPosition: [safe.worldPosition[0], 0, safe.worldPosition[2]],
              widthM: Number((effectiveBillboardH * (BILLBOARD_EXTRACT_W / BILLBOARD_EXTRACT_H)).toFixed(3)),
              heightM: Number(effectiveBillboardH.toFixed(3)),
              feetOffsetY: 0,
              canvas,
            });
          } catch {
            // Fall back cleanly to 2D composite if offscreen extraction fails on software WebGL
          }
        }
      }

      // 4. Solve grounded 3D camera framing from primary actor's floor-locked world position
      const primaryActor =
        resolvedActors.find((a) => a.chState.isSpeaking) ?? resolvedActors[0];
      const groundedFraming =
        primaryActor && stickerBillboards.length > 0 && !state.customBackground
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
              isIndoor: sceneDef?.isIndoor ?? true,
            })
          : undefined;

      const dynamicPropLightEnabled = Boolean(activePack?.engine.dynamicPropLight);
      const timeSec = state.timeMs / 1000;
      const glowLights: ThreePropGlowLight[] = [];
      for (const prop of state.shot.props) {
        const liveState = interactionSnapshot?.props[prop.propId]?.state ?? prop.state;
        const lightInfo = computeDynamicPropLightIntensity({
          state: liveState,
          explicitGlow: prop.glow,
          dynamicPropLightEnabled,
          timeSec,
        });
        if (!lightInfo.emitting) continue;
        glowLights.push({
          xNorm: Math.max(0.05, Math.min(0.95, prop.x / stageW)),
          yNorm: Math.max(0.05, Math.min(0.95, prop.y / stageH)),
          colorHex: prop.glowColor ?? prop.color ?? '#38BDF8',
          intensity: lightInfo.lightIntensity,
          bloomBoost: lightInfo.bloomBoost,
        });
        if (glowLights.length >= 2) break;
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
        timeMs: state.timeMs,
        seed: options.seed,
        shotId: state.shot.id,
        focusXNorm,
        includeForegroundDesk,
        enableDust: Boolean(state.shot.fx?.dust),
        lightingPreset: activePack?.engine.lightingPreset,
        dynamicPropLight: dynamicPropLightEnabled,
        glowLights,
        stickerBillboards: stickerBillboards.length > 0 ? stickerBillboards : undefined,
        groundedFraming,
        logicalStageWidth: stageW,
        logicalStageHeight: stageH,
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
