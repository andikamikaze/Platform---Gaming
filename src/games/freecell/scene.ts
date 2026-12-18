/*
 * FreeCell scene - Phaser view and input for FreeCell.
 * Rules live in logic.ts, progress in session.ts, levels in levels.ts.
 *
 * Visuals follow the retro OS 9x pixel kit: a teal dithered desktop, a silver
 * table window around a sunken green felt well, chunky white card slabs with
 * stamped suit pips and sunken free-cell / foundation wells. State marks share
 * one language: solid accent frame = selected, dashed lime = hint, solid paper
 * = just moved, dotted inset = keyboard cursor. Game rules are unchanged.
 */
import Phaser from "phaser";
import { h } from "../../app/dom";
import {
  DITHER,
  MIX,
  VGA,
  bevelRect,
  cartridge,
  ditherFill,
  hardShadow,
  hex,
  patternTexture,
  pixelRect,
  pixelTextStyle,
  stampSprite,
  wellRect,
} from "../../engine/pixel";
import { cheatAction, cheatSection, cheatToggle, type CheatLevelNav } from "../../shell/CheatMenu";
import type { GameShell } from "../../shell/GameShell";
import {
  fitFound,
  isRed,
  rankLabel,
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

/* The cartridge supplies the shared accent set for this game. */
const C = cartridge("freecell");

const DESKTOP = VGA.teal;
const DESKTOP_DEEP = MIX.deepTeal;
const FELT = C.field;
const FELT_DEEP = C.fieldDeep;
const CHROME = VGA.silver;
const CHROME_LIGHT = VGA.white;
const CHROME_DARK = MIX.inkMuted;
const PAPER = VGA.white;
const INK = VGA.black;
const WELL_DEEP = C.fieldDeep;
const SELECTED = C.accent;
const HINT = VGA.lime;
const WILD = VGA.magenta;
/* Maroon keeps the red suits red while clearing AA on the white card slab
 * (pure VGA red sits at ~4:1). Ink companions keep every state mark visible
 * on both the white cards and the dark wells. */
const RED_INK = VGA.maroon;

/*
 * Card pips are stamped character-grid sprites (no font glyphs), indexed by
 * the Suit order in logic.ts: 0 spade, 1 heart, 2 diamond, 3 club.
 */
const SUIT_ROWS: readonly (readonly string[])[] = [
  ["...#...", "..###..", ".#####.", "#######", "#######", ".#####.", "..###..", "...#...", "..###.."],
  [".##.##.", "#######", "#######", "#######", ".#####.", "..###..", "...#..."],
  ["...#...", "..###..", ".#####.", "#######", ".#####.", "..###..", "...#..."],
  ["..###..", "..###..", ".##.##.", "#######", "#######", ".#####.", "..###..", "...#...", "..###.."],
];

/* 3x5 pixel digits for the card corner rank; A/10/J/Q/K included. */
const GLYPHS: Record<string, readonly string[]> = {
  "0": ["###", "#.#", "#.#", "#.#", "###"],
  "1": [".#.", "##.", ".#.", ".#.", "###"],
  "2": ["##.", "..#", ".#.", "#..", "###"],
  "3": ["##.", "..#", ".#.", "..#", "##."],
  "4": ["#.#", "#.#", "###", "..#", "..#"],
  "5": ["###", "#..", "##.", "..#", "##."],
  "6": [".##", "#..", "###", "#.#", "###"],
  "7": ["###", "..#", ".#.", ".#.", ".#."],
  "8": ["###", "#.#", "###", "#.#", "###"],
  "9": ["###", "#.#", "###", "..#", "##."],
  A: [".#.", "#.#", "###", "#.#", "#.#"],
  J: ["..#", "..#", "..#", "#.#", ".#."],
  Q: ["###", "#.#", "#.#", "###", "..#"],
  K: ["#.#", "##.", "#..", "##.", "#.#"],
};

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
  private desktop?: Phaser.GameObjects.TileSprite;
  private frameG?: Phaser.GameObjects.Graphics;
  private felt?: Phaser.GameObjects.TileSprite;
  private gfx?: Phaser.GameObjects.Graphics;
  private toastG?: Phaser.GameObjects.Graphics;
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
  private lastMove: { target: ZoneTarget } | null = null;
  private lastMoveTimer?: Phaser.Time.TimerEvent;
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
    this.cameras.main.setBackgroundColor(DESKTOP);
    this.desktop = this.add
      .tileSprite(
        0,
        0,
        2,
        2,
        patternTexture(this, "freecell-desktop", DESKTOP, DESKTOP_DEEP, DITHER.check50, 2),
      )
      .setOrigin(0)
      .setDepth(-3);
    this.frameG = this.add.graphics().setDepth(0);
    this.felt = this.add
      .tileSprite(0, 0, 2, 2, patternTexture(this, "freecell-felt", FELT, FELT_DEEP, DITHER.check25, 2))
      .setOrigin(0)
      .setDepth(1);
    this.gfx = this.add.graphics().setDepth(2);
    this.toastG = this.add.graphics().setDepth(40);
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

  /** Pause menu: wipe progress and start the campaign over at level 1. */
  newGame(): void {
    if (!this.session) return;
    this.shell.hideDialog("result");
    this.shell.hideDialog("help");
    this.shell.hideDialog("cheats");
    this.session.newGame();
    this.resetClient();
    this.render();
    this.syncHud();
  }

  /** Loads an arbitrary level for practice; progress is never saved. */
  loadLevel(index: number): void {
    if (!this.session) return;
    this.shell.hideDialog("result");
    this.session.cheatJump(index);
    this.resetClient();
    this.render();
    this.syncHud();
  }

  /** Level block for the shared cheat menu. */
  cheatLevels(): CheatLevelNav {
    const level = this.session?.level ?? 1;
    return {
      level,
      hint: `Levels 1-${CAMPAIGN_LEVELS}, 101+ endless. Jumps are practice runs.`,
      select: (index) => this.loadLevel(index),
      next: () => this.loadLevel(level + 1),
      prev: () => this.loadLevel(level - 1),
    };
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
    this.shell.showCheats({
      note: this.wildArmed
        ? "Wild move is armed: the next placement ignores the rules."
        : "Wild move lets the next placement ignore the rules.",
      sections: [
        cheatSection("toggles", "Toggles", [
          cheatToggle("wild", "Wild move", this.wildArmed, () => this.toggleWild()),
        ]),
        cheatSection("actions", "Actions", [
          cheatAction("home", "Auto home", () => this.runAuto()),
          cheatAction("pull", "Pull next cards", () => this.runPull()),
          cheatAction("hint", "Hint", () => this.doHint()),
          cheatAction("win", "Instant win", () => this.runWin(), { variant: "primary" }),
        ]),
      ],
    });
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
    this.lastMove = null;
    this.lastMoveTimer?.remove();
    this.lastMoveTimer = undefined;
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
    const count =
      selection.src === "col"
        ? Math.max(1, (this.session?.player.cols[selection.col]?.length ?? 0) - selection.idx)
        : 1;
    const feedback = this.session?.tryMove(from, to, this.wildArmed) ?? { ok: false };
    if (!feedback.ok) {
      if (feedback.message) this.flash(feedback.message);
      return false;
    }
    this.markLastMove(to, count);
    this.selection = null;
    this.wildArmed = false;
    this.hint = undefined;
    this.afterAction();
    return true;
  }

  /** Keeps a moved run outlined for a beat so the eye can follow it. */
  private markLastMove(to: MoveTarget, count: number): void {
    let target: ZoneTarget;
    if (to.zone === "col") {
      const length = this.session?.player.cols[to.col]?.length ?? 0;
      target = { kind: "column", index: to.col, cardIndex: Math.max(0, length - count) };
    } else if (to.zone === "cell") {
      target = { kind: "cell", index: to.cell };
    } else {
      if (to.fi < 0) return;
      target = { kind: "foundation", index: to.fi };
    }
    this.lastMove = { target };
    this.lastMoveTimer?.remove();
    this.lastMoveTimer = this.time.delayedCall(1400, () => {
      this.lastMove = null;
      this.lastMoveTimer = undefined;
      this.render();
    });
  }

  private sendHome(from: MoveSource): void {
    const player = this.session?.player;
    const head = player
      ? from.zone === "col"
        ? player.cols[from.col]?.[from.idx]
        : player.free[from.cell]
      : undefined;
    const slot = player && head ? fitFound(player, head) : -1;
    const feedback = this.session?.sendHome(from) ?? { ok: false };
    if (!feedback.ok) {
      if (feedback.message) this.flash(feedback.message);
      return;
    }
    if (slot >= 0) this.markLastMove({ zone: "found", fi: slot }, 1);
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
    this.flash(`Hint: move ${this.describeSource(move.from)} to ${this.describeTarget(move.to)}.`);
  }

  private describeSource(from: MoveSource): string {
    const card =
      from.zone === "col" ? this.session?.player.cols[from.col]?.[from.idx] : this.session?.player.free[from.cell];
    const where = from.zone === "col" ? `column ${from.col + 1}` : `free cell ${from.cell + 1}`;
    if (!card) return where;
    const suit = ["spades", "hearts", "diamonds", "clubs"][card.suit] ?? "card";
    return `${rankLabel(card.rank)} of ${suit} in ${where}`;
  }

  private describeTarget(to: MoveTarget): string {
    if (to.zone === "col") return `column ${to.col + 1}`;
    if (to.zone === "cell") return `free cell ${to.cell + 1}`;
    return to.fi >= 0 ? "the foundation" : "a foundation";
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

  /** OS message box in the table's bottom margin instead of a floating card. */
  private flash(message: string): void {
    this.toastTimer?.remove();
    this.toastText?.destroy();
    this.toastG?.clear();

    const cx = Math.round(this.scale.width / 2);
    const cy = this.scale.height - 22;
    const text = this.add
      .text(0, 0, message, {
        ...pixelTextStyle(12, hex(INK), { bold: true }),
        align: "center",
        wordWrap: { width: Math.max(160, this.scale.width - 80) },
      })
      .setOrigin(0.5)
      .setDepth(50);
    const tw = Math.ceil(Number(text.width) || 160);
    const th = Math.ceil(Number(text.height) || 16);
    const boxW = Math.min(this.scale.width - 16, tw + 24);
    const boxH = th + 12;
    const bx = cx - Math.floor(boxW / 2);
    const by = cy - Math.floor(boxH / 2);
    const g = this.toastG;
    if (g) {
      hardShadow(g, bx, by, boxW, boxH, 2);
      bevelRect(g, bx, by, boxW, boxH, {
        fill: CHROME,
        light: CHROME_LIGHT,
        dark: CHROME_DARK,
        thickness: 2,
      });
    }
    text.setPosition(cx, cy);
    this.toastText = text;
    this.toastTimer = this.time.delayedCall(2400, () => {
      text.destroy();
      g?.clear();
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
    const text = this.add
      .text(x, y, content, { ...pixelTextStyle(12, hex(VGA.white)), ...style })
      .setDepth(3);
    this.texts.push(text);
    return text;
  }

  private addZone(target: ZoneTarget, x: number, y: number, width: number, height: number, hitPad = 0): void {
    const px = Math.round(x) - hitPad;
    const py = Math.round(y);
    const pw = Math.round(width) + hitPad * 2;
    const ph = Math.round(height);
    const zone = this.add.zone(px, py, pw, ph).setOrigin(0, 0);
    zone.setData("target", target);
    zone.setInteractive(new Phaser.Geom.Rectangle(0, 0, pw, ph), Phaser.Geom.Rectangle.Contains);
    const input = zone.input;
    if (input) input.cursor = "pointer";
    this.zones.push(zone);
  }

  /* --------------------------- state marks --------------------------- */

  private targetBounds(
    m: Metrics,
    target: ZoneTarget,
  ): { x: number; y: number; w: number; h: number } | null {
    if (target.kind === "cell" || target.kind === "foundation") {
      const slot = target.kind === "cell" ? target.index : 4 + target.index;
      return { x: m.originX + m.pad + slot * m.pitch, y: m.topY, w: m.cw, h: m.ch };
    }
    const col = this.session?.player.cols[target.index] ?? [];
    const x = m.originX + m.pad + target.index * m.pitch;
    if (target.cardIndex === null) {
      const offset = stackOffset(col.length, m.ch);
      const stackHeight = col.length ? offset * (col.length - 1) + m.ch : m.ch;
      return { x, y: m.colY, w: m.cw, h: stackHeight };
    }
    if (!col.length) return null;
    const index = Math.max(0, Math.min(target.cardIndex, col.length - 1));
    const offset = stackOffset(col.length, m.ch);
    return {
      x,
      y: m.colY + offset * index,
      w: m.cw,
      h: offset * (col.length - 1 - index) + m.ch,
    };
  }

  private targetFromSource(from: MoveSource): ZoneTarget {
    return from.zone === "col"
      ? { kind: "column", index: from.col, cardIndex: from.idx }
      : { kind: "cell", index: from.cell };
  }

  private targetFromMove(to: MoveTarget): ZoneTarget | null {
    if (to.zone === "col") {
      const length = this.session?.player.cols[to.col]?.length ?? 0;
      return { kind: "column", index: to.col, cardIndex: length ? length - 1 : null };
    }
    if (to.zone === "cell") return { kind: "cell", index: to.cell };
    if (to.fi < 0) return null;
    return { kind: "foundation", index: to.fi };
  }

  private cursorTarget(): ZoneTarget {
    if (this.cursor.row === "top") {
      return this.cursor.col < 4
        ? { kind: "cell", index: this.cursor.col }
        : { kind: "foundation", index: this.cursor.col - 4 };
    }
    const col = this.session?.player.cols[this.cursor.col] ?? [];
    return {
      kind: "column",
      index: this.cursor.col,
      cardIndex: col.length ? Math.min(this.cursor.idx, col.length - 1) : null,
    };
  }

  /**
   * One mark language for every state: selected = solid accent frame,
   * hint = dashed lime, just-moved = solid paper, keyboard = dotted inset.
   * Each colour travels with an ink companion so it reads on cards and felt.
   */
  private markFrame(
    g: Phaser.GameObjects.Graphics,
    x: number,
    y: number,
    w: number,
    h: number,
    kind: "selected" | "wild" | "hint" | "moved" | "cursor",
  ): void {
    const px = Math.round(x);
    const py = Math.round(y);
    const pw = Math.round(w);
    const ph = Math.round(h);
    if (pw <= 4 || ph <= 4) return;

    if (kind === "cursor") {
      this.dashedRect(g, px + 3, py + 3, pw - 6, ph - 6, INK, 2, 2);
      this.dashedRect(g, px + 4, py + 4, pw - 8, ph - 8, PAPER, 2, 2);
      return;
    }

    this.frameRect(g, px - 4, py - 4, pw + 8, ph + 8, INK, 1);
    if (kind === "hint") {
      this.dashedRect(g, px - 3, py - 3, pw + 6, ph + 6, HINT, 3, 2, 2);
      return;
    }
    this.frameRect(g, px - 3, py - 3, pw + 6, ph + 6, kind === "selected" ? SELECTED : kind === "wild" ? WILD : PAPER, 2);
    if (kind === "wild") {
      // Flag tab: wild mode is a mode, not just a recoloured selection.
      pixelRect(g, px + pw - 9, py - 7, 13, 9, INK);
      pixelRect(g, px + pw - 8, py - 6, 11, 7, WILD);
    }
  }

  private drawStateMarks(m: Metrics): void {
    const g = this.gfx;
    if (!g) return;
    if (this.lastMove) {
      const bounds = this.targetBounds(m, this.lastMove.target);
      if (bounds) this.markFrame(g, bounds.x, bounds.y, bounds.w, bounds.h, "moved");
    }
    if (this.hint) {
      const from = this.targetBounds(m, this.targetFromSource(this.hint.from));
      const toTarget = this.targetFromMove(this.hint.to);
      const to = toTarget ? this.targetBounds(m, toTarget) : null;
      if (from) this.markFrame(g, from.x, from.y, from.w, from.h, "hint");
      if (to) this.markFrame(g, to.x, to.y, to.w, to.h, "hint");
    }
    if (this.selection) {
      const target: ZoneTarget =
        this.selection.src === "col"
          ? { kind: "column", index: this.selection.col, cardIndex: this.selection.idx }
          : { kind: "cell", index: this.selection.cell };
      const bounds = this.targetBounds(m, target);
      if (bounds) this.markFrame(g, bounds.x, bounds.y, bounds.w, bounds.h, this.wildArmed ? "wild" : "selected");
    }
    if (this.kbActive) {
      const bounds = this.targetBounds(m, this.cursorTarget());
      if (bounds) this.markFrame(g, bounds.x, bounds.y, bounds.w, bounds.h, "cursor");
    }
  }

  /* ------------------------------ table art ------------------------------ */

  private drawTable(m: Metrics): void {
    const g = this.frameG;
    if (!g) return;
    const width = this.scale.width;
    const height = this.scale.height;
    const frameX = Math.max(2, m.originX - 8);
    const frameY = Math.max(0, m.topY - 10);
    const frameW = Math.min(width - frameX - 2, m.boardW + 16);
    const frameH = height - frameY - 6;
    if (frameW <= 8 || frameH <= 8) return;

    g.clear();
    hardShadow(g, frameX, frameY, frameW, frameH, 3);
    bevelRect(g, frameX, frameY, frameW, frameH, {
      fill: CHROME,
      light: CHROME_LIGHT,
      dark: CHROME_DARK,
      thickness: 2,
    });
    bevelRect(g, frameX + 2, frameY + 2, frameW - 4, frameH - 4, {
      raised: false,
      fill: INK,
      light: CHROME_LIGHT,
      dark: CHROME_DARK,
      thickness: 2,
    });

    this.felt
      ?.setPosition(frameX + 4, frameY + 4)
      .setSize(Math.max(8, frameW - 8), Math.max(8, frameH - 8));
  }

  private frameRect(
    g: Phaser.GameObjects.Graphics,
    x: number,
    y: number,
    w: number,
    h: number,
    color: number,
    t = 2,
  ): void {
    const px = Math.round(x);
    const py = Math.round(y);
    const pw = Math.round(w);
    const ph = Math.round(h);
    if (pw <= 0 || ph <= 0) return;
    pixelRect(g, px, py, pw, t, color);
    pixelRect(g, px, py + ph - t, pw, t, color);
    pixelRect(g, px, py, t, ph, color);
    pixelRect(g, px + pw - t, py, t, ph, color);
  }

  private dashedRect(
    g: Phaser.GameObjects.Graphics,
    x: number,
    y: number,
    w: number,
    h: number,
    color: number,
    dash = 3,
    gap = 3,
    thickness = 1,
  ): void {
    const px = Math.round(x);
    const py = Math.round(y);
    const pw = Math.round(w);
    const ph = Math.round(h);
    if (pw <= 1 || ph <= 1) return;
    const t = Math.max(1, Math.round(thickness));
    const step = dash + gap;
    for (let dx = 0; dx < pw; dx += step) {
      const run = Math.min(dash, pw - dx);
      pixelRect(g, px + dx, py, run, t, color);
      pixelRect(g, px + dx, py + ph - t, run, t, color);
    }
    for (let dy = 0; dy < ph; dy += step) {
      const run = Math.min(dash, ph - dy);
      pixelRect(g, px, py + dy, t, run, color);
      pixelRect(g, px + pw - t, py + dy, t, run, color);
    }
  }

  /** Stamps a rank as pixel digits; returns the drawn width. */
  private drawRank(
    g: Phaser.GameObjects.Graphics,
    label: string,
    x: number,
    y: number,
    scale: number,
    color: number,
  ): number {
    let cx = Math.round(x);
    for (const ch of label) {
      const rows = GLYPHS[ch];
      if (rows) {
        stampSprite(g, rows, { "#": color }, cx + Math.round((3 * scale) / 2), y + Math.round((5 * scale) / 2), scale);
      }
      cx += 4 * scale;
    }
    return cx - scale - Math.round(x);
  }

  private drawCard(card: Card, x: number, y: number, m: Metrics): void {
    const g = this.gfx;
    if (!g) return;
    const width = m.cw;
    const height = m.ch;
    const px = Math.round(x);
    const py = Math.round(y);
    const ink = isRed(card.suit) ? RED_INK : INK;
    const suitRows = SUIT_ROWS[card.suit] ?? SUIT_ROWS[0] ?? [];

    // Hard 2px shadow, white slab, ink outline, one inner shade line.
    pixelRect(g, px + 2, py + 2, width, height, INK);
    pixelRect(g, px, py, width, height, PAPER);
    this.frameRect(g, px, py, width, height, INK, 1);
    pixelRect(g, px + 1, py + height - 2, width - 2, 1, MIX.silverLight);

    // Corner cluster: pixel-digit rank with the suit pip beside it.
    const rankScale = width >= 28 ? 2 : 1;
    const rankW = this.drawRank(g, rankLabel(card.rank), px + 3, py + 2, rankScale, ink);
    stampSprite(
      g,
      suitRows,
      { "#": ink },
      px + 3 + rankW + 5,
      py + 2 + Math.round((5 * rankScale) / 2),
      1,
    );

    // Big centred pip, sized by the card.
    const centerScale = Math.max(2, Math.min(4, Math.floor(width / 18)));
    stampSprite(g, suitRows, { "#": ink }, px + Math.floor(width / 2), py + Math.round(height * 0.62), centerScale);
  }

  private drawSlot(x: number, y: number, width: number, height: number, label = ""): void {
    const g = this.gfx;
    if (!g) return;
    const px = Math.round(x);
    const py = Math.round(y);
    const pw = Math.round(width);
    const ph = Math.round(height);
    if (pw <= 8 || ph <= 8) return;

    wellRect(g, px, py, pw, ph, INK, {
      light: CHROME_LIGHT,
      dark: CHROME_DARK,
      thickness: 2,
    });
    // Dithered card-back texture inside the well.
    ditherFill(g, px + 2, py + 2, pw - 4, ph - 4, INK, WELL_DEEP, DITHER.check25, 4);
    this.dashedRect(g, px + 5, py + 5, pw - 10, ph - 10, MIX.inkMuted, 3, 3);
    if (label) {
      const labelSize = pw >= 34 ? 24 : 16;
      this.addText(px + Math.floor(pw / 2), py + Math.floor(ph / 2), label, pixelTextStyle(labelSize, hex(VGA.gray), { family: "display" })).setOrigin(0.5);
    }
  }

  private render(): void {
    if (this.disposed || !this.session || !this.gfx) return;
    const width = this.scale.width;
    const height = this.scale.height;
    const player = this.session.player;
    const maxStack = player.cols.reduce((max, col) => Math.max(max, col.length), 1);
    const m = this.metrics(width, height, maxStack);

    this.desktop?.setSize(width, height);
    this.drawTable(m);

    this.gfx.clear();
    for (const text of this.texts) text.destroy();
    this.texts = [];
    for (const zone of this.zones) zone.destroy();
    this.zones = [];
    // Widen the horizontal hit band into the felt gap between columns.
    const hitPad = Math.floor(m.gap / 2);

    for (let i = 0; i < 4; i += 1) {
      const x = m.originX + m.pad + i * m.pitch;
      const target: ZoneTarget = { kind: "cell", index: i };
      const card = player.free[i];
      if (card) this.drawCard(card, x, m.topY, m);
      else this.drawSlot(x, m.topY, m.cw, m.ch);
      this.addZone(target, x, m.topY, m.cw, m.ch, hitPad);
    }

    for (let i = 0; i < 4; i += 1) {
      const x = m.originX + m.pad + (4 + i) * m.pitch;
      const target: ZoneTarget = { kind: "foundation", index: i };
      const card = player.found[i];
      if (card) this.drawCard(card, x, m.topY, m);
      else this.drawSlot(x, m.topY, m.cw, m.ch, "A");
      this.addZone(target, x, m.topY, m.cw, m.ch, hitPad);
    }

    // Groove between the free cells and the foundations: two different jobs.
    const dividerX = m.originX + m.pad + 4 * m.pitch - Math.floor(m.gap / 2) - 1;
    pixelRect(this.gfx, dividerX, m.topY, 1, m.ch, FELT_DEEP);
    pixelRect(this.gfx, dividerX + 1, m.topY, 1, m.ch, FELT);

    for (let c = 0; c < 8; c += 1) {
      const col = player.cols[c] ?? [];
      const x = m.originX + m.pad + c * m.pitch;
      const offset = stackOffset(col.length, m.ch);
      const stackHeight = col.length ? offset * (col.length - 1) + m.ch : m.ch;
      const baseTarget: ZoneTarget = { kind: "column", index: c, cardIndex: null };
      if (col.length === 0) this.drawSlot(x, m.colY, m.cw, stackHeight);
      // While a card is in hand the whole column band is a drop target.
      const baseHeight = this.selection ? Math.max(stackHeight, height - m.colY - 8) : stackHeight;
      this.addZone(baseTarget, x, m.colY, m.cw, baseHeight, hitPad);
      for (let i = 0; i < col.length; i += 1) {
        const card = col[i];
        if (!card) continue;
        const target: ZoneTarget = { kind: "column", index: c, cardIndex: i };
        const y = m.colY + offset * i;
        this.drawCard(card, x, y, m);
        this.addZone(target, x, y, m.cw, m.ch, hitPad);
      }
      // Keyboard shortcut legend (1-8 jump to a column), only when the row gap fits.
      if (m.gap >= 8) {
        this.addText(
          x + Math.floor(m.cw / 2),
          m.colY - 2,
          String(c + 1),
          pixelTextStyle(12, hex(VGA.white)),
        ).setOrigin(0.5, 1);
      }
    }

    this.drawStateMarks(m);
  }
}
