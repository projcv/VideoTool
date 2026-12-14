import { Copy, Dices, Download, Plus, Save, Sparkles, Trash2 } from 'lucide-react';
import { Application, Graphics } from 'pixi.js';
import { useEffect, useRef, useState } from 'react';
import { generateCharacter } from '../../character/poses';
import { buildCharacterView, updateCharacterView } from '../../character/rig';
import {
  ACCESSORY_LABELS,
  AGE_GROUP_LABELS,
  BOTTOM_STYLE_LABELS,
  EMOTION_LABELS,
  FACIAL_HAIR_LABELS,
  FOOTWEAR_STYLE_LABELS,
  HAIR_STYLE_LABELS,
  POSE_LABELS,
  TOP_STYLE_LABELS,
} from '../../shared/assets';
import {
  AccessorySchema,
  AgeGroupSchema,
  BottomStyleSchema,
  EmotionSchema,
  FacialHairSchema,
  FootwearStyleSchema,
  HairStyleSchema,
  MouthShapeSchema,
  PoseSchema,
  TopStyleSchema,
  type Accessory,
  type AgeGroup,
  type BottomStyle,
  type Character,
  type Emotion,
  type FacialHair,
  type FootwearStyle,
  type HairStyle,
  type MouthShape,
  type Pose,
  type Project,
  type TopStyle,
} from '../../shared/schemas';
import { GEMINI_FALLBACK_VOICES, type TtsVoiceOption } from '../services/ttsClient';

const MOUTH_LABELS: Record<MouthShape, string> = {
  closed: 'Khép miệng',
  small: 'Mở nhỏ',
  medium: 'Mở vừa',
  round: 'Tròn môi (O/U)',
  wide: 'Mở rộng (A)',
};

interface VietnameseOutfitPreset {
  label: string;
  gender: 'male' | 'female';
  ageGroup: AgeGroup;
  parts: Character['parts'];
  palette: Partial<Character['palette']>;
}

const VIETNAMESE_PRESETS: readonly VietnameseOutfitPreset[] = [
  {
    label: 'Chú áo ba lỗ · quần đùi · dép tổ ong',
    gender: 'male',
    ageGroup: 'middle-aged',
    parts: {
      hairStyle: 'short-neat',
      facialHair: 'mustache',
      accessory: 'none',
      topStyle: 'tank-top',
      bottomStyle: 'shorts',
      footwearStyle: 'dep-to-ong',
    },
    palette: {
      hair: '#27272A',
      shirt: '#F8FAFC',
      pants: '#334155',
      shoes: '#FEF08A',
      accent: '#F59E0B',
    },
  },
  {
    label: 'Ông nội tóc bạc · râu dài · áo bà ba',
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
      pants: '#1E293B',
      shoes: '#E2E8F0',
      accent: '#F59E0B',
    },
  },
  {
    label: 'Cô nón lá · áo bà ba · dép tông',
    gender: 'female',
    ageGroup: 'middle-aged',
    parts: {
      hairStyle: 'bun',
      facialHair: 'none',
      accessory: 'non-la',
      topStyle: 'ao-ba-ba',
      bottomStyle: 'long-pants',
      footwearStyle: 'flip-flops',
    },
    palette: {
      hair: '#1E293B',
      shirt: '#0D9488',
      pants: '#18181B',
      shoes: '#0284C7',
      accent: '#F59E0B',
    },
  },
  {
    label: 'Học sinh khăn quàng đỏ · quần đùi',
    gender: 'male',
    ageGroup: 'kid',
    parts: {
      hairStyle: 'short-neat',
      facialHair: 'none',
      accessory: 'red-scarf',
      topStyle: 'dress-shirt',
      bottomStyle: 'shorts',
      footwearStyle: 'sandals',
    },
    palette: {
      hair: '#18181B',
      shirt: '#F8FAFC',
      pants: '#1E3A8A',
      shoes: '#334155',
      accent: '#DC2626',
    },
  },
  {
    label: 'Áo dài Việt Nam · nón lá',
    gender: 'female',
    ageGroup: 'young',
    parts: {
      hairStyle: 'long-straight',
      facialHair: 'none',
      accessory: 'non-la',
      topStyle: 'ao-dai',
      bottomStyle: 'long-pants',
      footwearStyle: 'sandals',
    },
    palette: {
      hair: '#18181B',
      shirt: '#E11D48',
      pants: '#F8FAFC',
      shoes: '#78350F',
      accent: '#F59E0B',
    },
  },
];

interface CharactersTabProps {
  project: Project;
  localVoices: TtsVoiceOption[];
  onUpdateProject: (updater: (prev: Project) => Project) => void;
  onSaveNow: () => Promise<void>;
}

export function CharactersTab({ project, localVoices, onUpdateProject, onSaveNow }: CharactersTabProps) {
  const [selectedId, setSelectedId] = useState(project.characters[0]?.id ?? '');
  const [previewPose, setPreviewPose] = useState<Pose>('talk');
  const [previewEmotion, setPreviewEmotion] = useState<Emotion>('happy');
  const [previewMouth, setPreviewMouth] = useState<MouthShape>('medium');
  const [previewFacing, setPreviewFacing] = useState<'left' | 'right'>('right');
  const [previewTimeMs, setPreviewTimeMs] = useState(1200);

  const canvasHostRef = useRef<HTMLDivElement | null>(null);
  const pixiAppRef = useRef<Application | null>(null);

  const character =
    project.characters.find((c) => c.id === selectedId) ?? project.characters[0]!;

  // Khởi tạo PixiJS v8 preview một lần (tắt hoàn toàn ticker để tất định)
  useEffect(() => {
    let mounted = true;
    const app = new Application();
    app
      .init({
        width: 460,
        height: 600,
        backgroundColor: 0x0f131c,
        antialias: true,
        autoStart: false,
        preserveDrawingBuffer: true,
        resolution: 1,
      })
      .then(() => {
        if (!mounted) {
          const gl = (app.renderer as { gl?: WebGLRenderingContext | null } | undefined)?.gl;
          app.destroy(true);
          try {
            if (gl && !gl.isContextLost()) gl.getExtension('WEBGL_lose_context')?.loseContext();
          } catch {
            // Bỏ qua nếu ngữ cảnh đã giải phóng
          }
          return;
        }
        pixiAppRef.current = app;
        if (canvasHostRef.current) {
          canvasHostRef.current.innerHTML = '';
          app.canvas.className = 'w-full h-full object-contain rounded-md';
          canvasHostRef.current.appendChild(app.canvas);
        }
        renderPreview(app, character, previewPose, previewEmotion, previewMouth, previewFacing, previewTimeMs);
      });

    return () => {
      mounted = false;
      if (pixiAppRef.current) {
        const gl = (pixiAppRef.current.renderer as { gl?: WebGLRenderingContext | null } | undefined)?.gl;
        pixiAppRef.current.destroy(true, { children: true });
        try {
          if (gl && !gl.isContextLost()) gl.getExtension('WEBGL_lose_context')?.loseContext();
        } catch {
          // Bỏ qua nếu ngữ cảnh đã giải phóng
        }
        pixiAppRef.current = null;
      }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Vẽ lại mỗi khi tham số nhân vật, tư thế, cảm xúc hoặc mốc thời gian thay đổi
  useEffect(() => {
    if (pixiAppRef.current) {
      renderPreview(
        pixiAppRef.current,
        character,
        previewPose,
        previewEmotion,
        previewMouth,
        previewFacing,
        previewTimeMs,
      );
    }
  }, [character, previewPose, previewEmotion, previewMouth, previewFacing, previewTimeMs]);

  const updateSelected = (updater: (c: Character) => Character) => {
    onUpdateProject((prev) => ({
      ...prev,
      characters: prev.characters.map((c) => (c.id === character.id ? updater(c) : c)),
    }));
  };

  const handleRandomizeSeeded = () => {
    const nextSeed = (character.seed * 1664525 + 1013904223) % 99991 + 1;
    const generated = generateCharacter(
      {
        id: character.id,
        name: character.name,
        gender: character.gender,
        ageGroup: character.ageGroup,
        voiceId: character.voiceId,
      },
      nextSeed,
    );
    updateSelected(() => generated);
  };

  const handleApplyPreset = (preset: VietnameseOutfitPreset) => {
    updateSelected((c) => ({
      ...c,
      gender: preset.gender,
      ageGroup: preset.ageGroup,
      parts: { ...preset.parts },
      palette: { ...c.palette, ...preset.palette },
    }));
  };

  const handleAddCharacter = () => {
    const idx = project.characters.length + 1;
    const id = `nhan-vat-${idx}`;
    const created = generateCharacter({ id, name: `Nhân vật ${idx}` }, 3000 + idx * 71);
    onUpdateProject((prev) => ({
      ...prev,
      characters: [...prev.characters, created],
    }));
    setSelectedId(created.id);
  };

  const handleDuplicateCharacter = () => {
    const idx = project.characters.length + 1;
    const copy: Character = {
      ...character,
      id: `${character.id}-${idx}`,
      name: `${character.name} (${idx})`,
      parts: { ...character.parts },
      palette: { ...character.palette },
      proportions: { ...character.proportions },
    };
    onUpdateProject((prev) => ({
      ...prev,
      characters: [...prev.characters, copy],
    }));
    setSelectedId(copy.id);
  };

  const handleDeleteCharacter = () => {
    if (project.characters.length <= 1) return;
    const remaining = project.characters.filter((c) => c.id !== character.id);
    onUpdateProject((prev) => ({ ...prev, characters: remaining }));
    setSelectedId(remaining[0]!.id);
  };

  const handleExportThumbnail = () => {
    const canvas = pixiAppRef.current?.canvas;
    if (!canvas) return;
    const a = document.createElement('a');
    a.href = canvas.toDataURL('image/png');
    a.download = `${character.id}-thumbnail.png`;
    a.click();
  };

  const voiceOptions = [...localVoices, ...GEMINI_FALLBACK_VOICES];

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
      {/* Cột trái: Sân khấu xem trước nhân vật PixiJS v8 */}
      <div className="lg:col-span-5 lg:sticky lg:top-20 space-y-4 min-w-0">
        <div className="bg-[#151A26] border border-[#232B3D] rounded-lg p-4 sm:p-5 space-y-4">
          <div className="flex items-center justify-between gap-3">
            <div className="min-w-0">
              <h2 className="text-base font-semibold text-[#F1F5F9] truncate">{character.name}</h2>
              <p className="text-xs font-mono text-[#94A3B8] tabular-nums truncate">
                {character.id} · {AGE_GROUP_LABELS[character.ageGroup]} · seed {character.seed}
              </p>
            </div>
            <button
              type="button"
              onClick={handleExportThumbnail}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs bg-[#1E293B] hover:bg-[#273549] text-[#E2E8F0] border border-[#334155] rounded-md whitespace-nowrap shrink-0"
            >
              <Download className="w-3.5 h-3.5" />
              Xuất PNG
            </button>
          </div>

          <div
            ref={canvasHostRef}
            className="w-full max-w-[340px] mx-auto aspect-[460/600] bg-[#0F131C] border border-[#232B3D] rounded-md overflow-hidden flex items-center justify-center"
          />

          {/* Bộ điều khiển thử tư thế, cảm xúc, khẩu hình và mốc thời gian tất định */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
            <div>
              <label className="block text-[#94A3B8] mb-1">Thử tư thế (8 tư thế)</label>
              <select
                value={previewPose}
                onChange={(e) => setPreviewPose(e.target.value as Pose)}
                className="w-full h-9 px-2.5 bg-[#0F131C] border border-[#2B354B] rounded text-[#F1F5F9]"
              >
                {PoseSchema.options.map((p) => (
                  <option key={p} value={p}>
                    {POSE_LABELS[p]}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-[#94A3B8] mb-1">Thử cảm xúc (7 cảm xúc)</label>
              <select
                value={previewEmotion}
                onChange={(e) => setPreviewEmotion(e.target.value as Emotion)}
                className="w-full h-9 px-2.5 bg-[#0F131C] border border-[#2B354B] rounded text-[#F1F5F9]"
              >
                {EmotionSchema.options.map((em) => (
                  <option key={em} value={em}>
                    {EMOTION_LABELS[em]}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-[#94A3B8] mb-1">Thử khẩu hình miệng</label>
              <select
                value={previewMouth}
                onChange={(e) => setPreviewMouth(e.target.value as MouthShape)}
                className="w-full h-9 px-2.5 bg-[#0F131C] border border-[#2B354B] rounded text-[#F1F5F9]"
              >
                {MouthShapeSchema.options.map((m) => (
                  <option key={m} value={m}>
                    {MOUTH_LABELS[m]}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-[#94A3B8] mb-1">Hướng mặt</label>
              <div className="grid grid-cols-2 gap-1 h-9 p-1 bg-[#0F131C] border border-[#2B354B] rounded">
                <button
                  type="button"
                  onClick={() => setPreviewFacing('left')}
                  className={`rounded text-xs font-medium transition-colors ${
                    previewFacing === 'left' ? 'bg-[#3B82F6] text-white' : 'text-[#94A3B8] hover:text-white'
                  }`}
                >
                  Trái
                </button>
                <button
                  type="button"
                  onClick={() => setPreviewFacing('right')}
                  className={`rounded text-xs font-medium transition-colors ${
                    previewFacing === 'right' ? 'bg-[#3B82F6] text-white' : 'text-[#94A3B8] hover:text-white'
                  }`}
                >
                  Phải
                </button>
              </div>
            </div>
          </div>

          <div className="text-xs">
            <div className="flex justify-between gap-2 text-[#94A3B8] mb-1">
              <span>Kiểm tra nhịp thở & chớp mắt tất định</span>
              <span className="font-mono tabular-nums text-[#F1F5F9] shrink-0">{previewTimeMs} ms</span>
            </div>
            <input
              type="range"
              min={0}
              max={5000}
              step={33}
              value={previewTimeMs}
              onChange={(e) => setPreviewTimeMs(Number(e.target.value))}
              className="w-full accent-[#3B82F6]"
            />
          </div>
        </div>
      </div>

      {/* Cột phải: Danh sách nhân vật & Bảng tùy chỉnh tham số */}
      <div className="lg:col-span-7 space-y-5 min-w-0">
        <div className="bg-[#151A26] border border-[#232B3D] rounded-lg p-4 sm:p-5 space-y-5">
          {/* Thanh chọn nhân vật & thao tác nhanh */}
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 pb-4 border-b border-[#232B3D]">
            <div className="flex flex-wrap items-center gap-1.5">
              {project.characters.map((ch) => (
                <button
                  key={ch.id}
                  type="button"
                  onClick={() => setSelectedId(ch.id)}
                  className={`h-8 px-3 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                    ch.id === character.id
                      ? 'bg-[#3B82F6] text-white'
                      : 'bg-[#0F131C] text-[#94A3B8] hover:text-white border border-[#232B3D]'
                  }`}
                >
                  {ch.name}
                </button>
              ))}
              <button
                type="button"
                onClick={handleAddCharacter}
                className="h-8 inline-flex items-center gap-1 px-2.5 text-xs text-[#60A5FA] hover:bg-[#1E293B] rounded-md whitespace-nowrap"
              >
                <Plus className="w-3.5 h-3.5" /> Thêm
              </button>
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={handleRandomizeSeeded}
                className="h-8 inline-flex items-center gap-1.5 px-3 text-xs font-medium bg-[#1E293B] hover:bg-[#273549] text-[#F1F5F9] border border-[#334155] rounded-md whitespace-nowrap"
              >
                <Dices className="w-3.5 h-3.5 text-[#F59E0B]" />
                Ngẫu nhiên theo seed
              </button>
              <button
                type="button"
                onClick={handleDuplicateCharacter}
                title="Nhân bản nhân vật"
                className="h-8 w-8 inline-flex items-center justify-center text-[#94A3B8] hover:text-white bg-[#0F131C] border border-[#232B3D] rounded-md"
              >
                <Copy className="w-3.5 h-3.5" />
              </button>
              {project.characters.length > 1 && (
                <button
                  type="button"
                  onClick={handleDeleteCharacter}
                  title="Xóa nhân vật"
                  className="h-8 w-8 inline-flex items-center justify-center text-[#94A3B8] hover:text-[#F87171] bg-[#0F131C] border border-[#232B3D] rounded-md"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              )}
              <button
                type="button"
                onClick={onSaveNow}
                className="h-8 inline-flex items-center gap-1.5 px-3 text-xs font-medium bg-[#3B82F6] hover:bg-[#2563EB] text-white rounded-md whitespace-nowrap"
              >
                <Save className="w-3.5 h-3.5" />
                Lưu
              </button>
            </div>
          </div>

          {/* Mẫu trang phục Việt Nam nhanh (1 chạm) */}
          <div className="space-y-2">
            <div className="flex items-center gap-1.5 text-xs font-medium text-[#94A3B8]">
              <Sparkles className="w-3.5 h-3.5 text-[#F59E0B]" />
              Áp nhanh phong cách người Việt quen thuộc
            </div>
            <div className="flex flex-wrap gap-1.5">
              {VIETNAMESE_PRESETS.map((preset) => (
                <button
                  key={preset.label}
                  type="button"
                  onClick={() => handleApplyPreset(preset)}
                  className="px-2.5 py-1.5 text-xs bg-[#0F131C] hover:bg-[#1E293B] text-[#CBD5E1] hover:text-white border border-[#2B354B] rounded-md transition-colors"
                >
                  {preset.label}
                </button>
              ))}
            </div>
          </div>

          {/* Thông tin cơ bản, Lứa tuổi, Giới tính & Giọng đọc chuẩn giới tính */}
          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-4 text-xs">
            <div>
              <label className="block text-[#94A3B8] mb-1.5">Tên hiển thị</label>
              <input
                value={character.name}
                onChange={(e) => updateSelected((c) => ({ ...c, name: e.target.value }))}
                className="w-full h-9 px-3 bg-[#0F131C] border border-[#2B354B] rounded text-[#F1F5F9]"
              />
            </div>
            <div>
              <label className="block text-[#94A3B8] mb-1.5">Giới tính (gán giọng TTS)</label>
              <select
                value={character.gender ?? 'male'}
                onChange={(e) =>
                  updateSelected((c) => ({ ...c, gender: e.target.value as 'male' | 'female' }))
                }
                className="w-full h-9 px-2.5 bg-[#0F131C] border border-[#2B354B] rounded text-[#F1F5F9]"
              >
                <option value="male">Nam</option>
                <option value="female">Nữ</option>
              </select>
            </div>
            <div>
              <label className="block text-[#94A3B8] mb-1.5">Lứa tuổi (vóc dáng & nếp nhăn)</label>
              <select
                value={character.ageGroup}
                onChange={(e) =>
                  updateSelected((c) => ({ ...c, ageGroup: e.target.value as AgeGroup }))
                }
                className="w-full h-9 px-2.5 bg-[#0F131C] border border-[#2B354B] rounded text-[#F1F5F9]"
              >
                {AgeGroupSchema.options.map((ag) => (
                  <option key={ag} value={ag}>
                    {AGE_GROUP_LABELS[ag]}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-[#94A3B8] mb-1.5">Hạt giống (Seed)</label>
              <input
                type="number"
                min={1}
                value={character.seed}
                onChange={(e) =>
                  updateSelected((c) => ({ ...c, seed: Math.max(1, Number(e.target.value) || 1) }))
                }
                className="w-full h-9 px-3 font-mono tabular-nums bg-[#0F131C] border border-[#2B354B] rounded text-[#F1F5F9]"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="block text-[#94A3B8] mb-1.5">Giọng đọc gán riêng</label>
              <select
                value={character.voiceId}
                onChange={(e) => updateSelected((c) => ({ ...c, voiceId: e.target.value }))}
                className="w-full h-9 px-2.5 bg-[#0F131C] border border-[#2B354B] rounded text-[#F1F5F9]"
              >
                <option value="auto">Tự động theo giới tính ({character.gender === 'female' ? 'Nữ' : 'Nam'})</option>
                <option value="default">Dùng giọng chung của dự án</option>
                {voiceOptions.map((v) => (
                  <option key={`${v.source}-${v.id}`} value={v.id}>
                    {v.label}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Đầu mặt: Kiểu tóc, Râu ria & Phụ kiện */}
          <div className="space-y-2.5 pt-3 border-t border-[#232B3D]">
            <div className="text-xs font-medium text-[#94A3B8]">Khuôn mặt, Tóc, Râu ria & Phụ kiện</div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 text-xs">
              <div>
                <label className="block text-[#94A3B8] mb-1.5">Kiểu tóc</label>
                <select
                  value={character.parts.hairStyle}
                  onChange={(e) =>
                    updateSelected((c) => ({
                      ...c,
                      parts: { ...c.parts, hairStyle: e.target.value as HairStyle },
                    }))
                  }
                  className="w-full h-9 px-2.5 bg-[#0F131C] border border-[#2B354B] rounded text-[#F1F5F9]"
                >
                  {HairStyleSchema.options.map((h) => (
                    <option key={h} value={h}>
                      {HAIR_STYLE_LABELS[h]}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-[#94A3B8] mb-1.5">Râu ria</label>
                <select
                  value={character.parts.facialHair ?? 'none'}
                  onChange={(e) =>
                    updateSelected((c) => ({
                      ...c,
                      parts: { ...c.parts, facialHair: e.target.value as FacialHair },
                    }))
                  }
                  className="w-full h-9 px-2.5 bg-[#0F131C] border border-[#2B354B] rounded text-[#F1F5F9]"
                >
                  {FacialHairSchema.options.map((fh) => (
                    <option key={fh} value={fh}>
                      {FACIAL_HAIR_LABELS[fh]}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-[#94A3B8] mb-1.5">Phụ kiện (nón lá, khăn quàng...)</label>
                <select
                  value={character.parts.accessory}
                  onChange={(e) =>
                    updateSelected((c) => ({
                      ...c,
                      parts: { ...c.parts, accessory: e.target.value as Accessory },
                    }))
                  }
                  className="w-full h-9 px-2.5 bg-[#0F131C] border border-[#2B354B] rounded text-[#F1F5F9]"
                >
                  {AccessorySchema.options.map((acc) => (
                    <option key={acc} value={acc}>
                      {ACCESSORY_LABELS[acc]}
                    </option>
                  ))}
                </select>
              </div>
            </div>
          </div>

          {/* Trang phục & Giày dép quen thuộc Việt Nam */}
          <div className="space-y-2.5 pt-3 border-t border-[#232B3D]">
            <div className="text-xs font-medium text-[#94A3B8]">Trang phục & Giày dép Việt Nam</div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 text-xs">
              <div>
                <label className="block text-[#94A3B8] mb-1.5">Kiểu áo</label>
                <select
                  value={character.parts.topStyle ?? 't-shirt'}
                  onChange={(e) =>
                    updateSelected((c) => ({
                      ...c,
                      parts: { ...c.parts, topStyle: e.target.value as TopStyle },
                    }))
                  }
                  className="w-full h-9 px-2.5 bg-[#0F131C] border border-[#2B354B] rounded text-[#F1F5F9]"
                >
                  {TopStyleSchema.options.map((t) => (
                    <option key={t} value={t}>
                      {TOP_STYLE_LABELS[t]}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-[#94A3B8] mb-1.5">Kiểu quần / váy</label>
                <select
                  value={character.parts.bottomStyle ?? 'long-pants'}
                  onChange={(e) =>
                    updateSelected((c) => ({
                      ...c,
                      parts: { ...c.parts, bottomStyle: e.target.value as BottomStyle },
                    }))
                  }
                  className="w-full h-9 px-2.5 bg-[#0F131C] border border-[#2B354B] rounded text-[#F1F5F9]"
                >
                  {BottomStyleSchema.options.map((b) => (
                    <option key={b} value={b}>
                      {BOTTOM_STYLE_LABELS[b]}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-[#94A3B8] mb-1.5">Giày / dép</label>
                <select
                  value={character.parts.footwearStyle ?? 'sneakers'}
                  onChange={(e) =>
                    updateSelected((c) => ({
                      ...c,
                      parts: { ...c.parts, footwearStyle: e.target.value as FootwearStyle },
                    }))
                  }
                  className="w-full h-9 px-2.5 bg-[#0F131C] border border-[#2B354B] rounded text-[#F1F5F9]"
                >
                  {FootwearStyleSchema.options.map((fw) => (
                    <option key={fw} value={fw}>
                      {FOOTWEAR_STYLE_LABELS[fw]}
                    </option>
                  ))}
                </select>
              </div>
            </div>
          </div>

          {/* Bảng màu sắc nhân vật */}
          <div className="space-y-2.5 pt-3 border-t border-[#232B3D]">
            <div className="text-xs font-medium text-[#94A3B8]">Bảng màu nhân vật</div>
            <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-2.5 text-xs">
              {(
                [
                  ['skin', 'Màu da'],
                  ['hair', 'Màu tóc & râu'],
                  ['shirt', 'Màu áo'],
                  ['pants', 'Màu quần / váy'],
                  ['shoes', 'Màu giày / dép'],
                  ['accent', 'Màu phụ kiện'],
                ] as const
              ).map(([field, label]) => (
                <label
                  key={field}
                  className="flex items-center justify-between gap-2 px-3 py-2 bg-[#0F131C] border border-[#232B3D] rounded cursor-pointer min-w-0"
                >
                  <span className="text-[#CBD5E1] truncate">{label}</span>
                  <div className="flex items-center gap-2 shrink-0">
                    <span className="font-mono text-[11px] text-[#64748B]">{character.palette[field]}</span>
                    <input
                      type="color"
                      value={character.palette[field]}
                      onChange={(e) =>
                        updateSelected((c) => ({
                          ...c,
                          palette: { ...c.palette, [field]: e.target.value },
                        }))
                      }
                      className="w-6 h-6 bg-transparent border-0 cursor-pointer shrink-0"
                    />
                  </div>
                </label>
              ))}
            </div>
          </div>

          {/* Tỷ lệ cơ thể */}
          <div className="space-y-3 pt-3 border-t border-[#232B3D] text-xs">
            <div className="font-medium text-[#94A3B8]">Tỷ lệ cơ thể</div>
            {(
              [
                ['heightScale', 'Chiều cao tổng thể', 0.85, 1.15],
                ['headScale', 'Tỷ lệ đầu (hoạt hình)', 0.9, 1.2],
                ['shoulderScale', 'Độ rộng vai', 0.88, 1.15],
              ] as const
            ).map(([field, label, min, max]) => (
              <div key={field} className="flex flex-col sm:grid sm:grid-cols-12 sm:items-center gap-1.5 sm:gap-3">
                <div className="sm:col-span-5 flex items-center justify-between sm:block">
                  <span className="text-[#CBD5E1]">{label}</span>
                  <span className="sm:hidden font-mono tabular-nums text-[#F1F5F9]">
                    {character.proportions[field].toFixed(2)}x
                  </span>
                </div>
                <input
                  type="range"
                  min={min}
                  max={max}
                  step={0.01}
                  value={character.proportions[field]}
                  onChange={(e) =>
                    updateSelected((c) => ({
                      ...c,
                      proportions: { ...c.proportions, [field]: Number(e.target.value) },
                    }))
                  }
                  className="w-full sm:col-span-5 accent-[#3B82F6]"
                />
                <span className="hidden sm:block sm:col-span-2 text-right font-mono tabular-nums text-[#F1F5F9]">
                  {character.proportions[field].toFixed(2)}x
                </span>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

function renderPreview(
  app: Application,
  character: Character,
  pose: Pose,
  emotion: Emotion,
  mouthShape: MouthShape,
  facing: 'left' | 'right',
  timeMs: number,
) {
  const old = app.stage.removeChildren();
  for (const child of old) {
    child.destroy({ children: true });
  }

  // Nền lưới studio tinh tế
  const bg = new Graphics();
  bg.rect(0, 0, 460, 600).fill({ color: 0x0f131c });
  for (let x = 0; x <= 460; x += 40) {
    bg.moveTo(x, 0).lineTo(x, 600).stroke({ width: 1, color: 0x1e293b, alpha: 0.45 });
  }
  for (let y = 0; y <= 600; y += 40) {
    bg.moveTo(0, y).lineTo(460, y).stroke({ width: 1, color: 0x1e293b, alpha: 0.45 });
  }
  bg.moveTo(40, 548).lineTo(420, 548).stroke({ width: 2, color: 0x334155 });
  app.stage.addChild(bg);

  const rig = buildCharacterView(character);
  rig.root.x = 230;
  rig.root.y = 548;
  updateCharacterView(rig, {
    pose,
    emotion,
    mouthShape,
    timeMs,
    isSpeaking: mouthShape !== 'closed',
    facing,
  });
  // Thu gọn 84% trên khung xem trước để luôn dư khoảng thoáng phía trên đỉnh tóc
  rig.root.scale.set(rig.root.scale.x * 0.84, rig.root.scale.y * 0.84);
  app.stage.addChild(rig.root);
  app.render();
}
