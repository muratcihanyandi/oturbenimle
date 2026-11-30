import crypto from 'node:crypto';
import type {
  ActionBroadcast,
  BoardStroke,
  CampfireStatus,
  ChatMessage,
  CinemaState,
  EnvironmentId,
  Gender,
  LobbyStats,
  PlayerActionType,
  PlayerState,
  RoomSnapshot,
  RoomSummary,
  SystemEvent,
  WaitingState,
} from '../../../shared/types.js';
import {
  DEFAULT_CAFE_TRACK,
  DEFAULT_CLUB_PLAYLIST,
  ENVIRONMENTS,
  FISH_CATCHES,
  GROUP_ROOMS,
  MENUS,
  getBeachSeatPos,
  getCafeSeatPos,
  getCampfireSeatPos,
  getClubSpawnPos,
} from '../data/catalog.js';

export interface PlayerProfile {
  nickname: string;
  gender: Gender;
}

interface InternalRoom {
  id: string;
  env: EnvironmentId;
  label: string;
  max: number;
  isPair: boolean;
  isPrivate: boolean;
  players: Map<string, PlayerState>;
  recentMessages: ChatMessage[];
  cinema: CinemaState | null;
  boardStrokes: BoardStroke[];
  lastPartnerOf: Map<string, string>;
  fireLevel: number;
  grillLevel: number;
  fireUpdatedAt: number;
  lowFireWarned: boolean;
}

export interface RoomEventTarget {
  roomId: string;
  event: string;
  payload: unknown;
  targetSocketId?: string;
}

const PEE_TREE_SPOTS: Array<{ spotX: number; spotZ: number; treeX: number; treeZ: number }> = [
  { spotX: 8.2, spotZ: 0.0, treeX: 9.2, treeZ: 0.0 },
  { spotX: 5.3, spotZ: 6.1, treeX: 6.0, treeZ: 6.9 },
  { spotX: -1.1, spotZ: 8.1, treeX: -1.3, treeZ: 9.1 },
  { spotX: -6.8, spotZ: 4.4, treeX: -7.7, treeZ: 5.0 },
  { spotX: 9.8, spotZ: 2.9, treeX: 10.8, treeZ: 3.2 },
  { spotX: 4.2, spotZ: 9.2, treeX: 4.7, treeZ: 10.2 },
  { spotX: -4.2, spotZ: 9.2, treeX: -4.7, treeZ: 10.2 },
];

export interface RoomMutationResult {
  ok: boolean;
  error?: string;
  snapshot?: RoomSnapshot;
  waiting?: WaitingState;
  leftRoomId?: string;
  joinedRoomId?: string;
  partnerMovedSnapshot?: { socketId: string; snapshot: RoomSnapshot };
  broadcasts: RoomEventTarget[];
}

interface CafeQueueEntry {
  socketId: string;
  profile: PlayerProfile;
  avoidPartnerId?: string;
  queuedAt: number;
}

export class RoomManager {
  private readonly rooms = new Map<string, InternalRoom>();
  private readonly socketToRoom = new Map<string, string>();
  private readonly socketProfiles = new Map<string, PlayerProfile>();
  private readonly pendingInvites = new Map<string, { fromId: string; fromNickname: string; createdAt: number }>();
  private readonly lastPeeIndex = new Map<string, number>();
  private cafeQueue: CafeQueueEntry[] = [];
  private pairCounter = 1;
  private privateCounter = 1;

  constructor() {
    for (const def of GROUP_ROOMS) {
      const initialCinema: CinemaState | null =
        def.env === 'club'
          ? {
              videoId: DEFAULT_CLUB_PLAYLIST[0].videoId,
              title: DEFAULT_CLUB_PLAYLIST[0].title,
              startedBy: 'Kulüp DJ',
              startedAt: Date.now(),
              isPlaying: true,
              positionSec: 0,
              updatedAt: Date.now(),
            }
          : null;
      this.rooms.set(def.id, {
        id: def.id,
        env: def.env,
        label: def.label,
        max: def.max,
        isPair: false,
        isPrivate: false,
        players: new Map(),
        recentMessages: [],
        cinema: initialCinema,
        boardStrokes: [],
        lastPartnerOf: new Map(),
        fireLevel: 0.65,
        grillLevel: 0.55,
        fireUpdatedAt: Date.now(),
        lowFireWarned: false,
      });
    }
  }

  getLobbyStats(): LobbyStats {
    const envCounts: Record<EnvironmentId, number> = {
      campfire: 0,
      cafe: 0,
      beach: 0,
      club: 0,
    };
    const rooms: RoomSummary[] = [];

    for (const room of this.rooms.values()) {
      if (room.isPrivate) continue;
      const count = room.players.size;
      envCounts[room.env] += count;
      if (!room.isPair) {
        rooms.push({
          id: room.id,
          env: room.env,
          label: room.label,
          count,
          max: room.max,
        });
      }
    }

    envCounts.cafe += this.cafeQueue.length;
    const onlineCount = this.socketToRoom.size + this.cafeQueue.length;
    return { onlineCount, envCounts, rooms };
  }

  getPlayerRoom(socketId: string): InternalRoom | undefined {
    const roomId = this.socketToRoom.get(socketId);
    if (!roomId) return undefined;
    return this.rooms.get(roomId);
  }

  getPlayer(socketId: string): PlayerState | undefined {
    const room = this.getPlayerRoom(socketId);
    return room?.players.get(socketId);
  }

  joinGroupRoom(socketId: string, profile: PlayerProfile, roomId: string): RoomMutationResult {
    const targetRoom = this.rooms.get(roomId);
    if (!targetRoom || targetRoom.isPair) {
      return { ok: false, error: 'Seçilen oda bulunamadı.', broadcasts: [] };
    }
    if (targetRoom.players.size >= targetRoom.max && !targetRoom.players.has(socketId)) {
      return { ok: false, error: 'Bu oda şu anda dolu (8/8). Başka bir oda seç.', broadcasts: [] };
    }

    const broadcasts: RoomEventTarget[] = [];
    const leftRoomId = this.leaveCurrentRoomInternal(socketId, broadcasts);
    this.removeFromQueues(socketId);

    this.socketProfiles.set(socketId, profile);
    const seatIndex = this.allocateSeatIndex(targetRoom);
    const spawn =
      targetRoom.env === 'campfire' ? getCampfireSeatPos(seatIndex, targetRoom.max) : getClubSpawnPos(seatIndex);

    // Refresh Club track start time when the first user enters an empty club room
    if (targetRoom.env === 'club' && targetRoom.players.size === 0 && targetRoom.cinema) {
      const now = Date.now();
      targetRoom.cinema.startedAt = now;
      targetRoom.cinema.updatedAt = now;
      targetRoom.cinema.positionSec = 0;
      targetRoom.cinema.isPlaying = true;
    }

    const player: PlayerState = {
      id: socketId,
      nickname: profile.nickname,
      gender: profile.gender,
      seatIndex,
      x: spawn.x,
      z: spawn.z,
      rotY: spawn.rotY,
      seated: targetRoom.env === 'campfire',
      dancing: targetRoom.env === 'club',
      heldItem: null,
      action: null,
      actionUntil: 0,
    };

    targetRoom.players.set(socketId, player);
    this.socketToRoom.set(socketId, targetRoom.id);

    broadcasts.push({
      roomId: targetRoom.id,
      event: 'player:joined',
      payload: player,
    });
    broadcasts.push({
      roomId: targetRoom.id,
      event: 'room:system',
      payload: this.makeSystemEvent(`${player.nickname} odaya katıldı.`, 'info'),
    });

    return {
      ok: true,
      snapshot: this.buildSnapshot(targetRoom, socketId),
      leftRoomId,
      joinedRoomId: targetRoom.id,
      broadcasts,
    };
  }

  joinMatchmaking(
    socketId: string,
    profile: PlayerProfile,
    env: 'cafe' | 'beach',
    avoidPartnerId?: string
  ): RoomMutationResult {
    const broadcasts: RoomEventTarget[] = [];
    const leftRoomId = this.leaveCurrentRoomInternal(socketId, broadcasts);
    this.removeFromQueues(socketId);

    this.socketProfiles.set(socketId, profile);

    if (env === 'cafe') {
      // Cafe strictly pairs 1 female + 1 male; wait in queue until an opposite-gender match arrives
      let matchIdx = this.cafeQueue.findIndex(
        (q) => q.socketId !== socketId && q.profile.gender !== profile.gender && q.socketId !== avoidPartnerId
      );
      if (matchIdx === -1) {
        matchIdx = this.cafeQueue.findIndex(
          (q) => q.socketId !== socketId && q.profile.gender !== profile.gender
        );
      }

      if (matchIdx === -1) {
        this.cafeQueue.push({ socketId, profile, avoidPartnerId, queuedAt: Date.now() });
        const stats = this.getLobbyStats();
        return {
          ok: true,
          leftRoomId,
          waiting: {
            env: 'cafe',
            onlineCount: stats.onlineCount,
            message: 'Başka bir oyuncu bu ortamı seçtiği an otomatik eşleşeceksiniz.',
          },
          broadcasts,
        };
      }

      const [partnerEntry] = this.cafeQueue.splice(matchIdx, 1);
      const newRoom = this.createPairRoom('cafe');
      const pos0 = getCafeSeatPos(0);
      const pos1 = getCafeSeatPos(1);

      const pPartner: PlayerState = {
        id: partnerEntry.socketId,
        nickname: partnerEntry.profile.nickname,
        gender: partnerEntry.profile.gender,
        seatIndex: 0,
        x: pos0.x,
        z: pos0.z,
        rotY: pos0.rotY,
        seated: true,
        dancing: false,
        heldItem: null,
        action: null,
        actionUntil: 0,
      };
      const pSelf: PlayerState = {
        id: socketId,
        nickname: profile.nickname,
        gender: profile.gender,
        seatIndex: 1,
        x: pos1.x,
        z: pos1.z,
        rotY: pos1.rotY,
        seated: true,
        dancing: false,
        heldItem: null,
        action: null,
        actionUntil: 0,
      };

      newRoom.players.set(pPartner.id, pPartner);
      newRoom.players.set(pSelf.id, pSelf);
      this.socketToRoom.set(pPartner.id, newRoom.id);
      this.socketToRoom.set(pSelf.id, newRoom.id);

      broadcasts.push({
        roomId: newRoom.id,
        event: 'room:system',
        payload: this.makeSystemEvent(`✨ ${pPartner.nickname} ve ${pSelf.nickname} kafede masaya oturdu!`, 'match'),
      });

      return {
        ok: true,
        leftRoomId,
        joinedRoomId: newRoom.id,
        snapshot: this.buildSnapshot(newRoom, socketId),
        partnerMovedSnapshot: {
          socketId: pPartner.id,
          snapshot: this.buildSnapshot(newRoom, pPartner.id),
        },
        broadcasts,
      };
    }

    let candidate: InternalRoom | undefined;
    let fallback: InternalRoom | undefined;
    for (const room of this.rooms.values()) {
      if (room.env !== env || !room.isPair || room.isPrivate) continue;
      if (room.players.size === 1) {
        const onlyPlayer = Array.from(room.players.values())[0];
        if (onlyPlayer.id === socketId) continue;
        if (avoidPartnerId && onlyPlayer.id === avoidPartnerId) {
          fallback = room;
          continue;
        }
        candidate = room;
        break;
      }
    }
    const targetRoom = candidate ?? fallback ?? this.createPairRoom(env);
    const seatIndex = this.allocateSeatIndex(targetRoom);
    const spawn = getBeachSeatPos(seatIndex);

    const player: PlayerState = {
      id: socketId,
      nickname: profile.nickname,
      gender: profile.gender,
      seatIndex,
      x: spawn.x,
      z: spawn.z,
      rotY: spawn.rotY,
      seated: true,
      dancing: false,
      heldItem: null,
      action: null,
      actionUntil: 0,
    };

    const existingPartner = Array.from(targetRoom.players.values())[0];
    targetRoom.players.set(socketId, player);
    this.socketToRoom.set(socketId, targetRoom.id);

    broadcasts.push({
      roomId: targetRoom.id,
      event: 'player:joined',
      payload: player,
    });

    if (existingPartner) {
      broadcasts.push({
        roomId: targetRoom.id,
        event: 'room:system',
        payload: this.makeSystemEvent(
          `✨ ${existingPartner.nickname} ve ${player.nickname} masaya oturdu!`,
          'match'
        ),
      });
    } else {
      broadcasts.push({
        roomId: targetRoom.id,
        event: 'room:system',
        payload: this.makeSystemEvent('🎲 Eşleşme bekleniyor... Yeni biri geldiğinde masaya oturacak.', 'info'),
      });
    }

    return {
      ok: true,
      snapshot: this.buildSnapshot(targetRoom, socketId),
      leftRoomId,
      joinedRoomId: targetRoom.id,
      broadcasts,
    };
  }

  nextMatch(socketId: string): RoomMutationResult {
    const currentRoom = this.getPlayerRoom(socketId);
    const profile = this.socketProfiles.get(socketId);
    if (!currentRoom || !profile) {
      return { ok: false, error: 'Önce bir odaya katılmalısın.', broadcasts: [] };
    }

    if (currentRoom.env === 'cafe' || currentRoom.env === 'beach') {
      const currentPartner = Array.from(currentRoom.players.values()).find((p) => p.id !== socketId);
      return this.joinMatchmaking(socketId, profile, currentRoom.env, currentPartner?.id);
    }

    const sameEnvRooms = Array.from(this.rooms.values()).filter(
      (r) => r.env === currentRoom.env && !r.isPair && !r.isPrivate && r.id !== currentRoom.id && r.players.size < r.max
    );
    if (sameEnvRooms.length === 0) {
      return { ok: false, error: 'Geçilebilecek başka uygun oda yok.', broadcasts: [] };
    }
    const nextRoom = sameEnvRooms[Math.floor(Math.random() * sameEnvRooms.length)];
    return this.joinGroupRoom(socketId, profile, nextRoom.id);
  }

  teleport(socketId: string, targetEnv: EnvironmentId): RoomMutationResult {
    const currentRoom = this.getPlayerRoom(socketId);
    const profile = this.socketProfiles.get(socketId);
    if (!currentRoom || !profile) {
      return { ok: false, error: 'Önce bir odaya katılmalısın.', broadcasts: [] };
    }
    if (currentRoom.env === targetEnv && !currentRoom.isPrivate) {
      return { ok: false, error: 'Zaten bu ortamdasın.', broadcasts: [] };
    }

    // Paired 1-on-1 teleport: if both are in cafe/beach and target is cafe/beach, teleport together
    const partner =
      currentRoom.isPair && currentRoom.players.size === 2
        ? Array.from(currentRoom.players.values()).find((p) => p.id !== socketId)
        : undefined;

    if (partner && (targetEnv === 'cafe' || targetEnv === 'beach')) {
      const broadcasts: RoomEventTarget[] = [];
      const leftRoomId = this.leaveCurrentRoomInternal(socketId, broadcasts);
      this.leaveCurrentRoomInternal(partner.id, broadcasts);

      const newRoom = this.createPairRoom(targetEnv);
      const pos0 = targetEnv === 'cafe' ? getCafeSeatPos(0) : getBeachSeatPos(0);
      const pos1 = targetEnv === 'cafe' ? getCafeSeatPos(1) : getBeachSeatPos(1);

      const pSelf: PlayerState = {
        id: socketId,
        nickname: profile.nickname,
        gender: profile.gender,
        seatIndex: 0,
        x: pos0.x,
        z: pos0.z,
        rotY: pos0.rotY,
        seated: true,
        dancing: false,
        heldItem: null,
        action: null,
        actionUntil: 0,
      };
      const pPartner: PlayerState = {
        id: partner.id,
        nickname: partner.nickname,
        gender: partner.gender,
        seatIndex: 1,
        x: pos1.x,
        z: pos1.z,
        rotY: pos1.rotY,
        seated: true,
        dancing: false,
        heldItem: null,
        action: null,
        actionUntil: 0,
      };

      newRoom.players.set(pSelf.id, pSelf);
      newRoom.players.set(pPartner.id, pPartner);
      this.socketToRoom.set(pSelf.id, newRoom.id);
      this.socketToRoom.set(pPartner.id, newRoom.id);

      const envTitle = ENVIRONMENTS[targetEnv].title;
      broadcasts.push({
        roomId: newRoom.id,
        event: 'room:system',
        payload: this.makeSystemEvent(`✨ Birlikte "${envTitle}" ortamına ışınlandınız!`, 'match'),
      });

      return {
        ok: true,
        leftRoomId,
        joinedRoomId: newRoom.id,
        snapshot: this.buildSnapshot(newRoom, socketId),
        partnerMovedSnapshot: {
          socketId: partner.id,
          snapshot: this.buildSnapshot(newRoom, partner.id),
        },
        broadcasts,
      };
    }

    if (targetEnv === 'cafe' || targetEnv === 'beach') {
      return this.joinMatchmaking(socketId, profile, targetEnv);
    }

    const available = Array.from(this.rooms.values()).filter(
      (r) => r.env === targetEnv && !r.isPair && !r.isPrivate && r.players.size < r.max
    );
    if (available.length === 0) {
      return { ok: false, error: 'Hedef ortamdaki tüm odalar şu anda dolu.', broadcasts: [] };
    }
    // Prefer room with most players that is not full
    available.sort((a, b) => b.players.size - a.players.size);
    return this.joinGroupRoom(socketId, profile, available[0].id);
  }

  createInvite(fromId: string, targetId: string): { ok: boolean; error?: string; fromNickname?: string } {
    const room = this.getPlayerRoom(fromId);
    if (!room || fromId === targetId) {
      return { ok: false, error: 'Davet gönderilemedi.' };
    }
    const sender = room.players.get(fromId);
    const target = room.players.get(targetId);
    if (!sender || !target) {
      return { ok: false, error: 'Oyuncu odada bulunamadı.' };
    }
    this.pendingInvites.set(targetId, {
      fromId,
      fromNickname: sender.nickname,
      createdAt: Date.now(),
    });
    return { ok: true, fromNickname: sender.nickname };
  }

  acceptInvite(targetId: string, fromId: string): RoomMutationResult {
    const invite = this.pendingInvites.get(targetId);
    if (!invite || invite.fromId !== fromId || Date.now() - invite.createdAt > 60_000) {
      return { ok: false, error: 'Davet süresi dolmuş veya geçersiz.', broadcasts: [] };
    }
    this.pendingInvites.delete(targetId);

    const fromProfile = this.socketProfiles.get(fromId);
    const targetProfile = this.socketProfiles.get(targetId);
    if (!fromProfile || !targetProfile) {
      return { ok: false, error: 'Davet eden kullanıcı ayrıldı.', broadcasts: [] };
    }

    const broadcasts: RoomEventTarget[] = [];
    const leftRoomId = this.leaveCurrentRoomInternal(targetId, broadcasts);
    this.leaveCurrentRoomInternal(fromId, broadcasts);

    const roomId = `campfire-private-${this.privateCounter++}`;
    const privateRoom: InternalRoom = {
      id: roomId,
      env: 'campfire',
      label: 'Baş Başa Ateş',
      max: 2,
      isPair: true,
      isPrivate: true,
      players: new Map(),
      recentMessages: [],
      cinema: null,
      boardStrokes: [],
      lastPartnerOf: new Map(),
      fireLevel: 0.65,
      grillLevel: 0.55,
      fireUpdatedAt: Date.now(),
      lowFireWarned: false,
    };
    this.rooms.set(roomId, privateRoom);

    const pos0 = getCampfireSeatPos(0, 2);
    const pos1 = getCampfireSeatPos(1, 2);

    const pFrom: PlayerState = {
      id: fromId,
      nickname: fromProfile.nickname,
      gender: fromProfile.gender,
      seatIndex: 0,
      x: pos0.x,
      z: pos0.z,
      rotY: pos0.rotY,
      seated: true,
      dancing: false,
      heldItem: null,
      action: null,
      actionUntil: 0,
    };
    const pTarget: PlayerState = {
      id: targetId,
      nickname: targetProfile.nickname,
      gender: targetProfile.gender,
      seatIndex: 1,
      x: pos1.x,
      z: pos1.z,
      rotY: pos1.rotY,
      seated: true,
      dancing: false,
      heldItem: null,
      action: null,
      actionUntil: 0,
    };

    privateRoom.players.set(fromId, pFrom);
    privateRoom.players.set(targetId, pTarget);
    this.socketToRoom.set(fromId, roomId);
    this.socketToRoom.set(targetId, roomId);

    broadcasts.push({
      roomId,
      event: 'room:system',
      payload: this.makeSystemEvent(
        `🔥 ${pFrom.nickname} ve ${pTarget.nickname} baş başa kamp ateşine geçti!`,
        'match'
      ),
    });

    return {
      ok: true,
      leftRoomId,
      joinedRoomId: roomId,
      snapshot: this.buildSnapshot(privateRoom, targetId),
      partnerMovedSnapshot: {
        socketId: fromId,
        snapshot: this.buildSnapshot(privateRoom, fromId),
      },
      broadcasts,
    };
  }

  cancelMatchmaking(socketId: string): boolean {
    const before = this.cafeQueue.length;
    this.removeFromQueues(socketId);
    return this.cafeQueue.length !== before;
  }

  private removeFromQueues(socketId: string): void {
    this.cafeQueue = this.cafeQueue.filter((q) => q.socketId !== socketId);
  }

  leaveRoom(socketId: string): { leftRoomId?: string; broadcasts: RoomEventTarget[] } {
    this.removeFromQueues(socketId);
    const broadcasts: RoomEventTarget[] = [];
    const leftRoomId = this.leaveCurrentRoomInternal(socketId, broadcasts);
    return { leftRoomId, broadcasts };
  }

  disconnect(socketId: string): { leftRoomId?: string; broadcasts: RoomEventTarget[] } {
    this.pendingInvites.delete(socketId);
    this.socketProfiles.delete(socketId);
    this.lastPeeIndex.delete(socketId);
    return this.leaveRoom(socketId);
  }

  handleMove(socketId: string, x: number, z: number, rotY: number): RoomEventTarget | null {
    const room = this.getPlayerRoom(socketId);
    if (!room) return null;
    const player = room.players.get(socketId);
    if (!player) return null;
    if (!Number.isFinite(x) || !Number.isFinite(z) || !Number.isFinite(rotY)) return null;

    const bound = room.env === 'club' ? 6.2 : 7.5;
    player.x = Math.max(-bound, Math.min(bound, x));
    player.z = Math.max(-bound, Math.min(bound, z));
    player.rotY = rotY;
    player.seated = false;

    return {
      roomId: room.id,
      event: 'player:moved',
      payload: {
        id: player.id,
        x: player.x,
        z: player.z,
        rotY: player.rotY,
        seated: player.seated,
      },
    };
  }

  addChatMessage(socketId: string, text: string): { message?: ChatMessage; broadcast?: RoomEventTarget } {
    const room = this.getPlayerRoom(socketId);
    if (!room) return {};
    const player = room.players.get(socketId);
    if (!player || !text) return {};

    const message: ChatMessage = {
      id: crypto.randomUUID(),
      senderId: player.id,
      nickname: player.nickname,
      text,
      timestamp: Date.now(),
    };

    room.recentMessages.push(message);
    if (room.recentMessages.length > 20) {
      room.recentMessages.shift();
    }

    return {
      message,
      broadcast: {
        roomId: room.id,
        event: 'chat:message',
        payload: message,
      },
    };
  }

  handleAction(
    socketId: string,
    action: PlayerActionType,
    payload?: { itemId?: string; treatPartner?: boolean }
  ): RoomEventTarget[] {
    const room = this.getPlayerRoom(socketId);
    if (!room) return [];
    const player = room.players.get(socketId);
    if (!player) return [];

    const now = Date.now();
    const broadcasts: RoomEventTarget[] = [];

    if (action === 'throw_wood' && room.env === 'campfire') {
      this.decayCampfire(room, now);
      room.fireLevel = Math.min(1.0, room.fireLevel + 0.22);
      if (room.fireLevel > 0.35) {
        room.lowFireWarned = false;
      }
      player.action = 'throw_wood';
      player.actionUntil = now + 2000;
      broadcasts.push({
        roomId: room.id,
        event: 'room:action',
        payload: {
          playerId: player.id,
          nickname: player.nickname,
          action,
          until: player.actionUntil,
          meta: { fireLevel: room.fireLevel, grillLevel: room.grillLevel },
        } satisfies ActionBroadcast,
      });
      broadcasts.push({
        roomId: room.id,
        event: 'fire:state',
        payload: { fireLevel: room.fireLevel, grillLevel: room.grillLevel } satisfies CampfireStatus,
      });
      const msg =
        room.fireLevel >= 0.9
          ? `🔥 ${player.nickname} ateşe odun attı, ateş gürül gürül yanıyor!`
          : `🪵 ${player.nickname} ateşe odun attı, alevler yükseldi!`;
      broadcasts.push({
        roomId: room.id,
        event: 'room:system',
        payload: this.makeSystemEvent(msg, 'action'),
      });
      return broadcasts;
    }

    if (action === 'fan_grill' && room.env === 'campfire') {
      this.decayCampfire(room, now);
      room.grillLevel = Math.min(1.0, room.grillLevel + 0.28);
      player.action = 'fan_grill';
      player.actionUntil = now + 4200;
      broadcasts.push({
        roomId: room.id,
        event: 'room:action',
        payload: {
          playerId: player.id,
          nickname: player.nickname,
          action,
          until: player.actionUntil,
          meta: { fireLevel: room.fireLevel, grillLevel: room.grillLevel },
        } satisfies ActionBroadcast,
      });
      broadcasts.push({
        roomId: room.id,
        event: 'fire:state',
        payload: { fireLevel: room.fireLevel, grillLevel: room.grillLevel } satisfies CampfireStatus,
      });
      broadcasts.push({
        roomId: room.id,
        event: 'room:system',
        payload: this.makeSystemEvent(`💨 ${player.nickname} mangalı yelledi, közler parladı!`, 'action'),
      });
      return broadcasts;
    }

    if (action === 'jump_fire' && room.env === 'campfire') {
      player.action = 'jump_fire';
      player.actionUntil = now + 3400;
      broadcasts.push({
        roomId: room.id,
        event: 'room:action',
        payload: { playerId: player.id, nickname: player.nickname, action, until: player.actionUntil } satisfies ActionBroadcast,
      });
      broadcasts.push({
        roomId: room.id,
        event: 'room:system',
        payload: this.makeSystemEvent(`🔥 ${player.nickname} ateşin üzerinden atladı!`, 'action'),
      });
      return broadcasts;
    }

    if (action === 'pee' && room.env === 'campfire') {
      const prevIdx = this.lastPeeIndex.get(player.id) ?? -1;
      const candidates = PEE_TREE_SPOTS.map((_, idx) => idx).filter((idx) => idx !== prevIdx);
      const chosenIdx = candidates[Math.floor(Math.random() * candidates.length)];
      this.lastPeeIndex.set(player.id, chosenIdx);
      const spot = PEE_TREE_SPOTS[chosenIdx];

      player.action = 'pee';
      player.actionUntil = now + 5200;
      broadcasts.push({
        roomId: room.id,
        event: 'room:action',
        payload: {
          playerId: player.id,
          nickname: player.nickname,
          action,
          until: player.actionUntil,
          meta: {
            spotX: spot.spotX,
            spotZ: spot.spotZ,
            treeX: spot.treeX,
            treeZ: spot.treeZ,
          },
        } satisfies ActionBroadcast,
      });
      broadcasts.push({
        roomId: room.id,
        event: 'room:system',
        payload: this.makeSystemEvent(`🌲 ${player.nickname}: "Bi dakka geliyorum 🌲"`, 'action'),
      });
      return broadcasts;
    }

    if (action === 'dance_toggle' && room.env === 'club') {
      player.dancing = !player.dancing;
      broadcasts.push({
        roomId: room.id,
        event: 'room:action',
        payload: {
          playerId: player.id,
          nickname: player.nickname,
          action,
          meta: { dancing: player.dancing },
        } satisfies ActionBroadcast,
      });
      return broadcasts;
    }

    if (action === 'stand_toggle' && (room.env === 'cafe' || room.env === 'beach')) {
      player.seated = !player.seated;
      if (player.seated) {
        const seat = room.env === 'cafe' ? getCafeSeatPos(player.seatIndex) : getBeachSeatPos(player.seatIndex);
        player.x = seat.x;
        player.z = seat.z;
        player.rotY = seat.rotY;
      } else {
        player.z += 0.9;
      }
      broadcasts.push({
        roomId: room.id,
        event: 'player:moved',
        payload: {
          id: player.id,
          x: player.x,
          z: player.z,
          rotY: player.rotY,
          seated: player.seated,
        },
      });
      broadcasts.push({
        roomId: room.id,
        event: 'room:action',
        payload: {
          playerId: player.id,
          nickname: player.nickname,
          action,
          meta: { seated: player.seated },
        } satisfies ActionBroadcast,
      });
      return broadcasts;
    }

    if (action === 'fish' && room.env === 'beach') {
      player.action = 'fish';
      player.actionUntil = now + 3500;
      const catchMsg = FISH_CATCHES[Math.floor(Math.random() * FISH_CATCHES.length)];
      broadcasts.push({
        roomId: room.id,
        event: 'room:action',
        payload: { playerId: player.id, nickname: player.nickname, action, until: player.actionUntil } satisfies ActionBroadcast,
      });
      broadcasts.push({
        roomId: room.id,
        event: 'room:system',
        payload: this.makeSystemEvent(`🎣 ${player.nickname} olta attı: ${catchMsg}`, 'action'),
      });
      return broadcasts;
    }

    if (action === 'simit' && room.env === 'beach') {
      player.action = 'simit';
      player.actionUntil = now + 2600;
      broadcasts.push({
        roomId: room.id,
        event: 'room:action',
        payload: { playerId: player.id, nickname: player.nickname, action, until: player.actionUntil } satisfies ActionBroadcast,
      });
      broadcasts.push({
        roomId: room.id,
        event: 'room:system',
        payload: this.makeSystemEvent(`🥯 ${player.nickname} martılara simit attı!`, 'action'),
      });
      return broadcasts;
    }

    if (action === 'order_item' && payload?.itemId) {
      const menu = MENUS[room.env];
      const item = menu.find((m) => m.id === payload.itemId);
      if (!item) return [];

      const partner = Array.from(room.players.values()).find((p) => p.id !== socketId);
      const isTreat = Boolean(payload.treatPartner && item.canTreat && partner);
      const receiver = isTreat && partner ? partner : player;
      receiver.heldItem = `${item.emoji} ${item.name}`;
      receiver.heldItemId = item.id;
      receiver.heldHeated = false;

      broadcasts.push({
        roomId: room.id,
        event: 'room:action',
        payload: {
          playerId: player.id,
          nickname: player.nickname,
          action,
          targetId: receiver.id,
          targetNickname: receiver.nickname,
          itemId: item.id,
          itemLabel: receiver.heldItem,
          meta: { treat: isTreat },
        } satisfies ActionBroadcast,
      });

      const sysText = isTreat && partner
        ? `${item.emoji} ${player.nickname}, ${partner.nickname} için ${item.name} ikram etti!`
        : `${item.emoji} ${player.nickname} kendine ${item.name} aldı.`;
      broadcasts.push({
        roomId: room.id,
        event: 'room:system',
        payload: this.makeSystemEvent(sysText, 'action'),
      });
      return broadcasts;
    }

    if (action === 'consume_item' && player.heldItem) {
      const consumed = player.heldItem;
      const wasHeated = Boolean(player.heldHeated);
      player.heldItem = null;
      player.heldItemId = null;
      player.heldHeated = false;
      player.action = 'consume_item';
      player.actionUntil = now + 1800;

      broadcasts.push({
        roomId: room.id,
        event: 'room:action',
        payload: {
          playerId: player.id,
          nickname: player.nickname,
          action,
          itemLabel: consumed,
          until: player.actionUntil,
          meta: { heated: wasHeated },
        } satisfies ActionBroadcast,
      });
      const verb = wasHeated ? 'afiyetle tüketti (sıcacık!)' : 'afiyetle tüketti!';
      broadcasts.push({
        roomId: room.id,
        event: 'room:system',
        payload: this.makeSystemEvent(`😋 ${player.nickname} ${consumed} ${verb}`, 'action'),
      });
      return broadcasts;
    }

    if (action === 'heat_item' && room.env === 'campfire' && player.heldItem) {
      const menuItem = MENUS.campfire.find((m) => m.id === player.heldItemId);
      if (!menuItem?.heatable) {
        broadcasts.push({
          roomId: room.id,
          event: 'error:toast',
          payload: 'Bu ürün ateşte ısıtılmaz, doğrudan tüketebilirsin.',
          targetSocketId: player.id,
        });
        return broadcasts;
      }

      this.decayCampfire(room, now);
      if (room.fireLevel <= 0.2) {
        broadcasts.push({
          roomId: room.id,
          event: 'error:toast',
          payload: '🔥 Ateş sönmüş! Yiyeceği ısıtmak için önce ateşe odun atmalısın.',
          targetSocketId: player.id,
        });
        return broadcasts;
      }

      player.heldHeated = true;
      player.action = 'heat_item';
      player.actionUntil = now + 2600;

      broadcasts.push({
        roomId: room.id,
        event: 'room:action',
        payload: {
          playerId: player.id,
          nickname: player.nickname,
          action,
          itemId: player.heldItemId ?? undefined,
          itemLabel: player.heldItem,
          until: player.actionUntil,
          meta: { heated: true },
        } satisfies ActionBroadcast,
      });
      broadcasts.push({
        roomId: room.id,
        event: 'room:system',
        payload: this.makeSystemEvent(`🔥 ${player.nickname} elindeki ${player.heldItem} ürününü ateşte ısıttı!`, 'action'),
      });
      return broadcasts;
    }

    return [];
  }

  updateCinema(socketId: string, videoId: string, title?: string): RoomEventTarget[] {
    const room = this.getPlayerRoom(socketId);
    if (!room) return [];
    const player = room.players.get(socketId);
    if (!player) return [];
    if (room.env !== 'campfire' && room.env !== 'club' && room.env !== 'cafe') return [];

    const now = Date.now();
    const cinema: CinemaState = {
      videoId,
      title: (title || `YouTube (${videoId})`).slice(0, 80),
      startedBy: player.nickname,
      startedAt: now,
      isPlaying: true,
      positionSec: 0,
      updatedAt: now,
    };
    room.cinema = cinema;

    const label =
      room.env === 'club'
        ? `🎧 ${player.nickname} DJ kabininde yeni parça açtı.`
        : room.env === 'cafe'
          ? `🎵 ${player.nickname} kafede müzik/video açtı.`
          : `🎬 ${player.nickname} perdede bir video açtı. İzlemek için perdeye dokun.`;

    return [
      { roomId: room.id, event: 'cinema:update', payload: cinema },
      { roomId: room.id, event: 'room:system', payload: this.makeSystemEvent(label, 'action') },
    ];
  }

  syncCinemaPlayback(
    socketId: string,
    isPlaying: boolean,
    positionSec: number
  ): { roomId: string; cinema: CinemaState } | null {
    const room = this.getPlayerRoom(socketId);
    if (!room || !room.cinema) return null;
    if (room.env !== 'campfire' && room.env !== 'club' && room.env !== 'cafe') return null;

    const now = Date.now();
    const safePos = Number.isFinite(positionSec) ? Math.max(0, Math.min(86400, positionSec)) : 0;
    const expectedPos = room.cinema.isPlaying
      ? room.cinema.positionSec + Math.max(0, (now - room.cinema.updatedAt) / 1000)
      : room.cinema.positionSec;

    // Ignore redundant echo updates within 1.2s when play state didn't change
    if (room.cinema.isPlaying === isPlaying && Math.abs(safePos - expectedPos) < 1.2) {
      return null;
    }

    room.cinema.isPlaying = Boolean(isPlaying);
    room.cinema.positionSec = safePos;
    room.cinema.updatedAt = now;
    return { roomId: room.id, cinema: { ...room.cinema } };
  }

  clearCinema(socketId: string): RoomEventTarget[] {
    const room = this.getPlayerRoom(socketId);
    if (!room || (room.env !== 'campfire' && room.env !== 'cafe')) return [];
    const player = room.players.get(socketId);
    if (!player || !room.cinema) return [];
    room.cinema = null;
    return [
      { roomId: room.id, event: 'cinema:update', payload: null },
      {
        roomId: room.id,
        event: 'room:system',
        payload: this.makeSystemEvent(`🎬 ${player.nickname} oynatılan videoyu kapattı.`, 'action'),
      },
    ];
  }

  addBoardStroke(socketId: string, stroke: BoardStroke): RoomEventTarget | null {
    const room = this.getPlayerRoom(socketId);
    if (!room || room.env !== 'cafe') return null;

    const safeStroke: BoardStroke = {
      x0: Math.max(0, Math.min(1, Number(stroke.x0) || 0)),
      y0: Math.max(0, Math.min(1, Number(stroke.y0) || 0)),
      x1: Math.max(0, Math.min(1, Number(stroke.x1) || 0)),
      y1: Math.max(0, Math.min(1, Number(stroke.y1) || 0)),
      color: typeof stroke.color === 'string' && /^#[0-9a-fA-F]{6}$/.test(stroke.color) ? stroke.color : '#fef08a',
      width: Math.max(1, Math.min(12, Number(stroke.width) || 3)),
    };

    room.boardStrokes.push(safeStroke);
    if (room.boardStrokes.length > 400) {
      room.boardStrokes.shift();
    }

    return {
      roomId: room.id,
      event: 'board:stroke',
      payload: safeStroke,
    };
  }

  clearBoard(socketId: string): RoomEventTarget | null {
    const room = this.getPlayerRoom(socketId);
    if (!room || room.env !== 'cafe') return null;
    room.boardStrokes = [];
    return {
      roomId: room.id,
      event: 'board:clear',
      payload: {},
    };
  }

  getRecentMessages(roomId: string): ChatMessage[] {
    return [...(this.rooms.get(roomId)?.recentMessages ?? [])];
  }

  getOccupiedCampfireRoomIds(): string[] {
    const ids: string[] = [];
    for (const room of this.rooms.values()) {
      if (room.env === 'campfire' && room.players.size > 0) {
        ids.push(room.id);
      }
    }
    return ids;
  }

  tickCampfires(now = Date.now()): RoomEventTarget[] {
    const events: RoomEventTarget[] = [];
    for (const room of this.rooms.values()) {
      if (room.env !== 'campfire' || room.players.size === 0) continue;
      this.decayCampfire(room, now);
      events.push({
        roomId: room.id,
        event: 'fire:state',
        payload: { fireLevel: room.fireLevel, grillLevel: room.grillLevel } satisfies CampfireStatus,
      });
      if (room.fireLevel <= 0.25 && !room.lowFireWarned) {
        room.lowFireWarned = true;
        events.push({
          roomId: room.id,
          event: 'room:system',
          payload: this.makeSystemEvent('🔥 Ateş sönmeye başladı, odun atmayı unutma!', 'ambient'),
        });
      }
    }
    return events;
  }

  private decayCampfire(room: InternalRoom, now: number): void {
    if (room.env !== 'campfire') return;
    if (room.players.size === 0) {
      room.fireLevel = 0.65;
      room.grillLevel = 0.55;
      room.fireUpdatedAt = now;
      room.lowFireWarned = false;
      return;
    }
    const dtSec = Math.max(0, (now - room.fireUpdatedAt) / 1000);
    // ~1 hour (3600s) to decay from 1.0 down to 0.08 (~0.000255/sec)
    room.fireLevel = Math.max(0.08, room.fireLevel - dtSec * 0.00026);
    room.grillLevel = Math.max(0.12, room.grillLevel - dtSec * 0.00022);
    room.fireUpdatedAt = now;
  }

  makeSystemEvent(text: string, kind: SystemEvent['kind'] = 'info'): SystemEvent {
    return {
      id: crypto.randomUUID(),
      text,
      kind,
      timestamp: Date.now(),
    };
  }

  private createPairRoom(env: 'cafe' | 'beach'): InternalRoom {
    const id = `${env}-pair-${this.pairCounter++}`;
    const now = Date.now();
    const initialCinema: CinemaState | null =
      env === 'cafe'
        ? {
            videoId: DEFAULT_CAFE_TRACK.videoId,
            title: DEFAULT_CAFE_TRACK.title,
            startedBy: 'Kafe Radyo',
            startedAt: now,
            isPlaying: true,
            positionSec: 0,
            updatedAt: now,
          }
        : null;
    const room: InternalRoom = {
      id,
      env,
      label: ENVIRONMENTS[env].title,
      max: 2,
      isPair: true,
      isPrivate: false,
      players: new Map(),
      recentMessages: [],
      cinema: initialCinema,
      boardStrokes: [],
      lastPartnerOf: new Map(),
      fireLevel: 0.65,
      grillLevel: 0.55,
      fireUpdatedAt: Date.now(),
      lowFireWarned: false,
    };
    this.rooms.set(id, room);
    return room;
  }

  private allocateSeatIndex(room: InternalRoom): number {
    const used = new Set<number>();
    for (const p of room.players.values()) {
      used.add(p.seatIndex);
    }
    for (let i = 0; i < room.max; i++) {
      if (!used.has(i)) return i;
    }
    return 0;
  }

  private leaveCurrentRoomInternal(socketId: string, broadcasts: RoomEventTarget[]): string | undefined {
    const oldRoomId = this.socketToRoom.get(socketId);
    if (!oldRoomId) return undefined;
    this.socketToRoom.delete(socketId);

    const oldRoom = this.rooms.get(oldRoomId);
    if (!oldRoom) return oldRoomId;

    const departing = oldRoom.players.get(socketId);
    oldRoom.players.delete(socketId);

    if (departing) {
      broadcasts.push({
        roomId: oldRoom.id,
        event: 'player:left',
        payload: { id: socketId, nickname: departing.nickname },
      });
      broadcasts.push({
        roomId: oldRoom.id,
        event: 'room:system',
        payload: this.makeSystemEvent(`${departing.nickname} odadan ayrıldı.`, 'info'),
      });
    }

    if (oldRoom.players.size === 0) {
      // Ephemeral chat guarantee: purge recentMessages as soon as room becomes empty
      oldRoom.recentMessages = [];
      oldRoom.boardStrokes = [];
      if (oldRoom.env === 'campfire') {
        oldRoom.cinema = null;
        oldRoom.fireLevel = 0.65;
        oldRoom.grillLevel = 0.55;
        oldRoom.fireUpdatedAt = Date.now();
        oldRoom.lowFireWarned = false;
      }
      if (oldRoom.isPair || oldRoom.isPrivate) {
        this.rooms.delete(oldRoom.id);
      }
    }

    return oldRoomId;
  }

  private buildSnapshot(room: InternalRoom, selfId: string): RoomSnapshot {
    if (room.env === 'campfire') {
      this.decayCampfire(room, Date.now());
    }
    return {
      roomId: room.id,
      env: room.env,
      label: room.label,
      isPair: room.isPair,
      isPrivate: room.isPrivate,
      selfId,
      players: Array.from(room.players.values()),
      messages: [...room.recentMessages],
      cinema: room.cinema,
      boardStrokes: [...room.boardStrokes],
      campfireStatus:
        room.env === 'campfire'
          ? { fireLevel: room.fireLevel, grillLevel: room.grillLevel }
          : undefined,
    };
  }
}
