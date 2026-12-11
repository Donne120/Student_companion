/**
 * The unsent message in the chat box, kept until the student sends or
 * deletes it, so a refresh (or closing the tab) does not lose a long paste
 * or a pasted picture.
 *
 * - Text goes in localStorage: it is written synchronously, so the last
 *   keystroke before a refresh is never lost.
 * - Attached files go in IndexedDB, which can hold pictures and documents
 *   (up to the 25 MB the chat box allows) where localStorage cannot.
 *
 * Each draft belongs to one account and one chat, like the saved chats.
 * Storage can be missing or full (private windows, strict settings); every
 * call then quietly does nothing and the chat box works as before.
 */

const TEXT_PREFIX = "sc-draft:";
const DB_NAME = "sc-drafts";
const STORE = "files";

export const draftKeyFor = (uid: string, conversationId: string) => `${uid || "guest"}:${conversationId}`;

export const loadDraftText = (key: string): string => {
  try {
    return localStorage.getItem(TEXT_PREFIX + key) ?? "";
  } catch {
    return "";
  }
};

export const saveDraftText = (key: string, text: string): void => {
  try {
    if (text) localStorage.setItem(TEXT_PREFIX + key, text);
    else localStorage.removeItem(TEXT_PREFIX + key);
  } catch {
    /* storage full or blocked: the draft just isn't kept */
  }
};

interface StoredFile {
  name: string;
  type: string;
  lastModified: number;
  blob: Blob;
}

let dbPromise: Promise<IDBDatabase> | null = null;

const openDb = (): Promise<IDBDatabase> => {
  if (!dbPromise) {
    dbPromise = new Promise<IDBDatabase>((resolve, reject) => {
      const req = indexedDB.open(DB_NAME, 1);
      req.onupgradeneeded = () => req.result.createObjectStore(STORE);
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    }).catch((err) => {
      dbPromise = null; // try again next time
      throw err;
    });
  }
  return dbPromise;
};

const run = async <T>(mode: IDBTransactionMode, op: (store: IDBObjectStore) => IDBRequest<T>): Promise<T> => {
  const db = await openDb();
  return new Promise<T>((resolve, reject) => {
    const tx = db.transaction(STORE, mode);
    const req = op(tx.objectStore(STORE));
    tx.oncomplete = () => resolve(req.result);
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error);
  });
};

export const loadDraftFiles = async (key: string): Promise<File[]> => {
  try {
    const stored = (await run<StoredFile[] | undefined>("readonly", (s) => s.get(key))) ?? [];
    return stored.map((f) => new File([f.blob], f.name, { type: f.type, lastModified: f.lastModified }));
  } catch {
    return [];
  }
};

export const saveDraftFiles = async (key: string, files: File[]): Promise<void> => {
  try {
    if (files.length === 0) {
      await run("readwrite", (s) => s.delete(key));
      return;
    }
    const stored: StoredFile[] = files.map((f) => ({
      name: f.name,
      type: f.type,
      lastModified: f.lastModified,
      blob: f.slice(0, f.size, f.type),
    }));
    await run("readwrite", (s) => s.put(stored, key));
  } catch {
    /* IndexedDB unavailable or full: the files just aren't kept */
  }
};
