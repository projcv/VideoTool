import {
  BookmarkPlus,
  Box,
  Check,
  Copy,
  Edit3,
  ImagePlus,
  Pause,
  Play,
  Plus,
  Search,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { Application, Container, Graphics, type Texture } from 'pixi.js';
import { useEffect, useMemo, useRef, useState } from 'react';
import type { ProductionPack } from '../../../packs';
import { buildPropView } from '../../../scene/props';
import {
  CUSTOM_PART_MOTION_LABELS,
  PROP_MANIFEST,
  PROP_MOTION_LABELS,
  type PropAssetMeta,
} from '../../../shared/assets';
import type {
  CustomObjectKind,
  CustomObjectPart,
  CustomPartMotion,
  NamedCustomObject,
  Project,
  PropMotion,
  ShotPropPlacement,
} from '../../../shared/schemas';
import { studioApi } from '../../services/apiClient';
import { loadImageAsTexture, readFileAsBase64 } from '../../services/externalBgLoader';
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
  Switch,
} from '../../ui';
import {
  CUSTOM_KIND_OPTIONS,
  CUSTOM_OBJECT_PRESETS,
  CUSTOM_OBJECT_SHAPE_LABELS,
  PROP_CATEGORIES,
  createCloneFromBuiltinProp,
  createDefaultPart,
  makeUniqueAssetId,
  slugifyAssetId,
} from './assetPresets';
import { PropMiniThumbnail } from './assetThumbnails';
import {
  ASSET_VAULT_FILTER_LABELS,
  filterVaultAssets,
  type AssetVaultSourceFilter,
} from './assetVaultFilter';

export interface PropsManagerProps {
  project: Project;
  activePack?: ProductionPack | null;
  libraryObjects: readonly NamedCustomObject[];
  onUpdateProject: (updater: (prev: Project) => Project) => void;
  onSaveToLibrary: (obj: NamedCustomObject) => void;
  onDeleteFromLibrary: (objId: string) => void;
  onNotify: (tone: 'success' | 'error' | 'warning' | 'info', message: string) => void;
}

interface UnifiedPropItem {
  key: string;
  id: string;
  label: string;
  source: 'builtin' | 'saved';
  typeLabel: string;
  imagePath?: string;
  tags: string[];
  compatiblePacks?: PropAssetMeta['compatiblePacks'];
  builtin?: PropAssetMeta;
  custom?: NamedCustomObject;
}

const PREVIEW_W = 460;
const PREVIEW_H = 400;

const PROP_COLOR_SWATCHES = [
  '#38BDF8',
  '#2563EB',
  '#22C55E',
  '#F59E0B',
  '#EF4444',
  '#E11D48',
  '#A855F7',
  '#14B8A6',
  '#FACC15',
  '#F8FAFC',
  '#1E293B',
];

const PREVIEW_MOTIONS: ReadonlyArray<{ value: PropMotion; label: string }> = [
  { value: 'none', label: 'Đứng yên' },
  { value: 'float', label: 'Lơ lửng' },
  { value: 'bounce', label: 'Nảy nhẹ' },
  { value: 'pulse', label: 'Nhịp nhấn' },
  { value: 'swing', label: 'Đung đưa' },
  { value: 'spin', label: 'Xoay tròn' },
  { value: 'run', label: 'Chạy nhanh' },
  { value: 'fly', label: 'Bay lượn' },
];

export function PropsManager({
  project,
  activePack,
  libraryObjects,
  onUpdateProject,
  onSaveToLibrary,
  onDeleteFromLibrary,
  onNotify,
}: PropsManagerProps) {
  const [sourceFilter, setSourceFilter] = useState<AssetVaultSourceFilter>('all');
  const [categoryId, setCategoryId] = useState<string>('all');
  const [query, setQuery] = useState('');
  const [showOtherPacks, setShowOtherPacks] = useState(false);

  const [selectedKey, setSelectedKey] = useState<string>(() => {
    const firstSaved = libraryObjects[0] ?? project.script.customObjects[0];
    return firstSaved ? `saved:${firstSaved.id}` : `builtin:${PROP_MANIFEST[0]!.id}`;
  });
  const [previewMotion, setPreviewMotion] = useState<PropMotion>('float');
  const [previewGlow, setPreviewGlow] = useState(false);
  const [previewSticker, setPreviewSticker] = useState(() => Boolean(activePack && activePack.character.stickerOutlinePx > 0));
  const [isAnimating, setIsAnimating] = useState(true);
  const [targetShotId, setTargetShotId] = useState<string>(() => project.script.shots[0]?.id ?? '');
  const [pendingDelete, setPendingDelete] = useState<{ id: string; label: string } | null>(null);

  // Slide-Over Drawer editor state (opened only on "+ Tạo mới", "Nhân bản tùy biến", or "Chỉnh sửa")
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [drawerMode, setDrawerMode] = useState<'create' | 'edit'>('create');
  const [draft, setDraft] = useState<NamedCustomObject | null>(null);
  const [uploadingImage, setUploadingImage] = useState(false);
  const [loadedTextures, setLoadedTextures] = useState<ReadonlyMap<string, Texture>>(() => new Map());
  const imageInputRef = useRef<HTMLInputElement | null>(null);

  const canvasHostRef = useRef<HTMLDivElement | null>(null);
  const appRef = useRef<Application | null>(null);
  const [pixiReady, setPixiReady] = useState(false);
  const animTimeRef = useRef(0);

  // Merge saved library objects + any session customObjects seamlessly (deduped by id)
  const savedObjects = useMemo<NamedCustomObject[]>(() => {
    const map = new Map<string, NamedCustomObject>();
    for (const item of libraryObjects) map.set(item.id, item);
    for (const item of project.script.customObjects) map.set(item.id, item);
    return Array.from(map.values());
  }, [libraryObjects, project.script.customObjects]);

  const allItems = useMemo<UnifiedPropItem[]>(() => {
    const items: UnifiedPropItem[] = [];
    for (const obj of savedObjects) {
      items.push({
        key: `saved:${obj.id}`,
        id: obj.id,
        label: obj.label || obj.id,
        source: 'saved',
        typeLabel: CUSTOM_KIND_OPTIONS.find((k) => k.value === obj.kind)?.label ?? 'Tùy biến',
        imagePath: obj.imagePath,
        tags: [obj.id, obj.label ?? '', obj.kind, obj.description ?? ''],
        custom: obj,
      });
    }
    for (const prop of PROP_MANIFEST) {
      items.push({
        key: `builtin:${prop.id}`,
        id: prop.id,
        label: prop.label,
        source: 'builtin',
        typeLabel: 'Dựng sẵn',
        tags: [prop.id, prop.label, ...prop.tags],
        compatiblePacks: prop.compatiblePacks,
        builtin: prop,
      });
    }
    return items;
  }, [savedObjects]);

  const filteredItems = useMemo(() => {
    const cat = PROP_CATEGORIES.find((c) => c.id === categoryId);
    return filterVaultAssets(allItems, {
      sourceFilter,
      query,
      kind: 'prop',
      activePack,
      showOtherPacks,
      categoryPredicate:
        cat && cat.keywords.length > 0
          ? (item) => {
              const hay = `${item.id} ${item.label} ${item.tags.join(' ')}`.toLowerCase();
              return cat.keywords.some((kw) => hay.includes(kw));
            }
          : undefined,
    });
  }, [allItems, sourceFilter, query, activePack, showOtherPacks, categoryId]);

  const selectedItem = useMemo(
    () => allItems.find((i) => i.key === selectedKey) ?? filteredItems[0] ?? allItems[0] ?? null,
    [allItems, filteredItems, selectedKey],
  );

  // Sync preview toggles when switching item
  useEffect(() => {
    if (!selectedItem) return;
    if (selectedItem.custom) {
      setPreviewMotion(selectedItem.custom.defaultMotion ?? 'float');
      setPreviewGlow(Boolean(selectedItem.custom.glow));
      setPreviewSticker(Boolean(selectedItem.custom.stickerOutline));
    }
  }, [selectedItem?.key]);

  useEffect(() => {
    if (!project.script.shots.some((s) => s.id === targetShotId)) {
      setTargetShotId(project.script.shots[0]?.id ?? '');
    }
  }, [project.script.shots, targetShotId]);

  // Load texture for custom imagePath if needed
  const activeImagePath = drawerOpen && draft?.imagePath ? draft.imagePath : selectedItem?.imagePath;
  useEffect(() => {
    if (!activeImagePath || loadedTextures.has(activeImagePath)) return;
    let cancelled = false;
    void loadImageAsTexture(activeImagePath).then((tex) => {
      if (cancelled || !tex) return;
      setLoadedTextures((prev) => {
        const next = new Map(prev);
        next.set(activeImagePath, tex);
        return next;
      });
    });
    return () => {
      cancelled = true;
    };
  }, [activeImagePath, loadedTextures]);

  // Mount single PixiJS preview stage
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

  // Animate active prop (live reflects draft while Drawer is open!)
  const previewCustom = drawerOpen && draft ? draft : selectedItem?.custom;
  const previewPropId = drawerOpen && draft ? draft.id : selectedItem?.id ?? 'money-stack';

  useEffect(() => {
    const app = appRef.current;
    if (!app || !pixiReady || !selectedItem) return;

    const drawFrame = (timeSec: number) => {
      const removed = app.stage.removeChildren();
      for (const child of removed) child.destroy({ children: true });

      const grid = new Graphics();
      for (let gx = 40; gx < PREVIEW_W; gx += 40) {
        grid.moveTo(gx, 0).lineTo(gx, PREVIEW_H).stroke({ width: 1, color: 0x1b2436, alpha: 0.7 });
      }
      for (let gy = 40; gy < PREVIEW_H; gy += 40) {
        grid.moveTo(0, gy).lineTo(PREVIEW_W, gy).stroke({ width: 1, color: 0x1b2436, alpha: 0.7 });
      }
      grid.moveTo(PREVIEW_W / 2, 0).lineTo(PREVIEW_W / 2, PREVIEW_H).stroke({ width: 1.2, color: 0x2b3a55, alpha: 0.85 });
      grid.moveTo(0, PREVIEW_H / 2).lineTo(PREVIEW_W, PREVIEW_H / 2).stroke({ width: 1.2, color: 0x2b3a55, alpha: 0.85 });
      app.stage.addChild(grid);

      const isFast = previewMotion === 'run' || previewMotion === 'fly';
      const propNode = buildPropView(previewPropId, {
        label: previewCustom ? previewCustom.label : undefined,
        color: previewCustom?.primaryColor,
        customObject: previewCustom,
        timeSec,
        isMovingFast: isFast,
        speed: 1,
        glow: previewGlow,
        stickerOutline: previewSticker,
        assetTexturesByPath: loadedTextures,
      });

      const holder = new Container();
      holder.addChild(propNode);

      const propBounds = propNode.getLocalBounds();
      const outlinePad = previewSticker ? 24 : 10;
      const propW = Number.isFinite(propBounds.width) ? Math.max(60, propBounds.width + outlinePad * 2) : 140;
      const propH = Number.isFinite(propBounds.height) ? Math.max(60, propBounds.height + outlinePad * 2) : 140;
      const propCenterX = Number.isFinite(propBounds.minX) ? (propBounds.minX + propBounds.maxX) * 0.5 : 0;
      const propCenterY = Number.isFinite(propBounds.minY) ? (propBounds.minY + propBounds.maxY) * 0.5 : 0;
      propNode.position.set(-propCenterX, -propCenterY);

      let cx = PREVIEW_W / 2;
      let cy = PREVIEW_H / 2;
      let scale = Math.min(1.3, (PREVIEW_W - 110) / propW, (PREVIEW_H - 96) / propH);
      let rot = 0;

      switch (previewMotion) {
        case 'float':
          cy += Math.sin(timeSec * 2.6) * 12;
          rot = Math.sin(timeSec * 1.3) * 0.05;
          break;
        case 'bounce':
          cy -= Math.abs(Math.sin(timeSec * 3.8)) * 24;
          break;
        case 'pulse':
          scale *= 1 + Math.sin(timeSec * 4.2) * 0.1;
          break;
        case 'swing':
          rot = Math.sin(timeSec * 2.8) * 0.18;
          break;
        case 'spin':
          rot = timeSec * 1.4;
          break;
        case 'run':
          cx += Math.sin(timeSec * 2.5) * 44;
          cy -= Math.abs(Math.sin(timeSec * 7)) * 10;
          break;
        case 'fly':
          cx += Math.sin(timeSec * 2) * 50;
          cy += Math.sin(timeSec * 4) * 18;
          rot = Math.cos(timeSec * 2) * 0.12;
          break;
        default:
          break;
      }

      holder.position.set(cx, cy);
      holder.scale.set(scale);
      holder.rotation = rot;
      app.stage.addChild(holder);
    };

    drawFrame(animTimeRef.current);
    if (!isAnimating) return;

    let rafId = 0;
    let lastTs = performance.now();
    const tick = (now: number) => {
      const dt = Math.min(0.05, (now - lastTs) / 1000);
      lastTs = now;
      animTimeRef.current += dt;
      drawFrame(animTimeRef.current);
      rafId = requestAnimationFrame(tick);
    };
    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [
    pixiReady,
    selectedItem,
    previewPropId,
    previewCustom,
    previewMotion,
    previewGlow,
    previewSticker,
    isAnimating,
    loadedTextures,
  ]);

  const existingIds = useMemo(
    () => new Set([...PROP_MANIFEST.map((p) => p.id), ...savedObjects.map((o) => o.id)]),
    [savedObjects],
  );

  const openCreateDrawer = () => {
    const firstPreset = CUSTOM_OBJECT_PRESETS[0]!;
    const id = makeUniqueAssetId(firstPreset.id, existingIds);
    setDraft({
      id,
      ...JSON.parse(JSON.stringify(firstPreset.template)),
      glow: previewGlow,
      stickerOutline: previewSticker,
    } as NamedCustomObject);
    setDrawerMode('create');
    setDrawerOpen(true);
  };

  const openCloneOrEditDrawer = (item: UnifiedPropItem, forceClone: boolean) => {
    if (!forceClone && item.custom) {
      setDraft(JSON.parse(JSON.stringify(item.custom)) as NamedCustomObject);
      setDrawerMode('edit');
      setDrawerOpen(true);
      return;
    }
    if (item.custom) {
      const cloned: NamedCustomObject = {
        ...(JSON.parse(JSON.stringify(item.custom)) as NamedCustomObject),
        id: makeUniqueAssetId(`${item.id}-ban-sao`, existingIds),
        label: `${item.label} (Tùy biến)`,
      };
      setDraft(cloned);
      setDrawerMode('create');
      setDrawerOpen(true);
      return;
    }
    if (item.builtin) {
      const cloned = createCloneFromBuiltinProp(item.builtin.id, existingIds);
      cloned.glow = previewGlow;
      cloned.stickerOutline = previewSticker;
      cloned.defaultMotion = previewMotion;
      setDraft(cloned);
      setDrawerMode('create');
      setDrawerOpen(true);
    }
  };

  const applyPresetToDraft = (presetId: string) => {
    const preset = CUSTOM_OBJECT_PRESETS.find((p) => p.id === presetId);
    if (!preset) return;
    const id = drawerMode === 'edit' && draft ? draft.id : makeUniqueAssetId(preset.id, existingIds);
    setDraft({
      id,
      ...JSON.parse(JSON.stringify(preset.template)),
    } as NamedCustomObject);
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
        kind: 'prop',
        fileName: file.name,
        mimeType,
        dataBase64,
      });
      setDraft((prev) => (prev ? { ...prev, imagePath: uploaded.imagePath } : prev));
      onNotify('success', 'Đã tải ảnh vật thể lên Kho tài nguyên.');
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Không thể tải ảnh vật thể.');
    } finally {
      setUploadingImage(false);
      if (imageInputRef.current) imageInputRef.current.value = '';
    }
  };

  const saveDraftToVault = () => {
    if (!draft) return;
    const safeId = slugifyAssetId(draft.id || draft.label || 'vat-the');
    const finalObj: NamedCustomObject = {
      ...draft,
      id: safeId,
      label: (draft.label || safeId).trim(),
      glow: previewGlow,
      stickerOutline: previewSticker,
      defaultMotion: previewMotion,
    };

    // 1. Persist immediately to Reusable Asset Vault
    onSaveToLibrary(finalObj);

    // 2. Also ensure active session script knows about this custom object
    onUpdateProject((prev) => {
      const exists = prev.script.customObjects.some((o) => o.id === finalObj.id);
      return {
        ...prev,
        script: {
          ...prev.script,
          customObjects: exists
            ? prev.script.customObjects.map((o) => (o.id === finalObj.id ? finalObj : o))
            : [...prev.script.customObjects, finalObj],
        },
      };
    });

    setSelectedKey(`saved:${finalObj.id}`);
    setDrawerOpen(false);
  };

  const quickSaveCurrentToVault = () => {
    if (!selectedItem) return;
    if (selectedItem.custom) {
      const updated: NamedCustomObject = {
        ...selectedItem.custom,
        glow: previewGlow,
        stickerOutline: previewSticker,
        defaultMotion: previewMotion,
      };
      onSaveToLibrary(updated);
      return;
    }
    if (selectedItem.builtin) {
      const cloned = createCloneFromBuiltinProp(selectedItem.builtin.id, existingIds);
      cloned.glow = previewGlow;
      cloned.stickerOutline = previewSticker;
      cloned.defaultMotion = previewMotion;
      onSaveToLibrary(cloned);
      setSelectedKey(`saved:${cloned.id}`);
    }
  };

  const insertSelectedIntoShot = () => {
    if (!selectedItem || !targetShotId) return;
    const placement: ShotPropPlacement = {
      propId: selectedItem.id,
      layer: 'mid',
      x: 540,
      y: 960,
      scale: selectedItem.custom?.defaultScale ?? 1,
      motion: previewMotion,
      startAtMs: 0,
      glow: previewGlow || undefined,
      stickerOutline: previewSticker || undefined,
    };
    onUpdateProject((prev) => {
      const nextCustomObjects =
        selectedItem.custom && !prev.script.customObjects.some((o) => o.id === selectedItem.id)
          ? [...prev.script.customObjects, selectedItem.custom]
          : prev.script.customObjects;
      return {
        ...prev,
        script: {
          ...prev.script,
          customObjects: nextCustomObjects,
          shots: prev.script.shots.map((s) =>
            s.id === targetShotId ? { ...s, props: [...s.props, placement] } : s,
          ),
        },
      };
    });
    onNotify('success', `Đã thêm "${selectedItem.label}" vào cảnh ${targetShotId}.`);
  };

  const confirmDelete = () => {
    if (!pendingDelete) return;
    const targetId = pendingDelete.id;
    onDeleteFromLibrary(targetId);
    onUpdateProject((prev) => ({
      ...prev,
      script: {
        ...prev.script,
        customObjects: prev.script.customObjects.filter((o) => o.id !== targetId),
      },
    }));
    setPendingDelete(null);
  };

  return (
    <div className="h-full min-h-0 flex flex-col lg:flex-row gap-4 overflow-hidden">
      {/* LEFT PANE: Asset Browser with Real Visual Thumbnails */}
      <aside className="w-full lg:w-[320px] xl:w-[340px] shrink-0 min-h-0 flex flex-col rounded-[var(--radius-lg)] bg-surface border border-border overflow-hidden">
        <div className="shrink-0 p-3 border-b border-border space-y-2.5">
          <div className="flex items-center gap-2">
            <div className="relative flex-1 min-w-0">
              <Search className="w-3.5 h-3.5 text-text-subtle absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <Input
                aria-label="Tìm vật thể và đạo cụ"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Tìm đạo cụ..."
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

          {/* Non-truncated full-label filter pills */}
          <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Lọc nguồn vật thể">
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

          <div className="flex items-center gap-2">
            <Select
              aria-label="Nhóm vật thể"
              value={categoryId}
              onChange={(e) => setCategoryId(e.target.value)}
              options={PROP_CATEGORIES.map((c) => ({ value: c.id, label: c.label }))}
              className="text-xs h-8"
            />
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

        {/* Scannable List with Real Visual Thumbnails */}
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
                <PropMiniThumbnail id={item.id} label={item.label} custom={item.custom} />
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
              Không tìm thấy vật thể nào khớp bộ lọc.
            </div>
          )}
        </div>
      </aside>

      {/* MAIN PANE: Centered Live Preview Stage + Clean Unified Bottom Control Bar */}
      <section className="flex-1 min-w-0 min-h-0 flex flex-col rounded-[var(--radius-lg)] bg-surface border border-border overflow-hidden">
        {selectedItem ? (
          <>
            {/* Compact Stage Top Bar */}
            <div className="shrink-0 px-4 py-2.5 border-b border-border flex flex-wrap items-center justify-between gap-2">
              <div className="min-w-0">
                <h2 className="text-sm font-bold text-text truncate">{selectedItem.label}</h2>
                <p className="text-[11px] font-mono text-text-subtle truncate">
                  {selectedItem.id} · {selectedItem.typeLabel}
                </p>
              </div>
              <div className="flex items-center gap-1.5 shrink-0">
                <IconButton
                  label={isAnimating ? 'Tạm dừng chuyển động' : 'Chạy chuyển động'}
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
                      label="Xóa vật thể tùy biến"
                      size="sm"
                      className="text-danger hover:bg-danger-soft"
                      icon={<Trash2 className="w-3.5 h-3.5" />}
                      onClick={() => setPendingDelete({ id: selectedItem.id, label: selectedItem.label })}
                    />
                  </>
                )}
              </div>
            </div>

            {/* Large Centered Stage */}
            <div className="flex-1 min-h-0 bg-canvas flex items-center justify-center p-4 overflow-hidden">
              <div
                ref={canvasHostRef}
                className="h-full max-h-[400px] max-w-full aspect-[460/400] rounded-[var(--radius-lg)] border border-border overflow-hidden shadow-[var(--shadow-md)] bg-[#0B101D]"
              />
            </div>

            {/* Unified Bottom Control Bar (Single Nhân bản tùy biến button, no clutter) */}
            <div className="shrink-0 px-4 py-3 border-t border-border bg-surface-subtle/60 flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-4">
                <Switch checked={previewGlow} onChange={setPreviewGlow} label="Phát sáng (Glow)" />
                <Switch checked={previewSticker} onChange={setPreviewSticker} label="Viền Sticker trắng" />
                <div className="w-36">
                  <Select
                    aria-label="Chuyển động xem thử"
                    value={previewMotion}
                    onChange={(e) => setPreviewMotion(e.target.value as PropMotion)}
                    options={PREVIEW_MOTIONS.map((m) => ({ value: m.value, label: m.label }))}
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
                      aria-label="Chọn cảnh để chèn đạo cụ"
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
                      onClick={insertSelectedIntoShot}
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
              icon={<Box className="w-5 h-5" />}
              title="Chọn một vật thể để xem trước"
              description="Hoặc bấm Tạo mới để chế tạo đạo cụ và lưu vào Kho dùng lại."
              action={
                <Button variant="primary" leftIcon={<Plus className="w-4 h-4" />} onClick={openCreateDrawer}>
                  Tạo vật thể mới
                </Button>
              }
            />
          </div>
        )}
      </section>

      {/* SLIDE-OVER DRAWER: 1-Click Presets & Full Customization Editor */}
      <Drawer
        open={drawerOpen && Boolean(draft)}
        onClose={() => setDrawerOpen(false)}
        title={drawerMode === 'edit' ? 'Chỉnh sửa vật thể' : 'Khởi tạo vật thể mới'}
        description="Lưu ngay vào Kho tài nguyên dùng lại để tái sử dụng cho mọi video."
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
            {/* 1-Click Templates */}
            <div className="space-y-2">
              <div className="text-xs font-semibold text-text flex items-center gap-1.5">
                <Sparkles className="w-3.5 h-3.5 text-primary" />
                <span>Mẫu 1-chạm</span>
              </div>
              <div className="grid grid-cols-2 gap-2">
                {CUSTOM_OBJECT_PRESETS.slice(0, 6).map((preset) => (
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

            {/* Identity & Kind */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 border-t border-border">
              <FormField label="Tên vật thể">
                {({ id }) => (
                  <Input
                    id={id}
                    value={draft.label ?? ''}
                    onChange={(e) => setDraft({ ...draft, label: e.target.value })}
                    placeholder="VD: Cúp vàng chiến thắng"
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
              <FormField label="Loại vật thể">
                {({ id }) => (
                  <Select
                    id={id}
                    value={draft.kind}
                    onChange={(e) => setDraft({ ...draft, kind: e.target.value as CustomObjectKind })}
                    options={CUSTOM_KIND_OPTIONS.map((k) => ({ value: k.value, label: k.label }))}
                  />
                )}
              </FormField>
              <FormField label="Chuyển động mặc định">
                {({ id }) => (
                  <Select
                    id={id}
                    value={draft.defaultMotion ?? 'float'}
                    onChange={(e) => {
                      const next = e.target.value as PropMotion;
                      setDraft({ ...draft, defaultMotion: next });
                      setPreviewMotion(next);
                    }}
                    options={Object.entries(PROP_MOTION_LABELS).map(([value, label]) => ({ value, label }))}
                  />
                )}
              </FormField>
            </div>

            {/* Custom Image Upload */}
            <div className="p-3 rounded-[var(--radius-md)] bg-surface-subtle border border-border flex items-center justify-between gap-3">
              <div className="min-w-0">
                <div className="text-xs font-semibold text-text">Ảnh PNG/WEBP tách nền (tùy chọn)</div>
                <div className="text-[11px] text-text-muted truncate">
                  {draft.imagePath ? draft.imagePath : 'Hoặc dùng hình khối vector phía dưới.'}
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
                    label="Gỡ ảnh"
                    size="sm"
                    className="text-danger"
                    icon={<Trash2 className="w-3.5 h-3.5" />}
                    onClick={() => setDraft({ ...draft, imagePath: undefined })}
                  />
                )}
              </div>
            </div>

            {/* Colors */}
            <div className="space-y-3 pt-2 border-t border-border">
              <ColorSwatchPicker
                label="Màu chính"
                value={draft.primaryColor ?? '#38BDF8'}
                swatches={PROP_COLOR_SWATCHES}
                onChange={(c) => setDraft({ ...draft, primaryColor: c })}
              />
              <ColorSwatchPicker
                label="Màu nhấn"
                value={draft.accentColor ?? '#F59E0B'}
                swatches={PROP_COLOR_SWATCHES}
                onChange={(c) => setDraft({ ...draft, accentColor: c })}
              />
            </div>

            {/* Parts Builder */}
            <div className="space-y-2.5 pt-2 border-t border-border">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold text-text">
                  Thành phần hình khối ({draft.parts?.length ?? 0})
                </span>
                <Button
                  variant="soft"
                  size="sm"
                  leftIcon={<Plus className="w-3.5 h-3.5" />}
                  onClick={() =>
                    setDraft({
                      ...draft,
                      parts: [...(draft.parts ?? []), createDefaultPart('roundRect')],
                    })
                  }
                >
                  Thêm khối
                </Button>
              </div>
              {(draft.parts ?? []).map((part, idx) => (
                <div
                  key={idx}
                  className="p-2.5 rounded-[var(--radius-md)] bg-surface-subtle border border-border grid grid-cols-12 gap-2 items-end"
                >
                  <div className="col-span-5">
                    <FormField label="Hình">
                      {({ id }) => (
                        <Select
                          id={id}
                          value={part.shape}
                          onChange={(e) => {
                            const nextParts = [...(draft.parts ?? [])];
                            nextParts[idx] = { ...part, shape: e.target.value as CustomObjectPart['shape'] };
                            setDraft({ ...draft, parts: nextParts });
                          }}
                          options={Object.entries(CUSTOM_OBJECT_SHAPE_LABELS).map(([value, label]) => ({
                            value,
                            label,
                          }))}
                          className="h-8 text-xs"
                        />
                      )}
                    </FormField>
                  </div>
                  <div className="col-span-4">
                    <FormField label="Chuyển động">
                      {({ id }) => (
                        <Select
                          id={id}
                          value={part.partMotion ?? 'none'}
                          onChange={(e) => {
                            const nextParts = [...(draft.parts ?? [])];
                            nextParts[idx] = { ...part, partMotion: e.target.value as CustomPartMotion };
                            setDraft({ ...draft, parts: nextParts });
                          }}
                          options={Object.entries(CUSTOM_PART_MOTION_LABELS).map(([value, label]) => ({
                            value,
                            label,
                          }))}
                          className="h-8 text-xs"
                        />
                      )}
                    </FormField>
                  </div>
                  <div className="col-span-2">
                    <input
                      type="color"
                      aria-label={`Màu khối ${idx + 1}`}
                      value={part.fill ?? '#38BDF8'}
                      onChange={(e) => {
                        const nextParts = [...(draft.parts ?? [])];
                        nextParts[idx] = { ...part, fill: e.target.value };
                        setDraft({ ...draft, parts: nextParts });
                      }}
                      className="w-full h-8 rounded-[var(--radius-sm)] border border-border-strong bg-transparent p-0.5 cursor-pointer"
                    />
                  </div>
                  <div className="col-span-1 flex justify-end">
                    <IconButton
                      label="Xóa khối"
                      size="sm"
                      className="text-danger"
                      icon={<Trash2 className="w-3.5 h-3.5" />}
                      onClick={() =>
                        setDraft({
                          ...draft,
                          parts: (draft.parts ?? []).filter((_, i) => i !== idx),
                        })
                      }
                    />
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
      </Drawer>

      <ConfirmDialog
        open={Boolean(pendingDelete)}
        onClose={() => setPendingDelete(null)}
        onConfirm={confirmDelete}
        title={`Xóa vật thể "${pendingDelete?.label ?? ''}"?`}
        description="Vật thể sẽ bị gỡ khỏi Kho tài nguyên dùng lại."
        confirmLabel="Xóa vật thể"
      />
    </div>
  );
}
