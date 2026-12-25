import { generateDeviceIdentity } from '../auth/identity';
import type {
  AppPreferences,
  ClientRoomMembership,
  DeviceIdentity,
} from '../domain/types';
import { STORES, idbDelete, idbGet, idbGetAll, idbPut } from './db';

const IDENTITY_KEY = 'primary_identity';
const PREFERENCES_KEY = 'user_preferences';

interface StoredIdentityRecord {
  key: string;
  identity: DeviceIdentity;
}

interface StoredPreferencesRecord {
  key: string;
  preferences: AppPreferences;
}

export const DEFAULT_PREFERENCES: AppPreferences = {
  theme: 'dark',
  soundEnabled: true,
  hapticsEnabled: true,
};

export async function getOrCreateDeviceIdentity(): Promise<DeviceIdentity> {
  const existing = await idbGet<StoredIdentityRecord>(STORES.DEVICE_IDENTITY, IDENTITY_KEY);
  if (existing?.identity?.privateKeyJwk && existing?.identity?.publicKeyJwk) {
    return existing.identity;
  }
  const created = await generateDeviceIdentity();
  await idbPut<StoredIdentityRecord>(STORES.DEVICE_IDENTITY, {
    key: IDENTITY_KEY,
    identity: created,
  });
  return created;
}

export async function saveDeviceIdentity(identity: DeviceIdentity): Promise<void> {
  await idbPut<StoredIdentityRecord>(STORES.DEVICE_IDENTITY, {
    key: IDENTITY_KEY,
    identity,
  });
}

export async function saveClientMembership(
  membership: ClientRoomMembership
): Promise<void> {
  await idbPut<ClientRoomMembership>(STORES.CLIENT_MEMBERSHIPS, membership);
}

export async function getClientMembership(
  roomId: string
): Promise<ClientRoomMembership | undefined> {
  return idbGet<ClientRoomMembership>(STORES.CLIENT_MEMBERSHIPS, roomId);
}

export async function listClientMemberships(): Promise<ClientRoomMembership[]> {
  const list = await idbGetAll<ClientRoomMembership>(STORES.CLIENT_MEMBERSHIPS);
  return list.sort((a, b) => b.lastSyncedAt - a.lastSyncedAt);
}

export async function deleteClientMembership(roomId: string): Promise<void> {
  await idbDelete(STORES.CLIENT_MEMBERSHIPS, roomId);
}

export async function getAppPreferences(): Promise<AppPreferences> {
  const record = await idbGet<StoredPreferencesRecord>(STORES.PREFERENCES, PREFERENCES_KEY);
  if (!record?.preferences) return DEFAULT_PREFERENCES;
  return {
    theme: record.preferences.theme ?? 'dark',
    soundEnabled: record.preferences.soundEnabled ?? true,
    hapticsEnabled: record.preferences.hapticsEnabled ?? true,
  };
}

export async function saveAppPreferences(preferences: AppPreferences): Promise<void> {
  await idbPut<StoredPreferencesRecord>(STORES.PREFERENCES, {
    key: PREFERENCES_KEY,
    preferences,
  });
}
