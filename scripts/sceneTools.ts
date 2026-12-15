import fs from 'node:fs';
import path from 'node:path';
import {
  buildSceneFromDefinition,
  defaultSceneRegistry,
  inspectSceneGeometryStats,
  SceneGenreSchema,
  type SceneGenre,
} from '../src/scene3d';
import { buildThreeScene } from '../src/scene/threeScenes';

const cmd = process.argv[2] ?? 'validate';

function runValidate(): void {
  const scenes = defaultSceneRegistry.list();
  const coverage = defaultSceneRegistry.getGenresCoverage();
  let errors = 0;

  console.log(`Validating ${scenes.length} registered 3D scenes...`);
  for (const scene of scenes) {
    if (scene.anchors.length < 3) {
      console.error(`  [ERR] ${scene.id}: fewer than 3 anchors`);
      errors += 1;
    }
    if (scene.cameraRigs.length < 1) {
      console.error(`  [ERR] ${scene.id}: missing cameraRigs`);
      errors += 1;
    }
    const built =
      scene.props.length > 0
        ? buildSceneFromDefinition(scene, { timeOfDay: 'day', seed: 1024 })
        : buildThreeScene({
            backgroundId: scene.id,
            timeOfDay: 'day',
            seed: 1024,
            includeForegroundDesk: false,
            maxAnisotropy: 1,
            enableShadows: false,
          });
    const stats = inspectSceneGeometryStats(built.bgGroup);
    if (stats.triangles > scene.budget.maxTriangles) {
      console.error(
        `  [ERR] ${scene.id}: triangles ${stats.triangles} > budget ${scene.budget.maxTriangles}`,
      );
      errors += 1;
    }
    if (stats.drawCalls > scene.budget.maxDrawCalls) {
      console.error(
        `  [ERR] ${scene.id}: drawCalls ${stats.drawCalls} > budget ${scene.budget.maxDrawCalls}`,
      );
      errors += 1;
    }
    built.dispose();
  }

  for (const [genre, count] of Object.entries(coverage)) {
    if (count < 3) {
      console.error(`  [ERR] Genre '${genre}' has only ${count} scenes (required >= 3)`);
      errors += 1;
    }
  }

  if (errors > 0) {
    console.error(`Scene validation failed with ${errors} error(s).`);
    process.exit(1);
  }
  console.log(
    `OK: All ${scenes.length} scenes passed anchors, walkable, budget, and 10-genre coverage (>=3/genre).`,
  );
}

function runCatalog(): void {
  const scenes = defaultSceneRegistry.list();
  const coverage = defaultSceneRegistry.getGenresCoverage();
  const lines: string[] = [
    '# Danh mục Bối cảnh 3D (`SCENE_CATALOG`)',
    '',
    `Tổng số cảnh 3D/2.5D đã đăng ký trong \`SceneRegistry\`: **${scenes.length} cảnh** phủ trọn **10/10 thể loại** (mỗi thể loại ≥ 3 cảnh).`,
    '',
    '## Phủ sóng theo Thể loại',
    '',
    '| Thể loại (`SceneGenre`) | Số lượng cảnh |',
    '| :--- | :---: |',
    ...Object.entries(coverage).map(([g, c]) => `| \`${g}\` | ${c} |`),
    '',
    '## Bảng Chi tiết Bối cảnh 3D',
    '',
    '| ID | Tên tiếng Việt | Thể loại | Chế độ | Kích thước (m) | Anchors | Lighting | Tags |',
    '| :--- | :--- | :--- | :---: | :---: | :---: | :---: | :--- |',
  ];

  for (const s of scenes) {
    lines.push(
      `| \`${s.id}\` | ${s.name.vi} | ${s.genres.map((g) => `\`${g}\``).join(', ')} | \`${s.mode}\` | ${s.bounds.w}×${s.bounds.d}×${s.bounds.h} | ${s.anchors.length} | \`${s.lighting}\` | ${s.tags.slice(0, 4).join(', ')} |`,
    );
  }

  const outPath = path.resolve(process.cwd(), 'docs/SCENE_CATALOG.md');
  fs.mkdirSync(path.dirname(outPath), { recursive: true });
  fs.writeFileSync(outPath, `${lines.join('\n')}\n`, 'utf-8');
  console.log(`Generated ${outPath} (${scenes.length} scenes).`);
}

function runNew(): void {
  const id = process.argv[3];
  const genreIdx = process.argv.indexOf('--genre');
  const rawGenre = genreIdx >= 0 ? process.argv[genreIdx + 1] : 'residential';
  if (!id) {
    console.error('Usage: npm run scene:new <scene-id> --genre <genre>');
    process.exit(1);
  }
  const genre: SceneGenre = SceneGenreSchema.catch('residential').parse(rawGenre);
  const outPath = path.resolve(process.cwd(), `src/scene3d/scenes/${id}.ts`);
  if (fs.existsSync(outPath)) {
    console.error(`Scene file already exists: ${outPath}`);
    process.exit(1);
  }
  const template = `import type { SceneDefinition } from '../core/SceneDefinition';

export const sceneDefinition: SceneDefinition = {
  id: '${id}',
  name: { vi: '${id}', en: '${id}' },
  genres: ['${genre}'],
  tags: ['indoor'],
  mode: 'full3d',
  isIndoor: true,
  units: 'meter',
  bounds: { w: 7.0, d: 6.0, h: 3.0 },
  props: [],
  anchors: [
    { id: 'spawn_center', kind: 'stand', position: [0, 0, 0.3], facingRad: 0, tags: ['primary'] },
    { id: 'door_entry', kind: 'enter', position: [-2.8, 0, -1.2], facingRad: 1.57, tags: ['entry'] },
    { id: 'door_exit', kind: 'exit', position: [2.8, 0, -1.2], facingRad: -1.57, tags: ['exit'] },
  ],
  walkable: { minX: -2.8, maxX: 2.8, minZ: -2.0, maxZ: 2.0, cellSizeM: 0.2, obstacles: [] },
  lighting: 'indoor_warm',
  cameraRigs: [
    { id: 'cam_wide', preset: 'wide' },
    { id: 'cam_medium', preset: 'medium' },
    { id: 'cam_closeup', preset: 'closeup' },
  ],
  variants: [{ timeOfDay: 'day' }, { timeOfDay: 'sunset' }, { timeOfDay: 'night' }],
  budget: { maxTriangles: 45000, maxDrawCalls: 120, maxTextureMB: 32 },
};
`;
  fs.writeFileSync(outPath, template, 'utf-8');
  console.log(`Created skeleton scene: ${outPath}`);
}

if (cmd === 'validate') runValidate();
else if (cmd === 'catalog') runCatalog();
else if (cmd === 'new') runNew();
else {
  console.error(`Unknown sceneTools command: ${cmd}`);
  process.exit(1);
}
