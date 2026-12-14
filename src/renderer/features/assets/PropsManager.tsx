import {
  BookmarkPlus,
  Box,
  Check,
  Copy,
  Download,
  ImagePlus,
  Pause,
  Play,
  Plus,
  Search,
  Sparkles,
  Trash2,
  Wand2,
} from 'lucide-react';
import { Application, Container, Graphics, type Texture } from 'pixi.js';
import { useEffect, useMemo, useRef, useState } from 'react';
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
  StudioLibrary,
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
  Slider,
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

export interface PropsManagerProps {
  project: Project;
  library: StudioLibrary;
  onUpdateProject: (updater: (prev: Project) => Project) => void;
  onSaveToLibrary: (obj: NamedCustomObject) => Promise<void>;
  onDeleteFromLibrary: (objId: string) => Promise<void>;
  onNotify: (tone: 'success' | 'error' | 'warning' | 'info', message: string) => void;
}

type FilterSource = 'all' | 'project' | 'builtin' | 'library';

interface UnifiedPropItem {
  key: string;
  id: string;
  label: string;
  source: 'builtin' | 'project' | 'library';
  typeLabel: string;
  accentColor: string;
  imagePath?: string;
  tags: string[];
  builtin?: PropAssetMeta;
  custom?: NamedCustomObject;
}

const PREVIEW_W = 400;
const PREVIEW_H = 380;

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
  library,
  onUpdateProject,
  onSaveToLibrary,
  onDeleteFromLibrary,
  onNotify,
}: PropsManagerProps) {
  const [filter, setFilter] = useState<FilterSource>('all');
  const [categoryId, setCategoryId] = useState<string>('all');
  const [query, setQuery] = useState('');
  const [selectedKey, setSelectedKey] = useState<string>(() => {
    const firstCustom = project.script.customObjects[0];
    return firstCustom ? `project:${firstCustom.id}` : `builtin:${PROP_MANIFEST[0]!.id}`;
  });
  const [previewMotion, setPreviewMotion] = useState<PropMotion>('float');
  const [isPlaying, setIsPlaying] = useState(true);
  const [previewGlow, setPreviewGlow] = useState(false);
  const [previewSticker, setPreviewSticker] = useState(false);
  const [targetShotId, setTargetShotId] = useState<string>(() => project.script.shots[0]?.id ?? '');
  const [uploadingImage, setUploadingImage] = useState(false);
  const [newPartShape, setNewPartShape] = useState<CustomObjectPart['shape']>('star');
  const [pendingDelete, setPendingDelete] = useState<{ id: string; label: string; source: 'project' | 'library' } | null>(
    null,
  );
  const [loadedTextures, setLoadedTextures] = useState<Map<string, Texture>>(() => new Map());

  const canvasHostRef = useRef<HTMLDivElement | null>(null);
  const appRef = useRef<Application | null>(null);
  const [pixiReady, setPixiReady] = useState(false);
  const animTimeRef = useRef(0);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const projectCustomObjs = project.script.customObjects ?? [];
  const libraryCustomObjs = library.customObjects ?? [];

  const allItems = useMemo<UnifiedPropItem[]>(() => {
    const list: UnifiedPropItem[] = [];
    for (const obj of projectCustomObjs) {
      const typeLabel = obj.imagePath
        ? 'Ảnh riêng'
        : obj.basePropId
          ? `Biến thể · ${obj.basePropId}`
          : obj.kind === 'composite'
            ? `Vector (${obj.parts.length} khối)`
            : obj.kind;
      list.push({
        key: `project:${obj.id}`,
        id: obj.id,
        label: obj.label?.trim() || obj.id,
        source: 'project',
        typeLabel,
        accentColor: obj.primaryColor ?? '#38BDF8',
        imagePath: obj.imagePath,
        tags: [obj.id, obj.kind, obj.basePropId ?? '', obj.description ?? ''],
        custom: obj,
      });
    }
    for (const obj of libraryCustomObjs) {
      const typeLabel = obj.imagePath
        ? 'Ảnh riêng'
        : obj.basePropId
          ? `Biến thể · ${obj.basePropId}`
          : obj.kind;
      list.push({
        key: `library:${obj.id}`,
        id: obj.id,
        label: obj.label?.trim() || obj.id,
        source: 'library',
        typeLabel,
        accentColor: obj.primaryColor ?? '#A855F7',
        imagePath: obj.imagePath,
        tags: [obj.id, obj.kind, obj.basePropId ?? '', obj.description ?? ''],
        custom: obj,
      });
    }
    for (const meta of PROP_MANIFEST) {
      list.push({
        key: `builtin:${meta.id}`,
        id: meta.id,
        label: meta.label,
        source: 'builtin',
        typeLabel: meta.tags[0] ?? 'Đạo cụ',
        accentColor: '#38BDF8',
        tags: [...meta.tags, meta.id],
        builtin: meta,
      });
    }
    return list;
  }, [projectCustomObjs, libraryCustomObjs]);

  const filteredItems = useMemo(() => {
    const q = query.trim().toLowerCase();
    const cat = PROP_CATEGORIES.find((c) => c.id === categoryId);
    return allItems.filter((item) => {
      if (filter !== 'all' && item.source !== filter) return false;
      if (cat && cat.id !== 'all') {
        const hay = `${item.label} ${item.tags.join(' ')}`.toLowerCase();
        if (!cat.keywords.some((kw) => hay.includes(kw))) return false;
      }
      if (!q) return true;
      return (
        item.label.toLowerCase().includes(q) ||
        item.id.toLowerCase().includes(q) ||
        item.tags.some((t) => t.toLowerCase().includes(q))
      );
    });
  }, [allItems, filter, categoryId, query]);

  const selectedItem = useMemo(
    () => allItems.find((i) => i.key === selectedKey) ?? filteredItems[0] ?? allItems[0] ?? null,
    [allItems, filteredItems, selectedKey],
  );

  useEffect(() => {
    if (selectedItem?.custom) {
      setPreviewMotion(selectedItem.custom.defaultMotion ?? 'float');
      setPreviewGlow(Boolean(selectedItem.custom.glow));
      setPreviewSticker(Boolean(selectedItem.custom.stickerOutline));
    } else {
      setPreviewGlow(false);
      setPreviewSticker(false);
    }
  }, [selectedItem?.key]);

  useEffect(() => {
    if (!project.script.shots.some((s) => s.id === targetShotId)) {
      setTargetShotId(project.script.shots[0]?.id ?? '');
    }
  }, [project.script.shots, targetShotId]);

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

  // Mount 1 single WebGL PixiJS stage for live animated prop preview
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

  // Animate selected prop on stage
  useEffect(() => {
    const app = appRef.current;
    if (!app || !pixiReady || !selectedItem) return;

    const drawFrame = (timeSec: number) => {
      const removed = app.stage.removeChildren();
      for (const child of removed) child.destroy({ children: true });

      // Lưới tọa độ mờ giúp căn chỉnh tâm vật thể khi ghép hình khối
      const grid = new Graphics();
      for (let gx = 40; gx < PREVIEW_W; gx += 40) {
        grid.moveTo(gx, 0).lineTo(gx, PREVIEW_H).stroke({ width: 1, color: 0x1e293b, alpha: 0.7 });
      }
      for (let gy = 40; gy < PREVIEW_H; gy += 40) {
        grid.moveTo(0, gy).lineTo(PREVIEW_W, gy).stroke({ width: 1, color: 0x1e293b, alpha: 0.7 });
      }
      grid.moveTo(PREVIEW_W / 2, 0).lineTo(PREVIEW_W / 2, PREVIEW_H).stroke({ width: 1.5, color: 0x334155, alpha: 0.9 });
      grid.moveTo(0, PREVIEW_H / 2).lineTo(PREVIEW_W, PREVIEW_H / 2).stroke({ width: 1.5, color: 0x334155, alpha: 0.9 });
      app.stage.addChild(grid);

      const isFast = previewMotion === 'run' || previewMotion === 'fly';
      const propNode = buildPropView(selectedItem.id, {
        label: selectedItem.custom ? selectedItem.custom.label : undefined,
        color: selectedItem.custom?.primaryColor,
        customObject: selectedItem.custom,
        timeSec,
        isMovingFast: isFast,
        speed: 1,
        glow: previewGlow,
        stickerOutline: previewSticker,
        assetTexturesByPath: loadedTextures,
      });

      const holder = new Container();
      holder.addChild(propNode);

      let cx = PREVIEW_W / 2;
      let cy = PREVIEW_H / 2 - 8;
      let scale = 1.25;
      let rot = 0;

      switch (previewMotion) {
        case 'float':
          cy += Math.sin(timeSec * 2.6) * 14;
          rot = Math.sin(timeSec * 1.3) * 0.05;
          break;
        case 'bounce':
          cy -= Math.abs(Math.sin(timeSec * 3.8)) * 28;
          break;
        case 'pulse':
          scale *= 1 + Math.sin(timeSec * 4.2) * 0.12;
          break;
        case 'swing':
          rot = Math.sin(timeSec * 3.4) * 0.3;
          break;
        case 'spin':
          rot = timeSec * 1.8;
          break;
        case 'run':
          cx += Math.sin(timeSec * 2.2) * 56;
          cy -= Math.abs(Math.sin(timeSec * 10.5)) * 14;
          break;
        case 'fly':
          cx += Math.sin(timeSec * 1.8) * 60;
          cy += Math.sin(timeSec * 4.2) * 24;
          rot = Math.cos(timeSec * 4.2) * 0.12;
          break;
        default:
          break;
      }

      holder.position.set(cx, cy);
      holder.scale.set(scale);
      holder.rotation = rot;
      app.stage.addChild(holder);
      app.renderer.render(app.stage);
    };

    drawFrame(animTimeRef.current);
    if (!isPlaying) return;

    let rafId = 0;
    let lastTs = performance.now();
    const tick = (now: number) => {
      const dt = Math.min(80, now - lastTs) / 1000;
      lastTs = now;
      animTimeRef.current += dt;
      drawFrame(animTimeRef.current);
      rafId = requestAnimationFrame(tick);
    };
    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [pixiReady, selectedItem, previewMotion, isPlaying, previewGlow, previewSticker, loadedTextures]);

  const allExistingProjectPropIds = useMemo(() => {
    const set = new Set<string>(PROP_MANIFEST.map((p) => p.id));
    for (const co of projectCustomObjs) set.add(co.id);
    return set;
  }, [projectCustomObjs]);

  const createNewObject = (presetIndex = 0) => {
    const preset = CUSTOM_OBJECT_PRESETS[presetIndex] ?? CUSTOM_OBJECT_PRESETS[0]!;
    const newId = makeUniqueAssetId(preset.id, allExistingProjectPropIds);
    const created: NamedCustomObject = {
      id: newId,
      ...JSON.parse(JSON.stringify(preset.template)),
    };
    onUpdateProject((prev) => ({
      ...prev,
      script: {
        ...prev.script,
        customObjects: [...(prev.script.customObjects ?? []), created],
      },
    }));
    setFilter('all');
    setCategoryId('all');
    setSelectedKey(`project:${created.id}`);
    onNotify('success', `Đã tạo vật thể mới "${created.label}".`);
  };

  const updateProjectCustomObj = (objId: string, updater: (prev: NamedCustomObject) => NamedCustomObject) => {
    onUpdateProject((prev) => {
      const list = prev.script.customObjects ?? [];
      let renamedFrom: string | null = null;
      let renamedTo: string | null = null;
      const nextList = list.map((item) => {
        if (item.id !== objId) return item;
        const updated = updater(item);
        if (updated.id !== objId) {
          renamedFrom = objId;
          renamedTo = updated.id;
        }
        return updated;
      });
      const nextShots =
        renamedFrom && renamedTo
          ? prev.script.shots.map((shot) => ({
              ...shot,
              props: shot.props.map((p) => (p.propId === renamedFrom ? { ...p, propId: renamedTo! } : p)),
            }))
          : prev.script.shots;
      return {
        ...prev,
        script: {
          ...prev.script,
          customObjects: nextList,
          shots: nextShots,
        },
      };
    });
  };

  const cloneSelectedToProject = () => {
    if (!selectedItem) return;
    let created: NamedCustomObject;
    if (selectedItem.source === 'builtin') {
      created = createCloneFromBuiltinProp(selectedItem.id, allExistingProjectPropIds);
    } else if (selectedItem.custom) {
      created = {
        ...(JSON.parse(JSON.stringify(selectedItem.custom)) as NamedCustomObject),
        id: makeUniqueAssetId(`${selectedItem.custom.id}-ban-sao`, allExistingProjectPropIds),
        label: `${selectedItem.custom.label ?? selectedItem.custom.id} (Bản sao)`,
      };
    } else {
      return;
    }
    onUpdateProject((prev) => ({
      ...prev,
      script: {
        ...prev.script,
        customObjects: [...(prev.script.customObjects ?? []), created],
      },
    }));
    setSelectedKey(`project:${created.id}`);
    onNotify('success', `Đã tạo bản biến thể "${created.label}" trong dự án.`);
  };

  const importLibraryObjToProject = (obj: NamedCustomObject) => {
    const exists = projectCustomObjs.some((item) => item.id === obj.id);
    const finalId = exists ? makeUniqueAssetId(obj.id, allExistingProjectPropIds) : obj.id;
    const copy: NamedCustomObject = { ...(JSON.parse(JSON.stringify(obj)) as NamedCustomObject), id: finalId };
    onUpdateProject((prev) => ({
      ...prev,
      script: {
        ...prev.script,
        customObjects: [...(prev.script.customObjects ?? []), copy],
      },
    }));
    setSelectedKey(`project:${copy.id}`);
    onNotify('success', `Đã nạp vật thể "${copy.label ?? copy.id}" vào dự án.`);
  };

  const insertSelectedIntoShot = () => {
    if (!selectedItem || !targetShotId) return;
    let targetPropId = selectedItem.id;
    let autoImportObj: NamedCustomObject | null = null;
    if (selectedItem.source === 'library' && selectedItem.custom) {
      if (!projectCustomObjs.some((o) => o.id === selectedItem.custom!.id)) {
        autoImportObj = JSON.parse(JSON.stringify(selectedItem.custom)) as NamedCustomObject;
      }
      targetPropId = selectedItem.custom.id;
    }

    const newPlacement: ShotPropPlacement = {
      propId: targetPropId,
      layer: 'mid',
      x: 540,
      y: 860,
      scale: selectedItem.custom?.defaultScale ?? selectedItem.builtin?.defaultScale ?? 1,
      motion: previewMotion,
      startAtMs: 0,
      glow: previewGlow || undefined,
      stickerOutline: previewSticker || undefined,
    };

    onUpdateProject((prev) => ({
      ...prev,
      script: {
        ...prev.script,
        customObjects: autoImportObj
          ? [...(prev.script.customObjects ?? []), autoImportObj]
          : prev.script.customObjects ?? [],
        shots: prev.script.shots.map((shot) =>
          shot.id === targetShotId ? { ...shot, props: [...shot.props, newPlacement] } : shot,
        ),
      },
    }));

    onNotify('success', `Đã thêm vật thể "${selectedItem.label}" vào cảnh ${targetShotId}.`);
  };

  const handleUploadPropImage = async (file: File) => {
    if (!selectedItem || selectedItem.source !== 'project' || !selectedItem.custom) return;
    const validMimes = ['image/png', 'image/jpeg', 'image/webp'] as const;
    const mimeType = validMimes.find((m) => m === file.type);
    if (!mimeType) {
      onNotify('warning', 'Chỉ hỗ trợ ảnh vật thể định dạng PNG (khuyên dùng nền trong suốt), JPG hoặc WEBP.');
      return;
    }
    if (file.size > 10 * 1024 * 1024) {
      onNotify('warning', 'Ảnh vật thể vượt quá 10 MB.');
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
      updateProjectCustomObj(selectedItem.custom.id, (prev) => ({
        ...prev,
        imagePath: uploaded.imagePath,
        basePropId: undefined,
      }));
      onNotify('success', `Đã gắn ảnh vật thể "${file.name}".`);
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Không thể tải ảnh vật thể lên.');
    } finally {
      setUploadingImage(false);
    }
  };

  const confirmDelete = async () => {
    if (!pendingDelete) return;
    if (pendingDelete.source === 'project') {
      onUpdateProject((prev) => ({
        ...prev,
        script: {
          ...prev.script,
          customObjects: (prev.script.customObjects ?? []).filter((o) => o.id !== pendingDelete.id),
          shots: prev.script.shots.map((s) => ({
            ...s,
            props: s.props.filter((p) => p.propId !== pendingDelete.id),
          })),
        },
      }));
      setSelectedKey(`builtin:${PROP_MANIFEST[0]!.id}`);
      onNotify('info', `Đã xóa vật thể "${pendingDelete.label}" khỏi dự án.`);
    } else {
      await onDeleteFromLibrary(pendingDelete.id);
      setSelectedKey(`builtin:${PROP_MANIFEST[0]!.id}`);
    }
    setPendingDelete(null);
  };

  const isEditable = selectedItem?.source === 'project' && Boolean(selectedItem.custom);
  const activeCustom = selectedItem?.custom;

  const updatePart = (partIndex: number, updater: (part: CustomObjectPart) => CustomObjectPart) => {
    if (!activeCustom) return;
    updateProjectCustomObj(activeCustom.id, (prev) => ({
      ...prev,
      parts: prev.parts.map((part, idx) => (idx === partIndex ? updater(part) : part)),
    }));
  };

  const removePart = (partIndex: number) => {
    if (!activeCustom) return;
    updateProjectCustomObj(activeCustom.id, (prev) => ({
      ...prev,
      parts: prev.parts.filter((_, idx) => idx !== partIndex),
    }));
  };

  const addPart = () => {
    if (!activeCustom) return;
    if (activeCustom.parts.length >= 24) {
      onNotify('warning', 'Mỗi vật thể hỗ trợ tối đa 24 khối hình.');
      return;
    }
    updateProjectCustomObj(activeCustom.id, (prev) => ({
      ...prev,
      parts: [...prev.parts, createDefaultPart(newPartShape)],
    }));
  };

  return (
    <div className="flex flex-col lg:grid lg:grid-cols-[276px_minmax(0,1fr)_372px] gap-4 lg:h-full lg:min-h-0">
      {/* Cột trái: Danh mục toàn bộ vật thể & đạo cụ */}
      <aside className="flex flex-col rounded-[var(--radius-lg)] border border-border bg-surface overflow-hidden lg:min-h-0">
        <div className="p-3 border-b border-border space-y-2.5 shrink-0">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-sm font-semibold text-text">Vật thể ({allItems.length})</h2>
            <Button
              size="sm"
              variant="primary"
              leftIcon={<Plus className="w-3.5 h-3.5" />}
              onClick={() => createNewObject(0)}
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
              placeholder="Tìm cây, xe, cúp, tiền, thú…"
              className="w-full h-8 pl-8 pr-2.5 rounded-[var(--radius-md)] border border-border bg-surface-subtle text-xs text-text placeholder:text-text-muted focus:outline-none focus:border-primary"
            />
          </div>
          <div className="grid grid-cols-4 gap-1 p-0.5 rounded-[var(--radius-md)] bg-surface-subtle border border-border">
            {(
              [
                ['all', 'Tất cả'],
                ['project', `Dự án (${projectCustomObjs.length})`],
                ['builtin', `Sẵn (${PROP_MANIFEST.length})`],
                ['library', `Kho (${libraryCustomObjs.length})`],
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
          <Select
            value={categoryId}
            onChange={(e) => setCategoryId(e.target.value)}
            options={PROP_CATEGORIES.map((c) => ({ value: c.id, label: `Nhóm: ${c.label}` }))}
          />
        </div>

        <div className="flex-1 overflow-y-auto p-2 space-y-1 max-h-[320px] lg:max-h-none">
          {filteredItems.length === 0 ? (
            <EmptyState
              icon={<Box className="w-5 h-5" />}
              title="Chưa thấy vật thể phù hợp"
              description="Đổi từ khóa tìm kiếm hoặc tạo nhanh một vật thể mới bằng vector hoặc ảnh PNG."
              action={
                <Button size="sm" variant="primary" onClick={() => createNewObject(0)}>
                  Tạo vật thể mới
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
                  <div className="w-8 h-8 rounded-[var(--radius-md)] border border-border bg-surface-subtle shrink-0 flex items-center justify-center overflow-hidden">
                    {item.imagePath ? (
                      <img src={item.imagePath} alt="" className="w-full h-full object-contain p-0.5" loading="lazy" />
                    ) : (
                      <span
                        className="w-3.5 h-3.5 rounded-sm border border-black/15"
                        style={{ backgroundColor: item.accentColor }}
                      />
                    )}
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="text-xs font-semibold truncate">{item.label}</p>
                    <p className="text-[11px] text-text-muted truncate">
                      {sourceLabel} · {item.typeLabel}
                    </p>
                  </div>
                </button>
              );
            })
          )}
        </div>
      </aside>

      {/* Cột giữa: Sân khấu thử chuyển động vật thể trực tiếp */}
      <section className="flex flex-col rounded-[var(--radius-lg)] border border-border bg-surface overflow-hidden lg:min-h-0">
        <div className="px-4 py-3 border-b border-border flex flex-wrap items-center justify-between gap-2 shrink-0">
          <div className="min-w-0">
            <h3 className="text-sm font-semibold text-text truncate">{selectedItem?.label ?? 'Chưa chọn vật thể'}</h3>
            <p className="text-xs text-text-muted font-mono tabular-nums truncate">{selectedItem?.id}</p>
          </div>
          <div className="flex items-center gap-2 flex-wrap">
            <div className="w-36">
              <Select
                value={previewMotion}
                onChange={(e) => {
                  const next = e.target.value as PropMotion;
                  setPreviewMotion(next);
                  if (isEditable && activeCustom) {
                    updateProjectCustomObj(activeCustom.id, (prev) => ({ ...prev, defaultMotion: next }));
                  }
                }}
                options={PREVIEW_MOTIONS.map((m) => ({ value: m.value, label: m.label }))}
              />
            </div>
            <IconButton
              label={isPlaying ? 'Tạm dừng chuyển động' : 'Chạy chuyển động'}
              size="sm"
              variant="secondary"
              icon={isPlaying ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
              onClick={() => setIsPlaying((v) => !v)}
            />
          </div>
        </div>

        <div className="flex-1 flex flex-col items-center justify-center p-4 bg-surface-subtle/60 gap-3 min-h-[340px]">
          <div
            ref={canvasHostRef}
            className="w-full max-w-[380px] aspect-[400/380] rounded-[var(--radius-lg)] border border-border overflow-hidden bg-slate-950 shadow-sm"
          />
          <div className="flex flex-wrap items-center justify-center gap-4 text-xs text-text-muted">
            <label className="flex items-center gap-2 cursor-pointer">
              <Switch
                checked={previewGlow}
                onChange={(checked) => {
                  setPreviewGlow(checked);
                  if (isEditable && activeCustom) {
                    updateProjectCustomObj(activeCustom.id, (prev) => ({ ...prev, glow: checked }));
                  }
                }}
                label="Phát sáng (Glow)"
              />
            </label>
            <label className="flex items-center gap-2 cursor-pointer">
              <Switch
                checked={previewSticker}
                onChange={(checked) => {
                  setPreviewSticker(checked);
                  if (isEditable && activeCustom) {
                    updateProjectCustomObj(activeCustom.id, (prev) => ({ ...prev, stickerOutline: checked }));
                  }
                }}
                label="Viền Sticker trắng"
              />
            </label>
          </div>
        </div>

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
                onClick={() => importLibraryObjToProject(selectedItem.custom!)}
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
                onClick={insertSelectedIntoShot}
                className="whitespace-nowrap shrink-0"
              >
                Thêm vào cảnh này
              </Button>
            </div>
          )}
        </div>
      </section>

      {/* Cột phải: Xưởng thiết kế & ghép hình khối vật thể */}
      <aside className="flex flex-col rounded-[var(--radius-lg)] border border-border bg-surface overflow-hidden lg:min-h-0">
        <div className="px-4 py-3 border-b border-border flex items-center gap-2 shrink-0">
          <Wand2 className="w-4 h-4 text-primary shrink-0" />
          <h3 className="text-sm font-semibold text-text truncate">
            {isEditable ? 'Xưởng chế tạo vật thể' : 'Khởi tạo vật thể mới'}
          </h3>
        </div>

        <div className="flex-1 overflow-y-auto p-4 space-y-5">
          {/* 8 mẫu sáng tạo 1-chạm */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-text">Mẫu sáng tạo 1-chạm</span>
              <span className="text-[11px] text-text-muted">{CUSTOM_OBJECT_PRESETS.length} mẫu</span>
            </div>
            <div className="grid grid-cols-2 gap-1.5">
              {CUSTOM_OBJECT_PRESETS.map((preset, idx) => (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => createNewObject(idx)}
                  className="flex items-center gap-2 p-2 rounded-[var(--radius-md)] border border-border bg-surface-subtle hover:border-primary/60 text-left transition-colors"
                >
                  <span
                    className="w-3.5 h-3.5 rounded-sm shrink-0 border border-black/15"
                    style={{ backgroundColor: preset.template.primaryColor ?? '#38BDF8' }}
                  />
                  <span className="text-xs font-medium text-text leading-tight line-clamp-1">{preset.title}</span>
                </button>
              ))}
            </div>
          </div>

          {!isEditable || !activeCustom ? (
            <div className="p-3.5 rounded-[var(--radius-md)] border border-border bg-surface-subtle space-y-3">
              <div className="flex items-start gap-2.5">
                <Box className="w-4 h-4 text-primary shrink-0 mt-0.5" />
                <div className="space-y-1 text-xs">
                  <p className="font-semibold text-text">
                    {selectedItem?.source === 'builtin'
                      ? 'Vật thể dựng sẵn trong thư viện chuẩn'
                      : 'Vật thể đang nằm trong Kho dùng chung'}
                  </p>
                  <p className="text-text-muted leading-relaxed">
                    {selectedItem?.source === 'builtin'
                      ? 'Bạn có thể chèn ngay vào bất kỳ cảnh nào, hoặc bấm "Nhân bản tùy biến" để đổi màu, gắn thêm chi tiết vector hay hiệu ứng phát sáng.'
                      : 'Bấm "Nạp vào dự án" để mở khóa toàn bộ bảng chỉnh sửa hình khối và ảnh.'}
                  </p>
                </div>
              </div>
              {selectedItem?.source === 'library' && selectedItem.custom ? (
                <Button size="sm" variant="primary" onClick={() => importLibraryObjToProject(selectedItem.custom!)}>
                  Nạp vào dự án để sửa
                </Button>
              ) : (
                <Button size="sm" variant="primary" onClick={cloneSelectedToProject}>
                  Nhân bản để tùy biến
                </Button>
              )}
            </div>
          ) : (
            <div className="space-y-4">
              {/* Tải ảnh PNG/WEBP riêng cho vật thể */}
              <div className="space-y-2">
                <span className="text-xs font-semibold text-text block">Dùng ảnh PNG/WEBP riêng (Sticker / Sản phẩm)</span>
                <div className="flex flex-wrap items-center gap-2">
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept="image/png,image/jpeg,image/webp"
                    className="hidden"
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      if (f) void handleUploadPropImage(f);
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
                    {activeCustom.imagePath ? 'Đổi ảnh vật thể' : 'Tải ảnh PNG/WEBP'}
                  </Button>
                  {activeCustom.imagePath && (
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={() =>
                        updateProjectCustomObj(activeCustom.id, (prev) => ({ ...prev, imagePath: undefined }))
                      }
                      className="whitespace-nowrap shrink-0"
                    >
                      Bỏ ảnh, vẽ vector
                    </Button>
                  )}
                </div>
              </div>

              <FormField label="Tên hiển thị / Nhãn dưới vật thể">
                <Input
                  value={activeCustom.label ?? ''}
                  onChange={(e) =>
                    updateProjectCustomObj(activeCustom.id, (prev) => ({
                      ...prev,
                      label: e.target.value || undefined,
                    }))
                  }
                  placeholder="Để trống nếu không hiện nhãn"
                />
              </FormField>

              <FormField label="Mã định danh (ID)">
                <Input
                  value={activeCustom.id}
                  className="font-mono text-xs"
                  onChange={(e) => {
                    const nextId = slugifyAssetId(e.target.value, activeCustom.id);
                    if (nextId !== activeCustom.id && !allExistingProjectPropIds.has(nextId)) {
                      updateProjectCustomObj(activeCustom.id, (prev) => ({ ...prev, id: nextId }));
                      setSelectedKey(`project:${nextId}`);
                    }
                  }}
                />
              </FormField>

              {!activeCustom.imagePath && (
                <>
                  <FormField label="Nền tảng hình dáng">
                    <Select
                      value={activeCustom.basePropId ? `base:${activeCustom.basePropId}` : `kind:${activeCustom.kind}`}
                      onChange={(e) => {
                        const v = e.target.value;
                        if (v.startsWith('base:')) {
                          updateProjectCustomObj(activeCustom.id, (prev) => ({
                            ...prev,
                            basePropId: v.slice(5),
                          }));
                        } else {
                          updateProjectCustomObj(activeCustom.id, (prev) => ({
                            ...prev,
                            basePropId: undefined,
                            kind: v.slice(5) as CustomObjectKind,
                          }));
                        }
                      }}
                      options={[
                        ...CUSTOM_KIND_OPTIONS.map((k) => ({ value: `kind:${k.value}`, label: k.label })),
                        ...PROP_MANIFEST.map((p) => ({ value: `base:${p.id}`, label: `Biến thể sẵn: ${p.label}` })),
                      ]}
                    />
                  </FormField>

                  <div className="space-y-3 pt-1">
                    <ColorSwatchPicker
                      label="Màu chính"
                      value={activeCustom.primaryColor ?? '#38BDF8'}
                      swatches={PROP_COLOR_SWATCHES}
                      onChange={(hex) =>
                        updateProjectCustomObj(activeCustom.id, (prev) => ({ ...prev, primaryColor: hex }))
                      }
                    />
                    {!activeCustom.basePropId && (
                      <>
                        <ColorSwatchPicker
                          label="Màu phụ"
                          value={activeCustom.secondaryColor ?? '#22C55E'}
                          swatches={PROP_COLOR_SWATCHES}
                          onChange={(hex) =>
                            updateProjectCustomObj(activeCustom.id, (prev) => ({ ...prev, secondaryColor: hex }))
                          }
                        />
                        <ColorSwatchPicker
                          label="Màu điểm nhấn"
                          value={activeCustom.accentColor ?? '#F59E0B'}
                          swatches={PROP_COLOR_SWATCHES}
                          onChange={(hex) =>
                            updateProjectCustomObj(activeCustom.id, (prev) => ({ ...prev, accentColor: hex }))
                          }
                        />
                      </>
                    )}
                    {activeCustom.kind === 'planet' && !activeCustom.basePropId && (
                      <Switch
                        checked={Boolean(activeCustom.hasRings)}
                        onChange={(checked) =>
                          updateProjectCustomObj(activeCustom.id, (prev) => ({ ...prev, hasRings: checked }))
                        }
                        label="Có vành đai hành tinh"
                      />
                    )}
                  </div>
                </>
              )}

              <FormField label="Chuyển động mặc định khi chèn vào cảnh">
                <Select
                  value={activeCustom.defaultMotion ?? 'float'}
                  onChange={(e) => {
                    const m = e.target.value as PropMotion;
                    setPreviewMotion(m);
                    updateProjectCustomObj(activeCustom.id, (prev) => ({ ...prev, defaultMotion: m }));
                  }}
                  options={Object.entries(PROP_MOTION_LABELS).map(([value, label]) => ({ value, label }))}
                />
              </FormField>

              {/* Trình ghép lớp hình khối vector (Multi-Part Builder) */}
              <div className="pt-3 border-t border-border space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5 text-xs font-semibold text-text">
                    <Sparkles className="w-3.5 h-3.5 text-primary" />
                    <span>Các khối hình ghép thêm ({activeCustom.parts.length})</span>
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  <div className="flex-1 min-w-0">
                    <Select
                      value={newPartShape}
                      onChange={(e) => setNewPartShape(e.target.value as CustomObjectPart['shape'])}
                      options={Object.entries(CUSTOM_OBJECT_SHAPE_LABELS).map(([value, label]) => ({ value, label }))}
                    />
                  </div>
                  <Button
                    size="sm"
                    variant="secondary"
                    leftIcon={<Plus className="w-3.5 h-3.5" />}
                    onClick={addPart}
                    className="whitespace-nowrap shrink-0"
                  >
                    Thêm khối
                  </Button>
                </div>

                {activeCustom.parts.length > 0 && (
                  <div className="space-y-2.5">
                    {activeCustom.parts.map((part, idx) => (
                      <div
                        key={idx}
                        className="p-2.5 rounded-[var(--radius-md)] border border-border bg-surface-subtle space-y-2.5"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs font-semibold text-text">
                            Khối #{idx + 1} · {CUSTOM_OBJECT_SHAPE_LABELS[part.shape]}
                          </span>
                          <IconButton
                            label={`Xóa khối #${idx + 1}`}
                            size="sm"
                            variant="ghost"
                            icon={<Trash2 className="w-3.5 h-3.5 text-danger" />}
                            onClick={() => removePart(idx)}
                          />
                        </div>

                        <div className="grid grid-cols-2 gap-2">
                          <Slider
                            label="Vị trí X"
                            min={-120}
                            max={120}
                            step={2}
                            value={part.x ?? 0}
                            onChange={(v) => updatePart(idx, (p) => ({ ...p, x: v }))}
                          />
                          <Slider
                            label="Vị trí Y"
                            min={-120}
                            max={120}
                            step={2}
                            value={part.y ?? 0}
                            onChange={(v) => updatePart(idx, (p) => ({ ...p, y: v }))}
                          />
                        </div>

                        {part.shape === 'text' ? (
                          <div className="grid grid-cols-2 gap-2">
                            <Input
                              value={part.text ?? ''}
                              onChange={(e) => updatePart(idx, (p) => ({ ...p, text: e.target.value }))}
                              placeholder="Chữ / Ký hiệu"
                            />
                            <Slider
                              label="Cỡ chữ"
                              min={12}
                              max={72}
                              step={2}
                              value={part.fontSize ?? 28}
                              onChange={(v) => updatePart(idx, (p) => ({ ...p, fontSize: v }))}
                            />
                          </div>
                        ) : part.shape === 'circle' || part.shape === 'star' ? (
                          <Slider
                            label="Bán kính"
                            min={8}
                            max={100}
                            step={2}
                            value={part.radius ?? 32}
                            onChange={(v) =>
                              updatePart(idx, (p) => ({
                                ...p,
                                radius: v,
                                innerRadius: p.shape === 'star' ? Math.round(v * 0.45) : p.innerRadius,
                              }))
                            }
                          />
                        ) : part.shape === 'ellipse' || part.shape === 'ring' ? (
                          <div className="grid grid-cols-2 gap-2">
                            <Slider
                              label="Rộng RX"
                              min={8}
                              max={110}
                              step={2}
                              value={part.radiusX ?? part.radius ?? 42}
                              onChange={(v) => updatePart(idx, (p) => ({ ...p, radiusX: v }))}
                            />
                            <Slider
                              label="Cao RY"
                              min={8}
                              max={110}
                              step={2}
                              value={part.radiusY ?? part.radius ?? 28}
                              onChange={(v) => updatePart(idx, (p) => ({ ...p, radiusY: v }))}
                            />
                          </div>
                        ) : part.shape === 'rect' || part.shape === 'roundRect' ? (
                          <div className="grid grid-cols-2 gap-2">
                            <Slider
                              label="Chiều rộng"
                              min={12}
                              max={180}
                              step={2}
                              value={part.width ?? 72}
                              onChange={(v) => updatePart(idx, (p) => ({ ...p, width: v }))}
                            />
                            <Slider
                              label="Chiều cao"
                              min={12}
                              max={180}
                              step={2}
                              value={part.height ?? 48}
                              onChange={(v) => updatePart(idx, (p) => ({ ...p, height: v }))}
                            />
                          </div>
                        ) : null}

                        <div className="grid grid-cols-2 gap-2 items-center">
                          <label className="flex items-center gap-2 text-xs text-text-muted">
                            <span>Màu:</span>
                            <input
                              type="color"
                              value={part.fill ?? '#38BDF8'}
                              onChange={(e) => updatePart(idx, (p) => ({ ...p, fill: e.target.value.toUpperCase() }))}
                              className="w-7 h-7 rounded border border-border bg-transparent cursor-pointer"
                            />
                          </label>
                          <Select
                            value={part.partMotion ?? 'none'}
                            onChange={(e) =>
                              updatePart(idx, (p) => ({ ...p, partMotion: e.target.value as CustomPartMotion }))
                            }
                            options={Object.entries(CUSTOM_PART_MOTION_LABELS).map(([value, label]) => ({
                              value,
                              label: label.split(' (')[0]!,
                            }))}
                          />
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      </aside>

      <ConfirmDialog
        open={Boolean(pendingDelete)}
        title="Xác nhận xóa vật thể"
        description={`Bạn có chắc muốn xóa vật thể "${pendingDelete?.label ?? ''}"? Vật thể này cũng sẽ được gỡ khỏi các cảnh đang sử dụng.`}
        confirmLabel="Xóa vật thể"
        tone="danger"
        onConfirm={() => void confirmDelete()}
        onClose={() => setPendingDelete(null)}
      />
    </div>
  );
}
