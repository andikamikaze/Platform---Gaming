/*
 * In-browser audit runner: mounts a real game for levels 1 / 100 / 101 and
 * checks three layers per level:
 *
 *   logic    - the campaign resolves the level (static 1-100, deterministic 101+)
 *   ui       - the shell + canvas + HUD + level chip render
 *   gameplay - Phaser runs frames, scenes stay active and input does not crash
 *
 * Phaser is imported lazily so the audit page itself stays light.
 */
import type { LevelCampaign } from "../../engine/levels/types";
import type { GamePreview } from "../game-preview";
import { checkCampaign, findCampaign, type CampaignCheck } from "./campaign-check";
import { AUDIT_LEVELS } from "./levels";
import { applyLevelOverride, restoreGameStorage, snapshotGameStorage } from "./level-storage";
import { sessionHintsFor } from "./schemas";
import type { CheckOutcome, GameAuditResult, LevelAuditResult } from "./types";
import { summarizeLevels } from "./types";

const CAMPAIGN_MODULES = import.meta.glob("../../games/*/levels.ts");

const MOUNT_TIMEOUT_MS = 6000;
const GAMEPLAY_SAMPLE_MS = 800;
const INPUT_SETTLE_MS = 350;

/** Error messages that are browser/audio noise, not game bugs. */
const IGNORED_ERRORS = [/WebGL/i, /AudioContext/i, /autoplay/i, /GPU stall/i, /context lost/i];

export async function loadCampaign(gameId: string): Promise<LevelCampaign<unknown> | null> {
  const loader = CAMPAIGN_MODULES[`../../games/${gameId}/levels.ts`];
  if (!loader) return null;
  const module = (await loader()) as Record<string, unknown>;
  return findCampaign(module);
}

export interface AuditRunOptions {
  /** Element that hosts the mounted game while the audit runs. */
  container: HTMLElement;
  levels?: readonly number[];
  onLevel?: (result: LevelAuditResult) => void;
  shouldStop?: () => boolean;
}

export async function auditGame(
  gameId: string,
  name: string,
  options: AuditRunOptions,
): Promise<GameAuditResult> {
  const levels = options.levels ?? AUDIT_LEVELS;
  const campaign = await loadCampaign(gameId);
  const campaignCheck = campaign ? checkCampaign(campaign, levels) : null;
  const result: GameAuditResult = { id: gameId, name, at: Date.now(), levels: [], status: "partial" };

  const original = snapshotGameStorage(window.localStorage, gameId);
  try {
    for (const level of levels) {
      if (options.shouldStop?.()) break;
      const logic = logicOutcome(campaignCheck, level);
      const mounted = await mountLevel(gameId, level, options);
      const entry: LevelAuditResult = { level, logic, ui: mounted.ui, gameplay: mounted.gameplay };
      result.levels.push(entry);
      options.onLevel?.(entry);
    }
  } finally {
    restoreGameStorage(window.localStorage, original);
  }

  result.status = summarizeLevels(result.levels);
  return result;
}

function logicOutcome(check: CampaignCheck | null, level: number): CheckOutcome {
  if (!check) return { status: "skip", detail: "levels.ts tidak mengekspor campaign" };
  const entry = check.levels.find((item) => item.level === level);
  if (!entry) return { status: "skip", detail: "level tidak dicek" };
  return { status: entry.ok ? "pass" : "fail", detail: entry.detail };
}

async function mountLevel(
  gameId: string,
  level: number,
  options: AuditRunOptions,
): Promise<{ ui: CheckOutcome; gameplay: CheckOutcome }> {
  const startedAt = performance.now();
  const errors = captureErrors();
  const hints = await sessionHintsFor(gameId);
  applyLevelOverride(window.localStorage, gameId, level, {
    schema: hints.schema,
    fields: hints.progressFields,
  });

  let preview: GamePreview | null = null;
  try {
    preview = await openPreview(gameId, options.container);
    if (!preview) {
      return {
        ui: skip("belum dimigrasi ke app (legacy)"),
        gameplay: skip("belum dimigrasi ke app (legacy)"),
      };
    }

    const uiProblems: string[] = [];
    const canvasReady = await waitFor(() => Boolean(preview?.el.querySelector("canvas")), MOUNT_TIMEOUT_MS);
    if (!canvasReady) uiProblems.push("canvas tidak muncul");

    const title = preview.el.querySelector(".shell-title h1")?.textContent ?? "";
    if (title !== preview.meta.name) uiProblems.push(`judul "${title}" != "${preview.meta.name}"`);

    const expectedChips = preview.meta.hud?.length ?? 0;
    const chipCount = preview.el.querySelectorAll(".shell-chip").length;
    if (expectedChips > 0 && chipCount < expectedChips) uiProblems.push(`chip ${chipCount}/${expectedChips}`);

    if (preview.meta.pad && !preview.el.querySelector(".shell-pad")) uiProblems.push("touch pad tidak render");

    const first = preview.host.getDiagnostics();
    await sleep(GAMEPLAY_SAMPLE_MS);
    let second = preview.host.getDiagnostics();
    let pumped = false;
    // Occluded windows throttle RAF; pump the loop so the check stays honest.
    if (first && second && second.frame <= first.frame) {
      preview.host.pump(3);
      second = preview.host.getDiagnostics();
      pumped = true;
    }

    // Read the HUD level only after the scene had time to update it.
    const levelChip = readLevelChip(preview.el);
    let chipNote = "";
    if (levelChip !== null && !levelChipMatches(levelChip, level)) {
      const informative = /\d/.test(levelChip) || /endless|∞|tanpa akhir/i.test(levelChip);
      if (informative) uiProblems.push(`HUD level "${levelChip}" != ${level}`);
      else chipNote = ` · chip "${levelChip}" tidak informatif`;
    }

    const gameplayProblems: string[] = [];
    if (!first || !second) {
      gameplayProblems.push("Phaser tidak ter-mount");
    } else {
      if (second.runningScenes.length === 0) gameplayProblems.push("tidak ada scene aktif");
      if (second.frame <= first.frame) gameplayProblems.push(`frame tidak maju (${first.frame} -> ${second.frame})`);
      if (!second.hasCanvas) gameplayProblems.push("canvas tidak ada");
      if (second.width <= 0 || second.height <= 0) gameplayProblems.push("ukuran canvas 0");
    }

    const canvas = preview.el.querySelector("canvas");
    if (canvas) simulateInput(canvas);
    preview.host.pump(2);
    await sleep(INPUT_SETTLE_MS);

    const captured = errors.take();
    if (captured.length > 0) uiProblems.push(`error: ${captured[0]}`);

    return {
      ui: uiProblems.length
        ? fail(uiProblems.join("; "), startedAt)
        : pass(`canvas + HUD · level ${levelChip ?? "?"}${chipNote}`, startedAt),
      gameplay: gameplayProblems.length
        ? fail(
            `${gameplayProblems.join("; ")} · frame ${first?.frame ?? "?"}→${second?.frame ?? "?"} · fps ${Math.round(second?.fps ?? 0)}`,
            startedAt,
          )
        : pass(
            `scene ${second?.runningScenes.join(", ") ?? "-"} · fps ${Math.round(second?.fps ?? 0)}${pumped ? " · loop dipump" : ""}`,
            startedAt,
          ),
    };
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    return { ui: fail(message, startedAt), gameplay: fail("mount gagal", startedAt) };
  } finally {
    try {
      preview?.destroy();
    } catch {
      /* ignore teardown noise */
    }
    options.container.replaceChildren();
    errors.restore();
  }
}

async function openPreview(gameId: string, container: HTMLElement): Promise<GamePreview | null> {
  const { createGamePreview } = await import("../game-preview");
  const preview = await createGamePreview(gameId, { onExit: () => {} });
  if (preview) {
    container.replaceChildren(preview.el);
    preview.mount();
  }
  return preview;
}

function readLevelChip(root: HTMLElement): string | null {
  for (const chip of root.querySelectorAll(".shell-chip")) {
    const label = chip.querySelector(".shell-chip-label")?.textContent?.trim().toLowerCase() ?? "";
    if (label.includes("level")) return chip.querySelector("b")?.textContent?.trim() ?? "";
  }
  return null;
}

function levelChipMatches(text: string, level: number): boolean {
  if (/endless|∞|tanpa akhir/i.test(text)) return level > 100;
  // Endless tiers are often labelled "E1", "E2"... for levels 101, 102...
  if (level > 100 && /^e\d+$/i.test(text.trim())) return true;
  // "3/100" means current level 3 of 100 - only the first number counts.
  const pair = /^(\d+)\s*\/\s*\d+$/.exec(text.trim());
  if (pair) return Number(pair[1]) === level;
  const numbers = text.match(/\d+/g)?.map(Number) ?? [];
  return numbers.includes(level);
}

function simulateInput(canvas: HTMLCanvasElement): void {
  const rect = canvas.getBoundingClientRect();
  const clientX = rect.left + rect.width / 2;
  const clientY = rect.top + rect.height / 2;
  const base = { bubbles: true, clientX, clientY, pointerId: 1, pointerType: "mouse", button: 0 };
  for (const type of ["pointermove", "pointerdown", "pointerup"] as const) {
    canvas.dispatchEvent(new PointerEvent(type, base));
  }
  // Avoid Space/Escape/P: several games use them to pause, which would stop
  // the scene and look like a failure.
  for (const type of ["keydown", "keyup"] as const) {
    window.dispatchEvent(new KeyboardEvent(type, { bubbles: true, code: "ArrowRight", key: "ArrowRight" }));
    window.dispatchEvent(new KeyboardEvent(type, { bubbles: true, code: "ArrowDown", key: "ArrowDown" }));
  }
}

interface ErrorCapture {
  take(): string[];
  restore(): void;
}

function captureErrors(): ErrorCapture {
  const messages: string[] = [];
  const onError = (event: ErrorEvent): void => {
    messages.push(event.message || String(event.error));
  };
  const onRejection = (event: PromiseRejectionEvent): void => {
    messages.push(String(event.reason));
  };
  const originalConsoleError = console.error.bind(console);
  console.error = (...args: unknown[]) => {
    messages.push(args.map((arg) => String(arg)).join(" "));
    originalConsoleError(...args);
  };
  window.addEventListener("error", onError);
  window.addEventListener("unhandledrejection", onRejection);

  return {
    take() {
      return [...new Set(messages)]
        .filter((message) => !IGNORED_ERRORS.some((pattern) => pattern.test(message)))
        .slice(0, 3);
    },
    restore() {
      window.removeEventListener("error", onError);
      window.removeEventListener("unhandledrejection", onRejection);
      console.error = originalConsoleError;
    },
  };
}

function waitFor(predicate: () => boolean, timeoutMs: number): Promise<boolean> {
  return new Promise((resolve) => {
    const startedAt = performance.now();
    const tick = (): void => {
      if (predicate()) {
        resolve(true);
        return;
      }
      if (performance.now() - startedAt >= timeoutMs) {
        resolve(false);
        return;
      }
      setTimeout(tick, 50);
    };
    tick();
  });
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function pass(detail: string, startedAt: number): CheckOutcome {
  return { status: "pass", detail, ms: Math.round(performance.now() - startedAt) };
}

function fail(detail: string, startedAt: number): CheckOutcome {
  return { status: "fail", detail, ms: Math.round(performance.now() - startedAt) };
}

function skip(detail: string): CheckOutcome {
  return { status: "skip", detail };
}
