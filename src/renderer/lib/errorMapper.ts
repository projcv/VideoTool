/**
 * Ánh xạ lỗi kiểm duyệt (Zod / ScriptSpec) và lỗi vận hành (TTS / FFmpeg / API)
 * sang câu thông báo tiếng Việt nhất quán theo công thức:
 * "Không thể [hành động] vì [nguyên nhân & vị trí]. Hãy [cách sửa]."
 * kèm thông tin đích nhảy (tab / shotId / section).
 */

export type ErrorTargetTab = 'studio' | 'script' | 'characters' | 'preview' | 'export';

export type ErrorTargetSection =
  | 'json'
  | 'lines'
  | 'background'
  | 'characters'
  | 'props'
  | 'explainer'
  | 'style'
  | 'claims'
  | 'tts'
  | 'ffmpeg';

export interface FriendlyIssue {
  id: string;
  severity: 'error' | 'warning';
  locationLabel: string;
  message: string;
  raw?: string;
  jumpTo?: {
    tab: ErrorTargetTab;
    shotId?: string;
    section?: ErrorTargetSection;
    actionLabel: string;
  };
}

function extractShotId(raw: string, shotIds?: readonly string[]): string | undefined {
  const direct = raw.match(/\b(SH\d{2,4})\b/i);
  if (direct) return direct[1]!.toUpperCase();
  const idxMatch = raw.match(/shots\.(\d+)/i);
  if (idxMatch && shotIds) {
    const idx = Number(idxMatch[1]);
    if (Number.isInteger(idx) && idx >= 0 && idx < shotIds.length) {
      return shotIds[idx];
    }
  }
  return undefined;
}

/** Chuyển 1 chuỗi lỗi/cảnh báo kỹ thuật từ parseAndValidateScriptJson sang thông báo thân thiện */
export function mapValidationIssueToFriendly(
  raw: string,
  severity: 'error' | 'warning',
  index: number,
  shotIds?: readonly string[],
): FriendlyIssue {
  const trimmed = raw.trim();
  const lower = trimmed.toLowerCase();
  const shotId = extractShotId(trimmed, shotIds);
  const locationLabel = shotId ? `Cảnh ${shotId}` : 'Toàn kịch bản';

  // 1. Lỗi cú pháp JSON
  if (
    lower.includes('syntaxerror') ||
    lower.includes('unexpected token') ||
    lower.includes('json không hợp lệ') ||
    lower.includes('không phân tích được json') ||
    lower.includes('chưa có nội dung json')
  ) {
    return {
      id: `${severity}-${index}`,
      severity,
      locationLabel: 'Định dạng JSON',
      message:
        'Không thể nạp kịch bản vì chuỗi JSON bị sai cú pháp (thiếu dấu phẩy, ngoặc kép hoặc ngoặc nhọn). Hãy kiểm tra lại khối JSON hoặc sao chép nguyên khối từ AI.',
      raw: trimmed,
      jumpTo: { tab: 'script', section: 'json', actionLabel: 'Mở JSON nâng cao' },
    };
  }

  // 2. Thiếu hoặc sai bối cảnh
  if (lower.includes('backgroundid') || lower.includes('bối cảnh')) {
    return {
      id: `${severity}-${index}`,
      severity,
      locationLabel,
      message: `Không thể dùng bối cảnh tại ${locationLabel} vì mã bối cảnh chưa khớp thư viện. Hãy chọn 1 trong 16 bối cảnh dựng sẵn hoặc khai báo trong bối cảnh tùy biến.`,
      raw: trimmed,
      jumpTo: { tab: 'script', shotId, section: 'background', actionLabel: 'Đến chỗ lỗi' },
    };
  }

  // 3. Nhân vật / speaker chưa tồn tại
  if (lower.includes('speaker') || lower.includes('characterid') || lower.includes('nhân vật')) {
    return {
      id: `${severity}-${index}`,
      severity,
      locationLabel,
      message: `Không thể gắn nhân vật hoặc giọng đọc tại ${locationLabel} vì mã nhân vật chưa tồn tại trong dự án. Hãy chọn nhân vật có sẵn hoặc tạo mới ở bước Nhân vật.`,
      raw: trimmed,
      jumpTo: shotId
        ? { tab: 'script', shotId, section: 'lines', actionLabel: 'Đến chỗ lỗi' }
        : { tab: 'characters', section: 'characters', actionLabel: 'Mở Nhân vật' },
    };
  }

  // 4. Lời thoại rỗng / quá dài
  if (lower.includes('lines') || lower.includes('lời thoại') || lower.includes('câu thoại')) {
    return {
      id: `${severity}-${index}`,
      severity,
      locationLabel,
      message:
        severity === 'error'
          ? `Không thể đọc lời thoại tại ${locationLabel} vì thiếu câu thoại hoặc nội dung bị bỏ trống. Hãy bổ sung lời thoại ngắn gọn cho cảnh này.`
          : `Cảnh ${shotId ?? ''} có lời thoại dài dễ gây tràn phụ đề. Hãy chia nhỏ mỗi câu dưới 18 từ để phụ đề hiển thị rõ đẹp.`.replace('Cảnh  ', 'Kịch bản '),
      raw: trimmed,
      jumpTo: { tab: 'script', shotId, section: 'lines', actionLabel: 'Đến chỗ lỗi' },
    };
  }

  // 5. Đạo cụ / propId
  if (lower.includes('propid') || lower.includes('đạo cụ')) {
    return {
      id: `${severity}-${index}`,
      severity,
      locationLabel,
      message: `Không thể hiển thị đạo cụ tại ${locationLabel} vì mã đạo cụ chưa khớp danh mục. Hãy chọn đạo cụ có sẵn hoặc khai báo vật thể tùy biến.`,
      raw: trimmed,
      jumpTo: { tab: 'script', shotId, section: 'props', actionLabel: 'Đến chỗ lỗi' },
    };
  }

  // 6. Thời lượng < 60s
  if (lower.includes('60s') || lower.includes('60 giây') || lower.includes('thời lượng')) {
    return {
      id: `${severity}-${index}`,
      severity,
      locationLabel: 'Thời lượng',
      message:
        'Không thể đạt chuẩn video ngắn ≥ 60 giây vì tổng thời lượng kịch bản hiện còn ngắn. Hãy thêm cảnh hoặc mở rộng lời thoại trước khi xuất.',
      raw: trimmed,
      jumpTo: { tab: 'script', shotId, section: 'lines', actionLabel: 'Mở Kịch bản' },
    };
  }

  // 7. Claims chưa xác minh
  if (lower.includes('claim') || lower.includes('xác minh') || lower.includes('khẳng định')) {
    return {
      id: `${severity}-${index}`,
      severity,
      locationLabel: 'Kiểm chứng dữ kiện',
      message:
        'Không thể đảm bảo độ tin cậy dữ kiện vì còn khẳng định sự thật chưa được xác minh nguồn. Hãy mở bảng kiểm duyệt để xác nhận hoặc chỉnh lại số liệu.',
      raw: trimmed,
      jumpTo: { tab: 'script', section: 'claims', actionLabel: 'Mở kiểm duyệt' },
    };
  }

  // 8. Look / Style
  if (lower.includes('look') || lower.includes('phong cách') || lower.includes('weather')) {
    return {
      id: `${severity}-${index}`,
      severity,
      locationLabel,
      message:
        severity === 'error'
          ? `Không thể áp dụng phong cách tại ${locationLabel} vì tên Look hoặc hiệu ứng không hợp lệ. Hãy chọn lại phong cách hợp lệ trong danh sách.`
          : `Phong cách tại ${locationLabel} có điểm cần lưu ý: ${trimmed}. Hãy kiểm tra lại phần Phong cách để hình ảnh hài hòa hơn.`,
      raw: trimmed,
      jumpTo: shotId
        ? { tab: 'script', shotId, section: 'style', actionLabel: 'Đến chỗ lỗi' }
        : { tab: 'studio', section: 'style', actionLabel: 'Mở Phong cách' },
    };
  }

  // Mặc định vẫn bọc theo công thức thân thiện
  const normalizedMessage =
    severity === 'error'
      ? trimmed.startsWith('Không thể')
        ? trimmed
        : `Không thể xác thực dữ liệu tại ${locationLabel} vì ${trimmed.charAt(0).toLowerCase()}${trimmed.slice(1)}. Hãy chỉnh lại giá trị đúng định dạng.`
      : `${trimmed}. Hãy rà soát lại trước khi xuất video.`;

  return {
    id: `${severity}-${index}`,
    severity,
    locationLabel,
    message: normalizedMessage,
    raw: trimmed,
    jumpTo: shotId
      ? { tab: 'script', shotId, section: 'lines', actionLabel: 'Đến chỗ lỗi' }
      : { tab: 'script', section: 'json', actionLabel: 'Mở Kịch bản' },
  };
}

/** Chuyển lỗi vận hành (TTS, FFmpeg, mạng, pipeline) sang thông báo tiếng Việt thân thiện */
export function mapRuntimeErrorToFriendly(error: unknown, contextAction = 'thực hiện thao tác'): FriendlyIssue {
  const raw = error instanceof Error ? error.message : String(error ?? '');
  const lower = raw.toLowerCase();

  if (lower.includes('hủy') || lower.includes('abort')) {
    return {
      id: 'runtime-aborted',
      severity: 'warning',
      locationLabel: 'Tác vụ đã dừng',
      message: `Không thể hoàn tất ${contextAction} vì bạn đã bấm Hủy giữa chừng. Hãy bấm bắt đầu lại bất cứ lúc nào khi sẵn sàng.`,
      raw,
    };
  }

  if (lower.includes('vieneu') || lower.includes('tts') || lower.includes('127.0.0.1:8000') || lower.includes('127.0.0.1:8123')) {
    return {
      id: 'runtime-tts',
      severity: 'error',
      locationLabel: 'Giọng đọc cục bộ',
      message:
        'Không thể tạo giọng đọc vì máy chủ giọng đọc cục bộ chưa chạy hoặc sai địa chỉ. Hãy chạy start-tts.bat hoặc bật chế độ giọng đọc dự phòng trong mục Giọng đọc.',
      raw,
      jumpTo: { tab: 'studio', section: 'tts', actionLabel: 'Mở Giọng đọc' },
    };
  }

  if (lower.includes('ffmpeg') || lower.includes('ffprobe')) {
    return {
      id: 'runtime-ffmpeg',
      severity: 'error',
      locationLabel: 'Trình xuất video MP4',
      message:
        'Không thể đóng gói file MP4 vì máy chưa cấu hình bộ mã hóa MP4 cục bộ. Hãy kiểm tra cài đặt hệ thống hoặc chuyển sang xuất WebM trên trình duyệt.',
      raw,
      jumpTo: { tab: 'export', section: 'ffmpeg', actionLabel: 'Mở Xuất video' },
    };
  }

  if (lower.includes('failed to fetch') || lower.includes('networkerror') || lower.includes('http 5')) {
    return {
      id: 'runtime-network',
      severity: 'error',
      locationLabel: 'Kết nối máy chủ',
      message: `Không thể ${contextAction} vì máy chủ cục bộ chưa phản hồi. Hãy kiểm tra ứng dụng vẫn đang mở ở cổng 3000 rồi thử lại.`,
      raw,
    };
  }

  return {
    id: 'runtime-generic',
    severity: 'error',
    locationLabel: 'Hệ thống',
    message: `Không thể ${contextAction} vì ${raw || 'đã xảy ra lỗi không xác định'}. Hãy kiểm tra lại thông số và thử lại.`,
    raw,
  };
}
