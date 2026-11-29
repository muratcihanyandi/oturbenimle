import * as THREE from 'three';

export interface ClubSceneHandle {
  group: THREE.Group;
  update: (elapsed: number) => void;
  dispose: () => void;
}

export function buildClubScene(): ClubSceneHandle {
  const group = new THREE.Group();

  // Readable club lighting (explicit decay = 1 for Three.js r170+)
  const ambient = new THREE.AmbientLight(0x8b5cf6, 1.25);
  group.add(ambient);

  const hemi = new THREE.HemisphereLight(0xc084fc, 0x2e1065, 1.15);
  group.add(hemi);

  const neonPink = new THREE.PointLight(0xec4899, 6.5, 28, 1);
  neonPink.position.set(-4.5, 4.8, -1.5);
  group.add(neonPink);

  const neonCyan = new THREE.PointLight(0x22d3ee, 6.5, 28, 1);
  neonCyan.position.set(4.5, 4.8, 2.0);
  group.add(neonCyan);

  const discoLight = new THREE.PointLight(0xf8fafc, 5.5, 24, 1);
  discoLight.position.set(0, 5.6, 1.4);
  group.add(discoLight);

  // Dark-violet floor & perimeter walls so room is clearly bounded
  const baseFloor = new THREE.Mesh(
    new THREE.PlaneGeometry(24, 24),
    new THREE.MeshLambertMaterial({ color: 0x160f29 })
  );
  baseFloor.rotation.x = -Math.PI / 2;
  group.add(baseFloor);

  const wallMat = new THREE.MeshLambertMaterial({ color: 0x211440 });
  const backWall = new THREE.Mesh(new THREE.BoxGeometry(20, 7, 0.3), wallMat);
  backWall.position.set(0, 3.5, -7.2);
  group.add(backWall);

  const leftWall = new THREE.Mesh(new THREE.BoxGeometry(0.3, 7, 16), wallMat);
  leftWall.position.set(-9.5, 3.5, 0);
  group.add(leftWall);

  const rightWall = new THREE.Mesh(new THREE.BoxGeometry(0.3, 7, 16), wallMat);
  rightWall.position.set(9.5, 3.5, 0);
  group.add(rightWall);

  // Raised glowing neon-purple center dance platform
  const centerPlatform = new THREE.Mesh(
    new THREE.BoxGeometry(4.8, 0.14, 4.8),
    new THREE.MeshLambertMaterial({ color: 0x7e22ce })
  );
  centerPlatform.position.set(0, 0.07, 0);
  group.add(centerPlatform);

  // Neon checkered dance floor tiles around center
  const tiles: Array<{ mesh: THREE.Mesh; mat: THREE.MeshBasicMaterial; phase: number }> = [];
  const palette = [0x9333ea, 0xec4899, 0x06b6d4, 0x6366f1];
  for (let gx = -3; gx <= 3; gx++) {
    for (let gz = -3; gz <= 3; gz++) {
      const mat = new THREE.MeshBasicMaterial({
        color: palette[Math.abs(gx + gz) % palette.length],
        transparent: true,
        opacity: 0.78,
      });
      const tile = new THREE.Mesh(new THREE.PlaneGeometry(1.12, 1.12), mat);
      tile.rotation.x = -Math.PI / 2;
      tile.position.set(gx * 1.2, 0.15, gz * 1.2);
      group.add(tile);
      tiles.push({ mesh: tile, mat, phase: gx * 0.6 + gz * 0.8 });
    }
  }

  // Purple DJ Booth with glowing front trim
  const booth = new THREE.Mesh(
    new THREE.BoxGeometry(5.4, 1.25, 1.4),
    new THREE.MeshLambertMaterial({ color: 0x3b0764 })
  );
  booth.position.set(0, 0.62, -5.6);
  group.add(booth);

  const boothTrim = new THREE.Mesh(
    new THREE.BoxGeometry(5.45, 0.12, 0.08),
    new THREE.MeshBasicMaterial({ color: 0x22d3ee })
  );
  boothTrim.position.set(0, 1.2, -4.88);
  group.add(boothTrim);

  // Multi-colored Equalizer bars behind DJ booth
  const eqColors = [0xec4899, 0xa855f7, 0x22d3ee, 0x10b981, 0xf59e0b];
  const eqBars: THREE.Mesh[] = [];
  for (let i = 0; i < 11; i++) {
    const bar = new THREE.Mesh(
      new THREE.BoxGeometry(0.34, 1.2, 0.2),
      new THREE.MeshBasicMaterial({ color: eqColors[i % eqColors.length] })
    );
    bar.position.set(-2.2 + i * 0.44, 1.85, -6.2);
    group.add(bar);
    eqBars.push(bar);
  }

  // Gleaming Disco Ball
  const discoBall = new THREE.Mesh(
    new THREE.IcosahedronGeometry(0.75, 1),
    new THREE.MeshStandardMaterial({
      color: 0xf1f5f9,
      emissive: 0x4c1d95,
      emissiveIntensity: 0.45,
      metalness: 0.85,
      roughness: 0.15,
      flatShading: true,
    })
  );
  discoBall.position.set(0, 5.2, 0);
  group.add(discoBall);

  // Side VIP tables (purple round tables + pink cushioned stools)
  const tableMat = new THREE.MeshLambertMaterial({ color: 0x581c87 });
  const neonRimMat = new THREE.MeshBasicMaterial({ color: 0xe879f9 });
  const stoolMat = new THREE.MeshLambertMaterial({ color: 0xec4899 });
  for (const vx of [-6.2, 6.2]) {
    for (const vz of [-2.2, 2.2]) {
      const vipTable = new THREE.Mesh(new THREE.CylinderGeometry(0.72, 0.72, 0.85, 12), tableMat);
      vipTable.position.set(vx, 0.42, vz);
      group.add(vipTable);
      const rim = new THREE.Mesh(new THREE.TorusGeometry(0.72, 0.045, 6, 18), neonRimMat);
      rim.rotation.x = Math.PI / 2;
      rim.position.set(vx, 0.86, vz);
      group.add(rim);

      for (const sz of [-1.15, 1.15]) {
        const stool = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.24, 0.46, 10), stoolMat);
        stool.position.set(vx, 0.23, vz + sz);
        group.add(stool);
      }
    }
  }

  return {
    group,
    update(elapsed: number) {
      discoBall.rotation.y = elapsed * 1.1;
      neonPink.position.x = Math.sin(elapsed * 1.6) * 5.2;
      neonCyan.position.x = Math.cos(elapsed * 1.6) * 5.2;

      eqBars.forEach((bar, i) => {
        const s = 0.45 + Math.abs(Math.sin(elapsed * 6 + i * 0.7)) * 1.9;
        bar.scale.y = s;
        bar.position.y = 1.25 + s * 0.6;
      });

      tiles.forEach((t) => {
        t.mat.opacity = 0.5 + Math.abs(Math.sin(elapsed * 3.2 + t.phase)) * 0.45;
      });
    },
    dispose() {},
  };
}
