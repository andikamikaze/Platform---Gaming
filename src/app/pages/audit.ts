import { GAMES } from "../../data/games.generated";
import type { GameEntry } from "../../data/types";
import { h } from "../dom";
import { pageHeading } from "../components/ui";
import { AUDIT_LEVELS } from "../audit/levels";
import { checkCampaign, loadCampaign, type CampaignCheck } from "../audit/campaign-check";
import { checkMainMenu, checkMountedPreview, logicOutcome } from "../audit/check-runner";
import { applyLevelOverride, restoreGameStorage, type StorageSnapshot } from "../audit/level-storage";
import { createAuditLog, formatLogLine, type AuditLogger } from "../audit/logger";
import { probeOutcome } from "../audit/outcome";
import { PreviewPool } from "../audit/preview-pool";
import { auditResultsStore } from "../audit/results";
import { sessionHintsFor } from "../audit/schemas";
import {
  summarizeLevels,
  type AuditLogFn,
  type AuditLogLine,
  type CheckOutcome,
  type LevelAuditResult,
} from "../audit/types";
import type { GamePreview } from "../game-preview";
import { navigate } from "../router";
import type { Page } from "./types";
import "../audit/audit.css";

/** Concurrent live previews; each one is a Phaser instance. */
const MAX_PREVIEWS = 6;
/** Win/lose probes are bounded; most games resolve a round well inside this. */
const OUTCOME_BUDGET_MS = 10_000;
/** Losses often need a bit longer than wins (idle play, timers, incoming enemies). */
const LOSE_BUDGET_MS = 25_000;

interface CardRefs {
  game: GameEntry;
  card: HTMLElement;
  previewBox: HTMLElement;
  levelSelect: HTMLSelectElement;
  previewButton: HTMLButtonElement;
  runButton: HTMLButtonElement;
  menu: HTMLElement;
  win: HTMLElement;
  lose: HTMLElement;
  logEl: HTMLElement;
  logHead: HTMLElement;
  copyLog: HTMLButtonElement;
  badge: HTMLElement;
  logic: HTMLElement;
  ui: HTMLElement;
  gameplay: HTMLElement;
  detail: HTMLElement;
}

function statusClass(status: string | undefined): string {
  return status && status !== "none" ? status : "none";
}

function chipText(outcome: CheckOutcome | undefined): string {
  if (!outcome) return "belum";
  return outcome.status === "pass" ? "pass" : outcome.status === "fail" ? "fail" : "skip";
}

function skipOutcome(detail: string): CheckOutcome {
  return { status: "skip", detail };
}

function mergeLevels(previous: readonly LevelAuditResult[], fresh: readonly LevelAuditResult[]): LevelAuditResult[] {
  const byLevel = new Map(previous.map((entry) => [entry.level, entry]));
  for (const entry of fresh) byLevel.set(entry.level, entry);
  return [...byLevel.values()].sort((a, b) => a.level - b.level);
}

function levelLabel(level: number): string {
  return level === 101 ? "101 (endless)" : String(level);
}

/**
 * Dev-only audit workspace: one library card per game with an inline preview,
 * a live log and logic/UI/gameplay/win/lose checks. Not linked from the sidebar.
 */
export function createAuditPage(): Page {
  const pool = new PreviewPool({ max: MAX_PREVIEWS });
  const cards = new Map<string, CardRefs>();
  const visible = new Set<string>();
  const snapshots = new Map<string, StorageSnapshot>();
  const mountedLevels = new Map<string, number>();
  const levels = new Map<string, number>();
  const busy = new Set<string>();
  const campaignChecks = new Map<string, CampaignCheck | null>();
  let autoPreview = true;
  let runningAll = false;
  let sweeping = false;
  let stopRequested = false;
  let destroyed = false;

  const levelFor = (id: string): number => levels.get(id) ?? 1;

  /* ----------------------------- toolbar ------------------------------ */

  const search = h("input", {
    class: "input",
    type: "search",
    placeholder: `Cari dari ${GAMES.length} game...`,
    "aria-label": "Cari game",
  });
  const categorySelect = h("select", { class: "input", "aria-label": "Filter kategori" });
  const statusSelect = h("select", { class: "input", "aria-label": "Filter status" });
  const menuSelect = h("select", { class: "input", "aria-label": "Filter main menu" });
  const viewSelect = h(
    "select",
    { class: "input", "aria-label": "Tampilan audit" },
    h("option", { value: "list", text: "Tampilan: List" }),
    h("option", { value: "grid", text: "Tampilan: Grid" }),
  );
  const autoToggle = h("input", { type: "checkbox", checked: true, id: "auditAutoPreview" });
  const runAllButton = h("button", { class: "button button-primary", type: "button" }, "Run logic checks (all)");
  const runMountedButton = h("button", { class: "button", type: "button" }, "Run mounted checks (filtered)");
  const stopButton = h("button", { class: "button button-danger", type: "button", disabled: true }, "Stop");
  const exportButton = h("button", { class: "button", type: "button" }, "Export report");
  const clearButton = h("button", { class: "button", type: "button" }, "Clear results");
  const progress = h("p", { class: "audit-progress" });
  const counts = h("span", { class: "audit-count" });

  const categories = [...new Set(GAMES.map((game) => game.category))].sort();
  categorySelect.append(h("option", { value: "all", text: "Semua kategori" }));
  for (const category of categories) categorySelect.append(h("option", { value: category, text: category }));

  for (const [value, label] of [
    ["all", "Semua status"],
    ["pass", "Pass"],
    ["partial", "Partial"],
    ["fail", "Fail"],
    ["none", "Belum dicek"],
  ] as const) {
    statusSelect.append(h("option", { value, text: label }));
  }

  for (const [value, label] of [
    ["all", "Semua menu"],
    ["pass", "Menu: ada"],
    ["fail", "Menu: tidak ada"],
    ["none", "Menu: belum"],
  ] as const) {
    menuSelect.append(h("option", { value, text: label }));
  }

  search.addEventListener("input", () => applyFilter());
  categorySelect.addEventListener("change", () => applyFilter());
  statusSelect.addEventListener("change", () => applyFilter());
  menuSelect.addEventListener("change", () => applyFilter());
  viewSelect.addEventListener("change", () => setView(viewSelect.value));
  autoToggle.addEventListener("change", () => {
    autoPreview = autoToggle.checked;
    if (!autoPreview) {
      for (const id of [...visible]) releasePreview(id);
    } else {
      void syncPreviews();
    }
  });
  runAllButton.addEventListener("click", () => void runLogicAll());
  runMountedButton.addEventListener("click", () => void runMountedAll());
  stopButton.addEventListener("click", () => {
    stopRequested = true;
    stopButton.disabled = true;
    progress.textContent = "Menghentikan setelah check yang sedang berjalan...";
  });
  exportButton.addEventListener("click", exportReport);
  clearButton.addEventListener("click", () => {
    auditResultsStore.getState().clear();
    for (const refs of cards.values()) renderCardResult(refs);
    renderSummary();
  });

  /* ------------------------------ cards ------------------------------- */

  function createCard(game: GameEntry): HTMLElement {
    const levelSelect = h(
      "select",
      { class: "audit-level-select", "aria-label": `Level untuk ${game.name}` },
      ...AUDIT_LEVELS.map((level) => h("option", { value: String(level), text: levelLabel(level) })),
    );
    const previewButton = h("button", { class: "button audit-small", type: "button" }, "Preview");
    const runButton = h("button", { class: "button audit-small", type: "button" }, "Run checks");
    const openButton = h("button", { class: "button audit-small", type: "button" }, "Open full");
    const previewBox = h("div", { class: "audit-preview" });
    const badge = h("span", { class: "audit-badge audit-badge-none", text: "none" });
    const menu = h("span", { class: "audit-check audit-check-none", text: "menu: belum" });
    const logic = h("span", { class: "audit-check audit-check-none", text: "logic: belum" });
    const ui = h("span", { class: "audit-check audit-check-none", text: "ui: belum" });
    const gameplay = h("span", { class: "audit-check audit-check-none", text: "gameplay: belum" });
    const win = h("span", { class: "audit-check audit-check-none", text: "win: belum" });
    const lose = h("span", { class: "audit-check audit-check-none", text: "lose: belum" });
    const logEl = h("pre", { class: "audit-card-log", hidden: true });
    const copyLog = h("button", { class: "audit-log-copy", type: "button" }, "Copy");
    const logHead = h("div", { class: "audit-log-head", hidden: true }, h("span", { text: "Output log" }), copyLog);
    const detail = h("p", { class: "audit-card-detail" });

    copyLog.addEventListener("click", () => {
      void navigator.clipboard?.writeText(logEl.textContent ?? "");
    });

    const card = h(
      "article",
      { class: "audit-card", "data-game-id": game.id },
      h(
        "header",
        { class: "audit-card-head" },
        h(
          "div",
          { class: "audit-card-title" },
          h("strong", { text: game.name }),
          h("span", { text: `${game.catLabel} · ${game.id}` }),
        ),
        badge,
      ),
      h("div", { class: "audit-card-controls" }, levelSelect, previewButton, runButton, openButton),
      previewBox,
      h("div", { class: "audit-card-checks" }, menu, logic, ui, gameplay, win, lose),
      logHead,
      logEl,
      detail,
    );

    const refs: CardRefs = {
      game,
      card,
      previewBox,
      levelSelect,
      previewButton,
      runButton,
      menu,
      win,
      lose,
      logEl,
      logHead,
      copyLog,
      badge,
      logic,
      ui,
      gameplay,
      detail,
    };
    cards.set(game.id, refs);

    levelSelect.addEventListener("change", () => {
      levels.set(game.id, Number(levelSelect.value));
      if (pool.has(game.id) && mountedLevels.get(game.id) !== levelFor(game.id)) {
        releasePreview(game.id);
        void syncPreviews();
      }
      renderCardResult(refs);
    });
    previewButton.addEventListener("click", () => {
      if (pool.has(game.id) || pool.isPending(game.id)) {
        releasePreview(game.id);
        void syncPreviews();
        return;
      }
      if (!pool.hasCapacity()) {
        detail.textContent = `Slot preview penuh (${MAX_PREVIEWS}). Hentikan salah satu preview dulu.`;
        return;
      }
      void mountPreview(game.id, { evict: true });
    });
    runButton.addEventListener("click", () => void runChecks(game.id));
    openButton.addEventListener("click", () => navigate(`/play/${game.id}`));

    renderCardResult(refs);
    updateControls(refs);
    return card;
  }

  /* ----------------------------- results ------------------------------ */

  function paint(node: HTMLElement, label: string, outcome: CheckOutcome | undefined): void {
    node.className = `audit-check audit-check-${outcome?.status ?? "none"}`;
    node.textContent = `${label}: ${chipText(outcome)}`;
    node.title = outcome?.detail ?? "Belum dijalankan";
  }

  function renderLog(refs: CardRefs, lines: readonly AuditLogLine[]): void {
    refs.logEl.hidden = lines.length === 0;
    refs.logHead.hidden = lines.length === 0;
    refs.logEl.textContent = lines.map(formatLogLine).join("\n");
    refs.logEl.scrollTop = refs.logEl.scrollHeight;
  }

  function renderCardResult(refs: CardRefs): void {
    const result = auditResultsStore.getState().results[refs.game.id];
    const level = levelFor(refs.game.id);
    const entry = result?.levels.find((item) => item.level === level);
    const status = result?.status ?? "none";

    refs.badge.className = `audit-badge audit-badge-${statusClass(status)}`;
    refs.badge.textContent = status;

    paint(refs.menu, "menu", entry?.menu);
    paint(refs.logic, "logic", entry?.logic);
    paint(refs.ui, "ui", entry?.ui);
    paint(refs.gameplay, "gameplay", entry?.gameplay);
    paint(refs.win, "win", entry?.win);
    paint(refs.lose, "lose", entry?.lose);

    const details = [entry?.menu, entry?.logic, entry?.ui, entry?.gameplay, entry?.win, entry?.lose]
      .filter((outcome): outcome is CheckOutcome => Boolean(outcome) && outcome?.status !== "skip")
      .map((outcome) => outcome.detail)
      .filter(Boolean);
    refs.detail.textContent = details.length ? `Level ${level}: ${details.join(" · ")}` : "";
    renderLog(refs, entry?.log ?? []);
  }

  function storeLevelResult(game: GameEntry, entry: LevelAuditResult): void {
    const previous = auditResultsStore.getState().results[game.id];
    const merged = mergeLevels(previous?.levels ?? [], [entry]);
    auditResultsStore.getState().setResult({
      id: game.id,
      name: game.name,
      at: Date.now(),
      levels: merged,
      status: summarizeLevels(merged),
    });
  }

  function renderSummary(): void {
    const results = auditResultsStore.getState().results;
    const tally = { pass: 0, partial: 0, fail: 0, none: 0 };
    const menuTally = { pass: 0, fail: 0, none: 0 };
    for (const game of GAMES) {
      const result = results[game.id];
      const status = result?.status ?? "none";
      tally[status === "pass" || status === "partial" || status === "fail" ? status : "none"] += 1;
      const menu = result?.levels.find((item) => item.menu)?.menu?.status;
      if (menu === "pass") menuTally.pass += 1;
      else if (menu === "fail") menuTally.fail += 1;
      else menuTally.none += 1;
    }
    counts.textContent =
      `${tally.pass} pass · ${tally.partial} partial · ${tally.fail} fail · ${tally.none} belum` +
      ` · menu ${menuTally.pass} ada · ${menuTally.fail} tidak · ${menuTally.none} belum`;
  }

  /* --------------------------- preview lifecycle ----------------------- */

  function restorePreviewStorage(id: string): void {
    const snapshot = snapshots.get(id);
    if (!snapshot) return;
    restoreGameStorage(window.localStorage, snapshot);
    snapshots.delete(id);
  }

  async function mountPreview(id: string, options: { evict?: boolean } = {}): Promise<GamePreview | null> {
    const refs = cards.get(id);
    if (!refs || destroyed) return null;

    if (pool.has(id)) {
      if (mountedLevels.get(id) === levelFor(id)) return pool.acquire(id, refs.previewBox);
      releasePreview(id);
    }
    if (!pool.hasCapacity()) {
      if (!options.evict) return null;
      freePreviewSlot(id);
      if (!pool.hasCapacity()) return null;
    }

    restorePreviewStorage(id);
    const level = levelFor(id);
    const hints = await sessionHintsFor(id);
    snapshots.set(id, applyLevelOverride(window.localStorage, id, level, { schema: hints.schema, fields: hints.progressFields }));
    mountedLevels.set(id, level);

    const preview = await pool.acquire(id, refs.previewBox);
    if (!preview || destroyed) {
      restorePreviewStorage(id);
      return null;
    }
    updateControls(refs);
    return preview;
  }

  function releasePreview(id: string): void {
    pool.release(id);
    restorePreviewStorage(id);
    mountedLevels.delete(id);
    const refs = cards.get(id);
    if (refs) updateControls(refs);
  }

  /** Frees one slot for a user-requested preview, preferring off-screen cards. */
  function freePreviewSlot(exceptId: string): void {
    if (pool.hasCapacity()) return;
    const candidates = pool
      .previews()
      .map((preview) => preview.id)
      .filter((id) => id !== exceptId);
    const victim = candidates.find((id) => !visible.has(id)) ?? candidates[0];
    if (victim) releasePreview(victim);
  }

  async function syncPreviews(): Promise<void> {
    if (!autoPreview || destroyed) return;
    for (const id of [...visible]) {
      if (!visible.has(id) || destroyed) continue;
      if (!pool.hasCapacity()) break;
      if (pool.has(id) || pool.isPending(id)) continue;
      await mountPreview(id);
      if (!visible.has(id)) releasePreview(id);
    }
  }

  function updateControls(refs: CardRefs): void {
    const locked = busy.has(refs.game.id) || runningAll || sweeping;
    const mounted = pool.has(refs.game.id);
    refs.previewButton.textContent = mounted ? "Stop" : "Preview";
    refs.previewButton.disabled = locked;
    refs.runButton.disabled = locked;
    refs.levelSelect.disabled = locked;
  }

  function updateAllControls(): void {
    for (const refs of cards.values()) updateControls(refs);
    stopButton.disabled = !(runningAll || sweeping);
  }

  /* ------------------------------ checks ------------------------------ */

  async function campaignCheckFor(id: string): Promise<CampaignCheck | null> {
    if (campaignChecks.has(id)) return campaignChecks.get(id) ?? null;
    const campaign = await loadCampaign(id);
    const check = campaign ? checkCampaign(campaign, AUDIT_LEVELS) : null;
    campaignChecks.set(id, check);
    return check;
  }

  async function runChecks(id: string): Promise<void> {
    const refs = cards.get(id);
    if (!refs || busy.has(id) || destroyed) return;
    busy.add(id);
    updateControls(refs);

    // Isolate the run: other mounted previews would receive the global
    // keyboard events the probes dispatch and could advance their own state.
    for (const preview of pool.previews()) releasePreview(preview.id);
    // Remount at the selected level so a drifted auto-preview cannot skew it.
    releasePreview(id);

    const logger: AuditLogger = createAuditLog();
    const log: AuditLogFn = (scope, text, status) => {
      logger.add(scope, text, status);
      renderLog(refs, logger.lines);
    };

    try {
      const preview = await mountPreview(id, { evict: true });
      if (!preview) {
        log("mount", "tidak bisa mount preview (slot penuh atau game gagal dimuat)", "fail");
        return;
      }
      const level = levelFor(id);
      log("mount", `preview siap · level ${level}`);

      const menu = checkMainMenu(preview);
      log("menu", menu.detail, menu.status);
      preview.start();

      const check = await campaignCheckFor(id);
      const logic = logicOutcome(check, level);
      log("logic", logic.detail, logic.status);

      const { ui, gameplay } = await checkMountedPreview(preview, level, log);

      let win: CheckOutcome;
      let lose: CheckOutcome;
      if (level === 1) {
        const winProbe = await probeOutcome(preview, { kind: "win", budgetMs: OUTCOME_BUDGET_MS, log });
        const loseProbe = await probeOutcome(preview, { kind: "lose", budgetMs: LOSE_BUDGET_MS, log });
        win = winProbe.outcome;
        lose = loseProbe.outcome;
        // A terminal state reached by the other probe still proves that path.
        if (winProbe.detected === "lose" && lose.status === "skip") {
          lose = { status: "pass", detail: "terdeteksi saat probe win", ms: lose.ms };
          log("lose", "dikreditkan dari probe win", "pass");
        }
        if (loseProbe.detected === "win" && win.status === "skip") {
          win = { status: "pass", detail: "terdeteksi saat probe lose", ms: win.ms };
          log("win", "dikreditkan dari probe lose", "pass");
        }
      } else {
        win = skipOutcome("probe menang/kalah hanya di level 1");
        lose = skipOutcome("probe menang/kalah hanya di level 1");
        log("win", "probe menang/kalah hanya di level 1", "skip");
      }

      storeLevelResult(refs.game, { level, menu, logic, ui, gameplay, win, lose, log: [...logger.lines] });
      renderCardResult(refs);
      renderSummary();
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      log("error", message, "fail");
      storeLevelResult(refs.game, {
        level: levelFor(id),
        menu: skipOutcome("dibatalkan"),
        logic: { status: "skip", detail: "tidak dijalankan" },
        ui: { status: "fail", detail: message },
        gameplay: { status: "fail", detail: "mount gagal" },
        win: skipOutcome("dibatalkan"),
        lose: skipOutcome("dibatalkan"),
        log: [...logger.lines],
      });
      renderCardResult(refs);
      renderSummary();
    } finally {
      busy.delete(id);
      updateControls(refs);
      void syncPreviews();
    }
  }

  async function runLogicAll(): Promise<void> {
    if (runningAll) return;
    runningAll = true;
    stopRequested = false;
    updateAllControls();
    try {
      for (const [index, game] of GAMES.entries()) {
        if (stopRequested || destroyed) break;
        progress.textContent = `Logic ${index + 1}/${GAMES.length}: ${game.name}`;
        const check = await campaignCheckFor(game.id);
        const campaignLine = {
          at: Date.now(),
          scope: "logic" as const,
          text: check ? `campaign · ${check.staticLevels} level statis` : "levels.ts tidak mengekspor campaign",
          ...(check ? {} : { status: "skip" as const }),
        };
        for (const level of AUDIT_LEVELS) {
          const previous = auditResultsStore
            .getState()
            .results[game.id]?.levels.find((entry) => entry.level === level);
          const outcome = logicOutcome(check, level);
          storeLevelResult(game, {
            level,
            menu: previous?.menu ?? { status: "skip", detail: "belum dijalankan" },
            logic: outcome,
            ui: previous?.ui ?? { status: "skip", detail: "belum dijalankan" },
            gameplay: previous?.gameplay ?? { status: "skip", detail: "belum dijalankan" },
            win: previous?.win,
            lose: previous?.lose,
            log: [
              campaignLine,
              { at: Date.now(), scope: "logic", status: outcome.status, text: `level ${level}: ${outcome.detail}` },
            ],
          });
        }
        const refs = cards.get(game.id);
        if (refs) renderCardResult(refs);
        renderSummary();
        await new Promise((resolve) => setTimeout(resolve, 0));
      }
      progress.textContent = stopRequested ? "Logic checks dihentikan." : "Logic checks selesai.";
    } finally {
      runningAll = false;
      updateAllControls();
    }
  }

  async function runMountedAll(): Promise<void> {
    if (sweeping || runningAll) return;
    sweeping = true;
    stopRequested = false;
    const previousAuto = autoPreview;
    autoPreview = false;
    for (const id of [...visible]) releasePreview(id);
    updateAllControls();
    try {
      const targets = [...cards.values()].filter((refs) => !refs.card.hidden);
      for (const [index, refs] of targets.entries()) {
        if (stopRequested || destroyed) break;
        progress.textContent = `Mounted ${index + 1}/${targets.length}: ${refs.game.name}`;
        await runChecks(refs.game.id);
        // Free the slot so later cards can mount; the observer remounts visible ones later.
        releasePreview(refs.game.id);
        await new Promise((resolve) => setTimeout(resolve, 80));
      }
      progress.textContent = stopRequested ? "Mounted checks dihentikan." : "Mounted checks selesai.";
    } finally {
      sweeping = false;
      autoPreview = previousAuto;
      updateAllControls();
      void syncPreviews();
    }
  }

  function exportReport(): void {
    const results = auditResultsStore.getState().results;
    const games = GAMES.map((game) => {
      const result = results[game.id];
      return result
        ? { id: game.id, name: game.name, status: result.status, at: result.at, levels: result.levels }
        : { id: game.id, name: game.name, status: "none" };
    }).filter((entry) => entry.status !== "none");
    const payload = { exportedAt: new Date().toISOString(), games };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const anchor = h("a", { href: url, download: `audit-${Date.now()}.json` });
    document.body.append(anchor);
    anchor.click();
    anchor.remove();
    URL.revokeObjectURL(url);
    progress.textContent = `Report ${games.length} game diunduh.`;
  }

  /* ------------------------------ filters ----------------------------- */

  function matches(game: GameEntry): boolean {
    const query = search.value.trim().toLowerCase();
    if (query) {
      const haystack = `${game.name} ${game.id} ${game.category} ${game.catLabel} ${game.description}`.toLowerCase();
      if (!haystack.includes(query)) return false;
    }
    if (categorySelect.value !== "all" && game.category !== categorySelect.value) return false;
    const status = auditResultsStore.getState().results[game.id]?.status ?? "none";
    if (statusSelect.value !== "all" && status !== statusSelect.value) return false;
    if (menuSelect.value !== "all") {
      const entry = auditResultsStore
        .getState()
        .results[game.id]?.levels.find((item) => item.level === levelFor(game.id));
      const raw = entry?.menu?.status;
      const menuStatus = raw === "pass" || raw === "fail" ? raw : "none";
      if (menuStatus !== menuSelect.value) return false;
    }
    return true;
  }

  function applyFilter(): void {
    for (const refs of cards.values()) {
      const show = matches(refs.game);
      refs.card.hidden = !show;
      if (!show) {
        visible.delete(refs.game.id);
        releasePreview(refs.game.id);
      }
    }
    void syncPreviews();
  }

  /* ------------------------------- build ------------------------------ */

  const grid = h("div", { class: "audit-card-grid is-list" });
  for (const game of GAMES) grid.append(createCard(game));

  function setView(view: string): void {
    grid.classList.toggle("is-list", view === "list");
  }

  const observer = new IntersectionObserver(
    (entries) => {
      let changed = false;
      for (const entry of entries) {
        const id = (entry.target as HTMLElement).dataset.gameId;
        if (!id) continue;
        if (entry.isIntersecting && !visible.has(id)) {
          visible.add(id);
          changed = true;
        } else if (!entry.isIntersecting && visible.delete(id)) {
          releasePreview(id);
          changed = true;
        }
      }
      if (changed) void syncPreviews();
    },
    { rootMargin: "150px 0px" },
  );
  for (const refs of cards.values()) observer.observe(refs.card);

  // Occluded tabs throttle RAF; keep idle previews moving.
  const lastFrames = new Map<string, number>();
  const pumpTimer = window.setInterval(() => {
    for (const preview of pool.previews()) {
      const diagnostics = preview.host.getDiagnostics();
      if (!diagnostics) continue;
      if (lastFrames.get(preview.id) === diagnostics.frame) preview.host.pump(1);
      lastFrames.set(preview.id, preview.host.getDiagnostics()?.frame ?? diagnostics.frame);
    }
  }, 300);

  const unsubscribe = auditResultsStore.subscribe(() => renderSummary());
  renderSummary();

  const toolbar = h(
    "div",
    { class: "audit-card-toolbar" },
    search,
    categorySelect,
    statusSelect,
    menuSelect,
    viewSelect,
    h("label", { class: "audit-auto-toggle", for: "auditAutoPreview" }, autoToggle, "Auto preview"),
    runAllButton,
    runMountedButton,
    stopButton,
    exportButton,
    clearButton,
    counts,
  );

  const el = h(
    "section",
    { class: "page-view audit-page" },
    pageHeading(
      "DEV TOOLS",
      "Game Audit",
      "Preview setiap game langsung dari card library, jalankan cek logic/UI/gameplay, dan uji jalur menang/kalah. Log output tampil di tiap card.",
    ),
    toolbar,
    progress,
    grid,
  );

  return {
    el,
    destroy() {
      destroyed = true;
      stopRequested = true;
      observer.disconnect();
      window.clearInterval(pumpTimer);
      unsubscribe();
      pool.releaseAll();
      for (const id of [...snapshots.keys()]) restorePreviewStorage(id);
      cards.clear();
    },
  };
}
