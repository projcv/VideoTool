import { BookmarkPlus, Copy, Dices, Download, Lock, Plus, Redo2, Sparkles, Trash2, Undo2, Users } from 'lucide-react';
import { Application } from 'pixi.js';
import { useCallback, useEffect, useRef, useState } from 'react';
import { generateCharacter } from '../../../character/poses';
import { buildCharacterView, updateCharacterView } from '../../../character/rig';
import { studioApi } from '../../services/apiClient';
import {
  ACCESSORY_LABELS,
  AGE_GROUP_LABELS,
  BOTTOM_STYLE_LABELS,
  CHARACTER_STYLE_LABELS,
  EMOTION_LABELS,
  FACIAL_HAIR_LABELS,
  FOOTWEAR_STYLE_LABELS,
  HAIR_STYLE_LABELS,
  POSE_LABELS,
  TOP_STYLE_LABELS,
} from '../../../shared/assets';
import {
  AccessorySchema,
  AgeGroupSchema,
  BottomStyleSchema,
  CharacterStyleSchema,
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
  type CharacterStyle,
  type Emotion,
  type FacialHair,
  type FootwearStyle,
  type HairStyle,
  type MouthShape,
  type Pose,
  type Project,
  type TopStyle,
} from '../../../shared/schemas';
import { makeLineKey } from '../../../shared/timeline';
import { VI } from '../../i18n/vi';
import { canRedo, canUndo, createHistoryStack, pushHistory, redoHistory, undoHistory } from '../../lib/history';
import {
  buildCharacterVoiceOptions,
  getVoiceDisplayLabel,
  pickAlternateVoiceForCharacter,
  pickPrioritizedVoice,
  type TtsVoiceOption,
} from '../../services/ttsClient';
import {
  Accordion,
  BottomSheet,
  Button,
  ColorSwatchPicker,
  ConfirmDialog,
  EmptyState,
  FormField,
  IconButton,
  Input,
  Select,
  Slider,
  StatusPill,
  Switch,
} from '../../ui';
import { ModularCharacterCreator } from './ModularCharacterCreator';

const MOUTH_LABELS: Record<MouthShape, string> = {
  closed: 'Khép miệng',
  small: 'Mở nhỏ',
  medium: 'Mở vừa',
  round: 'Tròn môi (O/U)',
  wide: 'Mở rộng (A)',
};

interface CharacterPreset {
  shortLabel: string;
  label: string;
  group: 'style' | 'vietnam';
  rigStyle: CharacterStyle;
  stickerOutline?: boolean;
  gender: 'male' | 'female';
  ageGroup: AgeGroup;
  parts: Character['parts'];
  palette: Partial<Character['palette']>;
}

const CHARACTER_PRESETS: readonly CharacterPreset[] = [
  // 4 mẫu đa phong cách hoạt hình (Shorts Khoa học/Lịch sử, Chibi, Tối giản)
  {
    shortLabel: 'Nhà phát minh (Stick)',
    label: 'Stick-Bean Sticker · Nhà phát minh áo ghi-lê, khăn đỏ, tóc dựng',
    group: 'style',
    rigStyle: 'stick-sticker',
    stickerOutline: true,
    gender: 'male',
    ageGroup: 'young',
    parts: {
      hairStyle: 'spiky',
      facialHair: 'none',
      accessory: 'none',
      topStyle: 'inventor-vest',
      bottomStyle: 'long-pants',
      footwearStyle: 'leather-shoes',
    },
    palette: { skin: '#F9D689', hair: '#27272A', shirt: '#3B5998', pants: '#1E293B', shoes: '#18181B', accent: '#DC2626' },
  },
  {
    shortLabel: 'Lính gác Hoàng gia (Stick)',
    label: 'Stick-Bean Sticker · Mũ lông cao & quân phục đai chữ X trắng',
    group: 'style',
    rigStyle: 'stick-sticker',
    stickerOutline: true,
    gender: 'male',
    ageGroup: 'adult',
    parts: {
      hairStyle: 'short-neat',
      facialHair: 'none',
      accessory: 'bearskin-hat',
      topStyle: 'royal-guard',
      bottomStyle: 'long-pants',
      footwearStyle: 'leather-shoes',
    },
    palette: { skin: '#F9D689', hair: '#18181B', shirt: '#DC2626', pants: '#1E293B', shoes: '#111827', accent: '#FACC15' },
  },
  {
    shortLabel: 'Bé Chibi dễ thương',
    label: 'Phong cách Chibi mắt to · Tóc buộc 2 chùm dễ thương',
    group: 'style',
    rigStyle: 'chibi',
    stickerOutline: false,
    gender: 'female',
    ageGroup: 'young',
    parts: {
      hairStyle: 'pigtails',
      facialHair: 'none',
      accessory: 'none',
      topStyle: 't-shirt',
      bottomStyle: 'skirt',
      footwearStyle: 'sneakers',
    },
    palette: { skin: '#FDE2CE', hair: '#3B2314', shirt: '#F43F5E', pants: '#1E293B', shoes: '#F8FAFC', accent: '#FACC15' },
  },
  {
    shortLabel: 'Chuyên gia Tối giản (Flat)',
    label: 'Minh họa phẳng tối giản · Áo sơ mi, kính cận, hợp Infographic',
    group: 'style',
    rigStyle: 'flat-minimal',
    stickerOutline: false,
    gender: 'male',
    ageGroup: 'adult',
    parts: {
      hairStyle: 'short-neat',
      facialHair: 'none',
      accessory: 'glasses',
      topStyle: 'dress-shirt',
      bottomStyle: 'long-pants',
      footwearStyle: 'leather-shoes',
    },
    palette: { skin: '#F3C6A5', hair: '#1E293B', shirt: '#0EA5E9', pants: '#0F172A', shoes: '#1E293B', accent: '#F59E0B' },
  },
  // 5 mẫu nhân vật đời sống Việt Nam (Classic 2D)
  {
    shortLabel: 'Chú áo ba lỗ',
    label: 'Chú áo ba lỗ · quần đùi · dép tổ ong',
    group: 'vietnam',
    rigStyle: 'classic',
    stickerOutline: false,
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
    palette: { hair: '#27272A', shirt: '#F8FAFC', pants: '#334155', shoes: '#FEF08A', accent: '#F59E0B' },
  },
  {
    shortLabel: 'Ông nội áo bà ba',
    label: 'Ông nội tóc bạc · râu dài · áo bà ba',
    group: 'vietnam',
    rigStyle: 'classic',
    stickerOutline: false,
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
    palette: { hair: '#CBD5E1', shirt: '#78350F', pants: '#1E293B', shoes: '#E2E8F0', accent: '#F59E0B' },
  },
  {
    shortLabel: 'Cô nón lá',
    label: 'Cô nón lá · áo bà ba · dép tông',
    group: 'vietnam',
    rigStyle: 'classic',
    stickerOutline: false,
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
    palette: { hair: '#1E293B', shirt: '#0D9488', pants: '#18181B', shoes: '#0284C7', accent: '#F59E0B' },
  },
  {
    shortLabel: 'Học sinh khăn đỏ',
    label: 'Học sinh khăn quàng đỏ · quần đùi',
    group: 'vietnam',
    rigStyle: 'classic',
    stickerOutline: false,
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
    palette: { hair: '#18181B', shirt: '#F8FAFC', pants: '#1E3A8A', shoes: '#334155', accent: '#DC2626' },
  },
  {
    shortLabel: 'Áo dài Việt Nam',
    label: 'Áo dài Việt Nam · nón lá',
    group: 'vietnam',
    rigStyle: 'classic',
    stickerOutline: false,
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
    palette: { hair: '#18181B', shirt: '#E11D48', pants: '#F8FAFC', shoes: '#78350F', accent: '#F59E0B' },
  },
];

const SKIN_SWATCHES = ['#FDE2CE', '#F7D2B6', '#F3C6A5', '#E0AC84', '#C68B59', '#8D5524'] as const;

export interface CharactersViewProps {
  project: Project;
  localVoices: readonly TtsVoiceOption[];
  libraryCharacters?: readonly Character[];
  onSaveCharacterToLibrary?: (char: Character) => Promise<void> | void;
  onDeleteCharacterFromLibrary?: (charId: string) => Promise<void> | void;
  onUpdateProject: (updater: (prev: Project) => Project) => void;
  onNotify: (tone: 'success' | 'error' | 'warning' | 'info', message: string) => void;
}

export function CharactersView({
  project,
  localVoices,
  libraryCharacters = [],
  onSaveCharacterToLibrary,
  onDeleteCharacterFromLibrary,
  onUpdateProject,
  onNotify,
}: CharactersViewProps) {
  const [selectedId, setSelectedId] = useState<string>(() => project.characters[0]?.id ?? '');
  const [previewPose, setPreviewPose] = useState<Pose>('talk');
  const [previewEmotion, setPreviewEmotion] = useState<Emotion>('happy');
  const [previewMouth, setPreviewMouth] = useState<MouthShape>('medium');
  const [mobilePickerOpen, setMobilePickerOpen] = useState(false);
  const [modularCreatorOpen, setModularCreatorOpen] = useState(false);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [localCast, setLocalCast] = useState<Character[]>([]);
  const [localCastConfigured, setLocalCastConfigured] = useState(false);
  const [savingLocal, setSavingLocal] = useState(false);

  useEffect(() => {
    studioApi
      .getLocalCharacters()
      .then((res) => {
        setLocalCast(res.characters);
        setLocalCastConfigured(res.configured);
      })
      .catch(() => {});
  }, []);

  // Undo/Redo stack cục bộ cho danh sách nhân vật
  const [history, setHistory] = useState(() => createHistoryStack<Character[]>(project.characters, 40));
  const lastCommittedRef = useRef<Character[]>(project.characters);

  useEffect(() => {
    if (project.characters !== lastCommittedRef.current) {
      lastCommittedRef.current = project.characters;
      setHistory(createHistoryStack(project.characters, 40));
    }
  }, [project.characters]);

  const commitCharacters = useCallback(
    (nextChars: Character[]) => {
      lastCommittedRef.current = nextChars;
      setHistory((prev) => pushHistory(prev, nextChars));
      onUpdateProject((prev) => {
        // Nếu giới tính hoặc giọng đọc của nhân vật thay đổi, loại bỏ WAV cũ của nhân vật đó để tránh sai giọng người nói
        const prevById = new Map(prev.characters.map((c) => [c.id, c]));
        const changedVoiceIds = new Set<string>();
        for (const ch of nextChars) {
          const old = prevById.get(ch.id);
          if (old && (old.gender !== ch.gender || old.voiceId !== ch.voiceId)) {
            changedVoiceIds.add(ch.id);
          }
        }
        if (changedVoiceIds.size === 0) {
          return { ...prev, characters: nextChars };
        }
        const nextAudioMap = { ...prev.audioMap };
        for (const shot of prev.script.shots) {
          shot.lines.forEach((line, idx) => {
            if (changedVoiceIds.has(line.speaker)) {
              delete nextAudioMap[makeLineKey(shot.id, idx)];
            }
          });
        }
        return { ...prev, characters: nextChars, audioMap: nextAudioMap };
      });
    },
    [onUpdateProject],
  );

  const handleUndo = useCallback(() => {
    setHistory((prev) => {
      if (!canUndo(prev)) return prev;
      const next = undoHistory(prev);
      lastCommittedRef.current = next.present;
      onUpdateProject((p) => ({ ...p, characters: next.present }));
      return next;
    });
  }, [onUpdateProject]);

  const handleRedo = useCallback(() => {
    setHistory((prev) => {
      if (!canRedo(prev)) return prev;
      const next = redoHistory(prev);
      lastCommittedRef.current = next.present;
      onUpdateProject((p) => ({ ...p, characters: next.present }));
      return next;
    });
  }, [onUpdateProject]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable)) return;
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') {
        e.preventDefault();
        if (e.shiftKey) handleRedo();
        else handleUndo();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [handleUndo, handleRedo]);

  useEffect(() => {
    if (project.characters.length > 0 && !project.characters.some((c) => c.id === selectedId)) {
      setSelectedId(project.characters[0]!.id);
    }
  }, [project.characters, selectedId]);

  const selectedChar = project.characters.find((c) => c.id === selectedId) ?? project.characters[0] ?? null;

  // Sân khấu PixiJS v8 cố định 480×620 (scale bằng CSS, tự căn toàn thân kể cả nón lá/chiều cao lớn)
  const STAGE_W = 480;
  const STAGE_H = 620;
  const canvasHostRef = useRef<HTMLDivElement | null>(null);
  const pixiAppRef = useRef<Application | null>(null);
  const rigRef = useRef<ReturnType<typeof buildCharacterView> | null>(null);
  const [pixiReady, setPixiReady] = useState(false);

  useEffect(() => {
    let alive = true;
    const app = new Application();
    app
      .init({
        width: STAGE_W,
        height: STAGE_H,
        backgroundAlpha: 0,
        antialias: true,
        autoStart: false,
        preserveDrawingBuffer: true,
        preference: 'webgl',
      })
      .then(() => {
        if (!alive) {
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
          canvasHostRef.current.appendChild(app.canvas);
        }
        app.render();
        setPixiReady(true);
      });

    return () => {
      alive = false;
      setPixiReady(false);
      rigRef.current = null;
      if (pixiAppRef.current) {
        const gl = (pixiAppRef.current.renderer as { gl?: WebGLRenderingContext | null } | undefined)?.gl;
        pixiAppRef.current.destroy(true);
        try {
          if (gl && !gl.isContextLost()) gl.getExtension('WEBGL_lose_context')?.loseContext();
        } catch {
          // Bỏ qua nếu ngữ cảnh đã giải phóng
        }
        pixiAppRef.current = null;
      }
    };
  }, []);

  useEffect(() => {
    const app = pixiAppRef.current;
    if (!pixiReady || !app || !selectedChar) return;
    if (rigRef.current) {
      app.stage.removeChild(rigRef.current.root);
      rigRef.current.root.destroy({ children: true });
      rigRef.current = null;
    }

    const view = buildCharacterView(selectedChar);
    // Cập nhật tư thế/cảm xúc/khẩu hình trước để đo chính xác bounding box thực tế của nhân vật
    updateCharacterView(view, {
      pose: previewPose,
      emotion: previewEmotion,
      mouthShape: previewMouth,
      timeMs: 0,
      isSpeaking: previewMouth !== 'closed',
      facing: 'right',
    });

    const bounds = view.root.getLocalBounds();
    const padTop = 26;
    const padBottom = 34;
    const padX = 28;
    const availW = STAGE_W - padX * 2;
    const availH = STAGE_H - padTop - padBottom;

    // Giữ khác biệt chiều cao theo lứa tuổi/slider nhưng tự co gọn nếu đội nón lá/mũ cao hoặc tỷ lệ lớn
    const desiredScale = 0.86 * view.effectiveHeightScale;
    const maxScaleY = bounds.height > 0 ? availH / bounds.height : desiredScale;
    const maxScaleX = bounds.width > 0 ? availW / bounds.width : desiredScale;
    const fitScale = Math.min(desiredScale, maxScaleY, maxScaleX);

    view.root.scale.set(fitScale, fitScale);

    const renderedH = bounds.height * fitScale;
    const centerX = (bounds.minX + bounds.maxX) / 2;
    const rootX = STAGE_W / 2 - centerX * fitScale;
    const targetTop = padTop + Math.max(0, availH - renderedH) * 0.62;
    const rootY = targetTop - bounds.minY * fitScale;

    view.root.position.set(rootX, rootY);
    app.stage.addChild(view.root);
    rigRef.current = view;
    app.render();
  }, [pixiReady, selectedChar, previewPose, previewEmotion, previewMouth]);

  const updateSelected = (updater: (char: Character) => Character) => {
    if (!selectedChar) return;
    commitCharacters(project.characters.map((c) => (c.id === selectedChar.id ? updater(c) : c)));
  };

  const addCharacter = () => {
    const nextIdx = project.characters.length + 1;
    const seed = 3000 + nextIdx * 137;
    const gender: 'male' | 'female' = nextIdx % 2 === 0 ? 'female' : 'male';
    const created = generateCharacter(
      {
        id: `nv-${nextIdx}`,
        name: gender === 'female' ? `Nhân vật nữ ${nextIdx}` : `Nhân vật nam ${nextIdx}`,
        gender,
      },
      seed,
    );
    const prioritizedVoice = pickPrioritizedVoice({ gender, localVoices, random: true });
    const createdWithVoice = prioritizedVoice ? { ...created, voiceId: prioritizedVoice } : created;
    commitCharacters([...project.characters, createdWithVoice]);
    setSelectedId(createdWithVoice.id);
    onNotify('success', `Đã thêm nhân vật "${createdWithVoice.name}".`);
  };

  const handleAddModularCharacter = (created: Character) => {
    const uniqueId = project.characters.some((c) => c.id === created.id)
      ? `${created.id}-${project.characters.length + 1}`
      : created.id;
    const prioritizedVoice = pickPrioritizedVoice({ gender: created.gender, localVoices, random: false });
    const withVoice: Character = {
      ...created,
      id: uniqueId,
      voiceId: prioritizedVoice ?? created.voiceId,
    };
    commitCharacters([...project.characters, withVoice]);
    setSelectedId(withVoice.id);
    onNotify('success', `Đã thêm nhân vật 3D Modular "${withVoice.name}".`);
  };

  const duplicateSelected = () => {
    if (!selectedChar) return;
    const nextIdx = project.characters.length + 1;
    const clone: Character = {
      ...(JSON.parse(JSON.stringify(selectedChar)) as Character),
      id: `${selectedChar.id}-${nextIdx}`,
      name: `${selectedChar.name} (bản sao)`,
    };
    commitCharacters([...project.characters, clone]);
    setSelectedId(clone.id);
    onNotify('success', `Đã nhân đôi thành "${clone.name}".`);
  };

  const randomizeBySeed = () => {
    if (!selectedChar) return;
    const nextSeed = ((selectedChar.seed * 1664525 + 1013904223) >>> 0) % 99999 + 1;
    const generated = generateCharacter(
      {
        id: selectedChar.id,
        name: selectedChar.name,
        rigStyle: selectedChar.rigStyle ?? 'classic',
        stickerOutline: selectedChar.stickerOutline,
        gender: selectedChar.gender,
      },
      nextSeed,
    );
    updateSelected(() => generated);
    onNotify('info', `Đã tạo ngẫu nhiên ngoại hình mới theo seed #${nextSeed}.`);
  };

  const applyPreset = (preset: CharacterPreset) => {
    if (!selectedChar) return;
    updateSelected((c) => ({
      ...c,
      rigStyle: preset.rigStyle,
      stickerOutline: preset.stickerOutline,
      gender: preset.gender,
      ageGroup: preset.ageGroup,
      parts: { ...preset.parts },
      palette: { ...c.palette, ...preset.palette },
    }));
    onNotify('success', `Đã áp dụng mẫu "${preset.shortLabel}".`);
  };

  const exportPng = () => {
    const app = pixiAppRef.current;
    if (!app || !selectedChar) return;
    app.render();
    const dataUrl = app.canvas.toDataURL('image/png');
    const a = document.createElement('a');
    a.href = dataUrl;
    a.download = `${selectedChar.id}.png`;
    a.click();
    onNotify('success', `Đã xuất ảnh ${selectedChar.id}.png nền trong suốt.`);
  };

  const confirmDelete = () => {
    if (!confirmDeleteId) return;
    commitCharacters(project.characters.filter((c) => c.id !== confirmDeleteId));
    setConfirmDeleteId(null);
    onNotify('info', 'Đã xóa nhân vật (bấm Ctrl+Z để hoàn tác nếu cần).');
  };

  const voiceOptions = buildCharacterVoiceOptions({
    character: selectedChar ?? undefined,
    settings: project.settings,
    localVoices,
  });

  const randomizeVoiceForSelected = () => {
    if (!selectedChar) return;
    const picked = pickAlternateVoiceForCharacter({
      character: selectedChar,
      settings: project.settings,
      localVoices,
    });
    updateSelected((c) => ({ ...c, voiceId: picked }));
    onNotify('success', `Đã chọn ngẫu nhiên giọng: ${getVoiceDisplayLabel(picked, localVoices)}`);
  };

  const renderCharListItems = (onPicked?: () => void) => (
    <ul className="space-y-1.5">
      {project.characters.map((char) => {
        const active = char.id === selectedChar?.id;
        return (
          <li key={char.id}>
            <button
              type="button"
              onClick={() => {
                setSelectedId(char.id);
                onPicked?.();
              }}
              className={[
                'w-full text-left p-2.5 rounded-[var(--radius-md)] border transition-colors flex items-center gap-2.5 min-w-0',
                active
                  ? 'bg-primary-soft/70 border-primary/50'
                  : 'bg-surface border-border hover:border-border-strong hover:bg-surface-subtle/60',
              ].join(' ')}
            >
              <span
                className="w-8 h-8 rounded-full border border-border-strong shrink-0 inline-flex items-center justify-center text-xs font-bold text-white"
                style={{ backgroundColor: char.palette.shirt }}
              >
                {char.name.slice(0, 1).toUpperCase()}
              </span>
              <span className="min-w-0 flex-1">
                <span className="block text-xs font-semibold text-text truncate">{char.name}</span>
                <span className="block text-[11px] text-text-muted truncate">
                  {char.gender === 'female' ? 'Nữ' : 'Nam'} · {AGE_GROUP_LABELS[char.ageGroup]}
                </span>
              </span>
            </button>
          </li>
        );
      })}
    </ul>
  );

  const importFromLibrary = (libChar: Character, onPicked?: () => void, sourceLabel = 'Kho dùng chung') => {
    const existingIds = new Set(project.characters.map((c) => c.id));
    let id = libChar.id;
    let i = 2;
    while (existingIds.has(id)) {
      id = `${libChar.id}-${i}`;
      i += 1;
    }
    const imported: Character = {
      ...(JSON.parse(JSON.stringify(libChar)) as Character),
      id,
      name: existingIds.has(libChar.id) ? `${libChar.name} (Kho)` : libChar.name,
    };
    commitCharacters([...project.characters, imported]);
    setSelectedId(imported.id);
    onPicked?.();
    onNotify('success', `Đã nạp nhân vật "${imported.name}" từ ${sourceLabel} vào dự án.`);
  };

  const handleSaveToLocalCast = async (char: Character) => {
    setSavingLocal(true);
    try {
      const res = await studioApi.saveLocalCharacter(char);
      setLocalCast(res.characters);
      setLocalCastConfigured(res.configured);
      onNotify('success', `Đã lưu "${char.name}" vào Kho nhân vật riêng (không đưa lên Git).`);
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Không thể lưu vào Kho nhân vật riêng.');
    } finally {
      setSavingLocal(false);
    }
  };

  const handleDeleteFromLocalCast = async (charId: string) => {
    try {
      const res = await studioApi.deleteLocalCharacter(charId);
      setLocalCast(res.characters);
      setLocalCastConfigured(res.configured);
      onNotify('info', 'Đã gỡ nhân vật khỏi Kho riêng.');
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Không thể xóa nhân vật khỏi Kho riêng.');
    }
  };

  const renderSavedCastSection = (opts: {
    title: string;
    sourceLabel: string;
    chars: readonly Character[];
    isPrivate?: boolean;
    onDelete?: (id: string) => Promise<void> | void;
    onPicked?: () => void;
  }) => {
    if (opts.chars.length === 0) return null;
    return (
      <div className="pt-3 mt-3 border-t border-border space-y-2">
        <div className="flex items-center justify-between px-1">
          <span className="text-[11px] font-semibold uppercase tracking-wide text-text-muted flex items-center gap-1">
            {opts.isPrivate && <Lock className="w-3 h-3 text-amber-500" />}
            {opts.title} ({opts.chars.length})
          </span>
        </div>
        <ul className="space-y-1">
          {opts.chars.map((libChar) => (
            <li
              key={libChar.id}
              className="flex items-center gap-1.5 px-2 py-1.5 rounded-[var(--radius-md)] border border-border bg-surface-subtle/60"
            >
              <span
                className="w-6 h-6 rounded-full shrink-0 border border-border flex items-center justify-center text-[10px] font-bold text-white"
                style={{ backgroundColor: libChar.palette.shirt }}
              >
                {libChar.name.slice(0, 1).toUpperCase()}
              </span>
              <span className="min-w-0 flex-1 text-xs font-medium text-text truncate">{libChar.name}</span>
              <IconButton
                label={`Nạp "${libChar.name}" vào dự án`}
                size="sm"
                variant="ghost"
                icon={<Plus className="w-3.5 h-3.5 text-primary" />}
                onClick={() => importFromLibrary(libChar, opts.onPicked, opts.sourceLabel)}
              />
              {opts.onDelete && (
                <IconButton
                  label={`Xóa "${libChar.name}" khỏi ${opts.sourceLabel}`}
                  size="sm"
                  variant="ghost"
                  icon={<Trash2 className="w-3.5 h-3.5 text-danger" />}
                  onClick={() => void opts.onDelete?.(libChar.id)}
                />
              )}
            </li>
          ))}
        </ul>
      </div>
    );
  };

  const renderLibraryCharactersSection = (onPicked?: () => void) => (
    <>
      {renderSavedCastSection({
        title: 'Kho riêng (Local)',
        sourceLabel: 'Kho nhân vật riêng',
        chars: localCast,
        isPrivate: true,
        onDelete: handleDeleteFromLocalCast,
        onPicked,
      })}
      {renderSavedCastSection({
        title: 'Kho dùng chung',
        sourceLabel: 'Kho dùng chung',
        chars: libraryCharacters,
        onDelete: onDeleteCharacterFromLibrary,
        onPicked,
      })}
    </>
  );

  const renderCharList = (onPicked?: () => void) => (
    <div className="space-y-2.5">
      <Button
        variant="primary"
        size="sm"
        fullWidth
        leftIcon={<Plus className="w-4 h-4" />}
        onClick={() => {
          addCharacter();
          onPicked?.();
        }}
      >
        Thêm nhân vật mới
      </Button>
      {renderCharListItems(onPicked)}
      {renderLibraryCharactersSection(onPicked)}
    </div>
  );

  if (project.characters.length === 0) {
    return (
      <div className="h-full overflow-y-auto overscroll-contain flex items-center justify-center">
        <EmptyState
          icon={<Users className="w-5 h-5" />}
          title={VI.emptyStates.noCharactersTitle}
          description={VI.emptyStates.noCharactersDesc}
          action={
            <Button variant="primary" leftIcon={<Plus className="w-4 h-4" />} onClick={addCharacter}>
              Thêm nhân vật đầu tiên
            </Button>
          }
        />
      </div>
    );
  }

  return (
    <div className="h-full min-h-0 flex flex-col gap-3 overflow-hidden">
      {/* Header cố định */}
      <div className="shrink-0 flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0">
          <h1 className="text-lg sm:text-xl font-bold tracking-tight text-text truncate">Xưởng thiết kế nhân vật 2D</h1>
          <p className="text-xs text-text-muted mt-0.5 truncate">
            Tự do đổi phong cách hoạt hình (Việt 2D, Stick-Bean Sticker, Chibi, Tối giản), trang phục & giọng đọc theo từng chủ đề.
          </p>
        </div>
        <div className="flex items-center gap-1.5 shrink-0">
          <Button
            variant={modularCreatorOpen ? 'primary' : 'secondary'}
            size="sm"
            leftIcon={<Sparkles className="w-4 h-4" />}
            onClick={() => setModularCreatorOpen((prev) => !prev)}
          >
            {modularCreatorOpen ? 'Đóng xưởng 3D' : 'Tạo nhân vật 3D'}
          </Button>
          <IconButton
            label="Hoàn tác (Ctrl+Z)"
            variant="secondary"
            size="sm"
            disabled={!canUndo(history)}
            icon={<Undo2 className="w-4 h-4" />}
            onClick={handleUndo}
          />
          <IconButton
            label="Làm lại (Ctrl+Shift+Z)"
            variant="secondary"
            size="sm"
            disabled={!canRedo(history)}
            icon={<Redo2 className="w-4 h-4" />}
            onClick={handleRedo}
          />
          <Button
            variant="secondary"
            size="sm"
            className="lg:hidden"
            leftIcon={<Users className="w-4 h-4" />}
            onClick={() => setMobilePickerOpen(true)}
          >
            Nhân vật ({project.characters.length})
          </Button>
        </div>
      </div>

      {modularCreatorOpen && (
        <div className="shrink-0 max-h-[48vh] overflow-y-auto overscroll-contain">
          <ModularCharacterCreator
            onAddCharacter={handleAddModularCharacter}
            onClose={() => setModularCreatorOpen(false)}
          />
        </div>
      )}

      {/* Bố cục 3 cột khóa viewport: mỗi cột cuộn độc lập trên desktop, xếp dọc cuộn mượt trên mobile */}
      <div className="flex-1 min-h-0 flex flex-col md:flex-row gap-4 overflow-y-auto overscroll-contain md:overflow-hidden">
        {/* Cột 1: Danh sách nhân vật (Desktop sidebar) */}
        <aside className="hidden lg:flex flex-col w-[220px] xl:w-[236px] shrink-0 min-h-0 overflow-hidden rounded-[var(--radius-lg)] bg-surface border border-border">
          <div className="shrink-0 p-2.5 border-b border-border">
            <Button
              variant="primary"
              size="sm"
              fullWidth
              leftIcon={<Plus className="w-4 h-4" />}
              onClick={addCharacter}
            >
              Thêm nhân vật mới
            </Button>
          </div>
          <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain p-2.5">
            {renderCharListItems()}
            {renderLibraryCharactersSection()}
          </div>
        </aside>

        {/* Cột 2: Sân khấu xem trước Pixi 480×620 tự căn chuẩn toàn thân */}
        <div className="w-full md:w-[324px] xl:w-[356px] shrink-0 md:min-h-0 md:overflow-y-auto overscroll-contain">
          <div className="p-4 rounded-[var(--radius-lg)] bg-surface border border-border space-y-3.5">
            <div className="flex items-center justify-between gap-2">
              <div className="min-w-0">
                <div className="text-sm font-semibold text-text truncate">{selectedChar?.name}</div>
                <div className="text-[11px] font-mono tabular-nums text-text-muted truncate">
                  ID: {selectedChar?.id} · Seed #{selectedChar?.seed}
                </div>
              </div>
              <StatusPill tone="info" className="shrink-0">
                {selectedChar?.gender === 'female' ? 'Nữ' : 'Nam'}
              </StatusPill>
            </div>

            {/* Khung sân khấu Pixi giữ chuẩn tỷ lệ 480:620, nền studio nhẹ (PNG xuất vẫn trong suốt) */}
            <div className="mx-auto w-full max-w-[292px] aspect-[480/620] rounded-[var(--radius-md)] border border-border bg-[radial-gradient(ellipse_at_50%_36%,var(--cs-surface-raised)_0%,var(--cs-surface-subtle)_76%)] overflow-hidden flex items-center justify-center">
              <div ref={canvasHostRef} className="pixi-stage-host w-full h-full" />
            </div>

            {/* Điều khiển xem thử tư thế / cảm xúc / khẩu hình có nhãn rõ ràng, không cắt chữ */}
            <div className="space-y-2">
              <div className="grid grid-cols-2 gap-2">
                <div className="space-y-1 min-w-0">
                  <span className="block text-[11px] font-medium text-text-muted">Tư thế</span>
                  <Select
                    size="sm"
                    aria-label="Xem thử tư thế"
                    value={previewPose}
                    onChange={(e) => setPreviewPose(e.target.value as Pose)}
                    options={PoseSchema.options.map((p) => ({ value: p, label: POSE_LABELS[p] ?? p }))}
                  />
                </div>
                <div className="space-y-1 min-w-0">
                  <span className="block text-[11px] font-medium text-text-muted">Cảm xúc</span>
                  <Select
                    size="sm"
                    aria-label="Xem thử cảm xúc"
                    value={previewEmotion}
                    onChange={(e) => setPreviewEmotion(e.target.value as Emotion)}
                    options={EmotionSchema.options.map((em) => ({ value: em, label: EMOTION_LABELS[em] ?? em }))}
                  />
                </div>
              </div>
              <div className="space-y-1 min-w-0">
                <span className="block text-[11px] font-medium text-text-muted">Khẩu hình</span>
                <Select
                  size="sm"
                  aria-label="Xem thử khẩu hình"
                  value={previewMouth}
                  onChange={(e) => setPreviewMouth(e.target.value as MouthShape)}
                  options={MouthShapeSchema.options.map((m) => ({ value: m, label: MOUTH_LABELS[m] }))}
                />
              </div>
            </div>

            {/* Nút hành động nhân vật */}
            <div className="grid grid-cols-2 gap-2 pt-0.5">
              <Button variant="soft" size="sm" leftIcon={<Dices className="w-4 h-4" />} onClick={randomizeBySeed}>
                Ngẫu nhiên seed
              </Button>
              <Button variant="secondary" size="sm" leftIcon={<Download className="w-4 h-4" />} onClick={exportPng}>
                Xuất PNG
              </Button>
              <Button variant="secondary" size="sm" leftIcon={<Copy className="w-4 h-4" />} onClick={duplicateSelected}>
                {VI.app.actions.duplicate}
              </Button>
              <Button
                variant="ghost"
                size="sm"
                className="text-danger hover:bg-danger-soft"
                disabled={project.characters.length <= 1}
                leftIcon={<Trash2 className="w-4 h-4" />}
                onClick={() => selectedChar && setConfirmDeleteId(selectedChar.id)}
              >
                Xóa nhân vật
              </Button>
              {selectedChar && (
                <Button
                  variant="soft"
                  size="sm"
                  className="col-span-2"
                  loading={savingLocal}
                  leftIcon={<Lock className="w-3.5 h-3.5" />}
                  onClick={() => void handleSaveToLocalCast(selectedChar)}
                >
                  {localCastConfigured ? 'Lưu vào Kho riêng (Local)' : 'Tạo & Lưu vào Kho riêng'}
                </Button>
              )}
              {onSaveCharacterToLibrary && selectedChar && (
                <Button
                  variant="secondary"
                  size="sm"
                  className="col-span-2"
                  leftIcon={<BookmarkPlus className="w-4 h-4" />}
                  onClick={() => void onSaveCharacterToLibrary(selectedChar)}
                >
                  Lưu vào Kho dùng chung
                </Button>
              )}
            </div>
          </div>
        </div>

        {/* Cột 3: 5 mẫu 1-chạm + 5 nhóm điều khiển (cuộn độc lập) */}
        {selectedChar && (
          <div className="flex-1 min-w-0 md:min-h-0 md:overflow-y-auto overscroll-contain md:pr-1 space-y-4 pb-2">
            {/* Thư viện mẫu nhân vật 1-chạm theo phong cách & chủ đề */}
            <div className="p-4 rounded-[var(--radius-lg)] bg-surface border border-border space-y-3">
              <div className="flex items-center gap-1.5 text-xs font-semibold text-text">
                <Sparkles className="w-3.5 h-3.5 text-primary shrink-0" />
                <span>Thư viện mẫu 1-chạm đa phong cách hoạt hình</span>
              </div>
              <div className="space-y-2">
                <div className="text-[11px] font-medium text-text-muted">Khoa học / Lịch sử / Chibi / Infographic</div>
                <div className="flex flex-wrap gap-2">
                  {CHARACTER_PRESETS.filter((p) => p.group === 'style').map((preset) => (
                    <Button
                      key={preset.shortLabel}
                      variant="soft"
                      size="sm"
                      title={preset.label}
                      onClick={() => applyPreset(preset)}
                    >
                      {preset.shortLabel}
                    </Button>
                  ))}
                </div>
              </div>
              <div className="space-y-2 pt-2 border-t border-border/70">
                <div className="text-[11px] font-medium text-text-muted">Đời sống Việt Nam (Hoạt hình 2D chuẩn)</div>
                <div className="flex flex-wrap gap-2">
                  {CHARACTER_PRESETS.filter((p) => p.group === 'vietnam').map((preset) => (
                    <Button
                      key={preset.shortLabel}
                      variant="secondary"
                      size="sm"
                      title={preset.label}
                      onClick={() => applyPreset(preset)}
                    >
                      {preset.shortLabel}
                    </Button>
                  ))}
                </div>
              </div>
            </div>

            {/* 1. Ngoại hình & Phong cách hoạt hình */}
            <Accordion title="1. Phong cách & Ngoại hình" subtitle="Loại hình hoạt hình, viền sticker, giới tính, lứa tuổi, tóc và râu" defaultOpen>
              <div className="space-y-3.5">
                <div className="p-3 rounded-[var(--radius-md)] bg-surface-subtle border border-border space-y-3">
                  <FormField
                    label="Phong cách hoạt hình nhân vật"
                    hint="Mỗi nhân vật có thể dùng một phong cách riêng phù hợp chủ đề video."
                  >
                    {({ id, describedBy }) => (
                      <Select
                        id={id}
                        aria-describedby={describedBy}
                        value={selectedChar.rigStyle ?? 'classic'}
                        onChange={(e) => {
                          const nextStyle = e.target.value as CharacterStyle;
                          updateSelected((c) => ({
                            ...c,
                            rigStyle: nextStyle,
                            stickerOutline:
                              nextStyle === 'stick-sticker'
                                ? (c.stickerOutline ?? true)
                                : c.rigStyle === 'stick-sticker'
                                  ? false
                                  : c.stickerOutline,
                          }));
                        }}
                        options={CharacterStyleSchema.options.map((st) => ({
                          value: st,
                          label: CHARACTER_STYLE_LABELS[st] ?? st,
                        }))}
                      />
                    )}
                  </FormField>
                  <Switch
                    checked={selectedChar.stickerOutline ?? (selectedChar.rigStyle === 'stick-sticker')}
                    onChange={(checked) => updateSelected((c) => ({ ...c, stickerOutline: checked }))}
                    label="Viền trắng cắt Sticker nổi bật (chuẩn video Shorts 2.5D)"
                  />
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <FormField label="Tên nhân vật">
                  {({ id }) => (
                    <Input
                      id={id}
                      value={selectedChar.name}
                      onChange={(e) => updateSelected((c) => ({ ...c, name: e.target.value }))}
                    />
                  )}
                </FormField>
                <FormField label="Giới tính">
                  {({ id }) => (
                    <Select
                      id={id}
                      value={selectedChar.gender}
                      onChange={(e) => updateSelected((c) => ({ ...c, gender: e.target.value as 'male' | 'female' }))}
                      options={[
                        { value: 'male', label: 'Nam' },
                        { value: 'female', label: 'Nữ' },
                      ]}
                    />
                  )}
                </FormField>
                <FormField label="Lứa tuổi">
                  {({ id }) => (
                    <Select
                      id={id}
                      value={selectedChar.ageGroup}
                      onChange={(e) => updateSelected((c) => ({ ...c, ageGroup: e.target.value as AgeGroup }))}
                      options={AgeGroupSchema.options.map((a) => ({ value: a, label: AGE_GROUP_LABELS[a] ?? a }))}
                    />
                  )}
                </FormField>
                <FormField label="Kiểu tóc">
                  {({ id }) => (
                    <Select
                      id={id}
                      value={selectedChar.parts.hairStyle}
                      onChange={(e) =>
                        updateSelected((c) => ({ ...c, parts: { ...c.parts, hairStyle: e.target.value as HairStyle } }))
                      }
                      options={HairStyleSchema.options.map((h) => ({ value: h, label: HAIR_STYLE_LABELS[h] ?? h }))}
                    />
                  )}
                </FormField>
                <FormField label="Kiểu râu">
                  {({ id }) => (
                    <Select
                      id={id}
                      value={selectedChar.parts.facialHair}
                      onChange={(e) =>
                        updateSelected((c) => ({
                          ...c,
                          parts: { ...c.parts, facialHair: e.target.value as FacialHair },
                        }))
                      }
                      options={FacialHairSchema.options.map((f) => ({ value: f, label: FACIAL_HAIR_LABELS[f] ?? f }))}
                    />
                  )}
                </FormField>
                <FormField label="Seed cố định" hint="Cùng số seed sẽ tạo lại đúng diện mạo.">
                  {({ id, describedBy }) => (
                    <Input
                      id={id}
                      type="number"
                      aria-describedby={describedBy}
                      className="font-mono tabular-nums"
                      value={selectedChar.seed}
                      onChange={(e) => updateSelected((c) => ({ ...c, seed: Math.max(1, Number(e.target.value) || 1) }))}
                    />
                  )}
                </FormField>
              </div>
              </div>
            </Accordion>

            {/* 2. Trang phục */}
            <Accordion title="2. Trang phục & Phụ kiện" subtitle="Áo, quần/váy, giày dép và phụ kiện đầu/cổ" defaultOpen>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <FormField label="Kiểu áo">
                  {({ id }) => (
                    <Select
                      id={id}
                      value={selectedChar.parts.topStyle}
                      onChange={(e) =>
                        updateSelected((c) => ({ ...c, parts: { ...c.parts, topStyle: e.target.value as TopStyle } }))
                      }
                      options={TopStyleSchema.options.map((t) => ({ value: t, label: TOP_STYLE_LABELS[t] ?? t }))}
                    />
                  )}
                </FormField>
                <FormField label="Quần / Váy">
                  {({ id }) => (
                    <Select
                      id={id}
                      value={selectedChar.parts.bottomStyle}
                      onChange={(e) =>
                        updateSelected((c) => ({
                          ...c,
                          parts: { ...c.parts, bottomStyle: e.target.value as BottomStyle },
                        }))
                      }
                      options={BottomStyleSchema.options.map((b) => ({ value: b, label: BOTTOM_STYLE_LABELS[b] ?? b }))}
                    />
                  )}
                </FormField>
                <FormField label="Giày / Dép">
                  {({ id }) => (
                    <Select
                      id={id}
                      value={selectedChar.parts.footwearStyle}
                      onChange={(e) =>
                        updateSelected((c) => ({
                          ...c,
                          parts: { ...c.parts, footwearStyle: e.target.value as FootwearStyle },
                        }))
                      }
                      options={FootwearStyleSchema.options.map((f) => ({
                        value: f,
                        label: FOOTWEAR_STYLE_LABELS[f] ?? f,
                      }))}
                    />
                  )}
                </FormField>
                <FormField label="Phụ kiện">
                  {({ id }) => (
                    <Select
                      id={id}
                      value={selectedChar.parts.accessory}
                      onChange={(e) =>
                        updateSelected((c) => ({
                          ...c,
                          parts: { ...c.parts, accessory: e.target.value as Accessory },
                        }))
                      }
                      options={AccessorySchema.options.map((a) => ({ value: a, label: ACCESSORY_LABELS[a] ?? a }))}
                    />
                  )}
                </FormField>
              </div>
            </Accordion>

            {/* 3. Màu sắc */}
            <Accordion title="3. Màu sắc" subtitle="Chọn nhanh bằng bảng màu hoặc mã hex tùy chỉnh">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <ColorSwatchPicker
                  label="Màu da"
                  value={selectedChar.palette.skin}
                  swatches={SKIN_SWATCHES}
                  onChange={(hex) => updateSelected((c) => ({ ...c, palette: { ...c.palette, skin: hex } }))}
                />
                <ColorSwatchPicker
                  label="Màu tóc"
                  value={selectedChar.palette.hair}
                  onChange={(hex) => updateSelected((c) => ({ ...c, palette: { ...c.palette, hair: hex } }))}
                />
                <ColorSwatchPicker
                  label="Màu áo"
                  value={selectedChar.palette.shirt}
                  onChange={(hex) => updateSelected((c) => ({ ...c, palette: { ...c.palette, shirt: hex } }))}
                />
                <ColorSwatchPicker
                  label="Màu quần / váy"
                  value={selectedChar.palette.pants}
                  onChange={(hex) => updateSelected((c) => ({ ...c, palette: { ...c.palette, pants: hex } }))}
                />
                <ColorSwatchPicker
                  label="Màu giày / dép"
                  value={selectedChar.palette.shoes}
                  onChange={(hex) => updateSelected((c) => ({ ...c, palette: { ...c.palette, shoes: hex } }))}
                />
                <ColorSwatchPicker
                  label="Màu điểm nhấn"
                  value={selectedChar.palette.accent}
                  onChange={(hex) => updateSelected((c) => ({ ...c, palette: { ...c.palette, accent: hex } }))}
                />
              </div>
            </Accordion>

            {/* 4. Tỷ lệ hình thể */}
            <Accordion title="4. Tỷ lệ hình thể" subtitle="Chiều cao, kích thước đầu và độ rộng vai">
              <div className="space-y-4">
                <Slider
                  label="Tỷ lệ chiều cao"
                  min={0.75}
                  max={1.2}
                  step={0.02}
                  value={selectedChar.proportions.heightScale}
                  valueLabel={`${Math.round(selectedChar.proportions.heightScale * 100)}%`}
                  onChange={(v) =>
                    updateSelected((c) => ({ ...c, proportions: { ...c.proportions, heightScale: v } }))
                  }
                />
                <Slider
                  label="Tỷ lệ đầu"
                  min={0.85}
                  max={1.25}
                  step={0.02}
                  value={selectedChar.proportions.headScale}
                  valueLabel={`${Math.round(selectedChar.proportions.headScale * 100)}%`}
                  onChange={(v) =>
                    updateSelected((c) => ({ ...c, proportions: { ...c.proportions, headScale: v } }))
                  }
                />
                <Slider
                  label="Độ rộng vai"
                  min={0.8}
                  max={1.25}
                  step={0.02}
                  value={selectedChar.proportions.shoulderScale}
                  valueLabel={`${Math.round(selectedChar.proportions.shoulderScale * 100)}%`}
                  onChange={(v) =>
                    updateSelected((c) => ({ ...c, proportions: { ...c.proportions, shoulderScale: v } }))
                  }
                />
              </div>
            </Accordion>

            {/* 5. Giọng đọc */}
            <Accordion title="5. Giọng đọc riêng" subtitle={`Hiện tại: ${selectedChar.voiceId}`}>
              <div className="space-y-2.5">
                <FormField
                  label="Giọng đọc cho nhân vật này"
                  hint="Để Tự động sẽ ưu tiên giọng có ⭐ và miền Bắc → Nam → Trung theo giới tính."
                >
                  {({ id, describedBy }) => (
                    <div className="flex items-center gap-2">
                      <div className="flex-1 min-w-0">
                        <Select
                          id={id}
                          aria-describedby={describedBy}
                          value={selectedChar.voiceId}
                          onChange={(e) => updateSelected((c) => ({ ...c, voiceId: e.target.value }))}
                          options={voiceOptions}
                        />
                      </div>
                      <Button
                        variant="secondary"
                        size="sm"
                        leftIcon={<Dices className="w-3.5 h-3.5" />}
                        onClick={randomizeVoiceForSelected}
                        title="Chọn ngẫu nhiên giọng ưu tiên (⭐ · Bắc → Nam → Trung)"
                      >
                        Ngẫu nhiên
                      </Button>
                    </div>
                  )}
                </FormField>
              </div>
            </Accordion>
          </div>
        )}
      </div>

      {/* Mobile/Tablet character picker */}
      <BottomSheet open={mobilePickerOpen} onClose={() => setMobilePickerOpen(false)} title="Danh sách nhân vật">
        {renderCharList(() => setMobilePickerOpen(false))}
      </BottomSheet>

      <ConfirmDialog
        open={Boolean(confirmDeleteId)}
        onClose={() => setConfirmDeleteId(null)}
        onConfirm={confirmDelete}
        title="Xóa nhân vật này?"
        description="Nếu kịch bản đang dùng nhân vật này, các câu thoại tương ứng sẽ cần chọn lại người nói. Bạn vẫn có thể bấm Ctrl+Z để hoàn tác."
        confirmLabel="Xóa nhân vật"
      />
    </div>
  );
}
