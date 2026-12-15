import { Box, Image, Users } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { PROP_MANIFEST } from '../../../shared/assets';
import type {
  Character,
  NamedCustomBackground,
  NamedCustomObject,
  Project,
  StudioLibrary,
} from '../../../shared/schemas';
import { getAllBuiltin3DScenes } from '../../lib/sceneCatalog';
import { studioApi } from '../../services/apiClient';
import type { TtsVoiceOption } from '../../services/ttsClient';
import { CharactersView } from '../characters/CharactersView';
import { BackgroundsManager } from './BackgroundsManager';
import { PropsManager } from './PropsManager';

export type AssetStudioSubTab = 'characters' | 'backgrounds' | 'props';

export interface AssetsStudioViewProps {
  project: Project;
  localVoices: readonly TtsVoiceOption[];
  initialSubTab?: AssetStudioSubTab;
  subTabNonce?: number;
  onUpdateProject: (updater: (prev: Project) => Project) => void;
  onNotify: (tone: 'success' | 'error' | 'warning' | 'info', message: string) => void;
}

const EMPTY_LIBRARY: StudioLibrary = {
  version: 1,
  updatedAt: '',
  characters: [],
  customBackgrounds: [],
  customObjects: [],
};

export function AssetsStudioView({
  project,
  localVoices,
  initialSubTab = 'characters',
  subTabNonce,
  onUpdateProject,
  onNotify,
}: AssetsStudioViewProps) {
  const [subTab, setSubTab] = useState<AssetStudioSubTab>(initialSubTab);
  const [library, setLibrary] = useState<StudioLibrary>(EMPTY_LIBRARY);

  useEffect(() => {
    setSubTab(initialSubTab);
  }, [initialSubTab, subTabNonce]);

  useEffect(() => {
    let active = true;
    studioApi
      .getLibrary()
      .then((loaded) => {
        if (active) setLibrary(loaded);
      })
      .catch(() => {
        // Giữ kho trống nếu chưa có tệp trên đĩa
      });
    return () => {
      active = false;
    };
  }, []);

  const persistLibrary = useCallback(
    async (updater: (prev: StudioLibrary) => StudioLibrary, successMsg: string) => {
      const next = updater(library);
      try {
        const saved = await studioApi.saveLibrary(next);
        setLibrary(saved);
        onNotify('success', successMsg);
      } catch (err) {
        onNotify('error', err instanceof Error ? err.message : 'Không thể lưu vào Kho dùng chung.');
      }
    },
    [library, onNotify],
  );

  const handleSaveCharacterToLibrary = useCallback(
    async (char: Character) => {
      const clone = JSON.parse(JSON.stringify(char)) as Character;
      await persistLibrary(
        (prev) => ({
          ...prev,
          characters: [...prev.characters.filter((c) => c.id !== clone.id), clone],
        }),
        `Đã lưu nhân vật "${char.name}" vào Kho dùng chung để tái sử dụng cho mọi video.`,
      );
    },
    [persistLibrary],
  );

  const handleDeleteCharacterFromLibrary = useCallback(
    async (charId: string) => {
      await persistLibrary(
        (prev) => ({
          ...prev,
          characters: prev.characters.filter((c) => c.id !== charId),
        }),
        'Đã xóa nhân vật khỏi Kho dùng chung.',
      );
    },
    [persistLibrary],
  );

  const handleSaveBgToLibrary = useCallback(
    async (bg: NamedCustomBackground) => {
      const clone = JSON.parse(JSON.stringify(bg)) as NamedCustomBackground;
      await persistLibrary(
        (prev) => ({
          ...prev,
          customBackgrounds: [...prev.customBackgrounds.filter((b) => b.id !== clone.id), clone],
        }),
        `Đã lưu bối cảnh "${bg.label ?? bg.id}" vào Kho dùng chung.`,
      );
    },
    [persistLibrary],
  );

  const handleDeleteBgFromLibrary = useCallback(
    async (bgId: string) => {
      await persistLibrary(
        (prev) => ({
          ...prev,
          customBackgrounds: prev.customBackgrounds.filter((b) => b.id !== bgId),
        }),
        'Đã xóa bối cảnh khỏi Kho dùng chung.',
      );
    },
    [persistLibrary],
  );

  const handleSaveObjToLibrary = useCallback(
    async (obj: NamedCustomObject) => {
      const clone = JSON.parse(JSON.stringify(obj)) as NamedCustomObject;
      await persistLibrary(
        (prev) => ({
          ...prev,
          customObjects: [...prev.customObjects.filter((o) => o.id !== clone.id), clone],
        }),
        `Đã lưu vật thể "${obj.label ?? obj.id}" vào Kho dùng chung.`,
      );
    },
    [persistLibrary],
  );

  const handleDeleteObjFromLibrary = useCallback(
    async (objId: string) => {
      await persistLibrary(
        (prev) => ({
          ...prev,
          customObjects: prev.customObjects.filter((o) => o.id !== objId),
        }),
        'Đã xóa vật thể khỏi Kho dùng chung.',
      );
    },
    [persistLibrary],
  );

  const charCount = project.characters.length;
  const bgCount = getAllBuiltin3DScenes().length + (project.script.customBackgrounds?.length ?? 0);
  const propCount = PROP_MANIFEST.length + (project.script.customObjects?.length ?? 0);

  return (
    <div className="flex flex-col gap-3 lg:h-full lg:min-h-0">
      {/* Thanh chuyển đổi 3 phân khu: Nhân vật | Bối cảnh | Vật thể & Đạo cụ */}
      <div className="flex flex-wrap items-center justify-between gap-3 px-1 shrink-0">
        <div
          role="tablist"
          aria-label="Phân khu quản lý tài nguyên"
          className="inline-flex items-center p-1 rounded-[var(--radius-lg)] border border-border bg-surface-subtle gap-1"
        >
          {(
            [
              {
                id: 'characters' as const,
                label: 'Nhân vật',
                count: charCount,
                icon: <Users className="w-3.5 h-3.5 shrink-0" />,
              },
              {
                id: 'backgrounds' as const,
                label: 'Bối cảnh',
                count: bgCount,
                icon: <Image className="w-3.5 h-3.5 shrink-0" />,
              },
              {
                id: 'props' as const,
                label: 'Vật thể & Đạo cụ',
                count: propCount,
                icon: <Box className="w-3.5 h-3.5 shrink-0" />,
              },
            ] as const
          ).map((item) => {
            const active = subTab === item.id;
            return (
              <button
                key={item.id}
                role="tab"
                type="button"
                aria-selected={active}
                onClick={() => setSubTab(item.id)}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[var(--radius-md)] text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                  active
                    ? 'bg-surface text-text border border-border shadow-xs'
                    : 'text-text-muted hover:text-text border border-transparent'
                }`}
              >
                {item.icon}
                <span>{item.label}</span>
                <span className="font-mono tabular-nums text-[11px] opacity-75">{item.count}</span>
              </button>
            );
          })}
        </div>

        <p className="text-xs text-text-muted hidden sm:block font-mono tabular-nums" title="Kho dùng chung được lưu lâu dài trên máy để dùng lại qua các dự án mới">
          Kho lưu lâu dài: {library.characters.length} nhân vật · {library.customBackgrounds.length} bối cảnh ·{' '}
          {library.customObjects.length} vật thể
        </p>
      </div>

      {/* Không gian làm việc theo phân khu đang mở — chỉ mount 1 PixiJS WebGL context tại một thời điểm */}
      <div className="flex-1 min-h-0">
        {subTab === 'characters' && (
          <CharactersView
            project={project}
            localVoices={localVoices}
            libraryCharacters={library.characters}
            onSaveCharacterToLibrary={handleSaveCharacterToLibrary}
            onDeleteCharacterFromLibrary={handleDeleteCharacterFromLibrary}
            onUpdateProject={onUpdateProject}
            onNotify={onNotify}
          />
        )}

        {subTab === 'backgrounds' && (
          <BackgroundsManager
            project={project}
            library={library}
            onUpdateProject={onUpdateProject}
            onSaveToLibrary={handleSaveBgToLibrary}
            onDeleteFromLibrary={handleDeleteBgFromLibrary}
            onNotify={onNotify}
          />
        )}

        {subTab === 'props' && (
          <PropsManager
            project={project}
            library={library}
            onUpdateProject={onUpdateProject}
            onSaveToLibrary={handleSaveObjToLibrary}
            onDeleteFromLibrary={handleDeleteObjFromLibrary}
            onNotify={onNotify}
          />
        )}
      </div>
    </div>
  );
}
