/*
 * Phaser view for Party Superstar. Rules, levels and the match loop live in
 * logic.ts / levels.ts / session.ts; this file draws the board, the minigames
 * and wires pointer, keyboard and touch-pad input.
 */
import Phaser from "phaser";
import type { GameShell } from "../../shell/GameShell";
import {
  BOARD,
  BOARD_DESIGN,
  CHARACTERS,
  KEY_LABELS,
  MEMO,
  type MiniGameDef,
  type MiniGameState,
  type PestaPrompt,
  SPACE_FILL,
  SPACE_ICON,
  itemDef,
  miniGameDef,
  miniGameRewardHint,
  miniGameTypeLabel,
} from "./logic";
import { PestaSession, type PestaMatchResult } from "./session";
import type { PestaViewController } from "./controller";

const FONT = "system-ui, 'Segoe UI', sans-serif";
const MONO = "ui-monospace, 'Cascadia Mono', Consolas, monospace";
const INK = "#e2e8f0";
const MUTED = "#94a3b8";
const GOLD = "#fbbf24";
const BG = 0x0b1120;
const PANEL = 0x1e293b;
const CARD = 0x16213a;
const BORDER = 0x334155;
const PRIMARY = 0xf59e0b;
const TEAM_BLUE = 0x3b82f6;
const TEAM_RED = 0xef4444;

const TOKEN_OFFSETS: ReadonlyArray<readonly [number, number]> = [
  [-11, -13],
  [11, -13],
  [-11, 13],
  [11, 13],
];

const PRESS_KEYS = ["a", "l", "arrowleft", "arrowright"] as const;

export interface PestaSceneHooks {
  onHelp: () => void;
  onCheats: () => void;
  onSetup: () => void;
  onResult: (result: PestaMatchResult) => void;
}

interface BoardMetrics {
  x: number;
  y: number;
  scale: number;
}

interface Area {
  x: number;
  y: number;
  w: number;
  h: number;
}

export class PestaScene extends Phaser.Scene {
  private readonly shell: GameShell;
  private readonly hooks: PestaSceneHooks;
  private session: PestaViewController;
  private ready = false;

  private ui: Phaser.GameObjects.Container | null = null;
  private readonly dyn = new Map<string, Phaser.GameObjects.GameObject>();
  private readonly controls = new Map<string, Phaser.GameObjects.Container>();
  private coinBars: Array<{ x: number; w: number }> = [];
  private viewKey = "";
  private lastRevision = -1;

  private boardMetrics: BoardMetrics = { x: 0, y: 0, scale: 1 };
  private sideArea: Area = { x: 0, y: 0, w: 0, h: 0 };

  constructor(shell: GameShell, hooks: PestaSceneHooks) {
    super("pesta-bintang");
    this.shell = shell;
    this.hooks = hooks;
    this.session = new PestaSession({
      events: { onResult: (result) => this.hooks.onResult(result) },
    });
  }

  /** Swaps the match driver before (or after) Phaser boots. */
  setController(controller: PestaViewController): void {
    const previous = this.session;
    this.session = controller;
    this.viewKey = "";
    this.lastRevision = -1;
    if (this.ready && previous !== controller) previous.stop();
    if (this.ready) {
      this.updateHud();
      this.render();
    }
  }

  get isOnline(): boolean {
    return this.session.online === true;
  }

  get roomCode(): string | null {
    return this.session.roomCode ?? null;
  }

  create(): void {
    this.ready = true;
    this.cameras.main.setBackgroundColor(BG);
    this.bindInput();
    this.scale.on("resize", this.onResize, this);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.scale.off("resize", this.onResize, this);
      this.input.keyboard?.off("keydown", this.handleKey, this);
    });
    this.session.begin();
    this.updateHud();
    this.render();
  }

  update(_time: number, delta: number): void {
    this.pollPad();
    if (!this.isFrozen()) this.session.advance(Math.min(delta, 250));
    if (this.session.revision !== this.lastRevision) this.render();
  }

  destroySession(): void {
    this.session.stop();
  }

  /* ------------------------------- public API ------------------------------- */

  setPaused(paused: boolean): void {
    if (paused) this.scene.pause();
    else this.scene.resume();
  }

  restartLevel(): void {
    this.shell.hideDialog("result");
    this.session.restart();
    this.viewKey = "";
    this.updateHud();
    this.render();
  }

  setLevel(level: number): void {
    this.shell.hideDialog("result");
    this.session.setLevel(level);
    this.viewKey = "";
    this.updateHud();
    this.render();
  }

  nextLevel(): void {
    this.shell.hideDialog("result");
    this.session.nextLevel();
    this.viewKey = "";
    this.updateHud();
    this.render();
  }

  requestHint(): void {
    this.session.requestHint();
  }

  toggleHuman(seat: number): void {
    this.session.toggleHuman(seat);
    this.render();
  }

  cycleCharacter(seat: number): void {
    this.session.cycleCharacter(seat);
    this.render();
  }

  cheatCoins(): void {
    this.session.cheatCoins();
  }

  cheatStar(): void {
    this.session.cheatStar();
  }

  cheatForceMinigame(): void {
    this.session.cheatForceMinigame();
  }

  cheatSkipTurn(): void {
    this.session.cheatSkipTurn();
  }

  get levelNum(): number {
    return this.session.levelNum;
  }

  get unlocked(): number {
    return this.session.unlocked;
  }

  get humans(): readonly boolean[] {
    return this.session.humans;
  }

  get playerCount(): number {
    return this.session.state.count;
  }

  get characters(): readonly number[] {
    return this.session.state.players.map((player) => player.char);
  }

  /* --------------------------------- input --------------------------------- */

  private bindInput(): void {
    this.input.keyboard?.on("keydown", this.handleKey, this);
  }

  private isFrozen(): boolean {
    return this.shell.isPaused() || this.shell.isDialogOpen();
  }

  private handleKey(event: KeyboardEvent): void {
    const target = event.target;
    if (target instanceof HTMLElement && target.closest("input, textarea, select, [contenteditable]")) return;
    if (event.ctrlKey || event.metaKey || event.altKey) return;
    if (event.code === "KeyH") {
      event.preventDefault();
      this.toggleHelp();
      return;
    }
    if (event.code === "KeyC") {
      event.preventDefault();
      this.toggleCheats();
      return;
    }
    if (this.isFrozen()) return;
    if (event.code === "KeyI") {
      event.preventDefault();
      this.session.requestHint();
      return;
    }
    if (event.code === "KeyL") {
      event.preventDefault();
      this.hooks.onSetup();
      return;
    }
    if (event.code === "KeyR") {
      event.preventDefault();
      this.restartLevel();
      return;
    }
    if (target instanceof HTMLElement && target.closest("button")) return;

    const state = this.session.state;
    if (state.prompt) {
      const digit = Number(event.key);
      if (Number.isInteger(digit) && digit >= 1) {
        const prompt = state.prompt;
        event.preventDefault();
        if (prompt.kind === "fork") this.session.submit({ t: "fork", v: prompt.opts[digit - 1] ?? 0 });
        else if (prompt.kind === "shop" || prompt.kind === "shopPass") {
          this.session.submit({ t: "shop", v: digit === 1 ? "buy" : "skip" });
        } else if (prompt.kind === "swap") {
          this.session.submit({ t: "itemTarget", v: digit - 1 });
        }
        return;
      }
    }
    if (state.phase === "mg" && state.mg && state.mg.phase === "play") {
      this.handleMiniGameKey(event, state.mg);
      return;
    }
    if (state.phase === "board" && state.sub === "pre" && state.current !== null) {
      const player = state.players[state.current];
      if (player?.human && !player.cpu && (event.code === "Space" || event.code === "Enter")) {
        event.preventDefault();
        this.session.submit({ t: "roll" });
      }
    }
    if (state.phase === "results") {
      if (event.code === "Space" || event.code === "Enter") {
        const passed = state.campaignResult?.passed;
        event.preventDefault();
        if (passed && this.session.online !== true) this.nextLevel();
        else this.restartLevel();
      }
    }
  }

  private handleMiniGameKey(event: KeyboardEvent, mg: MiniGameState): void {
    const def = miniGameDef(mg.id);
    if (!def) return;
    const key = event.key.toLowerCase();
    if (def.engine === "memory") {
      const slot = this.firstHumanSlot(mg);
      const value = PRESS_KEYS.indexOf(key as (typeof PRESS_KEYS)[number]);
      if (slot >= 0 && value >= 0) {
        event.preventDefault();
        this.session.sequence(mg.players[slot] ?? 0, value);
      }
      return;
    }
    if (def.engine === "lane") {
      const slot = this.firstHumanSlot(mg);
      const lane = event.code === "ArrowLeft" ? 0 : event.code === "ArrowUp" ? 1 : event.code === "ArrowRight" ? 2 : -1;
      if (slot >= 0 && lane >= 0) {
        event.preventDefault();
        this.session.lane(mg.players[slot] ?? 0, lane);
      }
      return;
    }
    if (def.engine === "bomb" && mg.solo !== null && mg.players.includes(mg.solo)) {
      const digit = Number(event.key) - 1;
      if (digit >= 0 && digit <= 2) {
        event.preventDefault();
        this.session.guess(mg.solo, mg.group[digit] ?? -1);
      }
    }
    const index = PRESS_KEYS.indexOf(key as (typeof PRESS_KEYS)[number]);
    if (index >= 0 && index < mg.players.length) {
      event.preventDefault();
      this.session.press(mg.players[index] ?? 0);
    }
  }

  private firstHumanSlot(mg: MiniGameState): number {
    return mg.players.findIndex((seat) => {
      const player = this.session.state.players[seat];
      return Boolean(player?.human && !player.cpu);
    });
  }

  private pollPad(): void {
    if (this.isFrozen()) {
      this.drainPad();
      return;
    }
    const state = this.session.state;
    const mg = state.mg;
    if (mg && mg.phase === "play") {
      const slot = this.firstHumanSlot(mg);
      const seat = slot >= 0 ? (mg.players[slot] ?? 0) : -1;
      const def = miniGameDef(mg.id);
      if (seat >= 0 && def) {
        if (this.shell.consumePress(0, "roll")) this.session.press(seat);
        if (def.engine === "lane") {
          if (this.shell.consumePress(0, "left")) this.session.lane(seat, 0);
          if (this.shell.consumePress(0, "up")) this.session.lane(seat, 1);
          if (this.shell.consumePress(0, "right")) this.session.lane(seat, 2);
        } else if (def.engine === "memory") {
          if (this.shell.consumePress(0, "left")) this.session.sequence(seat, 0);
          if (this.shell.consumePress(0, "up")) this.session.sequence(seat, 1);
          if (this.shell.consumePress(0, "right")) this.session.sequence(seat, 2);
          if (this.shell.consumePress(0, "down")) this.session.sequence(seat, 3);
        } else {
          if (this.shell.consumePress(0, "up")) this.session.press(mg.players[1] ?? seat);
          if (this.shell.consumePress(0, "left")) this.session.press(mg.players[2] ?? seat);
          if (this.shell.consumePress(0, "right")) this.session.press(mg.players[3] ?? seat);
        }
      }
      if (this.shell.consumePress(0, "hint")) this.session.requestHint();
      if (this.shell.consumePress(0, "setup")) this.hooks.onSetup();
      return;
    }
    if (this.shell.consumePress(0, "roll")) {
      if (state.phase === "board" && state.sub === "pre" && state.current !== null) {
        this.session.submit({ t: "roll" });
      } else if (state.phase === "results") {
        if (state.campaignResult?.passed && this.session.online !== true) this.nextLevel();
        else this.restartLevel();
      }
    }
    if (this.shell.consumePress(0, "hint")) this.session.requestHint();
    if (this.shell.consumePress(0, "setup")) this.hooks.onSetup();
    this.shell.consumePress(0, "left");
    this.shell.consumePress(0, "right");
    this.shell.consumePress(0, "up");
    this.shell.consumePress(0, "down");
  }

  private drainPad(): void {
    for (const control of ["roll", "hint", "setup", "left", "right", "up", "down"]) {
      this.shell.consumePress(0, control);
    }
  }

  private toggleHelp(): void {
    if (this.shell.isDialogOpen("help")) {
      this.shell.hideDialog("help");
      return;
    }
    this.shell.hideDialog("cheats");
    this.hooks.onHelp();
  }

  private toggleCheats(): void {
    if (this.shell.isDialogOpen("cheats")) {
      this.shell.hideDialog("cheats");
      return;
    }
    if (this.shell.isDialogOpen("help")) return;
    this.hooks.onCheats();
  }

  /* --------------------------------- render -------------------------------- */

  private onResize(): void {
    this.viewKey = "";
    this.render();
  }

  private render(): void {
    this.lastRevision = this.session.revision;
    const key = this.viewKeyOf();
    if (key !== this.viewKey) {
      this.viewKey = key;
      this.buildView();
    } else {
      this.patchView();
    }
    this.updateHud();
  }

  private viewKeyOf(): string {
    const state = this.session.state;
    const size = `${this.scale.width}x${this.scale.height}`;
    if (state.phase === "mg" && state.mg) {
      const mg = state.mg;
      return `${size}|mg|${mg.id}|${mg.phase}|${mg.round}|${mg.stage}|${mg.sudden}|${mg.players.length}|${mg.results ? "r" : ""}`;
    }
    if (state.phase === "board") {
      const items = state.players.map((player) => player.items.length).join("");
      return `${size}|board|${state.sub}|${state.prompt?.kind ?? "-"}|${state.current}|${state.itemUsed}|${state.double}|${items}|${state.dice?.length ?? 0}`;
    }
    if (state.phase === "order") return `${size}|order|${state.orderRolls.length}`;
    if (state.phase === "bonus") return `${size}|bonus|${state.bonus.length}`;
    return `${size}|results|${state.ranking.join(",")}`;
  }

  private buildView(): void {
    this.tweens.killAll();
    this.ui?.destroy(true);
    this.dyn.clear();
    this.controls.clear();
    this.coinBars = [];
    this.ui = this.add.container(0, 0);
    const state = this.session.state;
    if (state.phase === "mg") this.buildMiniGame();
    else if (state.phase === "order") this.buildOrder();
    else if (state.phase === "bonus") this.buildBonus();
    else if (state.phase === "results") this.buildResults();
    else this.buildBoard();
    this.patchView();
  }

  private patchView(): void {
    const state = this.session.state;
    if (state.phase === "mg" && state.mg) this.patchMiniGame(state.mg);
    else if (state.phase === "board") this.patchBoard();
    else if (state.phase === "order") this.patchOrder();
  }

  /* ------------------------------- HUD chips ------------------------------- */

  private updateHud(): void {
    const state = this.session.state;
    const focus =
      state.current !== null ? state.players[state.current] : state.players[0];
    this.shell.setChip("round", `${state.round}/${state.turns}`);
    this.shell.setChip(
      "turn",
      state.current !== null ? `P${state.current + 1} ${state.players[state.current]?.name ?? ""}` : "\u2014",
    );
    this.shell.setChip("stars", String(focus?.stars ?? 0));
    this.shell.setChip("coins", String(focus?.coins ?? 0));
    this.shell.setChip("status", this.statusText());
    this.shell.setChip("level", this.session.levelLabel);
    this.shell.setChip("best", this.session.bestLabel);
    this.shell.setActiveSeat((state.current ?? 0) as 0 | 1 | 2 | 3);
  }

  private statusText(): string {
    const state = this.session.state;
    if (state.phase === "order") return "Turn order";
    if (state.phase === "mg") return state.mg ? `Minigame: ${miniGameDef(state.mg.id)?.name ?? ""}` : "Minigame";
    if (state.phase === "bonus") return "Bonus stars";
    if (state.phase === "results") return state.campaignResult?.passed ? "Level cleared" : "Results";
    if (state.current === null) return "Ready";
    return `P${state.current + 1} ${state.players[state.current]?.name ?? ""}`;
  }

  /* ------------------------------ shared helpers ---------------------------- */

  private label(
    key: string | null,
    x: number,
    y: number,
    value: string,
    size = 12,
    color = INK,
    extra: Phaser.Types.GameObjects.Text.TextStyle = {},
  ): Phaser.GameObjects.Text {
    const text = this.add.text(x, y, value, {
      fontFamily: FONT,
      fontSize: `${size}px`,
      color,
      ...extra,
    });
    this.ui?.add(text);
    if (key) this.dyn.set(key, text);
    return text;
  }

  private mono(
    key: string | null,
    x: number,
    y: number,
    value: string,
    size = 11,
    color = INK,
    extra: Phaser.Types.GameObjects.Text.TextStyle = {},
  ): Phaser.GameObjects.Text {
    return this.label(key, x, y, value, size, color, { fontFamily: MONO, ...extra });
  }

  private box(
    key: string | null,
    x: number,
    y: number,
    w: number,
    h: number,
    color: number,
    alpha = 1,
  ): Phaser.GameObjects.Rectangle {
    const rect = this.add.rectangle(x, y, w, h, color, alpha).setOrigin(0, 0);
    this.ui?.add(rect);
    if (key) this.dyn.set(key, rect);
    return rect;
  }

  private dot(x: number, y: number, radius: number, color: number, alpha = 1): Phaser.GameObjects.Arc {
    const circle = this.add.circle(x, y, radius, color, alpha);
    this.ui?.add(circle);
    return circle;
  }

  private button(
    key: string | null,
    x: number,
    y: number,
    w: number,
    h: number,
    text: string,
    onClick: () => void,
    options: { enabled?: boolean; variant?: "primary" | "plain" | "ghost"; size?: number } = {},
  ): Phaser.GameObjects.Container {
    const enabled = options.enabled ?? true;
    const variant = options.variant ?? "plain";
    const container = this.add.container(x + w / 2, y + h / 2);
    const graphics = this.add.graphics();
    const fill = enabled ? (variant === "primary" ? PRIMARY : variant === "ghost" ? 0x243247 : 0x334155) : 0x1e293b;
    graphics.fillStyle(fill, enabled ? 1 : 0.6);
    graphics.fillRoundedRect(-w / 2, -h / 2, w, h, Math.min(9, h / 3));
    if (variant === "primary" && enabled) {
      graphics.lineStyle(2, 0xfbbf24, 0.9);
      graphics.strokeRoundedRect(-w / 2, -h / 2, w, h, Math.min(9, h / 3));
    }
    const label = this.add
      .text(0, 0, text, {
        fontFamily: FONT,
        fontSize: `${options.size ?? 12}px`,
        fontStyle: "bold",
        color: enabled ? "#ffffff" : "#64748b",
        align: "center",
      })
      .setOrigin(0.5);
    container.add([graphics, label]);
    container.setSize(w, h);
    if (enabled) {
      container.setInteractive(
        new Phaser.Geom.Rectangle(-w / 2, -h / 2, w, h),
        Phaser.Geom.Rectangle.Contains,
      );
      container.on("pointerdown", onClick);
    }
    this.ui?.add(container);
    if (key) this.controls.set(key, container);
    return container;
  }

  private setControlEnabled(key: string, enabled: boolean): void {
    const control = this.controls.get(key);
    if (!control) return;
    control.setAlpha(enabled ? 1 : 0.45);
    if (control.input) control.input.enabled = enabled;
  }

  private dynText(key: string): Phaser.GameObjects.Text | undefined {
    const node = this.dyn.get(key);
    return node instanceof Phaser.GameObjects.Text ? node : undefined;
  }

  private dynRect(key: string): Phaser.GameObjects.Rectangle | undefined {
    const node = this.dyn.get(key);
    return node instanceof Phaser.GameObjects.Rectangle ? node : undefined;
  }

  private dynContainer(key: string): Phaser.GameObjects.Container | undefined {
    const node = this.dyn.get(key);
    return node instanceof Phaser.GameObjects.Container ? node : undefined;
  }

  /* -------------------------------- board view ------------------------------ */

  private layoutAreas(): void {
    const { width, height } = this.scale;
    if (width >= height * 1.05) {
      const boardSize = Math.min(height - 8, width * 0.62);
      const scale = boardSize / BOARD_DESIGN.width;
      this.boardMetrics = {
        x: 4 + (boardSize - BOARD_DESIGN.width * scale) / 2,
        y: (height - BOARD_DESIGN.height * scale) / 2,
        scale,
      };
      this.sideArea = { x: boardSize + 12, y: 4, w: Math.max(120, width - boardSize - 16), h: height - 8 };
    } else {
      const boardHeight = Math.min(height * 0.5, (width - 8) * 0.65);
      const scale = Math.min((width - 8) / BOARD_DESIGN.width, boardHeight / BOARD_DESIGN.height);
      this.boardMetrics = {
        x: 4 + (width - 8 - BOARD_DESIGN.width * scale) / 2,
        y: 4 + (boardHeight - BOARD_DESIGN.height * scale) / 2,
        scale,
      };
      this.sideArea = { x: 4, y: boardHeight + 10, w: width - 8, h: Math.max(80, height - boardHeight - 14) };
    }
  }

  private bx(value: number): number {
    return this.boardMetrics.x + value * this.boardMetrics.scale;
  }

  private by(value: number): number {
    return this.boardMetrics.y + value * this.boardMetrics.scale;
  }

  private buildBoard(): void {
    this.layoutAreas();
    this.drawBoardBackdrop();
    this.drawBoardSpaces();
    this.drawBoardTokens();
    this.drawStar();
    this.drawSidePanel();
    if (this.session.state.prompt) this.drawPrompt(this.session.state.prompt);
  }

  private drawBoardBackdrop(): void {
    const scale = this.boardMetrics.scale;
    const graphics = this.add.graphics();
    this.ui?.add(graphics);
    graphics.fillStyle(0x0f172a, 1);
    graphics.fillRoundedRect(this.bx(0), this.by(0), 960 * scale, 620 * scale, 18 * scale);
    graphics.fillStyle(0x1e293b, 1);
    graphics.fillEllipse(this.bx(480), this.by(310), 700 * scale, 360 * scale);

    // Outer ring.
    const ring = this.add.graphics();
    this.ui?.add(ring);
    ring.lineStyle(10 * scale, 0x475569, 1);
    ring.beginPath();
    const first = BOARD[0];
    if (first) ring.moveTo(this.bx(first.x), this.by(first.y));
    for (let index = 1; index < 44; index += 1) {
      const space = BOARD[index];
      if (space) ring.lineTo(this.bx(space.x), this.by(space.y));
    }
    ring.closePath();
    ring.strokePath();

    // Dashed shortcut polyline.
    const path = [BOARD[10], ...BOARD.slice(44), BOARD[18]]
      .filter((space): space is NonNullable<typeof space> => Boolean(space))
      .map((space) => ({ x: this.bx(space.x), y: this.by(space.y) }));
    const dashed = this.add.graphics();
    this.ui?.add(dashed);
    dashed.lineStyle(Math.max(1, 3 * scale), 0x475569, 1);
    const dash = 8 * scale;
    const gap = 7 * scale;
    for (let index = 0; index < path.length - 1; index += 1) {
      const from = path[index];
      const to = path[index + 1];
      if (!from || !to) continue;
      const length = Math.hypot(to.x - from.x, to.y - from.y);
      if (length <= 0) continue;
      const ux = (to.x - from.x) / length;
      const uy = (to.y - from.y) / length;
      let travelled = 0;
      while (travelled < length) {
        const end = Math.min(length, travelled + dash);
        dashed.lineBetween(
          from.x + ux * travelled,
          from.y + uy * travelled,
          from.x + ux * end,
          from.y + uy * end,
        );
        travelled = end + gap;
      }
    }

    this.label(null, this.bx(480), this.by(292), "PARTY SUPERSTAR", Math.max(9, 30 * scale), "#334155", {
      fontStyle: "bold",
    }).setOrigin(0.5);
    this.label(null, this.bx(480), this.by(326), "\u2B50 = current Star spot", Math.max(6, 13 * scale), "#64748b").setOrigin(0.5);
  }

  private drawBoardSpaces(): void {
    const scale = this.boardMetrics.scale;
    BOARD.forEach((space, index) => {
      this.dot(this.bx(space.x), this.by(space.y), 17 * scale, Phaser.Display.Color.HexStringToColor(SPACE_FILL[space.type]).color);
      const icon = SPACE_ICON[space.type];
      const isEmoji = space.type === "item" || space.type === "start";
      this.label(
        null,
        this.bx(space.x),
        this.by(space.y),
        icon,
        Math.max(5, (isEmoji ? 13 : 16) * scale),
        "#ffffff",
        { fontStyle: "bold", fontFamily: isEmoji ? FONT : MONO },
      ).setOrigin(0.5);
      if (index % 10 === 0) {
        this.label(null, this.bx(space.x), this.by(space.y) + 20 * scale, String(index), Math.max(5, 9 * scale), "#94a3b8").setOrigin(0.5);
      }
    });
  }

  private drawBoardTokens(): void {
    const state = this.session.state;
    const scale = this.boardMetrics.scale;
    for (let index = 0; index < state.count; index += 1) {
      const player = state.players[index];
      if (!player) continue;
      const character = CHARACTERS[player.char] ?? CHARACTERS[0];
      const container = this.add.container(0, 0);
      const circle = this.add.circle(0, 0, 13 * scale, Phaser.Display.Color.HexStringToColor(character?.color ?? "#f97316").color);
      circle.setStrokeStyle(Math.max(1, 2 * scale), 0xffffff, 1);
      const emoji = this.add
        .text(0, 0, character?.emoji ?? "", { fontFamily: FONT, fontSize: `${Math.max(6, 14 * scale)}px` })
        .setOrigin(0.5);
      container.add([circle, emoji]);
      this.ui?.add(container);
      this.dyn.set(`token-${index}`, container);
    }
  }

  private drawStar(): void {
    const state = this.session.state;
    const scale = this.boardMetrics.scale;
    const space = BOARD[state.star];
    if (!space) return;
    const star = this.label(
      null,
      this.bx(space.x),
      this.by(space.y) - 24 * scale,
      "\u2B50",
      Math.max(8, 26 * scale),
      GOLD,
      { fontFamily: FONT },
    ).setOrigin(0.5);
    this.dyn.set("star", star);
  }

  private drawSidePanel(): void {
    const state = this.session.state;
    const { x, y, w, h } = this.sideArea;
    const bannerH = 26;
    const logH = Math.max(36, Math.min(90, h * 0.18));
    const turnH = Math.max(76, Math.min(112, h * 0.24));
    const cardsH = Math.max(30, h - bannerH - turnH - logH - 12);
    const cardH = Math.max(28, Math.min(52, cardsH / Math.max(1, state.count)));

    const banner = this.label(
      "banner",
      x,
      y,
      state.banner ?? `${state.levelDef.name} \u2014 ${state.levelDef.note || "Good luck!"}`,
      Math.max(9, Math.min(12, w / 32)),
      MUTED,
      { wordWrap: { width: w }, maxLines: 2 },
    );
    banner.setOrigin(0, 0);

    let cursor = y + bannerH;
    for (let index = 0; index < state.count; index += 1) {
      this.drawPlayerCard(x, cursor, w, cardH, index);
      cursor += cardH + 3;
    }

    this.drawTurnBox(x, cursor, w, turnH);
    cursor += turnH + 3;
    this.drawLog(x, cursor, w, h - (cursor - y));
  }

  private drawPlayerCard(x: number, y: number, w: number, h: number, index: number): void {
    const state = this.session.state;
    const player = state.players[index];
    if (!player) return;
    const character = CHARACTERS[player.char] ?? CHARACTERS[0];
    const active = index === state.current && state.phase === "board";
    this.box(null, x, y, w, h, active ? 0x2b3a55 : CARD, 1);
    this.box(null, x, y, 4, h, Phaser.Display.Color.HexStringToColor(character?.color ?? "#f97316").color, 1);
    const compact = h < 38;
    this.label(
      null,
      x + 10,
      y + (compact ? 3 : 4),
      `${character?.emoji ?? ""} ${player.name}`,
      Math.max(9, Math.min(12, h / 4)),
      active ? "#ffffff" : INK,
    );
    const badge = player.cpu ? "CPU" : player.human ? (index === 0 ? "YOU" : `P${index + 1}`) : "";
    if (badge) this.label(null, x + w - 8, y + 4, badge, 8, player.cpu ? MUTED : GOLD).setOrigin(1, 0);
    this.label(`coins-${index}`, x + 10, y + h - (compact ? 12 : 16), `\u{1FA99} ${player.coins}`, 10, INK);
    this.label(`stars-${index}`, x + 74, y + h - (compact ? 12 : 16), `\u2B50 ${player.stars}`, 10, GOLD);
    const itemsX = x + 140;
    if (player.items.length === 0) {
      this.label(null, itemsX, y + h - (compact ? 12 : 16), "empty bag", 8, MUTED);
    } else {
      const usable =
        active && state.sub === "pre" && !state.itemUsed && player.human && !player.cpu;
      player.items.forEach((item, itemIndex) => {
        const def = itemDef(item);
        if (!def) return;
        if (usable) {
          this.button(
            `item-${index}-${itemIndex}`,
            itemsX + itemIndex * 24,
            y + h - (compact ? 14 : 18),
            22,
            Math.min(18, h - 8),
            def.emoji,
            () => this.session.submit({ t: "item", v: itemIndex }),
            { enabled: true, size: 10 },
          );
        } else {
          this.label(null, itemsX + itemIndex * 18, y + h - (compact ? 12 : 16), def.emoji, 10);
        }
      });
    }
  }

  private drawTurnBox(x: number, y: number, w: number, h: number): void {
    const state = this.session.state;
    this.box(null, x, y, w, h, PANEL, 1);
    const current = state.current !== null ? state.players[state.current] : undefined;
    const character = current ? (CHARACTERS[current.char] ?? CHARACTERS[0]) : undefined;
    this.label(null, x + 8, y + 6, `${character?.emoji ?? ""} Turn: ${current?.name ?? "\u2014"}`, 11, INK, {
      fontStyle: "bold",
    });

    const dice = state.dice ?? [];
    const dieY = y + 26;
    if (dice.length === 0) {
      this.box(null, x + 8, dieY, 34, 34, 0xffffff, 0.15);
      this.label(null, x + 25, dieY + 17, "?", 16, MUTED).setOrigin(0.5);
    } else {
      dice.forEach((value, index) => {
        this.box(null, x + 8 + index * 40, dieY, 34, 34, 0xf8fafc, 1);
        this.label(`die-${index}`, x + 25 + index * 40, dieY + 17, String(value), 16, "#0f172a", {
          fontStyle: "bold",
        }).setOrigin(0.5);
      });
    }

    const canRoll =
      current !== undefined &&
      current.human &&
      !current.cpu &&
      state.sub === "pre" &&
      !this.isFrozen();
    if (state.sub === "pre" && current) {
      if (canRoll) {
        this.button("roll", x + 96, dieY, Math.max(70, w - 104), 34, `\u{1F3B2} Roll${state.double ? " \u00D72" : ""}`, () =>
          this.session.submit({ t: "roll" }),
        { variant: "primary", enabled: true, size: 12 });
      } else {
        this.label(
          "turn-status",
          x + 96,
          dieY + 10,
          current.cpu ? "\u{1F916} CPU thinking\u2026" : `Waiting for ${current.name}\u2026`,
          10,
          MUTED,
        );
      }
    } else {
      const message =
        state.sub === "rolling"
          ? "Rolling the dice\u2026"
          : state.sub === "moving"
            ? `Moving\u2026 ${state.stepsLeft} steps left`
            : state.sub === "shop"
              ? "Star shop\u2026"
              : "Turn done";
      this.label("turn-status", x + 96, dieY + 10, message, 10, MUTED);
    }

    if (state.sub === "pre" && current?.human && !current.cpu) {
      this.label(null, x + 8, y + h - 14, "Space / Enter rolls \u00b7 use one item first", 8, MUTED);
    }
  }

  private drawLog(x: number, y: number, w: number, h: number): void {
    const state = this.session.state;
    this.box(null, x, y, w, Math.max(20, h), 0x0d1526, 0.8);
    const lines = state.log.slice(-Math.max(2, Math.floor(h / 13)));
    this.label("log", x + 6, y + 3, lines.join("\n"), 9, MUTED, {
      wordWrap: { width: w - 12 },
      lineSpacing: 2,
    });
  }

  private patchBoard(): void {
    const state = this.session.state;
    const scale = this.boardMetrics.scale;
    state.players.forEach((player, index) => {
      if (index >= state.count) return;
      this.dynText(`coins-${index}`)?.setText(`\u{1FA99} ${player.coins}`);
      this.dynText(`stars-${index}`)?.setText(`\u2B50 ${player.stars}`);
      const token = this.dynContainer(`token-${index}`);
      const space = BOARD[player.pos];
      const offset = TOKEN_OFFSETS[index] ?? TOKEN_OFFSETS[0];
      if (token && space && offset) {
        token.setPosition(this.bx(space.x) + offset[0] * scale, this.by(space.y) + offset[1] * scale);
        token.setDepth(index === state.current ? 4 : 2);
      }
    });
    const star = this.dynText("star");
    const starSpace = BOARD[state.star];
    if (star && starSpace) star.setPosition(this.bx(starSpace.x), this.by(starSpace.y) - 24 * scale);
    this.dynText("log")?.setText(state.log.slice(-4).join("\n"));
    this.dynText("banner")?.setText(state.banner ?? `${state.levelDef.name}`);
    state.dice?.forEach((value, index) => {
      this.dynText(`die-${index}`)?.setText(String(value));
    });
  }

  private drawPrompt(prompt: PestaPrompt): void {
    const state = this.session.state;
    const { width, height } = this.scale;
    const overlay = this.box(null, 0, 0, width, height, 0x020617, 0.72);
    overlay.setInteractive();
    overlay.setDepth(20);
    const modalW = Math.min(440, width - 24);
    const modalH = prompt.kind === "swap" ? 160 : 150;
    const modalX = (width - modalW) / 2;
    const modalY = (height - modalH) / 2;
    const panel = this.box(null, modalX, modalY, modalW, modalH, PANEL, 1);
    panel.setDepth(21);
    const current = state.current !== null ? state.players[state.current] : undefined;
    const title =
      prompt.kind === "fork"
        ? "\u{1F531} Fork!"
        : prompt.kind === "shop"
          ? "\u2B50 Star Shop"
          : prompt.kind === "shopPass"
            ? "\u2B50 Passing the Star!"
            : "\u{1F500} Swap Places";
    const titleText = this.label(null, modalX + 14, modalY + 12, title, 16, INK, { fontStyle: "bold" });
    titleText.setDepth(22);

    const canAct = Boolean(current?.human && !current.cpu);
    let body = "";
    let bodyText: Phaser.GameObjects.Text | null = null;
    if (prompt.kind === "fork") body = "Choose your path:";
    else if (prompt.kind === "shop") body = `Buy a Star for ${state.levelDef.starPrice} coins? You have ${current?.coins ?? 0}.`;
    else if (prompt.kind === "shopPass") body = `Stop here and buy a Star (${state.levelDef.starPrice} coins)? Remaining steps are lost.`;
    else body = "Pick a player to swap positions with:";
    bodyText = this.label(null, modalX + 14, modalY + 40, body, 11, MUTED, { wordWrap: { width: modalW - 28 } });
    bodyText.setDepth(22);

    const rowY = modalY + modalH - 44;
    if (!canAct) {
      const waiting = this.label(null, modalX + 14, rowY + 12, `Waiting for ${current?.name ?? "player"}\u2026`, 11, MUTED);
      waiting.setDepth(22);
      return;
    }

    const addButton = (offset: number, w: number, text: string, onClick: () => void, enabled = true): void => {
      const button = this.button(null, modalX + 14 + offset, rowY, w, 32, text, onClick, {
        enabled,
        variant: "primary",
        size: 11,
      });
      button.setDepth(22);
    };

    if (prompt.kind === "fork") {
      prompt.opts.forEach((option, index) => {
        addButton(index * (modalW / prompt.opts.length), modalW / prompt.opts.length - 18, option >= 44 ? "\u2197 Shortcut" : "\u2B06 Outer", () =>
          this.session.submit({ t: "fork", v: option }),
        );
      });
    } else if (prompt.kind === "shop" || prompt.kind === "shopPass") {
      const afford = (current?.coins ?? 0) >= state.levelDef.starPrice;
      addButton(0, (modalW - 36) / 2, afford ? "\u2B50 Buy" : "\u2B50 Can't afford", () =>
        this.session.submit({ t: "shop", v: "buy" }),
      afford);
      addButton((modalW - 36) / 2 + 8, (modalW - 36) / 2, "Skip", () =>
        this.session.submit({ t: "shop", v: "skip" }),
      );
    } else {
      const others = Array.from({ length: state.count }, (_, index) => index).filter(
        (index) => index !== state.current,
      );
      others.forEach((target, index) => {
        const player = state.players[target];
        const character = player ? CHARACTERS[player.char] : undefined;
        addButton(index * ((modalW - 28) / Math.max(1, others.length)), (modalW - 28) / Math.max(1, others.length) - 6, `${character?.emoji ?? ""} ${player?.name ?? ""}`, () =>
          this.session.submit({ t: "itemTarget", v: target }),
        );
      });
    }
  }

  /* -------------------------------- order view ------------------------------ */

  private buildOrder(): void {
    const { width } = this.scale;
    this.label(null, width / 2, 40, "\u{1F3B2} Turn Order", 22, INK, { fontStyle: "bold" }).setOrigin(0.5);
    const state = this.session.state;
    for (let index = 0; index < state.count; index += 1) {
      const player = state.players[index];
      const character = player ? CHARACTERS[player.char] : undefined;
      this.label(
        null,
        width / 2 - 140,
        100 + index * 38,
        `${character?.emoji ?? ""} ${player?.name ?? ""}`,
        16,
        INK,
      );
      this.label(`order-roll-${index}`, width / 2 + 90, 100 + index * 38, "\u2026", 18, GOLD, {
        fontStyle: "bold",
      });
    }
    this.label("order-line", width / 2, 100 + state.count * 38 + 24, "Highest roll goes first. Ties reroll.", 12, MUTED).setOrigin(0.5);
  }

  private patchOrder(): void {
    const state = this.session.state;
    state.orderRolls.forEach((roll, index) => {
      this.dynText(`order-roll-${index}`)?.setText(String(roll));
    });
    if (state.order.length) {
      this.dynText("order-line")?.setText(
        `Order: ${state.order.map((index) => CHARACTERS[state.players[index]?.char ?? 0]?.emoji ?? "").join(" \u2192 ")}`,
      );
    }
  }

  /* ------------------------------- minigame view ---------------------------- */

  private buildMiniGame(): void {
    const state = this.session.state;
    const mg = state.mg;
    if (!mg) return;
    const def = miniGameDef(mg.id);
    if (!def) return;
    const { width, height } = this.scale;

    this.label(null, 8, 6, `${def.icon} ${def.name}`, 16, INK, { fontStyle: "bold" });
    this.label(
      null,
      8,
      28,
      `${miniGameTypeLabel(def, mg)}${mg.sudden ? " \u00b7 \u26A1 SUDDEN DEATH" : ""}`,
      10,
      MUTED,
    );
    this.label("flash", width - 8, 28, "", 10, GOLD, { align: "right" }).setOrigin(1, 0);

    const barX = Math.min(width - 130, Math.max(width * 0.5, 200));
    const barW = Math.max(60, width - barX - 10);
    this.box(null, barX, 14, barW, 14, 0x0f172a, 1);
    this.box("timebar", barX, 14, barW, 14, 0x22c55e, 1).setOrigin(0, 0);
    this.mono("time", barX + barW, 16, "", 10, INK).setOrigin(1, 0);

    if (mg.phase === "intro") {
      this.label("count", width / 2, height * 0.3, String(mg.count), 64, GOLD, { fontStyle: "bold" }).setOrigin(0.5);
      this.label(null, width / 2, height * 0.3 + 60, def.how, 12, INK, {
        wordWrap: { width: Math.min(560, width - 40) },
        align: "center",
      }).setOrigin(0.5, 0);
      this.label(null, width / 2, height * 0.3 + 130, this.teamInfo(mg), 11, MUTED, {
        align: "center",
        wordWrap: { width: Math.min(560, width - 40) },
      }).setOrigin(0.5, 0);
      this.label(null, width / 2, height * 0.3 + 158, miniGameRewardHint(def), 10, MUTED, {
        align: "center",
      }).setOrigin(0.5, 0);
      return;
    }
    if (mg.phase === "done") {
      this.label("headline", width / 2, 60, mg.headline, 16, GOLD, {
        fontStyle: "bold",
        align: "center",
        wordWrap: { width: width - 32 },
      }).setOrigin(0.5, 0);
      const rows = mg.results ?? [];
      rows.forEach((row, index) => {
        const player = state.players[row.p];
        const character = player ? CHARACTERS[player.char] : undefined;
        const y = 100 + index * 30;
        const medal = ["\u{1F947}", "\u{1F948}", "\u{1F949}", "4\uFE0F\u20E3"][row.place - 1] ?? "\u25AA\uFE0F";
        this.label(null, width / 2 - 170, y, `${medal} ${character?.emoji ?? ""} ${player?.name ?? ""}`, 13, INK);
        this.label(null, width / 2 + 70, y, row.coins > 0 ? `+${row.coins} \u{1FA99}` : "\u2014", 13, GOLD);
      });
      this.label(null, width / 2, 110 + rows.length * 30, "Back to the board\u2026", 11, MUTED).setOrigin(0.5);
      return;
    }

    const arenaTop = 52;
    const arenaHeight = Math.max(110, height * 0.4);
    this.drawArena(def, mg, arenaTop, arenaHeight, width);
    this.drawMiniGamePanels(def, mg, arenaTop + arenaHeight + 6, height - (arenaTop + arenaHeight) - 10);
  }

  private teamInfo(mg: MiniGameState): string {
    const state = this.session.state;
    if (mg.teams) {
      const names = (team: number[]): string =>
        team.map((seat) => state.players[seat]?.name ?? `P${seat + 1}`).join(" & ");
      return `\u{1F535} ${names(mg.teams[0])} vs \u{1F534} ${names(mg.teams[1])}`;
    }
    if (mg.solo !== null) {
      const group = mg.group.map((seat) => state.players[seat]?.name ?? `P${seat + 1}`).join(", ");
      return `Solo: ${state.players[mg.solo]?.name ?? ""} vs ${group}`;
    }
    return "";
  }

  private drawArena(
    def: MiniGameDef,
    mg: MiniGameState,
    top: number,
    height: number,
    width: number,
  ): void {
    const state = this.session.state;
    if (def.engine === "paint") {
      const cell = Math.min((width - 40) / 7, (height - 16) / 5);
      const gridW = cell * 7;
      const gridX = (width - gridW) / 2;
      mg.grid.forEach((value, index) => {
        const col = index % 7;
        const row = Math.floor(index / 7);
        const rect = this.box(
          `cell-${index}`,
          gridX + col * cell + 2,
          top + 8 + row * cell + 2,
          cell - 4,
          cell - 4,
          value === 0 ? TEAM_BLUE : value === 1 ? TEAM_RED : 0x334155,
          1,
        );
        rect.setStrokeStyle(1, BORDER, 0.8);
      });
      return;
    }
    if (def.engine === "lane") {
      const laneW = (width - 24) / 3;
      [0, 1, 2].forEach((lane) => {
        this.box(null, 8 + lane * laneW, top + 6, laneW - 8, height - 12, 0x111c33, 1);
        this.label(null, 8 + lane * laneW + (laneW - 8) / 2, top + 10, ["Left", "Middle", "Right"][lane] ?? "", 10, MUTED).setOrigin(0.5, 0);
        this.label(`lane-${lane}`, 8 + lane * laneW + (laneW - 8) / 2, top + height / 2, "", 18, INK, {
          align: "center",
          wordWrap: { width: laneW - 16 },
        }).setOrigin(0.5);
      });
      return;
    }
    if (def.engine === "memory") {
      this.label("memseq", width / 2, top + height * 0.3, "", 34, INK, { align: "center" }).setOrigin(0.5);
      this.label(null, width / 2, top + height * 0.62, "Repeat the order with your fruit buttons!", 11, MUTED).setOrigin(0.5);
      return;
    }
    if (def.engine === "mash" && mg.id === "tug-rope") {
      const ropeW = Math.min(560, width - 60);
      const ropeX = (width - ropeW) / 2;
      const ropeY = top + height / 2;
      this.box(null, ropeX, ropeY - 12, ropeW, 24, 0x1e293b, 1);
      this.box(null, ropeX + ropeW / 2, ropeY - 12, 2, 24, 0x64748b, 1);
      this.label("rope", ropeX + ropeW / 2, ropeY - 14, "\u{1FAA2}", 22, INK).setOrigin(0.5);
      this.label(null, width / 2, top + 8, this.teamInfo(mg), 11, MUTED).setOrigin(0.5, 0);
      return;
    }
    if (def.engine === "mash") {
      const rowH = Math.min(46, (height - 8) / Math.max(1, mg.players.length));
      mg.players.forEach((seat, slot) => {
        const player = state.players[seat];
        const character = player ? CHARACTERS[player.char] : undefined;
        const y = top + 6 + slot * rowH;
        this.box(null, 8, y + rowH / 2 - 8, width - 16, 16, 0x1e293b, 1);
        this.label(
          `run-${slot}`,
          8,
          y + rowH / 2 - 8,
          character?.emoji ?? "",
          20,
          INK,
        );
      });
      this.label("leg", width / 2, top + 6 + mg.players.length * rowH, "", 10, MUTED).setOrigin(0.5, 0);
      return;
    }
    if (def.engine === "bomb") {
      this.label(null, width / 2, top + 10, "\u{1F4A3} The bomb explodes when time runs out.", 12, INK, {
        align: "center",
        wordWrap: { width: width - 40 },
      }).setOrigin(0.5, 0);
      this.label(null, width / 2, top + 36, "Solo guesses once; the trio may pass any time they hold it.", 10, MUTED, {
        align: "center",
        wordWrap: { width: width - 40 },
      }).setOrigin(0.5, 0);
      this.label("bomb-holder", width / 2, top + 68, "", 13, GOLD, { align: "center" }).setOrigin(0.5, 0);
      return;
    }
    // coin & spike visuals live inside the player panels.
  }

  private drawMiniGamePanels(
    def: MiniGameDef,
    mg: MiniGameState,
    top: number,
    available: number,
  ): void {
    const { width } = this.scale;
    const count = mg.players.length;
    const columns = width >= 860 ? count : count <= 2 ? count : 2;
    const rows = Math.ceil(count / columns);
    const gap = 6;
    const panelW = (width - 12 - gap * (columns - 1)) / columns;
    const panelH = Math.max(76, (available - gap * (rows - 1)) / rows);
    const state = this.session.state;

    mg.players.forEach((seat, slot) => {
      const col = slot % columns;
      const row = Math.floor(slot / columns);
      const x = 6 + col * (panelW + gap);
      const y = top + row * (panelH + gap);
      const player = state.players[seat];
      const character = player ? CHARACTERS[player.char] : undefined;
      this.box(null, x, y, panelW, panelH, CARD, 1);
      const team = mg.teams?.findIndex((members) => members.includes(seat)) ?? -1;
      const accent =
        team === 0
          ? TEAM_BLUE
          : team === 1
            ? TEAM_RED
            : seat === mg.solo
              ? PRIMARY
              : Phaser.Display.Color.HexStringToColor(character?.color ?? "#f97316").color;
      this.box(null, x, y, panelW, 3, accent, 1);

      this.label(null, x + 6, y + 6, `${character?.emoji ?? ""} ${player?.name ?? ""}`, 10, INK);
      this.label(`sc-${slot}`, x + panelW - 6, y + 6, "0", 12, GOLD, { fontStyle: "bold" }).setOrigin(1, 0);
      const cpu = Boolean(player?.cpu);
      if (cpu) this.label(null, x + 6, y + panelH - 16, "CPU", 9, MUTED);
      else this.label(null, x + 6, y + panelH - 16, `\u2328 ${KEY_LABELS[slot] ?? "?"}`, 9, MUTED);

      const enabled = Boolean(player?.human && !player.cpu);
      const controlY = y + 26;
      if (def.engine === "coin") {
        this.coinBars[slot] = { x: x + 8, w: panelW - 16 };
        this.box(null, x + 8, controlY, panelW - 16, 16, 0x0f172a, 1);
        this.box(null, x + 8 + (panelW - 16) * 0.42, controlY, (panelW - 16) * 0.16, 16, 0x22c55e, 0.45);
        this.box(`mk-${slot}`, x + 8, controlY, 4, 16, PRIMARY, 1);
        this.button(`press-${slot}`, x + 8, controlY + 22, panelW - 16, 26, "Catch! \u{1FA99}", () =>
          this.session.press(seat),
        { enabled, variant: "primary", size: 11 });
      } else if (def.engine === "spike") {
        this.box(null, x + 8, controlY, panelW - 16, 14, 0x0f172a, 1);
        this.box(`sp-${slot}`, x + 8, controlY, panelW - 16, 14, 0xef4444, 1);
        this.label(`lv-${slot}`, x + 8, controlY + 18, "\u2764\u2764\u2764", 10, "#f87171");
        this.button(`press-${slot}`, x + 8, controlY + 34, panelW - 16, 24, "Jump! \u2934", () =>
          this.session.press(seat),
        { enabled, variant: "primary", size: 11 });
      } else if (def.engine === "mash") {
        this.button(`press-${slot}`, x + 8, controlY + 6, panelW - 16, Math.min(34, panelH - 50), "MASH!", () =>
          this.session.press(seat),
        { enabled, variant: "primary", size: 12 });
      } else if (def.engine === "paint") {
        this.button(`press-${slot}`, x + 8, controlY + 6, panelW - 16, Math.min(34, panelH - 50), "Paint! \u{1F58C}", () =>
          this.session.press(seat),
        { enabled, variant: "primary", size: 11 });
      } else if (def.engine === "memory") {
        const buttonW = (panelW - 16 - 6) / 4;
        MEMO.forEach((fruit, value) => {
          this.button(`seq-${slot}-${value}`, x + 8 + value * (buttonW + 2), controlY, buttonW, 28, fruit, () =>
            this.session.sequence(seat, value),
          { enabled, size: 14 });
        });
        this.label(`sq-${slot}`, x + 8, controlY + 34, "0/4", 9, MUTED);
      } else if (def.engine === "lane") {
        const buttonW = (panelW - 16 - 8) / 3;
        [0, 1, 2].forEach((lane) => {
          this.button(`lane-${slot}-${lane}`, x + 8 + lane * (buttonW + 4), controlY, buttonW, 30, ["\u2B05", "\u2B06", "\u27A1"][lane] ?? "", () =>
            this.session.lane(seat, lane),
          { enabled, size: 14 });
        });
        this.label(null, x + 8, controlY + 38, seat === mg.solo ? (mg.mode === "chase" ? "\u{1F479} Boss" : "\u2694 Attacker") : mg.mode === "chase" ? "\u{1F3C3} Runner" : "\u{1F6E1} Guard", 9, MUTED);
      } else if (def.engine === "bomb") {
        if (seat === mg.solo) {
          this.label(null, x + 8, controlY, "\u{1F3AF} Guess the holder:", 9, MUTED);
          mg.group.forEach((target, index) => {
            const targetPlayer = state.players[target];
            const targetChar = targetPlayer ? CHARACTERS[targetPlayer.char] : undefined;
            this.button(`guess-${index}`, x + 8 + index * ((panelW - 16) / Math.max(1, mg.group.length)), controlY + 16, (panelW - 16) / Math.max(1, mg.group.length) - 4, 26, targetChar?.emoji ?? "?", () =>
              this.session.guess(seat, target),
            { enabled, size: 12 });
          });
          this.label(`gtxt`, x + 8, controlY + 46, "", 9, GOLD);
        } else {
          this.label(`bomb-${slot}`, x + 8, controlY, "", 9, "#f87171");
          this.button(`press-${slot}`, x + 8, controlY + 16, panelW - 16, 28, "Pass! \u{1F4A3}", () =>
            this.session.press(seat),
          { enabled, variant: "primary", size: 11 });
        }
      }
    });
  }

  private patchMiniGame(mg: MiniGameState): void {
    const def = miniGameDef(mg.id);
    if (!def) return;
    const timebar = this.dynRect("timebar");
    if (timebar) timebar.setScale(Math.max(0, 1 - mg.tick / mg.dur), 1);
    this.dynText("time")?.setText(`${Math.max(0, Math.ceil((mg.dur - mg.tick) / 10))}s`);
    this.dynText("flash")?.setText(mg.flash);
    this.dynText("count")?.setText(String(mg.count));
    this.dynText("memseq")?.setText(mg.stage === "show" ? mg.seq.map((value) => MEMO[value] ?? "").join(" ") : "\u{1F914} Repeat the order!");
    const holder = mg.group[mg.holder];
    this.dynText("bomb-holder")?.setText(holder !== undefined ? `Holder: ${this.session.state.players[holder]?.name ?? ""}` : "");

    mg.players.forEach((seat, slot) => {
      this.dynText(`sc-${slot}`)?.setText(String(mg.scores[slot] ?? 0));
      if (def.engine === "coin") {
        const bar = this.coinBars[slot];
        const marker = this.dynRect(`mk-${slot}`);
        if (bar && marker) marker.setX(bar.x + (bar.w * this.markerPos(mg, slot)) / 100);
      }
      if (def.engine === "spike") {
        const fill = this.dynRect(`sp-${slot}`);
        const distance = (mg.arr[slot] ?? 0) - mg.tick;
        if (fill) fill.setScale(Math.max(0, Math.min(1, 1 - distance / 48)), 1);
        this.dynText(`lv-${slot}`)?.setText(
          mg.dead[slot] ? "\u{1F480}" : "\u2764\uFE0F".repeat(Math.max(0, mg.lives[slot] ?? 0)),
        );
        this.setControlEnabled(`press-${slot}`, Boolean(this.isHumanSeat(seat) && !mg.dead[slot]));
      }
      if (def.engine === "mash" || def.engine === "paint" || def.engine === "coin") {
        this.setControlEnabled(`press-${slot}`, this.isHumanSeat(seat));
      }
      if (def.engine === "mash" && mg.id === "relay-run") {
        const leg = mg.tick < mg.dur / 2 ? 0 : 1;
        const team = mg.teams?.findIndex((members) => members.includes(seat)) ?? -1;
        const members = team >= 0 ? mg.teams?.[team] : undefined;
        const canPress = this.isHumanSeat(seat) && members?.indexOf(seat) === leg;
        this.setControlEnabled(`press-${slot}`, Boolean(canPress));
      }
      if (def.engine === "memory") {
        this.dynText(`sq-${slot}`)?.setText(
          `${mg.idx[slot] ?? 0}/4 \u00B7 \u2714\uFE0F${mg.ok[slot] ?? 0} \u2716\uFE0F${mg.miss[slot] ?? 0}`,
        );
        MEMO.forEach((_, value) => {
          this.setControlEnabled(
            `seq-${slot}-${value}`,
            this.isHumanSeat(seat) && mg.stage === "input" && (mg.idx[slot] ?? 0) < 4,
          );
        });
      }
      if (def.engine === "lane") {
        [0, 1, 2].forEach((lane) => {
          const control = this.controls.get(`lane-${slot}-${lane}`);
          if (control) control.setAlpha(mg.lane[slot] === lane ? 1 : 0.5);
        });
        this.setControlEnabled(`lane-${slot}-0`, this.isHumanSeat(seat) && !mg.out[slot]);
        this.setControlEnabled(`lane-${slot}-1`, this.isHumanSeat(seat) && !mg.out[slot]);
        this.setControlEnabled(`lane-${slot}-2`, this.isHumanSeat(seat) && !mg.out[slot]);
      }
      if (def.engine === "bomb") {
        if (seat === mg.solo) {
          mg.group.forEach((_, index) => {
            this.setControlEnabled(`guess-${index}`, this.isHumanSeat(seat) && mg.guess < 0);
          });
          this.dynText("gtxt")?.setText(
            mg.guess >= 0
              ? `Guess: ${CHARACTERS[this.session.state.players[mg.guess]?.char ?? 0]?.emoji ?? ""} ${this.session.state.players[mg.guess]?.name ?? ""}`
              : "",
          );
        } else {
          this.dynText(`bomb-${slot}`)?.setText(
            mg.group[mg.holder] === seat ? "\u{1F4A3} HOLDING THE BOMB" : "",
          );
          this.setControlEnabled(`press-${slot}`, this.isHumanSeat(seat) && mg.group[mg.holder] === seat);
        }
      }
    });

    if (def.engine === "paint") {
      mg.grid.forEach((value, index) => {
        this.dynRect(`cell-${index}`)?.setFillStyle(
          value === 0 ? TEAM_BLUE : value === 1 ? TEAM_RED : 0x334155,
        );
      });
    }
    if (def.engine === "lane") {
      [0, 1, 2].forEach((lane) => {
        const occupants = mg.players
          .map((seat, slot) => (mg.lane[slot] === lane ? (mg.out[slot] ? "\u{1F480}" : CHARACTERS[this.session.state.players[seat]?.char ?? 0]?.emoji ?? "") : ""))
          .filter(Boolean)
          .join(" ");
        this.dynText(`lane-${lane}`)?.setText(occupants);
      });
    }
    if (def.engine === "mash" && mg.id === "tug-rope") {
      const [a, b] = this.teamScores(mg);
      const rope = this.dynText("rope");
      if (rope) {
        const width = Math.min(560, this.scale.width - 60);
        const x = (this.scale.width - width) / 2;
        rope.setX(x + width * Math.max(0.04, Math.min(0.96, 0.5 + (((a ?? 0) - (b ?? 0)) / 15) * 0.46)));
      }
    }
    if (def.engine === "mash" && mg.id !== "tug-rope") {
      const trackW = Math.max(60, this.scale.width - 64);
      mg.players.forEach((_, slot) => {
        const runner = this.dynText(`run-${slot}`);
        if (runner) runner.setX(8 + Math.min(0.94, ((mg.scores[slot] ?? 0) / 45) * 0.94) * trackW);
      });
      this.dynText("leg")?.setText(
        mg.id === "relay-run"
          ? mg.tick < mg.dur / 2
            ? "\u{1F3C3} Leg 1: first runner of each team"
            : "\u{1F3C3} Leg 2: second runner of each team"
          : "",
      );
    }
  }

  private isHumanSeat(seat: number): boolean {
    const player = this.session.state.players[seat];
    return Boolean(player?.human && !player.cpu);
  }

  private markerPos(mg: MiniGameState, slot: number): number {
    return (mg.tick * 3 + (mg.off[slot] ?? 0)) % 100;
  }

  private teamScores(mg: MiniGameState): number[] {
    if (!mg.teams) return [0, 0];
    return mg.teams.map((team) =>
      team.reduce((sum, seat) => sum + (mg.scores[mg.players.indexOf(seat)] ?? 0), 0),
    );
  }

  /* -------------------------------- bonus view ------------------------------ */

  private buildBonus(): void {
    const { width, height } = this.scale;
    this.label(null, width / 2, 40, "\u2B50 Bonus Stars", 22, INK, { fontStyle: "bold" }).setOrigin(0.5);
    const state = this.session.state;
    state.bonus.forEach((row, index) => {
      this.label(null, 20, 110 + index * 70, row.label, 14, GOLD, { fontStyle: "bold" });
      const winners = row.none
        ? "no winner"
        : row.winners
            .map((seat) => `${CHARACTERS[state.players[seat]?.char ?? 0]?.emoji ?? ""} ${state.players[seat]?.name ?? ""} +1\u2B50`)
            .join(", ");
      this.label(`bonus-${index}`, 20, 132 + index * 70, winners, 12, INK);
    });
    this.label(null, width / 2, height - 40, "Counting the final results\u2026", 11, MUTED).setOrigin(0.5);
  }

  /* ------------------------------- results view ----------------------------- */

  private buildResults(): void {
    const state = this.session.state;
    const { width, height } = this.scale;
    const ranking = state.ranking;
    const places = new Map<number, number>();
    let place = 1;
    ranking.forEach((seat, index) => {
      if (index > 0) {
        const previous = state.players[ranking[index - 1] ?? 0];
        const current = state.players[seat];
        if (previous && current && !(previous.stars === current.stars && previous.coins === current.coins && previous.stats.mg === current.stats.mg)) {
          place = index + 1;
        }
      }
      places.set(seat, place);
    });
    const winners = ranking.filter((seat) => places.get(seat) === 1);
    const winnerNames = winners.map((seat) => state.players[seat]?.name ?? "").join(" & ");

    this.label(null, width / 2, 10, `\u{1F3C6} ${winnerNames} win!${state.shared ? " (shared title)" : ""}`, 18, INK, {
      fontStyle: "bold",
      align: "center",
      wordWrap: { width: width - 20 },
    }).setOrigin(0.5, 0);

    const online = this.session.online === true;
    const campaignResult = state.campaignResult;
    const passed = online ? false : Boolean(campaignResult?.passed);
    this.label(
      null,
      width / 2,
      42,
      online
        ? `${this.session.levelLabel} \u00b7 ${state.levelDef.name} \u2014 \u{1F3C1} MATCH OVER`
        : `${this.session.levelLabel}: ${state.levelDef.name} \u2014 ${passed ? "\u2705 CLEARED" : "\u274C NOT CLEARED"}`,
      11,
      online ? GOLD : passed ? "#4ade80" : "#f87171",
      { align: "center", wordWrap: { width: width - 20 } },
    ).setOrigin(0.5, 0);
    this.label(
      null,
      width / 2,
      60,
      online
        ? "Most Stars wins; ties break on coins, minigame wins and events."
        : (campaignResult?.reason ?? ""),
      9,
      MUTED,
      {
        align: "center",
        wordWrap: { width: width - 20 },
      },
    ).setOrigin(0.5, 0);

    const podiumTop = 84;
    const podiumHeight = Math.min(130, height * 0.24);
    const columnW = Math.min(120, (width - 20) / Math.max(1, ranking.length));
    const heights = [1, 0.72, 0.52, 0.4];
    ranking.forEach((seat, index) => {
      const player = state.players[seat];
      const character = player ? CHARACTERS[player.char] : undefined;
      const placeIndex = (places.get(seat) ?? 1) - 1;
      const barHeight = podiumHeight * (heights[placeIndex] ?? 0.4);
      const x = width / 2 + (index - (ranking.length - 1) / 2) * columnW - columnW / 2;
      this.label(null, x + columnW / 2, podiumTop, character?.emoji ?? "", 20, INK).setOrigin(0.5, 0);
      this.label(null, x + columnW / 2, podiumTop + 22, player?.name ?? "", 9, INK).setOrigin(0.5, 0);
      this.box(null, x + 4, podiumTop + 38 + (podiumHeight - barHeight), columnW - 8, barHeight, Phaser.Display.Color.HexStringToColor(character?.color ?? "#f97316").color, 1);
      this.label(null, x + columnW / 2, podiumTop + 44 + (podiumHeight - barHeight), String(places.get(seat) ?? 1), 16, "#ffffff", { fontStyle: "bold" }).setOrigin(0.5, 0);
    });

    const tableTop = podiumTop + podiumHeight + 48;
    const columns = [
      { label: "#", x: 8, w: 20 },
      { label: "Player", x: 30, w: 120 },
      { label: "\u2B50", x: 155, w: 36 },
      { label: "\u{1FA99}", x: 195, w: 46 },
      { label: "\u{1F3AE}", x: 245, w: 36 },
      { label: "\u2757", x: 285, w: 30 },
    ];
    columns.forEach((column) => this.label(null, column.x, tableTop, column.label, 9, MUTED));
    ranking.forEach((seat, index) => {
      const player = state.players[seat];
      if (!player) return;
      const y = tableTop + 16 + index * 16;
      this.label(null, columns[0]?.x ?? 8, y, String(places.get(seat) ?? index + 1), 9, INK);
      this.label(null, columns[1]?.x ?? 30, y, `${CHARACTERS[player.char]?.emoji ?? ""} ${player.name}${player.cpu ? " \u{1F916}" : ""}`, 9, INK);
      this.label(null, columns[2]?.x ?? 155, y, String(player.stars), 9, GOLD);
      this.label(null, columns[3]?.x ?? 195, y, String(player.coins), 9, INK);
      this.label(null, columns[4]?.x ?? 245, y, String(player.stats.mg), 9, INK);
      this.label(null, columns[5]?.x ?? 285, y, String(player.stats.events), 9, INK);
    });

    const noteY = Math.min(height - 70, tableTop + 30 + ranking.length * 16);
    this.label(
      null,
      8,
      noteY,
      online
        ? `Room ${this.session.roomCode ?? ""} \u00b7 Match wins: ${this.session.bestLabel}`
        : `Unlocked: level ${this.session.unlocked} \u00b7 Best: ${this.session.bestLabel} \u00b7 Campaign wins: ${this.session.campaignWins}`,
      9,
      MUTED,
      {
        wordWrap: { width: width - 16 },
      },
    );

    const buttonY = height - 38;
    if (online) {
      const onlineW = Math.min(170, (width - 24) / 2);
      this.button("results-rematch", 8, buttonY, onlineW, 30, "\u{1F501} Rematch", () => this.restartLevel(), {
        variant: "primary",
        size: 11,
      });
      this.button("results-setup", 12 + onlineW, buttonY, onlineW, 30, "\u2699 Room", () => this.hooks.onSetup(), {
        size: 11,
      });
      return;
    }
    const buttonW = Math.min(140, (width - 24) / 3);
    this.button("results-next", 8, buttonY, buttonW, 30, passed ? "\u25B6 Next level" : "\u{1F501} Replay", () => {
      if (passed) this.nextLevel();
      else this.restartLevel();
    }, { variant: "primary", size: 11 });
    this.button("results-replay", 12 + buttonW, buttonY, buttonW, 30, "\u{1F501} Replay", () => this.restartLevel(), { size: 11 });
    this.button("results-setup", 16 + buttonW * 2, buttonY, buttonW, 30, "\u2699 Setup", () => this.hooks.onSetup(), { size: 11 });
  }
}
