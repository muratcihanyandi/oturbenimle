export { ENVIRONMENTS, MENUS, MENU_TITLES } from '../../../shared/catalog.js';

export interface GroupRoomDef {
  id: string;
  env: 'campfire' | 'club';
  label: string;
  max: number;
}

export const GROUP_ROOMS: GroupRoomDef[] = [
  { id: 'campfire-1', env: 'campfire', label: 'Oda 1', max: 8 },
  { id: 'campfire-2', env: 'campfire', label: 'Oda 2', max: 8 },
  { id: 'campfire-3', env: 'campfire', label: 'Oda 3', max: 8 },
  { id: 'campfire-4', env: 'campfire', label: 'Oda 4', max: 8 },
  { id: 'campfire-5', env: 'campfire', label: 'Oda 5', max: 8 },
  { id: 'club-1', env: 'club', label: 'Oda 1', max: 8 },
  { id: 'club-2', env: 'club', label: 'Oda 2', max: 8 },
  { id: 'club-3', env: 'club', label: 'Oda 3', max: 8 },
];

// MENUS and MENU_TITLES re-exported from shared/catalog.js

export interface ClubTrack {
  videoId: string;
  title: string;
}

export const DEFAULT_CLUB_PLAYLIST: ClubTrack[] = [
  { videoId: '4xDzrJKXOOY', title: 'Synthwave Radio — Neon Night Beats' },
  { videoId: 'jfKfPfyJRdk', title: 'Lofi Girl — Beats to Relax/Chill' },
  { videoId: 'a58xaPrYhcQ', title: 'Kulüp Mix — YAMA' },
];

export const DEFAULT_CAFE_TRACK: ClubTrack = {
  videoId: 'jfKfPfyJRdk',
  title: 'Kafe Lo-Fi & Yağmur Eşliği',
};

export const CAMPFIRE_SEAT_RADIUS = 3.3;

export function getCampfireSeatPos(seatIndex: number, total = 8): { x: number; z: number; rotY: number } {
  const angle = (seatIndex / total) * Math.PI * 2 - Math.PI / 2;
  const x = Math.cos(angle) * CAMPFIRE_SEAT_RADIUS;
  const z = Math.sin(angle) * CAMPFIRE_SEAT_RADIUS;
  const rotY = Math.atan2(-x, -z);
  return { x, z, rotY };
}

export function getCafeSeatPos(seatIndex: number): { x: number; z: number; rotY: number } {
  if (seatIndex === 0) {
    return { x: -1.15, z: 0, rotY: Math.PI / 2 };
  }
  return { x: 1.15, z: 0, rotY: -Math.PI / 2 };
}

export function getBeachSeatPos(seatIndex: number): { x: number; z: number; rotY: number } {
  if (seatIndex === 0) {
    return { x: -0.58, z: 0.45, rotY: Math.PI };
  }
  return { x: 0.58, z: 0.45, rotY: Math.PI };
}

export function getClubSpawnPos(seatIndex: number): { x: number; z: number; rotY: number } {
  const angle = (seatIndex / 8) * Math.PI * 2;
  const radius = 2.2;
  const x = Math.cos(angle) * radius;
  const z = Math.sin(angle) * radius;
  return { x, z, rotY: Math.atan2(-x, -z) };
}

export const FISH_CATCHES = [
  '🐟 Küçük bir istavrit yakaladı!',
  '🐠 Parlak bir çipura tuttu!',
  '🐡 Minik bir tekir oltaya takıldı!',
  '🥾 Eski bir deniz botu çekti!',
  '🐟 Boğaz lüferi yakaladı!',
];
