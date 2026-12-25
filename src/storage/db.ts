export const DB_NAME = 'banco_imobiliario_digital_db';
export const DB_VERSION = 2;

export const STORES = {
  LEADER_ROOMS: 'leader_rooms',
  DEVICE_IDENTITY: 'device_identity',
  CLIENT_MEMBERSHIPS: 'client_memberships',
  PREFERENCES: 'preferences',
  META: 'meta',
} as const;

export type StoreName = (typeof STORES)[keyof typeof STORES];

export function applyDatabaseMigrations(
  db: IDBDatabase,
  tx: IDBTransaction,
  oldVersion: number,
  newVersion: number
): void {
  if (oldVersion < 1) {
    if (!db.objectStoreNames.contains(STORES.LEADER_ROOMS)) {
      db.createObjectStore(STORES.LEADER_ROOMS, { keyPath: 'roomId' });
    }
    if (!db.objectStoreNames.contains(STORES.DEVICE_IDENTITY)) {
      db.createObjectStore(STORES.DEVICE_IDENTITY, { keyPath: 'key' });
    }
    if (!db.objectStoreNames.contains(STORES.CLIENT_MEMBERSHIPS)) {
      db.createObjectStore(STORES.CLIENT_MEMBERSHIPS, { keyPath: 'roomId' });
    }
    if (!db.objectStoreNames.contains(STORES.PREFERENCES)) {
      db.createObjectStore(STORES.PREFERENCES, { keyPath: 'key' });
    }
  }

  if (oldVersion < 2) {
    const leaderStore = tx.objectStore(STORES.LEADER_ROOMS);
    if (!leaderStore.indexNames.contains('updatedAt')) {
      leaderStore.createIndex('updatedAt', 'updatedAt', { unique: false });
    }
    if (!leaderStore.indexNames.contains('shortCode')) {
      leaderStore.createIndex('shortCode', 'shortCode', { unique: false });
    }
    const clientStore = tx.objectStore(STORES.CLIENT_MEMBERSHIPS);
    if (!clientStore.indexNames.contains('lastSyncedAt')) {
      clientStore.createIndex('lastSyncedAt', 'lastSyncedAt', { unique: false });
    }
    if (!db.objectStoreNames.contains(STORES.META)) {
      db.createObjectStore(STORES.META, { keyPath: 'key' });
    }
    const metaStore = tx.objectStore(STORES.META);
    metaStore.put({
      key: 'schema_migration',
      fromVersion: oldVersion,
      toVersion: newVersion,
      migratedAt: Date.now(),
    });
  }
}

let openPromise: Promise<IDBDatabase> | null = null;

export function openAppDatabase(): Promise<IDBDatabase> {
  if (openPromise) return openPromise;

  openPromise = new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB não está disponível neste ambiente.'));
      return;
    }

    const request = indexedDB.open(DB_NAME, DB_VERSION);

    request.onupgradeneeded = (event) => {
      const db = request.result;
      const tx = request.transaction;
      if (!tx) return;
      const oldVersion = event.oldVersion;
      const newVersion = event.newVersion ?? DB_VERSION;
      applyDatabaseMigrations(db, tx, oldVersion, newVersion);
    };

    request.onsuccess = () => {
      const db = request.result;
      db.onversionchange = () => {
        db.close();
        openPromise = null;
      };
      resolve(db);
    };

    request.onerror = () => {
      openPromise = null;
      reject(request.error ?? new Error('Falha ao abrir IndexedDB.'));
    };
  });

  return openPromise;
}

export function resetOpenDatabaseCache(): void {
  openPromise = null;
}

export async function idbGet<T>(storeName: StoreName, key: IDBValidKey): Promise<T | undefined> {
  const db = await openAppDatabase();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, 'readonly');
    const store = tx.objectStore(storeName);
    const req = store.get(key);
    req.onsuccess = () => resolve(req.result as T | undefined);
    req.onerror = () => reject(req.error ?? new Error('Erro ao ler IndexedDB.'));
  });
}

export async function idbPut<T>(storeName: StoreName, value: T): Promise<void> {
  const db = await openAppDatabase();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, 'readwrite');
    const store = tx.objectStore(storeName);
    store.put(value);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error ?? new Error('Erro ao gravar no IndexedDB.'));
  });
}

export async function idbDelete(storeName: StoreName, key: IDBValidKey): Promise<void> {
  const db = await openAppDatabase();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, 'readwrite');
    const store = tx.objectStore(storeName);
    store.delete(key);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error ?? new Error('Erro ao remover do IndexedDB.'));
  });
}

export async function idbGetAll<T>(storeName: StoreName): Promise<T[]> {
  const db = await openAppDatabase();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, 'readonly');
    const store = tx.objectStore(storeName);
    const req = store.getAll();
    req.onsuccess = () => resolve((req.result as T[]) ?? []);
    req.onerror = () => reject(req.error ?? new Error('Erro ao listar IndexedDB.'));
  });
}
