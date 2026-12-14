import type { Container, Filter, Texture } from 'pixi.js';
import type { DisposableStyleResource, StyleResourceCacheLike } from './types';

/**
 * Bộ đệm tài nguyên GPU/Texture cho hệ Style Pack, sống ngoài vòng đời cây stage mỗi frame.
 * Thiết kế theo kỷ luật VRAM 4GB (GTX 1650): tái sử dụng Filter & Texture giữa các frame,
 * không tạo mới và không destroy filter khi stage dựng lại từng khung hình.
 */
export class StyleResourceCache implements StyleResourceCacheLike {
  private readonly filters = new Map<string, Filter>();
  private readonly textures = new Map<string, Texture>();
  private readonly custom = new Map<string, DisposableStyleResource>();
  private readonly maxEntries: number;
  private readonly maxTextures: number;

  constructor(maxEntries = 32, maxTextures = 16) {
    this.maxEntries = Math.max(8, maxEntries);
    this.maxTextures = Math.max(4, maxTextures);
  }

  get size(): number {
    return this.filters.size + this.textures.size + this.custom.size;
  }

  has(key: string): boolean {
    return this.filters.has(key) || this.textures.has(key) || this.custom.has(key);
  }

  getOrCreateFilter<T extends Filter>(key: string, factory: () => T): T {
    const existing = this.filters.get(key);
    if (existing) {
      return existing as T;
    }
    if (this.filters.size >= this.maxEntries) {
      const oldestKey = this.filters.keys().next().value;
      if (oldestKey !== undefined) {
        const old = this.filters.get(oldestKey);
        old?.destroy();
        this.filters.delete(oldestKey);
      }
    }
    const created = factory();
    this.filters.set(key, created);
    return created;
  }

  getOrCreateTexture(key: string, factory: () => Texture): Texture {
    const existing = this.textures.get(key);
    if (existing) {
      // LRU refresh: đưa khóa vừa dùng về cuối Map
      this.textures.delete(key);
      this.textures.set(key, existing);
      return existing;
    }
    if (this.textures.size >= this.maxTextures) {
      const oldestKey = this.textures.keys().next().value;
      if (oldestKey !== undefined) {
        const old = this.textures.get(oldestKey);
        old?.destroy(true);
        this.textures.delete(oldestKey);
      }
    }
    const created = factory();
    this.textures.set(key, created);
    return created;
  }

  getOrCreateCustom<T extends DisposableStyleResource>(key: string, factory: () => T): T {
    const existing = this.custom.get(key);
    if (existing) {
      return existing as T;
    }
    if (this.custom.size >= this.maxEntries) {
      const oldestKey = this.custom.keys().next().value;
      if (oldestKey !== undefined) {
        const old = this.custom.get(oldestKey);
        old?.destroy();
        this.custom.delete(oldestKey);
      }
    }
    const created = factory();
    this.custom.set(key, created);
    return created;
  }

  /**
   * Gỡ an toàn mọi tham chiếu filter khỏi cây Container trước khi destroy từng frame
   * để PixiJS không vô tình phá hủy Filter đang được lưu trong cache.
   */
  detachFiltersFromTree(root: Container): void {
    if (root.filters && root.filters.length > 0) {
      root.filters = [];
    }
    for (const child of root.children) {
      if ('children' in child && Array.isArray((child as Container).children)) {
        this.detachFiltersFromTree(child as Container);
      }
    }
  }

  /** Giải phóng toàn bộ Filter/Texture/RenderTarget khi hủy DeterministicFrameRenderer */
  dispose(): void {
    for (const f of this.filters.values()) {
      f.destroy();
    }
    this.filters.clear();

    for (const t of this.textures.values()) {
      t.destroy(true);
    }
    this.textures.clear();

    for (const c of this.custom.values()) {
      c.destroy();
    }
    this.custom.clear();
  }
}
