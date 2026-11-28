import { PlayEventSchema, uuidv7, type PlayEvent } from "@oap/domain";

/**
 * On-device record store (IndexedDB). Each play is written in one transaction together with the
 * per-installation sequence counter, before the next play starts (spec §5).
 */
const DB_NAME = "oap";
const DB_VERSION = 1;

function open(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains("plays")) db.createObjectStore("plays", { keyPath: "event_id" });
      if (!db.objectStoreNames.contains("meta")) db.createObjectStore("meta");
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

let dbPromise: Promise<IDBDatabase> | null = null;
const db = () => (dbPromise ??= open());

function reqP<T>(r: IDBRequest<T>): Promise<T> {
  return new Promise((res, rej) => {
    r.onsuccess = () => res(r.result);
    r.onerror = () => rej(r.error);
  });
}

/** Random id generated once per installation; not a hardware identifier. */
export async function getInstallationId(): Promise<string> {
  const d = await db();
  const tx = d.transaction("meta", "readwrite");
  const store = tx.objectStore("meta");
  let id = (await reqP(store.get("installation_id"))) as string | undefined;
  if (!id) {
    id = uuidv7();
    store.put(id, "installation_id");
  }
  await new Promise<void>((res, rej) => {
    tx.oncomplete = () => res();
    tx.onerror = () => rej(tx.error);
  });
  return id;
}

/** Validate and save one play, assigning the next sequence number atomically. */
export async function savePlay(event: Omit<PlayEvent, "sequence">): Promise<PlayEvent> {
  const d = await db();
  const tx = d.transaction(["plays", "meta"], "readwrite");
  const meta = tx.objectStore("meta");
  const current = ((await reqP(meta.get("sequence"))) as number | undefined) ?? -1;
  const full = PlayEventSchema.parse({ ...event, sequence: current + 1 });
  meta.put(full.sequence, "sequence");
  tx.objectStore("plays").put(full);
  await new Promise<void>((res, rej) => {
    tx.oncomplete = () => res();
    tx.onerror = () => rej(tx.error);
    tx.onabort = () => rej(tx.error ?? new Error("transaction aborted"));
  });
  return full;
}

export async function countPlays(): Promise<number> {
  const d = await db();
  return reqP(d.transaction("plays").objectStore("plays").count());
}

export async function requestPersistentStorage(): Promise<boolean> {
  try {
    return (await navigator.storage?.persist?.()) ?? false;
  } catch {
    return false;
  }
}
