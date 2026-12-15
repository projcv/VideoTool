import * as THREE from 'three';
import {
  createContactShadowMesh,
  getPracticalGlowHaloTexture,
} from '../../../render/look';
import { createPrng } from '../../../shared/prng';
import type { SceneAnchor } from '../../core/SceneDefinition';
import type { MaterialTracker } from '../materials/MaterialLibrary';

export interface PropDefinition {
  id: string;
  label: string;
  /** Approximate meter bounding box [width, height, depth] with pivot at bottom-center (y = 0) */
  bounds: { w: number; h: number; d: number };
  /** Local-space anchors exposed by this prop */
  anchors: SceneAnchor[];
  materialSlots: string[];
  tags: string[];
  build: (tracker: MaterialTracker, seed: number) => THREE.Group;
}

const PROP_REGISTRY = new Map<string, PropDefinition>();

export function defineProp(def: PropDefinition): PropDefinition {
  PROP_REGISTRY.set(def.id, def);
  return def;
}

export function getPropDefinition(id: string): PropDefinition | undefined {
  return PROP_REGISTRY.get(id);
}

export function listPropDefinitions(): PropDefinition[] {
  return Array.from(PROP_REGISTRY.values());
}

export interface Aabb2D {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
}

export function checkAabbOverlap2D(a: Aabb2D, b: Aabb2D, clearanceM = 0.05): boolean {
  return (
    a.minX - clearanceM < b.maxX &&
    a.maxX + clearanceM > b.minX &&
    a.minZ - clearanceM < b.maxZ &&
    a.maxZ + clearanceM > b.minZ
  );
}

export interface ScatterItemPlacement {
  propId: string;
  x: number;
  z: number;
  rotY: number;
  scale: number;
  variantSeed: number;
}

/**
 * Deterministic seeded prop scatter with AABB collision checking and walkway clearance.
 */
export function scatterPropsInArea(
  propPool: readonly string[],
  area: Aabb2D,
  count: number,
  seed: number,
  existingObstacles: readonly Aabb2D[] = [],
  minSpacingM = 0.8,
): ScatterItemPlacement[] {
  if (propPool.length === 0 || count <= 0) return [];
  const rng = createPrng(seed);
  const placed: ScatterItemPlacement[] = [];
  const occupied: Aabb2D[] = [...existingObstacles];

  const maxAttempts = count * 12;
  for (let attempt = 0; attempt < maxAttempts && placed.length < count; attempt += 1) {
    const propId = propPool[Math.floor(rng.next() * propPool.length)]!;
    const def = getPropDefinition(propId);
    const halfW = (def?.bounds.w ?? 0.6) * 0.5;
    const halfD = (def?.bounds.d ?? 0.6) * 0.5;
    const x = area.minX + halfW + rng.next() * Math.max(0.01, area.maxX - area.minX - halfW * 2);
    const z = area.minZ + halfD + rng.next() * Math.max(0.01, area.maxZ - area.minZ - halfD * 2);
    const box: Aabb2D = { minX: x - halfW, maxX: x + halfW, minZ: z - halfD, maxZ: z + halfD };

    if (occupied.some((occ) => checkAabbOverlap2D(box, occ, minSpacingM * 0.5))) {
      continue;
    }

    occupied.push(box);
    placed.push({
      propId,
      x: Number(x.toFixed(3)),
      z: Number(z.toFixed(3)),
      rotY: Number(((rng.next() - 0.5) * 0.35).toFixed(3)),
      scale: Number((0.92 + rng.next() * 0.16).toFixed(3)),
      variantSeed: Math.floor(rng.next() * 10000),
    });
  }

  return placed;
}

function addPropContactShadow(t: MaterialTracker, g: THREE.Group, w: number, d: number, opacity = 0.36): void {
  const cs = createContactShadowMesh(w, d, opacity);
  t.trackGeo(cs.geometry);
  t.trackMat(cs.material);
  g.add(cs.mesh);
}

// ============================================================================
// Built-in Reusable Procedural 3D Prop Library (Bottom-Center Pivot at y = 0)
// Upgraded with beveled geometry, life micro-details, harmonized PBR palettes & contact shadows
// ============================================================================

defineProp({
  id: 'sofa_3seat',
  label: '3-Seat Sofa',
  bounds: { w: 2.2, h: 0.85, d: 0.9 },
  anchors: [
    { id: 'sit_left', kind: 'sit', position: [-0.55, 0, 0.05], facingRad: 0, surfaceHeightM: 0.44, tags: ['seat'] },
    { id: 'sit_right', kind: 'sit', position: [0.55, 0, 0.05], facingRad: 0, surfaceHeightM: 0.44, tags: ['seat'] },
  ],
  materialSlots: ['upholstery', 'legs'],
  tags: ['furniture', 'residential', 'seating'],
  build: (t, seed) => {
    const g = new THREE.Group();
    const rng = createPrng(seed + 3);
    const fab = t.makeMaterial('fabric', 0x3b536b);
    const cushionMat = t.makeMaterial('fabric', 0x4b647d);
    const throwMat = t.makeMaterial('fabric', 0xa6744e);
    const legMat = t.makeMaterial('wood_dark');

    const plinth = t.makeBeveledBox(2.16, 0.16, 0.86, legMat, 0.014);
    plinth.position.set(0, 0.18, 0);
    // 3 distinct beveled seat cushions + back cushions
    for (let i = -1; i <= 1; i += 1) {
      const seat = t.makeBeveledBox(0.62, 0.17, 0.72, cushionMat, 0.028);
      seat.position.set(i * 0.63, 0.34, 0.04);
      const backC = t.makeBeveledBox(0.61, 0.38, 0.19, fab, 0.032);
      backC.position.set(i * 0.63, 0.61, -0.3);
      backC.rotation.x = -0.1;
      g.add(seat, backC);
    }
    const backShell = t.makeBeveledBox(2.2, 0.56, 0.14, fab, 0.02);
    backShell.position.set(0, 0.52, -0.39);
    // Throw pillow at slight natural tilt
    const pillow = t.makeBeveledBox(0.32, 0.3, 0.12, throwMat, 0.035);
    pillow.position.set(-0.74, 0.54, -0.14);
    pillow.rotation.set(-0.22, 0.28 + (rng.next() - 0.5) * 0.12, 0.14);
    g.add(plinth, backShell, pillow);

    for (const sx of [-1.0, 1.0]) {
      const arm = t.makeBeveledBox(0.2, 0.48, 0.9, fab, 0.028);
      arm.position.set(sx, 0.36, 0);
      g.add(arm);
      for (const sz of [-0.35, 0.35]) {
        const leg = t.makeCyl(0.025, 0.016, 0.12, 8, legMat);
        leg.position.set(sx * 0.92, 0.06, sz);
        g.add(leg);
      }
    }
    addPropContactShadow(t, g, 2.38, 1.06, 0.4);
    return g;
  },
});

defineProp({
  id: 'dining_table',
  label: 'Dining / Meeting Table',
  bounds: { w: 1.8, h: 0.75, d: 0.9 },
  anchors: [
    { id: 'place_center', kind: 'place_on', position: [0, 0.75, 0], facingRad: 0, surfaceHeightM: 0.75, tags: ['surface'] },
  ],
  materialSlots: ['top', 'legs'],
  tags: ['furniture', 'dining', 'office'],
  build: (t, seed) => {
    const g = new THREE.Group();
    const rng = createPrng(seed + 11);
    const topMat = t.makeMaterial('wood', 0x916744);
    const legMat = t.makeMaterial('wood_dark');
    const ceramic = t.makeMaterial('plaster', 0xddd6ca);

    const top = t.makeBeveledBox(1.8, 0.055, 0.9, topMat, 0.014);
    top.position.set(0, 0.722, 0);
    const apron = t.makeBeveledBox(1.56, 0.09, 0.7, legMat, 0.01);
    apron.position.set(0, 0.65, 0);
    g.add(top, apron);

    for (const lx of [-0.76, 0.76]) {
      for (const lz of [-0.34, 0.34]) {
        const leg = t.makeCyl(0.032, 0.022, 0.68, 8, legMat);
        leg.position.set(lx, 0.34, lz);
        g.add(leg);
      }
    }

    // Lived-in centerpiece: ceramic mug + stacked notebook
    const mug = t.makeCyl(0.042, 0.036, 0.095, 10, ceramic);
    mug.position.set(-0.34 + (rng.next() - 0.5) * 0.06, 0.795, 0.14);
    const book = t.makeBeveledBox(0.24, 0.035, 0.18, t.makeMaterial('leather', 0x6b3a2e), 0.006);
    book.position.set(0.28, 0.768, -0.06);
    book.rotation.y = 0.18 + (rng.next() - 0.5) * 0.15;
    g.add(mug, book);

    addPropContactShadow(t, g, 1.96, 1.05, 0.36);
    return g;
  },
});

defineProp({
  id: 'chair_wood',
  label: 'Wooden Chair',
  bounds: { w: 0.48, h: 0.88, d: 0.48 },
  anchors: [
    { id: 'sit', kind: 'sit', position: [0, 0, 0.02], facingRad: 0, surfaceHeightM: 0.45, tags: ['seat'] },
  ],
  materialSlots: ['frame'],
  tags: ['furniture', 'seating'],
  build: (t) => {
    const g = new THREE.Group();
    const wood = t.makeMaterial('wood', 0x875f3d);
    const cushion = t.makeMaterial('fabric', 0x5c4f45);
    const seat = t.makeBeveledBox(0.46, 0.045, 0.46, wood, 0.01);
    seat.position.set(0, 0.435, 0);
    const seatPad = t.makeBeveledBox(0.4, 0.032, 0.4, cushion, 0.012);
    seatPad.position.set(0, 0.47, 0.01);
    const backPanel = t.makeBeveledBox(0.38, 0.34, 0.032, wood, 0.008);
    backPanel.position.set(0, 0.65, -0.21);
    g.add(seat, seatPad, backPanel);
    for (const lx of [-0.19, 0.19]) {
      const post = t.makeCyl(0.018, 0.016, 0.86, 8, wood);
      post.position.set(lx, 0.43, -0.2);
      const frontLeg = t.makeCyl(0.018, 0.014, 0.42, 8, wood);
      frontLeg.position.set(lx, 0.21, 0.19);
      g.add(post, frontLeg);
    }
    addPropContactShadow(t, g, 0.56, 0.56, 0.34);
    return g;
  },
});

defineProp({
  id: 'kitchen_counter',
  label: 'Kitchen Counter & Sink',
  bounds: { w: 2.6, h: 0.9, d: 0.65 },
  anchors: [
    { id: 'cook_use', kind: 'use', position: [0, 0, 0.65], facingRad: Math.PI, surfaceHeightM: 0.9, tags: ['kitchen'] },
    { id: 'counter_top', kind: 'place_on', position: [0.5, 0.9, 0], facingRad: 0, surfaceHeightM: 0.9, tags: ['surface'] },
  ],
  materialSlots: ['cabinet', 'countertop'],
  tags: ['kitchen', 'residential'],
  build: (t) => {
    const g = new THREE.Group();
    const cab = t.makeMaterial('plaster_warm', 0xdcd5c9);
    const stone = t.makeMaterial('stone', 0x454d59);
    const metal = t.makeMaterial('metal');
    const brass = t.makeMaterial('brass');
    const wood = t.makeMaterial('wood');

    const body = t.makeBeveledBox(2.56, 0.84, 0.6, cab, 0.012);
    body.position.set(0, 0.42, 0);
    // Cabinet door seams & brass pulls
    for (let i = 0; i < 4; i += 1) {
      const cx = -0.92 + i * 0.61;
      const door = t.makeBeveledBox(0.56, 0.68, 0.025, cab, 0.008);
      door.position.set(cx, 0.43, 0.305);
      const handle = t.makeBox(0.1, 0.018, 0.024, brass);
      handle.position.set(cx, 0.68, 0.325);
      g.add(door, handle);
    }
    const top = t.makeBeveledBox(2.64, 0.06, 0.66, stone, 0.014);
    top.position.set(0, 0.87, 0);
    const stove = t.makeBeveledBox(0.68, 0.022, 0.46, t.makeMaterial('metal', 0x1e2530), 0.006);
    stove.position.set(-0.55, 0.91, 0);
    const pot = t.makeCyl(0.11, 0.1, 0.12, 12, metal);
    pot.position.set(-0.66, 0.98, -0.04);
    const cuttingBoard = t.makeBeveledBox(0.36, 0.024, 0.24, wood, 0.006);
    cuttingBoard.position.set(0.12, 0.912, 0.04);
    cuttingBoard.rotation.y = 0.08;
    const faucet = t.makeCyl(0.018, 0.022, 0.28, 8, metal);
    faucet.position.set(0.62, 1.04, -0.2);
    const spout = t.makeCyl(0.014, 0.014, 0.16, 8, metal);
    spout.rotation.x = Math.PI * 0.45;
    spout.position.set(0.62, 1.15, -0.13);
    g.add(body, top, stove, pot, cuttingBoard, faucet, spout);
    addPropContactShadow(t, g, 2.74, 0.78, 0.38);
    return g;
  },
});

defineProp({
  id: 'bed_single',
  label: 'Single / Kids Bed',
  bounds: { w: 1.2, h: 0.92, d: 2.0 },
  anchors: [
    { id: 'lie_down', kind: 'lie', position: [0, 0, 0], facingRad: 0, surfaceHeightM: 0.52, tags: ['sleep'] },
    { id: 'sit_edge', kind: 'sit', position: [0.62, 0, 0.1], facingRad: Math.PI * 0.5, surfaceHeightM: 0.5, tags: ['seat'] },
  ],
  materialSlots: ['frame', 'mattress'],
  tags: ['bedroom', 'residential'],
  build: (t) => {
    const g = new THREE.Group();
    const frame = t.makeMaterial('wood');
    const sheet = t.makeMaterial('plaster_warm', 0xe4ddd2);
    const blanket = t.makeMaterial('fabric', 0x4c6f8a);
    const pillowMat = t.makeMaterial('fabric', 0xdcd6cb);

    const base = t.makeBeveledBox(1.2, 0.24, 2.0, frame, 0.016);
    base.position.set(0, 0.22, 0);
    const head = t.makeBeveledBox(1.22, 0.92, 0.085, frame, 0.018);
    head.position.set(0, 0.46, -0.96);
    const mattress = t.makeBeveledBox(1.12, 0.2, 1.88, sheet, 0.032);
    mattress.position.set(0, 0.44, 0.02);
    const duvet = t.makeBeveledBox(1.15, 0.14, 1.28, blanket, 0.035);
    duvet.position.set(0, 0.51, 0.32);
    const pillow = t.makeBeveledBox(0.68, 0.14, 0.36, pillowMat, 0.04);
    pillow.position.set(0, 0.61, -0.66);
    pillow.rotation.x = 0.14;
    g.add(base, head, mattress, duvet, pillow);
    addPropContactShadow(t, g, 1.38, 2.16, 0.38);
    return g;
  },
});

defineProp({
  id: 'bookshelf_tall',
  label: 'Tall Library Bookshelf',
  bounds: { w: 1.2, h: 2.1, d: 0.4 },
  anchors: [
    { id: 'browse', kind: 'use', position: [0, 0, 0.55], facingRad: Math.PI, tags: ['read'] },
  ],
  materialSlots: ['wood', 'books'],
  tags: ['library', 'school', 'residential'],
  build: (t, seed) => {
    const g = new THREE.Group();
    const rng = createPrng(seed + 7);
    const wood = t.makeMaterial('wood_dark');
    const woodTrim = t.makeMaterial('wood', 0x6b472b);

    const back = t.makeBox(1.18, 2.08, 0.04, t.makeMaterial('wood_dark', 0x3b2618));
    back.position.set(0, 1.04, -0.18);
    const left = t.makeBeveledBox(0.055, 2.1, 0.4, wood, 0.01);
    left.position.set(-0.575, 1.05, 0);
    const right = t.makeBeveledBox(0.055, 2.1, 0.4, wood, 0.01);
    right.position.set(0.575, 1.05, 0);
    const crown = t.makeBeveledBox(1.28, 0.085, 0.46, woodTrim, 0.014);
    crown.position.set(0, 2.08, 0.01);
    const plinth = t.makeBeveledBox(1.24, 0.1, 0.43, wood, 0.01);
    plinth.position.set(0, 0.05, 0.01);
    g.add(back, left, right, crown, plinth);

    // Antique desaturated leather & linen book tones (NO toy primary RGB!)
    const bookColors = [0x6b3230, 0x32465c, 0x35503f, 0x7d5d36, 0x5c4654, 0x8d7d65, 0x4b3c32];
    const bookSpecs: Array<{
      x: number;
      y: number;
      z: number;
      w: number;
      h: number;
      d: number;
      lean: number;
      hex: number;
    }> = [];

    for (let s = 0; s < 5; s += 1) {
      const sy = 0.14 + s * 0.46;
      const shelf = t.makeBeveledBox(1.14, 0.038, 0.38, wood, 0.008);
      shelf.position.set(0, sy, 0);
      g.add(shelf);
      if (s < 4) {
        // Place varied individual books (different widths, heights, recesses & occasional leaned volume)
        let cursorX = -0.5;
        let idx = 0;
        while (cursorX < 0.44 && idx < 13) {
          if (rng.next() < 0.14) {
            cursorX += 0.06 + rng.next() * 0.06;
            idx += 1;
            continue;
          }
          const bw = 0.036 + rng.next() * 0.042;
          const bh = 0.21 + rng.next() * 0.13;
          const bd = 0.18 + rng.next() * 0.07;
          const hex = bookColors[Math.floor(rng.next() * bookColors.length)]!;
          const lean = rng.next() < 0.12 ? (rng.next() - 0.5) * 0.22 : (rng.next() - 0.5) * 0.035;
          bookSpecs.push({
            x: cursorX + bw * 0.5,
            y: sy + 0.02 + bh * 0.5,
            z: -0.02 + (rng.next() - 0.5) * 0.04,
            w: bw,
            h: bh,
            d: bd,
            lean,
            hex,
          });
          cursorX += bw + 0.008;
          idx += 1;
        }
      }
    }

    if (bookSpecs.length > 0) {
      const bookGeo = t.trackGeo(new THREE.BoxGeometry(1, 1, 1));
      const bookMat = t.makeMaterial('leather', 0xffffff);
      const booksInst = new THREE.InstancedMesh(bookGeo, bookMat, bookSpecs.length);
      booksInst.name = 'bookshelf_books_instanced';
      booksInst.castShadow = true;
      booksInst.receiveShadow = true;
      const dummy = new THREE.Object3D();
      const col = new THREE.Color();
      for (let i = 0; i < bookSpecs.length; i += 1) {
        const b = bookSpecs[i]!;
        dummy.position.set(b.x, b.y, b.z);
        dummy.rotation.set(0, 0, b.lean);
        dummy.scale.set(b.w, b.h, b.d);
        dummy.updateMatrix();
        booksInst.setMatrixAt(i, dummy.matrix);
        col.setHex(b.hex);
        booksInst.setColorAt(i, col);
      }
      booksInst.instanceMatrix.needsUpdate = true;
      if (booksInst.instanceColor) booksInst.instanceColor.needsUpdate = true;
      g.add(booksInst);
    }

    addPropContactShadow(t, g, 1.32, 0.52, 0.4);
    return g;
  },
});

defineProp({
  id: 'work_desk',
  label: 'Office / Study Desk',
  bounds: { w: 1.4, h: 0.75, d: 0.7 },
  anchors: [
    { id: 'desk_use', kind: 'use', position: [0, 0, 0.6], facingRad: Math.PI, surfaceHeightM: 0.75, tags: ['work'] },
    { id: 'desk_top', kind: 'place_on', position: [0, 0.75, 0], facingRad: 0, surfaceHeightM: 0.75, tags: ['surface'] },
  ],
  materialSlots: ['top', 'legs'],
  tags: ['office', 'school', 'residential'],
  build: (t) => {
    const g = new THREE.Group();
    const wood = t.makeMaterial('wood', 0x8c6442);
    const frameMat = t.makeMaterial('metal', 0x353f4c);
    const brass = t.makeMaterial('brass');

    const top = t.makeBeveledBox(1.42, 0.048, 0.72, wood, 0.012);
    top.position.set(0, 0.726, 0);
    const drawerBox = t.makeBeveledBox(0.42, 0.22, 0.58, t.makeMaterial('wood_dark'), 0.01);
    drawerBox.position.set(0.42, 0.59, 0);
    const pull = t.makeBox(0.1, 0.018, 0.022, brass);
    pull.position.set(0.42, 0.6, 0.302);
    g.add(top, drawerBox, pull);

    for (const lx of [-0.64, 0.64]) {
      for (const lz of [-0.28, 0.28]) {
        const leg = t.makeCyl(0.024, 0.02, 0.7, 8, frameMat);
        leg.position.set(lx, 0.35, lz);
        g.add(leg);
      }
    }

    // Open notebook & desk lamp micro-detail
    const notebook = t.makeBeveledBox(0.32, 0.018, 0.22, t.makeMaterial('plaster_warm', 0xe8e0cf), 0.005);
    notebook.position.set(-0.18, 0.76, 0.06);
    notebook.rotation.y = 0.09;
    const lampBase = t.makeCyl(0.075, 0.085, 0.028, 10, brass);
    lampBase.position.set(-0.48, 0.765, -0.18);
    const lampStem = t.makeCyl(0.014, 0.016, 0.32, 8, brass);
    lampStem.position.set(-0.48, 0.92, -0.18);
    const lampShade = t.makeCyl(0.055, 0.12, 0.11, 10, t.makeMaterial('fabric', 0x365c4a));
    lampShade.position.set(-0.46, 1.07, -0.16);
    g.add(notebook, lampBase, lampStem, lampShade);

    addPropContactShadow(t, g, 1.56, 0.84, 0.36);
    return g;
  },
});

defineProp({
  id: 'potted_plant',
  label: 'Indoor Potted Plant',
  bounds: { w: 0.55, h: 1.15, d: 0.55 },
  anchors: [],
  materialSlots: ['pot', 'foliage'],
  tags: ['decor', 'nature'],
  build: (t, seed) => {
    const g = new THREE.Group();
    const rng = createPrng(seed + 19);
    const potMat = t.makeMaterial('brick', 0x9c5a3c);
    const soilMat = t.makeMaterial('wood_dark', 0x3e2d22);
    const foliageA = t.makeMaterial('foliage', 0x3b6641);
    const foliageB = t.makeMaterial('foliage', 0x4c7849);

    const pot = t.makeCyl(0.18, 0.13, 0.36, 12, potMat);
    pot.position.set(0, 0.18, 0);
    const rim = t.makeCyl(0.2, 0.19, 0.045, 12, potMat);
    rim.position.set(0, 0.35, 0);
    const soil = t.makeCyl(0.17, 0.17, 0.03, 10, soilMat);
    soil.position.set(0, 0.34, 0);
    const stem = t.makeCyl(0.025, 0.038, 0.46, 8, t.makeMaterial('wood_dark'));
    stem.position.set(0, 0.54, 0);
    g.add(pot, rim, soil, stem);

    // Multi-cluster organic foliage lobes instead of 1 sphere
    for (let i = 0; i < 4; i += 1) {
      const ang = (i / 4) * Math.PI * 2 + rng.next() * 0.4;
      const r = 0.15 + rng.next() * 0.07;
      const lobe = t.makeSphere(r, 10, 8, i % 2 === 0 ? foliageA : foliageB);
      lobe.scale.set(1.15, 0.82, 1.05);
      lobe.position.set(Math.cos(ang) * 0.12, 0.78 + (i % 2) * 0.13, Math.sin(ang) * 0.12);
      g.add(lobe);
    }
    addPropContactShadow(t, g, 0.5, 0.5, 0.36);
    return g;
  },
});

defineProp({
  id: 'park_bench',
  label: 'Park / Bus-Stop Bench',
  bounds: { w: 1.6, h: 0.82, d: 0.6 },
  anchors: [
    { id: 'bench_left', kind: 'sit', position: [-0.42, 0, 0.06], facingRad: 0, surfaceHeightM: 0.45, tags: ['seat'] },
    { id: 'bench_right', kind: 'sit', position: [0.42, 0, 0.06], facingRad: 0, surfaceHeightM: 0.45, tags: ['seat'] },
  ],
  materialSlots: ['slats', 'legs'],
  tags: ['outdoor', 'urban', 'park'],
  build: (t) => {
    const g = new THREE.Group();
    const wood = t.makeMaterial('wood', 0x865d3b);
    const metal = t.makeMaterial('metal', 0x2d3640);
    for (let i = 0; i < 3; i += 1) {
      const slat = t.makeBeveledBox(1.6, 0.036, 0.12, wood, 0.008);
      slat.position.set(0, 0.44, -0.09 + i * 0.14);
      g.add(slat);
    }
    for (let i = 0; i < 2; i += 1) {
      const backSlat = t.makeBeveledBox(1.6, 0.11, 0.036, wood, 0.008);
      backSlat.position.set(0, 0.62 + i * 0.14, -0.22);
      backSlat.rotation.x = -0.14;
      g.add(backSlat);
    }
    for (const lx of [-0.66, 0.66]) {
      const leg = t.makeBeveledBox(0.055, 0.45, 0.48, metal, 0.008);
      leg.position.set(lx, 0.225, 0);
      const arm = t.makeBeveledBox(0.045, 0.04, 0.46, metal, 0.008);
      arm.position.set(lx, 0.6, -0.02);
      g.add(leg, arm);
    }
    addPropContactShadow(t, g, 1.72, 0.72, 0.38);
    return g;
  },
});

defineProp({
  id: 'street_tree',
  label: 'Stylized Tree',
  bounds: { w: 2.4, h: 4.6, d: 2.4 },
  anchors: [],
  materialSlots: ['trunk', 'canopy'],
  tags: ['outdoor', 'nature'],
  build: (t, seed) => {
    const g = new THREE.Group();
    const rng = createPrng(seed + 29);
    const trunkMat = t.makeMaterial('wood_dark', 0x59402b);
    const folA = t.makeMaterial('foliage', 0x3d6942);
    const folB = t.makeMaterial('foliage', 0x4f7c4b);
    const folC = t.makeMaterial('foliage', 0x315437);

    const trunk = t.makeCyl(0.14, 0.26, 2.3, 10, trunkMat);
    trunk.position.set(0, 1.15, 0);
    trunk.rotation.z = (rng.next() - 0.5) * 0.06;
    const branchL = t.makeCyl(0.06, 0.1, 1.0, 8, trunkMat);
    branchL.position.set(-0.34, 2.15, 0.08);
    branchL.rotation.z = 0.58;
    const branchR = t.makeCyl(0.055, 0.09, 0.9, 8, trunkMat);
    branchR.position.set(0.32, 2.25, -0.1);
    branchR.rotation.z = -0.52;
    g.add(trunk, branchL, branchR);

    const clusters: Array<[number, number, number, number, THREE.MeshStandardMaterial]> = [
      [0, 3.15, 0, 1.05, folA],
      [-0.7, 2.68, 0.25, 0.8, folB],
      [0.68, 2.75, -0.18, 0.78, folC],
      [0.12, 3.62, -0.22, 0.7, folB],
      [-0.25, 2.52, -0.58, 0.68, folC],
    ];
    for (const [cx, cy, cz, cr, fm] of clusters) {
      const lobe = t.makeSphere(cr * (0.92 + rng.next() * 0.16), 11, 9, fm);
      lobe.scale.set(1.12, 0.84, 1.08);
      lobe.position.set(cx, cy, cz);
      g.add(lobe);
    }
    addPropContactShadow(t, g, 2.35, 2.35, 0.36);
    return g;
  },
});

defineProp({
  id: 'street_lamp',
  label: 'Street / Park Lamp',
  bounds: { w: 0.4, h: 3.6, d: 0.4 },
  anchors: [],
  materialSlots: ['pole', 'bulb'],
  tags: ['outdoor', 'urban', 'lighting'],
  build: (t) => {
    const g = new THREE.Group();
    const metal = t.makeMaterial('metal', 0x2a3340);
    const brass = t.makeMaterial('brass');

    const base = t.makeCyl(0.09, 0.15, 0.42, 10, metal);
    base.position.set(0, 0.21, 0);
    const pole = t.makeCyl(0.042, 0.072, 3.15, 10, metal);
    pole.position.set(0, 1.82, 0);
    const lanternCap = t.makeCyl(0.04, 0.22, 0.14, 8, brass);
    lanternCap.position.set(0, 3.55, 0);
    const head = t.makeSphere(0.15, 10, 8, t.makeMaterial('emissive_warm'), false, false);
    head.position.set(0, 3.38, 0);
    g.add(base, pole, lanternCap, head);

    // Real practical PointLight (decay=2) + warm halo sprite
    const pt = new THREE.PointLight(0xffb46b, 4.8, 10.5, 2);
    pt.name = 'street_lamp_practical_light';
    pt.position.set(0, 3.32, 0);
    g.add(pt);

    const haloMat = t.trackMat(
      new THREE.SpriteMaterial({
        map: getPracticalGlowHaloTexture('#ffb46b'),
        transparent: true,
        opacity: 0.46,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        fog: false,
      }),
    );
    const halo = new THREE.Sprite(haloMat);
    halo.position.set(0, 3.38, 0);
    halo.scale.set(1.5, 1.5, 1);
    g.add(halo);

    addPropContactShadow(t, g, 0.58, 0.58, 0.36);
    return g;
  },
});

defineProp({
  id: 'display_pedestal',
  label: 'Museum / Shop Display Counter',
  bounds: { w: 1.3, h: 1.05, d: 0.65 },
  anchors: [
    { id: 'inspect', kind: 'look_at', position: [0, 1.05, 0], facingRad: 0, tags: ['exhibit'] },
    { id: 'stand_front', kind: 'stand', position: [0, 0, 0.85], facingRad: Math.PI, tags: ['inspect'] },
  ],
  materialSlots: ['base', 'glass'],
  tags: ['museum', 'shop', 'science'],
  build: (t) => {
    const g = new THREE.Group();
    const base = t.makeBeveledBox(1.3, 0.72, 0.65, t.makeMaterial('plaster_warm', 0xdcd6cc), 0.014);
    base.position.set(0, 0.36, 0);
    const trim = t.makeBeveledBox(1.34, 0.045, 0.69, t.makeMaterial('wood_dark'), 0.01);
    trim.position.set(0, 0.72, 0);
    const artifact = t.makeCyl(0.09, 0.13, 0.22, 12, t.makeMaterial('brass'));
    artifact.position.set(0, 0.85, 0);
    const vitrine = t.makeBox(1.22, 0.34, 0.58, t.makeMaterial('glass'), false, false);
    vitrine.position.set(0, 0.91, 0);
    g.add(base, trim, artifact, vitrine);
    addPropContactShadow(t, g, 1.44, 0.78, 0.38);
    return g;
  },
});

defineProp({
  id: 'wooden_boat',
  label: 'River / Coastal Wooden Boat',
  bounds: { w: 1.5, h: 0.65, d: 3.4 },
  anchors: [
    { id: 'driver', kind: 'sit', position: [0, 0.24, -0.75], facingRad: 0, surfaceHeightM: 0.42, tags: ['vehicle', 'driver'] },
    { id: 'passenger', kind: 'sit', position: [0, 0.24, 0.45], facingRad: Math.PI, surfaceHeightM: 0.42, tags: ['vehicle', 'passenger'] },
  ],
  materialSlots: ['hull'],
  tags: ['vehicle', 'water', 'nature'],
  build: (t) => {
    const g = new THREE.Group();
    const hullMat = t.makeMaterial('wood_dark', 0x5c3e26);
    const plankMat = t.makeMaterial('wood', 0x8e6642);
    const hull = t.makeBeveledBox(1.42, 0.44, 3.1, hullMat, 0.04);
    hull.position.set(0, 0.22, 0);
    const bow = t.makeCyl(0.18, 0.68, 0.65, 8, hullMat);
    bow.rotation.x = Math.PI * 0.5;
    bow.position.set(0, 0.26, 1.72);
    const bench1 = t.makeBeveledBox(1.28, 0.055, 0.32, plankMat, 0.01);
    bench1.position.set(0, 0.43, -0.75);
    const bench2 = t.makeBeveledBox(1.28, 0.055, 0.32, plankMat, 0.01);
    bench2.position.set(0, 0.43, 0.45);
    const oar = t.makeCyl(0.02, 0.02, 1.9, 8, plankMat);
    oar.rotation.x = Math.PI * 0.5;
    oar.position.set(0.55, 0.47, -0.1);
    g.add(hull, bow, bench1, bench2, oar);
    addPropContactShadow(t, g, 1.64, 3.55, 0.32);
    return g;
  },
});
