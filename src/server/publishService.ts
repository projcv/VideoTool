import { execFile } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { promisify } from 'node:util';

const execFileAsync = promisify(execFile);

export type PublishPlatform = 'youtube' | 'tiktok';

export interface PublishCapabilities {
  youtube: { enabled: boolean };
  tiktok: { enabled: boolean };
}

export interface PublishVideoInput {
  videoPath: string;
  platform: PublishPlatform;
  title?: string;
  description?: string;
  tags?: string[];
  privacyStatus?: 'private' | 'unlisted' | 'public';
}

export interface PublishVideoResult {
  ok: boolean;
  platform: PublishPlatform;
  url?: string;
  studioUrl?: string;
  output: string;
}

function resolveOptionalEnvPath(rawValue?: string): string | null {
  const trimmed = rawValue?.trim();
  if (!trimmed) return null;
  const resolved = path.isAbsolute(trimmed) ? trimmed : path.resolve(process.cwd(), trimmed);
  return fs.existsSync(resolved) ? resolved : null;
}

function resolvePythonExecutable(): string {
  const customPy =
    resolveOptionalEnvPath(process.env.PUBLISH_PYTHON_PATH) ??
    resolveOptionalEnvPath(process.env.VIENEU_PYTHON_PATH);
  return customPy ?? 'python';
}

/**
 * Reports whether optional local-only YouTube / TikTok publish scripts exist via .env.
 * Returns enabled=false cleanly on fresh clones with no private credentials configured.
 */
export function getPublishCapabilities(): PublishCapabilities {
  return {
    youtube: {
      enabled: Boolean(resolveOptionalEnvPath(process.env.PUBLISH_YOUTUBE_SCRIPT)),
    },
    tiktok: {
      enabled: Boolean(resolveOptionalEnvPath(process.env.PUBLISH_TIKTOK_SCRIPT)),
    },
  };
}

/**
 * Executes a user-configured local Python uploader script against an exported MP4 file.
 * Upload scripts and OAuth credentials remain completely outside the public repository.
 */
export async function publishExportedVideo(input: PublishVideoInput): Promise<PublishVideoResult> {
  if (!fs.existsSync(input.videoPath)) {
    throw new Error('Rendered MP4 file does not exist on disk.');
  }
  if (!input.videoPath.toLowerCase().endsWith('.mp4')) {
    throw new Error('Only MP4 files are supported by local publish scripts.');
  }

  const pythonBin = resolvePythonExecutable();

  if (input.platform === 'youtube') {
    const scriptPath = resolveOptionalEnvPath(process.env.PUBLISH_YOUTUBE_SCRIPT);
    if (!scriptPath) {
      throw new Error('PUBLISH_YOUTUBE_SCRIPT is not configured in local .env.');
    }

    const secretPath = resolveOptionalEnvPath(process.env.PUBLISH_YOUTUBE_SECRET);
    const tokenPath = resolveOptionalEnvPath(process.env.PUBLISH_YOUTUBE_TOKEN);
    const metaDir = fs.mkdtempSync(path.join(os.tmpdir(), 'boong-yt-meta-'));
    const metaPath = path.join(metaDir, 'meta.json');

    try {
      const metaPayload = {
        title: (input.title?.trim() || path.basename(input.videoPath, '.mp4')).slice(0, 99),
        description: input.description?.trim() || '',
        tags: (input.tags ?? []).map((t) => t.trim()).filter(Boolean),
        privacyStatus: input.privacyStatus ?? 'private',
        categoryId: '24',
        madeForKids: false,
      };
      fs.writeFileSync(metaPath, JSON.stringify(metaPayload, null, 2), 'utf8');

      const args = ['-u', scriptPath, '--video', input.videoPath, '--meta', metaPath];
      if (secretPath) args.push('--secret', secretPath);
      if (tokenPath) args.push('--token', tokenPath);

      const { stdout, stderr } = await execFileAsync(pythonBin, args, {
        cwd: path.dirname(scriptPath),
        env: { ...process.env, PYTHONUTF8: '1', PYTHONIOENCODING: 'utf-8' },
        timeout: 15 * 60 * 1000,
        maxBuffer: 4 * 1024 * 1024,
      });

      const combined = `${stdout ?? ''}\n${stderr ?? ''}`.trim();
      const urlMatch = combined.match(/https:\/\/youtu\.be\/[A-Za-z0-9_-]+/);
      const studioMatch = combined.match(/https:\/\/studio\.youtube\.com\/video\/[A-Za-z0-9_-]+\/edit/);
      return {
        ok: true,
        platform: 'youtube',
        url: urlMatch?.[0],
        studioUrl: studioMatch?.[0],
        output: combined,
      };
    } finally {
      fs.rmSync(metaDir, { recursive: true, force: true });
    }
  }

  const tiktokScript = resolveOptionalEnvPath(process.env.PUBLISH_TIKTOK_SCRIPT);
  if (!tiktokScript) {
    throw new Error('PUBLISH_TIKTOK_SCRIPT is not configured in local .env.');
  }
  const secretPath = resolveOptionalEnvPath(process.env.PUBLISH_TIKTOK_SECRET);
  const tokenPath = resolveOptionalEnvPath(process.env.PUBLISH_TIKTOK_TOKEN);
  const args = ['-u', tiktokScript, '--video', input.videoPath];
  if (secretPath) args.push('--secret', secretPath);
  if (tokenPath) args.push('--token', tokenPath);

  const { stdout, stderr } = await execFileAsync(pythonBin, args, {
    cwd: path.dirname(tiktokScript),
    env: { ...process.env, PYTHONUTF8: '1', PYTHONIOENCODING: 'utf-8' },
    timeout: 15 * 60 * 1000,
    maxBuffer: 4 * 1024 * 1024,
  });

  return {
    ok: true,
    platform: 'tiktok',
    output: `${stdout ?? ''}\n${stderr ?? ''}`.trim(),
  };
}
