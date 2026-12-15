import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { computeDeterministicIdle, generateCharacter, interpolatePose, POSES } from '../../character/poses';
import { buildCharacterView, updateCharacterView } from '../../character/rig';
import { buildPropView } from '../../scene/props';
import { WORLD_PROP_SPECS } from '../../scene/worldScale';
import { ProjectStore, sanitizeProjectId } from '../../server/projectStore';
import { SAMPLE_SCRIPTS_V32 } from '../../styles/topics/sampleScripts';
import {
  BACKGROUND_MANIFEST,
  createStarterProject,
  DEFAULT_SETTINGS,
  PROP_MANIFEST,
  STARTER_CHARACTERS,
  STARTER_SCRIPT,
} from '../assets';
import { createPrng } from '../prng';
import {
  buildCharacterVoiceOptions,
  pickAlternateVoiceForCharacter,
  resolveVoiceForCharacter,
} from '../../renderer/services/ttsClient';
import {
  CharacterSchema,
  CharacterStyleSchema,
  KebabIdSchema,
  ProjectSchema,
  ScriptSchema,
} from '../schemas';
import { buildScriptGuideMarkdown, buildScriptPromptSpec, parseAndValidateScriptJson } from '../scriptSpec';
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

  it('cấm tuyệt đối Math.random, Date.now, performance.now trong src/render, src/scene, src/character, src/styles, src/shared/audio', () => {
    const forbiddenDirs = ['src/render', 'src/scene', 'src/character', 'src/styles', 'src/shared/audio'];
    const forbiddenRegex = /\b(Math\.random|Date\.now|performance\.now)\b/;
    const violations: string[] = [];

    const walk = (absDir: string, relPrefix: string) => {
      if (!fs.existsSync(absDir)) return;
      for (const entry of fs.readdirSync(absDir, { withFileTypes: true })) {
        if (entry.isDirectory()) {
          if (entry.name === '__tests__') continue;
          walk(path.join(absDir, entry.name), `${relPrefix}/${entry.name}`);
          continue;
        }
        if (!entry.name.endsWith('.ts') && !entry.name.endsWith('.tsx')) continue;
        const content = fs.readFileSync(path.join(absDir, entry.name), 'utf8');
        if (forbiddenRegex.test(content)) {
          violations.push(`${relPrefix}/${entry.name}`);
        }
      }
    };

    for (const relDir of forbiddenDirs) {
      walk(path.resolve(process.cwd(), relDir), relDir);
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

describe('Xuất file yêu cầu .txt, Nạp JSON trọn gói, Đồng bộ SCRIPT_JSON_GUIDE.md & Giọng TTS theo giới tính', () => {
  it('SCRIPT_JSON_GUIDE.md trên đĩa khớp từng byte với buildScriptGuideMarkdown() để không bao giờ bị lệch', () => {
    const guidePath = path.resolve(process.cwd(), 'SCRIPT_JSON_GUIDE.md');
    expect(fs.existsSync(guidePath)).toBe(true);
    const diskContent = fs.readFileSync(guidePath, 'utf8');
    expect(diskContent).toBe(buildScriptGuideMarkdown());
  });

  it('tạo file .txt chứa đầy đủ hướng dẫn JSON trọn gói và mẫu JSON tự nạp lại hợp lệ 100%', () => {
    const project = createStarterProject();
    const spec = buildScriptPromptSpec(project, { shotCount: 15, extraNotes: 'Ưu tiên biểu đồ compare' });

    expect(spec).toContain('Số cảnh mục tiêu: 15 cảnh');
    expect(spec).toContain('SH001 đến SH015');
    expect(spec).toContain('minh-nv');
    expect(spec).toContain('studio-board');
    expect(spec).toContain('Ưu tiên biểu đồ compare');

    const jsonStart = spec.indexOf('{\n  "meta"');
    expect(jsonStart).toBeGreaterThan(0);
    const sampleJson = spec.slice(jsonStart);
    const parsed = parseAndValidateScriptJson(sampleJson, project);
    expect(parsed.ok).toBe(true);
    expect(parsed.script?.shots.length).toBe(2);
    expect(parsed.customBackgroundCount).toBeGreaterThanOrEqual(1);
  });

  it('tự động tạo nhân vật (kèm giới tính), bối cảnh custom, đạo cụ custom và chuyển động nhân vật từ 1 file JSON', () => {
    const project = createStarterProject();
    const fullBundle = {
      meta: {
        topic: 'Nguyên lý động cơ điện 1 chiều',
        language: 'vi',
        targetDurationMs: 65000,
        seed: 2027,
      },
      characters: [
        {
          id: 'thay-hung',
          name: 'Thầy Hùng',
          gender: 'male',
          ageGroup: 'adult',
          hairStyle: 'short-neat',
          accessory: 'glasses',
          palette: { shirt: '#1E40AF', pants: '#1E293B' },
        },
        {
          id: 'be-mai',
          name: 'Bé Mai',
          gender: 'female',
          ageGroup: 'young',
          hairStyle: 'ponytail',
        },
      ],
      backgrounds: [
        {
          id: 'phong-thi-nghiem',
          label: 'Phòng thí nghiệm Vật Lý',
          style: 'tech',
          timeOfDay: 'day',
          skyTop: '#0F172A',
          skyBottom: '#1E293B',
          wall: '#162032',
          floor: '#0B1120',
          accent: '#38BDF8',
          subtitle: 'PHÒNG THÍ NGHIỆM',
        },
      ],
      shots: [
        {
          id: 'SH001',
          title: 'Bước vào phòng thí nghiệm',
          backgroundId: 'phong-thi-nghiem',
          characters: [
            {
              characterId: 'thay-hung',
              slot: 'left',
              facing: 'right',
              initialPose: 'talk',
              initialEmotion: 'happy',
              motion: 'walk-in-left',
              startAtMs: 0,
              durationMs: 1200,
            },
            {
              characterId: 'be-mai',
              slot: 'right',
              facing: 'left',
              initialPose: 'idle',
              initialEmotion: 'surprised',
              motion: 'bounce',
            },
          ],
          props: [
            {
              propId: 'nam-cham-dien',
              label: 'NAM CHÂM',
              color: '#EF4444',
              layer: 'mid',
              x: 540,
              y: 860,
              scale: 1,
              motion: 'float',
              startAtMs: 0,
            },
          ],
          lines: [
            { speaker: 'thay-hung', text: 'Chào Mai, hôm nay thầy sẽ giải thích động cơ điện.', emotion: 'happy', pose: 'talk' },
            { speaker: 'be-mai', text: 'Dạ con háo hức lắm ạ!', emotion: 'surprised', pose: 'point' },
            { speaker: 'co-lan-moi', text: 'Cô Lan cũng ghé qua xem thí nghiệm nè!', emotion: 'happy', pose: 'talk' },
          ],
          camera: 'zoom-in',
          transition: 'fade',
        },
      ],
    };

    const fenced = '```json\n' + JSON.stringify(fullBundle) + '\n```';
    const res = parseAndValidateScriptJson(fenced, project);
    expect(res.ok).toBe(true);
    expect(res.createdCharacterIds).toEqual(expect.arrayContaining(['thay-hung', 'be-mai', 'co-lan-moi']));
    expect(res.customBackgroundCount).toBe(1);

    const thayHung = res.characters?.find((c) => c.id === 'thay-hung');
    const beMai = res.characters?.find((c) => c.id === 'be-mai');
    const coLanMoi = res.characters?.find((c) => c.id === 'co-lan-moi');
    expect(thayHung?.gender).toBe('male');
    expect(beMai?.gender).toBe('female');
    expect(coLanMoi?.gender).toBe('female');

    // Kiểm tra từ chối JSON hỏng hoặc trùng mã cảnh
    const dupShots = {
      ...fullBundle,
      shots: [fullBundle.shots[0], fullBundle.shots[0]],
    };
    const badRes = parseAndValidateScriptJson(JSON.stringify(dupShots), project);
    expect(badRes.ok).toBe(false);
    expect(badRes.errors.some((e) => e.includes('SH001'))).toBe(true);
  });

  it('tự động chọn giọng TTS khớp giới tính Nam/Nữ cho cả VieNeu-TTS cục bộ và Gemini', () => {
    const maleChar = generateCharacter({ id: 'anh-nam', name: 'Anh Nam', gender: 'male' }, 101);
    const femaleChar = generateCharacter({ id: 'chi-hoa', name: 'Chị Hoa', gender: 'female' }, 202);

    const localVoices = [
      { id: 'Binh', label: 'Bình (Nam miền Bắc)', source: 'vieneu-local' as const },
      { id: 'Tuyen', label: 'Tuyên (Nam miền Nam)', source: 'vieneu-local' as const },
      { id: 'Ngoc', label: 'Ngọc (Nữ miền Bắc)', source: 'vieneu-local' as const },
      { id: 'Dung', label: 'Dung (Nữ miền Nam)', source: 'vieneu-local' as const },
    ];

    const maleRes = resolveVoiceForCharacter({
      character: maleChar,
      settings: DEFAULT_SETTINGS,
      localVoices,
    });
    const femaleRes = resolveVoiceForCharacter({
      character: femaleChar,
      settings: DEFAULT_SETTINGS,
      localVoices,
    });
    expect(maleRes.localVoice).toBe('Binh');
    expect(femaleRes.localVoice).toBe('Ngoc');
    expect(maleRes.localVoice).not.toBe(femaleRes.localVoice);

    expect(['Puck', 'Charon', 'Fenrir']).toContain(maleRes.geminiVoice);
    expect(['Kore', 'Zephyr']).toContain(femaleRes.geminiVoice);
    expect(maleRes.geminiVoice).not.toBe(femaleRes.geminiVoice);

    const maleOptions = buildCharacterVoiceOptions({
      character: maleChar,
      settings: DEFAULT_SETTINGS,
      localVoices,
    });
    expect(maleOptions[0]?.value).toBe('auto');
    expect(maleOptions[0]?.label).toContain('Bình');
    expect(maleOptions[1]?.value).toBe('Binh');

    // Giữ lại mã giọng tùy chỉnh nếu chưa nằm trong danh sách trả về từ TTS
    const customChar = { ...maleChar, voiceId: 'my-custom-voice' };
    const customOptions = buildCharacterVoiceOptions({
      character: customChar,
      settings: DEFAULT_SETTINGS,
      localVoices,
    });
    expect(customOptions.some((o) => o.value === 'my-custom-voice')).toBe(true);

    // Đổi ngẫu nhiên sang giọng khác khớp giới tính (không trùng giọng đang chọn)
    const altLocal = pickAlternateVoiceForCharacter({
      character: { ...maleChar, voiceId: 'Binh' },
      settings: DEFAULT_SETTINGS,
      localVoices,
    });
    expect(altLocal).toBe('Tuyen');

    const altGemini = pickAlternateVoiceForCharacter({
      character: { ...femaleChar, voiceId: 'Kore' },
      settings: DEFAULT_SETTINGS,
      localVoices: [],
    });
    expect(altGemini).toBe('Zephyr');
  });

  it('hỗ trợ tùy biến nâng cao: đồ vật đa hình khối (objects[]), động vật chạy, Trái Đất & quỹ đạo orbit, nền vũ trụ space', () => {
    const project = createStarterProject();
    const advancedBundle = {
      meta: {
        topic: 'Hệ Mặt Trời & Thế giới động vật chuyển động',
        language: 'vi',
        targetDurationMs: 65000,
        seed: 2028,
      },
      characters: [
        { id: 'co-minh-thu', name: 'Cô Minh Thư', gender: 'female', hairStyle: 'bob' },
      ],
      backgrounds: [
        {
          id: 'khong-gian-sao',
          style: 'space',
          skyTop: '#020617',
          skyBottom: '#0F172A',
          wall: '#1E1B4B',
          floor: '#020617',
          accent: '#38BDF8',
          timeOfDay: 'night',
          subtitle: 'VŨ TRỤ QUAY TRÒN',
        },
      ],
      objects: [
        {
          id: 'hanh-tinh-tim',
          label: 'Hành tinh Tím',
          kind: 'planet',
          primaryColor: '#7C3AED',
          secondaryColor: '#C4B5FD',
          accentColor: '#FBBF24',
          hasRings: true,
        },
        {
          id: 'drone-4-canh',
          label: 'Drone tự ghép',
          kind: 'composite',
          primaryColor: '#38BDF8',
          parts: [
            { shape: 'roundRect', x: 0, y: 0, width: 52, height: 22, cornerRadius: 8, fill: '#334155', stroke: '#0F172A', strokeWidth: 3 },
            { shape: 'line', x: -34, y: -14, points: [-18, 0, 18, 0], stroke: '#38BDF8', strokeWidth: 5, partMotion: 'spin', motionSpeed: 4 },
            { shape: 'line', x: 34, y: -14, points: [-18, 0, 18, 0], stroke: '#38BDF8', strokeWidth: 5, partMotion: 'spin-ccw', motionSpeed: 4 },
            { shape: 'star', x: 0, y: 0, radius: 10, fill: '#FACC15', partMotion: 'pulse' },
          ],
        },
      ],
      shots: [
        {
          id: 'SH001',
          title: 'Trái Đất tự quay & Mặt Trăng quay quỹ đạo',
          backgroundId: 'khong-gian-sao',
          characters: [
            {
              characterId: 'co-minh-thu',
              slot: 'left',
              facing: 'right',
              initialPose: 'point',
              initialEmotion: 'happy',
              motion: 'run-in-left',
              speed: 1.2,
              startAtMs: 0,
            },
          ],
          props: [
            { propId: 'sun', layer: 'mid', x: 540, y: 780, scale: 1.2, motion: 'pulse' },
            {
              propId: 'earth',
              label: 'Trái Đất',
              layer: 'foreground',
              x: 540,
              y: 780,
              scale: 1.1,
              motion: 'orbit',
              orbitCenterX: 540,
              orbitCenterY: 780,
              orbitRadiusX: 240,
              orbitRadiusY: 130,
              orbitStartDeg: 0,
              speed: 1.3,
              selfSpin: true,
            },
            { propId: 'hanh-tinh-tim', layer: 'mid', x: 840, y: 540, scale: 0.9, motion: 'float' },
            {
              propId: 'drone-4-canh',
              layer: 'foreground',
              x: 100,
              y: 1120,
              toX: 980,
              toY: 1040,
              scale: 1,
              motion: 'fly',
              loop: true,
              durationMs: 2400,
            },
            {
              propId: 'cat',
              layer: 'foreground',
              x: 80,
              y: 1360,
              toX: 980,
              toY: 1360,
              scale: 1,
              motion: 'run',
              speed: 1.4,
              loop: true,
            },
            {
              propId: 'rabbit',
              layer: 'foreground',
              x: 240,
              y: 1380,
              toX: 820,
              toY: 1380,
              scale: 0.95,
              motion: 'arc-jump',
              arcHeight: 240,
              loop: true,
            },
          ],
          lines: [
            {
              speaker: 'co-minh-thu',
              text: 'Trái Đất quay quanh Mặt Trời, còn chú mèo và chú thỏ đang chạy nhảy cực kỳ sinh động!',
              emotion: 'happy',
              pose: 'point',
            },
          ],
          camera: 'zoom-in',
          transition: 'fade',
        },
      ],
    };

    const res = parseAndValidateScriptJson(JSON.stringify(advancedBundle), project);
    expect(res.ok).toBe(true);
    expect(res.customBackgroundCount).toBe(1);
    expect(res.customObjectCount).toBe(2);
    expect(res.script?.customObjects).toHaveLength(2);

    const tl = buildTimeline(res.script!, {}, DEFAULT_SETTINGS);
    const state = resolveStateAt(tl, res.script!, res.characters!, 1200);
    expect(state?.customBackground?.style).toBe('space');
    expect(state?.customObjects['drone-4-canh']?.parts).toHaveLength(4);
    expect(state?.customObjects['hanh-tinh-tim']?.hasRings).toBe(true);
  });

  it('hỗ trợ nhân vật người Việt đa lứa tuổi, râu ria và trang phục quen thuộc (áo ba lỗ, quần đùi, dép tổ ong, áo bà ba, áo dài, nón lá, khăn quàng đỏ)', () => {
    const project = createStarterProject();
    const vnBundle = {
      meta: {
        topic: 'Một ngày ở xóm nhỏ Việt Nam',
        language: 'vi',
        targetDurationMs: 64000,
        seed: 2029,
      },
      characters: [
        {
          id: 'chu-bay',
          name: 'Chú Bảy',
          gender: 'male',
          ageGroup: 'middle-aged',
          hairStyle: 'short-neat',
          facialHair: 'mustache',
          topStyle: 'tank-top',
          bottomStyle: 'shorts',
          footwearStyle: 'dep-to-ong',
          shirt: '#F8FAFC',
          pants: '#334155',
          shoes: '#FEF08A',
        },
        {
          id: 'ong-noi',
          name: 'Ông Nội',
          gender: 'male',
          ageGroup: 'senior',
          parts: {
            hairStyle: 'receding',
            facialHair: 'long-beard',
            accessory: 'glasses',
            topStyle: 'ao-ba-ba',
            bottomStyle: 'long-pants',
            footwearStyle: 'dep-to-ong',
          },
          palette: {
            hair: '#CBD5E1',
            shirt: '#78350F',
          },
        },
        {
          id: 'be-ti',
          name: 'Bé Tí',
          gender: 'female',
          ageGroup: 'kid',
          hairStyle: 'pigtails',
          accessory: 'red-scarf',
          topStyle: 'dress-shirt',
          bottomStyle: 'skirt',
          footwearStyle: 'sandals',
        },
        {
          id: 'co-huong',
          name: 'Cô Hương',
          gender: 'female',
          ageGroup: 'young',
          hairStyle: 'long-straight',
          accessory: 'non-la',
          topStyle: 'ao-dai',
          bottomStyle: 'long-pants',
          footwearStyle: 'flip-flops',
        },
      ],
      shots: [
        {
          id: 'SH001',
          title: 'Buổi sáng ở đầu ngõ',
          backgroundId: 'street-cafe',
          characters: [
            { characterId: 'chu-bay', slot: 'left', facing: 'right', initialPose: 'talk', initialEmotion: 'happy' },
            { characterId: 'ong-noi', slot: 'center', facing: 'right', initialPose: 'idle', initialEmotion: 'happy' },
            { characterId: 'be-ti', slot: 'right', facing: 'left', initialPose: 'point', initialEmotion: 'surprised' },
          ],
          props: [],
          lines: [
            { speaker: 'chu-bay', text: 'Sáng nay mát trời quá ông ơi!', emotion: 'happy', pose: 'talk' },
            { speaker: 'ong-noi', text: 'Ừ, bé Tí chuẩn bị đi học nhé cháu!', emotion: 'happy', pose: 'talk' },
            { speaker: 'be-ti', text: 'Dạ con mang khăn quàng đỏ rồi ạ!', emotion: 'surprised', pose: 'point' },
            { speaker: 'co-huong', text: 'Cô Hương mặc áo dài đi dạy học đây!', emotion: 'happy', pose: 'talk' },
          ],
          camera: 'static',
          transition: 'fade',
        },
      ],
    };

    const res = parseAndValidateScriptJson(JSON.stringify(vnBundle), project);
    expect(res.ok).toBe(true);

    const chuBay = res.characters?.find((c) => c.id === 'chu-bay');
    const ongNoi = res.characters?.find((c) => c.id === 'ong-noi');
    const beTi = res.characters?.find((c) => c.id === 'be-ti');
    const coHuong = res.characters?.find((c) => c.id === 'co-huong');

    expect(chuBay?.ageGroup).toBe('middle-aged');
    expect(chuBay?.parts.facialHair).toBe('mustache');
    expect(chuBay?.parts.topStyle).toBe('tank-top');
    expect(chuBay?.parts.bottomStyle).toBe('shorts');
    expect(chuBay?.parts.footwearStyle).toBe('dep-to-ong');

    expect(ongNoi?.ageGroup).toBe('senior');
    expect(ongNoi?.parts.hairStyle).toBe('receding');
    expect(ongNoi?.parts.facialHair).toBe('long-beard');
    expect(ongNoi?.parts.topStyle).toBe('ao-ba-ba');

    expect(beTi?.ageGroup).toBe('kid');
    expect(beTi?.parts.hairStyle).toBe('pigtails');
    expect(beTi?.parts.accessory).toBe('red-scarf');

    expect(coHuong?.parts.topStyle).toBe('ao-dai');
    expect(coHuong?.parts.accessory).toBe('non-la');
    expect(coHuong?.parts.footwearStyle).toBe('flip-flops');

    // Kiểm tra tự sinh tất định theo lứa tuổi kid & senior
    const kidAuto = generateCharacter({ id: 'be-bo', name: 'Bé Bo', gender: 'male', ageGroup: 'kid' }, 505);
    expect(kidAuto.parts.facialHair).toBe('none');
    const seniorAuto = generateCharacter({ id: 'cu-nam', name: 'Cụ Năm', gender: 'male', ageGroup: 'senior' }, 606);
    expect(['#CBD5E1', '#E2E8F0', '#94A3B8', '#D1D5DB']).toContain(seniorAuto.palette.hair);
  });
});

describe('Hệ thống Đa phong cách Nhân vật (rigStyle), Viền Sticker, Đạo cụ phát sáng & Kịch bản Điện lực 2.5D', () => {
  it('tương thích ngược mặc định rigStyle="classic" và dựng thành công cả 4 phong cách hoạt hình kèm stickerOutline', () => {
    const legacyChar = CharacterSchema.parse({
      ...STARTER_CHARACTERS[0],
      rigStyle: undefined,
    });
    expect(legacyChar.rigStyle).toBe('classic');

    for (const rigStyle of CharacterStyleSchema.options) {
      const char = generateCharacter(
        {
          id: `test-${rigStyle}`,
          name: `Test ${rigStyle}`,
          gender: 'male',
          rigStyle,
          stickerOutline: rigStyle === 'stick-sticker' || rigStyle === 'chibi',
          topStyle: rigStyle === 'stick-sticker' ? 'royal-guard' : 'inventor-vest',
          accessory: rigStyle === 'stick-sticker' ? 'bearskin-hat' : 'goggles',
        },
        404,
      );
      expect(char.rigStyle).toBe(rigStyle);

      const rig = buildCharacterView(char);
      expect(rig.root.children.length).toBeGreaterThanOrEqual(2);
      updateCharacterView(rig, {
        pose: 'point',
        emotion: 'happy',
        mouthShape: 'medium',
        timeMs: 1200,
        isSpeaking: true,
        facing: 'right',
      });
      rig.root.destroy({ children: true });
    }
  });

  it('đăng ký và dựng đầy đủ 7 đạo cụ khoa học/lịch sử mới (kèm glow & stickerOutline) và 2 bối cảnh mới', () => {
    const newBgIds = ['palace-hall', 'inventor-workshop'];
    for (const bgId of newBgIds) {
      expect(BACKGROUND_MANIFEST.some((b) => b.id === bgId)).toBe(true);
    }

    const newPropIds = [
      'amber-spark',
      'leyden-jar',
      'volta-pile',
      'coil-generator',
      'steam-engine',
      'transformer-box',
      'palace-pedestal',
    ];
    for (const propId of newPropIds) {
      expect(PROP_MANIFEST.some((p) => p.id === propId)).toBe(true);
      expect(WORLD_PROP_SPECS[propId]).toBeDefined();

      const view = buildPropView(propId, {
        timeSec: 1.25,
        glow: true,
        glowColor: '#38BDF8',
        stickerOutline: true,
      });
      expect(view.children.length).toBeGreaterThanOrEqual(2);
      view.destroy({ children: true });
    }
  });

  it('parseAndValidateScriptJson bảo toàn rigStyle/stickerOutline và glow/stickerOutline đạo cụ, đồng thời kích hoạt kịch bản mẫu Điện lực Stick-Sticker', () => {
    const project = createStarterProject();
    const elecSample = SAMPLE_SCRIPTS_V32.find((s) => s.id === 'sample-electricity-shorts');
    expect(elecSample).toBeDefined();
    expect(elecSample?.recommendedCharacters?.length).toBeGreaterThanOrEqual(2);
    expect(elecSample?.recommendedCharacters?.every((c) => c.rigStyle === 'stick-sticker')).toBe(true);

    const bundle = {
      ...elecSample!.script,
      characters: [
        {
          id: 'nha-phat-minh',
          name: 'Nhà phát minh',
          gender: 'male',
          rigStyle: 'stick-sticker',
          stickerOutline: true,
          topStyle: 'lab-coat',
          accessory: 'spark-hair',
        },
        {
          id: 'linh-hoang-gia',
          name: 'Lính Hoàng gia',
          gender: 'male',
          rigStyle: 'chibi',
          stickerOutline: false,
          topStyle: 'royal-cape',
          accessory: 'crown',
        },
      ],
    };

    const parsed = parseAndValidateScriptJson(JSON.stringify(bundle), project);
    expect(parsed.ok, parsed.errors.join('; ')).toBe(true);
    const inv = parsed.characters?.find((c) => c.id === 'nha-phat-minh');
    const guard = parsed.characters?.find((c) => c.id === 'linh-hoang-gia');
    expect(inv?.rigStyle).toBe('stick-sticker');
    expect(inv?.stickerOutline).toBe(true);
    expect(inv?.parts.topStyle).toBe('lab-coat');
    expect(inv?.parts.accessory).toBe('spark-hair');
    expect(guard?.rigStyle).toBe('chibi');
    expect(guard?.parts.topStyle).toBe('royal-cape');
    expect(guard?.parts.accessory).toBe('crown');

    const glowingProp = parsed.script?.shots
      .flatMap((s) => s.props)
      .find((p) => p.propId === 'leyden-jar' && p.glow === true);
    expect(glowingProp).toBeDefined();
    expect(glowingProp?.stickerOutline).toBe(true);
  });
});


