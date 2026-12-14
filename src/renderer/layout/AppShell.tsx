import {
  AlertCircle,
  BookOpen,
  Check,
  Clapperboard,
  Compass,
  FileText,
  Film,
  Keyboard,
  Layers,
  Loader2,
  Monitor,
  Moon,
  Pencil,
  Play,
  PlaySquare,
  Settings,
  ShieldCheck,
  Sparkles,
  Sun,
  X,
} from 'lucide-react';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { VI } from '../i18n/vi';
import type { StepBadgeState, StepStatusSummary, TabId } from '../lib/stepStatus';
import type { ThemeMode } from '../lib/theme';
import type { SystemCapabilities } from '../services/apiClient';
import type { LocalTtsHealth } from '../services/ttsClient';
import { Button, IconButton, StatusPill, ToastContainer, Tooltip, type ToastItem } from '../ui';
import { SystemStatusBar } from './SystemStatusBar';

export type SaveIndicatorState = 'saved' | 'saving' | 'unsaved' | 'error';

export interface AppShellProps {
  projectName: string;
  onRenameProject: (nextName: string) => void;
  saveState: SaveIndicatorState;
  onManualSave: () => void;
  activeTab: TabId;
  onSelectTab: (tab: TabId) => void;
  stepStatuses: Record<TabId, StepStatusSummary>;
  capabilities: SystemCapabilities | null;
  localTtsHealth: LocalTtsHealth | null;
  voiceCount: number;
  checkingTts: boolean;
  onRefreshSystem: () => void;
  onOpenGuide: () => void;
  onOpenShortcuts: () => void;
  onOpenOnboarding: () => void;
  onOpenLicense?: () => void;
  onOpenUiKit?: () => void;
  pipelineRunning: boolean;
  pipelineProgressLabel?: string;
  onRunPipeline: () => void;
  onCancelPipeline: () => void;
  themeMode: ThemeMode;
  onChangeTheme: (mode: ThemeMode) => void;
  toasts: readonly ToastItem[];
  onDismissToast: (id: string) => void;
  fullBleedMain?: boolean;
  lockedWorkspace?: boolean;
  children: ReactNode;
}

const STEP_ORDER: ReadonlyArray<{ id: TabId; num: number; icon: typeof Sparkles }> = [
  { id: 'studio', num: 1, icon: Sparkles },
  { id: 'script', num: 2, icon: FileText },
  { id: 'characters', num: 3, icon: Layers },
  { id: 'preview', num: 4, icon: PlaySquare },
  { id: 'export', num: 5, icon: Clapperboard },
];

function badgeTone(state: StepBadgeState): 'success' | 'warning' | 'neutral' {
  if (state === 'done') return 'success';
  if (state === 'attention') return 'warning';
  return 'neutral';
}

function dotBg(state: StepBadgeState): string {
  if (state === 'done') return 'bg-success';
  if (state === 'attention') return 'bg-warning';
  return 'bg-border-strong';
}

export function AppShell({
  projectName,
  onRenameProject,
  saveState,
  onManualSave,
  activeTab,
  onSelectTab,
  stepStatuses,
  capabilities,
  localTtsHealth,
  voiceCount,
  checkingTts,
  onRefreshSystem,
  onOpenGuide,
  onOpenShortcuts,
  onOpenOnboarding,
  onOpenLicense,
  onOpenUiKit,
  pipelineRunning,
  pipelineProgressLabel,
  onRunPipeline,
  onCancelPipeline,
  themeMode,
  onChangeTheme,
  toasts,
  onDismissToast,
  fullBleedMain = false,
  lockedWorkspace = false,
  children,
}: AppShellProps) {
  const [editingName, setEditingName] = useState(false);
  const [draftName, setDraftName] = useState(projectName);
  const [menuOpen, setMenuOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement | null>(null);
  const nameInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    setDraftName(projectName);
  }, [projectName]);

  useEffect(() => {
    if (editingName) {
      nameInputRef.current?.focus({ preventScroll: true });
      nameInputRef.current?.select();
    }
  }, [editingName]);

  useEffect(() => {
    if (!menuOpen) return;
    const onDown = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setMenuOpen(false);
      }
    };
    const onEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMenuOpen(false);
    };
    document.addEventListener('mousedown', onDown);
    document.addEventListener('keydown', onEsc);
    return () => {
      document.removeEventListener('mousedown', onDown);
      document.removeEventListener('keydown', onEsc);
    };
  }, [menuOpen]);

  const commitName = () => {
    const clean = draftName.trim();
    setEditingName(false);
    if (clean && clean !== projectName) {
      onRenameProject(clean);
    } else {
      setDraftName(projectName);
    }
  };

  return (
    <div className="h-full max-h-dvh flex flex-col overflow-hidden bg-canvas text-text">
      {/* Top Header */}
      <header className="relative z-30 h-[54px] bg-surface border-b border-border px-3 sm:px-4 flex items-center justify-between gap-2 shrink-0">
        <div className="flex items-center gap-2.5 min-w-0 flex-1">
          <div className="flex items-center gap-2 shrink-0">
            <span className="w-8 h-8 rounded-[var(--radius-md)] bg-primary text-primary-fg inline-flex items-center justify-center shadow-[var(--shadow-sm)]">
              <Film className="w-4 h-4" strokeWidth={2} />
            </span>
            <span className="hidden xl:inline text-sm font-bold tracking-tight text-text">{VI.app.brand}</span>
          </div>

          <span className="text-border-strong hidden sm:inline" aria-hidden="true">
            /
          </span>

          {/* Inline project rename */}
          <div className="min-w-0 max-w-[180px] sm:max-w-[260px]">
            {editingName ? (
              <input
                ref={nameInputRef}
                value={draftName}
                onChange={(e) => setDraftName(e.target.value)}
                onBlur={commitName}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') commitName();
                  if (e.key === 'Escape') {
                    setDraftName(projectName);
                    setEditingName(false);
                  }
                }}
                aria-label="Tên dự án"
                className="w-full h-8 px-2 text-sm font-semibold bg-surface-subtle border border-primary rounded-[var(--radius-sm)] text-text"
              />
            ) : (
              <button
                type="button"
                onClick={() => setEditingName(true)}
                title={VI.app.renameHint}
                className="group inline-flex items-center gap-1.5 max-w-full px-1.5 py-1 rounded-[var(--radius-sm)] hover:bg-surface-subtle transition-colors"
              >
                <span className="text-sm font-semibold text-text truncate">{projectName}</span>
                <Pencil className="w-3.5 h-3.5 text-text-subtle opacity-60 group-hover:opacity-100 shrink-0" strokeWidth={1.75} />
              </button>
            )}
          </div>

          {/* Save indicator */}
          <button
            type="button"
            onClick={saveState === 'error' || saveState === 'unsaved' ? onManualSave : undefined}
            disabled={saveState === 'saved' || saveState === 'saving'}
            title={saveState === 'error' ? 'Bấm để thử lưu lại' : undefined}
            className="hidden sm:inline-flex items-center gap-1.5 text-xs text-text-muted px-2 py-1 rounded-[var(--radius-sm)] hover:bg-surface-subtle disabled:hover:bg-transparent shrink-0"
          >
            {saveState === 'saving' && <Loader2 className="w-3.5 h-3.5 animate-spin text-primary" />}
            {saveState === 'saved' && <Check className="w-3.5 h-3.5 text-success" strokeWidth={2} />}
            {saveState === 'unsaved' && <span className="w-2 h-2 rounded-full bg-warning" />}
            {saveState === 'error' && <AlertCircle className="w-3.5 h-3.5 text-danger" />}
            <span className={saveState === 'error' ? 'text-danger font-medium' : ''}>
              {VI.app.saveStates[saveState]}
            </span>
          </button>
        </div>

        {/* Right Global Actions */}
        <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
          <Button
            variant="ghost"
            size="sm"
            leftIcon={<BookOpen className="w-4 h-4" strokeWidth={1.75} />}
            onClick={onOpenGuide}
            className="hidden md:inline-flex"
          >
            {VI.app.actions.guideJson}
          </Button>
          <IconButton
            label={VI.app.actions.guideJson}
            variant="ghost"
            size="sm"
            icon={<BookOpen className="w-4 h-4" strokeWidth={1.75} />}
            onClick={onOpenGuide}
            className="md:hidden"
          />

          {pipelineRunning ? (
            <Button
              variant="danger"
              size="sm"
              leftIcon={<X className="w-4 h-4" strokeWidth={2} />}
              onClick={onCancelPipeline}
            >
              <span className="hidden sm:inline">{pipelineProgressLabel ? `Hủy (${pipelineProgressLabel})` : 'Hủy quy trình'}</span>
              <span className="sm:hidden">Hủy</span>
            </Button>
          ) : (
            <Button
              variant="primary"
              size="sm"
              leftIcon={<Play className="w-3.5 h-3.5" strokeWidth={2} />}
              onClick={onRunPipeline}
            >
              <span className="hidden sm:inline">{VI.app.actions.runPipeline}</span>
              <span className="sm:hidden">Chạy</span>
            </Button>
          )}

          {/* Settings / Theme Popover */}
          <div className="relative" ref={menuRef}>
            <IconButton
              label="Cài đặt giao diện & phím tắt"
              variant="secondary"
              size="sm"
              aria-expanded={menuOpen}
              aria-haspopup="menu"
              icon={<Settings className="w-4 h-4" strokeWidth={1.75} />}
              onClick={() => setMenuOpen((v) => !v)}
            />
            {menuOpen && (
              <div
                role="menu"
                className="absolute right-0 mt-2 w-60 rounded-[var(--radius-md)] bg-surface-raised border border-border-strong shadow-[var(--shadow-md)] p-2 z-50 space-y-1"
              >
                <div className="px-2 py-1 text-[11px] font-semibold uppercase tracking-wide text-text-subtle">
                  {VI.app.theme.label}
                </div>
                <div className="grid grid-cols-3 gap-1 px-1 pb-1">
                  {(
                    [
                      { id: 'light', label: VI.app.theme.light, Icon: Sun },
                      { id: 'dark', label: VI.app.theme.dark, Icon: Moon },
                      { id: 'system', label: 'Tự động', Icon: Monitor },
                    ] as const
                  ).map(({ id, label, Icon }) => {
                    const active = themeMode === id;
                    return (
                      <button
                        key={id}
                        type="button"
                        role="menuitemradio"
                        aria-checked={active}
                        onClick={() => onChangeTheme(id)}
                        className={[
                          'flex flex-col items-center justify-center gap-1 py-2 px-1 rounded-[var(--radius-sm)] text-[11px] font-medium border transition-colors',
                          active
                            ? 'bg-primary-soft text-primary border-primary/30'
                            : 'bg-surface-subtle text-text-muted border-transparent hover:text-text',
                        ].join(' ')}
                      >
                        <Icon className="w-3.5 h-3.5" strokeWidth={1.75} />
                        <span>{label}</span>
                      </button>
                    );
                  })}
                </div>

                <div className="border-t border-border my-1" />

                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setMenuOpen(false);
                    onOpenShortcuts();
                  }}
                  className="w-full flex items-center gap-2.5 px-2.5 py-2 text-xs font-medium text-text hover:bg-surface-subtle rounded-[var(--radius-sm)]"
                >
                  <Keyboard className="w-4 h-4 text-text-muted" strokeWidth={1.75} />
                  <span>{VI.app.actions.shortcuts} (?)</span>
                </button>
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setMenuOpen(false);
                    onOpenOnboarding();
                  }}
                  className="w-full flex items-center gap-2.5 px-2.5 py-2 text-xs font-medium text-text hover:bg-surface-subtle rounded-[var(--radius-sm)]"
                >
                  <Compass className="w-4 h-4 text-text-muted" strokeWidth={1.75} />
                  <span>{VI.app.actions.showOnboarding}</span>
                </button>
                {onOpenLicense && (
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setMenuOpen(false);
                      onOpenLicense();
                    }}
                    className="w-full flex items-center gap-2.5 px-2.5 py-2 text-xs font-medium text-text hover:bg-surface-subtle rounded-[var(--radius-sm)]"
                  >
                    <ShieldCheck className="w-4 h-4 text-text-muted" strokeWidth={1.75} />
                    <span>Quản lý bản quyền</span>
                  </button>
                )}
                {onOpenUiKit && (
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setMenuOpen(false);
                      onOpenUiKit();
                    }}
                    className="w-full flex items-center gap-2.5 px-2.5 py-2 text-xs font-medium text-text-muted hover:bg-surface-subtle hover:text-text rounded-[var(--radius-sm)]"
                  >
                    <Sparkles className="w-4 h-4" strokeWidth={1.75} />
                    <span>Mở UI Kit (Dev)</span>
                  </button>
                )}
              </div>
            )}
          </div>
        </div>
      </header>

      {/* Collapsible System Health Bar */}
      <SystemStatusBar
        capabilities={capabilities}
        localTtsHealth={localTtsHealth}
        voiceCount={voiceCount}
        checkingTts={checkingTts}
        onRefresh={onRefreshSystem}
        onGoToTts={() => onSelectTab('studio')}
      />

      {/* Body: Icon Rail (640px..1279px) / Full Step Sidebar (>=1280px) + Main Workspace */}
      <div className="flex-1 min-h-0 flex overflow-hidden">
        {/* Compact Icon Rail (640px - 1279px) */}
        <aside
          aria-label={VI.nav.journeyTitle}
          className="hidden sm:flex xl:hidden flex-col items-center w-16 shrink-0 bg-surface border-r border-border py-3 gap-2 overflow-y-auto overscroll-contain"
        >
          {STEP_ORDER.map(({ id, icon: Icon }) => {
            const status = stepStatuses[id];
            const active = activeTab === id;
            const stepMeta = VI.nav.steps[id];
            return (
              <Tooltip key={id} content={`${stepMeta.label} — ${status.badgeLabel}: ${status.reason}`} side="right">
                <button
                  type="button"
                  aria-current={active ? 'page' : undefined}
                  aria-label={stepMeta.label}
                  onClick={() => onSelectTab(id)}
                  className={[
                    'relative w-11 h-11 rounded-[var(--radius-md)] inline-flex items-center justify-center transition-colors shrink-0',
                    active
                      ? 'bg-primary-soft text-primary border border-primary/30'
                      : 'text-text-muted hover:bg-surface-subtle hover:text-text border border-transparent',
                  ].join(' ')}
                >
                  <Icon className="w-[18px] h-[18px]" strokeWidth={1.75} />
                  <span
                    className={`absolute top-1.5 right-1.5 w-2 h-2 rounded-full ring-2 ring-surface ${dotBg(status.state)}`}
                  />
                </button>
              </Tooltip>
            );
          })}
        </aside>

        {/* Full Step Sidebar (>=1280px) — cố định trong flex shell, chỉ cuộn nội bộ nếu màn hình thấp */}
        <aside
          aria-label={VI.nav.journeyTitle}
          className="hidden xl:flex flex-col w-[228px] 2xl:w-[244px] shrink-0 bg-surface border-r border-border p-3 overflow-y-auto overscroll-contain"
        >
          <div className="px-2.5 pt-1 pb-2 text-[11px] font-semibold uppercase tracking-wider text-text-subtle shrink-0">
            {VI.nav.journeyTitle}
          </div>
          <nav className="space-y-1 flex-1">
            {STEP_ORDER.map(({ id, num, icon: Icon }) => {
              const status = stepStatuses[id];
              const active = activeTab === id;
              const stepMeta = VI.nav.steps[id];
              return (
                <button
                  key={id}
                  type="button"
                  aria-current={active ? 'page' : undefined}
                  title={status.reason}
                  onClick={() => onSelectTab(id)}
                  className={[
                    'w-full flex items-center justify-between gap-2 px-2.5 py-2.5 rounded-[var(--radius-md)] text-left transition-colors border',
                    active
                      ? 'bg-primary-soft text-primary border-primary/25 font-semibold'
                      : 'bg-transparent text-text-muted border-transparent hover:bg-surface-subtle hover:text-text font-medium',
                  ].join(' ')}
                >
                  <span className="flex items-center gap-2.5 min-w-0">
                    <Icon className="w-[18px] h-[18px] shrink-0" strokeWidth={1.75} />
                    <span className="text-sm truncate">
                      <span className="font-mono tabular-nums text-xs opacity-65 mr-1">{num}.</span>
                      {stepMeta.label}
                    </span>
                  </span>
                  <StatusPill tone={badgeTone(status.state)} dot className="shrink-0">
                    {status.issueCount > 0 && status.state === 'attention'
                      ? `${status.issueCount}`
                      : status.state === 'done'
                        ? 'Xong'
                        : '—'}
                  </StatusPill>
                </button>
              );
            })}
          </nav>

          {/* Compact Footer inside Sidebar */}
          <div className="pt-3 mt-3 border-t border-border space-y-1 shrink-0">
            <p className="px-2.5 text-[11px] text-text-subtle leading-relaxed">
              {stepStatuses[activeTab].reason}
            </p>
          </div>
        </aside>

        {/* Main Viewport: lockedWorkspace (multi-pane editors manage own scroll) vs standard scroll view */}
        {lockedWorkspace ? (
          <main className="flex-1 min-w-0 min-h-0 overflow-hidden flex flex-col p-3 sm:p-4">
            <div className="w-full h-full min-h-0 flex flex-col overflow-hidden">{children}</div>
          </main>
        ) : (
          <main
            className={[
              'flex-1 min-w-0 min-h-0 overflow-y-auto overscroll-contain',
              fullBleedMain ? 'p-3 sm:p-4' : 'px-3.5 sm:px-6 py-4 sm:py-6',
            ].join(' ')}
          >
            <div className={fullBleedMain ? 'w-full h-full' : 'max-w-[1360px] mx-auto'}>{children}</div>
          </main>
        )}
      </div>

      {/* Mobile Bottom Navigation (<640px) — nằm trong flex-col để không đè lên nội dung */}
      <nav
        aria-label={VI.nav.journeyTitle}
        className="sm:hidden shrink-0 z-30 bg-surface border-t border-border px-1 pt-1 pb-safe grid grid-cols-5"
      >
        {STEP_ORDER.map(({ id, icon: Icon }) => {
          const status = stepStatuses[id];
          const active = activeTab === id;
          const stepMeta = VI.nav.steps[id];
          return (
            <button
              key={id}
              type="button"
              aria-current={active ? 'page' : undefined}
              onClick={() => onSelectTab(id)}
              className={[
                'relative flex flex-col items-center justify-center min-h-[48px] gap-0.5 rounded-[var(--radius-sm)] transition-colors',
                active ? 'text-primary font-semibold' : 'text-text-muted',
              ].join(' ')}
            >
              <span className="relative">
                <Icon className="w-[18px] h-[18px]" strokeWidth={active ? 2 : 1.75} />
                <span className={`absolute -top-0.5 -right-1.5 w-2 h-2 rounded-full ring-2 ring-surface ${dotBg(status.state)}`} />
              </span>
              <span className="text-[11px] leading-none truncate max-w-full px-0.5">{stepMeta.shortLabel}</span>
            </button>
          );
        })}
      </nav>

      {/* Global Accessible Toast Container */}
      <ToastContainer items={toasts} onDismiss={onDismissToast} />
    </div>
  );
}
