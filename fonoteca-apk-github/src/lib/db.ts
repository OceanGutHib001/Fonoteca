import { Playlist, Track } from '../types/music';

const DB_NAME = 'fonoteca_local_library';
const DB_VERSION = 1;

const STORES = {
  TRACKS: 'tracks',
  BLOBS: 'audioBlobs',
  PLAYLISTS: 'playlists',
} as const;

let dbPromise: Promise<IDBDatabase> | null = null;

function openDB(): Promise<IDBDatabase> {
  if (dbPromise) return dbPromise;

  dbPromise = new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, DB_VERSION);

    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(STORES.TRACKS)) {
        const trackStore = db.createObjectStore(STORES.TRACKS, { keyPath: 'id' });
        trackStore.createIndex('addedAt', 'addedAt', { unique: false });
      }
      if (!db.objectStoreNames.contains(STORES.BLOBS)) {
        db.createObjectStore(STORES.BLOBS);
      }
      if (!db.objectStoreNames.contains(STORES.PLAYLISTS)) {
        db.createObjectStore(STORES.PLAYLISTS, { keyPath: 'id' });
      }
    };

    request.onsuccess = () => resolve(request.result);
    request.onerror = () => {
      dbPromise = null;
      reject(request.error);
    };
  });

  return dbPromise;
}

export async function getAllTracks(): Promise<Track[]> {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORES.TRACKS, 'readonly');
    const store = tx.objectStore(STORES.TRACKS);
    const req = store.getAll();
    req.onsuccess = () => resolve((req.result as Track[]) || []);
    req.onerror = () => reject(req.error);
  });
}

export async function saveTrackWithBlob(track: Track, blob: Blob): Promise<void> {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction([STORES.TRACKS, STORES.BLOBS], 'readwrite');
    tx.objectStore(STORES.TRACKS).put(track);
    tx.objectStore(STORES.BLOBS).put(blob, track.id);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export async function updateTrackRecord(track: Track): Promise<void> {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORES.TRACKS, 'readwrite');
    tx.objectStore(STORES.TRACKS).put(track);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export async function deleteTrackRecord(trackId: string): Promise<void> {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction([STORES.TRACKS, STORES.BLOBS], 'readwrite');
    tx.objectStore(STORES.TRACKS).delete(trackId);
    tx.objectStore(STORES.BLOBS).delete(trackId);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export async function getAudioBlob(trackId: string): Promise<Blob | undefined> {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORES.BLOBS, 'readonly');
    const req = tx.objectStore(STORES.BLOBS).get(trackId);
    req.onsuccess = () => resolve(req.result as Blob | undefined);
    req.onerror = () => reject(req.error);
  });
}

export async function getAllPlaylists(): Promise<Playlist[]> {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORES.PLAYLISTS, 'readonly');
    const req = tx.objectStore(STORES.PLAYLISTS).getAll();
    req.onsuccess = () => resolve((req.result as Playlist[]) || []);
    req.onerror = () => reject(req.error);
  });
}

export async function savePlaylistRecord(playlist: Playlist): Promise<void> {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORES.PLAYLISTS, 'readwrite');
    tx.objectStore(STORES.PLAYLISTS).put(playlist);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export async function deletePlaylistRecord(playlistId: string): Promise<void> {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORES.PLAYLISTS, 'readwrite');
    tx.objectStore(STORES.PLAYLISTS).delete(playlistId);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export async function clearAllLibrary(): Promise<void> {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction([STORES.TRACKS, STORES.BLOBS, STORES.PLAYLISTS], 'readwrite');
    tx.objectStore(STORES.TRACKS).clear();
    tx.objectStore(STORES.BLOBS).clear();
    tx.objectStore(STORES.PLAYLISTS).clear();
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export async function getStorageQuota(): Promise<{ usage: number; quota: number } | null> {
  if (typeof navigator !== 'undefined' && navigator.storage && navigator.storage.estimate) {
    try {
      const estimate = await navigator.storage.estimate();
      return {
        usage: estimate.usage ?? 0,
        quota: estimate.quota ?? 0,
      };
    } catch {
      return null;
    }
  }
  return null;
}
