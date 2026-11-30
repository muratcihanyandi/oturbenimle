import * as THREE from 'three';
import { CSS2DObject } from 'three/examples/jsm/renderers/CSS2DRenderer.js';

export interface BeachNpcsHandle {
  leftGroup: THREE.Group;
  rightGroup: THREE.Group;
  update: (elapsed: number) => void;
  dispose: () => void;
}

interface FaceOptions {
  skinHex: number;
  hairHex: number;
  eyeColor: string;
  gender: 'male' | 'female';
  beardStyle?: 'none' | 'full' | 'stubble';
  lipColor?: string;
  thickBrows?: boolean;
}

function makePixelFaceTexture(opts: FaceOptions, textures: THREE.Texture[]): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 32;
  canvas.height = 32;
  const ctx = canvas.getContext('2d')!;

  const skin = `#${opts.skinHex.toString(16).padStart(6, '0')}`;
  const hair = `#${opts.hairHex.toString(16).padStart(6, '0')}`;

  ctx.fillStyle = skin;
  ctx.fillRect(0, 0, 32, 32);

  // Hairline & side framing
  ctx.fillStyle = hair;
  ctx.fillRect(0, 0, 32, opts.gender === 'female' ? 7 : 6);
  if (opts.gender === 'female') {
    ctx.fillRect(0, 7, 3, 21);
    ctx.fillRect(29, 7, 3, 21);
  } else {
    ctx.fillRect(0, 6, 2, 10);
    ctx.fillRect(30, 6, 2, 10);
  }

  // Eyebrows
  ctx.fillStyle = hair;
  if (opts.gender === 'female') {
    ctx.fillRect(7, 11, 5, 1);
    ctx.fillRect(20, 11, 5, 1);
  } else {
    const browH = opts.thickBrows ? 2 : 2;
    ctx.fillRect(6, 10, 7, browH);
    ctx.fillRect(19, 10, 7, browH);
  }

  // Eyes
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(7, 14, 5, 4);
  ctx.fillRect(20, 14, 5, 4);

  ctx.fillStyle = opts.eyeColor;
  ctx.fillRect(9, 14, 3, 4);
  ctx.fillRect(20, 14, 3, 4);

  if (opts.gender === 'female') {
    ctx.fillStyle = '#0f172a';
    ctx.fillRect(6, 14, 1, 2);
    ctx.fillRect(25, 14, 1, 2);
    ctx.fillRect(7, 13, 5, 1);
    ctx.fillRect(20, 13, 5, 1);
  }

  ctx.fillStyle = '#f8fafc';
  ctx.fillRect(9, 14, 1, 1);
  ctx.fillRect(20, 14, 1, 1);

  if (opts.beardStyle === 'full') {
    // Full thick beard & mustache (Arda Turan)
    ctx.fillStyle = hair;
    ctx.fillRect(3, 20, 26, 12);
    ctx.fillRect(2, 16, 3, 8);
    ctx.fillRect(27, 16, 3, 8);
    ctx.fillStyle = skin;
    ctx.fillRect(11, 23, 10, 2);
    ctx.fillStyle = '#7c2d12';
    ctx.fillRect(13, 23, 6, 2);
  } else if (opts.beardStyle === 'stubble') {
    ctx.fillStyle = 'rgba(28, 22, 20, 0.22)';
    ctx.fillRect(5, 22, 22, 10);
    ctx.fillStyle = '#fca5a5';
    ctx.fillRect(5, 19, 3, 2);
    ctx.fillRect(24, 19, 3, 2);
    ctx.fillStyle = opts.lipColor ?? '#9f4f46';
    ctx.fillRect(12, 24, 8, 2);
  } else {
    ctx.fillStyle = opts.gender === 'female' ? '#fb7185' : '#fda4af';
    ctx.fillRect(5, 19, 3, 2);
    ctx.fillRect(24, 19, 3, 2);
    ctx.fillStyle = opts.lipColor ?? (opts.gender === 'female' ? '#e11d48' : '#7c2d12');
    ctx.fillRect(13, 24, 6, 2);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.magFilter = THREE.NearestFilter;
  tex.minFilter = THREE.NearestFilter;
  tex.colorSpace = THREE.SRGBColorSpace;
  textures.push(tex);
  return tex;
}

function makePatternTexture(
  palette: string[],
  stepSeed: number,
  textures: THREE.Texture[]
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 16;
  canvas.height = 16;
  const ctx = canvas.getContext('2d')!;
  for (let y = 0; y < 16; y++) {
    for (let x = 0; x < 16; x++) {
      const idx = ((x * 3 + y * stepSeed + ((x ^ y) & 1)) >>> 0) % palette.length;
      ctx.fillStyle = palette[idx];
      ctx.fillRect(x, y, 1, 1);
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.magFilter = THREE.NearestFilter;
  tex.minFilter = THREE.NearestFilter;
  tex.colorSpace = THREE.SRGBColorSpace;
  textures.push(tex);
  return tex;
}

function makeNameBadge(label: string, domNodes: HTMLElement[]): CSS2DObject {
  const wrap = document.createElement('div');
  wrap.className = 'flex flex-col items-center pointer-events-none';
  const badge = document.createElement('div');
  badge.className = 'name-badge';
  badge.style.pointerEvents = 'none';
  badge.style.cursor = 'default';
  badge.textContent = label;
  wrap.appendChild(badge);
  domNodes.push(wrap);
  return new CSS2DObject(wrap);
}

function buildArdaTuranNpc(textures: THREE.Texture[], domNodes: HTMLElement[]): {
  root: THREE.Group;
  headPivot: THREE.Group;
  upperBody: THREE.Group;
} {
  const root = new THREE.Group();
  const skinMat = new THREE.MeshLambertMaterial({ color: 0xe4aa80 });
  const hairMat = new THREE.MeshLambertMaterial({ color: 0x1a1412 });
  const shirtMat = new THREE.MeshLambertMaterial({ color: 0x161922 });
  const pantsMat = new THREE.MeshLambertMaterial({ color: 0x0f131a });
  const shoeBlackMat = new THREE.MeshLambertMaterial({ color: 0x111827 });
  const soleWhiteMat = new THREE.MeshLambertMaterial({ color: 0xf8fafc });
  const watchMetalMat = new THREE.MeshLambertMaterial({ color: 0xcbd5e1 });

  const upperBody = new THREE.Group();
  upperBody.position.set(0, 0.48, -0.04);
  upperBody.rotation.x = -0.06;
  root.add(upperBody);

  // Dark collared shirt torso + slight V-neck chest skin
  const torso = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.6, 0.28), shirtMat);
  torso.position.set(0, 0.3, 0);
  torso.castShadow = true;
  upperBody.add(torso);

  const collarSkin = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.14, 0.3), skinMat);
  collarSkin.position.set(0, 0.56, 0.01);
  upperBody.add(collarSkin);

  for (const cx of [-0.14, 0.14]) {
    const lapel = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.12, 0.31), shirtMat);
    lapel.position.set(cx, 0.57, 0.01);
    lapel.rotation.z = cx < 0 ? 0.22 : -0.22;
    upperBody.add(lapel);
  }

  // Head + thick beard + swept dark hair
  const headPivot = new THREE.Group();
  headPivot.position.set(0, 0.64, 0);
  upperBody.add(headPivot);

  const faceTex = makePixelFaceTexture(
    {
      skinHex: 0xe4aa80,
      hairHex: 0x181210,
      eyeColor: '#29170b',
      gender: 'male',
      beardStyle: 'full',
      thickBrows: true,
    },
    textures
  );
  const head = new THREE.Mesh(new THREE.BoxGeometry(0.54, 0.54, 0.54), [
    skinMat,
    skinMat,
    hairMat,
    hairMat,
    new THREE.MeshLambertMaterial({ map: faceTex }),
    hairMat,
  ]);
  head.position.set(0, 0.27, 0);
  head.castShadow = true;
  headPivot.add(head);

  // Voluminous swept top hair + 3D chin beard depth
  const topHair = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.14, 0.56), hairMat);
  topHair.position.set(0.02, 0.55, -0.02);
  const beard3d = new THREE.Mesh(new THREE.BoxGeometry(0.52, 0.16, 0.08), hairMat);
  beard3d.position.set(0, 0.08, 0.26);
  headPivot.add(topHair, beard3d);

  // Rolled-sleeve arms & clasped hands resting forward on crossed knee
  for (const side of [-1, 1] as const) {
    const armRoot = new THREE.Group();
    armRoot.position.set(side * 0.36, 0.52, 0);
    upperBody.add(armRoot);

    const upperArm = new THREE.Mesh(new THREE.BoxGeometry(0.17, 0.3, 0.17), shirtMat);
    upperArm.position.set(0, -0.11, 0.08);
    upperArm.rotation.x = -0.68;
    upperArm.rotation.z = side * 0.14;
    armRoot.add(upperArm);

    // Rolled sleeve cuff + bare tanned forearm angled inward so hands clasp at center
    const forearm = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.32, 0.14), skinMat);
    forearm.position.set(-side * 0.16, -0.25, 0.32);
    forearm.rotation.x = -1.15;
    forearm.rotation.z = -side * 0.72;
    armRoot.add(forearm);

    if (side === -1) {
      // Silver wristwatch on right wrist (viewer's left when facing him)
      const watch = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.06, 0.16), watchMetalMat);
      watch.position.set(0.11, -0.26, 0.28);
      armRoot.add(watch);
    }
  }

  // Clasped hands knot right above crossed knee
  const claspedHands = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.13, 0.16), skinMat);
  claspedHands.position.set(0, 0.25, 0.46);
  upperBody.add(claspedHands);

  // Left leg planted normally on the stone floor
  const leftThigh = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.2, 0.44), pantsMat);
  leftThigh.position.set(0.14, 0.47, 0.16);
  leftThigh.castShadow = true;
  root.add(leftThigh);

  const leftShin = new THREE.Mesh(new THREE.BoxGeometry(0.19, 0.46, 0.19), pantsMat);
  leftShin.position.set(0.14, 0.22, 0.34);
  leftShin.castShadow = true;
  root.add(leftShin);

  const leftShoeUpper = new THREE.Mesh(new THREE.BoxGeometry(0.21, 0.1, 0.28), shoeBlackMat);
  leftShoeUpper.position.set(0.14, 0.05, 0.38);
  const leftShoeSole = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.04, 0.29), soleWhiteMat);
  leftShoeSole.position.set(0.14, -0.01, 0.38);
  root.add(leftShoeUpper, leftShoeSole);

  // Right leg crossed high over left knee (exact Photo 1 pose!)
  const rightThigh = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.2, 0.46), pantsMat);
  rightThigh.position.set(-0.04, 0.67, 0.18);
  rightThigh.rotation.y = 0.48;
  rightThigh.rotation.x = -0.18;
  rightThigh.castShadow = true;
  root.add(rightThigh);

  const rightShin = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.42, 0.18), pantsMat);
  rightShin.position.set(0.26, 0.60, 0.38);
  rightShin.rotation.z = 0.85;
  rightShin.rotation.x = -0.22;
  rightShin.castShadow = true;
  root.add(rightShin);

  // Black sneaker with crisp white sole suspended off the crossed ankle
  const rightShoeGroup = new THREE.Group();
  rightShoeGroup.position.set(0.45, 0.48, 0.44);
  rightShoeGroup.rotation.z = 0.28;
  rightShoeGroup.rotation.y = 0.45;
  const rShoeUpper = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.11, 0.29), shoeBlackMat);
  const rShoeSole = new THREE.Mesh(new THREE.BoxGeometry(0.21, 0.045, 0.3), soleWhiteMat);
  rShoeSole.position.y = -0.065;
  rightShoeGroup.add(rShoeUpper, rShoeSole);
  root.add(rightShoeGroup);

  const label = makeNameBadge('Arda Turan', domNodes);
  label.position.set(0, 1.9, 0);
  root.add(label);

  return { root, headPivot, upperBody };
}

function buildPolatNpc(textures: THREE.Texture[], domNodes: HTMLElement[]): {
  root: THREE.Group;
  headPivot: THREE.Group;
} {
  const root = new THREE.Group();
  const skinMat = new THREE.MeshLambertMaterial({ color: 0xecc09d });
  const hairMat = new THREE.MeshLambertMaterial({ color: 0x1c1614 });
  const coatMat = new THREE.MeshLambertMaterial({ color: 0x111318 });
  const turtleneckMat = new THREE.MeshLambertMaterial({ color: 0x9c8d7a });
  const capMat = new THREE.MeshLambertMaterial({ color: 0x3b2a22 });
  const capBrimMat = new THREE.MeshLambertMaterial({ color: 0x2b1e18 });
  const pantsMat = new THREE.MeshLambertMaterial({ color: 0x181b22 });
  const shoeMat = new THREE.MeshLambertMaterial({ color: 0x111318 });

  const tweedTex = makePatternTexture(['#685e53', '#524940', '#7a7065', '#423a32'], 5, textures);
  const vestMat = new THREE.MeshLambertMaterial({ map: tweedTex });

  // Open black winter coat over patterned vest & beige turtleneck
  const torsoBase = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.62, 0.28), vestMat);
  torsoBase.position.set(0, 0.78, -0.04);
  torsoBase.castShadow = true;
  root.add(torsoBase);

  for (const sx of [-0.19, 0.19]) {
    const coatPanel = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.64, 0.31), coatMat);
    coatPanel.position.set(sx, 0.78, -0.04);
    coatPanel.castShadow = true;
    root.add(coatPanel);
  }
  const backCoat = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.64, 0.12), coatMat);
  backCoat.position.set(0, 0.78, -0.14);
  root.add(backCoat);

  // High beige turtleneck collar
  const neckCollar = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.18, 0.26), turtleneckMat);
  neckCollar.position.set(0, 1.11, -0.02);
  root.add(neckCollar);

  // Head + flat cap (kasket)
  const headPivot = new THREE.Group();
  headPivot.position.set(0, 1.16, -0.02);
  root.add(headPivot);

  const faceTex = makePixelFaceTexture(
    {
      skinHex: 0xecc09d,
      hairHex: 0x1c1614,
      eyeColor: '#26180f',
      gender: 'male',
      beardStyle: 'stubble',
      thickBrows: true,
    },
    textures
  );
  const head = new THREE.Mesh(new THREE.BoxGeometry(0.54, 0.54, 0.54), [
    skinMat,
    skinMat,
    hairMat,
    skinMat,
    new THREE.MeshLambertMaterial({ map: faceTex }),
    hairMat,
  ]);
  head.position.set(0, 0.27, 0);
  head.castShadow = true;
  headPivot.add(head);

  // Classic flat cap (wide crown + front peak brim)
  const capCrown = new THREE.Mesh(new THREE.BoxGeometry(0.64, 0.16, 0.66), capMat);
  capCrown.position.set(0, 0.54, 0.03);
  capCrown.rotation.x = 0.08;
  const capVisor = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.055, 0.24), capBrimMat);
  capVisor.position.set(0, 0.47, 0.34);
  capVisor.rotation.x = 0.15;
  headPivot.add(capCrown, capVisor);

  // Coat arms resting calmly on lap
  for (const sx of [-0.36, 0.36]) {
    const arm = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.48, 0.18), coatMat);
    arm.position.set(sx, 0.74, 0.08);
    arm.rotation.x = -0.62;
    arm.castShadow = true;
    root.add(arm);
  }

  // Seated legs
  for (const lx of [-0.14, 0.14]) {
    const thigh = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.19, 0.44), pantsMat);
    thigh.position.set(lx, 0.47, 0.16);
    const shin = new THREE.Mesh(new THREE.BoxGeometry(0.19, 0.45, 0.19), pantsMat);
    shin.position.set(lx, 0.22, 0.34);
    const shoe = new THREE.Mesh(new THREE.BoxGeometry(0.21, 0.1, 0.27), shoeMat);
    shoe.position.set(lx, 0.04, 0.38);
    root.add(thigh, shin, shoe);
  }

  const label = makeNameBadge('Polat', domNodes);
  label.position.set(0, 1.96, 0);
  root.add(label);

  return { root, headPivot };
}

function buildElifNpc(textures: THREE.Texture[], domNodes: HTMLElement[]): {
  root: THREE.Group;
  upperBody: THREE.Group;
  headPivot: THREE.Group;
} {
  const root = new THREE.Group();
  const skinMat = new THREE.MeshLambertMaterial({ color: 0xfbe2d2 });
  const hairMat = new THREE.MeshLambertMaterial({ color: 0x1a1412 });
  const coatMat = new THREE.MeshLambertMaterial({ color: 0x151821 });
  const purpleCollarMat = new THREE.MeshLambertMaterial({ color: 0x86198f });
  const pantsMat = new THREE.MeshLambertMaterial({ color: 0x1e293b });
  const bootMat = new THREE.MeshLambertMaterial({ color: 0x27272a });

  const knitTex = makePatternTexture(['#ebe6dc', '#d4cdc1', '#f5f2eb', '#b8b0a3'], 7, textures);
  const beanieMat = new THREE.MeshLambertMaterial({ map: knitTex });

  const upperBody = new THREE.Group();
  upperBody.position.set(0, 0.48, -0.03);
  // Subtle lean right (+X) toward Polat
  upperBody.rotation.z = -0.09;
  root.add(upperBody);

  // Black winter coat + purple turtleneck collar (Photo 2!)
  const torso = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.56, 0.26), coatMat);
  torso.position.set(0, 0.28, 0);
  torso.castShadow = true;
  upperBody.add(torso);

  const purpleNeck = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.16, 0.24), purpleCollarMat);
  purpleNeck.position.set(0, 0.58, 0.02);
  upperBody.add(purpleNeck);

  // Head tilted lovingly onto Polat's shoulder
  const headPivot = new THREE.Group();
  headPivot.position.set(0.03, 0.62, 0.01);
  headPivot.rotation.z = -0.24;
  headPivot.rotation.y = 0.12;
  upperBody.add(headPivot);

  const faceTex = makePixelFaceTexture(
    {
      skinHex: 0xfbe2d2,
      hairHex: 0x1a1412,
      eyeColor: '#291810',
      gender: 'female',
      beardStyle: 'none',
      lipColor: '#e11d48',
    },
    textures
  );
  const head = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.5, 0.5), [
    skinMat,
    skinMat,
    hairMat,
    skinMat,
    new THREE.MeshLambertMaterial({ map: faceTex }),
    hairMat,
  ]);
  head.position.set(0, 0.25, 0);
  head.castShadow = true;
  headPivot.add(head);

  // Dark shoulder-length hair beneath beanie
  const backHair = new THREE.Mesh(new THREE.BoxGeometry(0.54, 0.44, 0.22), hairMat);
  backHair.position.set(0, 0.16, -0.17);
  headPivot.add(backHair);

  // Speckled cream-white knit beanie + ribbed cuff
  const beanieCrown = new THREE.Mesh(new THREE.BoxGeometry(0.57, 0.22, 0.56), beanieMat);
  beanieCrown.position.set(0, 0.47, -0.01);
  const beanieCuff = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.13, 0.6), beanieMat);
  beanieCuff.position.set(0, 0.39, 0.01);
  headPivot.add(beanieCrown, beanieCuff);

  // Arms tucked cozily
  for (const sx of [-0.3, 0.3]) {
    const arm = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.44, 0.14), coatMat);
    arm.position.set(sx, 0.26, 0.08);
    arm.rotation.x = -0.58;
    upperBody.add(arm);
  }

  // Seated legs
  for (const lx of [-0.12, 0.12]) {
    const thigh = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.18, 0.4), pantsMat);
    thigh.position.set(lx, 0.46, 0.14);
    const shin = new THREE.Mesh(new THREE.BoxGeometry(0.17, 0.43, 0.17), pantsMat);
    shin.position.set(lx, 0.21, 0.31);
    const boot = new THREE.Mesh(new THREE.BoxGeometry(0.19, 0.1, 0.24), bootMat);
    boot.position.set(lx, 0.04, 0.34);
    root.add(thigh, shin, boot);
  }

  const label = makeNameBadge('Elif', domNodes);
  label.position.set(0.06, 1.88, 0);
  root.add(label);

  return { root, upperBody, headPivot };
}

export function createBeachBenchNpcs(): BeachNpcsHandle {
  const textures: THREE.Texture[] = [];
  const domNodes: HTMLElement[] = [];

  const leftGroup = new THREE.Group();
  const arda = buildArdaTuranNpc(textures, domNodes);
  arda.root.position.set(0, 0, -0.02);
  leftGroup.add(arda.root);

  const rightGroup = new THREE.Group();
  const elif = buildElifNpc(textures, domNodes);
  elif.root.position.set(-0.27, 0, -0.02);

  const polat = buildPolatNpc(textures, domNodes);
  polat.root.position.set(0.27, 0, -0.02);

  rightGroup.add(elif.root, polat.root);

  return {
    leftGroup,
    rightGroup,
    update(elapsed: number) {
      // Subtle living idle animations
      arda.upperBody.rotation.x = -0.06 + Math.sin(elapsed * 1.4) * 0.015;
      arda.headPivot.rotation.y = -0.14 + Math.sin(elapsed * 0.55) * 0.08;

      polat.headPivot.rotation.y = Math.sin(elapsed * 0.45 + 1.2) * 0.05;
      elif.headPivot.rotation.z = -0.24 + Math.sin(elapsed * 1.2) * 0.015;
    },
    dispose() {
      for (const tex of textures) {
        tex.dispose();
      }
      for (const el of domNodes) {
        el.remove();
      }
    },
  };
}
