import type {
  AppDataState,
  AppSettings,
  EncryptedEnvelope,
  SecurityMeta,
} from '../types';
import {decryptRecord, encryptRecord} from './crypto';

const DB_NAME = 'seba_field_manager_offline_db';
const DB_VERSION = 1;

export type DataStoreName =
  | 'samities'
  | 'members'
  | 'savings'
  | 'loans'
  | 'installments'
  | 'payments'
  | 'tasks'
  | 'reminders';

export const DATA_STORES: DataStoreName[] = [
  'samities',
  'members',
  'savings',
  'loans',
  'installments',
  'payments',
  'tasks',
  'reminders',
];

export const DEFAULT_SETTINGS: AppSettings = {
  autoLockMinutes: 5,
  defaultProfitRate: 12.5,
  defaultMethod: 'flat',
  fieldOfficerName: 'ফিল্ড ম্যানেজার',
  branchName: 'ব্যক্তিগত শাখা',
  notificationsEnabled: false,
};

let dbPromise: Promise<IDBDatabase> | null = null;

function openDB(): Promise<IDBDatabase> {
  if (dbPromise) return dbPromise;
  dbPromise = new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, DB_VERSION);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains('meta')) {
        db.createObjectStore('meta', {keyPath: 'key'});
      }
      for (const store of DATA_STORES) {
        if (!db.objectStoreNames.contains(store)) {
          db.createObjectStore(store, {keyPath: 'id'});
        }
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => {
      dbPromise = null;
      reject(request.error ?? new Error('IndexedDB খোলা যায়নি'));
    };
  });
  return dbPromise;
}

export async function getMeta<T>(key: string): Promise<T | null> {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction('meta', 'readonly');
    const req = tx.objectStore('meta').get(key);
    req.onsuccess = () => resolve(req.result ? (req.result.value as T) : null);
    req.onerror = () => reject(req.error);
  });
}

export async function setMeta<T>(key: string, value: T): Promise<void> {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction('meta', 'readwrite');
    tx.objectStore('meta').put({key, value});
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export async function getSecurityMeta(): Promise<SecurityMeta | null> {
  return getMeta<SecurityMeta>('security');
}

export async function saveSecurityMeta(meta: SecurityMeta): Promise<void> {
  await setMeta('security', meta);
}

export async function getSettings(): Promise<AppSettings> {
  const stored = await getMeta<Partial<AppSettings>>('settings');
  return {...DEFAULT_SETTINGS, ...(stored ?? {})};
}

export async function saveSettings(settings: AppSettings): Promise<void> {
  await setMeta('settings', settings);
}

export async function putEncrypted<T extends {id: string}>(
  storeName: DataStoreName,
  record: T,
  key: CryptoKey,
): Promise<void> {
  const envelope = await encryptRecord(record, key);
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, 'readwrite');
    tx.objectStore(storeName).put(envelope);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export async function putManyEncrypted<T extends {id: string}>(
  storeName: DataStoreName,
  records: T[],
  key: CryptoKey,
): Promise<void> {
  if (records.length === 0) return;
  const envelopes = await Promise.all(records.map((r) => encryptRecord(r, key)));
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, 'readwrite');
    const store = tx.objectStore(storeName);
    for (const env of envelopes) {
      store.put(env);
    }
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export async function deleteById(storeName: DataStoreName, id: string): Promise<void> {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, 'readwrite');
    tx.objectStore(storeName).delete(id);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export async function deleteManyByIds(storeName: DataStoreName, ids: string[]): Promise<void> {
  if (ids.length === 0) return;
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, 'readwrite');
    const store = tx.objectStore(storeName);
    for (const id of ids) {
      store.delete(id);
    }
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export async function getAllDecrypted<T>(
  storeName: DataStoreName,
  key: CryptoKey,
): Promise<T[]> {
  const db = await openDB();
  const envelopes = await new Promise<EncryptedEnvelope[]>((resolve, reject) => {
    const tx = db.transaction(storeName, 'readonly');
    const req = tx.objectStore(storeName).getAll();
    req.onsuccess = () => resolve((req.result ?? []) as EncryptedEnvelope[]);
    req.onerror = () => reject(req.error);
  });
  return Promise.all(envelopes.map((env) => decryptRecord<T>(env, key)));
}

export async function loadAllData(key: CryptoKey): Promise<AppDataState> {
  const [samities, members, savings, loans, installments, payments, tasks, reminders] =
    await Promise.all([
      getAllDecrypted<AppDataState['samities'][number]>('samities', key),
      getAllDecrypted<AppDataState['members'][number]>('members', key),
      getAllDecrypted<AppDataState['savings'][number]>('savings', key),
      getAllDecrypted<AppDataState['loans'][number]>('loans', key),
      getAllDecrypted<AppDataState['installments'][number]>('installments', key),
      getAllDecrypted<AppDataState['payments'][number]>('payments', key),
      getAllDecrypted<AppDataState['tasks'][number]>('tasks', key),
      getAllDecrypted<AppDataState['reminders'][number]>('reminders', key),
    ]);
  return {samities, members, savings, loans, installments, payments, tasks, reminders};
}

export async function replaceAllData(
  data: AppDataState,
  key: CryptoKey,
  newSecurityMeta?: SecurityMeta,
): Promise<void> {
  // Encrypt everything before opening the IndexedDB write transaction
  const encryptedMap = new Map<DataStoreName, EncryptedEnvelope[]>();
  for (const store of DATA_STORES) {
    const items = (data[store] ?? []) as Array<{id: string}>;
    const envs = await Promise.all(items.map((item) => encryptRecord(item, key)));
    encryptedMap.set(store, envs);
  }

  const db = await openDB();
  const storeNames: string[] = newSecurityMeta ? [...DATA_STORES, 'meta'] : [...DATA_STORES];
  return new Promise((resolve, reject) => {
    const tx = db.transaction(storeNames, 'readwrite');
    for (const store of DATA_STORES) {
      const os = tx.objectStore(store);
      os.clear();
      const envs = encryptedMap.get(store) ?? [];
      for (const env of envs) {
        os.put(env);
      }
    }
    if (newSecurityMeta) {
      tx.objectStore('meta').put({key: 'security', value: newSecurityMeta});
    }
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export async function eraseAllLocalData(): Promise<void> {
  const db = await openDB();
  const allStores = ['meta', ...DATA_STORES];
  return new Promise((resolve, reject) => {
    const tx = db.transaction(allStores, 'readwrite');
    for (const store of allStores) {
      tx.objectStore(store).clear();
    }
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export async function requestPersistentStorage(): Promise<boolean> {
  if (navigator.storage && typeof navigator.storage.persist === 'function') {
    try {
      return await navigator.storage.persist();
    } catch {
      return false;
    }
  }
  return false;
}

export async function getStorageStats(): Promise<{
  usedBytes: number;
  quotaBytes: number;
  persisted: boolean;
}> {
  let usedBytes = 0;
  let quotaBytes = 0;
  let persisted = false;
  if (navigator.storage) {
    try {
      if (typeof navigator.storage.estimate === 'function') {
        const est = await navigator.storage.estimate();
        usedBytes = est.usage ?? 0;
        quotaBytes = est.quota ?? 0;
      }
      if (typeof navigator.storage.persisted === 'function') {
        persisted = await navigator.storage.persisted();
      }
    } catch {
      // Ignore unsupported browser errors
    }
  }
  return {usedBytes, quotaBytes, persisted};
}
