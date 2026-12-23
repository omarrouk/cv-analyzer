const DATABASE = 'cv-analyzer';
const STORE = 'saved-cvs';
const RECORD = 'current';

function openDatabase(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DATABASE, 1);
    request.onupgradeneeded = () => request.result.createObjectStore(STORE);
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

export async function readSavedCv(): Promise<string | null> {
  const db = await openDatabase();
  try {
    return await new Promise((resolve, reject) => {
      const request = db.transaction(STORE).objectStore(STORE).get(RECORD);
      request.onsuccess = () => resolve(typeof request.result === 'string' ? request.result : null);
      request.onerror = () => reject(request.error);
    });
  } finally {
    db.close();
  }
}

export async function updateSavedCv(expected: string | null, next: string | null): Promise<boolean> {
  const db = await openDatabase();
  try {
    return await new Promise((resolve, reject) => {
      const transaction = db.transaction(STORE, 'readwrite');
      const store = transaction.objectStore(STORE);
      const previous = store.get(RECORD);
      let changed = false;
      previous.onsuccess = () => {
        const current = typeof previous.result === 'string' ? previous.result : null;
        if (current !== expected) return;
        if (next === null) store.delete(RECORD);
        else store.put(next, RECORD);
        changed = true;
      };
      transaction.oncomplete = () => resolve(changed);
      transaction.onabort = () => reject(transaction.error ?? new Error('Could not update the saved CV.'));
    });
  } finally {
    db.close();
  }
}
