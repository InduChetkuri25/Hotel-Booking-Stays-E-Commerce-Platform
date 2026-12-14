export async function storeImage(file, key, db, property) {
  if (
    !file ||
    file.size > 5 * 1024 * 1024 ||
    !["image/png", "image/jpeg", "image/webp"].includes(file.type)
  )
    throw Error("Choose a PNG, JPEG or WebP up to 5 MB.");
  const bitmap = await createImageBitmap(file);
  const canvas = document.createElement("canvas");
  const scale = Math.min(640 / bitmap.width, 480 / bitmap.height, 1);
  canvas.width = bitmap.width * scale;
  canvas.height = bitmap.height * scale;
  canvas.getContext("2d").drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  await db.query(
    "INSERT INTO property_images VALUES (?,?,?)",
    key,
    property,
    canvas.toDataURL("image/webp", 0.7),
  );
}
