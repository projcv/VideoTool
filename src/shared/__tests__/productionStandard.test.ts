import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { buildThreeScene } from '../../scene/threeScenes';
import { createStarterProject, DEFAULT_SETTINGS, STARTER_CHARACTERS } from '../assets';
import {
  auditProductionStandards,
  buildEpisodeMarkdown,
  buildReviewLogMarkdown,
  buildShotPlanMarkdown,
} from '../productionStandard';
import { DEFAULT_PROJECT_STYLE, type Script } from '../schemas';
import { buildScriptPromptSpec } from '../scriptSpec';
import { buildSrt, buildTimeline } from '../timeline';
import { normalizeVietnameseForTts } from '../viNormalizer';

describe('Bộ skill cartoon-studio-production gắn trực tiếp vào dự án', () => {
  it('nhúng file skill chuẩn tại .agents/skills/cartoon-studio-production/SKILL.md và tài liệu docs/', () => {
    const skillPath = path.resolve(process.cwd(), '.agents/skills/cartoon-studio-production/SKILL.md');
    const docPath = path.resolve(process.cwd(), 'docs/CARTOON_STUDIO_PRODUCTION.md');
    expect(fs.existsSync(skillPath)).toBe(true);
    expect(fs.existsSync(docPath)).toBe(true);
    const skillContent = fs.readFileSync(skillPath, 'utf8');
    expect(skillContent).toContain('name: cartoon-studio-production');
    expect(skillContent).toContain('Bốn Luật Đạo diễn');
  });

  it('áp dụng bản đồ phát âm TTS (Boong -> Bong) chỉ cho chuỗi TTS và giữ nguyên chính tả gốc trên phụ đề SRT', () => {
    const original = 'Chào mừng đến với kênh Boong Kể Chuyện tập 2!';
    const ttsText = normalizeVietnameseForTts(original, { Boong: 'Bong' });
    expect(ttsText).toContain('Bong');
    expect(ttsText).not.toContain('Boong');

    const project = createStarterProject();
    const customScript: Script = {
      ...project.script,
      shots: [
        {
          ...project.script.shots[0]!,
          lines: [
            {
              speaker: project.characters[0]!.id,
              text: original,
              emotion: 'happy',
              pose: 'talk',
            },
          ],
        },
      ],
    };
    const tl = buildTimeline(customScript, {}, DEFAULT_SETTINGS);
    const srt = buildSrt(tl, project.characters);
    expect(srt).toContain('Boong Kể Chuyện');
    expect(srt).not.toContain('Bong Kể Chuyện');
  });

  it('kiểm định 4 Luật Đạo diễn: phát hiện lặp >=3 cảnh tĩnh (Luật 4), diễn xuất bounce khi buồn (Mục 8) và đạt chuẩn khi bật 3D + AutoDirect', () => {
    const baseShot = createStarterProject().script.shots[0]!;
    const flatScript: Script = {
      meta: { topic: 'Kiểm thử 4 Luật', language: 'vi', targetDurationMs: 25000, seed: 99 },
      customBackgrounds: [],
      customObjects: [],
      shots: [
        {
          ...baseShot,
          id: 'SH001',
          backgroundId: 'street',
          props: [],
          explainer: undefined,
          camera: 'static',
          shotSize: 'wide',
          cameraAngle: 'eye-level',
          characters: [
            {
              characterId: STARTER_CHARACTERS[0]!.id,
              slot: 'center',
              facing: 'right',
              initialPose: 'idle',
              initialEmotion: 'sad',
              scale: 1,
              motion: 'bounce',
              startAtMs: 0,
            },
          ],
          lines: [
            {
              speaker: STARTER_CHARACTERS[0]!.id,
              text: 'Hôm nay trời mưa buồn quá.',
              emotion: 'sad',
              pose: 'idle',
            },
          ],
        },
        {
          ...baseShot,
          id: 'SH002',
          backgroundId: 'street',
          props: [],
          explainer: undefined,
          camera: 'static',
          shotSize: 'wide',
          cameraAngle: 'eye-level',
        },
        {
          ...baseShot,
          id: 'SH003',
          backgroundId: 'street',
          props: [],
          explainer: undefined,
          camera: 'static',
          shotSize: 'wide',
          cameraAngle: 'eye-level',
        },
      ],
    };

    const tl = buildTimeline(flatScript, {}, DEFAULT_SETTINGS);
    const auditStandard = auditProductionStandards({
      script: flatScript,
      characters: STARTER_CHARACTERS,
      timeline: tl,
      style: { ...DEFAULT_PROJECT_STYLE, sceneQuality: 'standard', autoDirect: false },
      profileId: 'boong-storytelling',
    });

    expect(auditStandard.items.find((i) => i.id === 'law-2-living-world')?.severity).toBe('warning');
    expect(auditStandard.items.find((i) => i.id === 'law-3-three-layer-depth')?.severity).toBe('warning');
    expect(auditStandard.items.find((i) => i.id === 'law-4-multi-angle')?.severity).toBe('warning');
    expect(auditStandard.items.find((i) => i.id === 'law-acting-grounded')?.severity).toBe('warning');

    // Khi bật 3D Chiều sâu + AutoDirect
    const auditEnhanced = auditProductionStandards({
      script: flatScript,
      characters: STARTER_CHARACTERS,
      timeline: tl,
      style: { ...DEFAULT_PROJECT_STYLE, sceneQuality: 'enhanced', autoDirect: true },
      profileId: 'boong-storytelling',
    });
    expect(auditEnhanced.items.find((i) => i.id === 'law-2-living-world')?.severity).toBe('pass');
    expect(auditEnhanced.items.find((i) => i.id === 'law-3-three-layer-depth')?.severity).toBe('pass');
    expect(auditEnhanced.items.find((i) => i.id === 'law-4-multi-angle')?.severity).toBe('pass');
  });

  it('xuất đúng mẫu Phụ lục E (episode.md, shot-plan.md, review-log.md) và bơm 4 Luật vào prompt .txt', () => {
    const project = createStarterProject();
    project.settings.productionProfileId = 'boong-storytelling';
    const tl = buildTimeline(project.script, {}, project.settings);

    const episodeMd = buildEpisodeMarkdown(project, tl);
    const shotPlanMd = buildShotPlanMarkdown(project, tl);
    const reviewMd = buildReviewLogMarkdown({
      project,
      timeline: tl,
      entries: [{ shotId: 'SH001', status: 'pass', note: 'Khung hình rõ 3 lớp' }],
      checklist: {
        readableWithoutAudio: true,
        threeLayersClear: true,
        variedCompositions: true,
        scaleConsistent: true,
        lightingDistinct: true,
      },
    });
    const promptTxt = buildScriptPromptSpec(project, { shotCount: 8 });

    expect(episodeMd).toContain('boong-storytelling');
    expect(shotPlanMd).toContain('| ID | Thời gian / frame | Câu thoại | Hình ảnh bắt buộc');
    expect(shotPlanMd).toContain('SH001');
    expect(reviewMd).toContain('Danh sách kiểm tra Contact Sheet (Phụ lục E.6)');
    expect(reviewMd).toContain('| SH001 | Contact Sheet');
    expect(promptTxt).toContain('BỐN LUẬT ĐẠO DIỄN & CHUẨN SẢN XUẤT BẮT BUỘC');
    expect(promptTxt).toContain('Boong');
  });

  it('cảnh ngoại cảnh 3D (Luật 2 & Luật 3) dựng lớp Thế giới sống animables và Khung tiền cảnh parallax tất định', () => {
    const built = buildThreeScene({
      backgroundId: 'street',
      timeOfDay: 'day',
      seed: 2026,
      includeForegroundDesk: false,
      maxAnisotropy: 1,
      enableShadows: false,
    });
    // Có ít nhất 2 animables sống (người nền + chim bay + hạt khí quyển + tán lá tiền cảnh)
    expect(built.animables.length).toBeGreaterThanOrEqual(2);
    expect(built.fgGroup.children.length).toBeGreaterThanOrEqual(2);
    // Cập nhật animation tại nhiều mốc thời gian không lỗi
    for (const anim of built.animables) {
      anim.update(0);
      anim.update(2.5);
    }
    built.dispose();
  });

  it('không còn dùng Noto Serif / Georgia thiếu dấu tiếng Việt trong theme sơ đồ và nhúng đủ rule 85–220 từ/phút + mở đầu giới thiệu + kết thúc đăng ký kênh', async () => {
    const { DIAGRAM_MATH_EXPLAINER_THEME } = await import('../../styles/looks/diagramMath');
    const { CROSSHATCH_EXPLAINER_THEME } = await import('../../styles/looks/crosshatch');
    const { parseAndValidateScriptJson } = await import('../scriptSpec');

    expect(DIAGRAM_MATH_EXPLAINER_THEME.fontUi).toContain('Be Vietnam Pro');
    expect(DIAGRAM_MATH_EXPLAINER_THEME.fontUi).not.toMatch(/Noto Serif|Georgia/i);
    expect(CROSSHATCH_EXPLAINER_THEME.fontUi).toContain('Be Vietnam Pro');
    expect(CROSSHATCH_EXPLAINER_THEME.fontUi).not.toMatch(/Noto Serif|Georgia/i);

    const project = createStarterProject();
    const promptTxt = buildScriptPromptSpec(project, { shotCount: 10 });
    expect(promptTxt).toContain('85–220 từ/phút');
    expect(promptTxt).toContain('mở đầu giới thiệu');
    expect(promptTxt).toContain('đăng ký kênh để đón xem tập mới nhất');

    const tl = buildTimeline(project.script, {}, project.settings);
    const starterAudit = auditProductionStandards({
      script: project.script,
      characters: project.characters,
      timeline: tl,
      style: project.style,
      profileId: 'general-shorts',
    });
    expect(starterAudit.items.find((i) => i.id === 'law-pacing-wpm')?.severity).toBe('pass');
    expect(starterAudit.items.find((i) => i.id === 'law-intro-outro-structure')?.severity).toBe('pass');

    // Cảnh báo khi kịch bản thiếu CTA đăng ký kênh ở cảnh kết và nói quá nhanh (> 220 từ/phút)
    const rushedBundle = {
      meta: { topic: 'Thử nghiệm tốc độ nói', language: 'vi', targetDurationMs: 15000, seed: 42 },
      shots: [
        {
          ...project.script.shots[0]!,
          id: 'SH001',
          lines: [
            {
              speaker: 'minh-nv',
              text: 'Đây là đoạn thoại thử nghiệm rất dài được nhồi rất nhiều từ ngữ liên tục không nghỉ để kiểm tra hệ thống cảnh báo tốc độ nói vượt quá ngưỡng hai trăm hai mươi từ trên phút.',
              emotion: 'neutral',
              pose: 'talk',
            },
          ],
        },
        {
          ...project.script.shots[1]!,
          id: 'SH002',
          lines: [
            {
              speaker: 'lan-nv',
              text: 'Đoạn thứ hai cũng tiếp tục nhồi thêm thật nhiều từ ngữ nữa để tổng số từ trong mười lăm giây vượt xa mức tối đa cho phép khiến giọng đọc bị gấp gáp khó nghe.',
              emotion: 'neutral',
              pose: 'talk',
            },
          ],
        },
        {
          ...project.script.shots[2]!,
          id: 'SH003',
          lines: [
            {
              speaker: 'minh-nv',
              text: 'Kết thúc video ở đây mà không hề nhắc gì tới việc theo dõi hay bấm nút nào cả.',
              emotion: 'happy',
              pose: 'talk',
            },
          ],
        },
      ],
    };

    const validated = parseAndValidateScriptJson(JSON.stringify(rushedBundle), project);
    expect(validated.ok).toBe(true);
    expect(validated.warnings.some((w) => w.includes('85–220 từ/phút'))).toBe(true);
    expect(validated.warnings.some((w) => w.includes('đăng ký kênh'))).toBe(true);
  });
});

