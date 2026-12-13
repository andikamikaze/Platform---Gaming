/*
 * Phaser view for Bunker Prepper. All rules live in logic.ts and the campaign
 * state in session.ts; this file draws the bunker cross-section, the player
 * cards and the build palette and turns pointer/keyboard/pad input into
 * actions.
 */
import Phaser from "phaser";
import { tokenColor, tokenValue } from "../../assets/tokens";
import type { GameShell } from "../../shell/GameShell";
import {
  COSTS,
  DIG_TARGET,
  FIDS,
  H,
  HOUSES,
  SURF,
  TARGETS,
  W,
  type BunkerAction,
  type BunkerPlayer,
  type CheatId,
  type FacilityId,
  type NodeType,
  type Resource,
  capOf,
  dayOf,
  formatClock,
  formatRemaining,
  formatSpare,
  hourOf,
  ready,
} from "./logic";
import { BUNKER_LEVELS } from "./levels";
import { BunkerSession, type BunkerResult } from "./session";

const UI_FONT = "ui-monospace, SFMono-Regular, Menlo, Consolas, monospace";

const BACKGROUND = tokenColor("color-bg", "dark") ?? 0x0b1020;
const PANEL = tokenColor("color-surface", "dark") ?? 0x111a30;
const EDGE = tokenColor("color-border", "dark") ?? 0x334155;
const TEXT = tokenValue("color-text", "dark");
const MUTED = tokenValue("color-text-muted", "dark");
const AMBER = 0xf59e0b;
const BLUE = 0x38bdf8;
const SEAT_COLORS: readonly [number, number] = [AMBER, BLUE];
const SEAT_CSS: readonly [string, string] = ["#f59e0b", "#38bdf8"];

const SKY_DAY = 0x182338;
const SKY_NIGHT = 0x0b101f;
const SOIL = 0x241c14;
const ROOM = 0x0d1322;
const ROOM_EDGE = 0x2c3a55;
const HOUSE = 0x1b2436;
const ROOF = 0x24304a;
const DANGER = "#ff6b6b";

const TOUCH_CONTROLS = ["up", "down", "left", "right", "eat", "rest", "scout", "hint"] as const;

export interface BunkerSceneHooks {
  onHelp: () => void;
  onCheats: () => void;
}

interface BoardMetrics {
  left: number;
  top: number;
  cell: number;
  width: number;
  height: number;
  compact: boolean;
  panelLeft: number;
  panelTop: number;
  panelWidth: number;
  panelHeight: number;
}

interface PanelButton {
  label: string;
  enabled: boolean;
  active?: boolean;
  onClick: () => void;
}

export class BunkerPrepperScene extends Phaser.Scene {
  private readonly shell: GameShell;
  private readonly hooks: BunkerSceneHooks;
  private readonly session: BunkerSession;
  private root: Phaser.GameObjects.Container | null = null;
  private botTimer: Phaser.Time.TimerEvent | null = null;
  private toastTimer: Phaser.Time.TimerEvent | null = null;
  private hintTimer: Phaser.Time.TimerEvent | null = null;
  private buildMode: FacilityId | null = null;
  private hintCell: { x: number; y: number } | null = null;
  private toastMessage = "";
  private ready = false;

  constructor(shell: GameShell, hooks: BunkerSceneHooks) {
    super("bunker-prepper");
    this.shell = shell;
    this.hooks = hooks;
    this.session = new BunkerSession(
      {
        onHud: () => {
          if (this.ready) this.updateHud();
        },
        onEnd: (result) => this.showResult(result),
      },
      { mode: shell.layout === "hotseat" ? "local" : "bot" },
    );
  }

  create(): void {
    this.cameras.main.setBackgroundColor(BACKGROUND);
    this.input.mouse?.disableContextMenu();
    this.root = this.add.container(0, 0);
    this.bindInput();
    this.scale.on("resize", this.onResize, this);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.scale.off("resize", this.onResize, this);
      this.botTimer?.remove(false);
      this.toastTimer?.remove(false);
      this.hintTimer?.remove(false);
      this.input.keyboard?.removeAllListeners();
    });
    this.ready = true;
    this.renderAll();
    this.updateHud();
    this.scheduleBot();
  }

  update(): void {
    const active = this.session.viewerSeat;
    const seats: Array<0 | 1> = this.session.mode === "local" ? [0, 1] : [0];
    const pressed: Record<string, boolean> = {};
    for (const seat of seats) {
      for (const control of TOUCH_CONTROLS) {
        const hit = this.shell.consumePress(seat, control);
        if (seat === active) pressed[control] = hit;
      }
    }
    if (!this.canAct()) return;
    if (pressed.up) this.move(0, -1);
    if (pressed.down) this.move(0, 1);
    if (pressed.left) this.move(-1, 0);
    if (pressed.right) this.move(1, 0);
    if (pressed.eat) this.act({ type: "eat" });
    if (pressed.rest) this.act({ type: "rest" });
    if (pressed.scout) this.act({ type: "scout" });
    if (pressed.hint) this.showHint();
  }

  /* ------------------------------- public API ------------------------------- */

  setPaused(paused: boolean): void {
    this.session.setPaused(paused);
    if (paused) {
      this.botTimer?.remove(false);
      this.botTimer = null;
      this.scene.pause();
    } else {
      this.scene.resume();
      this.scheduleBot();
    }
  }

  restartLevel(): void {
    this.shell.hideDialog("result");
    this.buildMode = null;
    this.hintCell = null;
    this.session.restart();
    this.renderAll();
    this.updateHud();
    this.scheduleBot();
  }

  nextLevel(): void {
    this.shell.hideDialog("result");
    this.buildMode = null;
    this.hintCell = null;
    this.session.next();
    this.renderAll();
    this.updateHud();
    this.scheduleBot();
  }

  cheat(id: CheatId): void {
    this.session.cheat(id, this.session.viewerSeat);
    this.renderAll();
    this.updateHud();
    this.scheduleBot();
  }

  /* --------------------------------- input ---------------------------------- */

  private bindInput(): void {
    const keyboard = this.input.keyboard;
    if (!keyboard) return;
    const move = (dx: number, dy: number) => (event: KeyboardEvent) => {
      event.preventDefault();
      this.move(dx, dy);
    };
    keyboard.on("keydown-UP", move(0, -1));
    keyboard.on("keydown-DOWN", move(0, 1));
    keyboard.on("keydown-LEFT", move(-1, 0));
    keyboard.on("keydown-RIGHT", move(1, 0));
    keyboard.on("keydown-W", move(0, -1));
    keyboard.on("keydown-S", move(0, 1));
    keyboard.on("keydown-A", move(-1, 0));
    keyboard.on("keydown-D", move(1, 0));
    keyboard.on("keydown-E", () => this.act({ type: "eat" }));
    keyboard.on("keydown-B", () => this.act({ type: "rest" }));
    keyboard.on("keydown-T", () => this.act({ type: "scout" }));
    keyboard.on("keydown-I", () => this.showHint());
    keyboard.on("keydown-N", () => {
      if (!this.keysBlocked()) this.newMap();
    });
    keyboard.on("keydown-R", () => {
      if (!this.keysBlocked()) this.restartLevel();
    });
    keyboard.on("keydown-H", () => {
      if (!this.keysBlocked()) this.hooks.onHelp();
    });
    keyboard.on("keydown-C", () => {
      if (!this.keysBlocked()) this.hooks.onCheats();
    });
    const digits = ["ONE", "TWO", "THREE", "FOUR", "FIVE"] as const;
    FIDS.forEach((facility, index) => {
      const code = digits[index];
      if (code) keyboard.on(`keydown-${code}`, () => this.toggleBuild(facility));
    });
    keyboard.addCapture("UP,DOWN,LEFT,RIGHT,W,A,S,D");
  }

  private move(dx: number, dy: number): void {
    if (!this.canAct()) return;
    this.act({ type: "move", dx, dy });
  }

  private handleCell(x: number, y: number): void {
    if (!this.canAct()) return;
    const build = this.buildMode;
    this.act(build ? { type: "cell", x, y, build } : { type: "cell", x, y });
  }

  private toggleBuild(facility: FacilityId): void {
    if (!this.canAct()) return;
    const player = this.seatPlayer();
    if (player.facil[facility] >= 1) {
      this.toast("Already built.");
      return;
    }
    if (!this.affordable(player, facility)) {
      this.toast("Not enough materials.");
      return;
    }
    this.buildMode = this.buildMode === facility ? null : facility;
    this.renderAll();
  }

  private act(action: BunkerAction): void {
    if (this.keysBlocked()) return;
    const result = this.session.apply(action, this.session.viewerSeat);
    if (!result.ok) this.toast(result.msg);
    else if (action.type === "cell" && action.build) this.buildMode = null;
    this.renderAll();
    this.updateHud();
    this.scheduleBot();
  }

  private newMap(): void {
    this.buildMode = null;
    this.hintCell = null;
    this.session.reroll();
    this.renderAll();
    this.updateHud();
    this.scheduleBot();
  }

  private showHint(): void {
    const hint = this.session.hint(this.session.viewerSeat);
    if (!hint) {
      this.toast("Wait for your turn.");
      return;
    }
    this.toast(hint.text);
    this.hintCell = hint.action.type === "cell" ? { x: hint.action.x, y: hint.action.y } : null;
    this.renderAll();
    this.hintTimer?.remove(false);
    this.hintTimer = this.time.delayedCall(2200, () => {
      this.hintCell = null;
      this.renderAll();
    });
  }

  private canAct(): boolean {
    return !this.shell.isPaused() && !this.shell.isDialogOpen() && this.session.canAct(this.session.viewerSeat);
  }

  private keysBlocked(): boolean {
    return this.shell.isPaused() || this.shell.isDialogOpen() || this.shell.isPassDeviceOpen();
  }

  private seatPlayer(): BunkerPlayer {
    return this.session.state.players[this.session.viewerSeat === 1 ? 1 : 0];
  }

  private affordable(player: BunkerPlayer, facility: FacilityId): boolean {
    const cost = COSTS[facility];
    return (Object.keys(cost) as Resource[]).every((resource) => player.inv[resource] >= (cost[resource] ?? 0));
  }

  private scheduleBot(): void {
    this.botTimer?.remove(false);
    this.botTimer = null;
    if (!this.ready || this.session.mode !== "bot") return;
    if (this.session.state.over || this.session.state.turn !== 1) return;
    this.botTimer = this.time.delayedCall(650, () => {
      this.botTimer = null;
      if (this.shell.isPaused() || this.shell.isDialogOpen()) {
        this.scheduleBot();
        return;
      }
      this.session.botTurn();
      this.renderAll();
      this.updateHud();
      this.scheduleBot();
    });
  }

  private toast(message: string): void {
    this.toastMessage = message;
    this.toastTimer?.remove(false);
    this.toastTimer = this.time.delayedCall(2400, () => {
      this.toastMessage = "";
      this.renderAll();
    });
  }

  private onResize(): void {
    this.renderAll();
  }

  private showResult(result: BunkerResult): void {
    this.botTimer?.remove(false);
    this.botTimer = null;
    const title =
      result.winner === -1
        ? "Draw"
        : result.winner === 0
          ? result.local
            ? "P1 wins"
            : "You win"
          : result.local
            ? "P2 wins"
            : "Bot wins";
    const suffix = result.cheated ? " (cheated - progress not saved)" : result.best ? " New best!" : "";
    const body =
      `Level ${result.level}${result.endless ? "+" : ""} - ${result.levelName}. ${result.reason} ` +
      `You ${result.ready[0]}% · Rival ${result.ready[1]}%.${suffix}`;
    const actions: Array<{ label: string; variant?: "primary"; onClick: () => void }> = [
      { label: "Retry", onClick: () => this.restartLevel() },
    ];
    if (result.won) {
      actions.push({
        label: result.level >= BUNKER_LEVELS ? "Next endless" : "Next level",
        variant: "primary",
        onClick: () => this.nextLevel(),
      });
    }
    this.shell.showDialog("result", { title, body, actions });
  }

  /* ---------------------------------- HUD ----------------------------------- */

  private updateHud(): void {
    const st = this.session.state;
    const me = this.session.viewerSeat;
    const left = Math.max(0, st.deadline - st.min);
    const local = this.session.mode === "local";
    const status = st.over
      ? "Finished"
      : st.turn === me
        ? local
          ? `P${me + 1} turn`
          : "Your turn"
        : local
          ? `P${st.turn + 1} turn`
          : "Bot's turn";
    this.shell.setChip("status", status);
    this.shell.setChip("level", `${this.session.levelIndex}${this.session.endless ? "+" : ""}`);
    this.shell.setChip("day", `D${dayOf(st.min)} ${formatClock(st.min)}`);
    this.shell.setChip("left", formatRemaining(left));
    this.shell.setChip(
      "ready",
      `${ready(st.players[0], TARGETS, DIG_TARGET)}% · ${ready(st.players[1], TARGETS, DIG_TARGET)}%`,
    );
    this.shell.setChip("dug", `${st.players[me === 1 ? 1 : 0].dug}/${st.digTarget}`);
    this.shell.setChip(
      "best",
      this.session.bestSpareMinutes > 0 ? formatSpare(this.session.bestSpareMinutes) : "—",
    );
    const firstLabel = local
      ? `P${st.first + 1}`
      : st.first === 0
        ? "YOU"
        : "BOT";
    this.shell.setChip("first", firstLabel);
    this.shell.setActiveSeat(me === 1 ? 1 : 0);
  }

  /* -------------------------------- rendering -------------------------------- */

  private renderAll(): void {
    if (!this.root) return;
    this.root.removeAll(true);
    const metrics = this.computeMetrics();
    this.drawBoard(metrics);
    this.drawPanel(metrics);
  }

  private computeMetrics(): BoardMetrics {
    const width = this.scale.width;
    const height = this.scale.height;
    const margin = 8;
    const sideBySide = width >= 720 && width / Math.max(1, height) >= 1.15;
    if (sideBySide) {
      const panelWidth = Math.min(320, Math.max(240, width * 0.26));
      const boardMax = width - panelWidth - margin * 3;
      const cell = Math.max(10, Math.min(boardMax / W, (height - margin * 2) / H, 36));
      const boardW = cell * W;
      const boardH = cell * H;
      const left = margin;
      const top = Math.max(margin, (height - boardH) / 2);
      return {
        left,
        top,
        cell,
        width: boardW,
        height: boardH,
        compact: false,
        panelLeft: left + boardW + margin,
        panelTop: margin,
        panelWidth: width - (left + boardW + margin) - margin,
        panelHeight: height - margin * 2,
      };
    }
    const cell = Math.max(8, Math.min((width - margin * 2) / W, (height * 0.52) / H, 30));
    const boardW = cell * W;
    const boardH = cell * H;
    const left = (width - boardW) / 2;
    const top = margin;
    return {
      left,
      top,
      cell,
      width: boardW,
      height: boardH,
      compact: true,
      panelLeft: margin,
      panelTop: top + boardH + 6,
      panelWidth: width - margin * 2,
      panelHeight: Math.max(80, height - (top + boardH + 6) - margin),
    };
  }

  private drawBoard(m: BoardMetrics): void {
    const st = this.session.state;
    const g = this.add.graphics();
    this.root?.add(g);
    const { left, top, cell } = m;
    const scale = cell / 32;
    const hour = hourOf(st.min);
    const isDay = hour >= 6 && hour < 18;

    g.fillStyle(isDay ? SKY_DAY : SKY_NIGHT, 1);
    g.fillRect(left, top, m.width, cell * (SURF + 1));

    const phase = isDay ? (hour - 6) / 12 : ((hour - 18 + 24) % 24) / 12;
    g.fillStyle(isDay ? 0xfbbf24 : 0xcbd5e1, 0.9);
    g.fillCircle(
      left + ((40 + phase * 752) / 832) * m.width,
      top + (30 - Math.sin(Math.PI * phase) * 12) * scale,
      Math.max(3, 7 * scale),
    );

    g.fillStyle(0x3f6212, 0.7);
    g.fillRect(left, top + cell * (SURF + 1) - 3, m.width, 3);
    g.fillStyle(SOIL, 1);
    g.fillRect(left, top + cell * (SURF + 1), m.width, cell * (H - SURF - 1));

    HOUSES.forEach(([a, b], index) => {
      const x = left + a * cell;
      const w = (b - a + 1) * cell;
      const roofBase = top + cell * 2.06;
      const roofPeak = top + cell * 1.25;
      g.fillStyle(ROOF, 1);
      g.fillTriangle(x - cell * 0.25, roofBase, x + w / 2, roofPeak, x + w + cell * 0.25, roofBase);
      g.fillStyle(HOUSE, 1);
      g.fillRect(x, roofBase, w, top + cell * 4 - roofBase);
      g.fillStyle(0x0d1322, 1);
      g.fillRect(x + w / 2 - cell * 0.22, top + cell * 3, cell * 0.44, cell);
      this.label(x + w / 2, roofPeak - cell * 0.55, `P${index + 1}`, Math.max(8, cell * 0.3), SEAT_CSS[index] ?? "#f59e0b", 0.5, 0);
    });

    for (let y = SURF + 1; y < H; y += 1) {
      for (let x = 0; x < W; x += 1) {
        const kind = st.grid[y]?.[x] ?? "soil";
        const px = left + x * cell;
        const py = top + y * cell;
        if (kind === "soil") {
          g.fillStyle(SOIL, 1);
          g.fillRect(px, py, cell, cell);
          g.lineStyle(1, 0xffffff, 0.02);
          g.strokeRect(px, py, cell, cell);
          if ((x * 7 + y * 13) % 4 === 0) {
            g.fillStyle(0x3a2d1e, 1);
            g.fillCircle(
              px + cell * (0.32 + ((x * 5 + y * 3) % 12) / 32),
              py + cell * (0.38 + ((x * 3 + y * 7) % 10) / 32),
              Math.max(1, cell * 0.05),
            );
          }
        } else {
          g.fillStyle(ROOM, 1);
          g.fillRoundedRect(px + 1, py + 1, cell - 2, cell - 2, Math.min(3, cell * 0.12));
          g.lineStyle(1, ROOM_EDGE, 1);
          g.strokeRoundedRect(px + 1, py + 1, cell - 2, cell - 2, Math.min(3, cell * 0.12));
          if (this.buildMode && kind === "room" && !st.facilMap[`${x},${y}`]) {
            g.fillStyle(BLUE, 0.2);
            g.fillRect(px + 1, py + 1, cell - 2, cell - 2);
          }
          if (kind === "facility") {
            this.drawFacility(g, st.facilMap[`${x},${y}`], px + cell / 2, py + cell / 2, cell);
          }
        }
      }
    }

    for (const node of st.nodes) {
      if (node.stock <= 0 && node.type !== "bush") continue;
      const cx = left + (node.x + 0.5) * cell;
      const cy = top + (node.y + 0.5) * cell - 2 * scale;
      this.drawNode(g, node.type, node.stock, cx, cy, cell);
      this.label(cx, cy + cell * 0.42, String(node.stock), Math.max(7, cell * 0.24), MUTED, 0.5, 0);
    }

    st.players.forEach((player, index) => {
      const cx = left + (player.px + 0.5) * cell;
      const cy = top + (player.py + 0.5) * cell;
      const color = SEAT_COLORS[index === 1 ? 1 : 0];
      if (!st.over && st.turn === index) {
        g.lineStyle(Math.max(1, scale * 1.5), color, 0.9);
        g.strokeCircle(cx, cy, cell * 0.4);
      }
      g.fillStyle(player.alive ? color : 0x4b5563, 1);
      g.fillCircle(cx, cy, cell * 0.3);
      this.label(cx, cy, String(index + 1), Math.max(8, cell * 0.3), "#0b1020", 0.5, 0.5);
    });

    // One transparent hit zone per cell: the board is the only pointer surface.
    for (let y = 0; y < H; y += 1) {
      for (let x = 0; x < W; x += 1) {
        const zone = this.add
          .zone(left + (x + 0.5) * cell, top + (y + 0.5) * cell, cell, cell)
          .setInteractive({ useHandCursor: true });
        zone.on("pointerdown", (pointer: Phaser.Input.Pointer) => {
          if (pointer.rightButtonDown()) {
            if (this.buildMode) {
              this.buildMode = null;
              this.renderAll();
            }
            return;
          }
          this.handleCell(x, y);
        });
        this.root?.add(zone);
      }
    }

    if (this.hintCell) {
      g.lineStyle(2, AMBER, 1);
      g.strokeRect(
        left + this.hintCell.x * cell + 1,
        top + this.hintCell.y * cell + 1,
        cell - 2,
        cell - 2,
      );
    }

    const note = this.toastMessage || st.log + (st.event ? `  ·  ${st.event}` : "");
    if (note) {
      const size = Math.max(8, Math.min(10, cell * 0.33));
      const maxChars = Math.max(12, Math.floor((m.width - 18) / (size * 0.62)));
      const shown = note.length > maxChars ? `${note.slice(0, maxChars - 1)}…` : note;
      g.fillStyle(0x0b101f, 0.88);
      g.fillRoundedRect(left + 4, top + 2, m.width - 8, size + 6, 4);
      this.label(left + 9, top + 4, shown, size, TEXT);
    }

    const turnLabel = st.over
      ? "FINISHED"
      : st.turn === this.session.viewerSeat
        ? "YOUR TURN"
        : this.session.mode === "local"
          ? `P${st.turn + 1} TURN`
          : "BOT TURN";
    this.label(left + m.width / 2, top + Math.max(18, cell * 0.6), turnLabel, Math.max(7, cell * 0.22), MUTED, 0.5, 0);
  }

  private drawNode(
    g: Phaser.GameObjects.Graphics,
    type: NodeType,
    stock: number,
    cx: number,
    cy: number,
    cell: number,
  ): void {
    const s = cell / 32;
    const alive = stock > 0;
    if (type === "tree") {
      g.fillStyle(0x6b4f2e, 1);
      g.fillRect(cx - 2 * s, cy + 2 * s, 4 * s, 9 * s);
      g.fillStyle(alive ? 0x3f9d63 : 0x4b5563, 1);
      g.fillTriangle(cx, cy - 13 * s, cx + 9 * s, cy + 3 * s, cx - 9 * s, cy + 3 * s);
    } else if (type === "scrap") {
      g.fillStyle(alive ? 0x9aa4b2 : 0x4b5563, 1);
      g.fillRoundedRect(cx - 8 * s, cy - 6 * s, 16 * s, 14 * s, 2 * s);
      g.lineStyle(Math.max(1, 1.6 * s), 0x556070, 1);
      g.lineBetween(cx - 5 * s, cy - 1 * s, cx + 5 * s, cy - 1 * s);
      g.lineBetween(cx - 5 * s, cy + 3 * s, cx + 2 * s, cy + 3 * s);
    } else if (type === "rocks") {
      g.fillStyle(alive ? 0x8d8579 : 0x4b5563, 1);
      g.fillCircle(cx - 5 * s, cy + 4 * s, 6 * s);
      g.fillStyle(alive ? 0xa09a8c : 0x57534e, 1);
      g.fillCircle(cx + 5 * s, cy + 5 * s, 5 * s);
      g.fillStyle(alive ? 0xb3ada0 : 0x57534e, 1);
      g.fillCircle(cx, cy - 3 * s, 5.5 * s);
    } else {
      g.fillStyle(alive ? 0x3f9d63 : 0x4b5563, 1);
      g.fillCircle(cx - 4 * s, cy + 2 * s, 6 * s);
      g.fillStyle(alive ? 0x357f52 : 0x4b5563, 1);
      g.fillCircle(cx + 4 * s, cy + 2 * s, 6 * s);
      if (alive) {
        g.fillStyle(0xf87171, 1);
        g.fillCircle(cx - 3 * s, cy, 1.6 * s);
        g.fillCircle(cx + 3 * s, cy + 3 * s, 1.6 * s);
        g.fillCircle(cx, cy - 3 * s, 1.6 * s);
      }
    }
  }

  private drawFacility(
    g: Phaser.GameObjects.Graphics,
    id: FacilityId | undefined,
    cx: number,
    cy: number,
    cell: number,
  ): void {
    const s = cell / 32;
    if (id === "storage") {
      g.fillStyle(0x8a6a3f, 1);
      g.fillRect(cx - 10 * s, cy - 8 * s, 20 * s, 16 * s);
      g.lineStyle(Math.max(1, 1.6 * s), 0x5c4326, 1);
      g.lineBetween(cx - 10 * s, cy, cx + 10 * s, cy);
      g.lineBetween(cx, cy - 8 * s, cx, cy + 8 * s);
    } else if (id === "bed") {
      g.fillStyle(0x60a5fa, 1);
      g.fillRoundedRect(cx - 11 * s, cy - 2 * s, 22 * s, 7 * s, 2 * s);
      g.fillStyle(0xe5e7eb, 1);
      g.fillRoundedRect(cx - 9 * s, cy - 5 * s, 7 * s, 4 * s, 1.5 * s);
      g.lineStyle(Math.max(1, 2 * s), 0x4b5563, 1);
      g.lineBetween(cx - 11 * s, cy + 5 * s, cx - 11 * s, cy + 8 * s);
      g.lineBetween(cx + 11 * s, cy + 5 * s, cx + 11 * s, cy + 8 * s);
    } else if (id === "generator") {
      g.fillStyle(0x334155, 1);
      g.fillRoundedRect(cx - 9 * s, cy - 7 * s, 18 * s, 14 * s, 2 * s);
      g.fillStyle(0xfde047, 1);
      g.fillTriangle(cx + 3 * s, cy - 4 * s, cx - 1 * s, cy - 4 * s, cx + 1 * s, cy);
      g.fillTriangle(cx + 1 * s, cy, cx + 4 * s, cy, cx - 3 * s, cy + 5 * s);
    } else if (id === "farm") {
      g.fillStyle(0x155e75, 1);
      g.fillRoundedRect(cx - 11 * s, cy + 3 * s, 22 * s, 5 * s, 1.5 * s);
      g.lineStyle(Math.max(1, 2 * s), 0x4ade80, 1);
      g.lineBetween(cx, cy + 3 * s, cx, cy - 7 * s);
      g.fillStyle(0x22c55e, 1);
      g.fillCircle(cx - 3 * s, cy - 4 * s, 2.4 * s);
      g.fillCircle(cx + 3 * s, cy - 6 * s, 2.4 * s);
    } else if (id === "radio") {
      g.fillStyle(0x1f2937, 1);
      g.fillRoundedRect(cx - 9 * s, cy - 3 * s, 18 * s, 10 * s, 2 * s);
      g.fillStyle(0xf87171, 1);
      g.fillCircle(cx - 4 * s, cy + 2 * s, 2.2 * s);
      g.lineStyle(Math.max(1, 1.4 * s), 0x9ca3af, 1);
      g.lineBetween(cx + 2 * s, cy, cx + 7 * s, cy);
      g.lineBetween(cx + 2 * s, cy + 4 * s, cx + 7 * s, cy + 4 * s);
      g.lineBetween(cx + 6 * s, cy - 3 * s, cx + 11 * s, cy - 11 * s);
    }
  }

  private drawPanel(m: BoardMetrics): void {
    const panelW = m.panelWidth;
    const panelH = m.panelHeight;
    if (panelW < 40 || panelH < 40) return;
    const st = this.session.state;
    const me = this.session.viewerSeat;
    const g = this.add.graphics();
    this.root?.add(g);
    const pad = m.compact ? 6 : 8;
    const innerW = panelW - pad * 2;
    const innerLeft = m.panelLeft + pad;
    let y = m.panelTop + pad;

    g.fillStyle(PANEL, 0.94);
    g.fillRoundedRect(m.panelLeft, m.panelTop, panelW, panelH, 10);
    g.lineStyle(1, EDGE, 1);
    g.strokeRoundedRect(m.panelLeft, m.panelTop, panelW, panelH, 10);

    const titleSize = m.compact ? 9 : 10;
    this.label(
      innerLeft,
      y,
      `LEVEL ${this.session.levelIndex}${this.session.endless ? "+" : ""} · ${st.levelName}`,
      titleSize,
      TEXT,
    );
    y += titleSize + 6;

    const cardH = m.compact ? 34 : 46;
    for (let index = 0; index < 2; index += 1) {
      const player = st.players[index === 1 ? 1 : 0];
      const active = !st.over && st.turn === index;
      const percent = ready(player, TARGETS, DIG_TARGET);
      g.fillStyle(active ? 0x1f2a44 : 0x131c30, 1);
      g.fillRoundedRect(innerLeft, y, innerW, cardH, 6);
      g.lineStyle(1, active ? SEAT_COLORS[index === 1 ? 1 : 0] : EDGE, active ? 0.9 : 0.7);
      g.strokeRoundedRect(innerLeft, y, innerW, cardH, 6);

      g.fillStyle(0x334155, 1);
      g.fillRoundedRect(innerLeft + 5, y + cardH - 8, innerW - 10, 3, 1.5);
      g.fillStyle(SEAT_COLORS[index === 1 ? 1 : 0], 1);
      g.fillRoundedRect(innerLeft + 5, y + cardH - 8, Math.max(1, ((innerW - 10) * percent) / 100), 3, 1.5);

      const name =
        index === me
          ? this.session.mode === "local"
            ? `P${index + 1}`
            : "YOU"
          : this.session.mode === "local"
            ? `P${index + 1}`
            : "BOT";
      this.label(innerLeft + 5, y + 3, `${name}  ${percent}%`, m.compact ? 8 : 9, SEAT_CSS[index] ?? "#f59e0b");
      this.label(
        innerLeft + 5,
        y + (m.compact ? 14 : 16),
        `HUN ${Math.round(player.hunger)}  EN ${Math.round(player.energy)}  HP ${Math.round(player.health)}`,
        m.compact ? 7.5 : 8.5,
        player.hunger >= 90 || player.energy <= 10 || player.health <= 30 ? DANGER : MUTED,
      );
      if (!m.compact) {
        this.label(
          innerLeft + 5,
          y + 28,
          `W${player.inv.wood} M${player.inv.metal} S${player.inv.stone} F${player.inv.food} · Dig ${player.dug}/${st.digTarget} · Cap ${capOf(player)}${player.alive ? "" : " · OUT"}`,
          8,
          MUTED,
        );
      }
      y += cardH + 5;
    }

    const buttonH = m.compact ? 20 : 24;
    const player = this.seatPlayer();
    const canAct = this.canAct();
    const buttonW = (innerW - 3 * 4) / 4;
    const actions: PanelButton[] = [
      { label: `Eat${player.inv.food > 0 ? ` (${player.inv.food})` : ""}`, enabled: canAct && player.inv.food > 0, onClick: () => this.act({ type: "eat" }) },
      { label: "Rest", enabled: canAct, onClick: () => this.act({ type: "rest" }) },
      {
        label: "Scout",
        enabled: canAct && player.lastScout !== dayOf(st.min),
        onClick: () => this.act({ type: "scout" }),
      },
      { label: "Hint", enabled: canAct, onClick: () => this.showHint() },
    ];
    actions.forEach((button, index) => {
      this.drawButton(g, innerLeft + index * (buttonW + 4), y, buttonW, buttonH, button, m);
    });
    y += buttonH + 6;

    this.label(innerLeft, y, "BUILD", m.compact ? 7 : 8, MUTED);
    y += (m.compact ? 7 : 8) + 4;
    const paletteW = (innerW - 4) / 2;
    FIDS.forEach((facility, index) => {
      const col = index % 2;
      const row = Math.floor(index / 2);
      const cost = COSTS[facility];
      const costText = (Object.keys(cost) as Resource[])
        .map((resource) => `${cost[resource] ?? 0}${resource.charAt(0)}`)
        .join(" ");
      const built = player.facil[facility] >= 1;
      this.drawButton(
        g,
        innerLeft + col * (paletteW + 4),
        y + row * (buttonH + 4),
        paletteW,
        buttonH,
        {
          label: `${facility.charAt(0).toUpperCase()}${facility.slice(1)}${built ? " ✓" : ""} ${built ? "" : costText}`,
          enabled: canAct && !built && this.affordable(player, facility),
          active: this.buildMode === facility,
          onClick: () => this.toggleBuild(facility),
        },
        m,
      );
    });
    y += 3 * (buttonH + 4) + 2;

    if (y + buttonH <= m.panelTop + panelH - pad) {
      const newMapW = innerW / 2 - 2;
      this.drawButton(g, innerLeft, y, newMapW, buttonH, { label: "New map", enabled: true, onClick: () => this.newMap() }, m);
      this.drawButton(
        g,
        innerLeft + newMapW + 4,
        y,
        newMapW,
        buttonH,
        {
          label: `Best ${this.session.bestSpareMinutes ? formatSpare(this.session.bestSpareMinutes) : "—"}`,
          enabled: false,
          onClick: () => undefined,
        },
        m,
      );
    }

    if (!this.session.state.over && this.session.mode === "bot" && this.session.state.turn === 1) {
      this.label(innerLeft, m.panelTop + panelH - pad - 10, "Bot is planning…", 8, MUTED);
    } else if (this.session.state.over) {
      this.label(innerLeft, m.panelTop + panelH - pad - 10, "Race finished", 8, MUTED);
    } else if (this.session.mode === "local") {
      this.label(
        innerLeft,
        m.panelTop + panelH - pad - 10,
        `P${st.turn + 1}'s turn · ${BUNKER_LEVELS}+ endless after level 100`,
        8,
        MUTED,
      );
    }
  }

  private drawButton(
    g: Phaser.GameObjects.Graphics,
    x: number,
    y: number,
    width: number,
    height: number,
    button: PanelButton,
    m: BoardMetrics,
  ): void {
    g.fillStyle(button.active ? 0x1e3a5f : 0x16233c, button.enabled || button.active ? 1 : 0.45);
    g.fillRoundedRect(x, y, width, height, 5);
    g.lineStyle(1, button.active ? BLUE : EDGE, button.enabled || button.active ? 1 : 0.35);
    g.strokeRoundedRect(x, y, width, height, 5);
    const label = this.add
      .text(x + width / 2, y + height / 2, button.label, {
        fontFamily: UI_FONT,
        fontSize: `${Math.max(6.5, Math.min(m.compact ? 8 : 9.5, height * 0.42))}px`,
        color: button.enabled || button.active ? (button.active ? "#38bdf8" : TEXT) : "#64748b",
        fontStyle: "bold",
        align: "center",
      })
      .setOrigin(0.5);
    this.root?.add(label);
    if (button.enabled) {
      const zone = this.add.zone(x + width / 2, y + height / 2, width, height).setInteractive({ useHandCursor: true });
      zone.on("pointerdown", button.onClick);
      this.root?.add(zone);
    }
  }

  private label(
    x: number,
    y: number,
    value: string,
    size: number,
    color: string,
    originX = 0,
    originY = 0,
  ): Phaser.GameObjects.Text {
    const node = this.add
      .text(x, y, value, {
        fontFamily: UI_FONT,
        fontSize: `${Math.max(6.5, size)}px`,
        color,
        fontStyle: "bold",
      })
      .setOrigin(originX, originY);
    this.root?.add(node);
    return node;
  }
}
