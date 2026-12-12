/*
 * Phaser view for Clash Quest: the 5x4 merge board, the army/enemy arena,
 * the campaign map and the deploy/battle controls. All rules live in
 * logic.ts/session.ts; this file only draws and routes input.
 */
import Phaser from "phaser";
import { h } from "../../app/dom";
import type { DialogAction } from "../../shell/GameShell";
import type { GameShell } from "../../shell/GameShell";
import {
  COLS,
  GRID_SIZE,
  ROWS,
  TROOPS,
  type BattleUnit,
  type TroopCard,
  cardsToUnits,
  comboMultiplier,
  wavesToUnits,
} from "./logic";
import { CAMPAIGN_LEVELS, MAX_PREDEFINED, WORLDS } from "./levels";
import { type CheatAction, ClashQuestSession, type ClashResult } from "./session";

export interface ClashQuestHooks {
  onHelp: () => void;
  onCheats: () => void;
}

const BACKGROUND = 0x0b1120;
const PANEL = 0x111827;
const PANEL_DIM = 0x0d1422;
const LINE = 0x334155;
const ACCENT = 0xf59e0b;
const GOOD = 0x22c55e;
const BAD = 0xef4444;
const ENEMY = 0x475569;
const ENEMY_BOSS = 0xb91c1c;
const ENEMY_ELITE = 0x7f1d1d;

const INK = "#e2e8f0";
const MUTED = "#94a3b8";
const ACCENT_TEXT = "#fbbf24";

const MAX_CHIPS = 72;

type ActionId = "recruit" | "battle" | "map" | "hint";

interface CellNode {
  index: number;
  bg: Phaser.GameObjects.Rectangle;
  card: Phaser.GameObjects.Rectangle;
  name: Phaser.GameObjects.Text;
  tier: Phaser.GameObjects.Text;
}

interface ChipNode {
  box: Phaser.GameObjects.Rectangle;
  label: Phaser.GameObjects.Text;
  hpBg: Phaser.GameObjects.Rectangle;
  hp: Phaser.GameObjects.Rectangle;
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
  bannerY: number;
  statusY: number;
  arenaTop: number;
  arenaH: number;
  arenaLeft: number;
  arenaRight: number;
  arenaSideW: number;
  chip: number;
  chipCols: number;
  boardFirstX: number;
  boardFirstY: number;
  cell: number;
  gap: number;
  noteY: number;
  actionY: number;
  actionH: number;
  actionW: number;
  mapTop: number;
  mapCell: number;
  mapRowGap: number;
  mapLeft: number;
}

function hexColor(value: string): number {
  const parsed = Number.parseInt(value.replace("#", ""), 16);
  return Number.isFinite(parsed) ? parsed : 0xffffff;
}

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

function isCard(card: TroopCard | null): card is TroopCard {
  return card !== null;
}

export class ClashQuestScene extends Phaser.Scene {
  readonly session: ClashQuestSession;

  private readonly shell: GameShell;
  private readonly hooks: ClashQuestHooks;

  private bannerText: Phaser.GameObjects.Text | null = null;
  private statusText: Phaser.GameObjects.Text | null = null;
  private noteText: Phaser.GameObjects.Text | null = null;
  private playerTitle: Phaser.GameObjects.Text | null = null;
  private enemyTitle: Phaser.GameObjects.Text | null = null;
  private overflowPlayer: Phaser.GameObjects.Text | null = null;
  private overflowEnemy: Phaser.GameObjects.Text | null = null;

  private boardLayer: Phaser.GameObjects.Container | null = null;
  private arenaLayer: Phaser.GameObjects.Container | null = null;
  private mapLayer: Phaser.GameObjects.Container | null = null;
  private actionLayer: Phaser.GameObjects.Container | null = null;

  private readonly cells: CellNode[] = [];
  private readonly playerChips: ChipNode[] = [];
  private readonly enemyChips: ChipNode[] = [];
  private readonly actionNodes: ActionNode[] = [];

  private metrics: Metrics = {
    width: 0,
    height: 0,
    margin: 8,
    bannerY: 8,
    statusY: 30,
    arenaTop: 50,
    arenaH: 120,
    arenaLeft: 8,
    arenaRight: 8,
    arenaSideW: 100,
    chip: 30,
    chipCols: 5,
    boardFirstX: 0,
    boardFirstY: 0,
    cell: 60,
    gap: 6,
    noteY: 0,
    actionY: 0,
    actionH: 32,
    actionW: 80,
    mapTop: 60,
    mapCell: 28,
    mapRowGap: 4,
    mapLeft: 40,
  };

  private cursor = 0;
  private keyboardActive = false;
  private noteUntil = 0;
  private clockMs = 0;
  private onlineVersion = -1;

  constructor(shell: GameShell, hooks: ClashQuestHooks) {
    super("clash-quest");
    this.shell = shell;
    this.hooks = hooks;
    this.session = new ClashQuestSession({
      onHud: () => this.updateHud(),
      onResult: (result) => this.showResult(result),
      onFloat: (message) => this.showNote(message),
    });
  }

  /* -------------------------------- lifecycle ------------------------------ */

  create(): void {
    this.cameras.main.setBackgroundColor(BACKGROUND);

    this.bannerText = this.add.text(0, 0, "", this.textStyle(16, INK));
    this.statusText = this.add.text(0, 0, "", this.textStyle(11, MUTED));
    this.noteText = this.add.text(0, 0, "", this.textStyle(11, MUTED)).setOrigin(0.5, 1);
    this.playerTitle = this.add.text(0, 0, "YOUR ARMY", this.textStyle(9, MUTED));
    this.enemyTitle = this.add.text(0, 0, "ENEMIES", this.textStyle(9, MUTED));
    this.overflowPlayer = this.add.text(0, 0, "", this.textStyle(9, MUTED));
    this.overflowEnemy = this.add.text(0, 0, "", this.textStyle(9, MUTED));

    this.boardLayer = this.add.container(0, 0);
    this.arenaLayer = this.add.container(0, 0);
    this.mapLayer = this.add.container(0, 0);
    this.actionLayer = this.add.container(0, 0);

    this.buildBoard();
    this.buildActions();
    this.bindInput();
    this.layout();
    this.refresh();
    this.updateHud();

    this.scale.on("resize", this.handleResize, this);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.scale.off("resize", this.handleResize, this);
      this.input.keyboard?.off("keydown", this.handleKey, this);
    });

    if (!this.session.tutorialSeen && !this.session.onlineMode) {
      this.session.markTutorialSeen();
      this.time.delayedCall(250, () => this.hooks.onHelp());
    }
  }

  update(_time: number, delta: number): void {
    this.clockMs += delta;
    if (this.shell.isPaused() || this.shell.isDialogOpen()) return;
    this.pollPad();
    if (this.session.onlineMode) {
      this.session.tickOnline(delta);
      const version = this.session.onlineVersion;
      if (version !== this.onlineVersion) {
        this.onlineVersion = version;
        this.refreshPlay();
      }
    } else if (this.session.screen === "play" && this.session.phase === "battle") {
      if (this.session.tick(delta / 1000)) {
        this.renderArena();
        this.updateBanner();
      }
    }
    if (this.noteUntil > 0 && this.clockMs > this.noteUntil) {
      this.noteUntil = 0;
      this.updateNote();
    }
  }

  setPaused(paused: boolean): void {
    if (paused) this.scene.pause();
    else this.scene.resume();
  }

  restartLevel(): void {
    if (this.session.onlineMode) {
      this.session.restart();
      return;
    }
    this.shell.hideDialog("result");
    this.session.restart();
    this.refresh();
  }

  nextLevel(): void {
    this.shell.hideDialog("result");
    this.session.nextLevel();
    this.refresh();
  }

  openMap(): void {
    if (this.session.onlineMode) {
      this.showNote("Finish the room match first.");
      return;
    }
    this.shell.hideDialog("result");
    this.session.openMap();
    this.refresh();
  }

  hint(): void {
    if (this.session.screen !== "play") return;
    const hint = this.session.hint();
    if (hint.kind === "merge") {
      this.flashCell(hint.from);
      this.flashCell(hint.to);
      this.showNote("Merge the two highlighted troops!");
    } else if (hint.kind === "recruit") {
      this.showNote("Recruit more troops to fill the grid.");
    } else {
      this.showNote("Your army is ready - press Battle.");
    }
  }

  applyCheat(action: CheatAction): void {
    if (this.session.onlineMode) {
      this.showNote("Cheats are disabled online.");
      return;
    }
    const message = this.session.cheat(action);
    this.showNote(message);
    this.refresh();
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
    const bannerY = margin + 8;
    const statusY = bannerY + 20;
    const actionH = clamp(height * 0.045, 26, 38);
    const actionY = height - margin - actionH / 2;
    const noteY = actionY - actionH / 2 - 7;
    const arenaTop = statusY + 26;
    const arenaH = clamp(height * 0.26, 88, 190);
    const boardTop = arenaTop + arenaH + 6;
    const boardBottom = noteY - 14;
    const gap = 6;
    const cellW = (width - margin * 2 - gap * (COLS - 1)) / COLS;
    const cellH = (boardBottom - boardTop - gap * (ROWS - 1)) / ROWS;
    const cell = Math.max(18, Math.min(88, cellW, cellH));
    const boardW = cell * COLS + gap * (COLS - 1);
    const boardFirstX = (width - boardW) / 2 + cell / 2;
    const boardFirstY = boardTop + cell / 2;
    const arenaSideW = (width - margin * 2 - 8) / 2;
    const chip = clamp(Math.min((arenaSideW - 8) / 6, (arenaH - 20) / 3), 20, 36);
    const chipCols = Math.max(1, Math.floor((arenaSideW - 4) / (chip + 4)));
    const mapTop = statusY + 34;
    const mapLeft = margin + 30;
    const mapCell = Math.min(
      (width - margin - mapLeft - gap * 9) / 10,
      Math.max(16, (height - mapTop - 96) / 10 - 4),
    );

    this.metrics = {
      width,
      height,
      margin,
      bannerY,
      statusY,
      arenaTop,
      arenaH,
      arenaLeft: margin,
      arenaRight: width - margin - arenaSideW,
      arenaSideW,
      chip,
      chipCols,
      boardFirstX,
      boardFirstY,
      cell,
      gap,
      noteY,
      actionY,
      actionH,
      actionW: (width - margin * 2 - gap * 3) / 4,
      mapTop,
      mapCell,
      mapRowGap: 4,
      mapLeft,
    };

    this.bannerText?.setPosition(margin, bannerY).setFontSize(clamp(width * 0.034, 12, 19));
    this.statusText?.setPosition(margin, statusY).setFontSize(clamp(width * 0.022, 9, 12));
    this.noteText?.setPosition(width / 2, noteY).setFontSize(clamp(width * 0.022, 9, 12));
    this.playerTitle?.setPosition(margin, arenaTop);
    this.enemyTitle?.setPosition(this.metrics.arenaRight, arenaTop);
    this.overflowPlayer?.setPosition(margin, arenaTop + arenaH - 10);
    this.overflowEnemy?.setPosition(this.metrics.arenaRight, arenaTop + arenaH - 10);

    this.layoutBoard();
    this.layoutActions();
    this.layoutArena();
  }

  private layoutBoard(): void {
    const { cell, gap, boardFirstX, boardFirstY } = this.metrics;
    for (const node of this.cells) {
      const row = Math.floor(node.index / COLS);
      const col = node.index % COLS;
      const x = boardFirstX + col * (cell + gap);
      const y = boardFirstY + row * (cell + gap);
      node.bg.setPosition(x, y).setSize(cell - 4, cell - 4);
      node.card.setPosition(x, y).setSize(cell - 10, cell - 10);
      node.name.setPosition(x, y - cell * 0.08).setFontSize(clamp(cell * 0.22, 8, 16));
      node.tier.setPosition(x, y + cell * 0.2).setFontSize(clamp(cell * 0.15, 7, 11));
    }
  }

  private layoutActions(): void {
    const { margin, actionY, actionH, actionW } = this.metrics;
    this.actionNodes.forEach((node, index) => {
      const x = margin + actionW / 2 + index * (actionW + 6);
      node.bg.setPosition(x, actionY).setSize(actionW, actionH);
      node.label.setPosition(x, actionY).setFontSize(clamp(actionH * 0.38, 9, 13));
    });
  }

  private layoutArena(): void {
    const chips = [...this.playerChips, ...this.enemyChips];
    for (const chip of chips) {
      chip.box.setSize(this.metrics.chip, this.metrics.chip);
      chip.label.setFontSize(clamp(this.metrics.chip * 0.28, 6, 10));
    }
  }

  /* ------------------------------- building -------------------------------- */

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
    for (let index = 0; index < GRID_SIZE; index += 1) {
      const bg = this.add
        .rectangle(0, 0, 10, 10, PANEL_DIM)
        .setStrokeStyle(1, LINE)
        .setInteractive({ useHandCursor: true });
      bg.on("pointerdown", () => this.tapCell(index));
      const card = this.add.rectangle(0, 0, 10, 10, PANEL).setVisible(false);
      const name = this.add.text(0, 0, "", this.textStyle(10, "#ffffff")).setOrigin(0.5).setVisible(false);
      const tier = this.add.text(0, 0, "", this.textStyle(8, "#f8fafc")).setOrigin(0.5).setVisible(false);
      this.boardLayer.add([bg, card, name, tier]);
      this.cells.push({ index, bg, card, name, tier });
    }
  }

  private buildActions(): void {
    if (!this.actionLayer) return;
    const labels: Record<ActionId, string> = {
      recruit: "Recruit",
      battle: "Battle",
      map: "Map",
      hint: "Hint",
    };
    for (const action of ["recruit", "battle", "map", "hint"] as const) {
      const bg = this.add
        .rectangle(0, 0, 10, 10, PANEL)
        .setStrokeStyle(1, LINE)
        .setInteractive({ useHandCursor: true });
      bg.on("pointerdown", () => this.onAction(action));
      const label = this.add.text(0, 0, labels[action], this.textStyle(12, INK)).setOrigin(0.5);
      this.actionLayer.add([bg, label]);
      this.actionNodes.push({ action, bg, label, enabled: true });
    }
  }

  private createChipNode(): ChipNode {
    const box = this.add.rectangle(0, 0, 10, 10, PANEL).setStrokeStyle(1, LINE);
    const label = this.add.text(0, 0, "", this.textStyle(8, "#ffffff")).setOrigin(0.5);
    const hpBg = this.add.rectangle(0, 0, 10, 3, 0x020617).setOrigin(0, 0.5);
    const hp = this.add.rectangle(0, 0, 10, 3, GOOD).setOrigin(0, 0.5);
    this.arenaLayer?.add([box, label, hpBg, hp]);
    return { box, label, hpBg, hp };
  }

  /* -------------------------------- input ---------------------------------- */

  private bindInput(): void {
    this.input.keyboard?.on("keydown", this.handleKey, this);
  }

  private handleKey(event: KeyboardEvent): void {
    if (this.shell.isDialogOpen() || this.shell.isPaused()) return;
    const code = event.code;
    let handled = true;
    if (code === "ArrowLeft" || code === "ArrowRight" || code === "ArrowUp" || code === "ArrowDown") {
      const delta = code === "ArrowLeft" ? -1 : code === "ArrowRight" ? 1 : code === "ArrowUp" ? -COLS : COLS;
      this.cursor = clamp(this.cursor + delta, 0, GRID_SIZE - 1);
      this.keyboardActive = true;
      this.renderBoard();
    } else if (code === "Enter" || code === "Space") {
      if (this.session.screen === "play") this.tapCell(this.cursor);
    } else if (code === "KeyE") {
      this.recruit();
    } else if (code === "KeyB") {
      this.battleNow();
    } else if (code === "KeyM") {
      this.openMap();
    } else if (code === "KeyI") {
      this.hint();
    } else if (code === "KeyR") {
      this.restartLevel();
    } else if (code === "KeyH") {
      this.hooks.onHelp();
    } else if (code === "KeyC") {
      this.hooks.onCheats();
    } else {
      handled = false;
    }
    if (handled) event.preventDefault();
  }

  private pollPad(): void {
    if (this.shell.consumePress(0, "recruit")) this.recruit();
    if (this.shell.consumePress(0, "battle")) this.battleNow();
    if (this.shell.consumePress(0, "map")) this.openMap();
    if (this.shell.consumePress(0, "hint")) this.hint();
  }

  private onAction(action: ActionId): void {
    if (action === "recruit") this.recruit();
    else if (action === "battle") this.battleNow();
    else if (action === "map") this.openMap();
    else this.hint();
  }

  private tapCell(index: number): void {
    const outcome = this.session.tapCell(index);
    if (outcome.action === "merge") {
      this.showNote(`Merged into tier ${outcome.tier ?? 1}! Combo x${comboMultiplier(this.session.combo).toFixed(1)}`);
    } else if (outcome.action === "move") {
      this.showNote("Troop moved.");
    }
    this.refreshPlay();
  }

  private recruit(): void {
    if (this.session.screen !== "play") return;
    if (this.session.phase !== "deploy") {
      this.showNote("Recruit in deploy phase");
      return;
    }
    if (this.session.onlineMode) {
      this.session.recruit();
      this.showNote("Recruit sent");
      this.refreshPlay();
      return;
    }
    const added = this.session.recruit();
    this.showNote(added > 0 ? `+${added} troops` : "Grid is full");
    this.refreshPlay();
  }

  private battleNow(): void {
    if (this.session.screen !== "play") return;
    if (this.session.phase !== "deploy") return;
    if (!this.session.beginBattle()) {
      this.showNote("Add troops first");
      return;
    }
    this.showNote("Battle!");
    this.refreshPlay();
  }

  /* ------------------------------- rendering ------------------------------- */

  private refresh(): void {
    const onMap = this.session.screen === "map";
    this.mapLayer?.setVisible(onMap);
    this.boardLayer?.setVisible(!onMap);
    this.arenaLayer?.setVisible(!onMap);
    this.actionLayer?.setVisible(!onMap);
    this.playerTitle?.setVisible(!onMap);
    this.enemyTitle?.setVisible(!onMap);
    this.overflowPlayer?.setVisible(!onMap);
    this.overflowEnemy?.setVisible(!onMap);
    if (onMap) this.renderMap();
    else this.refreshPlay();
    this.updateBanner();
    this.updateNote();
    this.updateHud();
  }

  private refreshPlay(): void {
    this.renderBoard();
    this.renderArena();
    this.updateActions();
    this.updateBanner();
    this.updateNote();
    this.updateHud();
  }

  private renderBoard(): void {
    for (const node of this.cells) {
      const card = this.session.grid[node.index] ?? null;
      const selected = this.session.selected === node.index;
      const cursor = this.keyboardActive && this.cursor === node.index;
      node.bg.setStrokeStyle(selected || cursor ? 2 : 1, selected ? ACCENT : cursor ? 0x38bdf8 : LINE);
      if (!card) {
        node.bg.setFillStyle(PANEL_DIM);
        node.card.setVisible(false);
        node.name.setVisible(false);
        node.tier.setVisible(false);
        continue;
      }
      const spec = TROOPS[card.type];
      node.bg.setFillStyle(0x1e293b);
      node.card.setVisible(true).setFillStyle(hexColor(spec.color));
      node.name.setVisible(true).setText(spec.name.slice(0, 3).toUpperCase());
      node.tier.setVisible(true).setText(`T${card.tier}`);
    }
  }

  private renderArena(): void {
    const battle = this.session.battle;
    const playerUnits = battle
      ? battle.player
      : cardsToUnits(this.session.grid.filter(isCard));
    const enemyUnits = battle ? battle.enemy : wavesToUnits(this.session.level.waves);
    this.renderChips(this.playerChips, playerUnits, "player");
    this.renderChips(this.enemyChips, enemyUnits, "enemy");
  }

  private renderChips(pool: ChipNode[], units: readonly BattleUnit[], side: "player" | "enemy"): void {
    const { chip, chipCols, arenaTop, arenaLeft, arenaRight, arenaH } = this.metrics;
    const rows = Math.max(1, Math.floor((arenaH - 20) / (chip + 8)));
    const capacity = Math.min(MAX_CHIPS, chipCols * rows);
    const visible = Math.min(units.length, capacity);
    while (pool.length < visible) pool.push(this.createChipNode());

    const left = side === "player" ? arenaLeft : arenaRight;
    const gap = 4;
    for (let index = 0; index < pool.length; index += 1) {
      const node = pool[index];
      if (!node) continue;
      const unit = units[index];
      if (!unit || index >= visible) {
        node.box.setVisible(false);
        node.label.setVisible(false);
        node.hpBg.setVisible(false);
        node.hp.setVisible(false);
        continue;
      }
      const row = Math.floor(index / chipCols);
      const col = index % chipCols;
      const x = left + chip / 2 + col * (chip + gap);
      const y = arenaTop + 16 + chip / 2 + row * (chip + gap + 2);
      const dead = unit.hp <= 0;
      const base = side === "player"
        ? unit.type
          ? hexColor(TROOPS[unit.type].color)
          : PANEL
        : unit.splash
          ? ENEMY_BOSS
          : unit.sub === "Boss"
            ? ENEMY_BOSS
            : unit.name === "Elite"
              ? ENEMY_ELITE
              : ENEMY;
      node.box
        .setVisible(true)
        .setPosition(x, y)
        .setSize(chip, chip)
        .setFillStyle(dead ? 0x1f2937 : base)
        .setStrokeStyle(1, dead ? LINE : 0x0f172a)
        .setAlpha(dead ? 0.4 : 1);
      node.label
        .setVisible(true)
        .setPosition(x, y - 1)
        .setText(unit.tier > 1 && side === "player" ? `${unit.label}${unit.tier}` : unit.label)
        .setAlpha(dead ? 0.5 : 1);
      const barW = chip - 6;
      const hpY = y + chip / 2 - 4;
      const frac = clamp(unit.hp / Math.max(1, unit.maxHp), 0, 1);
      node.hpBg.setVisible(true).setPosition(x - barW / 2, hpY).setSize(barW, 3).setAlpha(dead ? 0.3 : 0.8);
      node.hp
        .setVisible(true)
        .setPosition(x - barW / 2, hpY)
        .setSize(Math.max(0.5, barW * frac), 3)
        .setFillStyle(frac > 0.5 ? GOOD : frac > 0.25 ? ACCENT : BAD)
        .setAlpha(dead ? 0.3 : 1);
    }

    const overflow = units.length - visible;
    const text = overflow > 0 ? `+${overflow}` : "";
    if (side === "player") this.overflowPlayer?.setText(text);
    else this.overflowEnemy?.setText(text);
  }

  private updateActions(): void {
    const play = this.session.screen === "play";
    const deploy = play && this.session.phase === "deploy";
    for (const node of this.actionNodes) {
      let enabled = false;
      if (node.action === "recruit") enabled = deploy;
      else if (node.action === "battle") enabled = deploy && this.session.hasArmy;
      else if (node.action === "map") enabled = play;
      else enabled = play;
      node.enabled = enabled;
      node.bg.setFillStyle(enabled ? PANEL : PANEL_DIM).setStrokeStyle(1, enabled ? LINE : 0x1e293b);
      node.label.setAlpha(enabled ? 1 : 0.4);
    }
  }

  private updateBanner(): void {
    if (!this.bannerText || !this.statusText) return;
    const level = this.session.level;
    if (this.session.screen === "map") {
      this.bannerText.setText("Clash Quest").setColor(INK);
      this.statusText.setText(
        `Pick a level \u00b7 ${CAMPAIGN_LEVELS} handcrafted + endless \u00b7 coins ${this.session.coins} \u00b7 best ${this.session.best}`,
      );
      return;
    }
    const world = WORLDS[level.world - 1];
    const worldLabel = world ? `W${level.world} ${world.name}` : "Endless Rift";
    const phase =
      this.session.phase === "deploy"
        ? "Deploy"
        : this.session.phase === "battle"
          ? `Battle ${Math.ceil(this.session.battleTime)}s`
          : this.session.phase === "win"
            ? "Victory"
            : "Defeat";
    this.bannerText
      .setText(`Lv ${level.legacyId}: ${level.name}${level.boss ? " \u00b7 BOSS" : ""}`)
      .setColor(level.boss ? ACCENT_TEXT : INK);
    this.statusText.setText(
      `${worldLabel} \u00b7 ${phase} \u00b7 Combo x${comboMultiplier(this.session.combo).toFixed(1)} \u00b7 Army ${this.session.power}`,
    );
  }

  private updateNote(): void {
    if (!this.noteText || this.noteUntil > 0) return;
    let text = "";
    if (this.session.screen === "map") {
      text = "Tap a level to play. Clear levels to unlock the next one; level 100 opens endless 101+.";
    } else if (this.session.phase === "deploy") {
      text = "Tap a troop, then a matching troop to merge (max T4) or another cell to move. Merges within 3s build combo.";
    } else if (this.session.phase === "battle") {
      text = "Auto-battle: troops hit the first living enemy; splash hits a second. Combo boosts your damage.";
    } else {
      text = this.session.lastResult?.message ?? "";
    }
    this.noteText.setText(text);
  }

  private showNote(message: string): void {
    this.noteUntil = this.clockMs + 1600;
    this.noteText?.setText(message).setAlpha(1);
  }

  private flashCell(index: number): void {
    const node = this.cells[index];
    if (!node) return;
    this.tweens.add({
      targets: node.bg,
      alpha: 0.35,
      yoyo: true,
      repeat: 2,
      duration: 110,
      onComplete: () => node.bg.setAlpha(1),
    });
  }

  /* ---------------------------------- map ---------------------------------- */

  private renderMap(): void {
    const layer = this.mapLayer;
    if (!layer) return;
    layer.removeAll(true);
    const { mapTop, mapCell, mapRowGap, mapLeft, margin } = this.metrics;
    const fontSize = clamp(mapCell * 0.42, 7, 13);

    WORLDS.forEach((world, worldIndex) => {
      const rowY = mapTop + worldIndex * (mapCell + mapRowGap) + mapCell / 2;
      const label = this.add
        .text(margin, rowY, `W${world.id}`, this.textStyle(clamp(mapCell * 0.34, 6, 10), MUTED))
        .setOrigin(0, 0.5);
      layer.add(label);
      for (let slot = 0; slot < 10; slot += 1) {
        const levelId = world.id * 10 - 9 + slot;
        const unlocked = levelId <= this.session.unlocked;
        const stars = this.session.starCount(levelId);
        const boss = levelId % 10 === 0;
        const fill = !unlocked ? 0x0f172a : stars > 0 ? [0x14532d, 0x166534, 0x15803d][stars - 1] ?? 0x166534 : 0x1e293b;
        const x = mapLeft + slot * (mapCell + 4) + mapCell / 2;
        const rect = this.add
          .rectangle(x, rowY, mapCell, mapCell, fill)
          .setStrokeStyle(boss ? 1.5 : 1, boss ? ACCENT : unlocked ? LINE : 0x1e293b);
        if (unlocked) {
          rect.setInteractive({ useHandCursor: true });
          rect.on("pointerdown", () => this.startLevel(levelId));
        }
        const text = this.add
          .text(x, rowY, String(levelId), this.textStyle(fontSize, unlocked ? INK : "#475569"))
          .setOrigin(0.5);
        layer.add([rect, text]);
      }
    });

    const endlessY = mapTop + 10 * (mapCell + mapRowGap) + 14;
    const title = this.add.text(margin, endlessY, "Endless 101+", this.textStyle(11, ACCENT_TEXT));
    layer.add(title);
    const unlocked = this.session.unlocked > MAX_PREDEFINED;
    const start = unlocked ? this.session.unlocked : MAX_PREDEFINED + 1;
    const candidates = unlocked ? [start, start + 1, start + 2] : [MAX_PREDEFINED + 1];
    candidates.forEach((levelId, index) => {
      const open = levelId <= this.session.unlocked;
      const x = margin + index * (mapCell * 2.2 + 6) + mapCell * 1.1;
      const y = endlessY + 30;
      const rect = this.add
        .rectangle(x, y, mapCell * 2.2, mapCell * 1.15, open ? 0x1e293b : 0x0f172a)
        .setStrokeStyle(1, open ? LINE : 0x1e293b);
      if (open) {
        rect.setInteractive({ useHandCursor: true });
        rect.on("pointerdown", () => this.startLevel(levelId));
      }
      const text = this.add
        .text(x, y, `${open ? "" : "\u{1f512} "}Lv ${levelId}`, this.textStyle(clamp(mapCell * 0.4, 7, 11), open ? INK : "#475569"))
        .setOrigin(0.5);
      layer.add([rect, text]);
    });
    const note = this.add.text(
      margin,
      endlessY + 46,
      unlocked ? "Endless: deterministic seeded levels keep scaling after 100." : "Clear level 100 to unlock endless mode.",
      this.textStyle(9, MUTED),
    );
    layer.add(note);
  }

  private startLevel(index: number): void {
    this.shell.hideDialog("result");
    this.session.startLevel(index);
    this.refresh();
  }

  /* --------------------------------- result -------------------------------- */

  private showResult(result: ClashResult): void {
    this.updateHud();
    const body = h(
      "div",
      {},
      h("p", {
        text: `${result.win ? "Victory" : "Defeat"} on level ${result.level} \u00b7 ${result.message}`,
      }),
      h("p", {
        text: `Stars ${result.stars}/3 \u00b7 +${result.coins} coins \u00b7 score ${result.score} \u00b7 max combo x${comboMultiplier(result.combo).toFixed(1)}`,
      }),
      h("p", {
        text: `Coins ${this.session.coins} \u00b7 best ${this.session.best}`,
      }),
    );
    const actions: DialogAction[] = [];
    if (result.win) {
      actions.push({
        label: result.level >= CAMPAIGN_LEVELS ? "Next Endless" : "Next Level",
        variant: "primary",
        onClick: () => this.nextLevel(),
      });
    } else {
      actions.push({ label: "Retry", variant: "primary", onClick: () => this.restartLevel() });
    }
    actions.push({ label: "Map", onClick: () => this.openMap() });
    this.shell.showDialog("result", {
      title: result.win ? "Victory" : "Defeat",
      body,
      actions,
    });
  }

  /* ---------------------------------- HUD ---------------------------------- */

  private updateHud(): void {
    const session = this.session;
    const onMap = session.screen === "map";
    this.shell.setChip("level", onMap ? "Map" : `${session.levelIndex}${session.isEndless ? " (E)" : "/100"}`);
    this.shell.setChip("coins", String(session.coins));
    this.shell.setChip("army", String(session.power));
    this.shell.setChip("best", String(session.best));
    this.shell.setChip("combo", `x${comboMultiplier(session.combo).toFixed(1)}`);
    this.shell.setChip("phase", onMap ? "Map" : session.phase.toUpperCase());
  }
}
