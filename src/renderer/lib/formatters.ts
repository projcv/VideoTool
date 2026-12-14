/**
 * Hàm định dạng thuần TypeScript, tất định cho thời gian, ETA, dung lượng tệp và số liệu tiếng Việt.
 */

/** Định dạng thời gian ngắn mm:ss (hoặc mm:ss.d khi showTenths = true) */
export function formatTimecodeShort(ms: number, showTenths = false): string {
  const safe = Math.max(0, Number.isFinite(ms) ? ms : 0);
  const totalSeconds = safe / 1000;
  const mins = Math.floor(totalSeconds / 60);
  const secs = Math.floor(totalSeconds % 60);
  const base = `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  if (!showTenths) return base;
  const tenths = Math.floor((safe % 1000) / 100);
  return `${base}.${tenths}`;
}

/** Định dạng ước lượng thời gian còn lại (ETA) thân thiện tiếng Việt */
export function formatEtaVietnamese(seconds: number | null | undefined): string {
  if (seconds == null || !Number.isFinite(seconds) || seconds < 0) return 'Đang ước lượng…';
  const rounded = Math.ceil(seconds);
  if (rounded <= 1) return 'Sắp xong';
  if (rounded < 60) return `Còn khoảng ${rounded} giây`;
  const mins = Math.floor(rounded / 60);
  const rem = rounded % 60;
  if (rem === 0) return `Còn khoảng ${mins} phút`;
  return `Còn khoảng ${mins} phút ${rem} giây`;
}

/** Định dạng dung lượng tệp bằng tiếng Việt (dấu phẩy thập phân) */
export function formatBytesVietnamese(bytes: number): string {
  const safe = Math.max(0, Number.isFinite(bytes) ? bytes : 0);
  if (safe < 1024) return `${Math.round(safe)} B`;
  const kb = safe / 1024;
  if (kb < 1024) return `${kb.toFixed(1).replace('.', ',')} KB`;
  const mb = kb / 1024;
  if (mb < 1024) return `${mb.toFixed(1).replace('.', ',')} MB`;
  const gb = mb / 1024;
  return `${gb.toFixed(2).replace('.', ',')} GB`;
}

/** Định dạng giây ngắn gọn (ví dụ 64.2s → "64,2 giây" hoặc "1p 04s") */
export function formatDurationVietnamese(ms: number): string {
  const safeSec = Math.max(0, Number.isFinite(ms) ? ms / 1000 : 0);
  if (safeSec < 60) {
    return `${safeSec.toFixed(1).replace('.', ',')} giây`;
  }
  const mins = Math.floor(safeSec / 60);
  const secs = Math.round(safeSec % 60);
  return `${mins} phút ${String(secs).padStart(2, '0')} giây`;
}
