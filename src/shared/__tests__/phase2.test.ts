import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  deleteLocalCharacter,
  loadLocalCharacters,
  saveLocalCharacter,
} from '../../server/localCharactersService';
import {
  extractLocalMusicFileName,
  listLocalMusicTracks,
} from '../../server/localMusicService';
import { getPublishCapabilities } from '../../server/publishService';
import { STARTER_CHARACTERS } from '../assets';
import { CharacterSchema, getStageDimensionsForAspectRatio } from '../schemas';

describe('Sharetool Integration — Local Characters, Local Music & Publish Safe', () => {
  it('computes 9:16 and 16:9 stage dimensions for final and draft presets', () => {
    expect(getStageDimensionsForAspectRatio('9:16', 'final-1080p')).toEqual({ width: 1080, height: 1920 });
    expect(getStageDimensionsForAspectRatio('9:16', 'draft-540p')).toEqual({ width: 540, height: 960 });
    expect(getStageDimensionsForAspectRatio('16:9', 'final-1080p')).toEqual({ width: 1920, height: 1080 });
    expect(getStageDimensionsForAspectRatio('16:9', 'draft-540p')).toEqual({ width: 960, height: 540 });
  });
  it('reports local publish capabilities cleanly as disabled when env vars are unset', () => {
    const prevYt = process.env.PUBLISH_YOUTUBE_SCRIPT;
    const prevTt = process.env.PUBLISH_TIKTOK_SCRIPT;
    delete process.env.PUBLISH_YOUTUBE_SCRIPT;
    delete process.env.PUBLISH_TIKTOK_SCRIPT;
    try {
      expect(getPublishCapabilities()).toEqual({
        youtube: { enabled: false },
        tiktok: { enabled: false },
      });
    } finally {
      if (prevYt !== undefined) process.env.PUBLISH_YOUTUBE_SCRIPT = prevYt;
      if (prevTt !== undefined) process.env.PUBLISH_TIKTOK_SCRIPT = prevTt;
    }
  });

  it('loads, saves, updates, and deletes characters cleanly in a private local folder', () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'boong-local-chars-'));
    try {
      const charA = CharacterSchema.parse({
        ...STARTER_CHARACTERS[0],
        id: 'private-host',
        name: 'Private Host',
      });
      const afterSave = saveLocalCharacter(charA, tmpDir);
      expect(afterSave.characters).toHaveLength(1);
      expect(afterSave.characters[0]?.id).toBe('private-host');

      const reloaded = loadLocalCharacters(tmpDir);
      expect(reloaded.configured).toBe(true);
      expect(reloaded.characters).toHaveLength(1);

      const afterDelete = deleteLocalCharacter('private-host', tmpDir);
      expect(afterDelete.characters).toHaveLength(0);
    } finally {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  });

  it('validates local-music prefix extraction and safely ignores path traversal', () => {
    expect(extractLocalMusicFileName('local-music:chill-beat.mp3')).toBe('chill-beat.mp3');
    expect(extractLocalMusicFileName('local-music:../secret.mp3')).toBeNull();
    expect(extractLocalMusicFileName('lofi-daily')).toBeNull();

    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'boong-local-music-'));
    try {
      fs.writeFileSync(path.join(tmpDir, 'bgm_warm.mp3'), Buffer.alloc(1024));
      const res = listLocalMusicTracks(tmpDir);
      expect(res.configured).toBe(true);
      expect(res.tracks).toHaveLength(1);
      expect(res.tracks[0]?.id).toBe('local-music:bgm_warm.mp3');
    } finally {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  });
});
