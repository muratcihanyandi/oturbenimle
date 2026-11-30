export type EnvironmentId = 'campfire' | 'cafe' | 'beach' | 'club';
export type Gender = 'female' | 'male';

export type PlayerActionType =
  | 'throw_wood'
  | 'fan_grill'
  | 'jump_fire'
  | 'pee'
  | 'dance_toggle'
  | 'stand_toggle'
  | 'fish'
  | 'simit'
  | 'order_item'
  | 'consume_item'
  | 'heat_item';

export interface PlayerState {
  id: string;
  nickname: string;
  gender: Gender;
  seatIndex: number;
  x: number;
  z: number;
  rotY: number;
  seated: boolean;
  dancing: boolean;
  heldItem: string | null;
  heldItemId?: string | null;
  heldHeated?: boolean;
  action: string | null;
  actionUntil: number;
}

export interface RoomSummary {
  id: string;
  env: EnvironmentId;
  label: string;
  count: number;
  max: number;
}

export interface LobbyStats {
  onlineCount: number;
  envCounts: Record<EnvironmentId, number>;
  rooms: RoomSummary[];
}

export interface ChatMessage {
  id: string;
  senderId: string;
  nickname: string;
  text: string;
  timestamp: number;
}

export interface SystemEvent {
  id: string;
  text: string;
  kind?: 'info' | 'ambient' | 'action' | 'match';
  timestamp: number;
}

export interface BoardStroke {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
  color: string;
  width: number;
}

export interface CinemaState {
  videoId: string;
  title: string;
  startedBy: string;
  startedAt: number;
  isPlaying: boolean;
  positionSec: number;
  updatedAt: number;
}

export interface CampfireStatus {
  fireLevel: number;
  grillLevel: number;
}

export interface MenuItem {
  id: string;
  emoji: string;
  name: string;
  canTreat: boolean;
  heatable?: boolean;
}

export interface EnvironmentInfo {
  id: EnvironmentId;
  emoji: string;
  title: string;
  description: string;
  mode: 'group' | 'pair';
}

export interface ReportPayload {
  targetId: string;
  reason: string;
}

export interface WaitingState {
  env: 'cafe' | 'beach';
  onlineCount: number;
  message: string;
}

export interface RoomSnapshot {
  roomId: string;
  env: EnvironmentId;
  label: string;
  isPair: boolean;
  isPrivate: boolean;
  selfId: string;
  players: PlayerState[];
  messages: ChatMessage[];
  cinema: CinemaState | null;
  boardStrokes: BoardStroke[];
  campfireStatus?: CampfireStatus;
}

export interface PrivateInvitePayload {
  fromId: string;
  fromNickname: string;
}

export interface ActionBroadcast {
  playerId: string;
  nickname: string;
  action: PlayerActionType;
  targetId?: string;
  targetNickname?: string;
  itemId?: string;
  itemLabel?: string;
  meta?: Record<string, string | number | boolean>;
  until?: number;
}
