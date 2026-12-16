import fs from 'node:fs';
import path from 'node:path';
import { z } from 'zod';
import { KEBAB_ID_REGEX } from '../shared/schemas';
import { resolveInside, writeFileAtomic } from './projectStore';

export const LocalVoiceProfileSchema = z.object({
  id: z.string().regex(KEBAB_ID_REGEX, 'Mã giọng phải là chữ thường kebab-case'),
  label: z.string().min(1).max(80),
  gender: z.enum(['male', 'female', 'neutral']).default('neutral'),
  providerVoiceId: z.string().min(1).max(160),
  speed: z.number().min(0.6).max(1.6).default(1.0),
  notes: z.string().max(240).optional(),
  updatedAt: z.string().default(() => new Date().toISOString()),
});

export type LocalVoiceProfile = z.infer<typeof LocalVoiceProfileSchema>;

export function resolveLocalVoicesDir(rootDir?: string): string {
  return path.resolve(rootDir ?? path.join(process.cwd(), 'local-voices'));
}

export function loadLocalVoices(rootDir?: string): {
  voices: LocalVoiceProfile[];
  voicesDir: string;
} {
  const dir = resolveLocalVoicesDir(rootDir);
  if (!fs.existsSync(dir)) {
    return { voices: [], voicesDir: dir };
  }
  const entries = fs.readdirSync(dir, { withFileTypes: true });
  const voices: LocalVoiceProfile[] = [];
  for (const entry of entries) {
    if (!entry.isFile() || !entry.name.endsWith('.json')) continue;
    try {
      const filePath = resolveInside(dir, entry.name);
      const raw = JSON.parse(fs.readFileSync(filePath, 'utf8'));
      const parsed = LocalVoiceProfileSchema.safeParse(raw);
      if (parsed.success) {
        voices.push(parsed.data);
      }
    } catch {
      // Skip malformed voice profile files
    }
  }
  return {
    voices: voices.sort((a, b) => a.label.localeCompare(b.label, 'vi')),
    voicesDir: dir,
  };
}

export function saveLocalVoice(
  profile: Omit<LocalVoiceProfile, 'updatedAt'> & { updatedAt?: string },
  rootDir?: string,
): { voice: LocalVoiceProfile; voices: LocalVoiceProfile[]; voicesDir: string } {
  const dir = resolveLocalVoicesDir(rootDir);
  fs.mkdirSync(dir, { recursive: true });
  const validated = LocalVoiceProfileSchema.parse({
    ...profile,
    updatedAt: new Date().toISOString(),
  });
  const filePath = resolveInside(dir, `${validated.id}.json`);
  writeFileAtomic(filePath, JSON.stringify(validated, null, 2));
  const listed = loadLocalVoices(dir);
  return { voice: validated, ...listed };
}

export function deleteLocalVoice(
  id: string,
  rootDir?: string,
): { deleted: boolean; voices: LocalVoiceProfile[]; voicesDir: string } {
  if (!KEBAB_ID_REGEX.test(id)) {
    throw new Error(`Mã giọng không hợp lệ: "${id}"`);
  }
  const dir = resolveLocalVoicesDir(rootDir);
  const filePath = resolveInside(dir, `${id}.json`);
  let deleted = false;
  if (fs.existsSync(filePath)) {
    fs.rmSync(filePath, { force: true });
    deleted = true;
  }
  return { deleted, ...loadLocalVoices(dir) };
}
