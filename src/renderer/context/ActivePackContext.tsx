import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import {
  DEFAULT_PACK_ID,
  getPackById,
  PRODUCTION_PACK_LIST,
  type PackId,
  type ProductionPack,
} from '../../packs';
import type { AspectRatio, Project } from '../../shared/schemas';
import { studioApi, type PackContextResponse } from '../services/apiClient';

export interface ActivePackContextValue {
  packs: readonly ProductionPack[];
  loadingPacks: boolean;
  activePack: ProductionPack | null;
  activePackId: PackId | null;
  activePackContext: PackContextResponse | null;
  loadingContext: boolean;
  startingSession: boolean;
  startFreshSession: (
    packId: PackId,
    options?: { title?: string; aspectRatio?: AspectRatio },
  ) => Promise<Project>;
  resetToLauncher: () => void;
  refreshPackContext: (packId?: PackId) => Promise<PackContextResponse | null>;
  loadPackContextPreview: (packId: PackId) => Promise<PackContextResponse>;
}

const ActivePackContext = createContext<ActivePackContextValue | null>(null);

export interface ActivePackProviderProps {
  children: ReactNode;
  onSessionStarted?: (project: Project, pack: ProductionPack) => void;
  onSessionReset?: () => void;
}

export function ActivePackProvider({
  children,
  onSessionStarted,
  onSessionReset,
}: ActivePackProviderProps) {
  const [packs, setPacks] = useState<readonly ProductionPack[]>(PRODUCTION_PACK_LIST);
  const [loadingPacks, setLoadingPacks] = useState(true);
  const [activePackId, setActivePackId] = useState<PackId | null>(null);
  const [activePackContext, setActivePackContext] = useState<PackContextResponse | null>(null);
  const [loadingContext, setLoadingContext] = useState(false);
  const [startingSession, setStartingSession] = useState(false);

  // Load pack definitions from /api/packs (with bundled PRODUCTION_PACK_LIST fallback)
  useEffect(() => {
    let active = true;
    studioApi
      .getPacks()
      .then((res) => {
        if (!active) return;
        if (Array.isArray(res.packs) && res.packs.length > 0) {
          setPacks(res.packs);
        }
      })
      .catch(() => {
        // Fallback silently to bundled PRODUCTION_PACK_LIST
      })
      .finally(() => {
        if (active) setLoadingPacks(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const activePack = useMemo<ProductionPack | null>(() => {
    if (!activePackId) return null;
    return packs.find((p) => p.id === activePackId) ?? getPackById(activePackId) ?? null;
  }, [activePackId, packs]);

  const loadPackContextPreview = useCallback(async (packId: PackId): Promise<PackContextResponse> => {
    return studioApi.getPackContext(packId);
  }, []);

  const refreshPackContext = useCallback(
    async (explicitPackId?: PackId): Promise<PackContextResponse | null> => {
      const targetId = explicitPackId ?? activePackId;
      if (!targetId) return null;
      setLoadingContext(true);
      try {
        const ctx = await studioApi.getPackContext(targetId);
        setActivePackContext(ctx);
        return ctx;
      } catch {
        return null;
      } finally {
        setLoadingContext(false);
      }
    },
    [activePackId],
  );

  const startFreshSession = useCallback(
    async (
      packId: PackId,
      options?: { title?: string; aspectRatio?: AspectRatio },
    ): Promise<Project> => {
      setStartingSession(true);
      try {
        const pack = packs.find((p) => p.id === packId) ?? getPackById(packId) ?? getPackById(DEFAULT_PACK_ID)!;
        const [sessionRes, ctx] = await Promise.all([
          studioApi.createFreshSession({
            packId: pack.id,
            title: options?.title,
            aspectRatio: options?.aspectRatio ?? pack.meta.defaultAspectRatio,
          }),
          studioApi.getPackContext(pack.id).catch(() => null),
        ]);
        const project = sessionRes.session ?? sessionRes.project;
        setActivePackId(pack.id);
        setActivePackContext(ctx);
        onSessionStarted?.(project, pack);
        return project;
      } finally {
        setStartingSession(false);
      }
    },
    [packs, onSessionStarted],
  );

  const resetToLauncher = useCallback(() => {
    setActivePackId(null);
    setActivePackContext(null);
    onSessionReset?.();
  }, [onSessionReset]);

  const value = useMemo<ActivePackContextValue>(
    () => ({
      packs,
      loadingPacks,
      activePack,
      activePackId,
      activePackContext,
      loadingContext,
      startingSession,
      startFreshSession,
      resetToLauncher,
      refreshPackContext,
      loadPackContextPreview,
    }),
    [
      packs,
      loadingPacks,
      activePack,
      activePackId,
      activePackContext,
      loadingContext,
      startingSession,
      startFreshSession,
      resetToLauncher,
      refreshPackContext,
      loadPackContextPreview,
    ],
  );

  return <ActivePackContext.Provider value={value}>{children}</ActivePackContext.Provider>;
}

export function useActivePack(): ActivePackContextValue {
  const ctx = useContext(ActivePackContext);
  if (!ctx) {
    throw new Error('useActivePack phải được dùng bên trong ActivePackProvider.');
  }
  return ctx;
}
