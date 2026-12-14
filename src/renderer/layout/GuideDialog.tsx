import { Check, ClipboardCopy, Download } from 'lucide-react';
import { useState } from 'react';
import { SCRIPT_GUIDE_VERSION } from '../../shared/scriptSpec';
import { Button, Dialog } from '../ui';

export interface GuideDialogProps {
  open: boolean;
  onClose: () => void;
  guideMarkdown: string;
  onCopied?: () => void;
}

export function GuideDialog({ open, onClose, guideMarkdown, onCopied }: GuideDialogProps) {
  const [copied, setCopied] = useState(false);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(guideMarkdown);
      setCopied(true);
      onCopied?.();
      window.setTimeout(() => setCopied(false), 2200);
    } catch {
      // ignore clipboard errors
    }
  };

  const handleDownload = () => {
    const blob = new Blob([guideMarkdown], { type: 'text/markdown;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'SCRIPT_JSON_GUIDE.md';
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <Dialog
      open={open}
      onClose={onClose}
      size="xl"
      title={`Hướng dẫn định dạng Script JSON (${SCRIPT_GUIDE_VERSION})`}
      description="Khớp từng byte với tệp SCRIPT_JSON_GUIDE.md. Bạn có thể sao chép hoặc tải xuống gửi cho ChatGPT / Gemini để tạo kịch bản chuẩn."
      footer={
        <>
          <Button
            variant="secondary"
            leftIcon={copied ? <Check className="w-4 h-4 text-success" /> : <ClipboardCopy className="w-4 h-4" />}
            onClick={handleCopy}
          >
            {copied ? 'Đã sao chép' : 'Sao chép toàn bộ'}
          </Button>
          <Button variant="soft" leftIcon={<Download className="w-4 h-4" />} onClick={handleDownload}>
            Tải SCRIPT_JSON_GUIDE.md
          </Button>
          <Button variant="primary" onClick={onClose}>
            Đóng
          </Button>
        </>
      }
    >
      <div className="rounded-[var(--radius-md)] border border-border bg-surface-subtle p-3.5 overflow-x-auto max-h-[60dvh]">
        <pre className="text-xs font-mono text-text whitespace-pre-wrap leading-relaxed">{guideMarkdown}</pre>
      </div>
    </Dialog>
  );
}
