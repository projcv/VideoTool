import type { AspectRatio, Character, Script, Shot } from '../../shared/schemas';
import { getDefaultPack, getPackById } from '../registry';
import type { PackId } from '../types';

export interface SerializeVscriptOptions {
  packId?: PackId;
  characters?: readonly Character[];
  aspectRatio?: AspectRatio;
  title?: string;
}

function inferPropAnchor(x: number, stageWidth: number): string {
  const ratio = x / Math.max(1, stageWidth);
  if (ratio < 0.38) return 'left';
  if (ratio > 0.62) return 'right';
  return 'center';
}

function inferLightingFromShot(shot: Shot, defaultLight: string): string {
  if (shot.lightingPreset) return shot.lightingPreset;
  if (shot.timeOfDay === 'night') return 'night';
  if (shot.timeOfDay === 'sunset') return 'dusk';
  if (shot.timeOfDay === 'day') return 'day';
  return defaultLight;
}

function buildCastList(script: Script, characters?: readonly Character[]): Array<{
  id: string;
  name: string;
  gender: 'male' | 'female';
  voiceId?: string;
}> {
  const map = new Map<
    string,
    { id: string; name: string; gender: 'male' | 'female'; voiceId?: string }
  >();

  for (const ch of characters ?? []) {
    map.set(ch.id, {
      id: ch.id,
      name: ch.name,
      gender: ch.gender,
      voiceId: ch.voiceId && ch.voiceId !== 'auto' ? ch.voiceId : undefined,
    });
  }

  // Ensure any speaker/actor referenced in shots is included even if characters[] was omitted
  for (const shot of script.shots) {
    for (const c of shot.characters) {
      if (!map.has(c.characterId)) {
        map.set(c.characterId, { id: c.characterId, name: c.characterId, gender: 'male' });
      }
    }
    for (const l of shot.lines) {
      if (!map.has(l.speaker)) {
        map.set(l.speaker, { id: l.speaker, name: l.speaker, gender: 'male' });
      }
    }
  }

  return Array.from(map.values());
}

/**
 * Deterministically converts any internal `Script` (plus optional cast/ratio metadata)
 * into a clean, valid `.vscript.md` document suitable for archiving in `product/`
 * or round-tripping through `compileInputScript()`.
 */
export function serializeScriptToVscript(
  script: Script,
  options: SerializeVscriptOptions = {},
): string {
  const packId: PackId = options.packId ?? script.packId ?? getDefaultPack().id;
  const pack = getPackById(packId) ?? getDefaultPack();
  const ratio: AspectRatio = options.aspectRatio ?? pack.meta.defaultAspectRatio;
  const stageWidth = ratio === '16:9' ? 1920 : 1080;
  const title = (options.title ?? script.meta.topic ?? 'Untitled Video').replace(/\r?\n/g, ' ').trim();
  const cast = buildCastList(script, options.characters);

  const out: string[] = [
    '---',
    `pack: ${pack.id}`,
    `title: ${title}`,
    `ratio: ${ratio}`,
    `seed: ${script.meta.seed ?? 1024}`,
  ];

  if (cast.length > 0) {
    out.push('cast:');
    for (const member of cast) {
      const voicePart = member.voiceId ? `, voice=${member.voiceId}` : '';
      out.push(`  - ${member.id}: ${member.name} (${member.gender}${voicePart})`);
    }
  }
  out.push('---', '');

  let prevPropCount = 0;

  for (const shot of script.shots) {
    const headerParts: string[] = [shot.id];
    headerParts.push(`scene: ${shot.backgroundId}`);
    headerParts.push(`cam: ${shot.camera}`);
    headerParts.push(`light: ${inferLightingFromShot(shot, pack.engine.lightingPreset)}`);
    if (shot.durationHintMs) {
      headerParts.push(`duration: ${(shot.durationHintMs / 1000).toFixed(1)}s`);
    }
    if (shot.shotSize) {
      headerParts.push(`size: ${shot.shotSize}`);
    }
    if (shot.cameraAngle) {
      headerParts.push(`angle: ${shot.cameraAngle}`);
    }
    if (shot.title) {
      const safeTitle = shot.title.replace(/\|/g, '-').replace(/\r?\n/g, ' ').trim();
      if (safeTitle) headerParts.push(`title: ${safeTitle}`);
    }

    out.push(`## ${headerParts.join(' | ')}`);

    if (shot.characters.length === 0) {
      out.push('- actor: clear');
    } else {
      for (const actor of shot.characters) {
        const attrs = [`pose=${actor.initialPose}`, `mood=${actor.initialEmotion}`];
        if (actor.facing) attrs.push(`facing=${actor.facing}`);
        if (actor.motion && actor.motion !== 'none') attrs.push(`motion=${actor.motion}`);
        if (actor.interaction && actor.interaction !== 'none') {
          attrs.push(`interaction=${actor.interaction}`);
        }
        if (actor.heldPropId) attrs.push(`hold=${actor.heldPropId}`);
        out.push(`- ${actor.characterId} [${actor.slot}]: ${attrs.join(', ')}`);
      }
    }

    if (shot.props.length === 0) {
      if (prevPropCount > 0) {
        out.push('- prop: clear');
      }
    } else {
      if (prevPropCount > 0) {
        out.push('- prop: clear');
      }
      for (const prop of shot.props) {
        const anchor = inferPropAnchor(prop.x, stageWidth);
        const state = prop.glow ? 'glow' : prop.motion || 'none';
        const extras: string[] = [`state=${state}`];
        if (prop.layer === 'foreground') extras.push('layer=foreground');
        if (prop.scale !== 1) extras.push(`scale=${Number(prop.scale.toFixed(2))}`);
        if (prop.label) extras.push(`label="${prop.label.replace(/"/g, "'")}"`);
        out.push(`- prop: ${prop.propId} [${anchor}] ${extras.join(' ')}`);
      }
    }
    prevPropCount = shot.props.length;

    if (shot.weather && shot.weather !== 'none') {
      out.push(`- fx: ${shot.weather}`);
    }
    if (shot.sfx && shot.sfx.length > 0) {
      const cues = shot.sfx
        .map((s) => (s.atMs > 0 ? `${s.cue}@${s.atMs}ms` : s.cue))
        .join(', ');
      out.push(`- sfx: ${cues}`);
    }
    if (shot.transition) {
      out.push(`- transition: ${shot.transition}`);
    }

    shot.lines.forEach((line, idx) => {
      const cleanText = line.text.replace(/\r?\n/g, ' ').trim();
      const prefix = cast.length > 1 || shot.characters.length === 0 ? `${line.speaker}: ` : '';
      out.push(`> ${prefix}${cleanText}`);
      if (idx < shot.lines.length - 1) {
        out.push('');
      }
    });

    out.push('');
  }

  return `${out.join('\n').trimEnd()}\n`;
}
