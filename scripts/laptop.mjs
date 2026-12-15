// Assemble a self-contained PWA under the existing Pages site. No Android binaries,
// user data, server credentials or APIs are part of this distribution.
import { cpSync, readFileSync, writeFileSync, readdirSync } from "node:fs";
import { createHash } from "node:crypto";
import sharp from "sharp";
const target = "dist-demo/app";
cpSync("dist-android", target, { recursive: true });
const write = (name, content) => writeFileSync(target + "/" + name, content);
const logo = readFileSync("public/favicon.svg", "utf8")
  .replace(
    'viewBox="0 0 44 44"',
    'width="512" height="512" viewBox="-9 -9 62 62"',
  )
  .replace(
    "<path",
    '<rect x="-9" y="-9" width="62" height="62" fill="#fffcf6" stroke="none"/><path',
  );
const icons = [];
for (const size of [192, 512]) {
  const src = "icon-" + size + ".png";
  await sharp(Buffer.from(logo))
    .resize(size, size)
    .png()
    .toFile(target + "/" + src);
  icons.push({
    src,
    sizes: size + "x" + size,
    type: "image/png",
    purpose: "any maskable",
  });
}
write(
  "manifest.webmanifest",
  JSON.stringify(
    {
      id: "./",
      name: "StayNest India",
      short_name: "StayNest",
      description:
        "Explore hotels across India and compare views, amenities and meals.",
      lang: "en-IN",
      scope: "./",
      start_url: "./",
      display: "standalone",
      background_color: "#fcfbf7",
      theme_color: "#105646",
      icons,
    },
    null,
    2,
  ),
);
const html = readFileSync("dist-android/mobile.html", "utf8").replace(
  "<title>StayNest</title>",
  '<title>StayNest · Explore India</title><link rel="manifest" href="./manifest.webmanifest"><link rel="apple-touch-icon" href="./icon-192.png"><script defer src="./install.js"></script>',
);
write("index.html", html);
write("mobile.html", html);
write(
  "install.js",
  `if("serviceWorker" in navigator){
  navigator.serviceWorker.register("./sw.js",{scope:"./",updateViaCache:"none"}).catch(()=>console.warn("Offline mode unavailable"));
}`,
);
const files = readdirSync(target, { recursive: true, withFileTypes: true })
  .filter((d) => d.isFile() && d.name !== "sw.js")
  .map((d) => (d.parentPath + "/" + d.name).slice(target.length + 1))
  .sort();
const hash = createHash("sha256");
for (const f of files) hash.update(f).update(readFileSync(target + "/" + f));
write(
  "sw.js",
  `const prefix="staynest:"+self.registration.scope+":";
const version=prefix+"${hash.digest("hex").slice(0, 16)}";
const assets=${JSON.stringify(files)};
const base=self.registration.scope;
self.addEventListener("install",event=>{
  event.waitUntil(caches.open(version).then(cache=>cache.addAll(assets.map(f=>new Request(new URL(f,base),{cache:"reload"})))));
});
self.addEventListener("activate",event=>{
  event.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(k=>k.startsWith(prefix)&&k!==version).map(k=>caches.delete(k)))).then(()=>self.clients.claim()));
});
self.addEventListener("fetch",event=>{
 const request=event.request;
 if(request.method!=="GET"||!request.url.startsWith(base))return;
 const name=new URL(request.url).pathname.slice(new URL(base).pathname.length)||"index.html";
 if(!assets.includes(name))return;
 event.respondWith(caches.open(version).then(cache=>cache.match(new URL(name,base).href)).then(cached=>cached||fetch(request)));
});`,
);
writeFileSync("dist-demo/.nojekyll", "");
console.log("Built laptop app with " + files.length + " offline assets.");
