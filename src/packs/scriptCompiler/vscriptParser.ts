import type { AspectRatio } from '../../shared/schemas';
import type {
  ParsedVscriptActorLine,
  ParsedVscriptDialogueLine,
  ParsedVscriptDocument,
  ParsedVscriptPropLine,
  ParsedVscriptShot,
  VscriptCastMember,
  VscriptFrontmatter,
} from './types';

function toKebabId(raw: string): string {
  return raw
    .trim()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/gi, 'd')
    .toLowerCase()
    .replace(/[^a-z0-9-]+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-+|-+$/g, '');
}

function parseKeyValuePairs(raw: string): Record<string, string> {
  const out: Record<string, string> = {};
  const parts = raw
    .split(',')
    .map((p) => p.trim())
    .filter(Boolean);
  for (const part of parts) {
    const eqIdx = part.indexOf('=');
    const colonIdx = part.indexOf(':');
    const splitIdx = eqIdx >= 0 ? eqIdx : colonIdx;
    if (splitIdx <= 0) continue;
    const key = part.slice(0, splitIdx).trim().toLowerCase();
    const val = part
      .slice(splitIdx + 1)
      .trim()
      .replace(/^["']|["']$/g, '');
    if (key && val) {
      out[key] = val;
    }
  }
  return out;
}

function parseDurationSec(raw: string): number | undefined {
  const cleaned = raw.trim().toLowerCase();
  const msMatch = /^(\d+(?:\.\d+)?)\s*ms$/.exec(cleaned);
  if (msMatch) return Number(msMatch[1]) / 1000;
  const secMatch = /^(\d+(?:\.\d+)?)\s*s?$/.exec(cleaned);
  if (secMatch) return Number(secMatch[1]);
  return undefined;
}

function parseCastLine(raw: string): VscriptCastMember | null {
  const cleaned = raw.replace(/^-\s*/, '').trim();
  const colonIdx = cleaned.indexOf(':');
  if (colonIdx <= 0) return null;
  const id = toKebabId(cleaned.slice(0, colonIdx));
  if (!id) return null;

  let rest = cleaned.slice(colonIdx + 1).trim();
  let gender: 'male' | 'female' = 'male';
  let voiceId: string | undefined;

  const parenMatch = /\(([^)]+)\)\s*$/.exec(rest);
  if (parenMatch) {
    const metaRaw = parenMatch[1] ?? '';
    rest = rest.slice(0, parenMatch.index).trim();
    const tokens = metaRaw
      .split(',')
      .map((t) => t.trim())
      .filter(Boolean);
    for (const token of tokens) {
      const lower = token.toLowerCase();
      if (lower === 'female' || lower === 'nu' || lower === 'nữ') {
        gender = 'female';
      } else if (lower === 'male' || lower === 'nam') {
        gender = 'male';
      } else if (lower.startsWith('voice=') || lower.startsWith('voice:')) {
        voiceId = token.slice(6).trim();
      }
    }
  }

  const name = rest.replace(/^["']|["']$/g, '').trim() || id;
  return { id, name, gender, ...(voiceId ? { voiceId } : {}) };
}

function parseFrontmatterBlock(lines: string[]): {
  frontmatter: VscriptFrontmatter;
  bodyStartLine: number;
} {
  const frontmatter: VscriptFrontmatter = { cast: [] };
  let startIdx = 0;
  while (startIdx < lines.length && lines[startIdx]!.trim() === '') {
    startIdx += 1;
  }
  if (lines[startIdx]?.trim() !== '---') {
    return { frontmatter, bodyStartLine: 0 };
  }

  let endIdx = -1;
  for (let i = startIdx + 1; i < lines.length; i += 1) {
    if (lines[i]!.trim() === '---') {
      endIdx = i;
      break;
    }
  }
  if (endIdx === -1) {
    return { frontmatter, bodyStartLine: 0 };
  }

  let inCast = false;
  for (let i = startIdx + 1; i < endIdx; i += 1) {
    const rawLine = lines[i]!;
    const trimmed = rawLine.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;

    if (inCast && trimmed.startsWith('-')) {
      const member = parseCastLine(trimmed);
      if (member) frontmatter.cast.push(member);
      continue;
    }

    inCast = false;
    const colonIdx = trimmed.indexOf(':');
    if (colonIdx <= 0) continue;
    const key = trimmed.slice(0, colonIdx).trim().toLowerCase();
    const value = trimmed
      .slice(colonIdx + 1)
      .trim()
      .replace(/^["']|["']$/g, '');

    if (key === 'cast') {
      inCast = true;
      // Support inline cast: [minh, lan]
      if (value.startsWith('[') && value.endsWith(']')) {
        const inlineIds = value
          .slice(1, -1)
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean);
        for (const item of inlineIds) {
          const id = toKebabId(item);
          if (id) frontmatter.cast.push({ id, name: item, gender: 'male' });
        }
        inCast = false;
      }
    } else if (key === 'pack' || key === 'packid') {
      if (value) frontmatter.pack = value.toLowerCase();
    } else if (key === 'title' || key === 'topic') {
      if (value) frontmatter.title = value;
    } else if (key === 'ratio' || key === 'aspectratio') {
      if (value === '9:16' || value === '16:9') {
        frontmatter.ratio = value as AspectRatio;
      }
    } else if (key === 'seed') {
      const n = Number(value);
      if (Number.isInteger(n) && n >= 1) frontmatter.seed = n;
    }
  }

  return { frontmatter, bodyStartLine: endIdx + 1 };
}

function parseShotHeader(line: string, lineNumber: number): ParsedVscriptShot | null {
  const match = /^##\s+(SH\d{3})\b(.*)$/i.exec(line.trim());
  if (!match) return null;

  const id = match[1]!.toUpperCase();
  const rest = match[2] ?? '';
  const shot: ParsedVscriptShot = {
    id,
    actors: [],
    props: [],
    sfx: [],
    dialogue: [],
    lineNumber,
  };

  const segments = rest
    .split('|')
    .map((s) => s.trim())
    .filter(Boolean);

  for (const seg of segments) {
    const colonIdx = seg.indexOf(':');
    if (colonIdx <= 0) {
      if (!shot.title) shot.title = seg;
      continue;
    }
    const key = seg.slice(0, colonIdx).trim().toLowerCase();
    const val = seg.slice(colonIdx + 1).trim();
    if (!val) continue;

    if (key === 'scene' || key === 'bg' || key === 'background') {
      shot.scene = val;
    } else if (key === 'cam' || key === 'camera') {
      shot.cam = val;
    } else if (key === 'light' || key === 'lighting' || key === 'time') {
      shot.light = val;
    } else if (key === 'duration' || key === 'dur') {
      shot.durationSec = parseDurationSec(val);
    } else if (key === 'size' || key === 'shotsize') {
      shot.shotSize = val;
    } else if (key === 'angle' || key === 'cameraangle') {
      shot.angle = val;
    } else if (key === 'look') {
      shot.look = val;
    } else if (key === 'title') {
      shot.title = val;
    }
  }

  return shot;
}

function parsePropDirective(rest: string, lineNumber: number): ParsedVscriptPropLine | null {
  const trimmed = rest.trim();
  const lower = trimmed.toLowerCase();
  if (lower === 'clear' || lower === 'none') {
    return { propId: 'clear', clear: true, lineNumber };
  }

  // Syntax: <propId> [anchor] state=... layer=... scale=... label=...
  let cursor = trimmed;
  const idMatch = /^([^\s[\]]+)/.exec(cursor);
  if (!idMatch) return null;
  const propId = idMatch[1]!.trim();
  cursor = cursor.slice(idMatch[0].length).trim();

  let anchor: string | undefined;
  const anchorMatch = /^\[([^\]]+)\]/.exec(cursor);
  if (anchorMatch) {
    anchor = anchorMatch[1]!.trim();
    cursor = cursor.slice(anchorMatch[0].length).trim();
  }

  // Parse remaining key=value tokens (space or comma separated)
  const normalizedPairs = cursor
    .replace(/\s+(?=[a-zA-Z]+\s*=)/g, ', ')
    .trim();
  const kv = parseKeyValuePairs(normalizedPairs);

  const scaleVal = kv.scale ? Number(kv.scale) : undefined;
  const layerVal = kv.layer === 'foreground' || kv.layer === 'mid' ? kv.layer : undefined;

  return {
    propId,
    anchor,
    state: kv.state ?? kv.motion,
    layer: layerVal,
    label: kv.label,
    scale: Number.isFinite(scaleVal) ? scaleVal : undefined,
    lineNumber,
  };
}

function parseActorDirective(trimmedBody: string, lineNumber: number): ParsedVscriptActorLine | null {
  // Check "- actor: clear" or "- actor: none"
  const clearMatch = /^actor\s*:\s*(clear|none)$/i.exec(trimmedBody);
  if (clearMatch) {
    return { actorId: 'clear', clear: true, lineNumber };
  }

  // Syntax: <actorId> [anchor]: pose=..., mood=...  OR  <actorId>: pose=...
  const actorMatch = /^([^\s:[\]]+)(?:\s*\[([^\]]+)\])?\s*:\s*(.*)$/.exec(trimmedBody);
  if (!actorMatch) return null;

  const actorId = toKebabId(actorMatch[1]!);
  if (!actorId) return null;
  const anchor = actorMatch[2]?.trim();
  const attrsRaw = actorMatch[3]?.trim() ?? '';

  if (attrsRaw.toLowerCase() === 'clear' || attrsRaw.toLowerCase() === 'none') {
    return { actorId, clear: true, lineNumber };
  }

  const kv = parseKeyValuePairs(attrsRaw);
  const facingVal = kv.facing === 'left' || kv.facing === 'right' ? kv.facing : undefined;

  return {
    actorId,
    anchor,
    pose: kv.pose,
    mood: kv.mood ?? kv.emotion,
    facing: facingVal,
    motion: kv.motion,
    interaction: kv.interaction,
    heldProp: kv.hold ?? kv.heldprop,
    lineNumber,
  };
}

/**
 * Parses a `.vscript.md` document into a structured AST ready for state inheritance,
 * fuzzy validation, and compilation into Cartoon Studio's `Script` schema.
 */
export function parseVscriptMarkdown(rawText: string): ParsedVscriptDocument {
  const cleaned = rawText.replace(/^\uFEFF/, '').replace(/\r\n/g, '\n');
  const lines = cleaned.split('\n');
  const { frontmatter, bodyStartLine } = parseFrontmatterBlock(lines);
  const shots: ParsedVscriptShot[] = [];
  const parseWarnings: Array<{ lineNumber: number; message: string }> = [];

  const knownCastIds = new Set(frontmatter.cast.map((c) => c.id));
  let currentShot: ParsedVscriptShot | null = null;
  let activeDialogue: ParsedVscriptDialogueLine | null = null;

  const flushDialogue = () => {
    if (activeDialogue && currentShot) {
      currentShot.dialogue.push(activeDialogue);
    }
    activeDialogue = null;
  };

  for (let i = bodyStartLine; i < lines.length; i += 1) {
    const lineNumber = i + 1;
    const rawLine = lines[i]!;
    const trimmed = rawLine.trim();

    if (!trimmed) {
      flushDialogue();
      continue;
    }

    if (trimmed.startsWith('<!--') || trimmed.startsWith('```')) {
      continue;
    }

    // Shot header: ## SH001 | ...
    if (trimmed.startsWith('## ')) {
      flushDialogue();
      const parsedShot = parseShotHeader(trimmed, lineNumber);
      if (parsedShot) {
        shots.push(parsedShot);
        currentShot = parsedShot;
      } else {
        parseWarnings.push({
          lineNumber,
          message: `Tiêu đề cảnh không đúng chuẩn "## SH001 | ...": "${trimmed}"`,
        });
      }
      continue;
    }

    if (!currentShot) {
      continue;
    }

    // Multi-line Vietnamese dialogue line starting with `>`
    if (trimmed.startsWith('>')) {
      const content = trimmed.replace(/^>\s?/, '').trim();
      if (!content) {
        flushDialogue();
        continue;
      }

      // Check optional explicit speaker prefix "> actorId: Vietnamese text"
      const speakerPrefix = /^([a-z0-9-]+)\s*:\s+(.+)$/i.exec(content);
      const maybeSpeakerId = speakerPrefix ? toKebabId(speakerPrefix[1]!) : '';
      const isKnownSpeaker =
        Boolean(maybeSpeakerId) &&
        (knownCastIds.has(maybeSpeakerId) ||
          currentShot.actors.some((a) => !a.clear && a.actorId === maybeSpeakerId));

      if (speakerPrefix && isKnownSpeaker) {
        flushDialogue();
        activeDialogue = {
          speaker: maybeSpeakerId,
          text: speakerPrefix[2]!.trim(),
          lineNumber,
        };
      } else if (activeDialogue) {
        // Multi-line continuation of the same Vietnamese dialogue block (no quote escaping needed)
        activeDialogue.text = `${activeDialogue.text} ${content}`.replace(/\s+/g, ' ').trim();
      } else {
        activeDialogue = {
          text: content,
          lineNumber,
        };
      }
      continue;
    }

    // Directives starting with `- `
    if (trimmed.startsWith('- ')) {
      flushDialogue();
      const body = trimmed.slice(2).trim();
      const lowerBody = body.toLowerCase();

      if (lowerBody.startsWith('prop:')) {
        const prop = parsePropDirective(body.slice(5), lineNumber);
        if (prop) currentShot.props.push(prop);
        continue;
      }
      if (lowerBody.startsWith('fx:') || lowerBody.startsWith('weather:')) {
        const val = body.slice(body.indexOf(':') + 1).trim();
        if (val) currentShot.fx = val;
        continue;
      }
      if (lowerBody.startsWith('sfx:')) {
        const val = body.slice(4).trim();
        for (const item of val.split(',').map((s) => s.trim()).filter(Boolean)) {
          const [cuePart, atPart] = item.split('@');
          const cue = cuePart?.trim();
          const atMs = atPart ? Number(atPart.replace(/ms$/i, '')) : undefined;
          if (cue) {
            currentShot.sfx.push({
              cue,
              ...(Number.isFinite(atMs) ? { atMs } : {}),
              lineNumber,
            });
          }
        }
        continue;
      }
      if (lowerBody.startsWith('transition:') || lowerBody.startsWith('tr:')) {
        const val = body.slice(body.indexOf(':') + 1).trim();
        if (val) currentShot.transition = val;
        continue;
      }

      const actor = parseActorDirective(body, lineNumber);
      if (actor) {
        if (!actor.clear) knownCastIds.add(actor.actorId);
        currentShot.actors.push(actor);
        continue;
      }

      parseWarnings.push({
        lineNumber,
        message: `Không nhận diện được chỉ thị "${trimmed}" trong cảnh ${currentShot.id}.`,
      });
    }
  }

  flushDialogue();

  return {
    frontmatter,
    shots,
    parseWarnings,
  };
}
