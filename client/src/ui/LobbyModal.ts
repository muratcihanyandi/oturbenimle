import { ENVIRONMENTS } from '@shared/catalog';
import type { EnvironmentId, Gender, LobbyStats, WaitingState } from '@shared/types';

export interface LobbySubmitPayload {
  nickname: string;
  gender: Gender;
  env: EnvironmentId;
  roomId?: string;
}

export class LobbyModal {
  private nickname = 'Misafir';
  private gender: Gender = 'female';
  private selectedEnv: EnvironmentId = 'campfire';
  private selectedRoomId = 'campfire-1';
  private kvkkAccepted = true;
  private waitingState: WaitingState | null = null;
  private stats: LobbyStats = {
    onlineCount: 0,
    envCounts: { campfire: 0, cafe: 0, beach: 0, club: 0 },
    rooms: [
      { id: 'campfire-1', env: 'campfire', label: 'Oda 1', count: 0, max: 8 },
      { id: 'campfire-2', env: 'campfire', label: 'Oda 2', count: 0, max: 8 },
      { id: 'campfire-3', env: 'campfire', label: 'Oda 3', count: 0, max: 8 },
      { id: 'campfire-4', env: 'campfire', label: 'Oda 4', count: 0, max: 8 },
      { id: 'campfire-5', env: 'campfire', label: 'Oda 5', count: 0, max: 8 },
      { id: 'club-1', env: 'club', label: 'Oda 1', count: 0, max: 8 },
      { id: 'club-2', env: 'club', label: 'Oda 2', count: 0, max: 8 },
      { id: 'club-3', env: 'club', label: 'Oda 3', count: 0, max: 8 },
    ],
  };

  constructor(
    private readonly root: HTMLElement,
    private readonly onPreviewEnv: (env: EnvironmentId) => void,
    private readonly onSubmit: (payload: LobbySubmitPayload) => void,
    private readonly onCancelSearch: () => void = () => {}
  ) {
    this.render();
  }

  show(): void {
    this.root.classList.remove('hidden');
  }

  hide(): void {
    this.root.classList.add('hidden');
  }

  showWaiting(waiting: WaitingState): void {
    this.waitingState = waiting;
    this.show();
    this.render();
  }

  hideWaiting(): void {
    if (!this.waitingState) return;
    this.waitingState = null;
    this.render();
  }

  updateStats(stats: LobbyStats): void {
    this.stats = stats;
    if (!this.root.classList.contains('hidden')) {
      this.syncLiveCounts();
    }
  }

  private getMostCrowdedEnv(): EnvironmentId {
    const entries = Object.entries(this.stats.envCounts) as Array<[EnvironmentId, number]>;
    entries.sort((a, b) => b[1] - a[1]);
    return entries[0]?.[1] > 0 ? entries[0][0] : 'campfire';
  }

  private render(): void {
    if (this.waitingState) {
      const onlineCount = Math.max(1, this.stats.onlineCount, this.waitingState.onlineCount);
      this.root.innerHTML = `
        <div class="w-full max-w-md rounded-xl p-6 shadow-2xl relative my-auto text-center space-y-3" style="background: rgba(11, 19, 30, 0.96); border: 1px solid #065f46;">
          <div class="text-sm sm:text-base font-bold text-emerald-400">
            ⌛ Aynı ortamda gerçek bir kullanıcı bekleniyor...
          </div>
          <p class="text-xs sm:text-sm text-slate-300 leading-relaxed">
            Başka bir oyuncu bu ortamı seçtiği an otomatik eşleşeceksiniz.
          </p>
          ${
            this.waitingState.message
              ? `<p class="text-[11px] text-amber-300/90">${this.escapeAttr(this.waitingState.message)}</p>`
              : ''
          }
          <div class="text-xs sm:text-sm font-semibold text-emerald-300 pt-0.5">
            Şu an sitede <span id="waiting-online-count">${onlineCount}</span> kişi çevrimiçi.
          </div>
          <div class="pt-1">
            <button
              type="button"
              id="btn-cancel-wait"
              class="px-5 py-2 rounded-lg text-xs sm:text-sm font-semibold text-slate-100 border border-slate-600/80 bg-[#1a2232] hover:bg-slate-700/80 transition cursor-pointer"
            >
              Aramayı İptal Et
            </button>
          </div>
        </div>
      `;
      this.root.querySelector('#btn-cancel-wait')?.addEventListener('click', () => {
        this.onCancelSearch();
        this.hideWaiting();
      });
      return;
    }

    const mostCrowded = this.getMostCrowdedEnv();

    this.root.innerHTML = `
      <div class="glass-panel w-full max-w-lg rounded-2xl p-5 shadow-2xl relative my-auto">
        <div class="flex items-start justify-between gap-3 mb-2">
          <div>
            <div class="inline-block bg-amber-950/90 border border-amber-600/80 text-amber-300 px-3 py-1 rounded-lg text-lg font-bold tracking-wider">
              OTURBENİMLE
            </div>
            <p class="text-xs text-slate-300 mt-2">
              Adını, karakterini ve ortamını seç; sohbete başla.
            </p>
          </div>
          <div id="lobby-online-badge" class="inline-flex items-center gap-1.5 bg-emerald-950/90 border border-emerald-700/80 text-emerald-300 px-2.5 py-1 rounded-md text-xs shrink-0">
            <span class="w-2 h-2 rounded-full bg-emerald-400 animate-pulse"></span>
            <span id="lobby-online-count">${this.stats.onlineCount} kişi çevrimiçi</span>
          </div>
        </div>

        <hr class="border-[#2c3344] my-3" />

        <div class="grid grid-cols-1 sm:grid-cols-2 gap-3 mb-3">
          <div>
            <label for="nickname-input" class="block text-xs text-slate-300 mb-1">
              Takma Adın <span class="text-rose-400">*</span>
            </label>
            <input
              id="nickname-input"
              type="text"
              maxlength="34"
              value="${this.escapeAttr(this.nickname)}"
              placeholder="Takma adın..."
              class="pixel-input w-full rounded-lg px-3 py-2 text-sm text-slate-100"
            />
          </div>
          <div>
            <span class="block text-xs text-slate-300 mb-1">Karakterin</span>
            <div class="grid grid-cols-2 gap-2">
              <button type="button" data-gender="female" class="gender-btn rounded-lg px-2.5 py-2 text-xs font-semibold border transition ${
                this.gender === 'female'
                  ? 'bg-amber-600 border-amber-400 text-white'
                  : 'bg-[#1a1f2b] border-[#333c4f] text-slate-300 hover:border-slate-500'
              }">
                👩 Kadın
              </button>
              <button type="button" data-gender="male" class="gender-btn rounded-lg px-2.5 py-2 text-xs font-semibold border transition ${
                this.gender === 'male'
                  ? 'bg-amber-600 border-amber-400 text-white'
                  : 'bg-[#1a1f2b] border-[#333c4f] text-slate-300 hover:border-slate-500'
              }">
                👨 Erkek
              </button>
            </div>
          </div>
        </div>

        <div class="mb-3">
          <div class="text-xs text-slate-300 mb-1.5">Ortam Atmosferi</div>
          <div class="space-y-2">
            ${this.renderGroupCard('campfire', mostCrowded === 'campfire')}
            <div class="grid grid-cols-1 sm:grid-cols-2 gap-2">
              ${this.renderPairCard('cafe', mostCrowded === 'cafe')}
              ${this.renderPairCard('beach', mostCrowded === 'beach')}
            </div>
            ${this.renderGroupCard('club', mostCrowded === 'club')}
          </div>
        </div>

        <label class="flex items-center gap-2.5 bg-[#141821] border border-[#2c3344] rounded-lg px-3 py-2 mb-3 cursor-pointer text-xs text-slate-300">
          <input id="kvkk-checkbox" type="checkbox" ${this.kvkkAccepted ? 'checked' : ''} class="w-4 h-4 accent-amber-500 rounded" />
          <span>
            <button type="button" id="btn-kvkk-open" class="underline text-amber-300 hover:text-amber-200">
              KVKK Aydınlatma Metni ve Gizlilik Politikasını
            </button>
            okudum, onaylıyorum.
          </span>
        </label>

        <button
          type="button"
          id="btn-lobby-enter"
          class="w-full bg-emerald-600 hover:bg-emerald-500 active:scale-[0.99] text-white font-bold py-2.5 px-4 rounded-xl text-sm transition shadow-lg"
        >
          ${this.getCtaText()}
        </button>

        <p class="text-[11px] text-slate-400 text-center mt-2.5 leading-relaxed">
          🔒 Sohbetler kaydedilmez; çıkış yaptığınızda oturumunuz silinir. Yalnızca şikâyet edilen sohbetlerin son mesajları inceleme için saklanır.
        </p>

        <div class="flex items-center justify-between text-[11px] text-slate-400 mt-3 pt-2.5 border-t border-[#2c3344]">
          <span>Self-Hosted Docker Edition</span>
          <span>İletişim &amp; Geri Bildirim</span>
        </div>
      </div>

      <!-- KVKK Modal -->
      <div id="kvkk-modal" class="hidden fixed inset-0 z-[60] bg-black/75 flex items-center justify-center p-4">
        <div class="glass-panel max-w-md w-full rounded-xl p-4 text-xs text-slate-200 space-y-2.5">
          <div class="flex items-center justify-between">
            <h3 class="text-sm font-bold text-amber-300">🔒 KVKK &amp; Gizlilik Politikası</h3>
            <button type="button" id="btn-kvkk-close" class="px-2 py-0.5 rounded bg-slate-800 hover:bg-slate-700">✕</button>
          </div>
          <p class="text-slate-300 leading-relaxed">
            Bu platform kayıt ve şifre gerektirmez. Takma adınız ve seçtiğiniz avatar yalnızca aktif oturum süresince bellekte tutulur.
          </p>
          <p class="text-slate-300 leading-relaxed">
            Genel sohbet mesajları veritabanına kaydedilmez ve oda boşaldığında otomatik olarak bellekten silinir. Yalnızca bir kullanıcı tarafından şikâyet edilen durumlarda son 20 mesaj moderasyon incelemesi amacıyla geçici log dosyasına yazılır.
          </p>
          <button type="button" id="btn-kvkk-ok" class="w-full bg-amber-600 hover:bg-amber-500 text-white py-2 rounded-lg font-semibold">
            Anladım
          </button>
        </div>
      </div>
    `;

    this.bindEvents();
  }

  private renderGroupCard(env: 'campfire' | 'club', isCrowded: boolean): string {
    const info = ENVIRONMENTS[env];
    const selected = this.selectedEnv === env;
    const rooms = this.stats.rooms.filter((r) => r.env === env);
    const total = this.stats.envCounts[env] ?? 0;

    return `
      <div
        data-env-card="${env}"
        class="env-card cursor-pointer rounded-xl p-3 border transition ${
          selected ? 'bg-amber-950/35 border-amber-500' : 'bg-[#141821] border-[#2c3344] hover:border-slate-500'
        }"
      >
        <div class="flex items-center justify-between gap-2 mb-1">
          <div class="flex items-center gap-2 flex-wrap">
            <span class="text-base">${info.emoji}</span>
            <span class="text-sm font-bold text-slate-100">${info.title}</span>
            ${
              isCrowded
                ? '<span class="bg-orange-600/90 text-white text-[10px] px-2 py-0.5 rounded-md font-semibold">🔥 En Kalabalık</span>'
                : ''
            }
          </div>
          <span data-env-count="${env}" class="text-xs text-emerald-400 font-semibold shrink-0">● ${total}</span>
        </div>
        <p class="text-[11px] text-slate-400 mb-2">${info.description}</p>
        <div class="flex flex-wrap gap-1.5">
          ${rooms
            .map((r) => {
              const isFull = r.count >= r.max;
              const isRoomSel = selected && this.selectedRoomId === r.id;
              const badgeCls = isFull
                ? 'bg-rose-950/90 border-rose-600/80 text-rose-300'
                : isRoomSel
                  ? 'bg-emerald-700 border-emerald-400 text-white'
                  : 'bg-emerald-950/80 border-emerald-700/70 text-emerald-300 hover:border-emerald-400';
              return `
                <button
                  type="button"
                  data-room-id="${r.id}"
                  data-room-env="${env}"
                  class="room-pill text-[11px] px-2 py-1 rounded-md border transition ${badgeCls}"
                >
                  ${r.label} · ${isFull ? `${r.count}/${r.max} DOLU` : `${r.count}/${r.max}`}
                </button>
              `;
            })
            .join('')}
        </div>
      </div>
    `;
  }

  private renderPairCard(env: 'cafe' | 'beach', isCrowded: boolean): string {
    const info = ENVIRONMENTS[env];
    const selected = this.selectedEnv === env;
    const total = this.stats.envCounts[env] ?? 0;

    return `
      <div
        data-env-card="${env}"
        class="env-card cursor-pointer rounded-xl p-3 border transition ${
          selected ? 'bg-amber-950/35 border-amber-500' : 'bg-[#141821] border-[#2c3344] hover:border-slate-500'
        }"
      >
        <div class="flex items-center justify-between gap-2 mb-1">
          <div class="flex items-center gap-1.5">
            <span class="text-base">${info.emoji}</span>
            <span class="text-sm font-bold text-slate-100">${info.title}</span>
          </div>
          <span data-env-count="${env}" class="text-xs text-emerald-400 font-semibold">● ${total}</span>
        </div>
        ${
          isCrowded
            ? '<span class="inline-block bg-orange-600/90 text-white text-[10px] px-1.5 py-0.5 rounded mb-1">🔥 En Kalabalık</span>'
            : ''
        }
        <p class="text-[11px] text-slate-400 leading-snug">${info.description}</p>
      </div>
    `;
  }

  private getCtaText(): string {
    const info = ENVIRONMENTS[this.selectedEnv];
    if (info.mode === 'pair') {
      return `🎲 Gerçek Biriyle Eşleş ve Masaya Otur`;
    }
    const room = this.stats.rooms.find((r) => r.id === this.selectedRoomId);
    const label = room ? room.label : 'Oda 1';
    return `${info.emoji} ${info.title} – ${label}'e Gir`;
  }

  private syncLiveCounts(): void {
    const waitingTotalEl = this.root.querySelector('#waiting-online-count');
    if (waitingTotalEl) {
      waitingTotalEl.textContent = `${Math.max(1, this.stats.onlineCount)}`;
    }
    const totalEl = this.root.querySelector('#lobby-online-count');
    if (totalEl) {
      totalEl.textContent = `${this.stats.onlineCount} kişi çevrimiçi`;
    }
    for (const env of ['campfire', 'cafe', 'beach', 'club'] as EnvironmentId[]) {
      const el = this.root.querySelector(`[data-env-count="${env}"]`);
      if (el) el.textContent = `● ${this.stats.envCounts[env] ?? 0}`;
    }
    for (const r of this.stats.rooms) {
      const btn = this.root.querySelector(`[data-room-id="${r.id}"]`) as HTMLButtonElement | null;
      if (!btn) continue;
      const isFull = r.count >= r.max;
      btn.textContent = `${r.label} · ${isFull ? `${r.count}/${r.max} DOLU` : `${r.count}/${r.max}`}`;
    }
  }

  private bindEvents(): void {
    const nickInput = this.root.querySelector('#nickname-input') as HTMLInputElement;
    nickInput.addEventListener('input', () => {
      this.nickname = nickInput.value;
    });

    this.root.querySelectorAll('.gender-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        const g = (btn as HTMLElement).dataset.gender as Gender;
        this.gender = g;
        this.render();
      });
    });

    this.root.querySelectorAll('.env-card').forEach((card) => {
      card.addEventListener('click', (e) => {
        const target = e.target as HTMLElement;
        if (target.closest('.room-pill')) return;
        const env = (card as HTMLElement).dataset.envCard as EnvironmentId;
        this.selectedEnv = env;
        if (env === 'campfire' || env === 'club') {
          const firstOpen =
            this.stats.rooms.find((r) => r.env === env && r.count < r.max) ||
            this.stats.rooms.find((r) => r.env === env);
          if (firstOpen) this.selectedRoomId = firstOpen.id;
        }
        this.onPreviewEnv(env);
        this.render();
      });
    });

    this.root.querySelectorAll('.room-pill').forEach((pill) => {
      pill.addEventListener('click', (e) => {
        e.stopPropagation();
        const el = pill as HTMLElement;
        const env = el.dataset.roomEnv as EnvironmentId;
        const roomId = el.dataset.roomId!;
        this.selectedEnv = env;
        this.selectedRoomId = roomId;
        this.onPreviewEnv(env);
        this.render();
      });
    });

    const kvkkCb = this.root.querySelector('#kvkk-checkbox') as HTMLInputElement;
    kvkkCb.addEventListener('change', () => {
      this.kvkkAccepted = kvkkCb.checked;
    });

    const kvkkModal = this.root.querySelector('#kvkk-modal') as HTMLElement;
    this.root.querySelector('#btn-kvkk-open')?.addEventListener('click', (e) => {
      e.preventDefault();
      e.stopPropagation();
      kvkkModal.classList.remove('hidden');
    });
    this.root.querySelector('#btn-kvkk-close')?.addEventListener('click', () => kvkkModal.classList.add('hidden'));
    this.root.querySelector('#btn-kvkk-ok')?.addEventListener('click', () => {
      this.kvkkAccepted = true;
      kvkkCb.checked = true;
      kvkkModal.classList.add('hidden');
    });

    this.root.querySelector('#btn-lobby-enter')?.addEventListener('click', () => {
      if (!this.kvkkAccepted) {
        alert('Devam etmek için lütfen KVKK & Gizlilik onay kutusunu işaretle.');
        return;
      }
      const nick = this.nickname.trim() || 'Misafir';
      this.onSubmit({
        nickname: nick,
        gender: this.gender,
        env: this.selectedEnv,
        roomId: this.selectedEnv === 'campfire' || this.selectedEnv === 'club' ? this.selectedRoomId : undefined,
      });
    });
  }

  private escapeAttr(val: string): string {
    return val.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  }
}
