import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';

export const FINGERPRINT_VERSION = 1;

export interface MachineFingerprint {
  fingerprintVersion: number;
  deviceHash: string;
  deviceLabel: string;
}

function readOsMachineId(): string {
  try {
    if (process.platform === 'win32') {
      const output = execFileSync(
        'reg',
        ['query', 'HKLM\\SOFTWARE\\Microsoft\\Cryptography', '/v', 'MachineGuid'],
        { encoding: 'utf8', timeout: 2000, windowsHide: true },
      );
      const match = output.match(/MachineGuid\s+REG_SZ\s+([^\r\n]+)/i);
      if (match?.[1]) return match[1].trim();
    } else if (process.platform === 'linux') {
      for (const p of ['/etc/machine-id', '/var/lib/dbus/machine-id']) {
        if (fs.existsSync(p)) {
          const val = fs.readFileSync(p, 'utf8').trim();
          if (val) return val;
        }
      }
    } else if (process.platform === 'darwin') {
      const output = execFileSync('ioreg', ['-rd1', '-c', 'IOPlatformExpertDevice'], {
        encoding: 'utf8',
        timeout: 2000,
      });
      const match = output.match(/"IOPlatformUUID"\s*=\s*"([^"]+)"/);
      if (match?.[1]) return match[1].trim();
    }
  } catch {
    // Rơi về tổ hợp thông tin phần cứng/hệ điều hành ổn định nếu không đọc được machine-id
  }
  return '';
}

let cachedFingerprint: MachineFingerprint | null = null;

/**
 * Tính dấu vân tay thiết bị theo phiên bản (chỉ xuất SHA-256 hex, không bao giờ gửi serial thô).
 * Fingerprint dùng để nhận diện/giới hạn thiết bị; khả năng chống copy lease nằm ở keypair thiết bị Ed25519.
 */
export function computeMachineFingerprint(forceRefresh = false): MachineFingerprint {
  if (cachedFingerprint && !forceRefresh) {
    return cachedFingerprint;
  }

  const cpus = os.cpus();
  const primaryCpuModel = cpus[0]?.model?.trim() ?? 'unknown-cpu';
  const cpuCount = cpus.length;
  const machineId = readOsMachineId();

  // Kết hợp nhiều tín hiệu ổn định thay vì phụ thuộc 1 thuộc tính đơn lẻ
  const signals = [
    `v${FINGERPRINT_VERSION}`,
    os.platform(),
    os.arch(),
    os.hostname().toLowerCase(),
    primaryCpuModel,
    String(cpuCount),
    String(os.totalmem()),
    machineId || os.userInfo().username,
  ];

  const deviceHash = createHash('sha256').update(signals.join('|'), 'utf8').digest('hex');
  const deviceLabel = `${os.hostname()} (${os.platform()} ${os.arch()})`.slice(0, 180);

  cachedFingerprint = {
    fingerprintVersion: FINGERPRINT_VERSION,
    deviceHash,
    deviceLabel,
  };
  return cachedFingerprint;
}
