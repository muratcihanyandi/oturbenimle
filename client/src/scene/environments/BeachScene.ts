import * as THREE from 'three';

export interface BeachSceneHandle {
  group: THREE.Group;
  update: (elapsed: number) => void;
  triggerSeagulls: () => void;
  dispose: () => void;
}

function createWoodenBench(): THREE.Group {
  const bench = new THREE.Group();
  const woodMat = new THREE.MeshLambertMaterial({ color: 0x92400e });
  const metalMat = new THREE.MeshLambertMaterial({ color: 0x1e293b });

  const seat = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.12, 0.72), woodMat);
  seat.position.set(0, 0.45, 0);
  bench.add(seat);

  const back = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.65, 0.1), woodMat);
  back.position.set(0, 0.85, -0.32);
  bench.add(back);

  for (const lx of [-0.92, 0.92]) {
    const leg = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.45, 0.68), metalMat);
    leg.position.set(lx, 0.22, 0);
    bench.add(leg);
  }
  return bench;
}

export function buildBeachScene(): BeachSceneHandle {
  const group = new THREE.Group();

  // Warm sunset lighting
  const ambient = new THREE.AmbientLight(0xfdba74, 0.85);
  group.add(ambient);

  const sunLight = new THREE.DirectionalLight(0xfb923c, 1.35);
  sunLight.position.set(0, 8, -24);
  group.add(sunLight);

  // Sunset backdrop sphere
  const sky = new THREE.Mesh(
    new THREE.SphereGeometry(55, 24, 16),
    new THREE.MeshBasicMaterial({ color: 0x1e1b4b, side: THREE.BackSide })
  );
  group.add(sky);

  // Glowing sunset sun
  const sun = new THREE.Mesh(
    new THREE.CircleGeometry(4.2, 24),
    new THREE.MeshBasicMaterial({ color: 0xf97316 })
  );
  sun.position.set(0, 6.2, -36);
  group.add(sun);

  // Sea
  const sea = new THREE.Mesh(
    new THREE.PlaneGeometry(90, 50),
    new THREE.MeshLambertMaterial({ color: 0x0c4a6e })
  );
  sea.rotation.x = -Math.PI / 2;
  sea.position.set(0, -0.35, -24);
  group.add(sea);

  // Sun reflection strip
  const reflection = new THREE.Mesh(
    new THREE.PlaneGeometry(5, 36),
    new THREE.MeshBasicMaterial({ color: 0xfb923c, transparent: true, opacity: 0.35 })
  );
  reflection.rotation.x = -Math.PI / 2;
  reflection.position.set(0, -0.33, -22);
  group.add(reflection);

  // Sand & promenade
  const sand = new THREE.Mesh(
    new THREE.PlaneGeometry(70, 22),
    new THREE.MeshLambertMaterial({ color: 0xd6b37c })
  );
  sand.rotation.x = -Math.PI / 2;
  sand.position.set(0, -0.02, 4);
  group.add(sand);

  const walkway = new THREE.Mesh(
    new THREE.BoxGeometry(28, 0.2, 4.5),
    new THREE.MeshLambertMaterial({ color: 0x475569 })
  );
  walkway.position.set(0, 0.05, 0.2);
  group.add(walkway);

  // Railing along waterfront
  const railMat = new THREE.MeshLambertMaterial({ color: 0x94a3b8 });
  const topRail = new THREE.Mesh(new THREE.BoxGeometry(28, 0.08, 0.08), railMat);
  topRail.position.set(0, 0.95, -1.9);
  group.add(topRail);
  for (let x = -12; x <= 12; x += 3) {
    const post = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.95, 0.08), railMat);
    post.position.set(x, 0.48, -1.9);
    group.add(post);
  }

  // Kız Kulesi (Maiden's Tower) in distance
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
    new THREE.MeshLambertMaterial({ color: 0xb91c1c })
  );
  roof.position.y = 3.6;
  roof.rotation.y = Math.PI / 4;
  island.add(roof);
  group.add(island);

  // Bosphorus bridge silhouette
  const bridge = new THREE.Group();
  bridge.position.set(-10, 0, -28);
  const deck = new THREE.Mesh(
    new THREE.BoxGeometry(22, 0.25, 0.8),
    new THREE.MeshBasicMaterial({ color: 0x334155 })
  );
  deck.position.y = 2.6;
  bridge.add(deck);
  for (const px of [-6, 6]) {
    const pylon = new THREE.Mesh(
      new THREE.BoxGeometry(0.45, 6.2, 0.45),
      new THREE.MeshBasicMaterial({ color: 0x475569 })
    );
    pylon.position.set(px, 3.1, 0);
    bridge.add(pylon);
  }
  group.add(bridge);

  // Main 2-seater bench facing sea (-Z)
  const mainBench = createWoodenBench();
  mainBench.position.set(0, 0.1, 0.45);
  mainBench.rotation.y = Math.PI;
  group.add(mainBench);

  // Neighboring decorative benches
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
    dispose() {},
  };
}
