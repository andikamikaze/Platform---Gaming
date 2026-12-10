/*
 * Phaser view for Detective Empire. Rules live in logic.ts and campaign
 * state in session.ts; this file draws the agency board (detective cards,
 * case cards, message log and the three legacy actions) and turns pointer,
 * keyboard and touch-pad input into session actions.
 */
import Phaser from "phaser";
import { tokenColor, tokenValue } from "../../assets/tokens";
import type { DialogAction, GameShell } from "../../shell/GameShell";
import {
  CAMPAIGN_TOTAL,
  MAX_DETECTIVES,
  caseMet,
  fmtMoney,
  hireCost,
  upkeepCost,
  visibleCases,
  visibleDetectives,
  type CaseFile,
  type Detective,
} from "./logic";
import { DetectiveSession, type DetectiveResultInfo } from "./session";

const UI_FONT = "'Inter', 'Segoe UI', system-ui, sans-serif";

const BACKGROUND = tokenColor("color-bg", "dark") ?? 0x0b1120;
const SURFACE = tokenColor("color-surface", "dark") ?? 0x171b23;
const SURFACE_MUTED = tokenColor("color-surface-muted", "dark") ?? 0x22262e;
const EDGE = tokenColor("color-border", "dark") ?? 0x2b3340;
const ACCENT = tokenColor("color-primary", "dark") ?? 0x6366f1;
const TEXT = tokenValue("color-text", "dark") || "#e2e8f0";
const TEXT_MUTED = tokenValue("color-text-muted", "dark") || "#94a3b8";
const TEXT_SUCCESS = tokenValue("color-success", "dark") || "#3ecf8e";
const TEXT_WARNING = tokenValue("color-warning", "dark") || "#f59e0b";
const CARD_SELECTED = 0x24304a;

type AgencyAction =
  | { type: "hire" }
  | { type: "assign" }
  | { type: "next" }
  | { type: "selectDetective"; id: string }
  | { type: "selectCase"; id: string };

interface TextOptions {
  bold?: boolean;
  originX?: number;
  originY?: number;
  wrap?: number;
  align?: "left" | "center" | "right";
}

const clamp = (value: number, lo: number, hi: number): number => Math.max(lo, Math.min(hi, value));

function fit(value: string, width: number, size: number): string {
  const max = Math.max(6, Math.floor(width / (size * 0.56)));
  return value.length <= max ? value : `${value.slice(0, max - 1)}…`;
}

export class DetectiveEmpireScene extends Phaser.Scene {
  private readonly shell: GameShell;
  private readonly session: DetectiveSession;

  private root: Phaser.GameObjects.Container | null = null;
  private hudSignature = "";
  private lastResult: DetectiveResultInfo | null = null;
  private ready = false;

  constructor(shell: GameShell) {
    super("detective-empire");
    this.shell = shell;
    this.session = new DetectiveSession({
      onHud: () => {
        if (this.ready) this.updateHud();
      },
      onResult: (info) => {
        if (this.ready) this.handleResult(info);
      },
    });
  }

  create(): void {
    this.cameras.main.setBackgroundColor(BACKGROUND);
    this.bindInput();
    this.scale.on("resize", this.onResize, this);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, this.onShutdown, this);
    this.ready = true;
    this.renderAll();
    this.updateHud();
  }

  update(): void {
    this.consumePad();
  }

  /* ------------------------------- public API ------------------------------- */

  setPaused(paused: boolean): void {
    if (paused) this.scene.pause();
    else this.scene.resume();
  }

  restartLevel(): void {
    this.shell.hideDialog("result");
    this.session.restart();
    if (!this.ready) return;
    this.renderAll();
    this.updateHud();
  }

  nextLevel(): void {
    this.shell.hideDialog("result");
    this.session.next();
    if (!this.ready) return;
    this.renderAll();
    this.updateHud();
  }

  /* --------------------------------- input ---------------------------------- */

  private bindInput(): void {
    this.input.keyboard?.on("keydown", this.onKeyDown, this);
    this.input.keyboard?.addCapture("SPACE,ENTER");
  }

  private onShutdown(): void {
    this.scale.off("resize", this.onResize, this);
    this.input.keyboard?.removeAllListeners();
  }

  private onResize(): void {
    this.renderAll();
  }

  private onKeyDown(event: KeyboardEvent): void {
    if (event.ctrlKey || event.metaKey || event.altKey) return;
    const target = event.target;
    if (target instanceof HTMLElement && target.closest("input, textarea, select, [contenteditable]")) return;

    if (this.shell.isDialogOpen("result")) {
      if (event.code === "KeyR") this.restartLevel();
      else if (event.code === "Enter" || event.code === "KeyN") this.nextLevel();
      else return;
      event.preventDefault();
      return;
    }
    if (this.shell.isDialogOpen() || this.shell.isPaused()) return;

    switch (event.code) {
      case "KeyH":
        this.act({ type: "hire" });
        break;
      case "KeyA":
      case "Enter":
      case "Space":
        this.act({ type: "assign" });
        break;
      case "KeyN":
        this.act({ type: "next" });
        break;
      case "KeyR":
        this.restartLevel();
        break;
      default:
        return;
    }
    event.preventDefault();
  }

  private consumePad(): void {
    if (this.shell.isPaused() || this.shell.isDialogOpen()) return;
    if (this.shell.consumePress(0, "hire")) this.act({ type: "hire" });
    if (this.shell.consumePress(0, "assign")) this.act({ type: "assign" });
    if (this.shell.consumePress(0, "next")) this.act({ type: "next" });
  }

  private act(action: AgencyAction): void {
    if (this.session.state.gameOver) {
      if (this.lastResult) this.handleResult(this.lastResult);
      return;
    }
    switch (action.type) {
      case "hire":
        this.session.hire();
        break;
      case "assign":
        this.session.assign();
        break;
      case "next":
        this.session.advance();
        break;
      case "selectDetective":
        this.session.pickDetective(action.id);
        break;
      case "selectCase":
        this.session.pickCase(action.id);
        break;
    }
    this.renderAll();
    this.updateHud();
  }

  /* -------------------------------- rendering ------------------------------- */

  private renderAll(): void {
    if (!this.root) this.root = this.add.container(0, 0);
    else this.root.removeAll(true);

    const width = this.scale.width;
    const height = this.scale.height;
    const margin = 10;
    const headerH = 56;
    const footerH = clamp(Math.round(height * 0.2), 104, 138);
    const bodyTop = headerH;
    const bodyH = Math.max(140, height - headerH - footerH - margin);
    const gap = 8;
    const twoCols = width >= 680;
    const panelW = twoCols ? (width - margin * 2 - gap) / 2 : width - margin * 2;
    const panelH = twoCols ? bodyH : Math.max(100, (bodyH - gap) / 2);

    this.drawHeader(margin, 5, width - margin * 2);
    this.drawDetectivePanel(margin, bodyTop, panelW, panelH);
    this.drawCasePanel(twoCols ? margin + panelW + gap : margin, twoCols ? bodyTop : bodyTop + panelH + gap, panelW, panelH);
    this.drawFooter(margin, height - footerH, width - margin * 2, footerH);
  }

  private drawHeader(x: number, y: number, width: number): void {
    const session = this.session;
    const level = session.level;
    const title = session.endless
      ? `Endless ${session.levelIndex} · ${level.name}`
      : `Level ${session.levelIndex}/${CAMPAIGN_TOTAL} · ${level.name}`;
    this.label(x, y, title, 15, TEXT, { bold: true });
    this.label(x, y + 21, fit(level.note, width, 10), 10, TEXT_MUTED);
    this.label(
      x,
      y + 35,
      `Operasional ${fmtMoney(upkeepCost(session.state))}/hari · Rekrut ${fmtMoney(hireCost(session.state))}`,
      10,
      TEXT_MUTED,
    );
  }

  private drawPanelFrame(x: number, y: number, width: number, height: number): void {
    const g = this.add.graphics();
    g.fillStyle(SURFACE, 0.98);
    g.fillRoundedRect(x, y, width, height, 10);
    g.lineStyle(1, EDGE, 1);
    g.strokeRoundedRect(x, y, width, height, 10);
    this.root?.add(g);
  }

  private drawDetectivePanel(x: number, y: number, width: number, height: number): void {
    const state = this.session.state;
    const detectives = visibleDetectives(state);
    this.drawPanelFrame(x, y, width, height);
    this.label(x + 10, y + 8, "Detektif", 12, TEXT, { bold: true });
    const extra =
      state.detectives.length > MAX_DETECTIVES
        ? ` · +${state.detectives.length - MAX_DETECTIVES} lain`
        : "";
    this.label(
      x + width - 10,
      y + 9,
      `${state.detectives.length}/${MAX_DETECTIVES}${extra}`,
      9,
      TEXT_MUTED,
      { originX: 1 },
    );

    const top = y + 30;
    const listH = height - 38;
    if (detectives.length === 0) {
      this.label(x + 10, top + 6, "Belum ada detektif. Rekrut dengan tombol di bawah.", 10, TEXT_MUTED, {
        wrap: width - 20,
      });
      return;
    }
    const cardGap = 4;
    const cardH = Math.min(
      54,
      (listH - cardGap * (detectives.length - 1)) / detectives.length,
    );
    detectives.forEach((detective, index) => {
      this.drawDetectiveCard(
        x + 8,
        top + index * (cardH + cardGap),
        width - 16,
        cardH,
        detective,
        state.selectedDetectiveId === detective.id,
      );
    });
    if (state.detectives.length > MAX_DETECTIVES) {
      this.label(x + width - 10, y + 9, `+${state.detectives.length - MAX_DETECTIVES}`, 9, TEXT_MUTED, {
        originX: 1,
      });
    }
  }

  private drawDetectiveCard(
    x: number,
    y: number,
    width: number,
    height: number,
    detective: Detective,
    selected: boolean,
  ): void {
    const g = this.add.graphics();
    g.fillStyle(selected ? CARD_SELECTED : SURFACE_MUTED, 1);
    g.fillRoundedRect(x, y, width, height, 7);
    g.lineStyle(selected ? 2 : 1, selected ? ACCENT : EDGE, 1);
    g.strokeRoundedRect(x, y, width, height, 7);
    this.root?.add(g);

    this.label(x + 8, y + 5, fit(detective.name, width - 80, 12), 12, TEXT, { bold: true });
    this.label(
      x + width - 8,
      y + 6,
      detective.status === "idle" ? "Siap" : "Bekerja",
      9,
      detective.status === "idle" ? TEXT_SUCCESS : TEXT_WARNING,
      { originX: 1 },
    );
    this.label(
      x + 8,
      y + height - 16,
      `Logika ${detective.logic} · Siluman ${detective.stealth} · Karisma ${detective.charisma}`,
      9,
      TEXT_MUTED,
    );
    this.zone(x, y, width, height, () => this.act({ type: "selectDetective", id: detective.id }));
  }

  private drawCasePanel(x: number, y: number, width: number, height: number): void {
    const state = this.session.state;
    const cases = visibleCases(state);
    const available = state.cases.filter((entry) => entry.status === "available").length;
    this.drawPanelFrame(x, y, width, height);
    this.label(x + 10, y + 8, "Kasus Tersedia", 12, TEXT, { bold: true });
    this.label(x + width - 10, y + 9, String(available), 9, TEXT_MUTED, { originX: 1 });

    const top = y + 30;
    const listH = height - 38;
    if (cases.length === 0) {
      this.label(x + 10, top + 6, "Tidak ada kasus tersedia. Majukan hari untuk kasus baru.", 10, TEXT_MUTED, {
        wrap: width - 20,
      });
      return;
    }
    const cardGap = 4;
    const cardH = Math.min(54, (listH - cardGap * (cases.length - 1)) / cases.length);
    cases.forEach((caseFile, index) => {
      this.drawCaseCard(
        x + 8,
        top + index * (cardH + cardGap),
        width - 16,
        cardH,
        caseFile,
        state.selectedCaseId === caseFile.id,
      );
    });
  }

  private drawCaseCard(
    x: number,
    y: number,
    width: number,
    height: number,
    caseFile: CaseFile,
    selected: boolean,
  ): void {
    const state = this.session.state;
    const selectedDetective = state.detectives.find((entry) => entry.id === state.selectedDetectiveId);
    const met = selectedDetective ? caseMet(selectedDetective, caseFile) : -1;

    const g = this.add.graphics();
    g.fillStyle(selected ? CARD_SELECTED : SURFACE_MUTED, 1);
    g.fillRoundedRect(x, y, width, height, 7);
    g.lineStyle(selected ? 2 : 1, selected ? ACCENT : EDGE, 1);
    g.strokeRoundedRect(x, y, width, height, 7);
    this.root?.add(g);

    this.label(x + 8, y + 5, fit(caseFile.title, width - 100, 12), 12, TEXT, { bold: true });
    this.label(x + width - 8, y + 6, fmtMoney(caseFile.reward), 10, TEXT_SUCCESS, {
      bold: true,
      originX: 1,
    });
    const reqColor = met >= 2 ? TEXT_SUCCESS : met >= 0 ? TEXT_WARNING : TEXT_MUTED;
    this.label(
      x + 8,
      y + height - 16,
      `Tingkat ${caseFile.difficulty} · Syarat L${caseFile.reqLogic} S${caseFile.reqStealth} C${caseFile.reqCharisma}`,
      9,
      reqColor,
    );
    this.zone(x, y, width, height, () => this.act({ type: "selectCase", id: caseFile.id }));
  }

  private drawFooter(x: number, y: number, width: number, height: number): void {
    const state = this.session.state;
    const buttonH = 40;
    const messageH = Math.max(46, height - buttonH - 8);
    this.drawPanelFrame(x, y, width, messageH);

    const lines = state.messages.slice(-3);
    lines.forEach((message, index) => {
      this.label(x + 10, y + 7 + index * 15, fit(message, width - 20, 10), 10, index === lines.length - 1 ? TEXT : TEXT_MUTED);
    });

    const gap = 8;
    const buttonW = (width - gap * 2) / 3;
    const buttonY = y + messageH + 8;
    const over = state.gameOver;
    this.drawButton(x, buttonY, buttonW, buttonH, `Rekrut ${fmtMoney(hireCost(state))}`, {
      primary: false,
      enabled: !over,
      onClick: () => this.act({ type: "hire" }),
    });
    this.drawButton(x + buttonW + gap, buttonY, buttonW, buttonH, "Tugaskan", {
      primary: state.selectedDetectiveId !== null && state.selectedCaseId !== null,
      enabled: !over,
      onClick: () => this.act({ type: "assign" }),
    });
    this.drawButton(x + (buttonW + gap) * 2, buttonY, buttonW, buttonH, "Hari Berikutnya", {
      primary: false,
      enabled: !over,
      onClick: () => this.act({ type: "next" }),
    });
  }

  private drawButton(
    x: number,
    y: number,
    width: number,
    height: number,
    text: string,
    options: { primary: boolean; enabled: boolean; onClick: () => void },
  ): void {
    const g = this.add.graphics();
    g.fillStyle(options.enabled ? (options.primary ? ACCENT : SURFACE_MUTED) : SURFACE, 1);
    g.fillRoundedRect(x, y, width, height, 9);
    g.lineStyle(1, options.enabled ? (options.primary ? ACCENT : EDGE) : EDGE, 1);
    g.strokeRoundedRect(x, y, width, height, 9);
    this.root?.add(g);
    this.label(x + width / 2, y + height / 2, fit(text, width - 12, 12), 12, options.enabled ? TEXT : TEXT_MUTED, {
      bold: true,
      originX: 0.5,
      originY: 0.5,
    });
    if (options.enabled) this.zone(x, y, width, height, options.onClick);
  }

  private label(
    x: number,
    y: number,
    value: string,
    size: number,
    color: string,
    options: TextOptions = {},
  ): Phaser.GameObjects.Text {
    const style: Phaser.Types.GameObjects.Text.TextStyle = {
      fontFamily: UI_FONT,
      fontSize: `${size}px`,
      color,
      fontStyle: options.bold ? "bold" : "normal",
    };
    if (options.wrap) style.wordWrap = { width: options.wrap };
    if (options.align) style.align = options.align;
    const node = this.add
      .text(x, y, value, style)
      .setOrigin(options.originX ?? 0, options.originY ?? 0);
    this.root?.add(node);
    return node;
  }

  private zone(x: number, y: number, width: number, height: number, onClick: () => void): void {
    const zone = this.add.zone(x, y, width, height).setOrigin(0).setInteractive({ useHandCursor: true });
    zone.on("pointerdown", onClick);
    this.root?.add(zone);
  }

  /* ---------------------------------- HUD ----------------------------------- */

  private updateHud(): void {
    const state = this.session.state;
    const values: Record<string, string> = {
      level: this.session.endless ? `${this.session.levelIndex}+` : `${this.session.levelIndex}/100`,
      day: `${state.day}/${state.dayLimit}`,
      money: fmtMoney(state.money),
      target: fmtMoney(state.targetMoney),
      rep: String(state.reputation),
      unlocked: `Lv ${this.session.unlocked}`,
    };
    const signature = Object.values(values).join("|");
    if (signature === this.hudSignature) return;
    this.hudSignature = signature;
    for (const [key, value] of Object.entries(values)) this.shell.setChip(key, value);
  }

  /* --------------------------------- result --------------------------------- */

  private handleResult(info: DetectiveResultInfo): void {
    this.lastResult = info;
    this.updateHud();
    const title = info.won ? "Level complete!" : "Level failed";
    const notes: string[] = [];
    if (info.won) {
      notes.push(
        `Reached the ${fmtMoney(info.target)} target on day ${info.day} with ${fmtMoney(info.money)}.`,
      );
      if (info.best !== null) notes.push(`Best ${fmtMoney(info.best)}.`);
      if (info.newBest) notes.push("New best!");
      notes.push(
        info.level >= CAMPAIGN_TOTAL
          ? "Endless level 101+ is now open."
          : "The next level is unlocked.",
      );
    } else {
      notes.push(info.reason || `The ${fmtMoney(info.target)} target was not reached.`);
      notes.push(`Final money ${fmtMoney(info.money)} on day ${info.day}/${info.dayLimit}.`);
    }

    const actions: DialogAction[] = [];
    if (info.won) {
      actions.push({ label: "Replay", onClick: () => this.restartLevel() });
      actions.push({
        label: info.level >= CAMPAIGN_TOTAL ? "Start endless 101" : "Next level",
        variant: "primary",
        onClick: () => this.nextLevel(),
      });
    } else {
      actions.push({ label: "Retry", variant: "primary", onClick: () => this.restartLevel() });
    }
    this.shell.showDialog("result", { title, body: notes.join(" "), actions });
  }
}
