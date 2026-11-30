import './styles/main.css';
import { io } from 'socket.io-client';
import type {
  ActionBroadcast,
  BoardStroke,
  CampfireStatus,
  ChatMessage,
  CinemaState,
  EnvironmentId,
  LobbyStats,
  PlayerState,
  PrivateInvitePayload,
  RoomSnapshot,
  SystemEvent,
  WaitingState,
} from '@shared/types';
import { SoundEngine } from './audio/SoundEngine';
import { SceneManager } from './scene/SceneManager';
import { Joystick } from './ui/Joystick';
import { LobbyModal } from './ui/LobbyModal';
import { RoomHud } from './ui/RoomHud';

const socket = io();
const soundEngine = new SoundEngine();
const joystick = new Joystick();
const toastBanner = document.getElementById('toast-banner')!;

let currentRoom: RoomSnapshot | null = null;
let boardStrokesCache: BoardStroke[] = [];
let toastTimer: number | null = null;
let pendingCinemaStart = false;

function showToast(msg: string): void {
  toastBanner.textContent = msg;
  toastBanner.classList.remove('hidden');
  if (toastTimer !== null) window.clearTimeout(toastTimer);
  toastTimer = window.setTimeout(() => {
    toastBanner.classList.add('hidden');
  }, 3200);
}

const sceneManager = new SceneManager(
  document.getElementById('canvas-container')!,
  document.getElementById('label-container')!,
  {
    onClickCinema: () => {
      if (currentRoom?.env === 'campfire' && !currentRoom.cinema) {
        roomHud.openYouTubeModal('cinema');
      }
    },
    onScreenBoundsChange: (bounds) => {
      roomHud.setCinemaScreenBounds(bounds);
    },
    onClickBoard: () => {
      if (currentRoom?.env === 'cafe') {
        roomHud.openBoardModal(boardStrokesCache);
      }
    },
    onClickPlayer: (player) => {
      if (!currentRoom || player.id === currentRoom.selfId) return;
      if (currentRoom.env === 'campfire' && !currentRoom.isPrivate) {
        if (confirm(`${player.nickname} adlı kullanıcıyı baş başa kamp ateşine davet etmek ister misin?`)) {
          socket.emit('invite:send', { targetId: player.id });
        }
      }
    },
  }
);

sceneManager.setEnvironment('campfire');

const lobbyModal = new LobbyModal(
  document.getElementById('lobby-modal')!,
  (previewEnv: EnvironmentId) => {
    sceneManager.setEnvironment(previewEnv);
  },
  (payload) => {
    soundEngine.unlock();
    socket.emit('lobby:join', payload);
  },
  () => {
    socket.emit('match:cancel');
  }
);

const roomHud = new RoomHud({
  onNextMatch: () => socket.emit('room:next_match'),
  onToggleSound: () => soundEngine.toggleMute(),
  onReturnLobby: () => {
    socket.emit('room:leave');
    currentRoom = null;
    joystick.setVisible(false);
    roomHud.hide();
    sceneManager.clearPlayers();
    soundEngine.setEnvironment(null);
    lobbyModal.show();
  },
  onSendChat: (text) => socket.emit('chat:send', { text }),
  onAction: (action, payload) => {
    socket.emit('room:action', { action, ...payload });
    if (action === 'throw_wood' || action === 'jump_fire' || action === 'fan_grill') {
      soundEngine.playSfx('fire');
    } else if (action === 'fish') {
      soundEngine.playSfx('splash');
    } else if (action === 'simit') {
      soundEngine.playSfx('seagull');
    } else {
      soundEngine.playSfx('action');
    }
  },
  onTeleport: (env) => socket.emit('room:teleport', { env }),
  onSubmitReport: (targetId, reason) => socket.emit('report:submit', { targetId, reason }),
  onSetCinema: (url, title) => {
    pendingCinemaStart = true;
    socket.emit('cinema:set', { url, title });
  },
  onClearCinema: () => socket.emit('cinema:clear'),
  onSyncCinema: (isPlaying, positionSec) => socket.emit('cinema:sync', { isPlaying, positionSec }),
  onBoardStroke: (stroke) => {
    boardStrokesCache.push(stroke);
    sceneManager.applyBoardStroke(stroke);
    socket.emit('board:stroke', stroke);
  },
  onBoardClear: () => {
    boardStrokesCache = [];
    sceneManager.resetBoard([]);
    socket.emit('board:clear');
  },
  onAcceptInvite: (fromId) => socket.emit('invite:accept', { fromId }),
});

function refreshJoystickVisibility(): void {
  if (!currentRoom) {
    joystick.setVisible(false);
    return;
  }
  const self = currentRoom.players.find((p) => p.id === currentRoom!.selfId);
  const canMove = currentRoom.env === 'club' || (currentRoom.env === 'beach' && !self?.seated);
  joystick.setVisible(canMove);
}

socket.on('lobby:stats', (stats: LobbyStats) => {
  lobbyModal.updateStats(stats);
});

socket.on('match:waiting', (waiting: WaitingState) => {
  currentRoom = null;
  joystick.setVisible(false);
  roomHud.hide();
  sceneManager.clearPlayers();
  sceneManager.setEnvironment(waiting.env);
  soundEngine.setEnvironment(waiting.env);
  lobbyModal.showWaiting(waiting);
});

socket.on('room:joined', (snapshot: RoomSnapshot) => {
  currentRoom = snapshot;
  boardStrokesCache = [...snapshot.boardStrokes];

  lobbyModal.hideWaiting();
  lobbyModal.hide();
  sceneManager.setEnvironment(snapshot.env);
  sceneManager.syncPlayers(snapshot.players, snapshot.selfId);
  sceneManager.updateCinema(snapshot.cinema);
  if (snapshot.env === 'campfire' && snapshot.campfireStatus) {
    sceneManager.setCampfireStatus(snapshot.campfireStatus);
  }
  if (snapshot.env === 'cafe') {
    sceneManager.resetBoard(boardStrokesCache);
  }

  roomHud.enterRoom(snapshot);
  soundEngine.setEnvironment(snapshot.env);
  soundEngine.playSfx('match');
  refreshJoystickVisibility();
});

socket.on('player:joined', (player: PlayerState) => {
  if (!currentRoom) return;
  if (!currentRoom.players.some((p) => p.id === player.id)) {
    currentRoom.players.push(player);
  }
  sceneManager.addPlayer(player);
  roomHud.setPlayers(currentRoom.players);
  soundEngine.playSfx('match');
});

socket.on('player:left', (payload: { id: string }) => {
  if (!currentRoom) return;
  currentRoom.players = currentRoom.players.filter((p) => p.id !== payload.id);
  sceneManager.removePlayer(payload.id);
  roomHud.setPlayers(currentRoom.players);
});

socket.on('player:moved', (payload: { id: string; x: number; z: number; rotY: number; seated: boolean }) => {
  if (!currentRoom) return;
  const target = currentRoom.players.find((p) => p.id === payload.id);
  if (target) {
    target.x = payload.x;
    target.z = payload.z;
    target.rotY = payload.rotY;
    target.seated = payload.seated;
  }
  sceneManager.updatePlayerMove(payload.id, payload.x, payload.z, payload.rotY, payload.seated);
  if (payload.id === currentRoom.selfId) {
    roomHud.setSeated(payload.seated);
    refreshJoystickVisibility();
  }
});

socket.on('chat:message', (msg: ChatMessage) => {
  roomHud.appendChat(msg);
  sceneManager.showPlayerChatBubble(msg.senderId, msg.text);
  soundEngine.playSfx('chat');
});

socket.on('room:system', (ev: SystemEvent) => {
  roomHud.appendSystem(ev);
});

socket.on('room:action', (act: ActionBroadcast) => {
  if (act.action === 'dance_toggle' && act.playerId === currentRoom?.selfId && typeof act.meta?.dancing === 'boolean') {
    roomHud.setDancing(act.meta.dancing);
  }
  if (act.action === 'order_item' && act.targetId && act.itemLabel) {
    sceneManager.triggerPlayerAction(act.targetId, act.action, undefined, act.meta, act.itemLabel, act.itemId);
    if (act.targetId === currentRoom?.selfId) {
      roomHud.setHeldItem(act.itemLabel, false, act.itemId ?? null);
    }
  } else {
    sceneManager.triggerPlayerAction(act.playerId, act.action, act.until, act.meta);
    if (act.action === 'simit' && act.playerId !== currentRoom?.selfId) {
      soundEngine.playSfx('seagull');
    }
    if (act.playerId === currentRoom?.selfId) {
      if (act.action === 'heat_item' && act.itemLabel) {
        roomHud.setHeldItem(act.itemLabel, true);
      } else if (act.action === 'consume_item') {
        roomHud.setHeldItem(null, false, null);
      }
    }
  }
});

socket.on('cinema:update', (cinema: CinemaState | null) => {
  if (currentRoom) {
    currentRoom.cinema = cinema;
  }
  const initiatedBySelf = pendingCinemaStart;
  pendingCinemaStart = false;
  sceneManager.updateCinema(cinema);
  roomHud.updateCinema(cinema, initiatedBySelf);
});

socket.on('cinema:sync', (cinema: CinemaState) => {
  if (currentRoom) {
    currentRoom.cinema = cinema;
  }
  roomHud.syncCinema(cinema);
});

socket.on('fire:state', (status: CampfireStatus) => {
  sceneManager.setCampfireStatus(status);
  roomHud.setCampfireFireLevel(status.fireLevel);
});

socket.on('board:stroke', (stroke: BoardStroke) => {
  boardStrokesCache.push(stroke);
  sceneManager.applyBoardStroke(stroke);
});

socket.on('board:clear', () => {
  boardStrokesCache = [];
  sceneManager.resetBoard([]);
});

socket.on('invite:received', (payload: PrivateInvitePayload) => {
  roomHud.openInviteModal(payload.fromId, payload.fromNickname);
});

socket.on('error:toast', (msg: string) => {
  showToast(msg);
});

// Movement loop for Club & Standing Beach (~20Hz network sync)
let lastMoveEmit = 0;
let lastFrameTime = performance.now();

function movementTick(now: number): void {
  const dt = Math.min(0.05, (now - lastFrameTime) / 1000);
  lastFrameTime = now;

  if (currentRoom) {
    const vec = joystick.getInputVector();
    if (Math.abs(vec.x) > 0.08 || Math.abs(vec.z) > 0.08) {
      const self = currentRoom.players.find((p) => p.id === currentRoom!.selfId);
      const canMove = currentRoom.env === 'club' || (currentRoom.env === 'beach' && !self?.seated);
      const pos = sceneManager.getSelfPosition();
      if (canMove && pos) {
        const speed = 4.2;
        const bound = currentRoom.env === 'club' ? 6.0 : 7.2;
        const nx = Math.max(-bound, Math.min(bound, pos.x + vec.x * speed * dt));
        const nz = Math.max(-bound, Math.min(bound, pos.z + vec.z * speed * dt));
        const rotY = Math.atan2(vec.x, vec.z);
        sceneManager.setSelfLocalMove(nx, nz, rotY);
        if (now - lastMoveEmit > 55) {
          lastMoveEmit = now;
          socket.emit('player:move', { x: nx, z: nz, rotY });
        }
      }
    }
  }
  requestAnimationFrame(movementTick);
}
requestAnimationFrame(movementTick);
