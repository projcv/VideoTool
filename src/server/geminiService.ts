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
import { defaultWorldRegistry } from '../world';

const DEFAULT_SCRIPT_MODEL = 'gemini-4-hydrogen';
const DEFAULT_TTS_MODEL = 'gemini-3.8-flash-lite-tts';

const ALLOWED_GEMINI_VOICES = ['Kore', 'Puck', 'Charon', 'Fenrir', 'Zephyr'] as const;

let sharedAi: GoogleGenAI | null = null;
let sharedTtsAi: GoogleGenAI | null = null;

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

function getTtsAiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error('Chưa cấu hình GEMINI_API_KEY trên máy chủ cho TTS dự phòng.');
  }
  if (!sharedTtsAi) {
    // speechMetadata và speechConfig yêu cầu apiVersion v1beta trên @google/genai >= 3.x
    sharedTtsAi = new GoogleGenAI({
      apiKey,
      apiVersion: 'v1beta',
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build',
        },
      },
    });
  }
  return sharedTtsAi;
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
  const characterIds = params.characters.map((c) => c.id);
  const charDescriptions = params.characters.map((c) => `- ${c.id}: ${c.name}`).join('\n');
  const wordBudgetMin = Math.round(params.targetSeconds * 2.9);
  const wordBudgetMax = Math.round(params.targetSeconds * 3.4);
  const all3DSceneIds = defaultSceneRegistry.listIds();
  const defaultWorld = defaultWorldRegistry.get('coastal_valley_01');
  const worldSummary = defaultWorld
    ? `Thế giới liên kết sẵn có "${defaultWorld.id}" gồm các vùng: ${defaultWorld.regions
        .map((r) => `${r.id} (landmarks: ${r.landmarks.map((l) => l.id).join(', ')})`)
        .join('; ')}; portals: ${defaultWorld.portals.map((p) => p.id).join(', ')}.`
    : '';

  const heroAnchorSummaries = [
    'living-room',
    'lake-shore',
    'bus-stop',
    'ancient-library',
    'cafe',
    'office',
  ]
    .map((id) => `- ${buildScenePromptContextSummary(id)}`)
    .join('\n');

  const systemInstruction = [
    'Bạn là biên kịch hoạt hình 3D/2.5D & video giải thích nguyên lý tiếng Việt theo phong cách gần gũi, trực quan, dễ hiểu.',
    'Cấu trúc kịch bản bắt buộc: (1) Hook gây chú ý trong 3 giây đầu, (2) Giải thích nguyên lý / phân tích con số cụ thể, (3) So sánh trực quan, (4) Cơ chế vận hành / giải pháp từng bước, (5) Kết luận và lời kêu gọi bình luận.',
    'Quy tắc viết thoại: mỗi câu 10 đến 20 từ tự nhiên để TTS đọc trôi chảy; viết số tiền/phần trăm rõ ràng bằng chữ tiếng Việt (ví dụ: "mười triệu", "hai mươi phần trăm").',
    'Kết hợp linh hoạt giữa cảnh 3D có nhân vật và cảnh bảng giải thích nguyên lý 2.5D: có thể để characters: [] cùng backgroundId: "studio-board" và thêm trường explainer (type: "counter" | "bar-chart" | "flow-steps" | "compare") khi cần minh họa số liệu, quy trình hoặc cơ chế hoạt động.',
    'Với đạo cụ (props), hãy dùng chuyển động motion ("float", "spin", "bounce", "pulse", "move-to" kèm toX/toY) để minh họa vật thể tương tác sống động.',
    'Chỉ được sử dụng đúng các backgroundId 3D, propId, characterId, emotion, pose hợp lệ trong thư viện 3D (không dùng mã cảnh 2D cũ). Nếu mảng characters có nhân vật thì người nói (speaker) phải nằm trong characters; nếu characters rỗng [] thì speaker vẫn phải là một characterId hợp lệ để lồng tiếng thuyết minh.',
    'Quy tắc vật lý & ngữ cảnh nhân vật: luôn đặt nhân vật trên bề mặt đi được khô ráo (không bao giờ đứng trên mặt hồ/biển hay lòng đường xe chạy); chỉ dùng pose "wave" khi nhân vật thực sự chào hỏi, ưu tiên "idle", "talk", "listen", "sit", "read", "hold-prop"; khi 2 nhân vật hội thoại phải xoay mặt nhìn nhau và luân phiên từng lượt thoại.',
    'Nếu bối cảnh có nhiều cảnh nối tiếp trong thế giới mở, hãy giữ logic di chuyển hợp lý giữa các vùng và không dịch chuyển tức thời bất hợp lý.',
    'Đặt tọa độ đạo cụ (props) trong khung an toàn: x từ 180 đến 900, y từ 720 đến 1280.',
  ].join('\n');

  let prompt = [
    `Chủ đề video: "${params.topic}"`,
    `Số cảnh cần tạo: đúng ${params.shotCount} cảnh (mã từ SH001 đến SH${String(params.shotCount).padStart(3, '0')}).`,
    `Thời lượng mục tiêu: tối thiểu ${params.targetSeconds} giây (ngân sách tổng từ lời thoại từ ${wordBudgetMin} đến ${wordBudgetMax} từ tiếng Việt).`,
    `Danh sách nhân vật được phép dùng:\n${charDescriptions}`,
    `Danh sách backgroundId 3D hợp lệ (${all3DSceneIds.length} cảnh): ${all3DSceneIds.join(', ')}`,
    `Điểm neo (anchors) & tương tác (affordances) tiêu biểu:\n${heroAnchorSummaries}`,
    `Danh sách propId hợp lệ: ${PROP_IDS.join(', ')}`,
    worldSummary,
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
          return { script: zodRes.data, attempts: attempt, warnings: [] };
        }
        // Ở lần cuối nếu chỉ thiếu nhẹ thời lượng nhưng schema và ID đều đúng, vẫn trả về kèm cảnh báo
        const onlyShort = libErrors.every((e) => e.includes('Tổng thời lượng ước lượng'));
        if (attempt === 3 && onlyShort) {
          return { script: zodRes.data, attempts: attempt, warnings: libErrors };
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
  model?: string;
  signal?: AbortSignal;
}): Promise<Script> {
  const ai = getAiClient();
  const model = params.model?.trim() || DEFAULT_SCRIPT_MODEL;
  const characterIds = params.characters.map((c) => c.id);
  const extraWords = Math.max(45, Math.ceil(params.deficitSeconds * 3.3));
  const extraShots = Math.max(1, Math.min(3, Math.ceil(params.deficitSeconds / 9)));

  const prompt = [
    `Kịch bản hiện tại bị thiếu khoảng ${Math.ceil(params.deficitSeconds)} giây để đạt chuẩn tối thiểu 60 giây.`,
    `Hãy giữ nguyên mạch truyện chính, mở rộng thêm khoảng ${extraWords} từ lời thoại tiếng Việt (có thể thêm ${extraShots} cảnh mới đánh mã SH nối tiếp hoặc bổ sung câu phân tích chi tiết vào các cảnh hiện có).`,
    'Đảm bảo mọi mã cảnh tuần tự SH001, SH002..., mọi backgroundId/propId hợp lệ; có thể dùng cảnh thuần minh họa (characters: [], backgroundId: "studio-board", kèm explainer và đạo cụ động) và mọi speaker là characterId hợp lệ.',
    `Kịch bản hiện tại:\n${JSON.stringify(params.script)}`,
  ].join('\n\n');

  const response = await callWithBackoff(
    () =>
      ai.models.generateContent({
        model,
        contents: prompt,
        config: {
          responseMimeType: 'application/json',
          responseSchema: buildGeminiScriptResponseSchema(characterIds),
        },
      }),
    params.signal,
  );

  const rawText = (response.text ?? '').trim();
  const parsed = ScriptSchema.parse(JSON.parse(rawText));
  // Chuẩn hóa lại mã cảnh SH001..SHnnn để luôn liên tục
  parsed.shots = parsed.shots.map((shot, i) => ({
    ...shot,
    id: `SH${String(i + 1).padStart(3, '0')}`,
  }));
  return parsed;
}

/** Tổng hợp giọng nói tiếng Việt dự phòng bằng Gemini TTS (gemini-3.8-flash-lite-tts) -> WAV 24kHz chuẩn */
export async function synthesizeWithGeminiTts(params: {
  text: string;
  voiceName?: string;
  emotion?: string;
  signal?: AbortSignal;
}): Promise<Buffer> {
  const ttsAi = getTtsAiClient();
  const chosenVoice = ALLOWED_GEMINI_VOICES.includes(params.voiceName as (typeof ALLOWED_GEMINI_VOICES)[number])
    ? (params.voiceName as string)
    : 'Kore';

  const styleMap: Record<string, string> = {
    neutral: 'Giọng kể chuyện tiếng Việt tự nhiên, rõ ràng, thân thiện',
    happy: 'Giọng tiếng Việt vui vẻ, năng lượng tích cực, gần gũi',
    sad: 'Giọng tiếng Việt trầm lắng, đồng cảm, nhẹ nhàng',
    worried: 'Giọng tiếng Việt hơi lo lắng, chân thật như đời thường',
    surprised: 'Giọng tiếng Việt ngạc nhiên, nhấn nhá sinh động',
    angry: 'Giọng tiếng Việt nhấn mạnh, bức xúc nhẹ nhưng rõ chữ',
    thinking: 'Giọng tiếng Việt suy tư, chậm rãi, phân tích rõ ràng',
  };

  const style = styleMap[params.emotion ?? 'neutral'] ?? styleMap.neutral;

  const response = await callWithBackoff(
    () =>
      ttsAi.models.generateContent({
        model: DEFAULT_TTS_MODEL,
        contents: [
          {
            role: 'user',
            parts: [
              {
                text: params.text,
                speechMetadata: { style },
              },
            ],
          },
        ],
        config: {
          responseModalities: ['AUDIO'],
          speechConfig: {
            voiceConfig: {
              prebuiltVoiceConfig: { voiceName: chosenVoice },
            },
          },
        },
      }),
    params.signal,
  );

  const base64Audio = response.candidates?.[0]?.content?.parts?.[0]?.inlineData?.data;
  if (!base64Audio) {
    throw new Error('Dịch vụ giọng đọc dự phòng không trả về dữ liệu âm thanh WAV.');
  }
  return Buffer.from(base64Audio, 'base64');
}
