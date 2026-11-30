import type { CinemaState } from '@shared/types';

interface YTPlayerInstance {
  playVideo: () => void;
  pauseVideo: () => void;
  seekTo: (seconds: number, allowSeekAhead: boolean) => void;
  getCurrentTime: () => number;
  getPlayerState: () => number;
  mute: () => void;
  unMute: () => void;
  getIframe: () => HTMLIFrameElement;
  destroy: () => void;
}

interface YTGlobal {
  Player: new (
    el: HTMLElement | string,
    opts: {
      host?: string;
      width?: string | number;
      height?: string | number;
      videoId: string;
      playerVars?: Record<string, string | number>;
      events?: {
        onReady?: (e: { target: YTPlayerInstance }) => void;
        onStateChange?: (e: { data: number; target: YTPlayerInstance }) => void;
        onError?: () => void;
      };
    }
  ) => YTPlayerInstance;
  PlayerState: {
    ENDED: number;
    PLAYING: number;
    PAUSED: number;
    BUFFERING: number;
    CUED: number;
  };
}

declare global {
  interface Window {
    YT?: YTGlobal;
    onYouTubeIframeAPIReady?: () => void;
  }
}

let apiPromise: Promise<YTGlobal | null> | null = null;

function loadYouTubeIframeApi(): Promise<YTGlobal | null> {
  if (window.YT?.Player) {
    return Promise.resolve(window.YT);
  }
  if (apiPromise) {
    return apiPromise;
  }
  apiPromise = new Promise<YTGlobal | null>((resolve) => {
    const timeout = window.setTimeout(() => resolve(window.YT ?? null), 5000);
    const prevReady = window.onYouTubeIframeAPIReady;
    window.onYouTubeIframeAPIReady = () => {
      window.clearTimeout(timeout);
      prevReady?.();
      resolve(window.YT ?? null);
    };
    const existing = document.querySelector('script[src*="youtube.com/iframe_api"]');
    if (!existing) {
      const tag = document.createElement('script');
      tag.src = 'https://www.youtube.com/iframe_api';
      tag.async = true;
      tag.onerror = () => {
        window.clearTimeout(timeout);
        resolve(null);
      };
      document.head.appendChild(tag);
    }
  });
  return apiPromise;
}

export function computeCinemaPosition(cinema: CinemaState): number {
  if (!cinema.isPlaying) {
    return Math.max(0, cinema.positionSec);
  }
  const elapsed = Math.max(0, (Date.now() - cinema.updatedAt) / 1000);
  return Math.max(0, cinema.positionSec + elapsed);
}

export class YouTubeSyncPlayer {
  private player: YTPlayerInstance | null = null;
  private ready = false;
  private latestState: CinemaState | null = null;
  private suppressUntil = 0;
  private lastKnownTime = 0;
  private lastTimeCheckAt = 0;
  private pollTimer: number | null = null;
  private mountNonce = 0;

  async mount(
    container: HTMLElement,
    cinema: CinemaState,
    muted: boolean,
    userGesture: boolean,
    onLocalChange?: (isPlaying: boolean, positionSec: number) => void
  ): Promise<void> {
    this.destroy();
    const nonce = ++this.mountNonce;
    this.latestState = { ...cinema };

    const isMobile = window.matchMedia('(pointer: coarse)').matches || window.innerWidth < 768;
    const shouldMute = muted || (isMobile && !userGesture);
    const initialSec = computeCinemaPosition(cinema);

    const yt = await loadYouTubeIframeApi();
    if (nonce !== this.mountNonce) return;

    if (!yt?.Player) {
      // Fallback plain iframe if API script could not load
      const startParam = initialSec > 2 ? `&start=${Math.floor(initialSec)}` : '';
      container.innerHTML = `<iframe class="w-full h-full border-0" title="YouTube video player" src="https://www.youtube-nocookie.com/embed/${encodeURIComponent(
        cinema.videoId
      )}?autoplay=${cinema.isPlaying ? 1 : 0}&mute=${shouldMute ? 1 : 0}&controls=1&playsinline=1&rel=0${startParam}" referrerpolicy="strict-origin-when-cross-origin" allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share" allowfullscreen></iframe>`;
      return;
    }

    container.innerHTML = '';
    const hostEl = document.createElement('div');
    hostEl.className = 'w-full h-full';
    container.appendChild(hostEl);

    this.suppressUntil = Date.now() + 1800;
    this.player = new yt.Player(hostEl, {
      host: 'https://www.youtube-nocookie.com',
      width: '100%',
      height: '100%',
      videoId: cinema.videoId,
      playerVars: {
        autoplay: cinema.isPlaying ? 1 : 0,
        mute: shouldMute ? 1 : 0,
        controls: 1,
        playsinline: 1,
        rel: 0,
        start: Math.floor(initialSec),
        origin: window.location.origin,
      },
      events: {
        onReady: (ev) => {
          if (nonce !== this.mountNonce) return;
          this.ready = true;
          try {
            const iframe = ev.target.getIframe();
            iframe.setAttribute('referrerpolicy', 'strict-origin-when-cross-origin');
            iframe.style.width = '100%';
            iframe.style.height = '100%';
            iframe.style.border = '0';
          } catch {
            // ignore
          }
          if (this.latestState) {
            this.applyRemoteSync(this.latestState);
          }
          this.lastKnownTime = computeCinemaPosition(this.latestState ?? cinema);
          this.lastTimeCheckAt = Date.now();
          this.startMonitor(onLocalChange);
        },
        onStateChange: (ev) => {
          if (nonce !== this.mountNonce || !this.ready || !onLocalChange) return;
          if (Date.now() < this.suppressUntil) return;

          const state = ev.data;
          if (state === 1) {
            const cur = ev.target.getCurrentTime();
            this.lastKnownTime = cur;
            this.lastTimeCheckAt = Date.now();
            onLocalChange(true, cur);
          } else if (state === 2) {
            const cur = ev.target.getCurrentTime();
            this.lastKnownTime = cur;
            this.lastTimeCheckAt = Date.now();
            onLocalChange(false, cur);
          }
        },
      },
    });
  }

  private startMonitor(onLocalChange?: (isPlaying: boolean, positionSec: number) => void): void {
    if (this.pollTimer !== null) window.clearInterval(this.pollTimer);
    this.pollTimer = window.setInterval(() => {
      if (!this.player || !this.ready || !this.latestState) return;
      const now = Date.now();
      let cur = 0;
      let pState = -1;
      try {
        cur = this.player.getCurrentTime();
        pState = this.player.getPlayerState();
      } catch {
        return;
      }

      const dt = (now - this.lastTimeCheckAt) / 1000;
      const expectedLocal = this.latestState.isPlaying ? this.lastKnownTime + dt : this.lastKnownTime;
      this.lastTimeCheckAt = now;
      this.lastKnownTime = cur;

      // Detect manual seek by local user (jump > 2.4s while not suppressed)
      if (onLocalChange && now > this.suppressUntil && Math.abs(cur - expectedLocal) > 2.4) {
        onLocalChange(pState === 1, cur);
        return;
      }

      // Gently correct drift against authoritative room clock
      if (this.latestState.isPlaying && pState === 1 && now > this.suppressUntil) {
        const roomExpected = computeCinemaPosition(this.latestState);
        if (Math.abs(cur - roomExpected) > 2.8) {
          this.suppressUntil = now + 1000;
          this.player.seekTo(roomExpected, true);
          this.lastKnownTime = roomExpected;
        }
      }
    }, 1500);
  }

  applyRemoteSync(cinema: CinemaState): void {
    this.latestState = { ...cinema };
    if (!this.player || !this.ready) return;

    const targetSec = computeCinemaPosition(cinema);
    this.suppressUntil = Date.now() + 1300;
    try {
      const current = this.player.getCurrentTime();
      if (Math.abs(current - targetSec) > 1.5) {
        this.player.seekTo(targetSec, true);
        this.lastKnownTime = targetSec;
        this.lastTimeCheckAt = Date.now();
      }
      const pState = this.player.getPlayerState();
      if (cinema.isPlaying && pState !== 1) {
        this.player.playVideo();
      } else if (!cinema.isPlaying && pState === 1) {
        this.player.pauseVideo();
      }
    } catch {
      // ignore transient YT player errors
    }
  }

  setMuted(muted: boolean): void {
    if (!this.player || !this.ready) return;
    try {
      if (muted) this.player.mute();
      else this.player.unMute();
    } catch {
      // ignore
    }
  }

  playWithSound(): void {
    if (!this.player || !this.ready) return;
    try {
      this.player.unMute();
      this.player.playVideo();
    } catch {
      // ignore
    }
  }

  togglePlayPause(): boolean {
    if (!this.player || !this.ready) return false;
    try {
      const state = this.player.getPlayerState();
      if (state === 1) {
        this.player.pauseVideo();
        return false;
      }
      this.player.unMute();
      this.player.playVideo();
      return true;
    } catch {
      return false;
    }
  }

  destroy(): void {
    this.mountNonce++;
    this.ready = false;
    if (this.pollTimer !== null) {
      window.clearInterval(this.pollTimer);
      this.pollTimer = null;
    }
    if (this.player) {
      try {
        this.player.destroy();
      } catch {
        // ignore
      }
      this.player = null;
    }
  }
}
