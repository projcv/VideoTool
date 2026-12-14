import { AlertTriangle, CheckCircle2, ChevronDown, ChevronUp, Info, RefreshCw } from 'lucide-react';
import { useState } from 'react';
import { VI } from '../i18n/vi';
import type { SystemCapabilities } from '../services/apiClient';
import type { LocalTtsHealth } from '../services/ttsClient';
import { Button, StatusPill } from '../ui';

export interface SystemStatusBarProps {
  capabilities: SystemCapabilities | null;
  localTtsHealth: LocalTtsHealth | null;
  voiceCount: number;
  checkingTts: boolean;
  onRefresh: () => void;
  onGoToTts: () => void;
}

export function SystemStatusBar({
  capabilities,
  localTtsHealth,
  voiceCount,
  checkingTts,
  onRefresh,
  onGoToTts,
}: SystemStatusBarProps) {
  const ffmpegOk = Boolean(capabilities?.ffmpegAvailable);
  const ttsOk = Boolean(localTtsHealth?.reachable);
  const geminiOk = Boolean(capabilities?.geminiConfigured);
  const hasBlockingIssue = capabilities !== null && (!ffmpegOk || (!ttsOk && !geminiOk));

  const [expanded, setExpanded] = useState(false);

  return (
    <div className="shrink-0 bg-surface border-b border-border px-3 sm:px-5 py-2 text-xs">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2 min-w-0">
          {!hasBlockingIssue && ffmpegOk && ttsOk ? (
            <span className="inline-flex items-center gap-1.5 text-success font-medium">
              <CheckCircle2 className="w-3.5 h-3.5 shrink-0" strokeWidth={2} />
              <span>{VI.systemBar.allReady}</span>
            </span>
          ) : (
            <>
              <StatusPill tone={ffmpegOk ? 'success' : 'warning'} dot>
                {VI.systemBar.ffmpeg.label}: {ffmpegOk ? 'OK' : 'Thiếu'}
              </StatusPill>
              <StatusPill tone={ttsOk ? 'success' : 'warning'} dot>
                {VI.systemBar.tts.label}: {ttsOk ? `${voiceCount || 'OK'} giọng` : 'Tắt'}
              </StatusPill>
              <StatusPill tone={geminiOk ? 'info' : 'neutral'} dot className="hidden sm:inline-flex">
                {VI.systemBar.gemini.label}: {geminiOk ? 'Sẵn sàng' : 'Chưa cấu hình'}
              </StatusPill>
            </>
          )}
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <Button
            variant="ghost"
            size="sm"
            loading={checkingTts}
            leftIcon={<RefreshCw className="w-3.5 h-3.5" strokeWidth={1.75} />}
            onClick={onRefresh}
            className="min-h-[30px] px-2 text-xs"
          >
            <span className="hidden sm:inline">{VI.app.actions.refresh}</span>
          </Button>
          <Button
            variant="ghost"
            size="sm"
            rightIcon={
              expanded ? (
                <ChevronUp className="w-3.5 h-3.5" strokeWidth={1.75} />
              ) : (
                <ChevronDown className="w-3.5 h-3.5" strokeWidth={1.75} />
              )
            }
            onClick={() => setExpanded((v) => !v)}
            className="min-h-[30px] px-2 text-xs"
          >
            {expanded ? VI.systemBar.collapse : VI.systemBar.expand}
          </Button>
        </div>
      </div>

      {expanded && (
        <div className="mt-2.5 pt-2.5 border-t border-border grid grid-cols-1 md:grid-cols-3 gap-2.5">
          <StatusItemCard
            ok={ffmpegOk}
            tone={ffmpegOk ? 'success' : 'warning'}
            title={VI.systemBar.ffmpeg.label}
            statusText={ffmpegOk ? `${VI.systemBar.ffmpeg.ready} (${capabilities?.ffmpegVersion ?? 'ok'})` : VI.systemBar.ffmpeg.missing}
            tip={!ffmpegOk ? VI.systemBar.ffmpeg.fix : undefined}
          />
          <StatusItemCard
            ok={ttsOk}
            tone={ttsOk ? 'success' : 'warning'}
            title={VI.systemBar.tts.label}
            statusText={
              ttsOk
                ? `${VI.systemBar.tts.ready} (${voiceCount} giọng · ${localTtsHealth?.sampleRate ?? 24000}Hz)`
                : VI.systemBar.tts.missing
            }
            tip={!ttsOk ? VI.systemBar.tts.fix : undefined}
            action={!ttsOk ? <Button size="sm" variant="soft" onClick={onGoToTts}>Mở cấu hình Giọng đọc</Button> : undefined}
          />
          <StatusItemCard
            ok={geminiOk}
            tone={geminiOk ? 'info' : 'neutral'}
            title={VI.systemBar.gemini.label}
            statusText={geminiOk ? VI.systemBar.gemini.ready : VI.systemBar.gemini.missing}
            tip={!geminiOk ? VI.systemBar.gemini.fix : undefined}
          />
        </div>
      )}
    </div>
  );
}

function StatusItemCard({
  ok,
  tone,
  title,
  statusText,
  tip,
  action,
}: {
  ok: boolean;
  tone: 'success' | 'warning' | 'info' | 'neutral';
  title: string;
  statusText: string;
  tip?: string;
  action?: React.ReactNode;
}) {
  const Icon = tone === 'success' ? CheckCircle2 : tone === 'warning' ? AlertTriangle : Info;
  const iconColor =
    tone === 'success'
      ? 'text-success'
      : tone === 'warning'
        ? 'text-warning'
        : tone === 'info'
          ? 'text-info'
          : 'text-text-subtle';

  return (
    <div className="p-2.5 rounded-[var(--radius-md)] bg-surface-subtle border border-border space-y-1.5">
      <div className="flex items-center gap-1.5 font-semibold text-text">
        <Icon className={`w-3.5 h-3.5 shrink-0 ${iconColor}`} strokeWidth={2} />
        <span>{title}</span>
      </div>
      <p className={`text-xs ${ok ? 'text-text-muted' : 'text-text'}`}>{statusText}</p>
      {tip && <p className="text-[11px] text-text-muted leading-relaxed">{tip}</p>}
      {action && <div className="pt-1">{action}</div>}
    </div>
  );
}
