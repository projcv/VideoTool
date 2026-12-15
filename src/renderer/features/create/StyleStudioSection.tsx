import { AlertTriangle, Check, Sparkles } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { SCENE_QUALITY_LABELS } from '../../../shared/assets';
import type { Project, ProjectStyleConfig, SceneQuality } from '../../../shared/schemas';
import {
  applyStyleComboPreset,
  defaultStyleRegistry,
  normalizeProjectStyleConfig,
  resolveProjectStyles,
  STYLE_COMBO_PRESETS,
  syncSettingsWithStyle,
} from '../../../styles';
import {
  getCachedStylePreviews,
  renderStyleGalleryPreviews,
} from '../../services/stylePreviewRenderer';
import { Accordion, FormField, Select, Skeleton, Slider, StatusPill, Switch } from '../../ui';

export interface StyleStudioSectionProps {
  project: Project;
  onUpdateProject: (updater: (prev: Project) => Project) => void;
}

export function StyleStudioSection({ project, onUpdateProject }: StyleStudioSectionProps) {
  const [previews, setPreviews] = useState<Record<string, string>>(() => getCachedStylePreviews());
  const [loadingPreviews, setLoadingPreviews] = useState(false);

  const looks = useMemo(() => defaultStyleRegistry.listLooks(), []);
  const topics = useMemo(() => defaultStyleRegistry.listByKind('topic'), []);
  const formulas = useMemo(() => defaultStyleRegistry.listByKind('storyFormula'), []);
  const cameras = useMemo(() => defaultStyleRegistry.listByKind('camera'), []);
  const captions = useMemo(() => defaultStyleRegistry.listByKind('caption'), []);
  const musics = useMemo(() => defaultStyleRegistry.listByKind('music'), []);

  useEffect(() => {
    let active = true;
    const missing = looks.some((l) => !previews[`look:${l.manifest.id}`]);
    if (!missing) return;
    setLoadingPreviews(true);
    renderStyleGalleryPreviews()
      .then((res) => {
        if (active) setPreviews(res);
      })
      .catch(() => {})
      .finally(() => {
        if (active) setLoadingPreviews(false);
      });
    return () => {
      active = false;
    };
  }, [looks, previews]);

  const style = useMemo(() => normalizeProjectStyleConfig(project.style), [project.style]);
  const resolved = useMemo(() => resolveProjectStyles(project.script, style), [project.script, style]);

  const commitStyle = (nextStyle: ProjectStyleConfig) => {
    const normalized = normalizeProjectStyleConfig(nextStyle);
    onUpdateProject((prev) => ({
      ...prev,
      style: normalized,
      settings: syncSettingsWithStyle(prev.settings, normalized),
    }));
  };

  const toggleAllowedLook = (lookId: string) => {
    if (lookId === style.primaryLook) return;
    const has = style.allowedLooks.includes(lookId);
    let nextAllowed: string[];
    if (has) {
      nextAllowed = style.allowedLooks.filter((id) => id !== lookId);
    } else {
      if (style.allowedLooks.length >= style.maxLooks) {
        nextAllowed = [...style.allowedLooks.slice(0, style.maxLooks - 1), lookId];
      } else {
        nextAllowed = [...style.allowedLooks, lookId];
      }
    }
    commitStyle({ ...style, allowedLooks: nextAllowed });
  };

  const activeComboId = useMemo(() => {
    return STYLE_COMBO_PRESETS.find(
      (c) =>
        c.config.primaryLook === style.primaryLook &&
        c.config.caption === style.caption &&
        c.config.camera === style.camera,
    )?.id;
  }, [style]);

  return (
    <div className="@container space-y-5">
      {/* 4 Combo 1-chạm (lưới 1 -> 2 -> 4 cột không bao giờ bị hàng lẻ) */}
      <div className="space-y-2.5">
        <div className="flex items-center justify-between gap-2">
          <span className="text-xs font-semibold text-text flex items-center gap-1.5">
            <Sparkles className="w-3.5 h-3.5 text-primary" strokeWidth={1.75} />
            Tổ hợp phong cách 1-chạm (Combo)
          </span>
          <span className="text-[11px] text-text-muted">Ảnh xem trước được kết xuất trực tiếp theo phong cách đã chọn</span>
        </div>

        <div className="grid grid-cols-1 @md:grid-cols-2 @4xl:grid-cols-4 gap-3">
          {STYLE_COMBO_PRESETS.map((combo) => {
            const selected = activeComboId === combo.id;
            const thumb = previews[`look:${combo.config.primaryLook ?? 'classic'}`];
            return (
              <button
                key={combo.id}
                type="button"
                aria-pressed={selected}
                onClick={() => commitStyle(applyStyleComboPreset(style, combo.id))}
                className={[
                  'text-left rounded-[var(--radius-md)] border p-2.5 transition-colors flex gap-3 items-start',
                  selected
                    ? 'bg-primary-soft/70 border-primary ring-1 ring-primary/30'
                    : 'bg-surface-subtle/60 border-border hover:border-border-strong hover:bg-surface-subtle',
                ].join(' ')}
              >
                <div className="w-12 aspect-[9/16] rounded-[var(--radius-sm)] overflow-hidden bg-surface border border-border shrink-0 flex items-center justify-center">
                  {thumb ? (
                    <img src={thumb} alt={combo.name} className="w-full h-full object-cover" />
                  ) : loadingPreviews ? (
                    <Skeleton className="w-full h-full" />
                  ) : (
                    <span className="w-3 h-3 rounded-full" style={{ backgroundColor: combo.accentHex }} />
                  )}
                </div>
                <div className="min-w-0 flex-1 space-y-1">
                  <div className="flex items-start justify-between gap-1.5">
                    <span className="text-xs font-semibold text-text leading-snug">{combo.name}</span>
                    {selected && <Check className="w-3.5 h-3.5 text-primary shrink-0 mt-0.5" strokeWidth={2.5} />}
                  </div>
                  <p className="text-[11px] text-text-muted leading-snug line-clamp-2">{combo.tagline}</p>
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* 4 Lựa chọn cơ bản hiển thị rõ */}
      <div className="grid grid-cols-1 @md:grid-cols-2 @3xl:grid-cols-4 gap-3.5">
        <FormField label="Phong cách hình ảnh chính (Look)">
          {({ id }) => (
            <Select
              id={id}
              value={style.primaryLook}
              onChange={(e) => {
                const nextPrimary = e.target.value;
                const nextAllowed = Array.from(new Set([nextPrimary, ...style.allowedLooks])).slice(0, style.maxLooks);
                commitStyle({ ...style, primaryLook: nextPrimary, allowedLooks: nextAllowed });
              }}
              options={looks.map((l) => ({
                value: l.manifest.id,
                label: `${l.manifest.name} (Tầng ${l.tier})`,
              }))}
            />
          )}
        </FormField>

        <FormField label="Chủ đề nội dung">
          {({ id }) => (
            <Select
              id={id}
              value={style.topicPack}
              onChange={(e) => commitStyle({ ...style, topicPack: e.target.value })}
              options={topics.map((t) => ({ value: t.id, label: t.name }))}
            />
          )}
        </FormField>

        <FormField label="Công thức kể chuyện">
          {({ id }) => (
            <Select
              id={id}
              value={style.storyFormula}
              onChange={(e) => commitStyle({ ...style, storyFormula: e.target.value })}
              options={formulas.map((f) => ({ value: f.id, label: f.name }))}
            />
          )}
        </FormField>

        <FormField label="Kiểu phụ đề 9:16">
          {({ id }) => (
            <Select
              id={id}
              value={style.caption}
              onChange={(e) => commitStyle({ ...style, caption: e.target.value })}
              options={captions.map((c) => ({ value: c.id, label: c.name }))}
            />
          )}
        </FormField>
      </div>

      {/* Bối cảnh đa lớp, Tỷ lệ thực & Đạo diễn góc máy tự động (v3.3) */}
      <div className="p-3.5 rounded-[var(--radius-md)] bg-surface-subtle/60 border border-border grid grid-cols-1 @md:grid-cols-2 gap-3.5 items-center">
        <FormField
          label="Không gian bối cảnh & Phối cảnh 3D"
          hint="Bật chế độ Nâng cao (2.5D & 3D) để dựng không gian đa lớp chiều sâu, vật thể tiền cảnh, ánh sáng phản chiếu và góc máy phối cảnh."
        >
          {({ id, describedBy }) => (
            <Select
              id={id}
              aria-describedby={describedBy}
              value={style.sceneQuality ?? 'standard'}
              onChange={(e) => {
                const nextQuality = e.target.value as SceneQuality;
                commitStyle({ ...style, sceneQuality: nextQuality });
              }}
              options={Object.entries(SCENE_QUALITY_LABELS).map(([value, label]) => ({
                value,
                label,
              }))}
            />
          )}
        </FormField>

        <Switch
          checked={Boolean(style.autoDirect)}
          onChange={(checked) => commitStyle({ ...style, autoDirect: checked })}
          label="Đạo diễn góc máy tự động (autoDirect)"
          description="Tự chọn toàn cảnh / trung cảnh / cận cảnh theo cảm xúc, chống lặp quá 3 cảnh; luôn tôn trọng chỉnh tay."
        />
      </div>

      {/* Cảnh báo xung đột phong cách (nếu có) */}
      {resolved.warnings.length > 0 && (
        <div className="p-3 rounded-[var(--radius-md)] bg-warning-soft border border-warning/30 space-y-1.5">
          <div className="flex items-center gap-1.5 text-xs font-semibold text-warning">
            <AlertTriangle className="w-4 h-4 shrink-0" strokeWidth={2} />
            <span>Có {resolved.warnings.length} cảnh báo hài hòa phong cách</span>
          </div>
          <ul className="space-y-1 text-xs text-text-muted pl-5 list-disc">
            {resolved.warnings.map((w, i) => (
              <li key={`${w.code}-${i}`}>
                {w.shotId ? <strong className="text-text">{w.shotId}: </strong> : null}
                {w.message}
              </li>
            ))}
          </ul>
        </div>
      )}

      {/* Tùy chọn nâng cao (Progressive Disclosure) */}
      <Accordion
        title="Tùy chọn nâng cao (Look phụ, Camera, Nhạc nền, SFX & HUD)"
        subtitle={`Đang cho phép ${style.allowedLooks.length}/${style.maxLooks} Look · Nhạc: ${musics.find((m) => m.id === style.music.pack)?.name ?? style.music.pack}`}
      >
        <div className="space-y-5">
          {/* Chọn Look phụ cho phép kết hợp */}
          <div className="space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-semibold text-text">
                Look phụ cho phép kết hợp trong video (tối đa {style.maxLooks} Look)
              </span>
              <span className="text-[11px] font-mono tabular-nums text-text-muted">
                Đã chọn: {style.allowedLooks.length}/{style.maxLooks}
              </span>
            </div>
            <div className="grid grid-cols-2 @md:grid-cols-3 @3xl:grid-cols-6 gap-2">
              {looks.map((look) => {
                const isPrimary = look.manifest.id === style.primaryLook;
                const active = style.allowedLooks.includes(look.manifest.id);
                const thumb = previews[`look:${look.manifest.id}`];
                return (
                  <button
                    key={look.manifest.id}
                    type="button"
                    disabled={isPrimary}
                    onClick={() => toggleAllowedLook(look.manifest.id)}
                    className={[
                      'p-2 rounded-[var(--radius-md)] border text-left transition-colors space-y-1.5',
                      active
                        ? 'bg-primary-soft/60 border-primary/50'
                        : 'bg-surface-subtle/50 border-border hover:border-border-strong',
                    ].join(' ')}
                  >
                    <div className="w-full aspect-[9/16] max-h-24 rounded-[var(--radius-sm)] overflow-hidden bg-surface border border-border">
                      {thumb ? (
                        <img src={thumb} alt={look.manifest.name} className="w-full h-full object-cover" />
                      ) : (
                        <Skeleton className="w-full h-full" />
                      )}
                    </div>
                    <div className="text-[11px] font-semibold text-text truncate">{look.manifest.name}</div>
                    <StatusPill tone={isPrimary ? 'primary' : active ? 'success' : 'neutral'}>
                      {isPrimary ? 'Chính' : active ? 'Cho phép' : 'Tắt'}
                    </StatusPill>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="grid grid-cols-1 @md:grid-cols-2 gap-4">
            <FormField label="Gói chuyển động Camera">
              {({ id }) => (
                <Select
                  id={id}
                  value={style.camera}
                  onChange={(e) => commitStyle({ ...style, camera: e.target.value })}
                  options={cameras.map((c) => ({ value: c.id, label: c.name }))}
                />
              )}
            </FormField>

            <FormField label="Nhạc nền tổng hợp 48kHz (tự giảm âm khi thoại)">
              {({ id }) => (
                <Select
                  id={id}
                  value={style.music.pack}
                  onChange={(e) =>
                    commitStyle({ ...style, music: { ...style.music, pack: e.target.value } })
                  }
                  options={musics.map((m) => ({ value: m.id, label: m.name }))}
                />
              )}
            </FormField>

            <Slider
              label="Âm lượng nhạc nền"
              min={0}
              max={0.45}
              step={0.01}
              value={style.music.volume}
              valueLabel={`${Math.round(style.music.volume * 100)}%`}
              onChange={(v) => commitStyle({ ...style, music: { ...style.music, volume: v } })}
            />

            <FormField label="Hài hòa bảng màu giữa các Look">
              {({ id }) => (
                <Select
                  id={id}
                  value={style.paletteHarmony}
                  onChange={(e) =>
                    commitStyle({
                      ...style,
                      paletteHarmony: e.target.value as ProjectStyleConfig['paletteHarmony'],
                    })
                  }
                  options={[
                    { value: 'inherit-primary', label: 'Đồng bộ theo Look chính (Khuyên dùng)' },
                    { value: 'per-look', label: 'Mỗi Look giữ bảng màu độc lập' },
                  ]}
                />
              )}
            </FormField>
          </div>

          <div className="grid grid-cols-1 @md:grid-cols-2 gap-4 pt-1">
            <Switch
              checked={style.sfx}
              onChange={(checked) => commitStyle({ ...style, sfx: checked })}
              label="Bật hiệu ứng âm thanh (7 SFX)"
              description="Tự chèn âm lật giấy, chuông chốt ý và gió quét khi chuyển cảnh."
            />
            <Switch
              checked={project.settings.showShotCodeHud}
              onChange={(checked) =>
                onUpdateProject((prev) => ({
                  ...prev,
                  settings: { ...prev.settings, showShotCodeHud: checked },
                }))
              }
              label="Hiện mã cảnh SH001 khi xem trước (Preview HUD)"
              description="Chỉ hiển thị lúc xem trước để duyệt cảnh; video xuất bản mặc định tắt mã debug."
            />
          </div>
        </div>
      </Accordion>
    </div>
  );
}
