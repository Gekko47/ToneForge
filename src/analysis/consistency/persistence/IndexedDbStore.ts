/**
 * IndexedDB `ConsistencyStore` (R7, original §30).
 *
 * The production store. One object store keyed by document revision, holding
 * ciphertext only — the same `ConsistencyStoreRecord` the memory double holds.
 * The logical tables of §30 are the audit record's fields, not separate object
 * stores: the engine reads and writes a whole revision at a time, so a single
 * store keyed by revision is the shape the access pattern actually has.
 *
 * A host without IndexedDB (jsdom, an old WebView) gets a clear error rather
 * than a silent no-op, so the caller can fall back to `MemoryStore` knowingly.
 */

import {
  ConsistencyStoreRecordSchema,
  type ConsistencyStore,
  type ConsistencyStoreRecord,
} from "../contracts";
import { isExpired } from "./audit";

const DB_NAME = "toneforge-consistency";
const STORE_NAME = "revisions";
const DB_VERSION = 1;

function indexedDb(): IDBFactory {
  const factory = globalThis.indexedDB;
  if (factory === undefined) {
    throw new Error("IndexedDB is not available in this environment.");
  }
  return factory;
}

function request<T>(req: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error ?? new Error("IndexedDB request failed."));
  });
}

function reasonOf(error: unknown, fallback: string): Error {
  if (error instanceof Error) return error;
  if (typeof error === "object" && error !== null && "message" in error) {
    const message = (error as { message?: unknown }).message;
    if (typeof message === "string") return new Error(message);
  }
  return new Error(fallback);
}

export class IndexedDbStore implements ConsistencyStore {
  readonly name = "indexedDb" as const;
  private db: Promise<IDBDatabase> | null = null;

  private open(): Promise<IDBDatabase> {
    if (this.db !== null) return this.db;
    this.db = new Promise((resolve, reject) => {
      const req = indexedDb().open(DB_NAME, DB_VERSION);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(STORE_NAME)) {
          db.createObjectStore(STORE_NAME, { keyPath: "revision" });
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error ?? new Error("IndexedDB open failed."));
    });
    return this.db;
  }

  private async tx<T>(mode: IDBTransactionMode, run: (store: IDBObjectStore) => IDBRequest<T>) {
    const db = await this.open();
    const transaction = db.transaction(STORE_NAME, mode);
    const result = request(run(transaction.objectStore(STORE_NAME)));
    // Resolve only after the transaction commits, not when the request succeeds.
    // A request can succeed before the transaction commits; resolving early would
    // let a caller read a value that has not yet been persisted.
    await new Promise<void>((resolve, reject) => {
      transaction.oncomplete = () => resolve();
      transaction.onerror = () =>
        reject(transaction.error ?? new Error("IndexedDB transaction failed."));
      transaction.onabort = () =>
        reject(transaction.error ?? new Error("IndexedDB transaction aborted."));
    });
    return result;
  }

  async load(revision: string): Promise<ConsistencyStoreRecord | null> {
    const raw = await this.tx<unknown>("readonly", (store) => store.get(revision));
    if (raw === undefined) return null;
    // Parse on read: a record written by an older schema must not reach the
    // engine as a shape it did not expect.
    return ConsistencyStoreRecordSchema.parse(raw);
  }

  async save(record: ConsistencyStoreRecord): Promise<void> {
    const parsed = ConsistencyStoreRecordSchema.parse(record);
    await this.tx("readwrite", (store) => store.put(parsed));
  }

  async remove(revision: string): Promise<void> {
    await this.tx("readwrite", (store) => store.delete(revision));
  }

  async wipeExpired(nowIso: string): Promise<number> {
    const db = await this.open();
    // Keep the entire wipe in a single transaction: getAll/getAllKeys + delete
    // must not yield to the event loop, or the transaction auto-commits and the
    // deletes fail with TransactionInactiveError. Resolve only after the
    // transaction completes; an abort or error rejects.
    return new Promise((resolve, reject) => {
      const transaction = db.transaction(STORE_NAME, "readwrite");
      const store = transaction.objectStore(STORE_NAME);
      let removed = 0;
      let settled = false;
      const fail = (error: unknown): void => {
        if (settled) return;
        settled = true;
        reject(reasonOf(error, "IndexedDB wipe failed."));
      };
      transaction.oncomplete = () => {
        if (settled) return;
        settled = true;
        resolve(removed);
      };
      transaction.onerror = () =>
        fail(transaction.error ?? new Error("IndexedDB transaction failed."));
      transaction.onabort = () =>
        fail(transaction.error ?? new Error("IndexedDB transaction aborted."));

      const valuesReq = store.getAll();
      const keysReq = store.getAllKeys();
      let values: unknown[] | null = null;
      let keys: IDBValidKey[] | null = null;

      const deleteExpiredIfReady = (): void => {
        if (values === null || keys === null) return;
        values.forEach((raw, index) => {
          const key = keys?.[index];
          if (key === undefined) return;
          const parsed = ConsistencyStoreRecordSchema.safeParse(raw);
          // Malformed or obsolete records are treated as expired: the store
          // cannot prove them current, and the safe failure is a wipe.
          if (parsed.success && !isExpired(parsed.data.updatedAt, nowIso)) return;
          const deleteReq = store.delete(key);
          deleteReq.onerror = () => fail(deleteReq.error ?? new Error("IndexedDB delete failed."));
          removed += 1;
        });
      };

      valuesReq.onsuccess = () => {
        values = valuesReq.result as unknown[];
        deleteExpiredIfReady();
      };
      keysReq.onsuccess = () => {
        keys = keysReq.result;
        deleteExpiredIfReady();
      };
      valuesReq.onerror = () => fail(valuesReq.error ?? new Error("IndexedDB getAll failed."));
      keysReq.onerror = () => fail(keysReq.error ?? new Error("IndexedDB getAllKeys failed."));
    });
  }
}
