import * as THREE from 'three';
import { createBeachBenchNpcs } from './BeachNpcs';

export interface BeachSceneHandle {
  group: THREE.Group;
  update: (elapsed: number, delta?: number) => void;
  triggerSeagulls: () => void;
  dispose: () => void;
}

function createSunsetSkyTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 32;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createLinearGradient(0, 0, 0, 256);
  grad.addColorStop(0.0, '#17153b');
  grad.addColorStop(0.4, '#4c1d95');
  grad.addColorStop(0.68, '#be185d');
  grad.addColorStop(0.86, '#f97316');
  grad.addColorStop(1.0, '#fef08a');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 32, 256);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createWoodenBench(): THREE.Group {
  const bench = new THREE.Group();
  const woodMat = new THREE.MeshLambertMaterial({ color: 0xa14d17 });
  const darkWoodMat = new THREE.MeshLambertMaterial({ color: 0x7c3610 });
  const metalMat = new THREE.MeshLambertMaterial({ color: 0x1e293b });

  for (let i = 0; i < 3; i++) {
    const slat = new THREE.Mesh(new THREE.BoxGeometry(2.22, 0.06, 0.19), i % 2 === 0 ? woodMat : darkWoodMat);
    slat.position.set(0, 0.46, -0.22 + i * 0.22);
    slat.castShadow = true;
    bench.add(slat);
  }
  for (let i = 0; i < 2; i++) {
    const backSlat = new THREE.Mesh(new THREE.BoxGeometry(2.22, 0.2, 0.07), woodMat);
    backSlat.position.set(0, 0.68 + i * 0.24, -0.32);
    backSlat.castShadow = true;
    bench.add(backSlat);
  }
  for (const lx of [-0.92, 0.92]) {
    const leg = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.46, 0.68), metalMat);
    leg.position.set(lx, 0.23, 0);
    leg.castShadow = true;
    bench.add(leg);
    const arm = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.22, 0.66), metalMat);
    arm.position.set(lx, 0.58, -0.02);
    bench.add(arm);
  }
  return bench;
}

function createStreetLamp(): THREE.Group {
  const lamp = new THREE.Group();
  const poleMat = new THREE.MeshLambertMaterial({ color: 0x1e293b });
  const post = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.09, 3.2, 8), poleMat);
  post.position.y = 1.6;
  post.castShadow = true;
  lamp.add(post);

  const arm = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.06, 0.06), poleMat);
  arm.position.set(0.24, 3.16, 0);
  lamp.add(arm);

  const bulb = new THREE.Mesh(
    new THREE.SphereGeometry(0.16, 8, 8),
    new THREE.MeshBasicMaterial({ color: 0xfef08a })
  );
  bulb.position.set(0.46, 3.04, 0);
  lamp.add(bulb);
  return lamp;
}

interface CarItem {
  group: THREE.Group;
  dir: 1 | -1;
  speed: number;
  minX: number;
  maxX: number;
}

function createLowPolyCar(colorHex: number, dir: 1 | -1, scale = 1): THREE.Group {
  const car = new THREE.Group();
  const body = new THREE.Mesh(
    new THREE.BoxGeometry(1.35 * scale, 0.44 * scale, 0.68 * scale),
    new THREE.MeshLambertMaterial({ color: colorHex })
  );
  body.position.y = 0.28 * scale;
  body.castShadow = true;
  car.add(body);

  const cabin = new THREE.Mesh(
    new THREE.BoxGeometry(0.72 * scale, 0.32 * scale, 0.58 * scale),
    new THREE.MeshLambertMaterial({ color: 0xe2e8f0 })
  );
  cabin.position.set(-0.06 * dir * scale, 0.6 * scale, 0);
  car.add(cabin);

  const wheelMat = new THREE.MeshBasicMaterial({ color: 0x0f172a });
  for (const wx of [-0.42, 0.42]) {
    for (const wz of [-0.34, 0.34]) {
      const wheel = new THREE.Mesh(new THREE.BoxGeometry(0.24 * scale, 0.24 * scale, 0.1 * scale), wheelMat);
      wheel.position.set(wx * scale, 0.14 * scale, wz * scale);
      car.add(wheel);
    }
  }

  // Headlights (front) & taillights (back)
  const frontMat = new THREE.MeshBasicMaterial({ color: 0xfef08a });
  const tailMat = new THREE.MeshBasicMaterial({ color: 0xef4444 });
  for (const lz of [-0.22, 0.22]) {
    const hl = new THREE.Mesh(new THREE.BoxGeometry(0.06 * scale, 0.12 * scale, 0.14 * scale), frontMat);
    hl.position.set(dir * 0.68 * scale, 0.3 * scale, lz * scale);
    const tl = new THREE.Mesh(new THREE.BoxGeometry(0.06 * scale, 0.12 * scale, 0.14 * scale), tailMat);
    tl.position.set(-dir * 0.68 * scale, 0.3 * scale, lz * scale);
    car.add(hl, tl);
  }

  return car;
}

export function buildBeachScene(): BeachSceneHandle {
  const group = new THREE.Group();

  // Golden sunset lighting (explicit decay = 1)
  const ambient = new THREE.AmbientLight(0xffedd5, 1.15);
  group.add(ambient);

  const hemi = new THREE.HemisphereLight(0xfdba74, 0x3b82f6, 1.15);
  group.add(hemi);

  const sunLight = new THREE.DirectionalLight(0xfb923c, 1.55);
  sunLight.position.set(8, 10, -20);
  sunLight.castShadow = true;
  sunLight.shadow.mapSize.set(1024, 1024);
  sunLight.shadow.camera.left = -16;
  sunLight.shadow.camera.right = 16;
  sunLight.shadow.camera.top = 16;
  sunLight.shadow.camera.bottom = -16;
  group.add(sunLight);

  // Warm promenade & tower lights
  const lampLightL = new THREE.PointLight(0xfde047, 3.6, 16, 1);
  lampLightL.position.set(-5.2, 3.2, 0.5);
  group.add(lampLightL);

  const lampLightR = new THREE.PointLight(0xfde047, 3.6, 16, 1);
  lampLightR.position.set(5.2, 3.2, 0.5);
  group.add(lampLightR);

  const towerLight = new THREE.PointLight(0xfbbf24, 4.8, 18, 1);
  towerLight.position.set(8.5, 4.2, -16.5);
  group.add(towerLight);

  // Sunset gradient sky dome + clouds + glowing sun
  const skyTex = createSunsetSkyTexture();
  const sky = new THREE.Mesh(
    new THREE.SphereGeometry(62, 24, 16),
    new THREE.MeshBasicMaterial({ map: skyTex, side: THREE.BackSide })
  );
  group.add(sky);

  const sun = new THREE.Mesh(
    new THREE.CircleGeometry(4.6, 28),
    new THREE.MeshBasicMaterial({ color: 0xfef08a })
  );
  sun.position.set(3.5, 6.8, -39);
  group.add(sun);

  const sunHalo = new THREE.Mesh(
    new THREE.CircleGeometry(6.8, 28),
    new THREE.MeshBasicMaterial({ color: 0xfb923c, transparent: true, opacity: 0.28 })
  );
  sunHalo.position.set(3.5, 6.8, -39.2);
  group.add(sunHalo);

  // Soft sunset clouds
  const cloudMat = new THREE.MeshBasicMaterial({ color: 0xfed7aa, transparent: true, opacity: 0.6 });
  for (const [cx, cy, cz, cs] of [
    [-16, 11, -34, 1.3],
    [15, 12.5, -35, 1.1],
    [-4, 14, -37, 0.9],
  ]) {
    const cloud = new THREE.Group();
    for (let k = 0; k < 3; k++) {
      const puff = new THREE.Mesh(new THREE.BoxGeometry(2.6 * cs, 0.7 * cs, 1.0), cloudMat);
      puff.position.set((k - 1) * 1.4 * cs, (k === 1 ? 0.35 : 0) * cs, 0);
      cloud.add(puff);
    }
    cloud.position.set(cx, cy, cz);
    group.add(cloud);
  }

  // Animated wavy sea (subdivided PlaneGeometry)
  const seaGeo = new THREE.PlaneGeometry(115, 58, 44, 28);
  seaGeo.rotateX(-Math.PI / 2);
  const seaBasePos = new Float32Array(seaGeo.attributes.position.array);
  const sea = new THREE.Mesh(
    seaGeo,
    new THREE.MeshLambertMaterial({ color: 0x0e5a8a, flatShading: true })
  );
  sea.position.set(0, -0.32, -30);
  group.add(sea);

  // Shimmering sun reflection bands on water
  const shimmerStrips: THREE.Mesh[] = [];
  for (let i = 0; i < 8; i++) {
    const strip = new THREE.Mesh(
      new THREE.PlaneGeometry(4.5 - i * 0.32, 1.3),
      new THREE.MeshBasicMaterial({ color: 0xfde047, transparent: true, opacity: 0.35 })
    );
    strip.rotation.x = -Math.PI / 2;
    strip.position.set(3.0, -0.22, -6 - i * 3.8);
    group.add(strip);
    shimmerStrips.push(strip);
  }

  // Shore foam line
  const foam = new THREE.Mesh(
    new THREE.PlaneGeometry(75, 0.7),
    new THREE.MeshBasicMaterial({ color: 0xe0f2fe, transparent: true, opacity: 0.55 })
  );
  foam.rotation.x = -Math.PI / 2;
  foam.position.set(0, -0.18, -2.35);
  group.add(foam);

  // Warm sand & stone promenade
  const sand = new THREE.Mesh(
    new THREE.PlaneGeometry(80, 10),
    new THREE.MeshLambertMaterial({ color: 0xe9c77f })
  );
  sand.rotation.x = -Math.PI / 2;
  sand.position.set(0, -0.02, 1.5);
  sand.receiveShadow = true;
  group.add(sand);

  const walkway = new THREE.Mesh(
    new THREE.BoxGeometry(34, 0.24, 5.2),
    new THREE.MeshLambertMaterial({ color: 0x64748b })
  );
  walkway.position.set(0, 0.04, 0.4);
  walkway.receiveShadow = true;
  group.add(walkway);

  // Coastal road behind benches (z = 5.4) + moving traffic
  const road = new THREE.Mesh(
    new THREE.BoxGeometry(70, 0.14, 4.4),
    new THREE.MeshLambertMaterial({ color: 0x1e293b })
  );
  road.position.set(0, 0.01, 5.4);
  road.receiveShadow = true;
  group.add(road);

  const dashMat = new THREE.MeshBasicMaterial({ color: 0xf8fafc });
  for (let dx = -30; dx <= 30; dx += 3.2) {
    const dash = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.02, 0.14), dashMat);
    dash.position.set(dx, 0.09, 5.4);
    group.add(dash);
  }

  // City skyline behind road (apartments with lit windows + mosque silhouette)
  const bldgColors = [0x334155, 0x3b2f4a, 0x475569, 0x2d3748];
  const winLitMat = new THREE.MeshBasicMaterial({ color: 0xfef08a });
  for (let i = -5; i <= 5; i++) {
    const bx = i * 4.8 + (i % 2) * 0.6;
    const bh = 3.8 + ((Math.abs(i) * 7) % 5) * 1.1;
    const bw = 3.4;
    const bldg = new THREE.Mesh(
      new THREE.BoxGeometry(bw, bh, 2.8),
      new THREE.MeshLambertMaterial({ color: bldgColors[Math.abs(i) % bldgColors.length] })
    );
    bldg.position.set(bx, bh / 2, 10.2);
    group.add(bldg);

    // Lit apartment windows facing camera (-Z)
    const rows = Math.floor(bh / 1.1);
    for (let r = 1; r < rows; r++) {
      for (const wx of [-0.9, 0, 0.9]) {
        if ((r + Math.abs(i) + Math.round(wx)) % 3 === 0) continue;
        const win = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.45, 0.05), winLitMat);
        win.position.set(bx + wx, r * 1.05, 8.78);
        group.add(win);
      }
    }
  }

  // Mosque dome & minarets in skyline
  const mosque = new THREE.Group();
  mosque.position.set(-10.5, 0, 12.2);
  const mosqueMat = new THREE.MeshLambertMaterial({ color: 0x475569 });
  const mBase = new THREE.Mesh(new THREE.BoxGeometry(4.4, 2.6, 3.6), mosqueMat);
  mBase.position.y = 1.3;
  const dome = new THREE.Mesh(new THREE.SphereGeometry(1.7, 12, 10, 0, Math.PI * 2, 0, Math.PI / 2), mosqueMat);
  dome.position.y = 2.6;
  mosque.add(mBase, dome);
  for (const mx of [-2.4, 2.4]) {
    const min = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.28, 6.2, 8), mosqueMat);
    min.position.set(mx, 3.1, 0);
    const tip = new THREE.Mesh(new THREE.ConeGeometry(0.26, 0.9, 8), mosqueMat);
    tip.position.set(mx, 6.65, 0);
    mosque.add(min, tip);
  }
  group.add(mosque);

  // Moving city road cars & bridge cars
  const cars: CarItem[] = [];
  const carColors = [0xef4444, 0x3b82f6, 0xf59e0b, 0x10b981, 0xe2e8f0];
  for (let i = 0; i < 4; i++) {
    const dir: 1 | -1 = i % 2 === 0 ? 1 : -1;
    const car = createLowPolyCar(carColors[i % carColors.length], dir, 1.0);
    car.position.set(-22 + i * 13, 0.08, dir === 1 ? 4.4 : 6.4);
    group.add(car);
    cars.push({ group: car, dir, speed: 4.5 + (i % 2) * 1.4, minX: -28, maxX: 28 });
  }

  // Waterfront railing & street lamps
  const railMat = new THREE.MeshLambertMaterial({ color: 0xcbd5e1 });
  const topRail = new THREE.Mesh(new THREE.BoxGeometry(34, 0.08, 0.08), railMat);
  topRail.position.set(0, 0.95, -2.05);
  group.add(topRail);
  for (let x = -15; x <= 15; x += 2.5) {
    const post = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.95, 0.08), railMat);
    post.position.set(x, 0.48, -2.05);
    group.add(post);
  }
  for (const lx of [-5.2, 5.2]) {
    const lamp = createStreetLamp();
    lamp.position.set(lx, 0.14, -1.75);
    if (lx > 0) lamp.rotation.y = Math.PI;
    group.add(lamp);
  }

  // Detailed Kız Kulesi (Maiden's Tower) on rocky islet
  const island = new THREE.Group();
  island.position.set(8.5, -0.25, -19.5);
  const rock = new THREE.Mesh(
    new THREE.DodecahedronGeometry(2.8, 1),
    new THREE.MeshLambertMaterial({ color: 0x475569, flatShading: true })
  );
  rock.scale.set(1.3, 0.32, 1.1);
  island.add(rock);

  const fortWall = new THREE.Mesh(
    new THREE.BoxGeometry(3.2, 0.8, 2.8),
    new THREE.MeshLambertMaterial({ color: 0xe2e8f0 })
  );
  fortWall.position.y = 0.65;
  island.add(fortWall);

  const towerBase = new THREE.Mesh(
    new THREE.BoxGeometry(1.65, 3.2, 1.65),
    new THREE.MeshLambertMaterial({ color: 0xfef3c7 })
  );
  towerBase.position.y = 2.4;
  island.add(towerBase);

  // Lit tower windows
  for (const wy of [1.8, 2.9]) {
    const tw = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.5, 1.7), winLitMat);
    tw.position.y = wy;
    island.add(tw);
  }

  const balcony = new THREE.Mesh(
    new THREE.BoxGeometry(2.05, 0.22, 2.05),
    new THREE.MeshLambertMaterial({ color: 0xd97706 })
  );
  balcony.position.y = 4.05;
  island.add(balcony);

  const lanternRoom = new THREE.Mesh(
    new THREE.CylinderGeometry(0.55, 0.6, 0.9, 8),
    new THREE.MeshBasicMaterial({ color: 0xfef08a })
  );
  lanternRoom.position.y = 4.55;
  island.add(lanternRoom);

  const roof = new THREE.Mesh(
    new THREE.ConeGeometry(0.85, 1.45, 8),
    new THREE.MeshLambertMaterial({ color: 0xdc2626 })
  );
  roof.position.y = 5.65;
  island.add(roof);
  group.add(island);

  // Detailed Bosphorus Suspension Bridge + moving bridge cars
  const bridge = new THREE.Group();
  bridge.position.set(-8.5, 0, -30);
  const bridgeSteel = new THREE.MeshLambertMaterial({ color: 0x64748b });
  const deck = new THREE.Mesh(
    new THREE.BoxGeometry(28, 0.34, 1.25),
    new THREE.MeshLambertMaterial({ color: 0x334155 })
  );
  deck.position.y = 2.8;
  bridge.add(deck);

  const deckLights = new THREE.Mesh(
    new THREE.BoxGeometry(27.6, 0.08, 1.32),
    new THREE.MeshBasicMaterial({ color: 0xfde047 })
  );
  deckLights.position.y = 3.0;
  bridge.add(deckLights);

  // H-Towers
  for (const px of [-7.5, 7.5]) {
    for (const tz of [-0.48, 0.48]) {
      const leg = new THREE.Mesh(new THREE.BoxGeometry(0.32, 7.6, 0.28), bridgeSteel);
      leg.position.set(px, 3.8, tz);
      bridge.add(leg);
    }
    for (const cy of [2.6, 4.8, 7.1]) {
      const cross = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.26, 1.2), bridgeSteel);
      cross.position.set(px, cy, 0);
      bridge.add(cross);
    }
    const beacon = new THREE.Mesh(
      new THREE.SphereGeometry(0.2, 6, 6),
      new THREE.MeshBasicMaterial({ color: 0xef4444 })
    );
    beacon.position.set(px, 7.85, 0);
    bridge.add(beacon);
  }

  // Parabolic main cables + vertical suspenders
  const cableMat = new THREE.MeshBasicMaterial({ color: 0x94a3b8 });
  const cablePoints: THREE.Vector3[] = [];
  for (let s = -13; s <= 13; s++) {
    const x = s;
    let y = 2.95;
    if (Math.abs(x) <= 7.5) {
      const norm = x / 7.5;
      y = 3.4 + norm * norm * 4.1;
    } else {
      const t = (Math.abs(x) - 7.5) / 5.5;
      y = 7.5 - t * 4.55;
    }
    cablePoints.push(new THREE.Vector3(x, y, 0));

    if (s % 2 === 0 && Math.abs(x) < 12.5) {
      const suspH = Math.max(0.2, y - 2.95);
      const susp = new THREE.Mesh(new THREE.BoxGeometry(0.05, suspH, 0.05), cableMat);
      susp.position.set(x, 2.95 + suspH / 2, 0);
      bridge.add(susp);
    }
  }
  for (let i = 0; i < cablePoints.length - 1; i++) {
    const a = cablePoints[i];
    const b = cablePoints[i + 1];
    const segLen = a.distanceTo(b);
    const mid = new THREE.Vector3().addVectors(a, b).multiplyScalar(0.5);
    const seg = new THREE.Mesh(new THREE.BoxGeometry(segLen, 0.1, 0.1), cableMat);
    seg.position.copy(mid);
    seg.rotation.z = Math.atan2(b.y - a.y, b.x - a.x);
    bridge.add(seg);
  }

  // Bridge traffic
  for (let i = 0; i < 4; i++) {
    const dir: 1 | -1 = i % 2 === 0 ? 1 : -1;
    const bCar = createLowPolyCar(carColors[(i + 2) % carColors.length], dir, 0.55);
    bCar.position.set(-10 + i * 6, 3.04, dir === 1 ? -0.25 : 0.25);
    bridge.add(bCar);
    cars.push({ group: bCar, dir, speed: 2.8 + (i % 2) * 0.8, minX: -13, maxX: 13 });
  }
  group.add(bridge);

  // Main 2-seater bench + NPC side benches (left: Arda Turan, right: Polat & Elif)
  const mainBench = createWoodenBench();
  mainBench.position.set(0, 0.12, 0.45);
  mainBench.rotation.y = Math.PI;
  group.add(mainBench);

  const benchNpcs = createBeachBenchNpcs();

  const leftBench = createWoodenBench();
  leftBench.position.set(-4.2, 0.12, 0.45);
  leftBench.rotation.y = Math.PI + 0.25;
  leftBench.add(benchNpcs.leftGroup);
  group.add(leftBench);

  const rightBench = createWoodenBench();
  rightBench.position.set(4.2, 0.12, 0.45);
  rightBench.rotation.y = Math.PI - 0.25;
  rightBench.add(benchNpcs.rightGroup);
  group.add(rightBench);

  // Detailed flapping seagulls
  interface GullRig {
    root: THREE.Group;
    leftWing: THREE.Group;
    rightWing: THREE.Group;
    baseRadius: number;
    baseHeight: number;
    phase: number;
  }
  const gulls: GullRig[] = [];
  const gullWhite = new THREE.MeshLambertMaterial({ color: 0xf8fafc });
  const gullTip = new THREE.MeshLambertMaterial({ color: 0x334155 });
  const beakMat = new THREE.MeshBasicMaterial({ color: 0xf59e0b });

  for (let i = 0; i < 6; i++) {
    const g = new THREE.Group();
    const body = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.14, 0.42), gullWhite);
    const head = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.14, 0.18), gullWhite);
    head.position.set(0, 0.08, 0.24);
    const beak = new THREE.Mesh(new THREE.ConeGeometry(0.035, 0.12, 4), beakMat);
    beak.rotation.x = Math.PI / 2;
    beak.position.set(0, 0.06, 0.36);

    const leftWing = new THREE.Group();
    leftWing.position.set(-0.08, 0.04, 0.02);
    const lwInner = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.035, 0.16), gullWhite);
    lwInner.position.x = -0.16;
    const lwTip = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.03, 0.12), gullTip);
    lwTip.position.x = -0.38;
    leftWing.add(lwInner, lwTip);

    const rightWing = new THREE.Group();
    rightWing.position.set(0.08, 0.04, 0.02);
    const rwInner = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.035, 0.16), gullWhite);
    rwInner.position.x = 0.16;
    const rwTip = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.03, 0.12), gullTip);
    rwTip.position.x = 0.38;
    rightWing.add(rwInner, rwTip);

    g.add(body, head, beak, leftWing, rightWing);
    group.add(g);
    gulls.push({
      root: g,
      leftWing,
      rightWing,
      baseRadius: 4.5 + (i % 3) * 2.2,
      baseHeight: 3.6 + (i % 3) * 0.8,
      phase: i * 1.15,
    });
  }

  // Thrown simit crumbs for "Martıya Simit At"
  interface SimitCrumb {
    mesh: THREE.Mesh;
    vx: number;
    vy: number;
    vz: number;
    age: number;
    active: boolean;
  }
  const simitCrumbs: SimitCrumb[] = [];
  const simitMat = new THREE.MeshLambertMaterial({ color: 0xd97706 });
  for (let i = 0; i < 6; i++) {
    const crumb = new THREE.Mesh(new THREE.TorusGeometry(0.09, 0.035, 6, 10), simitMat);
    crumb.rotation.x = Math.PI / 2;
    crumb.visible = false;
    group.add(crumb);
    simitCrumbs.push({ mesh: crumb, vx: 0, vy: 0, vz: 0, age: 0, active: false });
  }

  let gullBoostUntil = 0;
  let simitTargetZ = -3.4;

  return {
    group,
    triggerSeagulls() {
      gullBoostUntil = Date.now() + 4500;
      simitTargetZ = -3.2 - Math.random() * 1.2;
      simitCrumbs.forEach((c, idx) => {
        c.active = true;
        c.age = 0;
        c.mesh.visible = true;
        c.mesh.position.set((idx - 2.5) * 0.25, 0.9, 0.3);
        c.vx = (idx - 2.5) * 0.55 + (Math.random() - 0.5) * 0.4;
        c.vy = 2.9 + Math.random() * 1.1;
        c.vz = -3.0 - Math.random() * 1.0;
      });
    },
    update(elapsed: number, delta = 0.016) {
      // Gentle wavy sea vertices
      const posAttr = seaGeo.attributes.position as THREE.BufferAttribute;
      for (let i = 0; i < posAttr.count; i++) {
        const bx = seaBasePos[i * 3];
        const bz = seaBasePos[i * 3 + 2];
        const wave =
          Math.sin(bx * 0.25 + elapsed * 1.6) * 0.11 +
          Math.cos(bz * 0.35 + elapsed * 2.1) * 0.09;
        posAttr.setY(i, wave);
      }
      posAttr.needsUpdate = true;
      seaGeo.computeVertexNormals();

      // Shimmering sun strips
      shimmerStrips.forEach((s, idx) => {
        s.position.x = 3.0 + Math.sin(elapsed * 2 + idx) * 0.35;
        (s.material as THREE.MeshBasicMaterial).opacity = 0.22 + Math.abs(Math.sin(elapsed * 2.5 + idx)) * 0.28;
      });

      // Moving road & bridge cars
      for (const c of cars) {
        c.group.position.x += c.dir * c.speed * delta;
        if (c.dir === 1 && c.group.position.x > c.maxX) c.group.position.x = c.minX;
        if (c.dir === -1 && c.group.position.x < c.minX) c.group.position.x = c.maxX;
      }

      // Thrown simit crumbs physics
      simitCrumbs.forEach((c) => {
        if (!c.active) return;
        c.age += delta;
        if (c.age < 1.2) {
          c.mesh.position.x += c.vx * delta;
          c.mesh.position.y += c.vy * delta;
          c.mesh.position.z += c.vz * delta;
          c.vy -= 5.8 * delta;
          if (c.mesh.position.y < -0.18) {
            c.mesh.position.y = -0.18;
            c.vy = 0;
            c.vx = 0;
            c.vz = 0;
          }
        } else if (c.age < 4.5) {
          c.mesh.position.y = -0.18 + Math.sin(elapsed * 4 + c.age) * 0.03;
        } else {
          c.active = false;
          c.mesh.visible = false;
        }
      });

      // Seagulls swooping & flapping
      const swoopActive = Date.now() < gullBoostUntil;
      gulls.forEach((g, idx) => {
        const speed = swoopActive ? 1.45 : 0.65;
        const t = elapsed * speed + g.phase;
        const targetR = swoopActive ? 1.8 + (idx % 2) * 0.8 : g.baseRadius;
        const targetZCenter = swoopActive ? simitTargetZ : -6.5;
        const targetH = swoopActive ? 0.9 + (idx % 3) * 0.45 : g.baseHeight;

        const nx = Math.cos(t) * targetR;
        const nz = targetZCenter + Math.sin(t) * (swoopActive ? 1.6 : 3.8);
        const ny = targetH + Math.sin(elapsed * 3.5 + idx) * 0.25;

        const dx = nx - g.root.position.x;
        const dz = nz - g.root.position.z;
        if (Math.hypot(dx, dz) > 0.001) {
          g.root.rotation.y = Math.atan2(dx, dz);
        }
        g.root.position.set(nx, ny, nz);

        const flap = Math.sin(elapsed * (swoopActive ? 13 : 7) + idx) * 0.55;
        g.leftWing.rotation.z = -flap;
        g.rightWing.rotation.z = flap;
      });

      benchNpcs.update(elapsed);
    },
    dispose() {
      benchNpcs.dispose();
      skyTex.dispose();
      seaGeo.dispose();
    },
  };
}
