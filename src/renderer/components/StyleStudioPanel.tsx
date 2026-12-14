import { AlertTriangle, Check, Layers, Music, Palette, Subtitles, Video } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import type { Project, ProjectStyleConfig } from '../../shared/schemas';
import { DEFAULT_PROJECT_STYLE } from '../../shared/schemas';
import {
  applyStyleComboPreset,
  defaultStyleRegistry,
  normalizeProjectStyleConfig,
  PLANNED_LOOK_ROADMAP,
  resolveProjectStyles,
  STYLE_COMBO_PRESETS,
  syncSettingsWithStyle,
} from '../../styles';
import {
  getCachedStylePreviews,
  renderStyleGalleryPreviews,
  type PreviewCardCategory,
} from '../services/stylePreviewRenderer';

interface StyleStudioPanelProps {
  project: Project;
  onUpdateProject: (updater: (prev: Project) => Project) => void;
}

export function StyleStudioPanel({ project, onUpdateProject }: StyleStudioPanelProps) {
  const [galleryTab, setGalleryTab] = useState<PreviewCardCategory>('look');
  const [previews, setPreviews] = useState<Record<string, string>>(() => getCachedStylePreviews());
  const [loadingPreviews, setLoadingPreviews] = useState<boolean>(false);

  const style = useMemo(
    () => normalizeProjectStyleConfig(project.style ?? DEFAULT_PROJECT_STYLE),
    [project.style],
  );

  const registeredLooks = useMemo(() => defaultStyleRegistry.listLooks(), []);
  const cameraPacks = useMemo(() => defaultStyleRegistry.listByKind('camera'), []);
  const captionPacks = useMemo(() => defaultStyleRegistry.listByKind('caption'), []);
  const musicPacks = useMemo(() => defaultStyleRegistry.listByKind('music'), []);
  const topicPacks = useMemo(() => defaultStyleRegistry.listByKind('topic'), []);
  const formulaPacks = useMemo(() => defaultStyleRegistry.listByKind('storyFormula'), []);

  const upcomingLooks = useMemo(
    () => PLANNED_LOOK_ROADMAP.filter((item) => !defaultStyleRegistry.hasLook(item.id)),
    [registeredLooks],
  );

  const resolved = useMemo(
    () => resolveProjectStyles(project.script, style),
    [project.script, style],
  );

  const activeTopicManifest = defaultStyleRegistry.getManifest(style.topicPack);
  const activeFormulaManifest = defaultStyleRegistry.getManifest(style.storyFormula);
  const topicDisclaimer =
    typeof activeTopicManifest?.params.disclaimerNote === 'string'
      ? activeTopicManifest.params.disclaimerNote
      : '';

  useEffect(() => {
    let alive = true;
    setLoadingPreviews(true);
    renderStyleGalleryPreviews()
      .then((rendered) => {
        if (alive) setPreviews(rendered);
      })
      .catch(() => {
        // Giữ fallback đồ họa sạch nếu trình duyệt không bật WebGL
      })
      .finally(() => {
        if (alive) setLoadingPreviews(false);
      });
    return () => {
      alive = false;
    };
  }, [registeredLooks.length]);

  const updateStyle = (updater: (curr: ProjectStyleConfig) => ProjectStyleConfig) => {
    onUpdateProject((prev) => {
      const currStyle = normalizeProjectStyleConfig(prev.style ?? DEFAULT_PROJECT_STYLE);
      const nextStyle = normalizeProjectStyleConfig(updater(currStyle));
      return {
        ...prev,
        style: nextStyle,
        settings: syncSettingsWithStyle(prev.settings, nextStyle),
      };
    });
  };

  const handleSelectPrimaryLook = (lookId: string) => {
    updateStyle((curr) => ({
      ...curr,
      primaryLook: lookId,
      allowedLooks: Array.from(new Set([lookId, ...curr.allowedLooks])).slice(0, curr.maxLooks),
    }));
  };

  const handleToggleAllowedLook = (lookId: string) => {
    updateStyle((curr) => {
      if (lookId === curr.primaryLook) return curr;
      const exists = curr.allowedLooks.includes(lookId);
      if (exists) {
        return { ...curr, allowedLooks: curr.allowedLooks.filter((id) => id !== lookId) };
      }
      if (curr.allowedLooks.length >= curr.maxLooks) {
        return curr;
      }
      return { ...curr, allowedLooks: [...curr.allowedLooks, lookId] };
    });
  };

  const handleApplyCombo = (comboId: string) => {
    updateStyle((curr) => applyStyleComboPreset(curr, comboId));
  };

  const activeComboId = useMemo(() => {
    const match = STYLE_COMBO_PRESETS.find(
      (c) =>
        (c.config.primaryLook ?? 'classic') === style.primaryLook &&
        c.config.topicPack === style.topicPack &&
        c.config.storyFormula === style.storyFormula &&
        c.config.camera === style.camera &&
        c.config.caption === style.caption &&
        c.config.music?.pack === style.music.pack,
    );
    return match?.id ?? null;
  }, [style]);

  const allIssues = [...resolved.errors, ...resolved.warnings];

  return (
    <div className="pt-4 border-t border-[#232B3D] space-y-5">
      {/* Tiêu đề khu vực Phong cách & Chủ đề */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
        <div className="min-w-0">
          <h2 className="text-sm font-semibold text-[#F1F5F9]">
            Phong cách & Chủ đề (Style Pack v3.2)
          </h2>
          <p className="text-xs text-[#94A3B8] mt-0.5">
            Mọi lựa chọn ở đây tự động cập nhật vào file yêu cầu <span className="font-mono text-[#CBD5E1]">.txt</span> và áp dụng khi xem trước hoặc xuất video.
          </p>
        </div>
        <div className="text-xs font-mono text-[#94A3B8] tabular-nums shrink-0">
          Look chính: <span className="text-[#F1F5F9]">{style.primaryLook}</span> · Cho phép{' '}
          <span className="text-[#F1F5F9]">
            {style.allowedLooks.length}/{style.maxLooks}
          </span>
        </div>
      </div>

      {/* 1. Combo mẫu dựng sẵn (áp dụng 1 nhấn) */}
      <div className="space-y-2">
        <div className="flex items-center justify-between gap-2 text-xs">
          <span className="font-medium text-[#CBD5E1] inline-flex items-center gap-1.5">
            <Layers className="w-3.5 h-3.5 text-[#60A5FA]" />
            Combo mẫu dựng sẵn
          </span>
          <span className="text-[#64748B]">Chọn nhanh bộ phối hợp hài hòa</span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-2.5">
          {STYLE_COMBO_PRESETS.map((combo) => {
            const isSelected = activeComboId === combo.id;
            return (
              <button
                key={combo.id}
                type="button"
                onClick={() => handleApplyCombo(combo.id)}
                className={`text-left p-3 rounded-md border transition-colors ${
                  isSelected
                    ? 'bg-[#1B2436] border-[#3B82F6]'
                    : 'bg-[#0F131C] border-[#232B3D] hover:border-[#334155]'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-[#F1F5F9] truncate">{combo.name}</span>
                  {isSelected && <Check className="w-3.5 h-3.5 text-[#60A5FA] shrink-0" />}
                </div>
                <div className="text-[11px] text-[#94A3B8] mt-0.5 truncate">{combo.tagline}</div>
                <p className="text-[11px] text-[#64748B] mt-1.5 leading-relaxed line-clamp-2">
                  {combo.description}
                </p>
              </button>
            );
          })}
        </div>
      </div>

      {/* 2. Chủ đề, Công thức kể chuyện, Nhạc nền & SFX */}
      <div className="grid grid-cols-1 md:grid-cols-12 gap-4 pt-4 border-t border-[#232B3D]/80 text-xs">
        <div className="md:col-span-6 space-y-1.5">
          <label className="block text-[#94A3B8]">Gói chủ đề (Topic Pack · {topicPacks.length} chủ đề)</label>
          <select
            value={style.topicPack}
            onChange={(e) => updateStyle((curr) => ({ ...curr, topicPack: e.target.value }))}
            className="w-full h-10 px-3 bg-[#0F131C] border border-[#2B354B] rounded-md text-[#F1F5F9]"
          >
            {topicPacks.map((tp) => (
              <option key={tp.id} value={tp.id}>
                {tp.name}
              </option>
            ))}
          </select>
          {activeTopicManifest && (
            <p className="text-[11px] text-[#94A3B8] leading-relaxed">{activeTopicManifest.description}</p>
          )}
          {topicDisclaimer && (
            <p className="text-[11px] text-[#FBBF24]/90 leading-relaxed">
              Lưu ý nội dung: {topicDisclaimer}
            </p>
          )}
        </div>

        <div className="md:col-span-6 space-y-1.5">
          <label className="block text-[#94A3B8]">
            Công thức kể chuyện (Story Formula · {formulaPacks.length} khung)
          </label>
          <select
            value={style.storyFormula}
            onChange={(e) => updateStyle((curr) => ({ ...curr, storyFormula: e.target.value }))}
            className="w-full h-10 px-3 bg-[#0F131C] border border-[#2B354B] rounded-md text-[#F1F5F9]"
          >
            {formulaPacks.map((fm) => (
              <option key={fm.id} value={fm.id}>
                {fm.name}
              </option>
            ))}
          </select>
          {activeFormulaManifest && (
            <p className="text-[11px] text-[#94A3B8] leading-relaxed">{activeFormulaManifest.description}</p>
          )}
        </div>

        <div className="md:col-span-5 space-y-1.5">
          <label className="block text-[#94A3B8] inline-flex items-center gap-1.5">
            <Music className="w-3.5 h-3.5 text-[#60A5FA]" />
            Nhạc nền tất định
          </label>
          <select
            value={style.music.pack}
            onChange={(e) =>
              updateStyle((curr) => ({
                ...curr,
                music: { ...curr.music, pack: e.target.value },
              }))
            }
            className="w-full h-10 px-3 bg-[#0F131C] border border-[#2B354B] rounded-md text-[#F1F5F9]"
          >
            {musicPacks.map((m) => (
              <option key={m.id} value={m.id}>
                {m.name}
              </option>
            ))}
          </select>
        </div>

        <div className="md:col-span-4 space-y-1.5">
          <div className="flex items-center justify-between text-[#94A3B8]">
            <span>Âm lượng nhạc nền</span>
            <span className="font-mono tabular-nums text-[#F1F5F9]">
              {Math.round(style.music.volume * 100)}%
            </span>
          </div>
          <div className="h-10 px-3 bg-[#0F131C] border border-[#2B354B] rounded-md flex items-center gap-3">
            <input
              type="range"
              min={0}
              max={0.45}
              step={0.01}
              disabled={style.music.pack === 'music-none'}
              value={style.music.volume}
              onChange={(e) =>
                updateStyle((curr) => ({
                  ...curr,
                  music: { ...curr.music, volume: Number(e.target.value) },
                }))
              }
              className="flex-1 min-w-0 accent-[#3B82F6] disabled:opacity-40"
            />
            <input
              type="number"
              min={1}
              max={9999}
              title="Seed nhạc tất định"
              value={style.music.seed}
              onChange={(e) =>
                updateStyle((curr) => ({
                  ...curr,
                  music: { ...curr.music, seed: Math.max(1, Math.round(Number(e.target.value) || 1)) },
                }))
              }
              className="w-14 h-7 px-1.5 text-center font-mono tabular-nums bg-[#151A26] border border-[#2B354B] rounded text-[#CBD5E1]"
            />
          </div>
        </div>

        <div className="md:col-span-3 space-y-1.5">
          <span className="block text-[#94A3B8]">Hiệu ứng âm thanh & Màu</span>
          <label className="h-10 px-3 bg-[#0F131C] border border-[#2B354B] rounded-md flex items-center justify-between gap-2 cursor-pointer">
            <span className="text-[#CBD5E1] truncate">Bật SFX</span>
            <input
              type="checkbox"
              checked={style.sfx}
              onChange={(e) => updateStyle((curr) => ({ ...curr, sfx: e.target.checked }))}
              className="accent-[#3B82F6] w-4 h-4 shrink-0"
            />
          </label>
        </div>
      </div>

      {/* 3. Thư viện thẻ có ảnh preview render thật từ DeterministicFrameRenderer */}
      <div className="pt-4 border-t border-[#232B3D]/80 space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2.5">
          <div className="inline-flex items-center gap-1 p-1 bg-[#0F131C] border border-[#232B3D] rounded-md self-start">
            <button
              type="button"
              onClick={() => setGalleryTab('look')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded transition-colors whitespace-nowrap shrink-0 ${
                galleryTab === 'look'
                  ? 'bg-[#1E293B] text-[#F1F5F9]'
                  : 'text-[#94A3B8] hover:text-[#E2E8F0]'
              }`}
            >
              <Palette className="w-3.5 h-3.5" />
              Look ({registeredLooks.length})
            </button>
            <button
              type="button"
              onClick={() => setGalleryTab('caption')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded transition-colors whitespace-nowrap shrink-0 ${
                galleryTab === 'caption'
                  ? 'bg-[#1E293B] text-[#F1F5F9]'
                  : 'text-[#94A3B8] hover:text-[#E2E8F0]'
              }`}
            >
              <Subtitles className="w-3.5 h-3.5" />
              Phụ đề ({captionPacks.length})
            </button>
            <button
              type="button"
              onClick={() => setGalleryTab('camera')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded transition-colors whitespace-nowrap shrink-0 ${
                galleryTab === 'camera'
                  ? 'bg-[#1E293B] text-[#F1F5F9]'
                  : 'text-[#94A3B8] hover:text-[#E2E8F0]'
              }`}
            >
              <Video className="w-3.5 h-3.5" />
              Máy quay ({cameraPacks.length})
            </button>
          </div>

          <span className="text-[11px] text-[#64748B]">
            {loadingPreviews
              ? 'Đang dựng ảnh xem trước trực tiếp từ PixiJS...'
              : 'Ảnh xem trước được kết xuất trực tiếp bằng engine PixiJS v8'}
          </span>
        </div>

        {/* Tab Look: Look đang hoạt động + Lộ trình Look sắp mở */}
        {galleryTab === 'look' && (
          <div className="space-y-3">
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3">
              {registeredLooks.map((look) => {
                const id = look.manifest.id;
                const isPrimary = style.primaryLook === id;
                const isAllowed = style.allowedLooks.includes(id);
                const thumb = previews[`look:${id}`];

                return (
                  <div
                    key={id}
                    className={`rounded-md border overflow-hidden transition-colors flex flex-col ${
                      isPrimary
                        ? 'bg-[#1B2436] border-[#3B82F6]'
                        : isAllowed
                          ? 'bg-[#121826] border-[#334155]'
                          : 'bg-[#0F131C] border-[#232B3D]'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => handleSelectPrimaryLook(id)}
                      className="text-left flex-1 flex flex-col focus:outline-none"
                    >
                      <div className="relative aspect-[9/14] w-full bg-[#0B0E14] overflow-hidden border-b border-[#232B3D]">
                        {thumb ? (
                          <img
                            src={thumb}
                            alt={`Xem trước phong cách ${look.manifest.name}`}
                            referrerPolicy="no-referrer"
                            className="w-full h-full object-cover object-center"
                          />
                        ) : (
                          <div className="w-full h-full flex items-center justify-center text-[11px] text-[#64748B] px-2 text-center">
                            {loadingPreviews ? 'Đang kết xuất...' : look.manifest.name}
                          </div>
                        )}
                      </div>
                      <div className="p-2.5 space-y-1">
                        <div className="flex items-center justify-between gap-1.5">
                          <span className="text-xs font-semibold text-[#F1F5F9] truncate">
                            {look.manifest.name}
                          </span>
                          {isPrimary && <Check className="w-3.5 h-3.5 text-[#60A5FA] shrink-0" />}
                        </div>
                        <div className="text-[11px] text-[#94A3B8] font-mono truncate">
                          {id} · Tầng {look.tier}
                        </div>
                        <p className="text-[11px] text-[#64748B] leading-snug line-clamp-2">
                          {look.manifest.description}
                        </p>
                      </div>
                    </button>

                    <div className="px-2.5 py-2 border-t border-[#232B3D] flex items-center justify-between gap-2 text-[11px]">
                      <span className={isPrimary ? 'text-[#93C5FD] font-medium' : 'text-[#64748B]'}>
                        {isPrimary ? 'Look chính' : isAllowed ? 'Look phụ' : 'Chưa chọn'}
                      </span>
                      {!isPrimary && (
                        <button
                          type="button"
                          onClick={() => handleToggleAllowedLook(id)}
                          disabled={!isAllowed && style.allowedLooks.length >= style.maxLooks}
                          className="text-[#60A5FA] hover:text-[#93C5FD] disabled:opacity-40 whitespace-nowrap"
                        >
                          {isAllowed ? 'Bỏ phụ' : '+ Dùng phụ'}
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}

              {/* Các Look trong lộ trình GĐ 4 & GĐ 9 — hiển thị minh bạch, tự mở khóa khi đăng ký adapter */}
              {upcomingLooks.map((item) => (
                <div
                  key={item.id}
                  className="rounded-md border border-dashed border-[#232B3D] bg-[#0B0E14]/60 overflow-hidden flex flex-col opacity-75"
                >
                  <div className="aspect-[9/14] w-full bg-[#0F131C] border-b border-[#232B3D] flex flex-col items-center justify-center p-3 text-center gap-1.5">
                    <span
                      className="w-8 h-1 rounded-full"
                      style={{ backgroundColor: item.accentHex }}
                      aria-hidden="true"
                    />
                    <span className="text-xs font-medium text-[#CBD5E1]">{item.name}</span>
                    <span className="text-[11px] font-mono text-[#64748B]">
                      Mở ở {item.stageLabel}
                    </span>
                  </div>
                  <div className="p-2.5 space-y-1 flex-1">
                    <div className="text-[11px] text-[#94A3B8] font-mono truncate">
                      {item.id} · Tầng {item.tier}
                    </div>
                    <p className="text-[11px] text-[#64748B] leading-snug line-clamp-2">
                      {item.description}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Tab Phụ đề (6 gói, render thật trên engine) */}
        {galleryTab === 'caption' && (
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
            {captionPacks.map((pack) => {
              const isSelected = style.caption === pack.id;
              const thumb = previews[`caption:${pack.id}`];
              return (
                <button
                  key={pack.id}
                  type="button"
                  onClick={() => updateStyle((curr) => ({ ...curr, caption: pack.id }))}
                  className={`text-left rounded-md border overflow-hidden transition-colors flex flex-col ${
                    isSelected
                      ? 'bg-[#1B2436] border-[#3B82F6]'
                      : 'bg-[#0F131C] border-[#232B3D] hover:border-[#334155]'
                  }`}
                >
                  <div className="aspect-[9/14] w-full bg-[#0B0E14] overflow-hidden border-b border-[#232B3D]">
                    {thumb ? (
                      <img
                        src={thumb}
                        alt={`Xem trước kiểu phụ đề ${pack.name}`}
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-cover object-bottom"
                      />
                    ) : (
                      <div className="w-full h-full flex items-center justify-center text-[11px] text-[#64748B] px-2 text-center">
                        {loadingPreviews ? 'Đang kết xuất...' : pack.name}
                      </div>
                    )}
                  </div>
                  <div className="p-2.5 space-y-1">
                    <div className="flex items-center justify-between gap-1.5">
                      <span className="text-xs font-semibold text-[#F1F5F9] truncate">{pack.name}</span>
                      {isSelected && <Check className="w-3.5 h-3.5 text-[#60A5FA] shrink-0" />}
                    </div>
                    <div className="text-[11px] font-mono text-[#94A3B8] truncate">{pack.id}</div>
                    <p className="text-[11px] text-[#64748B] leading-snug line-clamp-2">{pack.description}</p>
                  </div>
                </button>
              );
            })}
          </div>
        )}

        {/* Tab Máy quay (4 gói, render thật trên engine với lưới vùng an toàn) */}
        {galleryTab === 'camera' && (
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            {cameraPacks.map((pack) => {
              const isSelected = style.camera === pack.id;
              const thumb = previews[`camera:${pack.id}`];
              return (
                <button
                  key={pack.id}
                  type="button"
                  onClick={() => updateStyle((curr) => ({ ...curr, camera: pack.id }))}
                  className={`text-left rounded-md border overflow-hidden transition-colors flex flex-col ${
                    isSelected
                      ? 'bg-[#1B2436] border-[#3B82F6]'
                      : 'bg-[#0F131C] border-[#232B3D] hover:border-[#334155]'
                  }`}
                >
                  <div className="aspect-[9/14] w-full bg-[#0B0E14] overflow-hidden border-b border-[#232B3D]">
                    {thumb ? (
                      <img
                        src={thumb}
                        alt={`Xem trước gói máy quay ${pack.name}`}
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-cover object-center"
                      />
                    ) : (
                      <div className="w-full h-full flex items-center justify-center text-[11px] text-[#64748B] px-2 text-center">
                        {loadingPreviews ? 'Đang kết xuất...' : pack.name}
                      </div>
                    )}
                  </div>
                  <div className="p-2.5 space-y-1">
                    <div className="flex items-center justify-between gap-1.5">
                      <span className="text-xs font-semibold text-[#F1F5F9] truncate">{pack.name}</span>
                      {isSelected && <Check className="w-3.5 h-3.5 text-[#60A5FA] shrink-0" />}
                    </div>
                    <div className="text-[11px] font-mono text-[#94A3B8] truncate">{pack.id}</div>
                    <p className="text-[11px] text-[#64748B] leading-snug line-clamp-2">{pack.description}</p>
                  </div>
                </button>
              );
            })}
          </div>
        )}
      </div>

      {/* 4. Cảnh báo xung đột / giới hạn / nhất quán ngay khi người dùng chọn */}
      {allIssues.length > 0 && (
        <div className="p-3.5 bg-[#291D0B] border border-[#854D0E] rounded-md space-y-1.5">
          <div className="flex items-center gap-2 text-xs font-semibold text-[#FDE68A]">
            <AlertTriangle className="w-4 h-4 text-[#F59E0B] shrink-0" />
            <span>Cảnh báo tương thích phong cách ({allIssues.length})</span>
          </div>
          <ul className="list-disc pl-5 space-y-1 text-xs text-[#FDE68A]/90">
            {allIssues.map((issue, idx) => (
              <li key={`${issue.code}-${idx}`}>
                <span className="font-medium">
                  {issue.severity === 'error' ? '[Lỗi chặn] ' : '[Lưu ý] '}
                </span>
                {issue.message}
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
