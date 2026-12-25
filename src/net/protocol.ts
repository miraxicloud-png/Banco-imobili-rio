import { isValidPositiveInteger } from '../domain/money';
import type { CardColorId, PublicRoomSnapshot } from '../domain/types';

export type ClientCommand =
  | {
      action: 'TRANSFER';
      clientRequestId: string;
      toPlayerId: string;
      amount: number;
      kind: 'TRANSFER' | 'RENT';
      description?: string;
    }
  | {
      action: 'BANK_PAYMENT';
      clientRequestId: string;
      amount: number;
      description?: string;
    }
  | {
      action: 'BANK_CREDIT_REQUEST';
      clientRequestId: string;
      amount: number;
      reason?: string;
    }
  | {
      action: 'CREATE_PAYMENT_REQUEST';
      clientRequestId: string;
      toPlayerId: string;
      amount: number;
      kind: 'CHARGE' | 'RENT';
      description?: string;
    }
  | {
      action: 'RESOLVE_PAYMENT_REQUEST';
      clientRequestId: string;
      paymentRequestId: string;
      decision: 'ACCEPTED' | 'REJECTED' | 'CANCELLED';
    }
  | {
      action: 'UPDATE_CARD_COLOR';
      clientRequestId: string;
      cardColor: CardColorId;
    }
  | {
      action: 'SYNC_REQUEST';
      lastKnownVersion: number;
    };

export type ClientToLeaderMessage =
  | {
      type: 'AUTH_JOIN';
      inviteId: string;
      inviteSecret: string;
      deviceId: string;
      playerName: string;
      cardColor: CardColorId;
      publicKeyJwk: JsonWebKey;
      nonce: string;
      signature: string;
    }
  | {
      type: 'AUTH_RECONNECT';
      playerId: string;
      deviceId: string;
      nonce: string;
      signature: string;
    }
  | {
      type: 'AUTH_RECOVER';
      inviteId: string;
      inviteSecret: string;
      targetPlayerId: string;
      deviceId: string;
      publicKeyJwk: JsonWebKey;
      nonce: string;
      signature: string;
    }
  | {
      type: 'COMMAND';
      command: ClientCommand;
    }
  | {
      type: 'PONG';
      ts: number;
    };

export type LeaderToClientMessage =
  | {
      type: 'AUTH_CHALLENGE';
      nonce: string;
      roomId: string;
      roomName: string;
      shortCode: string;
      mode: 'join' | 'reconnect' | 'recover';
      targetPlayerId?: string;
    }
  | {
      type: 'AUTH_OK';
      playerId: string;
      snapshot: PublicRoomSnapshot;
    }
  | {
      type: 'AUTH_ERROR';
      code: string;
      message: string;
    }
  | {
      type: 'SNAPSHOT';
      snapshot: PublicRoomSnapshot;
      eventNote?: string;
    }
  | {
      type: 'ACTION_RESULT';
      clientRequestId: string;
      ok: boolean;
      message?: string;
      txId?: string;
      snapshot?: PublicRoomSnapshot;
    }
  | {
      type: 'PING';
      ts: number;
    };

export type ProtocolMessage = ClientToLeaderMessage | LeaderToClientMessage;

const VALID_COLORS = new Set<string>([
  'obsidian',
  'emerald',
  'cobalt',
  'gold',
  'crimson',
  'slate',
  'copper',
  'teal',
]);

function isNonEmptyString(v: unknown, maxLen = 256): v is string {
  return typeof v === 'string' && v.trim().length > 0 && v.length <= maxLen;
}

export function validateClientMessage(raw: string): ClientToLeaderMessage | null {
  let data: unknown;
  try {
    data = JSON.parse(raw);
  } catch {
    return null;
  }
  if (!data || typeof data !== 'object') return null;
  const msg = data as Record<string, unknown>;

  switch (msg.type) {
    case 'PONG':
      return typeof msg.ts === 'number' ? { type: 'PONG', ts: msg.ts } : null;

    case 'AUTH_JOIN':
      if (
        isNonEmptyString(msg.inviteId) &&
        isNonEmptyString(msg.inviteSecret) &&
        isNonEmptyString(msg.deviceId) &&
        isNonEmptyString(msg.playerName, 40) &&
        typeof msg.cardColor === 'string' &&
        VALID_COLORS.has(msg.cardColor) &&
        msg.publicKeyJwk &&
        typeof msg.publicKeyJwk === 'object' &&
        isNonEmptyString(msg.nonce) &&
        isNonEmptyString(msg.signature, 512)
      ) {
        return msg as unknown as ClientToLeaderMessage;
      }
      return null;

    case 'AUTH_RECONNECT':
      if (
        isNonEmptyString(msg.playerId) &&
        isNonEmptyString(msg.deviceId) &&
        isNonEmptyString(msg.nonce) &&
        isNonEmptyString(msg.signature, 512)
      ) {
        return msg as unknown as ClientToLeaderMessage;
      }
      return null;

    case 'AUTH_RECOVER':
      if (
        isNonEmptyString(msg.inviteId) &&
        isNonEmptyString(msg.inviteSecret) &&
        isNonEmptyString(msg.targetPlayerId) &&
        isNonEmptyString(msg.deviceId) &&
        msg.publicKeyJwk &&
        typeof msg.publicKeyJwk === 'object' &&
        isNonEmptyString(msg.nonce) &&
        isNonEmptyString(msg.signature, 512)
      ) {
        return msg as unknown as ClientToLeaderMessage;
      }
      return null;

    case 'COMMAND': {
      if (!msg.command || typeof msg.command !== 'object') return null;
      const cmd = msg.command as Record<string, unknown>;
      switch (cmd.action) {
        case 'TRANSFER':
          if (
            isNonEmptyString(cmd.clientRequestId) &&
            isNonEmptyString(cmd.toPlayerId) &&
            isValidPositiveInteger(cmd.amount) &&
            (cmd.kind === 'TRANSFER' || cmd.kind === 'RENT')
          ) {
            return msg as unknown as ClientToLeaderMessage;
          }
          return null;
        case 'BANK_PAYMENT':
          if (isNonEmptyString(cmd.clientRequestId) && isValidPositiveInteger(cmd.amount)) {
            return msg as unknown as ClientToLeaderMessage;
          }
          return null;
        case 'BANK_CREDIT_REQUEST':
          if (isNonEmptyString(cmd.clientRequestId) && isValidPositiveInteger(cmd.amount)) {
            return msg as unknown as ClientToLeaderMessage;
          }
          return null;
        case 'CREATE_PAYMENT_REQUEST':
          if (
            isNonEmptyString(cmd.clientRequestId) &&
            isNonEmptyString(cmd.toPlayerId) &&
            isValidPositiveInteger(cmd.amount) &&
            (cmd.kind === 'CHARGE' || cmd.kind === 'RENT')
          ) {
            return msg as unknown as ClientToLeaderMessage;
          }
          return null;
        case 'RESOLVE_PAYMENT_REQUEST':
          if (
            isNonEmptyString(cmd.clientRequestId) &&
            isNonEmptyString(cmd.paymentRequestId) &&
            (cmd.decision === 'ACCEPTED' ||
              cmd.decision === 'REJECTED' ||
              cmd.decision === 'CANCELLED')
          ) {
            return msg as unknown as ClientToLeaderMessage;
          }
          return null;
        case 'UPDATE_CARD_COLOR':
          if (
            isNonEmptyString(cmd.clientRequestId) &&
            typeof cmd.cardColor === 'string' &&
            VALID_COLORS.has(cmd.cardColor)
          ) {
            return msg as unknown as ClientToLeaderMessage;
          }
          return null;
        case 'SYNC_REQUEST':
          if (typeof cmd.lastKnownVersion === 'number' && cmd.lastKnownVersion >= 0) {
            return msg as unknown as ClientToLeaderMessage;
          }
          return null;
        default:
          return null;
      }
    }

    default:
      return null;
  }
}

export function validateLeaderMessage(raw: string): LeaderToClientMessage | null {
  let data: unknown;
  try {
    data = JSON.parse(raw);
  } catch {
    return null;
  }
  if (!data || typeof data !== 'object') return null;
  const msg = data as Record<string, unknown>;
  if (typeof msg.type !== 'string') return null;

  switch (msg.type) {
    case 'PING':
      return typeof msg.ts === 'number' ? { type: 'PING', ts: msg.ts } : null;
    case 'AUTH_CHALLENGE':
      if (
        isNonEmptyString(msg.nonce) &&
        isNonEmptyString(msg.roomId) &&
        isNonEmptyString(msg.roomName)
      ) {
        return msg as unknown as LeaderToClientMessage;
      }
      return null;
    case 'AUTH_OK':
      if (isNonEmptyString(msg.playerId) && msg.snapshot && typeof msg.snapshot === 'object') {
        return msg as unknown as LeaderToClientMessage;
      }
      return null;
    case 'AUTH_ERROR':
      if (isNonEmptyString(msg.code) && isNonEmptyString(msg.message)) {
        return msg as unknown as LeaderToClientMessage;
      }
      return null;
    case 'SNAPSHOT':
      if (msg.snapshot && typeof msg.snapshot === 'object') {
        return msg as unknown as LeaderToClientMessage;
      }
      return null;
    case 'ACTION_RESULT':
      if (isNonEmptyString(msg.clientRequestId) && typeof msg.ok === 'boolean') {
        return msg as unknown as LeaderToClientMessage;
      }
      return null;
    default:
      return null;
  }
}
