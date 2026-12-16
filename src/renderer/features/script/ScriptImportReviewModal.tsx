import {
  AlertTriangle,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  ClipboardCopy,
  FileCode2,
  FileText,
  Sparkles,
  UploadCloud,
  Wrench,
  XCircle,
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { ProductionPack } from '../../../packs';
import type { Character, Script } from '../../../shared/schemas';
import { formatDurationVietnamese } from '../../lib/formatters';
import {
  studioApi,
  type CompilePackScriptResponse,
  type PackContextResponse,
} from '../../services/apiClient';
import { Button, Dialog, StatusPill, Tabs, Textarea } from '../../ui';

/**
 * Pure helper to toggle a Quick-Fix checkbox deterministically (opt-in only).
 */
export function toggleQuickFixSelection(currentIds: readonly string[], fixId: string): string[] {
  if (currentIds.includes(fixId)) {
    return currentIds.filter((id) => id !== fixId);
  }
  return [...currentIds, fixId];
}

/**
 * Pure guard: import confirmation is strictly disabled while blocking errors exist.
 */
export function canConfirmCompiledImport(result: CompilePackScriptResponse | null): boolean {
  if (!result) return false;
  const hasBlockingError = result.diagnostics.some((d) => d.severity === 'error');
  return Boolean(result.ok && result.script && !hasBlockingError);
}

export interface ScriptImportReviewModalProps {
  open: boolean;
  onClose: () => void;
  activePack: ProductionPack;
  activePackContext?: PackContextResponse | null;
  existingCharacters: readonly Character[];
  onConfirmImport: (payload: {
    script: Script;
    characters: Character[];
    sourceVscript: string;
    format: 'vscript-md' | 'legacy-json';
  }) => void;
  onNotify: (tone: 'success' | 'error' | 'warning' | 'info', message: string) => void;
}

export function ScriptImportReviewModal({
  open,
  onClose,
  activePack,
  activePackContext,
  existingCharacters,
  onConfirmImport,
  onNotify,
}: ScriptImportReviewModalProps) {
  const [inputTab, setInputTab] = useState<'file' | 'paste'>('file');
  const [rawText, setRawText] = useState('');
  const [fileName, setFileName] = useState<string | null>(null);
  const [isDragging, setIsDragging] = useState(false);

  const [acceptedFixIds, setAcceptedFixIds] = useState<string[]>([]);
  const [compiling, setCompiling] = useState(false);
  const [compileError, setCompileError] = useState<string | null>(null);
  const [result, setResult] = useState<CompilePackScriptResponse | null>(null);
  const [showShotPreview, setShowShotPreview] = useState(false);
  const [copiedAgentReport, setCopiedAgentReport] = useState(false);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const compileSeqRef = useRef(0);

  // Reset transient state when modal opens fresh
  useEffect(() => {
    if (!open) return;
    setCompileError(null);
    setCopiedAgentReport(false);
  }, [open]);

  const runCompile = useCallback(
    async (text: string, fixIds: readonly string[]) => {
      const trimmed = text.trim();
      if (!trimmed) {
        setResult(null);
        setCompileError(null);
        return;
      }
      const seq = ++compileSeqRef.current;
      setCompiling(true);
      setCompileError(null);
      try {
        const res = await studioApi.compilePackScript(activePack.id, {
          rawText: text,
          acceptedFixIds: fixIds,
          existingCharacters,
          applyAutoDirect: activePack.engine.cameraDefaults.autoDirectEnabled,
        });
        if (seq !== compileSeqRef.current) return;
        setResult(res);
      } catch (err) {
        if (seq !== compileSeqRef.current) return;
        setResult(null);
        setCompileError(
          err instanceof Error ? err.message : 'Không thể phân tích kịch bản. Hãy kiểm tra định dạng tệp.',
        );
      } finally {
        if (seq === compileSeqRef.current) setCompiling(false);
      }
    },
    [activePack.id, activePack.engine.cameraDefaults.autoDirectEnabled, existingCharacters],
  );

  // Debounced auto-review when user pastes or loads a file
  useEffect(() => {
    if (!open) return;
    if (!rawText.trim()) {
      setResult(null);
      setCompileError(null);
      return;
    }
    const timer = window.setTimeout(() => {
      void runCompile(rawText, acceptedFixIds);
    }, 240);
    return () => window.clearTimeout(timer);
  }, [open, rawText, acceptedFixIds, runCompile]);

  const handleFile = async (file: File | null) => {
    if (!file) return;
    if (!/\.(vscript\.md|md|markdown|json|txt)$/i.test(file.name)) {
      onNotify('warning', 'Hãy chọn tệp định dạng .vscript.md, .md hoặc .json.');
      return;
    }
    try {
      const text = await file.text();
      setFileName(file.name);
      setAcceptedFixIds([]);
      setRawText(text);
    } catch {
      onNotify('error', 'Không đọc được nội dung tệp từ máy tính.');
    }
  };

  const handleToggleFix = (fixId: string) => {
    setAcceptedFixIds((prev) => toggleQuickFixSelection(prev, fixId));
  };

  const handleCopyAgentErrorReport = async () => {
    if (!result?.agentErrorReport) return;
    try {
      await navigator.clipboard.writeText(result.agentErrorReport);
      setCopiedAgentReport(true);
      setTimeout(() => setCopiedAgentReport(false), 2000);
      onNotify('success', 'Đã sao chép báo lỗi gửi Agent kèm danh sách mã hợp lệ.');
    } catch {
      onNotify('warning', 'Trình duyệt chặn ghi bộ nhớ tạm.');
    }
  };

  const handleConfirm = () => {
    if (!canConfirmCompiledImport(result) || !result?.script) return;
    onConfirmImport({
      script: result.script,
      characters: result.characters,
      sourceVscript: result.vscriptMarkdown || rawText,
      format: result.format,
    });
    setRawText('');
    setFileName(null);
    setAcceptedFixIds([]);
    setResult(null);
    onClose();
  };

  const errorDiagnostics = useMemo(
    () => (result?.diagnostics ?? []).filter((d) => d.severity === 'error'),
    [result],
  );
  const warningDiagnostics = useMemo(
    () => (result?.diagnostics ?? []).filter((d) => d.severity === 'warning'),
    [result],
  );
  const assetSummary = useMemo(() => {
    if (!result?.script) return null;
    const scenes = new Set<string>();
    const props = new Set<string>();
    for (const sh of result.script.shots) {
      scenes.add(sh.backgroundId);
      for (const p of sh.props) props.add(p.propId);
    }
    return {
      sceneCount: scenes.size,
      propCount: props.size,
      characterCount: result.characters.length,
    };
  }, [result]);

  const confirmEnabled = canConfirmCompiledImport(result) && !compiling;

  return (
    <Dialog
      open={open}
      onClose={onClose}
      title="Nhập & Kiểm duyệt kịch bản (.vscript.md / .json)"
      description={`Gói đang khóa: ${activePack.meta.name} (${activePack.meta.defaultAspectRatio}). Kiểm duyệt không làm thay đổi dữ liệu gốc cho tới khi bạn xác nhận.`}
      size="xl"
      footer={
        <div className="w-full flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            {result && (errorDiagnostics.length > 0 || warningDiagnostics.length > 0) && (
              <Button
                variant="secondary"
                size="sm"
                leftIcon={
                  copiedAgentReport ? (
                    <Check className="w-3.5 h-3.5 text-success" />
                  ) : (
                    <ClipboardCopy className="w-3.5 h-3.5" />
                  )
                }
                onClick={() => void handleCopyAgentErrorReport()}
              >
                {copiedAgentReport ? 'Đã copy báo lỗi' : 'Copy báo lỗi gửi Agent'}
              </Button>
            )}
          </div>
          <div className="flex items-center gap-2">
            <Button variant="secondary" size="sm" onClick={onClose}>
              Hủy
            </Button>
            <Button
              variant="primary"
              size="sm"
              disabled={!confirmEnabled}
              leftIcon={<CheckCircle2 className="w-4 h-4" />}
              onClick={handleConfirm}
            >
              Nạp vào phiên làm việc
            </Button>
          </div>
        </div>
      }
    >
      <div className="space-y-4">
        {/* Top Mode Tabs + Quick Sample */}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <Tabs<'file' | 'paste'>
            activeId={inputTab}
            onChange={setInputTab}
            items={[
              { id: 'file', label: 'Kéo thả / Chọn tệp', icon: <UploadCloud className="w-3.5 h-3.5" /> },
              { id: 'paste', label: 'Dán nội dung trực tiếp', icon: <FileCode2 className="w-3.5 h-3.5" /> },
            ]}
          />
          {activePackContext?.sampleScript && (
            <Button
              variant="ghost"
              size="sm"
              leftIcon={<Sparkles className="w-3.5 h-3.5" />}
              onClick={() => {
                setFileName(`${activePack.id}.sample.vscript.md`);
                setAcceptedFixIds([]);
                setRawText(activePackContext.sampleScript);
              }}
            >
              Thử kịch bản mẫu của gói
            </Button>
          )}
        </div>

        {/* Input Zone */}
        {inputTab === 'file' ? (
          <div
            onDragOver={(e) => {
              e.preventDefault();
              setIsDragging(true);
            }}
            onDragLeave={() => setIsDragging(false)}
            onDrop={(e) => {
              e.preventDefault();
              setIsDragging(false);
              const f = e.dataTransfer.files?.[0] ?? null;
              void handleFile(f);
            }}
            className={[
              'p-6 rounded-[var(--radius-lg)] border-2 border-dashed text-center transition-colors space-y-2',
              isDragging
                ? 'border-primary bg-primary-soft/60'
                : 'border-border-strong bg-surface-subtle/50 hover:border-primary/50',
            ].join(' ')}
          >
            <input
              ref={fileInputRef}
              type="file"
              accept=".vscript.md,.md,.markdown,.json,.txt"
              className="hidden"
              onChange={(e) => {
                void handleFile(e.target.files?.[0] ?? null);
                if (fileInputRef.current) fileInputRef.current.value = '';
              }}
            />
            <div className="w-10 h-10 rounded-full bg-primary-soft text-primary mx-auto flex items-center justify-center">
              <UploadCloud className="w-5 h-5" />
            </div>
            <div className="text-sm font-semibold text-text">
              {fileName ? `Đã chọn: ${fileName}` : 'Kéo thả tệp .vscript.md hoặc .json vào đây'}
            </div>
            <p className="text-xs text-text-muted">
              Hỗ trợ chuẩn mới <code className="font-mono">.vscript.md</code> và tệp JSON kịch bản v3.2.
            </p>
            <div className="pt-1">
              <Button variant="secondary" size="sm" onClick={() => fileInputRef.current?.click()}>
                {fileName ? 'Chọn tệp khác' : 'Chọn tệp từ máy tính'}
              </Button>
            </div>
          </div>
        ) : (
          <Textarea
            aria-label="Dán nội dung kịch bản .vscript.md hoặc JSON"
            rows={8}
            className="font-mono text-xs leading-relaxed"
            placeholder={'---\npack: ' + activePack.id + '\ntitle: Chủ đề video của bạn\nratio: ' + activePack.meta.defaultAspectRatio + '\n---\n\n## SH001 · Cảnh mở đầu\n...'}
            value={rawText}
            onChange={(e) => {
              setFileName(null);
              setAcceptedFixIds([]);
              setRawText(e.target.value);
            }}
          />
        )}

        {compiling && (
          <div className="text-xs text-text-muted flex items-center gap-2 px-1">
            <span className="w-3 h-3 rounded-full border-2 border-primary border-t-transparent animate-spin" />
            <span>Đang biên dịch và kiểm duyệt kịch bản theo gói {activePack.meta.shortName}...</span>
          </div>
        )}

        {compileError && (
          <div
            role="alert"
            className="p-3 rounded-[var(--radius-md)] bg-danger-soft border border-danger/30 text-xs text-danger flex items-start gap-2"
          >
            <XCircle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{compileError}</span>
          </div>
        )}

        {/* Non-Destructive Review Summary */}
        {result && (
          <div className="space-y-3 pt-1">
            {/* Summary Metrics Bar */}
            <div className="p-3.5 rounded-[var(--radius-md)] bg-surface-subtle border border-border flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-2">
                <StatusPill tone="info">
                  {result.format === 'vscript-md' ? '.vscript.md' : 'JSON v3.2'}
                </StatusPill>
                <StatusPill tone={errorDiagnostics.length === 0 ? 'success' : 'danger'} dot>
                  {errorDiagnostics.length === 0
                    ? 'Hợp lệ — Sẵn sàng nạp'
                    : `${errorDiagnostics.length} lỗi chặn`}
                </StatusPill>
                {warningDiagnostics.length > 0 && (
                  <StatusPill tone="warning">{warningDiagnostics.length} lưu ý</StatusPill>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-3 text-xs font-mono tabular-nums text-text-muted">
                <span>{result.script?.shots.length ?? 0} cảnh</span>
                <span>·</span>
                <span>~{formatDurationVietnamese(result.estimatedDurationMs)}</span>
                <span>·</span>
                <span>{result.estimatedWpm} từ/phút</span>
                {assetSummary && (
                  <>
                    <span>·</span>
                    <span>
                      {assetSummary.sceneCount} bối cảnh · {assetSummary.propCount} đạo cụ ·{' '}
                      {assetSummary.characterCount} nhân vật
                    </span>
                  </>
                )}
              </div>
            </div>

            {/* Interactive Opt-In Quick-Fix Checkboxes */}
            {result.quickFixes.length > 0 && (
              <div className="p-3.5 rounded-[var(--radius-md)] bg-primary-soft/50 border border-primary/25 space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <div className="text-xs font-semibold text-text flex items-center gap-1.5">
                    <Wrench className="w-3.5 h-3.5 text-primary" />
                    <span>Gợi ý sửa nhanh ({result.quickFixes.length}) — chỉ áp dụng khi bạn đánh dấu</span>
                  </div>
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => {
                      const allIds = result.quickFixes.map((q) => q.id);
                      const allChecked = allIds.every((id) => acceptedFixIds.includes(id));
                      setAcceptedFixIds(allChecked ? [] : allIds);
                    }}
                  >
                    {result.quickFixes.every((q) => acceptedFixIds.includes(q.id))
                      ? 'Bỏ chọn tất cả'
                      : 'Chọn tất cả gợi ý'}
                  </Button>
                </div>

                <ul className="space-y-1.5">
                  {result.quickFixes.map((fix) => {
                    const checked = acceptedFixIds.includes(fix.id);
                    return (
                      <li key={fix.id}>
                        <label className="flex items-start gap-2.5 p-2 rounded-[var(--radius-sm)] bg-surface border border-border hover:border-primary/40 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={() => handleToggleFix(fix.id)}
                            className="mt-0.5 rounded border-border-strong accent-primary w-3.5 h-3.5 shrink-0"
                          />
                          <span className="text-xs text-text leading-snug flex-1 min-w-0">
                            <span className="font-mono text-text-muted mr-1.5">
                              {fix.shotId ? `[${fix.shotId}]` : '[Header]'}
                              {fix.lineNumber ? ` Dòng ${fix.lineNumber}` : ''}
                            </span>
                            Đổi <code className="font-mono text-danger px-1 bg-danger-soft rounded">{fix.original}</code>{' '}
                            →{' '}
                            <code className="font-mono text-success px-1 bg-success-soft rounded">{fix.suggested}</code>
                            <span className="block text-[11px] text-text-muted mt-0.5">{fix.reason}</span>
                          </span>
                        </label>
                      </li>
                    );
                  })}
                </ul>
              </div>
            )}

            {/* Diagnostics List (Errors & Warnings with Shot ID + Line) */}
            {(errorDiagnostics.length > 0 || warningDiagnostics.length > 0) && (
              <div className="space-y-1.5 max-h-48 overflow-y-auto pr-1">
                {errorDiagnostics.map((d, idx) => (
                  <div
                    key={`err-${idx}`}
                    className="p-2.5 rounded-[var(--radius-sm)] bg-danger-soft border border-danger/30 text-xs flex items-start gap-2"
                  >
                    <XCircle className="w-3.5 h-3.5 text-danger shrink-0 mt-0.5" />
                    <div className="min-w-0">
                      <span className="font-mono font-semibold text-text mr-1.5">
                        {d.shotId ?? 'Kịch bản'}
                        {d.lineNumber ? ` · Dòng ${d.lineNumber}` : ''}
                      </span>
                      <span className="text-text-muted">{d.message}</span>
                    </div>
                  </div>
                ))}
                {warningDiagnostics.map((d, idx) => (
                  <div
                    key={`warn-${idx}`}
                    className="p-2.5 rounded-[var(--radius-sm)] bg-warning-soft border border-warning/30 text-xs flex items-start gap-2"
                  >
                    <AlertTriangle className="w-3.5 h-3.5 text-warning shrink-0 mt-0.5" />
                    <div className="min-w-0">
                      <span className="font-mono font-semibold text-text mr-1.5">
                        {d.shotId ?? 'Kịch bản'}
                        {d.lineNumber ? ` · Dòng ${d.lineNumber}` : ''}
                      </span>
                      <span className="text-text-muted">{d.message}</span>
                    </div>
                  </div>
                ))}
              </div>
            )}

            {/* Collapsible Shot Preview Table */}
            {result.script && result.script.shots.length > 0 && (
              <div className="rounded-[var(--radius-md)] border border-border overflow-hidden">
                <button
                  type="button"
                  onClick={() => setShowShotPreview((v) => !v)}
                  className="w-full px-3.5 py-2.5 bg-surface-subtle flex items-center justify-between gap-2 text-xs font-semibold text-text hover:bg-surface-raised transition-colors"
                >
                  <span className="inline-flex items-center gap-1.5">
                    <FileText className="w-3.5 h-3.5 text-primary" />
                    <span>Xem nhanh bảng cảnh ({result.script.shots.length} cảnh)</span>
                  </span>
                  {showShotPreview ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
                </button>
                {showShotPreview && (
                  <div className="max-h-56 overflow-y-auto border-t border-border">
                    <table className="w-full text-left text-xs">
                      <thead className="bg-surface-subtle/60 text-[11px] text-text-subtle sticky top-0">
                        <tr>
                          <th className="px-3 py-2 font-semibold">Mã</th>
                          <th className="px-3 py-2 font-semibold">Bối cảnh</th>
                          <th className="px-3 py-2 font-semibold">Lời thoại đầu</th>
                          <th className="px-3 py-2 font-semibold text-right">Đạo cụ</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-border">
                        {result.script.shots.map((sh) => (
                          <tr key={sh.id} className="hover:bg-surface-subtle/40">
                            <td className="px-3 py-2 font-mono font-semibold text-text whitespace-nowrap">
                              {sh.id}
                            </td>
                            <td className="px-3 py-2 font-mono text-text-muted whitespace-nowrap">
                              {sh.backgroundId}
                            </td>
                            <td className="px-3 py-2 text-text truncate max-w-[320px]">
                              {sh.lines[0]?.text ?? '—'}
                            </td>
                            <td className="px-3 py-2 font-mono tabular-nums text-text-muted text-right">
                              {sh.props.length}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            )}
          </div>
        )}
      </div>
    </Dialog>
  );
}
