/*
 * Phaser view for Clash Tactic: the 7x6 arena (enemy on the top two rows,
 * player on the bottom four), the bench, shop, trait list, log and the
 * deploy controls. All rules live in logic.ts/session.ts; this file only
 * draws and routes input.
 */
import Phaser from "phaser";
import { h } from "../../app/dom";
import type { DialogAction } from "../../shell/GameShell";
import type { GameShell } from "../../shell/GameShell";
import {
  BENCH_MAX,
  COLS,
  ENEMY_ROWS,
  ROWS,
  SHOP_SIZE,
  TRAITS,
  TRAIT_IDS,
  type TraitId,
  type UnitId,
  countBoardUnits,
  stars,
  traitBonuses,
  unitDef,
} from "./logic";
import { type ClashResult, ClashTacticSession } from "./session";

export interface ClashTacticHooks {
  onHelp: () => void;
  onCheats: () => void;
}

const BACKGROUND = 0x0b1120;
const PANEL = 0x111827;
const PANEL_DIM = 0x0d1422;
const LINE = 0x334155;
const ACCENT = 0xf59e0b;
const ENEMY_TINT = 0x2a1114;
const PLAYER_TINT = 0x0f1f16;

const INK = "#e2e8f0";
const MUTED = "#94a3b8";
const ACCENT_TEXT = "#fbbf24";

const TRAIT_COLORS: Record<TraitId, number> = {
  goblin: 0xef4444,
  thrower: 0xf97316,
  knight: 0x8b5cf6,
  beast: 0x22c55e,
  mage: 0x38bdf8,
};

type ActionId = "reroll" | "sell" | "deploy" | "hint";

interface CellNode {
  index: number;
  bg: Phaser.GameObjects.Rectangle;
  card: Phaser.GameObjects.Rectangle;
  name: Phaser.GameObjects.Text;
  sub: Phaser.GameObjects.Text;
}

interface BenchNode {
  slot: number;
  bg: Phaser.GameObjects.Rectangle;
  card: Phaser.GameObjects.Rectangle;
  name: Phaser.GameObjects.Text;
  sub: Phaser.GameObjects.Text;
}

interface ShopNode {
  index: number;
  bg: Phaser.GameObjects.Rectangle;
  name: Phaser.GameObjects.Text;
  meta: Phaser.GameObjects.Text;
  cost: Phaser.GameObjects.Text;
}

interface ActionNode {
  action: ActionId;
  bg: Phaser.GameObjects.Rectangle;
  label: Phaser.GameObjects.Text;
  enabled: boolean;
}

interface Metrics {
  width: number;
  height: number;
  margin: number;
  gap: number;
  bannerY: number;
  statusY: number;
  boardTop: number;
  boardLeft: number;
  cell: number;
  benchY: number;
  benchH: number;
  shopY: number;
  shopH: number;
  actionY: number;
  actionH: number;
  traitsY: number;
  logY: number;
}

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

function unitColor(defId: UnitId): number {
  const first = unitDef(defId).traits[0];
  return first ? TRAIT_COLORS[first] : PANEL;
}

export class ClashTacticScene extends Phaser.Scene {
  readonly session: ClashTacticSession;

  private readonly shell: GameShell;
  private readonly hooks: ClashTacticHooks;

  private bannerText: Phaser.GameObjects.Text | null = null;
  private statusText: Phaser.GameObjects.Text | null = null;

  private boardLayer: Phaser.GameObjects.Container | null = null;
  private benchLayer: Phaser.GameObjects.Container | null = null;
  private shopLayer: Phaser.GameObjects.Container | null = null;
  private actionLayer: Phaser.GameObjects.Container | null = null;
  private infoLayer: Phaser.GameObjects.Container | null = null;

  private readonly cells: CellNode[] = [];
  private readonly benchNodes: BenchNode[] = [];
  private readonly shopNodes: ShopNode[] = [];
  private readonly actionNodes: ActionNode[] = [];
  private traitTexts: Phaser.GameObjects.Text[] = [];
  private logTexts: Phaser.GameObjects.Text[] = [];

  private metrics: Metrics = {
    width: 0,
    height: 0,
    margin: 8,
    gap: 4,
    bannerY: 12,
    statusY: 30,
    boardTop: 50,
    boardLeft: 0,
    cell: 40,
    benchY: 0,
    benchH: 24,
    shopY: 0,
    shopH: 32,
    actionY: 0,
    actionH: 28,
    traitsY: 0,
    logY: 0,
  };

  private clockMs = 0;
  private noteMessage = "";
  private noteUntil = 0;
  private onlineVersion = -1;
  private onlineResultRound = 0;

  constructor(shell: GameShell, hooks: ClashTacticHooks) {
    super("clash-tactic");
    this.shell = shell;
    this.hooks = hooks;
    this.session = new ClashTacticSession({
      onHud: () => this.updateHud(),
      onResult: (result) => this.showResult(result),
    });
  }

  /* -------------------------------- lifecycle ------------------------------ */

  create(): void {
    this.cameras.main.setBackgroundColor(BACKGROUND);

    this.bannerText = this.add.text(0, 0, "", this.textStyle(15, INK));
    this.statusText = this.add.text(0, 0, "", this.textStyle(11, MUTED));

    this.boardLayer = this.add.container(0, 0);
    this.benchLayer = this.add.container(0, 0);
    this.shopLayer = this.add.container(0, 0);
    this.actionLayer = this.add.container(0, 0);
    this.infoLayer = this.add.container(0, 0);

    for (let index = 0; index < 5; index += 1) {
      const text = this.add.text(0, 0, "", this.textStyle(10, MUTED));
      this.infoLayer.add(text);
      this.traitTexts.push(text);
    }
    for (let index = 0; index < 2; index += 1) {
      const text = this.add.text(0, 0, "", this.textStyle(10, MUTED));
      this.infoLayer.add(text);
      this.logTexts.push(text);
    }

    this.buildBoard();
    this.buildBench();
    this.buildShop();
    this.buildActions();
    this.bindInput();
    this.layout();
    this.refresh();

    this.scale.on("resize", this.handleResize, this);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.scale.off("resize", this.handleResize, this);
      this.input.keyboard?.off("keydown", this.handleKey, this);
    });
  }

  update(_time: number, delta: number): void {
    this.clockMs += delta;
    if (this.noteUntil > 0 && this.clockMs > this.noteUntil) {
      this.noteUntil = 0;
      this.noteMessage = "";
      this.renderLog();
    }
    if (this.shell.isPaused() || this.shell.isDialogOpen()) {
      this.updateStatus();
      return;
    }
    this.pollPad();
    const changed = this.session.tick(delta / 1000);
    this.updateStatus();
    this.syncOnline();
    if (changed) this.refresh();
  }

  /** Redraws when the host publishes a new authoritative version. */
  private syncOnline(): void {
    const online = this.session.online;
    if (!online || online.version === this.onlineVersion) return;
    this.onlineVersion = online.version;
    this.refresh();
  }

  setPaused(paused: boolean): void {
    if (paused) this.scene.pause();
    else this.scene.resume();
  }

  restartLevel(): void {
    this.shell.hideDialog("result");
    this.session.restart();
    this.refresh();
  }

  nextLevel(): void {
    this.shell.hideDialog("result");
    this.session.nextLevel();
    this.refresh();
  }

  prevLevel(): void {
    this.shell.hideDialog("result");
    this.session.prevLevel();
    this.refresh();
  }

  hint(): void {
    this.showNote(this.session.hint());
  }

  /* --------------------------------- layout -------------------------------- */

  private readonly handleResize = (): void => {
    this.layout();
    this.refresh();
  };

  private layout(): void {
    const width = this.scale.width;
    const height = this.scale.height;
    const margin = 8;
    const gap = 4;
    const bannerY = margin + 2;
    const statusY = bannerY + 18;
    const boardTop = statusY + 22;

    const benchH = clamp(height * 0.06, 18, 34);
    const shopH = clamp(height * 0.075, 24, 44);
    const actionH = clamp(height * 0.06, 22, 36);
    const infoH = 32;
    const verticalGaps = gap * 6;

    const boardAvail = height - boardTop - margin - benchH - shopH - actionH - infoH - verticalGaps;
    const cellW = (width - margin * 2 - gap * (COLS - 1)) / COLS;
    const cellH = boardAvail / ROWS;
    const cell = Math.max(12, Math.min(cellW, cellH, 70));
    const boardW = cell * COLS + gap * (COLS - 1);
    const boardLeft = (width - boardW) / 2;

    const boardH = cell * ROWS + gap * (ROWS - 1);
    const benchY = boardTop + boardH + gap + benchH / 2;
    const shopY = benchY + benchH / 2 + gap + shopH / 2;
    const actionY = shopY + shopH / 2 + gap + actionH / 2;
    const traitsY = actionY + actionH / 2 + gap + 4;
    const logY = traitsY + 13;

    this.metrics = {
      width,
      height,
      margin,
      gap,
      bannerY,
      statusY,
      boardTop,
      boardLeft,
      cell,
      benchY,
      benchH,
      shopY,
      shopH,
      actionY,
      actionH,
      traitsY,
      logY,
    };

    this.bannerText?.setPosition(margin, bannerY).setFontSize(clamp(width * 0.03, 11, 18));
    this.statusText?.setPosition(margin, statusY).setFontSize(clamp(width * 0.02, 9, 12));

    this.layoutBoard();
    this.layoutBench();
    this.layoutShop();
    this.layoutActions();
    this.layoutInfo();
  }

  private layoutBoard(): void {
    const { cell, gap, boardLeft, boardTop } = this.metrics;
    for (const node of this.cells) {
      const col = node.index % COLS;
      const row = Math.floor(node.index / COLS);
      const x = boardLeft + cell / 2 + col * (cell + gap);
      const y = boardTop + cell / 2 + row * (cell + gap);
      node.bg.setPosition(x, y).setSize(cell - 2, cell - 2);
      node.card.setPosition(x, y).setSize(cell - 8, cell - 8);
      node.name.setPosition(x, y - cell * 0.14).setFontSize(clamp(cell * 0.16, 6, 11));
      node.sub.setPosition(x, y + cell * 0.18).setFontSize(clamp(cell * 0.13, 5, 9));
    }
  }

  private layoutBench(): void {
    const { width, margin, gap, cell, benchY, benchH } = this.metrics;
    const slotW = Math.min(cell, (width - margin * 2 - gap * (BENCH_MAX - 1)) / BENCH_MAX);
    const total = slotW * BENCH_MAX + gap * (BENCH_MAX - 1);
    const left = (width - total) / 2;
    for (const node of this.benchNodes) {
      const x = left + slotW / 2 + node.slot * (slotW + gap);
      node.bg.setPosition(x, benchY).setSize(slotW - 2, benchH - 2);
      node.card.setPosition(x, benchY).setSize(slotW - 8, benchH - 10);
      node.name.setPosition(x, benchY - 3).setFontSize(clamp(benchH * 0.28, 6, 10));
      node.sub.setPosition(x, benchY + 7).setFontSize(clamp(benchH * 0.22, 5, 8));
    }
  }

  private layoutShop(): void {
    const { width, margin, gap, shopY, shopH } = this.metrics;
    const cardW = (width - margin * 2 - gap * (SHOP_SIZE - 1)) / SHOP_SIZE;
    for (const node of this.shopNodes) {
      const x = margin + cardW / 2 + node.index * (cardW + gap);
      node.bg.setPosition(x, shopY).setSize(cardW - 2, shopH - 2);
      node.name.setPosition(x - cardW / 2 + 6, shopY - shopH * 0.16).setFontSize(clamp(shopH * 0.26, 7, 11));
      node.meta.setPosition(x - cardW / 2 + 6, shopY + shopH * 0.2).setFontSize(clamp(shopH * 0.2, 5, 8));
      node.cost.setPosition(x + cardW / 2 - 10, shopY).setFontSize(clamp(shopH * 0.26, 7, 11));
    }
  }

  private layoutActions(): void {
    const { width, margin, gap, actionY, actionH } = this.metrics;
    const actionW = (width - margin * 2 - gap * 3) / 4;
    this.actionNodes.forEach((node, index) => {
      const x = margin + actionW / 2 + index * (actionW + gap);
      node.bg.setPosition(x, actionY).setSize(actionW - 2, actionH - 2);
      node.label.setPosition(x, actionY).setFontSize(clamp(actionH * 0.34, 7, 12));
    });
  }

  private layoutInfo(): void {
    const { margin, traitsY, logY } = this.metrics;
    let x = margin;
    for (const text of this.traitTexts) {
      text.setPosition(x, traitsY);
      x += text.width + 10;
    }
    this.logTexts[0]?.setPosition(margin, logY);
    this.logTexts[1]?.setPosition(margin, logY + 12);
  }

  /* -------------------------------- building ------------------------------- */

  private textStyle(size: number, color: string): Phaser.Types.GameObjects.Text.TextStyle {
    return {
      fontFamily: "ui-monospace, SFMono-Regular, Menlo, monospace",
      fontSize: `${size}px`,
      color,
      fontStyle: "bold",
    };
  }

  private buildBoard(): void {
    if (!this.boardLayer) return;
    for (let index = 0; index < COLS * ROWS; index += 1) {
      const bg = this.add
        .rectangle(0, 0, 10, 10, PANEL_DIM)
        .setStrokeStyle(1, LINE)
        .setInteractive({ useHandCursor: true });
      bg.on("pointerdown", () => this.tapCell(index));
      const card = this.add.rectangle(0, 0, 10, 10, PANEL).setVisible(false);
      const name = this.add.text(0, 0, "", this.textStyle(9, "#ffffff")).setOrigin(0.5).setVisible(false);
      const sub = this.add.text(0, 0, "", this.textStyle(7, "#e2e8f0")).setOrigin(0.5).setVisible(false);
      this.boardLayer.add([bg, card, name, sub]);
      this.cells.push({ index, bg, card, name, sub });
    }
  }

  private buildBench(): void {
    if (!this.benchLayer) return;
    for (let slot = 0; slot < BENCH_MAX; slot += 1) {
      const bg = this.add
        .rectangle(0, 0, 10, 10, PANEL_DIM)
        .setStrokeStyle(1, LINE)
        .setInteractive({ useHandCursor: true });
      bg.on("pointerdown", () => this.tapBench(slot));
      const card = this.add.rectangle(0, 0, 10, 10, PANEL).setVisible(false);
      const name = this.add.text(0, 0, "", this.textStyle(8, "#ffffff")).setOrigin(0.5).setVisible(false);
      const sub = this.add.text(0, 0, "", this.textStyle(6, "#e2e8f0")).setOrigin(0.5).setVisible(false);
      this.benchLayer.add([bg, card, name, sub]);
      this.benchNodes.push({ slot, bg, card, name, sub });
    }
  }

  private buildShop(): void {
    if (!this.shopLayer) return;
    for (let index = 0; index < SHOP_SIZE; index += 1) {
      const bg = this.add
        .rectangle(0, 0, 10, 10, PANEL)
        .setStrokeStyle(1, LINE)
        .setInteractive({ useHandCursor: true });
      bg.on("pointerdown", () => this.tapShop(index));
      const name = this.add.text(0, 0, "", this.textStyle(10, INK));
      const meta = this.add.text(0, 0, "", this.textStyle(7, MUTED));
      const cost = this.add.text(0, 0, "", this.textStyle(10, ACCENT_TEXT)).setOrigin(1, 0.5);
      this.shopLayer.add([bg, name, meta, cost]);
      this.shopNodes.push({ index, bg, name, meta, cost });
    }
  }

  private buildActions(): void {
    if (!this.actionLayer) return;
    const labels: Record<ActionId, string> = {
      reroll: "Reroll 1",
      sell: "Sell",
      deploy: "End Deploy",
      hint: "Hint",
    };
    for (const action of ["reroll", "sell", "deploy", "hint"] as const) {
      const bg = this.add
        .rectangle(0, 0, 10, 10, PANEL)
        .setStrokeStyle(1, LINE)
        .setInteractive({ useHandCursor: true });
      bg.on("pointerdown", () => this.runAction(action));
      const label = this.add.text(0, 0, labels[action], this.textStyle(10, INK)).setOrigin(0.5);
      this.actionLayer.add([bg, label]);
      this.actionNodes.push({ action, bg, label, enabled: true });
    }
  }

  /* --------------------------------- input --------------------------------- */

  private bindInput(): void {
    this.input.keyboard?.on("keydown", this.handleKey, this);
  }

  private handleKey(event: KeyboardEvent): void {
    if (this.shell.isDialogOpen() || this.shell.isPaused()) return;
    let handled = true;
    if (event.code === "KeyR" && !event.ctrlKey && !event.metaKey) this.restartLevel();
    else if (event.code === "KeyN" && (event.ctrlKey || event.metaKey)) this.nextLevel();
    else if (event.code === "KeyH") this.hooks.onHelp();
    else if (event.code === "KeyC") this.hooks.onCheats();
    else if (event.code === "KeyI") this.hint();
    else if (event.code === "Space") this.session.endDeploy();
    else if (event.code === "KeyQ") this.reroll();
    else if (event.code === "KeyX") this.sell();
    else handled = false;
    if (handled) event.preventDefault();
  }

  private pollPad(): void {
    if (this.shell.consumePress(0, "reroll")) this.reroll();
    if (this.shell.consumePress(0, "sell")) this.sell();
    if (this.shell.consumePress(0, "deploy")) this.session.endDeploy();
    if (this.shell.consumePress(0, "hint")) this.hint();
  }

  private runAction(action: ActionId): void {
    if (action === "reroll") this.reroll();
    else if (action === "sell") this.sell();
    else if (action === "deploy") this.session.endDeploy();
    else this.hint();
  }

  private tapCell(index: number): void {
    const x = index % COLS;
    const y = Math.floor(index / COLS);
    const outcome = this.session.tapCell(x, y);
    if (outcome.message) this.showNote(outcome.message);
    this.refresh();
  }

  private tapBench(slot: number): void {
    const outcome = this.session.tapBench(slot);
    if (outcome.message) this.showNote(outcome.message);
    this.refresh();
  }

  private tapShop(index: number): void {
    const outcome = this.session.buyCard(index);
    if (outcome.message) this.showNote(outcome.message);
    this.refresh();
  }

  private reroll(): void {
    const outcome = this.session.rerollShop();
    if (outcome.message) this.showNote(outcome.message);
    this.refresh();
  }

  private sell(): void {
    const outcome = this.session.sellSelected();
    if (outcome.message) this.showNote(outcome.message);
    this.refresh();
  }

  /* ------------------------------- rendering ------------------------------- */

  private refresh(): void {
    this.renderBoard();
    this.renderBench();
    this.renderShop();
    this.renderTraits();
    this.renderActions();
    this.renderLog();
    this.updateBanner();
    this.updateStatus();
    this.updateHud();
    this.maybeShowOnlineResult();
  }

  private selectedUid(): string | null {
    return this.session.selected?.uid ?? null;
  }

  private renderBoard(): void {
    const session = this.session;
    const selected = this.selectedUid();
    for (const node of this.cells) {
      const x = node.index % COLS;
      const y = Math.floor(node.index / COLS);
      const enemyRow = y < ENEMY_ROWS;
      const entry = enemyRow
        ? session.enemy.board.find((cell) => cell.x === x && cell.y === y)
        : session.player.board.find((cell) => cell.x === x && cell.y === y);
      const isSelected = Boolean(entry && selected && entry.unit.uid === selected);
      node.bg
        .setFillStyle(enemyRow ? ENEMY_TINT : PLAYER_TINT)
        .setStrokeStyle(isSelected ? 2 : 1, isSelected ? ACCENT : LINE);
      if (!entry) {
        node.card.setVisible(false);
        node.name.setVisible(false);
        node.sub.setVisible(false);
        continue;
      }
      const def = unitDef(entry.unit.defId);
      node.card.setVisible(true).setFillStyle(enemyRow ? 0x7f1d1d : unitColor(entry.unit.defId));
      node.name.setVisible(true).setText(def.name);
      node.sub.setVisible(true).setText(`${stars(entry.unit.level)} ${def.cost}g`);
    }
  }

  private renderBench(): void {
    const session = this.session;
    const selected = this.selectedUid();
    for (const node of this.benchNodes) {
      const entry = session.player.bench.find((cell) => cell.slot === node.slot);
      const isSelected = Boolean(entry && selected && entry.unit.uid === selected);
      node.bg.setFillStyle(PLAYER_TINT).setStrokeStyle(isSelected ? 2 : 1, isSelected ? ACCENT : LINE);
      if (!entry) {
        node.card.setVisible(false);
        node.name.setVisible(false);
        node.sub.setVisible(false);
        continue;
      }
      const def = unitDef(entry.unit.defId);
      node.card.setVisible(true).setFillStyle(unitColor(entry.unit.defId));
      node.name.setVisible(true).setText(def.name);
      node.sub.setVisible(true).setText(stars(entry.unit.level));
    }
  }

  private renderShop(): void {
    const session = this.session;
    for (const node of this.shopNodes) {
      const defId = session.player.shop[node.index] ?? null;
      const def = defId ? unitDef(defId) : null;
      const deploy = session.phase === "deploy";
      const affordable = Boolean(def && session.elixir >= def.cost);
      node.bg
        .setFillStyle(deploy && def ? PANEL : PANEL_DIM)
        .setStrokeStyle(1, deploy && def ? (affordable ? LINE : 0x7f1d1d) : 0x1e293b);
      node.name.setText(def ? def.name : "Sold").setAlpha(affordable ? 1 : 0.55);
      node.meta.setText(
        def ? `${def.traits.map((trait) => TRAITS[trait].label).join(" ")} · ${def.hp}hp ${def.dmg}dmg` : "",
      );
      node.cost.setText(def ? String(def.cost) : "-");
    }
  }

  private renderTraits(): void {
    const bonuses = traitBonuses(this.session.player);
    let shown = 0;
    for (const traitId of TRAIT_IDS) {
      const info = bonuses[traitId];
      const text = this.traitTexts[shown];
      if (!text) continue;
      if (info.n <= 0) {
        text.setVisible(false);
        continue;
      }
      const next = info.thresholds.find((threshold) => info.n < threshold.n);
      text
        .setVisible(true)
        .setText(`${info.label} ${info.n}/${next ? next.n : "max"}`)
        .setColor(info.tier > 0 ? ACCENT_TEXT : MUTED);
      shown += 1;
    }
    for (let index = shown; index < this.traitTexts.length; index += 1) {
      this.traitTexts[index]?.setVisible(false);
    }
    this.layoutInfo();
  }

  private renderActions(): void {
    const session = this.session;
    const deploy = session.phase === "deploy";
    const canAct = deploy && !session.onlineReady;
    for (const node of this.actionNodes) {
      let enabled = false;
      if (node.action === "reroll") enabled = canAct && session.elixir >= 1;
      else if (node.action === "sell") enabled = canAct && Boolean(session.selectedUnit());
      else if (node.action === "deploy") enabled = canAct;
      else enabled = true;
      node.enabled = enabled;
      node.bg.setFillStyle(enabled ? PANEL : PANEL_DIM).setStrokeStyle(1, enabled ? LINE : 0x1e293b);
      node.label.setAlpha(enabled ? 1 : 0.4);
      if (node.action === "deploy") node.label.setText(session.onlineMode ? "Ready" : "End Deploy");
    }
  }

  private renderLog(): void {
    const note = this.noteUntil > this.clockMs ? this.noteMessage : "";
    this.logTexts[0]?.setText(this.session.log[0] ?? "").setColor(MUTED);
    this.logTexts[1]?.setText(note || this.session.log[1] || "").setColor(note ? ACCENT_TEXT : MUTED);
  }

  private updateBanner(): void {
    if (!this.bannerText) return;
    if (this.session.onlineMode) {
      this.bannerText
        .setText(`Room ${this.session.online?.code ?? ""} · Round ${this.session.round}`)
        .setColor(INK);
      return;
    }
    const level = this.session.level;
    this.bannerText
      .setText(`${this.session.label}: ${level.name}${level.endless ? " · ENDLESS" : ""}`)
      .setColor(level.endless ? ACCENT_TEXT : INK);
  }

  private updateStatus(): void {
    if (!this.statusText) return;
    const session = this.session;
    const timer = Math.ceil(session.timer);
    const phase =
      session.phase === "deploy"
        ? `Deploy ${timer}s`
        : session.phase === "battle"
          ? `Battle ${timer}s`
          : session.phaseLabel;
    const online = session.onlineMode;
    const rival = online ? "Rival" : "Enemy";
    const standings = online ? ` · ${session.onlineStandings}` : "";
    this.statusText.setText(
      `${phase} · Round ${session.round}/${session.maxRounds} · You ${session.playerHp}/${session.playerHpMax} · ${rival} ${session.enemyHp}/${session.enemyHpMax} · Cap ${countBoardUnits(session.player)}/${session.cap}${standings}`,
    );
  }

  private updateHud(): void {
    const session = this.session;
    if (session.onlineMode) {
      this.shell.setChip("turn", `Room ${session.online?.code ?? ""}`);
      this.shell.setChip("gold", String(session.elixir));
      this.shell.setChip("score", String(session.playerHp));
      this.shell.setChip("best", `R${session.round}`);
      this.shell.setChip("cap", `${countBoardUnits(session.player)}/${session.cap}`);
      this.shell.setChip("phase", session.onlineReady ? "Ready" : session.phaseLabel);
      this.shell.setActiveSeat(session.onlineSeat as 0 | 1 | 2 | 3);
      return;
    }
    this.shell.setChip("turn", `${session.label} R${session.round}`);
    this.shell.setChip("gold", String(session.elixir));
    this.shell.setChip("score", String(session.playerHp));
    this.shell.setChip("best", String(session.unlocked));
    this.shell.setChip("cap", `${countBoardUnits(session.player)}/${session.cap}`);
    this.shell.setChip("phase", session.phaseLabel);
  }

  private showNote(message: string): void {
    this.noteMessage = message;
    this.noteUntil = this.clockMs + 1800;
    this.renderLog();
  }

  /* --------------------------------- result -------------------------------- */

  private maybeShowOnlineResult(): void {
    const session = this.session;
    const online = session.online;
    if (!online || !online.state.over) return;
    if (this.onlineResultRound === online.state.round) return;
    this.onlineResultRound = online.state.round;
    const winner = online.state.winner;
    const title = winner === null ? "Draw" : winner === online.seat ? "You win!" : "You lose";
    this.shell.showDialog("result", {
      title,
      body: `Room ${online.code}. ${session.onlineStandings}.`,
      actions: [
        {
          label: "Rematch",
          variant: "primary",
          onClick: () => this.restartLevel(),
        },
        { label: "Close" },
      ],
    });
  }

  private showResult(result: ClashResult): void {
    const body = h(
      "div",
      {},
      h("p", {
        text: `${result.win ? "Stage cleared" : "Stage failed"} on ${this.session.levelLabel(result.level)}: ${result.name}`,
      }),
      h("p", {
        text: `Rounds ${result.rounds}/${result.maxRounds} · Your HP ${result.playerHp}/${result.playerHpMax} · Enemy HP ${result.enemyHp}/${result.enemyHpMax}`,
      }),
      h("p", {
        text: `Score ${result.score} · Best stage ${result.best} · Cleared ${this.session.cleared}`,
      }),
    );
    const actions: DialogAction[] = [];
    if (result.win) {
      actions.push({ label: "Next Stage", variant: "primary", onClick: () => this.nextLevel() });
    } else {
      actions.push({ label: "Retry", variant: "primary", onClick: () => this.restartLevel() });
    }
    actions.push({ label: "Replay", onClick: () => this.restartLevel() });
    actions.push({ label: "Previous", onClick: () => this.prevLevel() });
    this.shell.showDialog("result", {
      title: result.win ? "Stage Cleared" : "Stage Failed",
      body,
      actions,
    });
  }
}
