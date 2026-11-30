import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { io as clientIo } from 'socket.io-client';
import { afterEach, describe, expect, it } from 'vitest';
import type { RoomSnapshot } from '../../shared/types.js';
import { createAppServer } from '../src/index.js';
import { ModerationService } from '../src/moderation/ModerationService.js';
import { RoomManager } from '../src/rooms/RoomManager.js';

function makeTempDir(): string {
  return fs.mkdtempSync(path.join(os.tmpdir(), 'oturbenimle-test-'));
}

describe('ModerationService', () => {
  it('masks Turkish profanity and enforces length limits', () => {
    const dir = makeTempDir();
    try {
      const mod = new ModerationService(dir);
      expect(mod.sanitizeNickname('   ')).toBe('Misafir');
      expect(mod.sanitizeNickname('A'.repeat(50)).length).toBe(34);
      expect(mod.sanitizeChat('Merhaba amk dünya')).toBe('Merhaba *** dünya');
    } finally {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });

  it('extracts valid YouTube IDs and rejects invalid/XSS inputs', () => {
    const dir = makeTempDir();
    try {
      const mod = new ModerationService(dir);
      expect(mod.extractYouTubeId('https://www.youtube.com/watch?v=5qap5aO4i9A')).toBe('5qap5aO4i9A');
      expect(mod.extractYouTubeId('https://youtu.be/jfKfPfyJRdk?t=12')).toBe('jfKfPfyJRdk');
      expect(mod.extractYouTubeId('4xDzrJKXOOY')).toBe('4xDzrJKXOOY');
      expect(mod.extractYouTubeId('javascript:alert(1)')).toBeNull();
      expect(mod.extractYouTubeId('https://evil.com/watch?v=5qap5aO4i9A')).toBeNull();
    } finally {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });

  it('enforces per-socket sliding window rate limits', () => {
    const dir = makeTempDir();
    try {
      const mod = new ModerationService(dir);
      expect(mod.checkRateLimit('s1', 'chat', 2, 5000, 1000)).toBe(true);
      expect(mod.checkRateLimit('s1', 'chat', 2, 5000, 1200)).toBe(true);
      expect(mod.checkRateLimit('s1', 'chat', 2, 5000, 1400)).toBe(false);
      expect(mod.checkRateLimit('s1', 'chat', 2, 5000, 7000)).toBe(true);
    } finally {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });
});

describe('RoomManager', () => {
  it('enforces 8-seat capacity on group rooms', () => {
    const rm = new RoomManager();
    for (let i = 1; i <= 8; i++) {
      const res = rm.joinGroupRoom(`sock-${i}`, { nickname: `User${i}`, gender: 'male' }, 'campfire-1');
      expect(res.ok).toBe(true);
    }
    const ninth = rm.joinGroupRoom('sock-9', { nickname: 'User9', gender: 'female' }, 'campfire-1');
    expect(ninth.ok).toBe(false);
    expect(ninth.error).toContain('8/8');
  });

  it('enforces 1-female + 1-male pairing with waiting queue in cafe and supports teleporting together', () => {
    const rm = new RoomManager();
    const f1 = rm.joinMatchmaking('f1', { nickname: 'Deniz', gender: 'female' }, 'cafe');
    const f2 = rm.joinMatchmaking('f2', { nickname: 'Ece', gender: 'female' }, 'cafe');

    expect(f1.ok).toBe(true);
    expect(f1.waiting?.env).toBe('cafe');
    expect(f1.snapshot).toBeUndefined();
    expect(f2.ok).toBe(true);
    expect(f2.waiting?.env).toBe('cafe');
    expect(rm.getLobbyStats().onlineCount).toBe(2);

    // Cancel one waiting female
    expect(rm.cancelMatchmaking('f2')).toBe(true);
    expect(rm.getLobbyStats().onlineCount).toBe(1);

    // Male joins cafe -> pairs with remaining female f1 and assigns default cafe music
    const m1 = rm.joinMatchmaking('m1', { nickname: 'Kaan', gender: 'male' }, 'cafe');
    expect(m1.ok).toBe(true);
    expect(m1.snapshot?.env).toBe('cafe');
    expect(m1.snapshot?.players).toHaveLength(2);
    expect(m1.snapshot?.cinema?.videoId).toBeTruthy();
    expect(m1.partnerMovedSnapshot?.socketId).toBe('f1');
    expect(m1.partnerMovedSnapshot?.snapshot.roomId).toBe(m1.snapshot?.roomId);

    // Custom YouTube works in cafe too
    const cafeEvents = rm.updateCinema('m1', '4xDzrJKXOOY', 'Kafe Parçam');
    const cafeCinemaPayload = cafeEvents.find((e) => e.event === 'cinema:update')?.payload as { videoId: string } | undefined;
    expect(cafeCinemaPayload?.videoId).toBe('4xDzrJKXOOY');
    const cafeSync = rm.syncCinemaPlayback('f1', false, 18.5);
    expect(cafeSync?.cinema.isPlaying).toBe(false);
    expect(cafeSync.cinema?.positionSec).toBeCloseTo(18.5, 1);

    const tp = rm.teleport('m1', 'beach');
    expect(tp.ok).toBe(true);
    expect(tp.snapshot?.env).toBe('beach');
    expect(tp.snapshot?.players).toHaveLength(2);
    expect(tp.partnerMovedSnapshot?.socketId).toBe('f1');
    expect(tp.partnerMovedSnapshot?.snapshot.env).toBe('beach');
  });

  it('purges ephemeral chat history once a room becomes empty', () => {
    const rm = new RoomManager();
    rm.joinGroupRoom('s1', { nickname: 'Ali', gender: 'male' }, 'campfire-2');
    rm.addChatMessage('s1', 'Gizli selam');
    expect(rm.getRecentMessages('campfire-2')).toHaveLength(1);

    rm.leaveRoom('s1');
    expect(rm.getRecentMessages('campfire-2')).toHaveLength(0);
  });

  it('decays campfire over ~1h, enforces stoking before heating, blocks heating tea, and picks distinct pee trees', () => {
    const rm = new RoomManager();
    const joined = rm.joinGroupRoom('s1', { nickname: 'Veli', gender: 'male' }, 'campfire-3');
    expect(joined.snapshot?.campfireStatus?.fireLevel).toBeCloseTo(0.65, 1);

    // After 60 seconds, fire should still be warm (not burned out quickly)
    const tick60s = rm.tickCampfires(Date.now() + 60_000);
    const after60s = (tick60s.find((e) => e.event === 'fire:state')?.payload as { fireLevel: number }).fireLevel;
    expect(after60s).toBeGreaterThan(0.6);

    // Simulate ~55 minutes passing without wood -> fire decays to ember state
    const tick1h = rm.tickCampfires(Date.now() + 3300_000);
    const decayed = (tick1h.find((e) => e.event === 'fire:state')?.payload as { fireLevel: number }).fireLevel;
    expect(decayed).toBeLessThanOrEqual(0.2);

    // Heating marshmallow while fire is out must fail until wood is thrown
    rm.handleAction('s1', 'order_item', { itemId: 'marshmallow' });
    const blockedHeat = rm.handleAction('s1', 'heat_item');
    expect(blockedHeat.some((e) => e.event === 'error:toast')).toBe(true);
    expect(rm.getPlayer('s1')?.heldHeated).toBe(false);

    // Throw wood twice: level rises progressively, then heating succeeds
    const w1 = rm.handleAction('s1', 'throw_wood').find((e) => e.event === 'fire:state')?.payload as { fireLevel: number };
    const w2 = rm.handleAction('s1', 'throw_wood').find((e) => e.event === 'fire:state')?.payload as { fireLevel: number };
    expect(w1.fireLevel).toBeGreaterThan(decayed);
    expect(w2.fireLevel).toBeGreaterThan(w1.fireLevel);

    const heatOk = rm.handleAction('s1', 'heat_item');
    expect(heatOk.some((e) => e.event === 'room:action')).toBe(true);
    expect(rm.getPlayer('s1')?.heldHeated).toBe(true);

    const consume = rm.handleAction('s1', 'consume_item');
    expect(consume.some((e) => e.event === 'room:action')).toBe(true);
    expect(rm.getPlayer('s1')?.heldItem).toBeNull();

    // Tea should NOT be heatable
    rm.handleAction('s1', 'order_item', { itemId: 'cay' });
    const teaHeat = rm.handleAction('s1', 'heat_item');
    expect(teaHeat.some((e) => e.event === 'error:toast')).toBe(true);
    expect(rm.getPlayer('s1')?.heldHeated).toBe(false);

    // Fan grill: grillLevel rises
    const g1 = rm.handleAction('s1', 'fan_grill').find((e) => e.event === 'fire:state')?.payload as { grillLevel: number };
    expect(g1.grillLevel).toBeGreaterThan(0.15);

    // Pee chooses different tree spots on consecutive calls
    const pee1 = rm.handleAction('s1', 'pee').find((e) => e.event === 'room:action')?.payload as {
      meta: { treeX: number; treeZ: number };
    };
    const pee2 = rm.handleAction('s1', 'pee').find((e) => e.event === 'room:action')?.payload as {
      meta: { treeX: number; treeZ: number };
    };
    expect(pee1.meta.treeX === pee2.meta.treeX && pee1.meta.treeZ === pee2.meta.treeZ).toBe(false);
  });
});

describe('Socket.IO & HTTP Integration', () => {
  const cleanups: Array<() => Promise<void>> = [];

  afterEach(async () => {
    while (cleanups.length > 0) {
      const fn = cleanups.pop()!;
      await fn();
    }
  });

  it('handles join, chat broadcast, actions, health endpoint and report persistence', async () => {
    const dir = makeTempDir();
    const handle = createAppServer(dir);
    await new Promise<void>((resolve) => handle.httpServer.listen(0, '127.0.0.1', resolve));
    const addr = handle.httpServer.address();
    const port = typeof addr === 'object' && addr ? addr.port : 0;
    const baseUrl = `http://127.0.0.1:${port}`;

    cleanups.push(async () => {
      await handle.close();
      fs.rmSync(dir, { recursive: true, force: true });
    });

    const healthRes = await fetch(`${baseUrl}/health`);
    expect(healthRes.status).toBe(200);
    const healthJson = (await healthRes.json()) as { ok: boolean; online: number };
    expect(healthJson.ok).toBe(true);

    const c1 = clientIo(baseUrl, { transports: ['websocket'] });
    const c2 = clientIo(baseUrl, { transports: ['websocket'] });
    cleanups.push(async () => {
      c1.disconnect();
      c2.disconnect();
    });

    const joined1 = new Promise<RoomSnapshot>((resolve) => c1.once('room:joined', resolve));
    c1.emit('lobby:join', { nickname: 'Ayse', gender: 'female', env: 'campfire', roomId: 'campfire-1' });
    const snap1 = await joined1;
    expect(snap1.env).toBe('campfire');

    const joined2 = new Promise<RoomSnapshot>((resolve) => c2.once('room:joined', resolve));
    c2.emit('lobby:join', { nickname: 'Emre', gender: 'male', env: 'campfire', roomId: 'campfire-1' });
    const snap2 = await joined2;
    expect(snap2.players).toHaveLength(2);

    const receivedChat = new Promise<{ text: string; nickname: string }>((resolve) => c2.once('chat:message', resolve));
    c1.emit('chat:send', { text: 'Selam gençler!' });
    const chatMsg = await receivedChat;
    expect(chatMsg.nickname).toBe('Ayse');
    expect(chatMsg.text).toBe('Selam gençler!');

    const receivedAction = new Promise<{ action: string }>((resolve) => c2.once('room:action', resolve));
    c1.emit('room:action', { action: 'throw_wood' });
    const act = await receivedAction;
    expect(act.action).toBe('throw_wood');

    const cinemaSet = new Promise<{ videoId: string; startedBy: string; isPlaying: boolean } | null>((resolve) =>
      c2.once('cinema:update', resolve)
    );
    c1.emit('cinema:set', { url: 'https://www.youtube.com/watch?v=a58xaPrYhcQ' });
    const cinemaState = await cinemaSet;
    expect(cinemaState?.videoId).toBe('a58xaPrYhcQ');
    expect(cinemaState?.startedBy).toBe('Ayse');
    expect(cinemaState?.isPlaying).toBe(true);

    const cinemaPaused = new Promise<{ isPlaying: boolean; positionSec: number }>((resolve) =>
      c2.once('cinema:sync', resolve)
    );
    c1.emit('cinema:sync', { isPlaying: false, positionSec: 42.5 });
    const syncState = await cinemaPaused;
    expect(syncState.isPlaying).toBe(false);
    expect(syncState.positionSec).toBeCloseTo(42.5, 1);

    const cinemaCleared = new Promise<unknown>((resolve) => c2.once('cinema:update', resolve));
    c1.emit('cinema:clear');
    expect(await cinemaCleared).toBeNull();

    c1.emit('report:submit', { targetId: snap2.selfId, reason: 'Test bildirimi' });
    await new Promise((r) => setTimeout(r, 150));

    const reportPath = path.join(dir, 'reports.ndjson');
    expect(fs.existsSync(reportPath)).toBe(true);
    const reportContent = fs.readFileSync(reportPath, 'utf8');
    expect(reportContent).toContain('Test bildirimi');
    expect(reportContent).toContain('Emre');
  });

  it('queues same-gender cafe players with match:waiting and pairs when opposite gender joins', async () => {
    const dir = makeTempDir();
    const handle = createAppServer(dir);
    await new Promise<void>((resolve) => handle.httpServer.listen(0, '127.0.0.1', resolve));
    const addr = handle.httpServer.address();
    const port = typeof addr === 'object' && addr ? addr.port : 0;
    const baseUrl = `http://127.0.0.1:${port}`;

    cleanups.push(async () => {
      await handle.close();
      fs.rmSync(dir, { recursive: true, force: true });
    });

    const f1 = clientIo(baseUrl, { transports: ['websocket'] });
    const f2 = clientIo(baseUrl, { transports: ['websocket'] });
    const m1 = clientIo(baseUrl, { transports: ['websocket'] });
    cleanups.push(async () => {
      f1.disconnect();
      f2.disconnect();
      m1.disconnect();
    });

    const f1Waiting = new Promise<{ env: string; onlineCount: number }>((resolve) => f1.once('match:waiting', resolve));
    f1.emit('lobby:join', { nickname: 'Selin', gender: 'female', env: 'cafe' });
    const w1 = await f1Waiting;
    expect(w1.env).toBe('cafe');

    const f2Waiting = new Promise<{ env: string }>((resolve) => f2.once('match:waiting', resolve));
    f2.emit('lobby:join', { nickname: 'Buse', gender: 'female', env: 'cafe' });
    const w2 = await f2Waiting;
    expect(w2.env).toBe('cafe');

    f2.emit('match:cancel');
    await new Promise((r) => setTimeout(r, 80));

    const f1Joined = new Promise<RoomSnapshot>((resolve) => f1.once('room:joined', resolve));
    const m1Joined = new Promise<RoomSnapshot>((resolve) => m1.once('room:joined', resolve));
    m1.emit('lobby:join', { nickname: 'Mert', gender: 'male', env: 'cafe' });

    const [snapF1, snapM1] = await Promise.all([f1Joined, m1Joined]);
    expect(snapF1.env).toBe('cafe');
    expect(snapM1.roomId).toBe(snapF1.roomId);
    expect(snapM1.players).toHaveLength(2);
    expect(snapM1.cinema?.videoId).toBeTruthy();
  });
});
