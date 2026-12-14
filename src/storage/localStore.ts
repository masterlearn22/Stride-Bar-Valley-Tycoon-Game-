// Target Path: src/storage/localStore.ts
// Penyimpanan 100% offline berbasis IndexedDB dengan fallback sinkron ke localStorage
// agar kompatibel di semua browser modern maupun PWA terinstal.

import { GameState } from '../types/gameTypes';
import { migrateSavedState } from './schemaMigrator';

const DB_NAME = 'StrideAndBarValleyDB';
const DB_VERSION = 1;
const STORE_NAME = 'saves';
const PRIMARY_KEY = 'valley_slot_main';
const LOCAL_STORAGE_FALLBACK_KEY = 'stride_bar_valley_pwa_save_v1';

function openSaveDatabase(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB tidak tersedia'));
      return;
    }
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME);
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

export async function saveGameStateLocally(state: GameState): Promise<void> {
  const snapshot: GameState = {
    ...state,
    lastSavedAt: Date.now(),
    visitors: {},
  };

  try {
    localStorage.setItem(LOCAL_STORAGE_FALLBACK_KEY, JSON.stringify(snapshot));
  } catch {
    // Abaikan jika quota localStorage terbatas
  }

  try {
    const db = await openSaveDatabase();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).put(snapshot, PRIMARY_KEY);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
    db.close();
  } catch {
    // Fallback localStorage sudah menyimpan data
  }
}

export async function loadGameStateLocally(): Promise<GameState | null> {
  try {
    const db = await openSaveDatabase();
    const record = await new Promise<unknown>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const req = tx.objectStore(STORE_NAME).get(PRIMARY_KEY);
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
    db.close();
    const migrated = migrateSavedState(record);
    if (migrated) return migrated;
  } catch {
    // Lanjut membaca dari localStorage fallback
  }

  try {
    const raw = localStorage.getItem(LOCAL_STORAGE_FALLBACK_KEY);
    if (!raw) return null;
    return migrateSavedState(JSON.parse(raw));
  } catch {
    return null;
  }
}

export async function clearLocalGameSave(): Promise<void> {
  try {
    localStorage.removeItem(LOCAL_STORAGE_FALLBACK_KEY);
  } catch {
    // Abaikan
  }

  try {
    const db = await openSaveDatabase();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).delete(PRIMARY_KEY);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
    db.close();
  } catch {
    // Abaikan
  }
}
