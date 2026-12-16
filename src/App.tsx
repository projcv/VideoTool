/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import {
  Component,
  lazy,
  Suspense,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ComponentType,
  type ReactNode,
} from 'react';
import type { PackId } from './packs';
import { ActivePackProvider, useActivePack } from './renderer/context/ActivePackContext';
import { LicenseDialog } from './renderer/features/license/LicenseDialog';
import { PackLauncherView } from './renderer/features/launcher/PackLauncherView';
import { PackSkillModal } from './renderer/features/launcher/PackSkillModal';
import { VI } from './renderer/i18n/vi';
import { AppShell } from './renderer/layout/AppShell';
import { ShortcutsDialog } from './renderer/layout/ShortcutsDialog';
import {
  mapRuntimeErrorToFriendly,
  type ErrorTargetSection,
  type ErrorTargetTab,
} from './renderer/lib/errorMapper';
import { computeAllStepStatuses, type TabId } from './renderer/lib/stepStatus';
import { useTheme } from './renderer/lib/theme';
import {
  studioApi,
  type LicenseStatusSnapshot,
  type SystemCapabilities,
} from './renderer/services/apiClient';
import { exportProjectVideo, type ExportProgress, type ExportResult } from './renderer/services/exporter';
import {
  checkLocalTtsHealth,
  fetchLocalTtsVoices,
  synthesizeWholeScript,
  type LocalTtsHealth,
  type TtsVoiceOption,
} from './renderer/services/ttsClient';
import { Button, ConfirmDialog, Skeleton, ToastContainer, type ToastItem } from './renderer/ui';
import { createFreshWorkspaceProject } from './shared/assets';
import type { AspectRatio, Project } from './shared/schemas';
import { buildTimeline } from './shared/timeline';

function lazyWithRetry<T extends ComponentType<any>>(
  loader: () => Promise<{ default: T }>,
) {
  return lazy(async () => {
    try {
      return await loader();
    } catch (firstErr) {
      await new Promise((r) => window.setTimeout(r, 400));
      try {
        return await loader();
      } catch (secondErr) {
        const msg = secondErr instanceof Error ? secondErr.message : String(secondErr);
        const isChunkFetchErr =
          msg.includes('Failed to fetch dynamically imported module') ||
          msg.includes('Importing a module script failed') ||
          msg.includes('Outdated Optimize Dep');
        if (isChunkFetchErr && typeof window !== 'undefined') {
          const reloadKey = 'cs_chunk_retry_once';
          const lastReload = Number(window.sessionStorage.getItem(reloadKey) ?? '0');
          if (Date.now() - lastReload > 15_000) {
            window.sessionStorage.setItem(reloadKey, String(Date.now()));
            window.location.reload();
            return await new Promise<{ default: T }>(() => {});
          }
        }
        throw firstErr;
      }
    }
  });
}

class ScreenErrorBoundary extends Component<
  { resetKey: string; children: ReactNode },
  { error: Error | null }
> {
  state: { error: Error | null } = { error: null };

  static getDerivedStateFromError(error: Error) {
    return { error };
  }

  componentDidUpdate(prevProps: { resetKey: string }) {
    if (prevProps.resetKey !== this.props.resetKey && this.state.error) {
      this.setState({ error: null });
    }
  }

  render() {
    if (this.state.error) {
      return (
        <div className="rounded-[var(--radius-lg)] border border-border bg-surface p-6 space-y-3">
          <div className="text-base font-semibold text-text">
            Không thể tải màn hình này
          </div>
          <p className="text-sm text-text-muted">
            Kết nối tới máy chủ tạm thời bị gián đoạn khi nạp mô-đun giao diện. Nhấn tải lại để tiếp tục.
          </p>
          <div className="flex items-center gap-2 pt-1">
            <Button variant="primary" size="sm" onClick={() => window.location.reload()}>
              Tải lại trang
            </Button>
            <Button variant="secondary" size="sm" onClick={() => this.setState({ error: null })}>
              Thử lại
            </Button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

const ScriptView = lazyWithRetry(() =>
  import('./renderer/features/script/ScriptView').then((m) => ({ default: m.ScriptView })),
);
const AssetsStudioView = lazyWithRetry(() =>
  import('./renderer/features/assets/AssetsStudioView').then((m) => ({ default: m.AssetsStudioView })),
);
const PreviewView = lazyWithRetry(() =>
  import('./renderer/features/preview/PreviewView').then((m) => ({ default: m.PreviewView })),
);
const ExportView = lazyWithRetry(() =>
  import('./renderer/features/export/ExportView').then((m) => ({ default: m.ExportView })),
);
const UiKitPage = lazyWithRetry(() =>
  import('./renderer/features/ui-kit/UiKitPage').then((m) => ({ default: m.UiKitPage })),
);

function ScreenSkeleton() {
  return (
    <div className="space-y-4">
      <Skeleton className="h-8 w-64" />
      <Skeleton className="h-36 w-full rounded-[var(--radius-lg)]" />
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <Skeleton className="h-52 w-full rounded-[var(--radius-lg)]" />
        <Skeleton className="h-52 w-full rounded-[var(--radius-lg)]" />
      </div>
    </div>
  );
}

function StudioAppInner() {
  const { mode: themeMode, resolvedDark, setMode: setThemeMode, toggleDark } = useTheme();
  const {
    packs,
    activePack,
    activePackContext,
    startFreshSession,
    resetToLauncher,
    refreshPackContext,
  } = useActivePack();

  // Route dev-only ?ui-kit
  const [showUiKit, setShowUiKit] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    return new URLSearchParams(window.location.search).has('ui-kit');
  });

  const [activeTab, setActiveTab] = useState<TabId>('script');
  const [assetSubTab, setAssetSubTab] = useState<'characters' | 'backgrounds' | 'props'>('characters');
  const [assetSubTabNonce, setAssetSubTabNonce] = useState(0);
  const [startingPackId, setStartingPackId] = useState<PackId | null>(null);

  // Kho tài nguyên dùng lại mở độc lập từ màn hình Launcher
  const [standaloneVaultOpen, setStandaloneVaultOpen] = useState(false);
  const [vaultScratchProject, setVaultScratchProject] = useState<Project>(() => createFreshWorkspaceProject());

  // Phiên làm việc hiện hành (luôn null khi khởi động -> mở 7-Pack Launcher)
  const [project, setProject] = useState<Project | null>(null);
  const [loadingInit, setLoadingInit] = useState(true);
  const [capabilities, setCapabilities] = useState<SystemCapabilities | null>(null);

  const [localTtsHealth, setLocalTtsHealth] = useState<LocalTtsHealth | null>(null);
  const [localVoices, setLocalVoices] = useState<TtsVoiceOption[]>([]);
  const [checkingTts, setCheckingTts] = useState(false);

  const [showSkillModal, setShowSkillModal] = useState(false);
  const [showShortcutsModal, setShowShortcutsModal] = useState(false);
  const [showLicenseModal, setShowLicenseModal] = useState(false);
  const [confirmNewSessionOpen, setConfirmNewSessionOpen] = useState(false);
  const [licenseStatus, setLicenseStatus] = useState<LicenseStatusSnapshot | null>(null);
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const [scriptFocusTarget, setScriptFocusTarget] = useState<{
    shotId?: string;
    section?: ErrorTargetSection;
    nonce: number;
  } | null>(null);

  const [ttsProgress, setTtsProgress] = useState<{ done: number; total: number; label: string } | null>(null);
  const [exporting, setExporting] = useState(false);
  const [exportProgress, setExportProgress] = useState<ExportProgress | null>(null);
  const [exportResult, setExportResult] = useState<ExportResult | null>(null);
  const [exportError, setExportError] = useState<string | null>(null);

  const abortRef = useRef<AbortController | null>(null);
  const projectRef = useRef<Project | null>(null);
  projectRef.current = project;
  const toastSeqRef = useRef(0);

  useEffect(() => {
    return () => {
      if (exportResult?.videoUrl?.startsWith('blob:')) {
        URL.revokeObjectURL(exportResult.videoUrl);
      }
      if (exportResult?.srtUrl?.startsWith('blob:')) {
        URL.revokeObjectURL(exportResult.srtUrl);
      }
    };
  }, [exportResult]);

  const notify = useCallback((tone: ToastItem['tone'], message: string) => {
    const id = `t-${++toastSeqRef.current}`;
    setToasts((prev) => [...prev.slice(-3), { id, tone, message }]);
    window.setTimeout(() => {
      setToasts((prev) => prev.filter((item) => item.id !== id));
    }, 4500);
  }, []);

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((item) => item.id !== id));
  }, []);

  const refreshLocalTts = useCallback(async (baseUrl: string) => {
    setCheckingTts(true);
    try {
      const health = await checkLocalTtsHealth(baseUrl);
      setLocalTtsHealth(health);
      if (health.reachable) {
        const voices = await fetchLocalTtsVoices(baseUrl);
        setLocalVoices(voices);
      } else {
        setLocalVoices([]);
      }
    } finally {
      setCheckingTts(false);
    }
  }, []);

  const refreshSystemStatus = useCallback(async () => {
    try {
      const caps = await studioApi.getCapabilities();
      setCapabilities(caps);
    } catch {
      // ignore capability refresh failure
    }
    const ttsUrl = projectRef.current?.settings.ttsBaseUrl ?? 'http://127.0.0.1:8000';
    await refreshLocalTts(ttsUrl);
  }, [refreshLocalTts]);

  // Kiểm tra bản quyền & khả năng hệ thống khi khởi động (KHÔNG mở dự án cũ)
  const bootstrapApp = useCallback(async () => {
    setLoadingInit(true);
    try {
      const [licStatus, caps] = await Promise.all([
        studioApi.getLicenseStatus().catch(() => null),
        studioApi.getCapabilities().catch(() => null),
      ]);
      setLicenseStatus(licStatus);
      setCapabilities(caps);

      if (licStatus && licStatus.enforcement === 'required' && !licStatus.licensed) {
        setProject(null);
        setShowLicenseModal(true);
        return;
      }

      void refreshLocalTts('http://127.0.0.1:8000');
    } finally {
      setLoadingInit(false);
    }
  }, [refreshLocalTts]);

  useEffect(() => {
    void bootstrapApp();
  }, [bootstrapApp]);

  const handleStartPackSession = useCallback(
    async (packId: PackId) => {
      setStartingPackId(packId);
      try {
        const freshProject = await startFreshSession(packId);
        setProject(freshProject);
        setStandaloneVaultOpen(false);
        setActiveTab('script');
        setExportResult(null);
        setExportProgress(null);
        setExportError(null);
        void refreshLocalTts(freshProject.settings.ttsBaseUrl);
      } catch (err) {
        notify('error', mapRuntimeErrorToFriendly(err, 'khởi tạo phiên mới').message);
      } finally {
        setStartingPackId(null);
      }
    },
    [startFreshSession, refreshLocalTts, notify],
  );

  const performResetToLauncher = useCallback(() => {
    abortRef.current?.abort();
    setConfirmNewSessionOpen(false);
    setProject(null);
    setExportResult(null);
    setExportProgress(null);
    setExportError(null);
    setTtsProgress(null);
    setActiveTab('script');
    resetToLauncher();
  }, [resetToLauncher]);

  const handleRequestNewSession = useCallback(() => {
    if (exporting || ttsProgress) {
      notify('warning', 'Đang chạy tiến trình xử lý. Hãy hủy hoặc đợi hoàn tất trước khi đổi phiên.');
      return;
    }
    const current = projectRef.current;
    if (current && current.script.shots.length > 0 && !exportResult) {
      setConfirmNewSessionOpen(true);
      return;
    }
    performResetToLauncher();
  }, [exporting, ttsProgress, exportResult, performResetToLauncher, notify]);

  // Lưu trạng thái phiên hiện tại lên EphemeralSessionStore trên server trước khi chạy TTS/Export
  const syncSessionNow = useCallback(
    async (explicitProject?: Project): Promise<Project> => {
      const target = explicitProject ?? projectRef.current;
      if (!target) throw new Error('Phiên làm việc chưa sẵn sàng.');
      return studioApi.saveProject(target);
    },
    [],
  );

  const updateProject = useCallback((updater: (prev: Project) => Project) => {
    setProject((prev) => {
      if (!prev) return prev;
      return updater(prev);
    });
  }, []);

  // Cảnh báo nếu đóng trình duyệt khi đang tạo giọng đọc hoặc đang xuất video
  useEffect(() => {
    const onBeforeUnload = (e: BeforeUnloadEvent) => {
      if (ttsProgress || exporting) {
        e.preventDefault();
        e.returnValue = '';
      }
    };
    window.addEventListener('beforeunload', onBeforeUnload);
    return () => window.removeEventListener('beforeunload', onBeforeUnload);
  }, [ttsProgress, exporting]);

  // Phím tắt toàn cục: ? (bảng phím tắt)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable)
      ) {
        return;
      }
      if (e.key === '?') {
        e.preventDefault();
        setShowShortcutsModal((v) => !v);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const timeline = useMemo(() => {
    if (!project) return null;
    return buildTimeline(project.script, project.audioMap, project.settings);
  }, [project]);

  const stepStatuses = useMemo(
    () =>
      computeAllStepStatuses({
        project,
        capabilities,
        localTtsHealth,
        hasExportedSuccessfully: Boolean(exportResult),
      }),
    [project, capabilities, localTtsHealth, exportResult],
  );

  const handleSynthesizeAll = async () => {
    const current = projectRef.current;
    if (!current) return;
    const controller = new AbortController();
    abortRef.current = controller;
    try {
      const syncedFirst = await syncSessionNow(current);
      const res = await synthesizeWholeScript({
        project: syncedFirst,
        localVoices,
        signal: controller.signal,
        onProgress: (p) => {
          setTtsProgress({ done: p.done, total: p.total, label: p.currentLabel });
          setProject((prev) => (prev ? { ...prev, audioMap: p.audioMap } : prev));
        },
      });
      await syncSessionNow({ ...syncedFirst, audioMap: res.audioMap });
      notify('success', `Hoàn tất tạo giọng đọc (${res.cacheHits} câu dùng cache).`);
    } catch (err) {
      notify('error', mapRuntimeErrorToFriendly(err, 'tạo giọng đọc hàng loạt').message);
    } finally {
      setTtsProgress(null);
      abortRef.current = null;
    }
  };

  const handleStartExport = async () => {
    const current = projectRef.current;
    if (!current || !timeline) return;
    const controller = new AbortController();
    abortRef.current = controller;
    setExporting(true);
    setExportError(null);
    try {
      const synced = await syncSessionNow(current);
      const freshTimeline = buildTimeline(synced.script, synced.audioMap, synced.settings);
      const result = await exportProjectVideo({
        project: synced,
        timeline: freshTimeline,
        preferFfmpeg: Boolean(capabilities?.ffmpegAvailable),
        onProgress: setExportProgress,
        signal: controller.signal,
      });
      setExportResult(result);
      notify(
        'success',
        result.productOutput
          ? `Đã xuất và lưu thành phẩm tại ${result.productOutput.relativeOutputDir}/`
          : `Đã xuất xong ${result.videoFileName}.`,
      );
    } catch (err) {
      const friendly = mapRuntimeErrorToFriendly(err, 'xuất video');
      setExportError(friendly.message);
      notify('error', friendly.message);
    } finally {
      setExporting(false);
      abortRef.current = null;
    }
  };

  const handleCancelActive = () => {
    abortRef.current?.abort();
  };

  const handleJumpTo = useCallback(
    (target: { tab: ErrorTargetTab; shotId?: string; section?: ErrorTargetSection }) => {
      setActiveTab(target.tab);
      if (target.tab === 'script') {
        setScriptFocusTarget({ shotId: target.shotId, section: target.section, nonce: Date.now() });
      }
    },
    [],
  );

  // Route UI Kit (DEV)
  if (showUiKit) {
    return (
      <div className="h-full overflow-y-auto overscroll-contain bg-canvas">
        <Suspense fallback={<div className="p-6"><ScreenSkeleton /></div>}>
          <UiKitPage
            onExit={() => {
              setShowUiKit(false);
              const url = new URL(window.location.href);
              url.searchParams.delete('ui-kit');
              window.history.replaceState({}, '', url.toString());
            }}
          />
        </Suspense>
        <ToastContainer items={toasts} onDismiss={dismissToast} />
      </div>
    );
  }

  if (loadingInit) {
    return (
      <div className="h-full overflow-y-auto overscroll-contain bg-canvas">
        <div className="p-6 max-w-5xl mx-auto">
          <ScreenSkeleton />
        </div>
      </div>
    );
  }

  const licenseBlocked = Boolean(
    licenseStatus && licenseStatus.enforcement === 'required' && !licenseStatus.licensed,
  );

  if (licenseBlocked) {
    return (
      <div className="h-full overflow-y-auto overscroll-contain bg-canvas">
        <LicenseDialog
          open={true}
          blocking={true}
          status={licenseStatus}
          onClose={() => {}}
          onStatusChange={(next) => {
            setLicenseStatus(next);
            if (next.licensed) {
              setShowLicenseModal(false);
              void bootstrapApp();
            }
          }}
          onNotify={notify}
        />
        <ToastContainer items={toasts} onDismiss={dismissToast} />
      </div>
    );
  }

  // Màn hình Kho tài nguyên dùng lại độc lập (từ nút góc phải trên Launcher)
  if (!project || !activePack || !timeline) {
    if (standaloneVaultOpen) {
      return (
        <div className="h-full flex flex-col bg-canvas text-text overflow-hidden">
          <div className="flex-1 min-h-0 p-4 sm:p-5 overflow-hidden">
            <ScreenErrorBoundary resetKey="standalone-vault">
              <Suspense fallback={<ScreenSkeleton />}>
                <AssetsStudioView
                  project={vaultScratchProject}
                  activePack={null}
                  standaloneMode={true}
                  onBackToLauncher={() => setStandaloneVaultOpen(false)}
                  localVoices={localVoices}
                  initialSubTab={assetSubTab}
                  focusNonce={assetSubTabNonce}
                  onUpdateProject={(updater) => setVaultScratchProject((prev) => updater(prev))}
                  onNotify={notify}
                />
              </Suspense>
            </ScreenErrorBoundary>
          </div>
          <ToastContainer items={toasts} onDismiss={dismissToast} />
        </div>
      );
    }

    // Màn hình khởi động chính: 7-Pack Launcher (không lưu lịch sử dự án cũ)
    return (
      <>
        <PackLauncherView
          packs={packs}
          startingPackId={startingPackId}
          resolvedDark={resolvedDark}
          onToggleTheme={toggleDark}
          onStartPack={(packId) => void handleStartPackSession(packId)}
          onOpenAssetVault={() => setStandaloneVaultOpen(true)}
          onNotify={notify}
        />
        <ToastContainer items={toasts} onDismiss={dismissToast} />
      </>
    );
  }

  const activeAspectRatio: AspectRatio =
    project.settings.aspectRatio ?? activePack.meta.defaultAspectRatio;

  const licenseBadge = licenseStatus?.licensed
    ? { label: licenseStatus.plan || 'Pro', tone: 'success' as const }
    : licenseStatus?.enforcement === 'required'
      ? { label: 'Chưa kích hoạt', tone: 'warning' as const }
      : null;

  return (
    <>
      <AppShell
        activePack={activePack}
        aspectRatio={activeAspectRatio}
        activeTab={activeTab}
        onSelectTab={setActiveTab}
        stepStatuses={stepStatuses}
        themeMode={themeMode}
        resolvedDark={resolvedDark}
        onChangeTheme={setThemeMode}
        onToggleTheme={toggleDark}
        onRequestNewSession={handleRequestNewSession}
        onOpenSkillModal={() => setShowSkillModal(true)}
        onOpenShortcuts={() => setShowShortcutsModal(true)}
        onOpenLicense={() => setShowLicenseModal(true)}
        licenseBadge={licenseBadge}
        capabilities={capabilities}
        localTtsHealth={localTtsHealth}
        refreshingSystem={checkingTts}
        onRefreshSystem={() => void refreshSystemStatus()}
      >
        <ScreenErrorBoundary resetKey={`${activePack.id}-${activeTab}`}>
          <Suspense fallback={<ScreenSkeleton />}>
            {activeTab === 'script' && (
              <ScriptView
                project={project}
                activePack={activePack}
                activePackContext={activePackContext}
                stepWarnings={stepStatuses.script.warnings}
                localVoices={localVoices}
                ttsProgress={ttsProgress}
                focusTarget={scriptFocusTarget}
                onUpdateProject={updateProject}
                onSynthesizeAll={() => void handleSynthesizeAll()}
                onOpenAssetsStudio={(sub) => {
                  setAssetSubTab(sub);
                  setAssetSubTabNonce((n) => n + 1);
                  setActiveTab('characters');
                }}
                onNotify={notify}
              />
            )}

            {activeTab === 'characters' && (
              <AssetsStudioView
                project={project}
                activePack={activePack}
                localVoices={localVoices}
                initialSubTab={assetSubTab}
                focusNonce={assetSubTabNonce}
                onUpdateProject={updateProject}
                onAssetVaultMutated={() => void refreshPackContext()}
                onNotify={notify}
              />
            )}

            {activeTab === 'preview' && (
              <PreviewView
                project={project}
                timeline={timeline}
                onUpdateProject={updateProject}
                onOpenShortcuts={() => setShowShortcutsModal(true)}
                onGoToScript={() => setActiveTab('script')}
                onSynthesizeAll={() => void handleSynthesizeAll()}
              />
            )}

            {activeTab === 'export' && (
              <ExportView
                project={project}
                activePack={activePack}
                timeline={timeline}
                capabilities={capabilities}
                exporting={exporting}
                exportProgress={exportProgress}
                exportResult={exportResult}
                exportError={exportError}
                onUpdateProject={updateProject}
                onStartExport={handleStartExport}
                onCancelExport={handleCancelActive}
                onSynthesizeAll={() => void handleSynthesizeAll()}
                onCreateNewVideo={handleRequestNewSession}
                onJumpTo={handleJumpTo}
                onNotify={notify}
              />
            )}
          </Suspense>
        </ScreenErrorBoundary>
      </AppShell>

      <PackSkillModal
        open={showSkillModal}
        pack={activePack}
        initialContext={activePackContext}
        onClose={() => setShowSkillModal(false)}
        onNotify={notify}
      />

      <ShortcutsDialog open={showShortcutsModal} onClose={() => setShowShortcutsModal(false)} />

      <LicenseDialog
        open={showLicenseModal}
        blocking={false}
        status={licenseStatus}
        onClose={() => setShowLicenseModal(false)}
        onStatusChange={(next) => {
          setLicenseStatus(next);
          if (next.enforcement === 'required' && !next.licensed) {
            setProject(null);
          }
        }}
        onNotify={notify}
      />

      <ConfirmDialog
        open={confirmNewSessionOpen}
        onClose={() => setConfirmNewSessionOpen(false)}
        onConfirm={performResetToLauncher}
        title={VI.launcher.confirmNewSessionTitle}
        description={VI.launcher.confirmNewSessionBody}
        confirmLabel="Bắt đầu phiên mới"
        cancelLabel="Tiếp tục phiên này"
        tone="danger"
      />

      <ToastContainer items={toasts} onDismiss={dismissToast} />
    </>
  );
}

export default function App() {
  return (
    <ActivePackProvider>
      <StudioAppInner />
    </ActivePackProvider>
  );
}
