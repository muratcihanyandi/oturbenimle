import * as THREE from 'three';
import type { CampfireStatus, CinemaState } from '@shared/types';

export interface ScreenBounds {
  left: number;
  top: number;
  width: number;
  height: number;
  visible: boolean;
}

export interface CampfireSceneHandle {
  group: THREE.Group;
  screenSurface: THREE.Mesh;
  getScreenBounds: (camera: THREE.Camera, viewW: number, viewH: number) => ScreenBounds;
  setStatus: (status: CampfireStatus) => void;
  triggerThrowWood: () => void;
  triggerFanGrill: () => void;
  update: (elapsed: number, delta: number, cameraPos?: THREE.Vector3) => void;
  updateCinemaLabel: (cinema: CinemaState | null) => void;
  dispose: () => void;
}

function createGrassTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#183624';
  ctx.fillRect(0, 0, 128, 128);

  const shades = ['#1c3f2a', '#153020', '#214830', '#1a3a26'];
  for (let i = 0; i < 650; i++) {
    ctx.fillStyle = shades[i % shades.length];
    const x = (i * 37) % 128;
    const y = (i * 53) % 128;
    ctx.fillRect(x, y, 2, 2);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(12, 12);
  tex.magFilter = THREE.NearestFilter;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function drawScreenCanvas(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  cinema: CinemaState | null
): void {
  ctx.fillStyle = '#0d1322';
  ctx.fillRect(0, 0, w, h);

  ctx.strokeStyle = '#334155';
  ctx.lineWidth = 6;
  ctx.strokeRect(8, 8, w - 16, h - 16);

  // Red YouTube badge
  ctx.fillStyle = '#dc2626';
  ctx.beginPath();
  ctx.roundRect(w / 2 - 42, h / 2 - 68, 84, 54, 14);
  ctx.fill();

  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.moveTo(w / 2 - 11, h / 2 - 53);
  ctx.lineTo(w / 2 - 11, h / 2 - 29);
  ctx.lineTo(w / 2 + 15, h / 2 - 41);
  ctx.closePath();
  ctx.fill();

  ctx.textAlign = 'center';
  ctx.fillStyle = '#fde68a';
  ctx.font = 'bold 22px monospace';
  if (cinema) {
    ctx.fillText(`▶ ${cinema.title.slice(0, 32)}`, w / 2, h / 2 + 24);
    ctx.fillStyle = '#94a3b8';
    ctx.font = '16px monospace';
    ctx.fillText(`Başlatan: ${cinema.startedBy}`, w / 2, h / 2 + 56);
  } else {
    ctx.fillText('Dokun, YouTube linki at', w / 2, h / 2 + 24);
    ctx.fillStyle = '#cbd5e1';
    ctx.font = '17px monospace';
    ctx.fillText('beraber izleyelim', w / 2, h / 2 + 54);
  }
}

function createPineTree(scale = 1): THREE.Group {
  const tree = new THREE.Group();
  const trunk = new THREE.Mesh(
    new THREE.CylinderGeometry(0.18 * scale, 0.24 * scale, 1.45 * scale, 6),
    new THREE.MeshLambertMaterial({ color: 0x6b3e26, flatShading: true })
  );
  trunk.position.y = 0.72 * scale;
  trunk.castShadow = true;
  tree.add(trunk);

  const leafColors = [0x14532d, 0x166534, 0x15803d];
  for (let i = 0; i < 3; i++) {
    const cone = new THREE.Mesh(
      new THREE.ConeGeometry((1.55 - i * 0.35) * scale, 1.9 * scale, 7),
      new THREE.MeshLambertMaterial({ color: leafColors[i], flatShading: true })
    );
    cone.position.y = (1.9 + i * 1.15) * scale;
    cone.castShadow = true;
    tree.add(cone);
  }
  return tree;
}

function createTent(colorHex: number): THREE.Group {
  const tent = new THREE.Group();
  const bodyMat = new THREE.MeshLambertMaterial({ color: colorHex, flatShading: true });
  const trimMat = new THREE.MeshLambertMaterial({ color: 0xf8fafc, flatShading: true });
  const poleMat = new THREE.MeshLambertMaterial({ color: 0x94a3b8 });
  const darkInnerMat = new THREE.MeshBasicMaterial({ color: 0x1e1b18 });
  const lanternGlowMat = new THREE.MeshBasicMaterial({ color: 0xfbbf24 });

  // Ground tarp / mat
  const mat = new THREE.Mesh(
    new THREE.BoxGeometry(2.35, 0.06, 2.75),
    new THREE.MeshLambertMaterial({ color: 0x1e293b })
  );
  mat.position.y = 0.03;
  mat.receiveShadow = true;
  tent.add(mat);

  // Triangular prism tent body (extruded along Z)
  const shape = new THREE.Shape();
  shape.moveTo(-1.1, 0);
  shape.lineTo(1.1, 0);
  shape.lineTo(0, 1.55);
  shape.closePath();

  const bodyGeom = new THREE.ExtrudeGeometry(shape, { depth: 2.35, bevelEnabled: false });
  bodyGeom.translate(0, 0.05, -1.175);
  const body = new THREE.Mesh(bodyGeom, bodyMat);
  body.castShadow = true;
  body.receiveShadow = true;
  tent.add(body);

  // Ridge pole & front/back upright poles
  const ridgePole = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 2.55, 6), poleMat);
  ridgePole.rotation.x = Math.PI / 2;
  ridgePole.position.set(0, 1.6, 0);
  tent.add(ridgePole);

  for (const pz of [-1.2, 1.2]) {
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 1.62, 6), poleMat);
    pole.position.set(0, 0.81, pz);
    tent.add(pole);
  }

  // Front dark interior entrance + warm lantern glow inside
  const doorShape = new THREE.Shape();
  doorShape.moveTo(-0.55, 0);
  doorShape.lineTo(0.55, 0);
  doorShape.lineTo(0, 1.12);
  doorShape.closePath();
  const doorMesh = new THREE.Mesh(new THREE.ShapeGeometry(doorShape), darkInnerMat);
  doorMesh.position.set(0, 0.06, 1.185);
  tent.add(doorMesh);

  const lantern = new THREE.Mesh(new THREE.SphereGeometry(0.11, 8, 8), lanternGlowMat);
  lantern.position.set(0, 0.42, 1.17);
  tent.add(lantern);

  // Rolled-back entrance flaps
  for (const fx of [-1, 1]) {
    const flap = new THREE.Mesh(new THREE.BoxGeometry(0.2, 1.0, 0.08), trimMat);
    flap.position.set(fx * 0.46, 0.56, 1.21);
    flap.rotation.z = fx * 0.42;
    flap.castShadow = true;
    tent.add(flap);
  }

  // Corner pegs
  const pegGeo = new THREE.CylinderGeometry(0.025, 0.015, 0.22, 5);
  for (const [px, pz] of [
    [-1.25, -1.25],
    [1.25, -1.25],
    [-1.25, 1.25],
    [1.25, 1.25],
  ]) {
    const peg = new THREE.Mesh(pegGeo, poleMat);
    peg.position.set(px, 0.1, pz);
    peg.rotation.z = px < 0 ? 0.35 : -0.35;
    tent.add(peg);
  }

  return tent;
}

function createChair(): THREE.Group {
  const chair = new THREE.Group();
  const woodMat = new THREE.MeshLambertMaterial({ color: 0x8b5328 });
  const seat = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.1, 0.65), woodMat);
  seat.position.y = 0.42;
  seat.castShadow = true;
  chair.add(seat);

  const back = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.72, 0.1), woodMat);
  back.position.set(0, 0.79, -0.28);
  back.castShadow = true;
  chair.add(back);

  const legGeo = new THREE.BoxGeometry(0.08, 0.42, 0.08);
  const offsets: Array<[number, number]> = [
    [-0.27, -0.25],
    [0.27, -0.25],
    [-0.27, 0.25],
    [0.27, 0.25],
  ];
  for (const [lx, lz] of offsets) {
    const leg = new THREE.Mesh(legGeo, woodMat);
    leg.position.set(lx, 0.21, lz);
    leg.castShadow = true;
    chair.add(leg);
  }
  return chair;
}

export function buildCampfireScene(): CampfireSceneHandle {
  const group = new THREE.Group();

  // Balanced night lighting (explicit decay = 1 for Three.js r170+)
  const ambient = new THREE.AmbientLight(0x9fb8d8, 1.35);
  group.add(ambient);

  const hemi = new THREE.HemisphereLight(0x6488b8, 0x1e3f28, 1.15);
  group.add(hemi);

  const moonLight = new THREE.DirectionalLight(0xdbeafe, 0.85);
  moonLight.position.set(-10, 18, 10);
  moonLight.castShadow = true;
  moonLight.shadow.mapSize.set(1024, 1024);
  moonLight.shadow.camera.near = 1;
  moonLight.shadow.camera.far = 45;
  moonLight.shadow.camera.left = -14;
  moonLight.shadow.camera.right = 14;
  moonLight.shadow.camera.top = 14;
  moonLight.shadow.camera.bottom = -14;
  group.add(moonLight);

  const fireLight = new THREE.PointLight(0xff8c2b, 7.5, 28, 1);
  fireLight.position.set(0, 1.5, 0);
  fireLight.castShadow = true;
  fireLight.shadow.mapSize.set(512, 512);
  group.add(fireLight);

  const mangalLight = new THREE.PointLight(0xff5522, 2.8, 10, 1);
  mangalLight.position.set(-4.6, 1.1, 1.5);
  group.add(mangalLight);

  // Textured grass ground + clearing ring
  const grassTex = createGrassTexture();
  const ground = new THREE.Mesh(
    new THREE.CircleGeometry(34, 40),
    new THREE.MeshLambertMaterial({ map: grassTex })
  );
  ground.rotation.x = -Math.PI / 2;
  ground.receiveShadow = true;
  group.add(ground);

  const clearing = new THREE.Mesh(
    new THREE.CircleGeometry(4.4, 24),
    new THREE.MeshLambertMaterial({ color: 0x26291e })
  );
  clearing.rotation.x = -Math.PI / 2;
  clearing.position.y = 0.01;
  clearing.receiveShadow = true;
  group.add(clearing);

  // Stars
  const starGeo = new THREE.BufferGeometry();
  const starVerts: number[] = [];
  for (let i = 0; i < 260; i++) {
    const theta = Math.random() * Math.PI * 2;
    const phi = Math.random() * Math.PI * 0.42;
    const r = 44;
    starVerts.push(
      r * Math.sin(phi) * Math.cos(theta),
      r * Math.cos(phi) + 6,
      r * Math.sin(phi) * Math.sin(theta)
    );
  }
  starGeo.setAttribute('position', new THREE.Float32BufferAttribute(starVerts, 3));
  const stars = new THREE.Points(starGeo, new THREE.PointsMaterial({ color: 0xfef9c3, size: 0.28 }));
  group.add(stars);

  // Stone ring
  const stoneMat = new THREE.MeshLambertMaterial({ color: 0x7c8a9e, flatShading: true });
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    const stone = new THREE.Mesh(new THREE.DodecahedronGeometry(0.25, 0), stoneMat);
    stone.position.set(Math.cos(a) * 0.96, 0.14, Math.sin(a) * 0.96);
    stone.rotation.set(i * 0.4, i * 0.8, 0);
    stone.castShadow = true;
    stone.receiveShadow = true;
    group.add(stone);
  }

  // Glowing ember coal bed + crossed cylindrical logs
  const coalBed = new THREE.Mesh(
    new THREE.CircleGeometry(0.66, 12),
    new THREE.MeshBasicMaterial({ color: 0xea580c })
  );
  coalBed.rotation.x = -Math.PI / 2;
  coalBed.position.y = 0.03;
  group.add(coalBed);

  const logMat = new THREE.MeshLambertMaterial({ color: 0x5c3317, flatShading: true });
  for (let i = 0; i < 4; i++) {
    const log = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.12, 1.18, 6), logMat);
    log.position.y = 0.13;
    log.rotation.z = Math.PI / 2 - 0.12;
    log.rotation.y = (i * Math.PI) / 4;
    log.castShadow = true;
    group.add(log);
  }

  // Multi-layered tapered organic flame tongues (non-square)
  interface FlameTongue {
    mesh: THREE.Mesh;
    baseY: number;
    speed: number;
    phase: number;
    swayAmp: number;
  }
  const flames: FlameTongue[] = [];
  const flameSpecs: Array<{ r: number; h: number; x: number; z: number; color: number; opacity: number; speed: number }> = [
    { r: 0.44, h: 1.05, x: 0, z: 0, color: 0xea580c, opacity: 0.9, speed: 9.5 },
    { r: 0.34, h: 0.88, x: 0.15, z: 0.1, color: 0xf97316, opacity: 0.92, speed: 11.2 },
    { r: 0.32, h: 0.84, x: -0.16, z: 0.08, color: 0xf97316, opacity: 0.92, speed: 12.1 },
    { r: 0.3, h: 0.78, x: 0.06, z: -0.16, color: 0xfb923c, opacity: 0.88, speed: 10.4 },
    { r: 0.25, h: 0.68, x: -0.08, z: -0.1, color: 0xfacc15, opacity: 0.95, speed: 13.0 },
    { r: 0.22, h: 0.56, x: 0.05, z: 0.04, color: 0xfef08a, opacity: 0.98, speed: 14.5 },
    { r: 0.18, h: 0.42, x: 0, z: 0, color: 0xffffff, opacity: 0.85, speed: 15.2 },
  ];

  flameSpecs.forEach((spec, idx) => {
    const geom = new THREE.ConeGeometry(spec.r, spec.h, 5);
    const mat = new THREE.MeshBasicMaterial({
      color: spec.color,
      transparent: true,
      opacity: spec.opacity,
    });
    const mesh = new THREE.Mesh(geom, mat);
    const baseY = 0.18 + spec.h * 0.42;
    mesh.position.set(spec.x, baseY, spec.z);
    mesh.rotation.y = idx * 0.9;
    group.add(mesh);
    flames.push({ mesh, baseY, speed: spec.speed, phase: idx * 1.3, swayAmp: 0.12 });
  });

  // Rising glowing ember sparks
  interface Spark {
    mesh: THREE.Mesh;
    age: number;
    life: number;
    angle: number;
    radius: number;
    speedY: number;
  }
  const sparks: Spark[] = [];
  const sparkGeo = new THREE.BoxGeometry(0.055, 0.055, 0.055);
  for (let i = 0; i < 18; i++) {
    const mat = new THREE.MeshBasicMaterial({
      color: i % 2 === 0 ? 0xfacc15 : 0xf97316,
      transparent: true,
      opacity: 0.9,
    });
    const mesh = new THREE.Mesh(sparkGeo, mat);
    group.add(mesh);
    sparks.push({
      mesh,
      age: Math.random() * 2.2,
      life: 1.6 + Math.random() * 1.2,
      angle: Math.random() * Math.PI * 2,
      radius: 0.12 + Math.random() * 0.35,
      speedY: 0.75 + Math.random() * 0.75,
    });
  }

  // Animated falling log (for "Odun At")
  const fallingLog = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, 0.9, 6), logMat);
  fallingLog.rotation.z = Math.PI / 2;
  fallingLog.visible = false;
  group.add(fallingLog);

  // 8 chairs around fire
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2 - Math.PI / 2;
    const chair = createChair();
    chair.position.set(Math.cos(a) * 3.3, 0, Math.sin(a) * 3.3);
    chair.rotation.y = Math.atan2(-chair.position.x, -chair.position.z);
    group.add(chair);
  }

  // Detailed Mangal (BBQ grill with grates, skewers, coals, and rising smoke)
  const grillGroup = new THREE.Group();
  grillGroup.position.set(-4.6, 0, 1.5);
  const grillBody = new THREE.Mesh(
    new THREE.BoxGeometry(1.15, 0.3, 0.65),
    new THREE.MeshLambertMaterial({ color: 0x1e293b })
  );
  grillBody.position.y = 0.72;
  grillBody.castShadow = true;
  grillGroup.add(grillBody);

  const coalGlowMat = new THREE.MeshBasicMaterial({ color: 0xf97316 });
  const coalGlow = new THREE.Mesh(new THREE.BoxGeometry(1.0, 0.08, 0.5), coalGlowMat);
  coalGlow.position.y = 0.87;
  grillGroup.add(coalGlow);

  // Grate bars + skewers
  const grateMat = new THREE.MeshLambertMaterial({ color: 0x0f172a });
  for (let g = -0.4; g <= 0.4; g += 0.16) {
    const bar = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.03, 0.54), grateMat);
    bar.position.set(g, 0.92, 0);
    grillGroup.add(bar);
  }
  const meatMat = new THREE.MeshLambertMaterial({ color: 0x991b1b });
  for (let s = -0.32; s <= 0.32; s += 0.22) {
    const meat = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.07, 0.32), meatMat);
    meat.position.set(s, 0.95, 0);
    grillGroup.add(meat);
  }

  for (const [gx, gz] of [
    [-0.46, -0.24],
    [0.46, -0.24],
    [-0.46, 0.24],
    [0.46, 0.24],
  ]) {
    const leg = new THREE.Mesh(
      new THREE.BoxGeometry(0.08, 0.7, 0.08),
      new THREE.MeshLambertMaterial({ color: 0x334155 })
    );
    leg.position.set(gx, 0.35, gz);
    leg.castShadow = true;
    grillGroup.add(leg);
  }

  interface SmokePuff {
    mesh: THREE.Mesh;
    age: number;
    life: number;
  }
  const smokePuffs: SmokePuff[] = [];
  const smokeGeo = new THREE.DodecahedronGeometry(0.18, 0);
  for (let i = 0; i < 6; i++) {
    const smat = new THREE.MeshBasicMaterial({
      color: 0xcbd5e1,
      transparent: true,
      opacity: 0.35,
    });
    const puff = new THREE.Mesh(smokeGeo, smat);
    grillGroup.add(puff);
    smokePuffs.push({ mesh: puff, age: i * 0.45, life: 2.7 });
  }
  group.add(grillGroup);

  // Outdoor cinema screen with procedural CanvasTexture
  const screenGroup = new THREE.Group();
  screenGroup.position.set(0, 3.1, -6.4);
  const frame = new THREE.Mesh(
    new THREE.BoxGeometry(6.4, 3.6, 0.22),
    new THREE.MeshLambertMaterial({ color: 0x1e293b })
  );
  frame.castShadow = true;
  screenGroup.add(frame);

  const screenCanvas = document.createElement('canvas');
  screenCanvas.width = 512;
  screenCanvas.height = 288;
  const sctx = screenCanvas.getContext('2d')!;
  drawScreenCanvas(sctx, screenCanvas.width, screenCanvas.height, null);
  const screenTex = new THREE.CanvasTexture(screenCanvas);
  screenTex.colorSpace = THREE.SRGBColorSpace;

  const surface = new THREE.Mesh(
    new THREE.PlaneGeometry(5.9, 3.2),
    new THREE.MeshBasicMaterial({ map: screenTex })
  );
  surface.position.z = 0.12;
  screenGroup.add(surface);

  const postMat = new THREE.MeshLambertMaterial({ color: 0x475569 });
  for (const px of [-2.8, 2.8]) {
    const post = new THREE.Mesh(new THREE.BoxGeometry(0.22, 3.2, 0.22), postMat);
    post.position.set(px, -1.7, 0);
    post.castShadow = true;
    screenGroup.add(post);
  }

  group.add(screenGroup);

  // Tents & Pine Trees
  const tentColors = [0xdc2626, 0xeab308, 0x2563eb, 0x9333ea];
  const tentCoords: Array<[number, number]> = [
    [-7.5, -3.8],
    [-4.8, -7.2],
    [5.8, -6.5],
    [7.8, -2.5],
  ];
  tentCoords.forEach(([tx, tz], idx) => {
    const t = createTent(tentColors[idx % tentColors.length]);
    t.position.set(tx, 0, tz);
    t.rotation.y = Math.atan2(-tx, -tz);
    group.add(t);
  });

  const pineTrees: THREE.Group[] = [];
  for (let i = 0; i < 22; i++) {
    const a = (i / 22) * Math.PI * 2;
    const r = 11.8 + (i % 3) * 2.2;
    const pine = createPineTree(0.95 + (i % 4) * 0.22);
    pine.position.set(Math.cos(a) * r, 0, Math.sin(a) * r);
    group.add(pine);
    pineTrees.push(pine);
  }

  // Wandering cute voxel cat (facing +Z)
  const cat = new THREE.Group();
  const catFurMat = new THREE.MeshLambertMaterial({ color: 0xf59e0b });
  const catStripeMat = new THREE.MeshLambertMaterial({ color: 0xc2410c });
  const catWhiteMat = new THREE.MeshLambertMaterial({ color: 0xfef3c7 });
  const catPinkMat = new THREE.MeshLambertMaterial({ color: 0xf472b6 });
  const catEyeMat = new THREE.MeshBasicMaterial({ color: 0x0f172a });

  const catBody = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.22, 0.44), catFurMat);
  catBody.position.set(0, 0.23, 0);
  catBody.castShadow = true;
  cat.add(catBody);

  // Back tabby stripes & white chest
  for (const sz of [-0.08, 0.04]) {
    const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.25, 0.06, 0.05), catStripeMat);
    stripe.position.set(0, 0.32, sz);
    cat.add(stripe);
  }
  const catChest = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.16, 0.06), catWhiteMat);
  catChest.position.set(0, 0.2, 0.21);
  cat.add(catChest);

  // Red collar
  const collar = new THREE.Mesh(
    new THREE.BoxGeometry(0.22, 0.05, 0.22),
    new THREE.MeshLambertMaterial({ color: 0xdc2626 })
  );
  collar.position.set(0, 0.32, 0.16);
  cat.add(collar);

  // Head + muzzle + ears + eyes + nose
  const catHeadGroup = new THREE.Group();
  catHeadGroup.position.set(0, 0.42, 0.22);
  const catHead = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.21, 0.22), catFurMat);
  catHead.castShadow = true;
  catHeadGroup.add(catHead);

  const muzzle = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.08, 0.05), catWhiteMat);
  muzzle.position.set(0, -0.04, 0.11);
  catHeadGroup.add(muzzle);

  const nose = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.03, 0.02), catPinkMat);
  nose.position.set(0, -0.02, 0.14);
  catHeadGroup.add(nose);

  for (const ex of [-0.06, 0.06]) {
    const eye = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.045, 0.02), catEyeMat);
    eye.position.set(ex, 0.02, 0.11);
    catHeadGroup.add(eye);

    const ear = new THREE.Mesh(new THREE.ConeGeometry(0.05, 0.11, 4), catFurMat);
    ear.position.set(ex * 1.1, 0.15, -0.01);
    ear.rotation.y = Math.PI / 4;
    catHeadGroup.add(ear);

    const innerEar = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.05, 0.02), catPinkMat);
    innerEar.position.set(ex * 1.1, 0.14, 0.02);
    catHeadGroup.add(innerEar);
  }
  cat.add(catHeadGroup);

  // 4 walking legs with white paws
  const catLegs: THREE.Group[] = [];
  const legPositions: Array<[number, number]> = [
    [-0.08, 0.14],
    [0.08, 0.14],
    [-0.08, -0.14],
    [0.08, -0.14],
  ];
  for (const [lx, lz] of legPositions) {
    const legPivot = new THREE.Group();
    legPivot.position.set(lx, 0.14, lz);
    const legMesh = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.12, 0.07), catFurMat);
    legMesh.position.y = -0.06;
    legMesh.castShadow = true;
    const paw = new THREE.Mesh(new THREE.BoxGeometry(0.075, 0.04, 0.085), catWhiteMat);
    paw.position.set(0, -0.11, 0.01);
    legPivot.add(legMesh, paw);
    cat.add(legPivot);
    catLegs.push(legPivot);
  }

  // Swishing curved tail
  const catTailPivot = new THREE.Group();
  catTailPivot.position.set(0, 0.28, -0.22);
  const tailBase = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.24, 0.055), catFurMat);
  tailBase.position.set(0, 0.11, -0.04);
  tailBase.rotation.x = -0.35;
  const tailTip = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.07, 0.055), catWhiteMat);
  tailTip.position.set(0, 0.22, -0.08);
  catTailPivot.add(tailBase, tailTip);
  cat.add(catTailPivot);

  group.add(cat);

  let targetFireLevel = 0.65;
  let currentFireLevel = 0.65;
  let targetGrillLevel = 0.55;
  let currentGrillLevel = 0.55;
  let fireBurstUntil = 0;
  let grillBurstUntil = 0;
  let logDropStart = 0;

  const cornerVec = new THREE.Vector3();
  const corners: Array<[number, number]> = [
    [-2.95, 1.6],
    [2.95, 1.6],
    [-2.95, -1.6],
    [2.95, -1.6],
  ];

  return {
    group,
    screenSurface: surface,
    getScreenBounds(camera: THREE.Camera, viewW: number, viewH: number): ScreenBounds {
      surface.updateWorldMatrix(true, false);
      let minX = Infinity;
      let maxX = -Infinity;
      let minY = Infinity;
      let maxY = -Infinity;

      for (const [cx, cy] of corners) {
        cornerVec.set(cx, cy, 0);
        surface.localToWorld(cornerVec);
        cornerVec.project(camera);
        if (cornerVec.z > 1) {
          return { left: 0, top: 0, width: 0, height: 0, visible: false };
        }
        const sx = (cornerVec.x * 0.5 + 0.5) * viewW;
        const sy = (-cornerVec.y * 0.5 + 0.5) * viewH;
        if (sx < minX) minX = sx;
        if (sx > maxX) maxX = sx;
        if (sy < minY) minY = sy;
        if (sy > maxY) maxY = sy;
      }

      const width = maxX - minX;
      const height = maxY - minY;
      if (width < 24 || height < 18) {
        return { left: 0, top: 0, width: 0, height: 0, visible: false };
      }
      return { left: minX, top: minY, width, height, visible: true };
    },
    setStatus(status: CampfireStatus) {
      targetFireLevel = Math.max(0.08, Math.min(1.0, status.fireLevel));
      targetGrillLevel = Math.max(0.12, Math.min(1.0, status.grillLevel));
    },
    triggerThrowWood() {
      const now = Date.now();
      fireBurstUntil = now + 1800;
      logDropStart = now;
    },
    triggerFanGrill() {
      grillBurstUntil = Date.now() + 2000;
    },
    updateCinemaLabel(cinema: CinemaState | null) {
      drawScreenCanvas(sctx, screenCanvas.width, screenCanvas.height, cinema);
      screenTex.needsUpdate = true;
    },
    update(elapsed: number, delta: number, cameraPos?: THREE.Vector3) {
      if (cameraPos) {
        for (const tree of pineTrees) {
          const dx = tree.position.x - cameraPos.x;
          const dz = tree.position.z - cameraPos.z;
          // Hide any tree that gets close to the orbiting camera so it never blocks the view
          tree.visible = dx * dx + dz * dz > 4.2 * 4.2;
        }
      }
      const now = Date.now();
      // Smoothly approach server fire & grill levels (~1h gradual decay)
      targetFireLevel = Math.max(0.08, targetFireLevel - delta * 0.00026);
      targetGrillLevel = Math.max(0.12, targetGrillLevel - delta * 0.00022);
      currentFireLevel += (targetFireLevel - currentFireLevel) * Math.min(1, delta * 3.5);
      currentGrillLevel += (targetGrillLevel - currentGrillLevel) * Math.min(1, delta * 3.5);

      const fireBurst = now < fireBurstUntil ? 1.2 : 1.0;
      const grillBurst = now < grillBurstUntil ? 1.3 : 1.0;
      const flameScale = (0.14 + currentFireLevel * 1.12) * fireBurst;

      flames.forEach((f) => {
        const stretch = (0.82 + Math.sin(elapsed * f.speed + f.phase) * 0.24) * flameScale;
        const sway = Math.sin(elapsed * (f.speed * 0.6) + f.phase) * f.swayAmp;
        const widthScale = (0.38 + currentFireLevel * 0.72) * fireBurst;
        f.mesh.scale.set(widthScale * (0.95 + sway), stretch, widthScale * (0.95 - sway));
        f.mesh.position.y = 0.08 + (f.baseY - 0.08) * Math.max(0.25, flameScale * 0.9);
        f.mesh.rotation.z = sway;
      });

      const coalMat = coalBed.material as THREE.MeshBasicMaterial;
      coalMat.color.setRGB(0.38 + currentFireLevel * 0.6, 0.1 + currentFireLevel * 0.3, 0.02);

      fireLight.intensity = (0.7 + currentFireLevel * 9.2 + Math.sin(elapsed * 11) * (0.3 + currentFireLevel)) * fireBurst;
      fireLight.distance = 8 + currentFireLevel * 26;

      sparks.forEach((s) => {
        s.age += delta * (0.5 + currentFireLevel * 1.1);
        if (s.age >= s.life) {
          s.age = 0;
          s.angle = Math.random() * Math.PI * 2;
        }
        const t = s.age / s.life;
        const swirl = s.angle + t * 2.4;
        s.mesh.position.set(
          Math.cos(swirl) * s.radius * (1 + t * 0.8),
          0.25 + t * (0.8 + currentFireLevel * 2.3),
          Math.sin(swirl) * s.radius * (1 + t * 0.8)
        );
        (s.mesh.material as THREE.MeshBasicMaterial).opacity = Math.max(0, (1 - t) * Math.min(1, currentFireLevel * 1.2));
      });

      // Mangal intensity & ember glow
      const effGrill = Math.min(1.15, currentGrillLevel * grillBurst);
      mangalLight.intensity = 0.35 + effGrill * 4.4 + Math.sin(elapsed * 9) * 0.2;
      coalGlowMat.color.setRGB(0.45 + effGrill * 0.55, 0.08 + effGrill * 0.45, 0.02);

      // Falling log animation
      if (logDropStart > 0) {
        const dropElapsed = (now - logDropStart) / 650;
        if (dropElapsed < 1) {
          fallingLog.visible = true;
          fallingLog.position.set(0, 2.8 * (1 - dropElapsed * dropElapsed) + 0.2, 0);
          fallingLog.rotation.x = dropElapsed * 4;
        } else {
          fallingLog.visible = false;
          logDropStart = 0;
        }
      }

      // Mangal smoke puffs scaled by grillLevel
      smokePuffs.forEach((p, idx) => {
        p.age += delta * (0.6 + effGrill * 0.7);
        if (p.age >= p.life) p.age = 0;
        const t = p.age / p.life;
        p.mesh.position.set(Math.sin(elapsed * 1.4 + idx) * 0.16, 1.05 + t * (1.1 + effGrill * 0.9), Math.cos(elapsed + idx) * 0.12);
        const sc = (0.5 + effGrill * 0.4) + t * 1.25;
        p.mesh.scale.set(sc, sc, sc);
        (p.mesh.material as THREE.MeshBasicMaterial).opacity = Math.max(0, (0.1 + effGrill * 0.38) * (1 - t));
      });

      const catAngle = elapsed * 0.22;
      cat.position.set(Math.cos(catAngle) * 5.2, 0, Math.sin(catAngle) * 5.2);
      cat.rotation.y = Math.atan2(-Math.sin(catAngle), Math.cos(catAngle));
      const step = Math.sin(elapsed * 8) * 0.42;
      catLegs[0].rotation.x = step;
      catLegs[3].rotation.x = step;
      catLegs[1].rotation.x = -step;
      catLegs[2].rotation.x = -step;
      catTailPivot.rotation.z = Math.sin(elapsed * 4.5) * 0.28;
      catHeadGroup.rotation.y = Math.sin(elapsed * 1.8) * 0.14;
    },
    dispose() {
      grassTex.dispose();
      screenTex.dispose();
    },
  };
}
