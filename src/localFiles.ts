const DB = 'nexus-local-files';
const STORE = 'files';
type StoredFile = { id: string; name: string; type: string; data: Blob; };
function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB, 1);
    request.onupgradeneeded = () => request.result.createObjectStore(STORE, { keyPath: 'id' });
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error || new Error('Could not open local file storage'));
  });
}
export async function saveLocalFile(id: string, file: File) {
  const db = await openDb();
  await new Promise<void>((resolve, reject) => {
    const transaction = db.transaction(STORE, 'readwrite');
    transaction.objectStore(STORE).put({ id, name: file.name, type: file.type, data: file } satisfies StoredFile);
    transaction.oncomplete = () => resolve(); transaction.onerror = () => reject(transaction.error);
  });
  db.close();
}
export async function loadLocalFile(id: string): Promise<File | null> {
  const db = await openDb();
  const item = await new Promise<StoredFile | undefined>((resolve, reject) => {
    const request = db.transaction(STORE, 'readonly').objectStore(STORE).get(id);
    request.onsuccess = () => resolve(request.result as StoredFile | undefined); request.onerror = () => reject(request.error);
  });
  db.close();
  return item ? new File([item.data], item.name, { type: item.type }) : null;
}
export async function removeLocalFile(id: string) {
  const db = await openDb();
  await new Promise<void>((resolve, reject) => { const request = db.transaction(STORE, 'readwrite').objectStore(STORE).delete(id); request.onsuccess = () => resolve(); request.onerror = () => reject(request.error); });
  db.close();
}
