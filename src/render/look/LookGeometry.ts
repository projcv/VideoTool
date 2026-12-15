import * as THREE from 'three';

let cachedContactShadowTex: THREE.DataTexture | null = null;
const cachedGlowHaloTextures = new Map<string, THREE.DataTexture>();

/**
 * Creates a chamfered/beveled box geometry centered at origin with normalized UVs.
 * Replaces sharp CG edges on furniture, tabletops, shelves, and architectural blocks.
 */
export function createBeveledBoxGeometry(
  w: number,
  h: number,
  d: number,
  bevelRadius = 0.016,
): THREE.BufferGeometry {
  const minDim = Math.min(w, h, d);
  if (minDim < 0.035) {
    const fallback = new THREE.BoxGeometry(w, h, d);
    fallback.userData.isBeveled = true;
    return fallback;
  }

  const r = Math.min(bevelRadius, minDim * 0.18, 0.045);
  const innerW = Math.max(0.01, w - r * 2);
  const innerH = Math.max(0.01, h - r * 2);
  const innerD = Math.max(0.01, d - r * 2);

  const hw = innerW * 0.5;
  const hh = innerH * 0.5;
  const shape = new THREE.Shape();
  shape.moveTo(-hw, -hh);
  shape.lineTo(hw, -hh);
  shape.lineTo(hw, hh);
  shape.lineTo(-hw, hh);
  shape.closePath();

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: innerD,
    bevelEnabled: true,
    bevelThickness: r,
    bevelSize: r,
    bevelSegments: 2,
    curveSegments: 2,
  });
  geo.center();

  // Normalize UVs cleanly into [0..1] based on box extents so Canvas/DataTextures tile smoothly
  const pos = geo.getAttribute('position');
  const uv = geo.getAttribute('uv');
  if (pos && uv) {
    const invW = 1 / Math.max(0.05, w);
    const invH = 1 / Math.max(0.05, h);
    const invD = 1 / Math.max(0.05, d);
    const norm = geo.getAttribute('normal');
    for (let i = 0; i < pos.count; i += 1) {
      const px = pos.getX(i);
      const py = pos.getY(i);
      const pz = pos.getZ(i);
      const nx = norm ? Math.abs(norm.getX(i)) : 0;
      const ny = norm ? Math.abs(norm.getY(i)) : 0;
      if (ny > 0.6) {
        uv.setXY(i, px * invW + 0.5, pz * invD + 0.5);
      } else if (nx > 0.6) {
        uv.setXY(i, pz * invD + 0.5, py * invH + 0.5);
      } else {
        uv.setXY(i, px * invW + 0.5, py * invH + 0.5);
      }
    }
    uv.needsUpdate = true;
  }

  geo.userData.isBeveled = true;
  return geo;
}

/**
 * Injects deterministic bottom-to-top vertex-color ambient occlusion into a geometry
 * so furniture bases, walls, and columns darken smoothly near floor/crevice contact.
 */
export function applyBottomTopAO(
  geometry: THREE.BufferGeometry,
  bottomShade = 0.72,
  topShade = 1.0,
): THREE.BufferGeometry {
  geometry.computeBoundingBox();
  const bb = geometry.boundingBox;
  const pos = geometry.getAttribute('position');
  if (!bb || !pos) return geometry;

  const spanY = Math.max(0.001, bb.max.y - bb.min.y);
  const colors = new Float32Array(pos.count * 3);
  for (let i = 0; i < pos.count; i += 1) {
    const t = Math.max(0, Math.min(1, (pos.getY(i) - bb.min.y) / spanY));
    // Smooth curve: strongest AO in the bottom 28%
    const k = bottomShade + (topShade - bottomShade) * Math.pow(t, 0.55);
    colors[i * 3] = k;
    colors[i * 3 + 1] = k;
    colors[i * 3 + 2] = k;
  }
  geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  return geometry;
}

/**
 * Generates a deterministic radial contact shadow DataTexture (works in browser & Node).
 */
export function getContactShadowTexture(): THREE.DataTexture {
  if (cachedContactShadowTex) return cachedContactShadowTex;
  const size = 64;
  const data = new Uint8Array(size * size * 4);
  for (let y = 0; y < size; y += 1) {
    for (let x = 0; x < size; x += 1) {
      const dx = (x / (size - 1) - 0.5) * 2;
      const dy = (y / (size - 1) - 0.5) * 2;
      const dist = Math.hypot(dx, dy);
      const alpha = Math.max(0, 1 - dist);
      const smooth = alpha * alpha * (3 - 2 * alpha);
      const idx = (y * size + x) * 4;
      data[idx] = 10;
      data[idx + 1] = 12;
      data[idx + 2] = 18;
      data[idx + 3] = Math.round(smooth * 255);
    }
  }
  const tex = new THREE.DataTexture(data, size, size, THREE.RGBAFormat);
  tex.magFilter = THREE.LinearFilter;
  tex.minFilter = THREE.LinearFilter;
  tex.needsUpdate = true;
  cachedContactShadowTex = tex;
  return tex;
}

/**
 * Creates a grounded radial contact-shadow quad sitting flush above the floor (y = 0.004)
 * with polygonOffset to prevent Z-fighting.
 */
export function createContactShadowMesh(
  width: number,
  depth: number,
  opacity = 0.42,
): { mesh: THREE.Mesh; geometry: THREE.PlaneGeometry; material: THREE.MeshBasicMaterial } {
  const geometry = new THREE.PlaneGeometry(width, depth);
  const material = new THREE.MeshBasicMaterial({
    map: getContactShadowTexture(),
    transparent: true,
    opacity,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });
  const mesh = new THREE.Mesh(geometry, material);
  mesh.name = 'contact_shadow';
  mesh.rotation.x = -Math.PI * 0.5;
  mesh.position.y = 0.004;
  mesh.renderOrder = 2;
  mesh.userData.isContactShadow = true;
  return { mesh, geometry, material };
}

/**
 * Generates a deterministic radial practical-lamp glow halo DataTexture (works in browser & Node).
 */
export function getPracticalGlowHaloTexture(hexColor = '#ffb46b'): THREE.DataTexture {
  const key = hexColor.toLowerCase();
  const existing = cachedGlowHaloTextures.get(key);
  if (existing) return existing;

  const col = new THREE.Color(hexColor);
  const rByte = Math.round(Math.pow(col.r, 1 / 2.2) * 255);
  const gByte = Math.round(Math.pow(col.g, 1 / 2.2) * 255);
  const bByte = Math.round(Math.pow(col.b, 1 / 2.2) * 255);

  const size = 64;
  const data = new Uint8Array(size * size * 4);
  for (let y = 0; y < size; y += 1) {
    for (let x = 0; x < size; x += 1) {
      const dx = (x / (size - 1) - 0.5) * 2;
      const dy = (y / (size - 1) - 0.5) * 2;
      const dist = Math.hypot(dx, dy);
      const falloff = Math.max(0, 1 - dist);
      const glow = Math.pow(falloff, 2.4);
      const core = Math.pow(Math.max(0, 1 - dist * 2.2), 2.0);
      const idx = (y * size + x) * 4;
      data[idx] = Math.min(255, Math.round(rByte + (255 - rByte) * core));
      data[idx + 1] = Math.min(255, Math.round(gByte + (255 - gByte) * core));
      data[idx + 2] = Math.min(255, Math.round(bByte + (255 - bByte) * core));
      data[idx + 3] = Math.round(glow * 255);
    }
  }
  const tex = new THREE.DataTexture(data, size, size, THREE.RGBAFormat);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.magFilter = THREE.LinearFilter;
  tex.minFilter = THREE.LinearFilter;
  tex.needsUpdate = true;
  cachedGlowHaloTextures.set(key, tex);
  return tex;
}

/**
 * Applies deliberate seeded micro-imperfection (±1–3° yaw, ±1–2.5cm offset)
 * to eliminate artificial CG symmetry while remaining 100% deterministic.
 */
export function applySeededImperfection(
  obj: THREE.Object3D,
  rng: { next: () => number },
  maxYawDeg = 2.4,
  maxPosJitterM = 0.022,
): void {
  const yawRad = ((rng.next() - 0.5) * 2 * maxYawDeg * Math.PI) / 180;
  obj.rotation.y += yawRad;
  if (maxPosJitterM > 0) {
    obj.position.x += (rng.next() - 0.5) * 2 * maxPosJitterM;
    obj.position.z += (rng.next() - 0.5) * 2 * maxPosJitterM;
  }
}
