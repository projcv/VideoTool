import { GoogleGenAI, Type } from '@google/genai';
import { BACKGROUND_IDS, PROP_IDS } from '../shared/assets';
import {
  CameraMoveSchema,
  CharacterSlotSchema,
  EmotionSchema,
  ExplainerTypeSchema,
  PoseSchema,
  PropMotionSchema,
  ScriptSchema,
  TransitionSchema,
  type Character,
  type Script,
} from '../shared/schemas';
import { estimateLineDurationMs } from '../shared/timeline';
import { defaultSceneRegistry, buildScenePromptContextSummary } from '../scene3d';
import {
  buildPackAssetCatalog,
  formatAssetCatalogForPrompt,
  getDefaultPack,
  getPackById,
  type BuildPackAssetCatalogOptions,
  type PackId,
} from '../packs';
import { loadPackSkillMarkdown } from './packContextService';

const DEFAULT_SCRIPT_MODEL = 'gemini-4-hydrogen';

let sharedAi: GoogleGenAI | null = null;

function getAiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error('Chưa cấu hình GEMINI_API_KEY trên máy chủ (kiểm tra Settings > Secrets).');
  }
  if (!sharedAi) {
    sharedAi = new GoogleGenAI({
      apiKey,
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build',
        },
      },
    });
  }
  return sharedAi;
}

/** Xây dựng JSON Schema structured output cho Gemini API theo đúng ScriptSchema */
function buildGeminiScriptResponseSchema(characterIds: string[]) {
  return {
    type: Type.OBJECT,
    required: ['meta', 'shots'],
    properties: {
      meta: {
        type: Type.OBJECT,
        required: ['topic', 'language', 'targetDurationMs', 'seed'],
        properties: {
          topic: { type: Type.STRING },
          language: { type: Type.STRING, enum: ['vi'] },
          targetDurationMs: { type: Type.INTEGER },
          seed: { type: Type.INTEGER },
        },
      },
      shots: {
        type: Type.ARRAY,
        items: {
          type: Type.OBJECT,
          required: ['id', 'title', 'backgroundId', 'characters', 'props', 'lines', 'camera', 'transition'],
          properties: {
            id: { type: Type.STRING, description: 'Mã cảnh dạng SH001, SH002...' },
            title: { type: Type.STRING },
            backgroundId: { type: Type.STRING, enum: Array.from(new Set([...BACKGROUND_IDS, ...defaultSceneRegistry.listIds()])) },
            camera: { type: Type.STRING, enum: CameraMoveSchema.options },
            transition: { type: Type.STRING, enum: TransitionSchema.options },
            characters: {
              type: Type.ARRAY,
              description: 'Danh sách 0..3 nhân vật. Để mảng rỗng [] cho cảnh bảng giải thích nguyên lý chỉ có thuyết minh.',
              items: {
                type: Type.OBJECT,
                required: ['characterId', 'slot', 'facing', 'initialPose', 'initialEmotion'],
                properties: {
                  characterId: { type: Type.STRING, enum: characterIds },
                  slot: { type: Type.STRING, enum: CharacterSlotSchema.options },
                  facing: { type: Type.STRING, enum: ['left', 'right'] },
                  initialPose: { type: Type.STRING, enum: PoseSchema.options },
                  initialEmotion: { type: Type.STRING, enum: EmotionSchema.options },
                },
              },
            },
            props: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                required: ['propId', 'layer', 'x', 'y', 'scale'],
                properties: {
                  propId: { type: Type.STRING, enum: PROP_IDS },
                  layer: { type: Type.STRING, enum: ['mid', 'foreground'] },
                  x: { type: Type.NUMBER },
                  y: { type: Type.NUMBER },
                  scale: { type: Type.NUMBER },
                  motion: { type: Type.STRING, enum: PropMotionSchema.options },
                  toX: { type: Type.NUMBER },
                  toY: { type: Type.NUMBER },
                  startAtMs: { type: Type.INTEGER },
                },
              },
            },
            explainer: {
              type: Type.OBJECT,
              description: 'Tùy chọn: khối đồ họa động giải thích nguyên lý (bộ đếm, biểu đồ cột, sơ đồ luồng, so sánh 2 vế).',
              required: ['type', 'title', 'items'],
              properties: {
                type: { type: Type.STRING, enum: ExplainerTypeSchema.options },
                title: { type: Type.STRING },
                unit: { type: Type.STRING },
                items: {
                  type: Type.ARRAY,
                  items: {
                    type: Type.OBJECT,
                    required: ['label', 'value'],
                    properties: {
                      label: { type: Type.STRING },
                      value: { type: Type.NUMBER },
                      color: { type: Type.STRING, description: 'Mã màu hex dạng #38BDF8' },
                    },
                  },
                },
              },
            },
            lines: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                required: ['speaker', 'text', 'emotion', 'pose'],
                properties: {
                  speaker: { type: Type.STRING, enum: characterIds },
                  text: { type: Type.STRING },
                  emotion: { type: Type.STRING, enum: EmotionSchema.options },
                  pose: { type: Type.STRING, enum: PoseSchema.options },
                },
              },
            },
          },
        },
      },
    },
  };
}

/** Kiểm tra chéo ID tài nguyên và ước lượng thời lượng so với mục tiêu */
export function validateScriptAgainstLibrary(
  script: Script,
  allowedCharacterIds: string[],
  minTargetSeconds: number,
): string[] {
  const errors: string[] = [];
  const bgSet = new Set([...BACKGROUND_IDS, ...defaultSceneRegistry.listIds()]);
  const propSet = new Set(PROP_IDS);
  const charSet = new Set(allowedCharacterIds);

  let estimatedMs = 0;

  script.shots.forEach((shot, idx) => {
    const expectedCode = `SH${String(idx + 1).padStart(3, '0')}`;
    if (shot.id !== expectedCode) {
      errors.push(`Cảnh thứ ${idx + 1} phải có mã ${expectedCode} thay vì ${shot.id}`);
    }
    if (!bgSet.has(shot.backgroundId)) {
      errors.push(`Cảnh ${shot.id}: backgroundId "${shot.backgroundId}" không có trong thư viện`);
    }
    const presentChars = new Set(shot.characters.map((c) => c.characterId));
    for (const c of shot.characters) {
      if (!charSet.has(c.characterId)) {
        errors.push(`Cảnh ${shot.id}: nhân vật "${c.characterId}" không hợp lệ`);
      }
    }
    for (const p of shot.props) {
      if (!propSet.has(p.propId)) {
        errors.push(`Cảnh ${shot.id}: đạo cụ "${p.propId}" không có trong thư viện`);
      }
    }
    let shotMs = 520;
    shot.lines.forEach((line, lIdx) => {
      if (!charSet.has(line.speaker)) {
        errors.push(`Cảnh ${shot.id} câu ${lIdx + 1}: người nói "${line.speaker}" không hợp lệ`);
      } else if (shot.characters.length > 0 && !presentChars.has(line.speaker)) {
        errors.push(`Cảnh ${shot.id} câu ${lIdx + 1}: người nói "${line.speaker}" chưa xuất hiện trong cảnh`);
      }
      shotMs += estimateLineDurationMs(line.text, 1.0) + (lIdx < shot.lines.length - 1 ? 300 : 0);
    });
    estimatedMs += Math.max(2000, shotMs);
  });

  if (estimatedMs < minTargetSeconds * 1000 * 0.9) {
    errors.push(
      `Tổng thời lượng ước lượng chỉ khoảng ${Math.round(estimatedMs / 1000)}s, chưa đạt mục tiêu tối thiểu ${minTargetSeconds}s. Hãy viết thêm lời thoại hoặc cảnh phân tích sâu hơn.`,
    );
  }

  return errors;
}

async function callWithBackoff<T>(fn: () => Promise<T>, signal?: AbortSignal, maxRetries = 2): Promise<T> {
  let attempt = 0;
  while (true) {
    if (signal?.aborted) {
      throw new Error('Tác vụ đã bị người dùng hủy.');
    }
    try {
      return await fn();
    } catch (err) {
      const msg = (err as Error)?.message ?? String(err);
      const isRetryable = /429|RESOURCE_EXHAUSTED|503|500|fetch failed|ETIMEDOUT/i.test(msg);
      if (!isRetryable || attempt >= maxRetries) {
        throw err;
      }
      attempt += 1;
      const delayMs = 900 * Math.pow(2, attempt);
      await new Promise((resolve) => setTimeout(resolve, delayMs));
    }
  }
}

export interface GenerateScriptParams {
  topic: string;
  shotCount: number;
  characters: Character[];
  targetSeconds: number;
  packId?: PackId;
  catalogOptions?: BuildPackAssetCatalogOptions;
  model?: string;
  signal?: AbortSignal;
}

export async function generateScriptWithGemini(params: GenerateScriptParams): Promise<{
  script: Script;
  attempts: number;
  warnings: string[];
}> {
  const ai = getAiClient();
  const model = params.model?.trim() || DEFAULT_SCRIPT_MODEL;
  const activePack = (params.packId ? getPackById(params.packId) : undefined) ?? getDefaultPack();
  const packSkillMarkdown = loadPackSkillMarkdown(activePack.id);
  const packCatalog = buildPackAssetCatalog(activePack.id, {
    ...params.catalogOptions,
    localCharacters: params.catalogOptions?.localCharacters ?? params.characters,
  });
  const packCatalogMarkdown = formatAssetCatalogForPrompt(packCatalog);

  const characterIds = params.characters.map((c) => c.id);
  const charDescriptions = params.characters.map((c) => `- ${c.id}: ${c.name}`).join('\n');
  const wordBudgetMin = Math.round(params.targetSeconds * (activePack.scriptRules.sweetWordsPerMin[0] / 60));
  const wordBudgetMax = Math.round(params.targetSeconds * (activePack.scriptRules.sweetWordsPerMin[1] / 60));
  const allowedScenes = packCatalog.scenes.map((s) => s.id);
  const allowedProps = packCatalog.props.map((p) => p.id);

  const heroAnchorSummaries = allowedScenes
    .slice(0, 6)
    .map((id) => `- ${buildScenePromptContextSummary(id)}`)
    .join('\n');

  const systemInstruction = [
    `Bạn là biên kịch & đạo diễn video tiếng Việt đang chạy trong Production Pack "${activePack.meta.name}" (packId: "${activePack.id}", v${activePack.version}).`,
    'Tuân thủ nghiêm ngặt quy tắc của Pack SKILL dưới đây:',
    packSkillMarkdown,
    'Quy tắc bổ sung bắt buộc khi xuất JSON:',
    '- Chỉ được sử dụng đúng các backgroundId, propId, characterId, emotion, pose hợp lệ nằm trong danh mục tài nguyên của Pack.',
    '- Nếu mảng characters có nhân vật thì người nói (speaker) phải nằm trong characters; nếu characters rỗng [] thì speaker vẫn phải là một characterId hợp lệ để lồng tiếng thuyết minh.',
    '- Đặt tọa độ đạo cụ (props) trong khung an toàn: x từ 180 đến 900, y từ 720 đến 1280.',
  ].join('\n\n');

  let prompt = [
    `Chủ đề video: "${params.topic}"`,
    `Gói sản xuất (Pack): ${activePack.id} (${activePack.meta.name})`,
    `Số cảnh cần tạo: đúng ${params.shotCount} cảnh (mã từ SH001 đến SH${String(params.shotCount).padStart(3, '0')}).`,
    `Thời lượng mục tiêu: tối thiểu ${params.targetSeconds} giây (ngân sách tổng từ lời thoại từ ${wordBudgetMin} đến ${wordBudgetMax} từ tiếng Việt).`,
    `Danh sách nhân vật được phép dùng:\n${charDescriptions}`,
    `Danh mục tài nguyên được lọc riêng cho Pack "${activePack.id}":\n${packCatalogMarkdown}`,
    `Danh sách backgroundId hợp lệ (${allowedScenes.length} cảnh): ${allowedScenes.join(', ')}`,
    `Điểm neo (anchors) & tương tác (affordances) tiêu biểu:\n${heroAnchorSummaries}`,
    `Danh sách propId hợp lệ (${allowedProps.length}): ${allowedProps.join(', ')}`,
    'Hãy trả về duy nhất JSON hợp lệ theo schema đã chỉ định.',
  ]
    .filter(Boolean)
    .join('\n\n');

  const responseSchema = buildGeminiScriptResponseSchema(characterIds);
  let lastErrors: string[] = [];
  let lastRawOutput = '';

  for (let attempt = 1; attempt <= 3; attempt += 1) {
    const response = await callWithBackoff(
      () =>
        ai.models.generateContent({
          model,
          contents: prompt,
          config: {
            systemInstruction,
            responseMimeType: 'application/json',
            responseSchema,
          },
        }),
      params.signal,
    );

    const rawText = (response.text ?? '').trim();
    lastRawOutput = rawText;

    let parsedJson: unknown;
    try {
      parsedJson = JSON.parse(rawText);
    } catch (err) {
      lastErrors = [`Phản hồi không phải JSON hợp lệ: ${(err as Error).message}`];
    }

    if (parsedJson) {
      const zodRes = ScriptSchema.safeParse(parsedJson);
      if (!zodRes.success) {
        lastErrors = zodRes.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`);
      } else {
        const libErrors = validateScriptAgainstLibrary(
          zodRes.data,
          characterIds,
          Math.max(25, params.targetSeconds - 5),
        );
        if (libErrors.length === 0) {
          return {
            script: { ...zodRes.data, packId: activePack.id, packVersion: activePack.version },
            attempts: attempt,
            warnings: [],
          };
        }
        // Ở lần cuối nếu chỉ thiếu nhẹ thời lượng nhưng schema và ID đều đúng, vẫn trả về kèm cảnh báo
        const onlyShort = libErrors.every((e) => e.includes('Tổng thời lượng ước lượng'));
        if (attempt === 3 && onlyShort) {
          return {
            script: { ...zodRes.data, packId: activePack.id, packVersion: activePack.version },
            attempts: attempt,
            warnings: libErrors,
          };
        }
        lastErrors = libErrors;
      }
    }

    // Vòng sửa lỗi (Repair loop tối đa 2 lần)
    prompt = [
      'JSON kịch bản trước đó có lỗi sau, hãy sửa triệt để và trả về lại toàn bộ JSON hoàn chỉnh:',
      lastErrors.map((e, i) => `${i + 1}. ${e}`).join('\n'),
      `Giữ nguyên chủ đề "${params.topic}", số cảnh ${params.shotCount}, và đảm bảo tổng lời thoại đạt ${wordBudgetMin}–${wordBudgetMax} từ tiếng Việt.`,
      `JSON cần sửa:\n${lastRawOutput.slice(0, 24000)}`,
    ].join('\n\n');
  }

  throw new Error(`Không thể sinh kịch bản hợp lệ sau 3 lần thử. Chi tiết: ${lastErrors.join('; ')}`);
}

/** Nhờ Gemini mở rộng thêm nội dung khi tổng thời lượng thực dưới 60 giây */
export async function extendScriptWithGemini(params: {
  script: Script;
  characters: Character[];
  deficitSeconds: number;
  packId?: PackId;
  catalogOptions?: BuildPackAssetCatalogOptions;
  model?: string;
  signal?: AbortSignal;
}): Promise<Script> {
  const ai = getAiClient();
  const model = params.model?.trim() || DEFAULT_SCRIPT_MODEL;
  const activePack =
    (params.packId ?? params.script.packId
      ? getPackById((params.packId ?? params.script.packId) as PackId)
      : undefined) ?? getDefaultPack();
  const packSkillMarkdown = loadPackSkillMarkdown(activePack.id);
  const packCatalogMarkdown = formatAssetCatalogForPrompt(
    buildPackAssetCatalog(activePack.id, {
      ...params.catalogOptions,
      localCharacters: params.catalogOptions?.localCharacters ?? params.characters,
    }),
  );
  const characterIds = params.characters.map((c) => c.id);
  const extraWords = Math.max(45, Math.ceil(params.deficitSeconds * (activePack.scriptRules.sweetWordsPerMin[0] / 60)));
  const extraShots = Math.max(1, Math.min(3, Math.ceil(params.deficitSeconds / 9)));

  const prompt = [
    `Kịch bản hiện tại (Pack "${activePack.id}") bị thiếu khoảng ${Math.ceil(params.deficitSeconds)} giây để đạt chuẩn thời lượng mục tiêu.`,
    `Hãy giữ nguyên mạch truyện chính và tuân thủ quy tắc của Pack, mở rộng thêm khoảng ${extraWords} từ lời thoại tiếng Việt (có thể thêm ${extraShots} cảnh mới đánh mã SH nối tiếp hoặc bổ sung câu phân tích chi tiết vào các cảnh hiện có).`,
    `Danh mục tài nguyên được lọc cho Pack "${activePack.id}":\n${packCatalogMarkdown}`,
    `Kịch bản hiện tại:\n${JSON.stringify(params.script)}`,
  ].join('\n\n');

  const response = await callWithBackoff(
    () =>
      ai.models.generateContent({
        model,
        contents: prompt,
        config: {
          systemInstruction: packSkillMarkdown,
          responseMimeType: 'application/json',
          responseSchema: buildGeminiScriptResponseSchema(characterIds),
        },
      }),
    params.signal,
  );

  const rawText = (response.text ?? '').trim();
  const parsed = ScriptSchema.parse(JSON.parse(rawText));
  // Chuẩn hóa lại mã cảnh SH001..SHnnn để luôn liên tục và giữ nguyên khóa pack
  parsed.packId = activePack.id;
  parsed.packVersion = activePack.version;
  parsed.shots = parsed.shots.map((shot, i) => ({
    ...shot,
    id: `SH${String(i + 1).padStart(3, '0')}`,
  }));
  return parsed;
}
