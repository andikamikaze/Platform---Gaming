/*
 * Renders the PWA icons from public/favicon.svg. The PNGs are generated
 * (gitignored) and rebuilt by `npm run generate`.
 */
import { readFileSync, writeFileSync } from "node:fs";
import { Resvg } from "@resvg/resvg-js";

const svg = readFileSync("public/favicon.svg", "utf8");
const targets = [
  ["pwa-192.png", 192],
  ["pwa-512.png", 512],
  ["apple-touch-icon.png", 180],
];

for (const [file, size] of targets) {
  const png = new Resvg(svg, { fitTo: { mode: "width", value: size } }).render().asPng();
  writeFileSync(`public/${file}`, png);
  console.log(`[icons] ${file} ${size}x${size} (${png.length} bytes)`);
}
