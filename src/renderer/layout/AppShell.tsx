import {
  AlertCircle,
  BookOpen,
  Check,
  Clapperboard,
  Download,
  FileText,
  Keyboard,
  KeyRound,
  Layers,
  Moon,
  Play,
  RefreshCw,
  RotateCcw,
  Settings,
  Sun,
} from 'lucide-react';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import type { ProductionPack } from '../../packs';
import type { AspectRatio } from '../../shared/schemas';
import { VI } from '../i18n/vi';
import type { StepStatusSummary, TabId } from '../lib/stepStatus';
import type { ThemeMode } from '../lib/theme';
import type { SystemCapabilities } from '../services/apiClient';
import type { LocalTtsHealth } from '../services/ttsClient';
import { Button, IconButton } from '../ui';

export interface AppShellProps {
  activePack: ProductionPack;
  aspectRatio: AspectRatio;
  activeTab: TabId;
  onSelectTab: (tab: TabId) => void;
  stepStatuses: Record<TabId, StepStatusSummary>;
  themeMode: ThemeMode;
  resolvedDark: boolean;
  onChangeTheme: (mode: ThemeMode) => void;
  onToggleTheme: () => void;
  onRequestNewSession: () => void;
  onOpenSkillModal: () => void;
  onOpenShortcuts: () => void;
  onOpenLicense?: () => void;
  licenseBadge?: { label: string; tone: 'success' | 'warning' | 'danger' | 'neutral' } | null;
  capabilities: SystemCapabilities | null;
  localTtsHealth: LocalTtsHealth | null;
  refreshingSystem: boolean;
  onRefreshSystem: () => void;
  children: ReactNode;
}

const STEP_ORDER: ReadonlyArray<{ id: TabId; num: number; icon: typeof FileText }> = [
  { id: 'script', num: 1, icon: FileText },
  { id: 'characters', num: 2, icon: Layers },
  { id: 'preview', num: 3, icon: Play },
  { id: 'export', num: 4, icon: Download },
];

function StepIndicator({ status, active }: { status: StepStatusSummary; active: boolean }) {
  if (status.hasBlockingErrors) {
    return (
      <span
        className="w-2 h-2 rounded-full bg-danger shrink-0"
        title={status.reason}
        aria-label="Có lỗi chặn cần sửa"
      />
    );
  }
  if (status.state === 'done') {
    return (
      <span
        className={[
          'w-4 h-4 rounded-full inline-flex items-center justify-center shrink-0',
          active ? 'bg-primary/20 text-primary' : 'bg-success-soft text-success',
        ].join(' ')}
        title={status.reason}
        aria-label="Sẵn sàng"
      >
        <Check className="w-2.5 h-2.5" strokeWidth={2.5} />
      </span>
    );
  }
  return null;
}

export function AppShell({
  activePack,
  aspectRatio,
  activeTab,
  onSelectTab,
  stepStatuses,
  themeMode,
  resolvedDark,
  onChangeTheme,
  onToggleTheme,
  onRequestNewSession,
  onOpenSkillModal,
  onOpenShortcuts,
  onOpenLicense,
  licenseBadge,
  capabilities,
  localTtsHealth,
  refreshingSystem,
  onRefreshSystem,
  children,
}: AppShellProps) {
  const [settingsOpen, setSettingsOpen] = useState(false);
  const settingsRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!settingsOpen) return;
    const onDown = (e: MouseEvent) => {
      if (settingsRef.current && !settingsRef.current.contains(e.target as Node)) {
        setSettingsOpen(false);
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setSettingsOpen(false);
    };
    document.addEventListener('mousedown', onDown);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [settingsOpen]);

  const ffmpegReady = Boolean(capabilities?.ffmpegAvailable);
  const ttsReady = Boolean(localTtsHealth?.reachable);

  return (
    <div className="h-dvh w-full flex flex-col bg-canvas text-text overflow-hidden">
      {/* Compact Single-Bar Studio Header */}
      <header className="h-14 shrink-0 border-b border-border bg-surface/95 backdrop-blur-md z-30">
        <div className="h-full px-3 sm:px-4 flex items-center justify-between gap-2 sm:gap-3">
          {/* Left: Brand + Active Pack Pill Badge */}
          <div className="flex items-center gap-2.5 min-w-0">
            <button
              type="button"
              onClick={onRequestNewSession}
              className="flex items-center gap-2 shrink-0 group focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary rounded-[var(--radius-sm)]"
              title="Quay về màn chọn gói phong cách"
            >
              <span className="w-8 h-8 rounded-[var(--radius-md)] bg-primary text-primary-fg inline-flex items-center justify-center shadow-[var(--shadow-sm)] group-hover:bg-primary-hover transition-colors">
                <Clapperboard className="w-4 h-4" strokeWidth={2} />
              </span>
              <span className="hidden sm:inline text-sm font-bold tracking-tight text-text">
                {VI.app.brand}
              </span>
            </button>

            <span className="text-border-strong select-none hidden sm:inline" aria-hidden="true">
              /
            </span>

            {/* Active Pack Pill Badge */}
            <div
              className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-primary-soft border border-primary/25 text-xs font-semibold text-text min-w-0 max-w-[260px] sm:max-w-none"
              title={`Gói đang dùng: ${activePack.meta.name} (${aspectRatio})`}
            >
              <span className="w-1.5 h-1.5 rounded-full bg-primary shrink-0" aria-hidden="true" />
              <span className="truncate">{activePack.meta.shortName}</span>
              <span className="text-text-subtle font-normal" aria-hidden="true">
                ·
              </span>
              <span className="font-mono tabular-nums text-[11px] text-primary shrink-0">
                {aspectRatio}
              </span>
            </div>
          </div>

          {/* Right: Session Reset, Skill & Sample, Theme Toggle, Settings */}
          <div className="flex items-center gap-1.5 shrink-0">
            <Button
              variant="secondary"
              size="sm"
              className="whitespace-nowrap"
              leftIcon={<RotateCcw className="w-3.5 h-3.5" />}
              onClick={onRequestNewSession}
            >
              <span className="hidden md:inline">{VI.app.actions.newSession}</span>
              <span className="md:hidden">Phiên mới</span>
            </Button>

            <Button
              variant="ghost"
              size="sm"
              className="whitespace-nowrap"
              leftIcon={<BookOpen className="w-3.5 h-3.5" />}
              onClick={onOpenSkillModal}
            >
              <span className="hidden sm:inline">{VI.app.actions.skillAndSample}</span>
            </Button>

            <IconButton
              label={resolvedDark ? 'Chuyển sang giao diện Sáng' : 'Chuyển sang giao diện Tối'}
              icon={resolvedDark ? <Sun className="w-4 h-4" strokeWidth={1.75} /> : <Moon className="w-4 h-4" strokeWidth={1.75} />}
              onClick={onToggleTheme}
            />

            {/* Settings Popover */}
            <div className="relative" ref={settingsRef}>
              <IconButton
                label="Cài đặt & trạng thái hệ thống"
                aria-expanded={settingsOpen}
                aria-haspopup="menu"
                icon={<Settings className="w-4 h-4" strokeWidth={1.75} />}
                onClick={() => setSettingsOpen((v) => !v)}
              />
              {settingsOpen && (
                <div
                  role="menu"
                  className="absolute right-0 mt-2 w-80 max-w-[calc(100vw-1.5rem)] rounded-[var(--radius-lg)] bg-surface-raised border border-border-strong shadow-[var(--shadow-lg)] p-2.5 space-y-2 z-50"
                >
                  {/* System readiness (TTS & FFmpeg) */}
                  <div className="p-2.5 rounded-[var(--radius-md)] bg-surface-subtle border border-border space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[11px] font-semibold uppercase tracking-wider text-text-subtle">
                        {VI.systemBar.title}
                      </span>
                      <Button
                        variant="ghost"
                        size="sm"
                        loading={refreshingSystem}
                        leftIcon={<RefreshCw className="w-3 h-3" />}
                        onClick={onRefreshSystem}
                      >
                        {VI.app.actions.refresh}
                      </Button>
                    </div>

                    <div className="space-y-1.5 text-xs">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-text-muted">{VI.systemBar.ffmpeg.label}</span>
                        <span className={ffmpegReady ? 'text-success font-medium' : 'text-warning font-medium'}>
                          {ffmpegReady ? 'Sẵn sàng' : 'WebM dự phòng'}
                        </span>
                      </div>
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-text-muted">{VI.systemBar.tts.label}</span>
                        <span className={ttsReady ? 'text-success font-medium' : 'text-warning font-medium'}>
                          {ttsReady ? 'Đã kết nối' : 'Chưa chạy'}
                        </span>
                      </div>
                    </div>

                    {!ttsReady && (
                      <p className="text-[11px] text-text-muted leading-relaxed pt-1 border-t border-border">
                        {VI.systemBar.tts.fix}
                      </p>
                    )}
                  </div>

                  {/* Theme picker */}
                  <div className="px-2 py-1">
                    <div className="text-[11px] font-semibold uppercase tracking-wider text-text-subtle mb-1.5">
                      {VI.app.theme.label}
                    </div>
                    <div className="grid grid-cols-3 gap-1">
                      {(['dark', 'light', 'system'] as const).map((m) => {
                        const active = themeMode === m;
                        return (
                          <button
                            key={m}
                            type="button"
                            onClick={() => onChangeTheme(m)}
                            className={[
                              'min-h-[32px] px-2 rounded-[var(--radius-sm)] text-xs font-medium transition-colors',
                              active
                                ? 'bg-primary text-primary-fg'
                                : 'bg-surface-subtle text-text-muted hover:text-text',
                            ].join(' ')}
                          >
                            {VI.app.theme[m]}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <div className="border-t border-border pt-1.5 space-y-0.5">
                    {onOpenLicense && (
                      <button
                        type="button"
                        onClick={() => {
                          setSettingsOpen(false);
                          onOpenLicense();
                        }}
                        className="w-full flex items-center justify-between gap-2 px-2.5 py-2 rounded-[var(--radius-sm)] text-xs text-text hover:bg-surface-subtle transition-colors"
                      >
                        <span className="inline-flex items-center gap-2">
                          <KeyRound className="w-3.5 h-3.5 text-text-muted" />
                          <span>Bản quyền phần mềm</span>
                        </span>
                        {licenseBadge && (
                          <span className="text-[11px] font-medium text-text-muted">{licenseBadge.label}</span>
                        )}
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => {
                        setSettingsOpen(false);
                        onOpenShortcuts();
                      }}
                      className="w-full flex items-center gap-2 px-2.5 py-2 rounded-[var(--radius-sm)] text-xs text-text hover:bg-surface-subtle transition-colors"
                    >
                      <Keyboard className="w-3.5 h-3.5 text-text-muted" />
                      <span>{VI.app.actions.shortcuts}</span>
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      </header>

      {/* Tablet top horizontal step bar (768px..1023px) */}
      <nav
        aria-label={VI.nav.journeyTitle}
        className="hidden md:flex lg:hidden shrink-0 items-center justify-between gap-1 px-4 py-2 border-b border-border bg-surface"
      >
        {STEP_ORDER.map(({ id, icon: Icon }) => {
          const active = activeTab === id;
          const status = stepStatuses[id];
          return (
            <button
              key={id}
              type="button"
              aria-current={active ? 'step' : undefined}
              onClick={() => onSelectTab(id)}
              className={[
                'flex-1 flex items-center justify-center gap-2 min-h-[38px] px-3 rounded-[var(--radius-md)] text-xs font-medium transition-colors whitespace-nowrap',
                active
                  ? 'bg-primary-soft text-primary border border-primary/30 font-semibold'
                  : 'text-text-muted hover:text-text hover:bg-surface-subtle',
              ].join(' ')}
            >
              <Icon className="w-3.5 h-3.5 shrink-0" strokeWidth={1.85} />
              <span>{VI.nav.steps[id].label}</span>
              <StepIndicator status={status} active={active} />
            </button>
          );
        })}
      </nav>

      {/* Main Content Area: Clean 4-Step Sidebar (>=1024px) + Viewport Stage */}
      <div className="flex-1 flex min-h-0 overflow-hidden">
        <aside
          aria-label={VI.nav.journeyTitle}
          className="hidden lg:flex flex-col w-56 shrink-0 border-r border-border bg-surface/80 p-3 justify-between"
        >
          <div className="space-y-1">
            <div className="px-2.5 pt-1 pb-2 text-[11px] font-semibold uppercase tracking-wider text-text-subtle">
              {VI.nav.journeyTitle}
            </div>
            {STEP_ORDER.map(({ id, icon: Icon }) => {
              const active = activeTab === id;
              const status = stepStatuses[id];
              return (
                <button
                  key={id}
                  type="button"
                  aria-current={active ? 'step' : undefined}
                  onClick={() => onSelectTab(id)}
                  className={[
                    'w-full flex items-center justify-between gap-2.5 min-h-[42px] px-3 rounded-[var(--radius-md)] text-left transition-colors',
                    active
                      ? 'bg-primary-soft text-primary font-semibold border border-primary/25'
                      : 'text-text-muted hover:text-text hover:bg-surface-subtle border border-transparent',
                  ].join(' ')}
                >
                  <span className="flex items-center gap-2.5 min-w-0">
                    <Icon className="w-4 h-4 shrink-0" strokeWidth={active ? 2.1 : 1.75} />
                    <span className="text-sm truncate">{VI.nav.steps[id].label}</span>
                  </span>
                  <StepIndicator status={status} active={active} />
                </button>
              );
            })}
          </div>

          {/* Minimal Pack Spec Footer (No noisy orphan warning text) */}
          <div className="p-2.5 rounded-[var(--radius-md)] bg-surface-subtle/60 border border-border text-[11px] text-text-muted space-y-1">
            <div className="font-semibold text-text truncate">{activePack.meta.shortName}</div>
            <div className="font-mono tabular-nums text-text-subtle">
              {activePack.meta.resolution.width}×{activePack.meta.resolution.height} · {activePack.meta.fps}fps ·{' '}
              {activePack.audio.targetLufs} LUFS
            </div>
            {!ttsReady && (
              <button
                type="button"
                onClick={onRefreshSystem}
                className="mt-1 inline-flex items-center gap-1 text-[11px] text-warning hover:underline"
              >
                <AlertCircle className="w-3 h-3 shrink-0" />
                <span>Giọng đọc cục bộ chưa bật</span>
              </button>
            )}
          </div>
        </aside>

        {/* Workspace Viewport */}
        <main
          className={[
            'flex-1 min-w-0 min-h-0 flex flex-col',
            activeTab === 'script' || activeTab === 'characters' || activeTab === 'preview'
              ? 'overflow-hidden'
              : 'overflow-y-auto overscroll-contain',
          ].join(' ')}
        >
          <div
            className={[
              'w-full flex-1 flex flex-col min-h-0',
              activeTab === 'script' || activeTab === 'characters' || activeTab === 'preview'
                ? 'h-full overflow-hidden p-3 sm:p-4 lg:p-5'
                : 'max-w-[1440px] mx-auto p-4 sm:p-5 lg:p-6 pb-20 md:pb-8',
            ].join(' ')}
          >
            {children}
          </div>
        </main>
      </div>

      {/* Mobile Bottom Tab Bar (<768px) */}
      <nav
        aria-label={VI.nav.journeyTitle}
        className="md:hidden shrink-0 border-t border-border bg-surface/95 backdrop-blur-md px-1.5 pt-1.5 pb-safe z-30 grid grid-cols-4 gap-1"
      >
        {STEP_ORDER.map(({ id, icon: Icon }) => {
          const active = activeTab === id;
          const status = stepStatuses[id];
          return (
            <button
              key={id}
              type="button"
              aria-current={active ? 'step' : undefined}
              onClick={() => onSelectTab(id)}
              className={[
                'relative flex flex-col items-center justify-center gap-0.5 min-h-[46px] rounded-[var(--radius-sm)] text-[11px] font-medium transition-colors',
                active ? 'text-primary bg-primary-soft/70' : 'text-text-muted',
              ].join(' ')}
            >
              <Icon className="w-4 h-4" strokeWidth={active ? 2.2 : 1.75} />
              <span className="truncate max-w-full px-1">{VI.nav.steps[id].shortLabel}</span>
              {status.hasBlockingErrors && (
                <span className="absolute top-1.5 right-3 w-1.5 h-1.5 rounded-full bg-danger" aria-hidden="true" />
              )}
            </button>
          );
        })}
      </nav>
    </div>
  );
}
