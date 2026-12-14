import { Application, Container } from 'pixi.js';
import { composeSceneOnStage, STAGE_H, STAGE_W, type ComposeResult, type ComposeSceneOptions } from '../scene/composer';
import type { Character, Script, Timeline } from '../shared/schemas';
import { frameToMs, resolveStateAt } from '../shared/timeline';
import { StyleResourceCache } from '../styles/cache';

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
 * Bộ kết xuất khung hình tất định dùng PixiJS v8 (tắt hoàn toàn Pixi ticker).
 * Cùng frameIndex và dữ liệu đầu vào luôn cho ra đúng một ảnh RGBA byte-for-byte.
 */
export class DeterministicFrameRenderer {
  private app: Application | null = null;
  private logicalStage: Container | null = null;
  private readbackCanvas: HTMLCanvasElement | null = null;
  private readbackCtx: CanvasRenderingContext2D | null = null;
  private dims: RendererDimensions = { width: STAGE_W, height: STAGE_H };
  private readonly styleCache = new StyleResourceCache(32);

  async init(dims: RendererDimensions): Promise<HTMLCanvasElement> {
    this.dims = dims;
    // Chờ tải xong phông tiếng Việt trước khung hình đầu tiên
    if (typeof document !== 'undefined' && document.fonts?.ready) {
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

    const logicalStage = new Container();
    logicalStage.scale.set(dims.width / STAGE_W, dims.height / STAGE_H);
    app.stage.addChild(logicalStage);

    this.app = app;
    this.logicalStage = logicalStage;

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

  /** Kết xuất chính xác theo thời điểm tuyệt đối timeMs */
  renderAtTime(
    timeMs: number,
    timeline: Timeline,
    script: Script,
    characters: readonly Character[],
    options: ComposeSceneOptions,
  ): ComposeResult | null {
    if (!this.app || !this.logicalStage) return null;
    const state = resolveStateAt(timeline, script, characters, timeMs);
    if (!state) return null;

    const result = composeSceneOnStage(this.logicalStage, state, {
      ...options,
      viewportWidth: options.viewportWidth ?? this.dims.width,
      viewportHeight: options.viewportHeight ?? this.dims.height,
      styleCache: options.styleCache ?? this.styleCache,
    });
    this.app.render();
    return result;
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
    if (this.app) {
      this.app.destroy(true, { children: true });
      this.app = null;
    }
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
