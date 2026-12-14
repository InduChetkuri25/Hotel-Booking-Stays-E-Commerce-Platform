import sharp from "sharp";
import { check } from "./common.js";
export async function storeImage(buffer, key, db, property) {
  let bytes;
  try {
    const image = sharp(buffer, { limitInputPixels: 25000000 });
    check(["jpeg", "png", "webp"].includes((await image.metadata()).format));
    bytes = await image
      .rotate()
      .resize(1600, 1200, { fit: "inside", withoutEnlargement: true })
      .webp()
      .toBuffer();
  } catch {
    check(false, "Use a valid JPEG, PNG or WebP under 25 megapixels", 400);
  }
  await db.query(
    "INSERT INTO property_images VALUES (?,?,?)",
    key,
    property,
    "/images/" + key + ".webp",
  );
  await db.query(
    "INSERT INTO image_files VALUES (?,?)",
    key,
    bytes.toString("base64"),
  );
}
