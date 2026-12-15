import fs from 'node:fs';
import path from 'node:path';
import { CharacterSchema, type Character } from '../shared/schemas';
import { writeFileAtomic } from './projectStore';

const CUSTOM_CAST_FILE = 'custom-cast.json';

export interface LocalCharactersPayload {
  configured: boolean;
  characters: Character[];
}

export function resolveLocalCharactersDir(overrideDir?: string): string {
  const raw = overrideDir?.trim() || process.env.LOCAL_CHARACTERS_DIR?.trim();
  if (raw) {
    return path.isAbsolute(raw) ? raw : path.resolve(process.cwd(), raw);
  }
  return path.resolve(process.cwd(), 'local-characters');
}

function readCharactersFromFile(filePath: string): Character[] {
  try {
    const raw = JSON.parse(fs.readFileSync(filePath, 'utf8')) as unknown;
    const entries = Array.isArray(raw) ? raw : [raw];
    const valid: Character[] = [];
    for (const item of entries) {
      const parsed = CharacterSchema.safeParse(item);
      if (parsed.success) {
        valid.push(parsed.data);
      }
    }
    return valid;
  } catch {
    return [];
  }
}

function listCharacterJsonFiles(dir: string): string[] {
  if (!fs.existsSync(dir)) return [];
  return fs
    .readdirSync(dir, { withFileTypes: true })
    .filter(
      (entry) =>
        entry.isFile() &&
        entry.name.toLowerCase().endsWith('.json') &&
        !entry.name.toLowerCase().endsWith('.example.json'),
    )
    .map((entry) => path.join(dir, entry.name))
    .sort();
}

/** Loads private characters from LOCAL_CHARACTERS_DIR (never committed to Git). */
export function loadLocalCharacters(overrideDir?: string): LocalCharactersPayload {
  const dir = resolveLocalCharactersDir(overrideDir);
  const envConfigured = Boolean(process.env.LOCAL_CHARACTERS_DIR?.trim()) || fs.existsSync(dir);
  const files = listCharacterJsonFiles(dir);
  const byId = new Map<string, Character>();
  for (const filePath of files) {
    for (const ch of readCharactersFromFile(filePath)) {
      if (!byId.has(ch.id)) {
        byId.set(ch.id, ch);
      }
    }
  }
  return {
    configured: envConfigured,
    characters: Array.from(byId.values()),
  };
}

/** Saves or updates a character inside the private local character library folder. */
export function saveLocalCharacter(character: Character, overrideDir?: string): LocalCharactersPayload {
  const validated = CharacterSchema.parse(character);
  const dir = resolveLocalCharactersDir(overrideDir);
  fs.mkdirSync(dir, { recursive: true });

  const files = listCharacterJsonFiles(dir);
  let updatedExisting = false;
  for (const filePath of files) {
    const list = readCharactersFromFile(filePath);
    const idx = list.findIndex((c) => c.id === validated.id);
    if (idx >= 0) {
      list[idx] = validated;
      writeFileAtomic(filePath, JSON.stringify(list, null, 2));
      updatedExisting = true;
      break;
    }
  }

  if (!updatedExisting) {
    const customPath = path.join(dir, CUSTOM_CAST_FILE);
    const existing = fs.existsSync(customPath) ? readCharactersFromFile(customPath) : [];
    const next = [...existing.filter((c) => c.id !== validated.id), validated];
    writeFileAtomic(customPath, JSON.stringify(next, null, 2));
  }

  return loadLocalCharacters(overrideDir);
}

/** Deletes a character by ID from the private local character library folder. */
export function deleteLocalCharacter(charId: string, overrideDir?: string): LocalCharactersPayload {
  const dir = resolveLocalCharactersDir(overrideDir);
  const files = listCharacterJsonFiles(dir);
  for (const filePath of files) {
    const list = readCharactersFromFile(filePath);
    const filtered = list.filter((c) => c.id !== charId);
    if (filtered.length !== list.length) {
      writeFileAtomic(filePath, JSON.stringify(filtered, null, 2));
    }
  }
  return loadLocalCharacters(overrideDir);
}
