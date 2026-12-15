// Web Locks serialize long-running sql.js operations. IndexedDB read/write
// transactions guarantee atomic updates even in browsers with no Web Locks.
export const tripsKey = "staynest.android.trips.1";
export const resetKey = "staynest.reset";
const generation = localStorage.getItem(resetKey);
let dbPromise;

function database() {
  if (!dbPromise)
    dbPromise = new Promise((resolve, reject) => {
      const request = indexedDB.open("staynest-device", 1);
      request.onupgradeneeded = () => request.result.createObjectStore("state");
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
  return dbPromise;
}

function assertCurrent() {
  if (generation !== localStorage.getItem(resetKey))
    throw Error("This device was reset in another tab. Reload to continue.");
}

export async function updateDevice(key, change) {
  const db = await database();
  return new Promise((resolve, reject) => {
    const tx = db.transaction("state", change ? "readwrite" : "readonly");
    const state = tx.objectStore("state");
    const req = state.get(key);
    let result;
    req.onsuccess = () => {
      try {
        assertCurrent();
        // Upgrade a 1.0/1.1 installation in place, retaining its old data until
        // the first successful transaction on this key.
        const old = req.result ?? localStorage.getItem(key);
        result = change ? change(old) : old;
        if (change) state.put(result, key);
      } catch (error) {
        tx.abort();
        reject(error);
      }
    };
    tx.oncomplete = () => {
      if (change && key === tripsKey) localStorage.removeItem(key);
      resolve(result);
    };
    tx.onabort = () => reject(tx.error || Error("Could not save device data."));
  });
}
export async function eraseDevice() {
  const db = await database();
  await new Promise((resolve, reject) => {
    const tx = db.transaction("state", "readwrite");
    tx.objectStore("state").clear();
    tx.oncomplete = resolve;
    tx.onabort = () => reject(tx.error);
  });
}
export function withDeviceLock(action) {
  const run = () => {
    assertCurrent();
    return action();
  };
  return navigator.locks ? navigator.locks.request(tripsKey, run) : run();
}
export function readList(raw) {
  try {
    const values = JSON.parse(raw || "[]");
    return Array.isArray(values)
      ? values.filter((id) => typeof id === "string")
      : [];
  } catch {
    return [];
  }
}
export const storedList = (key) => readList(localStorage.getItem(key));
export function editList(key, change) {
  return withDeviceLock(async () => {
    const raw = await updateDevice(key, (old) =>
      JSON.stringify(change(readList(old))),
    );
    // This small cache keeps initial paint and storage events synchronous.
    localStorage.setItem(key, raw);
    return readList(raw);
  });
}
