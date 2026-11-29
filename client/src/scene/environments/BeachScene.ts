import * as THREE from 'three';

export interface BeachSceneHandle {
  group: THREE.Group;
  update: (elapsed: number) => void;
  triggerSeagulls: () => void;
  dispose: () => void;
}

function createSunsetSkyTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 32;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createLinearGradient(0, 0, 0, 256);
  grad.addColorStop(0.0, '#1e1b4b');
  grad.addColorStop(0.45, '#581c87');
  grad.addColorStop(0.72, '#db2777');
  grad.addColorStop(0.88, '#f97316');
  grad.addColorStop(1.0, '#fde047');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 32, 256);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createWoodenBench(): THREE.Group {
  const bench = new THREE.Group();
  const woodMat = new THREE.MeshLambertMaterial({ color: 0xa14d17 });
  const metalMat = new THREE.MeshLambertMaterial({ color: 0x1e293b });

  const seat = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.12, 0.72), woodMat);
  seat.position.set(0, 0.45, 0);
  seat.castShadow = true;
  bench.add(seat);

  const back = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.65, 0.1), woodMat);
  back.position.set(0, 0.85, -0.32);
  back.castShadow = true;
  bench.add(back);

  for (const lx of [-0.92, 0.92]) {
    const leg = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.45, 0.68), metalMat);
    leg.position.set(lx, 0.22, 0);
    leg.castShadow = true;
    bench.add(leg);
  }
  return bench;
}

export function buildBeachScene(): BeachSceneHandle {
  const group = new THREE.Group();

  // Golden sunset lighting
  const ambient = new THREE.AmbientLight(0xffedd5, 1.1);
  group.add(ambient);

  const hemi = new THREE.HemisphereLight(0xfdba74, 0x3b82f6, 1.2);
  group.add(hemi);

  const sunLight = new THREE.DirectionalLight(0xfb923c, 1.6);
  sunLight.position.set(8, 10, -20);
  sunLight.castShadow = true;
  sunLight.shadow.mapSize.set(1024, 1024);
  sunLight.shadow.camera.left = -14;
  sunLight.shadow.camera.right = 14;
  sunLight.shadow.camera.top = 14;
  sunLight.shadow.camera.bottom = -14;
  group.add(sunLight);

  // Sunset gradient sky dome
  const skyTex = createSunsetSkyTexture();
  const sky = new THREE.Mesh(
    new THREE.SphereGeometry(58, 24, 16),
    new THREE.MeshBasicMaterial({ map: skyTex, side: THREE.BackSide })
  );
  group.add(sky);

  // Glowing sunset sun
  const sun = new THREE.Mesh(
    new THREE.CircleGeometry(4.4, 24),
    new THREE.MeshBasicMaterial({ color: 0xfef08a })
  );
  sun.position.set(4, 6.8, -36);
  group.add(sun);

  // Sea
  const sea = new THREE.Mesh(
    new THREE.PlaneGeometry(95, 52),
    new THREE.MeshLambertMaterial({ color: 0x166596 })
  );
  sea.rotation.x = -Math.PI / 2;
  sea.position.set(0, -0.35, -24);
  group.add(sea);

  // Sun reflection strip
  const reflection = new THREE.Mesh(
    new THREE.PlaneGeometry(5.5, 36),
    new THREE.MeshBasicMaterial({ color: 0xfdba74, transparent: true, opacity: 0.45 })
  );
  reflection.rotation.x = -Math.PI / 2;
  reflection.position.set(3.2, -0.33, -22);
  group.add(reflection);

  // Warm sand & promenade
  const sand = new THREE.Mesh(
    new THREE.PlaneGeometry(70, 22),
    new THREE.MeshLambertMaterial({ color: 0xe9c77f })
  );
  sand.rotation.x = -Math.PI / 2;
  sand.position.set(0, -0.02, 4);
  sand.receiveShadow = true;
  group.add(sand);

  const walkway = new THREE.Mesh(
    new THREE.BoxGeometry(28, 0.2, 4.5),
    new THREE.MeshLambertMaterial({ color: 0x64748b })
  );
  walkway.position.set(0, 0.05, 0.2);
  walkway.receiveShadow = true;
  group.add(walkway);

  // Waterfront railing
  const railMat = new THREE.MeshLambertMaterial({ color: 0xcbd5e1 });
  const topRail = new THREE.Mesh(new THREE.BoxGeometry(28, 0.08, 0.08), railMat);
  topRail.position.set(0, 0.95, -1.9);
  group.add(topRail);
  for (let x = -12; x <= 12; x += 3) {
    const post = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.95, 0.08), railMat);
    post.position.set(x, 0.48, -1.9);
    group.add(post);
  }

  // Kız Kulesi (Maiden's Tower)
  const island = new THREE.Group();
  island.position.set(8, -0.2, -19);
  const rock = new THREE.Mesh(
    new THREE.CylinderGeometry(2.2, 2.6, 0.6, 8),
    new THREE.MeshLambertMaterial({ color: 0x64748b })
  );
  island.add(rock);
  const tower = new THREE.Mesh(
    new THREE.BoxGeometry(1.4, 2.8, 1.4),
    new THREE.MeshLambertMaterial({ color: 0xfef3c7 })
  );
  tower.position.y = 1.6;
  island.add(tower);
  const roof = new THREE.Mesh(
    new THREE.ConeGeometry(1.15, 1.4, 4),
    new THREE.MeshLambertMaterial({ color: 0xdc2626 })
  );
  roof.position.y = 3.6;
  roof.rotation.y = Math.PI / 4;
  island.add(roof);
  group.add(island);

  // Bosphorus bridge with lit deck & pylon beacons
  const bridge = new THREE.Group();
  bridge.position.set(-10, 0, -28);
  const deck = new THREE.Mesh(
    new THREE.BoxGeometry(22, 0.28, 0.8),
    new THREE.MeshBasicMaterial({ color: 0x475569 })
  );
  deck.position.y = 2.6;
  bridge.add(deck);
  const deckLights = new THREE.Mesh(
    new THREE.BoxGeometry(21.5, 0.08, 0.9),
    new THREE.MeshBasicMaterial({ color: 0xfde047 })
  );
  deckLights.position.y = 2.75;
  bridge.add(deckLights);
  for (const px of [-6, 6]) {
    const pylon = new THREE.Mesh(
      new THREE.BoxGeometry(0.45, 6.4, 0.45),
      new THREE.MeshBasicMaterial({ color: 0x64748b })
    );
    pylon.position.set(px, 3.2, 0);
    bridge.add(pylon);
    const beacon = new THREE.Mesh(
      new THREE.SphereGeometry(0.18, 6, 6),
      new THREE.MeshBasicMaterial({ color: 0xef4444 })
    );
    beacon.position.set(px, 6.5, 0);
    bridge.add(beacon);
  }
  group.add(bridge);

  // Main 2-seater bench facing sea (-Z)
  const mainBench = createWoodenBench();
  mainBench.position.set(0, 0.1, 0.45);
  mainBench.rotation.y = Math.PI;
  group.add(mainBench);

  for (const bx of [-6.5, 6.5]) {
    const sideBench = createWoodenBench();
    sideBench.position.set(bx, 0.1, 0.45);
    sideBench.rotation.y = Math.PI;
    group.add(sideBench);
  }

  // Seagulls
  const gulls: THREE.Group[] = [];
  const gullMat = new THREE.MeshBasicMaterial({ color: 0xf8fafc });
  for (let i = 0; i < 4; i++) {
    const g = new THREE.Group();
    const body = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.12, 0.34), gullMat);
    const leftWing = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.04, 0.14), gullMat);
    leftWing.position.x = -0.25;
    const rightWing = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.04, 0.14), gullMat);
    rightWing.position.x = 0.25;
    g.add(body, leftWing, rightWing);
    g.position.set((i - 1.5) * 4, 4.2 + (i % 2), -6 - i * 2);
    group.add(g);
    gulls.push(g);
  }

  let gullBoostUntil = 0;

  return {
    group,
    triggerSeagulls() {
      gullBoostUntil = Date.now() + 3000;
    },
    update(elapsed: number) {
      const swoop = Date.now() < gullBoostUntil ? 1.8 : 0;
      sea.position.y = -0.35 + Math.sin(elapsed * 1.4) * 0.05;
      gulls.forEach((g, idx) => {
        const t = elapsed * 0.7 + idx * 1.5;
        g.position.x = Math.sin(t) * (7 - idx);
        g.position.z = -5 - Math.cos(t) * 4 + swoop;
        g.position.y = 4.2 - swoop * 0.9 + Math.sin(elapsed * 3 + idx) * 0.35;
        g.rotation.y = Math.cos(t) * 0.8;
      });
    },
    dispose() {
      skyTex.dispose();
    },
  };
}
