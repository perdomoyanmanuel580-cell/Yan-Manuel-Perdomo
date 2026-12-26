import type { CommentItem, CreatorProfile, NodeKeyBundle, VideoPost } from '../types/nodo';

const DB_NAME = 'nodo-decentralized-v1';
const DB_VERSION = 1;

const STORE_BLOBS = 'video_blobs';
const STORE_POSTS = 'posts';
const STORE_COMMENTS = 'comments';
const STORE_META = 'meta';

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);

    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_BLOBS)) {
        db.createObjectStore(STORE_BLOBS);
      }
      if (!db.objectStoreNames.contains(STORE_POSTS)) {
        db.createObjectStore(STORE_POSTS, { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains(STORE_COMMENTS)) {
        const store = db.createObjectStore(STORE_COMMENTS, { keyPath: 'id' });
        store.createIndex('by_video', 'videoId', { unique: false });
      }
      if (!db.objectStoreNames.contains(STORE_META)) {
        db.createObjectStore(STORE_META);
      }
    };

    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

function txDone(tx: IDBTransaction): Promise<void> {
  return new Promise((resolve, reject) => {
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error);
  });
}

export async function saveVideoBlob(key: string, blob: Blob): Promise<void> {
  const db = await openDb();
  const tx = db.transaction(STORE_BLOBS, 'readwrite');
  tx.objectStore(STORE_BLOBS).put(blob, key);
  await txDone(tx);
  db.close();
}

export async function getVideoBlob(key: string): Promise<Blob | null> {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_BLOBS, 'readonly');
    const req = tx.objectStore(STORE_BLOBS).get(key);
    req.onsuccess = () => {
      db.close();
      resolve((req.result as Blob) ?? null);
    };
    req.onerror = () => {
      db.close();
      reject(req.error);
    };
  });
}

export async function deleteVideoBlob(key: string): Promise<void> {
  const db = await openDb();
  const tx = db.transaction(STORE_BLOBS, 'readwrite');
  tx.objectStore(STORE_BLOBS).delete(key);
  await txDone(tx);
  db.close();
}

export async function loadAllPosts(): Promise<VideoPost[]> {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_POSTS, 'readonly');
    const req = tx.objectStore(STORE_POSTS).getAll();
    req.onsuccess = () => {
      db.close();
      const items = (req.result as VideoPost[]) || [];
      items.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
      resolve(items);
    };
    req.onerror = () => {
      db.close();
      reject(req.error);
    };
  });
}

export async function putPost(post: VideoPost): Promise<void> {
  const db = await openDb();
  const tx = db.transaction(STORE_POSTS, 'readwrite');
  tx.objectStore(STORE_POSTS).put(post);
  await txDone(tx);
  db.close();
}

export async function deletePostById(id: string): Promise<void> {
  const db = await openDb();
  const tx = db.transaction(STORE_POSTS, 'readwrite');
  tx.objectStore(STORE_POSTS).delete(id);
  await txDone(tx);
  db.close();
}

export async function loadAllComments(): Promise<CommentItem[]> {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_COMMENTS, 'readonly');
    const req = tx.objectStore(STORE_COMMENTS).getAll();
    req.onsuccess = () => {
      db.close();
      const items = (req.result as CommentItem[]) || [];
      items.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
      resolve(items);
    };
    req.onerror = () => {
      db.close();
      reject(req.error);
    };
  });
}

export async function putComment(comment: CommentItem): Promise<void> {
  const db = await openDb();
  const tx = db.transaction(STORE_COMMENTS, 'readwrite');
  tx.objectStore(STORE_COMMENTS).put(comment);
  await txDone(tx);
  db.close();
}

export async function getMeta<T>(key: string): Promise<T | null> {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_META, 'readonly');
    const req = tx.objectStore(STORE_META).get(key);
    req.onsuccess = () => {
      db.close();
      resolve((req.result as T) ?? null);
    };
    req.onerror = () => {
      db.close();
      reject(req.error);
    };
  });
}

export async function setMeta<T>(key: string, value: T): Promise<void> {
  const db = await openDb();
  const tx = db.transaction(STORE_META, 'readwrite');
  tx.objectStore(STORE_META).put(value, key);
  await txDone(tx);
  db.close();
}

export async function estimateStorageUsage(): Promise<{ usedBytes: number; quotaBytes: number } | null> {
  if (!navigator.storage || !navigator.storage.estimate) return null;
  try {
    const estimate = await navigator.storage.estimate();
    return {
      usedBytes: estimate.usage ?? 0,
      quotaBytes: estimate.quota ?? 0,
    };
  } catch {
    return null;
  }
}

export interface HydratedMeta {
  profile: CreatorProfile | null;
  keys: NodeKeyBundle | null;
  likedIds: string[];
  savedIds: string[];
  followingIds: string[];
  mutedKeywords: string[];
}

export async function hydrateNodeMeta(): Promise<HydratedMeta> {
  const [profile, keys, likedIds, savedIds, followingIds, mutedKeywords] = await Promise.all([
    getMeta<CreatorProfile>('profile'),
    getMeta<NodeKeyBundle>('keys'),
    getMeta<string[]>('likedIds'),
    getMeta<string[]>('savedIds'),
    getMeta<string[]>('followingIds'),
    getMeta<string[]>('mutedKeywords'),
  ]);
  return {
    profile,
    keys,
    likedIds: likedIds ?? [],
    savedIds: savedIds ?? [],
    followingIds: followingIds ?? [],
    mutedKeywords: mutedKeywords ?? [],
  };
}
