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
  heldMesh: THREE.Mesh;
  rodGroup: THREE.Group;
  labelWrap: HTMLDivElement;
  bubbleEl: HTMLDivElement;
  nameEl: HTMLButtonElement;
  bubbleTimer: number | null;
  state: PlayerState;
  targetX: number;
  targetZ: number;
  targetRotY: number;
}

const SHIRT_COLORS = [0x2563eb, 0x7c3aed, 0x059669, 0xe11d48, 0xd97706, 0x0ea5e9, 0xec4899, 0x10b981];
const HAIR_COLORS = [0x3b2314, 0x18181b, 0x92400e, 0xd97706, 0x57534e];
const SKIN_TONES = [0xfcd5b5, 0xf3c6a5, 0xe5b28a];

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
  canvas.width = 16;
  canvas.height = 16;
  const ctx = canvas.getContext('2d')!;

  const skin = `#${skinHex.toString(16).padStart(6, '0')}`;
  const hair = `#${hairHex.toString(16).padStart(6, '0')}`;

  ctx.fillStyle = skin;
  ctx.fillRect(0, 0, 16, 16);

  // Hair fringe at top
  ctx.fillStyle = hair;
  ctx.fillRect(0, 0, 16, 3);
  if (gender === 'female') {
    ctx.fillRect(0, 3, 2, 10);
    ctx.fillRect(14, 3, 2, 10);
  } else {
    ctx.fillRect(0, 3, 1, 4);
    ctx.fillRect(15, 3, 1, 4);
  }

  // Eyes (2x2 pixel blocks)
  ctx.fillStyle = '#0f172a';
  ctx.fillRect(4, 7, 2, 2);
  ctx.fillRect(10, 7, 2, 2);

  // Eye highlights
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(4, 7, 1, 1);
  ctx.fillRect(10, 7, 1, 1);

  if (hasGlasses) {
    ctx.fillStyle = '#1e293b';
    ctx.fillRect(3, 6, 4, 1);
    ctx.fillRect(9, 6, 4, 1);
    ctx.fillRect(7, 7, 2, 1);
    ctx.fillRect(3, 9, 4, 1);
    ctx.fillRect(9, 9, 4, 1);
  }

  // Rosy cheeks + smile
  ctx.fillStyle = '#fca5a5';
  ctx.fillRect(2, 10, 2, 1);
  ctx.fillRect(12, 10, 2, 1);

  ctx.fillStyle = gender === 'female' ? '#e11d48' : '#7c2d12';
  ctx.fillRect(6, 12, 4, 1);

  const texture = new THREE.CanvasTexture(canvas);
  texture.magFilter = THREE.NearestFilter;
  texture.minFilter = THREE.NearestFilter;
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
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

  // Head with pixel-art front face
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

  // Female long back hair or male cap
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

  // Held snack / drink prop
  const heldMesh = new THREE.Mesh(
    new THREE.BoxGeometry(0.16, 0.22, 0.16),
    new THREE.MeshLambertMaterial({ color: 0xf59e0b })
  );
  heldMesh.position.set(0.38, 0.65, 0.24);
  heldMesh.visible = Boolean(state.heldItem);
  bodyGroup.add(heldMesh);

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

  return {
    root,
    bodyGroup,
    leftArm,
    rightArm,
    leftLeg,
    rightLeg,
    heldMesh,
    rodGroup,
    labelWrap,
    bubbleEl,
    nameEl,
    bubbleTimer: null,
    state: { ...state },
    targetX: state.x,
    targetZ: state.z,
    targetRotY: state.rotY,
  };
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

export function animateAvatarRig(rig: AvatarRig, elapsed: number, delta: number): void {
  const now = Date.now();
  const activeAction = rig.state.actionUntil > now ? rig.state.action : null;

  // Smooth interpolation toward target position
  const dx = rig.targetX - rig.root.position.x;
  const dz = rig.targetZ - rig.root.position.z;
  const dist = Math.hypot(dx, dz);
  const lerpAlpha = Math.min(1, delta * 10);

  if (activeAction === 'pee') {
    // Walk away toward outer pine tree briefly
    const dirLen = Math.hypot(rig.targetX, rig.targetZ) || 1;
    const awayX = (rig.targetX / dirLen) * 6.8;
    const awayZ = (rig.targetZ / dirLen) * 6.8;
    rig.root.position.x += (awayX - rig.root.position.x) * Math.min(1, delta * 3);
    rig.root.position.z += (awayZ - rig.root.position.z) * Math.min(1, delta * 3);
  } else {
    rig.root.position.x += dx * lerpAlpha;
    rig.root.position.z += dz * lerpAlpha;
  }

  // Shortest angular lerp
  let rotDiff = rig.targetRotY - rig.root.rotation.y;
  while (rotDiff > Math.PI) rotDiff -= Math.PI * 2;
  while (rotDiff < -Math.PI) rotDiff += Math.PI * 2;
  rig.root.rotation.y += rotDiff * lerpAlpha;

  rig.heldMesh.visible = Boolean(rig.state.heldItem);
  rig.rodGroup.visible = activeAction === 'fish';

  // Reset base transforms
  rig.bodyGroup.position.y = 0;
  rig.leftLeg.rotation.x = 0;
  rig.rightLeg.rotation.x = 0;
  rig.leftArm.rotation.x = 0;
  rig.rightArm.rotation.x = 0;
  rig.leftArm.rotation.z = 0;
  rig.rightArm.rotation.z = 0;

  if (activeAction === 'jump_fire') {
    const progress = 1 - Math.max(0, (rig.state.actionUntil - now) / 1800);
    rig.bodyGroup.position.y = Math.sin(progress * Math.PI) * 1.4;
    rig.leftArm.rotation.z = -1.2;
    rig.rightArm.rotation.z = 1.2;
    return;
  }

  if (rig.state.dancing) {
    rig.bodyGroup.position.y = Math.abs(Math.sin(elapsed * 7 + rig.state.seatIndex)) * 0.2;
    rig.leftArm.rotation.z = -0.6 - Math.sin(elapsed * 7) * 0.6;
    rig.rightArm.rotation.z = 0.6 + Math.cos(elapsed * 7) * 0.6;
    rig.leftLeg.rotation.x = Math.sin(elapsed * 7) * 0.35;
    rig.rightLeg.rotation.x = -Math.sin(elapsed * 7) * 0.35;
    return;
  }

  if (rig.state.seated && activeAction !== 'pee') {
    rig.bodyGroup.position.y = -0.14;
    rig.leftLeg.rotation.x = -Math.PI / 2.2;
    rig.rightLeg.rotation.x = -Math.PI / 2.2;
    if (activeAction === 'throw_wood' || activeAction === 'fan_grill' || activeAction === 'simit') {
      rig.rightArm.rotation.x = -1.1 + Math.sin(elapsed * 14) * 0.5;
    } else {
      rig.leftArm.rotation.x = -0.45;
      rig.rightArm.rotation.x = -0.45;
    }
    return;
  }

  if (dist > 0.04 || activeAction === 'pee') {
    const swing = Math.sin(elapsed * 10) * 0.6;
    rig.leftLeg.rotation.x = swing;
    rig.rightLeg.rotation.x = -swing;
    rig.leftArm.rotation.x = -swing * 0.7;
    rig.rightArm.rotation.x = swing * 0.7;
  }
}
