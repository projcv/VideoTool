import { ArrowRight, BookOpen, Clapperboard, FolderArchive, Moon, Sun } from 'lucide-react';
import { useState } from 'react';
import type { PackId, ProductionPack } from '../../../packs';
import { VI } from '../../i18n/vi';
import { Button, IconButton } from '../../ui';
import { PackSkillModal } from './PackSkillModal';

export interface PackLauncherViewProps {
  packs: readonly ProductionPack[];
  startingPackId: PackId | null;
  resolvedDark: boolean;
  onToggleTheme: () => void;
  onStartPack: (packId: PackId) => void;
  onOpenAssetVault: () => void;
  onNotify: (tone: 'success' | 'error' | 'warning' | 'info', message: string) => void;
}

/**
 * Bespoke vector preview artwork per Production Pack so every launcher card
 * unmistakably communicates its visual craft with zero broken thumbnails.
 */
function PackPreviewArtwork({ pack }: { pack: ProductionPack }) {
  const [imgFailed, setImgFailed] = useState(false);

  const renderVectorArt = () => {
    switch (pack.id) {
      case 'sticker-diorama-25d':
        return (
          <svg viewBox="0 0 320 180" className="w-full h-full" aria-hidden="true">
            <defs>
              <linearGradient id="sd-sky" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#1E293B" />
                <stop offset="100%" stopColor="#334155" />
              </linearGradient>
              <linearGradient id="sd-floor" x1="0" y1="0" x2="1" y2="1">
                <stop offset="0%" stopColor="#475569" />
                <stop offset="100%" stopColor="#1E293B" />
              </linearGradient>
            </defs>
            <rect width="320" height="180" fill="url(#sd-sky)" />
            {/* Isometric warm diorama floor */}
            <polygon points="24,132 160,96 296,132 160,174" fill="url(#sd-floor)" stroke="#64748B" strokeWidth="1.5" />
            <ellipse cx="160" cy="134" rx="56" ry="16" fill="#0F172A" opacity="0.45" />
            {/* Warm lamp glow */}
            <circle cx="235" cy="52" r="46" fill="#F59E0B" opacity="0.16" />
            <circle cx="235" cy="52" r="14" fill="#FDE68A" />
            {/* Die-cut white sticker character silhouette */}
            <g transform="translate(132, 48)">
              <rect x="6" y="42" width="44" height="44" rx="16" fill="#FFFFFF" stroke="#FFFFFF" strokeWidth="8" />
              <circle cx="28" cy="24" r="21" fill="#FFFFFF" stroke="#FFFFFF" strokeWidth="8" />
              <rect x="8" y="44" width="40" height="40" rx="14" fill="#3B82F6" />
              <circle cx="28" cy="24" r="19" fill="#FDBA74" />
              <path d="M12 18 Q28 2 44 18 L44 12 Q28 -2 12 12 Z" fill="#1E293B" />
              <circle cx="22" cy="24" r="2.2" fill="#0F172A" />
              <circle cx="34" cy="24" r="2.2" fill="#0F172A" />
              <path d="M23 31 Q28 35 33 31" stroke="#0F172A" strokeWidth="2" fill="none" strokeLinecap="round" />
            </g>
            {/* Die-cut sticker prop */}
            <g transform="translate(64, 96)">
              <rect x="0" y="0" width="36" height="28" rx="7" fill="#FFFFFF" stroke="#FFFFFF" strokeWidth="6" />
              <rect x="1" y="1" width="34" height="26" rx="6" fill="#10B981" />
              <rect x="7" y="8" width="22" height="4" rx="2" fill="#ECFDF5" />
              <rect x="7" y="15" width="14" height="4" rx="2" fill="#A7F3D0" />
            </g>
          </svg>
        );
      case 'classic-2d-cartoon':
        return (
          <svg viewBox="0 0 320 180" className="w-full h-full" aria-hidden="true">
            <defs>
              <linearGradient id="c2d-bg" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#1D4ED8" />
                <stop offset="100%" stopColor="#38BDF8" />
              </linearGradient>
            </defs>
            <rect width="320" height="180" fill="url(#c2d-bg)" />
            <circle cx="268" cy="36" r="22" fill="#FDE047" />
            <path d="M0 132 Q80 112 160 128 T320 124 L320 180 L0 180 Z" fill="#16A34A" stroke="#0F172A" strokeWidth="2.5" />
            {/* Bold ink cel-shaded characters */}
            <g transform="translate(88, 54)">
              <rect x="6" y="42" width="38" height="44" rx="12" fill="#EF4444" stroke="#0F172A" strokeWidth="3" />
              <circle cx="25" cy="22" r="19" fill="#FED7AA" stroke="#0F172A" strokeWidth="3" />
              <circle cx="19" cy="21" r="2.5" fill="#0F172A" />
              <circle cx="31" cy="21" r="2.5" fill="#0F172A" />
              <path d="M19 29 Q25 34 31 29" stroke="#0F172A" strokeWidth="2.5" fill="none" strokeLinecap="round" />
            </g>
            <g transform="translate(182, 60)">
              <rect x="6" y="38" width="36" height="42" rx="12" fill="#F59E0B" stroke="#0F172A" strokeWidth="3" />
              <circle cx="24" cy="20" r="17" fill="#FDE68A" stroke="#0F172A" strokeWidth="3" />
              <circle cx="19" cy="19" r="2.2" fill="#0F172A" />
              <circle cx="29" cy="19" r="2.2" fill="#0F172A" />
              <path d="M20 26 Q24 29 28 26" stroke="#0F172A" strokeWidth="2.2" fill="none" strokeLinecap="round" />
            </g>
          </svg>
        );
      case 'painted-2d-parallax':
        return (
          <svg viewBox="0 0 320 180" className="w-full h-full" aria-hidden="true">
            <defs>
              <linearGradient id="p2d-sky" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#312E81" />
                <stop offset="55%" stopColor="#9D174D" />
                <stop offset="100%" stopColor="#F59E0B" />
              </linearGradient>
            </defs>
            <rect width="320" height="180" fill="url(#p2d-sky)" />
            <circle cx="215" cy="76" r="30" fill="#FEF3C7" opacity="0.88" />
            {/* Far painted ridge */}
            <path d="M0 120 Q70 76 150 108 T320 96 L320 180 L0 180 Z" fill="#4C1D95" opacity="0.65" />
            {/* Mid lush hills */}
            <path d="M0 138 Q95 104 190 132 T320 118 L320 180 L0 180 Z" fill="#1E1B4B" opacity="0.82" />
            {/* Foreground silhouette */}
            <path d="M0 156 Q120 138 225 154 T320 145 L320 180 L0 180 Z" fill="#0F172A" />
            {/* Floating fireflies */}
            <circle cx="72" cy="96" r="2.5" fill="#FDE68A" opacity="0.9" />
            <circle cx="128" cy="118" r="2" fill="#FDE68A" opacity="0.7" />
            <circle cx="246" cy="112" r="2.8" fill="#FDE68A" opacity="0.85" />
          </svg>
        );
      case 'papercut-25d':
        return (
          <svg viewBox="0 0 320 180" className="w-full h-full" aria-hidden="true">
            <rect width="320" height="180" fill="#FEF3C7" />
            <circle cx="240" cy="48" r="28" fill="#FB923C" />
            {/* Stacked craft paper silhouettes */}
            <path d="M0 98 Q85 72 170 96 T320 82 L320 180 L0 180 Z" fill="#FDBA74" />
            <path d="M0 118 Q105 94 205 118 T320 104 L320 180 L0 180 Z" fill="#EA580C" />
            <path d="M0 140 Q90 120 185 142 T320 128 L320 180 L0 180 Z" fill="#9A3412" />
            <path d="M0 158 Q130 144 250 160 L320 154 L320 180 L0 180 Z" fill="#431407" />
          </svg>
        );
      case 'riso-editorial':
        return (
          <svg viewBox="0 0 320 180" className="w-full h-full" aria-hidden="true">
            <rect width="320" height="180" fill="#F8F4EC" />
            {/* Misregistered 3-ink risograph shapes */}
            <circle cx="114" cy="90" r="54" fill="#EC4899" opacity="0.82" />
            <circle cx="186" cy="96" r="52" fill="#0284C7" opacity="0.78" />
            <rect x="136" y="42" width="76" height="92" rx="4" fill="#FACC15" opacity="0.72" />
            <rect x="34" y="28" width="64" height="10" fill="#1E293B" />
            <rect x="34" y="46" width="44" height="6" fill="#475569" />
            <rect x="220" y="138" width="68" height="8" fill="#1E293B" />
          </svg>
        );
      case 'ink-crosshatch':
        return (
          <svg viewBox="0 0 320 180" className="w-full h-full" aria-hidden="true">
            <rect width="320" height="180" fill="#090B10" />
            {/* Dramatic spotlight cone */}
            <polygon points="160,0 248,180 72,180" fill="#E2E8F0" opacity="0.11" />
            {/* Crosshatch ink strokes */}
            <g stroke="#CBD5E1" strokeWidth="1" opacity="0.28">
              <line x1="20" y1="20" x2="80" y2="80" />
              <line x1="35" y1="20" x2="95" y2="80" />
              <line x1="50" y1="20" x2="110" y2="80" />
              <line x1="220" y1="30" x2="290" y2="100" />
              <line x1="235" y1="30" x2="305" y2="100" />
            </g>
            {/* Noir ink silhouette */}
            <circle cx="160" cy="78" r="22" fill="#0F172A" stroke="#F8FAFC" strokeWidth="2.5" />
            <path d="M126 172 L138 106 L182 106 L194 172 Z" fill="#0F172A" stroke="#F8FAFC" strokeWidth="2.5" />
            <line x1="48" y1="154" x2="272" y2="154" stroke="#F59E0B" strokeWidth="2" opacity="0.85" />
          </svg>
        );
      case 'motion-diagram':
      default:
        return (
          <svg viewBox="0 0 320 180" className="w-full h-full" aria-hidden="true">
            <rect width="320" height="180" fill="#0B1220" />
            {/* Subtle blueprint grid */}
            <g stroke="#1E293B" strokeWidth="1">
              <line x1="0" y1="45" x2="320" y2="45" />
              <line x1="0" y1="90" x2="320" y2="90" />
              <line x1="0" y1="135" x2="320" y2="135" />
              <line x1="80" y1="0" x2="80" y2="180" />
              <line x1="160" y1="0" x2="160" y2="180" />
              <line x1="240" y1="0" x2="240" y2="180" />
            </g>
            {/* Connected motion nodes & chart bars */}
            <line x1="80" y1="90" x2="160" y2="56" stroke="#38BDF8" strokeWidth="2.5" />
            <line x1="160" y1="56" x2="244" y2="92" stroke="#38BDF8" strokeWidth="2.5" />
            <rect x="44" y="72" width="72" height="36" rx="8" fill="#172554" stroke="#38BDF8" strokeWidth="2" />
            <rect x="124" y="38" width="72" height="36" rx="8" fill="#1E3A8A" stroke="#60A5FA" strokeWidth="2" />
            <rect x="206" y="74" width="72" height="36" rx="8" fill="#064E3B" stroke="#34D399" strokeWidth="2" />
            <rect x="66" y="130" width="24" height="32" rx="4" fill="#3B82F6" />
            <rect x="102" y="116" width="24" height="46" rx="4" fill="#38BDF8" />
            <rect x="138" y="102" width="24" height="60" rx="4" fill="#22C55E" />
          </svg>
        );
    }
  };

  return (
    <div className="relative aspect-[16/9] w-full overflow-hidden bg-surface-subtle border-b border-border">
      {renderVectorArt()}
      {pack.meta.thumbnail && !imgFailed && (
        <img
          src={pack.meta.thumbnail}
          alt={pack.meta.name}
          referrerPolicy="no-referrer"
          onError={() => setImgFailed(true)}
          className="absolute inset-0 w-full h-full object-cover"
        />
      )}
      <div className="absolute top-2.5 right-2.5 px-2 py-0.5 rounded-[var(--radius-sm)] bg-slate-950/75 backdrop-blur-sm border border-white/15 text-[11px] font-mono tabular-nums font-semibold text-slate-100">
        {pack.meta.defaultAspectRatio}
      </div>
    </div>
  );
}

export function PackLauncherView({
  packs,
  startingPackId,
  resolvedDark,
  onToggleTheme,
  onStartPack,
  onOpenAssetVault,
  onNotify,
}: PackLauncherViewProps) {
  const [skillPreviewPack, setSkillPreviewPack] = useState<ProductionPack | null>(null);

  return (
    <div className="h-dvh w-full flex flex-col bg-canvas text-text overflow-hidden">
      {/* Minimal Top Bar */}
      <header className="h-14 shrink-0 border-b border-border bg-surface/90 backdrop-blur-md">
        <div className="h-full max-w-[1360px] mx-auto px-4 sm:px-6 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="w-8 h-8 rounded-[var(--radius-md)] bg-primary text-primary-fg inline-flex items-center justify-center shadow-[var(--shadow-sm)] shrink-0">
              <Clapperboard className="w-4 h-4" strokeWidth={2} />
            </span>
            <div className="min-w-0">
              <span className="text-sm font-bold tracking-tight text-text block leading-tight">
                {VI.app.brand}
              </span>
              <span className="text-[11px] text-text-subtle block leading-tight">
                7 Gói sản xuất độc lập · Phiên làm việc mới sạch sẽ
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <Button
              variant="secondary"
              size="sm"
              className="whitespace-nowrap"
              leftIcon={<FolderArchive className="w-3.5 h-3.5" />}
              onClick={onOpenAssetVault}
            >
              {VI.app.actions.assetVaultLink}
            </Button>
            <IconButton
              label={resolvedDark ? 'Chuyển sang giao diện Sáng' : 'Chuyển sang giao diện Tối'}
              icon={resolvedDark ? <Sun className="w-4 h-4" strokeWidth={1.75} /> : <Moon className="w-4 h-4" strokeWidth={1.75} />}
              onClick={onToggleTheme}
            />
          </div>
        </div>
      </header>

      {/* Main Scrollable Launcher Grid */}
      <main className="flex-1 min-h-0 overflow-y-auto overscroll-contain">
        <div className="max-w-[1360px] mx-auto px-4 sm:px-6 py-8 sm:py-10 space-y-8">
          {/* Hero Heading */}
          <div className="max-w-2xl space-y-2">
            <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-text">
              Chọn phong cách để bắt đầu phiên sản xuất mới
            </h1>
            <p className="text-sm text-text-muted leading-relaxed">
              Mỗi gói tự động khóa sẵn đạo cụ, góc máy, ánh sáng, phụ đề và tệp luật viết kịch bản riêng. Không lưu lịch sử dự án cũ — thành phẩm tự động lưu gọn vào thư mục <code className="font-mono text-xs text-text px-1 py-0.5 rounded bg-surface-subtle border border-border">product/</code>.
            </p>
          </div>

          {/* 7 Production Pack Cards */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4 sm:gap-5">
            {packs.map((pack) => {
              const isStarting = startingPackId === pack.id;
              return (
                <article
                  key={pack.id}
                  className="group rounded-[var(--radius-lg)] bg-surface border border-border hover:border-primary/50 shadow-[var(--shadow-sm)] hover:shadow-[var(--shadow-md)] transition-all overflow-hidden flex flex-col"
                >
                  <PackPreviewArtwork pack={pack} />

                  <div className="p-4 flex-1 flex flex-col justify-between gap-4">
                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between gap-2">
                        <h2 className="text-sm font-bold text-text leading-snug group-hover:text-primary transition-colors">
                          {pack.meta.name}
                        </h2>
                      </div>
                      <p className="text-xs text-text-muted leading-relaxed line-clamp-2">
                        {pack.meta.description}
                      </p>
                      <div className="pt-1 text-[11px] font-mono tabular-nums text-text-subtle">
                        {pack.meta.resolution.width}×{pack.meta.resolution.height} · {pack.meta.fps}fps ·{' '}
                        {pack.engine.stageMode}
                      </div>
                    </div>

                    <div className="flex items-center gap-2 pt-2 border-t border-border/70">
                      <Button
                        variant="secondary"
                        size="sm"
                        className="flex-1 whitespace-nowrap"
                        leftIcon={<BookOpen className="w-3.5 h-3.5" />}
                        onClick={() => setSkillPreviewPack(pack)}
                      >
                        Xem Skill
                      </Button>
                      <Button
                        variant="primary"
                        size="sm"
                        className="flex-1 whitespace-nowrap"
                        loading={isStarting}
                        disabled={Boolean(startingPackId) && !isStarting}
                        rightIcon={<ArrowRight className="w-3.5 h-3.5" />}
                        onClick={() => onStartPack(pack.id)}
                      >
                        Bắt đầu
                      </Button>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        </div>
      </main>

      <PackSkillModal
        open={Boolean(skillPreviewPack)}
        pack={skillPreviewPack}
        onClose={() => setSkillPreviewPack(null)}
        onStartPack={onStartPack}
        onNotify={onNotify}
      />
    </div>
  );
}
