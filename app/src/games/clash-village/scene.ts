/*
 * Phaser view for Clash Village: draws the village grid, buildings, raiding
 * troops and GBIS overlays, and turns pointer, keyboard and touch-pad input
 * into session actions. All rules live in logic.ts/session.ts.
 */
import Phaser from "phaser";
import { tokenColor, tokenValue } from "../../assets/tokens";
import type { DialogAction, GameShell } from "../../shell/GameShell";
import {
  ARCH,
  CATS,
  DISTRICTS,
  GRID,
  KINDS,
  LVLNAME,
  METRICS,
  TROOPS,
  clamp,
  collides,
  getDef,
  ringCell,
  upCost,
  type Battle,
  type BuildingCat,
  type BuildingDef,
  type TroopKind,
  type VillageMode,
} from "./logic";
import { ClashVillageSession, type BattleResult } from "./session";

const UI_FONT = "ui-monospace, SFMono-Regular, Menlo, Consolas, monospace";

const BACKGROUND = tokenColor("color-bg", "dark") ?? 0x0b1120;
const PANEL = tokenColor("color-surface", "dark") ?? 0x111827;
const EDGE = tokenColor("color-border", "dark") ?? 0x334155;
const TEXT = tokenValue("color-text", "dark") || "#e5e7eb";
const MUTED = tokenValue("color-text-muted", "dark") || "#94a3b8";
const ACCENT = tokenValue("accent", "dark") || "#38bdf8";

const BOARD_BUILD = 0x16211c;
const BOARD_BATTLE = 0x241a1c;
const CELL_A = 0x223228;
const CELL_B = 0x1e2b24;
const CELL_BATTLE_A = 0x2c2123;
const CELL_BATTLE_B = 0x271d1f;
const RING = 0xf2b23e;
const OK = 0x3ddc84;
const NO = 0xf26d6d;
const DANGER_TEXT = "#f26d6d";
const TROOP_COLORS: Record<TroopKind, number> = {
  barb: 0xf97316,
  arch: 0xec4899,
  giant: 0x6366f1,
  hero: 0xf2b23e,
};

const PAD_CONTROLS = ["up", "down", "left", "right", "ok", "cancel", "heat", "range", "hint"] as const;

interface BoardMetrics {
  left: number;
  top: number;
  cell: number;
  boardW: number;
  boardH: number;
  panel: { left: number; top: number; width: number; height: number };
  compact: boolean;
}

interface PanelButton {
  label: string;
  onClick: () => void;
  active?: boolean;
  enabled?: boolean;
}

interface PanelCtx {
  g: Phaser.GameObjects.Graphics;
  line: (text: string, size?: number, color?: string) => void;
  row: (buttons: PanelButton[], height?: number, gap?: number) => void;
  act: (fn: () => void) => () => void;
  baseFont: number;
}

export interface ClashSceneHooks {
  onHelp: () => void;
  onCheats: () => void;
  onGbis: () => void;
}

const modeLabel = (mode: VillageMode): string =>
  mode === "hv" ? "Home Village" : mode === "bb" ? "Builder Base" : "Clan Capital";

const modeShort = (mode: VillageMode): string => (mode === "hv" ? "HV" : mode === "bb" ? "BB" : "CC");

const districtName = (id: string): string =>
  DISTRICTS.find((d) => d.id === id)?.name ?? (id === "barbarian" ? "Barbarian Camp" : id);

const shortName = (def: BuildingDef): string =>
  def.name
    .split(/[\s']+/)
    .map((word) => word[0] ?? "")
    .join("")
    .slice(0, 2)
    .toUpperCase();

const hexColor = (value: string): number => {
  const parsed = Number.parseInt(value.replace("#", ""), 16);
  return Number.isFinite(parsed) ? parsed : 0x94a3b8;
};

const ACCENT_NUM = hexColor(ACCENT);

export class ClashVillageScene extends Phaser.Scene {
  readonly session: ClashVillageSession;

  private readonly shell: GameShell;
  private readonly hooks: ClashSceneHooks;

  private gridG: Phaser.GameObjects.Graphics | null = null;
  private heatG: Phaser.GameObjects.Graphics | null = null;
  private rangeG: Phaser.GameObjects.Graphics | null = null;
  private buildG: Phaser.GameObjects.Graphics | null = null;
  private battleG: Phaser.GameObjects.Graphics | null = null;
  private markG: Phaser.GameObjects.Graphics | null = null;
  private labelLayer: Phaser.GameObjects.Container | null = null;
  private panelLayer: Phaser.GameObjects.Container | null = null;
  private toastText: Phaser.GameObjects.Text | null = null;

  private metricsCache: BoardMetrics | null = null;
  private boardBounds: { left: number; top: number; cell: number; w: number; h: number } | null = null;
  private gridSignature = "";
  private marksSignature = "";
  private panelSignature = "";
  private panelY = 0;

  private cursor = { x: 0, y: 0 };
  private selectedId: string | null = null;
  private buildDef: BuildingDef | null = null;
  private moveFrom: string | null = null;
  private selTroop: TroopKind = "barb";
  private panelTab: "build" | "army" | "gbis" = "build";
  private shopCat: BuildingCat = "def";
  private padsVisible = false;
  private heatView = 0;
  private showRanges = false;
  private hintCell: { x: number; y: number } | null = null;
  private toastMessage = "";
  private toastUntil = 0;
  private hudAccumulator = 0;
  private clock = 0;

  constructor(shell: GameShell, hooks: ClashSceneHooks) {
    super("clash-village");
    this.shell = shell;
    this.hooks = hooks;
    this.session = new ClashVillageSession({
      onHud: () => this.updateHud(),
      onResult: (result) => this.showResult(result),
      onNote: (message) => this.toast(message),
    });
  }

  create(): void {
    this.cameras.main.setBackgroundColor(BACKGROUND);
    this.input.mouse?.disableContextMenu();

    this.gridG = this.add.graphics();
    this.heatG = this.add.graphics();
    this.rangeG = this.add.graphics();
    this.buildG = this.add.graphics();
    this.labelLayer = this.add.container(0, 0);
    this.battleG = this.add.graphics();
    this.markG = this.add.graphics();
    this.panelLayer = this.add.container(0, 0);
    this.toastText = this.add
      .text(0, 0, "", { fontFamily: UI_FONT, fontSize: "9px", color: MUTED, fontStyle: "bold" })
      .setOrigin(0.5, 1);

    this.padsVisible = typeof matchMedia === "function" && matchMedia("(pointer: coarse)").matches;
    this.shell.setPadsVisible(this.padsVisible);

    this.bindInput();
    this.scale.on("resize", this.onResize, this);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => this.teardown());
    this.renderAll();
    this.updateHud();
  }

  update(_time: number, delta: number): void {
    this.clock += delta;
    const dt = Math.min(0.05, delta / 1000);
    if (!this.keysBlocked()) this.session.tick(dt);
    this.pollPad();
    this.drawBattle();
    this.drawMarks();
    this.hudAccumulator += delta;
    if (this.hudAccumulator >= 150) {
      this.hudAccumulator = 0;
      this.updateHud();
      this.renderPanelIfChanged();
    }
    if (this.toastMessage && this.clock > this.toastUntil) {
      this.toastMessage = "";
      this.drawToast();
    }
  }

  /* ------------------------------ public API ------------------------------ */

  setPaused(paused: boolean): void {
    if (paused) this.scene.pause();
    else this.scene.resume();
  }

  restartLevel(): void {
    this.closeDialogs();
    this.resetSelection();
    this.session.restart();
    this.afterAction();
  }

  hint(): void {
    if (this.keysBlocked()) return;
    const hint = this.session.hint();
    this.hintCell = hint.cell ?? null;
    this.toast(hint.text);
    this.marksSignature = "";
    this.drawMarks();
  }

  /** Re-render after an external dialog changed session state. */
  refresh(): void {
    this.gridSignature = "";
    this.marksSignature = "";
    this.panelSignature = "";
    this.renderAll();
    this.updateHud();
  }

  closeDialogs(): void {
    this.shell.hideDialog("result");
    this.shell.hideDialog("help");
    this.shell.hideDialog("cheats");
    this.shell.hideDialog("gbis");
  }

  /* -------------------------------- input -------------------------------- */

  private bindInput(): void {
    this.input.on("pointerdown", this.onPointerDown, this);
    this.input.keyboard?.on("keydown", this.onKey, this);
  }

  private teardown(): void {
    this.scale.off("resize", this.onResize, this);
    this.input.off("pointerdown", this.onPointerDown, this);
    this.input.keyboard?.off("keydown", this.onKey, this);
  }

  private readonly onResize = (): void => {
    this.gridSignature = "";
    this.marksSignature = "";
    this.panelSignature = "";
    this.metricsCache = null;
    this.renderAll();
  };

  private keysBlocked(): boolean {
    return this.shell.isPaused() || this.shell.isDialogOpen() || this.shell.isPassDeviceOpen();
  }

  private onPointerDown(pointer: Phaser.Input.Pointer): void {
    if (this.keysBlocked() || !this.boardBounds) return;
    const { left, top, cell, w: W, h: H } = this.boardBounds;
    const x = Math.floor((pointer.worldX - left) / cell);
    const y = Math.floor((pointer.worldY - top) / cell);
    if (x < 0 || y < 0 || x >= W || y >= H) return;
    this.cursor = { x, y };
    this.activate();
  }

  private onKey(event: KeyboardEvent): void {
    const target = event.target;
    if (target instanceof HTMLElement && target.closest("input, textarea, select, [contenteditable]")) return;
    if (this.keysBlocked()) return;
    const phase = this.session.state.phase;
    const move: Record<string, readonly [number, number]> = {
      ArrowUp: [0, -1],
      ArrowDown: [0, 1],
      ArrowLeft: [-1, 0],
      ArrowRight: [1, 0],
      KeyW: [0, -1],
      KeyS: [0, 1],
      KeyD: [1, 0],
    };
    const delta = move[event.code];
    if (delta && !(event.code === "KeyD" && phase === "attack")) {
      event.preventDefault();
      this.moveCursor(delta[0], delta[1]);
      return;
    }
    switch (event.code) {
      case "Enter":
      case "Space":
        event.preventDefault();
        this.activate();
        break;
      case "KeyA":
        event.preventDefault();
        this.session.primary();
        this.afterAction();
        break;
      case "KeyX":
        if (phase === "attack" || phase === "defense") {
          event.preventDefault();
          this.session.primary();
          this.afterAction();
        }
        break;
      case "Digit1":
      case "Digit2":
      case "Digit3":
      case "Digit4": {
        if (phase !== "attack") break;
        event.preventDefault();
        const kinds: TroopKind[] = ["barb", "arch", "giant", "hero"];
        this.selTroop = kinds[Number(event.code.slice(-1)) - 1] ?? "barb";
        this.renderPanelIfChanged(true);
        break;
      }
      case "KeyB":
        event.preventDefault();
        this.hooks.onGbis();
        break;
      case "KeyG":
        event.preventDefault();
        this.toggleHeat();
        break;
      case "KeyT":
        event.preventDefault();
        this.toggleRanges();
        break;
      case "KeyH":
        event.preventDefault();
        this.hooks.onHelp();
        break;
      case "KeyC":
        event.preventDefault();
        this.hooks.onCheats();
        break;
      case "KeyR":
        event.preventDefault();
        this.restartLevel();
        break;
      case "KeyI":
        event.preventDefault();
        this.hint();
        break;
      case "KeyZ":
        if (event.ctrlKey) {
          event.preventDefault();
          this.session.undo();
          this.afterAction();
        }
        break;
      case "KeyY":
        if (event.ctrlKey) {
          event.preventDefault();
          this.session.redo();
          this.afterAction();
        }
        break;
      case "KeyF":
        if (phase === "attack") {
          event.preventDefault();
          this.session.rage();
        }
        break;
      case "KeyD":
        if (phase === "attack") {
          event.preventDefault();
          this.session.deployAllTroops();
        }
        break;
      default:
        break;
    }
  }

  private pollPad(): void {
    const pressed = PAD_CONTROLS.filter((control) => this.shell.consumePress(0, control));
    if (!pressed.length || this.keysBlocked()) return;
    for (const control of pressed) {
      if (control === "up") this.moveCursor(0, -1);
      else if (control === "down") this.moveCursor(0, 1);
      else if (control === "left") this.moveCursor(-1, 0);
      else if (control === "right") this.moveCursor(1, 0);
      else if (control === "ok") this.activate();
      else if (control === "cancel") this.resetSelection();
      else if (control === "heat") this.toggleHeat();
      else if (control === "range") this.toggleRanges();
      else if (control === "hint") this.hint();
    }
  }

  private moveCursor(dx: number, dy: number): void {
    const { w: W, h: H } = GRID[this.session.state.mode];
    this.cursor = {
      x: clamp(this.cursor.x + dx, 0, W - 1),
      y: clamp(this.cursor.y + dy, 0, H - 1),
    };
    this.drawMarks();
  }

  private activate(): void {
    if (this.keysBlocked()) return;
    const phase = this.session.state.phase;
    const { x, y } = this.cursor;
    if (phase === "build") {
      if (this.buildDef) {
        const result = this.session.placeBuilding(this.buildDef.id, x, y);
        this.toast(result.msg);
        if (result.ok) this.buildDef = null;
      } else if (this.moveFrom) {
        const result = this.session.moveBuilding(this.moveFrom, x, y);
        this.toast(result.msg);
        if (result.ok) this.moveFrom = null;
      } else {
        this.selectAt(x, y);
      }
      this.afterAction();
      return;
    }
    if (phase === "attack") {
      const ok = this.session.deployTroop(this.selTroop, x, y);
      if (!ok) this.toast("Deploy on the empty outer ring with troops left.");
      return;
    }
    if (phase === "defense" || phase === "final" || phase === "gameover") {
      this.session.primary();
      this.afterAction();
    }
  }

  private selectAt(x: number, y: number): void {
    const building = this.session.layout.buildings.find(
      (b) => x >= b.x && x < b.x + b.w && y >= b.y && y < b.y + b.h,
    );
    this.selectedId = building ? building.id : null;
    this.toast(building ? `Selected ${building.def} Lv ${building.lvl}` : "");
  }

  private resetSelection(): void {
    this.selectedId = null;
    this.buildDef = null;
    this.moveFrom = null;
    this.hintCell = null;
    this.marksSignature = "";
    this.panelSignature = "";
    this.drawMarks();
    this.renderPanelIfChanged(true);
  }

  private toggleHeat(): void {
    this.heatView = (this.heatView + 1) % 3;
    this.toast(this.heatView === 0 ? "Heatmap off" : this.heatView === 1 ? "Heatmap ground" : "Heatmap air");
    this.drawHeat();
    this.renderPanelIfChanged(true);
  }

  private toggleRanges(): void {
    this.showRanges = !this.showRanges;
    this.drawRanges();
    this.renderPanelIfChanged(true);
  }

  private togglePad(): void {
    this.padsVisible = !this.padsVisible;
    this.shell.setPadsVisible(this.padsVisible);
    this.renderPanelIfChanged(true);
  }

  private toast(message: string): void {
    if (!message) {
      this.toastMessage = "";
      this.toastUntil = 0;
      this.drawToast();
      return;
    }
    this.toastMessage = message;
    this.toastUntil = this.clock + 2600;
    this.drawToast();
  }

  private afterAction(): void {
    this.gridSignature = "";
    this.marksSignature = "";
    this.panelSignature = "";
    this.renderAll();
    this.updateHud();
  }

  /* ------------------------------- dialogs -------------------------------- */

  private showResult(result: BattleResult): void {
    const state = this.session.state;
    let title = "Result";
    let body = "";
    if (result.kind === "attack") {
      title = result.cleared ? "Raid cleared!" : "Raid result";
      body =
        `${result.pct}% destroyed - ${result.stars} star(s). ` +
        `Loot +${result.loot.gold} gold / +${result.loot.elixir} elixir. ` +
        (result.cleared
          ? `Mission ${result.missionId} (${result.missionName}) complete.`
          : `Target: ${result.objective?.starsMin ?? 1} star & ${result.objective?.pctMin ?? 0}%.`);
    } else {
      title = result.survived ? "Base defended" : "Base destroyed";
      body =
        `Enemy destruction ${result.pct}% - ${result.stars} star(s). ` +
        (result.survived
          ? `Bonus +${result.bonus ?? 0} gold / +${result.bonus ?? 0} elixir.`
          : `Your hall fell in round ${state.round}.`);
    }
    const finalLabel =
      state.phase === "gameover"
        ? "Restart campaign"
        : state.lastResult?.kind === "attack" && state.lastResult.cleared
          ? this.session.endless
            ? "Next endless mission"
            : "Next mission"
          : "Next round";
    const actions: DialogAction[] = [
      {
        label: finalLabel,
        variant: "primary",
        onClick: () => {
          this.session.primary();
          this.afterAction();
        },
      },
    ];
    this.shell.showDialog("result", { title, body, actions });
  }

  /* ------------------------------- rendering ------------------------------ */

  private renderAll(): void {
    this.metricsCache = this.computeMetrics();
    const metrics = this.metricsCache;
    this.boardBounds = {
      left: metrics.left,
      top: metrics.top,
      cell: metrics.cell,
      w: GRID[this.session.state.mode].w,
      h: GRID[this.session.state.mode].h,
    };
    this.drawGrid();
    this.drawHeat();
    this.drawRanges();
    this.drawBuildings();
    this.drawBattle();
    this.drawMarks();
    this.drawToast();
    this.renderPanelIfChanged(true);
  }

  private computeMetrics(): BoardMetrics {
    const width = this.scale.width;
    const height = this.scale.height;
    const margin = 6;
    const { w: GW, h: GH } = GRID[this.session.state.mode];
    const wide = width >= 760 && width / Math.max(1, height) >= 1.05;
    if (wide) {
      const panelWidth = clamp(width * 0.3, 260, 360);
      const availW = width - panelWidth - margin * 3;
      const availH = height - margin * 2;
      const cell = clamp(Math.min(availW / GW, availH / GH), 5, 26);
      const boardW = cell * GW;
      const boardH = cell * GH;
      return {
        left: margin + (availW - boardW) / 2,
        top: margin + (availH - boardH) / 2,
        cell,
        boardW,
        boardH,
        panel: { left: width - panelWidth - margin, top: margin, width: panelWidth, height: height - margin * 2 },
        compact: false,
      };
    }
    const availH = height * 0.55;
    const cell = clamp(Math.min((width - margin * 2) / GW, availH / GH), 4, 24);
    const boardW = cell * GW;
    const boardH = cell * GH;
    return {
      left: (width - boardW) / 2,
      top: margin,
      cell,
      boardW,
      boardH,
      panel: {
        left: margin,
        top: margin + boardH + 6,
        width: width - margin * 2,
        height: Math.max(80, height - (margin + boardH + 6) - margin),
      },
      compact: true,
    };
  }

  private drawGrid(): void {
    const g = this.gridG;
    const metrics = this.metricsCache;
    if (!g || !metrics) return;
    const state = this.session.state;
    const inBattle = !!state.battle;
    const signature = [state.mode, metrics.cell, metrics.left, metrics.top, state.phase, inBattle ? 1 : 0].join("|");
    if (signature === this.gridSignature) return;
    this.gridSignature = signature;

    g.clear();
    g.fillStyle(inBattle ? BOARD_BATTLE : BOARD_BUILD, 1);
    g.fillRect(metrics.left - 3, metrics.top - 3, metrics.boardW + 6, metrics.boardH + 6);
    const { w: W, h: H } = GRID[state.mode];
    const myRaid = !!state.battle && !state.battle.auto && !state.battle.done;
    for (let y = 0; y < H; y += 1) {
      for (let x = 0; x < W; x += 1) {
        const px = metrics.left + x * metrics.cell;
        const py = metrics.top + y * metrics.cell;
        const checker = (x + y) % 2 === 0;
        g.fillStyle(inBattle ? (checker ? CELL_BATTLE_A : CELL_BATTLE_B) : checker ? CELL_A : CELL_B, 1);
        g.fillRect(px, py, metrics.cell, metrics.cell);
        if (myRaid && ringCell(x, y, W, H)) {
          g.lineStyle(1, RING, 0.5);
          g.strokeRect(px + 0.5, py + 0.5, metrics.cell - 1, metrics.cell - 1);
        }
      }
    }
    if (state.mode === "bb") {
      g.lineStyle(2, 0x1d4d86, 0.8);
      g.lineBetween(metrics.left + 24 * metrics.cell, metrics.top, metrics.left + 24 * metrics.cell, metrics.top + metrics.boardH);
    }
  }

  private drawHeat(): void {
    const g = this.heatG;
    const metrics = this.metricsCache;
    if (!g || !metrics) return;
    g.clear();
    if (!this.heatView) return;
    const analysis = this.session.analysis();
    const field = this.heatView === 1 ? analysis.ground : analysis.air;
    const max = Math.max(0.001, analysis.maxRef || 1);
    const { w: W, h: H } = GRID[this.session.state.mode];
    for (let y = 0; y < H; y += 1) {
      for (let x = 0; x < W; x += 1) {
        const value = field[y * W + x] ?? 0;
        if (value <= 0) continue;
        const t = clamp(value / max, 0, 1);
        g.fillStyle(this.heatView === 1 ? 0xff6b4a : 0x38bdf8, 0.08 + t * 0.45);
        g.fillRect(metrics.left + x * metrics.cell, metrics.top + y * metrics.cell, metrics.cell, metrics.cell);
      }
    }
  }

  private drawRanges(): void {
    const g = this.rangeG;
    const metrics = this.metricsCache;
    if (!g || !metrics) return;
    g.clear();
    if (!this.showRanges) return;
    const mode = this.session.state.mode;
    for (const building of this.session.layout.buildings) {
      const def = getDef(mode, building.def);
      if (!def?.range) continue;
      const cx = metrics.left + (building.x + building.w / 2) * metrics.cell;
      const cy = metrics.top + (building.y + building.h / 2) * metrics.cell;
      const color = def.hits === "A" ? 0x38bdf8 : def.hits === "g" ? 0xff6b4a : 0xa78bfa;
      g.lineStyle(1, color, 0.45);
      g.strokeCircle(cx, cy, def.range * metrics.cell);
    }
  }

  private drawBuildings(): void {
    const g = this.buildG;
    const metrics = this.metricsCache;
    if (!g || !metrics) return;
    g.clear();
    this.labelLayer?.removeAll(true);
    if (this.session.state.battle) return;
    const mode = this.session.state.mode;
    for (const building of this.session.layout.buildings) {
      const def = getDef(mode, building.def);
      if (!def) continue;
      const px = metrics.left + building.x * metrics.cell;
      const py = metrics.top + building.y * metrics.cell;
      const w = building.w * metrics.cell;
      const h = building.h * metrics.cell;
      const selected = this.selectedId === building.id;
      g.fillStyle(hexColor(CATS[def.cat].color), 0.9);
      g.fillRoundedRect(px + 1, py + 1, w - 2, h - 2, Math.max(1, metrics.cell * 0.18));
      g.lineStyle(selected ? 2 : 1, selected ? ACCENT_NUM : 0x000000, selected ? 1 : 0.35);
      g.strokeRoundedRect(px + 1, py + 1, w - 2, h - 2, Math.max(1, metrics.cell * 0.18));
      if ((building.lvl || 1) > 1 && metrics.cell >= 8) {
        g.fillStyle(0x0d1220, 1);
        g.fillCircle(px + w - 5, py + 5, 4);
        g.lineStyle(1, 0xf2b23e, 1);
        g.strokeCircle(px + w - 5, py + 5, 4);
      }
      if (metrics.cell >= 9) {
        const label = this.add
          .text(px + w / 2, py + h / 2, shortName(def), {
            fontFamily: UI_FONT,
            fontSize: `${Math.max(5, Math.min(9, metrics.cell * 0.5))}px`,
            color: "#0a0f1e",
            fontStyle: "bold",
          })
          .setOrigin(0.5);
        this.labelLayer?.add(label);
      }
    }
  }

  private drawMarks(): void {
    const g = this.markG;
    const metrics = this.metricsCache;
    if (!g || !metrics) return;
    const state = this.session.state;
    const signature = [
      this.cursor.x,
      this.cursor.y,
      this.selectedId ?? "",
      this.buildDef?.id ?? "",
      this.moveFrom ?? "",
      this.hintCell ? `${this.hintCell.x},${this.hintCell.y}` : "",
      state.phase,
      metrics.cell,
    ].join("|");
    if (signature === this.marksSignature) return;
    this.marksSignature = signature;
    g.clear();
    const { cell } = metrics;
    const cursorX = metrics.left + this.cursor.x * cell;
    const cursorY = metrics.top + this.cursor.y * cell;
    g.lineStyle(2, RING, 0.95);
    g.strokeRect(cursorX + 1, cursorY + 1, cell - 2, cell - 2);

    if (state.phase !== "build") {
      if (this.hintCell) {
        g.lineStyle(2, ACCENT_NUM, 1);
        g.strokeCircle(
          metrics.left + (this.hintCell.x + 0.5) * cell,
          metrics.top + (this.hintCell.y + 0.5) * cell,
          cell * 0.6,
        );
      }
      return;
    }
    const selected = this.selectedId
      ? this.session.layout.buildings.find((b) => b.id === this.selectedId)
      : undefined;
    if (selected) {
      g.lineStyle(2, ACCENT_NUM, 1);
      g.strokeRect(metrics.left + selected.x * cell - 1, metrics.top + selected.y * cell - 1, selected.w * cell + 2, selected.h * cell + 2);
    }
    if (this.buildDef) {
      const ok = this.session.canPlace(this.buildDef, this.cursor.x, this.cursor.y).ok;
      g.fillStyle(ok ? OK : NO, 0.3);
      g.fillRect(cursorX, cursorY, this.buildDef.w * cell, this.buildDef.h * cell);
      g.lineStyle(1.5, ok ? OK : NO, 1);
      g.strokeRect(cursorX, cursorY, this.buildDef.w * cell, this.buildDef.h * cell);
    }
    if (this.moveFrom) {
      const building = this.session.layout.buildings.find((b) => b.id === this.moveFrom);
      if (building) {
        const others = this.session.layout.buildings.filter((b) => b.id !== this.moveFrom);
        const { w: W, h: H } = GRID[state.mode];
        const ok = !collides(others, this.cursor.x, this.cursor.y, building.w, building.h, W, H, null, state.mode);
        g.fillStyle(ok ? ACCENT_NUM : NO, 0.3);
        g.fillRect(cursorX, cursorY, building.w * cell, building.h * cell);
        g.lineStyle(1.5, ok ? ACCENT_NUM : NO, 1);
        g.strokeRect(cursorX, cursorY, building.w * cell, building.h * cell);
      }
    }
    if (this.hintCell) {
      g.lineStyle(2, ACCENT_NUM, 1);
      g.strokeCircle(metrics.left + (this.hintCell.x + 0.5) * cell, metrics.top + (this.hintCell.y + 0.5) * cell, cell * 0.6);
    }
  }

  private drawBattle(): void {
    const g = this.battleG;
    const metrics = this.metricsCache;
    if (!g || !metrics) return;
    const battle = this.session.state.battle;
    g.clear();
    if (battle) this.drawBattleEntities(g, battle, metrics);
  }

  private drawBattleEntities(g: Phaser.GameObjects.Graphics, battle: Battle, metrics: BoardMetrics): void {
    const { cell } = metrics;
    for (const building of battle.buildings) {
      const px = metrics.left + building.x * cell;
      const py = metrics.top + building.y * cell;
      const w = building.w * cell;
      const h = building.h * cell;
      const def = getDef(this.session.state.mode, building.def);
      const color = def ? hexColor(CATS[def.cat].color) : 0x94a3b8;
      g.fillStyle(building.dead ? 0x3f3f46 : color, building.dead ? 0.7 : 0.92);
      g.fillRoundedRect(px + 1, py + 1, w - 2, h - 2, Math.max(1, cell * 0.18));
      g.lineStyle(1, 0x000000, 0.35);
      g.strokeRoundedRect(px + 1, py + 1, w - 2, h - 2, Math.max(1, cell * 0.18));
      if (!building.dead) {
        const ratio = clamp(building.hp / Math.max(1, building.maxHp), 0, 1);
        g.fillStyle(0x0d1220, 1);
        g.fillRect(px + 2, py + 2, w - 4, Math.max(1.5, cell * 0.16));
        g.fillStyle(ratio > 0.4 ? 0x41d98d : 0xf26d6d, 1);
        g.fillRect(px + 2, py + 2, (w - 4) * ratio, Math.max(1.5, cell * 0.16));
      }
    }
    for (const troop of battle.troops) {
      const px = metrics.left + troop.x * cell;
      const py = metrics.top + troop.y * cell;
      const radius = Math.max(2.5, cell * (troop.k === "giant" ? 0.45 : troop.k === "hero" ? 0.4 : 0.32));
      g.fillStyle(TROOP_COLORS[troop.k], 1);
      g.fillCircle(px, py, radius);
      g.lineStyle(1, 0xffffff, 0.9);
      g.strokeCircle(px, py, radius);
      const ratio = clamp(troop.hp / Math.max(1, troop.maxHp), 0, 1);
      g.fillStyle(0x0d1220, 1);
      g.fillRect(px - radius, py - radius - 4, radius * 2, 2);
      g.fillStyle(ratio > 0.4 ? 0x41d98d : 0xf26d6d, 1);
      g.fillRect(px - radius, py - radius - 4, radius * 2 * ratio, 2);
    }
    for (const fx of battle.fx) {
      const age = battle.clock - fx.born;
      if (age < 0 || age > fx.ttl) continue;
      const alpha = clamp(1 - age / fx.ttl, 0, 1);
      const x = fx.x !== undefined ? metrics.left + fx.x * cell : 0;
      const y = fx.y !== undefined ? metrics.top + fx.y * cell : 0;
      if (fx.type === "shot") {
        const x0 = metrics.left + (fx.x0 ?? 0) * cell;
        const y0 = metrics.top + (fx.y0 ?? 0) * cell;
        const x1 = metrics.left + (fx.x1 ?? 0) * cell;
        const y1 = metrics.top + (fx.y1 ?? 0) * cell;
        const color = fx.kind === "arrow" ? 0xf9a8d4 : fx.kind === "ball" ? 0xfbbf24 : 0xc084fc;
        g.lineStyle(2, color, alpha);
        g.lineBetween(x0, y0, x1, y1);
      } else if (fx.type === "boom") {
        const r = Math.max(4, ((fx.r ?? 8) * cell) / 10);
        g.fillStyle(0xfb923c, 0.35 * alpha);
        g.fillCircle(x, y, r);
        g.lineStyle(1, 0xfb923c, alpha);
        g.strokeCircle(x, y, r);
      } else if (fx.type === "splash") {
        g.fillStyle(0xf87171, 0.25 * alpha);
        g.fillCircle(x, y, Math.max(4, cell * 0.6));
        g.lineStyle(1, 0xf87171, alpha);
        g.strokeCircle(x, y, Math.max(4, cell * 0.6));
      } else if (fx.type === "dep") {
        g.lineStyle(2, RING, alpha);
        g.strokeCircle(x, y, Math.max(4, cell * 0.7));
      } else if (fx.type === "ring") {
        g.lineStyle(1.5, 0xfca5a5, 0.6 * alpha);
        g.strokeCircle(x, y, (fx.r ?? 0) * cell);
      } else if (fx.type === "rage") {
        g.fillStyle(0xff6b6b, 0.12 * alpha);
        g.fillCircle(x, y, 3.5 * cell);
        g.lineStyle(2, 0xff6b6b, alpha);
        g.strokeCircle(x, y, 3.5 * cell);
      } else if (fx.type === "slash") {
        g.lineStyle(2.5, 0xfef3c7, alpha);
        g.beginPath();
        g.arc(x, y, 8, 0, Math.PI, false);
        g.strokePath();
      }
    }
  }

  private drawToast(): void {
    if (!this.toastText || !this.metricsCache) return;
    this.toastText.setText(this.toastMessage);
    this.toastText.setPosition(
      this.metricsCache.left + this.metricsCache.boardW / 2,
      this.metricsCache.top + this.metricsCache.boardH - 4,
    );
    this.toastText.setVisible(!!this.toastMessage);
  }

  /* -------------------------------- panel -------------------------------- */

  private renderPanelIfChanged(force = false): void {
    const state = this.session.state;
    const battle = state.battle;
    const signature = [
      state.phase,
      state.mode,
      state.levels[state.mode],
      state.district,
      Math.floor(state.gold),
      Math.floor(state.elixir),
      this.session.armyTotal,
      this.session.armyCap,
      this.selectedId ?? "",
      this.buildDef?.id ?? "",
      this.moveFrom ?? "",
      this.panelTab,
      this.shopCat,
      this.heatView,
      this.showRanges ? 1 : 0,
      this.padsVisible ? 1 : 0,
      this.selTroop,
      this.session.gbis.profile,
      this.session.analysis().rating,
      state.mission,
      state.round,
      battle ? `${battle.pct}|${battle.stars}|${Math.ceil(battle.time)}|${battle.done ? 1 : 0}` : "",
      state.lastResult ? `${state.lastResult.kind}|${state.lastResult.pct}` : "",
    ].join("~");
    if (!force && signature === this.panelSignature) return;
    this.panelSignature = signature;
    this.renderPanel();
  }

  private renderPanel(): void {
    const metrics = this.metricsCache;
    const layer = this.panelLayer;
    if (!metrics || !layer) return;
    layer.removeAll(true);
    const p = metrics.panel;
    if (p.width < 40 || p.height < 40) return;
    const g = this.add.graphics();
    layer.add(g);
    g.fillStyle(PANEL, 0.96);
    g.fillRoundedRect(p.left, p.top, p.width, p.height, 8);
    g.lineStyle(1, EDGE, 1);
    g.strokeRoundedRect(p.left, p.top, p.width, p.height, 8);

    const pad = metrics.compact ? 6 : 8;
    const left = p.left + pad;
    const width = p.width - pad * 2;
    const bottom = p.top + p.height - pad;
    const compact = metrics.compact;
    const baseFont = compact ? 7 : 8;
    this.panelY = p.top + pad;

    const line = (text: string, size = baseFont, color = TEXT): void => {
      if (this.panelY >= bottom) return;
      const maxChars = Math.max(8, Math.floor(width / (size * 0.62)));
      const shown = text.length > maxChars ? `${text.slice(0, maxChars - 1)}…` : text;
      const node = this.add
        .text(left, this.panelY, shown, { fontFamily: UI_FONT, fontSize: `${size}px`, color, fontStyle: "bold" })
        .setOrigin(0, 0);
      layer.add(node);
      this.panelY += size + 3;
    };

    const button = (x: number, by: number, bw: number, bh: number, spec: PanelButton): void => {
      const enabled = spec.enabled !== false;
      g.fillStyle(spec.active ? 0x1e3a5f : 0x16233c, enabled || spec.active ? 1 : 0.45);
      g.fillRoundedRect(x, by, bw, bh, 4);
      g.lineStyle(1, spec.active ? 0x38bdf8 : EDGE, enabled || spec.active ? 1 : 0.35);
      g.strokeRoundedRect(x, by, bw, bh, 4);
      const label = this.add
        .text(x + bw / 2, by + bh / 2, spec.label, {
          fontFamily: UI_FONT,
          fontSize: `${Math.max(6, Math.min(9, bh * 0.42))}px`,
          color: spec.active ? ACCENT : enabled ? TEXT : "#64748b",
          fontStyle: "bold",
          align: "center",
          wordWrap: { width: bw - 4 },
        })
        .setOrigin(0.5);
      layer.add(label);
      if (enabled) {
        const zone = this.add.zone(x + bw / 2, by + bh / 2, bw, bh).setInteractive({ useHandCursor: true });
        zone.on("pointerdown", spec.onClick);
        layer.add(zone);
      }
    };

    const row = (buttons: PanelButton[], height = compact ? 16 : 19, gap = 4): void => {
      if (this.panelY >= bottom) return;
      const bw = (width - gap * (buttons.length - 1)) / buttons.length;
      buttons.forEach((spec, index) => button(left + index * (bw + gap), this.panelY, bw, height, spec));
      this.panelY += height + 4;
    };

    const act = (fn: () => void): (() => void) => () => {
      fn();
      this.afterAction();
    };

    const state = this.session.state;
    if (state.phase === "build") {
      line(`Mission ${state.mission}${this.session.endless ? "+" : ""} - ${this.session.mission.name}`, compact ? 8 : 10);
      if (!compact) {
        line(
          `Target ${this.session.mission.objective.starsMin} star & ${this.session.mission.objective.pctMin}% - ${modeLabel(this.session.mission.mode)} ${LVLNAME[this.session.mission.mode]} ${this.session.mission.hall}`,
          baseFont,
          MUTED,
        );
      }
      line(`Gold ${Math.floor(state.gold)}  Elixir ${Math.floor(state.elixir)}  Army ${this.session.armyTotal}/${this.session.armyCap}`, baseFont, MUTED);
      row([
        { label: modeLabel(state.mode), onClick: act(() => this.session.cycleMode()) },
        { label: `${LVLNAME[state.mode]} ${this.session.level}`, onClick: act(() => this.session.cycleLevel(1)) },
      ]);
      if (state.mode === "cc") {
        row([
          {
            label: districtName(this.session.district),
            onClick: act(() => {
              const index = DISTRICTS.findIndex((d) => d.id === this.session.district);
              const next = DISTRICTS[(index + 1) % DISTRICTS.length];
              if (next) this.session.setDistrict(next.id);
            }),
          },
        ]);
      }
      row([
        { label: "Attack (A)", onClick: act(() => this.session.startAttack()), active: true },
        { label: "Defend", onClick: act(() => this.session.startDefense()) },
      ]);
      row([
        { label: this.heatView ? `Heat ${this.heatView}` : "Heat", onClick: () => this.toggleHeat(), active: this.heatView > 0 },
        { label: "Range", onClick: () => this.toggleRanges(), active: this.showRanges },
        { label: "GBIS", onClick: () => this.hooks.onGbis() },
        { label: "Pad", onClick: () => this.togglePad(), active: this.padsVisible },
      ]);
      row(
        [
          { label: "Build", onClick: () => { this.panelTab = "build"; this.renderPanelIfChanged(true); }, active: this.panelTab === "build" },
          { label: "Army", onClick: () => { this.panelTab = "army"; this.renderPanelIfChanged(true); }, active: this.panelTab === "army" },
          { label: "GBIS", onClick: () => { this.panelTab = "gbis"; this.renderPanelIfChanged(true); }, active: this.panelTab === "gbis" },
        ],
        compact ? 15 : 17,
      );
      const ctx: PanelCtx = { g, line, row, act, baseFont };
      if (this.panelTab === "build") this.renderBuildTab(ctx);
      else if (this.panelTab === "army") this.renderArmyTab(ctx);
      else this.renderGbisTab(ctx);
      row([
        { label: "Undo", onClick: act(() => this.session.undo()) },
        { label: "Redo", onClick: act(() => this.session.redo()) },
        { label: "Hint", onClick: () => this.hint() },
      ]);
      return;
    }

    const battle = state.battle;
    if (battle && (state.phase === "attack" || state.phase === "defense")) {
      const raid = state.phase === "attack";
      line(`${raid ? "Raid" : "Defense"} - ${battle.pct}% - ${battle.stars} star(s)`, compact ? 8 : 10);
      line(`Time ${Math.max(0, Math.ceil(battle.time))}s - troops ${battle.troops.length} - ${modeLabel(state.mode)}`, baseFont, MUTED);
      if (raid) {
        row(
          [
            { label: `${TROOPS.barb.label} ${battle.army.barb}`, onClick: () => { this.selTroop = "barb"; this.renderPanelIfChanged(true); }, active: this.selTroop === "barb" },
            { label: `${TROOPS.arch.label} ${battle.army.arch}`, onClick: () => { this.selTroop = "arch"; this.renderPanelIfChanged(true); }, active: this.selTroop === "arch" },
            { label: `${TROOPS.giant.label} ${battle.army.giant}`, onClick: () => { this.selTroop = "giant"; this.renderPanelIfChanged(true); }, active: this.selTroop === "giant" },
            { label: `Hero ${battle.army.hero}`, onClick: () => { this.selTroop = "hero"; this.renderPanelIfChanged(true); }, active: this.selTroop === "hero" },
          ],
          compact ? 15 : 18,
        );
        row([
          { label: "Deploy all (D)", onClick: () => { this.session.deployAllTroops(); this.drawBattle(); } },
          { label: "Rage (F)", onClick: () => { this.session.rage(); this.drawBattle(); }, enabled: !battle.rageUsed },
          { label: "End (X)", onClick: act(() => this.session.endAttack()), active: true },
        ]);
      } else {
        row([{ label: "Skip defense (X)", onClick: act(() => this.session.skipDefense()), active: true }]);
      }
      line(`GBIS ${this.session.analysis().rating} (${this.session.analysis().grade[0]}) - confidence ${this.session.confidence()}% ${this.session.confidenceStatus()}`, baseFont, MUTED);
      line("Click/tap the outer ring to deploy. Arrows move the cursor, Enter deploys.", baseFont, MUTED);
      return;
    }

    const result = state.lastResult;
    line(state.phase === "gameover" ? "Game over" : "Round report", compact ? 8 : 10);
    if (result?.kind === "attack") {
      line(`${result.pct}% destroyed - ${result.stars} star(s) - +${result.loot.gold}g/+${result.loot.elixir}e`, baseFont, MUTED);
    } else if (result?.kind === "defense") {
      line(`${result.survived ? "Survived" : "Fallen"} - enemy ${result.pct}% ${result.stars} star(s)`, baseFont, MUTED);
    }
    if (state.phase === "gameover") line("Hall destroyed. Restart the campaign.", baseFont, DANGER_TEXT);
    row([
      {
        label: state.phase === "gameover" ? "Restart" : "Next round",
        onClick: act(() => this.session.primary()),
        active: true,
      },
    ]);
  }

  private renderBuildTab(ctx: PanelCtx): void {
    const { line, row, act, baseFont } = ctx;
    const mode = this.session.state.mode;
    const catalog = this.session.catalog();
    const cats = (["def", "res", "army", "trap", "spec"] as BuildingCat[]).filter((cat) => (catalog[cat]?.length ?? 0) > 0);
    if (!cats.includes(this.shopCat)) this.shopCat = cats[0] ?? "def";
    row(
      cats.map((cat) => ({
        label: CATS[cat].label.slice(0, 4),
        onClick: () => {
          this.shopCat = cat;
          this.renderPanelIfChanged(true);
        },
        active: this.shopCat === cat,
      })),
      14,
      2,
    );
    const defs = catalog[this.shopCat] ?? [];
    const metrics = this.metricsCache;
    if (!metrics) return;
    const pad = metrics.compact ? 6 : 8;
    const width = metrics.panel.width - pad * 2;
    const columns = 3;
    const gap = 3;
    const bw = (width - gap * (columns - 1)) / columns;
    const bh = metrics.compact ? 13 : 15;
    const startY = this.panelY;
    defs.forEach((def, index) => {
      const col = index % columns;
      const rowIndex = Math.floor(index / columns);
      const x = metrics.panel.left + pad + col * (bw + gap);
      const by = startY + rowIndex * (bh + gap);
      if (by + bh > metrics.panel.top + metrics.panel.height - pad) return;
      const count = this.session.countFor(def.id);
      const max = this.session.maxFor(def);
      const label = `${def.name.length > 11 ? `${def.name.slice(0, 10)}.` : def.name} ${count}/${max}`;
      const active = this.buildDef?.id === def.id;
      ctx.g.fillStyle(active ? 0x1e3a5f : 0x16233c, 1);
      ctx.g.fillRoundedRect(x, by, bw, bh, 3);
      ctx.g.lineStyle(1, active ? 0x38bdf8 : EDGE, 1);
      ctx.g.strokeRoundedRect(x, by, bw, bh, 3);
      const node = this.add
        .text(x + bw / 2, by + bh / 2, label, {
          fontFamily: UI_FONT,
          fontSize: `${Math.max(5.5, Math.min(7, bh * 0.45))}px`,
          color: active ? ACCENT : TEXT,
          fontStyle: "bold",
        })
        .setOrigin(0.5);
      this.panelLayer?.add(node);
      const zone = this.add.zone(x + bw / 2, by + bh / 2, bw, bh).setInteractive({ useHandCursor: true });
      zone.on("pointerdown", () => {
        this.buildDef = this.buildDef?.id === def.id ? null : def;
        this.moveFrom = null;
        this.selectedId = null;
        this.marksSignature = "";
        this.drawMarks();
        this.renderPanelIfChanged(true);
      });
      this.panelLayer?.add(zone);
    });
    this.panelY = startY + Math.ceil(defs.length / columns) * (bh + gap) + 2;

    const selected = this.selectedId
      ? this.session.layout.buildings.find((b) => b.id === this.selectedId)
      : undefined;
    const def = selected ? getDef(mode, selected.def) : null;
    if (selected && def) {
      line(`Selected ${def.name} Lv ${selected.lvl} (${def.w}x${def.h})`, baseFont);
      const cost = upCost(def, selected.lvl);
      row([
        { label: `Up ${cost.gold}g/${cost.elixir}e`, onClick: act(() => this.session.upgradeBuilding(selected.id)) },
        {
          label: "Move",
          onClick: () => {
            this.moveFrom = selected.id;
            this.buildDef = null;
            this.marksSignature = "";
            this.drawMarks();
            this.renderPanelIfChanged(true);
          },
        },
        { label: "Del", onClick: act(() => this.session.deleteBuilding(selected.id)) },
      ]);
    } else {
      line("Tap a building on the board to inspect it.", baseFont, MUTED);
    }
  }

  private renderArmyTab(ctx: PanelCtx): void {
    const { line, row, act, baseFont } = ctx;
    line(`Army ${this.session.armyTotal}/${this.session.armyCap} - elixir ${Math.floor(this.session.state.elixir)}`, baseFont);
    row(
      KINDS.map((kind) => ({
        label: `${TROOPS[kind].label} ${this.session.state.army[kind]} (+${TROOPS[kind].cost}e)`,
        onClick: act(() => this.session.trainTroop(kind)),
      })),
      18,
    );
    line("The Hero joins every attack automatically.", baseFont, MUTED);
    line("Build Barracks and Army Camps to raise the army cap.", baseFont, MUTED);
    line("Hero rage: press F in battle (once per raid).", baseFont, MUTED);
  }

  private renderGbisTab(ctx: PanelCtx): void {
    const { line, row, act, baseFont } = ctx;
    const analysis = this.session.analysis();
    line(`GBIS rating ${analysis.rating} (${analysis.grade[0]}) - ${this.session.gbis.profile}`, baseFont);
    for (const metric of METRICS) {
      const value = analysis.scores[metric.k];
      const blocks = Math.round(value / 10);
      line(`${metric.label.slice(0, 12).padEnd(12, " ")} ${"#".repeat(blocks)}${".".repeat(10 - blocks)} ${value}`, baseFont, MUTED);
    }
    line(`Confidence ${this.session.confidence()}% - ${this.session.confidenceStatus()} - ${this.session.battlesForCurrent().length} battles`, baseFont, MUTED);
    row([
      {
        label: "Generate",
        onClick: () => {
          const seed = `cv-${this.session.currentKey}`;
          const arch = ARCH[this.session.state.round % ARCH.length]?.id ?? "ring";
          this.session.generateForCurrent(arch, seed);
          this.toast(`Generated ${arch} layout - apply it from the GBIS dialog.`);
        },
      },
      {
        label: "Optimize",
        onClick: act(() => {
          const result = this.session.optimize("overall", 120);
          this.toast(`Optimized ${result.startScore} -> ${result.rating}`);
        }),
      },
    ]);
    row([
      { label: "Save template", onClick: () => { this.session.saveTemplate(); this.toast("Template saved"); } },
      { label: "Load template", onClick: act(() => { if (!this.session.loadTemplate()) this.toast("No template"); }) },
      {
        label: this.session.gbis.profile === "war" ? "War" : "Farm",
        onClick: act(() => this.session.setProfile(this.session.gbis.profile === "war" ? "farm" : "war")),
      },
    ]);
    line("Open the GBIS dialog (B) for analysis, generation, optimizer, templates and battle log.", baseFont, MUTED);
  }

  /* -------------------------------- HUD ---------------------------------- */

  private updateHud(): void {
    const session = this.session;
    const state = session.state;
    const analysis = session.analysis();
    const battle = state.battle;
    this.shell.setChip("level", `${state.mission}${session.endless ? "+" : ""}`);
    this.shell.setChip("mode", modeShort(state.mode));
    this.shell.setChip("gold", String(Math.floor(state.gold)));
    this.shell.setChip("elixir", String(Math.floor(state.elixir)));
    this.shell.setChip("army", `${session.armyTotal}/${session.armyCap}`);
    this.shell.setChip("round", String(state.round));
    this.shell.setChip("best", String(session.bestScore));
    this.shell.setChip("gbis", `${analysis.rating} ${analysis.grade[0]}`);
    this.shell.setChip(
      "battle",
      battle ? `${battle.pct}% ${battle.stars}* ${Math.max(0, Math.ceil(battle.time))}s` : "-",
    );
  }
}
