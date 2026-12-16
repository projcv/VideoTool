import type { PackAssetCatalog, PackId, ProductionPack } from '../../packs';
import type { CompileScriptResult } from '../../packs/scriptCompiler/types';
import type { AspectRatio, AudioLineMeta, Character, Project, QaReport, StudioLibrary, Timeline } from '../../shared/schemas';

export interface ProductExportArchiveResult {
  outputDir: string;
  relativeOutputDir: string;
  folderName: string;
  slug: string;
  videoPath: string;
  scriptPath: string;
  videoFileName: string;
  scriptFileName: string;
}

export interface PackListResponse {
  packs: ProductionPack[];
  defaultPackId: PackId;
}

export interface PackContextResponse {
  pack: ProductionPack;
  skillMarkdown: string;
  assetCatalog: PackAssetCatalog;
  assetCatalogMarkdown: string;
  sampleScript: string;
}

export interface CompilePackScriptResponse extends CompileScriptResult {
  agentErrorReport: string;
}

export interface LocalVoiceProfile {
  id: string;
  label: string;
  gender?: 'male' | 'female' | 'neutral';
  region?: string;
  samplePath?: string;
  notes?: string;
}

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
  remotionAvailable?: boolean;
  remotionBrowserPath?: string | null;
  serverLocalTtsConfigured: boolean;
}

export interface PublishCapabilities {
  youtube: { enabled: boolean };
  tiktok: { enabled: boolean };
}

export interface LocalCharactersResponse {
  configured: boolean;
  characters: Character[];
}

export interface PublishVideoResult {
  ok: boolean;
  platform: 'youtube' | 'tiktok';
  url?: string;
  studioUrl?: string;
  output: string;
}

export interface LocalMusicTrack {
  id: string;
  fileName: string;
  label: string;
  sizeBytes: number;
}

export interface LocalMusicListResponse {
  configured?: boolean;
  musicDir: string;
  tracks: LocalMusicTrack[];
}

export interface RemotionExportJobStatus {
  jobId: string;
  projectId: string;
  status: 'bundling' | 'rendering' | 'muxing' | 'done' | 'error' | 'canceled';
  stageLabel: string;
  renderedFrames: number;
  totalFrames: number;
  percent: number;
  fpsSpeed: number;
  etaSec: number;
  result?: {
    videoFileName: string;
    srtFileName: string;
    qaReport: QaReport;
    productOutput?: ProductExportArchiveResult;
  };
  error?: string;
}

export interface LicenseStatusSnapshot {
  enforcement: 'off' | 'optional' | 'required';
  state:
    | 'DEV_UNRESTRICTED'
    | 'ACTIVE'
    | 'UNACTIVATED'
    | 'EXPIRED'
    | 'CLOCK_ROLLBACK'
    | 'UPDATE_REQUIRED'
    | 'INVALID';
  licensed: boolean;
  serverConfigured: boolean;
  aiProxyEnabled: boolean;
  appVersion: string;
  deviceId: string;
  deviceLabel: string;
  fingerprintVersion: number;
  deviceHashShort: string;
  plan: string | null;
  features: string[];
  licenseId: string | null;
  leaseExpiresAt: string | null;
  leaseRefreshAfter: string | null;
  licenseExpiresAt: string | null;
  needsRefresh: boolean;
  clockRollbackDetected: boolean;
  lastErrorCode: string | null;
  lastMessage: string | null;
  lastSyncedAt: string | null;
}

let cachedSessionToken: string | null = null;

function getSessionToken(): string | null {
  if (cachedSessionToken !== null) return cachedSessionToken || null;
  if (typeof document === 'undefined') return null;
  const meta = document.querySelector('meta[name="cs-session-token"]');
  cachedSessionToken = meta?.getAttribute('content')?.trim() ?? '';
  return cachedSessionToken || null;
}

function appendSessionTokenQuery(url: string): string {
  const token = getSessionToken();
  if (!token) return url;
  const sep = url.includes('?') ? '&' : '?';
  return `${url}${sep}st=${encodeURIComponent(token)}`;
}

async function apiFetch(input: string, init: RequestInit = {}): Promise<Response> {
  const token = getSessionToken();
  const headers = new Headers(init.headers);
  if (token && !headers.has('X-Session-Token')) {
    headers.set('X-Session-Token', token);
  }
  return fetch(input, { ...init, headers });
}

async function parseJsonResponse<T>(res: Response): Promise<T> {
  const data = (await res.json().catch(() => ({}))) as { message?: string; code?: string } & T;
  if (!res.ok) {
    const err = new Error(data.message || `Lỗi máy chủ (HTTP ${res.status})`) as Error & {
      code?: string;
      status?: number;
    };
    err.code = data.code;
    err.status = res.status;
    throw err;
  }
  return data;
}

export const studioApi = {
  async getLicenseStatus(): Promise<LicenseStatusSnapshot> {
    const res = await apiFetch('/api/license/status');
    return parseJsonResponse<LicenseStatusSnapshot>(res);
  },

  async activateLicense(licenseKey: string): Promise<LicenseStatusSnapshot> {
    const res = await apiFetch('/api/license/activate', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ licenseKey }),
    });
    return parseJsonResponse<LicenseStatusSnapshot>(res);
  },

  async validateLicense(): Promise<LicenseStatusSnapshot> {
    const res = await apiFetch('/api/license/validate', { method: 'POST' });
    return parseJsonResponse<LicenseStatusSnapshot>(res);
  },

  async heartbeatLicense(): Promise<LicenseStatusSnapshot> {
    const res = await apiFetch('/api/license/heartbeat', { method: 'POST' });
    return parseJsonResponse<LicenseStatusSnapshot>(res);
  },

  async deactivateLicense(): Promise<LicenseStatusSnapshot> {
    const res = await apiFetch('/api/license/deactivate', { method: 'POST' });
    return parseJsonResponse<LicenseStatusSnapshot>(res);
  },

  async getLocalTtsProxyHealth(signal?: AbortSignal): Promise<{
    status?: string;
    engine?: string;
    sample_rate?: number;
    message?: string;
  }> {
    const res = await apiFetch('/api/local-tts/health', { signal });
    return parseJsonResponse(res);
  },

  async getLocalTtsProxyVoices(signal?: AbortSignal): Promise<{
    voices?: Array<
      string | { id?: string; name?: string; label?: string; gender?: string; region?: string; featured?: number | null }
    >;
  }> {
    const res = await apiFetch('/api/local-tts/voices', { signal });
    return parseJsonResponse(res);
  },

  async synthesizeLocalTtsProxy(
    payload: { text: string; voice: string; speed: number },
    signal?: AbortSignal,
  ): Promise<{ audio_base64?: string; wav_base64?: string; audio?: string }> {
    const res = await apiFetch('/api/local-tts/synthesize', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
      signal,
    });
    return parseJsonResponse(res);
  },

  async getCapabilities(): Promise<SystemCapabilities> {
    const res = await apiFetch('/api/system/capabilities');
    return parseJsonResponse<SystemCapabilities>(res);
  },

  async getPacks(): Promise<PackListResponse> {
    const res = await apiFetch('/api/packs');
    return parseJsonResponse<PackListResponse>(res);
  },

  async getPackContext(packId: PackId): Promise<PackContextResponse> {
    const res = await apiFetch(`/api/packs/${encodeURIComponent(packId)}/context`);
    return parseJsonResponse<PackContextResponse>(res);
  },

  async createFreshSession(payload: {
    packId: PackId;
    title?: string;
    aspectRatio?: AspectRatio;
  }): Promise<{ session: Project; project: Project }> {
    const res = await apiFetch('/api/sessions/fresh', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    return parseJsonResponse<{ session: Project; project: Project }>(res);
  },

  async compilePackScript(
    packId: PackId,
    payload: {
      rawText: string;
      acceptedFixIds?: readonly string[];
      existingCharacters?: readonly Character[];
      applyAutoDirect?: boolean;
    },
  ): Promise<CompilePackScriptResponse> {
    const res = await apiFetch(`/api/packs/${encodeURIComponent(packId)}/compile-script`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    return parseJsonResponse<CompilePackScriptResponse>(res);
  },

  async getLocalVoices(): Promise<{ voices: LocalVoiceProfile[] }> {
    const res = await apiFetch('/api/local-voices');
    return parseJsonResponse<{ voices: LocalVoiceProfile[] }>(res);
  },

  async saveLocalVoice(voice: LocalVoiceProfile): Promise<{ voices: LocalVoiceProfile[] }> {
    const res = await apiFetch('/api/local-voices', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(voice),
    });
    return parseJsonResponse<{ voices: LocalVoiceProfile[] }>(res);
  },

  async deleteLocalVoice(voiceId: string): Promise<{ voices: LocalVoiceProfile[] }> {
    const res = await apiFetch(`/api/local-voices/${encodeURIComponent(voiceId)}`, {
      method: 'DELETE',
    });
    return parseJsonResponse<{ voices: LocalVoiceProfile[] }>(res);
  },

  async listProjects(): Promise<ProjectSummary[]> {
    const res = await apiFetch('/api/projects');
    const data = await parseJsonResponse<{ projects: ProjectSummary[] }>(res);
    return data.projects;
  },

  async openProject(id: string): Promise<Project> {
    const res = await apiFetch(`/api/projects/${encodeURIComponent(id)}`);
    const data = await parseJsonResponse<{ project: Project }>(res);
    return data.project;
  },

  async createProject(name: string, topic?: string): Promise<Project> {
    const res = await apiFetch('/api/projects', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name, topic }),
    });
    const data = await parseJsonResponse<{ project: Project }>(res);
    return data.project;
  },

  async saveProject(project: Project): Promise<Project> {
    const res = await apiFetch(`/api/projects/${encodeURIComponent(project.id)}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(project),
    });
    const data = await parseJsonResponse<{ project: Project }>(res);
    return data.project;
  },

  async duplicateProject(id: string, name: string): Promise<Project> {
    const res = await apiFetch(`/api/projects/${encodeURIComponent(id)}/duplicate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name }),
    });
    const data = await parseJsonResponse<{ project: Project }>(res);
    return data.project;
  },

  async deleteProject(id: string): Promise<void> {
    const res = await apiFetch(`/api/projects/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    });
    await parseJsonResponse<{ ok: boolean }>(res);
  },

  async checkTtsCache(
    projectId: string,
    payload: {
      text: string;
      voice: string;
      speed: number;
      provider: 'vieneu-local';
      pronunciationMap?: Record<string, string>;
    },
  ): Promise<{ hit: boolean; cacheHash: string; normalizedText: string; meta: AudioLineMeta | null }> {
    const res = await apiFetch(`/api/projects/${encodeURIComponent(projectId)}/tts/check-cache`, {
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
      pronunciationMap?: Record<string, string>;
    },
    signal?: AbortSignal,
  ): Promise<{ meta: AudioLineMeta; cacheHit: boolean }> {
    const res = await apiFetch(`/api/projects/${encodeURIComponent(projectId)}/tts/save-local`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
      signal,
    });
    return parseJsonResponse(res);
  },

  audioUrl(projectId: string, fileName: string): string {
    return appendSessionTokenQuery(
      `/api/projects/${encodeURIComponent(projectId)}/audio/${encodeURIComponent(fileName)}`,
    );
  },

  outUrl(projectId: string, fileName: string): string {
    return appendSessionTokenQuery(
      `/api/projects/${encodeURIComponent(projectId)}/out/${encodeURIComponent(fileName)}`,
    );
  },

  async uploadExternalBackground(
    projectId: string,
    payload: { fileName: string; mimeType: 'image/png' | 'image/jpeg' | 'image/webp'; dataBase64: string },
  ): Promise<{ fileName: string; imagePath: string; sizeBytes: number }> {
    const res = await apiFetch(`/api/projects/${encodeURIComponent(projectId)}/backgrounds/upload`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    return parseJsonResponse(res);
  },

  async getLibrary(): Promise<StudioLibrary> {
    const res = await apiFetch('/api/library');
    const data = await parseJsonResponse<{ library: StudioLibrary }>(res);
    return data.library;
  },

  async saveLibrary(library: StudioLibrary): Promise<StudioLibrary> {
    const res = await apiFetch('/api/library', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(library),
    });
    const data = await parseJsonResponse<{ library: StudioLibrary }>(res);
    return data.library;
  },

  async uploadLibraryAsset(payload: {
    kind: 'background' | 'prop';
    fileName: string;
    mimeType: 'image/png' | 'image/jpeg' | 'image/webp';
    dataBase64: string;
  }): Promise<{ fileName: string; imagePath: string; sizeBytes: number }> {
    const res = await apiFetch('/api/library/upload-asset', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    return parseJsonResponse(res);
  },

  async initFfmpegExport(
    projectId: string,
    payload: { width: number; height: number; fps: number; totalFrames: number; crf: number; encoder: string },
  ): Promise<{ jobId: string; fileName: string }> {
    const res = await apiFetch(`/api/projects/${encodeURIComponent(projectId)}/export/init`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    return parseJsonResponse(res);
  },

  async pushExportFrame(projectId: string, jobId: string, rgba: Uint8Array, signal?: AbortSignal): Promise<void> {
    const body =
      rgba.byteOffset === 0 && rgba.byteLength === rgba.buffer.byteLength
        ? (rgba.buffer as ArrayBuffer)
        : (rgba.slice().buffer as ArrayBuffer);
    const res = await apiFetch(
      `/api/projects/${encodeURIComponent(projectId)}/export/${encodeURIComponent(jobId)}/frame`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/octet-stream' },
        body,
        signal,
      },
    );
    await parseJsonResponse(res);
  },

  async pushExportFramesBatch(
    projectId: string,
    jobId: string,
    batchRgba: Uint8Array,
    signal?: AbortSignal,
  ): Promise<{ receivedFrames: number; framesInBatch: number }> {
    const body =
      batchRgba.byteOffset === 0 && batchRgba.byteLength === batchRgba.buffer.byteLength
        ? (batchRgba.buffer as ArrayBuffer)
        : (batchRgba.slice().buffer as ArrayBuffer);
    const res = await apiFetch(
      `/api/projects/${encodeURIComponent(projectId)}/export/${encodeURIComponent(jobId)}/frames`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/octet-stream' },
        body,
        signal,
      },
    );
    return parseJsonResponse(res);
  },

  async finishFfmpegExport(
    projectId: string,
    jobId: string,
    timeline: Timeline,
    overflowWarnings: number,
  ): Promise<{
    videoFileName: string;
    srtFileName: string;
    qaReport: QaReport;
    productOutput?: ProductExportArchiveResult;
  }> {
    const res = await apiFetch(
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
    await apiFetch(`/api/projects/${encodeURIComponent(projectId)}/export/${encodeURIComponent(jobId)}/cancel`, {
      method: 'POST',
    }).catch(() => {});
  },

  async startRemotionExport(
    projectId: string,
    payload: { timeline: Timeline; width: number; height: number; fps: number; crf: number },
  ): Promise<{ jobId: string; status: RemotionExportJobStatus }> {
    const res = await apiFetch(`/api/projects/${encodeURIComponent(projectId)}/export/remotion/start`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    return parseJsonResponse(res);
  },

  async getRemotionExportStatus(
    projectId: string,
    jobId: string,
    signal?: AbortSignal,
  ): Promise<RemotionExportJobStatus> {
    const res = await apiFetch(
      `/api/projects/${encodeURIComponent(projectId)}/export/remotion/${encodeURIComponent(jobId)}/status`,
      { signal },
    );
    return parseJsonResponse(res);
  },

  async cancelRemotionExport(projectId: string, jobId: string): Promise<void> {
    await apiFetch(
      `/api/projects/${encodeURIComponent(projectId)}/export/remotion/${encodeURIComponent(jobId)}/cancel`,
      { method: 'POST' },
    ).catch(() => {});
  },

  async getPublishCapabilities(): Promise<PublishCapabilities> {
    const res = await apiFetch('/api/publish/capabilities');
    return parseJsonResponse<PublishCapabilities>(res);
  },

  async getLocalCharacters(): Promise<LocalCharactersResponse> {
    const res = await apiFetch('/api/local-characters');
    return parseJsonResponse<LocalCharactersResponse>(res);
  },

  async saveLocalCharacter(char: Character): Promise<LocalCharactersResponse> {
    const res = await apiFetch('/api/local-characters', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(char),
    });
    return parseJsonResponse<LocalCharactersResponse>(res);
  },

  async deleteLocalCharacter(charId: string): Promise<LocalCharactersResponse> {
    const res = await apiFetch(`/api/local-characters/${encodeURIComponent(charId)}`, {
      method: 'DELETE',
    });
    return parseJsonResponse<LocalCharactersResponse>(res);
  },

  async getLocalMusic(): Promise<LocalMusicListResponse> {
    const res = await apiFetch('/api/local-music');
    return parseJsonResponse<LocalMusicListResponse>(res);
  },

  localMusicWavUrl(fileName: string): string {
    return `/api/local-music/${encodeURIComponent(fileName)}/wav48k`;
  },

  async uploadLocalMusic(payload: {
    fileName: string;
    dataBase64: string;
  }): Promise<LocalMusicListResponse & { track: LocalMusicTrack }> {
    const res = await apiFetch('/api/local-music/upload', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    return parseJsonResponse<LocalMusicListResponse & { track: LocalMusicTrack }>(res);
  },

  async publishVideo(
    projectId: string,
    payload: {
      platform: 'youtube' | 'tiktok';
      videoFileName: string;
      title?: string;
      description?: string;
      tags?: string[];
      privacyStatus?: 'private' | 'unlisted' | 'public';
    },
  ): Promise<PublishVideoResult> {
    const res = await apiFetch(`/api/projects/${encodeURIComponent(projectId)}/publish`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    return parseJsonResponse<PublishVideoResult>(res);
  },
};
