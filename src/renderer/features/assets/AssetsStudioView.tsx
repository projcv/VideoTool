import { ArrowLeft, Box, Image as ImageIcon, Users } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import type { ProductionPack } from '../../../packs';
import type { Project, StudioLibrary } from '../../../shared/schemas';

const EMPTY_STUDIO_LIBRARY: StudioLibrary = {
  version: 1,
  updatedAt: '',
  characters: [],
  customBackgrounds: [],
  customObjects: [],
};
import { studioApi } from '../../services/apiClient';
import type { TtsVoiceOption } from '../../services/ttsClient';
import { Button, Tabs } from '../../ui';
import { CharactersView } from '../characters/CharactersView';
import { BackgroundsManager } from './BackgroundsManager';
import { PropsManager } from './PropsManager';

export type AssetsSubTab = 'characters' | 'backgrounds' | 'props';

export interface AssetsStudioViewProps {
  project: Project;
  activePack?: ProductionPack | null;
  standaloneMode?: boolean;
  onBackToLauncher?: () => void;
  localVoices: readonly TtsVoiceOption[];
  initialSubTab?: AssetsSubTab;
  focusNonce?: number;
  onUpdateProject: (updater: (prev: Project) => Project) => void;
  onAssetVaultMutated?: () => void;
  onNotify: (tone: 'success' | 'error' | 'warning' | 'info', message: string) => void;
}

export function AssetsStudioView({
  project,
  activePack,
  standaloneMode = false,
  onBackToLauncher,
  localVoices,
  initialSubTab = 'characters',
  focusNonce = 0,
  onUpdateProject,
  onAssetVaultMutated,
  onNotify,
}: AssetsStudioViewProps) {
  const [subTab, setSubTab] = useState<AssetsSubTab>(initialSubTab);
  const [library, setLibrary] = useState<StudioLibrary>(EMPTY_STUDIO_LIBRARY);

  useEffect(() => {
    setSubTab(initialSubTab);
  }, [initialSubTab, focusNonce]);

  useEffect(() => {
    let active = true;
    studioApi
      .getLibrary()
      .then((lib) => {
        if (active) setLibrary(lib);
      })
      .catch(() => {
        // Fallback silently to empty library if offline
      });
    return () => {
      active = false;
    };
  }, []);

  const persistLibrary = useCallback(
    async (updater: (prev: StudioLibrary) => StudioLibrary, successMessage?: string) => {
      const next = updater(library);
      setLibrary(next);
      try {
        const saved = await studioApi.saveLibrary(next);
        setLibrary(saved);
        onAssetVaultMutated?.();
        if (successMessage) onNotify('success', successMessage);
      } catch (err) {
        onNotify(
          'error',
          err instanceof Error ? err.message : 'Không thể lưu vào Kho tài nguyên dùng lại.',
        );
      }
    },
    [library, onAssetVaultMutated, onNotify],
  );

  return (
    <div className="h-full min-h-0 flex flex-col gap-3 overflow-hidden">
      {/* Clean single-row header — zero redundant "Kho lưu lâu dài: 0 nhân vật..." banner */}
      <div className="shrink-0 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5 min-w-0">
          {standaloneMode && onBackToLauncher && (
            <Button
              variant="secondary"
              size="sm"
              className="shrink-0"
              leftIcon={<ArrowLeft className="w-3.5 h-3.5" />}
              onClick={onBackToLauncher}
            >
              Về chọn gói
            </Button>
          )}
          <div className="min-w-0">
            <h1 className="text-lg sm:text-xl font-bold tracking-tight text-text truncate">
              {standaloneMode ? 'Kho tài nguyên dùng lại' : 'Tài nguyên phiên & Kho dùng lại'}
            </h1>
            <p className="text-xs text-text-muted truncate">
              Mọi nhân vật, bối cảnh và đạo cụ tự tạo được lưu bền vững để dùng lại cho mọi phiên sản xuất.
            </p>
          </div>
        </div>

        <div className="shrink-0">
          <Tabs<AssetsSubTab>
            activeId={subTab}
            onChange={setSubTab}
            items={[
              {
                id: 'characters',
                label: 'Nhân vật',
                icon: <Users className="w-4 h-4" />,
              },
              {
                id: 'backgrounds',
                label: 'Bối cảnh',
                icon: <ImageIcon className="w-4 h-4" />,
              },
              {
                id: 'props',
                label: 'Vật thể & Đạo cụ',
                icon: <Box className="w-4 h-4" />,
              },
            ]}
          />
        </div>
      </div>

      {/* Active 2-Pane Manager */}
      <div className="flex-1 min-h-0 overflow-hidden">
        {subTab === 'characters' && (
          <CharactersView
            project={project}
            activePack={activePack}
            localVoices={localVoices}
            libraryCharacters={library.characters}
            onUpdateProject={onUpdateProject}
            onSaveCharacterToLibrary={(char) => {
              void persistLibrary(
                (prev) => {
                  const exists = prev.characters.some((c) => c.id === char.id);
                  return {
                    ...prev,
                    characters: exists
                      ? prev.characters.map((c) => (c.id === char.id ? char : c))
                      : [...prev.characters, char],
                  };
                },
                `Đã lưu nhân vật "${char.name}" vào Kho dùng lại.`,
              );
            }}
            onDeleteCharacterFromLibrary={(charId) => {
              void persistLibrary(
                (prev) => ({
                  ...prev,
                  characters: prev.characters.filter((c) => c.id !== charId),
                }),
                'Đã gỡ nhân vật khỏi Kho dùng lại.',
              );
            }}
            onLocalCastMutated={onAssetVaultMutated}
            onNotify={onNotify}
          />
        )}

        {subTab === 'backgrounds' && (
          <BackgroundsManager
            project={project}
            activePack={activePack}
            libraryBackgrounds={library.customBackgrounds}
            onUpdateProject={onUpdateProject}
            onSaveToLibrary={(bg) => {
              void persistLibrary(
                (prev) => {
                  const exists = prev.customBackgrounds.some((b) => b.id === bg.id);
                  return {
                    ...prev,
                    customBackgrounds: exists
                      ? prev.customBackgrounds.map((b) => (b.id === bg.id ? bg : b))
                      : [...prev.customBackgrounds, bg],
                  };
                },
                `Đã lưu bối cảnh "${bg.label}" vào Kho dùng lại.`,
              );
            }}
            onDeleteFromLibrary={(bgId) => {
              void persistLibrary(
                (prev) => ({
                  ...prev,
                  customBackgrounds: prev.customBackgrounds.filter((b) => b.id !== bgId),
                }),
                'Đã xóa bối cảnh khỏi Kho dùng lại.',
              );
            }}
            onNotify={onNotify}
          />
        )}

        {subTab === 'props' && (
          <PropsManager
            project={project}
            activePack={activePack}
            libraryObjects={library.customObjects}
            onUpdateProject={onUpdateProject}
            onSaveToLibrary={(obj) => {
              void persistLibrary(
                (prev) => {
                  const exists = prev.customObjects.some((o) => o.id === obj.id);
                  return {
                    ...prev,
                    customObjects: exists
                      ? prev.customObjects.map((o) => (o.id === obj.id ? obj : o))
                      : [...prev.customObjects, obj],
                  };
                },
                `Đã lưu vật thể "${obj.label}" vào Kho dùng lại.`,
              );
            }}
            onDeleteFromLibrary={(objId) => {
              void persistLibrary(
                (prev) => ({
                  ...prev,
                  customObjects: prev.customObjects.filter((o) => o.id !== objId),
                }),
                'Đã xóa vật thể khỏi Kho dùng lại.',
              );
            }}
            onNotify={onNotify}
          />
        )}
      </div>
    </div>
  );
}
