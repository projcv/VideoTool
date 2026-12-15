import * as THREE from 'three';
import { createPrng, hashStringToSeed } from '../shared/prng';
import type { CustomBackground, TimeOfDay } from '../shared/schemas';
import { detectNatureTheme } from './natureThemes';
import {
  getAsphaltRoadTexture,
  getBarkTexture,
  getBeachSandTexture,
  getBookshelfTexture,
  getBrickWallTexture,
  getChalkboardMenuTexture,
  getCheckeredParquetTexture,
  getClockFaceTexture,
  getDottedWallpaperTexture,
  getFoliageTexture,
  getGeometricRugTexture,
  getLandscapePaintingTexture,
  getOceanWaterTexture,
  getQuiltedBlanketTexture,
  getRiceFieldTexture,
  getRoofTileTexture,
  getRoyalCarpetTexture,
  getShopSignboardTexture,
  getShophouseFacadeTexture,
  getSidewalkPaverTexture,
  getSkyDomeTexture,
  getSoftRadialGlowTexture,
  getStripedAwningTexture,
  getStripedWallpaperTexture,
  getTechGridTexture,
  getTileGridTexture,
  getWoodPlankTexture,
} from './threeTextures';

export interface SceneAnimable {
  update: (timeSec: number) => void;
}

export interface BuiltThreeScene {
  bgGroup: THREE.Group;
  fgGroup: THREE.Group;
  animables: SceneAnimable[];
  backgroundHex: number;
  fogHex: number;
  fogNear: number;
  fogFar: number;
  isIndoor: boolean;
  /** Góc xoay camera đặc trưng của bối cảnh (vd cung điện nhìn xiên nhẹ 3/4 như phim hoạt hình 2.5D) */
  defaultYawOffsetRad: number;
  dispose: () => void;
}

export interface BuildThreeSceneOptions {
  backgroundId: string;
  customBackground?: CustomBackground;
  timeOfDay: TimeOfDay;
  seed: number;
  includeForegroundDesk: boolean;
  maxAnisotropy: number;
  enableShadows: boolean;
}

function hexToInt(hex: string, fallback = 0x1e293b): number {
  const clean = hex.replace('#', '');
  const n = Number.parseInt(clean, 16);
  return Number.isNaN(n) ? fallback : n;
}

/** Trình quản lý hình học & vật liệu để đảm bảo thu hồi bộ nhớ sạch sẽ khi đổi cảnh */
function createMaterialTracker() {
  const materials: THREE.Material[] = [];
  const geometries: THREE.BufferGeometry[] = [];

  const trackMat = <T extends THREE.Material>(m: T): T => {
    materials.push(m);
    return m;
  };
  const trackGeo = <T extends THREE.BufferGeometry>(g: T): T => {
    geometries.push(g);
    return g;
  };

  const makeBox = (
    w: number,
    h: number,
    d: number,
    mat: THREE.Material | THREE.Material[],
    castShadow = true,
    receiveShadow = true,
  ): THREE.Mesh => {
    const geo = trackGeo(new THREE.BoxGeometry(w, h, d));
    const mesh = new THREE.Mesh(geo, mat);
    mesh.castShadow = castShadow;
    mesh.receiveShadow = receiveShadow;
    return mesh;
  };

  const makeCyl = (
    rt: number,
    rb: number,
    h: number,
    seg: number,
    mat: THREE.Material,
    castShadow = true,
    receiveShadow = true,
  ): THREE.Mesh => {
    const geo = trackGeo(new THREE.CylinderGeometry(rt, rb, h, seg));
    const mesh = new THREE.Mesh(geo, mat);
    mesh.castShadow = castShadow;
    mesh.receiveShadow = receiveShadow;
    return mesh;
  };

  const makeSphere = (
    r: number,
    ws: number,
    hs: number,
    mat: THREE.Material,
    castShadow = false,
    receiveShadow = false,
  ): THREE.Mesh => {
    const geo = trackGeo(new THREE.SphereGeometry(r, ws, hs));
    const mesh = new THREE.Mesh(geo, mat);
    mesh.castShadow = castShadow;
    mesh.receiveShadow = receiveShadow;
    return mesh;
  };

  const makeIcosa = (
    r: number,
    detail: number,
    mat: THREE.Material,
    castShadow = true,
    receiveShadow = true,
  ): THREE.Mesh => {
    const geo = trackGeo(new THREE.IcosahedronGeometry(r, detail));
    const mesh = new THREE.Mesh(geo, mat);
    mesh.castShadow = castShadow;
    mesh.receiveShadow = receiveShadow;
    return mesh;
  };

  const dispose = () => {
    for (const g of geometries) g.dispose();
    for (const m of materials) m.dispose();
    geometries.length = 0;
    materials.length = 0;
  };

  return { trackMat, trackGeo, makeBox, makeCyl, makeSphere, makeIcosa, dispose };
}

type Tracker = ReturnType<typeof createMaterialTracker>;

/** Vòm bầu trời 3D đầy đủ dải màu khí quyển + mây vẽ lớp + sao đêm (không bị ảnh hưởng bởi sương mù) */
function addSkyDome(
  t: Tracker,
  group: THREE.Group,
  timeOfDay: TimeOfDay,
  seed: number,
  maxAnisotropy: number,
): void {
  const skyTex = getSkyDomeTexture(timeOfDay, seed, maxAnisotropy);
  const skyGeo = t.trackGeo(new THREE.SphereGeometry(72, 28, 18));
  const skyMat = t.trackMat(
    new THREE.MeshBasicMaterial({
      color: skyTex ? 0xffffff : timeOfDay === 'night' ? 0x081229 : timeOfDay === 'sunset' ? 0xd96b38 : 0x4ca3f5,
      map: skyTex ?? null,
      side: THREE.BackSide,
      fog: false,
      depthWrite: false,
    }),
  );
  const dome = new THREE.Mesh(skyGeo, skyMat);
  dome.renderOrder = -10;
  group.add(dome);
}

/** Thêm mặt trời / mặt trăng có quầng sáng tỏa mượt trên vòm trời (không tạo vòng tròn cắt cạnh) */
function addSkyCelestials(
  t: Tracker,
  group: THREE.Group,
  timeOfDay: TimeOfDay,
): void {
  const addSoftCorona = (pos: THREE.Vector3, hex: string, scale: number, opacity: number) => {
    const tex = getSoftRadialGlowTexture(hex);
    if (!tex) return;
    const mat = t.trackMat(
      new THREE.SpriteMaterial({
        map: tex,
        transparent: true,
        opacity,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        fog: false,
      }),
    );
    const sprite = new THREE.Sprite(mat);
    sprite.position.copy(pos);
    sprite.scale.set(scale, scale, 1);
    group.add(sprite);
  };

  if (timeOfDay === 'night') {
    const moon = t.makeSphere(1.5, 18, 14, t.trackMat(new THREE.MeshBasicMaterial({ color: 0xfef9c3, fog: false })));
    moon.position.set(6.5, 13.5, -44);
    group.add(moon);
    addSoftCorona(moon.position, '#60A5FA', 9.5, 0.36);
  } else if (timeOfDay === 'sunset') {
    const sun = t.makeSphere(2.4, 20, 14, t.trackMat(new THREE.MeshBasicMaterial({ color: 0xfef08a, fog: false })));
    sun.position.set(2.8, 6.2, -46);
    group.add(sun);
    addSoftCorona(sun.position, '#FB923C', 15.5, 0.48);
  } else {
    const sun = t.makeSphere(1.8, 18, 12, t.trackMat(new THREE.MeshBasicMaterial({ color: 0xfffbeb, fog: false })));
    sun.position.set(-8.5, 16.5, -46);
    group.add(sun);
    addSoftCorona(sun.position, '#FDE68A', 11.5, 0.38);
  }
}

/** Dãy đường chân trời cao ốc phía xa để đường phố không bao giờ kết thúc vào khoảng trắng trống rỗng */
function addDistantCitySkyline(
  t: Tracker,
  group: THREE.Group,
  timeOfDay: TimeOfDay,
  seed: number,
  zBase = -39,
): void {
  const isNight = timeOfDay === 'night';
  const isSunset = timeOfDay === 'sunset';
  const rng = createPrng(hashStringToSeed(`skyline:${seed}`));

  const baseTowerCol = isNight ? 0x0f1b33 : isSunset ? 0x5c2c3d : 0x5b7fa8;
  const towerMatA = t.trackMat(new THREE.MeshStandardMaterial({ color: baseTowerCol, roughness: 0.9, metalness: 0.08 }));
  const towerMatB = t.trackMat(
    new THREE.MeshStandardMaterial({
      color: new THREE.Color(baseTowerCol).multiplyScalar(0.82),
      roughness: 0.92,
    }),
  );
  const beaconMat = t.trackMat(
    new THREE.MeshBasicMaterial({ color: isNight ? 0xfbbf24 : isSunset ? 0xfef08a : 0xe2e8f0, fog: false }),
  );

  for (let i = -8; i <= 8; i += 1) {
    const w = rng.range(2.2, 4.4);
    const h = rng.range(7.5, 18.5) * (Math.abs(i) <= 2 ? 0.92 : 1.05);
    const d = rng.range(2.4, 4.2);
    const x = i * 3.1 + rng.range(-0.6, 0.6);
    const z = zBase - rng.range(0, 12);

    const tower = t.makeBox(w, h, d, i % 2 === 0 ? towerMatA : towerMatB, false, false);
    tower.position.set(x, h * 0.5 - 0.1, z);
    group.add(tower);

    // Chóp ăng-ten / mái bậc trên các tòa nhà cao
    if (h > 13) {
      const spire = t.makeCyl(0.05, 0.12, 2.2, 6, towerMatB, false, false);
      spire.position.set(x, h + 1.0, z);
      group.add(spire);
    }

    // Dải cửa sổ phát sáng vào chiều tối / ban đêm
    if (isNight || isSunset) {
      const litStripCount = Math.min(5, Math.floor(h / 2.6));
      for (let r = 0; r < litStripCount; r += 1) {
        if (rng.next() < 0.35) continue;
        const strip = t.makeBox(w * 0.68, 0.24, 0.08, beaconMat, false, false);
        strip.position.set(x, 2.4 + r * 2.2, z + d * 0.5 + 0.04);
        group.add(strip);
      }
    }
  }
}

/** Dựng cây xanh stylized-3D hữu cơ: có rễ bạnh, vỏ cây có vân, cành nhánh tự nhiên, tán lá mềm nhiều tầng ánh sáng và đung đưa theo gió */
function buildTree3D(
  t: Tracker,
  height: number,
  leafHex: number,
  isNight: boolean,
  isBlossom = false,
  withPlanter = false,
  animables?: SceneAnimable[],
  windPhase = 0,
  maxAnisotropy = 4,
): THREE.Group {
  const g = new THREE.Group();

  let baseY = 0;
  if (withPlanter) {
    const curbMat = t.trackMat(new THREE.MeshStandardMaterial({ color: isNight ? 0x334155 : 0x94a3b8, roughness: 0.86 }));
    const soilMat = t.trackMat(new THREE.MeshStandardMaterial({ color: 0x3f2a1d, roughness: 0.96 }));
    const planter = t.makeBox(1.12, 0.22, 1.12, curbMat, true, true);
    planter.position.y = 0.11;
    g.add(planter);
    const soil = t.makeBox(0.92, 0.06, 0.92, soilMat, false, true);
    soil.position.y = 0.21;
    g.add(soil);
    baseY = 0.18;
  }

  const barkTex = getBarkTexture(isNight, maxAnisotropy);
  const trunkMat = t.trackMat(
    new THREE.MeshStandardMaterial({
      color: isNight ? 0x8b735f : 0xd8c3a5,
      map: barkTex ?? null,
      roughness: 0.92,
      metalness: 0.02,
    }),
  );

  // Phần gốc rễ bạnh bám đất vững chắc
  const rootFlare = t.makeCyl(height * 0.072, height * 0.125, height * 0.12, 10, trunkMat, true, true);
  rootFlare.position.y = baseY + height * 0.06;
  g.add(rootFlare);

  // Thân cây chia 2 đốt uốn nhẹ tự nhiên thay vì trụ thẳng đơ
  const swayGroup = new THREE.Group();
  swayGroup.position.y = baseY + height * 0.08;
  g.add(swayGroup);

  const lowerH = height * 0.26;
  const upperH = height * 0.22;
  const lowerTrunk = t.makeCyl(height * 0.052, height * 0.074, lowerH, 10, trunkMat, true, true);
  lowerTrunk.position.set(0, lowerH * 0.5, 0);
  lowerTrunk.rotation.z = 0.04;
  swayGroup.add(lowerTrunk);

  const upperTrunk = t.makeCyl(height * 0.036, height * 0.052, upperH, 10, trunkMat, true, true);
  upperTrunk.position.set(-height * 0.014, lowerH + upperH * 0.45, 0.01);
  upperTrunk.rotation.z = -0.05;
  swayGroup.add(upperTrunk);

  const trunkTopY = lowerH + upperH * 0.88;

  // 3 chạc nhánh nâng tán lá bất đối xứng tự nhiên
  const branchSpecs: Array<[number, number, number, number]> = [
    [-height * 0.1, trunkTopY - height * 0.04, 0.05, 0.56],
    [height * 0.11, trunkTopY - height * 0.02, -0.04, -0.52],
    [0.02, trunkTopY, -height * 0.08, 0.14],
  ];
  for (const [bx, by, bz, rz] of branchSpecs) {
    const branch = t.makeCyl(height * 0.016, height * 0.032, height * 0.21, 8, trunkMat, true, true);
    branch.position.set(bx, by, bz);
    branch.rotation.z = rz;
    swayGroup.add(branch);
  }

  const baseColor = new THREE.Color(leafHex);
  if (isNight) baseColor.multiplyScalar(0.45);
  const foliageHexStr = `#${baseColor.getHexString()}`;
  const foliageTex = getFoliageTexture(foliageHexStr, isNight, maxAnisotropy);

  const crownMatCore = t.trackMat(
    new THREE.MeshStandardMaterial({
      color: foliageTex ? 0xffffff : baseColor,
      map: foliageTex ?? null,
      roughness: 0.82,
      metalness: 0.01,
    }),
  );
  const crownMatSun = t.trackMat(
    new THREE.MeshStandardMaterial({
      color: foliageTex ? 0xd9f99d : baseColor.clone().multiplyScalar(1.25),
      map: foliageTex ?? null,
      roughness: 0.74,
      metalness: 0.01,
    }),
  );
  const crownMatShade = t.trackMat(
    new THREE.MeshStandardMaterial({
      color: foliageTex ? 0x86a88e : baseColor.clone().multiplyScalar(0.66),
      map: foliageTex ?? null,
      roughness: 0.9,
      metalness: 0.01,
    }),
  );

  const crownGroup = new THREE.Group();
  const r = height * 0.28;
  crownGroup.position.set(0, trunkTopY + r * 0.35, 0);
  swayGroup.add(crownGroup);

  const clusters: Array<[number, number, number, number, number, number, THREE.Material]> = [
    [0, r * 0.24, 0, r * 0.96, 1.12, 0.84, crownMatCore],
    [-r * 0.68, -r * 0.1, r * 0.24, r * 0.74, 1.15, 0.8, crownMatShade],
    [r * 0.66, -r * 0.08, -r * 0.22, r * 0.76, 1.14, 0.82, crownMatShade],
    [0.08 * r, r * 0.66, r * 0.2, r * 0.68, 1.08, 0.82, crownMatSun],
    [-r * 0.46, r * 0.38, -r * 0.32, r * 0.64, 1.06, 0.84, crownMatSun],
    [r * 0.42, r * 0.3, r * 0.4, r * 0.6, 1.08, 0.85, crownMatCore],
    [0, -r * 0.24, -r * 0.46, r * 0.58, 1.12, 0.78, crownMatShade],
    [-r * 0.28, r * 0.52, r * 0.38, r * 0.5, 1.05, 0.82, crownMatSun],
  ];
  for (const [px, py, pz, pr, sx, sy, mat] of clusters) {
    const cl = t.makeIcosa(pr, 2, mat, true, true);
    cl.position.set(px, py, pz);
    cl.scale.set(sx, sy, 1.02);
    crownGroup.add(cl);
  }

  if (isBlossom) {
    const flMat = t.trackMat(
      new THREE.MeshStandardMaterial({
        color: isNight ? 0x991b1b : 0xef4444,
        roughness: 0.66,
        emissive: isNight ? 0x3b0808 : 0x2a0505,
      }),
    );
    const blossomOffsets: Array<[number, number, number]> = [
      [-r * 0.42, r * 0.52, r * 0.54],
      [r * 0.44, r * 0.38, r * 0.5],
      [0, r * 0.8, r * 0.32],
      [-r * 0.58, r * 0.12, r * 0.52],
      [r * 0.22, r * 0.6, -r * 0.32],
    ];
    for (const [bx, by, bz] of blossomOffsets) {
      const fl = t.makeSphere(r * 0.26, 8, 6, flMat, false, false);
      fl.position.set(bx, by, bz);
      crownGroup.add(fl);
    }
  }

  // Đung đưa tự nhiên theo nhịp gió nếu có danh sách animables
  if (animables) {
    animables.push({
      update: (timeSec) => {
        const gust = Math.sin(timeSec * 1.45 + windPhase) * 0.032 + Math.sin(timeSec * 3.1 + windPhase * 1.7) * 0.011;
        swayGroup.rotation.z = gust;
        crownGroup.rotation.z = gust * 0.9;
        crownGroup.rotation.x = Math.cos(timeSec * 1.85 + windPhase) * 0.018;
      },
    });
  }

  return g;
}

/** Dựng cây dừa biển 3D thân cong mềm mại có đốt thân, chùm dừa và 8 tàu lá vươn cong đung đưa theo gió biển */
function buildPalmTree3D(
  t: Tracker,
  height: number,
  leanDir: number,
  isNight: boolean,
  animables: SceneAnimable[],
  windPhase: number,
  maxAnisotropy = 4,
): THREE.Group {
  const g = new THREE.Group();
  const barkTex = getBarkTexture(isNight, maxAnisotropy);
  const trunkMat = t.trackMat(
    new THREE.MeshStandardMaterial({
      color: isNight ? 0x7a6552 : 0xc7a37e,
      map: barkTex ?? null,
      roughness: 0.9,
    }),
  );

  // Thân dừa uốn cong tự nhiên bằng TubeGeometry dọc đường cong CatmullRomCurve3
  const curve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 0, 0),
    new THREE.Vector3(leanDir * height * 0.07, height * 0.34, 0.06),
    new THREE.Vector3(leanDir * height * 0.17, height * 0.68, 0.02),
    new THREE.Vector3(leanDir * height * 0.24, height * 0.96, -0.04),
  ]);
  const trunkGeo = t.trackGeo(new THREE.TubeGeometry(curve, 14, height * 0.038, 8, false));
  const trunkMesh = new THREE.Mesh(trunkGeo, trunkMat);
  trunkMesh.castShadow = true;
  trunkMesh.receiveShadow = true;
  g.add(trunkMesh);

  // Phần gốc rễ dừa phình nhẹ bám cát
  const rootBase = t.makeCyl(height * 0.048, height * 0.085, height * 0.1, 8, trunkMat, true, true);
  rootBase.position.y = height * 0.05;
  g.add(rootBase);

  // Ngọn dừa & chùm quả dừa + 8 tàu lá rủ cong
  const crown = new THREE.Group();
  crown.position.copy(curve.getPoint(1));
  g.add(crown);

  const cocoMat = t.trackMat(new THREE.MeshStandardMaterial({ color: isNight ? 0x3f2a15 : 0x713f12, roughness: 0.78 }));
  for (let ci = 0; ci < 3; ci += 1) {
    const ang = (ci / 3) * Math.PI * 2;
    const coco = t.makeSphere(height * 0.038, 8, 6, cocoMat, true, false);
    coco.position.set(Math.cos(ang) * height * 0.048, -height * 0.04, Math.sin(ang) * height * 0.048);
    crown.add(coco);
  }

  const frondMatA = t.trackMat(
    new THREE.MeshStandardMaterial({
      color: isNight ? 0x114526 : 0x16a34a,
      roughness: 0.68,
      side: THREE.DoubleSide,
    }),
  );
  const frondMatB = t.trackMat(
    new THREE.MeshStandardMaterial({
      color: isNight ? 0x185c32 : 0x22c55e,
      roughness: 0.62,
      side: THREE.DoubleSide,
    }),
  );

  const fronds: Array<{ group: THREE.Group; baseRotZ: number; idx: number }> = [];
  const frondCount = 8;
  for (let i = 0; i < frondCount; i += 1) {
    const yaw = (i / frondCount) * Math.PI * 2 + 0.25;
    const frondPivot = new THREE.Group();
    frondPivot.rotation.y = yaw;
    const pitchBase = i % 2 === 0 ? 0.14 : -0.1;
    frondPivot.rotation.z = pitchBase;

    const frondLen = height * (i % 2 === 0 ? 0.44 : 0.36);
    const frondCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, 0, 0),
      new THREE.Vector3(frondLen * 0.45, frondLen * 0.18, 0),
      new THREE.Vector3(frondLen * 0.82, -frondLen * 0.02, 0),
      new THREE.Vector3(frondLen, -frondLen * 0.34, 0),
    ]);
    const spineGeo = t.trackGeo(new THREE.TubeGeometry(frondCurve, 8, height * 0.009, 5, false));
    frondPivot.add(new THREE.Mesh(spineGeo, frondMatA));

    // Các lá chét xòe dọc theo sống lá tạo hình tàu dừa nhận diện ngay lập tức
    for (let seg = 1; seg <= 6; seg += 1) {
      const u = seg / 6.5;
      const pt = frondCurve.getPoint(u);
      const leafW = frondLen * 0.22 * Math.sin(u * Math.PI);
      const blade = t.makeBox(frondLen * 0.16, 0.015, Math.max(0.08, leafW * 2.1), seg % 2 === 0 ? frondMatA : frondMatB, false, false);
      blade.position.copy(pt);
      blade.rotation.z = -u * 0.72;
      frondPivot.add(blade);
    }

    crown.add(frondPivot);
    fronds.push({ group: frondPivot, baseRotZ: pitchBase, idx: i });
  }

  animables.push({
    update: (timeSec) => {
      const seaBreeze = Math.sin(timeSec * 1.9 + windPhase) * 0.065 + Math.sin(timeSec * 3.7 + windPhase) * 0.022;
      crown.rotation.z = seaBreeze;
      for (const f of fronds) {
        f.group.rotation.z = f.baseRotZ + Math.sin(timeSec * 2.4 + windPhase + f.idx * 0.7) * 0.08;
      }
    },
  });

  return g;
}

/** Thêm các dải luồng gió 3D bán trong suốt uốn lượn bay ngang khung cảnh để người xem nhìn thấy rõ chuyển động của gió */
function addWindRibbons3D(
  t: Tracker,
  bgGroup: THREE.Group,
  animables: SceneAnimable[],
  timeOfDay: TimeOfDay,
  seed: number,
  count = 5,
): void {
  const rng = createPrng(hashStringToSeed(`wind-ribbons:${seed}`));
  const isNight = timeOfDay === 'night';
  const isSunset = timeOfDay === 'sunset';
  const ribbonColor = isNight ? 0xbae6fd : isSunset ? 0xfef3c7 : 0xf8fafc;

  const ribbonSpecs: Array<{
    mesh: THREE.Mesh;
    baseY: number;
    baseZ: number;
    speed: number;
    offset: number;
    phase: number;
  }> = [];

  for (let i = 0; i < count; i += 1) {
    const len = rng.range(2.8, 4.8);
    const amp = rng.range(0.14, 0.28);
    const pts = [
      new THREE.Vector3(-len * 0.5, 0, 0),
      new THREE.Vector3(-len * 0.2, amp, 0.08),
      new THREE.Vector3(len * 0.15, -amp * 0.85, -0.06),
      new THREE.Vector3(len * 0.42, amp * 0.5, 0.04),
      new THREE.Vector3(len * 0.5, amp * 0.95, 0),
    ];
    const curve = new THREE.CatmullRomCurve3(pts);
    const geo = t.trackGeo(new THREE.TubeGeometry(curve, 18, 0.026, 6, false));
    const mat = t.trackMat(
      new THREE.MeshBasicMaterial({
        color: ribbonColor,
        transparent: true,
        opacity: isNight ? 0.24 : 0.38,
        depthWrite: false,
      }),
    );
    const mesh = new THREE.Mesh(geo, mat);
    const baseY = rng.range(1.1, 3.6);
    const baseZ = rng.range(-12, -2.5);
    mesh.position.set(0, baseY, baseZ);
    bgGroup.add(mesh);
    ribbonSpecs.push({
      mesh,
      baseY,
      baseZ,
      speed: rng.range(2.4, 4.0),
      offset: rng.range(0, 22),
      phase: rng.range(0, Math.PI * 2),
    });
  }

  animables.push({
    update: (timeSec) => {
      for (const r of ribbonSpecs) {
        const span = 22;
        const x = ((timeSec * r.speed + r.offset) % span) - span * 0.5;
        const edgeFade = Math.sin(((x + span * 0.5) / span) * Math.PI);
        r.mesh.position.x = x;
        r.mesh.position.y = r.baseY + Math.sin(timeSec * 2.1 + r.phase) * 0.18;
        r.mesh.scale.set(0.75 + 0.35 * edgeFade, 0.8 + 0.25 * edgeFade, 1);
        const mat = r.mesh.material as THREE.MeshBasicMaterial;
        mat.opacity = (isNight ? 0.26 : 0.42) * Math.max(0, edgeFade);
      }
    },
  });
}

/** Dựng dãy đồi núi mềm mại nhiều lớp chiều sâu thay cho các hình nón 7 cạnh cứng nhắc */
function buildRollingHills3D(
  t: Tracker,
  bgGroup: THREE.Group,
  timeOfDay: TimeOfDay,
  farColorOverride?: number,
  nearColorOverride?: number,
): void {
  const isNight = timeOfDay === 'night';
  const isSunset = timeOfDay === 'sunset';
  const farHex = farColorOverride ?? (isNight ? 0x15223b : isSunset ? 0x7c3a4c : 0x5682a3);
  const nearHex = nearColorOverride ?? (isNight ? 0x16302a : isSunset ? 0x8a4b26 : 0x3b7a52);

  const farMat = t.trackMat(new THREE.MeshStandardMaterial({ color: farHex, roughness: 0.96, metalness: 0.01 }));
  const nearMat = t.trackMat(new THREE.MeshStandardMaterial({ color: nearHex, roughness: 0.92, metalness: 0.01 }));

  const hills: Array<[number, number, number, number, number, boolean]> = [
    [-22, -46, 20, 10.5, 13, false],
    [-4, -52, 26, 13.5, 16, false],
    [19, -46, 22, 11.5, 14, false],
    [-16, -33, 15, 6.2, 11, true],
    [3, -36, 18, 7.0, 12, true],
    [17, -32, 16, 6.6, 11, true],
  ];
  for (const [hx, hz, rx, ry, rz, isNear] of hills) {
    const hill = t.makeSphere(1, 18, 12, isNear ? nearMat : farMat, false, false);
    hill.scale.set(rx, ry, rz);
    hill.position.set(hx, -0.4, hz);
    bgGroup.add(hill);
  }
}

/** Dựng toàn bộ khung cảnh bờ biển & đại dương 3D sống động: sóng nước chuyển động, bọt sóng vỗ bờ cát vàng, hàng dừa đung đưa, thuyền buồm, hải âu và luồng gió biển */
function buildOceanBeach3D(
  t: Tracker,
  bgGroup: THREE.Group,
  animables: SceneAnimable[],
  timeOfDay: TimeOfDay,
  seed: number,
  maxAnisotropy: number,
  enableShadows: boolean,
): void {
  const isNight = timeOfDay === 'night';
  const isSunset = timeOfDay === 'sunset';

  addSkyDome(t, bgGroup, timeOfDay, seed, maxAnisotropy);
  addSkyCelestials(t, bgGroup, timeOfDay);

  addStandardLightRig(bgGroup, {
    skyHex: isNight ? 0x1d4ed8 : isSunset ? 0xfdba74 : 0x93c5fd,
    groundHex: isNight ? 0x0f2942 : isSunset ? 0xb45309 : 0xe5c185,
    hemiIntensity: isNight ? 0.42 : 0.72,
    keyHex: isNight ? 0x93c5fd : isSunset ? 0xff9b4a : 0xfff7dc,
    keyIntensity: isNight ? 0.62 : 1.85,
    keyPos: [-7, 12, 8],
    enableShadows,
  });

  // 1. Bãi cát vàng tiền cảnh nơi nhân vật đứng (z = -6..+14)
  const sandTex = getBeachSandTexture(timeOfDay, maxAnisotropy);
  const sandMat = t.trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: sandTex ?? null,
      roughness: 0.9,
      metalness: 0.02,
    }),
  );
  const beach = t.makeBox(80, 0.35, 22, sandMat, false, true);
  beach.position.set(0, -0.17, 4.8);
  bgGroup.add(beach);

  // Dải cát ướt bóng nhẹ dọc mép sóng (z = -6.5..-4.8)
  const wetSandMat = t.trackMat(
    new THREE.MeshStandardMaterial({
      color: isNight ? 0x292524 : isSunset ? 0x9a5b2c : 0xc29860,
      roughness: 0.38,
      metalness: 0.08,
    }),
  );
  const wetStrip = t.makeBox(80, 0.14, 3.2, wetSandMat, false, true);
  wetStrip.position.set(0, -0.06, -5.8);
  bgGroup.add(wetStrip);

  // 2. Mặt biển 3D có lưới đỉnh nhấp nhô theo sóng thật (28×14 đỉnh, nhẹ & mượt cho GTX 1650)
  const oceanTex = getOceanWaterTexture(timeOfDay, maxAnisotropy);
  const oceanGeo = t.trackGeo(new THREE.PlaneGeometry(140, 66, 28, 14));
  oceanGeo.rotateX(-Math.PI / 2);
  const oceanPos = oceanGeo.attributes.position as THREE.BufferAttribute;
  const baseOceanY = new Float32Array(oceanPos.count);
  for (let i = 0; i < oceanPos.count; i += 1) {
    baseOceanY[i] = oceanPos.getY(i);
  }
  const oceanMat = t.trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: oceanTex ?? null,
      roughness: 0.24,
      metalness: 0.18,
    }),
  );
  const oceanMesh = new THREE.Mesh(oceanGeo, oceanMat);
  oceanMesh.position.set(0, -0.05, -39);
  oceanMesh.receiveShadow = true;
  bgGroup.add(oceanMesh);

  // 3. Ba dải bọt sóng trắng vỗ lên bờ cát nhịp nhàng
  const foamStrips: Array<{ mesh: THREE.Mesh; baseZ: number; phase: number }> = [];
  for (let fi = 0; fi < 3; fi += 1) {
    const foamMat = t.trackMat(
      new THREE.MeshBasicMaterial({
        color: isNight ? 0xbae6fd : isSunset ? 0xffedd5 : 0xf8fafc,
        transparent: true,
        opacity: 0.72 - fi * 0.16,
        depthWrite: false,
      }),
    );
    const foam = new THREE.Mesh(t.trackGeo(new THREE.PlaneGeometry(44, 0.55 + fi * 0.18)), foamMat);
    foam.rotation.x = -Math.PI / 2;
    const baseZ = -6.2 - fi * 1.45;
    foam.position.set(0, 0.03 + fi * 0.005, baseZ);
    bgGroup.add(foam);
    foamStrips.push({ mesh: foam, baseZ, phase: fi * 1.6 });
  }

  // 4. Vệt nắng/trăng lấp lánh trải dài trên mặt biển
  const shimmerMat = t.trackMat(
    new THREE.MeshBasicMaterial({
      color: isNight ? 0xe0f2fe : isSunset ? 0xfde047 : 0xfef9c3,
      transparent: true,
      opacity: isNight ? 0.28 : isSunset ? 0.52 : 0.36,
      depthWrite: false,
    }),
  );
  const shimmer = new THREE.Mesh(t.trackGeo(new THREE.PlaneGeometry(5.5, 42)), shimmerMat);
  shimmer.rotation.x = -Math.PI / 2;
  shimmer.position.set(2.4, 0.08, -32);
  bgGroup.add(shimmer);

  // 5. Đảo xa mờ sương phía đường chân trời
  const islandMat = t.trackMat(
    new THREE.MeshStandardMaterial({
      color: isNight ? 0x0f1f38 : isSunset ? 0x6b3a4a : 0x3b7a8c,
      roughness: 0.95,
    }),
  );
  for (const [ix, iz, rx, ry, rz] of [
    [-16, -48, 12, 3.8, 6],
    [15, -54, 15, 4.6, 7],
  ] as const) {
    const isl = t.makeSphere(1, 14, 10, islandMat, false, false);
    isl.scale.set(rx, ry, rz);
    isl.position.set(ix, -0.3, iz);
    bgGroup.add(isl);
  }

  // 6. Thuyền buồm gỗ bồng bềnh ngoài khơi
  const boat = new THREE.Group();
  boat.position.set(-2.6, 0.04, -18.5);
  const hullMat = t.trackMat(new THREE.MeshStandardMaterial({ color: isNight ? 0x451a03 : 0x92400e, roughness: 0.72 }));
  const stripeMat = t.trackMat(new THREE.MeshStandardMaterial({ color: 0xdc2626, roughness: 0.6 }));
  const sailMat = t.trackMat(
    new THREE.MeshStandardMaterial({
      color: isNight ? 0xcbd5e1 : 0xfffbeb,
      roughness: 0.62,
      side: THREE.DoubleSide,
    }),
  );
  const hull = t.makeBox(2.2, 0.46, 0.85, hullMat, true, true);
  hull.position.y = 0.24;
  boat.add(hull);
  const stripe = t.makeBox(2.24, 0.12, 0.88, stripeMat, false, false);
  stripe.position.y = 0.42;
  boat.add(stripe);
  const mast = t.makeCyl(0.035, 0.045, 2.5, 8, hullMat);
  mast.position.set(0.05, 1.55, 0);
  boat.add(mast);
  const sailGeo = t.trackGeo(new THREE.ConeGeometry(0.95, 2.05, 3));
  const sail = new THREE.Mesh(sailGeo, sailMat);
  sail.position.set(0.28, 1.65, 0);
  sail.scale.set(1.0, 1.0, 0.22);
  sail.rotation.y = Math.PI * 0.14;
  boat.add(sail);
  bgGroup.add(boat);

  // 7. Hàng dừa biển đung đưa hai bên khung hình + đá cuội ven bờ
  const palms: Array<[number, number, number, number, number]> = [
    [-3.15, -4.4, 4.6, 1, 0.3],
    [3.25, -4.9, 4.9, -1, 1.9],
    [-4.9, -6.2, 4.2, 0.8, 3.2],
    [5.1, -6.6, 4.4, -0.8, 4.5],
  ];
  for (const [px, pz, ph, lean, wPhase] of palms) {
    const palm = buildPalmTree3D(t, ph, lean, isNight, animables, wPhase, maxAnisotropy);
    palm.position.set(px, 0, pz);
    bgGroup.add(palm);
  }

  const rockMat = t.trackMat(new THREE.MeshStandardMaterial({ color: isNight ? 0x334155 : 0x64748b, roughness: 0.88 }));
  for (const [rx, rz, rs] of [
    [-2.5, -3.5, 0.42],
    [2.7, -4.1, 0.52],
    [3.5, -5.2, 0.36],
  ] as const) {
    const rock = t.makeSphere(rs, 10, 8, rockMat, true, true);
    rock.scale.set(1.35, 0.56, 1.05);
    rock.position.set(rx, rs * 0.24, rz);
    bgGroup.add(rock);
  }

  // 8. Đàn hải âu chao liệng trên biển + luồng gió biển thổi ngang
  const gullMat = t.trackMat(new THREE.MeshBasicMaterial({ color: isNight ? 0xcbd5e1 : 0xffffff, side: THREE.DoubleSide }));
  const gulls: Array<{ group: THREE.Group; wL: THREE.Mesh; wR: THREE.Mesh; baseY: number; baseZ: number; phase: number }> = [];
  for (let gi = 0; gi < 4; gi += 1) {
    const gg = new THREE.Group();
    const wL = t.makeBox(0.36, 0.025, 0.1, gullMat, false, false);
    wL.position.x = -0.18;
    const wR = t.makeBox(0.36, 0.025, 0.1, gullMat, false, false);
    wR.position.x = 0.18;
    gg.add(wL, wR);
    const baseY = 3.2 + gi * 0.52;
    const baseZ = -14 - gi * 3.5;
    gg.position.set(-4 + gi * 2.4, baseY, baseZ);
    bgGroup.add(gg);
    gulls.push({ group: gg, wL, wR, baseY, baseZ, phase: gi * 1.4 });
  }

  addWindRibbons3D(t, bgGroup, animables, timeOfDay, seed + 77, 5);

  // Hoạt ảnh sóng biển, bọt vỗ bờ, thuyền bồng bềnh và hải âu hoàn toàn tất định theo timeSec
  animables.push({
    update: (timeSec) => {
      for (let i = 0; i < oceanPos.count; i += 1) {
        const vx = oceanPos.getX(i);
        const vz = oceanPos.getZ(i);
        const wave =
          Math.sin(vz * 0.42 + timeSec * 2.2) * 0.14 +
          Math.cos(vx * 0.18 + timeSec * 1.45) * 0.08;
        oceanPos.setY(i, baseOceanY[i]! + wave);
      }
      oceanPos.needsUpdate = true;

      if (oceanTex) {
        oceanTex.offset.x = (timeSec * 0.04) % 1;
        oceanTex.offset.y = (timeSec * 0.07) % 1;
      }

      for (const f of foamStrips) {
        const surge = Math.sin(timeSec * 2.0 + f.phase);
        f.mesh.position.z = f.baseZ + surge * 0.65;
        const fm = f.mesh.material as THREE.MeshBasicMaterial;
        fm.opacity = 0.25 + 0.48 * (0.5 + 0.5 * surge);
      }

      boat.position.y = 0.06 + Math.sin(timeSec * 1.9) * 0.12;
      boat.rotation.z = Math.sin(timeSec * 1.6 + 0.5) * 0.085;
      boat.rotation.x = Math.cos(timeSec * 1.3) * 0.04;
      boat.position.x = -2.6 + Math.sin(timeSec * 0.28) * 1.1;

      shimmer.position.x = 2.4 + Math.sin(timeSec * 1.3) * 0.28;

      for (const gItem of gulls) {
        const span = 18;
        gItem.group.position.x = ((timeSec * 1.35 + gItem.phase * 3.2) % span) - span * 0.5;
        gItem.group.position.y = gItem.baseY + Math.sin(timeSec * 2.2 + gItem.phase) * 0.24;
        const flap = Math.sin(timeSec * 7.2 + gItem.phase) * 0.46;
        gItem.wL.rotation.z = flap;
        gItem.wR.rotation.z = -flap;
      }
    },
  });
}

/** Dựng chậu cây cảnh trong nhà (trầu bà / dừa cảnh) nhiều lá xòe 3D */
function buildPottedPlant3D(t: Tracker, scale = 1, isNight = false): THREE.Group {
  const g = new THREE.Group();
  const potMat = t.trackMat(new THREE.MeshStandardMaterial({ color: isNight ? 0x6b2f1a : 0xb45309, roughness: 0.72 }));
  const rimMat = t.trackMat(new THREE.MeshStandardMaterial({ color: isNight ? 0x522314 : 0x92400e, roughness: 0.68 }));
  const leafMat = t.trackMat(new THREE.MeshStandardMaterial({ color: isNight ? 0x14532d : 0x16a34a, roughness: 0.62, side: THREE.DoubleSide }));
  const leafLightMat = t.trackMat(new THREE.MeshStandardMaterial({ color: isNight ? 0x166534 : 0x22c55e, roughness: 0.56, side: THREE.DoubleSide }));

  const pot = t.makeCyl(0.24, 0.17, 0.42, 12, potMat, true, true);
  pot.position.y = 0.21;
  g.add(pot);
  const rim = t.makeCyl(0.27, 0.25, 0.06, 12, rimMat, true, true);
  rim.position.y = 0.42;
  g.add(rim);

  for (let i = 0; i < 7; i += 1) {
    const ang = (i / 7) * Math.PI * 2;
    const stalk = t.makeBox(0.14, 0.52 + (i % 2) * 0.16, 0.025, i % 2 === 0 ? leafMat : leafLightMat, true, false);
    stalk.position.set(Math.cos(ang) * 0.14, 0.62 + (i % 2) * 0.08, Math.sin(ang) * 0.14);
    stalk.rotation.y = -ang;
    stalk.rotation.z = 0.36;
    g.add(stalk);
  }

  g.scale.setScalar(scale);
  return g;
}

/** Dựng xe máy Việt Nam đậu ven vỉa hè (9 bộ phận: 2 bánh, khung thân, yên, tay lái, đèn pha, đèn hậu) */
function buildMotorbike3D(t: Tracker, paintHex: number, isNight: boolean): THREE.Group {
  const g = new THREE.Group();
  const tireMat = t.trackMat(new THREE.MeshStandardMaterial({ color: 0x111827, roughness: 0.92 }));
  const hubMat = t.trackMat(new THREE.MeshStandardMaterial({ color: 0xcbd5e1, roughness: 0.32, metalness: 0.78 }));
  const paintMat = t.trackMat(new THREE.MeshStandardMaterial({ color: paintHex, roughness: 0.32, metalness: 0.22 }));
  const seatMat = t.trackMat(new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.84 }));
  const headMat = t.trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xfef9c3,
      emissive: 0xfde047,
      emissiveIntensity: isNight ? 2.2 : 0.25,
      roughness: 0.18,
    }),
  );
  const tailMat = t.trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xef4444,
      emissive: 0xdc2626,
      emissiveIntensity: isNight ? 1.8 : 0.2,
      roughness: 0.25,
    }),
  );

  for (const wz of [-0.56, 0.56]) {
    const tire = t.makeCyl(0.24, 0.24, 0.13, 14, tireMat, true, true);
    tire.rotation.z = Math.PI / 2;
    tire.position.set(0, 0.24, wz);
    g.add(tire);
    const hub = t.makeCyl(0.11, 0.11, 0.15, 10, hubMat, false, false);
    hub.rotation.z = Math.PI / 2;
    hub.position.set(0, 0.24, wz);
    g.add(hub);
  }

  // Thân xe & yếm trước
  const body = t.makeBox(0.34, 0.34, 1.15, paintMat, true, true);
  body.position.set(0, 0.5, -0.04);
  g.add(body);
  const shield = t.makeBox(0.38, 0.58, 0.24, paintMat, true, true);
  shield.position.set(0, 0.66, 0.44);
  shield.rotation.x = -0.22;
  g.add(shield);

  // Yên xe da đen
  const seat = t.makeBox(0.3, 0.14, 0.68, seatMat, true, true);
  seat.position.set(0, 0.74, -0.22);
  g.add(seat);

  // Tay lái & đèn pha
  const handle = t.makeCyl(0.025, 0.025, 0.64, 8, hubMat);
  handle.rotation.z = Math.PI / 2;
  handle.position.set(0, 0.98, 0.42);
  g.add(handle);
  const head = t.makeBox(0.18, 0.12, 0.08, headMat, false, false);
  head.position.set(0, 0.96, 0.53);
  g.add(head);
  const tail = t.makeBox(0.16, 0.1, 0.06, tailMat, false, false);
  tail.position.set(0, 0.62, -0.64);
  g.add(tail);

  return g;
}

/** Dựng bộ bàn ghế gỗ cà phê 3D (bàn tròn chân sắt, 2 ghế, ly cà phê trên bàn) */
function buildCafeBistroSet3D(t: Tracker, isNight: boolean): THREE.Group {
  const g = new THREE.Group();
  const woodMat = t.trackMat(new THREE.MeshStandardMaterial({ color: isNight ? 0x5c361c : 0x8d552d, roughness: 0.56 }));
  const ironMat = t.trackMat(new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.42, metalness: 0.72 }));
  const cupMat = t.trackMat(new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.28 }));

  const top = t.makeCyl(0.42, 0.42, 0.055, 18, woodMat, true, true);
  top.position.y = 0.74;
  g.add(top);
  const leg = t.makeCyl(0.035, 0.045, 0.72, 10, ironMat, true, true);
  leg.position.y = 0.36;
  g.add(leg);
  const foot = t.makeCyl(0.24, 0.28, 0.04, 12, ironMat, false, true);
  foot.position.y = 0.02;
  g.add(foot);

  // 2 ly cà phê trên bàn
  for (const cx of [-0.14, 0.15]) {
    const cup = t.makeCyl(0.045, 0.036, 0.09, 10, cupMat, true, false);
    cup.position.set(cx, 0.81, cx * 0.4);
    g.add(cup);
  }

  // 2 ghế đối diện
  for (const side of [-1, 1] as const) {
    const seat = t.makeBox(0.38, 0.05, 0.38, woodMat, true, true);
    seat.position.set(side * 0.62, 0.46, 0);
    g.add(seat);
    const back = t.makeBox(0.05, 0.42, 0.36, woodMat, true, true);
    back.position.set(side * 0.8, 0.68, 0);
    g.add(back);
    const cLeg = t.makeCyl(0.03, 0.035, 0.45, 8, ironMat, true, true);
    cLeg.position.set(side * 0.62, 0.225, 0);
    g.add(cLeg);
  }

  return g;
}

/** Dựng một cột đèn đường nhiều chi tiết (đế đúc, thân cột, tay vươn uốn, chao đèn, bóng sáng) */
function buildLampPost3D(
  t: Tracker,
  height: number,
  lampOn: boolean,
  isWood = false,
  armDir = 1,
): { group: THREE.Group; light?: THREE.PointLight } {
  const g = new THREE.Group();
  const poleMat = t.trackMat(
    new THREE.MeshStandardMaterial({
      color: isWood ? 0x4b2e19 : 0x263244,
      roughness: isWood ? 0.88 : 0.38,
      metalness: isWood ? 0.06 : 0.72,
    }),
  );
  const base = t.makeCyl(0.11, 0.15, 0.55, 10, poleMat, true, true);
  base.position.y = 0.275;
  g.add(base);

  const pole = t.makeCyl(0.052, 0.085, height, 10, poleMat, true, true);
  pole.position.y = height * 0.5;
  g.add(pole);

  // Tay vươn ngang + thanh giằng chéo
  const arm = t.makeBox(0.72, 0.06, 0.06, poleMat, false, false);
  arm.position.set(armDir * 0.32, height - 0.14, 0);
  g.add(arm);

  const cap = t.makeCyl(0.07, 0.22, 0.12, 12, poleMat, false, false);
  cap.position.set(armDir * 0.62, height - 0.18, 0);
  g.add(cap);

  const bulbMat = t.trackMat(
    new THREE.MeshStandardMaterial({
      color: lampOn ? 0xfef08a : 0xe2e8f0,
      emissive: lampOn ? 0xf59e0b : 0x000000,
      emissiveIntensity: lampOn ? 2.6 : 0,
      roughness: 0.2,
    }),
  );
  const bulb = t.makeSphere(0.115, 10, 8, bulbMat, false, false);
  bulb.position.set(armDir * 0.62, height - 0.28, 0);
  g.add(bulb);

  let light: THREE.PointLight | undefined;
  if (lampOn) {
    light = new THREE.PointLight(0xffb84d, 4.2, 12, 1.7);
    light.position.set(armDir * 0.62, height - 0.36, 0);
    g.add(light);
  }
  return { group: g, light };
}

/** Thêm dây điện 3D võng tự nhiên giữa 2 điểm bằng TubeGeometry */
function addCatenaryWire(
  t: Tracker,
  parent: THREE.Group,
  p0: THREE.Vector3,
  p1: THREE.Vector3,
  sag: number,
  colorHex: number,
  glow = false,
): void {
  const mid = p0.clone().add(p1).multiplyScalar(0.5);
  mid.y -= sag;
  const curve = new THREE.QuadraticBezierCurve3(p0, mid, p1);
  const geo = t.trackGeo(new THREE.TubeGeometry(curve, 16, glow ? 0.022 : 0.015, 6, false));
  const mat = t.trackMat(
    new THREE.MeshStandardMaterial({
      color: colorHex,
      emissive: glow ? colorHex : 0x000000,
      emissiveIntensity: glow ? 1.8 : 0,
      roughness: 0.5,
    }),
  );
  parent.add(new THREE.Mesh(geo, mat));
}

/** Hệ đèn 3 điểm tương phản ấm/lạnh rõ khối (tránh bị bệt sáng trắng nhợt nhạt) */
function addStandardLightRig(
  group: THREE.Group,
  opts: {
    skyHex: number;
    groundHex: number;
    hemiIntensity: number;
    keyHex: number;
    keyIntensity: number;
    keyPos: [number, number, number];
    enableShadows: boolean;
    fillHex?: number;
    fillIntensity?: number;
  },
): void {
  const hemi = new THREE.HemisphereLight(opts.skyHex, opts.groundHex, opts.hemiIntensity);
  group.add(hemi);

  const key = new THREE.DirectionalLight(opts.keyHex, opts.keyIntensity);
  key.position.set(opts.keyPos[0], opts.keyPos[1], opts.keyPos[2]);
  if (opts.enableShadows) {
    key.castShadow = true;
    // Bản đồ bóng 512×512 với khung chiếu tập trung quanh sân khấu: sắc nét hơn và tiết kiệm 4× VRAM trên GPU 4GB
    key.shadow.mapSize.width = 512;
    key.shadow.mapSize.height = 512;
    key.shadow.camera.near = 0.5;
    key.shadow.camera.far = 32;
    const d = 7.5;
    key.shadow.camera.left = -d;
    key.shadow.camera.right = d;
    key.shadow.camera.top = d;
    key.shadow.camera.bottom = -d;
    key.shadow.bias = -0.0005;
    key.shadow.normalBias = 0.03;
  }
  group.add(key);

  if (opts.fillHex !== undefined && (opts.fillIntensity ?? 0) > 0) {
    const fill = new THREE.DirectionalLight(opts.fillHex, opts.fillIntensity);
    fill.position.set(-opts.keyPos[0] * 0.85, opts.keyPos[1] * 0.55, opts.keyPos[2] * 0.45);
    group.add(fill);
  }

  // Đèn viền ngược (rim light) tách khối 3D tự nhiên giữa kiến trúc/cây cối với hậu cảnh
  const rim = new THREE.DirectionalLight(opts.skyHex, Math.max(0.28, opts.keyIntensity * 0.28));
  rim.position.set(-opts.keyPos[0] * 0.7, opts.keyPos[1] * 0.72, -Math.max(5.5, Math.abs(opts.keyPos[2])));
  group.add(rim);
}

/**
 * Luật 2 (Thế giới sống — cartoon-studio-production):
 * Bổ sung lớp sự sống hậu cảnh & trung cảnh tất định 100% qua PRNG:
 * - Ngoại cảnh: người đi bộ/dân làng ở chiều sâu xa, đàn chim bay vỗ cánh, bụi nắng / lá bay / đom đóm đêm.
 * - Nội cảnh: hạt bụi ánh sáng lơ lửng dịu mắt trong tia đèn.
 */
function addLivingWorldAmbience(
  t: Tracker,
  bgGroup: THREE.Group,
  animables: SceneAnimable[],
  opts: {
    backgroundId: string;
    isIndoor: boolean;
    timeOfDay: TimeOfDay;
    seed: number;
  },
): void {
  const { backgroundId, isIndoor, timeOfDay, seed } = opts;
  const rng = createPrng(seed ^ 0x51a7c3);
  const isNight = timeOfDay === 'night';
  const isSunset = timeOfDay === 'sunset';

  // 1. Ngoại cảnh: Người đi bộ/dân làng hậu cảnh + Đàn chim bay
  if (!isIndoor) {
    const isRural =
      backgroundId === 'canh-dong-lua' ||
      backgroundId === 'nha-cap-4' ||
      backgroundId === 'cho-que';
    const walkerColors = isRural
      ? [0x78350f, 0x365314, 0x92400e, 0x1e3a5f, 0x475569]
      : [0x2563eb, 0xdc2626, 0x0d9488, 0xd97706, 0x475569, 0x7c3aed];
    const headMat = t.trackMat(
      new THREE.MeshStandardMaterial({
        color: isNight ? 0x94a3b8 : 0xf2c9a0,
        roughness: 0.78,
      }),
    );
    const legMat = t.trackMat(
      new THREE.MeshStandardMaterial({
        color: isNight ? 0x1e293b : 0x334155,
        roughness: 0.85,
      }),
    );
    const hatMat = t.trackMat(
      new THREE.MeshStandardMaterial({
        color: isNight ? 0x78716c : 0xeab308,
        roughness: 0.82,
      }),
    );

    interface WalkerState {
      group: THREE.Group;
      legL: THREE.Mesh;
      legR: THREE.Mesh;
      baseX: number;
      baseZ: number;
      span: number;
      speed: number;
      dir: number;
      phase: number;
      axis: 'x' | 'z';
    }
    const walkers: WalkerState[] = [];
    const walkerCount = backgroundId === 'market' || backgroundId === 'cho-que' || backgroundId === 'street' ? 5 : 3;

    for (let i = 0; i < walkerCount; i += 1) {
      const g = new THREE.Group();
      const shirtHex = walkerColors[i % walkerColors.length]!;
      const bodyMat = t.trackMat(
        new THREE.MeshStandardMaterial({
          color: shirtHex,
          roughness: 0.8,
        }),
      );
      const torso = t.makeCyl(0.16, 0.21, 0.62, 8, bodyMat, true, false);
      torso.position.y = 0.88;
      g.add(torso);

      const head = t.makeSphere(0.165, 10, 8, headMat, true, false);
      head.position.y = 1.38;
      g.add(head);

      // Nón lá nhẹ cho cảnh làng quê/chợ quê
      if (isRural && i % 2 === 0) {
        const coneGeo = t.trackGeo(new THREE.ConeGeometry(0.32, 0.16, 10));
        const hat = new THREE.Mesh(coneGeo, hatMat);
        hat.position.y = 1.56;
        g.add(hat);
      }

      const legL = t.makeBox(0.1, 0.56, 0.1, legMat, false, false);
      legL.position.set(-0.08, 0.28, 0);
      g.add(legL);

      const legR = t.makeBox(0.1, 0.56, 0.1, legMat, false, false);
      legR.position.set(0.08, 0.28, 0);
      g.add(legR);

      const side = i % 2 === 0 ? -1 : 1;
      const depthZ = -7.8 - i * 2.35 - rng.next() * 1.4;
      const laneX = side * (2.6 + rng.next() * 1.4);
      const axis: 'x' | 'z' = backgroundId === 'canh-dong-lua' || backgroundId === 'market' ? 'x' : 'z';
      const dir = i % 2 === 0 ? 1 : -1;
      const scaleFactor = 0.86 + rng.next() * 0.16;
      g.scale.setScalar(scaleFactor);
      g.position.set(laneX, 0, depthZ);
      g.rotation.y = axis === 'x' ? (dir > 0 ? Math.PI * 0.5 : -Math.PI * 0.5) : dir > 0 ? 0 : Math.PI;
      bgGroup.add(g);

      walkers.push({
        group: g,
        legL,
        legR,
        baseX: laneX,
        baseZ: depthZ,
        span: axis === 'x' ? 4.4 : 6.2,
        speed: 0.45 + rng.next() * 0.35,
        dir,
        phase: rng.next() * Math.PI * 2,
        axis,
      });
    }

    // Đàn chim / quạ bay trên vòm trời (Luật 2)
    const birdMat = t.trackMat(
      new THREE.MeshBasicMaterial({
        color: isNight ? 0x1e293b : isSunset ? 0x291a16 : 0x1e293b,
      }),
    );
    interface BirdState {
      group: THREE.Group;
      wingL: THREE.Mesh;
      wingR: THREE.Mesh;
      centerX: number;
      baseY: number;
      baseZ: number;
      speed: number;
      phase: number;
    }
    const birds: BirdState[] = [];
    const birdCount = isNight ? 3 : 6;
    for (let i = 0; i < birdCount; i += 1) {
      const bg = new THREE.Group();
      const wingL = t.makeBox(0.32, 0.03, 0.11, birdMat, false, false);
      wingL.position.x = -0.15;
      const wingR = t.makeBox(0.32, 0.03, 0.11, birdMat, false, false);
      wingR.position.x = 0.15;
      bg.add(wingL, wingR);

      const bx = -5.5 + rng.next() * 11;
      const by = 6.2 + rng.next() * 3.8;
      const bz = -13.5 - rng.next() * 11;
      bg.position.set(bx, by, bz);
      bgGroup.add(bg);

      birds.push({
        group: bg,
        wingL,
        wingR,
        centerX: bx,
        baseY: by,
        baseZ: bz,
        speed: 0.55 + rng.next() * 0.45,
        phase: rng.next() * Math.PI * 2,
      });
    }

    animables.push({
      update: (timeSec) => {
        for (const w of walkers) {
          const cycle = ((timeSec * w.speed + w.phase) % 2) - 1; // -1..1
          const offset = Math.sin(cycle * Math.PI) * (w.span * 0.5);
          if (w.axis === 'x') {
            w.group.position.x = w.baseX + offset * w.dir;
            const heading = Math.cos(cycle * Math.PI) * w.dir >= 0 ? Math.PI * 0.5 : -Math.PI * 0.5;
            w.group.rotation.y = heading;
          } else {
            w.group.position.z = w.baseZ + offset * w.dir;
            const heading = Math.cos(cycle * Math.PI) * w.dir >= 0 ? 0 : Math.PI;
            w.group.rotation.y = heading;
          }
          const stride = Math.sin(timeSec * 5.2 + w.phase);
          w.legL.rotation.x = stride * 0.42;
          w.legR.rotation.x = -stride * 0.42;
          w.group.position.y = Math.abs(stride) * 0.035;
        }
        for (const b of birds) {
          const glide = ((timeSec * b.speed + b.phase) % 14) - 7;
          b.group.position.x = b.centerX * 0.35 + glide;
          b.group.position.y = b.baseY + Math.sin(timeSec * 1.4 + b.phase) * 0.35;
          const flap = Math.sin(timeSec * 8.2 + b.phase) * 0.55;
          b.wingL.rotation.z = flap;
          b.wingR.rotation.z = -flap;
        }
      },
    });
  }

  // 2. Hạt khí quyển bay (bụi nắng / lá bay / đom đóm đêm / bụi ánh sáng nội cảnh)
  if (backgroundId !== 'studio-board') {
    const count = isIndoor ? 28 : 42;
    const basePositions = new Float32Array(count * 3);
    const livePositions = new Float32Array(count * 3);
    const phases = new Float32Array(count);

    for (let i = 0; i < count; i += 1) {
      const px = (rng.next() - 0.5) * (isIndoor ? 7.2 : 12.0);
      const py = 0.6 + rng.next() * (isIndoor ? 4.4 : 6.2);
      const pz = isIndoor ? -0.8 - rng.next() * 7.0 : -1.5 - rng.next() * 14.0;
      basePositions[i * 3] = px;
      basePositions[i * 3 + 1] = py;
      basePositions[i * 3 + 2] = pz;
      livePositions[i * 3] = px;
      livePositions[i * 3 + 1] = py;
      livePositions[i * 3 + 2] = pz;
      phases[i] = rng.next() * Math.PI * 2;
    }

    const pGeo = t.trackGeo(new THREE.BufferGeometry());
    const posAttr = new THREE.BufferAttribute(livePositions, 3);
    pGeo.setAttribute('position', posAttr);

    const moteHex = isNight ? 0xfef08a : isSunset ? 0xfdba74 : isIndoor ? 0xfffbeb : 0xd9f99d;
    const pMat = t.trackMat(
      new THREE.PointsMaterial({
        color: moteHex,
        size: isNight ? 0.085 : isIndoor ? 0.055 : 0.075,
        transparent: true,
        opacity: isNight ? 0.72 : isIndoor ? 0.42 : 0.55,
        depthWrite: false,
      }),
    );
    const points = new THREE.Points(pGeo, pMat);
    bgGroup.add(points);

    animables.push({
      update: (timeSec) => {
        for (let i = 0; i < count; i += 1) {
          const ph = phases[i]!;
          const bx = basePositions[i * 3]!;
          const by = basePositions[i * 3 + 1]!;
          const bz = basePositions[i * 3 + 2]!;
          livePositions[i * 3] = bx + Math.sin(timeSec * 0.65 + ph) * (isIndoor ? 0.22 : 0.55);
          livePositions[i * 3 + 1] = by + Math.cos(timeSec * 0.48 + ph * 1.3) * (isIndoor ? 0.16 : 0.32);
          livePositions[i * 3 + 2] = bz + Math.sin(timeSec * 0.35 + ph * 0.7) * 0.18;
        }
        posAttr.needsUpdate = true;
      },
    });
  }
}

/**
 * Luật 3 (Chiều sâu ba lớp thật — cartoon-studio-production):
 * Đặt vật khung tiền cảnh tinh gọn ở sát mép trái/phải (z = +2.35..+2.75, |x| >= 2.15)
 * để KHÔNG che nhân vật hay phụ đề, nhưng tạo hiệu ứng parallax 3 lớp rõ rệt khi máy di chuyển.
 */
function addForegroundParallaxFrame(
  t: Tracker,
  fgGroup: THREE.Group,
  animables: SceneAnimable[],
  opts: {
    backgroundId: string;
    isIndoor: boolean;
    timeOfDay: TimeOfDay;
  },
): void {
  const { backgroundId, isIndoor, timeOfDay } = opts;
  if (backgroundId === 'studio-board') return;
  const isNight = timeOfDay === 'night';
  const isSunset = timeOfDay === 'sunset';

  if (!isIndoor) {
    // Cành lá tiền cảnh hữu cơ có thân gỗ và cụm lá sáng-tối đung đưa mềm mại ở hai góc trên mép khung
    const stemMat = t.trackMat(new THREE.MeshStandardMaterial({ color: isNight ? 0x2a1a10 : 0x4f3018, roughness: 0.9 }));
    const leafDarkMat = t.trackMat(
      new THREE.MeshStandardMaterial({
        color: isNight ? 0x0b261b : isSunset ? 0x1c3d22 : 0x14532d,
        roughness: 0.84,
      }),
    );
    const leafLitMat = t.trackMat(
      new THREE.MeshStandardMaterial({
        color: isNight ? 0x14402d : isSunset ? 0x2f5e2e : 0x22864a,
        roughness: 0.76,
      }),
    );
    const branchLeft = new THREE.Group();
    branchLeft.position.set(-2.35, 3.22, 2.35);
    const branchRight = new THREE.Group();
    branchRight.position.set(2.38, 3.28, 2.45);

    const stemL = t.makeCyl(0.022, 0.045, 0.78, 6, stemMat, false, false);
    stemL.position.set(0.28, -0.06, 0);
    stemL.rotation.z = -1.25;
    branchLeft.add(stemL);

    const stemR = t.makeCyl(0.022, 0.045, 0.78, 6, stemMat, false, false);
    stemR.position.set(-0.28, -0.06, 0);
    stemR.rotation.z = 1.25;
    branchRight.add(stemR);

    const clusters: Array<[number, number, number, number, boolean]> = [
      [0.02, 0.02, 0, 0.36, false],
      [0.28, -0.1, 0.08, 0.28, true],
      [0.52, -0.04, -0.04, 0.22, true],
      [0.16, -0.26, 0.1, 0.22, false],
      [0.4, -0.2, 0.06, 0.18, true],
    ];
    for (const [cx, cy, cz, r, isLit] of clusters) {
      const mat = isLit ? leafLitMat : leafDarkMat;
      const lfL = t.makeSphere(r, 10, 8, mat, false, false);
      lfL.scale.set(1.22, 0.76, 0.88);
      lfL.position.set(cx, cy, cz);
      branchLeft.add(lfL);

      const lfR = t.makeSphere(r * 0.92, 10, 8, mat, false, false);
      lfR.scale.set(1.22, 0.76, 0.88);
      lfR.position.set(-cx, cy, cz);
      branchRight.add(lfR);
    }

    fgGroup.add(branchLeft, branchRight);
    animables.push({
      update: (timeSec) => {
        branchLeft.rotation.z = Math.sin(timeSec * 1.45) * 0.055;
        branchRight.rotation.z = Math.cos(timeSec * 1.35 + 0.8) * 0.055;
      },
    });
  } else if (
    backgroundId === 'palace-hall' ||
    backgroundId === 'cafe' ||
    backgroundId === 'living-room' ||
    backgroundId === 'inventor-workshop'
  ) {
    // Khung cột / khung cửa tiền cảnh sát mép ngoài cùng tạo chiều sâu kiến trúc 3 lớp
    const frameHex =
      backgroundId === 'palace-hall'
        ? 0x450a0a
        : backgroundId === 'inventor-workshop'
          ? 0x2c1b10
          : isNight
            ? 0x1e293b
            : 0x3b2a1e;
    const frameMat = t.trackMat(
      new THREE.MeshStandardMaterial({
        color: frameHex,
        roughness: 0.72,
      }),
    );
    const leftEdge = t.makeBox(0.32, 5.2, 0.32, frameMat, false, false);
    leftEdge.position.set(-2.45, 2.5, 2.45);
    const rightEdge = t.makeBox(0.32, 5.2, 0.32, frameMat, false, false);
    rightEdge.position.set(2.45, 2.5, 2.45);
    fgGroup.add(leftEdge, rightEdge);
  }
}

/** Dựng chiếc bàn chế tạo gỗ 3D nhiều chi tiết (mặt bàn vát cạnh, ngăn kéo âm, tay nắm đồng) */
function buildWorkbench3D(t: Tracker, maxAnisotropy: number, seed: number): THREE.Group {
  const desk = new THREE.Group();
  const woodTopTex = getWoodPlankTexture('#6E4323', '#3D220F', '#241206', 2, 1, seed + 11, maxAnisotropy);
  const woodBodyTex = getWoodPlankTexture('#523018', '#2E180A', '#1B0D05', 2, 2, seed + 22, maxAnisotropy);

  const topMat = t.trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: woodTopTex ?? null,
      roughness: 0.6,
      metalness: 0.04,
    }),
  );
  const bodyMat = t.trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: woodBodyTex ?? null,
      roughness: 0.78,
      metalness: 0.04,
    }),
  );
  const trimMat = t.trackMat(new THREE.MeshStandardMaterial({ color: 0x381f0e, roughness: 0.84, metalness: 0.05 }));
  const brassMat = t.trackMat(new THREE.MeshStandardMaterial({ color: 0xeab308, roughness: 0.24, metalness: 0.88 }));

  const top = t.makeBox(3.4, 0.14, 1.35, topMat, true, true);
  top.position.set(0, 0.92, 0);
  desk.add(top);

  const lip = t.makeBox(3.46, 0.06, 0.08, trimMat, true, true);
  lip.position.set(0, 0.86, 0.66);
  desk.add(lip);

  const body = t.makeBox(3.16, 0.84, 1.16, bodyMat, true, true);
  body.position.set(0, 0.44, -0.02);
  desk.add(body);

  for (const rowY of [0.64, 0.34]) {
    for (const colX of [-0.74, 0.74]) {
      const drawerFace = t.makeBox(1.36, 0.22, 0.05, topMat, false, true);
      drawerFace.position.set(colX, rowY, 0.57);
      desk.add(drawerFace);

      const frame = t.makeBox(1.4, 0.25, 0.03, trimMat, false, true);
      frame.position.set(colX, rowY, 0.555);
      desk.add(frame);

      const knob = t.makeSphere(0.038, 10, 8, brassMat, false, false);
      knob.position.set(colX, rowY, 0.625);
      desk.add(knob);
    }
  }

  return desk;
}

const URBAN_SIGNBOARDS: ReadonlyArray<{ title: string; sub: string; bg: string; fg: string; border: string }> = [
  { title: 'CÀ PHÊ PHIN', sub: 'SÀI GÒN · 24H', bg: '#7C2D12', fg: '#FEF3C7', border: '#F59E0B' },
  { title: 'PHỞ GIA TRUYỀN', sub: 'BÒ TÁI · NẠM · GẦU', bg: '#991B1B', fg: '#FEF08A', border: '#FACC15' },
  { title: 'BÁNH MÌ NÓNG', sub: 'PATE · THỊT NGUỘI', bg: '#065F46', fg: '#ECFDF5', border: '#34D399' },
  { title: 'TIỆM SÁCH CŨ', sub: 'VĂN HỌC · KHOA HỌC', bg: '#1E3A8A', fg: '#FEF9C3', border: '#60A5FA' },
  { title: 'TẠP HÓA MINH', sub: 'NƯỚC GIẢI KHÁT', bg: '#B45309', fg: '#FFFBEB', border: '#FDE047' },
  { title: 'TRÀ CHANH PHỐ', sub: 'HƯỚNG DƯƠNG · NEM', bg: '#0F766E', fg: '#F0FDFA', border: '#5EEAD4' },
];

/** Dựng bộ bối cảnh 3D đầy đủ cho tất cả 18 backgroundId chuẩn + 7 phong cách customBackground */
export function buildThreeScene(opts: BuildThreeSceneOptions): BuiltThreeScene {
  const { backgroundId, customBackground, timeOfDay, seed, includeForegroundDesk, maxAnisotropy, enableShadows } = opts;
  const isNight = timeOfDay === 'night';
  const isSunset = timeOfDay === 'sunset';
  const t = createMaterialTracker();
  const bgGroup = new THREE.Group();
  const fgGroup = new THREE.Group();
  const animables: SceneAnimable[] = [];
  const rng = createPrng(hashStringToSeed(`3d:${backgroundId}:${seed}`));

  let backgroundHex = isNight ? 0x060d21 : isSunset ? 0xb84c2e : 0x3b8eea;
  let fogHex = isNight ? 0x0b1630 : isSunset ? 0xdf8252 : 0x99ccfa;
  let fogNear = 24;
  let fogFar = 74;
  let isIndoor = false;
  let defaultYawOffsetRad = 0;

  // =========================================================================
  // 1. CUSTOM BACKGROUND (7 PHONG CÁCH 3D)
  // =========================================================================
  if (customBackground) {
    const skyTop = hexToInt(customBackground.skyTop, 0x0f172a);
    const wallCol = hexToInt(customBackground.wall, 0x334155);
    const floorCol = hexToInt(customBackground.floor, 0x1e293b);
    const accentCol = hexToInt(customBackground.accent, 0x38bdf8);

    backgroundHex = skyTop;
    fogHex = skyTop;

    if (customBackground.style === 'space') {
      isIndoor = false;
      fogNear = 26;
      fogFar = 82;
      addStandardLightRig(bgGroup, {
        skyHex: accentCol,
        groundHex: 0x020617,
        hemiIntensity: 0.65,
        keyHex: 0xffffff,
        keyIntensity: 1.5,
        keyPos: [6, 8, 8],
        enableShadows: false,
      });
      const starPositions = new Float32Array(360 * 3);
      for (let i = 0; i < 360; i += 1) {
        starPositions[i * 3] = rng.range(-28, 28);
        starPositions[i * 3 + 1] = rng.range(-7, 20);
        starPositions[i * 3 + 2] = rng.range(-48, -6);
      }
      const sGeo = t.trackGeo(new THREE.BufferGeometry());
      sGeo.setAttribute('position', new THREE.BufferAttribute(starPositions, 3));
      bgGroup.add(
        new THREE.Points(
          sGeo,
          t.trackMat(new THREE.PointsMaterial({ color: 0xf8fafc, size: 0.14, transparent: true, opacity: 0.92 })),
        ),
      );

      // Lớp tinh vân tỏa mềm bằng radial sprite (tuyệt đối không dùng khối cầu mờ phẳng lộ viền tròn)
      const nebTexA = getSoftRadialGlowTexture(customBackground.accent || '#38BDF8', maxAnisotropy);
      if (nebTexA) {
        const nebA = new THREE.Sprite(
          t.trackMat(
            new THREE.SpriteMaterial({
              map: nebTexA,
              transparent: true,
              opacity: 0.22,
              blending: THREE.AdditiveBlending,
              depthWrite: false,
              fog: false,
            }),
          ),
        );
        nebA.position.set(4.8, 4.4, -29);
        nebA.scale.set(20, 13, 1);
        bgGroup.add(nebA);
      }
      const nebTexB = getSoftRadialGlowTexture(customBackground.wall || '#4C1D95', maxAnisotropy);
      if (nebTexB) {
        const nebB = new THREE.Sprite(
          t.trackMat(
            new THREE.SpriteMaterial({
              map: nebTexB,
              transparent: true,
              opacity: 0.16,
              blending: THREE.AdditiveBlending,
              depthWrite: false,
              fog: false,
            }),
          ),
        );
        nebB.position.set(-4.2, 1.2, -31);
        nebB.scale.set(22, 14, 1);
        bgGroup.add(nebB);
      }

      const planet = t.makeSphere(
        2.2,
        28,
        24,
        t.trackMat(new THREE.MeshStandardMaterial({ color: wallCol, roughness: 0.62, metalness: 0.08 })),
      );
      planet.position.set(-2.3, 3.6, -14.5);
      bgGroup.add(planet);

      // Vầng khí quyển tỏa mềm phía sau hành tinh (không tạo vòng cắt cạnh cứng)
      if (nebTexA) {
        const atmoSprite = new THREE.Sprite(
          t.trackMat(
            new THREE.SpriteMaterial({
              map: nebTexA,
              transparent: true,
              opacity: 0.28,
              blending: THREE.AdditiveBlending,
              depthWrite: false,
              fog: false,
            }),
          ),
        );
        atmoSprite.position.set(planet.position.x, planet.position.y, planet.position.z - 0.6);
        atmoSprite.scale.set(6.4, 6.4, 1);
        bgGroup.add(atmoSprite);
      }

      const ringGeo = t.trackGeo(new THREE.TorusGeometry(3.35, 0.14, 12, 52));
      const ring = new THREE.Mesh(
        ringGeo,
        t.trackMat(
          new THREE.MeshStandardMaterial({
            color: accentCol,
            emissive: accentCol,
            emissiveIntensity: 0.18,
            roughness: 0.35,
            metalness: 0.45,
          }),
        ),
      );
      ring.position.copy(planet.position);
      ring.rotation.set(1.2, 0.3, 0.2);
      bgGroup.add(ring);

      const moon = t.makeSphere(
        0.48,
        16,
        14,
        t.trackMat(new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.8 })),
      );
      moon.position.set(1.6, 5.1, -13.5);
      bgGroup.add(moon);

      animables.push({
        update: (timeSec) => {
          planet.rotation.y = timeSec * 0.14;
          ring.rotation.z = 0.2 + Math.sin(timeSec * 0.35) * 0.04;
          moon.position.x = -2.3 + Math.cos(timeSec * 0.38) * 4.1;
          moon.position.z = -14.5 + Math.sin(timeSec * 0.38) * 2.2;
        },
      });
    } else if (
      customBackground.style === 'room' ||
      customBackground.style === 'studio' ||
      customBackground.style === 'tech' ||
      customBackground.style === 'minimal'
    ) {
      isIndoor = true;
      fogNear = 16;
      fogFar = 34;
      addStandardLightRig(bgGroup, {
        skyHex: 0xf8fafc,
        groundHex: floorCol,
        hemiIntensity: 0.62,
        keyHex: 0xfff3d9,
        keyIntensity: 1.4,
        keyPos: [3, 6, 4],
        enableShadows,
      });
      const floorTex =
        customBackground.style === 'tech'
          ? getTechGridTexture(maxAnisotropy)
          : getWoodPlankTexture(customBackground.floor, '#1e293b', '#0f172a', 3, 3, seed, maxAnisotropy);
      const floor = t.makeBox(
        14,
        0.1,
        15,
        t.trackMat(new THREE.MeshStandardMaterial({ color: floorTex ? 0xffffff : floorCol, map: floorTex ?? null, roughness: 0.6 })),
        false,
        true,
      );
      floor.position.set(0, -0.05, -1);
      bgGroup.add(floor);

      const wallMat = t.trackMat(new THREE.MeshStandardMaterial({ color: wallCol, roughness: 0.82 }));
      const backWall = t.makeBox(14, 8, 0.2, wallMat, false, true);
      backWall.position.set(0, 4, -4.0);
      bgGroup.add(backWall);

      const leftWall = t.makeBox(0.2, 8, 13, wallMat, false, true);
      leftWall.position.set(-3.8, 4, 0.5);
      bgGroup.add(leftWall);

      const rightWall = t.makeBox(0.2, 8, 13, wallMat, false, true);
      rightWall.position.set(3.8, 4, 0.5);
      bgGroup.add(rightWall);

      const accentBar = t.makeBox(
        5.5,
        0.12,
        0.14,
        t.trackMat(new THREE.MeshStandardMaterial({ color: accentCol, emissive: accentCol, emissiveIntensity: 0.85, roughness: 0.25 })),
      );
      accentBar.position.set(0, 2.8, -3.86);
      bgGroup.add(accentBar);
    } else {
      isIndoor = false;
      fogNear = 24;
      fogFar = 78;
      const natureTheme = detectNatureTheme(backgroundId, customBackground);

      if (natureTheme.kind === 'ocean') {
        buildOceanBeach3D(t, bgGroup, animables, timeOfDay, seed, maxAnisotropy, enableShadows);
      } else {
        addSkyDome(t, bgGroup, timeOfDay, seed, maxAnisotropy);
        addSkyCelestials(t, bgGroup, timeOfDay);
        addStandardLightRig(bgGroup, {
          skyHex: skyTop,
          groundHex: floorCol,
          hemiIntensity: isNight ? 0.4 : 0.68,
          keyHex: isSunset ? 0xffa654 : 0xfff3d6,
          keyIntensity: isNight ? 0.55 : 1.72,
          keyPos: [-6, 11, 6],
          enableShadows,
        });
        const ground = t.makeBox(
          130,
          0.2,
          130,
          t.trackMat(new THREE.MeshStandardMaterial({ color: floorCol, roughness: 0.9 })),
          false,
          true,
        );
        ground.position.set(0, -0.1, -20);
        bgGroup.add(ground);

        // Dãy đồi núi uốn lượn mềm mại nhiều lớp chiều sâu thay cho hình nón góc cạnh
        buildRollingHills3D(t, bgGroup, timeOfDay);

        // Hàng cây xanh sống động đung đưa theo gió
        const treeSpecs: Array<[number, number, number, number]> = [
          [-2.9, -5.4, 3.9, 0.2],
          [3.1, -7.0, 4.3, 1.5],
          [-4.5, -11.2, 4.8, 2.7],
          [4.6, -12.6, 4.6, 3.9],
        ];
        for (const [tx, tz, th, wPhase] of treeSpecs) {
          const tree = buildTree3D(
            t,
            th,
            customBackground.style === 'nature' ? 0x16a34a : 0x15803d,
            isNight,
            false,
            false,
            animables,
            wPhase,
            maxAnisotropy,
          );
          tree.position.set(tx, 0, tz);
          bgGroup.add(tree);
        }

        // Bụi cỏ dại & đá tự nhiên ven sân khấu giúp tiếp đất hài hòa
        const bushMat = t.trackMat(new THREE.MeshStandardMaterial({ color: isNight ? 0x14532d : 0x22c55e, roughness: 0.86 }));
        const rockMat = t.trackMat(new THREE.MeshStandardMaterial({ color: 0x64748b, roughness: 0.88 }));
        for (const [rx, rz, rs] of [
          [-2.2, -2.4, 0.34],
          [2.5, -3.1, 0.42],
          [-3.4, -4.6, 0.5],
        ] as const) {
          const rock = t.makeSphere(rs, 10, 8, rockMat, true, true);
          rock.scale.set(1.3, 0.58, 1.0);
          rock.position.set(rx, rs * 0.28, rz);
          bgGroup.add(rock);

          const tuft = t.makeSphere(rs * 0.72, 10, 8, bushMat, true, true);
          tuft.scale.set(1.2, 0.72, 1.0);
          tuft.position.set(rx + 0.32, rs * 0.35, rz - 0.14);
          bgGroup.add(tuft);
        }

        if (natureTheme.hasStrongWind || customBackground.style === 'nature') {
          addWindRibbons3D(t, bgGroup, animables, timeOfDay, seed + 31, 4);
        }
      }
    }

    return { bgGroup, fgGroup, animables, backgroundHex, fogHex, fogNear, fogFar, isIndoor, defaultYawOffsetRad, dispose: t.dispose };
  }

  // =========================================================================
  // 2. 18 BỐI CẢNH DỰNG SẴN TRONG HỆ THỐNG (CHÂN THỰC 3D GIÀU CHI TIẾT)
  // =========================================================================
  switch (backgroundId) {
    // -----------------------------------------------------------------------
    // HERO SCENE 1: ĐẠI SẢNH CUNG ĐIỆN HOÀNG GIA (PALACE-HALL)
    // -----------------------------------------------------------------------
    case 'palace-hall': {
      isIndoor = true;
      defaultYawOffsetRad = -0.17;
      backgroundHex = isNight ? 0x26060a : 0x450b11;
      fogHex = backgroundHex;
      fogNear = 14;
      fogFar = 32;

      addStandardLightRig(bgGroup, {
        skyHex: isNight ? 0x991b1b : 0xffdfad,
        groundHex: 0x3b1503,
        hemiIntensity: isNight ? 0.45 : 0.62,
        keyHex: 0xffcf82,
        keyIntensity: isNight ? 1.1 : 1.7,
        keyPos: [2.2, 5.8, 3.8],
        enableShadows,
        fillHex: 0xf59e0b,
        fillIntensity: 0.42,
      });

      const parquetTex = getCheckeredParquetTexture(
        isNight ? '#90581D' : '#C4812B',
        isNight ? '#4A2B0D' : '#734014',
        '#2C1404',
        5,
        6,
        maxAnisotropy,
      );
      const floor = t.makeBox(
        14,
        0.1,
        18,
        t.trackMat(new THREE.MeshStandardMaterial({ color: 0xffffff, map: parquetTex ?? null, roughness: 0.32, metalness: 0.08 })),
        false,
        true,
      );
      floor.position.set(0, -0.05, -2.5);
      bgGroup.add(floor);

      const carpetTex = getRoyalCarpetTexture(isNight ? '#A81414' : '#DC1E1E', '#FACC15', maxAnisotropy);
      const carpet = t.makeBox(
        2.28,
        0.028,
        16,
        t.trackMat(
          new THREE.MeshStandardMaterial({
            color: 0xffffff,
            map: carpetTex ?? null,
            roughness: 0.86,
            metalness: 0.04,
            polygonOffset: true,
            polygonOffsetFactor: -1,
            polygonOffsetUnits: -1,
          }),
        ),
        false,
        true,
      );
      carpet.position.set(-0.22, 0.015, -1.5);
      carpet.rotation.y = 0.22;
      bgGroup.add(carpet);

      const crimsonMat = t.trackMat(new THREE.MeshStandardMaterial({ color: isNight ? 0x6b0c14 : 0xa3111e, roughness: 0.8, metalness: 0.04 }));
      const creamBaseMat = t.trackMat(new THREE.MeshStandardMaterial({ color: isNight ? 0xa38b6b : 0xdec8a8, roughness: 0.64 }));
      const oakPillarMat = t.trackMat(new THREE.MeshStandardMaterial({ color: isNight ? 0x5c3c16 : 0x8a5a1e, roughness: 0.48, metalness: 0.16 }));
      const goldMat = t.trackMat(new THREE.MeshStandardMaterial({ color: 0xe6ac1c, roughness: 0.24, metalness: 0.85 }));

      const backWall = t.makeBox(12, 7.4, 0.25, crimsonMat, false, true);
      backWall.position.set(0, 3.7, -3.5);
      bgGroup.add(backWall);
      const leftWall = t.makeBox(0.25, 7.4, 14, crimsonMat, false, true);
      leftWall.position.set(-3.5, 3.7, 0.5);
      bgGroup.add(leftWall);
      const rightWall = t.makeBox(0.25, 7.4, 14, crimsonMat, false, true);
      rightWall.position.set(3.65, 3.7, 0.5);
      bgGroup.add(rightWall);

      // Phào chân tường kem & phào trần mạ vàng
      const baseBack = t.makeBox(12, 0.64, 0.34, creamBaseMat, true, true);
      baseBack.position.set(0, 0.32, -3.44);
      bgGroup.add(baseBack);
      const baseL = t.makeBox(0.34, 0.64, 14, creamBaseMat, true, true);
      baseL.position.set(-3.44, 0.32, 0.5);
      bgGroup.add(baseL);
      const baseR = t.makeBox(0.34, 0.64, 14, creamBaseMat, true, true);
      baseR.position.set(3.59, 0.32, 0.5);
      bgGroup.add(baseR);
      const crownBack = t.makeBox(12, 0.24, 0.32, goldMat, false, true);
      crownBack.position.set(0, 5.15, -3.42);
      bgGroup.add(crownBack);

      const candleLights: THREE.PointLight[] = [];
      for (const px of [-1.75, 0.95]) {
        const pillar = t.makeBox(0.36, 6.2, 0.34, oakPillarMat, true, true);
        pillar.position.set(px, 3.1, -3.32);
        bgGroup.add(pillar);

        const plinth = t.makeBox(0.46, 0.68, 0.44, creamBaseMat, true, true);
        plinth.position.set(px, 0.34, -3.3);
        bgGroup.add(plinth);

        const cap = t.makeBox(0.5, 0.26, 0.46, goldMat, false, true);
        cap.position.set(px, 4.95, -3.3);
        bgGroup.add(cap);

        for (const ox of [-0.13, 0.13]) {
          const holder = t.makeCyl(0.045, 0.03, 0.05, 8, goldMat, false, false);
          holder.position.set(px + ox, 3.06, -3.08);
          bgGroup.add(holder);
          const candle = t.makeCyl(0.032, 0.036, 0.26, 8, t.trackMat(new THREE.MeshStandardMaterial({ color: 0xfef9c3, roughness: 0.7 })), false, false);
          candle.position.set(px + ox, 3.21, -3.08);
          bgGroup.add(candle);
          const flame = t.makeSphere(0.055, 8, 8, t.trackMat(new THREE.MeshBasicMaterial({ color: 0xfef08a })), false, false);
          flame.position.set(px + ox, 3.4, -3.08);
          bgGroup.add(flame);
        }
        const sconceLight = new THREE.PointLight(0xffcb69, isNight ? 4.8 : 2.8, 9, 1.7);
        sconceLight.position.set(px, 3.4, -2.75);
        bgGroup.add(sconceLight);
        candleLights.push(sconceLight);
      }

      const paintTex = getLandscapePaintingTexture(seed, maxAnisotropy);
      const frame = t.makeBox(1.9, 1.28, 0.12, goldMat, true, true);
      frame.position.set(-0.4, 3.55, -3.34);
      bgGroup.add(frame);
      const canvasMesh = t.makeBox(
        1.64,
        1.04,
        0.14,
        t.trackMat(new THREE.MeshStandardMaterial({ color: 0xffffff, map: paintTex ?? null, roughness: 0.5 })),
        false,
        false,
      );
      canvasMesh.position.set(-0.4, 3.55, -3.32);
      bgGroup.add(canvasMesh);

      const drapeMat = t.trackMat(new THREE.MeshStandardMaterial({ color: 0x1d4ed8, roughness: 0.84, metalness: 0.04 }));
      for (let d = 0; d < 4; d += 1) {
        const fold = t.makeCyl(0.16, 0.18, 4.6, 10, drapeMat, true, true);
        fold.position.set(1.78 + d * 0.22, 2.8, -3.22 + (d % 2) * 0.05);
        bgGroup.add(fold);
      }

      animables.push({
        update: (timeSec) => {
          candleLights.forEach((lt, idx) => {
            const base = isNight ? 4.8 : 2.8;
            lt.intensity = base * (0.9 + 0.12 * Math.sin(timeSec * 6.8 + idx * 2.3));
          });
        },
      });
      break;
    }

    // -----------------------------------------------------------------------
    // HERO SCENE 2: XƯỞNG NHÀ PHÁT MINH (INVENTOR-WORKSHOP)
    // -----------------------------------------------------------------------
    case 'inventor-workshop': {
      isIndoor = true;
      defaultYawOffsetRad = 0.05;
      backgroundHex = isNight ? 0x141710 : isSunset ? 0x3b2a17 : 0x2a3122;
      fogHex = backgroundHex;
      fogNear = 15;
      fogFar = 32;

      addStandardLightRig(bgGroup, {
        skyHex: isNight ? 0x3b4d6b : isSunset ? 0xfdba74 : 0xdbeafe,
        groundHex: 0x3a2414,
        hemiIntensity: isNight ? 0.34 : isSunset ? 0.54 : 0.62,
        keyHex: isNight ? 0xffb347 : 0xffe4b5,
        keyIntensity: isNight ? 0.85 : 1.45,
        keyPos: [-2.8, 5.2, 3.6],
        enableShadows,
      });

      const floorTex = getWoodPlankTexture(isNight ? '#5C381D' : '#80502A', '#381E0D', '#1E0E04', 4, 5, seed + 5, maxAnisotropy);
      const floor = t.makeBox(12, 0.1, 14, t.trackMat(new THREE.MeshStandardMaterial({ color: 0xffffff, map: floorTex ?? null, roughness: 0.6 })), false, true);
      floor.position.set(0, -0.05, -1);
      bgGroup.add(floor);

      const rugTex = getGeometricRugTexture('#B91C1C', '#1D4ED8', '#FACC15', maxAnisotropy);
      const rug = t.makeBox(
        2.55,
        0.024,
        1.85,
        t.trackMat(new THREE.MeshStandardMaterial({ color: 0xffffff, map: rugTex ?? null, roughness: 0.9, polygonOffset: true, polygonOffsetFactor: -1 })),
        false,
        true,
      );
      rug.position.set(-0.08, 0.012, 0.35);
      rug.rotation.y = -0.04;
      bgGroup.add(rug);

      const wpTex = getStripedWallpaperTexture(
        isNight ? '#575B43' : isSunset ? '#847448' : '#76805B',
        isNight ? '#3D412E' : isSunset ? '#605330' : '#576143',
        5,
        3,
        seed,
        maxAnisotropy,
      );
      const wallMat = t.trackMat(new THREE.MeshStandardMaterial({ color: 0xffffff, map: wpTex ?? null, roughness: 0.86 }));
      const darkWoodMat = t.trackMat(new THREE.MeshStandardMaterial({ color: 0x3b2312, roughness: 0.68, metalness: 0.06 }));
      const brassMat = t.trackMat(new THREE.MeshStandardMaterial({ color: 0xd97706, roughness: 0.28, metalness: 0.82 }));

      const backWall = t.makeBox(10, 6.6, 0.2, wallMat, false, true);
      backWall.position.set(0, 3.3, -3.25);
      bgGroup.add(backWall);
      const rightWall = t.makeBox(0.2, 6.6, 13, wallMat, false, true);
      rightWall.position.set(2.65, 3.3, 0.5);
      bgGroup.add(rightWall);
      const leftWall = t.makeBox(0.2, 6.6, 13, wallMat, false, true);
      leftWall.position.set(-3.2, 3.3, 0.5);
      bgGroup.add(leftWall);

      const baseB = t.makeBox(10, 0.34, 0.28, darkWoodMat, false, true);
      baseB.position.set(0, 0.17, -3.18);
      bgGroup.add(baseB);
      const baseR = t.makeBox(0.28, 0.34, 13, darkWoodMat, false, true);
      baseR.position.set(2.58, 0.17, 0.5);
      bgGroup.add(baseR);
      const cornerPost = t.makeBox(0.16, 6.6, 0.16, darkWoodMat, true, true);
      cornerPost.position.set(2.56, 3.3, -3.16);
      bgGroup.add(cornerPost);

      // Tủ gỗ ngăn kéo dựa tường hậu bên trái + bình thí nghiệm đồng/thủy tinh phát sáng
      const dresser = t.makeBox(1.55, 1.32, 0.68, darkWoodMat, true, true);
      dresser.position.set(-1.3, 0.66, -2.76);
      bgGroup.add(dresser);
      const flask = t.makeCyl(0.06, 0.11, 0.28, 12, t.trackMat(new THREE.MeshStandardMaterial({ color: 0x38bdf8, emissive: 0x0284c7, emissiveIntensity: 0.9, roughness: 0.15 })));
      flask.position.set(-1.55, 1.46, -2.7);
      bgGroup.add(flask);
      const coil = t.makeCyl(0.09, 0.09, 0.24, 12, brassMat);
      coil.position.set(-1.05, 1.44, -2.72);
      bgGroup.add(coil);

      // Kệ sách gỗ cao bên phải đầy sách cổ nhiều màu
      const bookTex = getBookshelfTexture('#4A2B15', seed + 3, maxAnisotropy);
      const shelf = t.makeBox(1.42, 2.55, 0.45, t.trackMat(new THREE.MeshStandardMaterial({ color: 0xffffff, map: bookTex ?? null, roughness: 0.78 })), true, true);
      shelf.position.set(1.55, 1.28, -2.92);
      bgGroup.add(shelf);

      // Cửa sổ gỗ bên trái tường hậu
      const winGlassMat = t.trackMat(
        new THREE.MeshStandardMaterial({
          color: isNight ? 0x1e3a8a : isSunset ? 0xfb923c : 0x7dd3fc,
          emissive: isNight ? 0x1e3a8a : isSunset ? 0xea580c : 0x38bdf8,
          emissiveIntensity: isNight ? 1.1 : 0.75,
          roughness: 0.15,
        }),
      );
      const winFrame = t.makeBox(1.28, 1.48, 0.12, darkWoodMat, true, true);
      winFrame.position.set(-1.22, 2.75, -3.12);
      bgGroup.add(winFrame);
      const winPane = t.makeBox(1.1, 1.3, 0.14, winGlassMat, false, false);
      winPane.position.set(-1.22, 2.75, -3.1);
      bgGroup.add(winPane);
      const mullionV = t.makeBox(0.06, 1.3, 0.17, darkWoodMat);
      mullionV.position.set(-1.22, 2.75, -3.09);
      bgGroup.add(mullionV);
      const mullionH = t.makeBox(1.1, 0.06, 0.17, darkWoodMat);
      mullionH.position.set(-1.22, 2.75, -3.09);
      bgGroup.add(mullionH);

      const curtainMat = t.trackMat(new THREE.MeshStandardMaterial({ color: 0x1d4ed8, roughness: 0.86 }));
      const curtainL = t.makeCyl(0.11, 0.13, 1.74, 10, curtainMat, true, true);
      curtainL.position.set(-0.56, 2.66, -3.0);
      bgGroup.add(curtainL);

      // Đồng hồ tròn cổ điển có kim phút & kim giờ xoay tất định
      const clockFaceTex = getClockFaceTexture(maxAnisotropy);
      const clockGroup = new THREE.Group();
      clockGroup.position.set(0.32, 3.25, -3.1);
      const clockRim = t.makeCyl(0.38, 0.38, 0.08, 24, darkWoodMat, true, true);
      clockRim.rotation.x = Math.PI / 2;
      clockGroup.add(clockRim);
      const clockFace = t.makeCyl(
        0.33,
        0.33,
        0.09,
        24,
        t.trackMat(new THREE.MeshStandardMaterial({ color: 0xffffff, map: clockFaceTex ?? null, roughness: 0.55 })),
        false,
        false,
      );
      clockFace.rotation.x = Math.PI / 2;
      clockGroup.add(clockFace);

      const handMat = t.trackMat(new THREE.MeshBasicMaterial({ color: 0x111827 }));
      const minHandPivot = new THREE.Group();
      minHandPivot.position.z = 0.06;
      const minHand = t.makeBox(0.025, 0.24, 0.015, handMat, false, false);
      minHand.position.y = 0.1;
      minHandPivot.add(minHand);
      clockGroup.add(minHandPivot);

      const hrHandPivot = new THREE.Group();
      hrHandPivot.position.z = 0.055;
      const hrHand = t.makeBox(0.036, 0.16, 0.015, handMat, false, false);
      hrHand.position.y = 0.065;
      hrHandPivot.add(hrHand);
      clockGroup.add(hrHandPivot);
      bgGroup.add(clockGroup);

      // Bóng đèn Edison treo trần tỏa sáng vàng ấm điện ảnh
      const cord = t.makeCyl(0.014, 0.014, 1.8, 6, t.trackMat(new THREE.MeshStandardMaterial({ color: 0x18181b })), false, false);
      cord.position.set(0.1, 4.4, -1.6);
      bgGroup.add(cord);
      const bulb = t.makeSphere(
        0.13,
        14,
        12,
        t.trackMat(new THREE.MeshStandardMaterial({ color: 0xfef08a, emissive: 0xffb300, emissiveIntensity: 3.4, roughness: 0.2 })),
        false,
        false,
      );
      bulb.position.set(0.1, 3.45, -1.6);
      bgGroup.add(bulb);

      const bulbLight = new THREE.PointLight(0xffb84d, isNight ? 10.5 : 6.6, 14, 1.5);
      bulbLight.position.set(0.1, 3.25, -1.45);
      if (enableShadows) {
        bulbLight.castShadow = true;
        bulbLight.shadow.mapSize.width = 512;
        bulbLight.shadow.mapSize.height = 512;
        bulbLight.shadow.bias = -0.002;
      }
      bgGroup.add(bulbLight);

      if (includeForegroundDesk) {
        const workbench = buildWorkbench3D(t, maxAnisotropy, seed);
        workbench.position.set(0, 0, 1.45);
        fgGroup.add(workbench);
        const fgKey = new THREE.DirectionalLight(0xffc978, isNight ? 1.5 : 1.7);
        fgKey.position.set(-1.5, 4.2, 3.2);
        fgGroup.add(fgKey);
        fgGroup.add(new THREE.HemisphereLight(0xffe7b3, 0x26150a, 0.45));
      }

      animables.push({
        update: (timeSec) => {
          minHandPivot.rotation.z = -timeSec * 0.42;
          hrHandPivot.rotation.z = -0.7 - timeSec * 0.05;
          const baseInt = isNight ? 10.5 : 6.6;
          bulbLight.intensity = baseInt * (0.94 + 0.06 * Math.sin(timeSec * 4.4));
        },
      });
      break;
    }

    // -----------------------------------------------------------------------
    // 3. PHÒNG KHÁCH CHUNG CƯ HIỆN ĐẠI ẤM ÁP (LIVING-ROOM)
    // -----------------------------------------------------------------------
    case 'living-room': {
      isIndoor = true;
      backgroundHex = isNight ? 0x0d1526 : isSunset ? 0x4d2d1d : 0x5696db;
      fogHex = backgroundHex;
      fogNear = 15;
      fogFar = 34;

      addStandardLightRig(bgGroup, {
        skyHex: isNight ? 0x334155 : isSunset ? 0xfdba74 : 0xdbeafe,
        groundHex: 0x4a2f1a,
        hemiIntensity: isNight ? 0.36 : 0.62,
        keyHex: isNight ? 0xffc875 : isSunset ? 0xff9b54 : 0xfff4df,
        keyIntensity: isNight ? 0.85 : 1.6,
        keyPos: [2.8, 5.5, 4.2],
        enableShadows,
        fillHex: isNight ? 0x60a5fa : 0xfef3c7,
        fillIntensity: 0.32,
      });

      const floorTex = getWoodPlankTexture(isNight ? '#5C402B' : '#B47D4E', '#6B4121', '#38200E', 4, 4, seed, maxAnisotropy);
      const floor = t.makeBox(12, 0.1, 14, t.trackMat(new THREE.MeshStandardMaterial({ color: 0xffffff, map: floorTex ?? null, roughness: 0.5 })), false, true);
      floor.position.set(0, -0.05, -1);
      bgGroup.add(floor);

      const wallMat = t.trackMat(new THREE.MeshStandardMaterial({ color: isNight ? 0x263147 : isSunset ? 0xd9b38c : 0xe8dfd1, roughness: 0.86 }));
      const accentWallMat = t.trackMat(new THREE.MeshStandardMaterial({ color: isNight ? 0x1e2b3c : isSunset ? 0x8c563a : 0x3f6a73, roughness: 0.84 }));
      const trimMat = t.trackMat(new THREE.MeshStandardMaterial({ color: isNight ? 0x3b2a1e : 0x6b4426, roughness: 0.65 }));

      const leftWall = t.makeBox(0.2, 6.6, 13, accentWallMat, false, true);
      leftWall.position.set(-3.4, 3.3, 0.5);
      bgGroup.add(leftWall);
      const rightWall = t.makeBox(0.2, 6.6, 13, wallMat, false, true);
      rightWall.position.set(3.4, 3.3, 0.5);
      bgGroup.add(rightWall);

      // Tường hậu khoét khung cửa ban công rộng nhìn ra bầu trời & cao ốc xa
      const bwL = t.makeBox(3.4, 6.6, 0.22, wallMat, false, true);
      bwL.position.set(-2.7, 3.3, -3.5);
      bgGroup.add(bwL);
      const bwR = t.makeBox(3.4, 6.6, 0.22, wallMat, false, true);
      bwR.position.set(2.7, 3.3, -3.5);
      bgGroup.add(bwR);
      const bwTop = t.makeBox(2.4, 2.5, 0.22, wallMat, false, true);
      bwTop.position.set(0, 5.35, -3.5);
      bgGroup.add(bwTop);
      const bwBot = t.makeBox(2.4, 0.85, 0.22, wallMat, false, true);
      bwBot.position.set(0, 0.425, -3.5);
      bgGroup.add(bwBot);

      // Khung cửa nhôm đen & nan chia kính ban công
      const frameMat = t.trackMat(new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.4, metalness: 0.5 }));
      const frameMid = t.makeBox(0.06, 3.25, 0.14, frameMat);
      frameMid.position.set(0, 2.45, -3.45);
      bgGroup.add(frameMid);
      const frameSill = t.makeBox(2.25, 0.08, 0.28, trimMat);
      frameSill.position.set(0, 0.86, -3.45);
      bgGroup.add(frameSill);

      // Bầu trời gradient + đường chân trời nhìn qua cửa kính ban công
      const skyOutTex = getSkyDomeTexture(timeOfDay, seed + 17, maxAnisotropy);
      const skyCard = t.makeBox(
        8.5,
        6.5,
        0.1,
        t.trackMat(new THREE.MeshBasicMaterial({ color: 0xffffff, map: skyOutTex ?? null, fog: false })),
        false,
        false,
      );
      skyCard.position.set(0, 2.8, -8.5);
      bgGroup.add(skyCard);
      const cityMat = t.trackMat(new THREE.MeshBasicMaterial({ color: isNight ? 0x111c33 : isSunset ? 0x6b3242 : 0x6082a8, fog: false }));
      for (const [bx, bw, bh] of [[-1.6, 0.8, 2.8], [-0.5, 0.9, 3.6], [0.65, 0.85, 3.1], [1.6, 0.9, 2.6]] as const) {
        const bld = t.makeBox(bw, bh, 0.2, cityMat, false, false);
        bld.position.set(bx, bh * 0.5 + 0.3, -6.4);
        bgGroup.add(bld);
      }

      // Phào gỗ chân tường
      const baseB = t.makeBox(10, 0.22, 0.28, trimMat, false, true);
      baseB.position.set(0, 0.11, -3.42);
      bgGroup.add(baseB);

      // Rèm cửa 2 bên
      const curtMat = t.trackMat(new THREE.MeshStandardMaterial({ color: isNight ? 0x3b485e : 0xcfbba1, roughness: 0.88 }));
      for (const cx of [-1.02, 1.02]) {
        const curt = t.makeCyl(0.14, 0.16, 3.35, 10, curtMat, true, true);
        curt.position.set(cx, 2.45, -3.28);
        bgGroup.add(curt);
      }

      // Kệ sách gỗ góc trái + tranh phong cảnh khung gỗ
      const bookTex = getBookshelfTexture('#5A381E', seed + 9, maxAnisotropy);
      const bookshelf = t.makeBox(1.15, 2.35, 0.42, t.trackMat(new THREE.MeshStandardMaterial({ color: 0xffffff, map: bookTex ?? null, roughness: 0.78 })), true, true);
      bookshelf.position.set(-2.35, 1.18, -3.12);
      bgGroup.add(bookshelf);

      // Bộ sofa xanh navy sang trọng + 2 gối tựa cam/vàng nổi bật
      const sofaMat = t.trackMat(new THREE.MeshStandardMaterial({ color: isNight ? 0x1e2c44 : 0x2c4a6b, roughness: 0.9 }));
      const sofaBase = t.makeBox(2.4, 0.44, 0.92, sofaMat, true, true);
      sofaBase.position.set(0, 0.25, -2.55);
      bgGroup.add(sofaBase);
      const sofaBack = t.makeBox(2.4, 0.6, 0.24, sofaMat, true, true);
      sofaBack.position.set(0, 0.72, -2.92);
      bgGroup.add(sofaBack);
      for (const sx of [-1.1, 1.1]) {
        const arm = t.makeBox(0.24, 0.64, 0.94, sofaMat, true, true);
        arm.position.set(sx, 0.44, -2.55);
        bgGroup.add(arm);
      }
      const pillow1 = t.makeBox(0.38, 0.36, 0.14, t.trackMat(new THREE.MeshStandardMaterial({ color: 0xea580c, roughness: 0.85 })));
      pillow1.position.set(-0.72, 0.66, -2.7);
      pillow1.rotation.z = 0.16;
      bgGroup.add(pillow1);
      const pillow2 = t.makeBox(0.38, 0.36, 0.14, t.trackMat(new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.85 })));
      pillow2.position.set(0.72, 0.66, -2.7);
      pillow2.rotation.z = -0.16;
      bgGroup.add(pillow2);

      // Bàn trà gỗ sồi thấp + bộ ấm trà trên thảm hình học
      const rugTex = getGeometricRugTexture('#1E3A8A', '#0F766E', '#FACC15', maxAnisotropy);
      const rug = t.makeBox(2.7, 0.022, 1.95, t.trackMat(new THREE.MeshStandardMaterial({ color: 0xffffff, map: rugTex ?? null, roughness: 0.92, polygonOffset: true, polygonOffsetFactor: -1 })), false, true);
      rug.position.set(0, 0.011, -0.75);
      bgGroup.add(rug);

      const coffeeTable = t.makeBox(1.28, 0.07, 0.68, trimMat, true, true);
      coffeeTable.position.set(0, 0.42, -1.28);
      bgGroup.add(coffeeTable);
      for (const lx of [-0.54, 0.54]) {
        for (const lz of [-0.26, 0.26]) {
          const tLeg = t.makeCyl(0.028, 0.022, 0.4, 8, trimMat);
          tLeg.position.set(lx, 0.2, -1.28 + lz);
          bgGroup.add(tLeg);
        }
      }
      const teapot = t.makeSphere(0.1, 12, 10, t.trackMat(new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.24 })));
      teapot.position.set(-0.18, 0.52, -1.28);
      bgGroup.add(teapot);

      // Đèn cây đứng tỏa ánh sáng ấm góc phải + chậu cây xanh
      const pole = t.makeCyl(0.025, 0.032, 1.92, 8, t.trackMat(new THREE.MeshStandardMaterial({ color: 0xd97706, metalness: 0.78, roughness: 0.28 })));
      pole.position.set(1.68, 0.96, -2.65);
      bgGroup.add(pole);
      const shade = t.makeCyl(0.16, 0.28, 0.36, 14, t.trackMat(new THREE.MeshStandardMaterial({ color: 0xfef08a, emissive: 0xf59e0b, emissiveIntensity: isNight ? 2.4 : 0.75, roughness: 0.45 })));
      shade.position.set(1.68, 1.98, -2.65);
      bgGroup.add(shade);
      const lampLt = new THREE.PointLight(0xffbe5c, isNight ? 7.2 : 2.6, 11, 1.6);
      lampLt.position.set(1.68, 1.82, -2.42);
      bgGroup.add(lampLt);

      const plant = buildPottedPlant3D(t, 1.15, isNight);
      plant.position.set(2.35, 0, -2.75);
      bgGroup.add(plant);
      break;
    }

    // -----------------------------------------------------------------------
    // 4. PHÒNG NGỦ / PHÒNG TRỌ SINH VIÊN (BEDROOM / PHONG-TRO)
    // -----------------------------------------------------------------------
    case 'bedroom':
    case 'phong-tro': {
      const isStudent = backgroundId === 'phong-tro';
      isIndoor = true;
      backgroundHex = isNight ? 0x160a16 : isStudent ? 0x9ec5e8 : 0x3b1523;
      fogHex = backgroundHex;
      fogNear = 15;
      fogFar = 32;

      addStandardLightRig(bgGroup, {
        skyHex: isNight ? 0x4c1d95 : 0xffedd5,
        groundHex: 0x3b1d14,
        hemiIntensity: isNight ? 0.36 : 0.62,
        keyHex: isNight ? 0xffb347 : 0xfff0d4,
        keyIntensity: isNight ? 0.92 : 1.5,
        keyPos: [2.4, 5.2, 3.8],
        enableShadows,
      });

      const floorTex = isStudent
        ? getTileGridTexture(isNight ? '#3B4252' : '#CBD5E1', '#64748B', 4, 4, 4, maxAnisotropy)
        : getWoodPlankTexture(isNight ? '#5C371E' : '#85532E', '#3A1E0C', '#241106', 4, 4, seed, maxAnisotropy);
      const floor = t.makeBox(
        12,
        0.1,
        14,
        t.trackMat(new THREE.MeshStandardMaterial({ color: 0xffffff, map: floorTex ?? null, roughness: isStudent ? 0.34 : 0.58 })),
        false,
        true,
      );
      floor.position.set(0, -0.05, -1);
      bgGroup.add(floor);

      const wallTex = isStudent ? null : getDottedWallpaperTexture(isNight ? '#3D0F1D' : '#6F182D', '#FACC15', 5, 3, maxAnisotropy);
      const wallMat = t.trackMat(
        new THREE.MeshStandardMaterial({
          color: wallTex ? 0xffffff : isNight ? 0x223047 : 0xd0e4f5,
          map: wallTex ?? null,
          roughness: 0.86,
        }),
      );
      const woodMat = t.trackMat(new THREE.MeshStandardMaterial({ color: 0x5c341d, roughness: 0.64 }));

      const backWall = t.makeBox(11, 6.6, 0.2, wallMat, false, true);
      backWall.position.set(0, 3.3, -3.35);
      bgGroup.add(backWall);
      const leftW = t.makeBox(0.2, 6.6, 13, wallMat, false, true);
      leftW.position.set(-3.2, 3.3, 0.5);
      bgGroup.add(leftW);
      const rightW = t.makeBox(0.2, 6.6, 13, wallMat, false, true);
      rightW.position.set(3.2, 3.3, 0.5);
      bgGroup.add(rightW);

      const baseB = t.makeBox(11, 0.24, 0.26, woodMat, false, true);
      baseB.position.set(0, 0.12, -3.28);
      bgGroup.add(baseB);

      // Giường 3D kèm chăn chần bông caro đan chéo + gối
      const quiltTex = getQuiltedBlanketTexture(isStudent ? '#1D4ED8' : '#991B1B', isStudent ? '#93C5FD' : '#F59E0B', maxAnisotropy);
      const bedGroup = new THREE.Group();
      bedGroup.position.set(0, 0, -2.05);
      const bedFrame = t.makeBox(2.45, 0.42, 2.05, woodMat, true, true);
      bedFrame.position.y = 0.21;
      bedGroup.add(bedFrame);
      const headboard = t.makeBox(2.52, 1.22, 0.14, woodMat, true, true);
      headboard.position.set(0, 0.64, -0.98);
      bedGroup.add(headboard);
      const mattress = t.makeBox(2.34, 0.28, 1.92, t.trackMat(new THREE.MeshStandardMaterial({ color: 0xffffff, map: quiltTex ?? null, roughness: 0.9 })), true, true);
      mattress.position.set(0, 0.56, 0.02);
      bedGroup.add(mattress);
      const pillowMat = t.trackMat(new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.88 }));
      for (const px of [-0.52, 0.52]) {
        const pil = t.makeBox(0.76, 0.22, 0.44, pillowMat, true, true);
        pil.position.set(px, 0.78, -0.66);
        bedGroup.add(pil);
      }
      bgGroup.add(bedGroup);

      // Tủ đầu giường + đèn ngủ tỏa sáng vàng ấm
      const nightStand = t.makeBox(0.64, 0.5, 0.56, woodMat, true, true);
      nightStand.position.set(1.68, 0.25, -2.6);
      bgGroup.add(nightStand);
      const lampBase = t.makeCyl(0.11, 0.14, 0.34, 10, woodMat);
      lampBase.position.set(1.68, 0.65, -2.6);
      bgGroup.add(lampBase);
      const lampShade = t.makeCyl(0.14, 0.24, 0.28, 12, t.trackMat(new THREE.MeshStandardMaterial({ color: 0xfef08a, emissive: 0xf59e0b, emissiveIntensity: 2.3 })));
      lampShade.position.set(1.68, 0.95, -2.6);
      bgGroup.add(lampShade);
      const warmLt = new THREE.PointLight(0xffb84d, isNight ? 8.0 : 3.8, 11, 1.6);
      warmLt.position.set(1.68, 1.08, -2.25);
      bgGroup.add(warmLt);

      // Cửa sổ phòng ngủ bên trái tường hậu
      const winGlass = t.makeBox(
        1.15,
        1.25,
        0.1,
        t.trackMat(
          new THREE.MeshStandardMaterial({
            color: isNight ? 0x0f2557 : isSunset ? 0xfb923c : 0x7dd3fc,
            emissive: isNight ? 0x1e3a8a : isSunset ? 0xea580c : 0x38bdf8,
            emissiveIntensity: isNight ? 1.0 : 0.65,
          }),
        ),
      );
      winGlass.position.set(-1.65, 2.55, -3.22);
      bgGroup.add(winGlass);
      const winFrame = t.makeBox(1.28, 1.38, 0.08, woodMat);
      winFrame.position.set(-1.65, 2.55, -3.24);
      bgGroup.add(winFrame);

      // Tranh treo đầu giường
      const paintTex = getLandscapePaintingTexture(seed + 41, maxAnisotropy);
      const artFrame = t.makeBox(1.38, 0.88, 0.08, woodMat);
      artFrame.position.set(0.2, 2.48, -3.22);
      bgGroup.add(artFrame);
      const artCanvas = t.makeBox(1.24, 0.74, 0.1, t.trackMat(new THREE.MeshStandardMaterial({ color: 0xffffff, map: paintTex ?? null, roughness: 0.55 })));
      artCanvas.position.set(0.2, 2.48, -3.21);
      bgGroup.add(artCanvas);

      // Thảm hình học trước giường
      const rugTex = getGeometricRugTexture('#1E3A8A', '#B91C1C', '#FACC15', maxAnisotropy);
      const rug = t.makeBox(2.45, 0.02, 1.55, t.trackMat(new THREE.MeshStandardMaterial({ color: 0xffffff, map: rugTex ?? null, roughness: 0.92, polygonOffset: true, polygonOffsetFactor: -1 })), false, true);
      rug.position.set(0, 0.01, 0.45);
      bgGroup.add(rug);

      if (isStudent) {
        const metalMat = t.trackMat(new THREE.MeshStandardMaterial({ color: 0x334155, metalness: 0.75, roughness: 0.34 }));
        const loft = t.makeBox(2.9, 0.14, 2.2, woodMat, true, true);
        loft.position.set(-1.35, 2.52, -2.2);
        bgGroup.add(loft);
        for (const lx of [-0.08, 0.28]) {
          const rail = t.makeCyl(0.026, 0.026, 2.6, 8, metalMat);
          rail.position.set(lx, 1.3, -1.14);
          bgGroup.add(rail);
        }
        for (let step = 0; step < 6; step += 1) {
          const rung = t.makeCyl(0.018, 0.018, 0.38, 6, metalMat);
          rung.rotation.z = Math.PI / 2;
          rung.position.set(0.1, 0.35 + step * 0.4, -1.14);
          bgGroup.add(rung);
        }
      }
      break;
    }

    // -----------------------------------------------------------------------
    // 5. QUÁN CÀ PHÊ / NGÂN HÀNG / VĂN PHÒNG (CAFE / BANK / OFFICE)
    // -----------------------------------------------------------------------
    case 'office':
    case 'bank':
    case 'cafe': {
      isIndoor = true;
      const isCafe = backgroundId === 'cafe';
      const isBank = backgroundId === 'bank';
      backgroundHex = isNight ? 0x0b1222 : isCafe ? 0x2c170e : isBank ? 0xcbe8db : 0xb8c8db;
      fogHex = backgroundHex;
      fogNear = 16;
      fogFar = 34;

      addStandardLightRig(bgGroup, {
        skyHex: isCafe ? 0xfed7aa : isNight ? 0x38bdf8 : 0xe2e8f0,
        groundHex: isCafe ? 0x2c170e : 0x334155,
        hemiIntensity: isNight ? 0.38 : 0.62,
        keyHex: isCafe ? 0xffc670 : 0xfff8eb,
        keyIntensity: isNight ? 0.92 : 1.55,
        keyPos: [3, 6, 4],
        enableShadows,
        fillHex: isCafe ? 0xf59e0b : 0x93c5fd,
        fillIntensity: 0.32,
      });

      const floorTex = isCafe
        ? getWoodPlankTexture(isNight ? '#4A2B18' : '#7B4C2F', '#2C180B', '#180D06', 4, 4, seed, maxAnisotropy)
        : getTileGridTexture(isNight ? '#283447' : isBank ? '#DDE7E2' : '#C5D1DE', '#64748B', 4, 5, 5, maxAnisotropy);
      const floor = t.makeBox(
        13,
        0.1,
        15,
        t.trackMat(new THREE.MeshStandardMaterial({ color: 0xffffff, map: floorTex ?? null, roughness: isBank ? 0.22 : 0.48, metalness: isBank ? 0.12 : 0.04 })),
        false,
        true,
      );
      floor.position.set(0, -0.05, -1);
      bgGroup.add(floor);

      const wallTex = isCafe ? getBrickWallTexture(isNight ? '#5C2C1A' : '#9C4021', '#2B1309', 4, 3, seed, maxAnisotropy) : null;
      const wallMat = t.trackMat(
        new THREE.MeshStandardMaterial({
          color: wallTex ? 0xffffff : isNight ? 0x1e293b : isBank ? 0xe6f4ee : 0xdbe3ed,
          map: wallTex ?? null,
          roughness: 0.8,
        }),
      );
      const backW = t.makeBox(13, 6.8, 0.22, wallMat, false, true);
      backW.position.set(0, 3.4, -3.65);
      bgGroup.add(backW);
      const leftW = t.makeBox(0.22, 6.8, 13, wallMat, false, true);
      leftW.position.set(-3.6, 3.4, 0.5);
      bgGroup.add(leftW);
      const rightW = t.makeBox(0.22, 6.8, 13, wallMat, false, true);
      rightW.position.set(3.6, 3.4, 0.5);
      bgGroup.add(rightW);

      if (isCafe) {
        // Ốp lam gỗ chân tường ấm cúng + quầy pha chế + máy pha espresso inox + tủ kính bánh + bảng phấn thực đơn
        const darkWood = t.trackMat(new THREE.MeshStandardMaterial({ color: 0x3b1d0b, roughness: 0.62 }));
        const warmOak = t.trackMat(new THREE.MeshStandardMaterial({ color: 0xa15c27, roughness: 0.36 }));
        const chromeMat = t.trackMat(new THREE.MeshStandardMaterial({ color: 0xe2e8f0, metalness: 0.88, roughness: 0.18 }));

        const wainscot = t.makeBox(13, 1.0, 0.28, darkWood, false, true);
        wainscot.position.set(0, 0.5, -3.58);
        bgGroup.add(wainscot);

        const counter = t.makeBox(3.15, 1.06, 0.86, darkWood, true, true);
        counter.position.set(0.25, 0.53, -2.55);
        bgGroup.add(counter);
        const topSlab = t.makeBox(3.26, 0.09, 0.96, warmOak, true, true);
        topSlab.position.set(0.25, 1.1, -2.55);
        bgGroup.add(topSlab);

        // Máy pha cà phê Espresso chrome sáng bóng trên quầy
        const espresso = t.makeBox(0.62, 0.44, 0.42, chromeMat, true, true);
        espresso.position.set(-0.55, 1.36, -2.55);
        bgGroup.add(espresso);
        const hopper = t.makeCyl(0.08, 0.05, 0.22, 10, t.trackMat(new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.25 })));
        hopper.position.set(-0.1, 1.25, -2.55);
        bgGroup.add(hopper);

        // Tủ kính trưng bày bánh ngọt góc phải quầy
        const caseGlass = t.makeBox(
          0.95,
          0.48,
          0.46,
          t.trackMat(new THREE.MeshStandardMaterial({ color: 0xfef9c3, transparent: true, opacity: 0.42, roughness: 0.12 })),
        );
        caseGlass.position.set(1.05, 1.38, -2.55);
        bgGroup.add(caseGlass);
        for (const cx of [0.82, 1.05, 1.28]) {
          const pastry = t.makeSphere(0.09, 10, 8, t.trackMat(new THREE.MeshStandardMaterial({ color: 0xd97706, roughness: 0.65 })));
          pastry.scale.set(1.2, 0.65, 1);
          pastry.position.set(cx, 1.22, -2.55);
          bgGroup.add(pastry);
        }

        // Bảng phấn MENU CÀ PHÊ PHIN treo nổi trên tường gạch sau quầy
        const menuTex = getChalkboardMenuTexture(maxAnisotropy);
        const menuBoard = t.makeBox(
          2.25,
          1.35,
          0.08,
          t.trackMat(new THREE.MeshStandardMaterial({ color: 0xffffff, map: menuTex ?? null, roughness: 0.72 })),
          true,
          true,
        );
        menuBoard.position.set(0.25, 2.75, -3.5);
        bgGroup.add(menuBoard);

        // Kệ sách gỗ góc trái + chậu cây xanh + bàn ghế bistro 2 bên
        const bookTex = getBookshelfTexture('#4A2812', seed + 12, maxAnisotropy);
        const shelf = t.makeBox(1.15, 2.35, 0.4, t.trackMat(new THREE.MeshStandardMaterial({ color: 0xffffff, map: bookTex ?? null, roughness: 0.76 })), true, true);
        shelf.position.set(-2.35, 1.18, -3.28);
        bgGroup.add(shelf);

        const plant = buildPottedPlant3D(t, 1.2, isNight);
        plant.position.set(2.45, 0, -2.85);
        bgGroup.add(plant);

        const bistroL = buildCafeBistroSet3D(t, isNight);
        bistroL.position.set(-1.65, 0, -0.95);
        bistroL.rotation.y = 0.25;
        bgGroup.add(bistroL);

        // 3 đèn thả Edison vàng ấm lung linh
        const pendants: THREE.Group[] = [];
        for (const lx of [-1.25, 0, 1.25]) {
          const pg = new THREE.Group();
          pg.position.set(lx, 4.5, -1.85);
          const cord = t.makeCyl(0.012, 0.012, 1.55, 6, t.trackMat(new THREE.MeshBasicMaterial({ color: 0x0f172a })), false, false);
          cord.position.y = -0.77;
          pg.add(cord);
          const cone = t.makeCyl(0.08, 0.24, 0.24, 14, t.trackMat(new THREE.MeshStandardMaterial({ color: 0x1e293b, metalness: 0.7, roughness: 0.3 })));
          cone.position.y = -1.6;
          pg.add(cone);
          const bulb = t.makeSphere(0.095, 10, 8, t.trackMat(new THREE.MeshStandardMaterial({ color: 0xfef08a, emissive: 0xf59e0b, emissiveIntensity: 3.0 })));
          bulb.position.y = -1.73;
          pg.add(bulb);
          bgGroup.add(pg);
          pendants.push(pg);
        }
        const cafeLight = new THREE.PointLight(0xffb84d, isNight ? 9.5 : 5.4, 13, 1.5);
        cafeLight.position.set(0, 2.75, -1.5);
        bgGroup.add(cafeLight);

        animables.push({
          update: (timeSec) => {
            pendants.forEach((p, idx) => {
              p.rotation.z = Math.sin(timeSec * 1.4 + idx * 1.1) * 0.035;
            });
          },
        });
      } else if (isBank) {
        const marbleMat = t.trackMat(new THREE.MeshStandardMaterial({ color: isNight ? 0x334155 : 0xf1f5f9, roughness: 0.22, metalness: 0.1 }));
        const emeraldMat = t.trackMat(new THREE.MeshStandardMaterial({ color: 0x047857, roughness: 0.4 }));
        const brassMat = t.trackMat(new THREE.MeshStandardMaterial({ color: 0xf59e0b, metalness: 0.86, roughness: 0.22 }));
        for (const cx of [-2.45, 2.45]) {
          const col = t.makeCyl(0.32, 0.36, 5.8, 16, marbleMat, true, true);
          col.position.set(cx, 2.9, -2.85);
          bgGroup.add(col);
          const cap = t.makeBox(0.84, 0.24, 0.84, brassMat);
          cap.position.set(cx, 0.12, -2.85);
          bgGroup.add(cap);
        }
        const counter = t.makeBox(3.9, 1.12, 0.78, emeraldMat, true, true);
        counter.position.set(0, 0.56, -2.55);
        bgGroup.add(counter);
        const rail = t.makeBox(4.0, 0.09, 0.84, brassMat);
        rail.position.set(0, 1.16, -2.55);
        bgGroup.add(rail);
        // Vách kính giao dịch trong suốt
        const shield = t.makeBox(3.5, 0.9, 0.05, t.trackMat(new THREE.MeshStandardMaterial({ color: 0xbae6fd, transparent: true, opacity: 0.35, roughness: 0.1 })));
        shield.position.set(0, 1.66, -2.32);
        bgGroup.add(shield);

        const signTex = getShopSignboardTexture('NGÂN HÀNG VIỆT', 'QUẦY GIAO DỊCH · TÀI CHÍNH', '#065F46', '#FEF08A', '#F59E0B', maxAnisotropy);
        const header = t.makeBox(3.4, 0.92, 0.14, t.trackMat(new THREE.MeshStandardMaterial({ color: 0xffffff, map: signTex ?? null, roughness: 0.35 })));
        header.position.set(0, 3.25, -3.46);
        bgGroup.add(header);

        for (const px of [-2.5, 2.5]) {
          const pl = buildPottedPlant3D(t, 1.2, isNight);
          pl.position.set(px, 0, -1.9);
          bgGroup.add(pl);
        }
      } else {
        // Văn phòng hiện đại: cửa kính toàn cảnh thấy bầu trời & cao ốc + bàn gỗ + màn hình kép phát sáng + cây xanh + đồng hồ
        const skyOutTex = getSkyDomeTexture(timeOfDay, seed + 29, maxAnisotropy);
        const winWall = t.makeBox(
          5.6,
          2.9,
          0.08,
          t.trackMat(new THREE.MeshBasicMaterial({ color: 0xffffff, map: skyOutTex ?? null, fog: false })),
          false,
          false,
        );
        winWall.position.set(0, 2.8, -3.52);
        bgGroup.add(winWall);

        // Khung nhôm chia ô cửa kính
        const aluMat = t.trackMat(new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.38, metalness: 0.65 }));
        for (const mx of [-2.8, -1.4, 0, 1.4, 2.8]) {
          const bar = t.makeBox(0.08, 2.95, 0.14, aluMat);
          bar.position.set(mx, 2.8, -3.48);
          bgGroup.add(bar);
        }
        const sill = t.makeBox(5.75, 0.12, 0.2, aluMat);
        sill.position.set(0, 1.35, -3.46);
        bgGroup.add(sill);

        const deskWood = t.trackMat(new THREE.MeshStandardMaterial({ color: isNight ? 0x6b4e34 : 0xd4a373, roughness: 0.45 }));
        const desk = t.makeBox(2.7, 0.08, 0.95, deskWood, true, true);
        desk.position.set(-0.15, 0.82, -2.35);
        bgGroup.add(desk);
        for (const lx of [-1.35, 1.05]) {
          const leg = t.makeBox(0.07, 0.8, 0.82, aluMat, true, true);
          leg.position.set(lx, 0.4, -2.35);
          bgGroup.add(leg);
        }
        for (const mx of [-0.75, 0.22]) {
          const scr = t.makeBox(0.72, 0.45, 0.05, t.trackMat(new THREE.MeshStandardMaterial({ color: 0x0f172a, emissive: 0x2563eb, emissiveIntensity: 0.95, roughness: 0.2 })));
          scr.position.set(mx, 1.2, -2.45);
          bgGroup.add(scr);
          const stand = t.makeBox(0.08, 0.18, 0.08, aluMat);
          stand.position.set(mx, 0.94, -2.48);
          bgGroup.add(stand);
        }
        const plant = buildPottedPlant3D(t, 1.25, isNight);
        plant.position.set(2.15, 0, -2.5);
        bgGroup.add(plant);
      }
      break;
    }

    // -----------------------------------------------------------------------
    // 6. ĐÔ THỊ / PHỐ CỔ / CHỢ / TRÀ ĐÁ / CỔNG TRƯỜNG / CHUNG CƯ (ĐẠI TU 3D!)
    // -----------------------------------------------------------------------
    case 'street':
    case 'apartment':
    case 'pho-co':
    case 'market':
    case 'cho-que':
    case 'tra-da-via-he':
    case 'cong-truong': {
      isIndoor = false;
      const isOldTown = backgroundId === 'pho-co';
      const isApt = backgroundId === 'apartment';
      const isSchool = backgroundId === 'cong-truong';
      const isMarket = backgroundId === 'market' || backgroundId === 'cho-que';

      backgroundHex = isNight ? 0x060d21 : isSunset ? 0xc2542e : 0x3b8eea;
      fogHex = isNight ? 0x0d1b38 : isSunset ? 0xe5864c : 0x99ccfa;
      // Đẩy sương mù ra xa hẳn để toàn bộ tiền cảnh & trung cảnh sắc nét rực rỡ, KHÔNG bị mờ đục sữa!
      fogNear = 28;
      fogFar = 78;

      addSkyDome(t, bgGroup, timeOfDay, seed, maxAnisotropy);
      addSkyCelestials(t, bgGroup, timeOfDay);
      addDistantCitySkyline(t, bgGroup, timeOfDay, seed, -40);

      addStandardLightRig(bgGroup, {
        skyHex: isNight ? 0x254488 : isSunset ? 0xfdba74 : 0xbae6fd,
        groundHex: isNight ? 0x0f172a : 0x3b342e,
        hemiIntensity: isNight ? 0.36 : 0.62,
        keyHex: isNight ? 0x93c5fd : isSunset ? 0xff9e4a : 0xfff5dc,
        keyIntensity: isNight ? 0.58 : 1.75,
        keyPos: [-7.5, 13, 8.5],
        enableShadows,
        fillHex: isNight ? 0x60a5fa : 0xdbeafe,
        fillIntensity: isNight ? 0.22 : 0.35,
      });

      // Mặt đường nhựa / lát đá phố cổ giàu tương phản + hạt nhựa rõ nét
      const roadTex = getAsphaltRoadTexture(isNight, isOldTown, maxAnisotropy);
      const roadMat = t.trackMat(new THREE.MeshStandardMaterial({ color: 0xffffff, map: roadTex ?? null, roughness: 0.84 }));
      const road = t.makeBox(4.8, 0.2, 72, roadMat, false, true);
      road.position.set(0, -0.1, -24);
      bgGroup.add(road);

      // Nền đất rộng hai bên ngoài phố để không bao giờ lộ khoảng hở
      const outerGround = t.makeBox(
        140,
        0.2,
        140,
        t.trackMat(new THREE.MeshStandardMaterial({ color: isNight ? 0x161f2e : 0x475569, roughness: 0.92 })),
        false,
        true,
      );
      outerGround.position.set(0, -0.14, -24);
      bgGroup.add(outerGround);

      // Vỉa hè lát gạch terrazzo + bó vỉa đá nổi cao rõ khối 3D
      const swTex = getSidewalkPaverTexture(isNight, isOldTown || isMarket, maxAnisotropy);
      const swMat = t.trackMat(new THREE.MeshStandardMaterial({ color: 0xffffff, map: swTex ?? null, roughness: 0.78 }));
      const curbMat = t.trackMat(new THREE.MeshStandardMaterial({ color: isNight ? 0x475569 : 0xe2e8f0, roughness: 0.75 }));
      const curbDarkMat = t.trackMat(new THREE.MeshStandardMaterial({ color: isNight ? 0x1e293b : 0x334155, roughness: 0.8 }));

      for (const side of [-1, 1] as const) {
        const sw = t.makeBox(3.8, 0.16, 68, swMat, false, true);
        sw.position.set(side * 4.1, 0.06, -24);
        bgGroup.add(sw);

        // Bó vỉa sơn đen-trắng đặc trưng đô thị Việt Nam
        for (let ci = 0; ci < 18; ci += 1) {
          const curb = t.makeBox(0.18, 0.18, 1.9, ci % 2 === 0 ? curbMat : curbDarkMat, false, true);
          curb.position.set(side * 2.22, 0.08, 3.0 - ci * 2.0);
          bgGroup.add(curb);
        }
      }

      // Vạch kẻ đường vàng & vạch sang đường ngựa vằn (Zebra Crosswalk)
      if (!isMarket && !isSchool && !isOldTown) {
        const yellowMat = t.trackMat(new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.55 }));
        const whiteMat = t.trackMat(new THREE.MeshStandardMaterial({ color: isNight ? 0xcbd5e1 : 0xf8fafc, roughness: 0.55 }));

        // Vạch ngựa vằn gần tiền cảnh tạo cảm giác góc phố sống động
        for (let xi = -3; xi <= 3; xi += 1) {
          const zebra = t.makeBox(0.32, 0.018, 1.65, whiteMat, false, false);
          zebra.position.set(xi * 0.56, 0.012, -2.1);
          bgGroup.add(zebra);
        }

        for (let lz = -4.5; lz > -34; lz -= 2.8) {
          const dash = t.makeBox(0.14, 0.018, 1.45, yellowMat, false, false);
          dash.position.set(0, 0.012, lz);
          bgGroup.add(dash);
        }
      }

      // Hai dãy nhà phố / phố cổ / chung cư 3D giàu chi tiết kiến trúc (mặt tiền texture, ban công, lan can, mái ngói, mái hiên kẻ sọc, biển hiệu Việt Nam!)
      const wallHexPalette = isOldTown
        ? ['#EAB308', '#D97706', '#FACC15', '#CA8A04']
        : isApt
          ? ['#D6DEE8', '#E2E8F0', '#C7D7E8', '#E6DFD3']
          : ['#E9C46A', '#E78F6B', '#8AB8A8', '#D4A574', '#8DA9C4', '#D98C8C'];
      const awningPairs: ReadonlyArray<[string, string]> = [
        ['#DC2626', '#FEF2F2'],
        ['#0284C7', '#F0F9FF'],
        ['#15803D', '#F0FDF4'],
        ['#EA580C', '#FFF7ED'],
      ];
      const roofTex = getRoofTileTexture(isOldTown ? '#8C2D19' : '#B91C1C', '#450A0A', maxAnisotropy);
      const roofMat = t.trackMat(new THREE.MeshStandardMaterial({ color: 0xffffff, map: roofTex ?? null, roughness: 0.78 }));
      const balconyMat = t.trackMat(new THREE.MeshStandardMaterial({ color: isNight ? 0x334155 : 0xf1f5f9, roughness: 0.72 }));
      const ironRailMat = t.trackMat(new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.42, metalness: 0.65 }));

      for (let row = 0; row < 7; row += 1) {
        const bz = -2.6 - row * 4.55;
        for (const side of [-1, 1] as const) {
          const bw = isApt ? 3.5 : 3.0;
          const bd = 4.15;
          const bh = isApt ? rng.range(7.8, 11.4) : isOldTown ? rng.range(4.1, 5.2) : rng.range(4.9, 7.2);
          const wallHex = wallHexPalette[(row * 2 + (side > 0 ? 1 : 0)) % wallHexPalette.length]!;
          const trimHex = isOldTown ? '#78350F' : isNight ? '#334155' : '#F8FAFC';

          const facadeTex = getShophouseFacadeTexture(wallHex, trimHex, isNight, isSunset, isOldTown, seed + row * 13 + (side > 0 ? 7 : 0), maxAnisotropy);
          const sideWallCol = new THREE.Color(wallHex);
          if (isNight) sideWallCol.multiplyScalar(0.38);
          else if (isSunset) sideWallCol.lerp(new THREE.Color(0xc2410c), 0.25);

          const plainMat = t.trackMat(new THREE.MeshStandardMaterial({ color: sideWallCol, roughness: 0.86 }));
          const facadeMat = t.trackMat(
            new THREE.MeshStandardMaterial({
              color: isNight ? 0x8ea3c4 : isSunset ? 0xffd7b5 : 0xffffff,
              map: facadeTex ?? null,
              roughness: 0.8,
            }),
          );

          // BoxGeometry face order: [+x, -x, +y, -y, +z, -z]
          // Nhà bên trái (side = -1) có mặt tiền hướng vào lòng đường ở +x (index 0); nhà bên phải (side = +1) ở -x (index 1)
          const mats = [
            side < 0 ? facadeMat : plainMat,
            side > 0 ? facadeMat : plainMat,
            plainMat,
            plainMat,
            facadeMat,
            plainMat,
          ];

          const bGroup = new THREE.Group();
          const bx = side * (isApt ? 4.65 : 4.25);
          bGroup.position.set(bx, 0, bz);

          const body = t.makeBox(bw, bh, bd, mats, true, true);
          body.position.y = bh * 0.5;
          bGroup.add(body);

          // Diềm mái / mái ngói dốc rõ nét
          const cornice = t.makeBox(bw + 0.24, 0.2, bd + 0.24, balconyMat, true, true);
          cornice.position.y = bh + 0.06;
          bGroup.add(cornice);

          if (!isApt) {
            const roofGeo = t.trackGeo(new THREE.ConeGeometry(bw * 0.92, 1.35, 4));
            const roof = new THREE.Mesh(roofGeo, roofMat);
            roof.position.y = bh + 0.78;
            roof.rotation.y = Math.PI / 4;
            roof.scale.set(1.05, 1, 1.28);
            bGroup.add(roof);
          }

          // Ban công nổi & lan can sắt hướng ra lòng đường ở tầng 2
          const faceX = -side * (bw * 0.5);
          const balSlab = t.makeBox(0.56, 0.12, bd * 0.72, balconyMat, true, true);
          balSlab.position.set(faceX - side * 0.24, bh * 0.42, 0);
          bGroup.add(balSlab);
          const railTop = t.makeBox(0.05, 0.05, bd * 0.72, ironRailMat);
          railTop.position.set(faceX - side * 0.48, bh * 0.42 + 0.44, 0);
          bGroup.add(railTop);
          for (let ri = -2; ri <= 2; ri += 1) {
            const post = t.makeBox(0.04, 0.44, 0.04, ironRailMat);
            post.position.set(faceX - side * 0.48, bh * 0.42 + 0.22, ri * 0.62);
            bGroup.add(post);
          }

          // Mái hiên kẻ sọc nổi bật + Biển hiệu cửa hàng Việt Nam trên mặt tiền tầng trệt
          if (!isApt && row < 5) {
            const [cA, cB] = awningPairs[(row + (side > 0 ? 2 : 0)) % awningPairs.length]!;
            const awnTex = getStripedAwningTexture(cA, cB, maxAnisotropy);
            const awn = t.makeBox(
              1.05,
              0.08,
              bd * 0.88,
              t.trackMat(new THREE.MeshStandardMaterial({ color: isNight ? 0x94a3b8 : 0xffffff, map: awnTex ?? null, roughness: 0.72 })),
              true,
              true,
            );
            awn.position.set(faceX - side * 0.46, 2.08, 0);
            awn.rotation.z = side * 0.26;
            bGroup.add(awn);

            // Biển hiệu chữ Việt đặt nổi trên mái hiên
            const signSpec = URBAN_SIGNBOARDS[(row * 2 + (side > 0 ? 1 : 0)) % URBAN_SIGNBOARDS.length]!;
            const signTex = getShopSignboardTexture(signSpec.title, signSpec.sub, signSpec.bg, signSpec.fg, signSpec.border, maxAnisotropy);
            const signMat = t.trackMat(
              new THREE.MeshStandardMaterial({
                color: 0xffffff,
                map: signTex ?? null,
                emissive: isNight ? 0x443322 : 0x000000,
                emissiveIntensity: isNight ? 0.65 : 0,
                roughness: 0.35,
              }),
            );
            const signBox = t.makeBox(0.14, 0.66, 2.55, signMat, true, false);
            signBox.position.set(faceX - side * 0.08, 2.66, 0);
            bGroup.add(signBox);
          }

          bgGroup.add(bGroup);
        }
      }

      // Cột đèn đường + dây điện võng 3D / đèn lồng Hội An
      const polePairs: Array<[THREE.Vector3, THREE.Vector3]> = [];
      for (const pz of [-2.8, -9.8, -16.8]) {
        const leftPost = buildLampPost3D(t, 4.35, isNight || isSunset, isOldTown, 1);
        leftPost.group.position.set(-2.38, 0.1, pz);
        bgGroup.add(leftPost.group);

        const rightPost = buildLampPost3D(t, 4.35, isNight || isSunset, isOldTown, -1);
        rightPost.group.position.set(2.38, 0.1, pz);
        bgGroup.add(rightPost.group);

        polePairs.push([new THREE.Vector3(-2.38, 4.1, pz), new THREE.Vector3(2.38, 4.1, pz)]);
      }

      for (let i = 0; i < polePairs.length; i += 1) {
        const [pL, pR] = polePairs[i]!;
        addCatenaryWire(t, bgGroup, pL, pR, 0.44, isNight ? 0xfde047 : 0x1e293b, isNight && i === 0);
        if (i + 1 < polePairs.length) {
          addCatenaryWire(t, bgGroup, pL, polePairs[i + 1]![0], 0.38, 0x1e293b, false);
          addCatenaryWire(t, bgGroup, pR, polePairs[i + 1]![1], 0.38, 0x1e293b, false);
        }
        if (isOldTown) {
          const lCols = [0xef4444, 0xf59e0b, 0xec4899, 0xfacc15];
          for (let li = 0; li < 4; li += 1) {
            const frac = (li + 1) / 5;
            const lx = THREE.MathUtils.lerp(pL.x, pR.x, frac);
            const ly = pL.y - Math.sin(frac * Math.PI) * 0.44 - 0.16;
            const lantern = t.makeSphere(
              0.16,
              10,
              8,
              t.trackMat(new THREE.MeshStandardMaterial({ color: lCols[li]!, emissive: lCols[li]!, emissiveIntensity: isNight ? 2.4 : 0.75, roughness: 0.38 })),
            );
            lantern.position.set(lx, ly, pL.z);
            bgGroup.add(lantern);
          }
        }
      }

      // Cây xanh đa tầng tán trong bồn gạch vỉa hè (không chắn tầm nhìn giữa đường)
      for (const [tx, tz] of [
        [-2.55, -6.4],
        [2.55, -13.2],
        [-2.55, -20.0],
      ] as const) {
        const tree = buildTree3D(t, 4.1, 0x16a34a, isNight, isSchool, true);
        tree.position.set(tx, 0.12, tz);
        bgGroup.add(tree);
      }

      // Xe máy Việt Nam đậu ven vỉa hè (chi tiết đời sống chân thực!)
      if (!isMarket && !isSchool) {
        const bike1 = buildMotorbike3D(t, 0xdc2626, isNight);
        bike1.position.set(-2.55, 0.14, -3.9);
        bike1.rotation.y = 0.28;
        bgGroup.add(bike1);

        const bike2 = buildMotorbike3D(t, 0x2563eb, isNight);
        bike2.position.set(2.58, 0.14, -5.8);
        bike2.rotation.y = -0.35;
        bgGroup.add(bike2);
      }

      // Sạp hàng hoa quả & ô che chợ dân sinh / chợ quê
      if (isMarket) {
        const stallWood = t.trackMat(new THREE.MeshStandardMaterial({ color: 0x78350f, roughness: 0.82 }));
        const fruitCols = [0xef4444, 0xf59e0b, 0x22c55e, 0xeab308];
        for (const [sx, sz, colIdx] of [
          [-1.95, -4.4, 0],
          [1.95, -5.4, 1],
          [-1.95, -9.2, 2],
          [1.95, -10.5, 3],
        ] as const) {
          const table = t.makeBox(1.15, 0.78, 1.85, stallWood, true, true);
          table.position.set(sx, 0.45, sz);
          bgGroup.add(table);
          const basket = t.makeBox(0.85, 0.22, 1.45, t.trackMat(new THREE.MeshStandardMaterial({ color: fruitCols[colIdx]!, roughness: 0.65 })), true, true);
          basket.position.set(sx, 0.92, sz);
          bgGroup.add(basket);
          const umbPole = t.makeCyl(0.035, 0.035, 2.4, 8, stallWood);
          umbPole.position.set(sx, 1.3, sz);
          bgGroup.add(umbPole);
          const umbTop = t.makeCyl(0.08, 1.15, 0.42, 8, t.trackMat(new THREE.MeshStandardMaterial({ color: colIdx % 2 === 0 ? 0xdc2626 : 0x0284c7, roughness: 0.72 })));
          umbTop.position.set(sx, 2.55, sz);
          bgGroup.add(umbTop);
        }
      }

      // Bộ bàn ghế nhựa trà đá vỉa hè đặc trưng
      if (backgroundId === 'tra-da-via-he') {
        const redPlastic = t.trackMat(new THREE.MeshStandardMaterial({ color: 0xdc2626, roughness: 0.34 }));
        const bluePlastic = t.trackMat(new THREE.MeshStandardMaterial({ color: 0x2563eb, roughness: 0.34 }));
        for (const [gx, gz, mat] of [
          [-1.85, -1.7, redPlastic],
          [-1.3, -1.95, bluePlastic],
          [1.75, -2.0, redPlastic],
          [1.25, -2.3, bluePlastic],
        ] as const) {
          const stool = t.makeBox(0.34, 0.36, 0.34, mat, true, true);
          stool.position.set(gx, 0.24, gz);
          bgGroup.add(stool);
        }
        const teaTable = t.makeBox(0.55, 0.44, 0.55, bluePlastic, true, true);
        teaTable.position.set(-1.55, 0.28, -2.35);
        bgGroup.add(teaTable);
        const thermos = t.makeCyl(0.06, 0.07, 0.28, 10, t.trackMat(new THREE.MeshStandardMaterial({ color: 0xef4444, roughness: 0.3 })));
        thermos.position.set(-1.55, 0.64, -2.35);
        bgGroup.add(thermos);
      }

      // Cổng trường Việt Nam uy nghiêm có biển tên & cột cờ đỏ sao vàng
      if (isSchool) {
        const pillarMat = t.trackMat(new THREE.MeshStandardMaterial({ color: isNight ? 0x78716c : 0xfef3c7, roughness: 0.72 }));
        for (const px of [-2.25, 2.25]) {
          const pil = t.makeBox(0.62, 4.0, 0.62, pillarMat, true, true);
          pil.position.set(px, 2.0, -4.6);
          bgGroup.add(pil);
          const cap = t.makeBox(0.76, 0.24, 0.76, roofMat);
          cap.position.set(px, 4.1, -4.6);
          bgGroup.add(cap);
        }
        const schoolSignTex = getShopSignboardTexture('TRƯỜNG THPT', 'TIÊN HỌC LỄ · HẬU HỌC VĂN', '#B91C1C', '#FEF08A', '#FACC15', maxAnisotropy);
        const arch = t.makeBox(5.2, 0.92, 0.32, t.trackMat(new THREE.MeshStandardMaterial({ color: 0xffffff, map: schoolSignTex ?? null, roughness: 0.45 })), true, true);
        arch.position.set(0, 3.85, -4.6);
        bgGroup.add(arch);
      }
      break;
    }

    // -----------------------------------------------------------------------
    // 7. NÔNG THÔN VIỆT NAM: NHÀ CẤP 4 & CÁNH ĐỒNG LÚA
    // -----------------------------------------------------------------------
    case 'nha-cap-4':
    case 'canh-dong-lua': {
      isIndoor = false;
      const isRice = backgroundId === 'canh-dong-lua';
      backgroundHex = isNight ? 0x061024 : isSunset ? 0xd96e32 : 0x4ba0f2;
      fogHex = isNight ? 0x0c1a36 : isSunset ? 0xef9c66 : 0xaad6fc;
      fogNear = 28;
      fogFar = 82;

      addSkyDome(t, bgGroup, timeOfDay, seed, maxAnisotropy);
      addSkyCelestials(t, bgGroup, timeOfDay);

      addStandardLightRig(bgGroup, {
        skyHex: isNight ? 0x1e3a8a : isSunset ? 0xfdba74 : 0xcce9ff,
        groundHex: isRice ? 0x854d0e : 0x5c3d24,
        hemiIntensity: isNight ? 0.36 : 0.66,
        keyHex: isNight ? 0x93c5fd : isSunset ? 0xff9b48 : 0xfff5d6,
        keyIntensity: isNight ? 0.55 : 1.78,
        keyPos: [-8, 12.5, 7],
        enableShadows,
      });

      const fieldTex = isRice
        ? getRiceFieldTexture(maxAnisotropy)
        : getTileGridTexture(isNight ? '#4A3B32' : '#B98462', '#6B4834', 4, 14, 14, maxAnisotropy);
      const ground = t.makeBox(
        150,
        0.2,
        150,
        t.trackMat(new THREE.MeshStandardMaterial({ color: 0xffffff, map: fieldTex ?? null, roughness: 0.88 })),
        false,
        true,
      );
      ground.position.set(0, -0.1, -24);
      bgGroup.add(ground);

      // Dãy đồi núi mềm mại nhiều lớp chiều sâu khí quyển
      buildRollingHills3D(t, bgGroup, timeOfDay);

      if (isRice) {
        const pathMat = t.trackMat(new THREE.MeshStandardMaterial({ color: isNight ? 0x44403c : 0xa17347, roughness: 0.92 }));
        const dike = t.makeBox(2.25, 0.16, 56, pathMat, false, true);
        dike.position.set(0, 0.05, -18);
        bgGroup.add(dike);
        const grassMat = t.trackMat(new THREE.MeshStandardMaterial({ color: isNight ? 0x14532d : 0x4d7c0f, roughness: 0.9 }));
        for (const gx of [-1.28, 1.28]) {
          const strip = t.makeBox(0.42, 0.2, 56, grassMat, false, true);
          strip.position.set(gx, 0.07, -18);
          bgGroup.add(strip);
        }

        // Các luống bông lúa 3D ngả rạp nhịp nhàng tạo hiệu ứng sóng lúa gió thổi rõ nét
        const stalkMat = t.trackMat(
          new THREE.MeshStandardMaterial({
            color: isNight ? 0x854d0e : isSunset ? 0xf59e0b : 0xfacc15,
            roughness: 0.78,
          }),
        );
        const riceRows: Array<{ mesh: THREE.Mesh; phase: number }> = [];
        for (let rIdx = 0; rIdx < 8; rIdx += 1) {
          const side = rIdx % 2 === 0 ? -1 : 1;
          const rowZ = -3.8 - Math.floor(rIdx / 2) * 3.4;
          const rowMesh = t.makeBox(5.2, 0.56, 0.28, stalkMat, false, true);
          rowMesh.position.set(side * 4.2, 0.28, rowZ);
          bgGroup.add(rowMesh);
          riceRows.push({ mesh: rowMesh, phase: rIdx * 0.85 });
        }
        animables.push({
          update: (timeSec) => {
            for (const row of riceRows) {
              row.mesh.rotation.z = Math.sin(timeSec * 2.3 + row.phase) * 0.14;
            }
          },
        });
        addWindRibbons3D(t, bgGroup, animables, timeOfDay, seed + 55, 4);

        // Cây rơm vàng đặc trưng đồng quê Việt Nam
        const hayMat = t.trackMat(new THREE.MeshStandardMaterial({ color: isNight ? 0x713f12 : 0xeab308, roughness: 0.94 }));
        const hay = t.makeCyl(0.18, 1.05, 1.85, 10, hayMat, true, true);
        hay.position.set(-3.4, 0.92, -8.8);
        bgGroup.add(hay);

        const riceTrees: Array<[number, number, number]> = [
          [-4.8, -11.5, 0.4],
          [5.0, -13.5, 1.7],
          [-6.4, -20, 2.9],
          [6.2, -22, 4.1],
        ];
        for (const [tx, tz, wp] of riceTrees) {
          const tr = buildTree3D(t, 4.6, 0x15803d, isNight, false, false, animables, wp, maxAnisotropy);
          tr.position.set(tx, 0, tz);
          bgGroup.add(tr);
        }
      } else {
        // Ngôi nhà cấp 4 mái ngói đỏ xếp vảy rồng + hiên gỗ + đèn lồng + cửa lá sách xanh
        const house = new THREE.Group();
        house.position.set(0, 0, -6.4);
        const hWall = t.makeBox(6.2, 2.85, 3.8, t.trackMat(new THREE.MeshStandardMaterial({ color: isNight ? 0x6b5c42 : 0xfde68a, roughness: 0.86 })), true, true);
        hWall.position.y = 1.425;
        house.add(hWall);

        const roofTex = getRoofTileTexture('#B91C1C', '#610D0D', maxAnisotropy);
        const roofGeo = t.trackGeo(new THREE.ConeGeometry(4.9, 1.95, 4));
        const roof = new THREE.Mesh(roofGeo, t.trackMat(new THREE.MeshStandardMaterial({ color: isNight ? 0x993333 : 0xffffff, map: roofTex ?? null, roughness: 0.76 })));
        roof.position.y = 3.8;
        roof.rotation.y = Math.PI / 4;
        roof.scale.set(1.18, 1, 0.86);
        house.add(roof);

        // Hàng hiên trước nhà với 4 cột gỗ nâu
        const porchWood = t.trackMat(new THREE.MeshStandardMaterial({ color: 0x5c2d14, roughness: 0.72 }));
        const porchFloor = t.makeBox(6.4, 0.24, 1.25, t.trackMat(new THREE.MeshStandardMaterial({ color: isNight ? 0x4b2e24 : 0x9a3412, roughness: 0.82 })), false, true);
        porchFloor.position.set(0, 0.12, 2.45);
        house.add(porchFloor);
        for (const px of [-2.8, -1.0, 1.0, 2.8]) {
          const pCol = t.makeCyl(0.08, 0.09, 2.65, 8, porchWood, true, true);
          pCol.position.set(px, 1.45, 2.9);
          house.add(pCol);
        }

        const door = t.makeBox(1.25, 2.15, 0.14, porchWood);
        door.position.set(0, 1.15, 1.92);
        house.add(door);
        for (const wx of [-1.95, 1.95]) {
          const shutter = t.makeBox(
            0.88,
            0.98,
            0.12,
            t.trackMat(
              new THREE.MeshStandardMaterial({
                color: isNight ? 0xfef08a : 0x15803d,
                emissive: isNight ? 0xf59e0b : 0x000000,
                emissiveIntensity: isNight ? 1.5 : 0,
                roughness: 0.62,
              }),
            ),
          );
          shutter.position.set(wx, 1.55, 1.92);
          house.add(shutter);
        }
        if (isNight || isSunset) {
          const porchLight = new THREE.PointLight(0xffb84d, 6.2, 13, 1.5);
          porchLight.position.set(0, 2.45, 2.5);
          house.add(porchLight);
        }
        bgGroup.add(house);

        const homeTrees: Array<[number, number, number]> = [
          [-4.3, -5.2, 0.5],
          [4.4, -5.6, 2.1],
          [-5.6, -10.2, 3.4],
        ];
        for (const [tx, tz, wp] of homeTrees) {
          const tr = buildTree3D(t, 4.8, 0x16a34a, isNight, false, false, animables, wp, maxAnisotropy);
          tr.position.set(tx, 0, tz);
          bgGroup.add(tr);
        }
      }
      break;
    }

    // -----------------------------------------------------------------------
    // 8. BỜ HỒ YÊN BÌNH 3D (LAKE-SHORE — LÝ TƯỞNG LIA ĐÁ MẶT HỒ & CÂU CÁ)
    // -----------------------------------------------------------------------
    case 'lake-shore': {
      isIndoor = false;
      backgroundHex = isNight ? 0x061024 : isSunset ? 0xc2592c : 0x38bdf8;
      fogHex = isNight ? 0x0c1a36 : isSunset ? 0xeb9860 : 0xbbe6ff;
      fogNear = 24;
      fogFar = 82;

      addSkyDome(t, bgGroup, timeOfDay, seed + 19, maxAnisotropy);
      addSkyCelestials(t, bgGroup, timeOfDay);
      addStandardLightRig(bgGroup, {
        skyHex: isNight ? 0x1e3a8a : isSunset ? 0xfdba74 : 0xe0f2fe,
        groundHex: 0x3f6212,
        hemiIntensity: isNight ? 0.38 : 0.72,
        keyHex: isSunset ? 0xffa654 : 0xfff8dc,
        keyIntensity: isNight ? 0.58 : 1.85,
        keyPos: [8, 12, 6],
        enableShadows,
      });

      // Bờ cỏ & bãi đá cuội phía gần (z > -2.5)
      const bankMat = t.trackMat(new THREE.MeshStandardMaterial({ color: isNight ? 0x182b18 : isSunset ? 0x4c621d : 0x4d8b31, roughness: 0.92 }));
      const bank = t.makeBox(44, 0.36, 12, bankMat, false, true);
      bank.position.set(0, -0.18, 3.2);
      bgGroup.add(bank);

      // Dải đá cuội tự nhiên dọc mép nước (composite pebbles)
      const stoneMats = [
        t.trackMat(new THREE.MeshStandardMaterial({ color: isNight ? 0x334155 : 0x94a3b8, roughness: 0.78 })),
        t.trackMat(new THREE.MeshStandardMaterial({ color: isNight ? 0x1e293b : 0x64748b, roughness: 0.84 })),
      ];
      for (let i = 0; i < 18; i += 1) {
        const sx = -5.6 + i * 0.66 + rng.range(-0.18, 0.18);
        const sz = -2.35 + rng.range(-0.35, 0.55);
        const sr = rng.range(0.14, 0.32);
        const stone = t.makeSphere(sr, 10, 8, stoneMats[i % 2]!, true, true);
        stone.scale.set(1.35, 0.42, 0.95);
        stone.position.set(sx, sr * 0.28, sz);
        bgGroup.add(stone);
      }

      // Mặt hồ nước 3D phản chiếu dịu + các dải gợn sóng động
      const lakeMat = t.trackMat(
        new THREE.MeshStandardMaterial({
          color: isNight ? 0x0c2d48 : isSunset ? 0x1d4e6f : 0x0284c7,
          roughness: 0.14,
          metalness: 0.38,
        }),
      );
      const lakeSurface = t.makeBox(140, 0.12, 85, lakeMat, false, true);
      lakeSurface.position.set(0, -0.1, -45);
      bgGroup.add(lakeSurface);

      const rippleRingMat = t.trackMat(
        new THREE.MeshStandardMaterial({
          color: isNight ? 0x7dd3fc : 0xe0f2fe,
          emissive: isNight ? 0x38bdf8 : 0xbae6fd,
          emissiveIntensity: 0.35,
          transparent: true,
          opacity: 0.38,
          roughness: 0.2,
        }),
      );
      const lakeRipples: Array<{ mesh: THREE.Mesh; phase: number; baseZ: number }> = [];
      for (let r = 0; r < 6; r += 1) {
        const strip = t.makeBox(rng.range(2.2, 5.4), 0.025, 0.12, rippleRingMat);
        const baseZ = -4.2 - r * 3.1;
        strip.position.set(rng.range(-4.5, 4.5), -0.02, baseZ);
        bgGroup.add(strip);
        lakeRipples.push({ mesh: strip, phase: r * 1.15, baseZ });
      }

      // Cầu tàu gỗ composite bên trái (ván sàn + 6 cọc gỗ + dây thừng + đèn lồng đầu cầu)
      const pierGroup = new THREE.Group();
      const pierWood = t.trackMat(new THREE.MeshStandardMaterial({ color: isNight ? 0x3b1f0f : 0x854d0e, roughness: 0.82 }));
      const pierPostMat = t.trackMat(new THREE.MeshStandardMaterial({ color: isNight ? 0x261308 : 0x5c2d14, roughness: 0.88 }));
      for (let p = 0; p < 7; p += 1) {
        const plank = t.makeBox(1.85, 0.08, 0.44, pierWood, true, true);
        plank.position.set(-3.15, 0.34, -2.1 - p * 0.52);
        pierGroup.add(plank);
      }
      for (const pz of [-2.3, -3.9, -5.2]) {
        for (const px of [-3.95, -2.35]) {
          const post = t.makeCyl(0.08, 0.09, 1.35, 8, pierPostMat, true, true);
          post.position.set(px, 0.45, pz);
          pierGroup.add(post);
        }
      }
      const pierLantern = t.makeSphere(0.14, 10, 8, t.trackMat(new THREE.MeshStandardMaterial({ color: 0xfef08a, emissive: 0xf59e0b, emissiveIntensity: isNight ? 2.2 : 0.7, roughness: 0.25 })));
      pierLantern.position.set(-2.35, 1.24, -5.2);
      pierGroup.add(pierLantern);
      if (isNight || isSunset) {
        const pLight = new THREE.PointLight(0xffb84d, 4.5, 11, 1.5);
        pLight.position.set(-2.35, 1.24, -5.2);
        pierGroup.add(pLight);
      }
      bgGroup.add(pierGroup);

      // Rặng núi đồi bờ bên kia + cây xanh ven bờ đung đưa
      buildRollingHills3D(t, bgGroup, timeOfDay);
      for (const [tx, tz, th, wp] of [
        [3.9, -2.8, 4.8, 0.5],
        [-5.2, -3.2, 5.1, 1.9],
        [6.2, -16.0, 5.5, 3.2],
      ] as const) {
        const tr = buildTree3D(t, th, 0x15803d, isNight, false, false, animables, wp, maxAnisotropy);
        tr.position.set(tx, 0, tz);
        bgGroup.add(tr);
      }

      // Khóm lau sậy composite đung đưa bên bờ hồ
      const reedStemMat = t.trackMat(new THREE.MeshStandardMaterial({ color: isNight ? 0x14532d : 0x3f6212, roughness: 0.85 }));
      const reedTopMat = t.trackMat(new THREE.MeshStandardMaterial({ color: isNight ? 0x451a03 : 0x92400e, roughness: 0.9 }));
      const reeds: Array<{ grp: THREE.Group; phase: number }> = [];
      for (const [rx, rz, ph] of [
        [-4.2, -1.9, 0.2],
        [-3.7, -2.0, 1.1],
        [2.9, -2.1, 2.0],
        [3.3, -1.8, 2.9],
      ] as const) {
        const rGrp = new THREE.Group();
        rGrp.position.set(rx, 0, rz);
        const stem = t.makeCyl(0.02, 0.03, 1.15, 6, reedStemMat);
        stem.position.y = 0.57;
        rGrp.add(stem);
        const head = t.makeCyl(0.05, 0.05, 0.22, 8, reedTopMat);
        head.position.y = 1.12;
        rGrp.add(head);
        bgGroup.add(rGrp);
        reeds.push({ grp: rGrp, phase: ph });
      }
      animables.push({
        update: (timeSec) => {
          for (const rip of lakeRipples) {
            rip.mesh.position.z = rip.baseZ + Math.sin(timeSec * 1.4 + rip.phase) * 0.25;
            rip.mesh.scale.x = 0.88 + Math.sin(timeSec * 2.1 + rip.phase) * 0.18;
          }
          for (const rd of reeds) {
            rd.grp.rotation.z = Math.sin(timeSec * 2.2 + rd.phase) * 0.14;
          }
        },
      });
      addWindRibbons3D(t, bgGroup, animables, timeOfDay, seed + 61, 4);
      break;
    }

    // -----------------------------------------------------------------------
    // 9. BÃI BIỂN NHIỆT ĐỚI 3D (BEACH-COAST)
    // -----------------------------------------------------------------------
    case 'beach-coast': {
      isIndoor = false;
      backgroundHex = isNight ? 0x061024 : isSunset ? 0xd96e32 : 0x38bdf8;
      fogHex = isNight ? 0x0c1a36 : isSunset ? 0xef9c66 : 0xbbe6ff;
      fogNear = 26;
      fogFar = 84;
      buildOceanBeach3D(t, bgGroup, animables, timeOfDay, seed + 23, maxAnisotropy, enableShadows);
      break;
    }

    // -----------------------------------------------------------------------
    // 10. RỪNG THÔNG & KHU CẮM TRẠI 3D (FOREST-CAMP)
    // -----------------------------------------------------------------------
    case 'forest-camp': {
      isIndoor = false;
      backgroundHex = isNight ? 0x040b18 : isSunset ? 0x8f3a1e : 0x3b82f6;
      fogHex = isNight ? 0x0a1628 : isSunset ? 0xc26d42 : 0x93c5fd;
      fogNear = 20;
      fogFar = 68;

      addSkyDome(t, bgGroup, timeOfDay, seed + 29, maxAnisotropy);
      addSkyCelestials(t, bgGroup, timeOfDay);
      addStandardLightRig(bgGroup, {
        skyHex: isNight ? 0x1e3a8a : isSunset ? 0xfdba74 : 0xbae6fd,
        groundHex: 0x1a2e05,
        hemiIntensity: isNight ? 0.34 : 0.65,
        keyHex: isSunset ? 0xff9e44 : 0xfff5d6,
        keyIntensity: isNight ? 0.45 : 1.65,
        keyPos: [-7, 11, 6],
        enableShadows,
      });

      const campGround = t.makeBox(120, 0.2, 120, t.trackMat(new THREE.MeshStandardMaterial({ color: isNight ? 0x122111 : 0x365314, roughness: 0.94 })), false, true);
      campGround.position.set(0, -0.1, -20);
      bgGroup.add(campGround);
      buildRollingHills3D(t, bgGroup, timeOfDay);

      // Lều cắm trại composite (thân chóp lều + khung cửa + đèn phát sáng ấm bên trong)
      const tentGroup = new THREE.Group();
      tentGroup.position.set(2.35, 0, -5.2);
      tentGroup.rotation.y = -0.35;
      const tentBodyMat = t.trackMat(new THREE.MeshStandardMaterial({ color: isNight ? 0xb45309 : 0xf59e0b, roughness: 0.82 }));
      const tentBody = new THREE.Mesh(t.trackGeo(new THREE.ConeGeometry(1.75, 2.05, 4)), tentBodyMat);
      tentBody.position.y = 1.02;
      tentBody.rotation.y = Math.PI / 4;
      tentBody.castShadow = enableShadows;
      tentGroup.add(tentBody);
      const tentDoor = t.makeBox(0.75, 1.15, 0.08, t.trackMat(new THREE.MeshStandardMaterial({ color: 0xfef08a, emissive: 0xf59e0b, emissiveIntensity: isNight || isSunset ? 1.5 : 0.3, roughness: 0.5 })));
      tentDoor.position.set(0, 0.6, 1.05);
      tentGroup.add(tentDoor);
      bgGroup.add(tentGroup);

      // Đống lửa trại composite (vòng đá + củi chéo + ngọn lửa động + PointLight ấm)
      const fireGroup = new THREE.Group();
      fireGroup.position.set(-1.75, 0, -4.1);
      const rockMat = t.trackMat(new THREE.MeshStandardMaterial({ color: 0x64748b, roughness: 0.9 }));
      for (let i = 0; i < 8; i += 1) {
        const a = (i / 8) * Math.PI * 2;
        const rMesh = t.makeSphere(0.18, 8, 6, rockMat);
        rMesh.scale.set(1.2, 0.65, 1);
        rMesh.position.set(Math.cos(a) * 0.56, 0.1, Math.sin(a) * 0.56);
        fireGroup.add(rMesh);
      }
      const logMat = t.trackMat(new THREE.MeshStandardMaterial({ color: 0x451a03, roughness: 0.92 }));
      for (const rotY of [0.4, -0.5, 1.4]) {
        const log = t.makeCyl(0.08, 0.09, 0.95, 7, logMat);
        log.position.set(0, 0.14, 0);
        log.rotation.set(Math.PI / 2 - 0.18, rotY, 0);
        fireGroup.add(log);
      }
      const flameOuter = new THREE.Mesh(
        t.trackGeo(new THREE.ConeGeometry(0.32, 0.92, 7)),
        t.trackMat(new THREE.MeshStandardMaterial({ color: 0xf97316, emissive: 0xea580c, emissiveIntensity: 2.2, roughness: 0.25 })),
      );
      flameOuter.position.y = 0.52;
      fireGroup.add(flameOuter);
      const flameCore = new THREE.Mesh(
        t.trackGeo(new THREE.ConeGeometry(0.16, 0.54, 6)),
        t.trackMat(new THREE.MeshStandardMaterial({ color: 0xfef08a, emissive: 0xfacc15, emissiveIntensity: 2.8, roughness: 0.2 })),
      );
      flameCore.position.y = 0.38;
      fireGroup.add(flameCore);
      const fireLight = new THREE.PointLight(0xff8c2b, isNight ? 10.5 : 6.2, 14, 1.4);
      fireLight.position.set(0, 1.15, 0);
      fireGroup.add(fireLight);
      bgGroup.add(fireGroup);

      // Rừng thông nhiều tầng composite
      const pineMat = t.trackMat(new THREE.MeshStandardMaterial({ color: isNight ? 0x0b3b24 : 0x166534, roughness: 0.88 }));
      const trunkMat = t.trackMat(new THREE.MeshStandardMaterial({ color: 0x451a03, roughness: 0.92 }));
      const pines: Array<{ grp: THREE.Group; phase: number }> = [];
      for (const [px, pz, sc, ph] of [
        [-4.2, -5.8, 1.1, 0.3],
        [-2.8, -9.2, 1.25, 1.4],
        [4.1, -6.5, 1.15, 2.5],
        [0.4, -10.5, 1.35, 3.7],
        [-5.4, -12.5, 1.4, 4.8],
        [5.2, -13.2, 1.3, 5.6],
      ] as const) {
        const pGrp = new THREE.Group();
        pGrp.position.set(px, 0, pz);
        const trunk = t.makeCyl(0.14 * sc, 0.2 * sc, 1.8 * sc, 7, trunkMat, true, true);
        trunk.position.y = 0.9 * sc;
        pGrp.add(trunk);
        for (let tier = 0; tier < 3; tier += 1) {
          const cone = new THREE.Mesh(t.trackGeo(new THREE.ConeGeometry((1.25 - tier * 0.28) * sc, 1.65 * sc, 8)), pineMat);
          cone.position.y = (1.75 + tier * 1.05) * sc;
          cone.castShadow = enableShadows;
          pGrp.add(cone);
        }
        bgGroup.add(pGrp);
        pines.push({ grp: pGrp, phase: ph });
      }
      animables.push({
        update: (timeSec) => {
          const pulse = 1 + Math.sin(timeSec * 11) * 0.12 + Math.cos(timeSec * 17) * 0.06;
          flameOuter.scale.set(1, pulse, 1);
          flameCore.scale.set(1, 0.9 + Math.cos(timeSec * 13) * 0.16, 1);
          fireLight.intensity = (isNight ? 10.5 : 6.2) * (0.9 + Math.sin(timeSec * 9.5) * 0.14);
          for (const p of pines) {
            p.grp.rotation.z = Math.sin(timeSec * 1.5 + p.phase) * 0.035;
          }
        },
      });
      break;
    }

    // -----------------------------------------------------------------------
    // 11. LỚP HỌC HIỆN ĐẠI 3D (CLASSROOM)
    // -----------------------------------------------------------------------
    case 'classroom': {
      isIndoor = true;
      backgroundHex = isNight ? 0x111827 : 0xeff6ff;
      fogHex = backgroundHex;
      fogNear = 14;
      fogFar = 34;

      addStandardLightRig(bgGroup, {
        skyHex: isNight ? 0x334155 : 0xfef9c3,
        groundHex: 0x78553a,
        hemiIntensity: isNight ? 0.45 : 0.82,
        keyHex: isSunset ? 0xfdba74 : 0xfffbeb,
        keyIntensity: isNight ? 0.85 : 1.65,
        keyPos: [-4, 6, 5],
        enableShadows,
      });

      const woodTex = getWoodPlankTexture('#B4845C', '#8C5E3C', '#5C3A21', 4, 4, 201, maxAnisotropy);
      const floor = t.makeBox(14, 0.12, 14, t.trackMat(new THREE.MeshStandardMaterial({ color: 0xffffff, map: woodTex ?? null, roughness: 0.58 })), false, true);
      floor.position.set(0, -0.06, -3);
      bgGroup.add(floor);

      const wallMat = t.trackMat(new THREE.MeshStandardMaterial({ color: isNight ? 0x1e293b : 0xfef9c3, roughness: 0.88 }));
      const backWall = t.makeBox(14, 6.2, 0.2, wallMat, false, true);
      backWall.position.set(0, 3.1, -6.2);
      bgGroup.add(backWall);

      // Bảng xanh composite (khung gỗ + mặt bảng xanh + khay phấn + phấn trắng)
      const boardGroup = new THREE.Group();
      boardGroup.position.set(0, 2.35, -6.02);
      const frameMat = t.trackMat(new THREE.MeshStandardMaterial({ color: 0x78350f, roughness: 0.65 }));
      boardGroup.add(t.makeBox(4.75, 2.15, 0.1, frameMat, true, true));
      const slate = t.makeBox(4.45, 1.88, 0.12, t.trackMat(new THREE.MeshStandardMaterial({ color: 0x14532d, roughness: 0.78 })));
      slate.position.z = 0.02;
      boardGroup.add(slate);
      const tray = t.makeBox(4.55, 0.08, 0.22, frameMat);
      tray.position.set(0, -1.04, 0.12);
      boardGroup.add(tray);
      bgGroup.add(boardGroup);

      // Đồng hồ lớp học phía trên bảng
      const clockFace = t.makeCyl(0.32, 0.32, 0.08, 20, t.trackMat(new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.4 })));
      clockFace.rotation.x = Math.PI / 2;
      clockFace.position.set(0, 3.95, -6.02);
      bgGroup.add(clockFace);

      // Bục giảng & dãy bàn ghế gỗ hai bên
      const deskWood = t.trackMat(new THREE.MeshStandardMaterial({ color: 0xc28e5c, roughness: 0.62 }));
      const steelLeg = t.trackMat(new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.4, metalness: 0.6 }));
      for (const [dx, dz] of [
        [-2.55, -3.6],
        [2.55, -3.6],
        [-2.65, -1.4],
        [2.65, -1.4],
      ] as const) {
        const desk = new THREE.Group();
        desk.position.set(dx, 0, dz);
        const top = t.makeBox(1.35, 0.08, 0.72, deskWood, true, true);
        top.position.y = 0.74;
        desk.add(top);
        for (const [lx, lz] of [[-0.58, -0.28], [0.58, -0.28], [-0.58, 0.28], [0.58, 0.28]] as const) {
          const leg = t.makeCyl(0.03, 0.03, 0.74, 6, steelLeg);
          leg.position.set(lx, 0.37, lz);
          desk.add(leg);
        }
        bgGroup.add(desk);
      }
      break;
    }

    // -----------------------------------------------------------------------
    // 12. PHÒNG KHÁM & Y TẾ 3D (HOSPITAL-CLINIC)
    // -----------------------------------------------------------------------
    case 'hospital-clinic': {
      isIndoor = true;
      backgroundHex = isNight ? 0x0f172a : 0xf0f9ff;
      fogHex = backgroundHex;
      fogNear = 14;
      fogFar = 34;

      addStandardLightRig(bgGroup, {
        skyHex: 0xe0f2fe,
        groundHex: 0x94a3b8,
        hemiIntensity: isNight ? 0.52 : 0.88,
        keyHex: 0xffffff,
        keyIntensity: isNight ? 1.0 : 1.55,
        keyPos: [2, 6, 5],
        enableShadows,
      });

      const tileTex = getTileGridTexture('#E2E8F0', '#CBD5E1', 4, 5, 5, maxAnisotropy);
      const floor = t.makeBox(14, 0.12, 14, t.trackMat(new THREE.MeshStandardMaterial({ color: 0xffffff, map: tileTex ?? null, roughness: 0.32, metalness: 0.08 })), false, true);
      floor.position.set(0, -0.06, -3);
      bgGroup.add(floor);

      const wall = t.makeBox(14, 6.2, 0.2, t.trackMat(new THREE.MeshStandardMaterial({ color: isNight ? 0x1e293b : 0xf8fafc, roughness: 0.75 })), false, true);
      wall.position.set(0, 3.1, -6.2);
      bgGroup.add(wall);

      // Biểu tượng chữ thập y tế phát sáng dịu trên tường
      const crossMat = t.trackMat(new THREE.MeshStandardMaterial({ color: 0x0284c7, emissive: 0x0ea5e9, emissiveIntensity: 0.55, roughness: 0.3 }));
      const crossV = t.makeBox(0.28, 0.95, 0.08, crossMat);
      crossV.position.set(0, 3.45, -6.04);
      const crossH = t.makeBox(0.95, 0.28, 0.08, crossMat);
      crossH.position.set(0, 3.45, -6.04);
      bgGroup.add(crossV, crossH);

      // Giường khám y tế composite bên phải
      const bedGroup = new THREE.Group();
      bedGroup.position.set(2.35, 0, -4.4);
      const steel = t.trackMat(new THREE.MeshStandardMaterial({ color: 0xcbd5e1, roughness: 0.28, metalness: 0.75 }));
      const mattress = t.makeBox(2.2, 0.22, 1.05, t.trackMat(new THREE.MeshStandardMaterial({ color: 0x38bdf8, roughness: 0.65 })), true, true);
      mattress.position.y = 0.78;
      bedGroup.add(mattress);
      const pillow = t.makeBox(0.45, 0.14, 0.8, t.trackMat(new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.85 })));
      pillow.position.set(0.75, 0.94, 0);
      bedGroup.add(pillow);
      for (const [lx, lz] of [[-0.95, -0.42], [0.95, -0.42], [-0.95, 0.42], [0.95, 0.42]] as const) {
        const leg = t.makeCyl(0.04, 0.04, 0.7, 8, steel);
        leg.position.set(lx, 0.35, lz);
        bedGroup.add(leg);
      }
      bgGroup.add(bedGroup);

      // Tủ thuốc y tế & trụ màn hình theo dõi nhịp tim động bên trái
      const cab = t.makeBox(1.45, 2.35, 0.62, t.trackMat(new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.45, metalness: 0.2 })), true, true);
      cab.position.set(-2.5, 1.175, -5.4);
      bgGroup.add(cab);

      const monitorStand = t.makeCyl(0.05, 0.06, 1.55, 8, steel);
      monitorStand.position.set(-1.35, 0.775, -4.6);
      bgGroup.add(monitorStand);
      const monitorScreen = t.makeBox(0.92, 0.62, 0.08, t.trackMat(new THREE.MeshStandardMaterial({ color: 0x0f172a, emissive: 0x064e3b, emissiveIntensity: 0.75, roughness: 0.2 })));
      monitorScreen.position.set(-1.35, 1.65, -4.55);
      bgGroup.add(monitorScreen);
      const pulseBar = t.makeBox(0.72, 0.05, 0.02, t.trackMat(new THREE.MeshStandardMaterial({ color: 0x22c55e, emissive: 0x22c55e, emissiveIntensity: 2.0 })));
      pulseBar.position.set(-1.35, 1.65, -4.49);
      bgGroup.add(pulseBar);
      animables.push({
        update: (timeSec) => {
          pulseBar.scale.y = 0.8 + Math.abs(Math.sin(timeSec * 4.2)) * 2.4;
        },
      });
      break;
    }

    // -----------------------------------------------------------------------
    // 13. PHÒNG THÍ NGHIỆM CÔNG NGHỆ CAO 3D (SCIENCE-LAB)
    // -----------------------------------------------------------------------
    case 'science-lab': {
      isIndoor = true;
      backgroundHex = 0x060b18;
      fogHex = 0x081024;
      fogNear = 14;
      fogFar = 36;

      addStandardLightRig(bgGroup, {
        skyHex: 0x38bdf8,
        groundHex: 0x0f172a,
        hemiIntensity: 0.55,
        keyHex: 0xe0f2fe,
        keyIntensity: 1.4,
        keyPos: [3, 7, 5],
        enableShadows,
        fillHex: 0xa855f7,
        fillIntensity: 0.65,
      });

      const gridTex = getTechGridTexture(maxAnisotropy);
      const floor = t.makeBox(16, 0.1, 16, t.trackMat(new THREE.MeshStandardMaterial({ color: 0xffffff, map: gridTex ?? null, roughness: 0.25, metalness: 0.35 })), false, true);
      floor.position.set(0, -0.05, -2.5);
      bgGroup.add(floor);

      const wallMat = t.trackMat(new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.55, metalness: 0.4 }));
      const backWall = t.makeBox(16, 6.4, 0.2, wallMat);
      backWall.position.set(0, 3.2, -6.5);
      bgGroup.add(backWall);

      // Hai trụ kính mẫu sinh học composite phát sáng hai bên
      const metalCap = t.trackMat(new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.3, metalness: 0.8 }));
      for (const [cx, hex] of [[-2.6, 0x06b6d4], [2.6, 0xa855f7]] as const) {
        const pod = new THREE.Group();
        pod.position.set(cx, 0, -5.2);
        const base = t.makeCyl(0.62, 0.68, 0.35, 16, metalCap, true, true);
        base.position.y = 0.175;
        pod.add(base);
        const tube = t.makeCyl(0.52, 0.52, 2.8, 16, t.trackMat(new THREE.MeshStandardMaterial({ color: hex, emissive: hex, emissiveIntensity: 0.9, transparent: true, opacity: 0.42, roughness: 0.15 })));
        tube.position.y = 1.75;
        pod.add(tube);
        const cap = t.makeCyl(0.65, 0.62, 0.28, 16, metalCap);
        cap.position.y = 3.25;
        pod.add(cap);
        const podLight = new THREE.PointLight(hex, 4.2, 8, 1.5);
        podLight.position.set(0, 1.8, 0.4);
        pod.add(podLight);
        bgGroup.add(pod);
      }

      // Mô hình nguyên tử holographic xoay 3D ở giữa phòng thí nghiệm
      const holoCore = t.makeSphere(0.32, 16, 14, t.trackMat(new THREE.MeshStandardMaterial({ color: 0x22d3ee, emissive: 0x06b6d4, emissiveIntensity: 2.2, roughness: 0.15 })));
      holoCore.position.set(0, 2.55, -4.8);
      bgGroup.add(holoCore);
      const ringMatA = t.trackMat(new THREE.MeshStandardMaterial({ color: 0x38bdf8, emissive: 0x0ea5e9, emissiveIntensity: 1.8, roughness: 0.2 }));
      const ringMatB = t.trackMat(new THREE.MeshStandardMaterial({ color: 0xc084fc, emissive: 0xa855f7, emissiveIntensity: 1.7, roughness: 0.2 }));
      const holoRingA = new THREE.Mesh(t.trackGeo(new THREE.TorusGeometry(1.15, 0.035, 10, 48)), ringMatA);
      holoRingA.position.copy(holoCore.position);
      const holoRingB = new THREE.Mesh(t.trackGeo(new THREE.TorusGeometry(0.88, 0.03, 10, 48)), ringMatB);
      holoRingB.position.copy(holoCore.position);
      bgGroup.add(holoRingA, holoRingB);
      animables.push({
        update: (timeSec) => {
          holoRingA.rotation.x = timeSec * 0.65;
          holoRingA.rotation.y = timeSec * 0.45;
          holoRingB.rotation.y = -timeSec * 0.8;
          holoRingB.rotation.z = timeSec * 0.55;
          holoCore.position.y = 2.55 + Math.sin(timeSec * 2.2) * 0.1;
        },
      });
      break;
    }

    // -----------------------------------------------------------------------
    // 14. TRẠM VŨ TRỤ NGOÀI KHÔNG GIAN 3D (SPACE-STATION)
    // -----------------------------------------------------------------------
    case 'space-station': {
      isIndoor = true;
      backgroundHex = 0x020617;
      fogHex = 0x020617;
      fogNear = 24;
      fogFar = 78;

      addStandardLightRig(bgGroup, {
        skyHex: 0x38bdf8,
        groundHex: 0x0f172a,
        hemiIntensity: 0.52,
        keyHex: 0xe0f2fe,
        keyIntensity: 1.5,
        keyPos: [4, 7, 6],
        enableShadows,
        fillHex: 0x1d4ed8,
        fillIntensity: 0.75,
      });

      // Trường sao sâu thẳm ngoài kính quan sát
      const starPositions = new Float32Array(320 * 3);
      for (let i = 0; i < 320; i += 1) {
        starPositions[i * 3] = rng.range(-26, 26);
        starPositions[i * 3 + 1] = rng.range(-2, 18);
        starPositions[i * 3 + 2] = rng.range(-46, -12);
      }
      const sGeo = t.trackGeo(new THREE.BufferGeometry());
      sGeo.setAttribute('position', new THREE.BufferAttribute(starPositions, 3));
      bgGroup.add(new THREE.Points(sGeo, t.trackMat(new THREE.PointsMaterial({ color: 0xf8fafc, size: 0.14, transparent: true, opacity: 0.92 }))));

      // Hành tinh Trái Đất xanh xoay chậm ngoài cửa kính quan sát
      const earthGroup = new THREE.Group();
      earthGroup.position.set(0.4, 1.3, -19.5);
      const earthMesh = t.makeSphere(5.4, 28, 24, t.trackMat(new THREE.MeshStandardMaterial({ color: 0x1d4ed8, roughness: 0.58, metalness: 0.08 })));
      earthGroup.add(earthMesh);
      const landMat = t.trackMat(new THREE.MeshStandardMaterial({ color: 0x22c55e, roughness: 0.78 }));
      for (const [lx, ly, lz, sc] of [
        [-1.8, 1.8, 4.7, 1.4],
        [1.9, 1.1, 4.8, 1.2],
        [0.1, -1.6, 5.0, 1.5],
      ] as const) {
        const patch = t.makeSphere(sc, 10, 8, landMat);
        patch.scale.set(1.2, 0.7, 0.35);
        patch.position.set(lx, ly, lz);
        earthGroup.add(patch);
      }
      bgGroup.add(earthGroup);

      // Khoang boong tàu vũ trụ composite (sàn hợp kim + khung vòm kính + bảng điều khiển phát sáng)
      const hullMat = t.trackMat(new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.36, metalness: 0.72 }));
      const deckTex = getTechGridTexture(maxAnisotropy);
      const deck = t.makeBox(14, 0.14, 12, t.trackMat(new THREE.MeshStandardMaterial({ color: 0xcbd5e1, map: deckTex ?? null, roughness: 0.32, metalness: 0.55 })), false, true);
      deck.position.set(0, -0.07, -1.2);
      bgGroup.add(deck);

      const ledCyan = t.trackMat(new THREE.MeshStandardMaterial({ color: 0x38bdf8, emissive: 0x0ea5e9, emissiveIntensity: 2.0, roughness: 0.2 }));
      for (const sx of [-3.3, 3.3]) {
        const rib = t.makeBox(0.55, 6.5, 0.75, hullMat, true, true);
        rib.position.set(sx, 3.25, -5.2);
        rib.rotation.z = sx < 0 ? -0.14 : 0.14;
        bgGroup.add(rib);
        const strip = t.makeBox(0.08, 5.8, 0.1, ledCyan);
        strip.position.set(sx + (sx < 0 ? 0.32 : -0.32), 3.1, -4.85);
        strip.rotation.z = sx < 0 ? -0.14 : 0.14;
        bgGroup.add(strip);
      }
      const topBeam = t.makeBox(8.6, 0.65, 0.8, hullMat);
      topBeam.position.set(0, 5.75, -5.2);
      bgGroup.add(topBeam);
      const consoleBase = t.makeBox(6.8, 0.88, 0.9, hullMat, true, true);
      consoleBase.position.set(0, 0.44, -5.5);
      bgGroup.add(consoleBase);
      const consoleStrip = t.makeBox(6.2, 0.08, 0.16, ledCyan);
      consoleStrip.position.set(0, 0.92, -5.12);
      bgGroup.add(consoleStrip);

      animables.push({
        update: (timeSec) => {
          earthGroup.rotation.y = timeSec * 0.06;
        },
      });
      break;
    }

    // -----------------------------------------------------------------------
    // 15. THƯ VIỆN CỔ ĐIỂN & TRI THỨC 3D (ANCIENT-LIBRARY)
    // -----------------------------------------------------------------------
    case 'ancient-library': {
      isIndoor = true;
      backgroundHex = 0x1a0f08;
      fogHex = 0x24150b;
      fogNear = 12;
      fogFar = 32;

      addStandardLightRig(bgGroup, {
        skyHex: 0xfde68a,
        groundHex: 0x3b2314,
        hemiIntensity: 0.48,
        keyHex: 0xffd280,
        keyIntensity: isNight ? 1.1 : 1.55,
        keyPos: [2, 6, 5],
        enableShadows,
      });

      const woodTex = getWoodPlankTexture('#6B4423', '#452711', '#2B1608', 4, 4, 301, maxAnisotropy);
      const floor = t.makeBox(14, 0.12, 14, t.trackMat(new THREE.MeshStandardMaterial({ color: 0xffffff, map: woodTex ?? null, roughness: 0.48 })), false, true);
      floor.position.set(0, -0.06, -3);
      bgGroup.add(floor);

      const rug = t.makeBox(5.2, 0.03, 7.6, t.trackMat(new THREE.MeshStandardMaterial({ color: 0x7f1d1d, roughness: 0.92 })), false, true);
      rug.position.set(0, 0.015, -2.8);
      bgGroup.add(rug);

      // Tường kệ sách gỗ gụ cao tầng đầy gáy sách composite
      const shelfWood = t.trackMat(new THREE.MeshStandardMaterial({ color: 0x451a03, roughness: 0.65 }));
      const bookMats = [
        t.trackMat(new THREE.MeshStandardMaterial({ color: 0x991b1b, roughness: 0.72 })),
        t.trackMat(new THREE.MeshStandardMaterial({ color: 0x1e3a8a, roughness: 0.72 })),
        t.trackMat(new THREE.MeshStandardMaterial({ color: 0x166534, roughness: 0.72 })),
        t.trackMat(new THREE.MeshStandardMaterial({ color: 0x92400e, roughness: 0.72 })),
      ];
      const backPanel = t.makeBox(12, 6.2, 0.25, shelfWood, false, true);
      backPanel.position.set(0, 3.1, -6.2);
      bgGroup.add(backPanel);
      for (let tier = 0; tier < 5; tier += 1) {
        const ty = 0.6 + tier * 0.95;
        const plank = t.makeBox(11.4, 0.09, 0.55, shelfWood);
        plank.position.set(0, ty, -5.92);
        bgGroup.add(plank);
        for (let b = 0; b < 14; b += 1) {
          const bh = 0.48 + ((b * 13 + tier * 7) % 4) * 0.07;
          const bk = t.makeBox(0.68, bh, 0.34, bookMats[(b + tier) % bookMats.length]!);
          bk.position.set(-4.8 + b * 0.74, ty + 0.05 + bh / 2, -5.92);
          bgGroup.add(bk);
        }
      }

      // Hai đèn bàn chụp xanh lá cổ điển + ánh sáng vàng ấm
      const brassMat = t.trackMat(new THREE.MeshStandardMaterial({ color: 0xd97706, roughness: 0.28, metalness: 0.82 }));
      const shadeMat = t.trackMat(new THREE.MeshStandardMaterial({ color: 0x10b981, emissive: 0x059669, emissiveIntensity: 0.75, roughness: 0.25 }));
      const libLights: THREE.PointLight[] = [];
      for (const lx of [-2.4, 2.4]) {
        const lamp = new THREE.Group();
        lamp.position.set(lx, 0, -4.5);
        const table = t.makeBox(1.4, 0.82, 0.85, shelfWood, true, true);
        table.position.y = 0.41;
        lamp.add(table);
        const stem = t.makeCyl(0.04, 0.09, 0.52, 8, brassMat);
        stem.position.y = 1.08;
        lamp.add(stem);
        const shade = t.makeBox(0.46, 0.2, 0.24, shadeMat);
        shade.position.y = 1.38;
        lamp.add(shade);
        const pt = new THREE.PointLight(0xffca68, isNight ? 5.8 : 4.2, 10, 1.5);
        pt.position.set(0, 1.32, 0.25);
        lamp.add(pt);
        libLights.push(pt);
        bgGroup.add(lamp);
      }
      animables.push({
        update: (timeSec) => {
          const warm = 0.94 + Math.sin(timeSec * 2.8) * 0.06;
          for (const pt of libLights) {
            pt.intensity = (isNight ? 5.8 : 4.2) * warm;
          }
        },
      });
      break;
    }

    // -----------------------------------------------------------------------
    // 16. SÂN KHẤU BẢNG GIẢI THÍCH 3D (STUDIO-BOARD)
    // -----------------------------------------------------------------------
    case 'studio-board':
    default: {
      const fallbackNature = backgroundId !== 'studio-board' ? detectNatureTheme(backgroundId) : null;
      if (fallbackNature && fallbackNature.kind === 'ocean') {
        isIndoor = false;
        backgroundHex = isNight ? 0x061024 : isSunset ? 0xd96e32 : 0x38bdf8;
        fogHex = isNight ? 0x0c1a36 : isSunset ? 0xef9c66 : 0xbbe6ff;
        fogNear = 26;
        fogFar = 82;
        buildOceanBeach3D(t, bgGroup, animables, timeOfDay, seed, maxAnisotropy, enableShadows);
        break;
      }
      if (fallbackNature && (fallbackNature.kind === 'forest' || fallbackNature.kind === 'meadow-wind')) {
        isIndoor = false;
        backgroundHex = isNight ? 0x061024 : isSunset ? 0xd96e32 : 0x4ba0f2;
        fogHex = isNight ? 0x0c1a36 : isSunset ? 0xef9c66 : 0xaad6fc;
        fogNear = 24;
        fogFar = 78;
        addSkyDome(t, bgGroup, timeOfDay, seed, maxAnisotropy);
        addSkyCelestials(t, bgGroup, timeOfDay);
        addStandardLightRig(bgGroup, {
          skyHex: isNight ? 0x1e3a8a : isSunset ? 0xfdba74 : 0xcce9ff,
          groundHex: 0x3f6212,
          hemiIntensity: isNight ? 0.38 : 0.68,
          keyHex: isSunset ? 0xffa654 : 0xfff5d6,
          keyIntensity: isNight ? 0.55 : 1.75,
          keyPos: [-7, 12, 7],
          enableShadows,
        });
        const meadowGround = t.makeBox(
          140,
          0.2,
          140,
          t.trackMat(new THREE.MeshStandardMaterial({ color: isNight ? 0x1a2e1a : 0x4d7c0f, roughness: 0.92 })),
          false,
          true,
        );
        meadowGround.position.set(0, -0.1, -22);
        bgGroup.add(meadowGround);
        buildRollingHills3D(t, bgGroup, timeOfDay);
        for (const [tx, tz, th, wp] of [
          [-3.1, -5.8, 4.2, 0.3],
          [3.3, -6.8, 4.5, 1.8],
          [-4.8, -11.5, 5.0, 3.1],
          [4.9, -12.8, 4.7, 4.4],
        ] as const) {
          const tr = buildTree3D(t, th, 0x16a34a, isNight, false, false, animables, wp, maxAnisotropy);
          tr.position.set(tx, 0, tz);
          bgGroup.add(tr);
        }
        addWindRibbons3D(t, bgGroup, animables, timeOfDay, seed + 41, 5);
        break;
      }

      isIndoor = true;
      backgroundHex = isNight ? 0x050914 : isSunset ? 0x1a1230 : 0x0a1326;
      fogHex = backgroundHex;
      fogNear = 16;
      fogFar = 38;

      addStandardLightRig(bgGroup, {
        skyHex: 0x38bdf8,
        groundHex: 0x0b1120,
        hemiIntensity: 0.55,
        keyHex: 0xe0f2fe,
        keyIntensity: 1.45,
        keyPos: [3, 7, 5],
        enableShadows,
        fillHex: 0xa855f7,
        fillIntensity: 0.55,
      });

      const gridTex = getTechGridTexture(maxAnisotropy);
      const floor = t.makeBox(18, 0.1, 18, t.trackMat(new THREE.MeshStandardMaterial({ color: 0xffffff, map: gridTex ?? null, roughness: 0.28, metalness: 0.3 })), false, true);
      floor.position.set(0, -0.05, -2);
      bgGroup.add(floor);

      // Các cột ánh sáng kiến trúc sân khấu hai bên tạo chiều sâu rõ nét
      const pillarMat = t.trackMat(new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.42, metalness: 0.55 }));
      const stripCyan = t.trackMat(new THREE.MeshStandardMaterial({ color: 0x38bdf8, emissive: 0x0ea5e9, emissiveIntensity: 2.0, roughness: 0.2 }));
      const stripGold = t.trackMat(new THREE.MeshStandardMaterial({ color: 0xfbbf24, emissive: 0xf59e0b, emissiveIntensity: 1.8, roughness: 0.2 }));
      for (const [px, pz, mat] of [
        [-2.8, -3.8, stripCyan],
        [2.8, -3.8, stripCyan],
        [-4.2, -6.2, stripGold],
        [4.2, -6.2, stripGold],
      ] as const) {
        const col = t.makeBox(0.32, 6.2, 0.32, pillarMat, true, true);
        col.position.set(px, 3.1, pz);
        bgGroup.add(col);
        const glow = t.makeBox(0.08, 5.8, 0.08, mat);
        glow.position.set(px, 3.1, pz + 0.18);
        bgGroup.add(glow);
      }

      const ringGeo = t.trackGeo(new THREE.TorusGeometry(2.35, 0.045, 12, 64));
      const ring = new THREE.Mesh(ringGeo, stripCyan);
      ring.position.set(0, 2.45, -4.8);
      bgGroup.add(ring);

      const innerRingGeo = t.trackGeo(new THREE.TorusGeometry(1.65, 0.028, 10, 48));
      const innerRing = new THREE.Mesh(innerRingGeo, stripGold);
      innerRing.position.set(0, 2.45, -4.8);
      bgGroup.add(innerRing);

      animables.push({
        update: (timeSec) => {
          ring.rotation.z = timeSec * 0.24;
          ring.rotation.y = Math.sin(timeSec * 0.4) * 0.22;
          innerRing.rotation.z = -timeSec * 0.32;
          innerRing.rotation.x = Math.cos(timeSec * 0.35) * 0.25;
        },
      });
      break;
    }
  }

  // Luật 2 (Thế giới sống 3D) & Luật 3 (Khung tiền cảnh tạo parallax 3 lớp thật)
  addLivingWorldAmbience(t, bgGroup, animables, {
    backgroundId: opts.backgroundId,
    isIndoor,
    timeOfDay,
    seed: opts.seed,
  });
  addForegroundParallaxFrame(t, fgGroup, animables, {
    backgroundId: opts.backgroundId,
    isIndoor,
    timeOfDay,
  });

  return {
    bgGroup,
    fgGroup,
    animables,
    backgroundHex,
    fogHex,
    fogNear,
    fogFar,
    isIndoor,
    defaultYawOffsetRad,
    dispose: t.dispose,
  };
}
