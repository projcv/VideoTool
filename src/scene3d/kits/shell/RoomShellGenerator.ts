import * as THREE from 'three';
import { getPracticalGlowHaloTexture } from '../../../render/look';
import type { MaterialKind, MaterialTracker } from '../materials/MaterialLibrary';

export interface RoomShellSpec {
  widthM: number;
  depthM: number;
  heightM: number;
  wallMaterial?: MaterialKind;
  wallColorHex?: number;
  accentWallColorHex?: number;
  floorMaterial?: MaterialKind;
  floorColorHex?: number;
  trimColorHex?: number;
  baseboardHeightM?: number;
  windowCount?: number;
  hasDoor?: boolean;
  isNight?: boolean;
  skyColorHex?: number;
  hasPracticalFixture?: boolean;
}

/**
 * Parametric 3D architectural room shell generator (1 unit = 1 meter, floor at y = 0).
 * Builds floor, left/right/back walls with real thickness (20 cm), crown molding, baseboards,
 * recessed framed windows with sills & mullions, panelled door with threshold, wall light switch
 * & power outlet, corner/floor/ceiling AO gradients, and a practical ceiling/wall lamp with PointLight (decay=2).
 */
export function buildParametricRoomShell(
  spec: RoomShellSpec,
  tracker: MaterialTracker,
): THREE.Group {
  const group = new THREE.Group();
  group.name = 'room_shell';

  const w = Math.max(4.0, spec.widthM);
  const d = Math.max(4.0, spec.depthM);
  const h = Math.max(2.6, spec.heightM);
  const halfW = w * 0.5;
  const backZ = -d * 0.5;
  const wallThick = 0.2;
  const baseboardH = spec.baseboardHeightM ?? 0.14;
  const isNight = Boolean(spec.isNight);

  const floorMat = tracker.makeMaterial(spec.floorMaterial ?? 'wood', spec.floorColorHex);
  const wallMat = tracker.makeMaterial(spec.wallMaterial ?? 'plaster_warm', spec.wallColorHex);
  const accentMat = tracker.makeMaterial(
    spec.wallMaterial ?? 'wallpaper',
    spec.accentWallColorHex ?? spec.wallColorHex,
  );
  const trimMat = tracker.makeMaterial('wood_dark', spec.trimColorHex ?? 0x533824);
  const frameMat = tracker.makeMaterial('metal', 0x2a3340);
  const brassMat = tracker.makeMaterial('brass');
  const glassMat = tracker.makeMaterial('glass');
  const switchMat = tracker.makeMaterial('plaster', 0xdedad0);

  const aoMat = tracker.trackMat(
    new THREE.MeshBasicMaterial({
      color: 0x0b0e16,
      transparent: true,
      opacity: isNight ? 0.26 : 0.18,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    }),
  );

  // Floor (top surface at y = 0)
  const floor = tracker.makeBox(w + 0.4, 0.12, d + 1.4, floorMat, false, true);
  floor.name = 'shell_floor';
  floor.position.set(0, -0.06, 0.3);
  group.add(floor);

  // Ceiling
  const ceiling = tracker.makeBox(w + 0.4, 0.12, d + 1.4, wallMat, false, false);
  ceiling.name = 'shell_ceiling';
  ceiling.position.set(0, h + 0.06, 0.3);
  group.add(ceiling);

  // Left & Right walls
  const leftWall = tracker.makeBox(wallThick, h, d + 1.2, accentMat, false, true);
  leftWall.name = 'shell_wall_left';
  leftWall.position.set(-halfW - wallThick * 0.5, h * 0.5, 0.2);
  group.add(leftWall);

  const rightWall = tracker.makeBox(wallThick, h, d + 1.2, wallMat, false, true);
  rightWall.name = 'shell_wall_right';
  rightWall.position.set(halfW + wallThick * 0.5, h * 0.5, 0.2);
  group.add(rightWall);

  // Back wall (with optional framed recessed window cutout)
  const winCount = Math.max(0, Math.min(2, spec.windowCount ?? 1));
  if (winCount === 0) {
    const backWall = tracker.makeBox(w + 0.4, h, wallThick, wallMat, false, true);
    backWall.name = 'shell_wall_back';
    backWall.position.set(0, h * 0.5, backZ - wallThick * 0.5);
    group.add(backWall);
  } else {
    const winW = winCount === 2 ? Math.min(1.4, w * 0.24) : Math.min(2.05, w * 0.34);
    const winBotY = 0.92;
    const winTopY = Math.min(h - 0.35, 2.55);
    const winH = Math.max(0.9, winTopY - winBotY);
    const winCenterY = (winBotY + winTopY) * 0.5;
    const centers = winCount === 2 ? [-w * 0.22, w * 0.22] : [0];

    const botBand = tracker.makeBox(w + 0.4, winBotY, wallThick, wallMat, false, true);
    botBand.position.set(0, winBotY * 0.5, backZ - wallThick * 0.5);
    const topBandH = Math.max(0.2, h - winTopY);
    const topBand = tracker.makeBox(w + 0.4, topBandH, wallThick, wallMat, false, true);
    topBand.position.set(0, winTopY + topBandH * 0.5, backZ - wallThick * 0.5);
    group.add(botBand, topBand);

    const gaps: Array<[number, number]> = [];
    let cursor = -halfW - 0.2;
    for (const cx of centers) {
      const leftEdge = cx - winW * 0.5;
      const rightEdge = cx + winW * 0.5;
      if (leftEdge > cursor) gaps.push([cursor, leftEdge]);
      cursor = rightEdge;
    }
    if (cursor < halfW + 0.2) gaps.push([cursor, halfW + 0.2]);

    for (const [x0, x1] of gaps) {
      const segW = x1 - x0;
      const seg = tracker.makeBox(segW, winH, wallThick, wallMat, false, true);
      seg.position.set((x0 + x1) * 0.5, winCenterY, backZ - wallThick * 0.5);
      group.add(seg);
    }

    const skyColor = spec.skyColorHex ?? (isNight ? 0x101c36 : 0xb8d4eb);
    const skyCard = tracker.makeBox(
      w + 2.0,
      h + 1.0,
      0.08,
      tracker.trackMat(new THREE.MeshBasicMaterial({ color: skyColor, fog: false })),
      false,
      false,
    );
    skyCard.name = 'window_sky_backdrop';
    skyCard.position.set(0, h * 0.5, backZ - 2.2);
    group.add(skyCard);

    for (let i = 0; i < centers.length; i += 1) {
      const cx = centers[i]!;
      const winGroup = new THREE.Group();
      winGroup.name = i === 0 ? 'wall_window' : `wall_window_${i + 1}`;
      const ft = 0.07;
      const top = tracker.makeBeveledBox(winW + ft * 2, ft, 0.24, frameMat, 0.012, true, true);
      top.position.set(cx, winTopY + ft * 0.5, backZ - 0.08);
      const bot = tracker.makeBeveledBox(winW + ft * 2, ft, 0.24, frameMat, 0.012, true, true);
      bot.position.set(cx, winBotY - ft * 0.5, backZ - 0.08);
      const lf = tracker.makeBeveledBox(ft, winH, 0.24, frameMat, 0.012, true, true);
      lf.position.set(cx - winW * 0.5 - ft * 0.5, winCenterY, backZ - 0.08);
      const rf = tracker.makeBeveledBox(ft, winH, 0.24, frameMat, 0.012, true, true);
      rf.position.set(cx + winW * 0.5 + ft * 0.5, winCenterY, backZ - 0.08);
      const mullionV = tracker.makeBox(0.04, winH, 0.1, frameMat, false, true);
      mullionV.position.set(cx, winCenterY, backZ - 0.09);
      const mullionH = tracker.makeBox(winW, 0.036, 0.09, frameMat, false, true);
      mullionH.position.set(cx, winCenterY + 0.08, backZ - 0.09);
      const sill = tracker.makeBeveledBox(winW + 0.26, 0.065, 0.3, trimMat, 0.014, true, true);
      sill.position.set(cx, winBotY - 0.045, backZ - 0.01);
      const pane = tracker.makeBox(winW - 0.04, winH - 0.04, 0.02, glassMat, false, false);
      pane.position.set(cx, winCenterY, backZ - 0.09);
      winGroup.add(top, bot, lf, rf, mullionV, mullionH, sill, pane);

      // Subtle window spill light (moonlight blue at night, daylight bounce in day)
      const spill = new THREE.PointLight(
        isNight ? 0x6f8cff : 0xfff0d4,
        isNight ? 1.8 : 1.35,
        7.5,
        2,
      );
      spill.name = `window_spill_light_${i + 1}`;
      spill.position.set(cx, winCenterY, backZ + 0.45);
      winGroup.add(spill);

      group.add(winGroup);
    }
  }

  // Standard 2.1m x 0.9m panelled door with frame, threshold & brass handle + wall switch
  if (spec.hasDoor !== false) {
    const doorGroup = new THREE.Group();
    doorGroup.name = 'shell_door';
    const doorZ = backZ + 1.2;
    const doorFrame = tracker.makeBeveledBox(0.09, 2.18, 1.04, trimMat, 0.014, true, true);
    doorFrame.position.set(-halfW + 0.02, 1.09, doorZ);
    const doorLeaf = tracker.makeBeveledBox(0.055, 2.08, 0.88, tracker.makeMaterial('wood', 0x7b5434), 0.012, true, true);
    doorLeaf.position.set(-halfW + 0.045, 1.04, doorZ);
    // Recessed decorative panels on door
    const upperPanel = tracker.makeBox(0.02, 0.72, 0.62, trimMat, false, true);
    upperPanel.position.set(-halfW + 0.074, 1.48, doorZ);
    const lowerPanel = tracker.makeBox(0.02, 0.66, 0.62, trimMat, false, true);
    lowerPanel.position.set(-halfW + 0.074, 0.56, doorZ);
    const threshold = tracker.makeBox(0.14, 0.024, 0.98, trimMat, false, true);
    threshold.position.set(-halfW + 0.04, 0.012, doorZ);
    const knob = tracker.makeSphere(0.032, 8, 8, brassMat, false, false);
    knob.position.set(-halfW + 0.1, 1.0, doorZ + 0.34);

    // Wall light switch beside door + baseboard power outlet
    const lightSwitch = tracker.makeBox(0.018, 0.11, 0.075, switchMat, false, true);
    lightSwitch.position.set(-halfW + 0.01, 1.24, doorZ + 0.68);
    const outlet = tracker.makeBox(0.018, 0.075, 0.11, switchMat, false, true);
    outlet.position.set(halfW - 0.01, 0.32, backZ + 1.35);

    doorGroup.add(doorFrame, doorLeaf, upperPanel, lowerPanel, threshold, knob, lightSwitch, outlet);
    group.add(doorGroup);
  }

  // Baseboards + Crown molding (floor & ceiling architectural trim)
  const crownH = 0.11;
  const baseBack = tracker.makeBeveledBox(w, baseboardH, 0.055, trimMat, 0.01, false, true);
  baseBack.position.set(0, baseboardH * 0.5, backZ + 0.028);
  const baseLeft = tracker.makeBeveledBox(0.055, baseboardH, d + 0.9, trimMat, 0.01, false, true);
  baseLeft.position.set(-halfW + 0.028, baseboardH * 0.5, 0.2);
  const baseRight = tracker.makeBeveledBox(0.055, baseboardH, d + 0.9, trimMat, 0.01, false, true);
  baseRight.position.set(halfW - 0.028, baseboardH * 0.5, 0.2);

  const crownBack = tracker.makeBeveledBox(w, crownH, 0.07, trimMat, 0.012, false, false);
  crownBack.position.set(0, h - crownH * 0.5, backZ + 0.035);
  const crownLeft = tracker.makeBeveledBox(0.07, crownH, d + 0.9, trimMat, 0.012, false, false);
  crownLeft.position.set(-halfW + 0.035, h - crownH * 0.5, 0.2);
  const crownRight = tracker.makeBeveledBox(0.07, crownH, d + 0.9, trimMat, 0.012, false, false);
  crownRight.position.set(halfW - 0.035, h - crownH * 0.5, 0.2);
  group.add(baseBack, baseLeft, baseRight, crownBack, crownLeft, crownRight);

  // Floor-wall & corner contact AO strips
  const aoBack = new THREE.Mesh(tracker.trackGeo(new THREE.PlaneGeometry(w, 0.36)), aoMat);
  aoBack.name = 'ao_strip_back';
  aoBack.rotation.x = -Math.PI / 2;
  aoBack.position.set(0, 0.004, backZ + 0.18);
  aoBack.userData.isAoStrip = true;

  const aoLeft = new THREE.Mesh(tracker.trackGeo(new THREE.PlaneGeometry(0.32, d + 0.6)), aoMat);
  aoLeft.name = 'ao_strip_left';
  aoLeft.rotation.x = -Math.PI / 2;
  aoLeft.position.set(-halfW + 0.16, 0.004, 0.1);
  aoLeft.userData.isAoStrip = true;

  const aoRight = new THREE.Mesh(tracker.trackGeo(new THREE.PlaneGeometry(0.32, d + 0.6)), aoMat);
  aoRight.name = 'ao_strip_right';
  aoRight.rotation.x = -Math.PI / 2;
  aoRight.position.set(halfW - 0.16, 0.004, 0.1);
  aoRight.userData.isAoStrip = true;

  // Vertical corner crease AO strips
  const cornerL = new THREE.Mesh(tracker.trackGeo(new THREE.PlaneGeometry(0.28, h)), aoMat);
  cornerL.name = 'ao_corner_left';
  cornerL.position.set(-halfW + 0.1, h * 0.5, backZ + 0.1);
  cornerL.rotation.y = Math.PI * 0.25;
  cornerL.userData.isAoStrip = true;

  const cornerR = new THREE.Mesh(tracker.trackGeo(new THREE.PlaneGeometry(0.28, h)), aoMat);
  cornerR.name = 'ao_corner_right';
  cornerR.position.set(halfW - 0.1, h * 0.5, backZ + 0.1);
  cornerR.rotation.y = -Math.PI * 0.25;
  cornerR.userData.isAoStrip = true;
  group.add(aoBack, aoLeft, aoRight, cornerL, cornerR);

  // Built-in practical ceiling pendant lamp fixture with real decay=2 PointLight + emissive halo
  if (spec.hasPracticalFixture !== false) {
    const fixture = new THREE.Group();
    fixture.name = 'shell_practical_pendant';
    const cordH = Math.min(0.55, Math.max(0.28, h - 2.35));
    const cord = tracker.makeCyl(0.01, 0.01, cordH, 6, frameMat, false, false);
    cord.position.set(0.35, h - cordH * 0.5, backZ * 0.28);
    const shade = tracker.makeCyl(0.09, 0.24, 0.16, 14, brassMat, false, false);
    shade.position.set(0.35, h - cordH - 0.06, backZ * 0.28);
    const bulbMat = tracker.makeMaterial('emissive_warm');
    const bulb = tracker.makeSphere(0.075, 10, 8, bulbMat, false, false);
    bulb.position.set(0.35, h - cordH - 0.13, backZ * 0.28);
    fixture.add(cord, shade, bulb);

    const lampLight = new THREE.PointLight(0xffb46b, isNight ? 5.6 : 1.9, 9.5, 2);
    lampLight.name = 'shell_practical_light';
    lampLight.position.set(0.35, h - cordH - 0.2, backZ * 0.28);
    fixture.add(lampLight);

    if (isNight) {
      const haloMat = tracker.trackMat(
        new THREE.SpriteMaterial({
          map: getPracticalGlowHaloTexture('#ffb46b'),
          transparent: true,
          opacity: 0.52,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
          fog: false,
        }),
      );
      const halo = new THREE.Sprite(haloMat);
      halo.position.copy(bulb.position);
      halo.scale.set(1.15, 1.15, 1);
      fixture.add(halo);
    }

    group.add(fixture);
  }

  return group;
}
