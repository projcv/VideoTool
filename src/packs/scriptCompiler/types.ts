import type { AspectRatio, Character, Script } from '../../shared/schemas';
import type { BuildPackAssetCatalogOptions } from '../assetCatalog';
import type { PackId } from '../types';

export interface VscriptCastMember {
  id: string;
  name: string;
  gender: 'male' | 'female';
  voiceId?: string;
}

export interface VscriptFrontmatter {
  pack?: string;
  title?: string;
  ratio?: AspectRatio;
  seed?: number;
  cast: VscriptCastMember[];
}

export interface ParsedVscriptActorLine {
  actorId: string;
  anchor?: string;
  pose?: string;
  mood?: string;
  facing?: 'left' | 'right';
  motion?: string;
  interaction?: string;
  heldProp?: string;
  clear?: boolean;
  lineNumber: number;
}

export interface ParsedVscriptPropLine {
  propId: string;
  anchor?: string;
  state?: string;
  layer?: 'mid' | 'foreground';
  label?: string;
  scale?: number;
  clear?: boolean;
  lineNumber: number;
}

export interface ParsedVscriptDialogueLine {
  speaker?: string;
  text: string;
  mood?: string;
  pose?: string;
  lineNumber: number;
}

export interface ParsedVscriptShot {
  id: string;
  title?: string;
  scene?: string;
  cam?: string;
  light?: string;
  durationSec?: number;
  shotSize?: string;
  angle?: string;
  look?: string;
  actors: ParsedVscriptActorLine[];
  props: ParsedVscriptPropLine[];
  fx?: string;
  sfx: Array<{ cue: string; atMs?: number; lineNumber: number }>;
  transition?: string;
  dialogue: ParsedVscriptDialogueLine[];
  lineNumber: number;
}

export interface ParsedVscriptDocument {
  frontmatter: VscriptFrontmatter;
  shots: ParsedVscriptShot[];
  parseWarnings: Array<{ lineNumber: number; message: string }>;
}

export type QuickFixField =
  | 'scene'
  | 'prop'
  | 'pose'
  | 'mood'
  | 'fx'
  | 'transition'
  | 'cam'
  | 'pack'
  | 'speaker';

export interface QuickFixProposal {
  id: string;
  shotId?: string;
  lineNumber?: number;
  field: QuickFixField;
  original: string;
  suggested: string;
  reason: string;
  confidence: number;
}

export interface CompilerDiagnostic {
  severity: 'error' | 'warning' | 'info';
  code: string;
  shotId?: string;
  lineNumber?: number;
  message: string;
  quickFixId?: string;
}

export interface CompileInputScriptOptions {
  acceptedFixIds?: readonly string[];
  existingCharacters?: readonly Character[];
  catalogOptions?: BuildPackAssetCatalogOptions;
  applyAutoDirect?: boolean;
}

export interface CompileScriptResult {
  ok: boolean;
  format: 'vscript-md' | 'legacy-json';
  packId: PackId;
  packVersion: string;
  script: Script | null;
  characters: Character[];
  vscriptMarkdown: string;
  diagnostics: CompilerDiagnostic[];
  quickFixes: QuickFixProposal[];
  appliedFixIds: string[];
  estimatedDurationMs: number;
  estimatedWpm: number;
}
