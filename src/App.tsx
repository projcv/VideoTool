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
import { AppShell, type SaveIndicatorState } from './renderer/layout/AppShell';
import { GuideDialog } from './renderer/layout/GuideDialog';
import { OnboardingView } from './renderer/layout/OnboardingView';
import { ShortcutsDialog } from './renderer/layout/ShortcutsDialog';
import { LicenseDialog } from './renderer/features/license/LicenseDialog';
import { VI } from './renderer/i18n/vi';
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
import { Button, Skeleton, type StepperItem, type ToastItem } from './renderer/ui';
import { createFreshWorkspaceProject } from './shared/assets';
import { DEFAULT_PROJECT_STYLE, type Project, type Script } from './shared/schemas';
import { buildScriptGuideMarkdown, type ScriptImportValidationResult } from './shared/scriptSpec';
import { buildTimeline, formatTimecode } from './shared/timeline';
import { normalizeProjectStyleConfig, SAMPLE_SCRIPTS_V32, syncSettingsWithStyle } from './styles';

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
        <div className="rounded-[var(--radius-lg)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-6 space-y-3">
          <div className="text-base font-semibold text-[var(--text-primary)]">
            Không thể tải màn hình này
          </div>
          <p className="text-sm text-[var(--text-secondary)]">
            Kết nối tới máy chủ phát triển tạm thời bị gián đoạn khi nạp mô-đun giao diện. Nhấn tải lại để tiếp tục.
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

// Tải lười từng màn hình để tối ưu tốc độ mở ban đầu (có cơ chế tự thử lại khi đứt kết nối)
const CreateView = lazyWithRetry(() =>
  import('./renderer/features/create/CreateView').then((m) => ({ default: m.CreateView })),
);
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

const ONBOARD_KEY = 'cartoon_studio_onboarded_v1';
const LAST_TAB_KEY = 'cartoon_studio_last_tab_v1';

function createInitialStages(): StepperItem[] {
  return [
    { id: 'validate', label: 'Kiểm tra', detail: 'Kịch bản & nhân vật', status: 'pending' },
    { id: 'tts', label: 'Giọng đọc', detail: 'Cục bộ / Dự phòng', status: 'pending' },
    { id: 'timeline', label: 'Timeline', detail: 'Khớp khẩu hình WAV', status: 'pending' },
    { id: 'render', label: 'Kết xuất', detail: 'Đồ họa 2D/3D + 48kHz', status: 'pending' },
    { id: 'qa', label: 'Kiểm thử QA', detail: 'Chuẩn dọc 9:16', status: 'pending' },
  ];
}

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

export default function App() {
  const { mode: themeMode, setMode: setThemeMode } = useTheme();

  // Route dev-only ?ui-kit để duyệt trực tiếp toàn bộ Design System
  const [showUiKit, setShowUiKit] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    return new URLSearchParams(window.location.search).has('ui-kit');
  });

  const [activeTab, setActiveTabState] = useState<TabId>('studio');
  const [assetSubTab, setAssetSubTab] = useState<'characters' | 'backgrounds' | 'props'>('characters');
  const [assetSubTabNonce, setAssetSubTabNonce] = useState(0);
  const [showOnboarding, setShowOnboarding] = useState<boolean>(false);

  const [project, setProject] = useState<Project | null>(null);
  const [loadingInit, setLoadingInit] = useState(true);
  const [initError, setInitError] = useState<string | null>(null);
  const [capabilities, setCapabilities] = useState<SystemCapabilities | null>(null);

  const [localTtsHealth, setLocalTtsHealth] = useState<LocalTtsHealth | null>(null);
  const [localVoices, setLocalVoices] = useState<TtsVoiceOption[]>([]);
  const [checkingTts, setCheckingTts] = useState(false);

  const [saveState, setSaveState] = useState<SaveIndicatorState>('saved');
  const [showGuideModal, setShowGuideModal] = useState(false);
  const [showShortcutsModal, setShowShortcutsModal] = useState(false);
  const [showLicenseModal, setShowLicenseModal] = useState(false);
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

  const [pipelineRunning, setPipelineRunning] = useState(false);
  const [pipelineStages, setPipelineStages] = useState<StepperItem[]>(createInitialStages);
  const [pipelineError, setPipelineError] = useState<{
    message: string;
    detail: string;
    failedStageId: string;
  } | null>(null);

  const abortRef = useRef<AbortController | null>(null);
  const projectRef = useRef<Project | null>(null);
  projectRef.current = project;
  const autosaveTimerRef = useRef<number | null>(null);
  const toastSeqRef = useRef(0);

  const guideMarkdown = useMemo(() => buildScriptGuideMarkdown(), []);

  const setActiveTab = useCallback((tab: TabId) => {
    setActiveTabState(tab);
    setShowOnboarding(false);
    try {
      window.sessionStorage.setItem(LAST_TAB_KEY, tab);
    } catch {
      // ignore
    }
  }, []);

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
    if (projectRef.current) {
      await refreshLocalTts(projectRef.current.settings.ttsBaseUrl);
    }
  }, [refreshLocalTts]);

  // Khởi tạo dự án & trạng thái hệ thống (kiểm tra bản quyền từ backend trước)
  const bootstrapApp = useCallback(async () => {
    setLoadingInit(true);
    setInitError(null);
    try {
      const [licStatus, caps] = await Promise.all([
        studioApi.getLicenseStatus().catch(() => null),
        studioApi.getCapabilities(),
      ]);
      setLicenseStatus(licStatus);
      setCapabilities(caps);

      if (licStatus && licStatus.enforcement === 'required' && !licStatus.licensed) {
        setProject(null);
        setShowLicenseModal(true);
        return;
      }

      // Mỗi lần mở luôn khởi tạo dự án mới sạch (không nạp lại lịch sử dự án cũ; chỉ giữ Kho dùng chung cho nhân vật/bối cảnh/vật thể)
      const freshProject = createFreshWorkspaceProject();
      setProject(freshProject);
      setSaveState('saved');
      void refreshLocalTts(freshProject.settings.ttsBaseUrl);
    } catch (err) {
      setInitError(mapRuntimeErrorToFriendly(err, 'khởi động không gian làm việc').message);
    } finally {
      setLoadingInit(false);
    }
  }, [refreshLocalTts]);

  useEffect(() => {
    void bootstrapApp();
  }, [bootstrapApp]);

  // Lưu dự án & tự lưu (debounce 1.2s)
  const saveProjectNow = useCallback(
    async (explicitProject?: Project, silent = false): Promise<Project> => {
      if (autosaveTimerRef.current) {
        window.clearTimeout(autosaveTimerRef.current);
        autosaveTimerRef.current = null;
      }
      const target = explicitProject ?? projectRef.current;
      if (!target) throw new Error('Không gian làm việc chưa sẵn sàng.');
      setSaveState('saving');
      try {
        const saved = await studioApi.saveProject(target);
        setSaveState('saved');
        if (!silent) notify('success', 'Đã lưu thay đổi dự án.');
        return saved;
      } catch (err) {
        setSaveState('error');
        if (!silent) notify('error', VI.errors.saveFailed);
        throw err;
      }
    },
    [notify],
  );

  // Cập nhật dự án trong bộ nhớ phiên hiện tại (không tự lưu lịch sử dự án nháp ra đĩa)
  const updateProject = useCallback((updater: (prev: Project) => Project) => {
    setProject((prev) => {
      if (!prev) return prev;
      return updater(prev);
    });
  }, []);

  // Chỉ cảnh báo nếu rời trang khi đang tạo giọng đọc hoặc đang xuất video
  useEffect(() => {
    const onBeforeUnload = (e: BeforeUnloadEvent) => {
      if (pipelineRunning || exporting) {
        e.preventDefault();
        e.returnValue = '';
      }
    };
    window.addEventListener('beforeunload', onBeforeUnload);
    return () => window.removeEventListener('beforeunload', onBeforeUnload);
  }, [pipelineRunning, exporting]);

  // Phím tắt toàn cục: ? (bảng phím tắt) và Ctrl+S (lưu ngay)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') {
        e.preventDefault();
        if (projectRef.current) void saveProjectNow(projectRef.current, false).catch(() => {});
        return;
      }
      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.tagName === 'SELECT' || target.isContentEditable)) {
        return;
      }
      if (e.key === '?') {
        e.preventDefault();
        setShowShortcutsModal((v) => !v);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [saveProjectNow]);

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

  const completeOnboarding = (goToTab: TabId = 'studio') => {
    try {
      window.localStorage.setItem(ONBOARD_KEY, '1');
    } catch {
      // ignore
    }
    setShowOnboarding(false);
    setActiveTab(goToTab);
  };

  const handleLoadSampleFromOnboarding = (sampleId: string) => {
    const sample = SAMPLE_SCRIPTS_V32.find((s) => s.id === sampleId);
    if (!sample || !project) {
      completeOnboarding('studio');
      return;
    }
    const clonedScript = JSON.parse(JSON.stringify(sample.script)) as Script;
    const nextStyle = normalizeProjectStyleConfig(
      sample.script.style ?? {
        ...DEFAULT_PROJECT_STYLE,
        sceneQuality: project.style.sceneQuality,
        autoDirect: project.style.autoDirect,
      },
    );
    const recommendedChars = sample.recommendedCharacters
      ? (JSON.parse(JSON.stringify(sample.recommendedCharacters)) as Project['characters'])
      : null;
    updateProject((prev) => {
      let nextCharacters = prev.characters;
      if (recommendedChars && recommendedChars.length > 0) {
        const recById = new Map(recommendedChars.map((c) => [c.id, c]));
        const merged = prev.characters.map((c) => recById.get(c.id) ?? c);
        for (const rc of recommendedChars) {
          if (!merged.some((c) => c.id === rc.id)) {
            merged.push(rc);
          }
        }
        nextCharacters = merged;
      }
      return {
        ...prev,
        name: sample.title,
        characters: nextCharacters,
        style: nextStyle,
        settings: syncSettingsWithStyle(prev.settings, nextStyle),
        script: clonedScript,
        audioMap: {},
      };
    });
    notify('success', `Đã nạp kịch bản mẫu "${sample.title}".`);
    completeOnboarding('studio');
  };

  const handleApplyImportedScript = async (validation: ScriptImportValidationResult, replaceCharacters: boolean) => {
    const current = projectRef.current;
    if (!current || !validation.ok || !validation.script) return;
    const nextCharacters = replaceCharacters && validation.characters ? validation.characters : current.characters;
    const nextStyle = normalizeProjectStyleConfig(
      validation.style ?? {
        ...DEFAULT_PROJECT_STYLE,
        sceneQuality: current.style.sceneQuality,
        autoDirect: current.style.autoDirect,
      },
    );
    const nextTopic = validation.script.meta.topic.trim();
    const nextProject: Project = {
      ...current,
      name: nextTopic || current.name,
      style: nextStyle,
      settings: syncSettingsWithStyle(current.settings, nextStyle),
      characters: nextCharacters,
      script: validation.script,
      audioMap: {},
    };
    setProject(nextProject);
    setPipelineStages(createInitialStages());
    setPipelineError(null);
    setExportResult(null);
    notify(
      'success',
      `Đã nạp kịch bản mới: ${validation.script.shots.length} cảnh · ${nextCharacters.length} nhân vật.`,
    );
  };

  const handleSynthesizeAll = async () => {
    const current = projectRef.current;
    if (!current) return;
    const controller = new AbortController();
    abortRef.current = controller;
    try {
      const savedFirst = await saveProjectNow(current, true);
      const res = await synthesizeWholeScript({
        project: savedFirst,
        localVoices,
        signal: controller.signal,
        onProgress: (p) => {
          setTtsProgress({ done: p.done, total: p.total, label: p.currentLabel });
          setProject((prev) => (prev ? { ...prev, audioMap: p.audioMap } : prev));
        },
      });
      await saveProjectNow({ ...savedFirst, audioMap: res.audioMap }, true);
      notify(
        'success',
        `Hoàn tất tạo giọng đọc (${res.cacheHits} câu dùng cache${res.fallbackCount > 0 ? `, ${res.fallbackCount} câu dùng giọng dự phòng trực tuyến` : ''}).`,
      );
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
      const saved = await saveProjectNow(current, true);
      const freshTimeline = buildTimeline(saved.script, saved.audioMap, saved.settings);
      const result = await exportProjectVideo({
        project: saved,
        timeline: freshTimeline,
        preferFfmpeg: Boolean(capabilities?.ffmpegAvailable),
        onProgress: setExportProgress,
        signal: controller.signal,
      });
      setExportResult(result);
      notify('success', `Đã xuất xong ${result.videoFileName}.`);
    } catch (err) {
      const friendly = mapRuntimeErrorToFriendly(err, 'xuất video');
      setExportError(friendly.message);
      notify('error', friendly.message);
    } finally {
      setExporting(false);
      abortRef.current = null;
    }
  };

  const handleRunPipeline = async () => {
    const current = projectRef.current;
    if (!current) return;

    const controller = new AbortController();
    abortRef.current = controller;
    setPipelineRunning(true);
    setPipelineError(null);
    setPipelineStages(createInitialStages());
    setActiveTab('studio');

    const setStage = (id: string, status: StepperItem['status'], detail: string) => {
      setPipelineStages((prev) => prev.map((s) => (s.id === id ? { ...s, status, detail } : s)));
    };

    let working: Project = current;
    let activeStageId = 'validate';

    try {
      // 1. Validate
      setStage('validate', 'running', 'Đang đối chiếu cảnh & nhân vật...');
      if (working.script.shots.length === 0) {
        throw new Error('Kịch bản hiện chưa có cảnh nào. Hãy nạp file JSON trước khi chạy.');
      }
      const charSet = new Set(working.characters.map((c) => c.id));
      for (const sh of working.script.shots) {
        for (const ch of sh.characters) {
          if (!charSet.has(ch.characterId)) {
            throw new Error(`Cảnh ${sh.id}: Nhân vật "${ch.characterId}" chưa có trong danh sách nhân vật.`);
          }
        }
        for (const ln of sh.lines) {
          if (!charSet.has(ln.speaker)) {
            throw new Error(`Cảnh ${sh.id}: Người nói "${ln.speaker}" chưa có trong danh sách nhân vật.`);
          }
        }
      }
      working = await saveProjectNow(working, true);
      setProject(working);
      setStage('validate', 'done', `${working.script.shots.length} cảnh hợp lệ`);

      // 2. TTS
      activeStageId = 'tts';
      setStage('tts', 'running', 'Đang đọc từng câu thoại...');
      const ttsRes = await synthesizeWholeScript({
        project: working,
        localVoices,
        signal: controller.signal,
        onProgress: (p) => {
          setStage('tts', 'running', `${p.done}/${p.total} câu`);
          setProject((prev) => (prev ? { ...prev, audioMap: p.audioMap } : prev));
        },
      });
      working = await saveProjectNow({ ...working, audioMap: ttsRes.audioMap }, true);
      setProject(working);
      setStage('tts', 'done', `${Object.keys(ttsRes.audioMap).length} WAV · ${ttsRes.cacheHits} cache`);

      // 3. Timeline
      activeStageId = 'timeline';
      const computedTimeline = buildTimeline(working.script, working.audioMap, working.settings);
      setStage('timeline', 'done', `${formatTimecode(computedTimeline.totalDurationMs)} · ${computedTimeline.totalFrames}f`);

      // 4 & 5. Render + QA
      activeStageId = 'render';
      setStage('render', 'running', 'Đang kết xuất khung hình...');
      const exported = await exportProjectVideo({
        project: working,
        timeline: computedTimeline,
        preferFfmpeg: Boolean(capabilities?.ffmpegAvailable),
        signal: controller.signal,
        onProgress: (p) => {
          setExportProgress(p);
          setStage('render', 'running', `${p.percent}% · ${p.stageLabel}`);
        },
      });
      setExportResult(exported);
      setStage('render', 'done', exported.videoFileName);
      activeStageId = 'qa';
      setStage('qa', 'done', exported.qaReport.passed ? 'Đạt chuẩn QA' : 'Hoàn tất (có lưu ý)');

      notify('success', 'Hoàn tất toàn bộ quy trình sản xuất video!');
      setActiveTab('export');
    } catch (err) {
      const friendly = mapRuntimeErrorToFriendly(err, 'chạy trọn quy trình xuất video');
      setStage(activeStageId, 'error', friendly.locationLabel);
      if (!controller.signal.aborted) {
        setPipelineError({
          message: friendly.message,
          detail: friendly.raw ?? '',
          failedStageId: activeStageId,
        });
      }
      notify(controller.signal.aborted ? 'warning' : 'error', friendly.message);
    } finally {
      setPipelineRunning(false);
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
    [setActiveTab],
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
      </div>
    );
  }

  // Trạng thái đang tải ban đầu hoặc lỗi khởi động
  if (loadingInit) {
    return (
      <div className="h-full overflow-y-auto overscroll-contain bg-canvas">
        <div className="p-6 max-w-4xl mx-auto">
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
      </div>
    );
  }

  if (initError || !project || !timeline) {
    return (
      <div className="h-full overflow-y-auto overscroll-contain bg-canvas flex items-center justify-center p-6">
        <div className="max-w-md w-full p-6 rounded-[var(--radius-lg)] bg-surface border border-border space-y-4 text-center">
          <h1 className="text-base font-bold text-text">Không thể mở không gian làm việc</h1>
          <p className="text-xs text-text-muted leading-relaxed">{initError ?? VI.errors.network}</p>
          <Button variant="primary" onClick={() => void bootstrapApp()}>
            Thử kết nối lại
          </Button>
        </div>
      </div>
    );
  }

  const pipelinePctLabel = exportProgress && pipelineRunning ? `${exportProgress.percent}%` : undefined;

  return (
    <>
      <AppShell
        projectName={project.name}
        onRenameProject={(nextName) => updateProject((prev) => ({ ...prev, name: nextName }))}
        saveState={saveState}
        onManualSave={() => void saveProjectNow(project, false).catch(() => {})}
        activeTab={activeTab}
        onSelectTab={setActiveTab}
        stepStatuses={stepStatuses}
        capabilities={capabilities}
        localTtsHealth={localTtsHealth}
        voiceCount={localVoices.length}
        checkingTts={checkingTts}
        onRefreshSystem={() => void refreshSystemStatus()}
        onOpenGuide={() => setShowGuideModal(true)}
        onOpenShortcuts={() => setShowShortcutsModal(true)}
        onOpenOnboarding={() => setShowOnboarding(true)}
        onOpenLicense={() => setShowLicenseModal(true)}
        onOpenUiKit={import.meta.env.DEV ? () => setShowUiKit(true) : undefined}
        pipelineRunning={pipelineRunning}
        pipelineProgressLabel={pipelinePctLabel}
        onRunPipeline={() => void handleRunPipeline()}
        onCancelPipeline={handleCancelActive}
        themeMode={themeMode}
        onChangeTheme={setThemeMode}
        toasts={toasts}
        onDismissToast={dismissToast}
        fullBleedMain={!showOnboarding && activeTab === 'preview'}
        lockedWorkspace={!showOnboarding && (activeTab === 'script' || activeTab === 'characters' || activeTab === 'preview')}
      >
        {showOnboarding ? (
          <OnboardingView
            onUseStarterProject={() => completeOnboarding('studio')}
            onStartFresh={() => completeOnboarding('studio')}
            onLoadSampleV32={handleLoadSampleFromOnboarding}
          />
        ) : (
          <ScreenErrorBoundary resetKey={activeTab}>
            <Suspense fallback={<ScreenSkeleton />}>
            {activeTab === 'studio' && (
              <CreateView
                project={project}
                capabilities={capabilities}
                localTtsHealth={localTtsHealth}
                localVoices={localVoices}
                checkingTts={checkingTts}
                pipelineRunning={pipelineRunning}
                pipelineStages={pipelineStages}
                pipelineError={pipelineError}
                onUpdateProject={updateProject}
                onRefreshTts={(url) => void refreshLocalTts(url)}
                onApplyImportedScript={handleApplyImportedScript}
                onRunPipeline={() => void handleRunPipeline()}
                onCancelPipeline={handleCancelActive}
                onJumpTo={handleJumpTo}
                onNotify={notify}
              />
            )}

            {activeTab === 'script' && (
              <ScriptView
                project={project}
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
                localVoices={localVoices}
                initialSubTab={assetSubTab}
                subTabNonce={assetSubTabNonce}
                onUpdateProject={updateProject}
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
                onJumpTo={handleJumpTo}
              />
            )}
            </Suspense>
          </ScreenErrorBoundary>
        )}
      </AppShell>

      <GuideDialog
        open={showGuideModal}
        onClose={() => setShowGuideModal(false)}
        guideMarkdown={guideMarkdown}
        onCopied={() => notify('success', 'Đã sao chép toàn bộ hướng dẫn SCRIPT_JSON_GUIDE.md.')}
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
    </>
  );
}
