export class Joystick {
  private readonly zone: HTMLElement;
  private readonly ring: HTMLElement;
  private readonly knob: HTMLElement;

  private active = false;
  private dragging = false;
  private vectorX = 0;
  private vectorY = 0;
  private readonly keysDown = new Set<string>();

  constructor() {
    this.zone = document.getElementById('mobile-joystick-zone')!;
    this.ring = document.getElementById('joystick-ring')!;
    this.knob = document.getElementById('joystick-knob')!;

    this.ring.addEventListener('pointerdown', this.onPointerDown);
    window.addEventListener('pointermove', this.onPointerMove);
    window.addEventListener('pointerup', this.onPointerUp);
    window.addEventListener('pointercancel', this.onPointerUp);

    window.addEventListener('keydown', this.onKeyDown);
    window.addEventListener('keyup', this.onKeyUp);
  }

  setVisible(visible: boolean): void {
    this.active = visible;
    if (visible) {
      this.zone.classList.remove('hidden');
    } else {
      this.zone.classList.add('hidden');
      this.resetStick();
    }
  }

  getInputVector(): { x: number; z: number } {
    if (!this.active) return { x: 0, z: 0 };

    let kx = 0;
    let kz = 0;
    if (this.keysDown.has('ArrowLeft') || this.keysDown.has('KeyA')) kx -= 1;
    if (this.keysDown.has('ArrowRight') || this.keysDown.has('KeyD')) kx += 1;
    if (this.keysDown.has('ArrowUp') || this.keysDown.has('KeyW')) kz -= 1;
    if (this.keysDown.has('ArrowDown') || this.keysDown.has('KeyS')) kz += 1;

    const x = this.vectorX !== 0 ? this.vectorX : kx;
    const z = this.vectorY !== 0 ? this.vectorY : kz;
    const mag = Math.hypot(x, z);
    if (mag > 1) {
      return { x: x / mag, z: z / mag };
    }
    return { x, z };
  }

  private onPointerDown = (e: PointerEvent): void => {
    if (!this.active) return;
    this.dragging = true;
    this.ring.setPointerCapture(e.pointerId);
    this.updateStick(e.clientX, e.clientY);
  };

  private onPointerMove = (e: PointerEvent): void => {
    if (!this.dragging) return;
    this.updateStick(e.clientX, e.clientY);
  };

  private onPointerUp = (): void => {
    if (!this.dragging) return;
    this.dragging = false;
    this.resetStick();
  };

  private updateStick(clientX: number, clientY: number): void {
    const rect = this.ring.getBoundingClientRect();
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    const maxRadius = rect.width * 0.34;

    const dx = clientX - cx;
    const dy = clientY - cy;
    const dist = Math.hypot(dx, dy);
    const clamped = Math.min(dist, maxRadius);
    const angle = Math.atan2(dy, dx);

    const ox = Math.cos(angle) * clamped;
    const oy = Math.sin(angle) * clamped;

    this.knob.style.transform = `translate(${ox}px, ${oy}px)`;
    this.vectorX = ox / maxRadius;
    this.vectorY = oy / maxRadius;
  }

  private resetStick(): void {
    this.vectorX = 0;
    this.vectorY = 0;
    this.knob.style.transform = 'translate(0px, 0px)';
  }

  private onKeyDown = (e: KeyboardEvent): void => {
    const tag = (e.target as HTMLElement | null)?.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA') return;
    this.keysDown.add(e.code);
  };

  private onKeyUp = (e: KeyboardEvent): void => {
    this.keysDown.delete(e.code);
  };
}
