import {
  BookmarkPlus,
  Check,
  Copy,
  Download,
  ImagePlus,
  Layers,
  Pause,
  Play,
  Plus,
  Search,
  Shuffle,
  Sparkles,
  Trash2,
  Wand2,
} from 'lucide-react';
import { Application, Container, Sprite, type Texture } from 'pixi.js';
import { useEffect, useMemo, useRef, useState } from 'react';
import { buildBackgroundLayer } from '../../../scene/backgrounds';
import {
  BACKGROUND_MANIFEST,
  CUSTOM_BG_STYLE_LABELS,
  TIME_OF_DAY_LABELS,
  type BackgroundAssetMeta,
} from '../../../shared/assets';
import type {
  CustomBackgroundStyle,
  NamedCustomBackground,
  Project,
  StudioLibrary,
  TimeOfDay,
} from '../../../shared/schemas';
import { studioApi } from '../../services/apiClient';
import { loadImageAsTexture, readFileAsBase64 } from '../../services/externalBgLoader';
import {
  Button,
  ColorSwatchPicker,
  ConfirmDialog,
  EmptyState,
  FormField,
  IconButton,
  Input,
  Select,
} from '../../ui';
import {
  CUSTOM_BACKGROUND_PRESETS,
  createCloneFromBuiltinBackground,
  makeUniqueAssetId,
  slugifyAssetId,
} from './assetPresets';

export interface BackgroundsManagerProps {
  project: Project;
  library: StudioLibrary;
  onUpdateProject: (updater: (prev: Project) => Project) => void;
  onSaveToLibrary: (bg: NamedCustomBackground) => Promise<void>;
  onDeleteFromLibrary: (bgId: string) => Promise<void>;
  onNotify: (tone: 'success' | 'error' | 'warning' | 'info', message: string) => void;
}

type FilterSource = 'all' | 'project' | 'builtin' | 'library';

interface UnifiedBgItem {
  key: string;
  id: string;
  label: string;
  source: 'builtin' | 'project' | 'library';
  styleLabel: string;
  timeOfDay: TimeOfDay;
  palette: { skyTop: string; skyBottom: string; wall: string; floor: string; accent: string };
  imagePath?: string;
  tags: string[];
  builtin?: BackgroundAssetMeta;
  custom?: NamedCustomBackground;
}

const PREVIEW_W = 288;
const PREVIEW_H = 512;
const STAGE_SCALE = PREVIEW_W / 1080;

const SKY_SWATCHES = ['#0284C7', '#38BDF8', '#60A5FA', '#EA580C', '#FB923C', '#FDE68A', '#1E293B', '#090D1F', '#EFF6FF'];
const WALL_SWATCHES = ['#F5EFE6', '#E2E8F0', '#FEF3C7', '#1E293B', '#0F172A', '#15803D', '#38BDF8', '#9B111E', '#4A553B'];
const FLOOR_SWATCHES = ['#C8A98E', '#94A3B8', '#475569', '#EED19C', '#65A30D', '#785A46', '#1E293B', '#0B1120', '#A16207'];
const ACCENT_SWATCHES = ['#0EA5E9', '#2563EB', '#22C55E', '#F59E0B', '#EF4444', '#A855F7', '#EC4899', '#14B8A6', '#FACC15'];

export function BackgroundsManager({
  project,
  library,
  onUpdateProject,
  onSaveToLibrary,
  onDeleteFromLibrary,
  onNotify,
}: BackgroundsManagerProps) {
  const [filter, setFilter] = useState<FilterSource>('all');
  const [query, setQuery] = useState('');
  const [selectedKey, setSelectedKey] = useState<string>(() => {
    const firstCustom = project.script.customBackgrounds[0];
    return firstCustom ? `project:${firstCustom.id}` : `builtin:${BACKGROUND_MANIFEST[0]!.id}`;
  });
  const [previewTimeOfDay, setPreviewTimeOfDay] = useState<TimeOfDay>('day');
  const [isAnimating, setIsAnimating] = useState(true);
  const [targetShotId, setTargetShotId] = useState<string>(() => project.script.shots[0]?.id ?? '');
  const [uploadingImage, setUploadingImage] = useState(false);
  const [pendingDelete, setPendingDelete] = useState<{ id: string; label: string; source: 'project' | 'library' } | null>(
    null,
  );
  const [loadedTextures, setLoadedTextures] = useState<Map<string, Texture>>(() => new Map());

  const canvasHostRef = useRef<HTMLDivElement | null>(null);
  const appRef = useRef<Application | null>(null);
  const [pixiReady, setPixiReady] = useState(false);
  const animTimeRef = useRef(0);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const projectCustomBgs = project.script.customBackgrounds ?? [];
  const libraryCustomBgs = library.customBackgrounds ?? [];

  const allItems = useMemo<UnifiedBgItem[]>(() => {
    const list: UnifiedBgItem[] = [];
    for (const bg of projectCustomBgs) {
      list.push({
        key: `project:${bg.id}`,
        id: bg.id,
        label: bg.label?.trim() || bg.id,
        source: 'project',
        styleLabel: bg.imagePath ? 'Ảnh nền riêng' : CUSTOM_BG_STYLE_LABELS[bg.style]?.split(' (')[0] ?? bg.style,
        timeOfDay: bg.timeOfDay,
        palette: { skyTop: bg.skyTop, skyBottom: bg.skyBottom, wall: bg.wall, floor: bg.floor, accent: bg.accent },
        imagePath: bg.imagePath,
        tags: [bg.id, bg.style, bg.subtitle ?? '', bg.description ?? ''],
        custom: bg,
      });
    }
    for (const bg of libraryCustomBgs) {
      list.push({
        key: `library:${bg.id}`,
        id: bg.id,
        label: bg.label?.trim() || bg.id,
        source: 'library',
        styleLabel: bg.imagePath ? 'Ảnh nền riêng' : CUSTOM_BG_STYLE_LABELS[bg.style]?.split(' (')[0] ?? bg.style,
        timeOfDay: bg.timeOfDay,
        palette: { skyTop: bg.skyTop, skyBottom: bg.skyBottom, wall: bg.wall, floor: bg.floor, accent: bg.accent },
        imagePath: bg.imagePath,
        tags: [bg.id, bg.style, bg.subtitle ?? '', bg.description ?? ''],
        custom: bg,
      });
    }
    for (const meta of BACKGROUND_MANIFEST) {
      list.push({
        key: `builtin:${meta.id}`,
        id: meta.id,
        label: meta.label,
        source: 'builtin',
        styleLabel: 'Dựng sẵn',
        timeOfDay: meta.id === 'bedroom' || meta.id === 'studio-board' || meta.id === 'inventor-workshop' ? 'night' : 'day',
        palette: meta.palette,
        tags: [...meta.tags, meta.id],
        builtin: meta,
      });
    }
    return list;
  }, [projectCustomBgs, libraryCustomBgs]);

  const filteredItems = useMemo(() => {
    const q = query.trim().toLowerCase();
    return allItems.filter((item) => {
      if (filter !== 'all' && item.source !== filter) return false;
      if (!q) return true;
      return (
        item.label.toLowerCase().includes(q) ||
        item.id.toLowerCase().includes(q) ||
        item.tags.some((t) => t.toLowerCase().includes(q))
      );
    });
  }, [allItems, filter, query]);

  const selectedItem = useMemo(
    () => allItems.find((i) => i.key === selectedKey) ?? filteredItems[0] ?? allItems[0] ?? null,
    [allItems, filteredItems, selectedKey],
  );

  useEffect(() => {
    if (selectedItem) {
      setPreviewTimeOfDay(selectedItem.timeOfDay);
    }
  }, [selectedItem?.key]);

  useEffect(() => {
    if (!project.script.shots.some((s) => s.id === targetShotId)) {
      setTargetShotId(project.script.shots[0]?.id ?? '');
    }
  }, [project.script.shots, targetShotId]);

  // Preload uploaded image texture for selected item
  useEffect(() => {
    const imgPath = selectedItem?.imagePath;
    if (!imgPath || loadedTextures.has(imgPath)) return;
    let cancelled = false;
    loadImageAsTexture(imgPath).then((tex) => {
      if (!cancelled && tex) {
        setLoadedTextures((prev) => {
          const next = new Map(prev);
          next.set(imgPath, tex);
          return next;
        });
      }
    });
    return () => {
      cancelled = true;
    };
  }, [selectedItem?.imagePath, loadedTextures]);

  // Mount exactly 1 WebGL PixiJS preview canvas
  useEffect(() => {
    let mounted = true;
    const host = canvasHostRef.current;
    if (!host) return;
    host.innerHTML = '';

    const app = new Application();
    app
      .init({
        width: PREVIEW_W,
        height: PREVIEW_H,
        backgroundColor: 0x0f172a,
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
        app.canvas.style.display = 'block';
        host.appendChild(app.canvas);
        appRef.current = app;
        setPixiReady(true);
      })
      .catch(() => {});

    return () => {
      mounted = false;
      setPixiReady(false);
      if (appRef.current) {
        const inst = appRef.current;
        appRef.current = null;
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

  // Render live 9:16 background on PixiJS canvas
  useEffect(() => {
    const app = appRef.current;
    if (!app || !pixiReady || !selectedItem) return;

    const drawFrame = (timeMs: number) => {
      const removed = app.stage.removeChildren();
      for (const child of removed) child.destroy({ children: true });

      const root = new Container();
      root.scale.set(STAGE_SCALE);

      const imgTex = selectedItem.imagePath ? loadedTextures.get(selectedItem.imagePath) : undefined;
      if (imgTex) {
        const spr = new Sprite(imgTex);
        const coverScale = Math.max(1080 / Math.max(1, imgTex.width), 1920 / Math.max(1, imgTex.height));
        spr.anchor.set(0.5);
        spr.position.set(540, 960);
        spr.scale.set(coverScale);
        root.addChild(spr);
      } else if (selectedItem.custom) {
        const customForPreview: NamedCustomBackground = {
          ...selectedItem.custom,
          timeOfDay: previewTimeOfDay,
        };
        root.addChild(buildBackgroundLayer(customForPreview.id, customForPreview, timeMs));
      } else {
        root.addChild(buildBackgroundLayer(selectedItem.id, undefined, timeMs));
      }

      app.stage.addChild(root);
      app.renderer.render(app.stage);
    };

    drawFrame(animTimeRef.current);
    if (!isAnimating) return;

    let rafId = 0;
    let lastTs = performance.now();
    const tick = (now: number) => {
      const dt = Math.min(80, now - lastTs);
      lastTs = now;
      animTimeRef.current += dt;
      drawFrame(animTimeRef.current);
      rafId = requestAnimationFrame(tick);
    };
    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [pixiReady, selectedItem, previewTimeOfDay, isAnimating, loadedTextures]);

  const allExistingProjectBgIds = useMemo(() => {
    const set = new Set<string>(BACKGROUND_MANIFEST.map((b) => b.id));
    for (const cb of projectCustomBgs) set.add(cb.id);
    return set;
  }, [projectCustomBgs]);

  const createNewBackground = (presetIndex = 0) => {
    const preset = CUSTOM_BACKGROUND_PRESETS[presetIndex] ?? CUSTOM_BACKGROUND_PRESETS[0]!;
    const newId = makeUniqueAssetId(preset.id, allExistingProjectBgIds);
    const created: NamedCustomBackground = {
      id: newId,
      ...preset.template,
    };
    onUpdateProject((prev) => ({
      ...prev,
      script: {
        ...prev.script,
        customBackgrounds: [...(prev.script.customBackgrounds ?? []), created],
      },
    }));
    setFilter('all');
    setSelectedKey(`project:${created.id}`);
    onNotify('success', `Đã tạo bối cảnh mới "${created.label}".`);
  };

  const updateProjectCustomBg = (bgId: string, updater: (prev: NamedCustomBackground) => NamedCustomBackground) => {
    onUpdateProject((prev) => {
      const list = prev.script.customBackgrounds ?? [];
      let renamedFrom: string | null = null;
      let renamedTo: string | null = null;
      const nextList = list.map((item) => {
        if (item.id !== bgId) return item;
        const updated = updater(item);
        if (updated.id !== bgId) {
          renamedFrom = bgId;
          renamedTo = updated.id;
        }
        return updated;
      });
      const nextShots =
        renamedFrom && renamedTo
          ? prev.script.shots.map((s) => (s.backgroundId === renamedFrom ? { ...s, backgroundId: renamedTo! } : s))
          : prev.script.shots;
      return {
        ...prev,
        script: {
          ...prev.script,
          customBackgrounds: nextList,
          shots: nextShots,
        },
      };
    });
  };

  const cloneSelectedToProject = () => {
    if (!selectedItem) return;
    let created: NamedCustomBackground;
    if (selectedItem.source === 'builtin') {
      created = createCloneFromBuiltinBackground(selectedItem.id, allExistingProjectBgIds);
    } else if (selectedItem.custom) {
      created = {
        ...selectedItem.custom,
        id: makeUniqueAssetId(`${selectedItem.custom.id}-ban-sao`, allExistingProjectBgIds),
        label: `${selectedItem.custom.label ?? selectedItem.custom.id} (Bản sao)`,
      };
    } else {
      return;
    }
    onUpdateProject((prev) => ({
      ...prev,
      script: {
        ...prev.script,
        customBackgrounds: [...(prev.script.customBackgrounds ?? []), created],
      },
    }));
    setSelectedKey(`project:${created.id}`);
    onNotify('success', `Đã tạo bản biến thể "${created.label}" trong dự án.`);
  };

  const importLibraryBgToProject = (bg: NamedCustomBackground) => {
    const alreadyExists = projectCustomBgs.some((item) => item.id === bg.id);
    const finalId = alreadyExists ? makeUniqueAssetId(bg.id, allExistingProjectBgIds) : bg.id;
    const copy: NamedCustomBackground = { ...bg, id: finalId };
    onUpdateProject((prev) => ({
      ...prev,
      script: {
        ...prev.script,
        customBackgrounds: [...(prev.script.customBackgrounds ?? []), copy],
      },
    }));
    setSelectedKey(`project:${copy.id}`);
    onNotify('success', `Đã nạp bối cảnh "${copy.label ?? copy.id}" vào dự án hiện tại.`);
  };

  const applySelectedToShot = (applyAll = false) => {
    if (!selectedItem) return;
    let targetBgId = selectedItem.id;
    let autoImportBg: NamedCustomBackground | null = null;
    if (selectedItem.source === 'library' && selectedItem.custom) {
      const existing = projectCustomBgs.find((b) => b.id === selectedItem.custom!.id);
      if (!existing) {
        autoImportBg = { ...selectedItem.custom };
      }
      targetBgId = selectedItem.custom.id;
    }

    onUpdateProject((prev) => {
      const nextCustomBgs = autoImportBg
        ? [...(prev.script.customBackgrounds ?? []), autoImportBg]
        : prev.script.customBackgrounds ?? [];
      const nextShots = prev.script.shots.map((shot) => {
        if (!applyAll && shot.id !== targetShotId) return shot;
        return {
          ...shot,
          backgroundId: targetBgId,
          timeOfDay: previewTimeOfDay,
          externalBackground: undefined,
        };
      });
      return {
        ...prev,
        script: {
          ...prev.script,
          customBackgrounds: nextCustomBgs,
          shots: nextShots,
        },
      };
    });

    onNotify(
      'success',
      applyAll
        ? `Đã áp dụng bối cảnh "${selectedItem.label}" cho toàn bộ ${project.script.shots.length} cảnh.`
        : `Đã áp dụng bối cảnh "${selectedItem.label}" vào cảnh ${targetShotId}.`,
    );
  };

  const handleUploadBgImage = async (file: File) => {
    if (!selectedItem || selectedItem.source !== 'project' || !selectedItem.custom) return;
    const validMimes = ['image/png', 'image/jpeg', 'image/webp'] as const;
    const mimeType = validMimes.find((m) => m === file.type);
    if (!mimeType) {
      onNotify('warning', 'Chỉ hỗ trợ ảnh nền định dạng PNG, JPG hoặc WEBP.');
      return;
    }
    if (file.size > 10 * 1024 * 1024) {
      onNotify('warning', 'Ảnh nền vượt quá giới hạn 10 MB. Hãy nén nhẹ hơn trước khi tải lên.');
      return;
    }
    setUploadingImage(true);
    try {
      const dataBase64 = await readFileAsBase64(file);
      const uploaded = await studioApi.uploadLibraryAsset({
        kind: 'background',
        fileName: file.name,
        mimeType,
        dataBase64,
      });
      updateProjectCustomBg(selectedItem.custom.id, (prev) => ({
        ...prev,
        imagePath: uploaded.imagePath,
      }));
      onNotify('success', `Đã gắn ảnh nền "${file.name}" vào bối cảnh.`);
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Không thể tải ảnh nền lên.');
    } finally {
      setUploadingImage(false);
    }
  };

  const handleRandomizePalette = () => {
    if (!selectedItem || selectedItem.source !== 'project' || !selectedItem.custom) return;
    const pick = <T,>(arr: readonly T[]) => arr[Math.floor(Math.random() * arr.length)]!;
    updateProjectCustomBg(selectedItem.custom.id, (prev) => ({
      ...prev,
      skyTop: pick(SKY_SWATCHES),
      skyBottom: pick(SKY_SWATCHES),
      wall: pick(WALL_SWATCHES),
      floor: pick(FLOOR_SWATCHES),
      accent: pick(ACCENT_SWATCHES),
    }));
  };

  const confirmDelete = async () => {
    if (!pendingDelete) return;
    if (pendingDelete.source === 'project') {
      onUpdateProject((prev) => {
        const nextList = (prev.script.customBackgrounds ?? []).filter((b) => b.id !== pendingDelete.id);
        const nextShots = prev.script.shots.map((s) =>
          s.backgroundId === pendingDelete.id ? { ...s, backgroundId: 'living-room' } : s,
        );
        return {
          ...prev,
          script: {
            ...prev.script,
            customBackgrounds: nextList,
            shots: nextShots,
          },
        };
      });
      setSelectedKey(`builtin:${BACKGROUND_MANIFEST[0]!.id}`);
      onNotify('info', `Đã xóa bối cảnh "${pendingDelete.label}" khỏi dự án.`);
    } else {
      await onDeleteFromLibrary(pendingDelete.id);
      setSelectedKey(`builtin:${BACKGROUND_MANIFEST[0]!.id}`);
    }
    setPendingDelete(null);
  };

  const isEditable = selectedItem?.source === 'project' && Boolean(selectedItem.custom);
  const activeCustom = selectedItem?.custom;

  return (
    <div className="flex flex-col lg:grid lg:grid-cols-[276px_minmax(0,1fr)_356px] gap-4 lg:h-full lg:min-h-0">
      {/* Cột trái: Danh mục toàn bộ bối cảnh */}
      <aside className="flex flex-col rounded-[var(--radius-lg)] border border-border bg-surface overflow-hidden lg:min-h-0">
        <div className="p-3 border-b border-border space-y-2.5 shrink-0">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-sm font-semibold text-text">Bối cảnh ({allItems.length})</h2>
            <Button
              size="sm"
              variant="primary"
              leftIcon={<Plus className="w-3.5 h-3.5" />}
              onClick={() => createNewBackground(0)}
              className="whitespace-nowrap shrink-0"
            >
              Tạo mới
            </Button>
          </div>
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-text-muted absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Tìm biển, rừng, phòng, phố…"
              className="w-full h-8 pl-8 pr-2.5 rounded-[var(--radius-md)] border border-border bg-surface-subtle text-xs text-text placeholder:text-text-muted focus:outline-none focus:border-primary"
            />
          </div>
          <div className="grid grid-cols-4 gap-1 p-0.5 rounded-[var(--radius-md)] bg-surface-subtle border border-border">
            {(
              [
                ['all', 'Tất cả'],
                ['project', `Dự án (${projectCustomBgs.length})`],
                ['builtin', `Sẵn (${BACKGROUND_MANIFEST.length})`],
                ['library', `Kho (${libraryCustomBgs.length})`],
              ] as const
            ).map(([val, lbl]) => (
              <button
                key={val}
                type="button"
                onClick={() => setFilter(val)}
                className={`px-1.5 py-1 rounded text-[11px] font-medium transition-colors truncate ${
                  filter === val ? 'bg-surface text-text shadow-xs border border-border' : 'text-text-muted hover:text-text'
                }`}
              >
                {lbl}
              </button>
            ))}
          </div>
        </div>

        <div className="flex-1 overflow-y-auto p-2 space-y-1 max-h-[320px] lg:max-h-none">
          {filteredItems.length === 0 ? (
            <EmptyState
              icon={<Layers className="w-5 h-5" />}
              title="Không tìm thấy bối cảnh"
              description="Thử từ khóa khác hoặc tạo mới một bối cảnh theo ý tưởng của bạn."
              action={
                <Button size="sm" variant="primary" onClick={() => createNewBackground(0)}>
                  Tạo bối cảnh mới
                </Button>
              }
            />
          ) : (
            filteredItems.map((item) => {
              const active = selectedItem?.key === item.key;
              const sourceLabel =
                item.source === 'project' ? 'Dự án' : item.source === 'library' ? 'Kho chung' : 'Dựng sẵn';
              return (
                <button
                  key={item.key}
                  type="button"
                  onClick={() => setSelectedKey(item.key)}
                  className={`w-full flex items-center gap-2.5 p-2 rounded-[var(--radius-md)] border text-left transition-colors ${
                    active
                      ? 'bg-primary-soft border-primary/50 text-text'
                      : 'bg-transparent border-transparent hover:bg-surface-subtle text-text'
                  }`}
                >
                  {/* Thumbnail mini 9:16 không dùng WebGL để bảo toàn VRAM */}
                  <div
                    className="w-8 h-11 rounded border border-border shrink-0 overflow-hidden relative"
                    style={
                      item.imagePath
                        ? undefined
                        : {
                            background: `linear-gradient(180deg, ${item.palette.skyTop} 0%, ${item.palette.skyBottom} 52%, ${item.palette.floor} 52%, ${item.palette.floor} 100%)`,
                          }
                    }
                  >
                    {item.imagePath ? (
                      <img src={item.imagePath} alt="" className="w-full h-full object-cover" loading="lazy" />
                    ) : (
                      <span
                        className="absolute bottom-1 right-1 w-2 h-2 rounded-full border border-white/70"
                        style={{ backgroundColor: item.palette.accent }}
                      />
                    )}
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="text-xs font-semibold truncate">{item.label}</p>
                    <p className="text-[11px] text-text-muted truncate">
                      {sourceLabel} · {item.styleLabel}
                    </p>
                  </div>
                </button>
              );
            })
          )}
        </div>
      </aside>

      {/* Cột giữa: Sân khấu xem trước 9:16 trực tiếp (1 WebGL context duy nhất) */}
      <section className="flex flex-col rounded-[var(--radius-lg)] border border-border bg-surface overflow-hidden lg:min-h-0">
        <div className="px-4 py-3 border-b border-border flex flex-wrap items-center justify-between gap-2 shrink-0">
          <div className="min-w-0">
            <h3 className="text-sm font-semibold text-text truncate">{selectedItem?.label ?? 'Chưa chọn bối cảnh'}</h3>
            <p className="text-xs text-text-muted font-mono tabular-nums truncate">
              {selectedItem?.id} · {TIME_OF_DAY_LABELS[previewTimeOfDay].split(' (')[0]}
            </p>
          </div>
          <div className="flex items-center gap-1.5 flex-wrap">
            {(['day', 'sunset', 'night'] as const).map((tod) => (
              <button
                key={tod}
                type="button"
                onClick={() => {
                  setPreviewTimeOfDay(tod);
                  if (isEditable && activeCustom) {
                    updateProjectCustomBg(activeCustom.id, (prev) => ({ ...prev, timeOfDay: tod }));
                  }
                }}
                className={`px-2 py-1 rounded-[var(--radius-md)] text-xs font-medium border transition-colors whitespace-nowrap shrink-0 ${
                  previewTimeOfDay === tod
                    ? 'bg-primary text-white border-primary'
                    : 'bg-surface-subtle text-text-muted border-border hover:text-text'
                }`}
              >
                {tod === 'day' ? 'Ngày' : tod === 'sunset' ? 'Hoàng hôn' : 'Đêm'}
              </button>
            ))}
            <IconButton
              label={isAnimating ? 'Tạm dừng chuyển động nền' : 'Chạy chuyển động nền'}
              size="sm"
              variant="secondary"
              icon={isAnimating ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
              onClick={() => setIsAnimating((v) => !v)}
            />
          </div>
        </div>

        <div className="flex-1 flex flex-col items-center justify-center p-4 bg-surface-subtle/60 min-h-[380px] overflow-hidden">
          <div
            ref={canvasHostRef}
            className="w-[248px] sm:w-[270px] aspect-[9/16] rounded-[var(--radius-lg)] border border-border overflow-hidden shadow-md bg-slate-950 shrink-0"
          />
        </div>

        {/* Thanh thao tác nhanh & áp dụng vào kịch bản */}
        <div className="p-3 border-t border-border bg-surface space-y-2.5 shrink-0">
          <div className="flex flex-wrap items-center gap-2">
            <Button
              size="sm"
              variant="secondary"
              leftIcon={<Copy className="w-3.5 h-3.5" />}
              onClick={cloneSelectedToProject}
              className="whitespace-nowrap shrink-0"
            >
              Nhân bản tùy biến
            </Button>
            {selectedItem?.source === 'library' && selectedItem.custom ? (
              <Button
                size="sm"
                variant="primary"
                leftIcon={<Download className="w-3.5 h-3.5" />}
                onClick={() => importLibraryBgToProject(selectedItem.custom!)}
                className="whitespace-nowrap shrink-0"
              >
                Nạp vào dự án
              </Button>
            ) : selectedItem?.custom ? (
              <Button
                size="sm"
                variant="secondary"
                leftIcon={<BookmarkPlus className="w-3.5 h-3.5" />}
                onClick={() => void onSaveToLibrary(selectedItem.custom!)}
                className="whitespace-nowrap shrink-0"
              >
                Lưu vào Kho chung
              </Button>
            ) : null}
            {selectedItem && selectedItem.source !== 'builtin' && (
              <Button
                size="sm"
                variant="ghost"
                leftIcon={<Trash2 className="w-3.5 h-3.5 text-danger" />}
                onClick={() =>
                  setPendingDelete({
                    id: selectedItem.id,
                    label: selectedItem.label,
                    source: selectedItem.source === 'library' ? 'library' : 'project',
                  })
                }
                className="whitespace-nowrap shrink-0 text-danger hover:text-danger"
              >
                Xóa
              </Button>
            )}
          </div>

          {project.script.shots.length > 0 && (
            <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-border">
              <div className="flex-1 min-w-[140px]">
                <Select
                  value={targetShotId}
                  onChange={(e) => setTargetShotId(e.target.value)}
                  options={project.script.shots.map((s) => ({
                    value: s.id,
                    label: `${s.id} · ${s.title || 'Cảnh chưa đặt tên'}`,
                  }))}
                />
              </div>
              <Button
                size="sm"
                variant="primary"
                leftIcon={<Check className="w-3.5 h-3.5" />}
                onClick={() => applySelectedToShot(false)}
                className="whitespace-nowrap shrink-0"
              >
                Dùng cho cảnh này
              </Button>
              <Button
                size="sm"
                variant="secondary"
                onClick={() => applySelectedToShot(true)}
                className="whitespace-nowrap shrink-0"
              >
                Mọi cảnh
              </Button>
            </div>
          )}
        </div>
      </section>

      {/* Cột phải: Xưởng thiết kế & sáng tạo bối cảnh */}
      <aside className="flex flex-col rounded-[var(--radius-lg)] border border-border bg-surface overflow-hidden lg:min-h-0">
        <div className="px-4 py-3 border-b border-border flex items-center justify-between gap-2 shrink-0">
          <div className="flex items-center gap-2 min-w-0">
            <Wand2 className="w-4 h-4 text-primary shrink-0" />
            <h3 className="text-sm font-semibold text-text truncate">
              {isEditable ? 'Thiết kế bối cảnh' : 'Thông tin & Mẫu nhanh'}
            </h3>
          </div>
          {isEditable && !activeCustom?.imagePath && (
            <Button
              size="sm"
              variant="ghost"
              leftIcon={<Shuffle className="w-3.5 h-3.5" />}
              onClick={handleRandomizePalette}
              className="whitespace-nowrap shrink-0"
            >
              Phối màu
            </Button>
          )}
        </div>

        <div className="flex-1 overflow-y-auto p-4 space-y-5">
          {/* Dải tạo nhanh từ mẫu sáng tạo 1-chạm */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-text">Khởi tạo nhanh từ mẫu sáng tạo</span>
              <span className="text-[11px] text-text-muted">{CUSTOM_BACKGROUND_PRESETS.length} mẫu</span>
            </div>
            <div className="grid grid-cols-2 gap-1.5">
              {CUSTOM_BACKGROUND_PRESETS.map((preset, idx) => (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => createNewBackground(idx)}
                  className="flex items-center gap-2 p-2 rounded-[var(--radius-md)] border border-border bg-surface-subtle hover:border-primary/60 text-left transition-colors"
                >
                  <span
                    className="w-5 h-7 rounded border border-border shrink-0"
                    style={{
                      background: `linear-gradient(180deg, ${preset.template.skyTop}, ${preset.template.skyBottom} 55%, ${preset.template.floor} 55%)`,
                    }}
                  />
                  <span className="text-xs font-medium text-text leading-tight line-clamp-2">{preset.title}</span>
                </button>
              ))}
            </div>
          </div>

          {!isEditable || !activeCustom ? (
            <div className="p-3.5 rounded-[var(--radius-md)] border border-border bg-surface-subtle space-y-3">
              <div className="flex items-start gap-2.5">
                <Layers className="w-4 h-4 text-primary shrink-0 mt-0.5" />
                <div className="space-y-1 text-xs">
                  <p className="font-semibold text-text">
                    {selectedItem?.source === 'builtin'
                      ? 'Đây là bối cảnh dựng sẵn của hệ thống'
                      : 'Đây là bối cảnh trong Kho dùng chung'}
                  </p>
                  <p className="text-text-muted leading-relaxed">
                    {selectedItem?.source === 'builtin'
                      ? 'Bạn có thể dùng trực tiếp vào kịch bản, hoặc bấm "Nhân bản tùy biến" để đổi bảng màu, thời gian, gắn ảnh nền riêng và sáng tạo thành bối cảnh mới.'
                      : 'Bấm "Nạp vào dự án" để chỉnh sửa tự do trong dự án hiện tại mà không làm thay đổi bản gốc trong Kho.'}
                  </p>
                </div>
              </div>
              <div className="flex flex-wrap gap-2">
                {selectedItem?.source === 'library' && selectedItem.custom ? (
                  <Button size="sm" variant="primary" onClick={() => importLibraryBgToProject(selectedItem.custom!)}>
                    Nạp vào dự án để sửa
                  </Button>
                ) : (
                  <Button size="sm" variant="primary" onClick={cloneSelectedToProject}>
                    Nhân bản để tùy biến ngay
                  </Button>
                )}
              </div>
            </div>
          ) : (
            <div className="space-y-4">
              {/* Chuyển đổi nền vẽ tự động 2D/3D vs Ảnh nền riêng */}
              <div className="space-y-2">
                <span className="text-xs font-semibold text-text block">Nguồn hình ảnh bối cảnh</span>
                <div className="flex items-center gap-2">
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept="image/png,image/jpeg,image/webp"
                    className="hidden"
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      if (f) void handleUploadBgImage(f);
                      e.target.value = '';
                    }}
                  />
                  <Button
                    size="sm"
                    variant="secondary"
                    leftIcon={<ImagePlus className="w-3.5 h-3.5" />}
                    loading={uploadingImage}
                    onClick={() => fileInputRef.current?.click()}
                    className="whitespace-nowrap shrink-0"
                  >
                    {activeCustom.imagePath ? 'Đổi ảnh nền (PNG/JPG)' : 'Tải ảnh nền riêng'}
                  </Button>
                  {activeCustom.imagePath && (
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={() =>
                        updateProjectCustomBg(activeCustom.id, (prev) => ({
                          ...prev,
                          imagePath: undefined,
                        }))
                      }
                      className="whitespace-nowrap shrink-0"
                    >
                      Dùng nền vẽ tự động
                    </Button>
                  )}
                </div>
              </div>

              <FormField label="Tên bối cảnh" required>
                <Input
                  value={activeCustom.label ?? ''}
                  onChange={(e) =>
                    updateProjectCustomBg(activeCustom.id, (prev) => ({
                      ...prev,
                      label: e.target.value,
                    }))
                  }
                  placeholder="Ví dụ: Bờ biển Phú Quốc nắng vàng"
                />
              </FormField>

              <FormField
                label="Mã định danh (ID dùng trong kịch bản)"
                hint="Chữ thường không dấu, tự động cập nhật trong các cảnh đang dùng."
              >
                <Input
                  value={activeCustom.id}
                  className="font-mono text-xs"
                  onChange={(e) => {
                    const nextId = slugifyAssetId(e.target.value, activeCustom.id);
                    if (nextId !== activeCustom.id && !allExistingProjectBgIds.has(nextId)) {
                      updateProjectCustomBg(activeCustom.id, (prev) => ({ ...prev, id: nextId }));
                      setSelectedKey(`project:${nextId}`);
                    }
                  }}
                />
              </FormField>

              <FormField label="Kiểu không gian">
                <Select
                  value={activeCustom.style}
                  onChange={(e) =>
                    updateProjectCustomBg(activeCustom.id, (prev) => ({
                      ...prev,
                      style: e.target.value as CustomBackgroundStyle,
                    }))
                  }
                  options={Object.entries(CUSTOM_BG_STYLE_LABELS).map(([value, label]) => ({ value, label }))}
                />
              </FormField>

              <FormField
                label="Chú thích / Từ khóa chủ đề thông minh"
                hint="Gõ từ khóa như 'biển', 'gió biển', 'rừng', 'cây' ở kiểu Thiên nhiên sẽ tự bật sóng biển, dừa, cây đung đưa 3D."
              >
                <Input
                  value={activeCustom.subtitle ?? ''}
                  onChange={(e) =>
                    updateProjectCustomBg(activeCustom.id, (prev) => ({
                      ...prev,
                      subtitle: e.target.value || undefined,
                    }))
                  }
                  placeholder="Ví dụ: Bờ biển xanh gió mát"
                />
              </FormField>

              {!activeCustom.imagePath && (
                <div className="space-y-3 pt-2 border-t border-border">
                  <div className="flex items-center gap-1.5 text-xs font-semibold text-text">
                    <Sparkles className="w-3.5 h-3.5 text-primary" />
                    <span>Bảng màu bối cảnh</span>
                  </div>
                  <ColorSwatchPicker
                    label="Trời trên (Sky top)"
                    value={activeCustom.skyTop}
                    swatches={SKY_SWATCHES}
                    onChange={(hex) => updateProjectCustomBg(activeCustom.id, (prev) => ({ ...prev, skyTop: hex }))}
                  />
                  <ColorSwatchPicker
                    label="Trời dưới / Chân trời"
                    value={activeCustom.skyBottom}
                    swatches={SKY_SWATCHES}
                    onChange={(hex) => updateProjectCustomBg(activeCustom.id, (prev) => ({ ...prev, skyBottom: hex }))}
                  />
                  <ColorSwatchPicker
                    label="Tường / Khối nền"
                    value={activeCustom.wall}
                    swatches={WALL_SWATCHES}
                    onChange={(hex) => updateProjectCustomBg(activeCustom.id, (prev) => ({ ...prev, wall: hex }))}
                  />
                  <ColorSwatchPicker
                    label="Mặt sàn / Mặt đất"
                    value={activeCustom.floor}
                    swatches={FLOOR_SWATCHES}
                    onChange={(hex) => updateProjectCustomBg(activeCustom.id, (prev) => ({ ...prev, floor: hex }))}
                  />
                  <ColorSwatchPicker
                    label="Màu điểm nhấn (Accent)"
                    value={activeCustom.accent}
                    swatches={ACCENT_SWATCHES}
                    onChange={(hex) => updateProjectCustomBg(activeCustom.id, (prev) => ({ ...prev, accent: hex }))}
                  />
                </div>
              )}
            </div>
          )}
        </div>
      </aside>

      <ConfirmDialog
        open={Boolean(pendingDelete)}
        title="Xác nhận xóa bối cảnh"
        description={`Bạn có chắc muốn xóa bối cảnh "${pendingDelete?.label ?? ''}"? Các cảnh đang dùng bối cảnh này sẽ chuyển về Phòng khách chung cư.`}
        confirmLabel="Xóa bối cảnh"
        tone="danger"
        onConfirm={() => void confirmDelete()}
        onClose={() => setPendingDelete(null)}
      />
    </div>
  );
}
