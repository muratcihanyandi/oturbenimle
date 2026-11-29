import * as THREE from 'three';

export interface ClubSceneHandle {
  group: THREE.Group;
  update: (elapsed: number) => void;
  dispose: () => void;
}

export function buildClubScene(): ClubSceneHandle {
  const group = new THREE.Group();

  const ambient = new THREE.AmbientLight(0x3b0764, 1.25);
  group.add(ambient);

  const neonPink = new THREE.PointLight(0xec4899, 4.5, 22);
  neonPink.position.set(-4, 4.5, -2);
  group.add(neonPink);

  const neonCyan = new THREE.PointLight(0x06b6d4, 4.5, 22);
  neonCyan.position.set(4, 4.5, 2);
  group.add(neonCyan);

  // Dark room floor
  const baseFloor = new THREE.Mesh(
    new THREE.PlaneGeometry(24, 24),
    new THREE.MeshLambertMaterial({ color: 0x09090b })
  );
  baseFloor.rotation.x = -Math.PI / 2;
  group.add(baseFloor);

  // Neon checkered dance floor tiles
  const tiles: Array<{ mesh: THREE.Mesh; mat: THREE.MeshBasicMaterial; phase: number }> = [];
  const palette = [0x9333ea, 0xec4899, 0x06b6d4, 0x6366f1];
  for (let gx = -3; gx <= 3; gx++) {
    for (let gz = -3; gz <= 3; gz++) {
      const mat = new THREE.MeshBasicMaterial({
        color: palette[Math.abs(gx + gz) % palette.length],
        transparent: true,
        opacity: 0.72,
      });
      const tile = new THREE.Mesh(new THREE.PlaneGeometry(1.12, 1.12), mat);
      tile.rotation.x = -Math.PI / 2;
      tile.position.set(gx * 1.2, 0.02, gz * 1.2);
      group.add(tile);
      tiles.push({ mesh: tile, mat, phase: gx * 0.6 + gz * 0.8 });
    }
  }

  // DJ Booth
  const booth = new THREE.Mesh(
    new THREE.BoxGeometry(5.2, 1.2, 1.4),
    new THREE.MeshLambertMaterial({ color: 0x18181b })
  );
  booth.position.set(0, 0.6, -5.6);
  group.add(booth);

  // Equalizer bars behind DJ booth
  const eqBars: THREE.Mesh[] = [];
  for (let i = 0; i < 12; i++) {
    const bar = new THREE.Mesh(
      new THREE.BoxGeometry(0.32, 1.2, 0.2),
      new THREE.MeshBasicMaterial({ color: i % 2 === 0 ? 0xec4899 : 0x22d3ee })
    );
    bar.position.set(-2.4 + i * 0.44, 1.8, -6.2);
    group.add(bar);
    eqBars.push(bar);
  }

  // Disco ball
  const discoBall = new THREE.Mesh(
    new THREE.IcosahedronGeometry(0.75, 1),
    new THREE.MeshStandardMaterial({ color: 0xe2e8f0, metalness: 0.9, roughness: 0.15 })
  );
  discoBall.position.set(0, 5.2, 0);
  group.add(discoBall);

  // Side VIP tables (2 seats each)
  const tableMat = new THREE.MeshLambertMaterial({ color: 0x27272a });
  const neonRimMat = new THREE.MeshBasicMaterial({ color: 0xc026d3 });
  for (const vx of [-6.2, 6.2]) {
    for (const vz of [-2.2, 2.2]) {
      const vipTable = new THREE.Mesh(new THREE.CylinderGeometry(0.7, 0.7, 0.85, 10), tableMat);
      vipTable.position.set(vx, 0.42, vz);
      group.add(vipTable);
      const rim = new THREE.Mesh(new THREE.TorusGeometry(0.7, 0.04, 6, 16), neonRimMat);
      rim.rotation.x = Math.PI / 2;
      rim.position.set(vx, 0.85, vz);
      group.add(rim);
    }
  }

  return {
    group,
    update(elapsed: number) {
      discoBall.rotation.y = elapsed * 1.1;
      neonPink.position.x = Math.sin(elapsed * 1.6) * 5;
      neonCyan.position.x = Math.cos(elapsed * 1.6) * 5;

      eqBars.forEach((bar, i) => {
        const s = 0.4 + Math.abs(Math.sin(elapsed * 6 + i * 0.7)) * 1.9;
        bar.scale.y = s;
        bar.position.y = 1.2 + s * 0.6;
      });

      tiles.forEach((t) => {
        t.mat.opacity = 0.45 + Math.abs(Math.sin(elapsed * 3.2 + t.phase)) * 0.45;
      });
    },
    dispose() {},
  };
}
