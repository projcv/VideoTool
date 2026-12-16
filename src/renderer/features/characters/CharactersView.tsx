import {
  BookmarkPlus,
  Check,
  Copy,
  Dices,
  Edit3,
  Plus,
  Search,
  Sparkles,
  Trash2,
  Users,
} from 'lucide-react';
import { Application, Container } from 'pixi.js';
import { useEffect, useMemo, useRef, useState } from 'react';
import type { ProductionPack } from '../../../packs';
import { generateCharacter } from '../../../character/poses';
import { buildCharacterView, updateCharacterView } from '../../../character/rig';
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
  type Pose,
  type Project,
  type TopStyle,
} from '../../../shared/schemas';
import { studioApi } from '../../services/apiClient';
import {
  buildCharacterVoiceOptions,
  pickPrioritizedVoice,
  type TtsVoiceOption,
} from '../../services/ttsClient';
import {
  Button,
  ColorSwatchPicker,
  ConfirmDialog,
  Drawer,
  EmptyState,
  FormField,
  IconButton,
  Input,
  Select,
  Slider,
  Switch,
} from '../../ui';
import { makeUniqueAssetId, slugifyAssetId } from '../assets/assetPresets';
import { CharacterMiniThumbnail } from '../assets/assetThumbnails';
import { ASSET_VAULT_FILTER_LABELS, type AssetVaultSourceFilter } from '../assets/assetVaultFilter';

interface CharacterPreset {
  id: string;
  shortLabel: string;
  tagline: string;
  rigStyle: CharacterStyle;
  stickerOutline?: boolean;
  gender: 'male' | 'female';
  ageGroup: AgeGroup;
  parts: Character['parts'];
  palette: Character['palette'];
}

const BUILTIN_CHARACTER_PRESETS: readonly CharacterPreset[] = [
  {
    id: 'preset-nha-phat-minh',
    shortLabel: 'Nhà phát minh (Sticker)',
    tagline: 'Áo ghi-lê, khăn đỏ, viền sticker trắng nổi bật',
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
    id: 'preset-mc-nam-van-phong',
    shortLabel: 'MC Nam Văn phòng',
    tagline: 'Sơ mi xanh thanh lịch, hợp tài chính & giải thích',
    rigStyle: 'classic',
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
    palette: { skin: '#F6C69C', hair: '#1E293B', shirt: '#2563EB', pants: '#1E293B', shoes: '#0F172A', accent: '#F59E0B' },
  },
  {
    id: 'preset-nu-ke-chuyen',
    shortLabel: 'Nữ Kể chuyện (Ấm áp)',
    tagline: 'Tóc dài mềm mại, trang phục sáng hiện đại',
    rigStyle: 'classic',
    stickerOutline: false,
    gender: 'female',
    ageGroup: 'young',
    parts: {
      hairStyle: 'long-straight',
      facialHair: 'none',
      accessory: 'none',
      topStyle: 'jacket',
      bottomStyle: 'skirt',
      footwearStyle: 'sneakers',
    },
    palette: { skin: '#FAD2B0', hair: '#3B2314', shirt: '#E11D48', pants: '#334155', shoes: '#F8FAFC', accent: '#FBBF24' },
  },
  {
    id: 'preset-chibi-hien-dai',
    shortLabel: 'Nhân vật Chibi Dễ thương',
    tagline: 'Tỷ lệ đầu lớn biểu cảm mạnh, hợp video ngắn',
    rigStyle: 'chibi',
    stickerOutline: true,
    gender: 'female',
    ageGroup: 'young',
    parts: {
      hairStyle: 'bob',
      facialHair: 'none',
      accessory: 'glasses',
      topStyle: 't-shirt',
      bottomStyle: 'shorts',
      footwearStyle: 'sneakers',
    },
    palette: { skin: '#FCE0C6', hair: '#1F2937', shirt: '#10B981', pants: '#1E293B', shoes: '#FFFFFF', accent: '#F59E0B' },
  },
  {
    id: 'preset-chuyen-gia-trung-nien',
    shortLabel: 'Chuyên gia Trung niên',
    tagline: 'Áo sơ mi chỉn chu, giọng đĩnh đạc đáng tin cậy',
    rigStyle: 'classic',
    stickerOutline: false,
    gender: 'male',
    ageGroup: 'middle-aged',
    parts: {
      hairStyle: 'short-neat',
      facialHair: 'mustache',
      accessory: 'glasses',
      topStyle: 'dress-shirt',
      bottomStyle: 'long-pants',
      footwearStyle: 'leather-shoes',
    },
    palette: { skin: '#EDBE93', hair: '#334155', shirt: '#1E293B', pants: '#0F172A', shoes: '#0F172A', accent: '#38BDF8' },
  },
];

const CHAR_STAGE_W = 420;
const CHAR_STAGE_H = 460;

const SKIN_SWATCHES = ['#FCE0C6', '#FAD2B0', '#F6C69C', '#E8B082', '#D19363', '#A96B42'];
const HAIR_SWATCHES = ['#0F172A', '#1E293B', '#3B2314', '#6D4C3D', '#B45309', '#64748B', '#E2E8F0'];
const SHIRT_SWATCHES = ['#2563EB', '#0EA5E9', '#10B981', '#F59E0B', '#EF4444', '#E11D48', '#8B5CF6', '#1E293B'];

export interface CharactersViewProps {
  project: Project;
  activePack?: ProductionPack | null;
  localVoices: readonly TtsVoiceOption[];
  libraryCharacters?: readonly Character[];
  onUpdateProject: (updater: (prev: Project) => Project) => void;
  onSaveCharacterToLibrary?: (char: Character) => void;
  onDeleteCharacterFromLibrary?: (charId: string) => void;
  onLocalCastMutated?: () => void;
  onNotify: (tone: 'success' | 'error' | 'warning' | 'info', message: string) => void;
}

interface UnifiedCharacterItem {
  key: string;
  id: string;
  source: 'builtin' | 'saved';
  character: Character;
  tagline: string;
}

function buildCharacterFromPreset(preset: CharacterPreset, id: string, voiceId: string): Character {
  return {
    id,
    name: preset.shortLabel,
    seed: 100 + Math.floor(Math.random() * 9000),
    rigStyle: preset.rigStyle,
    stickerOutline: preset.stickerOutline,
    gender: preset.gender,
    ageGroup: preset.ageGroup,
    voiceId,
    parts: { ...preset.parts },
    palette: { ...preset.palette },
    proportions: { heightScale: 1, headScale: 1, shoulderScale: 1 },
  };
}

export function CharactersView({
  project,
  activePack,
  localVoices,
  libraryCharacters = [],
  onUpdateProject,
  onSaveCharacterToLibrary,
  onDeleteCharacterFromLibrary,
  onLocalCastMutated,
  onNotify,
}: CharactersViewProps) {
  const [sourceFilter, setSourceFilter] = useState<AssetVaultSourceFilter>('all');
  const [query, setQuery] = useState('');
  const [showOtherPacks, setShowOtherPacks] = useState(false);
  const [localCast, setLocalCast] = useState<Character[]>([]);

  const [selectedKey, setSelectedKey] = useState<string>(() => {
    const first = project.characters[0] ?? libraryCharacters[0];
    return first ? `saved:${first.id}` : `builtin:${BUILTIN_CHARACTER_PRESETS[0]!.id}`;
  });

  const [previewPose, setPreviewPose] = useState<Pose>('talk');
  const [previewEmotion, setPreviewEmotion] = useState<Emotion>('happy');
  const [previewSticker, setPreviewSticker] = useState(
    () => Boolean(activePack && activePack.character.stickerOutlinePx > 0),
  );
  const [targetShotId, setTargetShotId] = useState<string>(() => project.script.shots[0]?.id ?? '');
  const [pendingDelete, setPendingDelete] = useState<Character | null>(null);

  // Slide-Over Drawer editor state
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [drawerMode, setDrawerMode] = useState<'create' | 'edit'>('create');
  const [draft, setDraft] = useState<Character | null>(null);

  const stageHostRef = useRef<HTMLDivElement | null>(null);
  const pixiAppRef = useRef<Application | null>(null);
  const [pixiReady, setPixiReady] = useState(false);

  // Load persistent local-characters vault on mount
  useEffect(() => {
    let active = true;
    studioApi
      .getLocalCharacters()
      .then((res) => {
        if (active) setLocalCast(res.characters ?? []);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (!project.script.shots.some((s) => s.id === targetShotId)) {
      setTargetShotId(project.script.shots[0]?.id ?? '');
    }
  }, [project.script.shots, targetShotId]);

  const savedCharacters = useMemo<Character[]>(() => {
    const map = new Map<string, Character>();
    for (const c of libraryCharacters) map.set(c.id, c);
    for (const c of localCast) map.set(c.id, c);
    for (const c of project.characters) map.set(c.id, c);
    return Array.from(map.values());
  }, [libraryCharacters, localCast, project.characters]);

  const allItems = useMemo<UnifiedCharacterItem[]>(() => {
    const items: UnifiedCharacterItem[] = [];
    for (const char of savedCharacters) {
      items.push({
        key: `saved:${char.id}`,
        id: char.id,
        source: 'saved',
        character: char,
        tagline: `${CHARACTER_STYLE_LABELS[char.rigStyle] ?? char.rigStyle} · ${char.gender === 'female' ? 'Nữ' : 'Nam'}`,
      });
    }
    for (const preset of BUILTIN_CHARACTER_PRESETS) {
      const char = buildCharacterFromPreset(preset, preset.id, 'auto');
      items.push({
        key: `builtin:${preset.id}`,
        id: preset.id,
        source: 'builtin',
        character: char,
        tagline: preset.tagline,
      });
    }
    return items;
  }, [savedCharacters]);

  const filteredItems = useMemo(() => {
    const q = query.trim().toLowerCase();
    return allItems.filter((item) => {
      if (sourceFilter !== 'all' && item.source !== sourceFilter) return false;
      if (
        activePack &&
        !showOtherPacks &&
        item.source === 'builtin' &&
        item.character.rigStyle !== activePack.character.rigStyle &&
        activePack.character.rigStyle !== 'classic'
      ) {
        // Keep presets compatible with active pack's rig style by default
        return false;
      }
      if (!q) return true;
      return (
        item.character.name.toLowerCase().includes(q) ||
        item.id.toLowerCase().includes(q) ||
        item.tagline.toLowerCase().includes(q)
      );
    });
  }, [allItems, sourceFilter, query, activePack, showOtherPacks]);

  const selectedItem = useMemo(
    () => allItems.find((i) => i.key === selectedKey) ?? filteredItems[0] ?? allItems[0] ?? null,
    [allItems, filteredItems, selectedKey],
  );

  useEffect(() => {
    if (selectedItem) {
      setPreviewSticker(Boolean(selectedItem.character.stickerOutline));
    }
  }, [selectedItem?.key]);

  // Mount single PixiJS character stage
  useEffect(() => {
    let mounted = true;
    const host = stageHostRef.current;
    if (!host) return;
    host.innerHTML = '';

    const app = new Application();
    app
      .init({
        width: CHAR_STAGE_W,
        height: CHAR_STAGE_H,
        backgroundColor: 0x0b101d,
        antialias: true,
        resolution: 1,
        autoDensity: false,
      })
      .then(() => {
        if (!mounted) {
          app.destroy(true, { children: true });
          return;
        }
        app.canvas.style.width = '100%';
        app.canvas.style.height = '100%';
        app.canvas.style.objectFit = 'contain';
        app.canvas.style.display = 'block';
        host.appendChild(app.canvas);
        pixiAppRef.current = app;
        setPixiReady(true);
      })
      .catch(() => {});

    return () => {
      mounted = false;
      setPixiReady(false);
      if (pixiAppRef.current) {
        const inst = pixiAppRef.current;
        pixiAppRef.current = null;
        try {
          const gl = inst.canvas?.getContext?.('webgl2') || inst.canvas?.getContext?.('webgl');
          inst.destroy(true, { children: true });
          gl?.getExtension?.('WEBGL_lose_context')?.loseContext();
        } catch {
          // ignore
        }
      }
    };
  }, []);

  const previewCharacter = useMemo<Character | null>(() => {
    const base = drawerOpen && draft ? draft : selectedItem?.character ?? null;
    if (!base) return null;
    return { ...base, stickerOutline: previewSticker };
  }, [drawerOpen, draft, selectedItem, previewSticker]);

  // Render live animated character inside an auto-fitted holder so updateCharacterView never overrides stage framing
  useEffect(() => {
    const app = pixiAppRef.current;
    if (!app || !pixiReady || !previewCharacter) return;

    const removed = app.stage.removeChildren();
    for (const child of removed) child.destroy({ children: true });

    const holder = new Container();
    const stickerPx = previewCharacter.stickerOutline
      ? Math.max(8, activePack?.character.stickerOutlinePx || 10)
      : 0;
    const view = buildCharacterView(previewCharacter, { stickerOutlinePx: stickerPx });
    holder.addChild(view.root);
    app.stage.addChild(holder);

    // Apply initial pose so view.root.scale (effectiveHeightScale) & limb transforms are reflected in bounds
    updateCharacterView(view, {
      pose: previewPose,
      emotion: previewEmotion,
      mouthShape: 'closed',
      timeMs: 0,
      isSpeaking: false,
      facing: 'right',
    });

    // Compute exact bounds including hair, tall hats/accessories, sticker outline dilation, and animation headroom
    const bounds = holder.getLocalBounds();
    const outlinePad = previewCharacter.stickerOutline ? stickerPx + 14 : 10;
    const motionPadTop = 20;
    const motionPadBottom = 10;
    const motionPadX = 24;

    const minX = Number.isFinite(bounds.minX) ? bounds.minX - outlinePad - motionPadX : -120;
    const maxX = Number.isFinite(bounds.maxX) ? bounds.maxX + outlinePad + motionPadX : 120;
    const minY = Number.isFinite(bounds.minY) ? bounds.minY - outlinePad - motionPadTop : -520;
    const maxY = Number.isFinite(bounds.maxY) ? bounds.maxY + outlinePad + motionPadBottom : 24;

    const contentW = Math.max(140, maxX - minX);
    const contentH = Math.max(240, maxY - minY);

    const stagePadX = 20;
    const stagePadTop = 20;
    const stagePadBottom = 18;
    const availW = CHAR_STAGE_W - stagePadX * 2;
    const availH = CHAR_STAGE_H - stagePadTop - stagePadBottom;

    const fitScale = Math.min(availW / contentW, availH / contentH, 0.84);
    const centerX = (minX + maxX) * 0.5;
    const centerY = (minY + maxY) * 0.5;

    holder.scale.set(fitScale);
    holder.position.set(
      CHAR_STAGE_W * 0.5 - centerX * fitScale,
      stagePadTop + availH * 0.5 - centerY * fitScale,
    );

    let rafId = 0;
    const started = performance.now();
    const tick = (now: number) => {
      const elapsedMs = now - started;
      const elapsedSec = elapsedMs / 1000;
      const talking = previewPose === 'talk' || previewPose === 'point' || previewPose === 'cheer';
      const mouth = talking ? (Math.sin(elapsedSec * 9) > 0.2 ? 'medium' : 'small') : 'closed';
      updateCharacterView(view, {
        pose: previewPose,
        emotion: previewEmotion,
        mouthShape: mouth,
        timeMs: elapsedMs,
        isSpeaking: talking,
        facing: 'right',
      });
      rafId = requestAnimationFrame(tick);
    };
    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [pixiReady, previewCharacter, previewPose, previewEmotion, activePack?.character.stickerOutlinePx]);

  const existingIds = useMemo(() => new Set(savedCharacters.map((c) => c.id)), [savedCharacters]);

  const persistCharacterEverywhere = async (char: Character) => {
    // 1. Save into active session project
    onUpdateProject((prev) => {
      const exists = prev.characters.some((c) => c.id === char.id);
      return {
        ...prev,
        characters: exists
          ? prev.characters.map((c) => (c.id === char.id ? char : c))
          : [...prev.characters, char],
      };
    });

    // 2. Persist immediately to StudioLibrary + local-characters vault
    onSaveCharacterToLibrary?.(char);
    try {
      const res = await studioApi.saveLocalCharacter(char);
      setLocalCast(res.characters ?? []);
      onLocalCastMutated?.();
    } catch {
      // Fallback already handled via StudioLibrary
    }
  };

  const openCreateDrawer = () => {
    const preferredRig = activePack?.character.rigStyle ?? 'classic';
    const voiceId = pickPrioritizedVoice({ gender: 'male', localVoices }) ?? 'auto';
    const fresh = generateCharacter(
      {
        id: makeUniqueAssetId('nhan-vat', existingIds),
        name: 'Nhân vật mới',
        rigStyle: preferredRig,
        stickerOutline: Boolean(activePack && activePack.character.stickerOutlinePx > 0),
        voiceId,
      },
      Math.floor(1000 + Math.random() * 8999),
    );
    setDraft(fresh);
    setPreviewSticker(Boolean(fresh.stickerOutline));
    setDrawerMode('create');
    setDrawerOpen(true);
  };

  const openCloneOrEditDrawer = (item: UnifiedCharacterItem, forceClone: boolean) => {
    if (!forceClone && item.source === 'saved') {
      setDraft(JSON.parse(JSON.stringify(item.character)) as Character);
      setPreviewSticker(Boolean(item.character.stickerOutline));
      setDrawerMode('edit');
      setDrawerOpen(true);
      return;
    }
    const base = item.character;
    const cloned: Character = {
      ...(JSON.parse(JSON.stringify(base)) as Character),
      id: makeUniqueAssetId(`${base.id.replace(/^preset-/, '')}-ban-sao`, existingIds),
      name: item.source === 'builtin' ? base.name : `${base.name} (Bản sao)`,
      stickerOutline: previewSticker,
    };
    setDraft(cloned);
    setDrawerMode('create');
    setDrawerOpen(true);
  };

  const saveDraft = () => {
    if (!draft) return;
    const safeId = slugifyAssetId(draft.id || draft.name || 'nhan-vat');
    const finalChar: Character = {
      ...draft,
      id: safeId,
      name: draft.name.trim() || safeId,
      stickerOutline: previewSticker,
    };
    void persistCharacterEverywhere(finalChar);
    setSelectedKey(`saved:${finalChar.id}`);
    setDrawerOpen(false);
  };

  const quickSaveCurrentToVault = () => {
    if (!selectedItem) return;
    const target: Character =
      selectedItem.source === 'saved'
        ? { ...selectedItem.character, stickerOutline: previewSticker }
        : {
            ...selectedItem.character,
            id: makeUniqueAssetId(selectedItem.character.name, existingIds),
            stickerOutline: previewSticker,
          };
    void persistCharacterEverywhere(target);
    setSelectedKey(`saved:${target.id}`);
    onNotify('success', `Đã lưu "${target.name}" vào Kho nhân vật dùng lại.`);
  };

  const addSelectedToShot = () => {
    if (!selectedItem || !targetShotId) return;
    const char =
      selectedItem.source === 'saved'
        ? selectedItem.character
        : {
            ...selectedItem.character,
            id: makeUniqueAssetId(selectedItem.character.name, existingIds),
            stickerOutline: previewSticker,
          };
    if (selectedItem.source === 'builtin') {
      void persistCharacterEverywhere(char);
    }
    onUpdateProject((prev) => {
      const hasChar = prev.characters.some((c) => c.id === char.id);
      const nextChars = hasChar ? prev.characters : [...prev.characters, char];
      return {
        ...prev,
        characters: nextChars,
        script: {
          ...prev.script,
          shots: prev.script.shots.map((s) => {
            if (s.id !== targetShotId) return s;
            const usedSlots = new Set(s.characters.map((c) => c.slot));
            const slot = !usedSlots.has('left') ? 'left' : !usedSlots.has('right') ? 'right' : 'center';
            return {
              ...s,
              characters: [
                ...s.characters,
                {
                  characterId: char.id,
                  slot,
                  facing: slot === 'right' ? 'left' : 'right',
                  initialPose: previewPose,
                  initialEmotion: previewEmotion,
                  scale: 1,
                  motion: 'none',
                  startAtMs: 0,
                },
              ],
            };
          }),
        },
      };
    });
    onNotify('success', `Đã đưa "${char.name}" vào cảnh ${targetShotId}.`);
  };

  const confirmDelete = async () => {
    if (!pendingDelete) return;
    const targetId = pendingDelete.id;
    onDeleteCharacterFromLibrary?.(targetId);
    onUpdateProject((prev) => ({
      ...prev,
      characters: prev.characters.filter((c) => c.id !== targetId),
    }));
    try {
      const res = await studioApi.deleteLocalCharacter(targetId);
      setLocalCast(res.characters ?? []);
      onLocalCastMutated?.();
    } catch {
      // ignore
    }
    setPendingDelete(null);
  };

  const allowedPoses = activePack?.character.allowedPoses ?? PoseSchema.options;
  const allowedEmotions = activePack?.character.allowedExpressions ?? EmotionSchema.options;

  return (
    <div className="h-full min-h-0 flex flex-col lg:flex-row gap-4 overflow-hidden">
      {/* LEFT PANE: Character Browser with Real Mini-Avatars */}
      <aside className="w-full lg:w-[320px] xl:w-[340px] shrink-0 min-h-0 flex flex-col rounded-[var(--radius-lg)] bg-surface border border-border overflow-hidden">
        <div className="shrink-0 p-3 border-b border-border space-y-2.5">
          <div className="flex items-center gap-2">
            <div className="relative flex-1 min-w-0">
              <Search className="w-3.5 h-3.5 text-text-subtle absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <Input
                aria-label="Tìm nhân vật"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Tìm nhân vật..."
                className="pl-8 h-9 text-xs"
              />
            </div>
            <Button
              variant="primary"
              size="sm"
              className="shrink-0 whitespace-nowrap"
              leftIcon={<Plus className="w-3.5 h-3.5" />}
              onClick={openCreateDrawer}
            >
              Tạo mới
            </Button>
          </div>

          <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Lọc nguồn nhân vật">
            {(['all', 'builtin', 'saved'] as const).map((tab) => {
              const active = sourceFilter === tab;
              return (
                <button
                  key={tab}
                  type="button"
                  onClick={() => setSourceFilter(tab)}
                  className={[
                    'px-2.5 py-1 rounded-[var(--radius-sm)] text-xs font-medium transition-colors whitespace-nowrap',
                    active
                      ? 'bg-primary text-primary-fg'
                      : 'bg-surface-subtle text-text-muted hover:text-text border border-border',
                  ].join(' ')}
                >
                  {ASSET_VAULT_FILTER_LABELS[tab]}
                </button>
              );
            })}
          </div>

          {activePack && (
            <label className="flex items-center justify-between gap-2 text-[11px] text-text-muted pt-0.5 cursor-pointer select-none">
              <span className="truncate">Hiện cả phong cách khác</span>
              <input
                type="checkbox"
                checked={showOtherPacks}
                onChange={(e) => setShowOtherPacks(e.target.checked)}
                className="rounded border-border-strong accent-primary w-3.5 h-3.5"
              />
            </label>
          )}
        </div>

        <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain p-2 space-y-1">
          {filteredItems.map((item) => {
            const active = item.key === selectedItem?.key;
            return (
              <button
                key={item.key}
                type="button"
                onClick={() => setSelectedKey(item.key)}
                className={[
                  'w-full flex items-center gap-2.5 p-2 rounded-[var(--radius-md)] text-left transition-colors border',
                  active
                    ? 'bg-primary-soft border-primary/40 text-text'
                    : 'bg-transparent border-transparent hover:bg-surface-subtle text-text',
                ].join(' ')}
              >
                <CharacterMiniThumbnail character={item.character} />
                <div className="min-w-0 flex-1">
                  <div className="text-xs font-semibold truncate">{item.character.name}</div>
                  <div className="text-[11px] text-text-subtle truncate font-mono">
                    {item.id} · {item.source === 'saved' ? 'Tự lưu' : 'Dựng sẵn'}
                  </div>
                </div>
              </button>
            );
          })}
          {filteredItems.length === 0 && (
            <div className="py-10 px-4 text-center text-xs text-text-muted">
              Không tìm thấy nhân vật nào khớp bộ lọc.
            </div>
          )}
        </div>
      </aside>

      {/* MAIN PANE: Centered Live PixiJS Character Stage + Unified Bottom Control Bar */}
      <section className="flex-1 min-w-0 min-h-0 flex flex-col rounded-[var(--radius-lg)] bg-surface border border-border overflow-hidden">
        {selectedItem ? (
          <>
            <div className="shrink-0 px-4 py-2.5 border-b border-border flex flex-wrap items-center justify-between gap-2">
              <div className="min-w-0">
                <h2 className="text-sm font-bold text-text truncate">{selectedItem.character.name}</h2>
                <p className="text-[11px] font-mono text-text-subtle truncate">
                  {selectedItem.id} · {selectedItem.tagline}
                </p>
              </div>
              <div className="flex items-center gap-1.5 shrink-0">
                {selectedItem.source === 'saved' && (
                  <>
                    <Button
                      variant="secondary"
                      size="sm"
                      leftIcon={<Edit3 className="w-3.5 h-3.5" />}
                      onClick={() => openCloneOrEditDrawer(selectedItem, false)}
                    >
                      Chỉnh sửa
                    </Button>
                    <IconButton
                      label="Xóa nhân vật"
                      size="sm"
                      className="text-danger hover:bg-danger-soft"
                      icon={<Trash2 className="w-3.5 h-3.5" />}
                      onClick={() => setPendingDelete(selectedItem.character)}
                    />
                  </>
                )}
              </div>
            </div>

            <div className="flex-1 min-h-0 bg-canvas flex items-center justify-center p-4 overflow-hidden">
              <div
                ref={stageHostRef}
                className="h-full max-h-[460px] max-w-full aspect-[420/460] rounded-[var(--radius-lg)] border border-border overflow-hidden shadow-[var(--shadow-md)] bg-[#0B101D]"
              />
            </div>

            <div className="shrink-0 px-4 py-3 border-t border-border bg-surface-subtle/60 flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-3">
                <Switch checked={previewSticker} onChange={setPreviewSticker} label="Viền Sticker trắng" />
                <div className="w-32">
                  <Select
                    aria-label="Tư thế xem thử"
                    value={previewPose}
                    onChange={(e) => setPreviewPose(e.target.value as Pose)}
                    options={allowedPoses.map((p) => ({ value: p, label: POSE_LABELS[p] ?? p }))}
                    className="h-8 text-xs"
                  />
                </div>
                <div className="w-32">
                  <Select
                    aria-label="Cảm xúc xem thử"
                    value={previewEmotion}
                    onChange={(e) => setPreviewEmotion(e.target.value as Emotion)}
                    options={allowedEmotions.map((em) => ({ value: em, label: EMOTION_LABELS[em] ?? em }))}
                    className="h-8 text-xs"
                  />
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <Button
                  variant="secondary"
                  size="sm"
                  className="whitespace-nowrap"
                  leftIcon={<Copy className="w-3.5 h-3.5" />}
                  onClick={() => openCloneOrEditDrawer(selectedItem, true)}
                >
                  Nhân bản tùy biến
                </Button>

                <Button
                  variant="soft"
                  size="sm"
                  className="whitespace-nowrap"
                  leftIcon={<BookmarkPlus className="w-3.5 h-3.5" />}
                  onClick={quickSaveCurrentToVault}
                >
                  Lưu dùng lại
                </Button>

                {project.script.shots.length > 0 && (
                  <div className="inline-flex items-center gap-1.5">
                    <Select
                      aria-label="Chọn cảnh để đưa nhân vật vào"
                      value={targetShotId}
                      onChange={(e) => setTargetShotId(e.target.value)}
                      options={project.script.shots.map((s) => ({ value: s.id, label: s.id }))}
                      className="h-8 w-24 text-xs font-mono"
                    />
                    <Button
                      variant="primary"
                      size="sm"
                      className="whitespace-nowrap"
                      leftIcon={<Plus className="w-3.5 h-3.5" />}
                      onClick={addSelectedToShot}
                    >
                      Thêm vào cảnh hiện tại
                    </Button>
                  </div>
                )}
              </div>
            </div>
          </>
        ) : (
          <div className="flex-1 flex items-center justify-center p-6">
            <EmptyState
              icon={<Users className="w-5 h-5" />}
              title="Chưa có nhân vật nào"
              description="Bấm Tạo mới để thiết kế nhân vật và lưu dùng lại vĩnh viễn."
              action={
                <Button variant="primary" leftIcon={<Plus className="w-4 h-4" />} onClick={openCreateDrawer}>
                  Tạo nhân vật mới
                </Button>
              }
            />
          </div>
        )}
      </section>

      {/* SLIDE-OVER DRAWER: 1-Click Presets & Character Customizer */}
      <Drawer
        open={drawerOpen && Boolean(draft)}
        onClose={() => setDrawerOpen(false)}
        title={drawerMode === 'edit' ? 'Chỉnh sửa nhân vật' : 'Tạo nhân vật mới'}
        description="Tự động lưu bền vững vào Kho nhân vật dùng lại."
        size="lg"
        footer={
          <>
            <Button variant="secondary" size="sm" onClick={() => setDrawerOpen(false)}>
              Hủy
            </Button>
            <Button variant="primary" size="sm" leftIcon={<Check className="w-3.5 h-3.5" />} onClick={saveDraft}>
              Lưu vào Kho dùng lại
            </Button>
          </>
        }
      >
        {draft && (
          <div className="space-y-4">
            {/* 1-Click Character Presets */}
            <div className="space-y-2">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold text-text flex items-center gap-1.5">
                  <Sparkles className="w-3.5 h-3.5 text-primary" />
                  <span>Mẫu 1-chạm</span>
                </span>
                <Button
                  variant="ghost"
                  size="sm"
                  leftIcon={<Dices className="w-3.5 h-3.5" />}
                  onClick={() => {
                    const rand = generateCharacter(
                      {
                        id: draft.id,
                        name: draft.name,
                        voiceId: draft.voiceId,
                        rigStyle: draft.rigStyle,
                        stickerOutline: draft.stickerOutline,
                      },
                      Math.floor(1000 + Math.random() * 8999),
                    );
                    setDraft(rand);
                  }}
                >
                  Ngẫu nhiên
                </Button>
              </div>
              <div className="grid grid-cols-2 gap-2">
                {BUILTIN_CHARACTER_PRESETS.map((preset) => (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() => {
                      const next = buildCharacterFromPreset(preset, draft.id, draft.voiceId);
                      setDraft(next);
                      setPreviewSticker(Boolean(next.stickerOutline));
                    }}
                    className="p-2.5 rounded-[var(--radius-md)] bg-surface-subtle hover:bg-primary-soft border border-border hover:border-primary/40 text-left transition-colors"
                  >
                    <div className="text-xs font-semibold text-text truncate">{preset.shortLabel}</div>
                    <div className="text-[11px] text-text-muted truncate mt-0.5">{preset.tagline}</div>
                  </button>
                ))}
              </div>
            </div>

            {/* Basic Identity */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 border-t border-border">
              <FormField label="Tên nhân vật">
                {({ id }) => (
                  <Input
                    id={id}
                    value={draft.name}
                    onChange={(e) => setDraft({ ...draft, name: e.target.value })}
                  />
                )}
              </FormField>
              <FormField label="Mã ID (kebab-case)">
                {({ id }) => (
                  <Input
                    id={id}
                    className="font-mono text-xs"
                    value={draft.id}
                    disabled={drawerMode === 'edit'}
                    onChange={(e) => setDraft({ ...draft, id: slugifyAssetId(e.target.value) })}
                  />
                )}
              </FormField>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <FormField label="Phong cách vẽ">
                {({ id }) => (
                  <Select
                    id={id}
                    value={draft.rigStyle}
                    onChange={(e) => setDraft({ ...draft, rigStyle: e.target.value as CharacterStyle })}
                    options={CharacterStyleSchema.options.map((v) => ({
                      value: v,
                      label: CHARACTER_STYLE_LABELS[v] ?? v,
                    }))}
                  />
                )}
              </FormField>
              <FormField label="Giới tính">
                {({ id }) => (
                  <Select
                    id={id}
                    value={draft.gender}
                    onChange={(e) => setDraft({ ...draft, gender: e.target.value as 'male' | 'female' })}
                    options={[
                      { value: 'male', label: 'Nam' },
                      { value: 'female', label: 'Nữ' },
                    ]}
                  />
                )}
              </FormField>
              <FormField label="Độ tuổi">
                {({ id }) => (
                  <Select
                    id={id}
                    value={draft.ageGroup}
                    onChange={(e) => setDraft({ ...draft, ageGroup: e.target.value as AgeGroup })}
                    options={AgeGroupSchema.options.map((v) => ({
                      value: v,
                      label: AGE_GROUP_LABELS[v] ?? v,
                    }))}
                  />
                )}
              </FormField>
            </div>

            <FormField label="Giọng đọc mặc định">
              {({ id }) => (
                <Select
                  id={id}
                  value={draft.voiceId || 'auto'}
                  onChange={(e) => setDraft({ ...draft, voiceId: e.target.value })}
                  options={buildCharacterVoiceOptions({
                    character: draft,
                    settings: project.settings,
                    localVoices,
                  })}
                />
              )}
            </FormField>

            {/* Outfit & Hair */}
            <div className="grid grid-cols-2 gap-3 pt-2 border-t border-border">
              <FormField label="Kiểu tóc">
                {({ id }) => (
                  <Select
                    id={id}
                    value={draft.parts.hairStyle}
                    onChange={(e) =>
                      setDraft({ ...draft, parts: { ...draft.parts, hairStyle: e.target.value as HairStyle } })
                    }
                    options={HairStyleSchema.options.map((v) => ({ value: v, label: HAIR_STYLE_LABELS[v] ?? v }))}
                  />
                )}
              </FormField>
              <FormField label="Phụ kiện">
                {({ id }) => (
                  <Select
                    id={id}
                    value={draft.parts.accessory}
                    onChange={(e) =>
                      setDraft({ ...draft, parts: { ...draft.parts, accessory: e.target.value as Accessory } })
                    }
                    options={AccessorySchema.options.map((v) => ({ value: v, label: ACCESSORY_LABELS[v] ?? v }))}
                  />
                )}
              </FormField>
              <FormField label="Áo">
                {({ id }) => (
                  <Select
                    id={id}
                    value={draft.parts.topStyle}
                    onChange={(e) =>
                      setDraft({ ...draft, parts: { ...draft.parts, topStyle: e.target.value as TopStyle } })
                    }
                    options={TopStyleSchema.options.map((v) => ({ value: v, label: TOP_STYLE_LABELS[v] ?? v }))}
                  />
                )}
              </FormField>
              <FormField label="Quần / Váy">
                {({ id }) => (
                  <Select
                    id={id}
                    value={draft.parts.bottomStyle}
                    onChange={(e) =>
                      setDraft({ ...draft, parts: { ...draft.parts, bottomStyle: e.target.value as BottomStyle } })
                    }
                    options={BottomStyleSchema.options.map((v) => ({ value: v, label: BOTTOM_STYLE_LABELS[v] ?? v }))}
                  />
                )}
              </FormField>
              <FormField label="Giày dép">
                {({ id }) => (
                  <Select
                    id={id}
                    value={draft.parts.footwearStyle}
                    onChange={(e) =>
                      setDraft({ ...draft, parts: { ...draft.parts, footwearStyle: e.target.value as FootwearStyle } })
                    }
                    options={FootwearStyleSchema.options.map((v) => ({
                      value: v,
                      label: FOOTWEAR_STYLE_LABELS[v] ?? v,
                    }))}
                  />
                )}
              </FormField>
              <FormField label="Râu / Ria">
                {({ id }) => (
                  <Select
                    id={id}
                    value={draft.parts.facialHair}
                    onChange={(e) =>
                      setDraft({ ...draft, parts: { ...draft.parts, facialHair: e.target.value as FacialHair } })
                    }
                    options={FacialHairSchema.options.map((v) => ({ value: v, label: FACIAL_HAIR_LABELS[v] ?? v }))}
                  />
                )}
              </FormField>
            </div>

            {/* Palette */}
            <div className="space-y-3 pt-2 border-t border-border">
              <ColorSwatchPicker
                label="Màu da"
                value={draft.palette.skin}
                swatches={SKIN_SWATCHES}
                onChange={(c) => setDraft({ ...draft, palette: { ...draft.palette, skin: c } })}
              />
              <ColorSwatchPicker
                label="Màu tóc"
                value={draft.palette.hair}
                swatches={HAIR_SWATCHES}
                onChange={(c) => setDraft({ ...draft, palette: { ...draft.palette, hair: c } })}
              />
              <ColorSwatchPicker
                label="Màu áo"
                value={draft.palette.shirt}
                swatches={SHIRT_SWATCHES}
                onChange={(c) => setDraft({ ...draft, palette: { ...draft.palette, shirt: c } })}
              />
            </div>

            {/* Proportions */}
            <div className="space-y-2.5 pt-2 border-t border-border">
              <Slider
                label="Chiều cao"
                min={0.85}
                max={1.15}
                step={0.05}
                value={draft.proportions.heightScale}
                valueLabel={`${Math.round(draft.proportions.heightScale * 100)}%`}
                onChange={(v) => setDraft({ ...draft, proportions: { ...draft.proportions, heightScale: v } })}
              />
              <Slider
                label="Tỷ lệ đầu"
                min={0.85}
                max={1.2}
                step={0.05}
                value={draft.proportions.headScale}
                valueLabel={`${Math.round(draft.proportions.headScale * 100)}%`}
                onChange={(v) => setDraft({ ...draft, proportions: { ...draft.proportions, headScale: v } })}
              />
            </div>
          </div>
        )}
      </Drawer>

      <ConfirmDialog
        open={Boolean(pendingDelete)}
        onClose={() => setPendingDelete(null)}
        onConfirm={() => void confirmDelete()}
        title={`Xóa nhân vật "${pendingDelete?.name ?? ''}"?`}
        description="Nhân vật sẽ bị gỡ khỏi Kho dùng lại và phiên hiện tại."
        confirmLabel="Xóa nhân vật"
      />
    </div>
  );
}
