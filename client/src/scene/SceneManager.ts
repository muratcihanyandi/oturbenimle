import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { CSS2DRenderer } from 'three/examples/jsm/renderers/CSS2DRenderer.js';
import type { BoardStroke, CampfireStatus, CinemaState, EnvironmentId, PlayerState } from '@shared/types';
import { AvatarRig, animateAvatarRig, buildAvatarRig, rebuildHeldItemProp, showSpeechBubble } from './AvatarBuilder';
import { BeachSceneHandle, buildBeachScene } from './environments/BeachScene';
import { CafeSceneHandle, buildCafeScene } from './environments/CafeScene';
import { CampfireSceneHandle, ScreenBounds, buildCampfireScene } from './environments/CampfireScene';
import { ClubSceneHandle, buildClubScene } from './environments/ClubScene';

export interface SceneCallbacks {
  onClickCinema: () => void;
  onClickBoard: () => void;
  onClickPlayer: (player: PlayerState) => void;
  onScreenBoundsChange?: (bounds: ScreenBounds | null) => void;
}

export class SceneManager {
  private readonly scene = new THREE.Scene();
  private readonly camera: THREE.PerspectiveCamera;
  private readonly renderer: THREE.WebGLRenderer;
  private readonly labelRenderer: CSS2DRenderer;
  private readonly controls: OrbitControls;
  private readonly clock = new THREE.Clock();

  private currentEnv: EnvironmentId | null = null;
  private envRoot: THREE.Group | null = null;
  private campfireHandle: CampfireSceneHandle | null = null;
  private cafeHandle: CafeSceneHandle | null = null;
  private beachHandle: BeachSceneHandle | null = null;
  private clubHandle: ClubSceneHandle | null = null;

  private readonly avatars = new Map<string, AvatarRig>();
  private selfId: string | null = null;
  private rafId = 0;
  private readonly raycaster = new THREE.Raycaster();
  private readonly pointerNdc = new THREE.Vector2();
  private pointerDownPos = { x: 0, y: 0 };

  constructor(
    canvasContainer: HTMLElement,
    labelContainer: HTMLElement,
    private readonly callbacks: SceneCallbacks
  ) {
    const width = window.innerWidth;
    const height = window.innerHeight;

    this.camera = new THREE.PerspectiveCamera(54, width / height, 0.1, 140);
    this.camera.position.set(0, 6.4, 9.6);

    this.renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
    this.renderer.setSize(width, height);
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.15;
    canvasContainer.appendChild(this.renderer.domElement);

    this.labelRenderer = new CSS2DRenderer();
    this.labelRenderer.setSize(width, height);
    labelContainer.appendChild(this.labelRenderer.domElement);

    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.08;
    this.controls.enablePan = false;
    this.controls.mouseButtons = {
      LEFT: THREE.MOUSE.ROTATE,
      MIDDLE: THREE.MOUSE.DOLLY,
      RIGHT: undefined as unknown as THREE.MOUSE,
    };
    this.controls.touches = {
      ONE: THREE.TOUCH.ROTATE,
      TWO: THREE.TOUCH.DOLLY_ROTATE,
    };
    this.controls.maxPolarAngle = Math.PI / 2 - 0.06;
    this.controls.minDistance = 4;
    this.controls.maxDistance = 18;
    this.controls.target.set(0, 1.1, 0);

    const dom = this.renderer.domElement;
    dom.addEventListener('pointerdown', this.onCanvasPointerDown);
    dom.addEventListener('pointerup', this.onCanvasPointerUp);
    dom.addEventListener('pointermove', this.onCanvasPointerMove);

    window.addEventListener('resize', this.handleResize);
    this.updateCameraForViewport();
    this.rafId = requestAnimationFrame(this.animate);
  }

  private updateCameraForViewport(): void {
    const w = window.innerWidth;
    const h = window.innerHeight || 1;
    const aspect = w / h;
    this.camera.aspect = aspect;
    this.camera.fov = aspect < 0.85 ? 64 : 54;
    this.camera.updateProjectionMatrix();
  }

  private isHittingCinemaScreen(clientX: number, clientY: number): boolean {
    if (!this.campfireHandle || this.currentEnv !== 'campfire') return false;
    const rect = this.renderer.domElement.getBoundingClientRect();
    this.pointerNdc.x = ((clientX - rect.left) / rect.width) * 2 - 1;
    this.pointerNdc.y = -((clientY - rect.top) / rect.height) * 2 + 1;
    this.raycaster.setFromCamera(this.pointerNdc, this.camera);
    const hits = this.raycaster.intersectObject(this.campfireHandle.screenSurface, false);
    return hits.length > 0;
  }

  private onCanvasPointerDown = (e: PointerEvent): void => {
    this.pointerDownPos = { x: e.clientX, y: e.clientY };
  };

  private onCanvasPointerMove = (e: PointerEvent): void => {
    const hit = this.isHittingCinemaScreen(e.clientX, e.clientY);
    this.renderer.domElement.style.cursor = hit ? 'pointer' : '';
  };

  private onCanvasPointerUp = (e: PointerEvent): void => {
    const dist = Math.hypot(e.clientX - this.pointerDownPos.x, e.clientY - this.pointerDownPos.y);
    const threshold = e.pointerType === 'touch' ? 24 : 18;
    if (dist > threshold) return;
    if (this.isHittingCinemaScreen(e.clientX, e.clientY)) {
      this.callbacks.onClickCinema();
    }
  };

  private handleResize = (): void => {
    const w = window.innerWidth;
    const h = window.innerHeight;
    this.updateCameraForViewport();
    this.renderer.setSize(w, h);
    this.labelRenderer.setSize(w, h);
  };

  setEnvironment(env: EnvironmentId): void {
    if (this.currentEnv === env && this.envRoot) return;
    this.clearEnvironment();
    this.currentEnv = env;

    const maxCampfireYaw = (75 * Math.PI) / 180;

    if (env === 'campfire') {
      this.scene.background = new THREE.Color(0x0b1220);
      this.scene.fog = new THREE.Fog(0x0b1220, 22, 52);
      this.campfireHandle = buildCampfireScene();
      this.envRoot = this.campfireHandle.group;
      this.camera.position.set(0, 5.8, 9.5);
      this.controls.target.set(0, 1.1, -0.5);
      this.controls.minAzimuthAngle = -maxCampfireYaw;
      this.controls.maxAzimuthAngle = maxCampfireYaw;
    } else if (env === 'cafe') {
      this.scene.background = new THREE.Color(0x2b190e);
      this.scene.fog = new THREE.Fog(0x2b190e, 18, 36);
      this.cafeHandle = buildCafeScene(this.callbacks.onClickBoard);
      this.envRoot = this.cafeHandle.group;
      this.camera.position.set(0, 4.2, 6.2);
      this.controls.target.set(0, 1.2, -0.8);
      this.controls.minAzimuthAngle = -Infinity;
      this.controls.maxAzimuthAngle = Infinity;
    } else if (env === 'beach') {
      this.scene.background = new THREE.Color(0x2b1e4a);
      this.scene.fog = new THREE.Fog(0x4c2a4f, 28, 70);
      this.beachHandle = buildBeachScene();
      this.envRoot = this.beachHandle.group;
      this.camera.position.set(0, 3.8, 6.8);
      this.controls.target.set(0, 1.2, -2.5);
      this.controls.minAzimuthAngle = -Infinity;
      this.controls.maxAzimuthAngle = Infinity;
    } else {
      this.scene.background = new THREE.Color(0x0d081c);
      this.scene.fog = new THREE.Fog(0x0d081c, 20, 44);
      this.clubHandle = buildClubScene();
      this.envRoot = this.clubHandle.group;
      this.camera.position.set(0, 5.4, 8.8);
      this.controls.target.set(0, 1.1, -0.8);
      this.controls.minAzimuthAngle = -Infinity;
      this.controls.maxAzimuthAngle = Infinity;
    }

    if (this.envRoot) {
      this.scene.add(this.envRoot);
    }
    this.controls.update();
  }

  private clearEnvironment(): void {
    this.campfireHandle?.dispose();
    this.cafeHandle?.dispose();
    this.beachHandle?.dispose();
    this.clubHandle?.dispose();
    this.campfireHandle = null;
    this.cafeHandle = null;
    this.beachHandle = null;
    this.clubHandle = null;

    if (this.envRoot) {
      this.scene.remove(this.envRoot);
      this.envRoot = null;
    }
  }

  syncPlayers(players: PlayerState[], selfId: string): void {
    this.selfId = selfId;
    const activeIds = new Set(players.map((p) => p.id));

    for (const id of this.avatars.keys()) {
      if (!activeIds.has(id)) {
        this.removePlayer(id);
      }
    }

    for (const p of players) {
      if (this.avatars.has(p.id)) {
        this.updatePlayer(p);
      } else {
        this.addPlayer(p);
      }
    }
  }

  addPlayer(player: PlayerState): void {
    if (this.avatars.has(player.id)) {
      this.updatePlayer(player);
      return;
    }
    const rig = buildAvatarRig(player, player.id === this.selfId, (clicked) => {
      this.callbacks.onClickPlayer(clicked);
    });
    this.avatars.set(player.id, rig);
    this.scene.add(rig.root);
  }

  removePlayer(id: string): void {
    const rig = this.avatars.get(id);
    if (!rig) return;
    if (rig.bubbleTimer !== null) {
      window.clearTimeout(rig.bubbleTimer);
    }
    rig.labelWrap.remove();
    this.scene.remove(rig.root);
    this.avatars.delete(id);
  }

  clearPlayers(): void {
    for (const id of Array.from(this.avatars.keys())) {
      this.removePlayer(id);
    }
  }

  updatePlayer(player: PlayerState): void {
    const rig = this.avatars.get(player.id);
    if (!rig) return;
    rig.state = { ...player };
    rig.targetX = player.x;
    rig.targetZ = player.z;
    rig.targetRotY = player.rotY;
  }

  updatePlayerMove(id: string, x: number, z: number, rotY: number, seated: boolean): void {
    const rig = this.avatars.get(id);
    if (!rig) return;
    rig.state.x = x;
    rig.state.z = z;
    rig.state.rotY = rotY;
    rig.state.seated = seated;
    rig.targetX = x;
    rig.targetZ = z;
    rig.targetRotY = rotY;
  }

  getSelfPosition(): { x: number; z: number; rotY: number } | null {
    if (!this.selfId) return null;
    const rig = this.avatars.get(this.selfId);
    if (!rig) return null;
    return { x: rig.targetX, z: rig.targetZ, rotY: rig.targetRotY };
  }

  setSelfLocalMove(x: number, z: number, rotY: number): void {
    if (!this.selfId) return;
    const rig = this.avatars.get(this.selfId);
    if (!rig) return;
    rig.state.seated = false;
    rig.state.x = x;
    rig.state.z = z;
    rig.state.rotY = rotY;
    rig.targetX = x;
    rig.targetZ = z;
    rig.targetRotY = rotY;
  }

  triggerPlayerAction(
    playerId: string,
    action: string,
    until?: number,
    meta?: Record<string, string | number | boolean>,
    heldItem?: string,
    heldItemId?: string
  ): void {
    const rig = this.avatars.get(playerId);
    if (rig) {
      if (action === 'dance_toggle' && typeof meta?.dancing === 'boolean') {
        rig.state.dancing = meta.dancing;
      } else if (action === 'stand_toggle' && typeof meta?.seated === 'boolean') {
        rig.state.seated = meta.seated;
      } else if (action === 'order_item' && heldItem) {
        rig.state.heldItem = heldItem;
        rig.state.heldItemId = heldItemId ?? null;
        rig.state.heldHeated = false;
        rebuildHeldItemProp(rig);
      } else if (action === 'heat_item') {
        rig.state.heldHeated = true;
        rebuildHeldItemProp(rig);
        if (until) {
          rig.state.action = action;
          rig.state.actionUntil = until;
          rig.actionDurationMs = Math.max(500, until - Date.now());
        }
      } else if (action === 'consume_item') {
        rig.state.heldItem = null;
        rig.state.heldItemId = null;
        rig.state.heldHeated = false;
        rebuildHeldItemProp(rig);
        if (until) {
          rig.state.action = action;
          rig.state.actionUntil = until;
          rig.actionDurationMs = Math.max(500, until - Date.now());
        }
      } else if (until) {
        rig.state.action = action;
        rig.state.actionUntil = until;
        rig.actionDurationMs = Math.max(500, until - Date.now());
        if (
          action === 'pee' &&
          typeof meta?.spotX === 'number' &&
          typeof meta?.spotZ === 'number' &&
          typeof meta?.treeX === 'number' &&
          typeof meta?.treeZ === 'number'
        ) {
          rig.peeSpot = {
            spotX: meta.spotX,
            spotZ: meta.spotZ,
            treeX: meta.treeX,
            treeZ: meta.treeZ,
          };
        }
      }
      if (action === 'pee') {
        showSpeechBubble(rig, 'Bi dakka geliyorum 🌲', 4500);
      }
    }

    if (action === 'throw_wood') {
      this.campfireHandle?.triggerThrowWood();
    }
    if (action === 'fan_grill') {
      this.campfireHandle?.triggerFanGrill();
    }
    if (action === 'simit') {
      this.beachHandle?.triggerSeagulls();
    }
  }

  setCampfireStatus(status: CampfireStatus): void {
    this.campfireHandle?.setStatus(status);
  }

  showPlayerChatBubble(playerId: string, text: string): void {
    const rig = this.avatars.get(playerId);
    if (!rig) return;
    showSpeechBubble(rig, text);
  }

  updateCinema(cinema: CinemaState | null): void {
    this.campfireHandle?.updateCinemaLabel(cinema);
  }

  applyBoardStroke(stroke: BoardStroke): void {
    this.cafeHandle?.applyStroke(stroke);
  }

  resetBoard(strokes: BoardStroke[]): void {
    this.cafeHandle?.resetBoard(strokes);
  }

  private animate = (): void => {
    this.rafId = requestAnimationFrame(this.animate);
    const delta = Math.min(0.1, this.clock.getDelta());
    const elapsed = this.clock.elapsedTime;

    this.campfireHandle?.update(elapsed, delta, this.camera.position);
    this.cafeHandle?.update(elapsed);
    this.beachHandle?.update(elapsed, delta);
    this.clubHandle?.update(elapsed);

    for (const rig of this.avatars.values()) {
      animateAvatarRig(rig, elapsed, delta);
    }

    this.controls.update();
    this.renderer.render(this.scene, this.camera);
    this.labelRenderer.render(this.scene, this.camera);

    if (this.callbacks.onScreenBoundsChange) {
      if (this.campfireHandle && this.currentEnv === 'campfire') {
        const bounds = this.campfireHandle.getScreenBounds(this.camera, window.innerWidth, window.innerHeight);
        this.callbacks.onScreenBoundsChange(bounds);
      } else {
        this.callbacks.onScreenBoundsChange(null);
      }
    }
  };

  dispose(): void {
    cancelAnimationFrame(this.rafId);
    window.removeEventListener('resize', this.handleResize);
    const dom = this.renderer.domElement;
    dom.removeEventListener('pointerdown', this.onCanvasPointerDown);
    dom.removeEventListener('pointerup', this.onCanvasPointerUp);
    dom.removeEventListener('pointermove', this.onCanvasPointerMove);
    this.clearPlayers();
    this.clearEnvironment();
    this.controls.dispose();
    this.renderer.dispose();
  }
}
