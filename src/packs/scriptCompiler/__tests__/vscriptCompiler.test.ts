import { describe, expect, it } from 'vitest';
import {
  buildPackAssetCatalog,
  compileInputScript,
  formatErrorsForAgent,
  PACK_IDS,
  parseVscriptMarkdown,
  serializeScriptToVscript,
} from '../../index';
import { loadPackSampleScript } from '../../../server/packContextService';
import { STARTER_SCRIPT } from '../../../shared/assets';

describe('.vscript.md Parser, Compiler, State Inheritance & Quick-Fix', () => {
  it('compiles every pack sampleScript.vscript.md cleanly with zero errors', () => {
    for (const packId of PACK_IDS) {
      const sample = loadPackSampleScript(packId);
      const compiled = compileInputScript(sample, packId);
      const errors = compiled.diagnostics.filter((d) => d.severity === 'error');
      expect(errors, `Sample script errors for ${packId}: ${JSON.stringify(errors)}`).toEqual([]);
      expect(compiled.ok).toBe(true);
      expect(compiled.format).toBe('vscript-md');
      expect(compiled.script).not.toBeNull();
      expect(compiled.script?.packId).toBe(packId);
      expect(compiled.script?.shots.length).toBeGreaterThanOrEqual(3);
      expect(compiled.estimatedDurationMs).toBeGreaterThan(10000);
    }
  });

  it('supports multi-line Vietnamese dialogue with quotes without escaping and preserves state inheritance & clear', () => {
    const raw = `---
pack: classic-2d-cartoon
title: "Kiểm thử kế thừa trạng thái"
ratio: 9:16
cast:
  - minh: Anh Minh (male)
  - lan: Chị Lan (female)
---

## SH001 | scene: living-room | cam: static | light: indoor_warm
- minh [left]: pose=talk, mood=happy, facing=right
- lan [right]: pose=idle, mood=neutral, facing=left
- prop: coffee-cup [center] state=float
- transition: fade
> minh: Chào các bạn! Hôm nay mình nói chuyện về "kế thừa trạng thái" trong video nhé.
> Nghe có vẻ kỹ thuật, nhưng thật ra cực kỳ tự nhiên và dễ hiểu luôn!

## SH002 | cam: zoom-in
> lan: Đúng rồi đó! Cảnh này không khai báo lại scene hay actor nhưng cả hai vẫn ở đúng vị trí.

## SH003
- lan: clear
- prop: clear
> minh: Bây giờ chỉ còn mình tôi ở đây cùng bảng trắng sạch sẽ.
`;

    const parsed = parseVscriptMarkdown(raw);
    expect(parsed.shots).toHaveLength(3);
    expect(parsed.shots[0]!.dialogue[0]!.text).toContain('"kế thừa trạng thái"');
    expect(parsed.shots[0]!.dialogue[0]!.text).toContain('cực kỳ tự nhiên');

    const compiled = compileInputScript(raw, 'classic-2d-cartoon');
    expect(compiled.ok).toBe(true);
    expect(compiled.script).not.toBeNull();

    const [sh1, sh2, sh3] = compiled.script!.shots;
    // SH002 inherits scene, both actors, and prop from SH001
    expect(sh2!.backgroundId).toBe(sh1!.backgroundId);
    expect(sh2!.characters.map((c) => c.characterId).sort()).toEqual(['lan', 'minh']);
    expect(sh2!.props.map((p) => p.propId)).toContain('coffee-cup');

    // SH003 cleared lan and coffee-cup while inheriting minh and scene
    expect(sh3!.backgroundId).toBe(sh1!.backgroundId);
    expect(sh3!.characters.map((c) => c.characterId)).toEqual(['minh']);
    expect(sh3!.props).toHaveLength(0);
  });

  it('round-trips a compiled Script through serializeScriptToVscript and re-compiles identically', () => {
    const sample = loadPackSampleScript('sticker-diorama-25d');
    const first = compileInputScript(sample, 'sticker-diorama-25d');
    expect(first.ok).toBe(true);
    expect(first.script).not.toBeNull();

    const serialized = serializeScriptToVscript(first.script!, {
      packId: 'sticker-diorama-25d',
      characters: first.characters,
      aspectRatio: '9:16',
    });
    expect(serialized).toContain('pack: sticker-diorama-25d');
    expect(serialized).toContain('## SH001');

    const second = compileInputScript(serialized, 'sticker-diorama-25d', {
      existingCharacters: first.characters,
    });
    expect(second.ok).toBe(true);
    expect(second.script?.shots.length).toBe(first.script!.shots.length);
    expect(second.script?.shots.map((s) => s.backgroundId)).toEqual(
      first.script!.shots.map((s) => s.backgroundId),
    );
  });

  it('proposes fuzzy Quick-Fixes for typos without mutating silently, and applies only acceptedFixIds', () => {
    const typoScript = `---
pack: classic-2d-cartoon
title: "Thử sửa lỗi chính tả"
ratio: 9:16
cast:
  - host: MC (male)
---

## SH001 | scene: living-rom | cam: static
- host [center]: pose=tlk, mood=hapy
- prop: coffe-cup [right] state=float
- transition: fade
> host: Hôm nay chúng ta kiểm tra tính năng gợi ý sửa lỗi chính tả an toàn.
`;

    const initial = compileInputScript(typoScript, 'classic-2d-cartoon');
    expect(initial.ok).toBe(false);
    expect(initial.quickFixes.length).toBeGreaterThanOrEqual(2);

    const sceneFix = initial.quickFixes.find((q) => q.field === 'scene');
    const propFix = initial.quickFixes.find((q) => q.field === 'prop');
    expect(sceneFix?.suggested).toBe('living-room');
    expect(propFix?.suggested).toBe('coffee-cup');

    // Error report for agent copy-back should mention exact line numbers and suggestions
    const catalog = buildPackAssetCatalog('classic-2d-cartoon');
    const report = formatErrorsForAgent(initial, catalog);
    expect(report).toContain('living-rom');
    expect(report).toContain('living-room');

    // Accepting all proposed quick fixes heals cleanly on re-compile
    const allFixIds = initial.quickFixes.map((q) => q.id);
    const healed = compileInputScript(typoScript, 'classic-2d-cartoon', {
      acceptedFixIds: allFixIds,
    });
    expect(healed.ok).toBe(true);
    expect(healed.appliedFixIds.length).toBe(allFixIds.length);
    expect(healed.script?.shots[0]?.backgroundId).toBe('living-room');
    expect(healed.script?.shots[0]?.props[0]?.propId).toBe('coffee-cup');
  });

  it('maintains backward compatibility when compiling legacy JSON scripts', () => {
    const legacyJson = JSON.stringify(STARTER_SCRIPT);
    const compiled = compileInputScript(legacyJson, 'classic-2d-cartoon');
    expect(compiled.format).toBe('legacy-json');
    expect(compiled.ok).toBe(true);
    expect(compiled.script?.shots.length).toBe(STARTER_SCRIPT.shots.length);
    expect(compiled.vscriptMarkdown).toContain('pack: classic-2d-cartoon');
    expect(compiled.vscriptMarkdown).toContain('## SH001');
  });
});
