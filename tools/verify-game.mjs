#!/usr/bin/env node
/*
 * Per-game migration gate.
 *
 *   npm run verify:game -- <game-id> [--smoke] [--skip-typecheck]
 *
 * Checks:
 *   1. typecheck  -> tsc --noEmit
 *   2. tests      -> vitest run src/games/<id>
 *   3. levels     -> a levels.test.ts must exist in the game folder
 *   4. smoke      -> optional Playwright audit-page test (skipped when absent)
 *
 * Writes src/app/migration-status.generated.json so the audit page reflects
 * real results; agents never edit that file by hand.
 */
import { spawnSync } from "node:child_process";
import { existsSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

export const STATUS_FILE = "src/app/migration-status.generated.json";

export function parseArgs(argv) {
  const args = { id: "", smoke: false, skipTypecheck: false, write: true };
  for (const arg of argv) {
    if (arg === "--smoke") args.smoke = true;
    else if (arg === "--skip-typecheck") args.skipTypecheck = true;
    else if (arg === "--no-write") args.write = false;
    else if (!arg.startsWith("-") && !args.id) args.id = arg;
  }
  return args;
}

export function computeStatus(checks, requireSmoke = false) {
  const required = [checks.typecheck, checks.tests, checks.levels];
  if (requireSmoke) required.push(checks.smoke === true);
  return required.every(Boolean) ? "migrated" : "broken";
}

export function mergeStatus(existing, id, entry) {
  return { ...existing, [id]: entry };
}

function run(label, command, args, cwd) {
  console.log(`\n> ${label}: ${command} ${args.join(" ")}`);
  const result = spawnSync(command, args, {
    cwd,
    stdio: "inherit",
    shell: process.platform === "win32",
  });
  return result.status === 0;
}

function listFiles(directory) {
  return readdirSync(directory, { recursive: true }).map(String);
}

function main() {
  const { id, smoke, skipTypecheck, write } = parseArgs(process.argv.slice(2));
  if (!id) {
    console.error("Usage: npm run verify:game -- <game-id> [--smoke] [--skip-typecheck]");
    process.exit(1);
  }

  const appRoot = join(dirname(fileURLToPath(import.meta.url)), "..");
  const gameDir = join(appRoot, "src", "games", id);
  if (!existsSync(gameDir)) {
    console.error(`Game folder not found: src/games/${id}`);
    process.exit(1);
  }

  const relativeGameDir = `src/games/${id}`;
  const files = listFiles(gameDir);
  const hasTests = files.some((file) => /\.(test|spec)\.(ts|tsx|js|mjs)$/.test(file));
  const hasLevelTests = files.some((file) => /levels?\.(test|spec)\.(ts|tsx)$/i.test(file));

  const checks = {
    typecheck: skipTypecheck ? true : run("typecheck", "npx", ["tsc", "--noEmit"], appRoot),
    tests: hasTests
      ? run("tests", "npx", ["vitest", "run", relativeGameDir, "--passWithNoTests"], appRoot)
      : false,
    levels: hasLevelTests,
    smoke: null,
  };

  if (!hasTests) console.error(`\nNo test files found in ${relativeGameDir}.`);
  if (!hasLevelTests) {
    console.error(`\nMissing levels.test.ts in ${relativeGameDir}: every migrated game must validate its 100 levels + generator.`);
  }

  if (smoke) {
    const playwrightInstalled = existsSync(join(appRoot, "node_modules", "@playwright", "test"));
    if (!playwrightInstalled) {
      console.warn("\nSmoke test skipped: @playwright/test is not installed yet.");
    } else {
      checks.smoke = run("smoke", "npx", ["playwright", "test", `tests/smoke/${id}.spec.ts`], appRoot);
    }
  }

  const requireSmoke = smoke && checks.smoke !== null;
  const status = computeStatus(checks, requireSmoke);

  const statusPath = join(appRoot, STATUS_FILE);
  const existing = existsSync(statusPath) ? JSON.parse(readFileSync(statusPath, "utf8")) : {};
  const entry = { status, verifiedAt: new Date().toISOString(), checks };
  if (write) {
    writeFileSync(statusPath, `${JSON.stringify(mergeStatus(existing, id, entry), null, 2)}\n`, "utf8");
    console.log(`Status written to ${STATUS_FILE}`);
  } else {
    console.log("Dry run: status file not written.");
  }

  console.log(`\n${id}: ${status}`);
  process.exit(status === "migrated" ? 0 : 1);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main();
}
