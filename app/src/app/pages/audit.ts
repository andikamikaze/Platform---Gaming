import gsap from "gsap";
import { auditFilterStore, type AuditStatusFilter } from "../../core/stores/audit";
import { prefersReducedMotion } from "../../core/stores/settings";
import { GAMES } from "../../data/games.generated";
import type { GameEntry } from "../../data/types";
import type { GamePreview } from "../game-preview";
import { h } from "../dom";
import { migrationStatus } from "../migration-status";
import { navigate } from "../router";
import { auditResultsStore } from "../audit/results";
import type { CheckOutcome, GameAuditResult, LevelAuditResult } from "../audit/types";
import { AUDIT_LEVELS } from "../audit/levels";
import { applyLevelOverride, restoreGameStorage } from "../audit/level-storage";
import type { Page } from "./types";

const STATUS_OPTIONS: Array<{ value: AuditStatusFilter; label: string }> = [
  { value: "all", label: "Semua status" },
  { value: "legacy", label: "Legacy" },
  { value: "migrated", label: "Migrated" },
  { value: "broken", label: "Broken" },
];

const CHECK_COLUMNS = ["logic", "ui", "gameplay"] as const;
type CheckColumn = (typeof CHECK_COLUMNS)[number];
const CHECK_LABELS: Record<CheckColumn, string> = { logic: "Logic", ui: "UI", gameplay: "Gameplay" };

export function createAuditPage(): Page {
  const categories = [...new Set(GAMES.map((game) => game.category))].sort();
  const filter = auditFilterStore.getState();

  let selectedId: string | null = null;
  let selectedLevel = 1;
  let preview: GamePreview | null = null;
  let previewSnapshot: { key: string; raw: string | null } | null = null;
  let manualToken = 0;
  let running = false;
  let stopRequested = false;
  let runToken = 0;
  let live: { id: string; levels: LevelAuditResult[] } | null = null;
  let destroyed = false;
  let pumpTimer: number | null = null;

  /* ---------------- toolbar ---------------- */
  const search = h("input", {
    class: "input",
    type: "search",
    placeholder: `Cari dari ${GAMES.length} game...`,
    value: filter.query,
    "aria-label": "Cari game",
  });
  search.addEventListener("input", () => auditFilterStore.getState().setQuery(search.value));

  const categorySelect = h(
    "select",
    { class: "input", "aria-label": "Filter kategori" },
    h("option", { value: "all", text: "Semua kategori" }),
    categories.map((category) => h("option", { value: category, text: category })),
  );
  categorySelect.value = filter.category;
  categorySelect.addEventListener("change", () => auditFilterStore.getState().setCategory(categorySelect.value));

  const statusSelect = h(
    "select",
    { class: "input", "aria-label": "Filter status migrasi" },
    STATUS_OPTIONS.map((option) => h("option", { value: option.value, text: option.label })),
  );
  statusSelect.value = filter.status;
  statusSelect.addEventListener("change", () =>
    auditFilterStore.getState().setStatus(statusSelect.value as AuditStatusFilter),
  );

  const resetButton = h(
    "button",
    { class: "button", type: "button", onclick: () => auditFilterStore.getState().reset() },
    "Reset filter",
  );

  const count = h("span", { class: "audit-count" });

  /* ---------------- workspace ---------------- */
  const listEl = h("div", { class: "audit-list" });
  const titleEl = h("h2", { class: "audit-game-title", text: "Pilih game" });
  const subEl = h("p", { class: "audit-game-sub", text: "Klik game di kiri untuk langsung memainkannya di sini." });
  const levelsEl = h("div", { class: "audit-levels" });
  const matrixEl = h("div", { class: "audit-matrix", text: "Belum ada hasil test." });
  const progressEl = h("p", { class: "audit-progress" });
  const stageEl = h("div", { class: "audit-stage" });

  const runButton = h("button", { class: "button", type: "button", onclick: () => void runSelected() }, "Run tests");
  const runAllButton = h(
    "button",
    { class: "button", type: "button", onclick: () => void runAll() },
    "Run all filtered",
  );
  const stopButton = h(
    "button",
    { class: "button danger", type: "button", onclick: () => requestStop() },
    "Stop",
  );
  const openButton = h(
    "button",
    { class: "button", type: "button", onclick: () => selectedId && navigate(`/play/${selectedId}`) },
    "Buka halaman penuh",
  );

  const workspace = h(
    "section",
    { class: "audit-workspace" },
    h(
      "header",
      { class: "audit-panel-head" },
      h("div", { class: "audit-panel-title" }, titleEl, subEl),
      h("div", { class: "audit-panel-actions" }, runButton, runAllButton, stopButton, openButton),
    ),
    levelsEl,
    matrixEl,
    progressEl,
    h("div", { class: "audit-game-frame" }, stageEl),
  );

  const layout = h(
    "div",
    { class: "audit-layout" },
    h("aside", { class: "audit-sidebar" }, listEl),
    workspace,
  );

  /* ---------------- list ---------------- */
  function filteredGames(): GameEntry[] {
    const state = auditFilterStore.getState();
    const query = state.query.trim().toLowerCase();
    return GAMES.filter((game) => {
      if (state.category !== "all" && game.category !== state.category) return false;
      if (state.status !== "all" && migrationStatus(game.id) !== state.status) return false;
      if (!query) return true;
      return (
        game.name.toLowerCase().includes(query) ||
        game.id.includes(query) ||
        game.description.toLowerCase().includes(query)
      );
    });
  }

  function renderList(): void {
    const state = auditFilterStore.getState();
    search.value = state.query;
    categorySelect.value = state.category;
    statusSelect.value = state.status;

    const games = filteredGames();
    count.textContent = `${games.length} / ${GAMES.length} game`;
    const results = auditResultsStore.getState().results;
    listEl.replaceChildren(
      ...games.map((game) => {
        const status = migrationStatus(game.id);
        const result = results[game.id];
        return h(
          "button",
          {
            class: `audit-row${selectedId === game.id ? " active" : ""}`,
            type: "button",
            disabled: running,
            "data-status": status,
            "data-game-id": game.id,
            onclick: () => void selectGame(game.id),
          },
          h("span", { class: `audit-row-dot audit-dot-${result?.status ?? "none"}` }),
          h(
            "span",
            { class: "audit-row-text" },
            h("strong", { text: game.name }),
            h("span", { text: `${game.catLabel} · ${status}` }),
          ),
          result ? h("span", { class: `audit-badge audit-badge-${result.status}`, text: result.status }) : null,
        );
      }),
    );
  }

  /* ---------------- selection + manual preview ---------------- */
  async function selectGame(id: string): Promise<void> {
    if (running) return;
    selectedId = id;
    selectedLevel = 1;
    renderList();
    renderWorkspace();
    await mountManual();
  }

  function selectedGame(): GameEntry | undefined {
    return GAMES.find((game) => game.id === selectedId);
  }

  async function mountManual(): Promise<void> {
    const game = selectedGame();
    if (!game) return;
    await unmountManual();
    const token = ++manualToken;

    if (migrationStatus(game.id) === "legacy") {
      stageEl.replaceChildren(
        h("p", {
          class: "audit-stage-note",
          text: `Belum dimigrasi ke app rewrite. Game masih legacy di Gaming/${game.id}.js, jadi belum bisa di-embed di sini.`,
        }),
      );
      return;
    }

    try {
      const { sessionHintsFor } = await import("../audit/schemas");
      const hints = await sessionHintsFor(game.id);
      previewSnapshot = applyLevelOverride(window.localStorage, game.id, selectedLevel, {
        schema: hints.schema,
        fields: hints.progressFields,
      });
      const { createGamePreview } = await import("../game-preview");
      const created = await createGamePreview(game.id, { onExit: () => {} });
      if (token !== manualToken || destroyed || !created) {
        created?.destroy();
        if (previewSnapshot) {
          restoreGameStorage(window.localStorage, previewSnapshot);
          previewSnapshot = null;
        }
        return;
      }
      preview = created;
      stageEl.replaceChildren(created.el);
      created.mount();
      startPumpWatchdog();
    } catch (error) {
      if (previewSnapshot) {
        restoreGameStorage(window.localStorage, previewSnapshot);
        previewSnapshot = null;
      }
      stageEl.replaceChildren(
        h("p", { class: "audit-stage-note", text: `Gagal mount: ${error instanceof Error ? error.message : String(error)}` }),
      );
    }
  }

  async function unmountManual(): Promise<void> {
    manualToken += 1;
    stopPumpWatchdog();
    if (preview) {
      try {
        preview.destroy();
      } catch {
        /* ignore teardown noise */
      }
      preview = null;
    }
    stageEl.replaceChildren();
    if (previewSnapshot) {
      restoreGameStorage(window.localStorage, previewSnapshot);
      previewSnapshot = null;
    }
  }

  /* ---------------- workspace rendering ---------------- */
  function renderWorkspace(): void {
    const game = selectedGame();
    if (!game) {
      titleEl.textContent = "Pilih game";
      subEl.textContent = "Klik game di kiri untuk langsung memainkannya di sini.";
      levelsEl.replaceChildren();
      matrixEl.textContent = "Belum ada hasil test.";
      updateControls();
      return;
    }
    titleEl.textContent = game.name;
    subEl.textContent = `${game.catLabel} · ${migrationStatus(game.id)} · ${game.description}`;
    renderLevelTabs();
    renderMatrix();
    updateControls();
  }

  function resultFor(id: string): GameAuditResult | undefined {
    return auditResultsStore.getState().results[id];
  }

  function levelsFor(id: string): LevelAuditResult[] {
    if (live?.id === id && live.levels.length > 0) return mergeLevels(resultFor(id)?.levels ?? [], live.levels);
    return resultFor(id)?.levels ?? [];
  }

  function mergeLevels(stored: LevelAuditResult[], fresh: LevelAuditResult[]): LevelAuditResult[] {
    const byLevel = new Map(stored.map((entry) => [entry.level, entry]));
    for (const entry of fresh) byLevel.set(entry.level, entry);
    return [...byLevel.values()].sort((a, b) => a.level - b.level);
  }

  function renderLevelTabs(): void {
    if (!selectedId) {
      levelsEl.replaceChildren();
      return;
    }
    const levels = levelsFor(selectedId);
    levelsEl.replaceChildren(
      ...AUDIT_LEVELS.map((level) => {
        const entry = levels.find((item) => item.level === level);
        const status = entry ? worstStatus([entry.logic, entry.ui, entry.gameplay]) : "none";
        return h(
          "button",
          {
            class: `audit-level-tab${selectedLevel === level ? " active" : ""}`,
            type: "button",
            disabled: running,
            onclick: () => void selectLevel(level),
          },
          h("span", { text: `Level ${level}` }),
          h("span", { class: `audit-dot audit-dot-${status}` }),
        );
      }),
    );
  }

  async function selectLevel(level: number): Promise<void> {
    if (running) return;
    selectedLevel = level;
    renderLevelTabs();
    await mountManual();
  }

  function renderMatrix(): void {
    if (!selectedId) {
      matrixEl.replaceChildren();
      return;
    }
    const levels = levelsFor(selectedId);
    if (levels.length === 0) {
      matrixEl.replaceChildren(
        h("p", { class: "audit-matrix-empty", text: "Belum ada hasil. Tekan Run tests untuk level 1, 100, dan 101." }),
      );
      return;
    }
    const header = h(
      "div",
      { class: "audit-check-row audit-check-head" },
      h("span", { text: "Level" }),
      ...CHECK_COLUMNS.map((column) => h("span", { text: CHECK_LABELS[column] })),
    );
    const rows = AUDIT_LEVELS.map((level) => {
      const entry = levels.find((item) => item.level === level);
      return h(
        "div",
        { class: "audit-check-row" },
        h("span", { class: "audit-check-level", text: String(level) }),
        ...CHECK_COLUMNS.map((column) => checkCell(entry ? entry[column] : null)),
      );
    });
    matrixEl.replaceChildren(header, ...rows);
  }

  function checkCell(outcome: CheckOutcome | null): HTMLElement {
    if (!outcome) return h("span", { class: "audit-check audit-check-none", text: "—" });
    return h(
      "span",
      {
        class: `audit-check audit-check-${outcome.status}`,
        title: outcome.detail,
      },
      h("b", { text: outcome.status.toUpperCase() }),
      h("span", { text: outcome.detail }),
    );
  }

  function worstStatus(outcomes: readonly CheckOutcome[]): "pass" | "fail" | "skip" | "none" {
    if (outcomes.some((outcome) => outcome.status === "fail")) return "fail";
    if (outcomes.every((outcome) => outcome.status === "skip")) return "skip";
    if (outcomes.some((outcome) => outcome.status === "pass")) return "pass";
    return "none";
  }

  /* Keeps the embedded preview moving when the browser throttles RAF. */
  function stopPumpWatchdog(): void {
    if (pumpTimer !== null) {
      window.clearInterval(pumpTimer);
      pumpTimer = null;
    }
  }

  function startPumpWatchdog(): void {
    stopPumpWatchdog();
    let lastFrame = -1;
    pumpTimer = window.setInterval(() => {
      if (!preview) return;
      const diagnostics = preview.host.getDiagnostics();
      if (!diagnostics) return;
      if (diagnostics.frame === lastFrame) preview.host.pump(1);
      lastFrame = preview.host.getDiagnostics()?.frame ?? lastFrame;
    }, 250);
  }

  function updateControls(): void {
    const game = selectedGame();
    const playable = Boolean(game) && migrationStatus(game?.id ?? "") !== "legacy";
    runButton.disabled = running || !playable;
    runAllButton.disabled = running;
    stopButton.hidden = !running;
    openButton.disabled = running || !playable;
    for (const button of listEl.querySelectorAll("button")) button.disabled = running;
  }

  /* ---------------- automated runs ---------------- */
  async function runSelected(): Promise<void> {
    const game = selectedGame();
    if (!game || running) return;
    await runGames([game]);
  }

  async function runAll(): Promise<void> {
    if (running) return;
    await runGames(filteredGames());
  }

  async function runGames(games: GameEntry[]): Promise<void> {
    if (running || games.length === 0) return;
    running = true;
    stopRequested = false;
    stopButton.disabled = false;
    const token = ++runToken;
    updateControls();
    await unmountManual();

    const { auditGame } = await import("../audit/runner");
    try {
      for (const [position, game] of games.entries()) {
        if (stopRequested || token !== runToken || destroyed) break;
        selectedId = game.id;
        selectedLevel = 1;
        live = { id: game.id, levels: [] };
        renderList();
        renderWorkspace();
        progressEl.textContent = `Menguji ${game.name} (${position + 1}/${games.length})...`;

        const result = await auditGame(game.id, game.name, {
          container: stageEl,
          shouldStop: () => stopRequested || token !== runToken || destroyed,
          onLevel: (level) => {
            if (!live || live.id !== game.id) return;
            live.levels = mergeLevels(live.levels, [level]);
            if (selectedId === game.id) {
              renderLevelTabs();
              renderMatrix();
            }
          },
        });
        auditResultsStore.getState().setResult(result);
        renderList();
      }
    } finally {
      running = false;
      live = null;
      updateControls();
      progressEl.textContent = stopRequested ? "Dihentikan." : "Selesai.";
      if (!destroyed && selectedId) {
        renderWorkspace();
        await mountManual();
      } else {
        stageEl.replaceChildren();
      }
    }
  }

  function requestStop(): void {
    stopRequested = true;
    stopButton.disabled = true;
  }

  /* ---------------- wiring ---------------- */
  const unsubscribeFilter = auditFilterStore.subscribe(() => renderList());
  renderList();
  renderWorkspace();

  const el = h(
    "section",
    { class: "page audit-page" },
    h(
      "header",
      { class: "page-header" },
      h(
        "div",
        {},
        h("p", { class: "eyebrow", text: "Testing" }),
        h("h1", { text: "Game Audit" }),
        h("p", {
          class: "lede",
          text: "Mainkan game langsung di halaman ini dan jalankan test logic, UI, dan gameplay otomatis untuk level 1, 100, dan 101.",
        }),
      ),
      h("button", { class: "button", type: "button", onclick: () => navigate("/") }, "Dashboard"),
    ),
    h("div", { class: "audit-toolbar" }, search, categorySelect, statusSelect, resetButton, count),
    layout,
  );

  if (!prefersReducedMotion()) {
    gsap.from(el, { opacity: 0, y: 6, duration: 0.25, ease: "power1.out", clearProps: "opacity,transform" });
  }

  return {
    el,
    destroy() {
      destroyed = true;
      runToken += 1;
      stopRequested = true;
      unsubscribeFilter();
      gsap.killTweensOf(el);
      void unmountManual();
    },
  };
}
