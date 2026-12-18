/*
 * Phaser view for Scrabble (Solo practice + VS Bot). Rules and state live in
 * logic.ts/session.ts/words.ts; this file draws the 15x15 premium board in a
 * silver OS 9x window, the player's tile rack, and turns tap-to-place input,
 * keyboard and touch-pad actions into plays, exchanges and passes.
 */
import Phaser from "phaser";
import { MIX, VGA, bevelRect, hardShadow, hex, pixelRect, pixelTextStyle, wellRect } from "../../engine/pixel";
import type { DialogAction, GameShell } from "../../shell/GameShell";
import { BOARD_SIZE, CENTER, premiumAt, type Premium } from "./logic";
import { ScrabbleSession, type SetupKind } from "./session";

const DESKTOP = VGA.teal;
const CHROME = VGA.silver;
const TITLE = VGA.navy;
const INK = VGA.black;
const PAPER = VGA.white;
const TILE_FILL = 0xe9dcbc;

const PREMIUM_COLOR: Record<"TW" | "DW" | "TL" | "DL", number> = {
  TW: 0xc94f5e,
  DW: 0xe39db4,
  TL: 0x4068c8,
  DL: 0x86aadc,
};

export interface ScrabbleHooks {
  onHelp: () => void;
  onCheats: () => void;
}

interface ButtonSpec {
  label: string;
  x: number;
  y: number;
  w: number;
  h: number;
  primary?: boolean;
  onClick: () => void;
}

export class ScrabbleScene extends Phaser.Scene {
  private readonly shell: GameShell;
  private readonly hooks: ScrabbleHooks;
  readonly session: ScrabbleSession;

  private layer: Phaser.GameObjects.Container | null = null;
  private destroyed = false;
  private created = false;
  private botTimer: Phaser.Time.TimerEvent | null = null;
  private resultTimer: Phaser.Time.TimerEvent | null = null;
  private selectedTileId: number | null = null;
  private exchangeMode = false;
  private readonly exchangeIds = new Set<number>();
  private blankPending: { tileId: number; row: number; col: number } | null = null;
  private hintCells: { row: number; col: number }[] = [];
  private hintText = "";

  constructor(shell: GameShell, hooks: ScrabbleHooks) {
    super("scrabble");
    this.shell = shell;
    this.hooks = hooks;
    this.session = new ScrabbleSession({
      onHud: () => this.refreshHud(),
      onResult: () => this.handleResult(),
    });
  }

  create(): void {
    this.created = true;
    this.cameras.main.setBackgroundColor(DESKTOP);
    this.layout();
    this.bindInput();
    this.scale.on("resize", this.layout, this);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => this.shutdown());
    this.refreshHud();
    this.maybeScheduleBot();
  }

  update(): void {
    if (this.shell.consumePress(0, "play")) this.tryPlay();
    if (this.shell.consumePress(0, "hint")) this.showHint();
    if (this.shell.consumePress(0, "shuffle")) {
      if (this.canHumanAct()) this.decide(() => this.session.shuffleRack());
    }
    if (this.shell.consumePress(0, "exchange")) this.toggleExchangeMode();
    if (this.shell.consumePress(0, "pass")) {
      if (this.canHumanAct()) this.decide(() => this.session.pass());
    }
  }

  setPaused(paused: boolean): void {
    if (paused) {
      this.drainPad();
      this.scene.pause();
    } else {
      this.scene.resume();
    }
  }

  restartLevel(): void {
    this.shell.hideDialog("result");
    this.cancelTimers();
    this.resetTransient();
    this.session.restart();
    this.layout();
    this.refreshHud();
    this.maybeScheduleBot();
  }

  setupGame(mode: SetupKind): void {
    this.cancelTimers();
    this.resetTransient();
    this.session.setup(mode);
    if (this.created && !this.destroyed) {
      this.layout();
      this.refreshHud();
      this.maybeScheduleBot();
    }
  }

  /** Pause menu: wipe the best score and start a fresh match. */
  newGame(): void {
    this.shell.hideDialog("result");
    this.shell.hideDialog("help");
    this.shell.hideDialog("cheats");
    this.cancelTimers();
    this.resetTransient();
    this.session.newGame();
    this.layout();
    this.refreshHud();
    this.maybeScheduleBot();
  }

  private resetTransient(): void {
    this.selectedTileId = null;
    this.exchangeMode = false;
    this.exchangeIds.clear();
    this.blankPending = null;
    this.hintCells = [];
    this.hintText = "";
  }

  /* --------------------------------- layout -------------------------------- */

  private layout(): void {
    if (this.destroyed || !this.created) return;
    this.layer?.destroy();
    this.layer = this.add.container(0, 0).setDepth(0);
    const g = this.add.graphics().setDepth(1);
    this.layer.add(g);
    const W = this.scale.width;
    const H = this.scale.height;
    g.fillStyle(MIX.deepTeal, 1);
    for (let y = 0; y < H; y += 16) {
      for (let x = 0; x < W; x += 16) {
        if ((x / 16 + y / 16) % 2 === 0) g.fillRect(x, y, 8, 8);
      }
    }
    const winX = 8;
    const winY = 8;
    const winW = W - 16;
    const winH = H - 16;
    hardShadow(g, winX, winY, winW, winH, 3);
    bevelRect(g, winX, winY, winW, winH, { fill: CHROME });
    pixelRect(g, winX + 2, winY + 2, winW - 4, 24, TITLE);
    this.addText(winX + 10, winY + 6, "SCRABBLE", 14, hex(VGA.white), true);
    const standings = this.session.seats.map((s) => `${s.name} ${s.score}`).join("  |  ");
    const right = this.session.over
      ? "GAME OVER"
      : this.session.mode === "solo"
        ? `${standings}  bag ${this.session.bag.length}`
        : `${standings}  bag ${this.session.bag.length}`;
    this.addText(winX + winW - 10, winY + 6, this.session.over ? "GAME OVER" : right, 12, hex(VGA.yellow), true, 1);

    // Board well.
    const panelH = 196;
    const panelY = winY + winH - panelH - 6;
    const boardX = winX + 8;
    const boardY = winY + 34;
    const boardW = winW - 16;
    const boardH = panelY - boardY - 8;
    wellRect(g, boardX, boardY, boardW, boardH, PAPER);
    const cell = Math.max(14, Math.floor(Math.min(boardW / BOARD_SIZE, boardH / BOARD_SIZE)));
    const gridW = cell * BOARD_SIZE;
    const gridX = Math.round(boardX + (boardW - gridW) / 2);
    const gridY = Math.round(boardY + (boardH - gridW) / 2);
    const draftAt = new Map(this.session.draft.map((d) => [`${d.row},${d.col}`, d]));
    const hintSet = new Set(this.hintCells.map((c) => `${c.row},${c.col}`));

    for (let row = 0; row < BOARD_SIZE; row += 1) {
      for (let col = 0; col < BOARD_SIZE; col += 1) {
        const x = gridX + col * cell;
        const y = gridY + row * cell;
        const premium: Premium = premiumAt(row, col);
        const fill = premium ? PREMIUM_COLOR[premium] : 0xf5efdd;
        pixelRect(g, x, y, cell, cell, fill);
        g.lineStyle(1, VGA.silver, 0.8);
        g.strokeRect(x + 0.5, y + 0.5, cell - 1, cell - 1);
        if (row === CENTER && col === CENTER && !this.session.board[row]?.[col]) {
          this.addText(x + cell / 2, y + cell / 2 - 6, "*", 16, hex(INK), true, 0.5);
        }
        if (hintSet.has(`${row},${col}`)) {
          g.lineStyle(2, VGA.yellow, 1);
          g.strokeRect(x + 1, y + 1, cell - 2, cell - 2);
        }
        const letter = this.session.board[row]?.[col]?.letter ?? draftAt.get(`${row},${col}`)?.letter;
        if (letter) {
          const drafted = draftAt.has(`${row},${col}`);
          pixelRect(g, x + 1, y + 1, cell - 2, cell - 2, TILE_FILL);
          if (drafted) {
            g.lineStyle(2, VGA.yellow, 1);
            g.strokeRect(x + 1, y + 1, cell - 2, cell - 2);
          }
          const size = cell >= 34 ? 16 : 14;
          this.addText(x + cell / 2, y + cell / 2 - (size === 16 ? 8 : 7), letter.toUpperCase(), size, hex(INK), true, 0.5);
          const cellValue = this.session.board[row]?.[col]?.value;
          if (cellValue) {
            this.addText(x + cell - 7, y + cell - 13, String(cellValue), 12, hex(MIX.inkMuted), false, 0.5);
          }
        }
        const zone = this.add
          .rectangle(x, y, cell, cell, VGA.black, 0.001)
          .setDepth(5)
          .setInteractive({ useHandCursor: true });
        zone.on("pointerdown", () => this.onCellTap(row, col));
        this.layer.add(zone);
      }
    }

    // Premium legend.
    const legend: readonly (readonly [string, number])[] = [
      ["TW x3 word", PREMIUM_COLOR.TW],
      ["DW x2 word", PREMIUM_COLOR.DW],
      ["TL x3 letter", PREMIUM_COLOR.TL],
      ["DL x2 letter", PREMIUM_COLOR.DL],
    ];
    let lx = boardX + 4;
    for (const [label, color] of legend) {
      pixelRect(g, lx, panelY - 16, 10, 10, color);
      this.addText(lx + 13, panelY - 16, label, 12, hex(INK), false);
      lx += 13 + label.length * 7 + 14;
    }

    this.drawBottomPanel(g, winX + 8, panelY, winW - 16, panelH);
  }

  private drawBottomPanel(g: Phaser.GameObjects.Graphics, x: number, y: number, w: number, h: number): void {
    bevelRect(g, x, y, w, h, { fill: MIX.silverLight });
    const seat = this.session.current;
    const mine = seat?.kind === "human" && !this.session.over && !this.isFrozen();
    const preview = this.session.draft.length > 0 ? this.session.previewDraft() : null;
    const line = this.session.lastError && this.session.draft.length === 0
      ? this.session.lastError
      : this.hintText
        ? this.hintText
        : preview && !preview.ok
          ? preview.reason
          : this.session.message;
    const msg = this.add
      .text(x + 10, y + 6, line, {
        ...pixelTextStyle(12, hex(INK)),
        wordWrap: { width: w - 20, useAdvancedWrap: true },
      })
      .setDepth(2);
    this.layer?.add(msg);

    if (this.blankPending) {
      this.drawLetterPicker(g, x + 8, y + 30, w - 16);
      return;
    }

    // Rack.
    const rackSeat = seat;
    const rack = rackSeat && rackSeat.kind === "human" ? rackSeat.rack : [];
    const tileW = Math.min(46, Math.floor((w - 24) / 7));
    const tileH = 52;
    const rackY = y + 28;
    const rackW = tileW * 7 + 6 * 4;
    let tx = x + Math.max(8, Math.floor((w - rackW) / 2));
    const draftedIds = new Set(this.session.draft.map((d) => d.tileId));
    for (const tile of rack) {
      const selected = this.selectedTileId === tile.id;
      const marked = this.exchangeIds.has(tile.id);
      hardShadow(g, tx, rackY, tileW, tileH, 2);
      bevelRect(g, tx, rackY, tileW, tileH, { fill: TILE_FILL, raised: !selected });
      if (selected || marked) {
        g.lineStyle(2, marked ? VGA.red : TITLE, 1);
        g.strokeRect(tx + 1, rackY + 1, tileW - 2, tileH - 2);
      }
      if (draftedIds.has(tile.id)) {
        g.fillStyle(VGA.silver, 1);
        g.fillRect(tx + 3, rackY + tileH - 8, tileW - 6, 4);
      }
      this.addText(tx + tileW / 2, rackY + 12, tile.letter ? tile.letter.toUpperCase() : "?", 24, hex(INK), true, 0.5);
      if (tile.value > 0) {
        this.addText(tx + tileW - 8, rackY + tileH - 16, String(tile.value), 12, hex(MIX.inkMuted), false, 0.5);
      }
      const zone = this.add
        .rectangle(tx, rackY, tileW, tileH, VGA.black, 0.001)
        .setOrigin(0, 0)
        .setInteractive({ useHandCursor: true });
      const tileId = tile.id;
      zone.on("pointerdown", () => {
        if (!mine) return;
        if (this.exchangeMode) {
          if (this.exchangeIds.has(tileId)) this.exchangeIds.delete(tileId);
          else this.exchangeIds.add(tileId);
        } else {
          this.selectedTileId = this.selectedTileId === tileId ? null : tileId;
        }
        this.layout();
      });
      this.layer?.add(zone);
      tx += tileW + 4;
    }

    if (rackSeat && rackSeat.kind !== "human") {
      this.addText(x + 10, rackY + 18, "Bot is thinking...", 14, hex(MIX.inkMuted), true);
    }

    // Action buttons, laid out proportionally so they fit narrow screens.
    const previewText = preview?.ok ? `PLAY (${preview.score})` : "PLAY";
    const by = y + h - 46;
    const gap = 6;
    const totalW = w - 16 - gap * 4;
    const widths = [0.26, 0.2, 0.27, 0.13, 0.14].map((f) => Math.floor(totalW * f));
    let bx = x + 8;
    const nextX = (i: number): number => {
      const widthPrev = widths[i - 1] as number;
      bx += widthPrev + gap;
      return bx;
    };
    const buttons: ButtonSpec[] = [
      { label: previewText, x: x + 8, y: by, w: widths[0] as number, h: 38, primary: preview?.ok === true, onClick: () => this.tryPlay() },
      { label: "Shuffle", x: nextX(1), y: by, w: widths[1] as number, h: 38, onClick: () => { if (mine) this.decide(() => this.session.shuffleRack()); } },
      {
        label: this.exchangeMode ? `EXCH (${this.exchangeIds.size})` : "Exchange",
        x: nextX(2),
        y: by,
        w: widths[2] as number,
        h: 38,
        primary: this.exchangeMode,
        onClick: () => this.toggleExchangeMode(),
      },
      { label: "Pass", x: nextX(3), y: by, w: widths[3] as number, h: 38, onClick: () => { if (mine) this.decide(() => this.session.pass()); } },
      { label: "Hint", x: nextX(4), y: by, w: widths[4] as number, h: 38, onClick: () => this.showHint() },
    ];
    this.drawButtons(g, buttons);
  }

  private drawLetterPicker(g: Phaser.GameObjects.Graphics, x: number, y: number, w: number): void {
    wellRect(g, x, y, w, 118, PAPER);
    this.addText(x + 10, y + 6, "Choose a letter for the blank tile:", 12, hex(INK), true);
    const cols = 9;
    const bw = Math.floor((w - 20 - (cols - 1) * 6) / cols);
    const bh = 30;
    for (let i = 0; i < 26; i += 1) {
      const letter = String.fromCharCode(97 + i);
      const bx = x + 10 + (i % cols) * (bw + 6);
      const by = y + 28 + Math.floor(i / cols) * (bh + 6);
      bevelRect(g, bx, by, bw, bh, { fill: TILE_FILL });
      this.addText(bx + bw / 2, by + 8, letter.toUpperCase(), 14, hex(INK), true, 0.5);
      const zone = this.add
        .rectangle(bx, by, bw, bh, VGA.black, 0.001)
        .setOrigin(0, 0)
        .setInteractive({ useHandCursor: true });
      zone.on("pointerdown", () => this.pickBlankLetter(letter));
      this.layer?.add(zone);
    }
    const buttons: ButtonSpec[] = [
      {
        label: "Cancel",
        x: x + 10,
        y: y + 94,
        w: 110,
        h: 28,
        onClick: () => {
          this.blankPending = null;
          this.layout();
        },
      },
    ];
    this.drawButtons(g, buttons);
  }

  private drawButtons(g: Phaser.GameObjects.Graphics, buttons: readonly ButtonSpec[]): void {
    for (const button of buttons) {
      hardShadow(g, button.x, button.y, button.w, button.h, 2);
      bevelRect(g, button.x, button.y, button.w, button.h, { fill: button.primary ? TITLE : CHROME });
      this.addText(button.x + button.w / 2, button.y + button.h / 2 - 6, button.label, 12, hex(button.primary ? VGA.white : INK), true, 0.5);
      const zone = this.add
        .rectangle(button.x, button.y, button.w, button.h, VGA.black, 0.001)
        .setOrigin(0, 0)
        .setInteractive({ useHandCursor: true });
      zone.on("pointerdown", button.onClick);
      this.layer?.add(zone);
    }
  }

  private addText(x: number, y: number, text: string, size: 12 | 14 | 16 | 24 | 32, color: string, bold = false, originX = 0): void {
    if (!this.layer) return;
    const t = this.add.text(x, y, text, pixelTextStyle(size, color, { bold })).setOrigin(originX, 0);
    this.layer.add(t);
  }

  /* --------------------------------- input --------------------------------- */

  private bindInput(): void {
    const keyboard = this.input.keyboard;
    if (!keyboard) return;
    keyboard.on("keydown-SPACE", (event: KeyboardEvent) => {
      event.preventDefault();
      this.tryPlay();
    });
    keyboard.on("keydown-ESC", () => {
      this.blankPending = null;
      this.selectedTileId = null;
      this.exchangeMode = false;
      this.exchangeIds.clear();
      this.layout();
    });
    keyboard.on("keydown-H", () => this.toggleDialog("help", this.hooks.onHelp));
    keyboard.on("keydown-C", () => this.toggleDialog("cheats", this.hooks.onCheats));
    keyboard.on("keydown-I", () => this.showHint());
    keyboard.on("keydown-R", () => {
      if (!this.shell.isPaused() && !this.shell.isDialogOpen()) this.restartLevel();
    });
  }

  private toggleDialog(name: "help" | "cheats", open: () => void): void {
    if (this.shell.isDialogOpen(name)) {
      this.shell.hideDialog(name);
      return;
    }
    if (this.shell.isDialogOpen()) return;
    open();
  }

  private drainPad(): void {
    for (const control of ["play", "hint", "shuffle", "exchange", "pass"]) {
      this.shell.consumePress(0, control);
    }
  }

  private isFrozen(): boolean {
    return this.shell.isPaused() || this.shell.isDialogOpen();
  }

  private canHumanAct(): boolean {
    return !this.session.over && !this.isFrozen() && this.session.current?.kind === "human";
  }

  private onCellTap(row: number, col: number): void {
    if (!this.canHumanAct() || this.blankPending) return;
    if (this.session.draft.some((d) => d.row === row && d.col === col)) {
      this.session.draftRecallAt(row, col);
      this.hintCells = [];
      this.hintText = "";
      this.layout();
      return;
    }
    if (this.exchangeMode) return;
    if (this.selectedTileId === null) {
      this.session.lastError = "Select a tile from your rack first.";
      this.layout();
      return;
    }
    const tile = this.session.tileById(this.session.turn, this.selectedTileId);
    if (!tile) return;
    if (tile.letter === null) {
      this.blankPending = { tileId: tile.id, row, col };
      this.layout();
      return;
    }
    if (this.session.draftPlace(tile.id, row, col, tile.letter)) {
      this.selectedTileId = null;
      this.hintCells = [];
      this.hintText = "";
    }
    this.layout();
  }

  private pickBlankLetter(letter: string): void {
    const pending = this.blankPending;
    if (!pending) return;
    this.blankPending = null;
    this.hintCells = [];
    this.hintText = "";
    if (this.session.draftPlace(pending.tileId, pending.row, pending.col, letter)) {
      this.selectedTileId = null;
    }
    this.layout();
  }

  private tryPlay(): void {
    if (!this.canHumanAct() || this.blankPending) return;
    const result = this.session.playDraft();
    if (!result) return;
    this.selectedTileId = null;
    this.hintCells = [];
    this.hintText = "";
    this.layout();
    this.refreshHud();
    this.maybeScheduleBot();
  }

  private toggleExchangeMode(): void {
    if (!this.canHumanAct()) return;
    if (!this.exchangeMode) {
      if (this.session.bag.length < 7) {
        this.session.lastError = "Exchange needs at least 7 tiles in the bag.";
        this.layout();
        return;
      }
      this.exchangeMode = true;
      this.exchangeIds.clear();
      this.selectedTileId = null;
      this.session.lastError = "";
      this.layout();
      return;
    }
    // Confirm exchange.
    if (this.exchangeIds.size === 0) {
      this.exchangeMode = false;
      this.layout();
      return;
    }
    this.decide(() => this.session.exchange([...this.exchangeIds]));
    this.exchangeMode = false;
    this.exchangeIds.clear();
  }

  private showHint(): void {
    if (!this.canHumanAct()) return;
    const move = this.session.hint();
    if (!move) {
      this.hintText = "No scoring word found - try exchanging tiles.";
      this.hintCells = [];
      this.layout();
      return;
    }
    this.hintCells = move.placements.map((p) => ({ row: p.row, col: p.col }));
    const words = move.words.map((w) => w.word.toUpperCase()).join(" + ");
    this.hintText = `Hint: ${words} for ${move.score} pts (yellow cells).`;
    this.layout();
  }

  private decide(run: () => void): void {
    run();
    this.hintCells = [];
    this.hintText = "";
    this.layout();
    this.refreshHud();
    this.maybeScheduleBot();
  }

  /* ---------------------------------- bot ---------------------------------- */

  private maybeScheduleBot(): void {
    this.cancelBot();
    if (this.destroyed || !this.created || this.session.over || this.isFrozen()) return;
    if (this.session.current?.kind !== "bot") return;
    this.botTimer = this.time.delayedCall(700, () => {
      if (this.destroyed) return;
      if (this.isFrozen()) {
        this.maybeScheduleBot();
        return;
      }
      if (this.session.botAct()) {
        this.layout();
        this.refreshHud();
      }
    });
  }

  private cancelBot(): void {
    this.botTimer?.remove(false);
    this.botTimer = null;
  }

  private cancelTimers(): void {
    this.cancelBot();
    this.resultTimer?.remove(false);
    this.resultTimer = null;
  }

  /* ---------------------------------- hud ---------------------------------- */

  private refreshHud(): void {
    const session = this.session;
    const me = session.seats[0];
    const bot = session.seats[1];
    this.shell.setChip("turn", session.over ? "Over" : (session.current?.name ?? "-"));
    this.shell.setChip("you", me ? String(me.score) : "-");
    this.shell.setChip("bot", bot ? String(bot.score) : String(session.bag.length));
    this.shell.setChip("bag", String(session.bag.length));
    this.shell.setChip("best", session.bestSoloScore === null ? "-" : String(session.bestSoloScore));
  }

  private handleResult(): void {
    this.refreshHud();
    this.cancelTimers();
    this.resultTimer = this.time.delayedCall(600, () => {
      if (this.destroyed) return;
      const session = this.session;
      const result = session.result;
      if (!result) return;
      const actions: DialogAction[] = [
        { label: "Play again", variant: "primary", onClick: () => this.restartLevel() },
        { label: "Close" },
      ];
      const title = result.solo
        ? "Solo finished!"
        : result.winner === 0
          ? "You win!"
          : "Bot wins";
      const body = result.solo
        ? `Score ${result.totals[0]} pts. Best ${session.bestSoloScore ?? result.totals[0]}.`
        : `You ${result.totals[0]} - Bot ${result.totals[1]}.`;
      this.shell.showDialog("result", { title, body, actions });
    });
  }

  private shutdown(): void {
    this.destroyed = true;
    this.cancelTimers();
    this.scale.off("resize", this.layout, this);
  }
}
