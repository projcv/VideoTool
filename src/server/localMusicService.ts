import { execFile } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { promisify } from 'node:util';
import { writeFileAtomic } from './projectStore';

const execFileAsync = promisify(execFile);

export const LOCAL_MUSIC_PREFIX = 'local-music:';
const ALLOWED_AUDIO_EXTS = new Set(['.mp3', '.wav', '.m4a', '.ogg', '.flac']);

export interface LocalMusicTrack {
  id: string;
  fileName: string;
  label: string;
  sizeBytes: number;
}

export interface LocalMusicListPayload {
  configured: boolean;
  tracks: LocalMusicTrack[];
}

const decodedWavCache = new Map<string, { mtimeMs: number; wavBytes: Uint8Array }>();

export function resolveLocalMusicDir(overrideDir?: string): string {
  const raw = overrideDir?.trim() || process.env.LOCAL_MUSIC_DIR?.trim();
  if (raw) {
    return path.isAbsolute(raw) ? raw : path.resolve(process.cwd(), raw);
  }
  return path.resolve(process.cwd(), 'local-music');
}

function getFfmpegBinary(): string {
  return process.env.FFMPEG_PATH?.trim() || 'ffmpeg';
}

function prettifyMusicLabel(fileName: string): string {
  return fileName
    .replace(/\.[^.]+$/, '')
    .replace(/^(sound_bgm_|bgm[-_]?)/i, '')
    .replace(/[_-]+/g, ' ')
    .trim() || fileName;
}

/** Lists real audio BGM files from LOCAL_MUSIC_DIR (never committed to Git). */
export function listLocalMusicTracks(overrideDir?: string): LocalMusicListPayload {
  const dir = resolveLocalMusicDir(overrideDir);
  const configured = Boolean(process.env.LOCAL_MUSIC_DIR?.trim()) || fs.existsSync(dir);
  if (!fs.existsSync(dir)) {
    return { configured, tracks: [] };
  }

  // When pointed at a shared audio folder containing tiny voice clips, skip clips < 240 KB unless named bgm*
  const isSharedAudioRoot = path.basename(dir).toLowerCase() === 'audio';
  const tracks: LocalMusicTrack[] = [];

  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (!entry.isFile()) continue;
    const ext = path.extname(entry.name).toLowerCase();
    if (!ALLOWED_AUDIO_EXTS.has(ext)) continue;
    const fullPath = path.join(dir, entry.name);
    const stat = fs.statSync(fullPath);
    if (isSharedAudioRoot && stat.size < 240 * 1024 && !/bgm/i.test(entry.name)) {
      continue;
    }
    tracks.push({
      id: `${LOCAL_MUSIC_PREFIX}${entry.name}`,
      fileName: entry.name,
      label: prettifyMusicLabel(entry.name),
      sizeBytes: stat.size,
    });
  }

  tracks.sort((a, b) => a.label.localeCompare(b.label, 'vi'));
  return { configured, tracks };
}

export function extractLocalMusicFileName(musicId: string): string | null {
  if (!musicId.startsWith(LOCAL_MUSIC_PREFIX)) return null;
  const raw = musicId.slice(LOCAL_MUSIC_PREFIX.length).trim();
  if (!raw || raw.includes('/') || raw.includes('\\') || raw.includes('..')) return null;
  return raw;
}

export function resolveLocalMusicFilePath(fileName: string, overrideDir?: string): string {
  if (!fileName || fileName.includes('/') || fileName.includes('\\') || fileName.includes('..')) {
    throw new Error('Tên tệp nhạc không hợp lệ.');
  }
  const dir = resolveLocalMusicDir(overrideDir);
  const fullPath = path.resolve(dir, fileName);
  const rel = path.relative(dir, fullPath);
  if (rel.startsWith('..') || path.isAbsolute(rel) || !fs.existsSync(fullPath)) {
    throw new Error(`Không tìm thấy tệp nhạc "${fileName}" trong kho nhạc cục bộ.`);
  }
  return fullPath;
}

/** Decodes any local MP3/WAV/M4A/OGG BGM track to 48kHz mono PCM16 WAV via FFmpeg (cached). */
export async function decodeLocalMusicToWav48k(fileName: string, overrideDir?: string): Promise<Uint8Array> {
  const fullPath = resolveLocalMusicFilePath(fileName, overrideDir);
  const stat = fs.statSync(fullPath);
  const cached = decodedWavCache.get(fullPath);
  if (cached && cached.mtimeMs === stat.mtimeMs) {
    return cached.wavBytes;
  }

  const { stdout } = await execFileAsync(
    getFfmpegBinary(),
    ['-v', 'error', '-i', fullPath, '-vn', '-ac', '1', '-ar', '48000', '-c:a', 'pcm_s16le', '-f', 'wav', 'pipe:1'],
    {
      encoding: 'buffer',
      maxBuffer: 80 * 1024 * 1024,
      timeout: 30_000,
    },
  );

  const wavBytes = new Uint8Array(stdout);
  decodedWavCache.set(fullPath, { mtimeMs: stat.mtimeMs, wavBytes });
  return wavBytes;
}

/** Saves a user-uploaded MP3/WAV file directly into LOCAL_MUSIC_DIR. */
export function saveUploadedLocalMusic(params: {
  fileName: string;
  dataBase64: string;
  overrideDir?: string;
}): LocalMusicTrack {
  const ext = path.extname(params.fileName).toLowerCase();
  if (!ALLOWED_AUDIO_EXTS.has(ext)) {
    throw new Error('Chỉ hỗ trợ tệp nhạc MP3, WAV, M4A, OGG hoặc FLAC.');
  }
  const stem = path
    .basename(params.fileName, ext)
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-zA-Z0-9_-]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 64) || 'custom-bgm';
  const safeName = `${stem}${ext}`;
  const buf = Buffer.from(params.dataBase64, 'base64');
  if (buf.length < 1024 || buf.length > 35 * 1024 * 1024) {
    throw new Error('Dung lượng tệp nhạc phải từ 1 KB đến 35 MB.');
  }
  const dir = resolveLocalMusicDir(params.overrideDir);
  fs.mkdirSync(dir, { recursive: true });
  const target = path.join(dir, safeName);
  writeFileAtomic(target, buf);
  return {
    id: `${LOCAL_MUSIC_PREFIX}${safeName}`,
    fileName: safeName,
    label: prettifyMusicLabel(safeName),
    sizeBytes: buf.length,
  };
}
