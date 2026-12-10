/*
 * FreeCell scene - Phaser view and input for FreeCell.
 * Rules live in logic.ts, progress in session.ts, levels in levels.ts.
 */
import Phaser from "phaser";
import { h } from "../../app/dom";
import type { GameShell } from "../../shell/GameShell";
import {
  isRed,
  rankLabel,
  SUIT_SYMBOLS,
  type Card,
  type HintMove,
  type MoveSource,
  type MoveTarget,
} from "./logic";
import { CAMPAIGN_LEVELS } from "./levels";
import { FreeCellSession } from "./session";

type ZoneTarget =
  | { kind: "cell"; index: number }
  | { kind: "foundation"; index: number }
  | { kind: "column"; index: number; cardIndex: number | null };

interface Selection {
  src: "col" | "cell";
  col: number;
  idx: number;
  cell: number;
}

interface Metrics {
  pad: number;
  gap: number;
  cw: number;
  ch: number;
  pitch: number;
  topY: number;
  colY: number;
  boardW: number;
  originX: number;
}

const FONT = "system-ui, -apple-system, 'Segoe UI', sans-serif";
const SLOT_FILL = 0x111a2e;
const SLOT_LINE = 0x334155;
const CARD_FACE = 0xf8fafc;
const CARD_EDGE = 0xdfe4ea;
const ACCENT = 0x818cf8;
const AMBER = 0xf59e0b;
const CURSOR = 0x22d3ee;
const RED_TEXT = "#d64560";
const BLACK_TEXT = "#2c3644";
const MUTED_TEXT = "#94a3b8";
const TABLE_FILL = 0x0e2f24;
const TABLE_LINE = 0x1d5c43;

function stackOffset(count: number, cardHeight: number): number {
  if (count < 2) return 0;
  return Math.min(
    Math.round(cardHeight * 0.3),
    Math.max(Math.round(cardHeight * 0.16), Math.floor((cardHeight * 2.7) / (count - 1))),
  );
}

function zoneKey(target: ZoneTarget): string {
  if (target.kind === "cell") return `cell:${target.index}`;
  if (target.kind === "foundation") return `found:${target.index}`;
  return `col:${target.index}:${target.cardIndex ?? "base"}`;
}

export class FreeCellScene extends Phaser.Scene {
  private readonly shell: GameShell;
  private session?: FreeCellSession;
  private gfx?: Phaser.GameObjects.Graphics;
  private texts: Phaser.GameObjects.Text[] = [];
  private zones: Phaser.GameObjects.Zone[] = [];
  private toastText?: Phaser.GameObjects.Text;
  private toastTimer?: Phaser.Time.TimerEvent;
  private hint?: HintMove;
  private hintTimer?: Phaser.Time.TimerEvent;
  private selection: Selection | null = null;
  private wildArmed = false;
  private kbActive = false;
  private cursor = { row: "col" as "col" | "top", col: 0, idx: 0 };
  private disposed = false;
  private lastPress: { key: string; at: number } | null = null;
  private longPressTimer?: Phaser.Time.TimerEvent;
  private padUnsubscribe?: () => void;

  constructor(shell: GameShell) {
    super("freecell");
    this.shell = shell;
  }

  create(): void {
    this.session = new FreeCellSession();
    this.gfx = this.add.graphics();
    this.input.mouse?.disableContextMenu();
    this.input.on("gameobjectdown", this.onZoneDown, this);
    this.input.on("pointerup", this.onPointerUp, this);
    this.input.keyboard?.on("keydown", this.onKeyDown);
    this.scale.on("resize", this.onResize);
    this.padUnsubscribe = this.shell.onPad((event) => {
      if (event.pressed) this.onPadControl(event.control);
    });
    this.resetClient();
    this.render();
    this.syncHud();
  }

  /* ---------------------------------------------------------------- */
  /*  Public API used by index.ts / the shell                          */
  /* ---------------------------------------------------------------- */

  setPaused(paused: boolean): void {
    if (paused) this.cancelLongPress();
  }

  restartLevel(): void {
    if (!this.session) return;
    this.shell.hideDialog("result");
    this.session.restart();
    this.resetClient();
    this.render();
    this.syncHud();
  }

  nextLevel(): void {
    if (!this.session) return;
    this.shell.hideDialog("result");
    this.session.next();
    this.resetClient();
    this.render();
    this.syncHud();
  }

  showHelp(): void {
    const body = h(
      "div",
      { class: "fc-help" },
      h("h3", { text: "Desktop" }),
      h(
        "ul",
        {},
        h("li", { text: "Click a card or run, then click a cell, foundation or column to place it." }),
        h("li", { text: "Double-click or right-click a top card to send it home." }),
        h("li", { text: "Arrow keys move the cursor, Enter selects / places, 1-8 jump to a column." }),
        h("li", { text: "A auto home - G hint - R replay deal - X deselect" }),
        h("li", { text: "H help - C cheats - P pause" }),
      ),
      h("h3", { text: "Mobile" }),
      h(
        "ul",
        {},
        h("li", { text: "Tap a card then a destination; use the buttons in the top bar." }),
        h("li", { text: "Double-tap or long-press a top card to send it home." }),
        h("li", { text: "Open Cheats for auto home, hints and other shortcuts." }),
      ),
      h("h3", { text: "Rules" }),
      h(
        "ul",
        {},
        h("li", { text: "Build the four foundations from Ace to King, one per suit." }),
        h("li", { text: "Tableau columns build down in alternating red / black." }),
        h("li", {
          text: "Only a top card, or a correctly ordered run, may move. A run's size is limited by free cells and empty columns.",
        }),
        h("li", {
          text: "Campaign: 100 curated deals (levels 1-100), then Endless from 101+ with generated solvable deals.",
        }),
        h("li", {
          text: "Deals use Microsoft FreeCell #1-32000 (except #11982), all proven solvable; the deal number is shown in the HUD.",
        }),
        h("li", { text: "Single-player game. Opening Pause freezes the board." }),
      ),
    );
    this.shell.showDialog("help", {
      title: "How to play",
      body,
      actions: [{ label: "Got it", variant: "primary" }],
    });
  }

  showCheats(): void {
    if (!this.session || this.session.currentPhase !== "play") {
      this.flash("Cheats are only available while playing.");
      return;
    }
    const button = (label: string, run: () => void): HTMLElement =>
      h(
        "button",
        {
          class: "shell-button",
          type: "button",
          onclick: () => {
            this.shell.hideDialog("cheats");
            run();
          },
        },
        label,
      );
    const body = h(
      "div",
      { class: "fc-cheats" },
      h("p", {
        text: this.wildArmed
          ? "Wild move is armed: the next placement ignores the rules."
          : "Wild move lets the next placement ignore the rules.",
      }),
      h(
        "div",
        { class: "shell-overlay-actions" },
        button(this.wildArmed ? "Wild move: on" : "Wild move: off", () => this.toggleWild()),
        button("Auto home", () => this.runAuto()),
        button("Pull next cards", () => this.runPull()),
        button("Hint", () => this.doHint()),
        button("Instant win", () => this.runWin()),
      ),
    );
    this.shell.showDialog("cheats", { title: "Cheats", body });
  }

  dispose(): void {
    this.disposed = true;
    this.padUnsubscribe?.();
    this.padUnsubscribe = undefined;
  }

  /* ---------------------------------------------------------------- */
  /*  Actions                                                          */
  /* ---------------------------------------------------------------- */

  private afterAction(): void {
    this.cancelLongPress();
    this.render();
    this.syncHud();
    if (this.session?.currentPhase === "over") this.showResult();
  }

  private showResult(): void {
    if (!this.session) return;
    const snap = this.session.snapshot();
    const win = snap.winner === 0;
    const title = win ? (snap.endless ? "Endless cleared" : `Level ${snap.level} complete`) : "No more moves";
    let message = `${snap.reason} Level ${snap.level}${snap.endless ? " (Endless)" : `/${CAMPAIGN_LEVELS}`} - Deal #${snap.deal}. You made ${snap.moves} moves.`;
    if (win && snap.level === CAMPAIGN_LEVELS) {
      message += " Level 101+ is now Endless mode with generated solvable deals.";
    }
    if (snap.cheated) message += " (cheats used)";
    this.shell.showDialog("result", {
      title,
      body: message,
      actions: win
        ? [
            { label: "Next level", variant: "primary", onClick: () => this.nextLevel() },
            { label: "Replay level", onClick: () => this.restartLevel() },
          ]
        : [{ label: "Replay level", variant: "primary", onClick: () => this.restartLevel() }],
    });
  }

  private resetClient(): void {
    this.selection = null;
    this.hint = undefined;
    this.wildArmed = false;
    this.kbActive = false;
    this.hintTimer?.remove();
    this.hintTimer = undefined;
    const first = this.session?.player.cols[0]?.length ?? 1;
    this.cursor = { row: "col", col: 0, idx: Math.max(0, first - 1) };
  }

  private tryMoveSelected(to: MoveTarget): boolean {
    const selection = this.selection;
    if (!selection) return false;
    const from: MoveSource =
      selection.src === "col"
        ? { zone: "col", col: selection.col, idx: selection.idx }
        : { zone: "cell", cell: selection.cell };
    const feedback = this.session?.tryMove(from, to, this.wildArmed) ?? { ok: false };
    if (!feedback.ok) {
      if (feedback.message) this.flash(feedback.message);
      return false;
    }
    this.selection = null;
    this.wildArmed = false;
    this.hint = undefined;
    this.afterAction();
    return true;
  }

  private sendHome(from: MoveSource): void {
    const feedback = this.session?.sendHome(from) ?? { ok: false };
    if (!feedback.ok) {
      if (feedback.message) this.flash(feedback.message);
      return;
    }
    this.selection = null;
    this.wildArmed = false;
    this.hint = undefined;
    this.afterAction();
  }

  private sendHomeTarget(target: ZoneTarget): void {
    if (target.kind === "cell") this.sendHome({ zone: "cell", cell: target.index });
    else if (target.kind === "column" && target.cardIndex !== null) {
      this.sendHome({ zone: "col", col: target.index, idx: target.cardIndex });
    }
  }

  private selectRun(column: number, index: number): void {
    const col = this.session?.player.cols[column] ?? [];
    if (index < 0 || index >= col.length) return;
    if (!this.wildArmed) {
      for (let j = index; j < col.length - 1; j += 1) {
        const a = col[j];
        const b = col[j + 1];
        if (!a || !b) break;
        if (b.rank !== a.rank - 1 || isRed(b.suit) === isRed(a.suit)) {
          this.flash("A run must descend in alternating colors.");
          return;
        }
      }
    }
    this.selection = { src: "col", col: column, idx: index, cell: -1 };
    this.render();
  }

  private cellClick(index: number): void {
    if (!this.session) return;
    const card = this.session.player.free[index];
    if (card) {
      if (this.selection?.src === "cell" && this.selection.cell === index) this.selection = null;
      else this.selection = { src: "cell", col: -1, idx: -1, cell: index };
      this.render();
      return;
    }
    if (this.selection) this.tryMoveSelected({ zone: "cell", cell: index });
  }

  private foundationClick(index: number): void {
    if (this.selection) this.tryMoveSelected({ zone: "found", fi: index });
  }

  private columnCardClick(column: number, index: number): void {
    if (this.selection) {
      const sameCol = this.selection.src === "col" && this.selection.col === column;
      if (sameCol && this.selection.idx === index) {
        this.selection = null;
        this.render();
        return;
      }
      if (!sameCol && this.tryMoveSelected({ zone: "col", col: column })) return;
      this.selectRun(column, index);
    } else {
      this.selectRun(column, index);
    }
  }

  private columnBaseClick(column: number): void {
    if (!this.selection) return;
    if (this.selection.src === "col" && this.selection.col === column) {
      this.selection = null;
      this.render();
      return;
    }
    this.tryMoveSelected({ zone: "col", col: column });
  }

  private doHint(): void {
    const move = this.session?.hint() ?? null;
    if (!move) {
      this.flash("No productive move found - try replaying the deal.");
      return;
    }
    this.hint = move;
    this.hintTimer?.remove();
    this.hintTimer = this.time.delayedCall(2000, () => {
      this.hint = undefined;
      this.render();
    });
    this.render();
  }

  private toggleWild(): void {
    this.wildArmed = !this.wildArmed;
    this.flash(this.wildArmed ? "Wild move armed - the next placement ignores the rules." : "Wild move cancelled.");
    this.render();
  }

  private runAuto(): void {
    const moved = this.session?.runAutoHome() ?? 0;
    if (moved) this.afterAction();
    else this.flash("Nothing can go home right now.");
  }

  private runPull(): void {
    const moved = this.session?.runPullNext() ?? 0;
    if (moved) this.afterAction();
    else this.flash("No next card can be pulled right now.");
  }

  private runWin(): void {
    this.session?.runInstantWin();
    this.afterAction();
  }

  private flash(message: string): void {
    this.toastTimer?.remove();
    this.toastText?.destroy();
    const text = this.add
      .text(this.scale.width / 2, this.scale.height * 0.5, message, {
        fontFamily: FONT,
        fontSize: "14px",
        color: "#f8fafc",
        backgroundColor: "#1e293b",
        padding: { x: 12, y: 8 },
        align: "center",
        wordWrap: { width: Math.max(200, this.scale.width - 60) },
      })
      .setOrigin(0.5)
      .setDepth(50)
      .setAlpha(0.96);
    this.toastText = text;
    this.toastTimer = this.time.delayedCall(2400, () => {
      text.destroy();
      if (this.toastText === text) this.toastText = undefined;
    });
  }

  private syncHud(): void {
    if (!this.session) return;
    const snap = this.session.snapshot();
    this.shell.setChip("level", snap.endless ? `${snap.level} \u221e` : `${snap.level}/${CAMPAIGN_LEVELS}`);
    this.shell.setChip("deal", `#${snap.deal}`);
    this.shell.setChip("moves", String(snap.moves));
    this.shell.setChip("home", `${snap.home}/52`);
    this.shell.setChip("best", snap.best === null ? "\u2013" : String(snap.best));
  }

  /* ---------------------------------------------------------------- */
  /*  Input                                                            */
  /* ---------------------------------------------------------------- */

  private readonly onResize = (): void => {
    this.render();
  };

  private readonly onPointerUp = (): void => {
    this.cancelLongPress();
  };

  private readonly onKeyDown = (event: KeyboardEvent): void => {
    if (this.disposed || !this.session) return;
    const target = event.target instanceof HTMLElement ? event.target : null;
    const tag = target?.tagName;
    if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return;
    const code = event.code;

    if (code === "KeyH") {
      event.preventDefault();
      if (this.shell.isDialogOpen("help")) this.shell.hideDialog("help");
      else this.showHelp();
      return;
    }
    if (code === "KeyC") {
      event.preventDefault();
      if (this.shell.isDialogOpen("cheats")) this.shell.hideDialog("cheats");
      else this.showCheats();
      return;
    }
    if (this.shell.isPaused() || this.shell.isDialogOpen()) return;

    if (code === "KeyR") {
      event.preventDefault();
      this.restartLevel();
      return;
    }
    if (code === "KeyG") {
      event.preventDefault();
      this.doHint();
      return;
    }
    if (code === "KeyA") {
      event.preventDefault();
      this.runAuto();
      return;
    }
    if (code === "KeyX" || code === "Backspace") {
      event.preventDefault();
      this.selection = null;
      this.wildArmed = false;
      this.render();
      return;
    }
    if (this.session.currentPhase !== "play") return;

    const nav = (run: () => void): void => {
      event.preventDefault();
      this.kbActive = true;
      run();
      this.render();
    };
    if (code === "ArrowLeft") return nav(() => this.moveCursor("left"));
    if (code === "ArrowRight") return nav(() => this.moveCursor("right"));
    if (code === "ArrowUp") return nav(() => this.moveCursor("up"));
    if (code === "ArrowDown") return nav(() => this.moveCursor("down"));
    if (code === "Enter" || code === "Space") {
      return nav(() => {
        this.activateCursor();
      });
    }
    if (code.startsWith("Digit")) {
      const digit = Number(code.slice(5));
      if (digit >= 1 && digit <= 8) {
        return nav(() => {
          this.cursor.row = "col";
          this.cursor.col = digit - 1;
          this.cursor.idx = Math.max(0, (this.session?.player.cols[digit - 1]?.length ?? 1) - 1);
        });
      }
    }
  };

  private moveCursor(direction: "left" | "right" | "up" | "down"): void {
    if (!this.session) return;
    const player = this.session.player;
    if (direction === "left") this.cursor.col = (this.cursor.col + 7) % 8;
    else if (direction === "right") this.cursor.col = (this.cursor.col + 1) % 8;
    else if (direction === "up") {
      if (this.cursor.row === "col") {
        if (this.cursor.idx <= 0) this.cursor.row = "top";
        else this.cursor.idx -= 1;
      }
    } else if (this.cursor.row === "top") {
      this.cursor.row = "col";
      this.cursor.idx = Math.max(0, (player.cols[this.cursor.col]?.length ?? 1) - 1);
    } else {
      this.cursor.idx = Math.min((player.cols[this.cursor.col]?.length ?? 1) - 1, this.cursor.idx + 1);
    }
    const length = player.cols[this.cursor.col]?.length ?? 0;
    this.cursor.idx = Math.max(0, Math.min(this.cursor.idx, length - 1));
  }

  private activateCursor(): void {
    if (this.cursor.row === "top") {
      if (this.cursor.col < 4) this.cellClick(this.cursor.col);
      else this.foundationClick(this.cursor.col - 4);
      return;
    }
    const col = this.session?.player.cols[this.cursor.col] ?? [];
    if (col.length) this.columnCardClick(this.cursor.col, Math.min(this.cursor.idx, col.length - 1));
    else this.columnBaseClick(this.cursor.col);
  }

  private onPadControl(control: string): void {
    if (this.disposed || !this.session) return;
    if (this.shell.isPaused() || this.shell.isDialogOpen()) return;
    if (control === "hint") {
      this.doHint();
      return;
    }
    if (control === "auto") {
      this.runAuto();
      return;
    }
    if (control === "select") {
      this.kbActive = true;
      this.activateCursor();
      this.render();
      return;
    }
    if (control === "left" || control === "right" || control === "up" || control === "down") {
      this.kbActive = true;
      this.moveCursor(control);
      this.render();
    }
  }

  private onZoneDown(pointer: Phaser.Input.Pointer, gameObject: Phaser.GameObjects.GameObject): void {
    if (this.disposed || !this.session) return;
    if (this.shell.isPaused() || this.shell.isDialogOpen()) return;
    const target = gameObject.getData("target") as ZoneTarget | undefined;
    if (!target) return;
    this.kbActive = false;
    if (this.session.currentPhase !== "play") return;

    if (pointer.rightButtonDown()) {
      this.sendHomeTarget(target);
      this.render();
      return;
    }

    const key = zoneKey(target);
    const now = this.time.now;
    const isDouble = this.lastPress !== null && this.lastPress.key === key && now - this.lastPress.at < 350;
    this.lastPress = isDouble ? null : { key, at: now };
    this.cancelLongPress();
    if (isDouble) {
      this.sendHomeTarget(target);
      this.render();
      return;
    }
    this.longPressTimer = this.time.delayedCall(450, () => {
      this.longPressTimer = undefined;
      this.sendHomeTarget(target);
      this.render();
    });
    this.activateTarget(target);
  }

  private activateTarget(target: ZoneTarget): void {
    if (target.kind === "cell") this.cellClick(target.index);
    else if (target.kind === "foundation") this.foundationClick(target.index);
    else if (target.cardIndex === null) this.columnBaseClick(target.index);
    else this.columnCardClick(target.index, target.cardIndex);
  }

  private cancelLongPress(): void {
    this.longPressTimer?.remove();
    this.longPressTimer = undefined;
  }

  /* ---------------------------------------------------------------- */
  /*  Rendering                                                        */
  /* ---------------------------------------------------------------- */

  private metrics(width: number, height: number, maxStack: number): Metrics {
    const pad = width < 520 ? 8 : 14;
    const gap = width < 520 ? 5 : 8;
    const bottomReserve = Math.min(150, Math.max(70, height * 0.18));
    const available = Math.max(180, height - bottomReserve);
    let cw = Math.floor((width - pad * 2 - gap * 7) / 8);
    cw = Math.max(30, Math.min(90, cw));
    const heightFor = (cardWidth: number): number => {
      const cardHeight = Math.round(cardWidth * 1.42);
      const offset = stackOffset(maxStack, cardHeight);
      const stackHeight = maxStack > 1 ? offset * (maxStack - 1) + cardHeight : cardHeight;
      return pad * 2 + cardHeight + Math.round(gap * 2) + stackHeight;
    };
    for (let i = 0; i < 6 && heightFor(cw) > available && cw > 22; i += 1) {
      cw = Math.max(22, Math.floor(cw * ((available - pad * 2) / heightFor(cw))));
    }
    const ch = Math.round(cw * 1.42);
    const boardW = pad * 2 + cw * 8 + gap * 7;
    return {
      pad,
      gap,
      cw,
      ch,
      pitch: cw + gap,
      topY: pad,
      colY: pad + ch + Math.round(gap * 2),
      boardW,
      originX: Math.max(0, Math.floor((width - boardW) / 2)),
    };
  }

  private addText(x: number, y: number, content: string, style: Phaser.Types.GameObjects.Text.TextStyle = {}): Phaser.GameObjects.Text {
    const text = this.add.text(x, y, content, { fontFamily: FONT, color: MUTED_TEXT, ...style });
    this.texts.push(text);
    return text;
  }

  private addZone(target: ZoneTarget, x: number, y: number, width: number, height: number): void {
    const zone = this.add.zone(x, y, width, height).setOrigin(0, 0);
    zone.setData("target", target);
    zone.setInteractive(new Phaser.Geom.Rectangle(0, 0, width, height), Phaser.Geom.Rectangle.Contains);
    this.zones.push(zone);
  }

  private isSelectedTarget(target: ZoneTarget): boolean {
    const selection = this.selection;
    if (!selection) return false;
    if (target.kind === "cell") return selection.src === "cell" && selection.cell === target.index;
    if (target.kind === "column" && target.cardIndex !== null) {
      return selection.src === "col" && selection.col === target.index && target.cardIndex >= selection.idx;
    }
    return false;
  }

  private isHintFromTarget(target: ZoneTarget): boolean {
    const hint = this.hint;
    if (!hint) return false;
    const from = hint.from;
    if (from.zone === "col") {
      return target.kind === "column" && target.index === from.col && target.cardIndex !== null && target.cardIndex >= from.idx;
    }
    return target.kind === "cell" && target.index === from.cell;
  }

  private isHintToTarget(target: ZoneTarget): boolean {
    const hint = this.hint;
    if (!hint) return false;
    const to = hint.to;
    if (to.zone === "col") {
      if (target.kind !== "column" || target.index !== to.col) return false;
      if (target.cardIndex === null) return true;
      return target.cardIndex === (this.session?.player.cols[target.index]?.length ?? 0) - 1;
    }
    if (to.zone === "found") {
      return target.kind === "foundation" && (to.fi === target.index || to.fi < 0);
    }
    return target.kind === "cell" && target.index === to.cell;
  }

  private isCursorTarget(target: ZoneTarget): boolean {
    if (!this.kbActive) return false;
    if (this.cursor.row === "top") {
      if (target.kind === "cell") return target.index === this.cursor.col;
      if (target.kind === "foundation") return target.index === this.cursor.col - 4;
      return false;
    }
    if (target.kind !== "column" || target.index !== this.cursor.col) return false;
    if (target.cardIndex !== null) return target.cardIndex === this.cursor.idx;
    return (this.session?.player.cols[target.index]?.length ?? 0) === 0;
  }

  private drawSlot(x: number, y: number, width: number, height: number, target: ZoneTarget, label: string, filled = true): void {
    const hint = this.isHintToTarget(target);
    const cursor = this.isCursorTarget(target);
    if (filled) this.gfx?.fillStyle(SLOT_FILL, 0.55).fillRoundedRect(x, y, width, height, 6);
    this.gfx?.lineStyle(1, hint ? AMBER : SLOT_LINE, hint ? 1 : 0.85).strokeRoundedRect(x, y, width, height, 6);
    if (label) {
      this.addText(x + width / 2, y + height / 2, label, { color: MUTED_TEXT, fontSize: `${Math.max(10, Math.round(width * 0.34))}px`, fontStyle: "bold" }).setOrigin(0.5).setAlpha(0.55);
    }
    if (hint) this.gfx?.lineStyle(2, AMBER, 1).strokeRoundedRect(x - 2, y - 2, width + 4, height + 4, 8);
    if (cursor) this.gfx?.lineStyle(2, CURSOR, 1).strokeRoundedRect(x - 2, y - 2, width + 4, height + 4, 8);
  }

  private drawCard(card: Card, x: number, y: number, m: Metrics, target: ZoneTarget): void {
    const width = m.cw;
    const height = m.ch;
    const radius = Math.max(3, Math.min(7, Math.round(width * 0.1)));
    const selected = this.isSelectedTarget(target);
    const hint = this.isHintFromTarget(target) || this.isHintToTarget(target);
    const cursor = this.isCursorTarget(target);

    this.gfx?.fillStyle(0x000000, 0.28).fillRoundedRect(x + 1, y + 2, width, height, radius);
    this.gfx
      ?.fillStyle(CARD_FACE, 1)
      .lineStyle(1, CARD_EDGE, 1)
      .fillRoundedRect(x, y, width, height, radius)
      .strokeRoundedRect(x, y, width, height, radius);

    const color = isRed(card.suit) ? RED_TEXT : BLACK_TEXT;
    const left = Math.max(3, Math.round(width * 0.08));
    const top = Math.max(2, Math.round(height * 0.04));
    const rankSize = Math.max(10, Math.round(width * 0.3));
    const suitSize = Math.max(9, Math.round(width * 0.26));
    const symbol = SUIT_SYMBOLS[card.suit] ?? "";
    this.addText(x + left, y + top, rankLabel(card.rank), { fontSize: `${rankSize}px`, color, fontStyle: "bold" });
    this.addText(x + left, y + top + rankSize + 1, symbol, { fontSize: `${suitSize}px`, color });
    this.addText(x + width / 2, y + height * 0.62, symbol, { fontSize: `${Math.round(width * 0.72)}px`, color })
      .setOrigin(0.5)
      .setAlpha(0.14);

    if (selected) this.gfx?.lineStyle(3, ACCENT, 1).strokeRoundedRect(x - 1, y - 1, width + 2, height + 2, radius + 1);
    if (hint) this.gfx?.lineStyle(3, AMBER, 1).strokeRoundedRect(x - 1, y - 1, width + 2, height + 2, radius + 1);
    if (cursor) this.gfx?.lineStyle(2, CURSOR, 1).strokeRoundedRect(x - 3, y - 3, width + 6, height + 6, radius + 2);
  }

  private render(): void {
    if (this.disposed || !this.session || !this.gfx) return;
    const width = this.scale.width;
    const height = this.scale.height;
    const player = this.session.player;
    const maxStack = player.cols.reduce((max, col) => Math.max(max, col.length), 1);
    const m = this.metrics(width, height, maxStack);

    this.gfx.clear();
    for (const text of this.texts) text.destroy();
    this.texts = [];
    for (const zone of this.zones) zone.destroy();
    this.zones = [];

    this.gfx.fillStyle(0x0b1120, 1).fillRect(0, 0, width, height);
    const tableTop = Math.max(0, m.topY - 6);
    this.gfx
      .fillStyle(TABLE_FILL, 1)
      .lineStyle(1, TABLE_LINE, 1)
      .fillRoundedRect(m.originX - 8, tableTop, m.boardW + 16, height - tableTop - 6, 14)
      .strokeRoundedRect(m.originX - 8, tableTop, m.boardW + 16, height - tableTop - 6, 14);

    for (let i = 0; i < 4; i += 1) {
      const x = m.originX + m.pad + i * m.pitch;
      const target: ZoneTarget = { kind: "cell", index: i };
      const card = player.free[i];
      if (card) this.drawCard(card, x, m.topY, m, target);
      else this.drawSlot(x, m.topY, m.cw, m.ch, target, "");
      this.addZone(target, x, m.topY, m.cw, m.ch);
    }

    for (let i = 0; i < 4; i += 1) {
      const x = m.originX + m.pad + (4 + i) * m.pitch;
      const target: ZoneTarget = { kind: "foundation", index: i };
      const card = player.found[i];
      if (card) this.drawCard(card, x, m.topY, m, target);
      else this.drawSlot(x, m.topY, m.cw, m.ch, target, "A");
      this.addZone(target, x, m.topY, m.cw, m.ch);
    }

    for (let c = 0; c < 8; c += 1) {
      const col = player.cols[c] ?? [];
      const x = m.originX + m.pad + c * m.pitch;
      const offset = stackOffset(col.length, m.ch);
      const stackHeight = col.length ? offset * (col.length - 1) + m.ch : m.ch;
      const baseTarget: ZoneTarget = { kind: "column", index: c, cardIndex: null };
      if (col.length === 0) this.drawSlot(x, m.colY, m.cw, stackHeight, baseTarget, "");
      this.addZone(baseTarget, x, m.colY, m.cw, stackHeight);
      for (let i = 0; i < col.length; i += 1) {
        const card = col[i];
        if (!card) continue;
        const target: ZoneTarget = { kind: "column", index: c, cardIndex: i };
        const y = m.colY + offset * i;
        this.drawCard(card, x, y, m, target);
        this.addZone(target, x, y, m.cw, m.ch);
      }
    }
  }
}
