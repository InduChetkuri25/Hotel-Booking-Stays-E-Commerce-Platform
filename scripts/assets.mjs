import sharp from "sharp";
import { mkdir, copyFile, stat } from "node:fs/promises";
// Encode the same full-resolution images once per clean build. Keep PNG source
// artwork and the upload fixtures outside the service worker cache and APK.
export async function prepareMedia() {
  const dest = ".staynest-media";
  await mkdir(dest, { recursive: true });
  await copyFile("public/favicon.svg", dest + "/favicon.svg");
  await Promise.all(
    ["city", "coast", "heritage", "hills", "munnar", "places", "stays"].map(
      async (name, i) => {
        const src = (i < 4 ? "src/phone/art/" : "public/") + name + ".png";
        const file = dest + "/" + name + ".webp";
        const existing = await stat(file).catch(() => null);
        if (!existing || existing.mtimeMs < (await stat(src)).mtimeMs)
          await sharp(src).webp({ quality: 84, effort: 4 }).toFile(file);
      },
    ),
  );
}
