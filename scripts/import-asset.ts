import fs from 'node:fs';
import path from 'node:path';
import * as THREE from 'three';
import {
  STARTER_CC0_PROP_SIDECARS,
  type PropSidecarSpec,
} from '../src/scene3d/assets/PropLibrary';

// ============================================================================
// Pure-Node Spec-Compliant glTF 2.0 Binary (.glb) Writer & Normalizer
// ============================================================================

interface GlbMeshPart {
  name: string;
  geometry: THREE.BufferGeometry;
  colorHex: number;
  roughness: number;
  metalness: number;
}

function align4(len: number): number {
  return (len + 3) & ~3;
}

/**
 * Serializes a list of normalized Three.js BufferGeometries (pivot bottom-center, meters)
 * into a spec-compliant glTF 2.0 binary (.glb) Buffer loadable by Three.js GLTFLoader.
 */
export function buildGlbBufferFromParts(assetName: string, parts: GlbMeshPart[]): Buffer {
  const binChunks: Buffer[] = [];
  let byteOffset = 0;

  const bufferViews: Array<Record<string, unknown>> = [];
  const accessors: Array<Record<string, unknown>> = [];
  const materials: Array<Record<string, unknown>> = [];
  const meshes: Array<Record<string, unknown>> = [];
  const nodes: Array<Record<string, unknown>> = [];

  const appendTypedArray = (arr: Float32Array | Uint16Array | Uint32Array, target: number): number => {
    const raw = Buffer.from(arr.buffer, arr.byteOffset, arr.byteLength);
    const paddedLen = align4(raw.length);
    const padded = paddedLen === raw.length ? raw : Buffer.concat([raw, Buffer.alloc(paddedLen - raw.length)]);
    const viewIndex = bufferViews.length;
    bufferViews.push({
      buffer: 0,
      byteOffset,
      byteLength: raw.length,
      target,
    });
    binChunks.push(padded);
    byteOffset += padded.length;
    return viewIndex;
  };

  for (let i = 0; i < parts.length; i += 1) {
    const part = parts[i]!;
    const geo = part.geometry;
    const posAttr = geo.getAttribute('position') as THREE.BufferAttribute;
    const normAttr = geo.getAttribute('normal') as THREE.BufferAttribute | undefined;
    const idxAttr = geo.getIndex();

    if (!posAttr) continue;

    // Compute min/max for glTF POSITION accessor compliance
    const min = [Infinity, Infinity, Infinity];
    const max = [-Infinity, -Infinity, -Infinity];
    const posData = new Float32Array(posAttr.count * 3);
    for (let v = 0; v < posAttr.count; v += 1) {
      const x = posAttr.getX(v);
      const y = posAttr.getY(v);
      const z = posAttr.getZ(v);
      posData[v * 3] = x;
      posData[v * 3 + 1] = y;
      posData[v * 3 + 2] = z;
      if (x < min[0]!) min[0] = x;
      if (y < min[1]!) min[1] = y;
      if (z < min[2]!) min[2] = z;
      if (x > max[0]!) max[0] = x;
      if (y > max[1]!) max[1] = y;
      if (z > max[2]!) max[2] = z;
    }

    const posView = appendTypedArray(posData, 34962);
    const posAcc = accessors.length;
    accessors.push({
      bufferView: posView,
      componentType: 5126, // FLOAT
      count: posAttr.count,
      type: 'VEC3',
      min,
      max,
    });

    const attributes: Record<string, number> = { POSITION: posAcc };

    if (normAttr) {
      const normData = new Float32Array(normAttr.count * 3);
      for (let v = 0; v < normAttr.count; v += 1) {
        normData[v * 3] = normAttr.getX(v);
        normData[v * 3 + 1] = normAttr.getY(v);
        normData[v * 3 + 2] = normAttr.getZ(v);
      }
      const normView = appendTypedArray(normData, 34962);
      const normAcc = accessors.length;
      accessors.push({
        bufferView: normView,
        componentType: 5126,
        count: normAttr.count,
        type: 'VEC3',
      });
      attributes.NORMAL = normAcc;
    }

    let indicesAcc: number | undefined;
    if (idxAttr) {
      const useU32 = posAttr.count > 65535;
      const idxData = useU32 ? new Uint32Array(idxAttr.count) : new Uint16Array(idxAttr.count);
      for (let k = 0; k < idxAttr.count; k += 1) {
        idxData[k] = idxAttr.getX(k);
      }
      const idxView = appendTypedArray(idxData, 34963);
      indicesAcc = accessors.length;
      accessors.push({
        bufferView: idxView,
        componentType: useU32 ? 5125 : 5123,
        count: idxAttr.count,
        type: 'SCALAR',
      });
    }

    const col = new THREE.Color(part.colorHex);
    const matIdx = materials.length;
    materials.push({
      name: `${part.name}_mat`,
      pbrMetallicRoughness: {
        baseColorFactor: [Number(col.r.toFixed(4)), Number(col.g.toFixed(4)), Number(col.b.toFixed(4)), 1.0],
        metallicFactor: part.metalness,
        roughnessFactor: part.roughness,
      },
    });

    const prim: Record<string, unknown> = {
      attributes,
      material: matIdx,
      mode: 4, // TRIANGLES
    };
    if (indicesAcc !== undefined) prim.indices = indicesAcc;

    const meshIdx = meshes.length;
    meshes.push({ name: part.name, primitives: [prim] });
    nodes.push({ name: part.name, mesh: meshIdx });
  }

  const binBuf = Buffer.concat(binChunks);
  const gltfJson = {
    asset: {
      version: '2.0',
      generator: `VideoTool Asset Importer (${assetName})`,
      copyright: 'CC0 1.0 Universal',
    },
    scene: 0,
    scenes: [{ name: assetName, nodes: nodes.map((_, idx) => idx) }],
    nodes,
    meshes,
    materials,
    accessors,
    bufferViews,
    buffers: [{ byteLength: binBuf.length }],
  };

  const jsonRaw = Buffer.from(JSON.stringify(gltfJson), 'utf8');
  const jsonPaddedLen = align4(jsonRaw.length);
  const jsonChunkData =
    jsonPaddedLen === jsonRaw.length
      ? jsonRaw
      : Buffer.concat([jsonRaw, Buffer.alloc(jsonPaddedLen - jsonRaw.length, 0x20)]);

  const totalLength = 12 + 8 + jsonChunkData.length + 8 + binBuf.length;
  const header = Buffer.alloc(12);
  header.writeUInt32LE(0x46546c67, 0); // "glTF"
  header.writeUInt32LE(2, 4); // version 2
  header.writeUInt32LE(totalLength, 8);

  const jsonHeader = Buffer.alloc(8);
  jsonHeader.writeUInt32LE(jsonChunkData.length, 0);
  jsonHeader.writeUInt32LE(0x4e4f534a, 4); // "JSON"

  const binHeader = Buffer.alloc(8);
  binHeader.writeUInt32LE(binBuf.length, 0);
  binHeader.writeUInt32LE(0x004e4942, 4); // "BIN\0"

  return Buffer.concat([header, jsonHeader, jsonChunkData, binHeader, binBuf]);
}

function createNormalizedBoxPart(
  name: string,
  w: number,
  h: number,
  d: number,
  x: number,
  y: number,
  z: number,
  colorHex: number,
  roughness = 0.72,
  metalness = 0.08,
): GlbMeshPart {
  const g = new THREE.BoxGeometry(w, h, d);
  g.translate(x, y, z);
  return { name, geometry: g, colorHex, roughness, metalness };
}

function createNormalizedCylPart(
  name: string,
  rt: number,
  rb: number,
  h: number,
  seg: number,
  x: number,
  y: number,
  z: number,
  colorHex: number,
  roughness = 0.7,
  metalness = 0.1,
): GlbMeshPart {
  const g = new THREE.CylinderGeometry(rt, rb, h, seg);
  g.translate(x, y, z);
  return { name, geometry: g, colorHex, roughness, metalness };
}

function buildStarterAssetParts(spec: PropSidecarSpec): GlbMeshPart[] {
  const { w, h, d } = spec.boundsM;
  switch (spec.id) {
    case 'bus_shelter':
      return [
        createNormalizedBoxPart('roof', w, 0.14, d, 0, h - 0.07, 0, 0x3b4856, 0.42, 0.55),
        createNormalizedBoxPart('back_glass', w - 0.2, h - 0.45, 0.04, 0, h * 0.5, -d * 0.42, 0x9ab8c8, 0.18, 0.08),
        createNormalizedBoxPart('post_left', 0.09, h - 0.14, 0.09, -w * 0.46, (h - 0.14) * 0.5, -d * 0.4, 0x2c3540, 0.38, 0.65),
        createNormalizedBoxPart('post_right', 0.09, h - 0.14, 0.09, w * 0.46, (h - 0.14) * 0.5, -d * 0.4, 0x2c3540, 0.38, 0.65),
        createNormalizedBoxPart('timetable_box', 0.72, 1.05, 0.08, w * 0.34, 1.38, -d * 0.34, 0xe2dfd5, 0.48, 0.08),
      ];
    case 'bus_stop_sign':
      return [
        createNormalizedCylPart('pole', 0.038, 0.044, h - 0.25, 10, 0, (h - 0.25) * 0.5, 0, 0x4b5563, 0.35, 0.65),
        createNormalizedBoxPart('sign_plate', 0.52, 0.64, 0.05, 0, h - 0.34, 0, 0x2d5c8a, 0.42, 0.18),
      ];
    case 'city_bus':
      return [
        createNormalizedBoxPart('body_lower', w, h * 0.44, d, 0, 0.45 + h * 0.22, 0, 0x366996, 0.42, 0.28),
        createNormalizedBoxPart('body_upper', w - 0.18, h * 0.42, d - 0.08, 0, 0.45 + h * 0.62, 0, 0xd9dee3, 0.36, 0.22),
        createNormalizedBoxPart('door_panel', 1.15, 2.05, 0.06, -3.1, 1.48, d * 0.5 + 0.02, 0x5c7a96, 0.28, 0.32),
        createNormalizedCylPart('wheel_fl', 0.45, 0.45, 0.32, 12, -3.4, 0.45, d * 0.44, 0x20242a, 0.86, 0.05),
        createNormalizedCylPart('wheel_rl', 0.45, 0.45, 0.32, 12, 3.2, 0.45, d * 0.44, 0x20242a, 0.86, 0.05),
      ];
    case 'tea_cup':
      return [
        createNormalizedCylPart('saucer', 0.068, 0.048, 0.014, 14, 0, 0.007, 0, 0xe8e2d8, 0.28, 0.04),
        createNormalizedCylPart('cup_body', 0.042, 0.032, 0.082, 14, 0, 0.055, 0, 0xf2ece1, 0.24, 0.04),
      ];
    case 'oak_tree':
    case 'pine_tree':
      return [
        createNormalizedCylPart('trunk', 0.16, 0.28, h * 0.44, 10, 0, h * 0.22, 0, 0x5c422c, 0.92, 0.02),
        createNormalizedCylPart('canopy_low', w * 0.38, w * 0.5, h * 0.36, 12, 0, h * 0.58, 0, 0x3b6b42, 0.86, 0.02),
        createNormalizedCylPart('canopy_top', w * 0.16, w * 0.36, h * 0.3, 12, 0, h * 0.84, 0, 0x4b7d4e, 0.84, 0.02),
      ];
    default:
      return [
        createNormalizedBoxPart('main_body', w * 0.96, h * 0.82, d * 0.94, 0, h * 0.5, 0, 0x7c6753, 0.72, 0.12),
        createNormalizedBoxPart('base_trim', w, h * 0.14, d, 0, h * 0.07, 0, 0x4e4135, 0.78, 0.16),
      ];
  }
}

/**
 * Validates and inspects an external .glb binary file (magic header + version + bounds),
 * copies it to `assets/models/<pack>/<name>.glb`, and emits an Appendix A sidecar JSON.
 */
export function importExternalGlbAsset(opts: {
  sourcePath: string;
  pack: string;
  category?: PropSidecarSpec['category'];
  licenseUrl?: string;
  outRoot?: string;
}): { glbPath: string; sidecarPath: string; sidecar: PropSidecarSpec; warnings: string[] } {
  const warnings: string[] = [];
  const raw = fs.readFileSync(opts.sourcePath);
  if (raw.length < 20 || raw.readUInt32LE(0) !== 0x46546c67) {
    throw new Error(`Invalid glTF 2.0 binary (.glb) file: ${opts.sourcePath}`);
  }
  const version = raw.readUInt32LE(4);
  if (version !== 2) {
    throw new Error(`Unsupported glTF version ${version} (expected 2)`);
  }

  const jsonLen = raw.readUInt32LE(12);
  const gltfJson = JSON.parse(raw.subarray(20, 20 + jsonLen).toString('utf8')) as {
    accessors?: Array<{ type?: string; min?: number[]; max?: number[] }>;
  };

  let minX = Infinity, minY = Infinity, minZ = Infinity;
  let maxX = -Infinity, maxY = -Infinity, maxZ = -Infinity;
  for (const acc of gltfJson.accessors ?? []) {
    if (acc.type === 'VEC3' && acc.min && acc.max && acc.min.length === 3 && acc.max.length === 3) {
      minX = Math.min(minX, acc.min[0]!);
      minY = Math.min(minY, acc.min[1]!);
      minZ = Math.min(minZ, acc.min[2]!);
      maxX = Math.max(maxX, acc.max[0]!);
      maxY = Math.max(maxY, acc.max[1]!);
      maxZ = Math.max(maxZ, acc.max[2]!);
    }
  }
  const w = Number.isFinite(maxX - minX) ? Number(Math.max(0.05, maxX - minX).toFixed(2)) : 1.0;
  const h = Number.isFinite(maxY - minY) ? Number(Math.max(0.05, maxY - minY).toFixed(2)) : 1.0;
  const d = Number.isFinite(maxZ - minZ) ? Number(Math.max(0.05, maxZ - minZ).toFixed(2)) : 1.0;

  // Flag out-of-range metric dimensions
  if (h > 15 || h < 0.03) {
    warnings.push(`Suspicious metric height ${h}m — verify unit scale (expected meters).`);
  }
  if (Math.abs(minY) > 0.05 && Number.isFinite(minY)) {
    warnings.push(`Source pivot minY=${minY.toFixed(2)}m is offset from 0 — PropLibrary will auto-snap pivot to bottom-center.`);
  }

  const baseName = path.basename(opts.sourcePath, path.extname(opts.sourcePath)).toLowerCase().replace(/[^a-z0-9_-]+/g, '_');
  const outDir = path.resolve(opts.outRoot ?? path.join(process.cwd(), 'assets/models'), opts.pack);
  fs.mkdirSync(outDir, { recursive: true });
  const glbPath = path.join(outDir, `${baseName}.glb`);
  const sidecarPath = path.join(outDir, `${baseName}.json`);
  fs.writeFileSync(glbPath, raw);

  const category = opts.category ?? (h > 2.2 ? 'urban' : 'furniture');
  const anchors: PropSidecarSpec['anchors'] = {};
  const affordances: PropSidecarSpec['affordances'] = ['look_at'];

  if (baseName.includes('chair') || baseName.includes('bench') || baseName.includes('sofa')) {
    anchors.sit = { pos: [0, Number((h * 0.52).toFixed(2)), Number((d * 0.1).toFixed(2))], facing: [0, 0, 1], seatHeight: Number((h * 0.52).toFixed(2)) };
    affordances.push('sit');
  } else if (baseName.includes('table') || baseName.includes('desk')) {
    anchors.place_on = { pos: [0, h, 0] };
    affordances.push('place_on', 'use');
  } else {
    anchors.use = { pos: [0, 0, Number((d * 0.5 + 0.55).toFixed(2))], facing: [0, 0, -1] };
    affordances.push('use');
  }

  const sidecar: PropSidecarSpec = {
    id: baseName,
    pack: opts.pack,
    model: `${baseName}.glb`,
    relativePath: `assets/models/${opts.pack}/${baseName}.glb`,
    license: {
      pack: opts.pack,
      type: 'CC0',
      url: opts.licenseUrl ?? 'https://kenney.nl/assets',
    },
    scale: 1.0,
    pivot: 'bottom-center',
    category,
    tags: [opts.pack, category, baseName],
    boundsM: { w, h, d },
    anchors,
    blocker: w > 0.25 && d > 0.25 ? { type: 'box', size: [w, h, d] } : null,
    affordances,
    grip: h < 0.35 ? { pos: [0, Number((h * 0.5).toFixed(2)), 0], rot: [0, 0, 0] } : null,
  };

  fs.writeFileSync(sidecarPath, JSON.stringify(sidecar, null, 2));
  return { glbPath, sidecarPath, sidecar, warnings };
}

export function generateStarterCc0Library(outRoot = path.resolve(process.cwd(), 'assets/models')): number {
  let written = 0;
  for (const spec of STARTER_CC0_PROP_SIDECARS) {
    const packDir = path.join(outRoot, spec.pack);
    fs.mkdirSync(packDir, { recursive: true });
    const parts = buildStarterAssetParts(spec);
    const glb = buildGlbBufferFromParts(spec.id, parts);
    for (const p of parts) p.geometry.dispose();

    const glbPath = path.join(packDir, spec.model);
    const sidecarPath = path.join(packDir, spec.model.replace(/\.glb$/i, '.json'));
    fs.writeFileSync(glbPath, glb);
    fs.writeFileSync(sidecarPath, JSON.stringify(spec, null, 2));
    written += 1;
  }
  return written;
}

// CLI entry point
const invokedDirect =
  typeof process !== 'undefined' &&
  process.argv[1] &&
  process.argv[1].endsWith('import-asset.ts');

if (invokedDirect) {
  const args = process.argv.slice(2);
  const packFlag = args.indexOf('--pack');
  const packName = packFlag >= 0 && args[packFlag + 1] ? args[packFlag + 1]! : 'kenney-starter';

  if (args.length === 0 || packName === 'kenney-starter' && !args[0]?.endsWith('.glb')) {
    const count = generateStarterCc0Library();
    console.log(`Generated ${count} normalized CC0 glTF 2.0 (.glb) assets + Appendix A sidecars under assets/models/`);
  } else {
    const sourcePath = path.resolve(process.cwd(), args[0]!);
    const catFlag = args.indexOf('--category');
    const urlFlag = args.indexOf('--license-url');
    const res = importExternalGlbAsset({
      sourcePath,
      pack: packName,
      category: (catFlag >= 0 ? args[catFlag + 1] : undefined) as PropSidecarSpec['category'] | undefined,
      licenseUrl: urlFlag >= 0 ? args[urlFlag + 1] : undefined,
    });
    console.log(`Imported ${res.glbPath} + sidecar ${res.sidecarPath}`);
    for (const w of res.warnings) console.warn(`  [WARN] ${w}`);
  }
}
