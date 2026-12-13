// Phân tích header WAV (RIFF) để đo thời lượng thực và tính đường bao biên độ RMS cho lip-sync

export interface ParsedWavInfo {
  sampleRate: number;
  numChannels: number;
  bitsPerSample: number;
  dataOffset: number;
  dataSize: number;
  durationMs: number;
}

function readAscii(bytes: Uint8Array, offset: number, length: number): string {
  let out = '';
  for (let i = 0; i < length; i += 1) {
    out += String.fromCharCode(bytes[offset + i] ?? 0);
  }
  return out;
}

/** Đọc chính xác thông số và thời lượng thực (ms) từ header tệp WAV */
export function parseWavHeader(buffer: Uint8Array): ParsedWavInfo {
  if (buffer.byteLength < 44) {
    throw new Error('Tệp WAV không hợp lệ (kích thước nhỏ hơn 44 byte)');
  }
  const view = new DataView(buffer.buffer, buffer.byteOffset, buffer.byteLength);
  if (readAscii(buffer, 0, 4) !== 'RIFF' || readAscii(buffer, 8, 4) !== 'WAVE') {
    throw new Error('Header không phải định dạng RIFF/WAVE chuẩn');
  }

  let offset = 12;
  let sampleRate = 24000;
  let numChannels = 1;
  let bitsPerSample = 16;
  let dataOffset = -1;
  let dataSize = 0;

  while (offset + 8 <= buffer.byteLength) {
    const chunkId = readAscii(buffer, offset, 4);
    const chunkSize = view.getUint32(offset + 4, true);
    const bodyOffset = offset + 8;

    if (chunkId === 'fmt ' && bodyOffset + 16 <= buffer.byteLength) {
      numChannels = view.getUint16(bodyOffset + 2, true);
      sampleRate = view.getUint32(bodyOffset + 4, true);
      bitsPerSample = view.getUint16(bodyOffset + 14, true);
    } else if (chunkId === 'data') {
      dataOffset = bodyOffset;
      dataSize = Math.min(chunkSize, buffer.byteLength - bodyOffset);
      break;
    }

    offset = bodyOffset + chunkSize + (chunkSize % 2);
  }

  if (dataOffset < 0 || sampleRate <= 0 || numChannels <= 0 || bitsPerSample <= 0) {
    throw new Error('Không tìm thấy khối dữ liệu âm thanh (data chunk) hợp lệ trong tệp WAV');
  }

  const bytesPerSecond = sampleRate * numChannels * (bitsPerSample / 8);
  const durationMs = Math.max(100, Math.round((dataSize / bytesPerSecond) * 1000));

  return {
    sampleRate,
    numChannels,
    bitsPerSample,
    dataOffset,
    dataSize,
    durationMs,
  };
}

/** Tính đường bao biên độ RMS theo cửa sổ 33ms (~30fps) và làm mượt để tránh nhấp nháy miệng */
export function computeRmsEnvelope(buffer: Uint8Array, windowMs = 33): { info: ParsedWavInfo; envelope: number[] } {
  const info = parseWavHeader(buffer);
  const view = new DataView(buffer.buffer, buffer.byteOffset, buffer.byteLength);
  const bytesPerSample = Math.max(1, info.bitsPerSample / 8);
  const frameStride = bytesPerSample * info.numChannels;
  const totalSamples = Math.floor(info.dataSize / frameStride);
  const samplesPerWindow = Math.max(1, Math.round((info.sampleRate * windowMs) / 1000));

  const rawRms: number[] = [];
  for (let start = 0; start < totalSamples; start += samplesPerWindow) {
    const end = Math.min(totalSamples, start + samplesPerWindow);
    let sumSq = 0;
    let count = 0;
    for (let i = start; i < end; i += 1) {
      const bytePos = info.dataOffset + i * frameStride;
      let sampleNorm = 0;
      if (info.bitsPerSample === 16 && bytePos + 2 <= buffer.byteLength) {
        sampleNorm = view.getInt16(bytePos, true) / 32768;
      } else if (info.bitsPerSample === 8 && bytePos + 1 <= buffer.byteLength) {
        sampleNorm = ((buffer[bytePos] ?? 128) - 128) / 128;
      } else if (info.bitsPerSample === 32 && bytePos + 4 <= buffer.byteLength) {
        sampleNorm = view.getFloat32(bytePos, true);
      }
      sumSq += sampleNorm * sampleNorm;
      count += 1;
    }
    rawRms.push(count > 0 ? Math.sqrt(sumSq / count) : 0);
  }

  // Chuẩn hóa động theo đỉnh (tránh giọng nhỏ bị khép miệng hoàn toàn) + làm mượt 3 điểm
  const peak = Math.max(0.08, ...rawRms);
  const normalized = rawRms.map((v) => Math.min(1, v / peak));
  const smoothed = normalized.map((v, idx) => {
    const prev = normalized[idx - 1] ?? v;
    const next = normalized[idx + 1] ?? v;
    return Number((prev * 0.25 + v * 0.5 + next * 0.25).toFixed(4));
  });

  return { info, envelope: smoothed };
}

/** Tạo tệp WAV PCM 16-bit mono hợp lệ (dùng cho kiểm thử, khoảng lặng hoặc âm thanh tổng hợp tất định) */
export function encodePcm16ToWav(samples: Int16Array, sampleRate = 24000): Uint8Array {
  const dataSize = samples.length * 2;
  const buffer = new ArrayBuffer(44 + dataSize);
  const view = new DataView(buffer);
  const bytes = new Uint8Array(buffer);

  const writeStr = (offset: number, str: string) => {
    for (let i = 0; i < str.length; i += 1) {
      bytes[offset + i] = str.charCodeAt(i);
    }
  };

  writeStr(0, 'RIFF');
  view.setUint32(4, 36 + dataSize, true);
  writeStr(8, 'WAVE');
  writeStr(12, 'fmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true); // PCM
  view.setUint16(22, 1, true); // mono
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  writeStr(36, 'data');
  view.setUint32(40, dataSize, true);

  for (let i = 0; i < samples.length; i += 1) {
    view.setInt16(44 + i * 2, samples[i] ?? 0, true);
  }
  return bytes;
}
