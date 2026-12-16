import fs from 'node:fs';
import path from 'node:path';
import { parseVscriptMarkdown, serializeScriptToVscript } from '../packs/scriptCompiler';
import type { Project } from '../shared/schemas';
import { resolveInside, writeFileAtomic } from './projectStore';

export const PRODUCT_ROOT = path.resolve(process.cwd(), 'product');

export interface ProductExportArchiveResult {
  outputDir: string;
  relativeOutputDir: string;
  folderName: string;
  slug: string;
  videoPath: string;
  scriptPath: string;
  videoFileName: string;
  scriptFileName: string;
}

export function sanitizeProductSlug(raw: string): string {
  const normalized = raw
    .trim()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/gi, 'd')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 50);

  return normalized || 'video-export';
}

export function formatProductTimestamp(date: Date = new Date()): string {
  const pad2 = (n: number) => String(n).padStart(2, '0');
  const y = date.getFullYear();
  const mo = pad2(date.getMonth() + 1);
  const d = pad2(date.getDate());
  const h = pad2(date.getHours());
  const mi = pad2(date.getMinutes());
  const s = pad2(date.getSeconds());
  return `${y}${mo}${d}-${h}${mi}${s}`;
}

/**
 * Checks whether an existing `sourceVscript` still matches the project's current shots & dialogue.
 * If the user edited shots or imported legacy JSON, we serialize back cleanly so the archived
 * `.vscript.md` ALWAYS reflects the exact rendered video.
 */
function resolveExportVscriptContent(project: Project, explicitSourceVscript?: string): string {
  const candidate = (explicitSourceVscript ?? project.sourceVscript ?? '').trim();
  if (candidate.length > 0) {
    try {
      const parsed = parseVscriptMarkdown(candidate);
      if (parsed.shots.length === project.script.shots.length) {
        const shotsMatch = parsed.shots.every((pShot, idx) => {
          const actual = project.script.shots[idx];
          if (!actual || pShot.id !== actual.id) return false;
          const pText = pShot.dialogue.map((d) => d.text.trim()).join(' ');
          const aText = actual.lines.map((l) => l.text.trim()).join(' ');
          return pText === aText;
        });
        if (shotsMatch) {
          return candidate.endsWith('\n') ? candidate : `${candidate}\n`;
        }
      }
    } catch {
      // Fall back to deterministic serialization
    }
  }

  return serializeScriptToVscript(project.script, {
    packId: project.packId ?? project.script.packId,
    characters: project.characters,
    aspectRatio: project.settings.aspectRatio,
    title: project.script.meta.topic || project.name,
  });
}

/**
 * Automatically archives every completed video export into:
 *   `product/<YYYYMMDD-HHmmss>_<sanitized-slug>/`
 * containing BOTH:
 *   - `<slug>.mp4`
 *   - `<slug>.vscript.md`
 */
export function archiveProductExport(params: {
  project: Project;
  sourceVideoPath: string;
  sourceVscript?: string;
  productRootDir?: string;
  now?: Date;
}): ProductExportArchiveResult {
  if (!fs.existsSync(params.sourceVideoPath)) {
    throw new Error(`Không tìm thấy tệp video nguồn để lưu kho product/: ${params.sourceVideoPath}`);
  }

  const rootDir = path.resolve(params.productRootDir ?? PRODUCT_ROOT);
  fs.mkdirSync(rootDir, { recursive: true });

  const slug = sanitizeProductSlug(
    params.project.script.meta.topic || params.project.name || params.project.id,
  );
  const baseStamp = formatProductTimestamp(params.now ?? new Date());

  let folderName = `${baseStamp}_${slug}`;
  let suffix = 1;
  while (fs.existsSync(resolveInside(rootDir, folderName))) {
    suffix += 1;
    folderName = `${baseStamp}_${slug}-${suffix}`;
  }

  const outputDir = resolveInside(rootDir, folderName);
  fs.mkdirSync(outputDir, { recursive: true });

  const videoFileName = `${slug}.mp4`;
  const scriptFileName = `${slug}.vscript.md`;
  const videoPath = resolveInside(outputDir, videoFileName);
  const scriptPath = resolveInside(outputDir, scriptFileName);

  // Copy video atomically into confined output directory
  const tempVideoTarget = `${videoPath}.tmp.${process.pid}`;
  fs.copyFileSync(params.sourceVideoPath, tempVideoTarget);
  fs.renameSync(tempVideoTarget, videoPath);

  // Write exact or serialized .vscript.md atomically
  const vscriptContent = resolveExportVscriptContent(params.project, params.sourceVscript);
  writeFileAtomic(scriptPath, vscriptContent);

  return {
    outputDir,
    relativeOutputDir: path.join('product', folderName),
    folderName,
    slug,
    videoPath,
    scriptPath,
    videoFileName,
    scriptFileName,
  };
}
