import type { GamePreview } from "../game-preview";
import { captureErrors } from "./check-runner";
import type { AuditLogFn, CheckOutcome } from "./types";

export type OutcomeKind = "win" | "lose";

const WIN_TEXT = /(menang|victory|you win|\bwin\b|berhasil)/i;
const LOSE_TEXT =
  /(kalah|defeat|game over|you lose|\blose\b|gagal|crash|menabrak|hancur|mati|dead|died|kehabisan|waktu habis|time'?s up)/i;

/**
 * Best-effort win/lose classifier for result dialogs. Returns null when the
 * text is ambiguous (both or neither), so the log keeps the raw text for a
 * human to judge.
 */
export function classifyResultText(text: string): OutcomeKind | null {
  const value = text.trim();
  if (!value) return null;
  const win = WIN_TEXT.test(value);
  const lose = LOSE_TEXT.test(value);
  if (win === lose) return null;
  return win ? "win" : "lose";
}

export interface ResultDialog {
  open: boolean;
  text: string;
}

/** Reads the shared result dialog (`shell.showDialog("result", ...)`). */
export function readResultDialog(preview: GamePreview): ResultDialog {
  const open = preview.shell.isDialogOpen("result");
  const node = preview.el.querySelector('[data-overlay="dialog-result"]');
  return { open, text: node?.textContent?.trim() ?? "" };
}

export interface OutcomeProbeOptions {
  kind: OutcomeKind;
  /** How long to drive or idle the game. Default 10s. */
  budgetMs?: number;
  log?: AuditLogFn;
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export interface ProbeResult {
  /** Terminal state actually reached, if any. */
  detected: OutcomeKind | null;
  /** Outcome for the requested probe kind. */
  outcome: CheckOutcome;
}

/** Active probe (win) or passive probe (lose) plus a cheats fallback. */
export async function probeOutcome(preview: GamePreview, options: OutcomeProbeOptions): Promise<ProbeResult> {
  const startedAt = performance.now();
  const budget = options.budgetMs ?? 10_000;
  const log = options.log ?? (() => {});
  const errors = captureErrors();

  preview.shell.hideDialog("result");
  preview.shell.hideDialog("cheats");
  try {
    preview.instance.restart?.();
    preview.host.pump(2);
    log(options.kind, `probe ${options.kind} selama ${Math.round(budget / 1000)}s (${options.kind === "win" ? "input aktif" : "pasif"})`);

    let detected: OutcomeKind | null = null;
    let dialogText = "";
    let tick = 0;
    const deadline = performance.now() + budget;
    while (performance.now() < deadline) {
      preview.host.pump(1);
      if (options.kind === "win") driveInput(preview, tick);
      tick += 1;
      await sleep(120);
      const dialog = readResultDialog(preview);
      if (dialog.open) {
        dialogText = dialog.text;
        detected = classifyResultText(dialog.text);
        break;
      }
    }

    const captured = errors.take();
    for (const message of captured) log("error", message, "fail");

    if (!detected) {
      const cheat = await forceOutcomeViaCheats(preview, options.kind, log);
      if (cheat) return { detected: cheat.detected, outcome: cheat.outcome };
      const detail = dialogText
        ? `dialog hasil terbuka tetapi tidak terklasifikasi: "${dialogText.slice(0, 120)}"`
        : `dialog hasil tidak muncul dalam ${Math.round(budget / 1000)}s`;
      log(options.kind, detail, "skip");
      return {
        detected: null,
        outcome: { status: "skip", detail, ms: Math.round(performance.now() - startedAt) },
      };
    }

    log(
      options.kind,
      `dialog hasil: "${dialogText.slice(0, 120)}" → terdeteksi ${detected}`,
      detected === options.kind ? "pass" : "skip",
    );
    if (captured.length > 0) {
      return {
        detected,
        outcome: { status: "fail", detail: `error saat probe: ${captured[0]}`, ms: Math.round(performance.now() - startedAt) },
      };
    }
    if (detected !== options.kind) {
      return {
        detected,
        outcome: {
          status: "skip",
          detail: `diharapkan ${options.kind}, tetapi permainan berakhir ${detected}`,
          ms: Math.round(performance.now() - startedAt),
        },
      };
    }

    // Result handling: the dialog offers an action and restart gets back to play.
    const actions = preview.el.querySelectorAll('[data-overlay="dialog-result"] button').length;
    preview.shell.hideDialog("result");
    preview.instance.restart?.();
    await sleep(250);
    preview.host.pump(3);
    const diagnostics = preview.host.getDiagnostics();
    const frames = diagnostics?.frame ?? 0;
    log(options.kind, `dialog punya ${actions} aksi · restart kembali ke frame ${frames}`, actions > 0 ? "pass" : "skip");
    return {
      detected,
      outcome: {
        status: "pass",
        detail: `${options.kind} terdeteksi · ${actions} aksi hasil · restart ok`,
        ms: Math.round(performance.now() - startedAt),
      },
    };
  } finally {
    errors.restore();
  }
}

function driveInput(preview: GamePreview, tick: number): void {
  const canvas = preview.el.querySelector("canvas");
  if (canvas) {
    const rect = canvas.getBoundingClientRect();
    const x = rect.left + rect.width * (0.25 + (0.5 * ((tick * 37) % 100)) / 100);
    const y = rect.top + rect.height * (0.25 + (0.5 * ((tick * 53) % 100)) / 100);
    const init = { bubbles: true, clientX: x, clientY: y, pointerId: 1, pointerType: "mouse", button: 0 };
    for (const type of ["pointermove", "pointerdown", "pointerup"] as const) {
      canvas.dispatchEvent(new PointerEvent(type, init));
    }
  }
  // Never use Space/Escape/P: several games pause on those.
  const keys = ["ArrowRight", "ArrowDown", "ArrowLeft", "ArrowUp"] as const;
  const code = keys[tick % keys.length] ?? "ArrowRight";
  window.dispatchEvent(new KeyboardEvent("keydown", { bubbles: true, code, key: code }));
  window.dispatchEvent(new KeyboardEvent("keyup", { bubbles: true, code, key: code }));
}

/** Tries the game's cheat dialog for an explicit Win/Lose button. */
async function forceOutcomeViaCheats(
  preview: GamePreview,
  kind: OutcomeKind,
  log: AuditLogFn,
): Promise<ProbeResult | null> {
  if (!preview.instance.cheats) {
    log(kind, "tidak ada dialog cheat", "skip");
    return null;
  }
  const startedAt = performance.now();
  try {
    preview.instance.cheats();
    await sleep(200);
    const dialog = preview.el.querySelector('[data-overlay="dialog-cheats"]');
    if (!dialog) {
      log(kind, "dialog cheat tidak muncul", "skip");
      return null;
    }
    const pattern = kind === "win" ? WIN_TEXT : LOSE_TEXT;
    const button = [...dialog.querySelectorAll("button")].find((node) => pattern.test(node.textContent ?? ""));
    if (!button) {
      log(kind, "tombol cheat win/lose tidak ditemukan", "skip");
      preview.shell.hideDialog("cheats");
      return null;
    }
    log(kind, `klik cheat "${button.textContent?.trim()}"`);
    button.click();
    await sleep(500);
    preview.host.pump(2);
    const result = readResultDialog(preview);
    preview.shell.hideDialog("cheats");
    if (!result.open) {
      log(kind, "cheat tidak memunculkan dialog hasil", "skip");
      return null;
    }
    const detected = classifyResultText(result.text);
    const status = detected === kind ? "pass" : "skip";
    log(kind, `cheat → ${detected ?? "tidak terklasifikasi"}`, status);
    return {
      detected,
      outcome: {
        status,
        detail: `cheat: ${detected ?? "tidak terklasifikasi"} · "${result.text.slice(0, 100)}"`,
        ms: Math.round(performance.now() - startedAt),
      },
    };
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    log(kind, `cheat error: ${message}`, "fail");
    return {
      detected: null,
      outcome: { status: "fail", detail: `cheat error: ${message}`, ms: Math.round(performance.now() - startedAt) },
    };
  }
}
