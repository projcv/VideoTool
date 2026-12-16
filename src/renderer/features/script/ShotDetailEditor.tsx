import { AlertTriangle, Copy, ImagePlus, Layers, Play, Plus, Trash2, Volume2, X } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { validateSceneLogic } from '../../../scene/sceneValidator';
import {
  BACKGROUND_MANIFEST,
  CAMERA_ANGLE_LABELS,
  CAMERA_LABELS,
  CHARACTER_INTERACTION_LABELS,
  CHARACTER_MOTION_LABELS,
  EMOTION_LABELS,
  EXPLAINER_TYPE_LABELS,
  POSE_LABELS,
  PROP_MANIFEST,
  PROP_MOTION_LABELS,
  PROP_SCALE_MODE_LABELS,
  SCENE_TYPE_LABELS,
  SFX_CUE_LABELS,
  SHOT_SIZE_LABELS,
  TIME_OF_DAY_LABELS,
  TRANSITION_LABELS,
  WEATHER_FX_LABELS,
} from '../../../shared/assets';
import type {
  CameraAngle,
  CameraMove,
  CharacterInteraction,
  CharacterMotion,
  Emotion,
  ExplainerBlock,
  Pose,
  Project,
  PropMotion,
  PropScaleMode,
  SceneType,
  Shot,
  ShotSize,
  ShotSfxCue,
  TimeOfDay,
  TransitionType,
  WeatherFx,
} from '../../../shared/schemas';
import { makeLineKey } from '../../../shared/timeline';
import { defaultStyleRegistry } from '../../../styles';
import { VI } from '../../i18n/vi';
import type { ErrorTargetSection } from '../../lib/errorMapper';
import { formatDurationVietnamese } from '../../lib/formatters';
import { getAllBuiltin3DScenes } from '../../lib/sceneCatalog';
import { studioApi } from '../../services/apiClient';
import { readFileAsBase64 } from '../../services/externalBgLoader';
import { buildCharacterVoiceOptions, type TtsVoiceOption } from '../../services/ttsClient';
import type { ProductionPack } from '../../../packs';
import type { PackContextResponse } from '../../services/apiClient';
import {
  Accordion,
  Button,
  FormField,
  IconButton,
  Input,
  Select,
  StatusPill,
  Switch,
  Textarea,
} from '../../ui';

export interface ShotDetailEditorProps {
  project: Project;
  activePack?: ProductionPack | null;
  activePackContext?: PackContextResponse | null;
  shot: Shot;
  shotDurationMs: number;
  localVoices: readonly TtsVoiceOption[];
  activeSectionHint?: ErrorTargetSection;
  synthesizingKey: string | null;
  onChangeShot: (nextShot: Shot) => void;
  onChangeCharacterVoice: (characterId: string, nextVoiceId: string) => void;
  onDuplicateShot: () => void;
  onRequestDeleteShot: () => void;
  onSynthesizeLine: (shotId: string, lineIndex: number) => Promise<void>;
  onOpenAssetsStudio?: (subTab: 'characters' | 'backgrounds' | 'props') => void;
}

const SFX_KEYS = Object.keys(SFX_CUE_LABELS);

export function ShotDetailEditor({
  project,
  activePack,
  activePackContext,
  shot,
  shotDurationMs,
  localVoices,
  activeSectionHint,
  synthesizingKey,
  onChangeShot,
  onChangeCharacterVoice,
  onDuplicateShot,
  onRequestDeleteShot,
  onSynthesizeLine,
  onOpenAssetsStudio,
}: ShotDetailEditorProps) {
  const [openGroups, setOpenGroups] = useState<Record<string, boolean>>({
    lines: true,
    characters: false,
    background: true,
    props: false,
    explainer: false,
    camera: false,
    style: false,
  });

  const audioRef = useRef<HTMLAudioElement | null>(null);
  const bgFileInputRef = useRef<HTMLInputElement | null>(null);
  const [uploadingBg, setUploadingBg] = useState(false);
  const [uploadBgError, setUploadBgError] = useState<string | null>(null);
  const looks = defaultStyleRegistry.listLooks();

  const shotWarnings = useMemo(() => {
    const all = validateSceneLogic(project.script, project.characters, {
      enhanced: project.style?.sceneQuality === 'enhanced',
    });
    return all.filter((w) => w.shotId === shot.id);
  }, [project.script, project.characters, project.style?.sceneQuality, shot.id]);

  const handleUploadExternalBackground = async (file: File | null) => {
    if (!file) return;
    setUploadBgError(null);
    const mimeType = file.type as 'image/png' | 'image/jpeg' | 'image/webp';
    if (!['image/png', 'image/jpeg', 'image/webp'].includes(mimeType)) {
      setUploadBgError('Chỉ hỗ trợ ảnh định dạng PNG, JPG/JPEG hoặc WEBP.');
      return;
    }
    if (file.size > 10 * 1024 * 1024) {
      setUploadBgError('Tệp ảnh vượt quá giới hạn 10 MB.');
      return;
    }
    setUploadingBg(true);
    try {
      const dataBase64 = await readFileAsBase64(file);
      const uploaded = await studioApi.uploadExternalBackground(project.id, {
        fileName: file.name,
        mimeType,
        dataBase64,
      });
      onChangeShot({
        ...shot,
        externalBackground: {
          imagePath: uploaded.imagePath,
          horizonY: shot.externalBackground?.horizonY ?? 973,
          pxPerMeter: shot.externalBackground?.pxPerMeter ?? 300,
          parallaxStrength: shot.externalBackground?.parallaxStrength ?? 0.35,
          licenseNote: shot.externalBackground?.licenseNote ?? '',
        },
      });
    } catch (err) {
      setUploadBgError(err instanceof Error ? err.message : 'Không thể tải ảnh nền lên.');
    } finally {
      setUploadingBg(false);
      if (bgFileInputRef.current) bgFileInputRef.current.value = '';
    }
  };

  useEffect(() => {
    if (!activeSectionHint) return;
    if (activeSectionHint === 'lines') setOpenGroups((g) => ({ ...g, lines: true }));
    if (activeSectionHint === 'background') setOpenGroups((g) => ({ ...g, background: true }));
    if (activeSectionHint === 'characters') setOpenGroups((g) => ({ ...g, characters: true }));
    if (activeSectionHint === 'props') setOpenGroups((g) => ({ ...g, props: true }));
    if (activeSectionHint === 'explainer') setOpenGroups((g) => ({ ...g, explainer: true }));
    if (activeSectionHint === 'style') setOpenGroups((g) => ({ ...g, style: true }));
  }, [activeSectionHint, shot.id]);

  const toggleGroup = (key: string) => (next: boolean) => {
    setOpenGroups((prev) => ({ ...prev, [key]: next }));
  };

  const builtinScenes = useMemo(() => getAllBuiltin3DScenes(), []);

  const packSceneIdSet = useMemo(() => {
    if (activePackContext?.assetCatalog) {
      return new Set(activePackContext.assetCatalog.scenes.map((s) => s.id));
    }
    if (activePack && activePack.assets.allowedSceneIds !== '*') {
      return new Set(activePack.assets.allowedSceneIds);
    }
    return null;
  }, [activePack, activePackContext]);

  const packPropIdSet = useMemo(() => {
    if (activePackContext?.assetCatalog) {
      return new Set(activePackContext.assetCatalog.props.map((p) => p.id));
    }
    if (activePack && activePack.assets.allowedPropIds !== '*') {
      return new Set(activePack.assets.allowedPropIds);
    }
    return null;
  }, [activePack, activePackContext]);

  const bgOptions = useMemo(() => {
    const filteredBuiltins = packSceneIdSet
      ? builtinScenes.filter((b) => packSceneIdSet.has(b.id) || b.id === shot.backgroundId)
      : builtinScenes;
    const list = [
      ...filteredBuiltins.map((b) => ({ value: b.id, label: b.label })),
      ...(project.script.customBackgrounds ?? []).map((cb) => ({
        value: cb.id,
        label: `★ ${cb.label} (Tùy biến)`,
      })),
    ];
    if (shot.backgroundId && !list.some((o) => o.value === shot.backgroundId)) {
      list.unshift({ value: shot.backgroundId, label: `${shot.backgroundId} (Hiện tại)` });
    }
    return list;
  }, [builtinScenes, packSceneIdSet, project.script.customBackgrounds, shot.backgroundId]);

  const propOptions = useMemo(() => {
    const usedPropIds = new Set(shot.props.map((p) => p.propId));
    const filteredProps = packPropIdSet
      ? PROP_MANIFEST.filter((p) => packPropIdSet.has(p.id) || usedPropIds.has(p.id))
      : PROP_MANIFEST;
    return [
      ...filteredProps.map((p) => ({ value: p.id, label: p.label })),
      ...(project.script.customObjects ?? []).map((co) => ({
        value: co.id,
        label: `★ ${co.label} (Tùy biến)`,
      })),
    ];
  }, [packPropIdSet, project.script.customObjects, shot.props]);

  const allowedEmotionOptions = useMemo(() => {
    const allowed = activePack?.character.allowedExpressions;
    return Object.entries(EMOTION_LABELS)
      .filter(([value]) => !allowed || allowed.includes(value as Emotion))
      .map(([value, label]) => ({ value, label }));
  }, [activePack]);

  const allowedPoseOptions = useMemo(() => {
    const allowed = activePack?.character.allowedPoses;
    return Object.entries(POSE_LABELS)
      .filter(([value]) => !allowed || allowed.includes(value as Pose))
      .map(([value, label]) => ({ value, label }));
  }, [activePack]);

  const allowedWeatherOptions = useMemo(() => {
    const allowed = activePack?.assets.allowedOverlayFx;
    return Object.entries(WEATHER_FX_LABELS)
      .filter(([value]) => !allowed || allowed.includes(value as WeatherFx) || value === (shot.weather ?? 'none'))
      .map(([value, label]) => ({ value, label }));
  }, [activePack, shot.weather]);

  const allowedTransitionOptions = useMemo(() => {
    const allowed = activePack?.assets.allowedTransitions;
    return Object.entries(TRANSITION_LABELS)
      .filter(([value]) => !allowed || allowed.includes(value as TransitionType) || value === shot.transition)
      .map(([value, label]) => ({ value, label }));
  }, [activePack, shot.transition]);

  const allowedCameraOptions = useMemo(() => {
    const allowed = activePack?.assets.allowedCameraRigs;
    if (!allowed || allowed.length === 0) {
      return Object.entries(CAMERA_LABELS).map(([value, label]) => ({ value, label }));
    }
    const filtered = Object.entries(CAMERA_LABELS).filter(
      ([value]) => allowed.includes(value) || value === shot.camera,
    );
    return (filtered.length > 0 ? filtered : Object.entries(CAMERA_LABELS)).map(([value, label]) => ({
      value,
      label,
    }));
  }, [activePack, shot.camera]);

  const charOptions = project.characters.map((c) => ({
    value: c.id,
    label: `${c.name} (${c.gender === 'female' ? 'Nữ' : 'Nam'})`,
  }));

  const playExistingWav = (fileName: string) => {
    if (audioRef.current) audioRef.current.pause();
    const audio = new Audio(studioApi.audioUrl(project.id, fileName));
    audioRef.current = audio;
    void audio.play().catch(() => {});
  };

  const updateLine = (idx: number, patch: Partial<Shot['lines'][number]>) => {
    const nextLines = shot.lines.map((l, i) => (i === idx ? { ...l, ...patch } : l));
    onChangeShot({ ...shot, lines: nextLines });
  };

  const addLine = () => {
    const defaultSpeaker = project.characters[0]?.id ?? 'narrator';
    onChangeShot({
      ...shot,
      lines: [
        ...shot.lines,
        { speaker: defaultSpeaker, text: 'Nhập câu thoại mới tại đây...', emotion: 'neutral', pose: 'talk' },
      ],
    });
  };

  const removeLine = (idx: number) => {
    onChangeShot({ ...shot, lines: shot.lines.filter((_, i) => i !== idx) });
  };

  const addCharacterToShot = () => {
    const firstChar = project.characters[0];
    if (!firstChar) return;
    const usedSlots = new Set(shot.characters.map((c) => c.slot));
    const slot = !usedSlots.has('left') ? 'left' : !usedSlots.has('right') ? 'right' : 'center';
    onChangeShot({
      ...shot,
      characters: [
        ...shot.characters,
        {
          characterId: firstChar.id,
          slot,
          facing: slot === 'right' ? 'left' : 'right',
          initialPose: 'idle',
          initialEmotion: 'neutral',
          scale: 1,
          motion: 'none',
          startAtMs: 0,
        },
      ],
    });
  };

  const addPropToShot = () => {
    onChangeShot({
      ...shot,
      props: [
        ...shot.props,
        { propId: PROP_MANIFEST[0]!.id, layer: 'mid', x: 540, y: 920, scale: 1, motion: 'float', startAtMs: 0 },
      ],
    });
  };

  const allowExplainerBoard = activePack?.engine.allowExplainerBoard ?? true;

  const toggleExplainer = (enabled: boolean) => {
    if (!enabled) {
      const { explainer: _removed, ...rest } = shot;
      onChangeShot(rest);
      return;
    }
    if (!allowExplainerBoard) return;
    const nextExp: ExplainerBlock = {
      type: 'bar-chart',
      title: 'So sánh số liệu chính',
      unit: '%',
      items: [
        { label: 'Mục A', value: 40, color: '#3B82F6' },
        { label: 'Mục B', value: 60, color: '#22C55E' },
      ],
    };
    onChangeShot({ ...shot, explainer: nextExp });
  };

  const currentSfx = shot.sfx ?? [];

  return (
    <div className="space-y-4">
      {/* Shot Header */}
      <div className="p-4 rounded-[var(--radius-lg)] bg-surface border border-border space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <StatusPill tone="primary">{shot.id}</StatusPill>
            <span className="text-xs font-mono tabular-nums text-text-muted">
              {formatDurationVietnamese(shotDurationMs)} · {shot.lines.length} câu thoại
            </span>
          </div>
          <div className="flex items-center gap-1.5">
            <Button variant="secondary" size="sm" leftIcon={<Copy className="w-3.5 h-3.5" />} onClick={onDuplicateShot}>
              {VI.app.actions.duplicate}
            </Button>
            <Button variant="ghost" size="sm" className="text-danger hover:bg-danger-soft" leftIcon={<Trash2 className="w-3.5 h-3.5" />} onClick={onRequestDeleteShot}>
              Xóa cảnh
            </Button>
          </div>
        </div>

        <FormField label="Tiêu đề cảnh">
          {({ id }) => (
            <Input
              id={id}
              value={shot.title ?? ''}
              onChange={(e) => onChangeShot({ ...shot, title: e.target.value })}
              placeholder="Mô tả ngắn nội dung cảnh này..."
            />
          )}
        </FormField>
      </div>

      {/* Cảnh báo logic bối cảnh & tỷ lệ cho cảnh hiện tại */}
      {shotWarnings.length > 0 && (
        <div className="p-3 rounded-[var(--radius-md)] bg-warning-soft border border-warning/35 space-y-1.5">
          <div className="flex items-center gap-1.5 text-xs font-semibold text-warning">
            <AlertTriangle className="w-4 h-4 shrink-0" strokeWidth={2} />
            <span>{shotWarnings.length} gợi ý logic bối cảnh & tỷ lệ cho {shot.id}</span>
          </div>
          <ul className="space-y-1 text-xs text-text-muted pl-5 list-disc">
            {shotWarnings.map((w, i) => (
              <li key={`${w.code}-${i}`}>
                <span className="text-text">{w.message}</span>
                {w.suggestion ? <span className="block text-[11px] text-text-subtle">Gợi ý: {w.suggestion}</span> : null}
              </li>
            ))}
          </ul>
        </div>
      )}

      {/* 1. Lời thoại */}
      <Accordion
        title="1. Lời thoại"
        subtitle={`${shot.lines.length} câu thoại · bấm Nghe thử hoặc Tạo lại từng câu`}
        badge={
          shot.lines.length === 0 ? (
            <StatusPill tone="warning">Chưa có thoại</StatusPill>
          ) : (
            <StatusPill tone="success">{shot.lines.length} câu</StatusPill>
          )
        }
        open={openGroups.lines}
        onOpenChange={toggleGroup('lines')}
      >
        <div className="space-y-3">
          {shot.lines.map((line, idx) => {
            const wavMeta = project.audioMap[makeLineKey(shot.id, idx)];
            const synthKey = `${shot.id}:${idx}`;
            const words = line.text.trim() ? line.text.trim().split(/\s+/).length : 0;
            return (
              <div
                key={idx}
                className="p-3.5 rounded-[var(--radius-md)] bg-surface-subtle border border-border space-y-3"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-mono tabular-nums font-semibold text-text-muted">Câu #{idx + 1}</span>
                    <StatusPill tone={wavMeta ? 'success' : 'warning'} dot>
                      {wavMeta ? `WAV ${(wavMeta.durationMs / 1000).toFixed(1)}s` : 'Chưa có WAV'}
                    </StatusPill>
                    {words > 24 && <StatusPill tone="warning">{words} từ (dài)</StatusPill>}
                  </div>
                  <div className="flex items-center gap-1">
                    {wavMeta && (
                      <Button
                        variant="ghost"
                        size="sm"
                        leftIcon={<Play className="w-3.5 h-3.5" />}
                        onClick={() => playExistingWav(wavMeta.fileName)}
                      >
                        Nghe
                      </Button>
                    )}
                    <Button
                      variant="secondary"
                      size="sm"
                      loading={synthesizingKey === synthKey}
                      leftIcon={<Volume2 className="w-3.5 h-3.5" />}
                      onClick={() => void onSynthesizeLine(shot.id, idx)}
                    >
                      {wavMeta ? 'Đọc lại' : 'Tạo WAV'}
                    </Button>
                    <IconButton
                      label={`Xóa câu thoại ${idx + 1}`}
                      size="sm"
                      className="text-danger hover:bg-danger-soft"
                      icon={<Trash2 className="w-3.5 h-3.5" />}
                      onClick={() => removeLine(idx)}
                    />
                  </div>
                </div>

                {(() => {
                  const speakerChar = project.characters.find((c) => c.id === line.speaker);
                  const speakerVoiceOptions = speakerChar
                    ? buildCharacterVoiceOptions({
                        character: speakerChar,
                        settings: project.settings,
                        localVoices,
                      })
                    : [{ value: 'auto', label: 'Chưa có nhân vật' }];
                  return (
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
                      <FormField label="Người nói">
                        {({ id }) => (
                          <Select
                            id={id}
                            value={line.speaker}
                            onChange={(e) => updateLine(idx, { speaker: e.target.value })}
                            options={
                              charOptions.some((c) => c.value === line.speaker)
                                ? charOptions
                                : [{ value: line.speaker, label: `⚠ ${line.speaker} (Chưa có)` }, ...charOptions]
                            }
                          />
                        )}
                      </FormField>
                      <FormField label="Giọng đọc nhân vật">
                        {({ id }) => (
                          <Select
                            id={id}
                            disabled={!speakerChar}
                            value={speakerChar ? speakerChar.voiceId || 'auto' : 'auto'}
                            onChange={(e) => {
                              if (speakerChar) {
                                onChangeCharacterVoice(speakerChar.id, e.target.value);
                              }
                            }}
                            options={speakerVoiceOptions}
                          />
                        )}
                      </FormField>
                      <FormField label="Cảm xúc">
                        {({ id }) => (
                          <Select
                            id={id}
                            value={line.emotion}
                            onChange={(e) => updateLine(idx, { emotion: e.target.value as Emotion })}
                            options={
                              allowedEmotionOptions.some((o) => o.value === line.emotion)
                                ? allowedEmotionOptions
                                : [
                                    { value: line.emotion, label: EMOTION_LABELS[line.emotion] ?? line.emotion },
                                    ...allowedEmotionOptions,
                                  ]
                            }
                          />
                        )}
                      </FormField>
                      <FormField label="Tư thế">
                        {({ id }) => {
                          const poseVal: Pose = line.pose ?? 'talk';
                          return (
                            <Select
                              id={id}
                              value={poseVal}
                              onChange={(e) => updateLine(idx, { pose: e.target.value as Pose })}
                              options={
                                allowedPoseOptions.some((o) => o.value === poseVal)
                                  ? allowedPoseOptions
                                  : [
                                      { value: poseVal, label: POSE_LABELS[poseVal] ?? poseVal },
                                      ...allowedPoseOptions,
                                    ]
                              }
                            />
                          );
                        }}
                      </FormField>
                    </div>
                  );
                })()}

                <FormField
                  label="Nội dung câu thoại"
                  hint="Mẹo: Bọc **từ khóa** để làm nổi bật trong phụ đề Karaoke."
                  error={!line.text.trim() ? 'Không thể đọc câu thoại trống. Hãy nhập nội dung cho câu này.' : undefined}
                >
                  {({ id, describedBy, invalid }) => (
                    <Textarea
                      id={id}
                      rows={2}
                      aria-describedby={describedBy}
                      invalid={invalid}
                      value={line.text}
                      onChange={(e) => updateLine(idx, { text: e.target.value })}
                    />
                  )}
                </FormField>
              </div>
            );
          })}

          <Button variant="soft" size="sm" leftIcon={<Plus className="w-4 h-4" />} onClick={addLine}>
            Thêm câu thoại
          </Button>
        </div>
      </Accordion>

      {/* 2. Nhân vật trong cảnh */}
      <Accordion
        title="2. Nhân vật trong cảnh"
        subtitle={`${shot.characters.length} nhân vật xuất hiện`}
        badge={<StatusPill tone="neutral">{shot.characters.length}</StatusPill>}
        open={openGroups.characters}
        onOpenChange={toggleGroup('characters')}
      >
        <div className="space-y-3">
          {shot.characters.map((sc, idx) => (
            <div key={idx} className="p-3 rounded-[var(--radius-md)] bg-surface-subtle border border-border space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold text-text">Nhân vật #{idx + 1}</span>
                <IconButton
                  label="Gỡ nhân vật khỏi cảnh"
                  size="sm"
                  className="text-danger hover:bg-danger-soft"
                  icon={<Trash2 className="w-3.5 h-3.5" />}
                  onClick={() =>
                    onChangeShot({
                      ...shot,
                      characters: shot.characters.filter((_, i) => i !== idx),
                    })
                  }
                />
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                <FormField label="Nhân vật">
                  {({ id }) => (
                    <Select
                      id={id}
                      value={sc.characterId}
                      onChange={(e) =>
                        onChangeShot({
                          ...shot,
                          characters: shot.characters.map((c, i) =>
                            i === idx ? { ...c, characterId: e.target.value } : c,
                          ),
                        })
                      }
                      options={charOptions}
                    />
                  )}
                </FormField>
                <FormField label="Vị trí (Slot)">
                  {({ id }) => (
                    <Select
                      id={id}
                      value={sc.slot}
                      onChange={(e) =>
                        onChangeShot({
                          ...shot,
                          characters: shot.characters.map((c, i) =>
                            i === idx ? { ...c, slot: e.target.value as 'left' | 'center' | 'right' } : c,
                          ),
                        })
                      }
                      options={[
                        { value: 'left', label: 'Bên trái' },
                        { value: 'center', label: 'Chính giữa' },
                        { value: 'right', label: 'Bên phải' },
                      ]}
                    />
                  )}
                </FormField>
                <FormField label="Chuyển động">
                  {({ id }) => (
                    <Select
                      id={id}
                      value={sc.motion}
                      onChange={(e) =>
                        onChangeShot({
                          ...shot,
                          characters: shot.characters.map((c, i) =>
                            i === idx ? { ...c, motion: e.target.value as CharacterMotion } : c,
                          ),
                        })
                      }
                      options={Object.entries(CHARACTER_MOTION_LABELS).map(([value, label]) => ({ value, label }))}
                    />
                  )}
                </FormField>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 pt-1 border-t border-border/60">
                <FormField label="Hướng nhìn">
                  {({ id }) => (
                    <Select
                      id={id}
                      value={sc.facing}
                      onChange={(e) =>
                        onChangeShot({
                          ...shot,
                          characters: shot.characters.map((c, i) =>
                            i === idx ? { ...c, facing: e.target.value as 'left' | 'right' } : c,
                          ),
                        })
                      }
                      options={[
                        { value: 'right', label: 'Quay sang phải' },
                        { value: 'left', label: 'Quay sang trái' },
                      ]}
                    />
                  )}
                </FormField>
                <FormField label="Tỷ lệ nhân vật (0.5–1.6)">
                  {({ id }) => (
                    <Input
                      id={id}
                      type="number"
                      min={0.5}
                      max={1.6}
                      step={0.05}
                      className="font-mono tabular-nums"
                      value={sc.scale}
                      onChange={(e) =>
                        onChangeShot({
                          ...shot,
                          characters: shot.characters.map((c, i) =>
                            i === idx
                              ? { ...c, scale: Math.max(0.5, Math.min(1.6, Number(e.target.value) || 1)) }
                              : c,
                          ),
                        })
                      }
                    />
                  )}
                </FormField>
                <div className="flex items-end">
                  <Switch
                    checked={Boolean(sc.standAt)}
                    onChange={(enabled) =>
                      onChangeShot({
                        ...shot,
                        characters: shot.characters.map((c, i) => {
                          if (i !== idx) return c;
                          if (!enabled) {
                            const { standAt: _removed, ...rest } = c;
                            return rest;
                          }
                          const defaultX = c.slot === 'left' ? 0.28 : c.slot === 'right' ? 0.72 : 0.5;
                          return { ...c, standAt: { x: defaultX, depth: 0.72 } };
                        }),
                      })
                    }
                    label="Đặt vị trí chiều sâu (standAt)"
                  />
                </div>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 pt-1 border-t border-border/60">
                <FormField label="Tương tác với bối cảnh & vật thể">
                  {({ id }) => (
                    <Select
                      id={id}
                      value={sc.interaction ?? 'none'}
                      onChange={(e) => {
                        const val = e.target.value as CharacterInteraction;
                        onChangeShot({
                          ...shot,
                          characters: shot.characters.map((c, i) =>
                            i === idx ? { ...c, interaction: val } : c,
                          ),
                        });
                      }}
                      options={Object.entries(CHARACTER_INTERACTION_LABELS).map(([value, label]) => ({
                        value,
                        label,
                      }))}
                    />
                  )}
                </FormField>
                <FormField label="Vật thể cầm tay">
                  {({ id }) => (
                    <Select
                      id={id}
                      value={sc.heldPropId ?? ''}
                      onChange={(e) => {
                        const val = e.target.value;
                        onChangeShot({
                          ...shot,
                          characters: shot.characters.map((c, i) => {
                            if (i !== idx) return c;
                            if (!val) {
                              const { heldPropId: _removed, ...rest } = c;
                              return rest;
                            }
                            return { ...c, heldPropId: val };
                          }),
                        });
                      }}
                      options={[
                        { value: '', label: 'Tự động theo tương tác / Không cầm' },
                        ...propOptions,
                      ]}
                    />
                  )}
                </FormField>
                <FormField label="Tay cầm">
                  {({ id }) => (
                    <Select
                      id={id}
                      value={sc.heldHand ?? 'right'}
                      onChange={(e) =>
                        onChangeShot({
                          ...shot,
                          characters: shot.characters.map((c, i) =>
                            i === idx ? { ...c, heldHand: e.target.value as 'left' | 'right' } : c,
                          ),
                        })
                      }
                      options={[
                        { value: 'right', label: 'Tay phải' },
                        { value: 'left', label: 'Tay trái' },
                      ]}
                    />
                  )}
                </FormField>
              </div>
              {sc.interaction &&
                sc.interaction !== 'none' &&
                (sc.interaction === 'skip-stone' ||
                  sc.interaction === 'throw-prop' ||
                  sc.interaction === 'fish-cast' ||
                  sc.interaction === 'pick-up-prop') && (
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                    <FormField label="Bắt đầu tương tác (ms)">
                      {({ id }) => (
                        <Input
                          id={id}
                          type="number"
                          min={0}
                          max={60000}
                          step={100}
                          className="font-mono tabular-nums"
                          value={sc.interactionAtMs ?? 0}
                          onChange={(e) =>
                            onChangeShot({
                              ...shot,
                              characters: shot.characters.map((c, i) =>
                                i === idx
                                  ? { ...c, interactionAtMs: Math.max(0, Number(e.target.value) || 0) }
                                  : c,
                              ),
                            })
                          }
                        />
                      )}
                    </FormField>
                    <FormField label="Đích X (px, tùy chọn)">
                      {({ id }) => (
                        <Input
                          id={id}
                          type="number"
                          min={0}
                          max={1080}
                          step={20}
                          placeholder="Tự động"
                          className="font-mono tabular-nums"
                          value={sc.interactionTargetX ?? ''}
                          onChange={(e) => {
                            const raw = e.target.value.trim();
                            onChangeShot({
                              ...shot,
                              characters: shot.characters.map((c, i) => {
                                if (i !== idx) return c;
                                if (!raw) {
                                  const { interactionTargetX: _removed, ...rest } = c;
                                  return rest;
                                }
                                return {
                                  ...c,
                                  interactionTargetX: Math.max(0, Math.min(1080, Number(raw) || 0)),
                                };
                              }),
                            });
                          }}
                        />
                      )}
                    </FormField>
                    <FormField label="Đích Y (px, tùy chọn)">
                      {({ id }) => (
                        <Input
                          id={id}
                          type="number"
                          min={0}
                          max={1920}
                          step={20}
                          placeholder="Tự động"
                          className="font-mono tabular-nums"
                          value={sc.interactionTargetY ?? ''}
                          onChange={(e) => {
                            const raw = e.target.value.trim();
                            onChangeShot({
                              ...shot,
                              characters: shot.characters.map((c, i) => {
                                if (i !== idx) return c;
                                if (!raw) {
                                  const { interactionTargetY: _removed, ...rest } = c;
                                  return rest;
                                }
                                return {
                                  ...c,
                                  interactionTargetY: Math.max(0, Math.min(1920, Number(raw) || 0)),
                                };
                              }),
                            });
                          }}
                        />
                      )}
                    </FormField>
                  </div>
                )}
              {sc.standAt && (
                <div className="grid grid-cols-2 gap-2.5">
                  <FormField label="Vị trí ngang X (0.05–0.95)">
                    {({ id }) => (
                      <Input
                        id={id}
                        type="number"
                        min={0.05}
                        max={0.95}
                        step={0.05}
                        className="font-mono tabular-nums"
                        value={sc.standAt!.x}
                        onChange={(e) =>
                          onChangeShot({
                            ...shot,
                            characters: shot.characters.map((c, i) =>
                              i === idx && c.standAt
                                ? {
                                    ...c,
                                    standAt: {
                                      ...c.standAt,
                                      x: Math.max(0.05, Math.min(0.95, Number(e.target.value) || 0.5)),
                                    },
                                  }
                                : c,
                            ),
                          })
                        }
                      />
                    )}
                  </FormField>
                  <FormField label="Độ gần mặt đất (0 xa – 1 gần)">
                    {({ id }) => (
                      <Input
                        id={id}
                        type="number"
                        min={0}
                        max={1}
                        step={0.05}
                        className="font-mono tabular-nums"
                        value={sc.standAt!.depth}
                        onChange={(e) =>
                          onChangeShot({
                            ...shot,
                            characters: shot.characters.map((c, i) =>
                              i === idx && c.standAt
                                ? {
                                    ...c,
                                    standAt: {
                                      ...c.standAt,
                                      depth: Math.max(0, Math.min(1, Number(e.target.value) || 0.7)),
                                    },
                                  }
                                : c,
                            ),
                          })
                        }
                      />
                    )}
                  </FormField>
                </div>
              )}
            </div>
          ))}
          <div className="flex flex-wrap items-center gap-2">
            <Button
              variant="soft"
              size="sm"
              leftIcon={<Plus className="w-4 h-4" />}
              disabled={project.characters.length === 0}
              onClick={addCharacterToShot}
            >
              Thêm nhân vật vào cảnh
            </Button>
            {onOpenAssetsStudio && (
              <Button
                variant="secondary"
                size="sm"
                leftIcon={<Layers className="w-3.5 h-3.5" />}
                onClick={() => onOpenAssetsStudio('characters')}
              >
                Quản lý & Tạo nhân vật
              </Button>
            )}
          </div>
        </div>
      </Accordion>

      {/* 3. Bối cảnh & Thời tiết */}
      <Accordion
        title="3. Bối cảnh, Thời điểm & Thời tiết"
        subtitle={`${bgOptions.find((b) => b.value === shot.backgroundId)?.label ?? shot.backgroundId}${shot.timeOfDay ? ` · ${TIME_OF_DAY_LABELS[shot.timeOfDay]}` : ''} · ${WEATHER_FX_LABELS[shot.weather ?? 'none']}`}
        open={openGroups.background}
        onOpenChange={toggleGroup('background')}
      >
        <div className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
            <FormField label={`Bối cảnh 3D (${builtinScenes.length} chuẩn + tùy biến)`}>
              {({ id }) => (
                <Select
                  id={id}
                  value={shot.backgroundId}
                  onChange={(e) => onChangeShot({ ...shot, backgroundId: e.target.value })}
                  options={bgOptions}
                />
              )}
            </FormField>
            <FormField label="Thời điểm trong ngày">
              {({ id }) => (
                <Select
                  id={id}
                  value={shot.timeOfDay ?? ''}
                  onChange={(e) => {
                    const val = e.target.value as TimeOfDay | '';
                    if (!val) {
                      const { timeOfDay: _removed, ...rest } = shot;
                      onChangeShot(rest);
                    } else {
                      onChangeShot({ ...shot, timeOfDay: val });
                    }
                  }}
                  options={[
                    { value: '', label: 'Mặc định theo bối cảnh' },
                    ...Object.entries(TIME_OF_DAY_LABELS).map(([value, label]) => ({ value, label })),
                  ]}
                />
              )}
            </FormField>
            <FormField label="Hiệu ứng thời tiết">
              {({ id }) => (
                <Select
                  id={id}
                  value={shot.weather ?? 'none'}
                  onChange={(e) => onChangeShot({ ...shot, weather: e.target.value as WeatherFx })}
                  options={allowedWeatherOptions}
                />
              )}
            </FormField>
            <div className="sm:col-span-3 flex flex-wrap items-center justify-between gap-2 px-3 py-2 rounded-[var(--radius-sm)] bg-surface-subtle border border-border">
              <p className="text-xs text-text-muted">
                Bong bóng thoại nhân vật đã được tắt trên video — lời thoại hiển thị dưới dạng phụ đề ở phần dưới khung hình (vùng an toàn Shorts/TikTok).
              </p>
              {onOpenAssetsStudio && (
                <Button
                  variant="secondary"
                  size="sm"
                  leftIcon={<Layers className="w-3.5 h-3.5" />}
                  onClick={() => onOpenAssetsStudio('backgrounds')}
                >
                  Quản lý & Sáng tạo bối cảnh
                </Button>
              )}
            </div>
          </div>

          {/* Ảnh nền ngoài tùy biến (R7) */}
          <div className="p-3 rounded-[var(--radius-md)] bg-surface-subtle border border-border space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="space-y-0.5">
                <div className="text-xs font-semibold text-text flex items-center gap-1.5">
                  <ImagePlus className="w-3.5 h-3.5 text-primary" />
                  <span>Ảnh nền ngoài (PNG / JPG / WEBP — tối đa 10 MB)</span>
                </div>
                <p className="text-[11px] text-text-muted">
                  Vui lòng chỉ tải ảnh do bạn sở hữu bản quyền, CC0 hoặc giấy phép thương mại hợp lệ. Áp dụng khi bật chế độ bối cảnh Nâng cao.
                </p>
              </div>
              <div className="flex items-center gap-1.5">
                <input
                  ref={bgFileInputRef}
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  className="hidden"
                  onChange={(e) => void handleUploadExternalBackground(e.target.files?.[0] ?? null)}
                />
                <Button
                  variant="secondary"
                  size="sm"
                  loading={uploadingBg}
                  leftIcon={<ImagePlus className="w-3.5 h-3.5" />}
                  onClick={() => bgFileInputRef.current?.click()}
                >
                  {shot.externalBackground ? 'Đổi ảnh nền' : 'Tải ảnh nền lên'}
                </Button>
                {shot.externalBackground && (
                  <IconButton
                    label="Gỡ ảnh nền ngoài"
                    size="sm"
                    className="text-danger hover:bg-danger-soft"
                    icon={<X className="w-3.5 h-3.5" />}
                    onClick={() => {
                      const { externalBackground: _removed, ...rest } = shot;
                      onChangeShot(rest);
                    }}
                  />
                )}
              </div>
            </div>

            {uploadBgError && (
              <div role="alert" className="text-xs text-danger bg-danger-soft/70 border border-danger/30 rounded-[var(--radius-sm)] px-2.5 py-1.5">
                {uploadBgError}
              </div>
            )}

            {shot.externalBackground && (
              <div className="space-y-2.5 pt-2 border-t border-border/70">
                <div className="flex items-center gap-3">
                  <img
                    src={shot.externalBackground.imagePath}
                    alt="Ảnh nền ngoài đã tải"
                    className="w-12 h-20 object-cover rounded-[var(--radius-sm)] border border-border shrink-0 bg-slate-950"
                  />
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 flex-1">
                    <FormField label="Đường chân trời Y (px)">
                      {({ id }) => (
                        <Input
                          id={id}
                          type="number"
                          min={200}
                          max={1500}
                          className="font-mono tabular-nums"
                          value={shot.externalBackground!.horizonY}
                          onChange={(e) =>
                            onChangeShot({
                              ...shot,
                              externalBackground: {
                                ...shot.externalBackground!,
                                horizonY: Math.max(200, Math.min(1500, Number(e.target.value) || 973)),
                              },
                            })
                          }
                        />
                      )}
                    </FormField>
                    <FormField label="Tỷ lệ px/mét (60–900)">
                      {({ id }) => (
                        <Input
                          id={id}
                          type="number"
                          min={60}
                          max={900}
                          className="font-mono tabular-nums"
                          value={shot.externalBackground!.pxPerMeter}
                          onChange={(e) =>
                            onChangeShot({
                              ...shot,
                              externalBackground: {
                                ...shot.externalBackground!,
                                pxPerMeter: Math.max(60, Math.min(900, Number(e.target.value) || 300)),
                              },
                            })
                          }
                        />
                      )}
                    </FormField>
                    <FormField label="Cường độ thị sai (0–1)">
                      {({ id }) => (
                        <Input
                          id={id}
                          type="number"
                          min={0}
                          max={1}
                          step={0.05}
                          className="font-mono tabular-nums"
                          value={shot.externalBackground!.parallaxStrength}
                          onChange={(e) =>
                            onChangeShot({
                              ...shot,
                              externalBackground: {
                                ...shot.externalBackground!,
                                parallaxStrength: Math.max(0, Math.min(1, Number(e.target.value) || 0.35)),
                              },
                            })
                          }
                        />
                      )}
                    </FormField>
                  </div>
                </div>
                <FormField label="Ghi chú nguồn / bản quyền ảnh">
                  {({ id }) => (
                    <Input
                      id={id}
                      value={shot.externalBackground!.licenseNote ?? ''}
                      onChange={(e) =>
                        onChangeShot({
                          ...shot,
                          externalBackground: {
                            ...shot.externalBackground!,
                            licenseNote: e.target.value,
                          },
                        })
                      }
                      placeholder="VD: Ảnh tự chụp / CC0 Unsplash / Giấy phép thương mại..."
                    />
                  )}
                </FormField>
              </div>
            )}
          </div>
        </div>
      </Accordion>

      {/* 4. Đạo cụ */}
      <Accordion
        title="4. Đạo cụ & Vật thể động"
        subtitle={`${shot.props.length} đạo cụ trong cảnh`}
        badge={<StatusPill tone="neutral">{shot.props.length}</StatusPill>}
        open={openGroups.props}
        onOpenChange={toggleGroup('props')}
      >
        <div className="space-y-3">
          {shot.props.map((prop, idx) => (
            <div key={idx} className="p-3 rounded-[var(--radius-md)] bg-surface-subtle border border-border space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold text-text">Đạo cụ #{idx + 1}</span>
                <IconButton
                  label="Xóa đạo cụ"
                  size="sm"
                  className="text-danger hover:bg-danger-soft"
                  icon={<Trash2 className="w-3.5 h-3.5" />}
                  onClick={() => onChangeShot({ ...shot, props: shot.props.filter((_, i) => i !== idx) })}
                />
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
                <FormField label="Vật thể">
                  {({ id }) => (
                    <Select
                      id={id}
                      value={prop.propId}
                      onChange={(e) =>
                        onChangeShot({
                          ...shot,
                          props: shot.props.map((p, i) => (i === idx ? { ...p, propId: e.target.value } : p)),
                        })
                      }
                      options={propOptions}
                    />
                  )}
                </FormField>
                <FormField label="Chuyển động">
                  {({ id }) => (
                    <Select
                      id={id}
                      value={prop.motion}
                      onChange={(e) =>
                        onChangeShot({
                          ...shot,
                          props: shot.props.map((p, i) =>
                            i === idx ? { ...p, motion: e.target.value as PropMotion } : p,
                          ),
                        })
                      }
                      options={Object.entries(PROP_MOTION_LABELS).map(([value, label]) => ({ value, label }))}
                    />
                  )}
                </FormField>
                <FormField label="Tọa độ X (0–1080)">
                  {({ id }) => (
                    <Input
                      id={id}
                      type="number"
                      className="font-mono tabular-nums"
                      value={prop.x}
                      onChange={(e) =>
                        onChangeShot({
                          ...shot,
                          props: shot.props.map((p, i) => (i === idx ? { ...p, x: Number(e.target.value) || 0 } : p)),
                        })
                      }
                    />
                  )}
                </FormField>
                <FormField label="Tọa độ Y (0–1920)">
                  {({ id }) => (
                    <Input
                      id={id}
                      type="number"
                      className="font-mono tabular-nums"
                      value={prop.y}
                      onChange={(e) =>
                        onChangeShot({
                          ...shot,
                          props: shot.props.map((p, i) => (i === idx ? { ...p, y: Number(e.target.value) || 0 } : p)),
                        })
                      }
                    />
                  )}
                </FormField>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-1 border-t border-border/60">
                <FormField label="Chế độ tỷ lệ đạo cụ (scaleMode)">
                  {({ id }) => (
                    <Select
                      id={id}
                      value={prop.scaleMode ?? ''}
                      onChange={(e) => {
                        const val = e.target.value as PropScaleMode | '';
                        onChangeShot({
                          ...shot,
                          props: shot.props.map((p, i) => {
                            if (i !== idx) return p;
                            if (!val) {
                              const { scaleMode: _removed, ...rest } = p;
                              return rest;
                            }
                            return { ...p, scaleMode: val };
                          }),
                        });
                      }}
                      options={[
                        { value: '', label: 'Tự động theo chủng loại đạo cụ' },
                        ...Object.entries(PROP_SCALE_MODE_LABELS).map(([value, label]) => ({ value, label })),
                      ]}
                    />
                  )}
                </FormField>
                <FormField label="Kích thước thực tùy chỉnh (mét, tùy chọn)">
                  {({ id }) => (
                    <Input
                      id={id}
                      type="number"
                      min={0.05}
                      max={50}
                      step={0.1}
                      placeholder="Mặc định chuẩn thế giới"
                      className="font-mono tabular-nums"
                      value={prop.realSizeM ?? ''}
                      onChange={(e) => {
                        const raw = e.target.value.trim();
                        onChangeShot({
                          ...shot,
                          props: shot.props.map((p, i) => {
                            if (i !== idx) return p;
                            if (!raw) {
                              const { realSizeM: _removed, ...rest } = p;
                              return rest;
                            }
                            return { ...p, realSizeM: Math.max(0.05, Math.min(50, Number(raw) || 1)) };
                          }),
                        });
                      }}
                    />
                  )}
                </FormField>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 pt-1 border-t border-border/60">
                <FormField label="Gắn vào tay nhân vật">
                  {({ id }) => (
                    <Select
                      id={id}
                      value={prop.attachedCharacterId ?? ''}
                      onChange={(e) => {
                        const val = e.target.value;
                        onChangeShot({
                          ...shot,
                          props: shot.props.map((p, i) => {
                            if (i !== idx) return p;
                            if (!val) {
                              const { attachedCharacterId: _a, attachedHand: _h, releaseAtMs: _r, ...rest } = p;
                              return rest;
                            }
                            return { ...p, attachedCharacterId: val, attachedHand: p.attachedHand ?? 'right' };
                          }),
                        });
                      }}
                      options={[
                        { value: '', label: 'Đặt tự do trong cảnh' },
                        ...charOptions,
                      ]}
                    />
                  )}
                </FormField>
                {prop.attachedCharacterId && (
                  <>
                    <FormField label="Tay gắn vật thể">
                      {({ id }) => (
                        <Select
                          id={id}
                          value={prop.attachedHand ?? 'right'}
                          onChange={(e) =>
                            onChangeShot({
                              ...shot,
                              props: shot.props.map((p, i) =>
                                i === idx ? { ...p, attachedHand: e.target.value as 'left' | 'right' } : p,
                              ),
                            })
                          }
                          options={[
                            { value: 'right', label: 'Tay phải' },
                            { value: 'left', label: 'Tay trái' },
                          ]}
                        />
                      )}
                    </FormField>
                    <FormField label="Thả khỏi tay lúc (ms)">
                      {({ id }) => (
                        <Input
                          id={id}
                          type="number"
                          min={0}
                          max={60000}
                          step={100}
                          placeholder="Giữ suốt cảnh"
                          className="font-mono tabular-nums"
                          value={prop.releaseAtMs ?? ''}
                          onChange={(e) => {
                            const raw = e.target.value.trim();
                            onChangeShot({
                              ...shot,
                              props: shot.props.map((p, i) => {
                                if (i !== idx) return p;
                                if (!raw) {
                                  const { releaseAtMs: _removed, ...rest } = p;
                                  return rest;
                                }
                                return { ...p, releaseAtMs: Math.max(0, Number(raw) || 0) };
                              }),
                            });
                          }}
                        />
                      )}
                    </FormField>
                  </>
                )}
                {!prop.attachedCharacterId && prop.motion === 'skip-water' && (
                  <FormField label="Số lần nảy mặt nước (1–8)">
                    {({ id }) => (
                      <Input
                        id={id}
                        type="number"
                        min={1}
                        max={8}
                        step={1}
                        className="font-mono tabular-nums"
                        value={prop.bounceCount ?? 4}
                        onChange={(e) =>
                          onChangeShot({
                            ...shot,
                            props: shot.props.map((p, i) =>
                              i === idx
                                ? { ...p, bounceCount: Math.max(1, Math.min(8, Number(e.target.value) || 4)) }
                                : p,
                            ),
                          })
                        }
                      />
                    )}
                  </FormField>
                )}
              </div>
              <div className="flex flex-wrap items-center gap-4 pt-1 border-t border-border/60">
                <Switch
                  checked={Boolean(prop.glow)}
                  onChange={(enabled) =>
                    onChangeShot({
                      ...shot,
                      props: shot.props.map((p, i) => {
                        if (i !== idx) return p;
                        if (!enabled) {
                          const { glow: _g, glowColor: _gc, ...rest } = p;
                          return rest;
                        }
                        return { ...p, glow: true, glowColor: p.glowColor ?? '#38BDF8' };
                      }),
                    })
                  }
                  label="Phát sáng (Glow)"
                />
                {prop.glow && (
                  <label className="inline-flex items-center gap-1.5 text-xs text-text-muted">
                    <span>Màu sáng</span>
                    <input
                      type="color"
                      aria-label="Màu phát sáng đạo cụ"
                      value={prop.glowColor ?? '#38BDF8'}
                      onChange={(e) =>
                        onChangeShot({
                          ...shot,
                          props: shot.props.map((p, i) =>
                            i === idx ? { ...p, glowColor: e.target.value } : p,
                          ),
                        })
                      }
                      className="w-7 h-7 rounded-[var(--radius-sm)] border border-border-strong bg-transparent p-0.5 cursor-pointer"
                    />
                  </label>
                )}
                <Switch
                  checked={Boolean(prop.stickerOutline)}
                  onChange={(enabled) =>
                    onChangeShot({
                      ...shot,
                      props: shot.props.map((p, i) => {
                        if (i !== idx) return p;
                        if (!enabled) {
                          const { stickerOutline: _s, ...rest } = p;
                          return rest;
                        }
                        return { ...p, stickerOutline: true };
                      }),
                    })
                  }
                  label="Viền trắng Sticker"
                />
              </div>
            </div>
          ))}
          <div className="flex flex-wrap items-center gap-2">
            <Button variant="soft" size="sm" leftIcon={<Plus className="w-4 h-4" />} onClick={addPropToShot}>
              Thêm đạo cụ
            </Button>
            {onOpenAssetsStudio && (
              <Button
                variant="secondary"
                size="sm"
                leftIcon={<Layers className="w-3.5 h-3.5" />}
                onClick={() => onOpenAssetsStudio('props')}
              >
                Quản lý & Chế tạo vật thể
              </Button>
            )}
          </div>
        </div>
      </Accordion>

      {/* 5. Sơ đồ giải thích (chỉ hiển thị cho gói cho phép allowExplainerBoard; ẩn ở các gói kể chuyện) */}
      {allowExplainerBoard ? (
        <Accordion
          title="5. Sơ đồ giải thích (Explainer)"
          subtitle={shot.explainer ? `${EXPLAINER_TYPE_LABELS[shot.explainer.type]} · ${shot.explainer.items.length} mục` : 'Đang tắt'}
          badge={<StatusPill tone={shot.explainer ? 'info' : 'neutral'}>{shot.explainer ? 'Đang bật' : 'Tắt'}</StatusPill>}
          open={openGroups.explainer}
          onOpenChange={toggleGroup('explainer')}
        >
          <div className="space-y-3.5">
            <Switch
              checked={Boolean(shot.explainer)}
              onChange={toggleExplainer}
              label="Hiển thị bảng sơ đồ / biểu đồ minh họa trong cảnh này"
            />

            {shot.explainer && (
              <div className="space-y-3 pt-1">
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                  <FormField label="Loại sơ đồ">
                    {({ id }) => (
                      <Select
                        id={id}
                        value={shot.explainer!.type}
                        onChange={(e) =>
                          onChangeShot({
                            ...shot,
                            explainer: { ...shot.explainer!, type: e.target.value as ExplainerBlock['type'] },
                          })
                        }
                        options={Object.entries(EXPLAINER_TYPE_LABELS).map(([value, label]) => ({ value, label }))}
                      />
                    )}
                  </FormField>
                  <FormField label="Tiêu đề sơ đồ">
                    {({ id }) => (
                      <Input
                        id={id}
                        value={shot.explainer!.title}
                        onChange={(e) =>
                          onChangeShot({ ...shot, explainer: { ...shot.explainer!, title: e.target.value } })
                        }
                      />
                    )}
                  </FormField>
                  <FormField label="Đơn vị">
                    {({ id }) => (
                      <Input
                        id={id}
                        value={shot.explainer!.unit ?? ''}
                        onChange={(e) =>
                          onChangeShot({ ...shot, explainer: { ...shot.explainer!, unit: e.target.value } })
                        }
                        placeholder="tr, %, năm..."
                      />
                    )}
                  </FormField>
                </div>

                <div className="space-y-2">
                  {shot.explainer.items.map((item, idx) => (
                    <div key={idx} className="grid grid-cols-12 gap-2 items-center">
                      <div className="col-span-6">
                        <Input
                          aria-label={`Nhãn mục ${idx + 1}`}
                          value={item.label}
                          onChange={(e) =>
                            onChangeShot({
                              ...shot,
                              explainer: {
                                ...shot.explainer!,
                                items: shot.explainer!.items.map((it, i) =>
                                  i === idx ? { ...it, label: e.target.value } : it,
                                ),
                              },
                            })
                          }
                        />
                      </div>
                      <div className="col-span-3">
                        <Input
                          type="number"
                          aria-label={`Giá trị mục ${idx + 1}`}
                          className="font-mono tabular-nums"
                          value={item.value}
                          onChange={(e) =>
                            onChangeShot({
                              ...shot,
                              explainer: {
                                ...shot.explainer!,
                                items: shot.explainer!.items.map((it, i) =>
                                  i === idx ? { ...it, value: Number(e.target.value) || 0 } : it,
                                ),
                              },
                            })
                          }
                        />
                      </div>
                      <div className="col-span-2">
                        <input
                          type="color"
                          aria-label={`Màu mục ${idx + 1}`}
                          value={item.color}
                          onChange={(e) =>
                            onChangeShot({
                              ...shot,
                              explainer: {
                                ...shot.explainer!,
                                items: shot.explainer!.items.map((it, i) =>
                                  i === idx ? { ...it, color: e.target.value } : it,
                                ),
                              },
                            })
                          }
                          className="w-full h-9 rounded-[var(--radius-sm)] border border-border-strong bg-transparent p-0.5 cursor-pointer"
                        />
                      </div>
                      <div className="col-span-1 flex justify-end">
                        <IconButton
                          label="Xóa mục sơ đồ"
                          size="sm"
                          className="text-danger"
                          icon={<Trash2 className="w-3.5 h-3.5" />}
                          onClick={() =>
                            onChangeShot({
                              ...shot,
                              explainer: {
                                ...shot.explainer!,
                                items: shot.explainer!.items.filter((_, i) => i !== idx),
                              },
                            })
                          }
                        />
                      </div>
                    </div>
                  ))}
                  <Button
                    variant="soft"
                    size="sm"
                    leftIcon={<Plus className="w-4 h-4" />}
                    onClick={() =>
                      onChangeShot({
                        ...shot,
                        explainer: {
                          ...shot.explainer!,
                          items: [
                            ...shot.explainer!.items,
                            { label: `Mục ${shot.explainer!.items.length + 1}`, value: 10, color: '#38BDF8' },
                          ],
                        },
                      })
                    }
                  >
                    Thêm dòng số liệu
                  </Button>
                </div>
              </div>
            )}
          </div>
        </Accordion>
      ) : shot.explainer ? (
        <div className="flex items-center justify-between gap-3 px-4 py-3 rounded-[var(--radius-lg)] bg-surface-muted border border-border text-xs text-text-secondary">
          <span>
            Gói <strong>{activePack?.meta.shortName}</strong> không hiển thị bảng sơ đồ (explainer board đã tự động ẩn khi dựng hình).
          </span>
          <Button variant="ghost" size="sm" onClick={() => toggleExplainer(false)}>
            Gỡ dữ liệu thừa
          </Button>
        </div>
      ) : null}

      {/* 6. Camera, Chuyển cảnh & SFX */}
      <Accordion
        title="6. Camera, Chuyển cảnh & Hiệu ứng âm thanh (SFX)"
        subtitle={`${CAMERA_LABELS[shot.camera]} · ${TRANSITION_LABELS[shot.transition]} · ${currentSfx.length} SFX`}
        open={openGroups.camera}
        onOpenChange={toggleGroup('camera')}
      >
        <div className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <FormField label="Chuyển động Camera">
              {({ id }) => (
                <Select
                  id={id}
                  value={shot.camera}
                  onChange={(e) => onChangeShot({ ...shot, camera: e.target.value as CameraMove })}
                  options={allowedCameraOptions}
                />
              )}
            </FormField>
            <FormField label="Chuyển cảnh vào">
              {({ id }) => (
                <Select
                  id={id}
                  value={shot.transition}
                  onChange={(e) => onChangeShot({ ...shot, transition: e.target.value as TransitionType })}
                  options={allowedTransitionOptions}
                />
              )}
            </FormField>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-1 border-t border-border/60">
            <FormField label="Góc máy (Camera Angle)">
              {({ id }) => (
                <Select
                  id={id}
                  value={shot.cameraAngle ?? ''}
                  onChange={(e) => {
                    const val = e.target.value as CameraAngle | '';
                    if (!val) {
                      const { cameraAngle: _removed, ...rest } = shot;
                      onChangeShot(rest);
                    } else {
                      onChangeShot({ ...shot, cameraAngle: val });
                    }
                  }}
                  options={[
                    { value: '', label: 'Tự động / Ngang tầm mắt' },
                    ...Object.entries(CAMERA_ANGLE_LABELS).map(([value, label]) => ({ value, label })),
                  ]}
                />
              )}
            </FormField>
            <FormField label="Cỡ cảnh (Shot Size)">
              {({ id }) => (
                <Select
                  id={id}
                  value={shot.shotSize ?? ''}
                  onChange={(e) => {
                    const val = e.target.value as ShotSize | '';
                    if (!val) {
                      const { shotSize: _removed, ...rest } = shot;
                      onChangeShot(rest);
                    } else {
                      onChangeShot({ ...shot, shotSize: val });
                    }
                  }}
                  options={[
                    { value: '', label: 'Tự động / Trung cảnh' },
                    ...Object.entries(SHOT_SIZE_LABELS).map(([value, label]) => ({ value, label })),
                  ]}
                />
              )}
            </FormField>
            <FormField label="Độ cao máy quay (mét, tùy chọn)">
              {({ id }) => (
                <Input
                  id={id}
                  type="number"
                  min={0.2}
                  max={25}
                  step={0.1}
                  placeholder="1.55m (ngang mắt)"
                  className="font-mono tabular-nums"
                  value={shot.cameraHeightM ?? ''}
                  onChange={(e) => {
                    const raw = e.target.value.trim();
                    if (!raw) {
                      const { cameraHeightM: _removed, ...rest } = shot;
                      onChangeShot(rest);
                    } else {
                      onChangeShot({ ...shot, cameraHeightM: Math.max(0.2, Math.min(25, Number(raw) || 1.55)) });
                    }
                  }}
                />
              )}
            </FormField>
          </div>

          {/* SFX cues per shot */}
          <div className="space-y-2">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-semibold text-text">Hiệu ứng âm thanh (SFX) trong cảnh</span>
              <Button
                variant="soft"
                size="sm"
                leftIcon={<Plus className="w-3.5 h-3.5" />}
                onClick={() =>
                  onChangeShot({
                    ...shot,
                    sfx: [...currentSfx, { cue: 'ding', atMs: 0, volume: 0.8 }],
                  })
                }
              >
                Thêm SFX
              </Button>
            </div>
            {currentSfx.map((cue: ShotSfxCue, idx) => (
              <div key={idx} className="grid grid-cols-12 gap-2 items-end p-2.5 rounded-[var(--radius-md)] bg-surface-subtle border border-border">
                <div className="col-span-12 sm:col-span-6">
                  <FormField label="Âm thanh">
                    {({ id }) => (
                      <Select
                        id={id}
                        value={cue.cue}
                        onChange={(e) =>
                          onChangeShot({
                            ...shot,
                            sfx: currentSfx.map((s, i) => (i === idx ? { ...s, cue: e.target.value } : s)),
                          })
                        }
                        options={SFX_KEYS.map((k) => ({ value: k, label: SFX_CUE_LABELS[k] ?? k }))}
                      />
                    )}
                  </FormField>
                </div>
                <div className="col-span-5 sm:col-span-2">
                  <FormField label="Mốc (ms)">
                    {({ id }) => (
                      <Input
                        id={id}
                        type="number"
                        min={0}
                        step={100}
                        className="font-mono tabular-nums"
                        value={cue.atMs}
                        onChange={(e) =>
                          onChangeShot({
                            ...shot,
                            sfx: currentSfx.map((s, i) =>
                              i === idx ? { ...s, atMs: Math.max(0, Number(e.target.value) || 0) } : s,
                            ),
                          })
                        }
                      />
                    )}
                  </FormField>
                </div>
                <div className="col-span-5 sm:col-span-3">
                  <FormField label="Âm lượng (0–1)">
                    {({ id }) => (
                      <Input
                        id={id}
                        type="number"
                        min={0}
                        max={1}
                        step={0.1}
                        className="font-mono tabular-nums"
                        value={cue.volume}
                        onChange={(e) =>
                          onChangeShot({
                            ...shot,
                            sfx: currentSfx.map((s, i) =>
                              i === idx
                                ? { ...s, volume: Math.max(0, Math.min(1, Number(e.target.value) || 0.8)) }
                                : s,
                            ),
                          })
                        }
                      />
                    )}
                  </FormField>
                </div>
                <div className="col-span-2 sm:col-span-1 flex justify-end">
                  <IconButton
                    label="Xóa SFX"
                    size="sm"
                    className="text-danger"
                    icon={<Trash2 className="w-3.5 h-3.5" />}
                    onClick={() =>
                      onChangeShot({
                        ...shot,
                        sfx: currentSfx.filter((_, i) => i !== idx),
                      })
                    }
                  />
                </div>
              </div>
            ))}
          </div>
        </div>
      </Accordion>

      {/* 7. Phong cách theo cảnh */}
      <Accordion
        title="7. Phong cách riêng theo cảnh (Look & Loại cảnh)"
        subtitle={`Look: ${shot.look ?? 'Theo Look chính'} · Loại: ${SCENE_TYPE_LABELS[shot.sceneType ?? 'story']}`}
        open={openGroups.style}
        onOpenChange={toggleGroup('style')}
      >
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <FormField label="Ghi đè Look riêng cho cảnh này">
            {({ id }) => (
              <Select
                id={id}
                value={shot.look ?? ''}
                onChange={(e) => {
                  const val = e.target.value;
                  if (!val) {
                    const { look: _removed, ...rest } = shot;
                    onChangeShot(rest);
                  } else {
                    onChangeShot({ ...shot, look: val });
                  }
                }}
                options={[
                  { value: '', label: `Dùng mặc định dự án (${project.style.primaryLook})` },
                  ...looks.map((l) => ({ value: l.manifest.id, label: l.manifest.name })),
                ]}
              />
            )}
          </FormField>
          <FormField label="Phân loại nhịp cảnh (Scene Type)">
            {({ id }) => (
              <Select
                id={id}
                value={shot.sceneType ?? 'story'}
                onChange={(e) => onChangeShot({ ...shot, sceneType: e.target.value as SceneType })}
                options={Object.entries(SCENE_TYPE_LABELS).map(([value, label]) => ({ value, label }))}
              />
            )}
          </FormField>
        </div>
      </Accordion>
    </div>
  );
}
