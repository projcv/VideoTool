import { ArrowRight, Clapperboard, FileText, Sparkles } from 'lucide-react';
import { SAMPLE_SCRIPTS_V32 } from '../../styles/topics/sampleScripts';
import { VI } from '../i18n/vi';
import { Button, Card, StatusPill } from '../ui';

export interface OnboardingViewProps {
  onUseStarterProject: () => void;
  onStartFresh: () => void;
  onLoadSampleV32: (sampleId: string) => void;
}

const STEP_ICONS = [Sparkles, FileText, Clapperboard] as const;

export function OnboardingView({ onUseStarterProject, onStartFresh, onLoadSampleV32 }: OnboardingViewProps) {
  return (
    <div className="max-w-4xl mx-auto py-4 sm:py-8 space-y-6">
      <Card className="overflow-hidden">
        <div className="space-y-5">
          <div className="space-y-2">
            <StatusPill tone="primary" dot>
              {VI.onboarding.eyebrow}
            </StatusPill>
            <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-text leading-snug">
              {VI.onboarding.title}
            </h1>
            <p className="text-sm text-text-muted leading-relaxed max-w-2xl">{VI.onboarding.subtitle}</p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-3.5">
            {VI.onboarding.steps.map((step, idx) => {
              const Icon = STEP_ICONS[idx]!;
              return (
                <div
                  key={step.num}
                  className="p-4 rounded-[var(--radius-md)] bg-surface-subtle border border-border space-y-2"
                >
                  <div className="flex items-center gap-2">
                    <span className="w-7 h-7 rounded-full bg-primary-soft text-primary border border-primary/25 text-xs font-bold font-mono tabular-nums inline-flex items-center justify-center">
                      {step.num}
                    </span>
                    <Icon className="w-4 h-4 text-primary" strokeWidth={1.75} />
                  </div>
                  <h2 className="text-sm font-semibold text-text">{step.title}</h2>
                  <p className="text-xs text-text-muted leading-relaxed">{step.desc}</p>
                </div>
              );
            })}
          </div>

          <div className="flex flex-wrap items-center gap-3 pt-1">
            <Button
              variant="primary"
              size="lg"
              rightIcon={<ArrowRight className="w-4 h-4" strokeWidth={1.75} />}
              onClick={onUseStarterProject}
            >
              {VI.onboarding.useSample}
            </Button>
            <Button variant="secondary" size="lg" onClick={onStartFresh}>
              {VI.onboarding.startFresh}
            </Button>
          </div>
        </div>
      </Card>

      <Card title={VI.onboarding.sampleListTitle} subtitle="Nạp đầy đủ phong cách đa Look, nhân vật, bối cảnh Việt Nam và dữ kiện kiểm chứng">
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          {SAMPLE_SCRIPTS_V32.map((sample) => (
            <button
              key={sample.id}
              type="button"
              onClick={() => onLoadSampleV32(sample.id)}
              className="text-left p-3.5 rounded-[var(--radius-md)] border border-border bg-surface-subtle/60 hover:border-primary/60 hover:bg-primary-soft/30 transition-colors space-y-1.5"
            >
              <div className="flex items-center justify-between gap-2">
                <StatusPill tone="info">{sample.script.style?.primaryLook ?? 'classic'}</StatusPill>
                <span className="text-[11px] font-mono tabular-nums text-text-muted">
                  {sample.script.shots.length} cảnh
                </span>
              </div>
              <div className="text-sm font-semibold text-text leading-snug">{sample.title}</div>
              <p className="text-xs text-text-muted line-clamp-2 leading-relaxed">{sample.subtitle}</p>
            </button>
          ))}
        </div>
      </Card>
    </div>
  );
}
