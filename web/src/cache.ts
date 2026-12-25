import type { Build } from "./types";

const DB_NAME = "zmk-helper-web";
const DB_VERSION = 1;
const BLOBS = "artifact-blobs";
const MAX_ARTIFACTS = 20;

interface BuildCacheEntry {
  savedAt: number;
  builds: Build[];
}

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, DB_VERSION);
    request.onupgradeneeded = () => {
      if (!request.result.objectStoreNames.contains(BLOBS)) request.result.createObjectStore(BLOBS);
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

export function saveBuilds(key: string, builds: Build[]): void {
  const entry: BuildCacheEntry = { savedAt: Date.now(), builds };
  try {
    localStorage.setItem(`builds:${key}`, JSON.stringify(entry));
  } catch {
    // A full or unavailable cache must not hide builds that were already fetched.
  }
}

export function loadBuilds(key: string): Build[] {
  try {
    const raw = localStorage.getItem(`builds:${key}`);
    if (!raw) return [];
    const entry = JSON.parse(raw) as BuildCacheEntry;
    return Array.isArray(entry.builds) ? entry.builds : [];
  } catch {
    return [];
  }
}

export async function putArtifact(id: number, blob: Blob): Promise<void> {
  const db = await openDb();
  await new Promise<void>((resolve, reject) => {
    const transaction = db.transaction(BLOBS, "readwrite");
    const store = transaction.objectStore(BLOBS);
    store.put(blob, id);
    // GitHub artifact ids only grow, so the smallest keys are the oldest builds.
    const keys = store.getAllKeys();
    keys.onsuccess = () => {
      const ids = keys.result.filter((key) => key !== id);
      for (const old of ids.slice(0, Math.max(0, ids.length - (MAX_ARTIFACTS - 1)))) store.delete(old);
    };
    transaction.oncomplete = () => resolve();
    transaction.onerror = () => reject(transaction.error);
    transaction.onabort = () => reject(transaction.error);
  }).finally(() => db.close());
}

/** Removes downloaded artifacts and build lists, which may come from private repositories. */
export async function clearCache(): Promise<void> {
  for (const key of Object.keys(localStorage)) if (key.startsWith("builds:")) localStorage.removeItem(key);
  const db = await openDb();
  await new Promise<void>((resolve, reject) => {
    const transaction = db.transaction(BLOBS, "readwrite");
    transaction.objectStore(BLOBS).clear();
    transaction.oncomplete = () => resolve();
    transaction.onerror = () => reject(transaction.error);
  }).finally(() => db.close());
}

export async function getArtifact(id: number): Promise<Blob | undefined> {
  const db = await openDb();
  const value = await new Promise<Blob | undefined>((resolve, reject) => {
    const request = db.transaction(BLOBS, "readonly").objectStore(BLOBS).get(id);
    request.onsuccess = () => resolve(request.result as Blob | undefined);
    request.onerror = () => reject(request.error);
  });
  db.close();
  return value;
}
