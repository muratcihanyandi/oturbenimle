import { ENVIRONMENTS, MENUS, MENU_TITLES } from '@shared/catalog';
import type {
  BoardStroke,
  ChatMessage,
  CinemaState,
  EnvironmentId,
  PlayerActionType,
  PlayerState,
  RoomSnapshot,
  SystemEvent,
} from '@shared/types';

import type { ScreenBounds } from '../scene/environments/CampfireScene';
import { YouTubeSyncPlayer } from './YouTubeSyncPlayer';

export interface RoomHudCallbacks {
  onNextMatch: () => void;
  onToggleSound: () => boolean;
  onReturnLobby: () => void;
  onSendChat: (text: string) => void;
  onAction: (action: PlayerActionType, payload?: { itemId?: string; treatPartner?: boolean }) => void;
  onTeleport: (env: EnvironmentId) => void;
  onSubmitReport: (targetId: string, reason: string) => void;
  onSetCinema: (url: string, title?: string) => void;
  onClearCinema: () => void;
  onSyncCinema: (isPlaying: boolean, positionSec: number) => void;
  onBoardStroke: (stroke: BoardStroke) => void;
  onBoardClear: () => void;
  onAcceptInvite: (fromId: string) => void;
}

export class RoomHud {
  private readonly topHud = document.getElementById('top-hud')!;
  private readonly bottomBar = document.getElementById('bottom-chat-bar')!;
  private readonly chatFeed = document.getElementById('chat-feed')!;
  private readonly actionButtons = document.getElementById('action-buttons')!;
  private readonly chatForm = document.getElementById('chat-form') as HTMLFormElement;
  private readonly chatInput = document.getElementById('chat-input') as HTMLInputElement;
  private readonly modalBackdrop = document.getElementById('modal-backdrop')!;

  private readonly btnStand = document.getElementById('btn-stand')!;
  private readonly soundIcon = document.getElementById('sound-icon')!;

  private readonly clubDjWidget = document.getElementById('club-dj-widget')!;
  private readonly djWidgetTitle = document.getElementById('dj-widget-title')!;
  private readonly djTrackTitle = document.getElementById('dj-track-title')!;
  private readonly djPlayerFrame = document.getElementById('dj-player-frame')!;
  private readonly btnDjPlay = document.getElementById('btn-dj-play')!;
  private readonly btnDjMute = document.getElementById('btn-dj-mute')!;

  private readonly movieOverlay = document.getElementById('movie-overlay')!;

  private currentSnapshot: RoomSnapshot | null = null;
  private players: PlayerState[] = [];
  private isDancing = true;
  private isSeated = true;
  private djMuted = false;
  private currentDjVideoId = '';
  private heldItemLabel: string | null = null;
  private heldItemId: string | null = null;
  private heldItemHeated = false;
  private currentFireLevel = 0.65;
  private activeCinema: CinemaState | null = null;
  private cinemaJoined = false;
  private cinemaUserGesture = false;
  private lastScreenBounds: ScreenBounds | null = null;
  private lastAppliedRect = '';
  private readonly cinemaPlayer = new YouTubeSyncPlayer();
  private readonly djPlayer = new YouTubeSyncPlayer();

  constructor(private readonly callbacks: RoomHudCallbacks) {
    document.getElementById('btn-next-match')!.addEventListener('click', () => this.callbacks.onNextMatch());
    document.getElementById('btn-stand')!.addEventListener('click', () => this.callbacks.onAction('stand_toggle'));
    document.getElementById('btn-sound')!.addEventListener('click', () => {
      const muted = this.callbacks.onToggleSound();
      this.soundIcon.textContent = muted ? '🔇' : '🔊';
    });
    document.getElementById('btn-room-report')!.addEventListener('click', () => this.openReportModal());
    document.getElementById('btn-open-lobby')!.addEventListener('click', () => this.callbacks.onReturnLobby());

    document.getElementById('btn-dj-change')!.addEventListener('click', () => this.openYouTubeModal('dj'));
    this.btnDjPlay.addEventListener('click', () => {
      const playing = this.djPlayer.togglePlayPause();
      this.btnDjPlay.textContent = playing ? '⏸' : '▶';
      if (playing) {
        this.djMuted = false;
        this.btnDjMute.textContent = '🔊';
      }
    });
    this.btnDjMute.addEventListener('click', () => {
      this.djMuted = !this.djMuted;
      this.btnDjMute.textContent = this.djMuted ? '🔇' : '🔊';
      this.djPlayer.setMuted(this.djMuted);
    });

    this.chatForm.addEventListener('submit', (e) => {
      e.preventDefault();
      const text = this.chatInput.value.trim();
      if (!text) return;
      this.callbacks.onSendChat(text);
      this.chatInput.value = '';
    });

    this.modalBackdrop.addEventListener('click', (e) => {
      if (e.target === this.modalBackdrop) this.closeModal();
    });
  }

  enterRoom(snapshot: RoomSnapshot): void {
    this.currentSnapshot = snapshot;
    this.players = [...snapshot.players];
    const self = this.players.find((p) => p.id === snapshot.selfId);
    this.isDancing = self?.dancing ?? snapshot.env === 'club';
    this.isSeated = self?.seated ?? true;
    this.heldItemLabel = self?.heldItem ?? null;
    this.heldItemId = self?.heldItemId ?? null;
    this.heldItemHeated = Boolean(self?.heldHeated);
    this.currentFireLevel = snapshot.campfireStatus?.fireLevel ?? 0.65;

    this.topHud.classList.remove('hidden');
    this.bottomBar.classList.remove('hidden');
    this.btnStand.classList.toggle('hidden', snapshot.env !== 'cafe' && snapshot.env !== 'beach');
    this.updateStandButton();

    this.chatFeed.innerHTML = '';
    this.renderWelcomeTip(snapshot);
    for (const msg of snapshot.messages) {
      this.appendChat(msg);
    }

    this.renderActionButtons(snapshot.env);

    // Cinema & DJ widgets
    this.cinemaPlayer.destroy();
    this.djPlayer.destroy();
    this.activeCinema = null;
    this.cinemaJoined = false;
    this.lastAppliedRect = '';
    this.movieOverlay.innerHTML = '';
    this.movieOverlay.classList.add('hidden');

    if (snapshot.env === 'campfire' && snapshot.cinema) {
      this.updateCinema(snapshot.cinema, false);
    }

    if (snapshot.env === 'club' || snapshot.env === 'cafe') {
      this.clubDjWidget.classList.remove('hidden');
      this.djWidgetTitle.textContent = snapshot.env === 'cafe' ? '☕ Kafe Müzik' : '🎧 Kulüp DJ';
      this.btnDjPlay.textContent = snapshot.cinema?.isPlaying ? '⏸' : '▶';
      if (snapshot.cinema) {
        this.updateCinema(snapshot.cinema, false);
      } else {
        this.djTrackTitle.textContent = '🎵 Henüz parça / video yok';
      }
    } else {
      this.clubDjWidget.classList.add('hidden');
      this.djPlayerFrame.innerHTML = '';
      this.currentDjVideoId = '';
    }
  }

  hide(): void {
    this.cinemaPlayer.destroy();
    this.djPlayer.destroy();
    this.topHud.classList.add('hidden');
    this.bottomBar.classList.add('hidden');
    this.clubDjWidget.classList.add('hidden');
    this.djPlayerFrame.innerHTML = '';
    this.activeCinema = null;
    this.cinemaJoined = false;
    this.lastAppliedRect = '';
    this.movieOverlay.classList.add('hidden');
    this.movieOverlay.innerHTML = '';
    this.closeModal();
    this.currentSnapshot = null;
  }

  setPlayers(players: PlayerState[]): void {
    this.players = players;
  }

  setDancing(dancing: boolean): void {
    this.isDancing = dancing;
    const btn = document.getElementById('btn-club-dance');
    if (btn) {
      btn.textContent = dancing ? '⏹️ Dansı Durdur' : '💃 Dans Et';
    }
  }

  setSeated(seated: boolean): void {
    this.isSeated = seated;
    this.updateStandButton();
  }

  setHeldItem(heldItem: string | null, heated: boolean, itemId?: string | null): void {
    this.heldItemLabel = heldItem;
    this.heldItemHeated = heated;
    if (itemId !== undefined) {
      this.heldItemId = itemId;
    } else if (!heldItem) {
      this.heldItemId = null;
    }
    if (this.currentSnapshot) {
      this.renderActionButtons(this.currentSnapshot.env);
    }
  }

  setCampfireFireLevel(fireLevel: number): void {
    const prevDead = this.currentFireLevel <= 0.2;
    const nextDead = fireLevel <= 0.2;
    this.currentFireLevel = fireLevel;
    if (prevDead !== nextDead && this.currentSnapshot && this.heldItemLabel) {
      this.renderActionButtons(this.currentSnapshot.env);
    }
  }

  private updateStandButton(): void {
    this.btnStand.innerHTML = this.isSeated ? '<span>🧍</span><span>Kalk</span>' : '<span>🪑</span><span>Otur</span>';
  }

  appendChat(msg: ChatMessage): void {
    const row = document.createElement('div');
    row.className = 'flex items-baseline gap-1.5 text-slate-200 leading-snug cursor-pointer hover:bg-slate-800/50 rounded px-1 py-0.5';
    row.title = 'Bildirmek için dokun';

    const nick = document.createElement('span');
    nick.className =
      msg.senderId === this.currentSnapshot?.selfId
        ? 'text-amber-300 font-bold shrink-0'
        : 'text-emerald-300 font-bold shrink-0';
    nick.textContent = `${msg.nickname}:`;

    const body = document.createElement('span');
    body.className = 'break-words';
    body.textContent = msg.text;

    row.append(nick, body);
    row.addEventListener('click', () => {
      if (msg.senderId !== this.currentSnapshot?.selfId) {
        this.openReportModal(msg.senderId);
      }
    });

    this.chatFeed.appendChild(row);
    this.scrollFeed();
  }

  appendSystem(ev: SystemEvent): void {
    const row = document.createElement('div');
    row.className = 'border-l-2 border-amber-400 pl-2 py-0.5 text-amber-200/95 leading-snug';
    row.textContent = ev.text;
    this.chatFeed.appendChild(row);
    this.scrollFeed();
  }

  setCinemaScreenBounds(bounds: ScreenBounds | null): void {
    this.lastScreenBounds = bounds;
    if (!this.activeCinema || this.currentSnapshot?.env !== 'campfire' || !bounds || !bounds.visible) {
      this.movieOverlay.classList.add('hidden');
      return;
    }

    const viewW = window.innerWidth;
    const viewH = window.innerHeight;
    // YouTube embedded player blocks playback below ~200px width; enforce minimum usable size on mobile
    const minW = viewW < 640 ? Math.min(260, viewW - 16) : 210;
    const width = Math.max(minW, bounds.width);
    const height = Math.max(Math.round(width * (9 / 16)), bounds.height);

    const centerX = bounds.left + bounds.width / 2;
    const centerY = bounds.top + bounds.height / 2;
    const rawLeft = centerX - width / 2;
    const rawTop = centerY - height / 2;

    const left = Math.max(8, Math.min(viewW - width - 8, rawLeft));
    const top = Math.max(54, Math.min(viewH - height - 150, rawTop));

    const l = Math.round(left);
    const t = Math.round(top);
    const w = Math.round(width);
    const h = Math.round(height);
    const key = `${l},${t},${w},${h}`;

    this.movieOverlay.classList.remove('hidden');
    if (key !== this.lastAppliedRect) {
      this.lastAppliedRect = key;
      this.movieOverlay.style.left = `${left}px`;
      this.movieOverlay.style.top = `${top}px`;
      this.movieOverlay.style.width = `${width}px`;
      this.movieOverlay.style.height = `${height}px`;
    }
  }

  updateCinema(cinema: CinemaState | null, autoPlayCinema = true): void {
    if (!this.currentSnapshot) return;

    if (this.currentSnapshot.env === 'club' || this.currentSnapshot.env === 'cafe') {
      if (!cinema) {
        this.djPlayer.destroy();
        this.djPlayerFrame.innerHTML = '';
        this.currentDjVideoId = '';
        this.djTrackTitle.textContent = '🎵 Henüz parça / video yok';
        this.btnDjPlay.textContent = '▶';
        return;
      }
      this.djTrackTitle.textContent = `▶ ${cinema.title}`;
      this.currentDjVideoId = cinema.videoId;
      this.btnDjPlay.textContent = cinema.isPlaying ? '⏸' : '▶';
      void this.djPlayer.mount(this.djPlayerFrame, cinema, this.djMuted, Boolean(autoPlayCinema), (isPlaying, posSec) => {
        this.btnDjPlay.textContent = isPlaying ? '⏸' : '▶';
        this.callbacks.onSyncCinema(isPlaying, posSec);
      });
      return;
    }

    if (this.currentSnapshot.env === 'campfire') {
      this.activeCinema = cinema;
      this.cinemaJoined = Boolean(cinema && autoPlayCinema);
      this.renderCampfireCinemaOverlay(autoPlayCinema);
      this.setCinemaScreenBounds(this.lastScreenBounds);
    }
  }

  syncCinema(cinema: CinemaState): void {
    if (!this.currentSnapshot) return;
    if (this.currentSnapshot.env === 'club' || this.currentSnapshot.env === 'cafe') {
      this.djPlayer.applyRemoteSync(cinema);
      this.btnDjPlay.textContent = cinema.isPlaying ? '⏸' : '▶';
      return;
    }
    if (this.currentSnapshot.env === 'campfire') {
      this.activeCinema = cinema;
      if (this.cinemaJoined) {
        this.cinemaPlayer.applyRemoteSync(cinema);
      }
    }
  }

  private renderCampfireCinemaOverlay(userGesture = false): void {
    this.cinemaUserGesture = userGesture;
    if (!this.activeCinema) {
      this.cinemaPlayer.destroy();
      this.movieOverlay.innerHTML = '';
      this.movieOverlay.classList.add('hidden');
      return;
    }

    if (!this.cinemaJoined) {
      this.cinemaPlayer.destroy();
      this.movieOverlay.innerHTML = `
        <button
          type="button"
          id="btn-join-cinema"
          class="w-full h-full flex flex-col items-center justify-center gap-1 text-white px-2 text-center cursor-pointer"
          style="background: rgba(15, 23, 42, 0.92);"
        >
          <span class="text-base sm:text-lg font-bold text-amber-300">▶ İzlemeye katıl</span>
          <span class="text-[11px] opacity-75">${this.escapeHtml(this.activeCinema.startedBy)} bir video açtı</span>
        </button>
      `;
      this.movieOverlay.querySelector('#btn-join-cinema')?.addEventListener('click', () => {
        this.cinemaJoined = true;
        this.renderCampfireCinemaOverlay(true);
      });
      return;
    }

    this.movieOverlay.innerHTML = `
      <div id="movie-iframe-host" class="w-full h-full"></div>
      <button
        type="button"
        id="btn-close-cinema-all"
        title="Videoyu herkes için kapat"
        style="position: absolute; top: 4px; right: 4px; width: 26px; height: 26px; border-radius: 999px; border: 0; background: rgba(0, 0, 0, 0.72); color: #ffffff; cursor: pointer; font-size: 13px; line-height: 26px; text-align: center; z-index: 5;"
      >✕</button>
    `;
    const host = this.movieOverlay.querySelector('#movie-iframe-host') as HTMLElement;
    void this.cinemaPlayer.mount(host, this.activeCinema, false, Boolean(this.cinemaUserGesture), (isPlaying, posSec) => {
      this.callbacks.onSyncCinema(isPlaying, posSec);
    });
    this.cinemaUserGesture = false;
    this.movieOverlay.querySelector('#btn-close-cinema-all')?.addEventListener('click', (e) => {
      e.stopPropagation();
      this.callbacks.onClearCinema();
    });
  }

  openYouTubeModal(mode: 'cinema' | 'dj'): void {
    if (mode === 'cinema') {
      this.modalBackdrop.innerHTML = `
        <div class="w-full max-w-[420px] rounded-[10px] p-4 space-y-3" style="background: rgb(17, 24, 39); border: 1px solid rgb(51, 65, 85);">
          <h3 class="text-sm font-bold" style="color: rgb(251, 191, 36);">🎬 Perdede ne izleyelim?</h3>
          <input
            id="video-url"
            type="url"
            placeholder="YouTube linkini yapıştır"
            class="w-full rounded-md px-3 py-2 text-base text-slate-100 outline-none"
            style="background: rgb(15, 23, 42); border: 1px solid rgb(71, 85, 105);"
          />
          <p class="text-xs leading-relaxed" style="color: rgb(148, 163, 184);">
            Video ateş başındaki herkesin perdesinde açılır. Uygunsuz video açanlar uzaklaştırılır.
          </p>
          <div class="flex items-center justify-end gap-2 pt-1">
            <button type="button" id="modal-close" class="px-3 py-1.5 rounded-md bg-slate-700 hover:bg-slate-600 text-slate-200 text-xs font-semibold">
              Vazgeç
            </button>
            <button type="button" id="yt-submit-btn" class="px-3.5 py-1.5 rounded-md text-white text-xs font-bold" style="background: rgb(220, 38, 38);">
              Perdede aç
            </button>
          </div>
        </div>
      `;
      this.modalBackdrop.classList.remove('hidden');
      const urlInput = document.getElementById('video-url') as HTMLInputElement;
      urlInput.focus();
      this.modalBackdrop.querySelector('#modal-close')?.addEventListener('click', () => this.closeModal());
      const submit = () => {
        const url = urlInput.value.trim();
        if (!url) return;
        this.callbacks.onSetCinema(url);
        this.closeModal();
      };
      this.modalBackdrop.querySelector('#yt-submit-btn')?.addEventListener('click', submit);
      urlInput.addEventListener('keydown', (e) => {
        if (e.key === 'Enter') {
          e.preventDefault();
          submit();
        }
      });
      return;
    }

    const isCafe = this.currentSnapshot?.env === 'cafe';
    this.modalBackdrop.innerHTML = `
      <div class="glass-panel w-full max-w-sm rounded-xl p-4 space-y-3">
        <div class="flex items-center justify-between">
          <h3 class="text-sm font-bold text-amber-300">${isCafe ? '☕ Kafe Müzik / YouTube Aç' : '🎧 Kulüp DJ Parçası Değiştir'}</h3>
          <button type="button" id="modal-close" class="px-2 py-0.5 rounded bg-slate-800 hover:bg-slate-700 text-xs">✕</button>
        </div>
        <input id="yt-url-input" type="text" placeholder="https://www.youtube.com/watch?v=..." class="pixel-input w-full rounded-lg px-3 py-2 text-xs text-slate-100" />
        <input id="yt-title-input" type="text" maxlength="60" placeholder="Parça veya video adı (isteğe bağlı)" class="pixel-input w-full rounded-lg px-3 py-2 text-xs text-slate-100" />
        <button type="button" id="yt-submit-btn" class="w-full bg-amber-600 hover:bg-amber-500 text-white py-2 rounded-lg text-xs font-bold">
          ▶ Başlat
        </button>
      </div>
    `;
    this.modalBackdrop.classList.remove('hidden');
    this.modalBackdrop.querySelector('#modal-close')?.addEventListener('click', () => this.closeModal());
    this.modalBackdrop.querySelector('#yt-submit-btn')?.addEventListener('click', () => {
      const url = (document.getElementById('yt-url-input') as HTMLInputElement).value.trim();
      const videoTitle = (document.getElementById('yt-title-input') as HTMLInputElement).value.trim();
      if (!url) return;
      this.callbacks.onSetCinema(url, videoTitle || undefined);
      this.closeModal();
    });
  }

  openBoardModal(initialStrokes: BoardStroke[]): void {
    this.modalBackdrop.innerHTML = `
      <div class="glass-panel w-full max-w-lg rounded-xl p-4 space-y-3">
        <div class="flex items-center justify-between">
          <h3 class="text-sm font-bold text-emerald-300">✏️ Kafe Kara Tahta</h3>
          <div class="flex items-center gap-2">
            <button type="button" id="board-clear-btn" class="px-2.5 py-1 rounded bg-rose-700 hover:bg-rose-600 text-white text-xs">Temizle</button>
            <button type="button" id="modal-close" class="px-2 py-0.5 rounded bg-slate-800 hover:bg-slate-700 text-xs">✕</button>
          </div>
        </div>
        <canvas id="shared-board-canvas" width="480" height="270" class="w-full rounded-lg border-2 border-amber-800 bg-[#143326] cursor-crosshair touch-none"></canvas>
        <div class="flex items-center justify-between text-xs">
          <div class="flex items-center gap-2">
            <button type="button" data-color="#fef08a" class="w-5 h-5 rounded-full bg-yellow-200 border border-white"></button>
            <button type="button" data-color="#f87171" class="w-5 h-5 rounded-full bg-red-400 border border-white"></button>
            <button type="button" data-color="#60a5fa" class="w-5 h-5 rounded-full bg-blue-400 border border-white"></button>
            <button type="button" data-color="#4ade80" class="w-5 h-5 rounded-full bg-green-400 border border-white"></button>
          </div>
          <span class="text-slate-400">Çizim anlık olarak 3D tahtaya yansır</span>
        </div>
      </div>
    `;
    this.modalBackdrop.classList.remove('hidden');

    const canvas = document.getElementById('shared-board-canvas') as HTMLCanvasElement;
    const ctx = canvas.getContext('2d')!;
    let color = '#fef08a';
    let drawing = false;
    let lastX = 0;
    let lastY = 0;

    const drawSeg = (s: BoardStroke) => {
      ctx.strokeStyle = s.color;
      ctx.lineWidth = s.width;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(s.x0 * canvas.width, s.y0 * canvas.height);
      ctx.lineTo(s.x1 * canvas.width, s.y1 * canvas.height);
      ctx.stroke();
    };
    initialStrokes.forEach(drawSeg);

    const getRelPos = (e: PointerEvent) => {
      const rect = canvas.getBoundingClientRect();
      return {
        x: Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width)),
        y: Math.max(0, Math.min(1, (e.clientY - rect.top) / rect.height)),
      };
    };

    canvas.addEventListener('pointerdown', (e) => {
      drawing = true;
      canvas.setPointerCapture(e.pointerId);
      const pos = getRelPos(e);
      lastX = pos.x;
      lastY = pos.y;
    });
    canvas.addEventListener('pointermove', (e) => {
      if (!drawing) return;
      const pos = getRelPos(e);
      const stroke: BoardStroke = { x0: lastX, y0: lastY, x1: pos.x, y1: pos.y, color, width: 3 };
      drawSeg(stroke);
      this.callbacks.onBoardStroke(stroke);
      lastX = pos.x;
      lastY = pos.y;
    });
    canvas.addEventListener('pointerup', () => {
      drawing = false;
    });

    this.modalBackdrop.querySelectorAll('[data-color]').forEach((btn) => {
      btn.addEventListener('click', () => {
        color = (btn as HTMLElement).dataset.color!;
      });
    });
    this.modalBackdrop.querySelector('#board-clear-btn')?.addEventListener('click', () => {
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      this.callbacks.onBoardClear();
    });
    this.modalBackdrop.querySelector('#modal-close')?.addEventListener('click', () => this.closeModal());
  }

  openInviteModal(fromId: string, fromNickname: string): void {
    this.modalBackdrop.innerHTML = `
      <div class="glass-panel w-full max-w-sm rounded-xl p-4 space-y-3 text-center">
        <div class="text-2xl">🔥</div>
        <h3 class="text-sm font-bold text-amber-300">Baş Başa Kamp Ateşi Daveti</h3>
        <p class="text-xs text-slate-300">
          <strong class="text-white">${this.escapeHtml(fromNickname)}</strong> seni baş başa bir kamp ateşine davet ediyor.
        </p>
        <div class="grid grid-cols-2 gap-2 pt-1">
          <button type="button" id="inv-decline" class="py-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs text-slate-300">Reddet</button>
          <button type="button" id="inv-accept" class="py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-xs font-bold text-white">Kabul Et</button>
        </div>
      </div>
    `;
    this.modalBackdrop.classList.remove('hidden');
    this.modalBackdrop.querySelector('#inv-decline')?.addEventListener('click', () => this.closeModal());
    this.modalBackdrop.querySelector('#inv-accept')?.addEventListener('click', () => {
      this.closeModal();
      this.callbacks.onAcceptInvite(fromId);
    });
  }

  private renderWelcomeTip(snapshot: RoomSnapshot): void {
    const tips: Record<EnvironmentId, string> = {
      campfire:
        '🔥 Gece Kamp Ateşi odasına hoş geldin! "Odun At", "Mangalı Yelle", "Ateşten Atla" aksiyonlarını kullanabilir, perdeye YouTube linki atabilir veya bir oyuncunun adına tıklayıp baş başa ateşe davet edebilirsin.',
      cafe: '☕ Kafe odasına hoş geldin! Karşındaki kişiyle sohbet edebilir, menüden ikram gönderebilir veya arka duvardaki tahtaya çizim bırakabilirsin.',
      beach:
        '🌊 Sahilde Bank ortamına hoş geldin! Kalkıp sahilde gezebilir, "Balık Tut" veya "Martıya Simit At" butonlarını kullanabilirsin.',
      club: '🪩 Gece Kulübüne hoş geldin! Sol alttaki joystick veya WASD ile pistte gezebilir, sol üstten DJ parçasını değiştirebilirsin.',
    };
    this.appendSystem({
      id: 'welcome',
      text: tips[snapshot.env],
      kind: 'info',
      timestamp: Date.now(),
    });
  }

  private renderActionButtons(env: EnvironmentId): void {
    const common = `
      <button type="button" id="btn-toggle-menu" class="action-pill bg-amber-600 text-white">🍽️ Menü</button>
      <button type="button" id="btn-toggle-teleport" class="action-pill bg-indigo-600 text-white">🌍 Ortam Değiştir</button>
    `;

    let extras = '';
    if (env === 'campfire') {
      extras = `
        <button type="button" id="btn-pee" class="action-pill bg-yellow-600 text-white">🌲 İşemeye Git</button>
        <button type="button" id="btn-throw-wood" class="action-pill bg-orange-700 text-white">🪵 Odun At</button>
        <button type="button" id="btn-fan-grill" class="action-pill bg-sky-600 text-white">💨 Mangalı Yelle</button>
        <button type="button" id="btn-jump-fire" class="action-pill bg-red-600 text-white">🔥 Ateşten Atla</button>
      `;
    } else if (env === 'cafe') {
      extras = `
        <button type="button" id="btn-cafe-media" class="action-pill bg-purple-700 text-white">🎵 Müzik / YouTube Aç</button>
      `;
    } else if (env === 'beach') {
      extras = `
        <button type="button" id="btn-beach-fish" class="action-pill bg-cyan-700 text-white">🎣 Balık Tut</button>
        <button type="button" id="btn-beach-simit" class="action-pill bg-amber-700 text-white">🥯 Martıya Simit At</button>
      `;
    } else if (env === 'club') {
      extras = `
        <button type="button" id="btn-club-dance" class="action-pill bg-rose-600 text-white">${
          this.isDancing ? '⏹️ Dansı Durdur' : '💃 Dans Et'
        }</button>
      `;
    }

    let heldControls = '';
    if (this.heldItemLabel) {
      const itemDef = MENUS[env]?.find((m) => m.id === this.heldItemId);
      if (env === 'campfire' && itemDef?.heatable && !this.heldItemHeated) {
        const fireOut = this.currentFireLevel <= 0.2;
        heldControls += fireOut
          ? `<button type="button" id="btn-heat-item" class="action-pill bg-slate-700 text-amber-300 opacity-85">🔥 Ateş Sönük (Odun At)</button>`
          : `<button type="button" id="btn-heat-item" class="action-pill bg-orange-600 text-white">🔥 Ateşte Isıt</button>`;
      }
      heldControls += `<button type="button" id="btn-consume-item" class="action-pill bg-emerald-600 text-white">😋 Ye / İç</button>`;
    }

    this.actionButtons.innerHTML = common + extras + heldControls;

    document.getElementById('btn-toggle-menu')?.addEventListener('click', () => this.openMenuModal());
    document.getElementById('btn-toggle-teleport')?.addEventListener('click', () => this.openTeleportModal());
    document.getElementById('btn-pee')?.addEventListener('click', () => this.callbacks.onAction('pee'));
    document.getElementById('btn-throw-wood')?.addEventListener('click', () => this.callbacks.onAction('throw_wood'));
    document.getElementById('btn-fan-grill')?.addEventListener('click', () => this.callbacks.onAction('fan_grill'));
    document.getElementById('btn-jump-fire')?.addEventListener('click', () => this.callbacks.onAction('jump_fire'));
    document.getElementById('btn-cafe-media')?.addEventListener('click', () => this.openYouTubeModal('dj'));
    document.getElementById('btn-beach-fish')?.addEventListener('click', () => this.callbacks.onAction('fish'));
    document.getElementById('btn-beach-simit')?.addEventListener('click', () => this.callbacks.onAction('simit'));
    document.getElementById('btn-club-dance')?.addEventListener('click', () => this.callbacks.onAction('dance_toggle'));
    document.getElementById('btn-heat-item')?.addEventListener('click', () => this.callbacks.onAction('heat_item'));
    document.getElementById('btn-consume-item')?.addEventListener('click', () => this.callbacks.onAction('consume_item'));
  }

  private openMenuModal(): void {
    if (!this.currentSnapshot) return;
    const env = this.currentSnapshot.env;
    const items = MENUS[env];
    const title = MENU_TITLES[env];

    this.modalBackdrop.innerHTML = `
      <div class="glass-panel w-full max-w-sm rounded-xl p-4 space-y-3">
        <div class="flex items-center justify-between">
          <h3 class="text-sm font-bold text-amber-300">${title}</h3>
          <button type="button" id="modal-close" class="px-2 py-0.5 rounded bg-slate-800 hover:bg-slate-700 text-xs">✕</button>
        </div>
        <div class="space-y-2">
          ${items
            .map(
              (item) => `
              <div class="flex items-center justify-between gap-2 bg-[#141821] border border-[#2c3344] rounded-lg px-3 py-2">
                <span class="text-xs text-slate-100">${item.emoji} ${item.name}</span>
                <div class="flex items-center gap-1.5">
                  <button type="button" data-order-id="${item.id}" data-treat="false" class="px-2.5 py-1 rounded bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold">
                    Al
                  </button>
                  ${
                    item.canTreat
                      ? `<button type="button" data-order-id="${item.id}" data-treat="true" class="px-2.5 py-1 rounded bg-amber-600 hover:bg-amber-500 text-white text-xs font-semibold">
                          İkram
                        </button>`
                      : ''
                  }
                </div>
              </div>
            `
            )
            .join('')}
        </div>
      </div>
    `;
    this.modalBackdrop.classList.remove('hidden');
    this.modalBackdrop.querySelector('#modal-close')?.addEventListener('click', () => this.closeModal());
    this.modalBackdrop.querySelectorAll('[data-order-id]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const el = btn as HTMLElement;
        this.callbacks.onAction('order_item', {
          itemId: el.dataset.orderId,
          treatPartner: el.dataset.treat === 'true',
        });
        this.closeModal();
      });
    });
  }

  private openTeleportModal(): void {
    if (!this.currentSnapshot) return;
    const others = (Object.keys(ENVIRONMENTS) as EnvironmentId[]).filter((e) => e !== this.currentSnapshot!.env);
    this.modalBackdrop.innerHTML = `
      <div class="glass-panel w-full max-w-sm rounded-xl p-4 space-y-3">
        <div class="flex items-center justify-between">
          <h3 class="text-sm font-bold text-indigo-300">🌍 ORTAM DEĞİŞTİR (IŞINLAN)</h3>
          <button type="button" id="modal-close" class="px-2 py-0.5 rounded bg-slate-800 hover:bg-slate-700 text-xs">✕</button>
        </div>
        <div class="space-y-2">
          ${others
            .map((envId) => {
              const info = ENVIRONMENTS[envId];
              return `
                <div class="flex items-center justify-between gap-2 bg-[#141821] border border-[#2c3344] rounded-lg px-3 py-2.5">
                  <div>
                    <div class="text-xs font-bold text-slate-100">${info.emoji} ${info.title}</div>
                    <div class="text-[11px] text-slate-400">${info.description}</div>
                  </div>
                  <button type="button" data-tp-env="${envId}" class="shrink-0 px-3 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-semibold">
                    Işınlan
                  </button>
                </div>
              `;
            })
            .join('')}
        </div>
      </div>
    `;
    this.modalBackdrop.classList.remove('hidden');
    this.modalBackdrop.querySelector('#modal-close')?.addEventListener('click', () => this.closeModal());
    this.modalBackdrop.querySelectorAll('[data-tp-env]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const env = (btn as HTMLElement).dataset.tpEnv as EnvironmentId;
        this.closeModal();
        this.callbacks.onTeleport(env);
      });
    });
  }

  private openReportModal(preselectedId?: string): void {
    const others = this.players.filter((p) => p.id !== this.currentSnapshot?.selfId);
    this.modalBackdrop.innerHTML = `
      <div class="glass-panel w-full max-w-sm rounded-xl p-4 space-y-3">
        <div class="flex items-center justify-between">
          <h3 class="text-sm font-bold text-rose-300">🚩 Kimi bildirmek istiyorsun?</h3>
          <button type="button" id="modal-close" class="px-2 py-0.5 rounded bg-slate-800 hover:bg-slate-700 text-xs">✕</button>
        </div>
        ${
          others.length === 0
            ? '<p class="text-xs text-slate-400">Odada bildirilebilecek başka kullanıcı yok.</p>'
            : `
              <select id="report-target-select" class="pixel-input w-full rounded-lg px-3 py-2 text-xs text-slate-100">
                ${others
                  .map(
                    (p) =>
                      `<option value="${p.id}" ${p.id === preselectedId ? 'selected' : ''}>${this.escapeHtml(p.nickname)}</option>`
                  )
                  .join('')}
              </select>
              <input id="report-reason-input" type="text" maxlength="200" placeholder="Sebep (küfür, spam, rahatsız edici davranış...)" class="pixel-input w-full rounded-lg px-3 py-2 text-xs text-slate-100" />
              <button type="button" id="report-submit-btn" class="w-full bg-rose-600 hover:bg-rose-500 text-white py-2 rounded-lg text-xs font-bold">
                Bildirimi Gönder
              </button>
            `
        }
      </div>
    `;
    this.modalBackdrop.classList.remove('hidden');
    this.modalBackdrop.querySelector('#modal-close')?.addEventListener('click', () => this.closeModal());
    this.modalBackdrop.querySelector('#report-submit-btn')?.addEventListener('click', () => {
      const targetId = (document.getElementById('report-target-select') as HTMLSelectElement).value;
      const reason = (document.getElementById('report-reason-input') as HTMLInputElement).value.trim() || 'Uygunsuz davranış';
      this.callbacks.onSubmitReport(targetId, reason);
      this.closeModal();
    });
  }

  private closeModal(): void {
    this.modalBackdrop.classList.add('hidden');
    this.modalBackdrop.innerHTML = '';
  }

  private scrollFeed(): void {
    this.chatFeed.scrollTop = this.chatFeed.scrollHeight;
  }

  private escapeHtml(str: string): string {
    return str.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  }
}
