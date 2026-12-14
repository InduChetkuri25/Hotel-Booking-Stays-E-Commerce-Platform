import { readFileSync, writeFileSync, readdirSync } from "node:fs";
const modules = [
  "@fontsource-variable/dm-sans",
  "@fontsource-variable/newsreader",
  "react",
  "react-dom",
  "react-router",
  "react-router-dom",
  "lucide-react",
  "recharts",
  "react-hook-form",
  "@hookform/resolvers",
  "zod",
  "sql.js",
  "d3-geo",
  "d3-array",
  "topojson-client",
  "world-atlas",
  "socket.io-client",
  "@reduxjs/toolkit",
  "redux",
  "react-redux",
  "tailwindcss",
];
const notices = modules.map((name) => {
  const root = "node_modules/" + name;
  const file = readdirSync(root).find((f) =>
    /^licen[cs]e(\.txt|\.md)?$/i.test(f),
  );
  if (!file) throw Error("Missing license for " + name);
  return name + "\n" + readFileSync(root + "/" + file, "utf8");
});
writeFileSync("dist-demo/NOTICE.txt", notices.join("\n\n"));
writeFileSync("dist-demo/.nojekyll", "");
