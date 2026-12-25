import { sha256Hex } from '../auth/identity';
import { SCHEMA_VERSION } from '../domain/constants';
import { validateRoomSettings, verifyLedgerIntegrity } from '../domain/ledger';
import type { RoomBackupPayload, RoomState } from '../domain/types';

export class BackupError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'BackupError';
  }
}

export async function exportRoomBackup(room: RoomState, now = Date.now()): Promise<RoomBackupPayload> {
  const canonicalRoomJson = JSON.stringify(room);
  const checksum = await sha256Hex(canonicalRoomJson);
  return {
    format: 'banco-imobiliario-backup',
    schemaVersion: SCHEMA_VERSION,
    exportedAt: now,
    checksum,
    room,
  };
}

export function migrateRoomSchema(rawRoom: RoomState): RoomState {
  // Future-proof migration hook for imported older backups
  const migrated: RoomState = {
    ...rawRoom,
    schemaVersion: SCHEMA_VERSION,
    invites: Array.isArray(rawRoom.invites) ? rawRoom.invites : [],
    processedRequestIds: Array.isArray(rawRoom.processedRequestIds)
      ? rawRoom.processedRequestIds
      : [],
    paymentRequests: Array.isArray(rawRoom.paymentRequests) ? rawRoom.paymentRequests : [],
    creditRequests: Array.isArray(rawRoom.creditRequests) ? rawRoom.creditRequests : [],
    transactions: Array.isArray(rawRoom.transactions) ? rawRoom.transactions : [],
    settings: validateRoomSettings(rawRoom.settings),
  };
  return migrated;
}

export async function parseAndValidateRoomBackup(jsonText: string): Promise<RoomState> {
  let parsed: unknown;
  try {
    parsed = JSON.parse(jsonText);
  } catch {
    throw new BackupError('Arquivo JSON inválido ou corrompido.');
  }

  if (!parsed || typeof parsed !== 'object') {
    throw new BackupError('Estrutura de backup inválida.');
  }

  const payload = parsed as Partial<RoomBackupPayload>;
  if (payload.format !== 'banco-imobiliario-backup') {
    throw new BackupError('Formato de arquivo não reconhecido como backup desta maquininha.');
  }
  if (!payload.room || typeof payload.room !== 'object') {
    throw new BackupError('Backup não contém os dados da sala.');
  }
  if (typeof payload.checksum !== 'string' || !payload.checksum) {
    throw new BackupError('Backup sem assinatura de integridade (checksum).');
  }

  const computedChecksum = await sha256Hex(JSON.stringify(payload.room));
  if (computedChecksum !== payload.checksum) {
    throw new BackupError(
      'Checksum inválido: o arquivo de backup foi alterado ou está corrompido.'
    );
  }

  const room = payload.room;
  if (
    typeof room.roomId !== 'string' ||
    typeof room.name !== 'string' ||
    typeof room.leaderPlayerId !== 'string' ||
    !Array.isArray(room.players) ||
    room.players.length === 0
  ) {
    throw new BackupError('Dados essenciais da sala estão ausentes no backup.');
  }

  const migrated = migrateRoomSchema(room);
  const integrity = verifyLedgerIntegrity(migrated);
  if (!integrity.valid) {
    throw new BackupError(`Integridade financeira inválida: ${integrity.errors[0]}`);
  }

  return migrated;
}
