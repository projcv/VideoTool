import { Copy, Dices, Download, Plus, Save, Trash2 } from 'lucide-react';
import { Application, Graphics } from 'pixi.js';
import { useEffect, useRef, useState } from 'react';
import { generateCharacter } from '../../character/poses';
import { buildCharacterView, updateCharacterView } from '../../character/rig';
import { EMOTION_LABELS, POSE_LABELS } from '../../shared/assets';
import {
  AccessorySchema,
  EmotionSchema,
  HairStyleSchema,
  MouthShapeSchema,
  PoseSchema,
  type Accessory,
  type Character,
  type Emotion,
  type HairStyle,
  type MouthShape,
  type Pose,
  type Project,
} from '../../shared/schemas';
import { GEMINI_FALLBACK_VOICES, type TtsVoiceOption } from '../services/ttsClient';

const HAIR_LABELS: Record<HairStyle, string> = {
  'short-neat': 'Tóc ngắn gọn',
  spiky: 'Tóc dựng trẻ trung',
  bob: 'Tóc ngang vai (Bob)',
  'long-straight': 'Tóc dài thẳng',
  ponytail: 'Buộc đuôi ngựa',
  curly: 'Tóc xoăn bồng',
  'bald-cap': 'Trùm mũ ôm đầu',
};

const ACCESSORY_LABELS: Record<Accessory, string> = {
  none: 'Không phụ kiện',
  glasses: 'Kính cận',
  cap: 'Mũ lưỡi trai',
  headset: 'Tai nghe chụp tai',
  tie: 'Cà vạt công sở',
  scarf: 'Khăn choàng cổ',
};

const MOUTH_LABELS: Record<MouthShape, string> = {
  closed: 'Khép miệng',
  small: 'Mở nhỏ',
  medium: 'Mở vừa',
  round: 'Tròn môi (O/U)',
  wide: 'Mở rộng (A)',
};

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
          app.destroy(true);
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
        pixiAppRef.current.destroy(true, { children: true });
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
    const generated = generateCharacter({ id: character.id, name: character.name, voiceId: character.voiceId }, nextSeed);
    updateSelected(() => generated);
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
                {character.id} · seed {character.seed}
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

          {/* Thông tin cơ bản & Giọng đọc riêng */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 text-xs">
            <div>
              <label className="block text-[#94A3B8] mb-1.5">Tên hiển thị</label>
              <input
                value={character.name}
                onChange={(e) => updateSelected((c) => ({ ...c, name: e.target.value }))}
                className="w-full h-9 px-3 bg-[#0F131C] border border-[#2B354B] rounded text-[#F1F5F9]"
              />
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
            <div>
              <label className="block text-[#94A3B8] mb-1.5">Giọng đọc gán riêng</label>
              <select
                value={character.voiceId}
                onChange={(e) => updateSelected((c) => ({ ...c, voiceId: e.target.value }))}
                className="w-full h-9 px-2.5 bg-[#0F131C] border border-[#2B354B] rounded text-[#F1F5F9]"
              >
                <option value="default">Dùng giọng chung của dự án</option>
                {voiceOptions.map((v) => (
                  <option key={`${v.source}-${v.id}`} value={v.id}>
                    {v.label}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Kiểu tóc & Phụ kiện */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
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
                className="w-full h-9 px-3 bg-[#0F131C] border border-[#2B354B] rounded text-[#F1F5F9]"
              >
                {HairStyleSchema.options.map((h) => (
                  <option key={h} value={h}>
                    {HAIR_LABELS[h]}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-[#94A3B8] mb-1.5">Phụ kiện</label>
              <select
                value={character.parts.accessory}
                onChange={(e) =>
                  updateSelected((c) => ({
                    ...c,
                    parts: { ...c.parts, accessory: e.target.value as Accessory },
                  }))
                }
                className="w-full h-9 px-3 bg-[#0F131C] border border-[#2B354B] rounded text-[#F1F5F9]"
              >
                {AccessorySchema.options.map((acc) => (
                  <option key={acc} value={acc}>
                    {ACCESSORY_LABELS[acc]}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Bảng màu sắc nhân vật */}
          <div className="space-y-2.5">
            <div className="text-xs font-medium text-[#94A3B8]">Bảng màu nhân vật</div>
            <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-2.5 text-xs">
              {(
                [
                  ['skin', 'Màu da'],
                  ['hair', 'Màu tóc'],
                  ['shirt', 'Màu áo'],
                  ['pants', 'Màu quần'],
                  ['shoes', 'Màu giày'],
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
