// Keep photo blobs off localStorage. Reviews are private to this installation.
const journal = new Promise((resolve, reject) => {
  const open = indexedDB.open("staynest-journal", 1);
  open.onupgradeneeded = () =>
    open.result.createObjectStore("reviews", { keyPath: "hotelId" });
  open.onerror = () => reject(open.error);
  open.onsuccess = () => resolve(open.result);
});
async function transaction(mode, action) {
  const db = await journal;
  return new Promise((resolve, reject) => {
    const tx = db.transaction("reviews", mode);
    const op = action(tx.objectStore("reviews"));
    tx.oncomplete = () => resolve(op.result);
    tx.onabort = () =>
      reject(Error("Storage unavailable. Free up space and try again."));
  });
}
export const reviewFor = (id) =>
  transaction("readonly", (store) => store.get(id));
export const reviewIndex = async () => {
  const db = await journal;
  return new Promise((resolve, reject) => {
    const cursor = db
      .transaction("reviews")
      .objectStore("reviews")
      .openCursor();
    const summary = {};
    cursor.onsuccess = () => {
      if (!cursor.result) {
        resolve(summary);
        return;
      }
      const { hotelId, stars, date, facts } = cursor.result.value;
      summary[hotelId] = { stars, date, facts };
      cursor.result.continue();
    };
    cursor.onerror = () => reject(cursor.error);
  });
};
export const saveReview = (data) =>
  transaction("readwrite", (store) => store.put(data));
export const removeReview = (id) =>
  transaction("readwrite", (store) => store.delete(id));
export const clearReviews = () =>
  transaction("readwrite", (store) => store.clear());
export async function photoData(file) {
  if (
    !file ||
    file.size > 8 * 1024 * 1024 ||
    !["image/png", "image/webp", "image/jpeg"].includes(file.type)
  )
    throw Error("Select a JPEG, WebP or PNG under 8 MB.");
  const bitmap = await createImageBitmap(file);
  try {
    const canvas = document.createElement("canvas");
    const scale = Math.min(1080 / bitmap.width, 1080 / bitmap.height, 1);
    canvas.width = Math.max(1, Math.round(bitmap.width * scale));
    canvas.height = Math.max(1, Math.round(bitmap.height * scale));
    canvas
      .getContext("2d")
      .drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    return canvas.toDataURL("image/webp", 0.82);
  } finally {
    bitmap.close();
  }
}
