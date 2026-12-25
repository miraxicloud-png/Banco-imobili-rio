import type { RoomState } from '../domain/types';
import { STORES, idbDelete, idbGet, idbGetAll, idbPut } from './db';

export async function saveLeaderRoom(room: RoomState): Promise<void> {
  await idbPut<RoomState>(STORES.LEADER_ROOMS, room);
}

export async function getLeaderRoom(roomId: string): Promise<RoomState | undefined> {
  return idbGet<RoomState>(STORES.LEADER_ROOMS, roomId);
}

export async function listLeaderRooms(): Promise<RoomState[]> {
  const rooms = await idbGetAll<RoomState>(STORES.LEADER_ROOMS);
  return rooms.sort((a, b) => b.updatedAt - a.updatedAt);
}

export async function deleteLeaderRoom(roomId: string): Promise<void> {
  await idbDelete(STORES.LEADER_ROOMS, roomId);
}
