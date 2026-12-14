/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { BookOpen, Check, ClipboardCopy, Download, X } from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { CharactersTab } from './renderer/components/CharactersTab';
import { ExportTab } from './renderer/components/ExportTab';
import { PreviewTab } from './renderer/components/PreviewTab';
import { ProjectTab, type PipelineStageState } from './renderer/components/ProjectTab';
import { ScriptTab } from './renderer/components/ScriptTab';
import { studioApi, type SystemCapabilities } from './renderer/services/apiClient';
import { exportProjectVideo, type ExportProgress, type ExportResult } from './renderer/services/exporter';
import {
  checkLocalTtsHealth,
  fetchLocalTtsVoices,
  synthesizeWholeScript,
  type LocalTtsHealth,
  type TtsVoiceOption,
} from './renderer/services/ttsClient';
import type { Project, Shot } from './shared/schemas';
import {
  buildScriptGuideMarkdown,
  parseAndValidateScriptJson,
  SCRIPT_GUIDE_VERSION,
} from './shared/scriptSpec';
import { buildTimeline, formatTimecode } from './shared/timeline';

type TabId = 'studio' | 'script' | 'characters' | 'preview' | 'export';

const NAV_TABS: ReadonlyArray<{ id: TabId; label: string }> = [
  { id: 'studio', label: 'Tạo video' },
  { id: 'script', label: 'Kịch bản' },
  { id: 'characters', label: 'Nhân vật' },
  { id: 'preview', label: 'Xem trước' },
  { id: 'export', label: 'Xuất video' },
];

function createInitialStages(): PipelineStageState[] {
  return [
    { id: 'validate', label: 'Kiểm tra kịch bản, nhân vật & bối cảnh', status: 'pending', detail: '' },
    { id: 'tts', label: 'Tổng hợp giọng đọc chuẩn giới tính (VieNeu / Dự phòng)', status: 'pending', detail: '' },
    { id: 'timeline', label: 'Dựng Timeline & đồng bộ khẩu hình', status: 'pending', detail: '' },
    { id: 'render', label: 'Kết xuất khung hình tất định & Trộn âm', status: 'pending', detail: '' },
    { id: 'qa', label: 'Kiểm thử chất lượng (QA Report)', status: 'pending', detail: '' },
  ];
}

export default function App() {
  const [activeTab, setActiveTab] = useState<TabId>('studio');
  const [project, setProject] = useState<Project | null>(null);
  const [loadingInit, setLoadingInit] = useState(true);
  const [initError, setInitError] = useState<string | null>(null);
  const [capabilities, setCapabilities] = useState<SystemCapabilities | null>(null);

  const [localTtsHealth, setLocalTtsHealth] = useState<LocalTtsHealth | null>(null);
  const [localVoices, setLocalVoices] = useState<TtsVoiceOption[]>([]);
  const [checkingTts, setCheckingTts] = useState(false);

  const [showGuideModal, setShowGuideModal] = useState(false);
  const [copiedGuide, setCopiedGuide] = useState(false);

  const [toast, setToast] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [ttsProgress, setTtsProgress] = useState<{ done: number; total: number; label: string } | null>(null);

  const [exporting, setExporting] = useState(false);
  const [exportProgress, setExportProgress] = useState<ExportProgress | null>(null);
  const [exportResult, setExportResult] = useState<ExportResult | null>(null);
  const [exportError, setExportError] = useState<string | null>(null);

  const [pipelineRunning, setPipelineRunning] = useState(false);
  const [pipelineStages, setPipelineStages] = useState<PipelineStageState[]>(createInitialStages);
  const [pipelineError, setPipelineError] = useState<{
    message: string;
    detail: string;
    failedStageId: string;
  } | null>(null);

  const abortRef = useRef<AbortController | null>(null);
  const projectRef = useRef<Project | null>(null);
  projectRef.current = project;

  const guideMarkdown = useMemo(() => buildScriptGuideMarkdown(), []);

  const showToast = useCallback((type: 'ok' | 'err', text: string) => {
    setToast({ type, text });
    window.setTimeout(() => {
      setToast((curr) => (curr?.text === text ? null : curr));
    }, 4200);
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

  // Tự động nạp không gian làm việc duy nhất khi mở ứng dụng
  useEffect(() => {
    let alive = true;
    async function bootstrap() {
      try {
        const [caps, list] = await Promise.all([studioApi.getCapabilities(), studioApi.listProjects()]);
        if (!alive) return;
        setCapabilities(caps);

        if (list.length > 0) {
          const opened = await studioApi.openProject(list[0]!.id);
          if (!alive) return;
          setProject(opened);
          refreshLocalTts(opened.settings.ttsBaseUrl);
        } else {
          const created = await studioApi.createProject('Xưởng video chính');
          if (!alive) return;
          setProject(created);
          refreshLocalTts(created.settings.ttsBaseUrl);
        }
      } catch (err) {
        if (!alive) return;
        setInitError((err as Error).message);
      } finally {
        if (alive) setLoadingInit(false);
      }
    }
    bootstrap();
    return () => {
      alive = false;
    };
  }, [refreshLocalTts]);

  const timeline = useMemo(() => {
    if (!project) return null;
    return buildTimeline(project.script, project.audioMap, project.settings);
  }, [project]);

  const updateProject = useCallback((updater: (prev: Project) => Project) => {
    setProject((prev) => (prev ? updater(prev) : prev));
  }, []);

  const saveProjectNow = useCallback(
    async (explicitProject?: Project): Promise<Project> => {
      const target = explicitProject ?? projectRef.current;
      if (!target) throw new Error('Không gian làm việc chưa sẵn sàng.');
      const saved = await studioApi.saveProject(target);
      setProject(saved);
      showToast('ok', 'Đã lưu thay đổi kịch bản & cấu hình.');
      return saved;
    },
    [showToast],
  );

  const handleCancelActive = () => {
    abortRef.current?.abort();
  };

  const handleImportScript = async (
    rawText: string,
    sourceName?: string,
  ): Promise<{ ok: boolean; errors: string[]; warnings: string[] }> => {
    const current = projectRef.current;
    if (!current) {
      return { ok: false, errors: ['Không gian làm việc chưa sẵn sàng.'], warnings: [] };
    }
    const validation = parseAndValidateScriptJson(rawText, current);
    if (!validation.ok || !validation.script) {
      showToast('err', validation.errors[0] ?? 'Tệp kịch bản JSON không hợp lệ.');
      return { ok: false, errors: validation.errors, warnings: validation.warnings };
    }

    try {
      const nextCharacters = validation.characters ?? current.characters;
      const nextProject: Project = {
        ...current,
        style: validation.style ?? current.style,
        characters: nextCharacters,
        script: validation.script,
        audioMap: {},
      };
      await saveProjectNow(nextProject);
      setPipelineStages(createInitialStages());
      setPipelineError(null);
      setExportResult(null);
      const totalLines = validation.script.shots.reduce((sum, s) => sum + s.lines.length, 0);
      const customObjNote =
        validation.customObjectCount > 0 ? ` · ${validation.customObjectCount} vật thể tùy biến` : '';
      showToast(
        'ok',
        `Đã nạp${sourceName ? ` "${sourceName}"` : ''}: ${validation.script.shots.length} cảnh · ${nextCharacters.length} nhân vật${customObjNote} · ${totalLines} câu thoại.`,
      );
      return { ok: true, errors: [], warnings: validation.warnings };
    } catch (err) {
      const msg = (err as Error).message || 'Không thể lưu kịch bản đã nạp.';
      showToast('err', msg);
      return { ok: false, errors: [msg], warnings: [] };
    }
  };

  const handleAddBrollPause = () => {
    if (!project) return;
    const nextCode = `SH${String(project.script.shots.length + 1).padStart(3, '0')}`;
    const firstChar = project.characters[0]?.id ?? 'minh-nv';
    const brollShot: Shot = {
      id: nextCode,
      title: 'Cảnh nhấn mạnh & suy ngẫm (B-roll)',
      backgroundId: 'studio-board',
      characters: [
        {
          characterId: firstChar,
          slot: 'center',
          facing: 'right',
          initialPose: 'think',
          initialEmotion: 'thinking',
          scale: 1,
          motion: 'none',
          startAtMs: 0,
        },
      ],
      props: [
        { propId: 'calculator', layer: 'mid', x: 260, y: 840, scale: 1.0, motion: 'float', startAtMs: 0 },
        { propId: 'lightbulb', layer: 'mid', x: 800, y: 840, scale: 1.05, motion: 'pulse', startAtMs: 0 },
      ],
      lines: [
        {
          speaker: firstChar,
          text: 'Hãy dừng lại một nhịp để nhìn lại toàn bộ nguyên lý vừa rồi và áp dụng ngay vào thực tế nhé.',
          emotion: 'thinking',
          pose: 'think',
        },
      ],
      camera: 'zoom-in',
      transition: 'fade',
    };
    updateProject((prev) => ({
      ...prev,
      settings: {
        ...prev.settings,
        lineGapMs: Math.min(700, prev.settings.lineGapMs + 120),
        shotTailMs: Math.min(1000, prev.settings.shotTailMs + 150),
      },
      script: { ...prev.script, shots: [...prev.script.shots, brollShot] },
    }));
    showToast('ok', 'Đã thêm cảnh B-roll và nới nhẹ khoảng nghỉ để tăng thời lượng.');
  };

  const handleSynthesizeAll = async () => {
    if (!project) return;
    const controller = new AbortController();
    abortRef.current = controller;
    setBusyAction('Đang đọc thoại TTS');
    try {
      const savedFirst = await studioApi.saveProject(project);
      const res = await synthesizeWholeScript({
        project: savedFirst,
        localVoices,
        signal: controller.signal,
        onProgress: (p) => {
          setTtsProgress({ done: p.done, total: p.total, label: p.currentLabel });
          setProject((prev) => (prev ? { ...prev, audioMap: p.audioMap } : prev));
        },
      });
      await saveProjectNow({ ...savedFirst, audioMap: res.audioMap });
      showToast(
        'ok',
        `Hoàn tất tạo giọng đọc (${res.cacheHits} câu dùng cache${res.fallbackCount > 0 ? `, ${res.fallbackCount} câu dùng Gemini dự phòng` : ''}).`,
      );
    } catch (err) {
      showToast('err', (err as Error).message);
    } finally {
      setBusyAction(null);
      setTtsProgress(null);
      abortRef.current = null;
    }
  };

  const handleStartExport = async () => {
    if (!project || !timeline) return;
    const controller = new AbortController();
    abortRef.current = controller;
    setExporting(true);
    setExportError(null);
    try {
      const saved = await studioApi.saveProject(project);
      const result = await exportProjectVideo({
        project: saved,
        timeline,
        preferFfmpeg: Boolean(capabilities?.ffmpegAvailable),
        onProgress: setExportProgress,
        signal: controller.signal,
      });
      setExportResult(result);
      showToast('ok', `Đã xuất xong ${result.videoFileName}.`);
    } catch (err) {
      setExportError((err as Error).message);
    } finally {
      setExporting(false);
      abortRef.current = null;
    }
  };

  // Pipeline 5 chặng chạy trực tiếp trên kịch bản JSON đã nạp (hỗ trợ nhân vật/bối cảnh/đạo cụ tùy biến + giọng chuẩn giới tính)
  const handleRunPipeline = async (startFromStageId?: string) => {
    const current = projectRef.current;
    if (!current) return;

    const controller = new AbortController();
    abortRef.current = controller;
    setPipelineRunning(true);
    setPipelineError(null);

    const stageOrder = ['validate', 'tts', 'timeline', 'render', 'qa'];
    const startIdx = startFromStageId ? Math.max(0, stageOrder.indexOf(startFromStageId)) : 0;

    const setStage = (id: string, status: PipelineStageState['status'], detail: string) => {
      setPipelineStages((prev) => prev.map((s) => (s.id === id ? { ...s, status, detail } : s)));
    };

    if (startIdx === 0) {
      setPipelineStages(createInitialStages());
    }

    let working: Project = current;
    let activeStageId = stageOrder[startIdx]!;

    try {
      // Chặng 1: Kiểm tra kịch bản & nhân vật (bối cảnh/đạo cụ tùy biến đều được engine tự vẽ tất định)
      if (startIdx <= 0) {
        activeStageId = 'validate';
        setStage('validate', 'running', 'Đối chiếu kịch bản, dàn nhân vật và giới tính giọng đọc...');
        if (working.script.shots.length === 0) {
          throw new Error('Kịch bản hiện chưa có cảnh nào. Vui lòng nạp file script.json trước khi chạy.');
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
        working = await studioApi.saveProject(working);
        setProject(working);
        setStage(
          'validate',
          'done',
          `${working.script.shots.length} cảnh · ${working.characters.length} nhân vật hợp lệ`,
        );
      }

      // Chặng 2: Tổng hợp giọng nói chuẩn giới tính (VieNeu local ưu tiên -> Dự phòng nếu bật)
      if (startIdx <= 1) {
        activeStageId = 'tts';
        setStage('tts', 'running', 'Đang đọc từng câu thoại theo giới tính nhân vật...');
        const ttsRes = await synthesizeWholeScript({
          project: working,
          localVoices,
          signal: controller.signal,
          onProgress: (p) => {
            setStage('tts', 'running', `${p.done}/${p.total} câu · ${p.currentLabel}`);
            setProject((prev) => (prev ? { ...prev, audioMap: p.audioMap } : prev));
          },
        });
        working = await studioApi.saveProject({ ...working, audioMap: ttsRes.audioMap });
        setProject(working);
        setStage(
          'tts',
          ttsRes.cacheHits > 0 && ttsRes.cacheHits === Object.keys(ttsRes.audioMap).length ? 'cached' : 'done',
          `${Object.keys(ttsRes.audioMap).length} tệp WAV · ${ttsRes.cacheHits} cache`,
        );
      }

      // Chặng 3: Dựng Timeline chính xác từ header WAV
      const computedTimeline = buildTimeline(working.script, working.audioMap, working.settings);
      if (startIdx <= 2) {
        activeStageId = 'timeline';
        setStage('timeline', 'running', 'Tính mốc thời gian chính xác từ header WAV...');
        const under60Note = computedTimeline.totalDurationMs < 60000 ? ' (dưới 60s)' : '';
        setStage(
          'timeline',
          'done',
          `${formatTimecode(computedTimeline.totalDurationMs)} · ${computedTimeline.totalFrames} khung${under60Note}`,
        );
      }

      // Chặng 4 & 5: Kết xuất khung hình tất định, trộn âm, ghép video & QA
      if (startIdx <= 4) {
        activeStageId = 'render';
        setStage('render', 'running', 'Bắt đầu kết xuất khung hình PixiJS v8...');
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
        setStage(
          'qa',
          'done',
          exported.qaReport.passed ? 'Đạt chuẩn QA 100%' : 'Hoàn tất (có hạng mục lưu ý)',
        );
      }

      showToast('ok', 'Hoàn tất toàn bộ quy trình sản xuất video!');
    } catch (err) {
      const msg = (err as Error).message || 'Lỗi không xác định';
      const isCanceled = controller.signal.aborted;
      setStage(activeStageId, isCanceled ? 'canceled' : 'failed', msg);
      if (!isCanceled) {
        setPipelineError({
          message: msg,
          detail: (err as Error).stack ?? msg,
          failedStageId: activeStageId,
        });
      }
      throw err;
    } finally {
      setPipelineRunning(false);
      abortRef.current = null;
    }
  };

  const handleDownloadGuideMd = () => {
    const blob = new Blob([guideMarkdown], { type: 'text/markdown;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'SCRIPT_JSON_GUIDE.md';
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  };

  const handleCopyGuideMd = async () => {
    try {
      await navigator.clipboard.writeText(guideMarkdown);
      setCopiedGuide(true);
      window.setTimeout(() => setCopiedGuide(false), 2000);
    } catch {
      // Fallback: modal vẫn hiển thị đầy đủ để chọn sao chép
    }
  };

  if (loadingInit) {
    return (
      <div className="min-h-screen bg-[#0B0E14] flex items-center justify-center text-sm text-[#94A3B8]">
        Đang khởi động Cartoon Studio...
      </div>
    );
  }

  if (initError || !project || !timeline) {
    return (
      <div className="min-h-screen bg-[#0B0E14] flex items-center justify-center p-6">
        <div className="max-w-md bg-[#151A26] border border-[#7F1D1D] rounded-lg p-6 space-y-3">
          <h1 className="text-base font-semibold text-[#FCA5A5]">Không thể nạp Cartoon Studio</h1>
          <p className="text-xs text-[#CBD5E1]">{initError ?? 'Dữ liệu xưởng làm việc chưa sẵn sàng.'}</p>
          <button
            type="button"
            onClick={() => window.location.reload()}
            className="px-4 py-2 text-xs font-medium bg-[#3B82F6] text-white rounded-md"
          >
            Thử tải lại
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#0B0E14] text-[#F1F5F9] flex flex-col overflow-x-clip">
      {/* Thanh điều hướng trên cùng: Thương hiệu — 5 tab — Nút Hướng dẫn JSON (.md) ở góc & Tạo video ngay */}
      <header className="sticky top-0 z-30 bg-[#0F131C]/95 backdrop-blur border-b border-[#232B3D]">
        <div className="w-full max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 h-12 md:h-14 flex items-center justify-between gap-3 md:gap-6">
          <span className="text-base font-bold tracking-tight text-[#F1F5F9] whitespace-nowrap shrink-0">
            Cartoon Studio
          </span>

          <nav className="hidden md:flex items-center gap-5 lg:gap-7">
            {NAV_TABS.map((tab) => {
              const active = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveTab(tab.id)}
                  className={`h-14 text-sm font-medium border-b-2 transition-colors whitespace-nowrap shrink-0 ${
                    active
                      ? 'border-[#3B82F6] text-[#F1F5F9]'
                      : 'border-transparent text-[#94A3B8] hover:text-[#E2E8F0]'
                  }`}
                >
                  {tab.label}
                </button>
              );
            })}
          </nav>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setShowGuideModal(true)}
              title="Xem & tải tệp hướng dẫn SCRIPT_JSON_GUIDE.md đồng bộ schema mới nhất"
              className="inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 sm:py-2 text-xs font-medium bg-[#151A26] hover:bg-[#1E293B] text-[#CBD5E1] hover:text-white border border-[#2B354B] rounded-md transition-colors whitespace-nowrap shrink-0"
            >
              <BookOpen className="w-3.5 h-3.5 text-[#60A5FA]" />
              <span className="hidden sm:inline">Hướng dẫn JSON (.md)</span>
              <span className="sm:hidden">.MD</span>
            </button>

            <button
              type="button"
              disabled={pipelineRunning}
              onClick={() => {
                setActiveTab('studio');
                handleRunPipeline().catch(() => {});
              }}
              className="px-3 sm:px-4 py-1.5 sm:py-2 text-xs font-semibold bg-[#3B82F6] hover:bg-[#2563EB] disabled:opacity-50 text-white rounded-md transition-colors whitespace-nowrap shrink-0"
            >
              {pipelineRunning ? 'Đang tạo video...' : 'Tạo video ngay'}
            </button>
          </div>
        </div>

        {/* Thanh chuyển tab một hàng mượt trên màn hình nhỏ (< md) */}
        <nav className="md:hidden border-t border-[#232B3D]/80 px-4 flex items-center gap-5 overflow-x-auto no-scrollbar">
          {NAV_TABS.map((tab) => {
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`h-10 text-xs font-medium border-b-2 transition-colors whitespace-nowrap shrink-0 ${
                  active
                    ? 'border-[#3B82F6] text-[#F1F5F9]'
                    : 'border-transparent text-[#94A3B8] hover:text-[#E2E8F0]'
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </nav>
      </header>

      {/* Hộp thoại Hướng dẫn JSON chuẩn đồng bộ SCRIPT_JSON_GUIDE.md */}
      {showGuideModal && (
        <div
          className="fixed inset-0 z-50 bg-black/75 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={() => setShowGuideModal(false)}
        >
          <div
            className="w-full max-w-4xl max-h-[88vh] bg-[#151A26] border border-[#2B354B] rounded-lg flex flex-col overflow-hidden shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-5 py-4 bg-[#0F131C] border-b border-[#232B3D] flex flex-wrap items-center justify-between gap-3">
              <div className="min-w-0">
                <h2 className="text-sm sm:text-base font-semibold text-[#F1F5F9] truncate">
                  SCRIPT_JSON_GUIDE.md · Chuẩn v{SCRIPT_GUIDE_VERSION}
                </h2>
                <p className="text-xs text-[#94A3B8] mt-0.5">
                  Tài liệu đồng bộ tự động với schema hiện hành (nhân vật, giới tính TTS, bối cảnh & chuyển động).
                </p>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={handleCopyGuideMd}
                  className="h-8 inline-flex items-center gap-1.5 px-3 text-xs font-medium bg-[#1E293B] hover:bg-[#273549] text-[#E2E8F0] border border-[#334155] rounded-md whitespace-nowrap"
                >
                  {copiedGuide ? <Check className="w-3.5 h-3.5 text-[#4ADE80]" /> : <ClipboardCopy className="w-3.5 h-3.5" />}
                  {copiedGuide ? 'Đã sao chép' : 'Sao chép .md'}
                </button>
                <button
                  type="button"
                  onClick={handleDownloadGuideMd}
                  className="h-8 inline-flex items-center gap-1.5 px-3 text-xs font-semibold bg-[#3B82F6] hover:bg-[#2563EB] text-white rounded-md whitespace-nowrap"
                >
                  <Download className="w-3.5 h-3.5" />
                  Tải SCRIPT_JSON_GUIDE.md
                </button>
                <button
                  type="button"
                  onClick={() => setShowGuideModal(false)}
                  className="h-8 w-8 inline-flex items-center justify-center text-[#94A3B8] hover:text-white rounded-md hover:bg-[#1E293B]"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>
            <div className="flex-1 overflow-y-auto p-5 bg-[#0B0E14]">
              <pre className="text-xs font-mono text-[#CBD5E1] whitespace-pre-wrap break-words leading-relaxed">
                {guideMarkdown}
              </pre>
            </div>
          </div>
        </div>
      )}

      {/* Thanh thông báo trạng thái ngắn gọn */}
      {toast && (
        <div
          className={`fixed bottom-4 left-4 right-4 sm:left-auto sm:right-5 sm:max-w-md z-50 px-4 py-2.5 rounded-md border text-xs font-medium shadow-lg ${
            toast.type === 'ok'
              ? 'bg-[#0D2118] border-[#166534] text-[#BBF7D0]'
              : 'bg-[#2A1215] border-[#7F1D1D] text-[#FCA5A5]'
          }`}
        >
          {toast.text}
        </div>
      )}

      {/* Nội dung chính */}
      <main className="flex-1 w-full max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 py-5 sm:py-6">
        {activeTab === 'studio' && (
          <ProjectTab
            project={project}
            timeline={timeline}
            capabilities={capabilities}
            localTtsHealth={localTtsHealth}
            localVoices={localVoices}
            checkingTts={checkingTts}
            pipelineRunning={pipelineRunning}
            pipelineStages={pipelineStages}
            pipelineError={pipelineError}
            lastOutput={exportResult}
            onUpdateProject={updateProject}
            onCheckLocalTts={() => refreshLocalTts(project.settings.ttsBaseUrl)}
            onImportScript={handleImportScript}
            onRunPipeline={handleRunPipeline}
            onCancelPipeline={handleCancelActive}
            onOpenScriptTab={() => setActiveTab('script')}
            onOpenGuideModal={() => setShowGuideModal(true)}
          />
        )}

        {activeTab === 'script' && (
          <ScriptTab
            project={project}
            timeline={timeline}
            localVoices={localVoices}
            busyAction={busyAction}
            ttsProgress={ttsProgress}
            onUpdateProject={updateProject}
            onSaveNow={() => saveProjectNow().then(() => undefined)}
            onImportScript={handleImportScript}
            onAddBrollPause={handleAddBrollPause}
            onSynthesizeAll={handleSynthesizeAll}
            onCancelCurrent={handleCancelActive}
          />
        )}

        {activeTab === 'characters' && (
          <CharactersTab
            project={project}
            localVoices={localVoices}
            onUpdateProject={updateProject}
            onSaveNow={() => saveProjectNow().then(() => undefined)}
          />
        )}

        {activeTab === 'preview' && (
          <PreviewTab
            project={project}
            timeline={timeline}
            onUpdateProject={updateProject}
            onAddBrollPause={handleAddBrollPause}
          />
        )}

        {activeTab === 'export' && (
          <ExportTab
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
          />
        )}
      </main>
    </div>
  );
}
