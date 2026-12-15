import fs from 'node:fs';
import path from 'node:path';
import {
  BiomeIdSchema,
  buildWorldThreeScene,
  defaultWorldRegistry,
  validateWorldDefinition,
  type BiomeId,
} from '../src/world';

const cmd = process.argv[2] ?? 'validate';

function runValidate(): void {
  const worlds = defaultWorldRegistry.list();
  let errors = 0;

  console.log(`Validating ${worlds.length} registered world(s)...`);
  for (const world of worlds) {
    const issues = validateWorldDefinition(world);
    for (const issue of issues) {
      if (issue.severity === 'error') {
        console.error(`  [ERR] ${world.id} (${issue.code}): ${issue.message}`);
        errors += 1;
      } else {
        console.warn(`  [WARN] ${world.id} (${issue.code}): ${issue.message}`);
      }
    }

    const built = buildWorldThreeScene(world);
    if (built.stats.triangles > world.budget.maxTriangles) {
      console.error(
        `  [ERR] ${world.id}: triangles ${built.stats.triangles} > budget ${world.budget.maxTriangles}`,
      );
      errors += 1;
    }
    if (built.stats.drawCalls > world.budget.maxDrawCalls) {
      console.error(
        `  [ERR] ${world.id}: drawCalls ${built.stats.drawCalls} > budget ${world.budget.maxDrawCalls}`,
      );
      errors += 1;
    }
    if (built.totalInstances > world.budget.maxInstances) {
      console.error(
        `  [ERR] ${world.id}: instances ${built.totalInstances} > budget ${world.budget.maxInstances}`,
      );
      errors += 1;
    }
    console.log(
      `  [OK] ${world.id}: ${world.regions.length} regions, ${world.edges.length} edges, ${world.portals.length} portals | tris=${built.stats.triangles}, drawCalls=${built.stats.drawCalls}, instances=${built.totalInstances}`,
    );
    built.dispose();
  }

  if (errors > 0) {
    console.error(`World validation failed with ${errors} error(s).`);
    process.exit(1);
  }
  console.log('OK: All worlds passed topology, portal, landmark terrain, and performance budget checks.');
}

function runCatalog(): void {
  const worlds = defaultWorldRegistry.list();
  const lines: string[] = [
    '# Danh mục Thế giới Liên kết (`WORLD_CATALOG`)',
    '',
    `Tổng số thế giới đã đăng ký trong \`WorldRegistry\`: **${worlds.length}**`,
    '',
  ];

  for (const w of worlds) {
    lines.push(`## \`${w.id}\` — ${w.name.vi}`);
    lines.push('');
    lines.push(`- **Chế độ**: \`${w.mode}\` | **Seed**: \`${w.seed}\` | **Giờ bắt đầu**: \`${w.timeOfDay.start}:00\``);
    lines.push(`- **Ngân sách**: tối đa ${w.budget.maxTriangles} tam giác, ${w.budget.maxDrawCalls} draw calls, ${w.budget.maxInstances} instances`);
    lines.push('');
    lines.push('### Các vùng (`Regions`)');
    lines.push('| Region ID | Tên | Biome | Tọa độ tâm (m) | Kích thước (m) | Landmarks |');
    lines.push('| :--- | :--- | :---: | :---: | :---: | :--- |');
    for (const r of w.regions) {
      const lms = r.landmarks.map((l) => `\`${l.id}\` (${l.name.vi})`).join(', ');
      lines.push(
        `| \`${r.id}\` | ${r.name.vi} | \`${r.biome}\` | (${r.origin[0]}, ${r.origin[1]}) | ${r.size[0]}×${r.size[1]} | ${lms} |`,
      );
    }
    lines.push('');
    lines.push('### Tuyến kết nối (`Edges`) & Cổng trong–ngoài (`Portals`)');
    for (const e of w.edges) {
      lines.push(`- **Edge**: \`${e.from}\` ↔ \`${e.to}\` (\`${e.kind}\`, transition: \`${e.transition ?? 'cut'}\`)`);
    }
    for (const p of w.portals) {
      lines.push(
        `- **Portal \`${p.id}\`**: \`${p.a.regionId ?? p.a.sceneId}:${p.a.anchorId}\` ↔ \`${p.b.sceneId ?? p.b.regionId}:${p.b.anchorId}\` (\`${p.kind}\`, \`${p.transition}\`)`,
      );
    }
    lines.push('');
  }

  const outPath = path.resolve(process.cwd(), 'docs/WORLD_CATALOG.md');
  fs.mkdirSync(path.dirname(outPath), { recursive: true });
  fs.writeFileSync(outPath, `${lines.join('\n')}\n`, 'utf-8');
  console.log(`Generated ${outPath}.`);
}

function runNewRegion(): void {
  const id = process.argv[3];
  const biomeIdx = process.argv.indexOf('--biome');
  const rawBiome = biomeIdx >= 0 ? process.argv[biomeIdx + 1] : 'village';
  if (!id) {
    console.error('Usage: npm run region:new <region-id> --biome <biome>');
    process.exit(1);
  }
  const biome: BiomeId = BiomeIdSchema.catch('village').parse(rawBiome);
  const outPath = path.resolve(process.cwd(), `src/world/regions/${id}.ts`);
  const content = `import type { WorldRegion } from '../WorldDefinition';

export const region_${id.replace(/[^a-zA-Z0-9_]/g, '_')}: WorldRegion = {
  id: '${id}',
  name: { vi: '${id}', en: '${id}' },
  biome: '${biome}',
  origin: [0, 0],
  size: [50, 50],
  baseElevationM: 2.0,
  landmarks: [
    { id: '${id}_center', name: { vi: 'Trung tâm ${id}', en: '${id} Center' }, position: [0, 0], tags: ['entry'] },
  ],
};
`;
  fs.writeFileSync(outPath, content, 'utf-8');
  console.log(`Created skeleton region: ${outPath}`);
}

if (cmd === 'validate') runValidate();
else if (cmd === 'catalog') runCatalog();
else if (cmd === 'new-region') runNewRegion();
else if (cmd === 'new-world') {
  const id = process.argv[3];
  if (!id) {
    console.error('Usage: npm run world:new <world-id>');
    process.exit(1);
  }
  const outPath = path.resolve(process.cwd(), `src/world/regions/${id}.ts`);
  const content = `import { WorldDefinitionSchema, type WorldDefinition } from '../WorldDefinition';

export const world_${id.replace(/[^a-zA-Z0-9_]/g, '_')}: WorldDefinition = WorldDefinitionSchema.parse({
  id: '${id}',
  name: { vi: '${id}', en: '${id}' },
  seed: 2026,
  units: 'meter',
  mode: 'continuous',
  waterLevelM: 0,
  regions: [
    {
      id: 'start_village',
      name: { vi: 'Làng khởi đầu', en: 'Start Village' },
      biome: 'village',
      origin: [0, 0],
      size: [50, 50],
      baseElevationM: 2.0,
      landmarks: [{ id: 'village_square', name: { vi: 'Sân làng', en: 'Village Square' }, position: [0, 0], tags: ['entry'] }],
    },
  ],
  edges: [],
  portals: [],
  timeOfDay: { start: 9, scale: 1 },
  weather: { type: 'clear', wind: 0.2, fogDensity: 0.1 },
  budget: { maxTriangles: 90000, maxDrawCalls: 180, maxInstances: 600 },
});
`;
  fs.writeFileSync(outPath, content, 'utf-8');
  console.log(`Created skeleton world: ${outPath}`);
} else {
  console.error(`Unknown worldTools command: ${cmd}`);
  process.exit(1);
}
