import fs from 'node:fs';
import path from 'node:path';

export const DEFAULT_CLOCK_TOLERANCE_SEC = 300; // ±5 phút

export interface ClockState {
  highWaterUnixSec: number;
  lastServerUnixSec: number | null;
  rollbackDetected: boolean;
  rollbackDeltaSec: number;
  updatedAt: string;
}

/**
 * Bộ theo dõi mốc thời gian cao nhất (high-water mark) nhằm phát hiện đồng hồ hệ thống bị tua ngược.
 * Khi phát hiện tua ngược vượt ngưỡng cho phép, hệ thống bắt buộc xác thực online lại.
 */
export class ClockGuard {
  private readonly statePath: string;
  private readonly toleranceSec: number;
  private state: ClockState;

  constructor(dataDir: string, toleranceSec = DEFAULT_CLOCK_TOLERANCE_SEC) {
    this.statePath = path.join(dataDir, 'clock-state.json');
    this.toleranceSec = toleranceSec;
    this.state = this.loadState();
  }

  private loadState(): ClockState {
    try {
      if (fs.existsSync(this.statePath)) {
        const parsed = JSON.parse(fs.readFileSync(this.statePath, 'utf8')) as Partial<ClockState>;
        if (typeof parsed.highWaterUnixSec === 'number' && Number.isFinite(parsed.highWaterUnixSec)) {
          return {
            highWaterUnixSec: parsed.highWaterUnixSec,
            lastServerUnixSec:
              typeof parsed.lastServerUnixSec === 'number' ? parsed.lastServerUnixSec : null,
            rollbackDetected: Boolean(parsed.rollbackDetected),
            rollbackDeltaSec: typeof parsed.rollbackDeltaSec === 'number' ? parsed.rollbackDeltaSec : 0,
            updatedAt: typeof parsed.updatedAt === 'string' ? parsed.updatedAt : new Date().toISOString(),
          };
        }
      }
    } catch {
      // Bỏ qua tệp hỏng, khởi tạo lại an toàn
    }
    const nowSec = Math.floor(Date.now() / 1000);
    return {
      highWaterUnixSec: nowSec,
      lastServerUnixSec: null,
      rollbackDetected: false,
      rollbackDeltaSec: 0,
      updatedAt: new Date(nowSec * 1000).toISOString(),
    };
  }

  private saveState(): void {
    try {
      fs.mkdirSync(path.dirname(this.statePath), { recursive: true });
      const tmp = `${this.statePath}.tmp`;
      fs.writeFileSync(tmp, JSON.stringify(this.state, null, 2), { mode: 0o600 });
      fs.renameSync(tmp, this.statePath);
    } catch {
      // Không làm crash tiến trình nếu đĩa chỉ đọc
    }
  }

  /** Kiểm tra đồng hồ hiện tại so với high-water mark */
  checkNow(nowUnixSec = Math.floor(Date.now() / 1000)): {
    ok: boolean;
    rollbackDetected: boolean;
    rollbackDeltaSec: number;
    highWaterUnixSec: number;
  } {
    const delta = this.state.highWaterUnixSec - nowUnixSec;
    if (delta > this.toleranceSec) {
      this.state.rollbackDetected = true;
      this.state.rollbackDeltaSec = delta;
      this.state.updatedAt = new Date().toISOString();
      this.saveState();
      return {
        ok: false,
        rollbackDetected: true,
        rollbackDeltaSec: delta,
        highWaterUnixSec: this.state.highWaterUnixSec,
      };
    }

    if (nowUnixSec > this.state.highWaterUnixSec) {
      this.state.highWaterUnixSec = nowUnixSec;
      this.state.updatedAt = new Date().toISOString();
      this.saveState();
    }

    return {
      ok: !this.state.rollbackDetected,
      rollbackDetected: this.state.rollbackDetected,
      rollbackDeltaSec: this.state.rollbackDeltaSec,
      highWaterUnixSec: this.state.highWaterUnixSec,
    };
  }

  /** Cập nhật lại mốc thời gian đáng tin cậy khi vừa xác thực online thành công với License Server */
  recordServerTime(serverUnixSec: number, localUnixSec = Math.floor(Date.now() / 1000)): void {
    const effective = Math.max(serverUnixSec, localUnixSec);
    this.state = {
      highWaterUnixSec: effective,
      lastServerUnixSec: serverUnixSec,
      rollbackDetected: false,
      rollbackDeltaSec: 0,
      updatedAt: new Date().toISOString(),
    };
    this.saveState();
  }

  getSnapshot(): ClockState {
    return { ...this.state };
  }
}
