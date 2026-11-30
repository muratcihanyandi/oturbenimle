import crypto from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express from 'express';
import helmet from 'helmet';
import { Server } from 'socket.io';
import type { BoardStroke, EnvironmentId, PlayerActionType, ReportPayload } from '../../shared/types.js';
import { ModerationService } from './moderation/ModerationService.js';
import { RoomManager } from './rooms/RoomManager.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PORT = Number(process.env.PORT) || 3000;
const DATA_DIR = process.env.DATA_DIR || path.resolve(process.cwd(), 'data');

export interface AppServerHandle {
  app: express.Express;
  httpServer: http.Server;
  io: Server;
  roomManager: RoomManager;
  moderation: ModerationService;
  close: () => Promise<void>;
}

function resolveClientDistDir(): string {
  const candidates = [
    path.resolve(__dirname, '../../../client'),
    path.resolve(process.cwd(), 'dist/client'),
  ];
  for (const dir of candidates) {
    if (fs.existsSync(path.join(dir, 'index.html'))) {
      return dir;
    }
  }
  return candidates[1];
}

export function createAppServer(customDataDir?: string): AppServerHandle {
  const app = express();
  app.set('trust proxy', 1);

  app.use(
    helmet({
      referrerPolicy: { policy: 'strict-origin-when-cross-origin' },
      crossOriginOpenerPolicy: false,
      crossOriginEmbedderPolicy: false,
      crossOriginResourcePolicy: false,
      originAgentCluster: false,
      hsts: false,
      contentSecurityPolicy: {
        directives: {
          defaultSrc: ["'self'"],
          scriptSrc: ["'self'", "'unsafe-inline'", 'https://www.youtube.com', 'https://s.ytimg.com'],
          styleSrc: ["'self'", "'unsafe-inline'", 'https://fonts.googleapis.com'],
          fontSrc: ["'self'", 'https://cdn.jsdelivr.net', 'https://fonts.gstatic.com', 'data:'],
          imgSrc: ["'self'", 'data:', 'blob:', 'https://i.ytimg.com'],
          frameSrc: ["'self'", 'https://www.youtube.com', 'https://www.youtube-nocookie.com'],
          connectSrc: ["'self'", 'ws:', 'wss:'],
          upgradeInsecureRequests: null,
        },
      },
    })
  );
  app.use(express.json({ limit: '16kb' }));

  const roomManager = new RoomManager();
  const moderation = new ModerationService(customDataDir ?? DATA_DIR);

  app.get('/health', (_req, res) => {
    const stats = roomManager.getLobbyStats();
    res.json({
      ok: true,
      uptime: Math.floor(process.uptime()),
      online: stats.onlineCount,
    });
  });

  app.get('/api/lobby-state', (_req, res) => {
    res.json(roomManager.getLobbyStats());
  });

  const clientDistDir = resolveClientDistDir();
  if (fs.existsSync(clientDistDir)) {
    app.use(express.static(clientDistDir));
    app.get('*', (req, res, next) => {
      if (req.path.startsWith('/socket.io') || req.path.startsWith('/api') || req.path === '/health') {
        next();
        return;
      }
      res.sendFile(path.join(clientDistDir, 'index.html'));
    });
  }

  const httpServer = http.createServer(app);
  const io = new Server(httpServer, {
    cors: { origin: true, credentials: false },
    pingTimeout: 20_000,
    pingInterval: 10_000,
  });

  let statsTimer: NodeJS.Timeout | null = null;
  const scheduleLobbyBroadcast = () => {
    if (statsTimer) return;
    statsTimer = setTimeout(() => {
      statsTimer = null;
      io.emit('lobby:stats', roomManager.getLobbyStats());
    }, 120);
  };

  const emitBroadcasts = (
    broadcasts: Array<{ roomId: string; event: string; payload: unknown; targetSocketId?: string }>,
    excludeSocketId?: string
  ) => {
    for (const item of broadcasts) {
      if (item.targetSocketId) {
        io.to(item.targetSocketId).emit(item.event, item.payload);
      } else if (excludeSocketId && item.event === 'player:joined') {
        io.to(item.roomId).except(excludeSocketId).emit(item.event, item.payload);
      } else {
        io.to(item.roomId).emit(item.event, item.payload);
      }
    }
  };

  io.on('connection', (socket) => {
    socket.emit('lobby:stats', roomManager.getLobbyStats());

    socket.on(
      'lobby:join',
      (payload: { nickname?: unknown; gender?: unknown; env?: EnvironmentId; roomId?: string }) => {
        const profile = {
          nickname: moderation.sanitizeNickname(payload?.nickname),
          gender: moderation.sanitizeGender(payload?.gender),
        };
        const env = payload?.env;
        if (!env || !['campfire', 'cafe', 'beach', 'club'].includes(env)) {
          socket.emit('error:toast', 'Geçersiz ortam seçimi.');
          return;
        }

        const result =
          env === 'cafe' || env === 'beach'
            ? roomManager.joinMatchmaking(socket.id, profile, env)
            : roomManager.joinGroupRoom(socket.id, profile, payload?.roomId || `${env}-1`);

        if (!result.ok || !result.snapshot) {
          socket.emit('error:toast', result.error || 'Odaya girilemedi.');
          return;
        }

        if (result.leftRoomId) {
          socket.leave(result.leftRoomId);
        }
        socket.join(result.snapshot.roomId);
        socket.emit('room:joined', result.snapshot);
        emitBroadcasts(result.broadcasts, socket.id);
        scheduleLobbyBroadcast();
      }
    );

    socket.on('room:next_match', () => {
      if (!moderation.checkRateLimit(socket.id, 'action', 6, 5000)) {
        socket.emit('error:toast', 'Çok hızlı eşleşme değiştiriyorsun, biraz bekle.');
        return;
      }
      const result = roomManager.nextMatch(socket.id);
      if (!result.ok || !result.snapshot) {
        socket.emit('error:toast', result.error || 'Yeni eşleşme bulunamadı.');
        return;
      }
      if (result.leftRoomId) socket.leave(result.leftRoomId);
      socket.join(result.snapshot.roomId);
      socket.emit('room:joined', result.snapshot);
      emitBroadcasts(result.broadcasts, socket.id);
      scheduleLobbyBroadcast();
    });

    socket.on('room:teleport', (payload: { env?: EnvironmentId }) => {
      if (!moderation.checkRateLimit(socket.id, 'action', 6, 5000)) return;
      const targetEnv = payload?.env;
      if (!targetEnv || !['campfire', 'cafe', 'beach', 'club'].includes(targetEnv)) return;

      const currentRoom = roomManager.getPlayerRoom(socket.id);
      const oldPartner =
        currentRoom?.isPair && currentRoom.players.size === 2
          ? Array.from(currentRoom.players.values()).find((p) => p.id !== socket.id)
          : undefined;

      const result = roomManager.teleport(socket.id, targetEnv);
      if (!result.ok || !result.snapshot) {
        socket.emit('error:toast', result.error || 'Işınlanma başarısız.');
        return;
      }

      if (result.leftRoomId) {
        socket.leave(result.leftRoomId);
        if (result.partnerMovedSnapshot && oldPartner) {
          const partnerSock = io.sockets.sockets.get(oldPartner.id);
          partnerSock?.leave(result.leftRoomId);
        }
      }

      socket.join(result.snapshot.roomId);
      socket.emit('room:joined', result.snapshot);

      if (result.partnerMovedSnapshot) {
        const partnerSock = io.sockets.sockets.get(result.partnerMovedSnapshot.socketId);
        if (partnerSock) {
          partnerSock.join(result.snapshot.roomId);
          partnerSock.emit('room:joined', result.partnerMovedSnapshot.snapshot);
        }
      }

      emitBroadcasts(result.broadcasts, result.partnerMovedSnapshot ? undefined : socket.id);
      scheduleLobbyBroadcast();
    });

    socket.on('room:leave', () => {
      const { leftRoomId, broadcasts } = roomManager.leaveRoom(socket.id);
      if (leftRoomId) socket.leave(leftRoomId);
      emitBroadcasts(broadcasts);
      scheduleLobbyBroadcast();
    });

    socket.on('chat:send', (payload: { text?: unknown }) => {
      if (!moderation.checkRateLimit(socket.id, 'chat', 6, 5000)) {
        socket.emit('error:toast', 'Çok hızlı mesaj gönderiyorsun, lütfen yavaşla.');
        return;
      }
      const cleanText = moderation.sanitizeChat(payload?.text);
      if (!cleanText) return;
      const { broadcast } = roomManager.addChatMessage(socket.id, cleanText);
      if (broadcast) {
        io.to(broadcast.roomId).emit(broadcast.event, broadcast.payload);
      }
    });

    socket.on('player:move', (payload: { x?: number; z?: number; rotY?: number }) => {
      const broadcast = roomManager.handleMove(
        socket.id,
        Number(payload?.x),
        Number(payload?.z),
        Number(payload?.rotY)
      );
      if (broadcast) {
        socket.to(broadcast.roomId).emit(broadcast.event, broadcast.payload);
      }
    });

    socket.on(
      'room:action',
      (payload: { action?: PlayerActionType; itemId?: string; treatPartner?: boolean }) => {
        if (!moderation.checkRateLimit(socket.id, 'action', 8, 5000)) return;
        if (!payload?.action) return;
        const broadcasts = roomManager.handleAction(socket.id, payload.action, {
          itemId: payload.itemId,
          treatPartner: payload.treatPartner,
        });
        emitBroadcasts(broadcasts);
      }
    );

    socket.on('cinema:set', (payload: { url?: string; title?: string }) => {
      if (!moderation.checkRateLimit(socket.id, 'action', 4, 5000)) return;
      const videoId = moderation.extractYouTubeId(payload?.url);
      if (!videoId) {
        socket.emit('error:toast', 'Geçerli bir YouTube linki veya video kimliği gir.');
        return;
      }
      const broadcasts = roomManager.updateCinema(socket.id, videoId, payload?.title);
      emitBroadcasts(broadcasts);
    });

    socket.on('cinema:clear', () => {
      if (!moderation.checkRateLimit(socket.id, 'action', 4, 5000)) return;
      const broadcasts = roomManager.clearCinema(socket.id);
      emitBroadcasts(broadcasts);
    });

    socket.on('cinema:sync', (payload: { isPlaying?: boolean; positionSec?: number }) => {
      if (!moderation.checkRateLimit(socket.id, 'action', 15, 5000)) return;
      const res = roomManager.syncCinemaPlayback(
        socket.id,
        Boolean(payload?.isPlaying),
        Number(payload?.positionSec)
      );
      if (res) {
        socket.to(res.roomId).emit('cinema:sync', res.cinema);
      }
    });

    socket.on('board:stroke', (stroke: BoardStroke) => {
      const broadcast = roomManager.addBoardStroke(socket.id, stroke);
      if (broadcast) {
        socket.to(broadcast.roomId).emit(broadcast.event, broadcast.payload);
      }
    });

    socket.on('board:clear', () => {
      if (!moderation.checkRateLimit(socket.id, 'action', 4, 5000)) return;
      const broadcast = roomManager.clearBoard(socket.id);
      if (broadcast) {
        io.to(broadcast.roomId).emit(broadcast.event, broadcast.payload);
      }
    });

    socket.on('invite:send', (payload: { targetId?: string }) => {
      if (!moderation.checkRateLimit(socket.id, 'action', 4, 10000)) return;
      if (!payload?.targetId) return;
      const res = roomManager.createInvite(socket.id, payload.targetId);
      if (!res.ok) {
        socket.emit('error:toast', res.error || 'Davet gönderilemedi.');
        return;
      }
      io.to(payload.targetId).emit('invite:received', {
        fromId: socket.id,
        fromNickname: res.fromNickname,
      });
      socket.emit('error:toast', 'Baş başa kamp ateşi daveti gönderildi.');
    });

    socket.on('invite:accept', (payload: { fromId?: string }) => {
      if (!payload?.fromId) return;
      const currentRoom = roomManager.getPlayerRoom(socket.id);
      const oldRoomId = currentRoom?.id;
      const result = roomManager.acceptInvite(socket.id, payload.fromId);
      if (!result.ok || !result.snapshot) {
        socket.emit('error:toast', result.error || 'Davet kabul edilemedi.');
        return;
      }

      if (oldRoomId) {
        socket.leave(oldRoomId);
        io.sockets.sockets.get(payload.fromId)?.leave(oldRoomId);
      }
      socket.join(result.snapshot.roomId);
      socket.emit('room:joined', result.snapshot);

      if (result.partnerMovedSnapshot) {
        const fromSock = io.sockets.sockets.get(result.partnerMovedSnapshot.socketId);
        if (fromSock) {
          fromSock.join(result.snapshot.roomId);
          fromSock.emit('room:joined', result.partnerMovedSnapshot.snapshot);
        }
      }

      emitBroadcasts(result.broadcasts);
      scheduleLobbyBroadcast();
    });

    socket.on('report:submit', (payload: ReportPayload) => {
      if (!moderation.checkRateLimit(socket.id, 'report', 3, 60_000)) {
        socket.emit('error:toast', 'Çok sık bildirim gönderdin. Lütfen biraz bekle.');
        return;
      }
      const room = roomManager.getPlayerRoom(socket.id);
      if (!room) return;
      const reporter = room.players.get(socket.id);
      const target = room.players.get(payload?.targetId);
      if (!reporter || !target) return;

      moderation.saveReport({
        id: crypto.randomUUID(),
        createdAt: new Date().toISOString(),
        roomId: room.id,
        env: room.env,
        reporterId: reporter.id,
        reporterNickname: reporter.nickname,
        targetId: target.id,
        targetNickname: target.nickname,
        reason: moderation.sanitizeReason(payload?.reason),
        recentMessages: roomManager.getRecentMessages(room.id),
      });

      socket.emit('error:toast', 'Bildirimin moderasyon ekibine iletildi. Teşekkürler.');
    });

    socket.on('disconnect', () => {
      moderation.clearSocketLimits(socket.id);
      const { broadcasts } = roomManager.disconnect(socket.id);
      emitBroadcasts(broadcasts);
      scheduleLobbyBroadcast();
    });
  });

  // Periodic campfire decay tick & ambient events
  const fireTickTimer = setInterval(() => {
    const events = roomManager.tickCampfires();
    emitBroadcasts(events);
  }, 4_000);

  const ambientTimer = setInterval(() => {
    const ids = roomManager.getOccupiedCampfireRoomIds();
    for (const roomId of ids) {
      if (Math.random() < 0.35) {
        io.to(roomId).emit(
          'room:system',
          roomManager.makeSystemEvent('🐈 Bir kedi kampa uğradı!', 'ambient')
        );
      }
    }
  }, 45_000);

  const close = async () => {
    clearInterval(fireTickTimer);
    clearInterval(ambientTimer);
    if (statsTimer) clearTimeout(statsTimer);
    await new Promise<void>((resolve) => {
      io.close(() => resolve());
    });
    if (httpServer.listening) {
      await new Promise<void>((resolve) => {
        httpServer.close(() => resolve());
      });
    }
  };

  return { app, httpServer, io, roomManager, moderation, close };
}

const isEntryPoint = process.argv[1] && path.resolve(process.argv[1]) === path.resolve(fileURLToPath(import.meta.url));
if (isEntryPoint) {
  const handle = createAppServer();
  handle.httpServer.listen(PORT, '0.0.0.0', () => {
    console.log(`[oturbenimle] Server listening on http://0.0.0.0:${PORT}`);
  });

  const shutdown = async (signal: string) => {
    console.log(`[oturbenimle] Received ${signal}, shutting down...`);
    await handle.close();
    process.exit(0);
  };
  process.on('SIGINT', () => void shutdown('SIGINT'));
  process.on('SIGTERM', () => void shutdown('SIGTERM'));
}
