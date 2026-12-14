import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { hashStringToSeed } from '../shared/prng';
import type { CameraAngle, CameraMove, CustomBackground, ShotSize, TimeOfDay } from '../shared/schemas';
import { buildThreeScene, type BuiltThreeScene } from './threeScenes';
import { disposeAllCachedThreeTextures } from './threeTextures';

export interface ThreePropGlowLight {
  /** Tọa độ ngang chuẩn hóa 0..1 trên khung hình 1080px */
  xNorm: number;
  /** Tọa độ dọc chuẩn hóa 0..1 trên khung hình 1920px */
  yNorm: number;
  /** Màu phát sáng dạng hex (#38BDF8...) */
  colorHex: string;
  /** Cường độ tương đối 0.5..2 */
  intensity?: number;
}

export interface ThreeStageRenderParams {
  backgroundId: string;
  customBackground?: CustomBackground;
  timeOfDay: TimeOfDay;
  cameraAngle: CameraAngle;
  shotSize: ShotSize;
  cameraMove: CameraMove;
  shotProgress: number;
  shotLocalTimeMs: number;
  timeMs: number;
  seed: number;
  shotId: string;
  /** Vị trí ngang nhân vật đang nói chuẩn hóa 0..1 để lia nhẹ camera hướng về nhân vật */
  focusXNorm: number;
  /** Bật lớp bàn tiền cảnh 3D (vd: bàn gỗ xưởng phát minh ở góc trung/cận cảnh) */
  includeForegroundDesk: boolean;
  /** Nguồn sáng điểm động từ các đạo cụ phát sáng (bình Leyden, tia lửa điện, pin Volta...) */
  glowLights?: readonly ThreePropGlowLight[];
}

export interface ThreeStageRenderOutput {
  bgCanvas: HTMLCanvasElement;
  fgCanvas: HTMLCanvasElement | null;
  hasForegroundDesk: boolean;
}

interface CachedSceneEntry {
  key: string;
  built: BuiltThreeScene;
  lastUsedOrder: number;
}

// Khởi tạo sẵn vector & màu dùng chung cấp module để tránh tạo rác bộ nhớ trong mỗi khung hình
const _camPos = new THREE.Vector3();
const _camTarget = new THREE.Vector3();
const _tmpColor = new THREE.Color();

function parseHexColorInt(hex: string, fallback = 0x38bdf8): number {
  const clean = hex.replace('#', '');
  const parsed = Number.parseInt(clean, 16);
  return Number.isNaN(parsed) ? fallback : parsed;
}

let cachedSoftwareWebGl: boolean | null = null;
let activeThreeStageRenderers = 0;

/** Dò xem trình duyệt có đang dùng phần mềm dựng WebGL (SwiftShader/llvmpipe) để tiết chế chi phí */
function detectSoftwareWebGl(): boolean {
  if (cachedSoftwareWebGl !== null) return cachedSoftwareWebGl;
  if (typeof document === 'undefined') return false;
  try {
    const probe = document.createElement('canvas');
    probe.width = 1;
    probe.height = 1;
    const gl =
      (probe.getContext('webgl2') as WebGL2RenderingContext | null) ??
      (probe.getContext('webgl') as WebGLRenderingContext | null);
    if (!gl) {
      cachedSoftwareWebGl = false;
      return false;
    }
    const debugInfo = gl.getExtension('WEBGL_debug_renderer_info');
    const rendererStr = String(
      debugInfo ? gl.getParameter(debugInfo.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER),
    );
    const isSw = /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(rendererStr);
    const lose = gl.getExtension('WEBGL_lose_context');
    lose?.loseContext();
    cachedSoftwareWebGl = isSw;
    return isSw;
  } catch {
    cachedSoftwareWebGl = false;
    return false;
  }
}

function buildSceneCacheKey(params: ThreeStageRenderParams): string {
  const customKey = params.customBackground
    ? `${params.customBackground.id ?? ''}:${params.customBackground.subtitle ?? ''}:${params.customBackground.style}:${params.customBackground.skyTop}:${params.customBackground.wall}:${params.customBackground.floor}:${params.customBackground.accent}`
    : 'none';
  return `${params.backgroundId}|${params.timeOfDay}|${params.includeForegroundDesk ? 'fg1' : 'fg0'}|${customKey}|${params.seed}`;
}

/**
 * Bộ kết xuất bối cảnh 3D thời gian thực hoàn toàn tất định bằng Three.js (r170+).
 * - Tự dựng phòng/phố/cung điện 3D thực thụ có phối cảnh góc máy (eye-level, low-angle, high-angle, top-down).
 * - Tách 2 lớp rõ ràng: bgCanvas (bối cảnh sau nhân vật) và fgCanvas trong suốt (bàn làm việc tiền cảnh che chân nhân vật).
 * - Tương thích 100% với bộ xuất video FFmpeg 30fps và hệ kiểm thử không có DOM.
 */
export class ThreeStageRenderer {
  private renderer: THREE.WebGLRenderer | null = null;
  private bgScene: THREE.Scene | null = null;
  private fgScene: THREE.Scene | null = null;
  private camera: THREE.PerspectiveCamera | null = null;
  private envRT: THREE.WebGLRenderTarget | null = null;

  private bgOutCanvas: HTMLCanvasElement | null = null;
  private bgOutCtx: CanvasRenderingContext2D | null = null;
  private fgOutCanvas: HTMLCanvasElement | null = null;
  private fgOutCtx: CanvasRenderingContext2D | null = null;

  private bgGlowLights: THREE.PointLight[] = [];
  private fgGlowLights: THREE.PointLight[] = [];

  private readonly sceneCache = new Map<string, CachedSceneEntry>();
  private readonly maxCachedScenes = 4;
  private useCounter = 0;
  private activeBgGroup: THREE.Group | null = null;
  private activeFgGroup: THREE.Group | null = null;

  private width = 540;
  private height = 960;
  private isSoftwareGl = false;
  private maxAnisotropy = 4;
  private ready = false;

  init(width: number, height: number): boolean {
    if (typeof document === 'undefined') return false;
    // Giới hạn kích thước kết xuất 3D nội bộ tối đa 540×960 để giữ VRAM nhẹ (an toàn cho GPU 4GB khi xuất 1080×1920)
    const targetW = Math.max(270, Math.min(540, Math.round(width)));
    const targetH = Math.max(480, Math.min(960, Math.round(height)));
    if (this.ready && this.width === targetW && this.height === targetH) return true;
    if (this.ready) {
      this.destroy();
    }

    this.width = targetW;
    this.height = targetH;
    this.isSoftwareGl = detectSoftwareWebGl();

    try {
      const renderer = new THREE.WebGLRenderer({
        antialias: !this.isSoftwareGl,
        alpha: true,
        preserveDrawingBuffer: true,
        powerPreference: 'high-performance',
      });
      renderer.setPixelRatio(1);
      renderer.setSize(this.width, this.height, false);
      renderer.outputColorSpace = THREE.SRGBColorSpace;
      renderer.toneMapping = THREE.ACESFilmicToneMapping;
      renderer.toneMappingExposure = 1.06;
      renderer.shadowMap.enabled = !this.isSoftwareGl;
      renderer.shadowMap.type = THREE.PCFSoftShadowMap;
      renderer.domElement.addEventListener(
        'webglcontextlost',
        (evt) => {
          evt.preventDefault();
          this.ready = false;
        },
        false,
      );

      this.maxAnisotropy = this.isSoftwareGl
        ? 1
        : Math.min(8, renderer.capabilities.getMaxAnisotropy());

      // Môi trường phản xạ IBL tiết chế để kim loại & kính có ánh phản chiếu sâu nhưng không làm bệt màu tường
      const pmrem = new THREE.PMREMGenerator(renderer);
      const roomEnv = new RoomEnvironment();
      this.envRT = pmrem.fromScene(roomEnv, 0.04);
      pmrem.dispose();
      roomEnv.dispose();

      const bgScene = new THREE.Scene();
      bgScene.environment = this.envRT.texture;
      bgScene.environmentIntensity = 0.24;

      const fgScene = new THREE.Scene();
      fgScene.environment = this.envRT.texture;
      fgScene.environmentIntensity = 0.34;

      // 2 đèn điểm động cho đạo cụ phát sáng (bình Leyden xanh, tia lửa vàng, pin Volta...)
      this.bgGlowLights = [
        new THREE.PointLight(0x38bdf8, 0, 9.5, 1.5),
        new THREE.PointLight(0xfacc15, 0, 9.5, 1.5),
      ];
      this.fgGlowLights = [
        new THREE.PointLight(0x38bdf8, 0, 7.5, 1.5),
        new THREE.PointLight(0xfacc15, 0, 7.5, 1.5),
      ];
      for (const l of this.bgGlowLights) bgScene.add(l);
      for (const l of this.fgGlowLights) fgScene.add(l);

      const camera = new THREE.PerspectiveCamera(52, this.width / this.height, 0.1, 140);

      const bgOutCanvas = document.createElement('canvas');
      bgOutCanvas.width = this.width;
      bgOutCanvas.height = this.height;
      const bgOutCtx = bgOutCanvas.getContext('2d');

      const fgOutCanvas = document.createElement('canvas');
      fgOutCanvas.width = this.width;
      fgOutCanvas.height = this.height;
      const fgOutCtx = fgOutCanvas.getContext('2d');

      if (!bgOutCtx || !fgOutCtx) {
        renderer.dispose();
        return false;
      }

      this.renderer = renderer;
      this.bgScene = bgScene;
      this.fgScene = fgScene;
      this.camera = camera;
      this.bgOutCanvas = bgOutCanvas;
      this.bgOutCtx = bgOutCtx;
      this.fgOutCanvas = fgOutCanvas;
      this.fgOutCtx = fgOutCtx;
      this.ready = true;
      activeThreeStageRenderers += 1;
      return true;
    } catch {
      this.destroy();
      return false;
    }
  }

  isReady(): boolean {
    return this.ready;
  }

  getBgCanvas(): HTMLCanvasElement | null {
    return this.bgOutCanvas;
  }

  getFgCanvas(): HTMLCanvasElement | null {
    return this.fgOutCanvas;
  }

  private getOrBuildScene(params: ThreeStageRenderParams): BuiltThreeScene {
    const key = buildSceneCacheKey(params);
    const existing = this.sceneCache.get(key);
    if (existing) {
      this.useCounter += 1;
      existing.lastUsedOrder = this.useCounter;
      return existing.built;
    }

    // Dọn bớt bối cảnh cũ nhất nếu vượt quá ngưỡng bộ nhớ LRU
    if (this.sceneCache.size >= this.maxCachedScenes) {
      let oldestKey: string | null = null;
      let oldestOrder = Number.POSITIVE_INFINITY;
      for (const [k, entry] of this.sceneCache.entries()) {
        if (entry.lastUsedOrder < oldestOrder) {
          oldestOrder = entry.lastUsedOrder;
          oldestKey = k;
        }
      }
      if (oldestKey) {
        const evicted = this.sceneCache.get(oldestKey);
        if (evicted) {
          if (this.activeBgGroup === evicted.built.bgGroup && this.bgScene) {
            this.bgScene.remove(this.activeBgGroup);
            this.activeBgGroup = null;
          }
          if (this.activeFgGroup === evicted.built.fgGroup && this.fgScene) {
            this.fgScene.remove(this.activeFgGroup);
            this.activeFgGroup = null;
          }
          evicted.built.dispose();
        }
        this.sceneCache.delete(oldestKey);
      }
    }

    const built = buildThreeScene({
      backgroundId: params.backgroundId,
      customBackground: params.customBackground,
      timeOfDay: params.timeOfDay,
      seed: params.seed,
      includeForegroundDesk: params.includeForegroundDesk,
      maxAnisotropy: this.maxAnisotropy,
      enableShadows: !this.isSoftwareGl,
    });
    this.useCounter += 1;
    this.sceneCache.set(key, { key, built, lastUsedOrder: this.useCounter });
    return built;
  }

  private updateCamera(params: ThreeStageRenderParams, built: BuiltThreeScene): void {
    const camera = this.camera;
    if (!camera) return;

    const p = Math.max(0, Math.min(1, params.shotProgress));
    const tSec = params.shotLocalTimeMs / 1000;

    // 1. Tham số cơ bản theo cỡ cảnh (shotSize)
    let baseZ = 5.1;
    let baseY = 2.05;
    let targetY = 1.48;
    let targetZ = -1.6;
    let baseFov = 52;

    if (params.shotSize === 'establishing') {
      baseZ = built.isIndoor ? 5.65 : 6.8;
      baseY = built.isIndoor ? 2.25 : 2.6;
      targetY = 1.55;
      baseFov = 56;
    } else if (params.shotSize === 'wide') {
      baseZ = built.isIndoor ? 5.15 : 5.75;
      baseY = 2.05;
      targetY = 1.48;
      baseFov = 52;
    } else if (params.shotSize === 'medium') {
      baseZ = built.isIndoor ? 4.45 : 4.85;
      baseY = 1.94;
      targetY = 1.44;
      baseFov = 48;
    } else if (params.shotSize === 'close-up') {
      baseZ = built.isIndoor ? 3.85 : 4.15;
      baseY = 1.88;
      targetY = 1.5;
      baseFov = 43;
    }

    // 2. Biến thiên chiều cao & góc nhìn thật theo góc máy 3D (cameraAngle)
    if (params.cameraAngle === 'low-angle') {
      baseY = Math.max(0.82, baseY - 0.92);
      targetY += 0.62;
      baseFov += 3;
    } else if (params.cameraAngle === 'high-angle') {
      baseY += 1.42;
      targetY -= 0.45;
    } else if (params.cameraAngle === 'top-down') {
      baseY += 2.85;
      baseZ = Math.max(2.6, baseZ - 1.25);
      targetY = 0.25;
      targetZ = 0.15;
    }

    // 3. Góc nhìn xiên 3/4 đặc trưng của từng phòng (vd cung điện) + hướng nhẹ về nhân vật đang nói
    const focusDelta = (params.focusXNorm - 0.5) * 0.42;
    let yawRad = built.defaultYawOffsetRad + focusDelta * 0.1;
    let dollyDelta = 0;
    let panX = focusDelta * 0.3;
    let panY = 0;
    let rollZ = 0;

    // 4. Chuyển động máy quay 3D thật (cameraMove) — mượt, liên tục, không giật khung hình
    const smoothP = p < 0.5 ? 2 * p * p : 1 - Math.pow(-2 * p + 2, 2) / 2;
    switch (params.cameraMove) {
      case 'zoom-in':
        dollyDelta = -0.58 * smoothP;
        break;
      case 'zoom-out':
        dollyDelta = -0.52 * (1 - smoothP);
        break;
      case 'push-in':
        dollyDelta = -0.68 * smoothP;
        panY = 0.05 * smoothP;
        break;
      case 'pull-out':
        dollyDelta = 0.58 * smoothP;
        panY = 0.03 * smoothP;
        break;
      case 'pan-left':
        panX += 0.34 - 0.68 * smoothP;
        yawRad += 0.042 - 0.084 * smoothP;
        break;
      case 'pan-right':
        panX += -0.34 + 0.68 * smoothP;
        yawRad += -0.042 + 0.084 * smoothP;
        break;
      case 'whip-pan': {
        const settle = 1 - Math.pow(1 - Math.min(1, p * 2.2), 3);
        panX += (1 - settle) * 0.42;
        yawRad += (1 - settle) * 0.05;
        break;
      }
      case 'follow':
        panX += focusDelta * 0.24;
        dollyDelta = -0.22 * smoothP;
        break;
      case 'drift':
        panX += Math.sin(tSec * 0.65) * 0.15;
        panY += Math.cos(tSec * 0.52) * 0.045;
        yawRad += Math.sin(tSec * 0.48) * 0.022;
        break;
      case 'shake': {
        // Rung chấn điện ảnh liên tục và tắt dần nhanh trong ~0.6s (không nhảy bước ngẫu nhiên từng khung)
        const phase = (hashStringToSeed(`3dshake:${params.seed}:${params.shotId}`) % 628) / 100;
        const decay = Math.exp(-tSec * 4.2);
        panX += (Math.sin(tSec * 26 + phase) * 0.024 + Math.sin(tSec * 41 + phase * 1.6) * 0.01) * decay;
        panY += Math.cos(tSec * 22 + phase * 1.2) * 0.016 * decay;
        rollZ = Math.sin(tSec * 18 + phase) * 0.0045 * decay;
        break;
      }
      case 'static':
      default:
        // Hơi thở cực nhẹ của máy quay để không gian 3D có cảm giác sống động nhưng vẫn giữ ổn định khung
        panX += Math.sin(tSec * 0.42) * 0.022;
        break;
    }

    const radius = Math.max(2.3, baseZ + dollyDelta);
    const sinY = Math.sin(yawRad);
    const cosY = Math.cos(yawRad);

    _camPos.set(sinY * radius + panX, baseY + panY, cosY * radius);
    _camTarget.set(panX * 0.55 - sinY * 0.45, targetY, targetZ);

    camera.fov = baseFov;
    camera.aspect = this.width / this.height;
    camera.position.copy(_camPos);
    camera.lookAt(_camTarget);
    if (rollZ !== 0) {
      camera.rotateZ(rollZ);
    }
    camera.updateProjectionMatrix();
  }

  private updateGlowLights(glowLights: readonly ThreePropGlowLight[] | undefined, timeSec: number): void {
    for (let i = 0; i < this.bgGlowLights.length; i += 1) {
      const bgLt = this.bgGlowLights[i]!;
      const fgLt = this.fgGlowLights[i]!;
      const spec = glowLights?.[i];
      if (!spec) {
        bgLt.intensity = 0;
        fgLt.intensity = 0;
        continue;
      }
      const pulse = 0.88 + 0.16 * Math.sin(timeSec * 5.2 + i * 2.1);
      const baseInt = (spec.intensity ?? 1.15) * 6.8 * pulse;
      const wx = (spec.xNorm - 0.5) * 3.0;
      const wy = Math.max(0.45, Math.min(2.6, (1 - spec.yNorm) * 3.1));
      const wz = 0.55;
      const colInt = parseHexColorInt(spec.colorHex, 0x38bdf8);

      bgLt.color.setHex(colInt);
      bgLt.position.set(wx, wy, wz);
      bgLt.intensity = baseInt;

      fgLt.color.setHex(colInt);
      fgLt.position.set(wx, wy + 0.18, 1.55);
      fgLt.intensity = baseInt * 0.85;
    }
  }

  renderStage(params: ThreeStageRenderParams): ThreeStageRenderOutput | null {
    if (!this.ready || !this.renderer || !this.bgScene || !this.fgScene || !this.camera || !this.bgOutCanvas || !this.bgOutCtx || !this.fgOutCanvas || !this.fgOutCtx) {
      return null;
    }

    const gl = this.renderer.getContext();
    if (!gl || gl.isContextLost()) {
      this.ready = false;
      return null;
    }

    try {
      const built = this.getOrBuildScene(params);

      // Gắn đúng nhóm bối cảnh và tiền cảnh vào 2 scene WebGL
      if (this.activeBgGroup !== built.bgGroup) {
        if (this.activeBgGroup) this.bgScene.remove(this.activeBgGroup);
        this.bgScene.add(built.bgGroup);
        this.activeBgGroup = built.bgGroup;
      }
      if (this.activeFgGroup !== built.fgGroup) {
        if (this.activeFgGroup) this.fgScene.remove(this.activeFgGroup);
        if (built.fgGroup.children.length > 0) {
          this.fgScene.add(built.fgGroup);
          this.activeFgGroup = built.fgGroup;
        } else {
          this.activeFgGroup = null;
        }
      }

      // Cập nhật nền bầu trời, sương mù chiều sâu, phơi sáng và cường độ phản xạ theo thời điểm trong ngày
      _tmpColor.setHex(built.backgroundHex);
      this.bgScene.background = _tmpColor;
      if (!this.bgScene.fog || !(this.bgScene.fog instanceof THREE.Fog)) {
        this.bgScene.fog = new THREE.Fog(built.fogHex, built.fogNear, built.fogFar);
      } else {
        this.bgScene.fog.color.setHex(built.fogHex);
        this.bgScene.fog.near = built.fogNear;
        this.bgScene.fog.far = built.fogFar;
      }
      const isSpaceBg = params.customBackground?.style === 'space';
      this.bgScene.environmentIntensity = isSpaceBg
        ? 0.08
        : params.timeOfDay === 'night'
          ? 0.18
          : params.timeOfDay === 'sunset'
            ? 0.28
            : 0.34;
      this.renderer.toneMappingExposure = isSpaceBg
        ? 1.0
        : params.timeOfDay === 'night'
          ? 0.96
          : params.timeOfDay === 'sunset'
            ? 1.03
            : 1.08;

      // Cập nhật animation tất định (kim đồng hồ, ánh nến, cánh đồng, mây...)
      const timeSec = params.timeMs / 1000;
      for (const anim of built.animables) {
        anim.update(timeSec);
      }

      // Cập nhật camera 3D và ánh sáng phát quang từ đạo cụ
      this.updateCamera(params, built);
      this.updateGlowLights(params.glowLights, timeSec);

      // Lượt 1: Dựng lớp bối cảnh 3D chính (đục hoàn toàn) và sao chép vào bgOutCanvas ổn định
      this.renderer.setClearColor(built.backgroundHex, 1);
      this.renderer.clear();
      this.renderer.render(this.bgScene, this.camera);
      this.bgOutCtx.clearRect(0, 0, this.width, this.height);
      this.bgOutCtx.drawImage(this.renderer.domElement, 0, 0, this.width, this.height);

      // Lượt 2 (tùy chọn): Dựng lớp tiền cảnh 3D trong suốt (bàn làm việc gỗ) để kẹp nhân vật 2D phía sau
      const hasFg = built.fgGroup.children.length > 0;
      if (hasFg) {
        this.renderer.setClearColor(0x000000, 0);
        this.renderer.clear();
        this.renderer.render(this.fgScene, this.camera);
        this.fgOutCtx.clearRect(0, 0, this.width, this.height);
        this.fgOutCtx.drawImage(this.renderer.domElement, 0, 0, this.width, this.height);
      }

      return {
        bgCanvas: this.bgOutCanvas,
        fgCanvas: hasFg ? this.fgOutCanvas : null,
        hasForegroundDesk: hasFg,
      };
    } catch {
      this.ready = false;
      return null;
    }
  }

  destroy(): void {
    for (const entry of this.sceneCache.values()) {
      entry.built.dispose();
    }
    this.sceneCache.clear();
    this.activeBgGroup = null;
    this.activeFgGroup = null;

    const wasReady = this.ready;
    this.ready = false;
    if (wasReady) {
      activeThreeStageRenderers = Math.max(0, activeThreeStageRenderers - 1);
    }

    if (this.envRT) {
      this.envRT.dispose();
      this.envRT = null;
    }
    // Chỉ giải phóng bộ nhớ đệm texture dùng chung khi không còn phiên bản ThreeStageRenderer nào hoạt động
    if (activeThreeStageRenderers === 0) {
      disposeAllCachedThreeTextures();
    }

    if (this.renderer) {
      const gl = this.renderer.getContext();
      this.renderer.dispose();
      try {
        if (gl && !gl.isContextLost()) {
          gl.getExtension('WEBGL_lose_context')?.loseContext();
        }
      } catch {
        // Bỏ qua nếu ngữ cảnh đã được giải phóng bởi trình duyệt
      }
      this.renderer = null;
    }
    this.bgScene = null;
    this.fgScene = null;
    this.camera = null;
    this.bgOutCanvas = null;
    this.bgOutCtx = null;
    this.fgOutCanvas = null;
    this.fgOutCtx = null;
    this.bgGlowLights = [];
    this.fgGlowLights = [];
  }
}
