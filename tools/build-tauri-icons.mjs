/*
 * Renders the Tauri bundle icons from public/favicon.svg.
 * The output is committed; rerun after changing the logo:
 *
 *   node tools/build-tauri-icons.mjs
 */
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { Resvg } from "@resvg/resvg-js";

const svg = readFileSync("public/favicon.svg", "utf8");
const outDir = join("src-tauri", "icons");
mkdirSync(outDir, { recursive: true });

function render(size) {
  return Buffer.from(new Resvg(svg, { fitTo: { mode: "width", value: size } }).render().asPng());
}

const pngTargets = [
  ["32x32.png", 32],
  ["128x128.png", 128],
  ["128x128@2x.png", 256],
  ["icon.png", 512],
];
for (const [file, size] of pngTargets) writeFileSync(join(outDir, file), render(size));

/** ICO container with PNG-compressed entries (Windows Vista+). */
function ico(entries) {
  const header = Buffer.alloc(6);
  header.writeUInt16LE(0, 0);
  header.writeUInt16LE(1, 2);
  header.writeUInt16LE(entries.length, 4);

  const directory = [];
  let offset = header.length + entries.length * 16;
  for (const { size, png } of entries) {
    const entry = Buffer.alloc(16);
    entry[0] = size >= 256 ? 0 : size;
    entry[1] = size >= 256 ? 0 : size;
    entry.writeUInt16LE(1, 4); // color planes
    entry.writeUInt16LE(32, 6); // bits per pixel
    entry.writeUInt32LE(png.length, 8);
    entry.writeUInt32LE(offset, 12);
    offset += png.length;
    directory.push(entry);
  }

  return Buffer.concat([header, ...directory, ...entries.map((entry) => entry.png)]);
}

const icoSizes = [16, 32, 48, 256];
writeFileSync(
  join(outDir, "icon.ico"),
  ico(icoSizes.map((size) => ({ size, png: render(size) }))),
);

console.log(`[tauri-icons] wrote ${pngTargets.length} PNG + icon.ico (${icoSizes.join(", ")}) to ${outDir}`);
