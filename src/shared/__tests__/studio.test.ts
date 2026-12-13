import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { computeDeterministicIdle, generateCharacter, interpolatePose, POSES } from '../../character/poses';
import { ProjectStore, sanitizeProjectId } from '../../server/projectStore';
import { createStarterProject, DEFAULT_SETTINGS, STARTER_CHARACTERS, STARTER_SCRIPT } from '../assets';
import { createPrng } from '../prng';
import { CharacterSchema, KebabIdSchema, ProjectSchema, ScriptSchema } from '../schemas';
import { buildSrt, buildTimeline, mouthShapeAt, resolveStateAt } from '../timeline';
import { normalizeVietnameseForTts } from '../viNormalizer';
import { computeRmsEnvelope, encodePcm16ToWav, parseWavHeader } from '../wav';

describe('Bước 1 — Zod schemas & Seeded PRNG & Quy tắc tất định', () => {
  it('chấp nhận mã kebab-case hợp lệ và từ chối chữ hoa / dấu cách', () => {
    expect(KebabIdSchema.safeParse('living-room').success).toBe(true);
    expect(KebabIdSchema.safeParse('nhan-vat-01').success).toBe(true);
    expect(KebabIdSchema.safeParse('LivingRoom').success).toBe(false);
    expect(KebabIdSchema.safeParse('phong khach').success).toBe(false);
    expect(KebabIdSchema.safeParse('../evil').success).toBe(false);
  });

  it('kiểm chứng thành công CharacterSchema, ScriptSchema, ProjectSchema mẫu và báo lỗi bản sai', () => {
    expect(CharacterSchema.safeParse(STARTER_CHARACTERS[0]).success).toBe(true);
    expect(ScriptSchema.safeParse(STARTER_SCRIPT).success).toBe(true);
    expect(ProjectSchema.safeParse(createStarterProject()).success).toBe(true);

    // Sai định dạng mã cảnh
    const badScript = {
      ...STARTER_SCRIPT,
      shots: [{ ...STARTER_SCRIPT.shots[0], id: 'SHOT_1' }],
    };
    expect(ScriptSchema.safeParse(badScript).success).toBe(false);
  });

  it('PRNG cùng hạt giống luôn sinh cùng một dãy số giống hệt nhau', () => {
    const a = createPrng(2026);
    const b = createPrng(2026);
    const seqA = Array.from({ length: 20 }, () => a.next());
    const seqB = Array.from({ length: 20 }, () => b.next());
    expect(seqA).toEqual(seqB);
  });

  it('cấm tuyệt đối Math.random, Date.now, performance.now trong src/render, src/scene, src/character', () => {
    const forbiddenDirs = ['src/render', 'src/scene', 'src/character'];
    const forbiddenRegex = /\b(Math\.random|Date\.now|performance\.now)\b/;
    const violations: string[] = [];

    for (const relDir of forbiddenDirs) {
      const absDir = path.resolve(process.cwd(), relDir);
      if (!fs.existsSync(absDir)) continue;
      for (const file of fs.readdirSync(absDir)) {
        if (!file.endsWith('.ts') && !file.endsWith('.tsx')) continue;
        const content = fs.readFileSync(path.join(absDir, file), 'utf8');
        if (forbiddenRegex.test(content)) {
          violations.push(`${relDir}/${file}`);
        }
      }
    }

    expect(violations).toEqual([]);
  });
});

describe('Bước 2 — Lưu trữ dự án an toàn & chặn path traversal', () => {
  it('từ chối tên dự án chứa path traversal ../evil', () => {
    expect(() => sanitizeProjectId('../evil')).toThrow();
    expect(() => sanitizeProjectId('a/b')).toThrow();
    expect(sanitizeProjectId('Lương 10 Triệu')).toBe('luong-10-trieu');
  });

  it('tạo, mở, ghi nguyên tử và báo lỗi dễ đọc khi script.json bị hỏng', () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'cartoon-studio-test-'));
    try {
      const store = new ProjectStore(tmpDir);
      const created = store.createProject('Kiem thu du an');
      const opened = store.openProject(created.id);
      expect(opened.id).toBe(created.id);
      expect(fs.existsSync(path.join(tmpDir, created.id, 'audio'))).toBe(true);
      expect(fs.existsSync(path.join(tmpDir, created.id, 'cache'))).toBe(true);

      // Ghi hỏng script.json -> phải ném lỗi dễ đọc thay vì crash khó hiểu
      fs.writeFileSync(path.join(tmpDir, created.id, 'script.json'), '{broken json');
      expect(() => store.openProject(created.id)).toThrow(/script\.json bị hỏng JSON/);
    } finally {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  });
});

describe('Bước 4 — Chuẩn hóa tiếng Việt & đọc header WAV + RMS envelope', () => {
  it('chuẩn hóa chính xác số tiền, phần trăm, ngày tháng, đơn vị và viết tắt', () => {
    expect(normalizeVietnameseForTts('Lương 10tr ở TP.HCM')).toContain('mười triệu');
    expect(normalizeVietnameseForTts('Lương 10tr ở TP.HCM')).toContain('Thành phố Hồ Chí Minh');
    expect(normalizeVietnameseForTts('Lãi suất 7,5% mỗi năm')).toContain('bảy phẩy năm phần trăm');
    expect(normalizeVietnameseForTts('Căn hộ 50m2 giá 2,5 tỷ')).toContain('năm mươi mét vuông');
    expect(normalizeVietnameseForTts('Ngày 15/08/2026')).toContain('mười lăm tháng tám năm hai nghìn không trăm hai mươi sáu');
    expect(normalizeVietnameseForTts('Chi tiêu 500k VND')).toContain('năm trăm nghìn việt nam đồng');
  });

  it('đo chính xác thời lượng thực từ header WAV và tính đường bao RMS', () => {
    const sampleRate = 24000;
    const samples = new Int16Array(sampleRate * 2); // Đúng 2.000 giây
    for (let i = 0; i < samples.length; i += 1) {
      samples[i] = Math.round(Math.sin((2 * Math.PI * 440 * i) / sampleRate) * 16000);
    }
    const wav = encodePcm16ToWav(samples, sampleRate);
    const info = parseWavHeader(wav);
    expect(info.durationMs).toBe(2000);
    expect(info.sampleRate).toBe(24000);

    const { envelope } = computeRmsEnvelope(wav, 33);
    expect(envelope.length).toBeGreaterThan(55);
  });
});

describe('Bước 5 & 7 — Nhân vật tất định, nội suy tư thế, Timeline & SRT', () => {
  it('generateCharacter cùng seed cho ra JSON giống hệt nhau', () => {
    const c1 = generateCharacter({ id: 'nam-test', name: 'Nam' }, 777);
    const c2 = generateCharacter({ id: 'nam-test', name: 'Nam' }, 777);
    expect(c1).toEqual(c2);
  });

  it('interpolatePose tại t=0 bằng poseA và tại t=1 bằng poseB', () => {
    expect(interpolatePose(POSES.idle, POSES.point, 0)).toEqual(POSES.idle);
    expect(interpolatePose(POSES.idle, POSES.point, 1)).toEqual(POSES.point);
  });

  it('lịch chớp mắt tất định giống hệt nhau giữa 2 lần chạy', () => {
    const r1 = Array.from({ length: 100 }, (_, i) => computeDeterministicIdle(1042, i * 60).isBlinking);
    const r2 = Array.from({ length: 100 }, (_, i) => computeDeterministicIdle(1042, i * 60).isBlinking);
    expect(r1).toEqual(r2);
  });

  it('mouthShapeAt đơn điệu tăng theo ngưỡng biên độ', () => {
    const env = [0.02, 0.15, 0.35, 0.6, 0.9];
    expect(mouthShapeAt(env, 0, 33)).toBe('closed');
    expect(mouthShapeAt(env, 33, 33)).toBe('small');
    expect(mouthShapeAt(env, 66, 33)).toBe('medium');
    expect(mouthShapeAt(env, 99, 33)).toBe('round');
    expect(mouthShapeAt(env, 132, 33)).toBe('wide');
  });

  it('buildTimeline khớp tổng thời lượng, khung hình nguyên, cảnh báo <60s và xuất SRT chính xác', () => {
    const shortScript = {
      ...STARTER_SCRIPT,
      shots: STARTER_SCRIPT.shots.slice(0, 1),
    };
    const tl = buildTimeline(shortScript, {}, DEFAULT_SETTINGS);
    expect(tl.warnings.some((w) => w.code === 'TOO_SHORT_UNDER_60S')).toBe(true);
    expect(Number.isInteger(tl.totalFrames)).toBe(true);
    expect(tl.shots[0]!.endMs).toBe(tl.totalDurationMs);

    const st1 = resolveStateAt(tl, shortScript, STARTER_CHARACTERS, 500);
    const st2 = resolveStateAt(tl, shortScript, STARTER_CHARACTERS, 500);
    expect(st1).toEqual(st2);

    const srt = buildSrt(tl, STARTER_CHARACTERS);
    expect(srt).toContain('00:00:00,');
    expect(srt).toContain('Anh Minh:');
  });
});

describe('Giải thích nguyên lý — Vật thể chuyển động, Sơ đồ động & Cảnh thuần thuyết minh (0 nhân vật)', () => {
  it('hỗ trợ cảnh 0 nhân vật với sơ đồ nguyên lý, đạo cụ chuyển động và vẫn giải mã đúng tên người thuyết minh', () => {
    const narratorShot = STARTER_SCRIPT.shots.find((s) => s.characters.length === 0 && s.explainer);
    expect(narratorShot).toBeDefined();

    const parsed = ScriptSchema.parse(STARTER_SCRIPT);
    const tl = buildTimeline(parsed, {}, DEFAULT_SETTINGS);
    const narratorIdx = parsed.shots.findIndex((s) => s.id === narratorShot!.id);
    const shotTiming = tl.shots[narratorIdx]!;
    const state = resolveStateAt(tl, parsed, STARTER_CHARACTERS, shotTiming.startMs + 300);

    expect(state).not.toBeNull();
    expect(state!.characters).toHaveLength(0);
    expect(state!.shot.explainer?.type).toBe('bar-chart');
    expect(state!.activeSpeakerName).toBe('Anh Minh');
  });

  it('xác thực chính xác đạo cụ động move-to/spin và cả 4 loại đồ họa giải thích nguyên lý', () => {
    const explainerTypes = ['counter', 'bar-chart', 'flow-steps', 'compare'] as const;
    for (const type of explainerTypes) {
      const sampleScript = {
        meta: { topic: 'Nguyên lý hoạt động', language: 'vi' as const, targetDurationMs: 62000, seed: 42 },
        shots: [
          {
            id: 'SH001',
            title: `Thử nghiệm ${type}`,
            backgroundId: 'studio-board',
            characters: [],
            props: [
              { propId: 'gear', layer: 'mid' as const, x: 240, y: 800, scale: 1, motion: 'spin' as const, startAtMs: 0 },
              {
                propId: 'coin-stack',
                layer: 'foreground' as const,
                x: 240,
                y: 960,
                toX: 820,
                toY: 960,
                scale: 1,
                motion: 'move-to' as const,
                startAtMs: 250,
              },
            ],
            explainer: {
              type,
              title: 'Minh họa cơ chế',
              unit: '%',
              items: [
                { label: 'Mục A', value: 40, color: '#38BDF8' },
                { label: 'Mục B', value: 60, color: '#22C55E' },
              ],
            },
            lines: [
              {
                speaker: 'minh-nv',
                text: 'Đây là cảnh thuyết minh thuần đồ họa không cần nhân vật trên màn hình.',
                emotion: 'neutral' as const,
                pose: 'talk' as const,
              },
            ],
            camera: 'static' as const,
            transition: 'fade' as const,
          },
        ],
      };
      expect(ScriptSchema.safeParse(sampleScript).success).toBe(true);
    }
  });
});
