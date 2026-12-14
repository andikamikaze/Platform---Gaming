import type { GamePreview } from "../game-preview";
import type { CampaignCheck } from "./campaign-check";
import type { AuditLogFn, CheckOutcome } from "./types";

const MOUNT_TIMEOUT_MS = 6000;
const GAMEPLAY_SAMPLE_MS = 800;
const INPUT_SETTLE_MS = 350;

/** Browser/audio noise that is not a game bug. */
const IGNORED_ERRORS = [/WebGL/i, /AudioContext/i, /autoplay/i, /GPU stall/i, /context lost/i];

export function logicOutcome(check: CampaignCheck | null, level: number): CheckOutcome {
  if (!check) return { status: "skip", detail: "levels.ts tidak mengekspor campaign" };
  const entry = check.levels.find((item) => item.level === level);
  if (!entry) return { status: "skip", detail: "level tidak dicek" };
  return { status: entry.ok ? "pass" : "fail", detail: entry.detail };
}

/**
 * Verifies the shared main menu is rendered with at least one action and that
 * the game reports where the menu came from. Starting the game is left to the
 * caller so it can keep using the same preview for the other checks.
 */
export function checkMainMenu(preview: GamePreview): CheckOutcome {
  if (!preview.hasMenu()) return { status: "fail", detail: "game tidak punya main menu" };
  const overlay = preview.el.querySelector<HTMLElement>('[data-overlay="main-menu"]');
  if (!overlay) return { status: "fail", detail: "overlay menu tidak dirender" };
  if (overlay.hidden) return { status: "fail", detail: "menu tersembunyi" };
  const actions = overlay.querySelectorAll<HTMLButtonElement>(".main-menu-action");
  if (actions.length === 0) return { status: "fail", detail: "menu tanpa aksi" };
  const primary = overlay.querySelector<HTMLButtonElement>(".main-menu-action.primary") ?? actions[0];
  const label = primary?.querySelector("strong")?.textContent?.trim() ?? primary?.textContent?.trim() ?? "";
  return { status: "pass", detail: `${preview.menuSource} · ${actions.length} aksi · ${label}` };
}

export interface MountedCheckResult {
  ui: CheckOutcome;
  gameplay: CheckOutcome;
}

/**
 * Checks an already-mounted preview: canvas/HUD sanity plus a short gameplay
 * sample. The preview stays mounted; the caller owns its lifecycle.
 */
export async function checkMountedPreview(
  preview: GamePreview,
  level: number,
  log: AuditLogFn = () => {},
): Promise<MountedCheckResult> {
  const startedAt = performance.now();
  const errors = captureErrors();
  try {
    log("mount", `preview ${preview.id} level ${level} siap dicek`);
    const uiProblems: string[] = [];
    const canvasReady = await waitFor(() => Boolean(preview.el.querySelector("canvas")), MOUNT_TIMEOUT_MS);
    if (!canvasReady) {
      uiProblems.push("canvas tidak muncul");
      log("ui", "canvas tidak muncul dalam 6s", "fail");
    } else {
      log("ui", "canvas muncul", "pass");
    }

    const title = preview.el.querySelector(".shell-title h1")?.textContent ?? "";
    if (title !== preview.meta.name) {
      uiProblems.push(`judul "${title}" != "${preview.meta.name}"`);
      log("ui", `judul "${title}" != "${preview.meta.name}"`, "fail");
    } else {
      log("ui", `judul "${title}"`, "pass");
    }

    const expectedChips = preview.meta.hud?.length ?? 0;
    const chipCount = preview.el.querySelectorAll(".shell-chip").length;
    if (expectedChips > 0 && chipCount < expectedChips) {
      uiProblems.push(`chip ${chipCount}/${expectedChips}`);
      log("ui", `chip ${chipCount}/${expectedChips}`, "fail");
    } else if (expectedChips > 0) {
      log("ui", `chip ${chipCount}/${expectedChips}`, "pass");
    }

    if (preview.meta.pad) {
      const hasPad = Boolean(preview.el.querySelector(".shell-pad"));
      if (!hasPad) uiProblems.push("touch pad tidak render");
      log("ui", hasPad ? "touch pad render" : "touch pad tidak render", hasPad ? "pass" : "fail");
    }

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
      if (informative) {
        uiProblems.push(`HUD level "${levelChip}" != ${level}`);
        log("ui", `HUD level "${levelChip}" != ${level}`, "fail");
      } else {
        chipNote = ` · chip "${levelChip}" tidak informatif`;
        log("ui", `chip level "${levelChip}" tidak informatif`);
      }
    } else if (levelChip !== null) {
      log("ui", `HUD level "${levelChip}" cocok`, "pass");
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
    log("gameplay", `frame ${first?.frame ?? "?"}→${second?.frame ?? "?"} · fps ${Math.round(second?.fps ?? 0)}${pumped ? " · loop dipump" : ""}`, gameplayProblems.length ? "fail" : "pass");
    log("gameplay", "input sintetis (pointer + arrow) dikirim");
    preview.host.pump(2);
    await sleep(INPUT_SETTLE_MS);

    const captured = errors.take();
    for (const message of captured) log("error", message, "fail");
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
    log("error", message, "fail");
    return { ui: fail(message, startedAt), gameplay: fail("mount gagal", startedAt) };
  } finally {
    errors.restore();
  }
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
  // Avoid Space/Escape/P: several games use them to pause.
  for (const type of ["keydown", "keyup"] as const) {
    window.dispatchEvent(new KeyboardEvent(type, { bubbles: true, code: "ArrowRight", key: "ArrowRight" }));
    window.dispatchEvent(new KeyboardEvent(type, { bubbles: true, code: "ArrowDown", key: "ArrowDown" }));
  }
}

interface ErrorCapture {
  take(): string[];
  restore(): void;
}

export function captureErrors(): ErrorCapture {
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
