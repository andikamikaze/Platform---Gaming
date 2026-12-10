/*
 * Phaser view for Mafia Empire. Rules and economy live in logic.ts, campaign
 * state in session.ts; this file draws the territory map, the action panel and
 * the HUD, and turns pointer, keyboard and touch-pad input into session actions.
 */
import Phaser from "phaser";
import { tokenColor, tokenValue } from "../../assets/tokens";
import type { DialogAction, GameShell } from "../../shell/GameShell";
import {
  ACTION_LABELS,
  ACTION_ORDER,
  CAMPAIGN_TOTAL,
  MAX_TERRITORIES,
  TERRITORY_COLS,
  TERRITORY_SLOTS,
  aiTierName,
  bribeCost,
  canAfford,
  expandCost,
  extortIncome,
  formatMoney,
  formatTime,
  launderingCost,
  recruitCost,
  weaponCost,
  type MafiaActionType,
  type MafiaCheat,
} from "./logic";
import { MafiaSession, type MafiaResult } from "./session";

const UI_FONT = "ui-monospace, SFMono-Regular, Menlo, Consolas, monospace";

const BACKGROUND = tokenColor("color-bg", "dark") ?? 0x0f1218;
const PANEL = tokenColor("color-surface", "dark") ?? 0x171b23;
const EDGE = tokenColor("color-border", "dark") ?? 0x2b3340;
const TEXT = tokenValue("color-text", "dark") || "#e8ecf3";
const MUTED = tokenValue("color-text-muted", "dark") || "#9aa4b5";
const ACCENT = tokenValue("color-primary", "dark") || "#7aa7ff";
const SUCCESS = tokenValue("color-success", "dark") || "#3ecf8e";
const WARNING = tokenValue("color-warning", "dark") || "#f0b357";
const DANGER = tokenValue("color-danger", "dark") || "#ff6b6b";

const SUCCESS_COLOR = tokenColor("color-success", "dark") ?? 0x3ecf8e;
const WARNING_COLOR = tokenColor("color-warning", "dark") ?? 0xf0b357;
const DANGER_COLOR = tokenColor("color-danger", "dark") ?? 0xff6b6b;

const TERR_OWNED = 0x4a0b0b;
const TERR_OWNED_EDGE = 0xef4444;
const TERR_NEUTRAL = 0x1d232d;
const TERR_NEUTRAL_EDGE = 0x3a4352;
const BUTTON_BG = 0x1b2433;
const BUTTON_EDGE = 0x334155;
const BUTTON_DISABLED = 0x141a23;
const BAR_BG = 0x2a3342;

const PAD_ACTIONS: readonly MafiaActionType[] = ACTION_ORDER;

interface Layout {
  width: number;
  height: number;
  margin: number;
  infoHeight: number;
  mapTop: number;
  mapHeight: number;
  cardW: number;
  cardH: number;
  gap: number;
  actionTop: number;
  actionCols: number;
  actionW: number;
  actionH: number;
  actionGap: number;
}

export interface MafiaSceneHooks {
  onHelp: () => void;
  onCheats: () => void;
}

const clamp = (value: number, min: number, max: number): number => Math.max(min, Math.min(max, value));

export class MafiaEmpireScene extends Phaser.Scene {
  private readonly shell: GameShell;
  private readonly hooks: MafiaSceneHooks;
  private readonly session: MafiaSession;
  private root: Phaser.GameObjects.Container | null = null;
  private hintText = "";
  private hintTimer: Phaser.Time.TimerEvent | null = null;
  private padVisible = false;
  private ready = false;

  constructor(shell: GameShell, hooks: MafiaSceneHooks) {
    super("mafia-empire");
    this.shell = shell;
    this.hooks = hooks;
    this.session = new MafiaSession({
      onHud: () => {
        if (!this.ready) return;
        this.renderAll();
        this.updateHud();
      },
      onEnd: (result) => this.showResult(result),
    });
  }

  create(): void {
    this.cameras.main.setBackgroundColor(BACKGROUND);
    this.root = this.add.container(0, 0);
    this.padVisible = typeof matchMedia === "function" && matchMedia("(pointer: coarse)").matches;
    this.shell.setPadsVisible(this.padVisible);
    this.bindKeyboard();
    this.scale.on("resize", this.onResize, this);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.scale.off("resize", this.onResize, this);
      this.hintTimer?.remove(false);
      this.input.keyboard?.removeAllListeners();
    });
    this.ready = true;
    this.renderAll();
    this.updateHud();
  }

  update(_time: number, delta: number): void {
    if (this.blocked()) return;
    this.session.tick(delta / 1000);
    for (const action of PAD_ACTIONS) {
      if (this.shell.consumePress(0, action)) this.perform(action);
    }
    if (this.shell.consumePress(0, "hint")) this.showHint();
  }

  /* ------------------------------- public API ------------------------------- */

  setPaused(paused: boolean): void {
    this.session.setPaused(paused);
    if (paused) this.scene.pause();
    else this.scene.resume();
  }

  restartLevel(): void {
    this.hideDialogs();
    this.session.restart();
    this.renderAll();
    this.updateHud();
  }

  nextLevel(): void {
    this.hideDialogs();
    this.session.next();
    this.renderAll();
    this.updateHud();
  }

  perform(action: MafiaActionType): void {
    if (this.blocked()) return;
    const result = this.session.perform(action);
    if (!result.ok) this.toast(result.message);
  }

  cheat(kind: MafiaCheat): void {
    this.session.cheat(kind);
    this.renderAll();
    this.updateHud();
  }

  showHint(): void {
    if (this.blocked()) return;
    this.toast(this.session.hint().text);
  }

  /* --------------------------------- input ---------------------------------- */

  private bindKeyboard(): void {
    const keyboard = this.input.keyboard;
    if (!keyboard) return;
    const digitCodes = ["ONE", "TWO", "THREE", "FOUR", "FIVE", "SIX"] as const;
    digitCodes.forEach((code, index) => {
      const action = ACTION_ORDER[index];
      if (!action) return;
      keyboard.on(`keydown-${code}`, () => this.perform(action));
    });
    keyboard.on("keydown-SPACE", (event?: KeyboardEvent) => {
      event?.preventDefault();
      this.perform("extort");
    });
    keyboard.on("keydown-I", () => this.showHint());
    keyboard.on("keydown-H", () => {
      if (!this.blocked()) this.hooks.onHelp();
    });
    keyboard.on("keydown-C", () => {
      if (!this.blocked()) this.hooks.onCheats();
    });
    keyboard.on("keydown-R", () => {
      if (!this.blocked()) this.restartLevel();
    });
    keyboard.on("keydown-N", () => {
      if (this.session.over) this.nextLevel();
    });
    keyboard.addCapture("SPACE,ONE,TWO,THREE,FOUR,FIVE,SIX");
  }

  private blocked(): boolean {
    return this.shell.isPaused() || this.shell.isDialogOpen() || this.shell.isPassDeviceOpen();
  }

  private hideDialogs(): void {
    this.shell.hideDialog("result");
    this.shell.hideDialog("cheats");
    this.shell.hideDialog("help");
  }

  private toast(message: string): void {
    this.hintText = message;
    this.hintTimer?.remove(false);
    this.hintTimer = this.time.delayedCall(2600, () => {
      this.hintText = "";
      this.renderAll();
    });
    this.renderAll();
  }

  private onResize(): void {
    this.renderAll();
  }

  /* --------------------------------- result --------------------------------- */

  private showResult(result: MafiaResult): void {
    const targetLabel = `${result.objective === "networth" ? "NW " : ""}$${formatMoney(result.target)}`;
    const title = result.won
      ? result.reason === "cheat"
        ? "Menang instan"
        : `Level ${result.level}${result.endless ? " (Endless)" : ""} Selesai`
      : result.reason === "rival"
        ? "Rival Menguasai Kota"
        : "Waktu Habis";
    const why = result.won
      ? `Target ${targetLabel} tercapai dengan $${formatMoney(result.metric)}.`
      : result.reason === "rival"
        ? `Bar rival penuh sebelum target ${targetLabel} tercapai.`
        : `Waktu habis. Target ${targetLabel} belum tercapai ($${formatMoney(result.metric)}).`;
    const suffix = result.cheated
      ? " Cheat aktif: progres tidak disimpan."
      : result.best
        ? " Rekor baru!"
        : "";
    const body =
      `${why} ${result.levelName} · ${result.objective === "networth" ? "Net worth" : "Kas"} ` +
      `$${formatMoney(result.metric)} / $${formatMoney(result.target)}.${suffix}`;

    const actions: DialogAction[] = [{ label: "Ulangi", onClick: () => this.restartLevel() }];
    if (result.won && !result.cheated) {
      actions.push({
        label:
          result.level >= CAMPAIGN_TOTAL
            ? "Mulai Endless 101"
            : result.endless
              ? "Next Endless"
              : "Level Berikutnya",
        variant: "primary",
        onClick: () => this.nextLevel(),
      });
    }
    this.shell.showDialog("result", { title, body, actions });
  }

  /* ---------------------------------- HUD ----------------------------------- */

  private updateHud(): void {
    const { level, state, levelIndex } = this.session;
    const rivalPct = Math.floor(Math.min(1, this.session.rival) * 100);
    this.shell.setChip("level", this.session.endless ? `${levelIndex}+` : `${levelIndex}/${CAMPAIGN_TOTAL}`);
    this.shell.setChip(
      "target",
      `${level.objective === "networth" ? "NW " : ""}$${formatMoney(level.targetMoney)}`,
    );
    this.shell.setChip("time", formatTime(this.session.remainingSec));
    this.shell.setChip("rival", `${aiTierName(level.ai.skill)} · ${rivalPct}%`);
    this.shell.setChip("money", `$${formatMoney(state.money)}`);
    this.shell.setChip("thugs", String(state.thugs));
    this.shell.setChip("influence", String(state.influence));
    this.shell.setChip("rank", state.rank);
    const best = this.session.bestMetric;
    this.shell.setChip("best", best === null ? "—" : `$${formatMoney(best)}`);
  }

  /* -------------------------------- rendering -------------------------------- */

  private renderAll(): void {
    if (!this.root) return;
    this.root.removeAll(true);
    const layout = this.computeLayout();
    this.drawInfo(layout);
    this.drawMap(layout);
    this.drawActions(layout);
  }

  private computeLayout(): Layout {
    const width = this.scale.width;
    const height = this.scale.height;
    const margin = clamp(width * 0.015, 8, 14);
    const compact = width < 640 || height < 430;
    const infoHeight = clamp(height * 0.17, 58, 92);
    const actionCols = compact ? 2 : 3;
    const actionRows = Math.ceil(ACTION_ORDER.length / actionCols);
    const actionGap = 6;
    const actionH = clamp((height * (compact ? 0.19 : 0.15)) / actionRows, 30, 48);
    const actionsHeight = actionRows * actionH + (actionRows - 1) * actionGap;
    const padReserve = this.padVisible ? Math.min(84, height * 0.16) : 0;
    const actionTop = height - margin - actionsHeight - padReserve;
    const mapTop = margin + infoHeight + margin;
    const mapHeight = Math.max(60, actionTop - 18 - mapTop);
    const gap = 6;
    const cardW = (width - margin * 2 - gap * (TERRITORY_COLS - 1)) / TERRITORY_COLS;
    const cardH = Math.min(cardW * 0.72, (mapHeight - gap) / 2);
    const actionW = (width - margin * 2 - actionGap * (actionCols - 1)) / actionCols;
    return {
      width,
      height,
      margin,
      infoHeight,
      mapTop,
      mapHeight,
      cardW,
      cardH,
      gap,
      actionTop,
      actionCols,
      actionW,
      actionH,
      actionGap,
    };
  }

  private drawInfo(layout: Layout): void {
    const { margin, infoHeight, width } = layout;
    const g = this.add.graphics();
    this.root?.add(g);
    g.fillStyle(PANEL, 0.96);
    g.fillRoundedRect(margin, margin, width - margin * 2, infoHeight, 9);
    g.lineStyle(1, EDGE, 1);
    g.strokeRoundedRect(margin, margin, width - margin * 2, infoHeight, 9);

    const left = margin + 10;
    const right = width - margin - 10;
    const top = margin;
    const titleSize = clamp(infoHeight * 0.16, 8, 13);
    const smallSize = clamp(infoHeight * 0.12, 7, 10);
    const timeSize = clamp(infoHeight * 0.26, 12, 22);
    const { level, state } = this.session;

    this.label(
      left,
      top + infoHeight * 0.06,
      `LEVEL ${this.session.levelIndex}${this.session.endless ? "+" : ""} · ${level.name}`,
      titleSize,
      TEXT,
    );
    this.label(
      left,
      top + infoHeight * 0.27,
      `${state.rank} · ${state.territories}/${MAX_TERRITORIES} wilayah · Hari ${Math.floor(state.day)}`,
      smallSize,
      MUTED,
    );
    this.label(
      right,
      top + infoHeight * 0.04,
      formatTime(this.session.remainingSec),
      timeSize,
      this.session.remainingSec <= 10 ? DANGER : TEXT,
      1,
      0,
    );

    const barW = right - left;
    const targetY = top + infoHeight * 0.58;
    this.label(
      left,
      targetY - smallSize - 2,
      `${level.objective === "networth" ? "NET WORTH" : "KAS"} $${formatMoney(this.session.metric)} / $${formatMoney(level.targetMoney)}`,
      smallSize,
      MUTED,
    );
    this.bar(g, left, targetY, barW, 6, clamp(this.session.metric / Math.max(1, level.targetMoney), 0, 1), SUCCESS_COLOR);

    const rivalY = top + infoHeight * 0.86;
    const rivalPct = clamp(this.session.rival, 0, 1);
    this.label(left, rivalY - smallSize - 2, `RIVAL ${aiTierName(level.ai.skill)}`, smallSize, MUTED);
    this.label(right, rivalY - smallSize - 2, `${Math.floor(rivalPct * 100)}%`, smallSize, MUTED, 1, 0);
    this.bar(
      g,
      left,
      rivalY,
      barW,
      6,
      rivalPct,
      rivalPct > 0.7 ? DANGER_COLOR : rivalPct > 0.4 ? WARNING_COLOR : SUCCESS_COLOR,
    );
  }

  private drawMap(layout: Layout): void {
    const { width, mapTop, mapHeight, cardW, cardH, gap } = layout;
    const cols = TERRITORY_COLS;
    const rows = Math.ceil(TERRITORY_SLOTS / cols);
    const totalW = cardW * cols + gap * (cols - 1);
    const totalH = cardH * rows + gap * (rows - 1);
    const startX = (width - totalW) / 2;
    const startY = mapTop + Math.max(0, (mapHeight - totalH - 16) / 2);
    const g = this.add.graphics();
    this.root?.add(g);

    for (let index = 0; index < TERRITORY_SLOTS; index += 1) {
      const col = index % cols;
      const row = Math.floor(index / cols);
      const x = startX + col * (cardW + gap);
      const y = startY + row * (cardH + gap);
      const owned = index < this.session.state.territories;
      g.fillStyle(owned ? TERR_OWNED : TERR_NEUTRAL, 1);
      g.fillRoundedRect(x, y, cardW, cardH, 6);
      g.lineStyle(owned ? 2 : 1, owned ? TERR_OWNED_EDGE : TERR_NEUTRAL_EDGE, 1);
      g.strokeRoundedRect(x, y, cardW, cardH, 6);
      const size = Math.max(6.5, Math.min(11, cardW * 0.11));
      this.label(x + cardW / 2, y + cardH * 0.24, `W${index + 1}`, size, owned ? TEXT : MUTED, 0.5, 0);
      this.label(
        x + cardW / 2,
        y + cardH * 0.56,
        owned ? "DIKUASAI" : "NETRAL",
        Math.max(5.5, size - 1.5),
        owned ? "#fecaca" : MUTED,
        0.5,
        0,
      );
    }

    const hqY = startY + totalH + 8;
    if (hqY + 14 < mapTop + mapHeight) {
      const cx = width / 2;
      g.fillStyle(0xfbbf24, 1);
      g.fillCircle(cx - 36, hqY + 6, 7);
      g.lineStyle(2, 0xf59e0b, 1);
      g.strokeCircle(cx - 36, hqY + 6, 7);
      this.label(cx - 25, hqY, "MARKAS", 8, WARNING);
    }
  }

  private drawActions(layout: Layout): void {
    const { margin, actionTop, actionCols, actionW, actionH, actionGap, width } = layout;
    ACTION_ORDER.forEach((action, index) => {
      const col = index % actionCols;
      const row = Math.floor(index / actionCols);
      const x = margin + col * (actionW + actionGap);
      const y = actionTop + row * (actionH + actionGap);
      const info = this.actionInfo(action);
      const g = this.add.graphics();
      this.root?.add(g);
      g.fillStyle(info.enabled ? BUTTON_BG : BUTTON_DISABLED, 1);
      g.fillRoundedRect(x, y, actionW, actionH, 6);
      g.lineStyle(1, info.enabled ? BUTTON_EDGE : EDGE, info.enabled ? 1 : 0.4);
      g.strokeRoundedRect(x, y, actionW, actionH, 6);
      const labelSize = Math.max(6.5, Math.min(11, actionH * 0.3));
      this.label(
        x + actionW / 2,
        y + actionH * 0.18,
        info.label,
        labelSize,
        info.enabled ? TEXT : MUTED,
        0.5,
        0,
      );
      this.label(
        x + actionW / 2,
        y + actionH * 0.54,
        info.detail,
        Math.max(6, labelSize - 1.5),
        info.enabled ? (action === "extort" ? SUCCESS : ACCENT) : MUTED,
        0.5,
        0,
      );
      if (info.enabled) {
        const zone = this.add.zone(x, y, actionW, actionH).setOrigin(0).setInteractive({ useHandCursor: true });
        zone.on("pointerdown", () => this.perform(action));
        this.root?.add(zone);
      }
    });

    const hint = this.hintText || this.session.level.note;
    const maxChars = Math.max(16, Math.floor((width - margin * 2) / 5.2));
    const shown = hint.length > maxChars ? `${hint.slice(0, maxChars - 1)}…` : hint;
    this.label(margin, actionTop - 14, shown, 8, MUTED);
  }

  private actionInfo(action: MafiaActionType): { label: string; detail: string; enabled: boolean } {
    const { state, level } = this.session;
    const playable = !this.session.over;
    switch (action) {
      case "extort":
        return {
          label: ACTION_LABELS.extort,
          detail: `+$${formatMoney(extortIncome(state, level))}`,
          enabled: playable,
        };
      case "recruit":
        return {
          label: ACTION_LABELS.recruit,
          detail: `-$${formatMoney(recruitCost(level))}`,
          enabled: playable && canAfford(state, action, level),
        };
      case "bribe":
        return {
          label: ACTION_LABELS.bribe,
          detail: `-$${formatMoney(bribeCost(level))} · +10 pengaruh`,
          enabled: playable && canAfford(state, action, level),
        };
      case "weapons":
        return {
          label: `${ACTION_LABELS.weapons} Lv.${state.upgrades.weapons + 1}`,
          detail: `-$${formatMoney(weaponCost(state, level))}`,
          enabled: playable && canAfford(state, action, level),
        };
      case "laundering":
        return {
          label: `${ACTION_LABELS.laundering} Lv.${state.upgrades.laundering + 1}`,
          detail: `-$${formatMoney(launderingCost(state, level))}`,
          enabled: playable && canAfford(state, action, level),
        };
      case "expand":
        return {
          label: ACTION_LABELS.expand,
          detail: `-$${formatMoney(expandCost(level))} · -50 pengaruh`,
          enabled: playable && canAfford(state, action, level),
        };
    }
  }

  private bar(
    g: Phaser.GameObjects.Graphics,
    x: number,
    y: number,
    width: number,
    height: number,
    pct: number,
    color: number,
  ): void {
    g.fillStyle(BAR_BG, 1);
    g.fillRoundedRect(x, y, width, height, height / 2);
    if (pct <= 0) return;
    g.fillStyle(color, 1);
    g.fillRoundedRect(x, y, Math.max(height, width * pct), height, height / 2);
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
        fontSize: `${Math.max(6, size)}px`,
        color,
        fontStyle: "bold",
      })
      .setOrigin(originX, originY);
    this.root?.add(node);
    return node;
  }
}
