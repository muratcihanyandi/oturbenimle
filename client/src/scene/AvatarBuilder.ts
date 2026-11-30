import * as THREE from 'three';
import { CSS2DObject } from 'three/examples/jsm/renderers/CSS2DRenderer.js';
import type { Gender, PlayerState } from '@shared/types';

export interface AvatarRig {
  root: THREE.Group;
  bodyGroup: THREE.Group;
  leftArm: THREE.Mesh;
  rightArm: THREE.Mesh;
  leftLeg: THREE.Mesh;
  rightLeg: THREE.Mesh;
  heldGroup: THREE.Group;
  fanCard: THREE.Mesh;
  rodGroup: THREE.Group;
  labelWrap: HTMLDivElement;
  bubbleEl: HTMLDivElement;
  nameEl: HTMLButtonElement;
  bubbleTimer: number | null;
  state: PlayerState;
  targetX: number;
  targetZ: number;
  targetRotY: number;
  actionDurationMs: number;
  peeSpot?: { spotX: number; spotZ: number; treeX: number; treeZ: number };
}

const SHIRT_COLORS = [0x3b82f6, 0x8b5cf6, 0x10b981, 0xf43f5e, 0xf59e0b, 0x0ea5e9, 0xec4899, 0x22c55e];
const HAIR_COLORS = [0x4a2c18, 0x18181b, 0x92400e, 0xd97706, 0x57534e];
const SKIN_TONES = [0xfad0b0, 0xf5c29b, 0xecc09d];

function hashString(str: string): number {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return Math.abs(h);
}

function createPixelFaceTexture(skinHex: number, hairHex: number, hasGlasses: boolean, gender: Gender): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 32;
  canvas.height = 32;
  const ctx = canvas.getContext('2d')!;

  const skin = `#${skinHex.toString(16).padStart(6, '0')}`;
  const hair = `#${hairHex.toString(16).padStart(6, '0')}`;

  ctx.fillStyle = skin;
  ctx.fillRect(0, 0, 32, 32);

  // Hair fringe at top & side locks
  ctx.fillStyle = hair;
  ctx.fillRect(0, 0, 32, 6);
  if (gender === 'female') {
    ctx.fillRect(0, 6, 3, 20);
    ctx.fillRect(29, 6, 3, 20);
  } else {
    ctx.fillRect(0, 6, 2, 8);
    ctx.fillRect(30, 6, 2, 8);
  }

  // Eyebrows
  ctx.fillStyle = hair;
  ctx.fillRect(7, 11, 5, 2);
  ctx.fillRect(20, 11, 5, 2);

  // Clean eyes: white sclera + dark navy pupil
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(7, 14, 5, 4);
  ctx.fillRect(20, 14, 5, 4);

  ctx.fillStyle = '#0f172a';
  ctx.fillRect(9, 14, 3, 4);
  ctx.fillRect(20, 14, 3, 4);

  // Eye catchlights
  ctx.fillStyle = '#f8fafc';
  ctx.fillRect(9, 14, 1, 1);
  ctx.fillRect(20, 14, 1, 1);

  if (hasGlasses) {
    ctx.fillStyle = '#1e293b';
    ctx.fillRect(6, 13, 7, 1);
    ctx.fillRect(19, 13, 7, 1);
    ctx.fillRect(6, 18, 7, 1);
    ctx.fillRect(19, 18, 7, 1);
    ctx.fillRect(6, 14, 1, 4);
    ctx.fillRect(12, 14, 1, 4);
    ctx.fillRect(19, 14, 1, 4);
    ctx.fillRect(25, 14, 1, 4);
    ctx.fillRect(13, 15, 6, 1);
  }

  // Rosy cheeks + gentle mouth
  ctx.fillStyle = '#fda4af';
  ctx.fillRect(5, 20, 3, 2);
  ctx.fillRect(24, 20, 3, 2);

  ctx.fillStyle = gender === 'female' ? '#e11d48' : '#7c2d12';
  ctx.fillRect(13, 24, 6, 2);

  const texture = new THREE.CanvasTexture(canvas);
  texture.magFilter = THREE.NearestFilter;
  texture.minFilter = THREE.NearestFilter;
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

function addSteamWisps(parent: THREE.Group, yStart: number): void {
  const steamMat = new THREE.MeshBasicMaterial({ color: 0xf8fafc, transparent: true, opacity: 0.6 });
  for (let i = 0; i < 2; i++) {
    const wisp = new THREE.Mesh(new THREE.BoxGeometry(0.035, 0.045, 0.035), steamMat);
    wisp.position.set((i - 0.5) * 0.04, yStart + i * 0.055, 0);
    parent.add(wisp);
  }
}

export function rebuildHeldItemProp(rig: AvatarRig): void {
  while (rig.heldGroup.children.length > 0) {
    rig.heldGroup.remove(rig.heldGroup.children[0]);
  }

  const itemId = rig.state.heldItemId;
  const label = rig.state.heldItem;
  if (!label) {
    rig.heldGroup.visible = false;
    return;
  }

  rig.heldGroup.visible = true;
  const heated = Boolean(rig.state.heldHeated);
  const woodMat = new THREE.MeshLambertMaterial({ color: 0x92400e });

  if (itemId === 'marshmallow') {
    const stick = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.014, 0.44, 6), woodMat);
    stick.rotation.x = Math.PI / 2.4;
    stick.position.set(0, 0.05, 0.16);
    rig.heldGroup.add(stick);

    const mColors = heated ? [0xd97706, 0xfbbf24, 0x92400e] : [0xf8fafc, 0xfbcfe8, 0xf8fafc];
    for (let i = 0; i < 3; i++) {
      const m = new THREE.Mesh(
        new THREE.CylinderGeometry(0.042, 0.042, 0.06, 8),
        new THREE.MeshLambertMaterial({ color: mColors[i] })
      );
      m.rotation.x = Math.PI / 2.4;
      m.position.set(0, 0.09 + i * 0.025, 0.25 + i * 0.055);
      rig.heldGroup.add(m);
    }
    if (heated) addSteamWisps(rig.heldGroup, 0.2);
    return;
  }

  if (itemId === 'misir') {
    const stick = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.014, 0.24, 6), woodMat);
    stick.position.set(0, 0.06, 0.04);
    rig.heldGroup.add(stick);

    const cob = new THREE.Mesh(
      new THREE.CylinderGeometry(0.048, 0.055, 0.2, 8),
      new THREE.MeshLambertMaterial({ color: heated ? 0xea580c : 0xfacc15 })
    );
    cob.position.set(0, 0.2, 0.04);
    rig.heldGroup.add(cob);

    const charSpot = new THREE.Mesh(
      new THREE.BoxGeometry(0.04, 0.09, 0.115),
      new THREE.MeshLambertMaterial({ color: heated ? 0x451a03 : 0xd97706 })
    );
    charSpot.position.set(0, 0.21, 0.04);
    rig.heldGroup.add(charSpot);
    if (heated) addSteamWisps(rig.heldGroup, 0.34);
    return;
  }

  if (itemId === 'cay' || itemId === 'ince_cay') {
    const saucer = new THREE.Mesh(
      new THREE.CylinderGeometry(0.095, 0.075, 0.02, 10),
      new THREE.MeshLambertMaterial({ color: 0xf8fafc })
    );
    saucer.position.set(0, 0, 0.06);
    rig.heldGroup.add(saucer);

    const glass = new THREE.Mesh(
      new THREE.CylinderGeometry(0.048, 0.036, 0.14, 10),
      new THREE.MeshLambertMaterial({ color: 0x991b1b })
    );
    glass.position.set(0, 0.08, 0.06);
    rig.heldGroup.add(glass);

    const rim = new THREE.Mesh(
      new THREE.CylinderGeometry(0.052, 0.048, 0.02, 10),
      new THREE.MeshLambertMaterial({ color: 0xe2e8f0 })
    );
    rim.position.set(0, 0.145, 0.06);
    rig.heldGroup.add(rim);
    addSteamWisps(rig.heldGroup, 0.19);
    return;
  }

  if (itemId === 'cikolata' || itemId === 'latte' || itemId === 'turk_kahvesi') {
    const mugColor = itemId === 'cikolata' ? 0x7c2d12 : itemId === 'latte' ? 0xf8fafc : 0x0ea5e9;
    const mug = new THREE.Mesh(
      new THREE.CylinderGeometry(0.065, 0.055, 0.14, 10),
      new THREE.MeshLambertMaterial({ color: mugColor })
    );
    mug.position.set(0, 0.06, 0.06);
    rig.heldGroup.add(mug);

    const topFill = new THREE.Mesh(
      new THREE.CylinderGeometry(0.058, 0.058, 0.015, 10),
      new THREE.MeshLambertMaterial({ color: itemId === 'latte' ? 0xd6b37c : 0x3b1e0a })
    );
    topFill.position.set(0, 0.128, 0.06);
    rig.heldGroup.add(topFill);

    if (itemId === 'cikolata') {
      const miniM = new THREE.Mesh(
        new THREE.BoxGeometry(0.03, 0.03, 0.03),
        new THREE.MeshLambertMaterial({ color: 0xfef3c7 })
      );
      miniM.position.set(0.01, 0.145, 0.06);
      rig.heldGroup.add(miniM);
    }
    if (heated || itemId === 'turk_kahvesi' || itemId === 'latte') {
      addSteamWisps(rig.heldGroup, 0.18);
    }
    return;
  }

  if (itemId === 'san_sebastian' || itemId === 'kruvasan' || itemId === 'simit_cay' || itemId === 'nachos') {
    const plate = new THREE.Mesh(
      new THREE.CylinderGeometry(0.11, 0.09, 0.02, 12),
      new THREE.MeshLambertMaterial({ color: 0xf8fafc })
    );
    plate.position.set(0, 0.01, 0.08);
    rig.heldGroup.add(plate);

    if (itemId === 'simit_cay') {
      const simit = new THREE.Mesh(
        new THREE.TorusGeometry(0.065, 0.022, 6, 12),
        new THREE.MeshLambertMaterial({ color: 0xb45309 })
      );
      simit.rotation.x = Math.PI / 2;
      simit.position.set(0, 0.035, 0.08);
      rig.heldGroup.add(simit);
    } else if (itemId === 'san_sebastian') {
      const cake = new THREE.Mesh(
        new THREE.BoxGeometry(0.11, 0.075, 0.09),
        new THREE.MeshLambertMaterial({ color: 0xfde68a })
      );
      cake.position.set(0, 0.055, 0.08);
      const topBurn = new THREE.Mesh(
        new THREE.BoxGeometry(0.112, 0.02, 0.092),
        new THREE.MeshLambertMaterial({ color: 0x78350f })
      );
      topBurn.position.set(0, 0.095, 0.08);
      rig.heldGroup.add(cake, topBurn);
    } else if (itemId === 'kruvasan') {
      const crois = new THREE.Mesh(
        new THREE.TorusGeometry(0.05, 0.024, 6, 8, Math.PI * 1.15),
        new THREE.MeshLambertMaterial({ color: 0xd97706 })
      );
      crois.rotation.x = Math.PI / 2;
      crois.position.set(0, 0.04, 0.08);
      rig.heldGroup.add(crois);
    } else {
      for (let i = 0; i < 4; i++) {
        const chip = new THREE.Mesh(
          new THREE.ConeGeometry(0.04, 0.06, 3),
          new THREE.MeshLambertMaterial({ color: 0xfacc15 })
        );
        chip.position.set((i - 1.5) * 0.025, 0.045, 0.08 + (i % 2) * 0.02);
        chip.rotation.z = (i - 1.5) * 0.35;
        rig.heldGroup.add(chip);
      }
    }
    return;
  }

  if (itemId === 'dondurma') {
    const cone = new THREE.Mesh(
      new THREE.ConeGeometry(0.05, 0.14, 8),
      new THREE.MeshLambertMaterial({ color: 0xd97706 })
    );
    cone.rotation.x = Math.PI;
    cone.position.set(0, 0.06, 0.05);
    const scoop = new THREE.Mesh(
      new THREE.SphereGeometry(0.058, 10, 10),
      new THREE.MeshLambertMaterial({ color: 0xf472b6 })
    );
    scoop.position.set(0, 0.14, 0.05);
    rig.heldGroup.add(cone, scoop);
    return;
  }

  // Drinks: limonata, mojito, kokteyl, enerji
  const drinkColor =
    itemId === 'limonata'
      ? 0xfacc15
      : itemId === 'mojito'
        ? 0x10b981
        : itemId === 'kokteyl'
          ? 0xec4899
          : 0x06b6d4;
  const cup = new THREE.Mesh(
    new THREE.CylinderGeometry(0.055, 0.042, 0.16, 10),
    new THREE.MeshLambertMaterial({ color: drinkColor })
  );
  cup.position.set(0, 0.07, 0.06);
  const straw = new THREE.Mesh(
    new THREE.CylinderGeometry(0.008, 0.008, 0.14, 6),
    new THREE.MeshBasicMaterial({ color: 0xf8fafc })
  );
  straw.position.set(0.02, 0.17, 0.06);
  straw.rotation.z = -0.22;
  rig.heldGroup.add(cup, straw);
}

export function buildAvatarRig(
  state: PlayerState,
  isSelf: boolean,
  onClickNameplate?: (player: PlayerState) => void
): AvatarRig {
  const seed = hashString(state.nickname + state.gender);
  const shirtHex = SHIRT_COLORS[seed % SHIRT_COLORS.length];
  const hairHex = HAIR_COLORS[(seed >> 3) % HAIR_COLORS.length];
  const skinHex = SKIN_TONES[(seed >> 5) % SKIN_TONES.length];
  const hasGlasses = (seed % 3) === 0;
  const hasCap = state.gender === 'male' && (seed % 4) === 1;

  const root = new THREE.Group();
  root.position.set(state.x, 0, state.z);
  root.rotation.y = state.rotY;

  const bodyGroup = new THREE.Group();
  root.add(bodyGroup);

  const skinMat = new THREE.MeshLambertMaterial({ color: skinHex });
  const shirtMat = new THREE.MeshLambertMaterial({ color: shirtHex });
  const pantsMat = new THREE.MeshLambertMaterial({ color: 0x1e3a8a });
  const hairMat = new THREE.MeshLambertMaterial({ color: hairHex });
  const shoeMat = new THREE.MeshLambertMaterial({ color: 0x451a03 });

  // Head with pixel-art front face (+Z)
  const faceTex = createPixelFaceTexture(skinHex, hairHex, hasGlasses, state.gender);
  const headMaterials = [
    skinMat,
    skinMat,
    hairMat,
    skinMat,
    new THREE.MeshLambertMaterial({ map: faceTex }),
    hairMat,
  ];
  const head = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.56, 0.56), headMaterials);
  head.position.set(0, 1.38, 0);
  head.castShadow = true;
  bodyGroup.add(head);

  if (state.gender === 'female') {
    const backHair = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.72, 0.24), hairMat);
    backHair.position.set(0, 1.3, -0.2);
    bodyGroup.add(backHair);
  } else if (hasCap) {
    const capTop = new THREE.Mesh(
      new THREE.BoxGeometry(0.6, 0.16, 0.6),
      new THREE.MeshLambertMaterial({ color: 0x0284c7 })
    );
    capTop.position.set(0, 1.7, 0);
    bodyGroup.add(capTop);
    const capBrim = new THREE.Mesh(
      new THREE.BoxGeometry(0.58, 0.06, 0.28),
      new THREE.MeshLambertMaterial({ color: 0x0369a1 })
    );
    capBrim.position.set(0, 1.63, 0.34);
    bodyGroup.add(capBrim);
  }

  // Torso
  const torso = new THREE.Mesh(new THREE.BoxGeometry(0.54, 0.62, 0.3), shirtMat);
  torso.position.set(0, 0.78, 0);
  torso.castShadow = true;
  bodyGroup.add(torso);

  // Arms
  const armGeo = new THREE.BoxGeometry(0.18, 0.54, 0.18);
  const leftArm = new THREE.Mesh(armGeo, shirtMat);
  leftArm.position.set(-0.37, 0.8, 0);
  bodyGroup.add(leftArm);

  const rightArm = new THREE.Mesh(armGeo, shirtMat);
  rightArm.position.set(0.37, 0.8, 0);
  bodyGroup.add(rightArm);

  // Held food/drink prop group
  const heldGroup = new THREE.Group();
  heldGroup.position.set(0.38, 0.58, 0.18);
  heldGroup.visible = false;
  bodyGroup.add(heldGroup);

  // Fanning cardboard prop (shown during fan_grill)
  const fanCard = new THREE.Mesh(
    new THREE.BoxGeometry(0.04, 0.32, 0.26),
    new THREE.MeshLambertMaterial({ color: 0xd97706 })
  );
  fanCard.position.set(0.38, 0.65, 0.34);
  fanCard.visible = false;
  bodyGroup.add(fanCard);

  // Fishing rod (hidden unless fishing)
  const rodGroup = new THREE.Group();
  const rodStick = new THREE.Mesh(
    new THREE.BoxGeometry(0.05, 0.05, 1.6),
    new THREE.MeshLambertMaterial({ color: 0x92400e })
  );
  rodStick.position.set(0.38, 0.85, 0.9);
  rodStick.rotation.x = -0.35;
  rodGroup.add(rodStick);
  rodGroup.visible = false;
  bodyGroup.add(rodGroup);

  // Legs
  const legGeo = new THREE.BoxGeometry(0.22, 0.48, 0.22);
  const leftLeg = new THREE.Mesh(legGeo, pantsMat);
  leftLeg.position.set(-0.14, 0.24, 0);
  bodyGroup.add(leftLeg);

  const rightLeg = new THREE.Mesh(legGeo, pantsMat);
  rightLeg.position.set(0.14, 0.24, 0);
  bodyGroup.add(rightLeg);

  const leftShoe = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.1, 0.28), shoeMat);
  leftShoe.position.set(0, -0.22, 0.03);
  leftLeg.add(leftShoe);

  const rightShoe = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.1, 0.28), shoeMat);
  rightShoe.position.set(0, -0.22, 0.03);
  rightLeg.add(rightShoe);

  // CSS2D Nameplate & Speech Bubble
  const labelWrap = document.createElement('div');
  labelWrap.className = 'flex flex-col items-center pointer-events-none';

  const bubbleEl = document.createElement('div');
  bubbleEl.className = 'speech-bubble hidden';
  labelWrap.appendChild(bubbleEl);

  const nameEl = document.createElement('button');
  nameEl.type = 'button';
  nameEl.className = `name-badge ${isSelf ? 'me' : ''}`;
  nameEl.textContent = state.nickname;
  if (!isSelf && onClickNameplate) {
    nameEl.addEventListener('click', (e) => {
      e.stopPropagation();
      onClickNameplate(state);
    });
  }
  labelWrap.appendChild(nameEl);

  const labelObj = new CSS2DObject(labelWrap);
  labelObj.position.set(0, 2.02, 0);
  bodyGroup.add(labelObj);

  const rig: AvatarRig = {
    root,
    bodyGroup,
    leftArm,
    rightArm,
    leftLeg,
    rightLeg,
    heldGroup,
    fanCard,
    rodGroup,
    labelWrap,
    bubbleEl,
    nameEl,
    bubbleTimer: null,
    state: { ...state },
    targetX: state.x,
    targetZ: state.z,
    targetRotY: state.rotY,
    actionDurationMs: 2000,
  };
  rebuildHeldItemProp(rig);
  return rig;
}

export function showSpeechBubble(rig: AvatarRig, text: string, durationMs = 5500): void {
  rig.bubbleEl.textContent = text;
  rig.bubbleEl.classList.remove('hidden');
  if (rig.bubbleTimer !== null) {
    window.clearTimeout(rig.bubbleTimer);
  }
  rig.bubbleTimer = window.setTimeout(() => {
    rig.bubbleEl.classList.add('hidden');
    rig.bubbleTimer = null;
  }, durationMs);
}

function lerpAngle(current: number, target: number, alpha: number): number {
  let diff = target - current;
  while (diff > Math.PI) diff -= Math.PI * 2;
  while (diff < -Math.PI) diff += Math.PI * 2;
  return current + diff * alpha;
}

export function animateAvatarRig(rig: AvatarRig, elapsed: number, delta: number): void {
  const now = Date.now();
  const activeAction = rig.state.actionUntil > now ? rig.state.action : null;
  const lerpAlpha = Math.min(1, delta * 10);

  // Reset base transforms
  rig.bodyGroup.position.y = 0;
  rig.leftLeg.rotation.x = 0;
  rig.rightLeg.rotation.x = 0;
  rig.leftArm.rotation.x = 0;
  rig.rightArm.rotation.x = 0;
  rig.leftArm.rotation.z = 0;
  rig.rightArm.rotation.z = 0;
  rig.heldGroup.position.set(0.38, 0.58, 0.18);
  rig.heldGroup.rotation.set(0, 0, 0);
  rig.fanCard.visible = false;
  rig.rodGroup.visible = activeAction === 'fish';
  rig.heldGroup.visible = Boolean(rig.state.heldItem);

  const duration = Math.max(500, rig.actionDurationMs);
  const progress = activeAction
    ? Math.max(0, Math.min(1, 1 - (rig.state.actionUntil - now) / duration))
    : 0;

  if (activeAction === 'pee') {
    const dirLen = Math.hypot(rig.targetX, rig.targetZ) || 1;
    const spotX = rig.peeSpot?.spotX ?? (rig.targetX / dirLen) * 7.2;
    const spotZ = rig.peeSpot?.spotZ ?? (rig.targetZ / dirLen) * 7.2;
    const treeX = rig.peeSpot?.treeX ?? (rig.targetX / dirLen) * 8.4;
    const treeZ = rig.peeSpot?.treeZ ?? (rig.targetZ / dirLen) * 8.4;

    const outAngle = Math.atan2(spotX - rig.targetX, spotZ - rig.targetZ);
    const faceTreeAngle = Math.atan2(treeX - spotX, treeZ - spotZ);
    const backAngle = Math.atan2(rig.targetX - spotX, rig.targetZ - spotZ);

    let destX = spotX;
    let destZ = spotZ;
    let destRot = outAngle;
    let walking = false;

    if (progress < 0.28) {
      const t = progress / 0.28;
      destX = rig.targetX + (spotX - rig.targetX) * t;
      destZ = rig.targetZ + (spotZ - rig.targetZ) * t;
      destRot = outAngle;
      walking = true;
    } else if (progress < 0.72) {
      destX = spotX;
      destZ = spotZ;
      // Face the selected tree trunk (back turned toward campfire & camera)
      destRot = faceTreeAngle;
    } else {
      const t = (progress - 0.72) / 0.28;
      destX = spotX + (rig.targetX - spotX) * t;
      destZ = spotZ + (rig.targetZ - spotZ) * t;
      destRot = backAngle;
      walking = true;
    }

    rig.root.position.x += (destX - rig.root.position.x) * Math.min(1, delta * 9);
    rig.root.position.z += (destZ - rig.root.position.z) * Math.min(1, delta * 9);
    rig.root.rotation.y = lerpAngle(rig.root.rotation.y, destRot, Math.min(1, delta * 12));

    if (walking) {
      const swing = Math.sin(elapsed * 11) * 0.65;
      rig.leftLeg.rotation.x = swing;
      rig.rightLeg.rotation.x = -swing;
      rig.leftArm.rotation.x = -swing * 0.6;
      rig.rightArm.rotation.x = swing * 0.6;
    } else {
      rig.bodyGroup.position.y = Math.sin(elapsed * 5) * 0.02;
    }
    return;
  }

  if (activeAction === 'fan_grill') {
    // Mangal stands at (-4.6, 1.5); stand on its right side (-3.65, 1.5) facing -X (-Math.PI/2)
    const grillX = -3.65;
    const grillZ = 1.5;
    const toGrillRot = Math.atan2(grillX - rig.targetX, grillZ - rig.targetZ);
    const toSeatRot = Math.atan2(rig.targetX - grillX, rig.targetZ - grillZ);

    let destX = grillX;
    let destZ = grillZ;
    let destRot = -Math.PI / 2;
    let walking = false;

    if (progress < 0.26) {
      const t = progress / 0.26;
      destX = rig.targetX + (grillX - rig.targetX) * t;
      destZ = rig.targetZ + (grillZ - rig.targetZ) * t;
      destRot = toGrillRot;
      walking = true;
    } else if (progress < 0.72) {
      destX = grillX;
      destZ = grillZ;
      destRot = -Math.PI / 2;
      rig.fanCard.visible = true;
      rig.rightArm.rotation.x = -1.1 + Math.sin(elapsed * 18) * 0.55;
      rig.fanCard.position.y = 0.72 + Math.sin(elapsed * 18) * 0.14;
      rig.fanCard.rotation.z = Math.sin(elapsed * 18) * 0.35;
    } else {
      const t = (progress - 0.72) / 0.28;
      destX = grillX + (rig.targetX - grillX) * t;
      destZ = grillZ + (rig.targetZ - grillZ) * t;
      destRot = toSeatRot;
      walking = true;
    }

    rig.root.position.x += (destX - rig.root.position.x) * Math.min(1, delta * 9);
    rig.root.position.z += (destZ - rig.root.position.z) * Math.min(1, delta * 9);
    rig.root.rotation.y = lerpAngle(rig.root.rotation.y, destRot, Math.min(1, delta * 12));

    if (walking) {
      const swing = Math.sin(elapsed * 11) * 0.65;
      rig.leftLeg.rotation.x = swing;
      rig.rightLeg.rotation.x = -swing;
      rig.leftArm.rotation.x = -swing * 0.6;
      rig.rightArm.rotation.x = swing * 0.6;
    }
    return;
  }

  if (activeAction === 'jump_fire') {
    // Run in from seat to near-fire edge, leap over the fire to opposite side, then run back to seat
    const edgeX = rig.targetX * 0.45;
    const edgeZ = rig.targetZ * 0.45;
    const oppX = -rig.targetX * 0.58;
    const oppZ = -rig.targetZ * 0.58;
    const sideX = -rig.targetZ * 0.75;
    const sideZ = rig.targetX * 0.75;

    let destX = rig.targetX;
    let destZ = rig.targetZ;
    let destRot = Math.atan2(-rig.targetX, -rig.targetZ);

    if (progress < 0.25) {
      const t = progress / 0.25;
      destX = rig.targetX + (edgeX - rig.targetX) * t;
      destZ = rig.targetZ + (edgeZ - rig.targetZ) * t;
      destRot = Math.atan2(edgeX - rig.targetX, edgeZ - rig.targetZ);
      const swing = Math.sin(elapsed * 14) * 0.75;
      rig.leftLeg.rotation.x = swing;
      rig.rightLeg.rotation.x = -swing;
    } else if (progress < 0.58) {
      const t = (progress - 0.25) / 0.33;
      destX = edgeX + (oppX - edgeX) * t;
      destZ = edgeZ + (oppZ - edgeZ) * t;
      destRot = Math.atan2(oppX - edgeX, oppZ - edgeZ);
      rig.bodyGroup.position.y = Math.sin(t * Math.PI) * 1.95;
      rig.leftArm.rotation.z = -1.25;
      rig.rightArm.rotation.z = 1.25;
      rig.leftLeg.rotation.x = -0.5;
      rig.rightLeg.rotation.x = 0.45;
    } else {
      // Loop back around the fire side to seat
      const t = (progress - 0.58) / 0.42;
      if (t < 0.5) {
        const u = t / 0.5;
        destX = oppX + (sideX - oppX) * u;
        destZ = oppZ + (sideZ - oppZ) * u;
        destRot = Math.atan2(sideX - oppX, sideZ - oppZ);
      } else {
        const u = (t - 0.5) / 0.5;
        destX = sideX + (rig.targetX - sideX) * u;
        destZ = sideZ + (rig.targetZ - sideZ) * u;
        destRot = Math.atan2(rig.targetX - sideX, rig.targetZ - sideZ);
      }
      const swing = Math.sin(elapsed * 14) * 0.75;
      rig.leftLeg.rotation.x = swing;
      rig.rightLeg.rotation.x = -swing;
    }

    rig.root.position.x += (destX - rig.root.position.x) * Math.min(1, delta * 12);
    rig.root.position.z += (destZ - rig.root.position.z) * Math.min(1, delta * 12);
    rig.root.rotation.y = lerpAngle(rig.root.rotation.y, destRot, Math.min(1, delta * 14));
    return;
  }

  // Standard movement & rotation toward target
  const dx = rig.targetX - rig.root.position.x;
  const dz = rig.targetZ - rig.root.position.z;
  const dist = Math.hypot(dx, dz);

  rig.root.position.x += dx * lerpAlpha;
  rig.root.position.z += dz * lerpAlpha;
  rig.root.rotation.y = lerpAngle(rig.root.rotation.y, rig.targetRotY, lerpAlpha);

  if (rig.state.dancing) {
    rig.bodyGroup.position.y = Math.abs(Math.sin(elapsed * 7 + rig.state.seatIndex)) * 0.2;
    rig.leftArm.rotation.z = -0.6 - Math.sin(elapsed * 7) * 0.6;
    rig.rightArm.rotation.z = 0.6 + Math.cos(elapsed * 7) * 0.6;
    rig.leftLeg.rotation.x = Math.sin(elapsed * 7) * 0.35;
    rig.rightLeg.rotation.x = -Math.sin(elapsed * 7) * 0.35;
    return;
  }

  if (rig.state.seated) {
    rig.bodyGroup.position.y = -0.14;
    rig.leftLeg.rotation.x = -Math.PI / 2.2;
    rig.rightLeg.rotation.x = -Math.PI / 2.2;

    if (activeAction === 'heat_item') {
      rig.rightArm.rotation.x = -1.25;
      rig.heldGroup.position.set(0.38, 0.85, 0.56);
      rig.heldGroup.rotation.x = -0.35;
    } else if (activeAction === 'consume_item') {
      rig.rightArm.rotation.x = -1.6 + Math.sin(elapsed * 12) * 0.25;
      rig.heldGroup.position.set(0.24, 1.15, 0.32);
    } else if (activeAction === 'throw_wood' || activeAction === 'simit') {
      rig.rightArm.rotation.x = -1.1 + Math.sin(elapsed * 14) * 0.5;
    } else {
      rig.leftArm.rotation.x = -0.45;
      rig.rightArm.rotation.x = rig.state.heldItem ? -0.85 : -0.45;
    }
    return;
  }

  if (dist > 0.04) {
    const swing = Math.sin(elapsed * 10) * 0.6;
    rig.leftLeg.rotation.x = swing;
    rig.rightLeg.rotation.x = -swing;
    rig.leftArm.rotation.x = -swing * 0.7;
    rig.rightArm.rotation.x = swing * 0.7;
  }
}
