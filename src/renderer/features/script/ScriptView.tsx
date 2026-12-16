import {
  AlertTriangle,
  ArrowDown,
  ArrowUp,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Code2,
  Copy,
  FileText,
  GripVertical,
  List,
  Plus,
  Redo2,
  Search,
  ShieldCheck,
  Sparkles,
  Undo2,
  UploadCloud,
  Volume2,
  Wand2,
  XCircle,
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { ProductionPack } from '../../../packs';
import { getBuiltin3DSceneById } from '../../lib/sceneCatalog';
import { DEFAULT_PROJECT_STYLE, type Character, type Project, type Script, type Shot } from '../../../shared/schemas';
import { parseAndValidateScriptJson } from '../../../shared/scriptSpec';
import { buildTimeline, makeLineKey } from '../../../shared/timeline';
import { normalizeProjectStyleConfig, SAMPLE_SCRIPTS_V32, syncSettingsWithStyle } from '../../../styles';
import { VI } from '../../i18n/vi';
import {
  mapRuntimeErrorToFriendly,
  mapValidationIssueToFriendly,
  type ErrorTargetSection,
} from '../../lib/errorMapper';
import { formatDurationVietnamese } from '../../lib/formatters';
import { canRedo, canUndo, createHistoryStack, pushHistory, redoHistory, undoHistory } from '../../lib/history';
import { studioApi, type PackContextResponse } from '../../services/apiClient';
import { getVoiceDisplayLabel, synthesizeSingleLine, type TtsVoiceOption } from '../../services/ttsClient';
import {
  BottomSheet,
  Button,
  ConfirmDialog,
  Dialog,
  Drawer,
  EmptyState,
  FormField,
  IconButton,
  Input,
  SegmentedControl,
  Select,
  StatusPill,
  Tabs,
  Textarea,
} from '../../ui';
import { buildCombinedAgentBundle } from '../launcher/PackSkillModal';
import { ClaimsDialog } from './ClaimsDialog';
import { ScriptCharacterVoicesPanel } from './ScriptCharacterVoicesPanel';
import { ScriptImportReviewModal } from './ScriptImportReviewModal';
import { ShotDetailEditor } from './ShotDetailEditor';

const NARRATIVE_STRUCTURES = [
  { value: 'hook-problem-solution-cta', label: 'Hook 3s -> Vấn đề -> Giải pháp -> Kêu gọi đăng ký' },
  { value: 'myth-vs-fact', label: 'Lầm tưởng vs Sự thật (Explainer sắc nét)' },
  { value: 'story-turning-point', label: 'Kể chuyện cao trào -> Bước ngoặt -> Bài học' },
  { value: 'top-list-countdown', label: 'Danh sách 3–5 điểm cốt lõi (Nhịp nhanh)' },
] as const;

export interface ScriptViewProps {
  project: Project;
  activePack: ProductionPack;
  activePackContext?: PackContextResponse | null;
  stepWarnings?: readonly string[];
  localVoices: readonly TtsVoiceOption[];
  ttsProgress: { done: number; total: number; label: string } | null;
  focusTarget?: { shotId?: string; section?: ErrorTargetSection; nonce?: number } | null;
  onUpdateProject: (updater: (prev: Project) => Project) => void;
  onSynthesizeAll: () => void;
  onOpenAssetsStudio?: (subTab: 'characters' | 'backgrounds' | 'props') => void;
  onNotify: (tone: 'success' | 'error' | 'warning' | 'info', message: string) => void;
}

export function ScriptView({
  project,
  activePack,
  activePackContext,
  stepWarnings = [],
  localVoices,
  ttsProgress,
  focusTarget,
  onUpdateProject,
  onSynthesizeAll,
  onOpenAssetsStudio,
  onNotify,
}: ScriptViewProps) {
  const [mode, setMode] = useState<'form' | 'json'>('form');
  const [selectedShotId, setSelectedShotId] = useState<string>(() => project.script.shots[0]?.id ?? '');
  const [searchQuery, setSearchQuery] = useState('');
  const [filterMode, setFilterMode] = useState<'all' | 'warn'>('all');
  const [mobileListOpen, setMobileListOpen] = useState(false);
  const [tabletDrawerOpen, setTabletDrawerOpen] = useState(false);
  const [claimsOpen, setClaimsOpen] = useState(false);
  const [samplesOpen, setSamplesOpen] = useState(false);
  const [importModalOpen, setImportModalOpen] = useState(false);
  const [aiPromptModalOpen, setAiPromptModalOpen] = useState(false);
  const [aiTopic, setAiTopic] = useState(() => project.script.meta.topic || '');
  const [aiStructure, setAiStructure] = useState<string>(NARRATIVE_STRUCTURES[0].value);
  const [warningsExpanded, setWarningsExpanded] = useState(false);
  const [copiedSkillBundle, setCopiedSkillBundle] = useState(false);
  const [pendingDeleteShotId, setPendingDeleteShotId] = useState<string | null>(null);
  const [synthesizingKey, setSynthesizingKey] = useState<string | null>(null);
  const [previewingCharacterId, setPreviewingCharacterId] = useState<string | null>(null);
  const [dragIndex, setDragIndex] = useState<number | null>(null);

  // Undo/Redo stack cục bộ đồng bộ với project.script
  const [history, setHistory] = useState(() => createHistoryStack<Script>(project.script, 40));
  const lastCommittedRef = useRef<Script>(project.script);
  const shotListScrollRef = useRef<HTMLDivElement | null>(null);
  const detailScrollRef = useRef<HTMLDivElement | null>(null);
  const previewAudioRef = useRef<HTMLAudioElement | null>(null);

  useEffect(() => {
    return () => {
      if (previewAudioRef.current) {
        previewAudioRef.current.pause();
        previewAudioRef.current = null;
      }
    };
  }, []);

  useEffect(() => {
    if (project.script !== lastCommittedRef.current) {
      lastCommittedRef.current = project.script;
      setHistory(createHistoryStack(project.script, 40));
    }
  }, [project.script]);

  const commitScript = useCallback(
    (nextScript: Script) => {
      lastCommittedRef.current = nextScript;
      setHistory((prev) => pushHistory(prev, nextScript));
      onUpdateProject((prev) => {
        // Loại bỏ tệp âm thanh cũ cho các câu thoại đã đổi người nói, đổi nội dung hoặc bị xóa
        const prevShotById = new Map(prev.script.shots.map((s) => [s.id, s]));
        const nextAudioMap: typeof prev.audioMap = {};
        for (const shot of nextScript.shots) {
          const prevShot = prevShotById.get(shot.id);
          shot.lines.forEach((line, idx) => {
            const key = makeLineKey(shot.id, idx);
            const prevLine = prevShot?.lines[idx];
            if (
              prev.audioMap[key] &&
              prevLine &&
              prevLine.speaker === line.speaker &&
              prevLine.text.trim() === line.text.trim()
            ) {
              nextAudioMap[key] = prev.audioMap[key]!;
            }
          });
        }
        const prevTopic = prev.script.meta.topic.trim();
        const nextTopic = nextScript.meta.topic.trim();
        const nextName =
          nextTopic && (!prev.name.trim() || prev.name.trim() === prevTopic) ? nextTopic : prev.name;
        return { ...prev, name: nextName, script: nextScript, audioMap: nextAudioMap };
      });
    },
    [onUpdateProject],
  );

  const handleUndo = useCallback(() => {
    setHistory((prev) => {
      if (!canUndo(prev)) return prev;
      const next = undoHistory(prev);
      lastCommittedRef.current = next.present;
      onUpdateProject((p) => ({ ...p, script: next.present }));
      return next;
    });
  }, [onUpdateProject]);

  const handleRedo = useCallback(() => {
    setHistory((prev) => {
      if (!canRedo(prev)) return prev;
      const next = redoHistory(prev);
      lastCommittedRef.current = next.present;
      onUpdateProject((p) => ({ ...p, script: next.present }));
      return next;
    });
  }, [onUpdateProject]);

  // Ctrl+Z / Ctrl+Shift+Z khi ở màn Kịch bản
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable)) {
        return;
      }
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') {
        e.preventDefault();
        if (e.shiftKey) handleRedo();
        else handleUndo();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [handleUndo, handleRedo]);

  // JSON nâng cao hai chiều
  const [rawJson, setRawJson] = useState(() => JSON.stringify(project.script, null, 2));
  const [jsonDirty, setJsonDirty] = useState(false);

  useEffect(() => {
    if (!jsonDirty) {
      setRawJson(JSON.stringify(project.script, null, 2));
    }
  }, [project.script, jsonDirty]);

  const liveJsonValidation = useMemo(() => {
    if (mode !== 'json') return null;
    return parseAndValidateScriptJson(rawJson, project);
  }, [mode, rawJson, project]);

  // Nhận focusTarget từ các màn hình khác ("Đến chỗ lỗi")
  useEffect(() => {
    if (!focusTarget) return;
    if (focusTarget.section === 'json') {
      setMode('json');
      return;
    }
    if (focusTarget.section === 'claims') {
      setClaimsOpen(true);
      return;
    }
    setMode('form');
    if (focusTarget.shotId && project.script.shots.some((s) => s.id === focusTarget.shotId)) {
      setSelectedShotId(focusTarget.shotId);
    }
  }, [focusTarget, project.script.shots]);

  // Bảo đảm luôn chọn 1 cảnh hợp lệ
  useEffect(() => {
    if (project.script.shots.length > 0 && !project.script.shots.some((s) => s.id === selectedShotId)) {
      setSelectedShotId(project.script.shots[0]!.id);
    }
  }, [project.script.shots, selectedShotId]);

  // Khi đổi cảnh đang sửa, chỉ đưa khung chi tiết về đầu mà không làm nhảy trang
  useEffect(() => {
    detailScrollRef.current?.scrollTo({ top: 0 });
  }, [selectedShotId]);

  const timeline = useMemo(
    () => buildTimeline(project.script, project.audioMap, project.settings),
    [project.script, project.audioMap, project.settings],
  );

  const shotDurationMap = useMemo(() => {
    const map = new Map<string, number>();
    for (const s of timeline.shots) {
      map.set(s.shotId, s.durationMs);
    }
    return map;
  }, [timeline.shots]);

  const charIdSet = useMemo(() => new Set(project.characters.map((c) => c.id)), [project.characters]);

  const getShotWarningCount = useCallback(
    (shot: Shot): number => {
      let count = 0;
      if (shot.lines.length === 0) count += 1;
      shot.lines.forEach((l, idx) => {
        if (!l.text.trim()) count += 1;
        if (!charIdSet.has(l.speaker)) count += 1;
        if (!project.audioMap[makeLineKey(shot.id, idx)]) count += 1;
      });
      return count;
    },
    [charIdSet, project.audioMap],
  );

  const filteredShots = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return project.script.shots.filter((shot) => {
      if (filterMode === 'warn' && getShotWarningCount(shot) === 0) return false;
      if (!q) return true;
      return (
        shot.id.toLowerCase().includes(q) ||
        (shot.title ?? '').toLowerCase().includes(q) ||
        shot.lines.some((l) => l.text.toLowerCase().includes(q))
      );
    });
  }, [project.script.shots, searchQuery, filterMode, getShotWarningCount]);

  const selectedShot = project.script.shots.find((s) => s.id === selectedShotId) ?? project.script.shots[0] ?? null;
  const unverifiedClaims = (project.script.claims ?? []).filter((c) => !c.verified).length;

  const addNewShot = () => {
    const nextNum = project.script.shots.length + 1;
    let id = `SH${String(nextNum).padStart(3, '0')}`;
    const existing = new Set(project.script.shots.map((s) => s.id));
    let n = nextNum;
    while (existing.has(id)) {
      n += 1;
      id = `SH${String(n).padStart(3, '0')}`;
    }
    const newShot: Shot = {
      id,
      title: `Cảnh mới ${id}`,
      backgroundId: 'living-room',
      characters: project.characters[0]
        ? [
            {
              characterId: project.characters[0].id,
              slot: 'center',
              facing: 'right',
              initialPose: 'talk',
              initialEmotion: 'neutral',
              scale: 1,
              motion: 'none',
              startAtMs: 0,
            },
          ]
        : [],
      props: [],
      lines: [
        {
          speaker: project.characters[0]?.id ?? 'minh-nv',
          text: 'Nhập lời thoại cho cảnh mới tại đây.',
          emotion: 'neutral',
          pose: 'talk',
        },
      ],
      camera: 'static',
      transition: 'fade',
    };
    commitScript({ ...project.script, shots: [...project.script.shots, newShot] });
    setSelectedShotId(newShot.id);
    setMode('form');
    requestAnimationFrame(() => {
      const el = shotListScrollRef.current;
      if (el) el.scrollTo({ top: el.scrollHeight, behavior: 'smooth' });
    });
  };

  const duplicateShot = (shot: Shot) => {
    const existing = new Set(project.script.shots.map((s) => s.id));
    let n = project.script.shots.length + 1;
    let id = `SH${String(n).padStart(3, '0')}`;
    while (existing.has(id)) {
      n += 1;
      id = `SH${String(n).padStart(3, '0')}`;
    }
    const clone: Shot = {
      ...(JSON.parse(JSON.stringify(shot)) as Shot),
      id,
      title: `${shot.title} (bản sao)`,
    };
    const idx = project.script.shots.findIndex((s) => s.id === shot.id);
    const nextShots = [...project.script.shots];
    nextShots.splice(idx + 1, 0, clone);
    commitScript({ ...project.script, shots: nextShots });
    setSelectedShotId(clone.id);
    onNotify('success', `Đã nhân đôi thành ${clone.id}.`);
  };

  const moveShot = (fromIdx: number, toIdx: number) => {
    if (toIdx < 0 || toIdx >= project.script.shots.length || fromIdx === toIdx) return;
    const nextShots = [...project.script.shots];
    const [moved] = nextShots.splice(fromIdx, 1);
    if (!moved) return;
    nextShots.splice(toIdx, 0, moved);
    commitScript({ ...project.script, shots: nextShots });
  };

  const confirmDeleteShot = () => {
    if (!pendingDeleteShotId) return;
    const nextShots = project.script.shots.filter((s) => s.id !== pendingDeleteShotId);
    commitScript({ ...project.script, shots: nextShots });
    setPendingDeleteShotId(null);
    onNotify('info', 'Đã xóa cảnh (bấm Hoàn tác hoặc Ctrl+Z nếu muốn khôi phục).');
  };

  const handleSynthesizeSingleLine = async (shotId: string, lineIndex: number) => {
    const shot = project.script.shots.find((s) => s.id === shotId);
    const line = shot?.lines[lineIndex];
    if (!shot || !line || !line.text.trim()) {
      onNotify('warning', 'Không thể tạo giọng đọc vì câu thoại đang bỏ trống. Hãy nhập lời thoại trước.');
      return;
    }
    const key = `${shotId}:${lineIndex}`;
    setSynthesizingKey(key);
    try {
      const res = await synthesizeSingleLine({
        project,
        shotId,
        lineIndex,
        text: line.text,
        emotion: line.emotion,
        speakerId: line.speaker,
        localVoices,
      });
      onUpdateProject((prev) => ({
        ...prev,
        audioMap: {
          ...prev.audioMap,
          [makeLineKey(shotId, lineIndex)]: res.meta,
        },
      }));
      onNotify('success', `Đã tạo giọng đọc ${shotId} câu #${lineIndex + 1} (${(res.meta.durationMs / 1000).toFixed(1)}s).`);
    } catch (err) {
      onNotify('error', mapRuntimeErrorToFriendly(err, 'tạo giọng đọc câu thoại').message);
    } finally {
      setSynthesizingKey(null);
    }
  };

  const handleChangeCharacterVoice = useCallback(
    (characterId: string, nextVoiceId: string) => {
      const targetChar = project.characters.find((c) => c.id === characterId);
      if (!targetChar || targetChar.voiceId === nextVoiceId) return;

      onUpdateProject((prev) => {
        const nextCharacters = prev.characters.map((c) =>
          c.id === characterId ? { ...c, voiceId: nextVoiceId } : c,
        );
        const nextAudioMap = { ...prev.audioMap };
        for (const shot of prev.script.shots) {
          shot.lines.forEach((line, idx) => {
            if (line.speaker === characterId) {
              delete nextAudioMap[makeLineKey(shot.id, idx)];
            }
          });
        }
        return { ...prev, characters: nextCharacters, audioMap: nextAudioMap };
      });

      const voiceLabel =
        nextVoiceId === 'auto' ? 'Tự động theo giới tính' : getVoiceDisplayLabel(nextVoiceId, localVoices);
      onNotify(
        'success',
        `Đã đổi giọng cho "${targetChar.name}" sang ${voiceLabel}. Bấm Nghe thử hoặc Tạo giọng đọc để cập nhật WAV.`,
      );
    },
    [project.characters, localVoices, onUpdateProject, onNotify],
  );

  const handlePreviewCharacterVoice = useCallback(
    async (characterId: string) => {
      let targetShotId: string | null = null;
      let targetLineIndex = -1;
      let targetLine: Shot['lines'][number] | null = null;

      for (const shot of project.script.shots) {
        const idx = shot.lines.findIndex((l) => l.speaker === characterId && l.text.trim().length > 0);
        if (idx >= 0) {
          targetShotId = shot.id;
          targetLineIndex = idx;
          targetLine = shot.lines[idx]!;
          break;
        }
      }

      const speakerChar = project.characters.find((c) => c.id === characterId);
      if (!targetShotId || targetLineIndex < 0 || !targetLine) {
        onNotify('warning', `"${speakerChar?.name ?? characterId}" chưa có câu thoại nào trong kịch bản để nghe thử.`);
        return;
      }

      const playWavFile = (fileName: string) => {
        if (previewAudioRef.current) {
          previewAudioRef.current.pause();
        }
        const audio = new Audio(studioApi.audioUrl(project.id, fileName));
        previewAudioRef.current = audio;
        void audio.play().catch(() => {});
      };

      const existingMeta = project.audioMap[makeLineKey(targetShotId, targetLineIndex)];
      if (existingMeta) {
        playWavFile(existingMeta.fileName);
        return;
      }

      setPreviewingCharacterId(characterId);
      try {
        const res = await synthesizeSingleLine({
          project,
          shotId: targetShotId,
          lineIndex: targetLineIndex,
          text: targetLine.text,
          emotion: targetLine.emotion,
          speakerId: characterId,
          localVoices,
        });
        onUpdateProject((prev) => ({
          ...prev,
          audioMap: {
            ...prev.audioMap,
            [makeLineKey(targetShotId!, targetLineIndex)]: res.meta,
          },
        }));
        playWavFile(res.meta.fileName);
      } catch (err) {
        onNotify('error', mapRuntimeErrorToFriendly(err, 'nghe thử giọng đọc nhân vật').message);
      } finally {
        setPreviewingCharacterId(null);
      }
    },
    [project, localVoices, onUpdateProject, onNotify],
  );

  const handleLoadSample = (sampleId: string) => {
    const sample = SAMPLE_SCRIPTS_V32.find((s) => s.id === sampleId);
    if (!sample) return;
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
    lastCommittedRef.current = clonedScript;
    setHistory((prev) => pushHistory(prev, clonedScript));
    onUpdateProject((prev) => {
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
        characters: nextCharacters,
        style: nextStyle,
        settings: syncSettingsWithStyle(prev.settings, nextStyle),
        script: clonedScript,
      };
    });
    setSelectedShotId(clonedScript.shots[0]?.id ?? '');
    setSamplesOpen(false);
    onNotify('success', `Đã nạp kịch bản mẫu "${sample.title}" (${clonedScript.shots.length} cảnh).`);
  };

  const applyRawJsonToForm = () => {
    const res = parseAndValidateScriptJson(rawJson, project);
    if (!res.ok || !res.script) {
      onNotify('error', 'Không thể áp dụng JSON vì vẫn còn lỗi kiểm duyệt. Hãy xem danh sách lỗi bên cạnh.');
      return;
    }
    const nextScript = res.script;
    lastCommittedRef.current = nextScript;
    setHistory((prev) => pushHistory(prev, nextScript));
    onUpdateProject((prev) => {
      if (nextScript.style) {
        const nextStyle = normalizeProjectStyleConfig(nextScript.style);
        return {
          ...prev,
          style: nextStyle,
          settings: syncSettingsWithStyle(prev.settings, nextStyle),
          script: nextScript,
        };
      }
      return {
        ...prev,
        script: nextScript,
      };
    });
    setJsonDirty(false);
    setMode('form');
    onNotify('success', `Đã đồng bộ ${nextScript.shots.length} cảnh từ JSON nâng cao sang biểu mẫu.`);
  };

  const handleCopySkillBundle = async () => {
    try {
      const ctx = activePackContext ?? (await studioApi.getPackContext(activePack.id));
      await navigator.clipboard.writeText(buildCombinedAgentBundle(ctx));
      setCopiedSkillBundle(true);
      setTimeout(() => setCopiedSkillBundle(false), 2000);
      onNotify(
        'success',
        `Đã sao chép Skill + Danh mục tài sản sống (${ctx.assetCatalog.scenes.length} bối cảnh, ${ctx.assetCatalog.props.length} đạo cụ) cho Agent.`,
      );
    } catch {
      onNotify('error', 'Không thể lấy hoặc sao chép gói Skill + Tài sản của gói này.');
    }
  };

  const handleCopyTopicPromptForAgent = async () => {
    try {
      const ctx = activePackContext ?? (await studioApi.getPackContext(activePack.id));
      const structureLabel =
        NARRATIVE_STRUCTURES.find((s) => s.value === aiStructure)?.label ?? aiStructure;
      const prompt = [
        `Hãy viết kịch bản video hoàn chỉnh theo chuẩn \`.vscript.md\` cho gói **${activePack.meta.name}** (\`${activePack.id}\`).`,
        `- **Chủ đề:** ${aiTopic.trim() || '(Chưa nhập — hãy gợi ý 1 chủ đề hấp dẫn)'}`,
        `- **Cấu trúc kể chuyện:** ${structureLabel}`,
        `- **Tỷ lệ khung hình:** ${activePack.meta.defaultAspectRatio}`,
        '- **Yêu cầu bắt buộc:** Trả về nguyên khối `.vscript.md` hợp lệ, dùng đúng mã scene/prop/pose/mood có trong Danh mục tài sản dưới đây, tốc độ lời thoại 120–170 từ/phút, có câu mở đầu thu hút và lời kết đăng ký kênh.',
        '',
        buildCombinedAgentBundle(ctx),
      ].join('\n');
      await navigator.clipboard.writeText(prompt);
      onNotify('success', 'Đã sao chép Prompt tạo kịch bản hoàn chỉnh. Dán cho Agent rồi nạp kết quả lại đây.');
      setAiPromptModalOpen(false);
    } catch {
      onNotify('error', 'Không thể sao chép Prompt tạo kịch bản.');
    }
  };

  const handleConfirmManualImport = (payload: {
    script: Script;
    characters: Character[];
    sourceVscript: string;
    format: 'vscript-md' | 'legacy-json';
  }) => {
    lastCommittedRef.current = payload.script;
    setHistory((prev) => pushHistory(prev, payload.script));
    onUpdateProject((prev) => {
      const nextTopic = payload.script.meta.topic.trim();
      return {
        ...prev,
        name: nextTopic || prev.name,
        packId: activePack.id,
        packVersion: activePack.version,
        sourceVscript: payload.sourceVscript,
        characters: payload.characters.length > 0 ? payload.characters : prev.characters,
        script: payload.script,
        audioMap: {},
      };
    });
    setSelectedShotId(payload.script.shots[0]?.id ?? '');
    setMode('form');
    onNotify(
      'success',
      `Đã nạp kịch bản (${payload.format === 'vscript-md' ? '.vscript.md' : 'JSON'}): ${payload.script.shots.length} cảnh.`,
    );
  };

  const renderShotListHeader = (onPicked?: () => void) => (
    <div className="space-y-2">
      <div className="flex items-center gap-2 min-w-0">
        <div className="relative flex-1 min-w-0">
          <Search className="w-4 h-4 text-text-subtle absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <Input
            aria-label="Tìm cảnh theo mã hoặc lời thoại"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Tìm cảnh hoặc lời thoại..."
            className="pl-9"
          />
        </div>
        <Button
          variant="primary"
          size="sm"
          className="shrink-0 whitespace-nowrap"
          leftIcon={<Plus className="w-3.5 h-3.5" />}
          onClick={() => {
            addNewShot();
            onPicked?.();
          }}
        >
          Thêm
        </Button>
      </div>

      <SegmentedControl
        fullWidth
        size="sm"
        ariaLabel="Lọc danh sách cảnh"
        value={filterMode}
        onChange={setFilterMode}
        options={[
          { value: 'all', label: `Tất cả (${project.script.shots.length})` },
          { value: 'warn', label: 'Cần chú ý' },
        ]}
      />
    </div>
  );

  const renderShotListItems = (onPicked?: () => void) => (
    <ul className="space-y-1.5">
      {filteredShots.map((shot) => {
        const realIndex = project.script.shots.findIndex((s) => s.id === shot.id);
        const active = shot.id === selectedShot?.id;
        const warnCount = getShotWarningCount(shot);
        const bgMeta = getBuiltin3DSceneById(shot.backgroundId);
        const durMs = shotDurationMap.get(shot.id) ?? 0;

        return (
          <li
            key={shot.id}
            draggable
            onDragStart={() => setDragIndex(realIndex)}
            onDragOver={(e) => e.preventDefault()}
            onDrop={() => {
              if (dragIndex !== null && dragIndex !== realIndex) {
                moveShot(dragIndex, realIndex);
              }
              setDragIndex(null);
            }}
            onDragEnd={() => setDragIndex(null)}
            className={[
              'group rounded-[var(--radius-md)] border transition-colors p-2 flex items-start gap-2 min-w-0',
              active
                ? 'bg-primary-soft/70 border-primary/50'
                : 'bg-surface border-border hover:border-border-strong hover:bg-surface-subtle/50',
            ].join(' ')}
          >
            <span
              className="text-text-subtle cursor-grab pt-1 hidden sm:inline-flex shrink-0"
              title="Kéo để đổi thứ tự cảnh"
              aria-hidden="true"
            >
              <GripVertical className="w-3.5 h-3.5" />
            </span>

            {/* Mini thumbnail theo bảng màu bối cảnh */}
            <button
              type="button"
              onClick={() => {
                setSelectedShotId(shot.id);
                onPicked?.();
              }}
              className="flex items-start gap-2.5 flex-1 min-w-0 text-left"
            >
              <span
                className="w-8 h-12 rounded-[4px] border border-border shrink-0 overflow-hidden flex flex-col"
                aria-hidden="true"
              >
                <span className="flex-1" style={{ backgroundColor: bgMeta?.palette.skyTop ?? '#334155' }} />
                <span className="h-4" style={{ backgroundColor: bgMeta?.palette.floor ?? '#1E293B' }} />
              </span>
              <span className="min-w-0 flex-1">
                <span className="flex items-center gap-1.5 flex-wrap">
                  <span className="text-xs font-mono font-bold text-text">{shot.id}</span>
                  <span className="text-[11px] font-mono tabular-nums text-text-muted">
                    {(durMs / 1000).toFixed(1)}s
                  </span>
                  {warnCount > 0 && (
                    <AlertTriangle className="w-3.5 h-3.5 text-warning shrink-0" aria-label={`${warnCount} lưu ý`} />
                  )}
                </span>
                <span className="block text-xs font-medium text-text truncate mt-0.5">{shot.title}</span>
                <span className="block text-[11px] text-text-muted truncate">
                  {shot.lines[0]?.text ?? 'Chưa có lời thoại'}
                </span>
              </span>
            </button>

            {/* Nút đổi thứ tự thân thiện cảm ứng & bàn phím */}
            <div className="flex flex-col gap-0.5 shrink-0">
              <IconButton
                label={`Đưa cảnh ${shot.id} lên trên`}
                size="sm"
                disabled={realIndex <= 0}
                icon={<ArrowUp className="w-3.5 h-3.5" />}
                onClick={() => moveShot(realIndex, realIndex - 1)}
                className="w-7 h-7"
              />
              <IconButton
                label={`Đưa cảnh ${shot.id} xuống dưới`}
                size="sm"
                disabled={realIndex >= project.script.shots.length - 1}
                icon={<ArrowDown className="w-3.5 h-3.5" />}
                onClick={() => moveShot(realIndex, realIndex + 1)}
                className="w-7 h-7"
              />
            </div>
          </li>
        );
      })}
      {filteredShots.length === 0 && (
        <li className="px-3 py-6 text-center text-xs text-text-muted">
          Không tìm thấy cảnh nào khớp bộ lọc hiện tại.
        </li>
      )}
    </ul>
  );

  const renderShotListContent = (onPicked?: () => void) => (
    <div className="space-y-3">
      {renderShotListHeader(onPicked)}
      {renderShotListItems(onPicked)}
    </div>
  );

  return (
    <div className="h-full min-h-0 flex flex-col gap-3 overflow-hidden">
      {/* Toolbar cố định */}
      <div className="shrink-0 flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0">
          <h1 className="text-lg sm:text-xl font-bold tracking-tight text-text truncate">
            Kịch bản · {activePack.meta.shortName}
          </h1>
          <p className="text-xs text-text-muted font-mono tabular-nums mt-0.5 truncate">
            {project.script.shots.length} cảnh · Tổng ước tính {formatDurationVietnamese(timeline.totalDurationMs)}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <Button
            variant="primary"
            size="sm"
            className="whitespace-nowrap"
            leftIcon={<UploadCloud className="w-4 h-4" />}
            onClick={() => setImportModalOpen(true)}
          >
            {VI.app.actions.importScript}
          </Button>

          <Button
            variant="soft"
            size="sm"
            className="whitespace-nowrap"
            leftIcon={
              copiedSkillBundle ? <Check className="w-4 h-4 text-success" /> : <Copy className="w-4 h-4" />
            }
            onClick={() => void handleCopySkillBundle()}
          >
            {copiedSkillBundle ? 'Đã copy gói Agent' : VI.app.actions.copySkillBundle}
          </Button>

          <Button
            variant="secondary"
            size="sm"
            className="whitespace-nowrap"
            leftIcon={<Wand2 className="w-4 h-4" />}
            onClick={() => {
              setAiTopic(project.script.meta.topic || '');
              setAiPromptModalOpen(true);
            }}
          >
            Tạo Prompt AI
          </Button>

          <div className="inline-flex items-center gap-1">
            <IconButton
              label="Hoàn tác (Ctrl+Z)"
              variant="secondary"
              size="sm"
              disabled={!canUndo(history)}
              icon={<Undo2 className="w-4 h-4" />}
              onClick={handleUndo}
            />
            <IconButton
              label="Làm lại (Ctrl+Shift+Z)"
              variant="secondary"
              size="sm"
              disabled={!canRedo(history)}
              icon={<Redo2 className="w-4 h-4" />}
              onClick={handleRedo}
            />
          </div>

          {unverifiedClaims > 0 && (
            <Button
              variant="secondary"
              size="sm"
              leftIcon={<ShieldCheck className="w-4 h-4" />}
              onClick={() => setClaimsOpen(true)}
            >
              Kiểm duyệt ({unverifiedClaims})
            </Button>
          )}

          <Button
            variant="secondary"
            size="sm"
            loading={Boolean(ttsProgress)}
            leftIcon={<Volume2 className="w-4 h-4" />}
            disabled={project.script.shots.length === 0}
            onClick={onSynthesizeAll}
          >
            {ttsProgress ? `${ttsProgress.done}/${ttsProgress.total}` : VI.app.actions.synthesizeAll}
          </Button>
        </div>
      </div>

      {/* Collapsible validation warnings banner (relocated cleanly from old bottom-left sidebar) */}
      {stepWarnings.length > 0 && (
        <div className="shrink-0 rounded-[var(--radius-md)] bg-warning-soft/60 border border-warning/30 overflow-hidden">
          <button
            type="button"
            onClick={() => setWarningsExpanded((v) => !v)}
            className="w-full px-3.5 py-2 flex items-center justify-between gap-2 text-xs font-medium text-warning hover:bg-warning-soft transition-colors"
          >
            <span className="inline-flex items-center gap-2 min-w-0">
              <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
              <span className="truncate">
                {stepWarnings.length} lưu ý kịch bản: {stepWarnings[0]}
              </span>
            </span>
            {warningsExpanded ? (
              <ChevronUp className="w-3.5 h-3.5 shrink-0" />
            ) : (
              <ChevronDown className="w-3.5 h-3.5 shrink-0" />
            )}
          </button>
          {warningsExpanded && (
            <ul className="px-4 pb-2.5 pt-1 text-xs text-text-muted list-disc pl-8 space-y-1 border-t border-warning/20">
              {stepWarnings.map((w, i) => (
                <li key={i}>{w}</li>
              ))}
            </ul>
          )}
        </div>
      )}

      {/* Mode Tabs cố định: Biểu mẫu / JSON nâng cao */}
      <div className="shrink-0">
        <Tabs
          activeId={mode}
          onChange={(next) => {
            setMode(next);
            if (next === 'json') {
              setRawJson(JSON.stringify(project.script, null, 2));
              setJsonDirty(false);
            }
          }}
          items={[
            { id: 'form', label: 'Biểu mẫu theo cảnh', icon: <FileText className="w-4 h-4" />, badge: project.script.shots.length },
            { id: 'json', label: 'JSON nâng cao', icon: <Code2 className="w-4 h-4" /> },
          ]}
        />
      </div>

      {mode === 'form' ? (
        project.script.shots.length === 0 ? (
          <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain flex items-center justify-center">
            <EmptyState
              icon={<FileText className="w-5 h-5" />}
              title={VI.emptyStates.noShotsTitle}
              description="Nhập file .vscript.md / .json từ Agent bên ngoài, sao chép gói Skill + Tài sản, hoặc thêm cảnh thủ công."
              action={
                <Button variant="primary" leftIcon={<UploadCloud className="w-4 h-4" />} onClick={() => setImportModalOpen(true)}>
                  {VI.app.actions.importScript}
                </Button>
              }
              secondaryAction={
                <Button variant="secondary" leftIcon={<Plus className="w-4 h-4" />} onClick={addNewShot}>
                  Thêm cảnh đầu tiên
                </Button>
              }
            />
          </div>
        ) : (
          <div className="flex-1 min-h-0 flex flex-col gap-3 overflow-hidden">
            {/* Bảng chọn & nghe thử giọng đọc cho từng nhân vật ngay trong phần Kịch bản */}
            <ScriptCharacterVoicesPanel
              project={project}
              localVoices={localVoices}
              previewingCharacterId={previewingCharacterId}
              onChangeCharacterVoice={handleChangeCharacterVoice}
              onPreviewCharacterVoice={(charId) => void handlePreviewCharacterVoice(charId)}
            />

            <div className="flex-1 min-h-0 flex flex-col min-[900px]:flex-row gap-3.5 overflow-hidden">
              {/* Thanh chọn cảnh cho màn hình hẹp (<900px) — mở Drawer hoặc BottomSheet */}
              <div className="flex min-[900px]:hidden shrink-0 items-center justify-between gap-2 p-2.5 rounded-[var(--radius-md)] bg-surface border border-border">
                <Button
                  variant="secondary"
                  size="sm"
                  className="shrink-0"
                  leftIcon={<List className="w-4 h-4" />}
                  onClick={() => {
                    if (window.innerWidth < 640) setMobileListOpen(true);
                    else setTabletDrawerOpen(true);
                  }}
                >
                  Danh sách ({project.script.shots.length})
                </Button>
                {selectedShot && (
                  <span className="text-xs font-medium text-text truncate min-w-0">
                    <strong className="font-mono">{selectedShot.id}</strong> — {selectedShot.title}
                  </span>
                )}
                <Button
                  variant="primary"
                  size="sm"
                  className="shrink-0 whitespace-nowrap"
                  leftIcon={<Plus className="w-3.5 h-3.5" />}
                  onClick={addNewShot}
                >
                  Thêm
                </Button>
              </div>

              {/* Cột danh sách cảnh (>=900px): header tìm kiếm/lọc/Thêm cố định, list cuộn độc lập */}
              <aside className="hidden min-[900px]:flex flex-col w-[296px] xl:w-[316px] shrink-0 min-h-0 overflow-hidden rounded-[var(--radius-lg)] bg-surface border border-border">
                <div className="shrink-0 p-3 border-b border-border">{renderShotListHeader()}</div>
                <div ref={shotListScrollRef} className="flex-1 min-h-0 overflow-y-auto overscroll-contain p-2.5">
                  {renderShotListItems()}
                </div>
              </aside>

              {/* Cột Form chi tiết cảnh: chiếm phần còn lại và cuộn độc lập hoàn toàn */}
              <div ref={detailScrollRef} className="flex-1 min-w-0 min-h-0 overflow-y-auto overscroll-contain pr-1 pb-2">
                {selectedShot && (
                  <ShotDetailEditor
                    project={project}
                    activePack={activePack}
                    activePackContext={activePackContext}
                    shot={selectedShot}
                    shotDurationMs={shotDurationMap.get(selectedShot.id) ?? 0}
                    localVoices={localVoices}
                    activeSectionHint={focusTarget?.section}
                    synthesizingKey={synthesizingKey}
                    onChangeShot={(nextShot) =>
                      commitScript({
                        ...project.script,
                        shots: project.script.shots.map((s) => (s.id === nextShot.id ? nextShot : s)),
                      })
                    }
                    onChangeCharacterVoice={handleChangeCharacterVoice}
                    onDuplicateShot={() => duplicateShot(selectedShot)}
                    onRequestDeleteShot={() => setPendingDeleteShotId(selectedShot.id)}
                    onSynthesizeLine={handleSynthesizeSingleLine}
                    onOpenAssetsStudio={onOpenAssetsStudio}
                  />
                )}
              </div>
            </div>
          </div>
        )
      ) : (
        /* JSON Nâng cao 2 chiều: khóa viewport trên desktop, mỗi cột cuộn độc lập */
        <div className="flex-1 min-h-0 grid grid-cols-1 lg:grid-cols-12 gap-4 overflow-y-auto overscroll-contain lg:overflow-hidden">
          <div className="lg:col-span-7 min-h-0 flex flex-col gap-2.5">
            <div className="shrink-0 flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-medium text-text-muted">
                Chỉnh sửa JSON trực tiếp — đồng bộ hai chiều với biểu mẫu
              </span>
              <div className="flex items-center gap-2 shrink-0">
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => {
                    try {
                      setRawJson(JSON.stringify(JSON.parse(rawJson), null, 2));
                    } catch {
                      onNotify('warning', 'Không thể định dạng lại vì chuỗi JSON hiện đang sai cú pháp.');
                    }
                  }}
                >
                  Định dạng lại
                </Button>
                <Button
                  variant="primary"
                  size="sm"
                  disabled={!liveJsonValidation?.ok}
                  onClick={applyRawJsonToForm}
                >
                  Áp dụng sang biểu mẫu
                </Button>
              </div>
            </div>
            <Textarea
              aria-label="Trình soạn JSON kịch bản"
              className="flex-1 min-h-[340px] lg:min-h-0 resize-none font-mono text-xs leading-relaxed"
              value={rawJson}
              onChange={(e) => {
                setRawJson(e.target.value);
                setJsonDirty(true);
              }}
            />
          </div>

          <div className="lg:col-span-5 min-h-0 flex flex-col rounded-[var(--radius-lg)] bg-surface border border-border overflow-hidden">
            <div className="shrink-0 px-4 py-3 border-b border-border flex items-center justify-between gap-2">
              <span className="text-xs font-semibold text-text">Kiểm duyệt trực tiếp</span>
              {liveJsonValidation && (
                <StatusPill tone={liveJsonValidation.ok ? 'success' : 'danger'} dot>
                  {liveJsonValidation.ok
                    ? `Hợp lệ (${liveJsonValidation.script?.shots.length ?? 0} cảnh)`
                    : `${liveJsonValidation.errors.length} lỗi`}
                </StatusPill>
              )}
            </div>
            <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain p-4 space-y-2.5 text-xs">
              {liveJsonValidation?.ok && liveJsonValidation.warnings.length === 0 && (
                <div className="flex items-center gap-2 text-success font-medium">
                  <CheckCircle2 className="w-4 h-4 shrink-0" />
                  <span>JSON đạt chuẩn v3.2 và sẵn sàng áp dụng sang biểu mẫu.</span>
                </div>
              )}
              {liveJsonValidation?.errors.map((err, i) => {
                const friendly = mapValidationIssueToFriendly(err, 'error', i);
                return (
                  <div key={friendly.id} className="p-2.5 rounded-[var(--radius-md)] bg-danger-soft border border-danger/30 flex items-start gap-2">
                    <XCircle className="w-4 h-4 text-danger shrink-0 mt-0.5" />
                    <div className="min-w-0">
                      <div className="font-semibold text-text">{friendly.locationLabel}</div>
                      <p className="text-text-muted mt-0.5">{friendly.message}</p>
                    </div>
                  </div>
                );
              })}
              {liveJsonValidation?.warnings.map((w, i) => {
                const friendly = mapValidationIssueToFriendly(w, 'warning', i);
                return (
                  <div key={friendly.id} className="p-2.5 rounded-[var(--radius-md)] bg-warning-soft border border-warning/30 flex items-start gap-2">
                    <AlertTriangle className="w-4 h-4 text-warning shrink-0 mt-0.5" />
                    <div className="min-w-0">
                      <div className="font-semibold text-text">{friendly.locationLabel}</div>
                      <p className="text-text-muted mt-0.5">{friendly.message}</p>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* Mobile BottomSheet & Tablet Drawer cho danh sách cảnh */}
      <BottomSheet open={mobileListOpen} onClose={() => setMobileListOpen(false)} title={`Danh sách cảnh (${project.script.shots.length})`}>
        {renderShotListContent(() => setMobileListOpen(false))}
      </BottomSheet>
      <Drawer open={tabletDrawerOpen} onClose={() => setTabletDrawerOpen(false)} side="left" title={`Danh sách cảnh (${project.script.shots.length})`}>
        {renderShotListContent(() => setTabletDrawerOpen(false))}
      </Drawer>

      {/* Claims verification Dialog */}
      <ClaimsDialog
        open={claimsOpen}
        onClose={() => setClaimsOpen(false)}
        claims={project.script.claims ?? []}
        onChangeClaims={(nextClaims) => commitScript({ ...project.script, claims: nextClaims })}
      />

      {/* Sample v3.2 Scripts Picker */}
      <BottomSheet open={samplesOpen} onClose={() => setSamplesOpen(false)} title="Nạp nhanh kịch bản mẫu v3.2 (≥ 60 giây)">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          {SAMPLE_SCRIPTS_V32.map((sample) => (
            <button
              key={sample.id}
              type="button"
              onClick={() => handleLoadSample(sample.id)}
              className="text-left p-3.5 rounded-[var(--radius-md)] border border-border bg-surface-subtle hover:border-primary/60 transition-colors space-y-1.5"
            >
              <div className="flex items-center justify-between gap-2">
                <StatusPill tone="info">{sample.script.style?.primaryLook ?? 'classic'}</StatusPill>
                <span className="text-[11px] font-mono tabular-nums text-text-muted">{sample.script.shots.length} cảnh</span>
              </div>
              <div className="text-sm font-semibold text-text">{sample.title}</div>
              <p className="text-xs text-text-muted leading-relaxed">{sample.subtitle}</p>
            </button>
          ))}
        </div>
      </BottomSheet>

      <ConfirmDialog
        open={Boolean(pendingDeleteShotId)}
        onClose={() => setPendingDeleteShotId(null)}
        onConfirm={confirmDeleteShot}
        title={`Xóa cảnh ${pendingDeleteShotId ?? ''}?`}
        description="Cảnh này cùng toàn bộ lời thoại và đạo cụ bên trong sẽ bị xóa khỏi kịch bản. Bạn có thể bấm Hoàn tác (Ctrl+Z) nếu đổi ý."
        confirmLabel="Xóa cảnh"
      />

      {/* Manual Script Import & Non-Destructive Review Modal */}
      <ScriptImportReviewModal
        open={importModalOpen}
        onClose={() => setImportModalOpen(false)}
        activePack={activePack}
        activePackContext={activePackContext}
        existingCharacters={project.characters}
        onConfirmImport={handleConfirmManualImport}
        onNotify={onNotify}
      />

      {/* Topic-Agnostic AI Prompt Builder Dialog */}
      <Dialog
        open={aiPromptModalOpen}
        onClose={() => setAiPromptModalOpen(false)}
        title="Tạo Prompt viết kịch bản cho AI Agent"
        description={`Tự động ghép chủ đề + cấu trúc kể chuyện với SKILL.md và danh mục tài nguyên sống của gói ${activePack.meta.shortName}.`}
        size="md"
        footer={
          <>
            <Button variant="secondary" size="sm" onClick={() => setAiPromptModalOpen(false)}>
              Đóng
            </Button>
            <Button
              variant="primary"
              size="sm"
              leftIcon={<Copy className="w-3.5 h-3.5" />}
              onClick={() => void handleCopyTopicPromptForAgent()}
            >
              Copy Prompt hoàn chỉnh
            </Button>
          </>
        }
      >
        <div className="space-y-3.5">
          <FormField label="Chủ đề video (bất kỳ lĩnh vực nào)">
            {({ id }) => (
              <Textarea
                id={id}
                rows={3}
                value={aiTopic}
                onChange={(e) => setAiTopic(e.target.value)}
                placeholder="VD: Vì sao ngủ trưa quá 30 phút lại mệt hơn? Hoặc câu chuyện lịch sử, khoa học, tài chính..."
              />
            )}
          </FormField>
          <FormField label="Cấu trúc kể chuyện">
            {({ id }) => (
              <Select
                id={id}
                value={aiStructure}
                onChange={(e) => setAiStructure(e.target.value)}
                options={NARRATIVE_STRUCTURES.map((s) => ({ value: s.value, label: s.label }))}
              />
            )}
          </FormField>
        </div>
      </Dialog>
    </div>
  );
}
