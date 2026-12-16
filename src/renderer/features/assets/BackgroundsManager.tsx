import {
  BookmarkPlus,
  Check,
  Copy,
  Edit3,
  Image as ImageIcon,
  ImagePlus,
  Pause,
  Play,
  Plus,
  Search,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import type { ProductionPack } from '../../../packs';
import { ThreeStageRenderer } from '../../../scene/threeStageRenderer';
import {
  CUSTOM_BG_STYLE_LABELS,
  TIME_OF_DAY_LABELS,
  type BackgroundAssetMeta,
} from '../../../shared/assets';
import type {
  CustomBackgroundStyle,
  NamedCustomBackground,
  Project,
  TimeOfDay,
} from '../../../shared/schemas';
import { getAllBuiltin3DScenes, type Builtin3DSceneCatalogItem } from '../../lib/sceneCatalog';
import { studioApi } from '../../services/apiClient';
import { readFileAsBase64 } from '../../services/externalBgLoader';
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
} from '../../ui';
import {
  CUSTOM_BACKGROUND_PRESETS,
  createCloneFromBuiltinBackground,
  makeUniqueAssetId,
  slugifyAssetId,
} from './assetPresets';
import { BackgroundMiniThumbnail } from './assetThumbnails';
import {
  ASSET_VAULT_FILTER_LABELS,
  filterVaultAssets,
  type AssetVaultSourceFilter,
} from './assetVaultFilter';

export interface BackgroundsManagerProps {
  project: Project;
  activePack?: ProductionPack | null;
  libraryBackgrounds: readonly NamedCustomBackground[];
  onUpdateProject: (updater: (prev: Project) => Project) => void;
  onSaveToLibrary: (bg: NamedCustomBackground) => void;
  onDeleteFromLibrary: (bgId: string) => void;
  onNotify: (tone: 'success' | 'error' | 'warning' | 'info', message: string) => void;
}

interface UnifiedBgItem {
  key: string;
  id: string;
  label: string;
  source: 'builtin' | 'saved';
  styleLabel: string;
  timeOfDay: TimeOfDay;
  palette: { skyTop: string; skyBottom: string; wall: string; floor: string; accent: string };
  imagePath?: string;
  tags: string[];
  compatiblePacks?: BackgroundAssetMeta['compatiblePacks'];
  builtin?: Builtin3DSceneCatalogItem;
  custom?: NamedCustomBackground;
}

const PREVIEW_W = 288;
const PREVIEW_H = 512;

const SKY_SWATCHES = ['#0284C7', '#38BDF8', '#60A5FA', '#EA580C', '#FB923C', '#FDE68A', '#1E293B', '#090D1F'];
const WALL_SWATCHES = ['#F5EFE6', '#E2E8F0', '#FEF3C7', '#1E293B', '#0F172A', '#15803D', '#38BDF8', '#4A553B'];
const FLOOR_SWATCHES = ['#C8A98E', '#94A3B8', '#475569', '#EED19C', '#65A30D', '#785A46', '#1E293B', '#0B1120'];
const ACCENT_SWATCHES = ['#0EA5E9', '#2563EB', '#22C55E', '#F59E0B', '#EF4444', '#A855F7', '#EC4899', '#14B8A6'];

export function BackgroundsManager({
  project,
  activePack,
  libraryBackgrounds,
  onUpdateProject,
  onSaveToLibrary,
  onDeleteFromLibrary,
  onNotify,
}: BackgroundsManagerProps) {
  const builtinScenes = useMemo(() => getAllBuiltin3DScenes(), []);
  const [sourceFilter, setSourceFilter] = useState<AssetVaultSourceFilter>('all');
  const [query, setQuery] = useState('');
  const [showOtherPacks, setShowOtherPacks] = useState(false);

  const [selectedKey, setSelectedKey] = useState<string>(() => {
    const firstSaved = libraryBackgrounds[0] ?? project.script.customBackgrounds[0];
    return firstSaved ? `saved:${firstSaved.id}` : `builtin:${getAllBuiltin3DScenes()[0]!.id}`;
  });
  const [previewTimeOfDay, setPreviewTimeOfDay] = useState<TimeOfDay>('day');
  const [isAnimating, setIsAnimating] = useState(true);
  const [targetShotId, setTargetShotId] = useState<string>(() => project.script.shots[0]?.id ?? '');
  const [pendingDelete, setPendingDelete] = useState<{ id: string; label: string } | null>(null);

  // Slide-Over Drawer editor state
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [drawerMode, setDrawerMode] = useState<'create' | 'edit'>('create');
  const [draft, setDraft] = useState<NamedCustomBackground | null>(null);
  const [uploadingImage, setUploadingImage] = useState(false);
  const imageInputRef = useRef<HTMLInputElement | null>(null);

  const canvasHostRef = useRef<HTMLDivElement | null>(null);
  const displayCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const threeRef = useRef<ThreeStageRenderer | null>(null);
  const [threeReady, setThreeReady] = useState(false);
  const animTimeRef = useRef(0);

  const savedBackgrounds = useMemo<NamedCustomBackground[]>(() => {
    const map = new Map<string, NamedCustomBackground>();
    for (const bg of libraryBackgrounds) map.set(bg.id, bg);
    for (const bg of project.script.customBackgrounds) map.set(bg.id, bg);
    return Array.from(map.values());
  }, [libraryBackgrounds, project.script.customBackgrounds]);

  const allItems = useMemo<UnifiedBgItem[]>(() => {
    const items: UnifiedBgItem[] = [];
    for (const bg of savedBackgrounds) {
      items.push({
        key: `saved:${bg.id}`,
        id: bg.id,
        label: bg.label || bg.id,
        source: 'saved',
        styleLabel: CUSTOM_BG_STYLE_LABELS[bg.style] ?? bg.style,
        timeOfDay: bg.timeOfDay ?? 'day',
        palette: {
          skyTop: bg.skyTop,
          skyBottom: bg.skyBottom ?? bg.skyTop,
          wall: bg.wall,
          floor: bg.floor,
          accent: bg.accent,
        },
        imagePath: bg.imagePath,
        tags: [bg.id, bg.label || bg.id, bg.style, bg.description ?? ''],
        custom: bg,
      });
    }
    for (const scene of builtinScenes) {
      items.push({
        key: `builtin:${scene.id}`,
        id: scene.id,
        label: scene.label,
        source: 'builtin',
        styleLabel: '3D/2.5D dựng sẵn',
        timeOfDay: scene.defaultTimeOfDay ?? 'day',
        palette: {
          skyTop: scene.palette.skyTop,
          skyBottom: scene.palette.skyBottom,
          wall: scene.palette.wall,
          floor: scene.palette.floor,
          accent: scene.palette.accent,
        },
        tags: [scene.id, scene.label, ...scene.tags],
        compatiblePacks: scene.legacyMeta?.compatiblePacks,
        builtin: scene,
      });
    }
    return items;
  }, [savedBackgrounds, builtinScenes]);

  const filteredItems = useMemo(
    () =>
      filterVaultAssets(allItems, {
        sourceFilter,
        query,
        kind: 'scene',
        activePack,
        showOtherPacks,
      }),
    [allItems, sourceFilter, query, activePack, showOtherPacks],
  );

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

  // Mount single ThreeStageRenderer
  useEffect(() => {
    const host = canvasHostRef.current;
    if (!host) return;
    host.innerHTML = '';

    const canvas = document.createElement('canvas');
    canvas.width = PREVIEW_W;
    canvas.height = PREVIEW_H;
    canvas.style.width = '100%';
    canvas.style.height = '100%';
    canvas.style.display = 'block';
    host.appendChild(canvas);
    displayCanvasRef.current = canvas;

    const three = new ThreeStageRenderer();
    const ok = three.init(PREVIEW_W, PREVIEW_H);
    threeRef.current = three;
    setThreeReady(ok);

    return () => {
      setThreeReady(false);
      threeRef.current?.destroy();
      threeRef.current = null;
      displayCanvasRef.current = null;
    };
  }, []);

  // Render live 9:16 preview (reflecting draft while drawer is open)
  const previewCustom = drawerOpen && draft ? draft : selectedItem?.custom;
  const previewBgId = drawerOpen && draft ? draft.id : selectedItem?.id ?? 'living-room';
  const previewImagePath = drawerOpen && draft ? draft.imagePath : selectedItem?.imagePath;

  useEffect(() => {
    const canvas = displayCanvasRef.current;
    const three = threeRef.current;
    if (!canvas || !selectedItem) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    if (previewImagePath) {
      let cancelled = false;
      const img = new Image();
      img.crossOrigin = 'anonymous';
      img.onload = () => {
        if (cancelled) return;
        const scale = Math.max(PREVIEW_W / Math.max(1, img.width), PREVIEW_H / Math.max(1, img.height));
        const dw = img.width * scale;
        const dh = img.height * scale;
        ctx.clearRect(0, 0, PREVIEW_W, PREVIEW_H);
        ctx.drawImage(img, (PREVIEW_W - dw) * 0.5, (PREVIEW_H - dh) * 0.5, dw, dh);
      };
      img.src = previewImagePath;
      return () => {
        cancelled = true;
      };
    }

    if (!threeReady || !three) return;

    const drawFrame = (timeMs: number) => {
      const customForPreview = previewCustom
        ? { ...previewCustom, timeOfDay: previewTimeOfDay }
        : undefined;
      const progress = (Math.sin(timeMs * 0.00055) + 1) * 0.5;
      const rendered = three.renderStage({
        backgroundId: previewBgId,
        customBackground: customForPreview,
        timeOfDay: previewTimeOfDay,
        cameraAngle: 'eye-level',
        shotSize: 'wide',
        cameraPreset: 'wide',
        cameraMove: 'pan-right',
        shotProgress: progress,
        shotLocalTimeMs: timeMs,
        timeMs,
        seed: project.script.meta.seed || 2026,
        shotId: 'PREVIEW',
        focusXNorm: 0.5,
        includeForegroundDesk: false,
        enableDust: false,
      });
      if (!rendered) return;
      ctx.clearRect(0, 0, PREVIEW_W, PREVIEW_H);
      ctx.drawImage(rendered.bgCanvas, 0, 0, PREVIEW_W, PREVIEW_H);
      if (rendered.fgCanvas) {
        ctx.drawImage(rendered.fgCanvas, 0, 0, PREVIEW_W, PREVIEW_H);
      }
    };

    drawFrame(animTimeRef.current);
    if (!isAnimating) return;

    let rafId = 0;
    let lastTs = performance.now();
    const tick = (now: number) => {
      const dt = Math.min(50, now - lastTs);
      lastTs = now;
      animTimeRef.current += dt;
      drawFrame(animTimeRef.current);
      rafId = requestAnimationFrame(tick);
    };
    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [
    threeReady,
    selectedItem,
    previewBgId,
    previewCustom,
    previewImagePath,
    previewTimeOfDay,
    isAnimating,
    project.script.meta.seed,
  ]);

  const existingIds = useMemo(
    () => new Set([...builtinScenes.map((s) => s.id), ...savedBackgrounds.map((b) => b.id)]),
    [builtinScenes, savedBackgrounds],
  );

  const openCreateDrawer = () => {
    const preset = CUSTOM_BACKGROUND_PRESETS[0]!;
    setDraft({
      id: makeUniqueAssetId(preset.id, existingIds),
      ...JSON.parse(JSON.stringify(preset.template)),
    } as NamedCustomBackground);
    setDrawerMode('create');
    setDrawerOpen(true);
  };

  const openCloneOrEditDrawer = (item: UnifiedBgItem, forceClone: boolean) => {
    if (!forceClone && item.custom) {
      setDraft(JSON.parse(JSON.stringify(item.custom)) as NamedCustomBackground);
      setDrawerMode('edit');
      setDrawerOpen(true);
      return;
    }
    if (item.custom) {
      setDraft({
        ...(JSON.parse(JSON.stringify(item.custom)) as NamedCustomBackground),
        id: makeUniqueAssetId(`${item.id}-ban-sao`, existingIds),
        label: `${item.label} (Tùy biến)`,
      });
      setDrawerMode('create');
      setDrawerOpen(true);
      return;
    }
    if (item.builtin) {
      const cloned = createCloneFromBuiltinBackground(item.builtin.id, existingIds);
      cloned.timeOfDay = previewTimeOfDay;
      setDraft(cloned);
      setDrawerMode('create');
      setDrawerOpen(true);
    }
  };

  const applyPresetToDraft = (presetId: string) => {
    const preset = CUSTOM_BACKGROUND_PRESETS.find((p) => p.id === presetId);
    if (!preset) return;
    const id = drawerMode === 'edit' && draft ? draft.id : makeUniqueAssetId(preset.id, existingIds);
    setDraft({
      id,
      ...JSON.parse(JSON.stringify(preset.template)),
    } as NamedCustomBackground);
    setPreviewTimeOfDay(preset.template.timeOfDay ?? 'day');
  };

  const handleUploadImage = async (file: File | null) => {
    if (!file || !draft) return;
    const mimeType = file.type as 'image/png' | 'image/jpeg' | 'image/webp';
    if (!['image/png', 'image/jpeg', 'image/webp'].includes(mimeType)) {
      onNotify('warning', 'Chỉ hỗ trợ ảnh PNG, JPG hoặc WEBP.');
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
      setDraft((prev) => (prev ? { ...prev, imagePath: uploaded.imagePath } : prev));
      onNotify('success', 'Đã tải ảnh bối cảnh lên Kho tài nguyên.');
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Không thể tải ảnh bối cảnh.');
    } finally {
      setUploadingImage(false);
      if (imageInputRef.current) imageInputRef.current.value = '';
    }
  };

  const saveDraftToVault = () => {
    if (!draft) return;
    const safeId = slugifyAssetId(draft.id || draft.label || 'boi-canh');
    const finalBg: NamedCustomBackground = {
      ...draft,
      id: safeId,
      label: (draft.label || safeId).trim(),
      timeOfDay: previewTimeOfDay,
    };

    onSaveToLibrary(finalBg);
    onUpdateProject((prev) => {
      const exists = prev.script.customBackgrounds.some((b) => b.id === finalBg.id);
      return {
        ...prev,
        script: {
          ...prev.script,
          customBackgrounds: exists
            ? prev.script.customBackgrounds.map((b) => (b.id === finalBg.id ? finalBg : b))
            : [...prev.script.customBackgrounds, finalBg],
        },
      };
    });
    setSelectedKey(`saved:${finalBg.id}`);
    setDrawerOpen(false);
  };

  const quickSaveCurrentToVault = () => {
    if (!selectedItem) return;
    if (selectedItem.custom) {
      onSaveToLibrary({ ...selectedItem.custom, timeOfDay: previewTimeOfDay });
      return;
    }
    if (selectedItem.builtin) {
      const cloned = createCloneFromBuiltinBackground(selectedItem.builtin.id, existingIds);
      cloned.timeOfDay = previewTimeOfDay;
      onSaveToLibrary(cloned);
      setSelectedKey(`saved:${cloned.id}`);
    }
  };

  const applySelectedToShot = () => {
    if (!selectedItem || !targetShotId) return;
    onUpdateProject((prev) => {
      const nextCustomBgs =
        selectedItem.custom && !prev.script.customBackgrounds.some((b) => b.id === selectedItem.id)
          ? [...prev.script.customBackgrounds, selectedItem.custom]
          : prev.script.customBackgrounds;
      return {
        ...prev,
        script: {
          ...prev.script,
          customBackgrounds: nextCustomBgs,
          shots: prev.script.shots.map((s) =>
            s.id === targetShotId
              ? { ...s, backgroundId: selectedItem.id, timeOfDay: previewTimeOfDay }
              : s,
          ),
        },
      };
    });
    onNotify('success', `Đã áp dụng bối cảnh "${selectedItem.label}" cho cảnh ${targetShotId}.`);
  };

  const confirmDelete = () => {
    if (!pendingDelete) return;
    const targetId = pendingDelete.id;
    onDeleteFromLibrary(targetId);
    onUpdateProject((prev) => ({
      ...prev,
      script: {
        ...prev.script,
        customBackgrounds: prev.script.customBackgrounds.filter((b) => b.id !== targetId),
      },
    }));
    setPendingDelete(null);
  };

  return (
    <div className="h-full min-h-0 flex flex-col lg:flex-row gap-4 overflow-hidden">
      {/* LEFT PANE: Background Browser with Real Mini-Thumbnails */}
      <aside className="w-full lg:w-[320px] xl:w-[340px] shrink-0 min-h-0 flex flex-col rounded-[var(--radius-lg)] bg-surface border border-border overflow-hidden">
        <div className="shrink-0 p-3 border-b border-border space-y-2.5">
          <div className="flex items-center gap-2">
            <div className="relative flex-1 min-w-0">
              <Search className="w-3.5 h-3.5 text-text-subtle absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <Input
                aria-label="Tìm bối cảnh"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Tìm bối cảnh..."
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

          <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Lọc nguồn bối cảnh">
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
                <BackgroundMiniThumbnail
                  skyTop={item.palette.skyTop}
                  skyBottom={item.palette.skyBottom}
                  floor={item.palette.floor}
                  accent={item.palette.accent}
                  imagePath={item.imagePath}
                  label={item.label}
                />
                <div className="min-w-0 flex-1">
                  <div className="text-xs font-semibold truncate">{item.label}</div>
                  <div className="text-[11px] text-text-subtle truncate font-mono">
                    {item.id} · {item.source === 'saved' ? 'Tự lưu' : 'Dựng sẵn'}
                  </div>
                </div>
              </button>
            );
          })}
          {filteredItems.length === 0 && (
            <div className="py-10 px-4 text-center text-xs text-text-muted">
              Không tìm thấy bối cảnh nào khớp bộ lọc.
            </div>
          )}
        </div>
      </aside>

      {/* MAIN PANE: Centered Live 3D/2.5D Preview Stage + Unified Bottom Control Bar */}
      <section className="flex-1 min-w-0 min-h-0 flex flex-col rounded-[var(--radius-lg)] bg-surface border border-border overflow-hidden">
        {selectedItem ? (
          <>
            <div className="shrink-0 px-4 py-2.5 border-b border-border flex flex-wrap items-center justify-between gap-2">
              <div className="min-w-0">
                <h2 className="text-sm font-bold text-text truncate">{selectedItem.label}</h2>
                <p className="text-[11px] font-mono text-text-subtle truncate">
                  {selectedItem.id} · {selectedItem.styleLabel}
                </p>
              </div>
              <div className="flex items-center gap-1.5 shrink-0">
                <IconButton
                  label={isAnimating ? 'Tạm dừng lia máy' : 'Bật lia máy xem thử'}
                  variant="secondary"
                  size="sm"
                  icon={isAnimating ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
                  onClick={() => setIsAnimating((v) => !v)}
                />
                {selectedItem.custom && (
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
                      label="Xóa bối cảnh tùy biến"
                      size="sm"
                      className="text-danger hover:bg-danger-soft"
                      icon={<Trash2 className="w-3.5 h-3.5" />}
                      onClick={() => setPendingDelete({ id: selectedItem.id, label: selectedItem.label })}
                    />
                  </>
                )}
              </div>
            </div>

            <div className="flex-1 min-h-0 bg-canvas flex items-center justify-center p-4 overflow-hidden">
              <div
                ref={canvasHostRef}
                className="h-full max-h-[520px] aspect-[9/16] rounded-[var(--radius-lg)] border border-border overflow-hidden shadow-[var(--shadow-md)] bg-[#0B101D]"
              />
            </div>

            <div className="shrink-0 px-4 py-3 border-t border-border bg-surface-subtle/60 flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <span className="text-xs text-text-muted">Thời điểm:</span>
                <div className="w-36">
                  <Select
                    aria-label="Thời điểm trong ngày"
                    value={previewTimeOfDay}
                    onChange={(e) => setPreviewTimeOfDay(e.target.value as TimeOfDay)}
                    options={Object.entries(TIME_OF_DAY_LABELS).map(([value, label]) => ({ value, label }))}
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
                      aria-label="Chọn cảnh để gán bối cảnh"
                      value={targetShotId}
                      onChange={(e) => setTargetShotId(e.target.value)}
                      options={project.script.shots.map((s) => ({ value: s.id, label: s.id }))}
                      className="h-8 w-24 text-xs font-mono"
                    />
                    <Button
                      variant="primary"
                      size="sm"
                      className="whitespace-nowrap"
                      leftIcon={<Check className="w-3.5 h-3.5" />}
                      onClick={applySelectedToShot}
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
              icon={<ImageIcon className="w-5 h-5" />}
              title="Chọn một bối cảnh để xem trước"
              description="Hoặc bấm Tạo mới để thiết kế bối cảnh riêng và lưu vào Kho dùng lại."
              action={
                <Button variant="primary" leftIcon={<Plus className="w-4 h-4" />} onClick={openCreateDrawer}>
                  Tạo bối cảnh mới
                </Button>
              }
            />
          </div>
        )}
      </section>

      {/* SLIDE-OVER DRAWER: 1-Click Background Presets & Customizer */}
      <Drawer
        open={drawerOpen && Boolean(draft)}
        onClose={() => setDrawerOpen(false)}
        title={drawerMode === 'edit' ? 'Chỉnh sửa bối cảnh' : 'Khởi tạo bối cảnh mới'}
        description="Lưu ngay vào Kho tài nguyên dùng lại cho tất cả các phiên sau."
        size="lg"
        footer={
          <>
            <Button variant="secondary" size="sm" onClick={() => setDrawerOpen(false)}>
              Hủy
            </Button>
            <Button variant="primary" size="sm" leftIcon={<Check className="w-3.5 h-3.5" />} onClick={saveDraftToVault}>
              Lưu vào Kho dùng lại
            </Button>
          </>
        }
      >
        {draft && (
          <div className="space-y-4">
            <div className="space-y-2">
              <div className="text-xs font-semibold text-text flex items-center gap-1.5">
                <Sparkles className="w-3.5 h-3.5 text-primary" />
                <span>Mẫu 1-chạm</span>
              </div>
              <div className="grid grid-cols-2 gap-2">
                {CUSTOM_BACKGROUND_PRESETS.slice(0, 6).map((preset) => (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() => applyPresetToDraft(preset.id)}
                    className="p-2.5 rounded-[var(--radius-md)] bg-surface-subtle hover:bg-primary-soft border border-border hover:border-primary/40 text-left transition-colors"
                  >
                    <div className="text-xs font-semibold text-text truncate">{preset.title}</div>
                    <div className="text-[11px] text-text-muted truncate mt-0.5">{preset.tagline}</div>
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 border-t border-border">
              <FormField label="Tên bối cảnh">
                {({ id }) => (
                  <Input
                    id={id}
                    value={draft.label}
                    onChange={(e) => setDraft({ ...draft, label: e.target.value })}
                    placeholder="VD: Bờ biển nắng chiều"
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

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <FormField label="Không gian (Style)">
                {({ id }) => (
                  <Select
                    id={id}
                    value={draft.style}
                    onChange={(e) => setDraft({ ...draft, style: e.target.value as CustomBackgroundStyle })}
                    options={Object.entries(CUSTOM_BG_STYLE_LABELS).map(([value, label]) => ({ value, label }))}
                  />
                )}
              </FormField>
              <FormField label="Thời điểm mặc định">
                {({ id }) => (
                  <Select
                    id={id}
                    value={previewTimeOfDay}
                    onChange={(e) => {
                      const next = e.target.value as TimeOfDay;
                      setPreviewTimeOfDay(next);
                      setDraft({ ...draft, timeOfDay: next });
                    }}
                    options={Object.entries(TIME_OF_DAY_LABELS).map(([value, label]) => ({ value, label }))}
                  />
                )}
              </FormField>
            </div>

            <div className="p-3 rounded-[var(--radius-md)] bg-surface-subtle border border-border flex items-center justify-between gap-3">
              <div className="min-w-0">
                <div className="text-xs font-semibold text-text">Ảnh nền riêng PNG/JPG/WEBP (tùy chọn)</div>
                <div className="text-[11px] text-text-muted truncate">
                  {draft.imagePath ? draft.imagePath : 'Hoặc phối màu bầu trời / tường / sàn bên dưới.'}
                </div>
              </div>
              <div className="flex items-center gap-1.5 shrink-0">
                <input
                  ref={imageInputRef}
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  className="hidden"
                  onChange={(e) => void handleUploadImage(e.target.files?.[0] ?? null)}
                />
                <Button
                  variant="secondary"
                  size="sm"
                  loading={uploadingImage}
                  leftIcon={<ImagePlus className="w-3.5 h-3.5" />}
                  onClick={() => imageInputRef.current?.click()}
                >
                  Tải ảnh
                </Button>
                {draft.imagePath && (
                  <IconButton
                    label="Gỡ ảnh nền"
                    size="sm"
                    className="text-danger"
                    icon={<Trash2 className="w-3.5 h-3.5" />}
                    onClick={() => setDraft({ ...draft, imagePath: undefined })}
                  />
                )}
              </div>
            </div>

            <div className="space-y-3 pt-2 border-t border-border">
              <ColorSwatchPicker
                label="Màu bầu trời / Nền trên"
                value={draft.skyTop}
                swatches={SKY_SWATCHES}
                onChange={(c) => setDraft({ ...draft, skyTop: c })}
              />
              <ColorSwatchPicker
                label="Màu tường / Không gian giữa"
                value={draft.wall}
                swatches={WALL_SWATCHES}
                onChange={(c) => setDraft({ ...draft, wall: c })}
              />
              <ColorSwatchPicker
                label="Màu mặt đất / Sàn"
                value={draft.floor}
                swatches={FLOOR_SWATCHES}
                onChange={(c) => setDraft({ ...draft, floor: c })}
              />
              <ColorSwatchPicker
                label="Màu nhấn ánh sáng"
                value={draft.accent}
                swatches={ACCENT_SWATCHES}
                onChange={(c) => setDraft({ ...draft, accent: c })}
              />
            </div>
          </div>
        )}
      </Drawer>

      <ConfirmDialog
        open={Boolean(pendingDelete)}
        onClose={() => setPendingDelete(null)}
        onConfirm={confirmDelete}
        title={`Xóa bối cảnh "${pendingDelete?.label ?? ''}"?`}
        description="Bối cảnh sẽ bị gỡ khỏi Kho tài nguyên dùng lại."
        confirmLabel="Xóa bối cảnh"
      />
    </div>
  );
}
