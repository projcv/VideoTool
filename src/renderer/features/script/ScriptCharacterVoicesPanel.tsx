import { ChevronDown, Dices, Mic, Play, RotateCcw } from 'lucide-react';
import { useMemo, useState } from 'react';
import type { Character, Project } from '../../../shared/schemas';
import { makeLineKey } from '../../../shared/timeline';
import {
  buildCharacterVoiceOptions,
  getVoiceDisplayLabel,
  pickAlternateVoiceForCharacter,
  resolveVoiceForCharacter,
  type TtsVoiceOption,
} from '../../services/ttsClient';
import { Button, IconButton, Select, StatusPill } from '../../ui';

export interface ScriptCharacterVoicesPanelProps {
  project: Project;
  localVoices: readonly TtsVoiceOption[];
  previewingCharacterId: string | null;
  onChangeCharacterVoice: (characterId: string, nextVoiceId: string) => void;
  onPreviewCharacterVoice: (characterId: string) => void;
}

interface CharacterScriptStats {
  character: Character;
  lineCount: number;
  readyWavCount: number;
  hasSpeakableLine: boolean;
}

export function ScriptCharacterVoicesPanel({
  project,
  localVoices,
  previewingCharacterId,
  onChangeCharacterVoice,
  onPreviewCharacterVoice,
}: ScriptCharacterVoicesPanelProps) {
  const [expanded, setExpanded] = useState(true);

  const characterStats = useMemo<CharacterScriptStats[]>(() => {
    const lineCountMap = new Map<string, number>();
    const readyWavMap = new Map<string, number>();
    const speakableSet = new Set<string>();

    for (const shot of project.script.shots) {
      shot.lines.forEach((line, idx) => {
        lineCountMap.set(line.speaker, (lineCountMap.get(line.speaker) ?? 0) + 1);
        if (line.text.trim()) {
          speakableSet.add(line.speaker);
        }
        if (project.audioMap[makeLineKey(shot.id, idx)]) {
          readyWavMap.set(line.speaker, (readyWavMap.get(line.speaker) ?? 0) + 1);
        }
      });
    }

    return [...project.characters]
      .map((character) => ({
        character,
        lineCount: lineCountMap.get(character.id) ?? 0,
        readyWavCount: readyWavMap.get(character.id) ?? 0,
        hasSpeakableLine: speakableSet.has(character.id),
      }))
      .sort((a, b) => {
        if (b.lineCount !== a.lineCount) return b.lineCount - a.lineCount;
        return a.character.name.localeCompare(b.character.name, 'vi');
      });
  }, [project.characters, project.script.shots, project.audioMap]);

  if (characterStats.length === 0) return null;

  const speakingCount = characterStats.filter((item) => item.lineCount > 0).length;
  const customVoiceCount = characterStats.filter(
    (item) => item.character.voiceId && item.character.voiceId !== 'auto' && item.character.voiceId !== 'default',
  ).length;

  const handleRandomizeVoice = (character: Character) => {
    const nextVoiceId = pickAlternateVoiceForCharacter({
      character,
      settings: project.settings,
      localVoices,
    });
    onChangeCharacterVoice(character.id, nextVoiceId);
  };

  return (
    <section
      aria-label="Giọng đọc nhân vật trong kịch bản"
      className="shrink-0 rounded-[var(--radius-lg)] bg-surface border border-border overflow-hidden"
    >
      <div className="flex flex-wrap items-center justify-between gap-2 px-3.5 py-2.5 bg-surface-subtle/50">
        <button
          type="button"
          onClick={() => setExpanded((v) => !v)}
          aria-expanded={expanded}
          className="flex items-center gap-2 min-w-0 flex-1 text-left"
        >
          <span className="w-6 h-6 rounded-[var(--radius-sm)] bg-primary-soft text-primary inline-flex items-center justify-center shrink-0">
            <Mic className="w-3.5 h-3.5" strokeWidth={2} />
          </span>
          <span className="min-w-0">
            <span className="text-xs font-semibold text-text block truncate">
              Giọng đọc nhân vật trong kịch bản
            </span>
            <span className="text-[11px] text-text-muted block truncate">
              Chọn lại giọng cho từng nhân vật nếu chưa ưng giọng tự động — áp dụng đồng bộ toàn bộ câu thoại.
            </span>
          </span>
        </button>

        <div className="flex items-center gap-1.5 shrink-0">
          <StatusPill tone={speakingCount > 0 ? 'info' : 'neutral'}>
            {speakingCount} nhân vật nói
          </StatusPill>
          <StatusPill tone={customVoiceCount > 0 ? 'success' : 'neutral'}>
            {customVoiceCount > 0 ? `${customVoiceCount} đã chọn riêng` : 'Đang tự động'}
          </StatusPill>
          <Button
            variant="ghost"
            size="sm"
            onClick={() => setExpanded((v) => !v)}
            rightIcon={
              <ChevronDown
                className={['w-3.5 h-3.5 transition-transform duration-150', expanded ? 'rotate-180' : ''].join(' ')}
              />
            }
          >
            {expanded ? 'Thu gọn' : 'Mở chọn giọng'}
          </Button>
        </div>
      </div>

      {expanded && (
        <div className="border-t border-border p-3 max-h-[210px] overflow-y-auto overscroll-contain">
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-2.5">
            {characterStats.map(({ character, lineCount, readyWavCount, hasSpeakableLine }) => {
              const voiceOptions = buildCharacterVoiceOptions({
                character,
                settings: project.settings,
                localVoices,
              });
              const resolved = resolveVoiceForCharacter({
                character,
                settings: project.settings,
                localVoices,
              });
              const isAuto = !character.voiceId || character.voiceId === 'auto' || character.voiceId === 'default';
              const activeVoiceLabel =
                localVoices.length > 0 && resolved.localVoice !== 'default'
                  ? getVoiceDisplayLabel(resolved.localVoice, localVoices)
                  : 'Chưa kết nối giọng cục bộ';
              const isPreviewing = previewingCharacterId === character.id;

              return (
                <div
                  key={character.id}
                  className={[
                    'p-2.5 rounded-[var(--radius-md)] border transition-colors space-y-2',
                    lineCount > 0
                      ? 'bg-surface-subtle/70 border-border'
                      : 'bg-surface-subtle/30 border-border/70 opacity-80',
                  ].join(' ')}
                >
                  <div className="flex items-center justify-between gap-2 min-w-0">
                    <div className="flex items-center gap-2 min-w-0">
                      <span
                        className="w-6 h-6 rounded-full border border-border-strong shrink-0 inline-flex items-center justify-center text-[11px] font-bold text-white"
                        style={{ backgroundColor: character.palette.shirt }}
                        aria-hidden="true"
                      >
                        {character.name.slice(0, 1).toUpperCase()}
                      </span>
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5 min-w-0">
                          <span className="text-xs font-semibold text-text truncate">{character.name}</span>
                          <span className="text-[10px] font-medium px-1.5 py-0.5 rounded bg-surface border border-border text-text-muted shrink-0">
                            {character.gender === 'female' ? 'Nữ' : 'Nam'}
                          </span>
                        </div>
                        <div className="text-[11px] text-text-muted truncate" title={activeVoiceLabel}>
                          {lineCount > 0 ? `${lineCount} câu · ${readyWavCount}/${lineCount} WAV` : 'Chưa có câu thoại'}
                        </div>
                      </div>
                    </div>

                    {!isAuto && (
                      <IconButton
                        label={`Đặt lại giọng tự động cho ${character.name}`}
                        size="sm"
                        variant="ghost"
                        className="w-7 h-7 shrink-0"
                        icon={<RotateCcw className="w-3.5 h-3.5" />}
                        onClick={() => onChangeCharacterVoice(character.id, 'auto')}
                      />
                    )}
                  </div>

                  <div className="flex items-center gap-1.5 min-w-0">
                    <div className="flex-1 min-w-0">
                      <Select
                        size="sm"
                        aria-label={`Chọn giọng đọc cho ${character.name}`}
                        value={character.voiceId || 'auto'}
                        onChange={(e) => onChangeCharacterVoice(character.id, e.target.value)}
                        options={voiceOptions}
                      />
                    </div>

                    <IconButton
                      label={`Đổi ngẫu nhiên giọng khác cho ${character.name}`}
                      size="sm"
                      variant="secondary"
                      className="shrink-0"
                      disabled={localVoices.length === 0}
                      icon={<Dices className="w-3.5 h-3.5" />}
                      onClick={() => handleRandomizeVoice(character)}
                    />

                    <Button
                      variant="secondary"
                      size="sm"
                      className="shrink-0"
                      loading={isPreviewing}
                      disabled={!hasSpeakableLine || Boolean(previewingCharacterId && !isPreviewing)}
                      leftIcon={<Play className="w-3.5 h-3.5" />}
                      title={
                        hasSpeakableLine
                          ? `Nghe thử câu thoại đầu tiên của ${character.name} với giọng này`
                          : `${character.name} chưa có câu thoại nào trong kịch bản để nghe thử`
                      }
                      onClick={() => onPreviewCharacterVoice(character.id)}
                    >
                      Nghe thử
                    </Button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </section>
  );
}
