import type { SavedCreation } from '../types/garden';

const DB_NAME = 'poppy_type_db';
const DB_VERSION = 2;
const STORE_CREATIONS = 'creations';
const STORE_BLOBS = 'blobs';
const PREFS_KEY = 'poppy_type_prefs_v1';

export interface UserPrefs {
  hasVisited: boolean;
  hasSeenTutorial: boolean;
  skipIntro: boolean;
}

export interface StorageStatus {
  available: boolean;
  usedBytes: number | null;
  quotaBytes: number | null;
}

export interface CreationBlobs {
  thumbnailBlob?: Blob;
  sourceBlob?: Blob;
  fullResBlob?: Blob;
}

interface BlobRecord {
  key: string;
  creationId: string;
  blob: Blob;
}

export function loadPrefs(): UserPrefs {
  try {
    const raw = localStorage.getItem(PREFS_KEY);
    if (!raw) return { hasVisited: false, hasSeenTutorial: false, skipIntro: false };
    return {
      hasVisited: false,
      hasSeenTutorial: false,
      skipIntro: false,
      ...JSON.parse(raw),
    };
  } catch {
    return { hasVisited: false, hasSeenTutorial: false, skipIntro: false };
  }
}

export function savePrefs(patch: Partial<UserPrefs>) {
  try {
    const current = loadPrefs();
    localStorage.setItem(PREFS_KEY, JSON.stringify({ ...current, ...patch }));
  } catch {
    // Ignore storage errors in private mode
  }
}

export async function getStorageStatus(): Promise<StorageStatus> {
  if (typeof indexedDB === 'undefined') {
    return { available: false, usedBytes: null, quotaBytes: null };
  }
  try {
    if (navigator.storage?.estimate) {
      const est = await navigator.storage.estimate();
      return {
        available: true,
        usedBytes: est.usage ?? null,
        quotaBytes: est.quota ?? null,
      };
    }
  } catch {
    // Ignore estimate failure
  }
  return { available: true, usedBytes: null, quotaBytes: null };
}

function normalizeDbError(err: DOMException | Error | null | undefined, fallback: string): Error {
  if (err && err.name === 'QuotaExceededError') {
    return new Error('Browser storage is full. Delete some saved creations to make room.');
  }
  if (err && err.name === 'SecurityError') {
    return new Error('Browser storage is restricted in this privacy mode.');
  }
  if (err instanceof Error) return err;
  return new Error(fallback);
}

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB is unavailable in this browser.'));
      return;
    }

    let req: IDBOpenDBRequest;
    try {
      req = indexedDB.open(DB_NAME, DB_VERSION);
    } catch (err) {
      reject(normalizeDbError(err as Error, 'Failed to open local garden database.'));
      return;
    }

    req.onupgradeneeded = (event) => {
      const db = req.result;
      const oldVersion = event.oldVersion;
      if (oldVersion < 1) {
        if (!db.objectStoreNames.contains(STORE_CREATIONS)) {
          const store = db.createObjectStore(STORE_CREATIONS, { keyPath: 'id' });
          store.createIndex('updatedAt', 'updatedAt', { unique: false });
        }
      }
      if (oldVersion < 2) {
        if (!db.objectStoreNames.contains(STORE_BLOBS)) {
          const blobStore = db.createObjectStore(STORE_BLOBS, { keyPath: 'key' });
          blobStore.createIndex('creationId', 'creationId', { unique: false });
        }
      }
    };

    req.onblocked = () => {
      reject(new Error('Local database upgrade is blocked by another open tab. Please close other tabs and retry.'));
    };

    req.onsuccess = () => {
      const db = req.result;
      db.onversionchange = () => db.close();
      resolve(db);
    };

    req.onerror = () => {
      reject(normalizeDbError(req.error, 'Failed to open local garden database.'));
    };
  });
}

let writeQueue: Promise<void> = Promise.resolve();
function enqueueWrite<T>(task: () => Promise<T>): Promise<T> {
  const next = writeQueue.then(task, task);
  writeQueue = next.then(
    () => undefined,
    () => undefined
  );
  return next;
}

export async function listCreations(): Promise<SavedCreation[]> {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    let items: SavedCreation[] = [];
    let blobRecords: BlobRecord[] = [];
    const tx = db.transaction([STORE_CREATIONS, STORE_BLOBS], 'readonly');
    const cReq = tx.objectStore(STORE_CREATIONS).getAll();
    const bReq = tx.objectStore(STORE_BLOBS).getAll();

    cReq.onsuccess = () => {
      items = ((cReq.result as SavedCreation[]) || []).slice();
    };
    bReq.onsuccess = () => {
      blobRecords = ((bReq.result as BlobRecord[]) || []).slice();
    };

    tx.oncomplete = () => {
      db.close();
      const blobMap = new Map<string, Blob>();
      blobRecords.forEach((br) => blobMap.set(br.key, br.blob));

      const hydrated = items.map((item) => {
        const thumbBlob = blobMap.get(`${item.id}:thumb`);
        const srcBlob = blobMap.get(`${item.id}:source`);
        const fullBlob = blobMap.get(`${item.id}:full`);
        const next: SavedCreation = {
          ...item,
          hasFullResBlob: Boolean(fullBlob) || item.hasFullResBlob,
        };
        if (thumbBlob) {
          next.thumbnailDataUrl = URL.createObjectURL(thumbBlob);
        }
        if (srcBlob && next.portraitState) {
          next.portraitState = {
            ...next.portraitState,
            imageDataUrl: URL.createObjectURL(srcBlob),
          };
        }
        return next;
      });
      hydrated.sort((a, b) => b.updatedAt - a.updatedAt);
      resolve(hydrated);
    };

    tx.onabort = () => {
      db.close();
      reject(normalizeDbError(tx.error || cReq.error, 'Failed to read saved creations.'));
    };
    tx.onerror = () => {
      db.close();
      reject(normalizeDbError(tx.error || cReq.error, 'Failed to read saved creations.'));
    };
  });
}

export function saveCreation(creation: SavedCreation, blobs?: CreationBlobs): Promise<void> {
  return enqueueWrite(async () => {
    const db = await openDb();
    return new Promise<void>((resolve, reject) => {
      const tx = db.transaction([STORE_CREATIONS, STORE_BLOBS], 'readwrite');
      const cStore = tx.objectStore(STORE_CREATIONS);
      const bStore = tx.objectStore(STORE_BLOBS);

      // Avoid storing huge Base64 strings in metadata when Blobs are provided
      const cleanMeta: SavedCreation = {
        ...creation,
        thumbnailDataUrl: blobs?.thumbnailBlob ? '' : creation.thumbnailDataUrl,
        hasFullResBlob: Boolean(blobs?.fullResBlob) || creation.hasFullResBlob,
        portraitState:
          blobs?.sourceBlob && creation.portraitState
            ? { ...creation.portraitState, imageDataUrl: '' }
            : creation.portraitState,
      };

      cStore.put(cleanMeta);

      if (blobs?.thumbnailBlob) {
        bStore.put({ key: `${creation.id}:thumb`, creationId: creation.id, blob: blobs.thumbnailBlob });
      }
      if (blobs?.sourceBlob) {
        bStore.put({ key: `${creation.id}:source`, creationId: creation.id, blob: blobs.sourceBlob });
      }
      if (blobs?.fullResBlob) {
        bStore.put({ key: `${creation.id}:full`, creationId: creation.id, blob: blobs.fullResBlob });
      }

      tx.oncomplete = () => {
        db.close();
        resolve();
      };
      tx.onabort = () => {
        db.close();
        reject(normalizeDbError(tx.error, 'Failed to save creation locally.'));
      };
      tx.onerror = () => {
        db.close();
        reject(normalizeDbError(tx.error, 'Failed to save creation locally.'));
      };
    });
  });
}

export function duplicateCreation(id: string): Promise<SavedCreation> {
  return enqueueWrite(async () => {
    const db = await openDb();
    return new Promise<SavedCreation>((resolve, reject) => {
      const tx = db.transaction([STORE_CREATIONS, STORE_BLOBS], 'readwrite');
      const cStore = tx.objectStore(STORE_CREATIONS);
      const bStore = tx.objectStore(STORE_BLOBS);
      const getReq = cStore.get(id);
      const bIndex = bStore.index('creationId').getAll(id);

      let created: SavedCreation | null = null;

      tx.oncomplete = () => {
        db.close();
        if (created) resolve(created);
        else reject(new Error('Creation not found.'));
      };

      getReq.onsuccess = () => {
        const orig = getReq.result as SavedCreation | undefined;
        if (!orig) return;
        const newId = `${orig.kind}-${Date.now()}`;
        const now = Date.now();
        created = {
          ...orig,
          id: newId,
          title: `${orig.title} (Copy)`.slice(0, 40),
          createdAt: now,
          updatedAt: now,
        };
        cStore.put(created);
      };

      bIndex.onsuccess = () => {
        const rows = (bIndex.result as BlobRecord[]) || [];
        if (!created) return;
        rows.forEach((row) => {
          const suffix = row.key.split(':').pop() || 'thumb';
          bStore.put({
            key: `${created!.id}:${suffix}`,
            creationId: created!.id,
            blob: row.blob,
          });
        });
      };

      tx.onabort = () => {
        db.close();
        reject(normalizeDbError(tx.error, 'Failed to duplicate creation.'));
      };
      tx.onerror = () => {
        db.close();
        reject(normalizeDbError(tx.error, 'Failed to duplicate creation.'));
      };
    });
  });
}

export async function getCreationFullBlob(id: string): Promise<Blob | null> {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_BLOBS, 'readonly');
    const req = tx.objectStore(STORE_BLOBS).get(`${id}:full`);
    let blob: Blob | null = null;
    req.onsuccess = () => {
      const rec = req.result as BlobRecord | undefined;
      blob = rec?.blob ?? null;
    };
    tx.oncomplete = () => {
      db.close();
      resolve(blob);
    };
    tx.onabort = () => {
      db.close();
      reject(normalizeDbError(tx.error, 'Failed to read full-resolution artwork.'));
    };
    tx.onerror = () => {
      db.close();
      reject(normalizeDbError(tx.error, 'Failed to read full-resolution artwork.'));
    };
  });
}

export function deleteCreation(id: string): Promise<void> {
  return enqueueWrite(async () => {
    const db = await openDb();
    return new Promise<void>((resolve, reject) => {
      const tx = db.transaction([STORE_CREATIONS, STORE_BLOBS], 'readwrite');
      tx.objectStore(STORE_CREATIONS).delete(id);
      const bStore = tx.objectStore(STORE_BLOBS);
      const keysReq = bStore.index('creationId').getAllKeys(id);
      keysReq.onsuccess = () => {
        const keys = (keysReq.result as IDBValidKey[]) || [];
        keys.forEach((k) => bStore.delete(k));
      };

      tx.oncomplete = () => {
        db.close();
        resolve();
      };
      tx.onabort = () => {
        db.close();
        reject(normalizeDbError(tx.error, 'Failed to delete creation.'));
      };
      tx.onerror = () => {
        db.close();
        reject(normalizeDbError(tx.error, 'Failed to delete creation.'));
      };
    });
  });
}

export function clearAllCreations(): Promise<void> {
  return enqueueWrite(async () => {
    const db = await openDb();
    return new Promise<void>((resolve, reject) => {
      const tx = db.transaction([STORE_CREATIONS, STORE_BLOBS], 'readwrite');
      tx.objectStore(STORE_CREATIONS).clear();
      tx.objectStore(STORE_BLOBS).clear();

      tx.oncomplete = () => {
        db.close();
        resolve();
      };
      tx.onabort = () => {
        db.close();
        reject(normalizeDbError(tx.error, 'Failed to clear local library.'));
      };
      tx.onerror = () => {
        db.close();
        reject(normalizeDbError(tx.error, 'Failed to clear local library.'));
      };
    });
  });
}

export type LibraryFilterKind = 'all' | 'garden' | 'portrait' | 'poster';
export type LibrarySortOrder = 'newest' | 'oldest' | 'title';

export function filterAndSortCreations(
  items: SavedCreation[],
  query: string,
  filterKind: LibraryFilterKind,
  sortOrder: LibrarySortOrder
): SavedCreation[] {
  const q = query.trim().toLowerCase();
  const filtered = items.filter((item) => {
    if (filterKind !== 'all' && item.kind !== filterKind) return false;
    if (!q) return true;
    return (
      item.title.toLowerCase().includes(q) ||
      item.text.toLowerCase().includes(q) ||
      item.kind.toLowerCase().includes(q)
    );
  });

  const sorted = [...filtered];
  if (sortOrder === 'oldest') {
    sorted.sort((a, b) => a.createdAt - b.createdAt);
  } else if (sortOrder === 'title') {
    sorted.sort((a, b) => a.title.localeCompare(b.title));
  } else {
    sorted.sort((a, b) => b.updatedAt - a.updatedAt);
  }
  return sorted;
}
