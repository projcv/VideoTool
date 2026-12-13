// Bộ sinh số ngẫu nhiên có hạt giống (Mulberry32) để đảm bảo kết xuất tất định tuyệt đối

export interface SeededRng {
  next: () => number;
  range: (min: number, max: number) => number;
  int: (min: number, max: number) => number;
  pick: <T>(items: readonly T[]) => T;
}

/** Chuyển chuỗi bất kỳ thành số nguyên 32-bit không dấu dùng làm hạt giống */
export function hashStringToSeed(input: string): number {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < input.length; i += 1) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

/** Tạo bộ sinh số ngẫu nhiên Mulberry32 — cùng seed luôn ra cùng dãy số */
export function createPrng(seed: number): SeededRng {
  let state = (seed >>> 0) || 1;

  const next = (): number => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };

  const range = (min: number, max: number): number => min + next() * (max - min);

  const int = (min: number, max: number): number => {
    const lo = Math.ceil(min);
    const hi = Math.floor(max);
    return Math.floor(next() * (hi - lo + 1)) + lo;
  };

  const pick = <T>(items: readonly T[]): T => {
    if (items.length === 0) {
      throw new Error('Không thể chọn phần tử từ mảng rỗng');
    }
    return items[Math.floor(next() * items.length)] as T;
  };

  return { next, range, int, pick };
}
