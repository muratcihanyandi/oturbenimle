import * as THREE from 'three';
import { CSS2DObject } from 'three/examples/jsm/renderers/CSS2DRenderer.js';
import type { CinemaState } from '@shared/types';

export interface CampfireSceneHandle {
  group: THREE.Group;
  update: (elapsed: number, delta: number) => void;
  boostFire: () => void;
  updateCinemaLabel: (cinema: CinemaState | null) => void;
  dispose: () => void;
}

function createPineTree(scale = 1): THREE.Group {
  const tree = new THREE.Group();
  const trunk = new THREE.Mesh(
    new THREE.BoxGeometry(0.42 * scale, 1.4 * scale, 0.42 * scale),
    new THREE.MeshLambertMaterial({ color: 0x5c3a21 })
  );
  trunk.position.y = 0.7 * scale;
  tree.add(trunk);

  const leafColors = [0x14532d, 0x166534, 0x15803d];
  for (let i = 0; i < 3; i++) {
    const cone = new THREE.Mesh(
      new THREE.ConeGeometry((1.55 - i * 0.35) * scale, 1.9 * scale, 6),
      new THREE.MeshLambertMaterial({ color: leafColors[i] })
    );
    cone.position.y = (1.9 + i * 1.15) * scale;
    tree.add(cone);
  }
  return tree;
}

function createTent(colorHex: number): THREE.Group {
  const tent = new THREE.Group();
  const body = new THREE.Mesh(
    new THREE.ConeGeometry(1.55, 1.75, 4),
    new THREE.MeshLambertMaterial({ color: colorHex })
  );
  body.position.y = 0.87;
  body.rotation.y = Math.PI / 4;
  tent.add(body);
  return tent;
}

function createChair(): THREE.Group {
  const chair = new THREE.Group();
  const woodMat = new THREE.MeshLambertMaterial({ color: 0x7c4a26 });
  const seat = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.1, 0.65), woodMat);
  seat.position.y = 0.42;
  chair.add(seat);

  const back = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.7, 0.1), woodMat);
  back.position.set(0, 0.78, -0.28);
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
    chair.add(leg);
  }
  return chair;
}

export function buildCampfireScene(onClickCinema: () => void): CampfireSceneHandle {
  const group = new THREE.Group();

  // Night forest atmosphere
  const ambient = new THREE.AmbientLight(0x334155, 1.35);
  group.add(ambient);

  const moonLight = new THREE.DirectionalLight(0x93c5fd, 0.55);
  moonLight.position.set(-10, 18, -12);
  group.add(moonLight);

  const fireLight = new THREE.PointLight(0xf97316, 4.5, 22);
  fireLight.position.set(0, 1.4, 0);
  group.add(fireLight);

  // Ground
  const ground = new THREE.Mesh(
    new THREE.CircleGeometry(32, 32),
    new THREE.MeshLambertMaterial({ color: 0x162a20 })
  );
  ground.rotation.x = -Math.PI / 2;
  group.add(ground);

  // Stars
  const starGeo = new THREE.BufferGeometry();
  const starVerts: number[] = [];
  for (let i = 0; i < 240; i++) {
    const theta = Math.random() * Math.PI * 2;
    const phi = Math.random() * Math.PI * 0.42;
    const r = 42;
    starVerts.push(
      r * Math.sin(phi) * Math.cos(theta),
      r * Math.cos(phi) + 6,
      r * Math.sin(phi) * Math.sin(theta)
    );
  }
  starGeo.setAttribute('position', new THREE.Float32BufferAttribute(starVerts, 3));
  const stars = new THREE.Points(starGeo, new THREE.PointsMaterial({ color: 0xf8fafc, size: 0.25 }));
  group.add(stars);

  // Stone ring + logs
  const stoneMat = new THREE.MeshLambertMaterial({ color: 0x64748b });
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    const stone = new THREE.Mesh(new THREE.DodecahedronGeometry(0.24, 0), stoneMat);
    stone.position.set(Math.cos(a) * 0.95, 0.14, Math.sin(a) * 0.95);
    group.add(stone);
  }

  const logMat = new THREE.MeshLambertMaterial({ color: 0x5c3317 });
  for (let i = 0; i < 3; i++) {
    const log = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.22, 1.1), logMat);
    log.position.y = 0.14;
    log.rotation.y = (i * Math.PI) / 3;
    group.add(log);
  }

  // Voxel flames
  const flameOuter = new THREE.Mesh(
    new THREE.BoxGeometry(0.55, 0.95, 0.55),
    new THREE.MeshBasicMaterial({ color: 0xea580c })
  );
  flameOuter.position.y = 0.6;
  group.add(flameOuter);

  const flameInner = new THREE.Mesh(
    new THREE.BoxGeometry(0.34, 0.65, 0.34),
    new THREE.MeshBasicMaterial({ color: 0xfacc15 })
  );
  flameInner.position.y = 0.52;
  group.add(flameInner);

  // 8 chairs around fire
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2 - Math.PI / 2;
    const chair = createChair();
    chair.position.set(Math.cos(a) * 3.3, 0, Math.sin(a) * 3.3);
    chair.rotation.y = Math.atan2(-chair.position.x, -chair.position.z);
    group.add(chair);
  }

  // Mangal (BBQ grill)
  const grillGroup = new THREE.Group();
  grillGroup.position.set(-4.6, 0, 1.5);
  const grillBody = new THREE.Mesh(
    new THREE.BoxGeometry(1.1, 0.3, 0.6),
    new THREE.MeshLambertMaterial({ color: 0x334155 })
  );
  grillBody.position.y = 0.72;
  grillGroup.add(grillBody);
  const coalGlow = new THREE.Mesh(
    new THREE.BoxGeometry(0.95, 0.08, 0.45),
    new THREE.MeshBasicMaterial({ color: 0xef4444 })
  );
  coalGlow.position.y = 0.88;
  grillGroup.add(coalGlow);
  for (const [gx, gz] of [
    [-0.45, -0.22],
    [0.45, -0.22],
    [-0.45, 0.22],
    [0.45, 0.22],
  ]) {
    const leg = new THREE.Mesh(
      new THREE.BoxGeometry(0.08, 0.7, 0.08),
      new THREE.MeshLambertMaterial({ color: 0x1e293b })
    );
    leg.position.set(gx, 0.35, gz);
    grillGroup.add(leg);
  }
  group.add(grillGroup);

  // Outdoor cinema screen
  const screenGroup = new THREE.Group();
  screenGroup.position.set(0, 3.1, -6.4);
  const frame = new THREE.Mesh(
    new THREE.BoxGeometry(6.4, 3.6, 0.22),
    new THREE.MeshLambertMaterial({ color: 0x1e293b })
  );
  screenGroup.add(frame);
  const surface = new THREE.Mesh(
    new THREE.PlaneGeometry(5.9, 3.2),
    new THREE.MeshBasicMaterial({ color: 0x0b1020 })
  );
  surface.position.z = 0.12;
  screenGroup.add(surface);

  const postMat = new THREE.MeshLambertMaterial({ color: 0x475569 });
  for (const px of [-2.8, 2.8]) {
    const post = new THREE.Mesh(new THREE.BoxGeometry(0.22, 3.2, 0.22), postMat);
    post.position.set(px, -1.7, 0);
    screenGroup.add(post);
  }

  const cinemaBtn = document.createElement('button');
  cinemaBtn.type = 'button';
  cinemaBtn.className = 'cinema-prompt-badge';
  cinemaBtn.textContent = '🎬 Dokun, YouTube linki at / beraber izleyelim';
  cinemaBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    onClickCinema();
  });
  const cinemaLabel = new CSS2DObject(cinemaBtn);
  cinemaLabel.position.set(0, 0, 0.2);
  screenGroup.add(cinemaLabel);
  group.add(screenGroup);

  // Tents & Pine Trees
  const tentColors = [0xdc2626, 0xeab308, 0x2563eb, 0x9333ea];
  const tentCoords: Array<[number, number, number]> = [
    [-7.5, -3.8, 0.6],
    [-4.8, -7.2, 0.2],
    [5.8, -6.5, -0.4],
    [7.8, -2.5, -0.9],
  ];
  tentCoords.forEach(([tx, tz, ry], idx) => {
    const t = createTent(tentColors[idx % tentColors.length]);
    t.position.set(tx, 0, tz);
    t.rotation.y = ry;
    group.add(t);
  });

  for (let i = 0; i < 22; i++) {
    const a = (i / 22) * Math.PI * 2;
    const r = 9.2 + (i % 3) * 2.1;
    const pine = createPineTree(0.95 + (i % 4) * 0.22);
    pine.position.set(Math.cos(a) * r, 0, Math.sin(a) * r);
    group.add(pine);
  }

  // Wandering low-poly cat
  const cat = new THREE.Group();
  const catMat = new THREE.MeshLambertMaterial({ color: 0xf59e0b });
  const catBody = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.24, 0.22), catMat);
  catBody.position.y = 0.2;
  cat.add(catBody);
  const catHead = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.2, 0.22), catMat);
  catHead.position.set(0.24, 0.34, 0);
  cat.add(catHead);
  group.add(cat);

  let boostUntil = 0;

  return {
    group,
    boostFire() {
      boostUntil = Date.now() + 2500;
    },
    updateCinemaLabel(cinema: CinemaState | null) {
      if (cinema) {
        cinemaBtn.textContent = `▶ ${cinema.title} (${cinema.startedBy}) — İzle / Değiştir`;
      } else {
        cinemaBtn.textContent = '🎬 Dokun, YouTube linki at / beraber izleyelim';
      }
    },
    update(elapsed: number) {
      const boosted = Date.now() < boostUntil ? 1.55 : 1;
      const flicker = 0.9 + Math.sin(elapsed * 13) * 0.14 + Math.cos(elapsed * 21) * 0.08;
      flameOuter.scale.set(1 * boosted, flicker * boosted, 1 * boosted);
      flameInner.scale.set(1 * boosted, (flicker + 0.1) * boosted, 1 * boosted);
      fireLight.intensity = (4.2 + Math.sin(elapsed * 11) * 0.8) * boosted;

      const catAngle = elapsed * 0.22;
      cat.position.set(Math.cos(catAngle) * 5.2, 0, Math.sin(catAngle) * 5.2);
      cat.rotation.y = -catAngle + Math.PI / 2;
    },
    dispose() {
      cinemaBtn.remove();
    },
  };
}
