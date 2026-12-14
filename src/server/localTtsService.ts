import { spawn, type ChildProcess } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

const LEGACY_WIN_VIENEU_PYTHON = 'd:\\01. Code\\03. TTS Tool\\VieNeu-TTS\\.venv\\Scripts\\python.exe';

let ttsProcess: ChildProcess | null = null;
let startingPromise: Promise<void> | null = null;
let shutdownRegistered = false;

function getLocalTtsTarget(): { host: string; port: number; baseUrl: string } {
  const raw = (process.env.VIENEU_TTS_URL || 'http://127.0.0.1:8000').trim().replace(/\/+$/, '');
  try {
    const parsed = new URL(raw);
    const port = parsed.port ? Number(parsed.port) : parsed.protocol === 'https:' ? 443 : 80;
    return { host: parsed.hostname, port, baseUrl: raw };
  } catch {
    return { host: '127.0.0.1', port: 8000, baseUrl: 'http://127.0.0.1:8000' };
  }
}

function isLoopbackHost(host: string): boolean {
  return host === '127.0.0.1' || host === 'localhost' || host === '::1';
}

function resolvePythonBin(): string | null {
  const configured = process.env.VIENEU_PYTHON_PATH?.trim();
  if (configured && fs.existsSync(configured)) {
    return configured;
  }

  const repoPath = (process.env.VIENEU_REPO_PATH || process.env.VIENEU_REPO_DIR || '').trim();
  if (repoPath) {
    const venvCandidate =
      process.platform === 'win32'
        ? path.join(repoPath, '.venv', 'Scripts', 'python.exe')
        : path.join(repoPath, '.venv', 'bin', 'python');
    if (fs.existsSync(venvCandidate)) {
      return venvCandidate;
    }
  }

  if (process.platform === 'win32' && fs.existsSync(LEGACY_WIN_VIENEU_PYTHON)) {
    return LEGACY_WIN_VIENEU_PYTHON;
  }
  return null;
}

async function isTtsReachable(baseUrl: string): Promise<boolean> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 1200);
  try {
    const res = await fetch(`${baseUrl}/health`, { signal: controller.signal });
    return res.ok;
  } catch {
    return false;
  } finally {
    clearTimeout(timer);
  }
}

function registerShutdownHook(): void {
  if (shutdownRegistered) return;
  shutdownRegistered = true;

  const stopChild = () => {
    if (ttsProcess && !ttsProcess.killed) {
      ttsProcess.kill();
      ttsProcess = null;
    }
  };

  process.once('exit', stopChild);
  process.once('SIGINT', () => {
    stopChild();
    process.exit(0);
  });
  process.once('SIGTERM', () => {
    stopChild();
    process.exit(0);
  });
}

/**
 * Tự động khởi chạy cầu nối VieNeu-TTS local cùng với máy chủ Cartoon Studio
 * để người dùng chỉ cần chạy 1 lệnh duy nhất.
 */
export async function ensureLocalTtsStarted(): Promise<void> {
  if (process.env.DISABLE_AUTO_LOCAL_TTS === '1') {
    return;
  }
  if (startingPromise) {
    return startingPromise;
  }

  startingPromise = (async () => {
    const { host, port, baseUrl } = getLocalTtsTarget();
    if (!isLoopbackHost(host)) {
      return;
    }

    if (await isTtsReachable(baseUrl)) {
      console.log(`[VieNeu-TTS] Đã phát hiện dịch vụ local đang chạy tại ${baseUrl}`);
      return;
    }

    const pythonBin = resolvePythonBin();
    if (!pythonBin) {
      console.warn(
        '[VieNeu-TTS] Chưa cấu hình VIENEU_PYTHON_PATH hoặc VIENEU_REPO_PATH hợp lệ. Bỏ qua tự khởi chạy dịch vụ TTS local.',
      );
      return;
    }

    const appScript = path.resolve(process.cwd(), 'services', 'tts', 'app.py');
    if (!fs.existsSync(appScript)) {
      console.warn(`[VieNeu-TTS] Không tìm thấy ${appScript}.`);
      return;
    }

    registerShutdownHook();
    console.log(`[VieNeu-TTS] Đang tự động khởi động dịch vụ TTS local tại ${baseUrl}...`);

    const child = spawn(
      pythonBin,
      ['-m', 'uvicorn', 'services.tts.app:app', '--host', host, '--port', String(port)],
      {
        cwd: process.cwd(),
        stdio: ['ignore', 'pipe', 'pipe'],
        shell: false,
        windowsHide: true,
      },
    );
    ttsProcess = child;

    child.on('error', (err) => {
      if (ttsProcess === child) {
        ttsProcess = null;
      }
      console.warn(`[VieNeu-TTS] Không thể khởi chạy tiến trình Python local: ${err.message}`);
    });
    child.stdout?.on('data', (chunk: Buffer) => {
      const text = chunk.toString('utf8').trim();
      if (text) console.log(`[VieNeu-TTS] ${text}`);
    });
    child.stderr?.on('data', (chunk: Buffer) => {
      const text = chunk.toString('utf8').trim();
      if (text) console.log(`[VieNeu-TTS] ${text}`);
    });
    child.on('exit', (code) => {
      if (ttsProcess === child) {
        ttsProcess = null;
      }
      if (code !== null && code !== 0) {
        console.warn(`[VieNeu-TTS] Dịch vụ TTS local đã dừng với mã ${code}`);
      }
    });
  })().finally(() => {
    startingPromise = null;
  });

  return startingPromise;
}
