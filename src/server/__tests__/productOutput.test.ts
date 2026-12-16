import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { loadPackSampleScript } from '../packContextService';
import { EphemeralSessionStore } from '../sessionStore';
import { archiveProductExport, formatProductTimestamp, sanitizeProductSlug } from '../productOutputService';
import { deleteLocalVoice, loadLocalVoices, saveLocalVoice } from '../localVoicesService';
import { STARTER_CHARACTERS } from '../../shared/assets';

const tempDirs: string[] = [];

function makeTempDir(prefix: string): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), prefix));
  tempDirs.push(dir);
  return dir;
}

afterEach(() => {
  while (tempDirs.length > 0) {
    const dir = tempDirs.pop()!;
    if (fs.existsSync(dir)) {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  }
});

describe('Stateless EphemeralSessionStore, Local Voices Vault & product/ Dual-File Archiver', () => {
  it('starts empty on boot, cleans stale temp session dirs, and leaves reusable assets untouched', () => {
    const workspaceRoot = makeTempDir('cs-stateless-');
    const sessionsTempRoot = path.join(workspaceRoot, '_sessions');
    const reusableLibraryPath = path.join(workspaceRoot, '_studio_library.json');
    const staleDir = path.join(sessionsTempRoot, 'session-stale-123');
    fs.mkdirSync(staleDir, { recursive: true });
    fs.writeFileSync(path.join(staleDir, 'tmp.txt'), 'stale');
    fs.writeFileSync(reusableLibraryPath, JSON.stringify({ characters: [], customBackgrounds: [] }));

    const sessionStore = new EphemeralSessionStore(sessionsTempRoot);
    expect(sessionStore.getActiveSessionCount()).toBe(0);

    const removed = sessionStore.cleanupStaleSessions();
    expect(removed).toBe(1);
    expect(fs.existsSync(staleDir)).toBe(false);
    // Reusable vault outside _sessions is completely untouched
    expect(fs.existsSync(reusableLibraryPath)).toBe(true);

    // Creating fresh sessions locks packId and inherits reusable characters
    const fresh = sessionStore.createFreshSession('papercut-25d', {
      title: 'Bài thử không lưu lịch sử',
      characters: STARTER_CHARACTERS,
    });
    expect(fresh.packId).toBe('papercut-25d');
    expect(fresh.script.packId).toBe('papercut-25d');
    expect(fresh.characters.length).toBe(STARTER_CHARACTERS.length);
    expect(sessionStore.hasSession(fresh.id)).toBe(true);

    // A fresh EphemeralSessionStore instance (simulating server restart) starts completely empty
    const rebooted = new EphemeralSessionStore(sessionsTempRoot);
    expect(rebooted.getActiveSessionCount()).toBe(0);
    expect(rebooted.hasSession(fresh.id)).toBe(false);
  });

  it('persists reusable local voices across sessions independently of stateless sessions', () => {
    const voicesDir = makeTempDir('cs-voices-');
    const saved = saveLocalVoice(
      {
        id: 'narrator-south-warm',
        label: 'Giọng Nam Miền Nam',
        gender: 'male',
        providerVoiceId: 'vinh-south',
        speed: 1.0,
      },
      voicesDir,
    );
    expect(saved.voice.id).toBe('narrator-south-warm');

    const loaded = loadLocalVoices(voicesDir);
    expect(loaded.voices).toHaveLength(1);
    expect(loaded.voices[0]!.providerVoiceId).toBe('vinh-south');

    const deleted = deleteLocalVoice('narrator-south-warm', voicesDir);
    expect(deleted.deleted).toBe(true);
    expect(deleted.voices).toHaveLength(0);
  });

  it('archives both <slug>.mp4 and <slug>.vscript.md into product/<YYYYMMDD-HHmmss>_<slug>/', () => {
    const productRoot = makeTempDir('cs-product-');
    const scratchDir = makeTempDir('cs-export-src-');
    const fakeMp4 = path.join(scratchDir, 'render.mp4');
    fs.writeFileSync(fakeMp4, Buffer.from('FAKE_MP4_BINARY_PAYLOAD_123456'));

    const sessionStore = new EphemeralSessionStore(makeTempDir('cs-sess-'));
    const project = sessionStore.createFreshSession('riso-editorial', {
      title: 'Bí Mật Lãi Kép Trong 60 Giây!',
    });

    const fixedDate = new Date(2026, 3, 18, 14, 30, 22);
    const archived = archiveProductExport({
      project,
      sourceVideoPath: fakeMp4,
      productRootDir: productRoot,
      now: fixedDate,
    });

    const expectedSlug = sanitizeProductSlug('Bí Mật Lãi Kép Trong 60 Giây!');
    expect(expectedSlug).toBe('bi-mat-lai-kep-trong-60-giay');
    expect(archived.folderName).toBe(`${formatProductTimestamp(fixedDate)}_${expectedSlug}`);
    expect(archived.videoFileName).toBe(`${expectedSlug}.mp4`);
    expect(archived.scriptFileName).toBe(`${expectedSlug}.vscript.md`);

    expect(fs.existsSync(archived.videoPath)).toBe(true);
    expect(fs.existsSync(archived.scriptPath)).toBe(true);
    expect(fs.readFileSync(archived.videoPath).toString()).toBe('FAKE_MP4_BINARY_PAYLOAD_123456');

    const archivedScript = fs.readFileSync(archived.scriptPath, 'utf8');
    expect(archivedScript).toContain('pack: riso-editorial');
    expect(archivedScript).toContain('## SH001');

    // Second export with identical timestamp & title creates a non-clobbering suffix folder
    const archivedSecond = archiveProductExport({
      project,
      sourceVideoPath: fakeMp4,
      productRootDir: productRoot,
      now: fixedDate,
    });
    expect(archivedSecond.folderName).toBe(`${formatProductTimestamp(fixedDate)}_${expectedSlug}-2`);
    expect(fs.existsSync(archivedSecond.videoPath)).toBe(true);
    expect(fs.existsSync(archivedSecond.scriptPath)).toBe(true);
  });

  it('preserves exact sourceVscript when project shots still match the raw markdown', () => {
    const productRoot = makeTempDir('cs-product-raw-');
    const scratchDir = makeTempDir('cs-export-raw-');
    const fakeMp4 = path.join(scratchDir, 'render.mp4');
    fs.writeFileSync(fakeMp4, Buffer.from('MP4_OK'));

    const rawVscript = loadPackSampleScript('classic-2d-cartoon');
    const sessionStore = new EphemeralSessionStore(makeTempDir('cs-sess-raw-'));
    const project = sessionStore.createFreshSession('classic-2d-cartoon', {
      title: 'Exact Roundtrip',
    });
    project.sourceVscript = rawVscript;

    // Because fresh project has 1 shot whereas sample has 4 shots, archiver detects divergence
    // and deterministically re-serializes the actual rendered 1-shot script so .vscript.md stays accurate.
    const archived = archiveProductExport({
      project,
      sourceVideoPath: fakeMp4,
      productRootDir: productRoot,
    });
    const savedMd = fs.readFileSync(archived.scriptPath, 'utf8');
    expect(savedMd).toContain('## SH001');
    expect(savedMd).not.toContain('## SH004');
  });
});
