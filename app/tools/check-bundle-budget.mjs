/*
 * Entry-chunk budget. Games already split into per-game chunks, so the entry
 * must stay small: Firebase, GSAP and Phaser belong behind their own chunks.
 *
 *   node tools/check-bundle-budget.mjs
 *
 * Runs after `vite build`; fails the build when the budget is exceeded.
 */
import { readdirSync, statSync } from "node:fs";
import { join } from "node:path";

const ENTRY_BUDGET = 250 * 1024;
const assets = join(process.cwd(), "dist", "assets");

const entries = readdirSync(assets)
  .filter((file) => /^index-.*\.js$/.test(file))
  .map((file) => ({ file, size: statSync(join(assets, file)).size }))
  .sort((a, b) => b.size - a.size);

if (entries.length === 0) {
  console.error("[bundle] no entry chunk found in dist/assets - did the build run?");
  process.exit(1);
}

const [entry] = entries;
if (entry.size > ENTRY_BUDGET) {
  console.error(
    `[bundle] entry ${entry.file} is ${(entry.size / 1024).toFixed(1)} kB, budget is ${(ENTRY_BUDGET / 1024).toFixed(0)} kB.`,
  );
  console.error("[bundle] lazy-load the new module or raise the budget deliberately.");
  process.exit(1);
}

console.log(`[bundle] entry ${entry.file}: ${(entry.size / 1024).toFixed(1)} kB (budget ${(ENTRY_BUDGET / 1024).toFixed(0)} kB)`);
