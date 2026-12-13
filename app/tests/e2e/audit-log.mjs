/*
 * E2E for the audit workspace: runs mounted checks on the audit cards and
 * asserts the streamed output log.
 *
 *   BASE_URL=http://localhost:4173 node tests/e2e/audit-log.mjs
 *
 * Env:
 *   AUDIT_GAMES=snake,badminton   subset (default: every card)
 *   AUDIT_LEVEL=100              level to run (default 1)
 *   AUDIT_CARD_TIMEOUT=180000     per-card timeout in ms
 *   AUDIT_REPORT=<path>          JSON report (default: temp dir)
 */
import { writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { chromium } from "playwright-core";

const BASE = (process.env.BASE_URL ?? "http://localhost:4173").replace(/\/$/, "");
const EXE = process.env.CHROME_PATH;
const LEVEL = process.env.AUDIT_LEVEL ?? "1";
const ONLY = (process.env.AUDIT_GAMES ?? "")
  .split(",")
  .map((value) => value.trim())
  .filter(Boolean);
const CARD_TIMEOUT = Number(process.env.AUDIT_CARD_TIMEOUT ?? 180_000);
/** Optional slice, e.g. AUDIT_CHUNK=1/4 (keeps finished chunks when a run is cut). */
const CHUNK = process.env.AUDIT_CHUNK ?? "";
const REPORT =
  process.env.AUDIT_REPORT ??
  join(tmpdir(), `audit-report-${CHUNK.replace("/", "-") || "all"}-${Date.now()}.json`);

const log = (...args) => console.log("[e2e:audit]", ...args);

async function launch() {
  try {
    return await chromium.launch({ headless: true });
  } catch (error) {
    if (!EXE) throw error;
    return chromium.launch({ headless: true, executablePath: EXE });
  }
}

function problemsFor(entry) {
  const problems = [];
  if (!/\[logic:pass\]/.test(entry.log)) problems.push("logic bukan pass");
  if (!/\[ui:pass\]/.test(entry.log)) problems.push("ui bukan pass");
  if (!/\[gameplay:pass\]/.test(entry.log)) problems.push("gameplay bukan pass");
  if (/^\[error/m.test(entry.log)) problems.push("ada baris [error]");
  if (/\[ui:fail\]/.test(entry.log)) problems.push("ui fail");
  if (/\[gameplay:fail\]/.test(entry.log)) problems.push("gameplay fail");
  if (/\[win:fail\]/.test(entry.log)) problems.push("win fail");
  if (/\[lose:fail\]/.test(entry.log)) problems.push("lose fail");
  for (const message of entry.pageErrors) problems.push(`page error: ${message}`);
  return problems;
}

/** Timeouts and one-off chunk fetch errors are environment flakes, not game bugs. */
function isTransient(entry) {
  if (entry.problems.length === 0) return false;
  return entry.problems.every(
    (problem) =>
      /timeout/i.test(problem) ||
      /Failed to fetch dynamically imported module|net::ERR_FAILED/i.test(problem),
  );
}

const browser = await launch();
const context = await browser.newContext({ viewport: { width: 1440, height: 1000 } });
const page = await context.newPage();
let pageErrors = [];
page.on("pageerror", (error) => pageErrors.push(error.message));
page.on("console", (message) => {
  if (message.type() === "error") pageErrors.push(message.text());
});

/** Audit grid ready, auto-preview off so only the card under test mounts. */
async function ensureAuditReady() {
  await page.waitForSelector(".audit-card", { timeout: 30_000 });
  const auto = page.locator("#auditAutoPreview");
  if (await auto.isChecked()) await auto.uncheck();
}

async function checkCard(id) {
  pageErrors = [];
  const card = page.locator(`.audit-card[data-game-id="${id}"]`);
  await card.scrollIntoViewIfNeeded();
  const levelSelect = card.locator(".audit-level-select");
  if ((await levelSelect.inputValue()) !== LEVEL) await levelSelect.selectOption(LEVEL);

  const runButton = card.locator("button", { hasText: "Run checks" });
  let timeoutError = null;
  try {
    await runButton.click();
    await page.waitForFunction(
      (gameId) => {
        const node = document.querySelector(`.audit-card[data-game-id="${gameId}"]`);
        if (!node) return false;
        const text = node.querySelector(".audit-card-log")?.textContent ?? "";
        if (/\[lose:(pass|fail|skip)\]/.test(text)) return true;
        if (/\[mount:fail\]/.test(text)) return true;
        const run = [...node.querySelectorAll(".audit-card-controls button")].find((button) =>
          button.textContent?.includes("Run checks"),
        );
        return text.length > 0 && run instanceof HTMLButtonElement && !run.disabled;
      },
      id,
      { timeout: CARD_TIMEOUT },
    );
  } catch (error) {
    timeoutError = error instanceof Error ? error.message.split("\n")[0] : String(error);
  }
  // Let the run persist its final result before reading the card.
  await page.waitForTimeout(300);

  const entry = await card.evaluate((node) => ({
    id: node.dataset.gameId ?? "",
    badge: node.querySelector(".audit-badge")?.textContent ?? "",
    checks: [...node.querySelectorAll(".audit-check")].map((chip) => chip.textContent ?? ""),
    log: node.querySelector(".audit-card-log")?.textContent ?? "",
  }));
  entry.pageErrors = [...new Set(pageErrors)];
  if (timeoutError) entry.pageErrors.push(`timeout: ${timeoutError}`);
  entry.problems = problemsFor(entry);
  return entry;
}

const startedAt = new Date().toISOString();
const results = [];

try {
  await page.goto(`${BASE}/`, { waitUntil: "domcontentloaded" });
  await page.waitForSelector(".app-shell", { timeout: 20_000 });
  const welcome = page.locator("#welcomeNameInput");
  if (await welcome.isVisible().catch(() => false)) {
    await welcome.fill("E2E Audit");
    await page.getByRole("button", { name: "Start playing" }).click();
  }

  await page.goto(`${BASE}/#/audit`, { waitUntil: "domcontentloaded" });
  await ensureAuditReady();

  const allIds = await page.$$eval(".audit-card", (nodes) => nodes.map((node) => node.dataset.gameId));
  let targets = ONLY.length ? allIds.filter((id) => ONLY.includes(id)) : allIds;
  if (CHUNK) {
    const [index, total] = CHUNK.split("/").map(Number);
    const size = Math.ceil(targets.length / (total || 1));
    targets = targets.slice(((index || 1) - 1) * size, (index || 1) * size);
  }
  log(`${targets.length} game target · level ${LEVEL} · ${BASE}${CHUNK ? ` · chunk ${CHUNK}` : ""}`);

  for (const [index, id] of targets.entries()) {
    let entry = await checkCard(id);
    if (isTransient(entry)) {
      log(`${id}: flaky (${entry.problems.join("; ")}), retry sekali...`);
      await page.reload({ waitUntil: "domcontentloaded" });
      await ensureAuditReady();
      const retry = await checkCard(id);
      retry.attempts = 2;
      retry.firstAttemptProblems = entry.problems;
      entry = retry;
    }
    results.push(entry);

    const mark = entry.problems.length ? "FAIL" : "pass";
    log(`(${index + 1}/${targets.length}) ${id}: ${mark}${entry.problems.length ? ` - ${entry.problems.join("; ")}` : ""}`);
  }
} finally {
  await context.close();
  await browser.close();
}

const failed = results.filter((entry) => entry.problems.length > 0);
const report = {
  base: BASE,
  level: LEVEL,
  startedAt,
  finishedAt: new Date().toISOString(),
  total: results.length,
  passed: results.length - failed.length,
  failed: failed.length,
  results,
};
writeFileSync(REPORT, JSON.stringify(report, null, 2));

log(`selesai: ${report.passed}/${report.total} pass · ${report.failed} fail`);
log(`report: ${REPORT}`);
for (const entry of failed.slice(0, 20)) log(`  ${entry.id}: ${entry.problems.join("; ")}`);
process.exit(failed.length > 0 ? 1 : 0);
