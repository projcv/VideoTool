import { AlertTriangle, Check, Sparkles } from 'lucide-react';
import { useMemo } from 'react';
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
import { Accordion, FormField, Select, Slider, Switch } from '../../ui';

export interface StyleStudioSectionProps {
  project: Project;
  onUpdateProject: (updater: (prev: Project) => Project) => void;
}

export function StyleStudioSection({ project, onUpdateProject }: StyleStudioSectionProps) {
  const looks = useMemo(() => defaultStyleRegistry.listLooks(), []);
  const topics = useMemo(() => defaultStyleRegistry.listByKind('topic'), []);
  const formulas = useMemo(() => defaultStyleRegistry.listByKind('storyFormula'), []);
  const cameras = useMemo(() => defaultStyleRegistry.listByKind('camera'), []);
  const captions = useMemo(() => defaultStyleRegistry.listByKind('caption'), []);
  const musics = useMemo(() => defaultStyleRegistry.listByKind('music'), []);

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
    } else if (style.allowedLooks.length >= style.maxLooks) {
      nextAllowed = [...style.allowedLooks.slice(0, style.maxLooks - 1), lookId];
    } else {
      nextAllowed = [...style.allowedLooks, lookId];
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
    <div className="@container space-y-4">
      {/* Tổ hợp nhanh dạng hàng nút tối giản */}
      <div className="flex flex-wrap items-center gap-1.5">
        <span className="text-[11px] font-semibold text-text-muted inline-flex items-center gap-1 mr-1">
          <Sparkles className="w-3.5 h-3.5 text-primary" strokeWidth={1.75} />
          Tổ hợp nhanh:
        </span>
        {STYLE_COMBO_PRESETS.map((combo) => {
          const selected = activeComboId === combo.id;
          return (
            <button
              key={combo.id}
              type="button"
              aria-pressed={selected}
              title={combo.tagline}
              onClick={() => commitStyle(applyStyleComboPreset(style, combo.id))}
              className={[
                'inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-[var(--radius-sm)] border text-xs font-medium transition-colors',
                selected
                  ? 'bg-primary-soft text-primary border-primary/50'
                  : 'bg-surface-subtle/60 text-text border-border hover:border-border-strong hover:bg-surface-subtle',
              ].join(' ')}
            >
              <span
                className="w-2 h-2 rounded-full shrink-0"
                style={{ backgroundColor: combo.accentHex }}
                aria-hidden="true"
              />
              <span className="truncate max-w-[200px]">{combo.name}</span>
              {selected && <Check className="w-3 h-3 shrink-0" strokeWidth={2.5} />}
            </button>
          );
        })}
      </div>

      {/* Các thiết lập chính gọn gàng như bảng cài đặt */}
      <div className="grid grid-cols-1 @md:grid-cols-2 @3xl:grid-cols-4 gap-3">
        <FormField label="Phong cách chính (Look)">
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
                label: l.manifest.name,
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

        <FormField label="Kiểu phụ đề">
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

      {/* Không gian 3D & Góc máy tự động trên cùng 1 hàng cài đặt gọn */}
      <div className="grid grid-cols-1 @md:grid-cols-2 gap-3 items-center pt-0.5">
        <FormField label="Không gian bối cảnh & Phối cảnh">
          {({ id }) => (
            <Select
              id={id}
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

        <div className="rounded-[var(--radius-md)] bg-surface-subtle/50 border border-border px-3 py-2">
          <Switch
            checked={Boolean(style.autoDirect)}
            onChange={(checked) => commitStyle({ ...style, autoDirect: checked })}
            label="Đạo diễn góc máy tự động"
            description="Tự đổi toàn cảnh / trung cảnh / cận cảnh theo cảm xúc."
          />
        </div>
      </div>

      {/* Cảnh báo xung đột phong cách (chỉ hiện khi có) */}
      {resolved.warnings.length > 0 && (
        <div className="p-2.5 rounded-[var(--radius-md)] bg-warning-soft border border-warning/30 space-y-1">
          <div className="flex items-center gap-1.5 text-xs font-semibold text-warning">
            <AlertTriangle className="w-3.5 h-3.5 shrink-0" strokeWidth={2} />
            <span>Có {resolved.warnings.length} lưu ý hài hòa phong cách</span>
          </div>
          <ul className="space-y-0.5 text-xs text-text-muted pl-5 list-disc">
            {resolved.warnings.map((w, i) => (
              <li key={`${w.code}-${i}`}>
                {w.shotId ? <strong className="text-text">{w.shotId}: </strong> : null}
                {w.message}
              </li>
            ))}
          </ul>
        </div>
      )}

      {/* Tùy chọn nâng cao thu gọn tối giản */}
      <Accordion
        title="Tùy chọn nâng cao"
        subtitle={`${style.allowedLooks.length}/${style.maxLooks} Look · Nhạc: ${musics.find((m) => m.id === style.music.pack)?.name ?? style.music.pack}`}
      >
        <div className="space-y-4">
          {/* Look phụ dạng nút bật/tắt gọn nhẹ (không khung ảnh trống) */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-medium text-text">
                Look phụ cho phép kết hợp (tối đa {style.maxLooks})
              </span>
              <span className="text-[11px] font-mono tabular-nums text-text-muted">
                {style.allowedLooks.length}/{style.maxLooks}
              </span>
            </div>
            <div className="grid grid-cols-1 @sm:grid-cols-2 @2xl:grid-cols-3 gap-1.5">
              {looks.map((look) => {
                const isPrimary = look.manifest.id === style.primaryLook;
                const active = style.allowedLooks.includes(look.manifest.id);
                return (
                  <button
                    key={look.manifest.id}
                    type="button"
                    disabled={isPrimary}
                    onClick={() => toggleAllowedLook(look.manifest.id)}
                    className={[
                      'flex items-center justify-between gap-2 px-2.5 py-2 rounded-[var(--radius-sm)] border text-left text-xs transition-colors',
                      isPrimary
                        ? 'bg-primary-soft/60 border-primary/40 text-primary font-semibold'
                        : active
                          ? 'bg-success-soft/50 border-success/40 text-text font-medium'
                          : 'bg-surface-subtle/50 border-border text-text-muted hover:border-border-strong hover:text-text',
                    ].join(' ')}
                  >
                    <span className="truncate">{look.manifest.name}</span>
                    <span className="text-[11px] font-medium shrink-0">
                      {isPrimary ? 'Chính' : active ? 'Bật' : 'Tắt'}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="grid grid-cols-1 @md:grid-cols-2 gap-3.5">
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

            <FormField label="Nhạc nền (tự giảm âm khi thoại)">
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

          <div className="grid grid-cols-1 @md:grid-cols-2 gap-3 pt-0.5">
            <Switch
              checked={style.sfx}
              onChange={(checked) => commitStyle({ ...style, sfx: checked })}
              label="Hiệu ứng âm thanh chuyển cảnh (SFX)"
              description="Tự chèn âm thanh nhẹ khi chuyển cảnh hoặc chốt ý."
            />
            <Switch
              checked={project.settings.showShotCodeHud}
              onChange={(checked) =>
                onUpdateProject((prev) => ({
                  ...prev,
                  settings: { ...prev.settings, showShotCodeHud: checked },
                }))
              }
              label="Hiện mã cảnh khi xem trước"
              description="Chỉ hiển thị mã SH001 lúc xem trước, không xuất ra video."
            />
          </div>
        </div>
      </Accordion>
    </div>
  );
}
