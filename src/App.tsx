/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { CharactersTab } from './renderer/components/CharactersTab';
import { ExportTab } from './renderer/components/ExportTab';
import { PreviewTab } from './renderer/components/PreviewTab';
import { ProjectTab, type PipelineStageState } from './renderer/components/ProjectTab';
import { ScriptTab } from './renderer/components/ScriptTab';
import { studioApi, type ProjectSummary, type SystemCapabilities } from './renderer/services/apiClient';
import { exportProjectVideo, type ExportProgress, type ExportResult } from './renderer/services/exporter';
import {
  checkLocalTtsHealth,
  fetchLocalTtsVoices,
  synthesizeWholeScript,
  type LocalTtsHealth,
  type TtsVoiceOption,
} from './renderer/services/ttsClient';
import { BACKGROUND_IDS, PROP_IDS } from './shared/assets';
import type { Project, Shot } from './shared/schemas';
import { buildTimeline, formatTimecode } from './shared/timeline';

type TabId = 'project' | 'script' | 'characters' | 'preview' | 'export';

const NAV_TABS: ReadonlyArray<{ id: TabId; label: string }> = [
  { id: 'project', label: 'Dự án' },
  { id: 'script', label: 'Kịch bản' },
  { id: 'characters', label: 'Nhân vật' },
  { id: 'preview', label: 'Xem trước' },
  { id: 'export', label: 'Xuất video' },
];

function createInitialStages(): PipelineStageState[] {
  return [
    { id: 'script', label: 'Sinh kịch bản Gemini', status: 'pending', detail: '' },
    { id: 'validate', label: 'Kiểm tra thư viện & schema', status: 'pending', detail: '' },
    { id: 'tts', label: 'Tổng hợp giọng đọc (VieNeu / Dự phòng)', status: 'pending', detail: '' },
    { id: 'timeline', label: 'Dựng Timeline & đảm bảo ≥ 60 giây', status: 'pending', detail: '' },
    { id: 'render', label: 'Kết xuất khung hình tất định & Trộn âm', status: 'pending', detail: '' },
    { id: 'qa', label: 'Kiểm thử chất lượng (QA Report)', status: 'pending', detail: '' },
  ];
}

export default function App() {
  const [activeTab, setActiveTab] = useState<TabId>('project');
  const [projects, setProjects] = useState<ProjectSummary[]>([]);
  const [project, setProject] = useState<Project | null>(null);
  const [loadingInit, setLoadingInit] = useState(true);
  const [initError, setInitError] = useState<string | null>(null);
  const [capabilities, setCapabilities] = useState<SystemCapabilities | null>(null);

  const [localTtsHealth, setLocalTtsHealth] = useState<LocalTtsHealth | null>(null);
  const [localVoices, setLocalVoices] = useState<TtsVoiceOption[]>([]);
  const [checkingTts, setCheckingTts] = useState(false);

  const [toast, setToast] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [ttsProgress, setTtsProgress] = useState<{ done: number; total: number; label: string } | null>(null);

  // Trạng thái xuất video & pipeline một nút bấm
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

  const showToast = useCallback((type: 'ok' | 'err', text: string) => {
    setToast({ type, text });
    window.setTimeout(() => {
      setToast((curr) => (curr?.text === text ? null : curr));
    }, 4000);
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

  // Tải danh sách dự án + năng lực hệ thống khi mở ứng dụng
  useEffect(() => {
    let alive = true;
    async function bootstrap() {
      try {
        const [caps, list] = await Promise.all([studioApi.getCapabilities(), studioApi.listProjects()]);
        if (!alive) return;
        setCapabilities(caps);
        setProjects(list);

        if (list.length > 0) {
          const opened = await studioApi.openProject(list[0]!.id);
          if (!alive) return;
          setProject(opened);
          refreshLocalTts(opened.settings.ttsBaseUrl);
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
      if (!target) throw new Error('Không có dự án đang mở.');
      const saved = await studioApi.saveProject(target);
      setProject(saved);
      const list = await studioApi.listProjects();
      setProjects(list);
      showToast('ok', `Đã lưu dự án "${saved.name}" vào thư mục cục bộ.`);
      return saved;
    },
    [showToast],
  );

  const handleSelectProject = async (id: string) => {
    try {
      const opened = await studioApi.openProject(id);
      setProject(opened);
      setExportResult(null);
      setPipelineStages(createInitialStages());
      setPipelineError(null);
      refreshLocalTts(opened.settings.ttsBaseUrl);
    } catch (err) {
      showToast('err', (err as Error).message);
    }
  };

  const handleCreateProject = async (name: string, topic: string) => {
    try {
      const created = await studioApi.createProject(name, topic);
      setProject(created);
      setProjects(await studioApi.listProjects());
      showToast('ok', `Đã tạo dự án mới "${created.name}".`);
    } catch (err) {
      showToast('err', (err as Error).message);
    }
  };

  const handleDuplicateProject = async (id: string, name: string) => {
    try {
      const copy = await studioApi.duplicateProject(id, name);
      setProject(copy);
      setProjects(await studioApi.listProjects());
      showToast('ok', `Đã nhân bản thành "${copy.name}".`);
    } catch (err) {
      showToast('err', (err as Error).message);
    }
  };

  const handleDeleteProject = async (id: string) => {
    try {
      await studioApi.deleteProject(id);
      const list = await studioApi.listProjects();
      setProjects(list);
      if (project?.id === id && list.length > 0) {
        setProject(await studioApi.openProject(list[0]!.id));
      }
      showToast('ok', 'Đã xóa dự án.');
    } catch (err) {
      showToast('err', (err as Error).message);
    }
  };

  const handleCancelActive = () => {
    abortRef.current?.abort();
  };

  const handleGenerateScript = async (topic: string, shotCount: number) => {
    if (!project) return;
    const controller = new AbortController();
    abortRef.current = controller;
    setBusyAction('Đang sinh kịch bản Gemini');
    try {
      const computedTargetSeconds = Math.max(62, Math.min(240, shotCount * 6));
      const res = await studioApi.generateScript(
        {
          topic,
          shotCount,
          characters: project.characters,
          targetSeconds: computedTargetSeconds,
          model: project.settings.geminiModel,
        },
        controller.signal,
      );
      const nextProject: Project = {
        ...project,
        script: res.script,
        audioMap: {},
      };
      await saveProjectNow(nextProject);
      showToast(
        'ok',
        `Gemini đã sinh ${res.script.shots.length} cảnh hợp lệ (thử ${res.attempts} lần).`,
      );
    } catch (err) {
      showToast('err', (err as Error).message);
    } finally {
      setBusyAction(null);
      abortRef.current = null;
    }
  };

  const handleExtendWithGemini = async (deficitSeconds: number) => {
    if (!project) return;
    const controller = new AbortController();
    abortRef.current = controller;
    setBusyAction('Đang mở rộng kịch bản');
    try {
      const extended = await studioApi.extendScript(
        {
          script: project.script,
          characters: project.characters,
          deficitSeconds,
          model: project.settings.geminiModel,
        },
        controller.signal,
      );
      await saveProjectNow({ ...project, script: extended });
      showToast('ok', `Đã mở rộng kịch bản lên ${extended.shots.length} cảnh.`);
    } catch (err) {
      showToast('err', (err as Error).message);
    } finally {
      setBusyAction(null);
      abortRef.current = null;
    }
  };

  const handleAddBrollPause = () => {
    if (!project) return;
    const nextCode = `SH${String(project.script.shots.length + 1).padStart(3, '0')}`;
    const firstChar = project.characters[0]?.id ?? 'minh-nv';
    const brollShot: Shot = {
      id: nextCode,
      title: 'Cảnh nhấn mạnh & suy ngẫm (B-roll)',
      backgroundId: 'apartment',
      characters: [
        { characterId: firstChar, slot: 'center', facing: 'right', initialPose: 'think', initialEmotion: 'thinking' },
      ],
      props: [
        { propId: 'calculator', layer: 'mid', x: 260, y: 840, scale: 1.0, motion: 'float', startAtMs: 0 },
        { propId: 'house-model', layer: 'mid', x: 800, y: 840, scale: 1.1, motion: 'pulse', startAtMs: 0 },
      ],
      lines: [
        {
          speaker: firstChar,
          text: 'Hãy dừng lại một nhịp để nhìn lại con số tài chính của chính bạn và đặt mục tiêu từng bước thật rõ ràng nhé.',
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

  // Pipeline tự động một nút bấm đầy đủ 6 chặng + tự mở rộng nếu dưới 60s + Resume từ bước lỗi
  const handleRunPipeline = async (
    startFromStageId?: string,
    overrideTopic?: string,
    overrideShotCount?: number,
  ) => {
    const current = projectRef.current;
    if (!current) return;

    const controller = new AbortController();
    abortRef.current = controller;
    setPipelineRunning(true);
    setPipelineError(null);

    const stageOrder = ['script', 'validate', 'tts', 'timeline', 'render', 'qa'];
    const startIdx = startFromStageId ? Math.max(0, stageOrder.indexOf(startFromStageId)) : 0;

    const setStage = (id: string, status: PipelineStageState['status'], detail: string) => {
      setPipelineStages((prev) => prev.map((s) => (s.id === id ? { ...s, status, detail } : s)));
    };

    if (startIdx === 0) {
      setPipelineStages(createInitialStages());
    }

    let working: Project = {
      ...current,
      script: {
        ...current.script,
        meta: {
          ...current.script.meta,
          topic: overrideTopic?.trim() || current.script.meta.topic,
        },
      },
    };
    let activeStageId = stageOrder[startIdx]!;

    try {
      // Chặng 1: Sinh kịch bản Gemini
      if (startIdx <= 0) {
        activeStageId = 'script';
        setStage('script', 'running', 'Đang gọi Gemini viết kịch bản có cấu trúc...');
        const targetShotCount = Math.max(4, Math.min(30, overrideShotCount ?? Math.max(7, working.script.shots.length)));
        const computedTargetSeconds = Math.max(62, Math.min(240, targetShotCount * 6));
        const gen = await studioApi.generateScript(
          {
            topic: working.script.meta.topic,
            shotCount: targetShotCount,
            characters: working.characters,
            targetSeconds: computedTargetSeconds,
            model: working.settings.geminiModel,
          },
          controller.signal,
        );
        working = await studioApi.saveProject({ ...working, script: gen.script, audioMap: {} });
        setProject(working);
        setStage('script', 'done', `${gen.script.shots.length} cảnh · thử ${gen.attempts} lần`);
      }

      // Chặng 2: Kiểm tra thư viện tài nguyên
      if (startIdx <= 1) {
        activeStageId = 'validate';
        setStage('validate', 'running', 'Đối chiếu mã bối cảnh, đạo cụ và nhân vật...');
        const bgSet = new Set(BACKGROUND_IDS);
        const propSet = new Set(PROP_IDS);
        const charSet = new Set(working.characters.map((c) => c.id));
        for (const sh of working.script.shots) {
          if (!bgSet.has(sh.backgroundId)) throw new Error(`Bối cảnh không tồn tại: ${sh.backgroundId}`);
          for (const pr of sh.props) {
            if (!propSet.has(pr.propId)) throw new Error(`Đạo cụ không tồn tại: ${pr.propId}`);
          }
          for (const ln of sh.lines) {
            if (!charSet.has(ln.speaker)) throw new Error(`Người nói không tồn tại: ${ln.speaker}`);
          }
        }
        setStage('validate', 'done', 'Tất cả ID tài nguyên hợp lệ');
      }

      // Chặng 3: Tổng hợp giọng nói (VieNeu local ưu tiên -> Gemini TTS dự phòng)
      if (startIdx <= 2) {
        activeStageId = 'tts';
        setStage('tts', 'running', 'Đang đọc từng câu thoại và đo thời lượng WAV...');
        const ttsRes = await synthesizeWholeScript({
          project: working,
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

      // Chặng 4: Dựng Timeline & tự động mở rộng nếu tổng thời lượng thực dưới 60 giây (tối đa 1 lượt mở rộng tự động)
      let computedTimeline = buildTimeline(working.script, working.audioMap, working.settings);
      if (startIdx <= 3) {
        activeStageId = 'timeline';
        setStage('timeline', 'running', 'Tính mốc thời gian chính xác từ header WAV...');
        if (computedTimeline.totalDurationMs < 60000) {
          const deficitSec = Math.ceil((60000 - computedTimeline.totalDurationMs) / 1000) + 4;
          setStage('timeline', 'running', `Đang mở rộng thêm ~${deficitSec}s để đạt tối thiểu 60s...`);
          const extended = await studioApi.extendScript(
            {
              script: working.script,
              characters: working.characters,
              deficitSeconds: deficitSec,
              model: working.settings.geminiModel,
            },
            controller.signal,
          );
          working = await studioApi.saveProject({ ...working, script: extended });
          setProject(working);

          // Tổng hợp TTS cho các câu mới mở rộng (câu cũ dùng lại cache!)
          const ttsMore = await synthesizeWholeScript({
            project: working,
            signal: controller.signal,
            onProgress: (p) => setStage('timeline', 'running', `Đọc phần mở rộng (${p.done}/${p.total})`),
          });
          working = await studioApi.saveProject({ ...working, audioMap: ttsMore.audioMap });
          setProject(working);
          computedTimeline = buildTimeline(working.script, working.audioMap, working.settings);
        }
        setStage(
          'timeline',
          'done',
          `${formatTimecode(computedTimeline.totalDurationMs)} · ${computedTimeline.totalFrames} khung`,
        );
      }

      // Chặng 5 & 6: Kết xuất khung hình tất định, trộn âm, ghép video & QA
      if (startIdx <= 5) {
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

  if (loadingInit) {
    return (
      <div className="min-h-screen bg-[#0B0E14] flex items-center justify-center text-sm text-[#94A3B8]">
        Đang khởi động Cartoon Studio và nạp dự án cục bộ...
      </div>
    );
  }

  if (initError || !project || !timeline) {
    return (
      <div className="min-h-screen bg-[#0B0E14] flex items-center justify-center p-6">
        <div className="max-w-md bg-[#151A26] border border-[#7F1D1D] rounded-lg p-6 space-y-3">
          <h1 className="text-base font-semibold text-[#FCA5A5]">Không thể nạp Cartoon Studio</h1>
          <p className="text-xs text-[#CBD5E1]">{initError ?? 'Dữ liệu dự án chưa sẵn sàng.'}</p>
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
      {/* Thanh điều hướng trên cùng: 3 vùng 1 hàng chuẩn trên desktop, tách thanh tab mượt gọn trên mobile */}
      <header className="sticky top-0 z-30 bg-[#0F131C]/95 backdrop-blur border-b border-[#232B3D]">
        <div className="w-full max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 h-12 md:h-14 flex items-center justify-between gap-4 md:gap-8">
          <span className="text-base font-bold tracking-tight text-[#F1F5F9] whitespace-nowrap shrink-0">
            Cartoon Studio
          </span>

          <nav className="hidden md:flex items-center gap-6 lg:gap-7">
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

          <div className="flex items-center shrink-0">
            <button
              type="button"
              disabled={pipelineRunning}
              onClick={() => {
                setActiveTab('project');
                handleRunPipeline().catch(() => {});
              }}
              className="px-3.5 sm:px-4 py-1.5 sm:py-2 text-xs font-semibold bg-[#3B82F6] hover:bg-[#2563EB] disabled:opacity-50 text-white rounded-md transition-colors whitespace-nowrap shrink-0"
            >
              {pipelineRunning ? 'Đang tạo video...' : 'Tạo video ngay'}
            </button>
          </div>
        </div>

        {/* Thanh chuyển tab một hàng mượt trên màn hình nhỏ (< md), tổng chiều cao sticky vẫn < 15% viewport */}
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
        {activeTab === 'project' && (
          <ProjectTab
            project={project}
            timeline={timeline}
            projects={projects}
            capabilities={capabilities}
            localTtsHealth={localTtsHealth}
            localVoices={localVoices}
            checkingTts={checkingTts}
            pipelineRunning={pipelineRunning}
            pipelineStages={pipelineStages}
            pipelineError={pipelineError}
            lastOutput={exportResult}
            onSelectProject={handleSelectProject}
            onCreateProject={handleCreateProject}
            onDuplicateProject={handleDuplicateProject}
            onDeleteProject={handleDeleteProject}
            onUpdateProject={updateProject}
            onCheckLocalTts={() => refreshLocalTts(project.settings.ttsBaseUrl)}
            onRunPipeline={handleRunPipeline}
            onCancelPipeline={handleCancelActive}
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
            onGenerateScript={handleGenerateScript}
            onExtendWithGemini={handleExtendWithGemini}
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
            busyAction={busyAction}
            onUpdateProject={updateProject}
            onExtendWithGemini={handleExtendWithGemini}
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
