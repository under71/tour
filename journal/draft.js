// 쓰던 글과 올린 사진 기록을 휴대폰 브라우저(IndexedDB)에 보관한다. 끊겨도 다시 이어서 올릴 수 있다.
const DB = 'tour-journal', STORE = 'draft';
function open() {
  return new Promise((res, rej) => {
    const r = indexedDB.open(DB, 1);
    r.onupgradeneeded = () => r.result.createObjectStore(STORE);
    r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error);
  });
}
async function tx(mode, fn) {
  const db = await open();
  return new Promise((res, rej) => {
    const t = db.transaction(STORE, mode); const req = fn(t.objectStore(STORE));
    t.oncomplete = () => res(req?.result); t.onerror = () => rej(t.error);
  });
}
export function store(key) {
  return {
    load: () => tx('readonly', s => s.get(key)).then(v => v ?? null),
    save: v => tx('readwrite', s => s.put(v, key)),
    clear: () => tx('readwrite', s => s.delete(key))
  };
}
