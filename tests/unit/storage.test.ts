import { beforeEach, describe, expect, it } from 'vitest';
import { generateDeviceIdentity } from '../../src/auth/identity';
import { DEFAULT_ROOM_SETTINGS } from '../../src/domain/constants';
import {
  buildPublicSnapshot,
  createRoom,
  executeTransfer,
  registerPlayerJoin,
  updateRoomStatus,
} from '../../src/domain/ledger';
import { exportRoomBackup, parseAndValidateRoomBackup } from '../../src/storage/backup';
import {
  getClientMembership,
  getOrCreateDeviceIdentity,
  listClientMemberships,
  saveClientMembership,
} from '../../src/storage/clientStore';
import { DB_NAME, DB_VERSION, STORES, openAppDatabase, resetOpenDatabaseCache } from '../../src/storage/db';
import {
  deleteLeaderRoom,
  getLeaderRoom,
  listLeaderRooms,
  saveLeaderRoom,
} from '../../src/storage/leaderStore';

describe('IndexedDB Persistence, Migrations & JSON Backups', () => {
  beforeEach(async () => {
    resetOpenDatabaseCache();
    await new Promise<void>((resolve) => {
      const req = indexedDB.deleteDatabase(DB_NAME);
      req.onsuccess = () => resolve();
      req.onerror = () => resolve();
      req.onblocked = () => resolve();
    });
  });

  it('runs schema migrations and persists/restores leader rooms and client identities', async () => {
    const db = await openAppDatabase();
    expect(db.version).toBe(DB_VERSION);
    expect(db.objectStoreNames.contains(STORES.LEADER_ROOMS)).toBe(true);
    expect(db.objectStoreNames.contains(STORES.META)).toBe(true);
    db.close();
    resetOpenDatabaseCache();

    const id1 = await getOrCreateDeviceIdentity();
    const id2 = await getOrCreateDeviceIdentity();
    expect(id2.deviceId).toBe(id1.deviceId);
    expect(id2.keyFingerprint).toBe(id1.keyFingerprint);

    const playerIdentity = await generateDeviceIdentity();
    const created = createRoom({
      name: 'Partida Persistente',
      leaderName: 'Líder',
      leaderPublicKeyJwk: id1.publicKeyJwk,
      leaderKeyFingerprint: id1.keyFingerprint,
      settings: DEFAULT_ROOM_SETTINGS,
    });
    const joined = registerPlayerJoin(created, {
      name: 'Ana',
      publicKeyJwk: playerIdentity.publicKeyJwk,
      keyFingerprint: playerIdentity.keyFingerprint,
    });
    const active = updateRoomStatus(joined.room, created.leaderPlayerId, 'active');

    await saveLeaderRoom(active);
    const restored = await getLeaderRoom(active.roomId);
    expect(restored?.name).toBe('Partida Persistente');
    expect(restored?.players).toHaveLength(2);

    const allRooms = await listLeaderRooms();
    expect(allRooms).toHaveLength(1);

    await saveClientMembership({
      roomId: active.roomId,
      shortCode: active.shortCode,
      roomName: active.name,
      playerId: joined.player.id,
      playerName: joined.player.name,
      leaderName: 'Líder',
      joinedAt: Date.now(),
      lastSyncedAt: Date.now(),
      lastSnapshot: buildPublicSnapshot(active),
    });
    expect(await getClientMembership(active.roomId)).toBeDefined();
    expect(await listClientMemberships()).toHaveLength(1);

    await deleteLeaderRoom(active.roomId);
    expect(await getLeaderRoom(active.roomId)).toBeUndefined();
  });

  it('exports and validates JSON backups and rejects tampered backup payloads', async () => {
    const id1 = await generateDeviceIdentity();
    const id2 = await generateDeviceIdentity();
    const room0 = createRoom({
      name: 'Sala Backup',
      leaderName: 'Carlos',
      leaderPublicKeyJwk: id1.publicKeyJwk,
      leaderKeyFingerprint: id1.keyFingerprint,
      settings: { ...DEFAULT_ROOM_SETTINGS, initialBalance: 50_000 },
    });
    const joined = registerPlayerJoin(room0, {
      name: 'Bia',
      publicKeyJwk: id2.publicKeyJwk,
      keyFingerprint: id2.keyFingerprint,
    });
    const active = updateRoomStatus(joined.room, room0.leaderPlayerId, 'active');
    const txRes = executeTransfer(active, {
      actorPlayerId: room0.leaderPlayerId,
      fromPlayerId: room0.leaderPlayerId,
      toPlayerId: joined.player.id,
      amount: 5_000,
      kind: 'TRANSFER',
      clientRequestId: 'bk-tx-1',
    });

    const backup = await exportRoomBackup(txRes.room);
    const json = JSON.stringify(backup);
    const imported = await parseAndValidateRoomBackup(json);
    expect(imported.roomId).toBe(txRes.room.roomId);
    expect(imported.transactions).toHaveLength(1);
    expect(imported.players.find((p) => p.id === joined.player.id)?.balance).toBe(55_000);

    // Tamper balance without updating checksum
    const tampered = JSON.parse(json);
    tampered.room.players[0].balance = 999_999;
    await expect(parseAndValidateRoomBackup(JSON.stringify(tampered))).rejects.toThrow(
      /Checksum inválido/
    );
  });
});
