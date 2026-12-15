import type {
  AudioLineMeta,
  CameraMove,
  Character,
  CustomBackground,
  CustomObject,
  Emotion,
  MouthShape,
  Pose,
  Script,
  Settings,
  Shot,
  ShotCharacterPlacement,
  Timeline,
  TimelineLine,
  TimelineShot,
  TimelineWarning,
  TimelineWord,
  TransitionType,
} from './schemas';
import { computeSpringPoseBlend } from '../remotion/motionPhysics';

export function makeLineKey(shotId: string, lineIndex: number): string {
  return `${shotId}-${lineIndex}`;
}

/** Ước lượng thời lượng đọc tiếng Việt (~2.6 từ/giây ≈ 156 từ/phút, chuẩn 85–220 từ/phút) khi chưa tổng hợp TTS */
export function estimateLineDurationMs(text: string, speed = 1.0): number {
  const words = text
    .trim()
    .split(/\s+/)
    .filter(Boolean).length;
  const safeSpeed = Math.max(0.5, Math.min(2.0, speed));
  const baseMs = Math.round(((words / 2.6) * 1000) / safeSpeed) + 450;
  return Math.max(1400, baseMs);
}

/** Quy đổi mốc thời gian tuyệt đối sang khung hình nguyên để chống trôi lệch tích lũy */
export function msToFrame(ms: number, fps: number): number {
  return Math.round((ms * fps) / 1000);
}

/** Quy đổi khung hình sang mốc thời gian tuyệt đối */
export function frameToMs(frameIndex: number, fps: number): number {
  return (frameIndex * 1000) / fps;
}

/** Tạo đường bao giả lập tất định theo độ dài câu thoại khi chưa có WAV thực */
function buildEstimatedEnvelope(durationMs: number, windowMs = 33): number[] {
  const count = Math.max(1, Math.ceil(durationMs / windowMs));
  const envelope: number[] = [];
  for (let i = 0; i < count; i += 1) {
    const progress = i / count;
    // Giả lập nhịp nói âm tiết bằng sóng sin thuần túy (tất định)
    if (progress < 0.04 || progress > 0.94) {
      envelope.push(0.02);
    } else {
      const syllable = Math.abs(Math.sin(i * 0.65)) * 0.72 + Math.abs(Math.sin(i * 0.21)) * 0.28;
      envelope.push(Number(Math.min(1, syllable).toFixed(3)));
    }
  }
  return envelope;
}

/**
 * Ước lượng mốc thời gian từng từ tiếng Việt hoàn toàn tất định theo trọng số âm tiết/dấu câu,
 * căn khớp với thời lượng thực của câu thoại và cửa sổ có năng lượng RMS.
 * Lưu ý: giữ nguyên ranh giới [lineStartMs, lineStartMs + durationMs] của câu thoại.
 */
export function buildWordTimingsForLine(
  text: string,
  lineStartMs: number,
  durationMs: number,
  envelope: readonly number[] = [],
  envelopeWindowMs = 33,
): TimelineWord[] {
  const tokens = text
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (tokens.length === 0 || durationMs <= 0) return [];

  // Tìm khoảng có năng lượng thoại thực từ đường bao RMS (tránh kéo chữ vào khoảng im lặng đầu/cuối WAV)
  let leadTrimMs = 0;
  let trailTrimMs = 0;
  if (envelope.length >= 6) {
    const firstActive = envelope.findIndex((amp) => amp >= 0.08);
    let lastActive = envelope.length - 1;
    while (lastActive > 0 && (envelope[lastActive] ?? 0) < 0.08) {
      lastActive -= 1;
    }
    if (firstActive > 0 && lastActive > firstActive) {
      leadTrimMs = Math.min(Math.round(durationMs * 0.14), firstActive * envelopeWindowMs);
      const silentTailBins = Math.max(0, envelope.length - 1 - lastActive);
      trailTrimMs = Math.min(Math.round(durationMs * 0.14), silentTailBins * envelopeWindowMs);
    }
  }

  const activeStartMs = lineStartMs + leadTrimMs;
  const activeSpanMs = Math.max(120, durationMs - leadTrimMs - trailTrimMs);
  const lineEndMs = lineStartMs + durationMs;

  const emphasisUnitRegex = /^(?:\d+[\d.,/%]*|triệu|tỷ|tỉ|nghìn|ngàn|đồng|vnd|usd|%|không|đừng|bí|quyết|quan|trọng)$/i;

  let insideBoldSpan = false;
  const parsedTokens = tokens.map((raw) => {
    const startsBold = raw.startsWith('**');
    const endsBold = raw.endsWith('**') && raw.length > 2;
    const isMarked = insideBoldSpan || startsBold || endsBold;
    if (startsBold && !endsBold) insideBoldSpan = true;
    else if (endsBold) insideBoldSpan = false;

    const display = raw.replace(/\*\*/g, '');
    return {
      display: display.length > 0 ? display : raw,
      explicitEmphasis: isMarked,
    };
  });

  const weights = parsedTokens.map(({ display }) => {
    const clean = display.replace(/[.,!?;:…"'()[\]]+/g, '');
    let w = Math.max(2, clean.length);
    if (/[,;:]$/.test(display)) w += 1.6;
    else if (/[.!?…]$/.test(display)) w += 2.4;
    return w;
  });
  const totalWeight = weights.reduce((a, b) => a + b, 0) || 1;

  const words: TimelineWord[] = [];
  let cursor = activeStartMs;
  for (let i = 0; i < parsedTokens.length; i += 1) {
    const { display, explicitEmphasis } = parsedTokens[i]!;
    const clean = display.replace(/[.,!?;:…"'()[\]]+/g, '');
    const sliceMs = (weights[i]! / totalWeight) * activeSpanMs;
    const wStart = i === 0 ? lineStartMs : Math.round(cursor);
    const wEnd = i === parsedTokens.length - 1 ? lineEndMs : Math.min(lineEndMs, Math.round(cursor + sliceMs));
    const isAllCaps = clean.length >= 2 && clean === clean.toUpperCase() && /[A-ZÀ-Ỹ]/.test(clean);
    const emphasis = explicitEmphasis || emphasisUnitRegex.test(clean) || /\d/.test(clean) || isAllCaps;

    words.push({
      text: display,
      startMs: wStart,
      endMs: Math.max(wStart + 20, wEnd),
      emphasis,
    });
    cursor += sliceMs;
  }

  return words;
}

/** Xây dựng Timeline thuần khiết từ Script + bản thu WAV thực + Settings */
export function buildTimeline(
  script: Script,
  audioMap: Record<string, AudioLineMeta>,
  settings: Settings,
): Timeline {
  const fps = settings.fps;
  const lineGapMs = settings.lineGapMs;
  const shotTailMs = settings.shotTailMs;
  const minShotMs = settings.minShotMs;

  let cursorMs = 0;
  let hasEstimatedAudio = false;
  const warnings: TimelineWarning[] = [];
  const shots: TimelineShot[] = [];

  script.shots.forEach((shot, shotIndex) => {
    const shotStartMs = cursorMs;
    const shotLines: TimelineLine[] = [];
    let lineCursorMs = shotStartMs + 120; // Khoảng thở đầu cảnh nhẹ

    shot.lines.forEach((line, lineIndex) => {
      const key = makeLineKey(shot.id, lineIndex);
      const audio = audioMap[key];
      const isEstimated = !audio;
      if (isEstimated) hasEstimatedAudio = true;

      const durationMs = audio ? audio.durationMs : estimateLineDurationMs(line.text, settings.ttsSpeed);
      const lineStartMs = lineCursorMs;
      const lineEndMs = lineStartMs + durationMs;

      const speakerPlacement = shot.characters.find((c) => c.characterId === line.speaker);
      const resolvedPose: Pose = line.pose ?? speakerPlacement?.initialPose ?? 'talk';
      const envelope = audio ? audio.envelope : buildEstimatedEnvelope(durationMs, 33);
      const envelopeWindowMs = audio ? audio.envelopeWindowMs : 33;

      shotLines.push({
        key,
        shotId: shot.id,
        lineIndex,
        speaker: line.speaker,
        text: line.text,
        emotion: line.emotion,
        pose: resolvedPose,
        startMs: lineStartMs,
        endMs: lineEndMs,
        startFrame: msToFrame(lineStartMs, fps),
        endFrame: msToFrame(lineEndMs, fps),
        durationMs,
        isEstimated,
        envelope,
        envelopeWindowMs,
        words: buildWordTimingsForLine(line.text, lineStartMs, durationMs, envelope, envelopeWindowMs),
      });

      lineCursorMs = lineEndMs + (lineIndex < shot.lines.length - 1 ? lineGapMs : 0);
    });

    const contentEndMs = lineCursorMs + shotTailMs;
    const rawShotDurationMs = contentEndMs - shotStartMs;
    const enforcedDurationMs = Math.max(minShotMs, rawShotDurationMs);
    const shotEndMs = shotStartMs + enforcedDurationMs;

    if (rawShotDurationMs < minShotMs) {
      warnings.push({
        code: 'SHOT_BELOW_MIN',
        message: `Cảnh ${shot.id} có lời thoại ngắn, đã tự kéo dài lên mức tối thiểu ${(minShotMs / 1000).toFixed(1)}s.`,
      });
    }

    shots.push({
      shotId: shot.id,
      index: shotIndex,
      startMs: shotStartMs,
      endMs: shotEndMs,
      startFrame: msToFrame(shotStartMs, fps),
      endFrame: msToFrame(shotEndMs, fps),
      durationMs: enforcedDurationMs,
      lines: shotLines,
    });

    cursorMs = shotEndMs;
  });

  const totalDurationMs = cursorMs;
  const totalFrames = msToFrame(totalDurationMs, fps);

  if (totalDurationMs < 60000) {
    const deficitMs = 60000 - totalDurationMs;
    warnings.unshift({
      code: 'TOO_SHORT_UNDER_60S',
      message: `Tổng thời lượng hiện tại là ${(totalDurationMs / 1000).toFixed(1)}s (thiếu ${(deficitMs / 1000).toFixed(1)}s so với chuẩn 60s).`,
      deficitMs,
    });
  }

  if (hasEstimatedAudio) {
    warnings.push({
      code: 'MISSING_AUDIO_ESTIMATED',
      message: 'Một số câu thoại chưa tạo giọng đọc thật — thời lượng đang được ước tính tạm theo tốc độ đọc.',
    });
  }

  return {
    fps,
    totalDurationMs,
    totalFrames,
    shots,
    warnings,
  };
}

/** Chọn khẩu hình miệng theo ngưỡng biên độ RMS (đơn điệu tăng theo biên độ) */
export function mouthShapeAt(envelope: readonly number[], localTimeMs: number, windowMs = 33): MouthShape {
  if (envelope.length === 0 || localTimeMs < 0) return 'closed';
  const idx = Math.floor(localTimeMs / Math.max(1, windowMs));
  if (idx < 0 || idx >= envelope.length) return 'closed';
  const amp = envelope[idx] ?? 0;
  if (amp < 0.08) return 'closed';
  if (amp < 0.25) return 'small';
  if (amp < 0.48) return 'medium';
  if (amp < 0.72) return 'round';
  return 'wide';
}

export interface ResolvedCharacterState {
  characterId: string;
  character: Character;
  placement: ShotCharacterPlacement;
  slot: 'left' | 'center' | 'right';
  facing: 'left' | 'right';
  pose: Pose;
  /** Tư thế ngay trước thời điểm chuyển để nội suy mượt không bị giật khung */
  prevPose: Pose;
  /** Hệ số hòa trộn tư thế 0..1 (1 = đã ổn định ở pose hiện tại) */
  poseBlend: number;
  emotion: Emotion;
  mouthShape: MouthShape;
  isSpeaking: boolean;
  /** True khi có nhân vật khác đang nói và nhân vật này đang lắng nghe */
  isListening: boolean;
  /** Hướng quay/nghiêng nhẹ đầu về phía người đang nói (-1 trái, 0 thẳng, +1 phải) */
  listenerLookBias: number;
}

const SLOT_DEFAULT_X: Record<'left' | 'center' | 'right', number> = {
  left: 300,
  center: 540,
  right: 780,
};

export interface ResolvedSceneState {
  timeMs: number;
  shot: Shot;
  customBackground?: CustomBackground;
  customObjects: Record<string, CustomObject>;
  timelineShot: TimelineShot;
  shotLocalTimeMs: number;
  shotProgress: number;
  activeLine: TimelineLine | null;
  activeSpeakerName: string;
  lineLocalTimeMs: number;
  lineProgress: number;
  camera: CameraMove;
  transition: TransitionType;
  transitionProgress: number; // 0..1 trong 350ms đầu cảnh
  characters: ResolvedCharacterState[];
}

/** Giải mã toàn bộ trạng thái khung hình tại thời điểm tuyệt đối timeMs (hàm thuần 100%) */
export function resolveStateAt(
  timeline: Timeline,
  script: Script,
  characters: readonly Character[],
  timeMs: number,
  stageWidth = 1080,
): ResolvedSceneState | null {
  if (timeline.shots.length === 0 || script.shots.length === 0) return null;

  const clampedMs = Math.max(0, Math.min(timeMs, Math.max(0, timeline.totalDurationMs - 1)));
  const timelineShot =
    timeline.shots.find((s) => clampedMs >= s.startMs && clampedMs < s.endMs) ??
    timeline.shots[timeline.shots.length - 1]!;
  const shot = script.shots[timelineShot.index] ?? script.shots[0]!;
  const shotLocalTimeMs = Math.max(0, clampedMs - timelineShot.startMs);
  const shotProgress = timelineShot.durationMs > 0 ? Math.min(1, shotLocalTimeMs / timelineShot.durationMs) : 0;

  const activeLineIdx = timelineShot.lines.findIndex(
    (line) => clampedMs >= line.startMs && clampedMs < line.endMs,
  );
  const activeLine = activeLineIdx >= 0 ? timelineShot.lines[activeLineIdx]! : null;
  const lineLocalTimeMs = activeLine ? Math.max(0, clampedMs - activeLine.startMs) : 0;
  const lineProgress =
    activeLine && activeLine.durationMs > 0 ? Math.min(1, lineLocalTimeMs / activeLine.durationMs) : 0;

  const transitionDurationMs = 350;
  const transitionProgress =
    shot.transition === 'cut' || timelineShot.index === 0
      ? 1
      : Math.min(1, shotLocalTimeMs / transitionDurationMs);

  const charMap = new Map(characters.map((c) => [c.id, c]));
  const fallbackChar = characters[0];
  const activeSpeakerName = activeLine ? (charMap.get(activeLine.speaker)?.name ?? activeLine.speaker) : '';

  const slotDefaultX: Record<'left' | 'center' | 'right', number> = {
    left: Math.round(stageWidth * (300 / 1080)),
    center: Math.round(stageWidth * 0.5),
    right: Math.round(stageWidth * (780 / 1080)),
  };

  const speakerPlacement = activeLine
    ? shot.characters.find((p) => p.characterId === activeLine.speaker)
    : undefined;
  const speakerX = speakerPlacement
    ? (speakerPlacement.x ?? slotDefaultX[speakerPlacement.slot])
    : null;

  const POSE_BLEND_IN_MS = 260;
  const POSE_BLEND_OUT_MS = 280;

  const resolvedCharacters: ResolvedCharacterState[] = shot.characters
    .map((placement) => {
      const charObj = charMap.get(placement.characterId) ?? fallbackChar;
      if (!charObj) return null;
      const isSpeaking = activeLine?.speaker === placement.characterId;
      const isListening = Boolean(activeLine && !isSpeaking);

      // Tìm câu gần nhất nhân vật này vừa nói trước đó trong cùng cảnh để chuyển tư thế liền mạch
      let lastOwnLine: TimelineLine | null = null;
      for (const l of timelineShot.lines) {
        if (l.speaker === placement.characterId && l.endMs <= clampedMs) {
          lastOwnLine = l;
        }
      }

      // Khi nhân vật khác đang nói, người nghe thả lỏng các cử chỉ quá động (point/shrug/talk) về dáng lắng nghe tự nhiên
      const restingPose: Pose =
        isListening &&
        (placement.initialPose === 'point' ||
          placement.initialPose === 'shrug' ||
          placement.initialPose === 'talk')
          ? 'idle'
          : placement.initialPose;

      let pose: Pose;
      let prevPose: Pose;
      let poseBlend = 1;

      if (isSpeaking && activeLine) {
        pose = activeLine.pose;
        prevPose = lastOwnLine ? lastOwnLine.pose : restingPose;
        if (prevPose !== pose && lineLocalTimeMs < POSE_BLEND_IN_MS) {
          poseBlend = computeSpringPoseBlend(lineLocalTimeMs, POSE_BLEND_IN_MS, timeline.fps);
        }
      } else {
        pose = restingPose;
        if (lastOwnLine && clampedMs - lastOwnLine.endMs < POSE_BLEND_OUT_MS && lastOwnLine.pose !== pose) {
          prevPose = lastOwnLine.pose;
          poseBlend = computeSpringPoseBlend(clampedMs - lastOwnLine.endMs, POSE_BLEND_OUT_MS, timeline.fps);
        } else {
          prevPose = pose;
          poseBlend = 1;
        }
      }

      const emotion: Emotion = isSpeaking && activeLine ? activeLine.emotion : placement.initialEmotion;
      const mouthShape: MouthShape =
        isSpeaking && activeLine
          ? mouthShapeAt(activeLine.envelope, lineLocalTimeMs, activeLine.envelopeWindowMs)
          : 'closed';

      const myX = placement.x ?? slotDefaultX[placement.slot];
      let listenerLookBias = 0;
      if (isListening && speakerX !== null && Math.abs(speakerX - myX) > 36) {
        const towardRight = speakerX > myX;
        const facingRight = placement.facing === 'right';
        // Nếu đang nhìn đúng phía người nói -> hơi nghiêng lắng nghe (+0.6), nếu ngược phía -> nghiêng nhẹ quay lại (-0.5)
        listenerLookBias = towardRight === facingRight ? 0.6 : -0.5;
      }

      return {
        characterId: placement.characterId,
        character: charObj,
        placement,
        slot: placement.slot,
        facing: placement.facing,
        pose,
        prevPose,
        poseBlend,
        emotion,
        mouthShape,
        isSpeaking,
        isListening,
        listenerLookBias,
      };
    })
    .filter((item): item is ResolvedCharacterState => item !== null);

  const customBackground =
    shot.customBackground ??
    (script.customBackgrounds ?? []).find((bg) => bg.id === shot.backgroundId);

  const customObjects: Record<string, CustomObject> = {};
  for (const obj of script.customObjects ?? []) {
    if (obj.id) customObjects[obj.id] = obj;
  }

  return {
    timeMs: clampedMs,
    shot,
    customBackground,
    customObjects,
    timelineShot,
    shotLocalTimeMs,
    shotProgress,
    activeLine,
    activeSpeakerName,
    lineLocalTimeMs,
    lineProgress,
    camera: shot.camera,
    transition: shot.transition,
    transitionProgress,
    characters: resolvedCharacters,
  };
}

function formatSrtTime(ms: number): string {
  const totalMs = Math.max(0, Math.round(ms));
  const hours = Math.floor(totalMs / 3600000);
  const minutes = Math.floor((totalMs % 3600000) / 60000);
  const seconds = Math.floor((totalMs % 60000) / 1000);
  const millis = totalMs % 1000;
  const pad2 = (n: number) => String(n).padStart(2, '0');
  const pad3 = (n: number) => String(n).padStart(3, '0');
  return `${pad2(hours)}:${pad2(minutes)}:${pad2(seconds)},${pad3(millis)}`;
}

/** Xuất nội dung phụ đề .srt khớp chính xác từng mili-giây với Timeline */
export function buildSrt(timeline: Timeline, characters: readonly Character[]): string {
  const nameMap = new Map(characters.map((c) => [c.id, c.name]));
  const blocks: string[] = [];
  let index = 1;

  for (const shot of timeline.shots) {
    for (const line of shot.lines) {
      const speakerName = nameMap.get(line.speaker) ?? line.speaker;
      blocks.push(
        `${index}\n${formatSrtTime(line.startMs)} --> ${formatSrtTime(line.endMs)}\n${speakerName}: ${line.text}`,
      );
      index += 1;
    }
  }

  return blocks.join('\n\n') + (blocks.length > 0 ? '\n' : '');
}

export function formatTimecode(ms: number): string {
  const safe = Math.max(0, Math.round(ms));
  const minutes = Math.floor(safe / 60000);
  const seconds = Math.floor((safe % 60000) / 1000);
  const tenths = Math.floor((safe % 1000) / 100);
  return `${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}.${tenths}`;
}
