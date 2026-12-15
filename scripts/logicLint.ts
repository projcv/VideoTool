/**
 * CLI Logic Linter (`npm run logic:lint`)
 * Validates all 40 scene PlacementContracts + optional script JSON file and prints
 * clear Vietnamese diagnostics. Exits with code 1 if any hard logic error is found.
 */
import fs from 'node:fs';
import path from 'node:path';
import {
  lintAllRegisteredScenesLogic,
  lintVideoScriptLogic,
  type LogicLintReport,
} from '../src/interaction/LogicLinter';
import { ScriptSchema } from '../src/shared/schemas';

function printReport(title: string, report: LogicLintReport): void {
  console.log(`\n=== ${title} ===`);
  console.log(
    `Đã kiểm tra ${report.checkedScenes} bối cảnh / ${report.checkedShots} cảnh quay | Lỗi: ${report.errors.length} | Cảnh báo: ${report.warnings.length}`,
  );
  for (const err of report.errors) {
    console.error(`  [LỖI] (${err.code}) [${err.sceneId}] ${err.messageVi}`);
    if (err.autoFixSuggestionVi) {
      console.error(`        → Gợi ý tự sửa: ${err.autoFixSuggestionVi}`);
    }
  }
  for (const warn of report.warnings) {
    console.warn(`  [CẢNH BÁO] (${warn.code}) [${warn.sceneId}] ${warn.messageVi}`);
  }
}

function main(): void {
  const args = process.argv.slice(2);
  let hasErrors = false;

  const sceneReport = lintAllRegisteredScenesLogic();
  printReport('KIỂM TRA LOGIC 40 BỐI CẢNH (PLACEMENT CONTRACT)', sceneReport);
  if (!sceneReport.passed) hasErrors = true;

  const scriptIdx = args.indexOf('--script');
  if (scriptIdx >= 0 && args[scriptIdx + 1]) {
    const scriptPath = path.resolve(process.cwd(), args[scriptIdx + 1]!);
    const raw = JSON.parse(fs.readFileSync(scriptPath, 'utf-8'));
    const parsed = ScriptSchema.parse(raw);
    const scriptReport = lintVideoScriptLogic(parsed);
    printReport(`KIỂM TRA LOGIC KỊCH BẢN (${path.basename(scriptPath)})`, scriptReport);
    if (!scriptReport.passed) hasErrors = true;
  }

  if (hasErrors) {
    console.error('\n[logic:lint] THẤT BẠI — Vui lòng xử lý các lỗi logic trên.');
    process.exit(1);
  }
  console.log('\n[logic:lint] ĐẠT 100% — Không có nhân vật đứng trên nước, xuyên vật cản hay sai tỷ lệ 1.70m.');
}

main();
