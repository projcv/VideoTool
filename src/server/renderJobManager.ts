export type ExportJobKind = 'ffmpeg' | 'remotion';

export interface ActiveExportJobInfo {
  jobId: string;
  projectId: string;
  kind: ExportJobKind;
  startedAt: number;
}

export class ExportBusyError extends Error {
  readonly statusCode = 409;
  readonly activeJobs: ActiveExportJobInfo[];

  constructor(message: string, activeJobs: ActiveExportJobInfo[]) {
    super(message);
    this.name = 'ExportBusyError';
    this.activeJobs = activeJobs;
  }
}

const activeExportJobs = new Map<string, ActiveExportJobInfo>();

export function getMaxConcurrentExports(): number {
  const raw = Number(process.env.MAX_CONCURRENT_EXPORTS ?? 1);
  if (!Number.isFinite(raw)) return 1;
  return Math.max(1, Math.min(4, Math.floor(raw)));
}

export function getActiveExportJobs(): ActiveExportJobInfo[] {
  return Array.from(activeExportJobs.values());
}

export function acquireExportSlot(job: {
  jobId: string;
  projectId: string;
  kind: ExportJobKind;
}): void {
  if (activeExportJobs.has(job.jobId)) {
    return;
  }
  const maxConcurrent = getMaxConcurrentExports();
  if (activeExportJobs.size >= maxConcurrent) {
    const running = getActiveExportJobs();
    const first = running[0];
    const kindLabel = first?.kind === 'remotion' ? 'Remotion' : 'FFmpeg';
    throw new ExportBusyError(
      `Hệ thống đang xuất một video khác (${kindLabel} · dự án "${first?.projectId ?? 'khác'}"). Vui lòng chờ hoàn tất hoặc hủy tác vụ hiện tại trước khi bắt đầu mới.`,
      running,
    );
  }
  activeExportJobs.set(job.jobId, {
    jobId: job.jobId,
    projectId: job.projectId,
    kind: job.kind,
    startedAt: Date.now(),
  });
}

export function releaseExportSlot(jobId: string): void {
  activeExportJobs.delete(jobId);
}

export function resetExportSlotsForTests(): void {
  activeExportJobs.clear();
}
