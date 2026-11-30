import * as THREE from 'three';
import { createBeachBenchNpcs } from './BeachNpcs';

export interface BeachSceneHandle {
  group: THREE.Group;
  update: (elapsed: number, delta?: number) => void;
  triggerSeagulls: () => void;
  dispose: () => void;
}

/* ─── Istanbul golden-hour sky gradient ─── */
function createSunsetSkyTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 64;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createLinearGradient(0, 0, 0, 512);
  // Deep navy zenith → violet → magenta → burnt orange → gold horizon
  grad.addColorStop(0.0, '#0c0d2b');
  grad.addColorStop(0.18, '#1a1544');
  grad.addColorStop(0.36, '#3b1660');
  grad.addColorStop(0.52, '#8b1a4a');
  grad.addColorStop(0.65, '#c2412b');
  grad.addColorStop(0.78, '#e97316');
  grad.addColorStop(0.88, '#f9a825');
  grad.addColorStop(0.95, '#fce588');
  grad.addColorStop(1.0, '#fffde7');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 64, 512);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/* ─── Bosphorus water color gradient texture ─── */
function createSeaGradientTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 4;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createLinearGradient(0, 0, 0, 128);
  grad.addColorStop(0.0, '#0a3d5c'); // deep far water
  grad.addColorStop(0.3, '#0c5272');
  grad.addColorStop(0.6, '#0e6b8a');
  grad.addColorStop(0.85, '#1a8aaa');
  grad.addColorStop(1.0, '#3ea8c4'); // near shore lighter teal
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 4, 128);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/* ─── Promenade cobblestone texture ─── */
function createCobblestoneTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 64;
  canvas.height = 64;
  const ctx = canvas.getContext('2d')!;
  const colors = ['#6b7280', '#78716c', '#71717a', '#64748b', '#57534e'];
  for (let y = 0; y < 64; y += 8) {
    const offset = ((y / 8) % 2) * 4;
    for (let x = 0; x < 64; x += 8) {
      ctx.fillStyle = colors[((x + y * 3) >>> 0) % colors.length];
      ctx.fillRect(x + offset, y, 7, 7);
      ctx.fillStyle = '#4b5563';
      ctx.fillRect(x + offset + 7, y, 1, 8);
      ctx.fillRect(x + offset, y + 7, 8, 1);
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(18, 3);
  tex.magFilter = THREE.NearestFilter;
  tex.minFilter = THREE.NearestFilter;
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
  const disposables: THREE.Texture[] = [];

  /* ═══════════════════════════════════════════════
   *  1. ISTANBUL GOLDEN-HOUR LIGHTING
   * ═══════════════════════════════════════════════ */
  const ambient = new THREE.AmbientLight(0xffedd5, 0.85);
  group.add(ambient);

  // Warm sky + cool ground bounce
  const hemi = new THREE.HemisphereLight(0xffa726, 0x1565c0, 1.2);
  group.add(hemi);

  // Main sun directional (orange cast from low horizon)
  const sunLight = new THREE.DirectionalLight(0xff8f00, 2.0);
  sunLight.position.set(6, 8, -28);
  sunLight.castShadow = true;
  sunLight.shadow.mapSize.set(2048, 2048);
  sunLight.shadow.camera.left = -32;
  sunLight.shadow.camera.right = 32;
  sunLight.shadow.camera.top = 20;
  sunLight.shadow.camera.bottom = -8;
  sunLight.shadow.camera.near = 1;
  sunLight.shadow.camera.far = 60;
  group.add(sunLight);

  // Warm fill from behind (back-lit golden rim)
  const backFill = new THREE.DirectionalLight(0xffcc80, 0.45);
  backFill.position.set(-4, 5, 12);
  group.add(backFill);

  // Street lamp warm pools (wider spread)
  for (const lx of [-7.5, 0, 7.5]) {
    const lampLight = new THREE.PointLight(0xfde047, 2.8, 14, 1);
    lampLight.position.set(lx, 3.4, 0.5);
    group.add(lampLight);
  }

  // Kız Kulesi warm beacon glow
  const towerLight = new THREE.PointLight(0xfbbf24, 5.5, 22, 1);
  towerLight.position.set(6.5, 5.6, -22);
  group.add(towerLight);

  /* ═══════════════════════════════════════════════
   *  2. SKY DOME + SUN + GLOW + CLOUDS
   * ═══════════════════════════════════════════════ */
  const skyTex = createSunsetSkyTexture();
  disposables.push(skyTex);
  const sky = new THREE.Mesh(
    new THREE.SphereGeometry(80, 32, 20),
    new THREE.MeshBasicMaterial({ map: skyTex, side: THREE.BackSide })
  );
  group.add(sky);

  // Large low sun (Istanbul sunset hugs the horizon)
  const sun = new THREE.Mesh(
    new THREE.CircleGeometry(5.8, 32),
    new THREE.MeshBasicMaterial({ color: 0xfff9c4 })
  );
  sun.position.set(2.5, 4.2, -52);
  group.add(sun);

  // Inner bright halo
  const sunHalo1 = new THREE.Mesh(
    new THREE.CircleGeometry(8.5, 32),
    new THREE.MeshBasicMaterial({ color: 0xffcc80, transparent: true, opacity: 0.42 })
  );
  sunHalo1.position.set(2.5, 4.2, -52.3);
  group.add(sunHalo1);

  // Outer soft bloom
  const sunHalo2 = new THREE.Mesh(
    new THREE.CircleGeometry(13, 32),
    new THREE.MeshBasicMaterial({ color: 0xff8a65, transparent: true, opacity: 0.18 })
  );
  sunHalo2.position.set(2.5, 4.2, -52.5);
  group.add(sunHalo2);

  // Atmospheric lens flare streaks (horizontal)
  const flareMat = new THREE.MeshBasicMaterial({ color: 0xfff176, transparent: true, opacity: 0.12 });
  const flare = new THREE.Mesh(new THREE.PlaneGeometry(28, 1.2), flareMat);
  flare.position.set(2.5, 4.2, -51.8);
  group.add(flare);

  // Sunset-lit wispy clouds (more realistic Istanbul sky)
  const cloudDefs: Array<[number, number, number, number, number]> = [
    [-22, 14, -44, 1.6, 0xffab91],
    [-8, 16, -48, 1.1, 0xffd54f],
    [14, 13, -46, 1.3, 0xffcc80],
    [24, 15, -50, 0.9, 0xffab91],
    [-30, 11, -42, 1.0, 0xef9a9a],
    [4, 17, -51, 0.8, 0xffe082],
    [-16, 9.5, -38, 1.4, 0xffcc80],
    [18, 10, -40, 1.2, 0xffa726],
  ];
  for (const [cx, cy, cz, cs, cc] of cloudDefs) {
    const cloud = new THREE.Group();
    const cMat = new THREE.MeshBasicMaterial({ color: cc, transparent: true, opacity: 0.5 });
    for (let k = 0; k < 4; k++) {
      const puff = new THREE.Mesh(new THREE.BoxGeometry((2.4 + k * 0.6) * cs, (0.5 + (k === 1 ? 0.3 : 0)) * cs, 0.8), cMat);
      puff.position.set((k - 1.5) * 1.6 * cs, (k === 1 ? 0.3 : k === 2 ? 0.1 : 0) * cs, (k % 2) * 0.4);
      cloud.add(puff);
    }
    cloud.position.set(cx, cy, cz);
    group.add(cloud);
  }

  /* ═══════════════════════════════════════════════
   *  3. BOSPHORUS WATER (teal, animated, sun path)
   * ═══════════════════════════════════════════════ */
  const seaGeo = new THREE.PlaneGeometry(140, 72, 56, 36);
  seaGeo.rotateX(-Math.PI / 2);
  const seaBasePos = new Float32Array(seaGeo.attributes.position.array);
  const seaTex = createSeaGradientTexture();
  disposables.push(seaTex);
  const sea = new THREE.Mesh(
    seaGeo,
    new THREE.MeshPhongMaterial({
      color: 0x0c5272,
      specular: 0xffa726,
      shininess: 65,
      flatShading: true,
      transparent: true,
      opacity: 0.92,
    })
  );
  sea.position.set(0, -0.35, -34);
  sea.receiveShadow = true;
  group.add(sea);

  // Sun reflection path on water (wider, golden)
  const shimmerStrips: THREE.Mesh[] = [];
  for (let i = 0; i < 12; i++) {
    const w = 5.8 - i * 0.28;
    const strip = new THREE.Mesh(
      new THREE.PlaneGeometry(w, 1.6),
      new THREE.MeshBasicMaterial({ color: i < 4 ? 0xfff176 : 0xffcc80, transparent: true, opacity: 0.32 })
    );
    strip.rotation.x = -Math.PI / 2;
    strip.position.set(2.5, -0.24, -5.5 - i * 3.2);
    group.add(strip);
    shimmerStrips.push(strip);
  }

  // Multiple shore foam lines
  for (let fi = 0; fi < 3; fi++) {
    const foam = new THREE.Mesh(
      new THREE.PlaneGeometry(100, 0.4 + fi * 0.15),
      new THREE.MeshBasicMaterial({
        color: fi === 0 ? 0xffffff : 0xe0f2fe,
        transparent: true,
        opacity: 0.55 - fi * 0.12,
      })
    );
    foam.rotation.x = -Math.PI / 2;
    foam.position.set(0, -0.19 + fi * 0.01, -2.2 - fi * 0.5);
    group.add(foam);
  }

  /* ═══════════════════════════════════════════════
   *  4. GROUND: sandy shore + cobblestone promenade + road
   * ═══════════════════════════════════════════════ */
  // Sandy beach strip
  const sand = new THREE.Mesh(
    new THREE.PlaneGeometry(120, 8),
    new THREE.MeshLambertMaterial({ color: 0xe8c880 })
  );
  sand.rotation.x = -Math.PI / 2;
  sand.position.set(0, -0.03, -0.5);
  sand.receiveShadow = true;
  group.add(sand);

  // Cobblestone promenade walkway
  const cobbleTex = createCobblestoneTexture();
  disposables.push(cobbleTex);
  const walkway = new THREE.Mesh(
    new THREE.BoxGeometry(90, 0.26, 5.6),
    new THREE.MeshLambertMaterial({ map: cobbleTex })
  );
  walkway.position.set(0, 0.04, 0.4);
  walkway.receiveShadow = true;
  group.add(walkway);

  // Stone curbs along walkway edges
  const curbMat = new THREE.MeshLambertMaterial({ color: 0x94a3b8 });
  for (const cz of [-2.35, 3.2]) {
    const curb = new THREE.Mesh(new THREE.BoxGeometry(90, 0.14, 0.18), curbMat);
    curb.position.set(0, 0.14, cz);
    group.add(curb);
  }

  // Wider asphalt coastal road
  const road = new THREE.Mesh(
    new THREE.BoxGeometry(100, 0.14, 5.0),
    new THREE.MeshLambertMaterial({ color: 0x1e293b })
  );
  road.position.set(0, 0.01, 6.0);
  road.receiveShadow = true;
  group.add(road);

  // Road markings
  const dashMat = new THREE.MeshBasicMaterial({ color: 0xf8fafc });
  for (let dx = -48; dx <= 48; dx += 3.2) {
    const dash = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.02, 0.14), dashMat);
    dash.position.set(dx, 0.09, 6.0);
    group.add(dash);
  }

  // Narrow sidewalk between road and buildings
  const sidewalk = new THREE.Mesh(
    new THREE.BoxGeometry(100, 0.16, 2.2),
    new THREE.MeshLambertMaterial({ color: 0x78716c })
  );
  sidewalk.position.set(0, 0.02, 9.6);
  group.add(sidewalk);

  /* ═══════════════════════════════════════════════
   *  5. MASSIVE CITY SKYLINE (Istanbul Üsküdar / Beyoğlu vibe)
   * ═══════════════════════════════════════════════ */
  const bldgColors = [0x37474f, 0x3e2723, 0x455a64, 0x2c3e50, 0x424242, 0x33322e];
  const winLitMat = new THREE.MeshBasicMaterial({ color: 0xfef08a });
  const winDimMat = new THREE.MeshBasicMaterial({ color: 0xfdd835, transparent: true, opacity: 0.5 });

  // Near row of buildings (z = 11, tall, detailed windows)
  for (let i = -12; i <= 12; i++) {
    const bx = i * 3.8 + (i % 2) * 0.4;
    const bh = 4.5 + ((Math.abs(i) * 7 + 3) % 6) * 1.0;
    const bw = 3.0 + ((i * i + 2) % 3) * 0.4;
    const bd = 3.4;
    const bldg = new THREE.Mesh(
      new THREE.BoxGeometry(bw, bh, bd),
      new THREE.MeshLambertMaterial({ color: bldgColors[Math.abs(i) % bldgColors.length] })
    );
    bldg.position.set(bx, bh / 2, 12.5);
    bldg.castShadow = true;
    group.add(bldg);

    // Lit windows
    const rows = Math.floor(bh / 1.0);
    for (let r = 1; r < rows; r++) {
      for (const wx of [-0.8, -0.2, 0.4, 1.0]) {
        if ((r + Math.abs(i) + Math.round(wx * 10)) % 3 === 0) continue;
        const wMat = ((r + i) % 5 === 0) ? winDimMat : winLitMat;
        const win = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.42, 0.05), wMat);
        win.position.set(bx + wx * 0.95, r * 0.95 + 0.3, 10.78);
        group.add(win);
      }
    }

    // Rooftop water tanks (Istanbul classic)
    if (Math.abs(i) % 3 === 0) {
      const tank = new THREE.Mesh(
        new THREE.CylinderGeometry(0.3, 0.3, 0.6, 8),
        new THREE.MeshLambertMaterial({ color: 0x37474f })
      );
      tank.position.set(bx + 0.4, bh + 0.3, 12.5);
      group.add(tank);
    }
  }

  // Second row (z = 17, taller, slightly faded)
  const farBldgMat = (c: number) => new THREE.MeshLambertMaterial({ color: c, transparent: true, opacity: 0.85 });
  const farBldgColors = [0x546e7a, 0x4e342e, 0x455a64, 0x37474f];
  for (let i = -14; i <= 14; i++) {
    const bx = i * 3.6 + (i % 3) * 0.8;
    const bh = 5.5 + ((Math.abs(i) * 11 + 2) % 7) * 0.9;
    const bw = 2.8 + ((i * i) % 3) * 0.5;
    const bldg = new THREE.Mesh(
      new THREE.BoxGeometry(bw, bh, 3.0),
      farBldgMat(farBldgColors[Math.abs(i) % farBldgColors.length])
    );
    bldg.position.set(bx, bh / 2, 17.5);
    group.add(bldg);

    // Sparse lit windows on far buildings
    const rows = Math.floor(bh / 1.2);
    for (let r = 2; r < rows; r++) {
      for (const wx of [-0.6, 0.3]) {
        if ((r + i) % 4 !== 0) continue;
        const win = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.35, 0.05), winDimMat);
        win.position.set(bx + wx, r * 1.1 + 0.2, 15.98);
        group.add(win);
      }
    }
  }

  // Distant hazy skyline silhouette (z = 24, very faded)
  const hazeMat = new THREE.MeshBasicMaterial({ color: 0x546e7a, transparent: true, opacity: 0.3 });
  for (let i = -18; i <= 18; i++) {
    const bx = i * 3.2;
    const bh = 3.5 + ((Math.abs(i) * 13 + 5) % 8) * 0.7;
    const bldg = new THREE.Mesh(new THREE.BoxGeometry(2.6, bh, 2.0), hazeMat);
    bldg.position.set(bx, bh / 2, 24);
    group.add(bldg);
  }

  // Mosque silhouettes (2 mosques)
  const mosqueMat = new THREE.MeshLambertMaterial({ color: 0x455a64 });
  for (const [mx, mz, ms] of [[-12, 14, 1.0], [18, 18, 0.8]] as Array<[number, number, number]>) {
    const mosque = new THREE.Group();
    mosque.position.set(mx, 0, mz);
    const mBase = new THREE.Mesh(new THREE.BoxGeometry(5.2 * ms, 3.2 * ms, 4.2 * ms), mosqueMat);
    mBase.position.y = 1.6 * ms;
    const dome = new THREE.Mesh(new THREE.SphereGeometry(2.1 * ms, 14, 10, 0, Math.PI * 2, 0, Math.PI / 2), mosqueMat);
    dome.position.y = 3.2 * ms;
    mosque.add(mBase, dome);
    // Semi-domes
    for (const sd of [-1.6, 1.6]) {
      const semiDome = new THREE.Mesh(new THREE.SphereGeometry(1.0 * ms, 10, 8, 0, Math.PI * 2, 0, Math.PI / 2), mosqueMat);
      semiDome.position.set(sd * ms, 2.6 * ms, 0);
      mosque.add(semiDome);
    }
    for (const mmx of [-3.0, 3.0]) {
      const minaret = new THREE.Mesh(new THREE.CylinderGeometry(0.18 * ms, 0.24 * ms, 7.5 * ms, 8), mosqueMat);
      minaret.position.set(mmx * ms, 3.75 * ms, 0);
      const balcony = new THREE.Mesh(new THREE.CylinderGeometry(0.38 * ms, 0.38 * ms, 0.18 * ms, 10), mosqueMat);
      balcony.position.set(mmx * ms, 5.8 * ms, 0);
      const tip = new THREE.Mesh(new THREE.ConeGeometry(0.22 * ms, 1.1 * ms, 8), mosqueMat);
      tip.position.set(mmx * ms, 7.9 * ms, 0);
      mosque.add(minaret, balcony, tip);
    }
    group.add(mosque);
  }

  /* ═══════════════════════════════════════════════
   *  6. TRAFFIC (road + bridge)
   * ═══════════════════════════════════════════════ */
  const cars: CarItem[] = [];
  const carColors = [0xef4444, 0x3b82f6, 0xf59e0b, 0x10b981, 0xe2e8f0, 0x8b5cf6, 0xfbbf24];
  for (let i = 0; i < 6; i++) {
    const dir: 1 | -1 = i % 2 === 0 ? 1 : -1;
    const car = createLowPolyCar(carColors[i % carColors.length], dir, 1.0);
    car.position.set(-30 + i * 11, 0.08, dir === 1 ? 4.8 : 7.2);
    group.add(car);
    cars.push({ group: car, dir, speed: 4.2 + (i % 3) * 1.2, minX: -42, maxX: 42 });
  }

  /* ═══════════════════════════════════════════════
   *  7. WATERFRONT RAILING + LAMPS (longer)
   * ═══════════════════════════════════════════════ */
  const railMat = new THREE.MeshLambertMaterial({ color: 0xcbd5e1 });
  const topRail = new THREE.Mesh(new THREE.BoxGeometry(60, 0.08, 0.08), railMat);
  topRail.position.set(0, 0.95, -2.15);
  group.add(topRail);
  for (let x = -28; x <= 28; x += 2.2) {
    const post = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.95, 0.07), railMat);
    post.position.set(x, 0.48, -2.15);
    group.add(post);
  }
  // Lamps at regular intervals along the promenade
  for (let lx = -22; lx <= 22; lx += 7.5) {
    const lamp = createStreetLamp();
    lamp.position.set(lx, 0.14, -1.75);
    if (Math.round(lx / 7.5) % 2 !== 0) lamp.rotation.y = Math.PI;
    group.add(lamp);
  }

  /* ═══════════════════════════════════════════════
   *  8. KIZ KULESİ (right-center, realistic placement)
   *     Viewed from Salacak/Üsküdar, Kız Kulesi sits
   *     slightly right of center on the water
   * ═══════════════════════════════════════════════ */
  const island = new THREE.Group();
  island.position.set(6.5, -0.3, -22);

  // Rocky islet base (larger, more natural)
  const rock1 = new THREE.Mesh(
    new THREE.DodecahedronGeometry(3.4, 1),
    new THREE.MeshLambertMaterial({ color: 0x546e7a, flatShading: true })
  );
  rock1.scale.set(1.5, 0.28, 1.3);
  island.add(rock1);
  const rock2 = new THREE.Mesh(
    new THREE.DodecahedronGeometry(2.2, 1),
    new THREE.MeshLambertMaterial({ color: 0x607d8b, flatShading: true })
  );
  rock2.scale.set(1.3, 0.22, 1.1);
  rock2.position.set(1.2, 0.08, 0.6);
  island.add(rock2);

  // Fort wall base (cream/beige stone)
  const fortWall = new THREE.Mesh(
    new THREE.BoxGeometry(4.0, 1.2, 3.6),
    new THREE.MeshLambertMaterial({ color: 0xd7ccc8 })
  );
  fortWall.position.y = 0.75;
  island.add(fortWall);

  // Battlement crenellations on fort wall
  for (let ci = -1.5; ci <= 1.5; ci += 0.75) {
    const crenel = new THREE.Mesh(
      new THREE.BoxGeometry(0.3, 0.3, 3.65),
      new THREE.MeshLambertMaterial({ color: 0xd7ccc8 })
    );
    crenel.position.set(ci, 1.5, 0);
    island.add(crenel);
  }

  // Main tower body (lighter warm stone)
  const towerBase = new THREE.Mesh(
    new THREE.CylinderGeometry(0.95, 1.1, 3.6, 10),
    new THREE.MeshLambertMaterial({ color: 0xfff8e1 })
  );
  towerBase.position.y = 2.95;
  island.add(towerBase);

  // Lit tower windows (arched window effect using narrow rectangles)
  for (let wy = 2.0; wy <= 3.8; wy += 0.9) {
    for (let wa = 0; wa < 6; wa++) {
      const angle = (wa / 6) * Math.PI * 2;
      const tw = new THREE.Mesh(
        new THREE.BoxGeometry(0.22, 0.4, 0.06),
        winLitMat
      );
      tw.position.set(Math.cos(angle) * 1.0, wy, Math.sin(angle) * 1.0);
      tw.rotation.y = -angle;
      island.add(tw);
    }
  }

  // Ornate balcony ring
  const balcony = new THREE.Mesh(
    new THREE.CylinderGeometry(1.4, 1.35, 0.25, 12),
    new THREE.MeshLambertMaterial({ color: 0xbcaaa4 })
  );
  balcony.position.y = 4.8;
  island.add(balcony);

  // Balcony railing posts
  for (let ba = 0; ba < 12; ba++) {
    const angle = (ba / 12) * Math.PI * 2;
    const railPost = new THREE.Mesh(
      new THREE.BoxGeometry(0.06, 0.35, 0.06),
      new THREE.MeshLambertMaterial({ color: 0x8d6e63 })
    );
    railPost.position.set(Math.cos(angle) * 1.35, 5.1, Math.sin(angle) * 1.35);
    island.add(railPost);
  }

  // Lantern room (glowing)
  const lanternRoom = new THREE.Mesh(
    new THREE.CylinderGeometry(0.65, 0.72, 1.1, 10),
    new THREE.MeshBasicMaterial({ color: 0xfff9c4, transparent: true, opacity: 0.9 })
  );
  lanternRoom.position.y = 5.55;
  island.add(lanternRoom);

  // Lantern room glass panels glow
  const glowRing = new THREE.Mesh(
    new THREE.TorusGeometry(0.68, 0.08, 6, 12),
    new THREE.MeshBasicMaterial({ color: 0xfff176 })
  );
  glowRing.position.y = 5.55;
  glowRing.rotation.x = Math.PI / 2;
  island.add(glowRing);

  // Iconic red conical roof with golden finial
  const roof = new THREE.Mesh(
    new THREE.ConeGeometry(0.95, 1.65, 10),
    new THREE.MeshLambertMaterial({ color: 0xc62828 })
  );
  roof.position.y = 6.75;
  island.add(roof);

  const finial = new THREE.Mesh(
    new THREE.SphereGeometry(0.12, 8, 8),
    new THREE.MeshBasicMaterial({ color: 0xffd54f })
  );
  finial.position.y = 7.65;
  island.add(finial);

  // Turkish flag on pole
  const flagPole = new THREE.Mesh(
    new THREE.CylinderGeometry(0.025, 0.025, 1.6, 6),
    new THREE.MeshLambertMaterial({ color: 0x9e9e9e })
  );
  flagPole.position.set(0.5, 7.4, 0);
  const flag = new THREE.Mesh(
    new THREE.PlaneGeometry(0.6, 0.35),
    new THREE.MeshBasicMaterial({ color: 0xd32f2f, side: THREE.DoubleSide })
  );
  flag.position.set(0.82, 7.85, 0);
  island.add(flagPole, flag);

  group.add(island);

  /* ═══════════════════════════════════════════════
   *  9. BOSPHORUS BRIDGE (left side, farther, larger)
   *     From Salacak the 15 Temmuz bridge is to the LEFT
   * ═══════════════════════════════════════════════ */
  const bridge = new THREE.Group();
  bridge.position.set(-12, 0, -38);

  const bridgeSteel = new THREE.MeshLambertMaterial({ color: 0x78909c });
  const deckWidth = 1.6;

  // Long deck
  const deck = new THREE.Mesh(
    new THREE.BoxGeometry(36, 0.38, deckWidth),
    new THREE.MeshLambertMaterial({ color: 0x37474f })
  );
  deck.position.y = 3.2;
  bridge.add(deck);

  // Deck edge lights (the famous lit deck edge)
  const deckLitLeft = new THREE.Mesh(
    new THREE.BoxGeometry(35.6, 0.06, 0.08),
    new THREE.MeshBasicMaterial({ color: 0xfdd835 })
  );
  deckLitLeft.position.set(0, 3.42, deckWidth / 2);
  const deckLitRight = new THREE.Mesh(
    new THREE.BoxGeometry(35.6, 0.06, 0.08),
    new THREE.MeshBasicMaterial({ color: 0xfdd835 })
  );
  deckLitRight.position.set(0, 3.42, -deckWidth / 2);
  bridge.add(deckLitLeft, deckLitRight);

  // H-Towers (taller, proportional)
  for (const px of [-10, 10]) {
    for (const tz of [-0.55, 0.55]) {
      const leg = new THREE.Mesh(new THREE.BoxGeometry(0.36, 9.5, 0.32), bridgeSteel);
      leg.position.set(px, 4.75, tz);
      bridge.add(leg);
    }
    for (const cy of [3.0, 5.6, 8.2]) {
      const cross = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.28, 1.4), bridgeSteel);
      cross.position.set(px, cy, 0);
      bridge.add(cross);
    }
    // Red aviation beacons on top
    const beacon = new THREE.Mesh(
      new THREE.SphereGeometry(0.22, 8, 8),
      new THREE.MeshBasicMaterial({ color: 0xf44336 })
    );
    beacon.position.set(px, 9.7, 0);
    bridge.add(beacon);
  }

  // Parabolic main cables + vertical suspenders
  const cableMat = new THREE.MeshBasicMaterial({ color: 0xb0bec5 });
  const cablePoints: THREE.Vector3[] = [];
  for (let s = -17; s <= 17; s++) {
    const x = s;
    let y = 3.4;
    if (Math.abs(x) <= 10) {
      const norm = x / 10;
      y = 3.8 + norm * norm * 5.5;
    } else {
      const t = (Math.abs(x) - 10) / 7;
      y = 9.3 - t * 5.9;
    }
    cablePoints.push(new THREE.Vector3(x, y, 0));

    if (s % 2 === 0 && Math.abs(x) < 16) {
      const suspH = Math.max(0.2, y - 3.4);
      const susp = new THREE.Mesh(new THREE.BoxGeometry(0.04, suspH, 0.04), cableMat);
      susp.position.set(x, 3.4 + suspH / 2, 0);
      bridge.add(susp);
    }
  }
  for (let i = 0; i < cablePoints.length - 1; i++) {
    const a = cablePoints[i];
    const b = cablePoints[i + 1];
    const segLen = a.distanceTo(b);
    const mid = new THREE.Vector3().addVectors(a, b).multiplyScalar(0.5);
    const seg = new THREE.Mesh(new THREE.BoxGeometry(segLen, 0.08, 0.08), cableMat);
    seg.position.copy(mid);
    seg.rotation.z = Math.atan2(b.y - a.y, b.x - a.x);
    bridge.add(seg);
  }

  // Bridge traffic
  for (let i = 0; i < 5; i++) {
    const dir: 1 | -1 = i % 2 === 0 ? 1 : -1;
    const bCar = createLowPolyCar(carColors[(i + 2) % carColors.length], dir, 0.5);
    bCar.position.set(-14 + i * 7, 3.46, dir === 1 ? -0.3 : 0.3);
    bridge.add(bCar);
    cars.push({ group: bCar, dir, speed: 2.5 + (i % 2) * 0.9, minX: -17, maxX: 17 });
  }
  group.add(bridge);

  /* ═══════════════════════════════════════════════
   *  10. BENCHES (equal spacing, same line)
   *      Spacing: -7.5, 0, +7.5 — all at z=0.45, rotation.y=PI
   * ═══════════════════════════════════════════════ */
  const benchNpcs = createBeachBenchNpcs();

  const mainBench = createWoodenBench();
  mainBench.position.set(0, 0.12, 0.45);
  mainBench.rotation.y = Math.PI;
  group.add(mainBench);

  const leftBench = createWoodenBench();
  leftBench.position.set(-7.5, 0.12, 0.45);
  leftBench.rotation.y = Math.PI;
  leftBench.add(benchNpcs.leftGroup);
  group.add(leftBench);

  const rightBench = createWoodenBench();
  rightBench.position.set(7.5, 0.12, 0.45);
  rightBench.rotation.y = Math.PI;
  rightBench.add(benchNpcs.rightGroup);
  group.add(rightBench);

  // Extra empty decorative benches farther out
  for (const ex of [-15, 15, -22.5, 22.5]) {
    const extraBench = createWoodenBench();
    extraBench.position.set(ex, 0.12, 0.45);
    extraBench.rotation.y = Math.PI;
    group.add(extraBench);
  }

  /* ═══════════════════════════════════════════════
   *  11. SEAGULLS
   * ═══════════════════════════════════════════════ */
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

  for (let i = 0; i < 8; i++) {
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
      baseRadius: 4.5 + (i % 4) * 2.0,
      baseHeight: 3.2 + (i % 3) * 1.0,
      phase: i * 0.95,
    });
  }

  /* ═══════════════════════════════════════════════
   *  12. SIMIT CRUMBS
   * ═══════════════════════════════════════════════ */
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

  /* ═══════════════════════════════════════════════
   *  ANIMATION LOOP
   * ═══════════════════════════════════════════════ */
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
      // Wavy Bosphorus sea
      const posAttr = seaGeo.attributes.position as THREE.BufferAttribute;
      for (let i = 0; i < posAttr.count; i++) {
        const bx = seaBasePos[i * 3];
        const bz = seaBasePos[i * 3 + 2];
        const wave =
          Math.sin(bx * 0.18 + elapsed * 1.2) * 0.14 +
          Math.cos(bz * 0.22 + elapsed * 1.7) * 0.1 +
          Math.sin((bx + bz) * 0.12 + elapsed * 0.8) * 0.06;
        posAttr.setY(i, wave);
      }
      posAttr.needsUpdate = true;
      seaGeo.computeVertexNormals();

      // Sun reflection path shimmer
      shimmerStrips.forEach((s, idx) => {
        s.position.x = 2.5 + Math.sin(elapsed * 1.8 + idx * 0.6) * 0.5;
        (s.material as THREE.MeshBasicMaterial).opacity = 0.18 + Math.abs(Math.sin(elapsed * 2.2 + idx * 0.8)) * 0.3;
      });

      // Traffic
      for (const c of cars) {
        c.group.position.x += c.dir * c.speed * delta;
        if (c.dir === 1 && c.group.position.x > c.maxX) c.group.position.x = c.minX;
        if (c.dir === -1 && c.group.position.x < c.minX) c.group.position.x = c.maxX;
      }

      // Simit crumbs physics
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

      // Seagulls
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

        const flapAmp = Math.sin(elapsed * (swoopActive ? 13 : 7) + idx) * 0.55;
        g.leftWing.rotation.z = -flapAmp;
        g.rightWing.rotation.z = flapAmp;
      });

      // NPC idle animations
      benchNpcs.update(elapsed);
    },
    dispose() {
      benchNpcs.dispose();
      for (const tex of disposables) {
        tex.dispose();
      }
      seaGeo.dispose();
    },
  };
}
