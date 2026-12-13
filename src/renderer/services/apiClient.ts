import type { AudioLineMeta, Character, Project, QaReport, Script, Timeline } from '../../shared/schemas';

export interface ProjectSummary {
  id: string;
  name: string;
  topic: string;
  shotCount: number;
  characterCount: number;
  updatedAt: string;
  createdAt: string;
}

export interface SystemCapabilities {
  ffmpegAvailable: boolean;
  ffmpegVersion: string | null;
  ffprobeAvailable: boolean;
  serverLocalTtsConfigured: boolean;
  geminiConfigured: boolean;
}

async function parseJsonResponse<T>(res: Response): Promise<T> {
  const data = (await res.json().catch(() => ({}))) as { message?: string } & T;
  if (!res.ok) {
    throw new Error(data.message || `Lỗi máy chủ (HTTP ${res.status})`);
  }
  return data;
}

export const studioApi = {
  async getCapabilities(): Promise<SystemCapabilities> {
    const res = await fetch('/api/system/capabilities');
    return parseJsonResponse<SystemCapabilities>(res);
  },

  async listProjects(): Promise<ProjectSummary[]> {
    const res = await fetch('/api/projects');
    const data = await parseJsonResponse<{ projects: ProjectSummary[] }>(res);
    return data.projects;
  },

  async openProject(id: string): Promise<Project> {
    const res = await fetch(`/api/projects/${encodeURIComponent(id)}`);
    const data = await parseJsonResponse<{ project: Project }>(res);
    return data.project;
  },

  async createProject(name: string, topic?: string): Promise<Project> {
    const res = await fetch('/api/projects', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name, topic }),
    });
    const data = await parseJsonResponse<{ project: Project }>(res);
    return data.project;
  },

  async saveProject(project: Project): Promise<Project> {
    const res = await fetch(`/api/projects/${encodeURIComponent(project.id)}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(project),
    });
    const data = await parseJsonResponse<{ project: Project }>(res);
    return data.project;
  },

  async duplicateProject(id: string, name: string): Promise<Project> {
    const res = await fetch(`/api/projects/${encodeURIComponent(id)}/duplicate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name }),
    });
    const data = await parseJsonResponse<{ project: Project }>(res);
    return data.project;
  },

  async deleteProject(id: string): Promise<void> {
    const res = await fetch(`/api/projects/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    });
    await parseJsonResponse<{ ok: boolean }>(res);
  },

  async generateScript(
    payload: {
      topic: string;
      shotCount: number;
      characters: Character[];
      targetSeconds: number;
      model: string;
    },
    signal?: AbortSignal,
  ): Promise<{ script: Script; attempts: number; warnings: string[] }> {
    const res = await fetch('/api/gemini/script', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
      signal,
    });
    return parseJsonResponse<{ script: Script; attempts: number; warnings: string[] }>(res);
  },

  async extendScript(
    payload: {
      script: Script;
      characters: Character[];
      deficitSeconds: number;
      model: string;
    },
    signal?: AbortSignal,
  ): Promise<Script> {
    const res = await fetch('/api/gemini/extend', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
      signal,
    });
    const data = await parseJsonResponse<{ script: Script }>(res);
    return data.script;
  },

  async checkTtsCache(
    projectId: string,
    payload: { text: string; voice: string; speed: number; provider: 'vieneu-local' | 'gemini-tts' },
  ): Promise<{ hit: boolean; cacheHash: string; normalizedText: string; meta: AudioLineMeta | null }> {
    const res = await fetch(`/api/projects/${encodeURIComponent(projectId)}/tts/check-cache`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    return parseJsonResponse(res);
  },

  async saveLocalTtsWav(
    projectId: string,
    payload: {
      shotId: string;
      lineIndex: number;
      text: string;
      voice: string;
      speed: number;
      wavBase64: string;
    },
    signal?: AbortSignal,
  ): Promise<{ meta: AudioLineMeta; cacheHit: boolean }> {
    const res = await fetch(`/api/projects/${encodeURIComponent(projectId)}/tts/save-local`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
      signal,
    });
    return parseJsonResponse(res);
  },

  async synthesizeGeminiTts(
    projectId: string,
    payload: {
      shotId: string;
      lineIndex: number;
      text: string;
      voice: string;
      speed: number;
      emotion?: string;
    },
    signal?: AbortSignal,
  ): Promise<{ meta: AudioLineMeta; cacheHit: boolean }> {
    const res = await fetch(`/api/projects/${encodeURIComponent(projectId)}/tts/gemini`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
      signal,
    });
    return parseJsonResponse(res);
  },

  audioUrl(projectId: string, fileName: string): string {
    return `/api/projects/${encodeURIComponent(projectId)}/audio/${encodeURIComponent(fileName)}`;
  },

  outUrl(projectId: string, fileName: string): string {
    return `/api/projects/${encodeURIComponent(projectId)}/out/${encodeURIComponent(fileName)}`;
  },

  async initFfmpegExport(
    projectId: string,
    payload: { width: number; height: number; fps: number; totalFrames: number; crf: number; encoder: string },
  ): Promise<{ jobId: string; fileName: string }> {
    const res = await fetch(`/api/projects/${encodeURIComponent(projectId)}/export/init`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    return parseJsonResponse(res);
  },

  async pushExportFrame(projectId: string, jobId: string, rgba: Uint8Array, signal?: AbortSignal): Promise<void> {
    const res = await fetch(
      `/api/projects/${encodeURIComponent(projectId)}/export/${encodeURIComponent(jobId)}/frame`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/octet-stream' },
        body: rgba.buffer as ArrayBuffer,
        signal,
      },
    );
    await parseJsonResponse(res);
  },

  async finishFfmpegExport(
    projectId: string,
    jobId: string,
    timeline: Timeline,
    overflowWarnings: number,
  ): Promise<{ videoFileName: string; srtFileName: string; qaReport: QaReport }> {
    const res = await fetch(
      `/api/projects/${encodeURIComponent(projectId)}/export/${encodeURIComponent(jobId)}/finish`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ timeline, overflowWarnings }),
      },
    );
    return parseJsonResponse(res);
  },

  async cancelFfmpegExport(projectId: string, jobId: string): Promise<void> {
    await fetch(`/api/projects/${encodeURIComponent(projectId)}/export/${encodeURIComponent(jobId)}/cancel`, {
      method: 'POST',
    }).catch(() => {});
  },
};
