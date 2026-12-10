/*
 * Phaser view for Solitaire (Klondike race). Rules, deals and campaign state
 * live in logic.ts/levels.ts/session.ts; this file draws the table and turns
 * pointer, keyboard and touch-pad input into session actions.
 */
import Phaser from "phaser";
import { tokenColor, tokenValue } from "../../assets/tokens";
import type { GameShell } from "../../shell/GameShell";
import {
  type Board,
  type Card,
  canFoundation,
  canTableau,
  foundTotal,
  isRed,
  rankLabel,
} from "./logic";
import { SolitaireSession, levelLabel, type SolitaireResult } from "./session";

const BACKGROUND = tokenColor("color-bg", "dark") ?? 0x0f1218;
const PANEL = tokenColor("color-surface", "dark") ?? 0x171b23;
const EDGE = tokenColor("color-border", "dark") ?? 0x2b3340;
const TEXT = tokenValue("color-text", "dark") || "#e8ecf3";
const MUTED = tokenValue("color-text-muted", "dark") || "#9aa4b5";
const ACCENT = tokenColor("color-primary", "dark") ?? 0x7aa7ff;
const HINT = tokenColor("color-warning", "dark") ?? 0xf0b357;
const AMBER = 0xf59e0b;

const FACE = 0xf8fafc;
const FACE_EDGE = 0xcbd5e1;
const CARD_SHADOW = 0x0b1220;
const BACK = 0x1d4ed8;
const BACK_EDGE = 0x1e40af;
const BACK_PATTERN = 0x2563eb;
const RED_TEXT = "#dc2626";
const BLACK_TEXT = "#26262e";

const SUIT_GLYPH = ["\u2660", "\u2665", "\u2666", "\u2663"] as const;

/* Logical board geometry, ported from the legacy DOM layout. */
const CW = 64;
const CH = 90;
const PITCH = 72;
const PAD = 12;
const BOARD_W = 520;
const TOP_Y = PAD;
const WASTE_X = PAD + PITCH;
const FOUND_X = PAD + 3 * PITCH;
const COL_Y = PAD + CH + 20;
const UP_OFF = 26;
const DOWN_OFF = 12;
const STACK_BUDGET = 330;
const PAD_RESERVE = 112;

interface CardFlags {
  selected?: boolean;
  hint?: boolean;
}

export interface SolitaireSceneHooks {
  onHelp: () => void;
  onCheats: () => void;
}

export class SolitaireScene extends Phaser.Scene {
  private readonly shell: GameShell;
  private readonly hooks: SolitaireSceneHooks;
  private readonly session: SolitaireSession;

  private bg: Phaser.GameObjects.Graphics | null = null;
  private mainLayer: Phaser.GameObjects.Container | null = null;
  private oppLayer: Phaser.GameObjects.Container | null = null;
  private statusText: Phaser.GameObjects.Text | null = null;
  private oppLabel: Phaser.GameObjects.Text | null = null;

  private lastTap: { key: string; time: number } | null = null;
  private flashMessage = "";
  private flashTimer: Phaser.Time.TimerEvent | null = null;
  private hintTimer: Phaser.Time.TimerEvent | null = null;
  private resultTimer: Phaser.Time.TimerEvent | null = null;

  constructor(shell: GameShell, hooks: SolitaireSceneHooks) {
    super("solitaire");
    this.shell = shell;
    this.hooks = hooks;
    this.session = new SolitaireSession({
      onHud: () => this.refresh(),
      onResult: (result) => this.handleResult(result),
    });
  }

  create(): void {
    this.cameras.main.setBackgroundColor(BACKGROUND);
    this.bg = this.add.graphics().setDepth(0);
    this.oppLayer = this.add.container(0, 0).setDepth(1);
    this.mainLayer = this.add.container(0, 0).setDepth(2);
    this.oppLabel = this.add
      .text(0, 0, "BOT BOARD", { fontFamily: "monospace", fontSize: "10px", fontStyle: "bold", color: MUTED })
      .setDepth(3);
    this.statusText = this.add
      .text(0, 0, "", { fontFamily: "monospace", fontSize: "12px", color: TEXT, align: "center" })
      .setOrigin(0.5)
      .setDepth(4);

    this.input.mouse?.disableContextMenu();
    this.bindInput();
    this.scale.on("resize", this.layout, this);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.scale.off("resize", this.layout, this);
      this.flashTimer?.remove(false);
      this.hintTimer?.remove(false);
      this.resultTimer?.remove(false);
      this.input.keyboard?.removeAllListeners();
    });

    this.refresh();
  }

  update(): void {
    this.session.pause(this.shell.isPaused() || this.shell.isDialogOpen());
    this.session.tick();
    this.pollPad();
  }

  /* ------------------------------- public API ------------------------------- */

  setPaused(paused: boolean): void {
    this.session.pause(paused);
    if (paused) this.scene.pause();
    else this.scene.resume();
  }

  restartLevel(): void {
    this.shell.hideDialog("result");
    this.resultTimer?.remove(false);
    this.resultTimer = null;
    this.session.restart();
    this.lastTap = null;
    this.refresh();
  }

  nextLevel(): void {
    this.shell.hideDialog("result");
    this.resultTimer?.remove(false);
    this.resultTimer = null;
    this.session.next();
    this.lastTap = null;
    this.refresh();
  }

  hint(): void {
    if (this.frozen()) return;
    const hint = this.session.hintMove();
    if (!hint) {
      this.flash("No hint available right now.");
      return;
    }
    this.refresh();
    this.hintTimer?.remove(false);
    this.hintTimer = this.time.delayedCall(2600, () => {
      this.hintTimer = null;
      this.session.hint = null;
      this.refresh();
    });
  }

  undoCheat(): void {
    if (this.session.undo()) this.flash("Undid your last move.");
    else this.flash("Nothing to undo.");
  }

  collectCheat(): void {
    if (this.frozen()) return;
    if (this.session.match.turn !== 0) {
      this.flash("Auto-collect only works on your turn.");
      return;
    }
    this.session.collectFoundations();
  }

  revealCheat(): void {
    this.session.revealAll();
  }

  resetPassesCheat(): void {
    this.session.resetPasses();
  }

  wildCheat(): void {
    this.session.armWild();
  }

  get canUndo(): boolean {
    return this.session.canUndo;
  }

  /* -------------------------------- lifecycle ------------------------------- */

  private frozen(): boolean {
    return this.shell.isPaused() || this.shell.isDialogOpen() || this.session.over;
  }

  private refresh(): void {
    this.updateHud();
    this.renderAll();
  }

  private updateHud(): void {
    const session = this.session;
    const match = session.match;
    let turn: string;
    if (match.phase === "over") {
      turn = match.winner === "draw" ? "Draw" : match.winner === 0 ? "You win" : "You lose";
    } else if (match.turn === 1) {
      turn = "Bot";
    } else {
      turn = session.board.stuck ? "Stuck" : "You";
    }
    this.shell.setChip("level", levelLabel(session.levelIndex));
    this.shell.setChip("turn", turn);
    this.shell.setChip("found", `${foundTotal(session.board)}/52`);
    this.shell.setChip("moves", String(session.board.moves));
    this.shell.setChip("pass", `${session.passesLeft}/3`);
    this.shell.setChip("bot", `${foundTotal(session.botBoard)}/52`);
    this.shell.setChip("best", session.bestLabel);
    this.updateStatus();
  }

  private updateStatus(): void {
    const last = this.session.match.turn === 1 ? this.session.match.last[1] : this.session.match.last[0];
    this.statusText?.setText(this.flashMessage || last || "");
  }

  private flash(message: string): void {
    this.flashMessage = message;
    this.updateStatus();
    this.flashTimer?.remove(false);
    this.flashTimer = this.time.delayedCall(2200, () => {
      this.flashTimer = null;
      this.flashMessage = "";
      this.updateStatus();
    });
  }

  /* ---------------------------------- input --------------------------------- */

  private bindInput(): void {
    const keyboard = this.input.keyboard;
    keyboard?.on("keydown-D", () => this.guard(() => this.session.drawOrRecycle()));
    keyboard?.on("keydown-SPACE", (event: KeyboardEvent) => {
      event.preventDefault();
      this.guard(() => this.session.drawOrRecycle());
    });
    keyboard?.on("keydown-A", () => this.guard(() => this.session.autoFoundation()));
    keyboard?.on("keydown-F", () => this.guard(() => this.sendSelectedToFoundation()));
    keyboard?.on("keydown-UP", () => this.guard(() => this.sendSelectedToFoundation()));
    keyboard?.on("keydown-LEFT", () => this.guard(() => this.session.moveCursor(-1)));
    keyboard?.on("keydown-RIGHT", () => this.guard(() => this.session.moveCursor(1)));
    keyboard?.on("keydown-ENTER", () => this.guard(() => this.activateCursor()));
    keyboard?.on("keydown-DOWN", () => this.guard(() => this.activateCursor()));
    for (let c = 0; c < 7; c += 1) {
      keyboard?.on(`keydown-${["ONE", "TWO", "THREE", "FOUR", "FIVE", "SIX", "SEVEN"][c]}`, () =>
        this.guard(() => this.session.columnKey(c)),
      );
    }
    keyboard?.on("keydown-H", () => this.toggleHelp());
    keyboard?.on("keydown-C", () => this.toggleCheats());
    keyboard?.on("keydown-R", () => this.guard(() => this.restartLevel()));
    keyboard?.on("keydown-N", () => {
      if (this.session.over) this.nextLevel();
    });
    keyboard?.on("keydown-V", () => this.session.toggleOpponent());
    keyboard?.on("keydown-U", () => this.undoCheat());
    keyboard?.on("keydown-I", () => this.hint());
  }

  private guard(run: () => void): void {
    if (this.frozen()) return;
    run();
  }

  private toggleHelp(): void {
    if (this.shell.isDialogOpen("help")) {
      this.shell.hideDialog("help");
      return;
    }
    if (this.shell.isDialogOpen()) return;
    this.hooks.onHelp();
  }

  private toggleCheats(): void {
    if (this.shell.isDialogOpen("cheats")) {
      this.shell.hideDialog("cheats");
      return;
    }
    if (this.shell.isDialogOpen()) return;
    this.hooks.onCheats();
  }

  private pollPad(): void {
    const shell = this.shell;
    if (shell.consumePress(0, "left")) this.guard(() => this.session.moveCursor(-1));
    if (shell.consumePress(0, "right")) this.guard(() => this.session.moveCursor(1));
    if (shell.consumePress(0, "up")) this.guard(() => this.session.drawOrRecycle());
    if (shell.consumePress(0, "down")) this.guard(() => this.session.autoFoundation());
    if (shell.consumePress(0, "act")) this.guard(() => this.activateCursor());
    if (shell.consumePress(0, "draw")) this.guard(() => this.session.drawOrRecycle());
    if (shell.consumePress(0, "auto")) this.guard(() => this.session.autoFoundation());
    if (shell.consumePress(0, "cancel")) {
      this.session.selected = null;
      this.session.hint = null;
      this.refresh();
    }
    if (shell.consumePress(0, "opp")) this.session.toggleOpponent();
    if (shell.consumePress(0, "hint")) this.hint();
  }

  private activateCursor(): void {
    if (this.session.cursor >= 0) this.session.columnKey(this.session.cursor);
  }

  private sendSelectedToFoundation(): void {
    const selected = this.session.selected;
    if (!selected || selected.cards.length !== 1) {
      this.flash("Select a single card first.");
      return;
    }
    const from =
      selected.src === "waste"
        ? ({ z: "waste" } as const)
        : ({ z: "col", c: selected.col, i: selected.idx } as const);
    if (!this.session.sendTopToFoundation(from)) this.flash("That card cannot reach a foundation yet.");
  }

  /** Single click vs double click vs right click on the same target. */
  private tapped(
    key: string,
    pointer: Phaser.Input.Pointer,
    single: () => void,
    double?: () => void,
  ): void {
    if (double && pointer.rightButtonDown()) {
      double();
      return;
    }
    const now = this.time.now;
    if (double && this.lastTap && this.lastTap.key === key && now - this.lastTap.time < 320) {
      this.lastTap = null;
      double();
      return;
    }
    this.lastTap = { key, time: now };
    single();
  }

  /* --------------------------------- board ---------------------------------- */

  private colOffsets(col: readonly Card[]): { up: number; down: number } {
    let need = 0;
    for (let i = 0; i < col.length - 1; i += 1) need += col[i]?.up ? UP_OFF : DOWN_OFF;
    if (need <= STACK_BUDGET) return { up: UP_OFF, down: DOWN_OFF };
    const k = STACK_BUDGET / need;
    return { up: Math.max(11, UP_OFF * k), down: Math.max(3, DOWN_OFF * k) };
  }

  private stackY(col: readonly Card[], idx: number, off: { up: number; down: number }): number {
    let y = 0;
    for (let i = 0; i < idx; i += 1) y += col[i]?.up ? off.up : off.down;
    return Math.round(y);
  }

  private boardHeight(board: Board): number {
    let maxBottom = CH;
    for (const col of board.cols) {
      const stackH = col.length > 0 ? this.stackY(col, col.length - 1, this.colOffsets(col)) + CH : CH;
      if (stackH > maxBottom) maxBottom = stackH;
    }
    return COL_Y + maxBottom + PAD;
  }

  private renderAll(): void {
    if (this.mainLayer) {
      this.mainLayer.removeAll(true);
      this.paintBoard(this.mainLayer, this.session.board, !this.frozen());
    }
    if (this.oppLayer) {
      this.oppLayer.removeAll(true);
      if (this.session.opponentOpen) this.paintBoard(this.oppLayer, this.session.botBoard, false);
      this.oppLayer.setVisible(this.session.opponentOpen);
    }
    this.layout();
    this.updateStatus();
  }

  private paintBoard(layer: Phaser.GameObjects.Container, board: Board, interactive: boolean): void {
    const myTurn = interactive && this.session.match.turn === 0 && !board.stuck;
    const selected = interactive ? this.session.selected : null;
    const hint = interactive ? this.session.hint : null;
    const cursor = interactive ? this.session.cursor : -1;

    const okCol = (c: number): boolean => {
      if (!selected || !myTurn) return false;
      if (selected.src === "col" && selected.col === c) return false;
      const head = selected.cards[0];
      if (!head) return false;
      const dest = board.cols[c] ?? [];
      return board.wild || canTableau(head, dest[dest.length - 1] ?? null);
    };
    const okFound = (f: number): boolean => {
      if (!selected || !myTurn || selected.cards.length !== 1) return false;
      const head = selected.cards[0];
      if (!head) return false;
      const pile = board.found[f] ?? [];
      return board.wild || canFoundation(head, pile[pile.length - 1] ?? null);
    };

    const hintFromCol = hint && "from" in hint && hint.from.z === "col" ? hint.from : null;
    const hintFromWaste = hint && "from" in hint && hint.from.z === "waste";
    const hintToCol = hint && "to" in hint && hint.to.z === "col" ? hint.to.c : -1;
    const hintToFound = hint && "to" in hint && hint.to.z === "found" ? hint.to.f : -1;
    const hintDraw = Boolean(hint && "type" in hint && hint.type === "draw");

    /* stock */
    if (board.stock.length > 0) {
      layer.add(
        this.makeBack(
          PAD,
          TOP_Y,
          board.stock.length,
          interactive ? (pointer) => this.tapped("stock", pointer, () => this.onStock()) : undefined,
          hintDraw,
        ),
      );
    } else if (this.session.canRecycle && board === this.session.board) {
      layer.add(
        this.makeSlot(
          PAD,
          TOP_Y,
          CW,
          CH,
          "\u21bb",
          interactive ? () => this.onStock() : undefined,
          hintDraw,
        ),
      );
    } else {
      layer.add(this.makeSlot(PAD, TOP_Y, CW, CH, "\u00d7", undefined, false));
    }

    /* waste */
    const wasteTop = board.waste[board.waste.length - 1];
    if (wasteTop) {
      const isSelected = selected?.src === "waste";
      const isHint = Boolean(hintFromWaste);
      layer.add(
        this.makeCard(
          wasteTop,
          WASTE_X,
          TOP_Y,
          { selected: isSelected, hint: isHint },
          interactive
            ? (pointer) =>
                this.tapped(
                  "waste",
                  pointer,
                  () => this.session.selectWaste(),
                  () => this.session.sendTopToFoundation({ z: "waste" }),
                )
            : undefined,
        ),
      );
    } else {
      layer.add(this.makeSlot(WASTE_X, TOP_Y, CW, CH, "", undefined, false));
    }

    /* foundations */
    for (let f = 0; f < 4; f += 1) {
      const x = FOUND_X + f * PITCH;
      const pile = board.found[f] ?? [];
      const top = pile[pile.length - 1];
      const highlight = okFound(f) || hintToFound === f;
      if (top) {
        layer.add(
          this.makeCard(
            top,
            x,
            TOP_Y,
            { hint: hintToFound === f },
            interactive
              ? () => {
                  if (!this.session.dropToFoundation(f)) this.flash("Foundations build up by suit from the Ace.");
                }
              : undefined,
          ),
        );
      } else {
        layer.add(
          this.makeSlot(
            x,
            TOP_Y,
            CW,
            CH,
            "A",
            interactive
              ? () => {
                  if (!this.session.dropToFoundation(f)) this.flash("Foundations build up by suit from the Ace.");
                }
              : undefined,
            highlight,
          ),
        );
      }
      if (top && highlight) {
        const mark = this.add.graphics();
        mark.lineStyle(2, AMBER, 1);
        mark.strokeRoundedRect(x + 1, TOP_Y + 1, CW - 2, CH - 2, 6);
        layer.add(mark);
      }
    }

    /* tableau */
    for (let c = 0; c < 7; c += 1) {
      const col = board.cols[c] ?? [];
      const x = PAD + c * PITCH;
      const off = this.colOffsets(col);
      const stackH = col.length > 0 ? this.stackY(col, col.length - 1, off) + CH : CH;
      const colHighlight = okCol(c) || hintToCol === c;
      layer.add(
        this.makeSlot(
          x,
          COL_Y,
          CW,
          stackH,
          "",
          interactive
            ? () =>
                {
                  if (this.session.selected) {
                    if (!this.session.dropToColumn(c)) this.flash("That column cannot take these cards.");
                  } else {
                    this.session.columnKey(c);
                  }
                }
            : undefined,
          colHighlight,
          cursor === c,
        ),
      );

      for (let i = 0; i < col.length; i += 1) {
        const card = col[i];
        if (!card) continue;
        const y = COL_Y + this.stackY(col, i, off);
        const inSel = Boolean(selected && selected.src === "col" && selected.col === c && i >= selected.idx);
        const inHint = Boolean(hintFromCol && hintFromCol.c === c && i >= hintFromCol.i);
        if (card.up) {
          layer.add(
            this.makeCard(
              card,
              x,
              y - (inSel ? 2 : 0),
              { selected: inSel, hint: inHint },
              interactive
                ? (pointer) => this.onColumnCard(c, i, pointer)
                : undefined,
            ),
          );
        } else {
          layer.add(
            this.makeBack(
              x,
              y,
              undefined,
              interactive ? (pointer) => this.onColumnCard(c, i, pointer) : undefined,
            ),
          );
        }
      }
    }
  }

  private onStock(): void {
    if (this.frozen()) return;
    if (!this.session.drawOrRecycle()) this.flash("The stock is empty.");
  }

  private onColumnCard(c: number, i: number, pointer: Phaser.Input.Pointer): void {
    if (this.frozen()) return;
    const selected = this.session.selected;
    const key = `col-${c}-${i}`;
    this.tapped(
      key,
      pointer,
      () => {
        if (selected && !(selected.src === "col" && selected.col === c)) {
          if (!this.session.dropToColumn(c)) {
            if (!this.session.selectColumn(c, i)) this.flash("A run must descend in alternating colors.");
          }
          return;
        }
        if (selected && selected.src === "col" && selected.col === c && selected.idx === i) {
          this.session.selected = null;
          this.refresh();
          return;
        }
        if (!this.session.selectColumn(c, i)) this.flash("A run must descend in alternating colors.");
      },
      () => {
        const col = this.session.board.cols[c] ?? [];
        if (i === col.length - 1) this.session.sendTopToFoundation({ z: "col", c });
        else this.session.selectColumn(c, i);
      },
    );
  }

  /* --------------------------------- drawing -------------------------------- */

  private makeCard(
    card: Card,
    x: number,
    y: number,
    flags: CardFlags,
    onClick?: (pointer: Phaser.Input.Pointer) => void,
  ): Phaser.GameObjects.Container {
    const root = this.add.container(x, y);
    const graphics = this.add.graphics();
    this.drawFace(graphics, flags);
    root.add(graphics);

    const colour = isRed(card.s) ? RED_TEXT : BLACK_TEXT;
    const glyph = SUIT_GLYPH[card.s];
    root.add(
      this.add.text(6, 4, rankLabel(card.r), {
        fontFamily: "monospace",
        fontSize: "16px",
        fontStyle: "bold",
        color: colour,
      }),
    );
    root.add(
      this.add.text(CW - 18, 5, glyph, { fontFamily: "serif", fontSize: "15px", color: colour }),
    );
    root.add(
      this.add
        .text(CW / 2, CH / 2 + 8, glyph, {
          fontFamily: "serif",
          fontSize: card.r >= 11 ? "30px" : "34px",
          color: colour,
        })
        .setOrigin(0.5)
        .setAlpha(0.85),
    );

    if (onClick) {
      graphics.setInteractive(
        new Phaser.Geom.Rectangle(0, 0, CW, CH),
        Phaser.Geom.Rectangle.Contains,
      );
      graphics.on("pointerdown", onClick);
    }
    return root;
  }

  private makeBack(
    x: number,
    y: number,
    count?: number,
    onClick?: (pointer: Phaser.Input.Pointer) => void,
    hint = false,
  ): Phaser.GameObjects.Container {
    const root = this.add.container(x, y);
    const graphics = this.add.graphics();
    graphics.fillStyle(CARD_SHADOW, 0.18);
    graphics.fillRoundedRect(2, 3, CW, CH, 6);
    graphics.fillStyle(BACK, 1);
    graphics.fillRoundedRect(0, 0, CW, CH, 6);
    graphics.lineStyle(1, BACK_EDGE, 1);
    graphics.strokeRoundedRect(0.5, 0.5, CW - 1, CH - 1, 6);
    graphics.lineStyle(1, 0xffffff, 0.32);
    graphics.strokeRoundedRect(5, 5, CW - 10, CH - 10, 4);
    graphics.lineStyle(1, BACK_PATTERN, 0.9);
    for (let py = 14; py < CH - 10; py += 14) {
      for (let px = 14; px < CW - 10; px += 14) {
        graphics.strokeRect(px, py, 6, 6);
      }
    }
    if (hint) {
      graphics.lineStyle(3, HINT, 1);
      graphics.strokeRoundedRect(1.5, 1.5, CW - 3, CH - 3, 6);
    }
    root.add(graphics);
    if (count !== undefined) {
      root.add(
        this.add
          .text(CW - 5, CH - 4, String(count), {
            fontFamily: "monospace",
            fontSize: "11px",
            fontStyle: "bold",
            color: "#ffffff",
            backgroundColor: "rgba(15,23,42,0.7)",
            padding: { left: 4, right: 4, top: 1, bottom: 1 },
          })
          .setOrigin(1, 1),
      );
    }
    if (onClick) {
      graphics.setInteractive(
        new Phaser.Geom.Rectangle(0, 0, CW, CH),
        Phaser.Geom.Rectangle.Contains,
      );
      graphics.on("pointerdown", onClick);
    }
    return root;
  }

  private makeSlot(
    x: number,
    y: number,
    width: number,
    height: number,
    label: string,
    onClick?: () => void,
    highlight = false,
    cursor = false,
  ): Phaser.GameObjects.Container {
    const root = this.add.container(x, y);
    const graphics = this.add.graphics();
    graphics.lineStyle(highlight ? 2 : 1, highlight ? AMBER : EDGE, highlight ? 1 : 0.65);
    graphics.strokeRoundedRect(0.5, 0.5, width - 1, height - 1, 6);
    if (cursor) {
      graphics.lineStyle(2, ACCENT, 0.9);
      graphics.strokeRoundedRect(3, 3, width - 6, height - 6, 5);
    }
    root.add(graphics);
    if (label) {
      root.add(
        this.add
          .text(width / 2, height / 2, label, {
            fontFamily: "monospace",
            fontSize: height > CH ? "18px" : "22px",
            fontStyle: "bold",
            color: MUTED,
          })
          .setOrigin(0.5)
          .setAlpha(0.55),
      );
    }
    if (onClick) {
      graphics.setInteractive(
        new Phaser.Geom.Rectangle(0, 0, width, height),
        Phaser.Geom.Rectangle.Contains,
      );
      graphics.on("pointerdown", onClick);
    }
    return root;
  }

  private drawFace(graphics: Phaser.GameObjects.Graphics, flags: CardFlags): void {
    graphics.fillStyle(CARD_SHADOW, 0.18);
    graphics.fillRoundedRect(2, 3, CW, CH, 6);
    graphics.fillStyle(FACE, 1);
    graphics.fillRoundedRect(0, 0, CW, CH, 6);
    graphics.lineStyle(1, FACE_EDGE, 1);
    graphics.strokeRoundedRect(0.5, 0.5, CW - 1, CH - 1, 6);
    if (flags.selected) {
      graphics.lineStyle(3, ACCENT, 1);
      graphics.strokeRoundedRect(1.5, 1.5, CW - 3, CH - 3, 6);
    } else if (flags.hint) {
      graphics.lineStyle(3, HINT, 1);
      graphics.strokeRoundedRect(1.5, 1.5, CW - 3, CH - 3, 6);
    }
  }

  /* --------------------------------- layout --------------------------------- */

  private layout(): void {
    if (!this.mainLayer || !this.bg) return;
    const { width, height } = this.scale;
    const oppOpen = this.session.opponentOpen;
    const oppScale = 0.42;
    const oppHeight = oppOpen ? this.boardHeight(this.session.botBoard) * oppScale + 26 : 0;
    const availW = Math.max(220, width - 24);
    const availH = Math.max(160, height - 24 - PAD_RESERVE - oppHeight);
    const boardH = this.boardHeight(this.session.board);
    const scale = Math.max(0.28, Math.min(availW / BOARD_W, availH / boardH, 1.7));
    const boardW = BOARD_W * scale;
    const boardHPx = boardH * scale;
    const ox = (width - boardW) / 2;
    const oy = 8 + Math.max(0, (availH - boardHPx) / 2);

    this.mainLayer.setPosition(ox, oy).setScale(scale);

    const graphics = this.bg;
    graphics.clear();
    graphics.fillStyle(PANEL, 0.7);
    graphics.fillRoundedRect(ox - 8, oy - 8, boardW + 16, boardHPx + 16, 14);
    graphics.lineStyle(1, EDGE, 0.9);
    graphics.strokeRoundedRect(ox - 8, oy - 8, boardW + 16, boardHPx + 16, 14);

    if (oppOpen && this.oppLayer) {
      const oppW = BOARD_W * oppScale;
      const oppH = this.boardHeight(this.session.botBoard) * oppScale;
      const px = width - oppW - 16;
      const py = height - PAD_RESERVE - oppH - 14;
      this.oppLayer.setPosition(px, py).setScale(oppScale);
      graphics.fillStyle(PANEL, 0.85);
      graphics.fillRoundedRect(px - 6, py - 6, oppW + 12, oppH + 12, 10);
      graphics.lineStyle(1, EDGE, 0.9);
      graphics.strokeRoundedRect(px - 6, py - 6, oppW + 12, oppH + 12, 10);
      this.oppLabel?.setPosition(px, py - 18).setVisible(true);
    } else {
      this.oppLabel?.setVisible(false);
    }

    this.statusText?.setPosition(width / 2, Math.min(height - PAD_RESERVE + 6, oy + boardHPx + 16));
  }

  /* --------------------------------- result --------------------------------- */

  private handleResult(result: SolitaireResult): void {
    this.resultTimer?.remove(false);
    this.resultTimer = this.time.delayedCall(450, () => {
      this.resultTimer = null;
      const title =
        result.winner === "draw" ? "It's a draw" : result.won ? "Victory" : "Defeat";
      const cheatNote = result.cheated ? " Cheat run - progress was not saved." : "";
      const campaignNote =
        result.won && result.level === 100 ? " Campaign complete - endless levels unlocked!" : "";
      this.shell.showDialog("result", {
        title,
        body:
          `${result.reason} Foundations - You: ${result.myFound}/52, Bot: ${result.botFound}/52.` +
          `${cheatNote}${campaignNote}`,
        actions: [
          { label: "View board" },
          {
            label: result.won ? "Next level" : "Play again",
            variant: "primary",
            onClick: () => (result.won ? this.nextLevel() : this.restartLevel()),
          },
        ],
      });
    });
  }
}
