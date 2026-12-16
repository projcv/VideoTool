import { BookOpen, Check, Copy, FileCode2, Layers, Sparkles } from 'lucide-react';
import { useEffect, useState } from 'react';
import type { PackId, ProductionPack } from '../../../packs';
import { studioApi, type PackContextResponse } from '../../services/apiClient';
import { Button, Dialog, Tabs } from '../../ui';

export interface PackSkillModalProps {
  open: boolean;
  pack: ProductionPack | null;
  initialContext?: PackContextResponse | null;
  onClose: () => void;
  onStartPack?: (packId: PackId) => void;
  onNotify?: (tone: 'success' | 'error' | 'warning' | 'info', message: string) => void;
}

export function buildCombinedAgentBundle(ctx: PackContextResponse): string {
  return [
    ctx.skillMarkdown.trim(),
    '',
    '---',
    '',
    ctx.assetCatalogMarkdown.trim(),
    ctx.sampleScript.trim()
      ? `\n---\n\n## Sample Reference (\`.vscript.md\`)\n\n\`\`\`markdown\n${ctx.sampleScript.trim()}\n\`\`\``
      : '',
  ]
    .filter(Boolean)
    .join('\n');
}

export function PackSkillModal({
  open,
  pack,
  initialContext,
  onClose,
  onStartPack,
  onNotify,
}: PackSkillModalProps) {
  const [tab, setTab] = useState<'skill' | 'catalog' | 'sample'>('skill');
  const [context, setContext] = useState<PackContextResponse | null>(initialContext ?? null);
  const [loading, setLoading] = useState(false);
  const [copiedKey, setCopiedKey] = useState<'bundle' | 'tab' | null>(null);

  useEffect(() => {
    if (!open || !pack) return;
    if (initialContext && initialContext.pack.id === pack.id) {
      setContext(initialContext);
      return;
    }
    let active = true;
    setLoading(true);
    studioApi
      .getPackContext(pack.id)
      .then((res) => {
        if (active) setContext(res);
      })
      .catch(() => {
        if (active) setContext(null);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [open, pack, initialContext]);

  const copyText = async (text: string, key: 'bundle' | 'tab', label: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      setTimeout(() => setCopiedKey(null), 2000);
      onNotify?.('success', `Đã sao chép ${label} vào bộ nhớ tạm.`);
    } catch {
      onNotify?.('warning', 'Trình duyệt không cho phép tự động sao chép. Hãy bôi đen nội dung bên dưới.');
    }
  };

  const activeContent =
    tab === 'skill'
      ? context?.skillMarkdown ?? ''
      : tab === 'catalog'
        ? context?.assetCatalogMarkdown ?? ''
        : context?.sampleScript ?? '';

  return (
    <Dialog
      open={open && Boolean(pack)}
      onClose={onClose}
      title={pack ? `${pack.meta.name} — Skill & Mẫu` : 'Skill & Mẫu'}
      description={
        pack
          ? `${pack.meta.defaultAspectRatio} · ${pack.meta.resolution.width}×${pack.meta.resolution.height} @ ${pack.meta.fps}fps · ${pack.skill.narrativeGuidance}`
          : undefined
      }
      size="xl"
      footer={
        <div className="w-full flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2">
            <Button
              variant="secondary"
              size="sm"
              disabled={!context}
              leftIcon={copiedKey === 'tab' ? <Check className="w-3.5 h-3.5 text-success" /> : <Copy className="w-3.5 h-3.5" />}
              onClick={() => void copyText(activeContent, 'tab', 'mục đang xem')}
            >
              {copiedKey === 'tab' ? 'Đã copy mục này' : 'Copy mục đang xem'}
            </Button>
            <Button
              variant="soft"
              size="sm"
              disabled={!context}
              leftIcon={copiedKey === 'bundle' ? <Check className="w-3.5 h-3.5 text-success" /> : <Sparkles className="w-3.5 h-3.5" />}
              onClick={() => context && void copyText(buildCombinedAgentBundle(context), 'bundle', 'gói Skill + Tài sản + Mẫu cho Agent')}
            >
              {copiedKey === 'bundle' ? 'Đã copy gói cho Agent' : 'Copy Skill + Tài sản cho Agent'}
            </Button>
          </div>
          <div className="flex items-center gap-2">
            {onStartPack && pack && (
              <Button
                variant="primary"
                size="sm"
                onClick={() => {
                  onClose();
                  onStartPack(pack.id);
                }}
              >
                Bắt đầu với gói này
              </Button>
            )}
            <Button variant="ghost" size="sm" onClick={onClose}>
              Đóng
            </Button>
          </div>
        </div>
      }
    >
      <div className="space-y-3">
        <Tabs
          activeId={tab}
          onChange={setTab}
          items={[
            { id: 'skill', label: 'Luật đạo diễn (SKILL.md)', icon: <BookOpen className="w-3.5 h-3.5" /> },
            {
              id: 'catalog',
              label: 'Danh mục tài nguyên sống',
              icon: <Layers className="w-3.5 h-3.5" />,
              badge: context ? context.assetCatalog.scenes.length + context.assetCatalog.props.length : undefined,
            },
            { id: 'sample', label: 'Kịch bản mẫu (.vscript.md)', icon: <FileCode2 className="w-3.5 h-3.5" /> },
          ]}
        />

        {loading ? (
          <div className="h-64 rounded-[var(--radius-md)] bg-surface-subtle border border-border animate-pulse" />
        ) : (
          <pre className="p-4 rounded-[var(--radius-md)] bg-canvas border border-border text-xs font-mono leading-relaxed text-text overflow-auto max-h-[55dvh] whitespace-pre-wrap break-words">
            {activeContent || 'Chưa có nội dung cho mục này.'}
          </pre>
        )}
      </div>
    </Dialog>
  );
}
