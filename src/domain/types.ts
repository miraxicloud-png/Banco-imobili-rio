export type CardColorId =
  | 'obsidian'
  | 'emerald'
  | 'cobalt'
  | 'gold'
  | 'crimson'
  | 'slate'
  | 'copper'
  | 'teal';

export type RoomStatus = 'lobby' | 'active' | 'paused' | 'ended';

export type ConnectionState =
  | 'awaiting_connection'
  | 'preparing_invite'
  | 'awaiting_answer'
  | 'connecting'
  | 'connected'
  | 'reconnecting'
  | 'disconnected'
  | 'failed';

export type PlayerRole = 'leader' | 'player';

export type CurrencySymbol = 'R$' | 'M$';

export interface RoomSettings {
  maxPlayers: number;
  initialBalance: number;
  passGoBonus: number;
  currencySymbol: CurrencySymbol;
  allowPlayerCharges: boolean;
  requireLeaderApprovalForCredits: boolean;
  allowNegativeBalance: boolean;
}

export interface Player {
  id: string;
  name: string;
  role: PlayerRole;
  cardColor: CardColorId;
  cardVisualId: string;
  balance: number;
  status: 'active' | 'removed';
  publicKeyJwk: JsonWebKey;
  keyFingerprint: string;
  createdAt: number;
  lastSeenAt: number;
}

export type TransactionType =
  | 'TRANSFER'
  | 'RENT'
  | 'BANK_PAYMENT'
  | 'BANK_CREDIT'
  | 'REVERSAL';

export type TransactionStatus = 'CONFIRMED' | 'REVERSED';

export interface Transaction {
  id: string;
  seq: number;
  clientRequestId: string;
  type: TransactionType;
  fromId: string; // playerId or 'BANK'
  fromName: string;
  toId: string; // playerId or 'BANK'
  toName: string;
  amount: number;
  description: string;
  status: TransactionStatus;
  reversalOfTxId?: string;
  reversedByTxId?: string;
  createdAt: number;
  createdByPlayerId: string;
}

export interface PaymentRequest {
  id: string;
  clientRequestId: string;
  fromPlayerId: string;
  toPlayerId: string;
  amount: number;
  description: string;
  kind: 'CHARGE' | 'RENT';
  status: 'PENDING' | 'ACCEPTED' | 'REJECTED' | 'CANCELLED';
  txId?: string;
  createdAt: number;
  resolvedAt?: number;
}

export interface CreditRequest {
  id: string;
  clientRequestId: string;
  playerId: string;
  amount: number;
  reason: string;
  status: 'PENDING' | 'APPROVED' | 'REJECTED';
  txId?: string;
  createdAt: number;
  resolvedAt?: number;
  resolvedByPlayerId?: string;
}

export interface InviteRecord {
  inviteId: string;
  mode: 'join' | 'recover';
  targetPlayerId?: string;
  secretHash: string;
  createdAt: number;
  expiresAt: number;
  used: boolean;
}

export interface RoomState {
  schemaVersion: number;
  roomId: string;
  shortCode: string;
  name: string;
  leaderPlayerId: string;
  status: RoomStatus;
  settings: RoomSettings;
  players: Player[];
  transactions: Transaction[];
  paymentRequests: PaymentRequest[];
  creditRequests: CreditRequest[];
  invites: InviteRecord[];
  processedRequestIds: string[];
  stateVersion: number;
  lastSeq: number;
  createdAt: number;
  updatedAt: number;
}

/** Sanitized view sent over WebRTC to connected clients (no invite secret hashes). */
export interface PublicRoomSnapshot {
  schemaVersion: number;
  roomId: string;
  shortCode: string;
  name: string;
  leaderPlayerId: string;
  status: RoomStatus;
  settings: RoomSettings;
  players: Array<{
    id: string;
    name: string;
    role: PlayerRole;
    cardColor: CardColorId;
    cardVisualId: string;
    balance: number;
    status: 'active' | 'removed';
    keyFingerprint: string;
    createdAt: number;
    lastSeenAt: number;
  }>;
  transactions: Transaction[];
  paymentRequests: PaymentRequest[];
  creditRequests: CreditRequest[];
  stateVersion: number;
  lastSeq: number;
  createdAt: number;
  updatedAt: number;
  connectionMap: Record<string, ConnectionState>;
}

export interface DeviceIdentity {
  deviceId: string;
  publicKeyJwk: JsonWebKey;
  privateKeyJwk: JsonWebKey;
  keyFingerprint: string;
  createdAt: number;
}

export interface ClientRoomMembership {
  roomId: string;
  shortCode: string;
  roomName: string;
  playerId: string;
  playerName: string;
  leaderName: string;
  joinedAt: number;
  lastSyncedAt: number;
  lastSnapshot: PublicRoomSnapshot;
}

export interface AppPreferences {
  theme: 'dark' | 'light' | 'system';
  soundEnabled: boolean;
  hapticsEnabled: boolean;
}

export interface RoomBackupPayload {
  format: 'banco-imobiliario-backup';
  schemaVersion: number;
  exportedAt: number;
  checksum: string;
  room: RoomState;
}
