/*
 * Phaser view for Banking Empire. Rules live in logic.ts and campaign state
 * in session.ts; this file draws the branch network, the bank/campaign panels
 * and the action buttons, and turns pointer, keyboard and pad input into
 * session actions.
 */
import Phaser from "phaser";
import { h } from "../../app/dom";
import { tokenColor, tokenValue } from "../../assets/tokens";
import { cheatAction, cheatSection } from "../../shell/CheatMenu";
import type { GameShell } from "../../shell/GameShell";
import {
  BRANCH_CAPACITY,
  BRANCH_COST,
  MARKETING_COST,
  OPERATING_COST_PER_BRANCH,
  formatMoney,
  levelParams,
  marginPerCustomer,
  type BankState,
} from "./logic";
import { CAMPAIGN_LEVELS } from "./levels";
import { BankingEmpireSession, type BankingResult, type CheatKind } from "./session";

const VIEW_W = 960;
const VIEW_H = 540;
const UI_FONT = "ui-monospace, SFMono-Regular, Menlo, Consolas, monospace";

/* Legacy canvas palette (Gaming/banking-empire.js render()). */
const CANVAS_BG = 0x0f172a;
const CANVAS_GRID = 0x1e293b;
const BRANCH_BODY = 0x3b82f6;
const BRANCH_ROOF = 0x60a5fa;
const BRANCH_DOOR = 0x1e3a8a;

/* Shell theme tokens for panels, labels and buttons. */
const PANEL = tokenColor("color-surface", "dark") ?? 0x111827;
const EDGE = tokenColor("color-border", "dark") ?? 0x334155;
const TEXT = tokenValue("color-text", "dark") || "#e5e7eb";
const MUTED = tokenValue("color-text-muted", "dark") || "#94a3b8";
const ACCENT = tokenValue("accent", "dark") || "#38bdf8";
const WARN_HEX = tokenColor("color-warning", "dark") ?? 0xf59e0b;
const SUCCESS_HEX = tokenColor("color-success", "dark") ?? 0x4ade80;
const INK = "#0f172a";
const WHITE = "#ffffff";

type BankUiAction = "branch" | "rateDown" | "rateUp" | "marketing" | "next";

const PAD_CONTROLS: ReadonlyArray<readonly [string, BankUiAction]> = [
  ["branch", "branch"],
  ["rate-down", "rateDown"],
  ["rate-up", "rateUp"],
  ["marketing", "marketing"],
  ["next", "next"],
];

interface ButtonSpec {
  id: string;
  title: string;
  detail: string;
  enabled: boolean;
  primary: boolean;
  onClick: () => void;
}

export interface BankingSceneHooks {
  onHelp: () => void;
  onCheats: () => void;
}

const clamp = (value: number, min: number, max: number): number => Math.max(min, Math.min(max, value));

function ellipsize(value: string, max: number): string {
  return value.length > max ? `${value.slice(0, max - 1)}…` : value;
}

export class BankingEmpireScene extends Phaser.Scene {
  private readonly shell: GameShell;
  private readonly hooks: BankingSceneHooks;
  private readonly session: BankingEmpireSession;
  private world: Phaser.GameObjects.Container | null = null;
  private fit = 1;
  private offset = { x: 0, y: 0 };
  private ready = false;
  private renderSignature = "";
  private hudSignature = "";
  private toastText: Phaser.GameObjects.Text | null = null;
  private toastTimer: Phaser.Time.TimerEvent | null = null;

  constructor(shell: GameShell, hooks: BankingSceneHooks) {
    super("banking-empire");
    this.shell = shell;
    this.hooks = hooks;
    this.session = new BankingEmpireSession({
      onHud: () => {
        if (this.ready) this.sync();
      },
      onResult: (result) => {
        if (this.ready) this.handleResult(result);
      },
    });
  }

  create(): void {
    this.cameras.main.setBackgroundColor(CANVAS_BG);
    this.world = this.add.container(0, 0);
    this.bindKeyboard();
    this.scale.on("resize", this.layout, this);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.scale.off("resize", this.layout, this);
      this.toastTimer?.remove(false);
      this.input.keyboard?.removeAllListeners();
    });
    this.ready = true;
    this.layout();
    this.updateHud(true);
  }

  update(): void {
    if (this.keysBlocked()) return;
    for (const [control, action] of PAD_CONTROLS) {
      if (this.shell.consumePress(0, control)) this.act(action);
    }
  }

  /* ------------------------------- public API ------------------------------- */

  setPaused(paused: boolean): void {
    this.session.setPaused(paused);
    if (paused) this.scene.pause();
    else this.scene.resume();
  }

  restartLevel(): void {
    this.shell.hideDialog("result");
    this.shell.hideDialog("cheats");
    this.shell.hideDialog("help");
    this.session.restart();
    this.sync(true);
  }

  nextLevel(): void {
    this.shell.hideDialog("result");
    this.shell.hideDialog("cheats");
    this.shell.hideDialog("help");
    this.session.next();
    this.sync(true);
  }

  openCheatDialog(): void {
    this.shell.showCheats({
      note: "Cheats mark this level: progress and best wealth are not saved.",
      sections: [
        cheatSection("actions", "Actions", [
          cheatAction("money", "+25% target money", () => this.runCheat("money")),
          cheatAction("reputation", "Reputation 100", () => this.runCheat("reputation")),
          cheatAction("win", "Instant win", () => this.runCheat("win"), { variant: "primary" }),
        ]),
      ],
    });
  }

  /* --------------------------------- input ---------------------------------- */

  private bindKeyboard(): void {
    const keyboard = this.input.keyboard;
    if (!keyboard) return;
    keyboard.on("keydown", (event: KeyboardEvent) => this.onKeyDown(event));
    keyboard.addCapture("SPACE,ENTER");
  }

  private onKeyDown(event: KeyboardEvent): void {
    if (event.code === "KeyH") {
      if (this.shell.isDialogOpen("help")) this.shell.hideDialog("help");
      else if (!this.shell.isDialogOpen()) this.hooks.onHelp();
      return;
    }
    if (event.code === "KeyC") {
      if (this.shell.isDialogOpen("cheats")) this.shell.hideDialog("cheats");
      else if (!this.shell.isDialogOpen()) this.hooks.onCheats();
      return;
    }
    if (this.keysBlocked()) return;
    switch (event.code) {
      case "KeyB":
        this.act("branch");
        break;
      case "Minus":
        this.act("rateDown");
        break;
      case "Equal":
        this.act("rateUp");
        break;
      case "KeyM":
        this.act("marketing");
        break;
      case "Space":
      case "Enter":
      case "KeyN":
        this.act("next");
        break;
      case "KeyR":
        this.restartLevel();
        break;
      default:
        return;
    }
    event.preventDefault();
  }

  private keysBlocked(): boolean {
    return this.shell.isPaused() || this.shell.isDialogOpen() || this.shell.isPassDeviceOpen();
  }

  private act(action: BankUiAction): void {
    if (this.keysBlocked()) return;
    let ok = true;
    if (action === "branch") ok = this.session.openBranch();
    else if (action === "rateUp") ok = this.session.adjustInterest(1);
    else if (action === "rateDown") ok = this.session.adjustInterest(-1);
    else if (action === "marketing") ok = this.session.marketing();
    else this.session.nextDay();
    if (!ok) this.toast(this.session.state.message);
    this.sync(true);
  }

  private runCheat(kind: CheatKind): void {
    this.session.cheat(kind);
    this.sync(true);
    if (this.session.over) this.shell.hideDialog("cheats");
    else this.openCheatDialog();
  }

  /* ------------------------------- lifecycle -------------------------------- */

  private layout(): void {
    if (!this.world) return;
    const width = this.scale.width;
    const height = this.scale.height;
    this.fit = Math.min(width / VIEW_W, height / VIEW_H);
    this.offset = { x: (width - VIEW_W * this.fit) / 2, y: (height - VIEW_H * this.fit) / 2 };
    this.world.setScale(this.fit).setPosition(this.offset.x, this.offset.y);
    this.sync(true);
  }

  private stateSignature(): string {
    const state = this.session.state;
    return [
      this.session.levelIndex,
      state.money,
      state.branches,
      state.interestRate,
      state.reputation,
      state.customers,
      state.day,
      state.message,
      this.session.over ? 1 : 0,
    ].join("|");
  }

  private sync(force = false): void {
    this.updateHud(force);
    const signature = this.stateSignature();
    if (!force && signature === this.renderSignature) return;
    this.renderSignature = signature;
    this.renderAll();
  }

  private updateHud(force = false): void {
    const state = this.session.state;
    const def = this.session.level;
    const signature = [
      this.session.levelIndex,
      state.money,
      state.branches,
      state.interestRate,
      state.reputation,
      state.customers,
      state.day,
      this.session.over ? 1 : 0,
    ].join("|");
    if (!force && signature === this.hudSignature) return;
    this.hudSignature = signature;
    this.shell.setChip(
      "level",
      this.session.endless ? `E${this.session.levelIndex - CAMPAIGN_LEVELS}` : `${this.session.levelIndex}/${CAMPAIGN_LEVELS}`,
    );
    this.shell.setChip("day", `${Math.min(state.day, def.dayLimit)}/${def.dayLimit}`);
    this.shell.setChip("money", formatMoney(state.money));
    this.shell.setChip("target", formatMoney(def.targetMoney));
    this.shell.setChip("branches", String(state.branches));
    this.shell.setChip("customers", String(state.customers));
    this.shell.setChip("rep", `${state.reputation}%`);
    this.shell.setChip("interest", `${state.interestRate}%`);
  }

  /* --------------------------------- result --------------------------------- */

  private handleResult(result: BankingResult): void {
    this.updateHud(true);
    const finished = this.session.state;
    this.time.delayedCall(350, () => {
      // A restart or level change replaces the state; drop the stale dialog.
      if (this.session.state !== finished) return;
      const title = result.won
        ? result.cheated
          ? "Target reached (assisted)"
          : "Level complete!"
        : "Level failed";
      const why = result.won
        ? `Wealth target reached with ${formatMoney(result.money)}.`
        : result.reason === "bankrupt"
          ? "The bank ran out of money."
          : "The day limit ran out before the target was reached.";
      const stats =
        `${formatMoney(result.money)} / ${formatMoney(result.target)} · day ${result.day}/${result.dayLimit} · ` +
        `${result.branches} branches · ${result.customers} customers · reputation ${result.reputation}%.`;
      const note = result.cheated
        ? "Cheats were used: progress was not saved."
        : result.won
          ? result.bestNew
            ? "Progress saved - new best wealth!"
            : "Progress saved."
          : "Retry the level to try again.";
      const actions: Array<{ label: string; variant?: "primary"; onClick: () => void }> =
        result.won && !result.cheated
          ? [
              { label: "Replay", onClick: () => this.restartLevel() },
              {
                label: result.endless ? "Next endless" : "Next level",
                variant: "primary",
                onClick: () => this.nextLevel(),
              },
            ]
          : [{ label: "Retry", variant: "primary", onClick: () => this.restartLevel() }];
      this.shell.showDialog("result", {
        title,
        body: h("div", {}, h("p", { text: why }), h("p", { text: stats }), h("p", { text: note })),
        actions,
      });
    });
  }

  /* -------------------------------- rendering -------------------------------- */

  private renderAll(): void {
    if (!this.world) return;
    this.world.removeAll(true);
    const g = this.add.graphics();
    this.world.add(g);
    this.drawBackground(g);
    this.drawHeader();
    this.drawBranches(g, this.session.state);
    this.drawBankPanel(g, this.session.state);
    this.drawCampaignPanel(g);
    this.drawMessage();
    this.drawHint();
    this.drawButtons(g);
  }

  private drawBackground(g: Phaser.GameObjects.Graphics): void {
    g.fillStyle(CANVAS_BG, 1);
    g.fillRect(0, 0, VIEW_W, VIEW_H);
    g.lineStyle(1, CANVAS_GRID, 0.7);
    for (let x = 0; x < VIEW_W; x += 40) g.lineBetween(x, 0, x, VIEW_H);
    for (let y = 0; y < VIEW_H; y += 40) g.lineBetween(0, y, VIEW_W, y);
  }

  private drawHeader(): void {
    const def = this.session.level;
    const state = this.session.state;
    this.label(20, 14, `LEVEL ${def.id}${this.session.endless ? " · ENDLESS" : ""} · ${ellipsize(def.name, 46)}`, 17, TEXT);
    this.label(
      VIEW_W - 20,
      18,
      `Target ${formatMoney(def.targetMoney)} · Day ${Math.min(state.day, def.dayLimit)}/${def.dayLimit}`,
      12,
      MUTED,
      1,
      0,
    );
  }

  private drawBranches(g: Phaser.GameObjects.Graphics, state: BankState): void {
    const cell = 60;
    const size = 30;
    const maxCols = Math.floor((VIEW_W - 80) / cell);
    const maxVisible = maxCols * 3;
    const visible = Math.min(state.branches, maxVisible);
    for (let i = 0; i < visible; i += 1) {
      const col = i % maxCols;
      const row = Math.floor(i / maxCols);
      const x = 40 + col * cell;
      const y = 58 + row * 58;
      g.fillStyle(BRANCH_BODY, 1);
      g.fillRect(x, y, size, size);
      g.fillStyle(BRANCH_ROOF, 1);
      g.fillTriangle(x - 5, y, x + size / 2, y - 14, x + size + 5, y);
      g.fillStyle(BRANCH_DOOR, 1);
      g.fillRect(x + 10, y + 15, 10, 15);
    }
    if (state.branches > visible) {
      this.label(40, 58 + 3 * 58 - 6, `+${state.branches - visible} more branches`, 11, MUTED);
    }
  }

  private drawBankPanel(g: Phaser.GameObjects.Graphics, state: BankState): void {
    const params = levelParams(this.session.level);
    const cost = Math.round(state.branches * OPERATING_COST_PER_BRANCH * params.costMul);
    const margin = marginPerCustomer(state.interestRate, params);
    const capacity = state.branches * BRANCH_CAPACITY;

    g.fillStyle(PANEL, 0.92);
    g.fillRoundedRect(20, 248, 450, 112, 8);
    g.lineStyle(1, EDGE, 1);
    g.strokeRoundedRect(20, 248, 450, 112, 8);

    this.label(34, 256, "BANK NETWORK", 10, MUTED);
    this.label(34, 278, `Branches ${state.branches}`, 14, TEXT);
    this.label(250, 278, `Customers ${state.customers}/${capacity}`, 14, TEXT);
    this.label(34, 304, `Reputation ${state.reputation}%`, 14, TEXT);
    this.label(250, 304, `Deposit rate ${state.interestRate}%`, 14, TEXT);
    this.label(34, 330, `Operating ${formatMoney(cost)}/day`, 11, MUTED);
    this.label(250, 330, `Margin ${formatMoney(margin)}/customer`, 11, MUTED);
  }

  private drawCampaignPanel(g: Phaser.GameObjects.Graphics): void {
    const def = this.session.level;
    const state = this.session.state;
    const x = 490;
    const y = 248;
    const width = 450;
    const height = 112;

    g.fillStyle(PANEL, 0.92);
    g.fillRoundedRect(x, y, width, height, 8);
    g.lineStyle(1, EDGE, 1);
    g.strokeRoundedRect(x, y, width, height, 8);

    this.label(x + 14, y + 8, `CAMPAIGN · ${def.endless ? "ENDLESS" : "100 LEVELS"}`, 10, MUTED);
    this.label(x + 14, y + 24, ellipsize(def.name, 52), 15, TEXT);
    this.label(
      x + 14,
      y + 50,
      `Wealth ${formatMoney(state.money)} / ${formatMoney(def.targetMoney)}`,
      13,
      TEXT,
    );

    const moneyPct = clamp(state.money / def.targetMoney, 0, 1);
    const dayPct = clamp((state.day - 1) / def.dayLimit, 0, 1);
    g.fillStyle(0xffffff, 0.15);
    g.fillRect(x + 14, y + 72, width - 28, 10);
    g.fillStyle(SUCCESS_HEX, 1);
    g.fillRect(x + 14, y + 72, (width - 28) * moneyPct, 10);
    g.fillStyle(WARN_HEX, 0.9);
    g.fillRect(x + 14, y + 85, (width - 28) * dayPct, 4);

    const best = this.session.best;
    this.label(x + 14, y + 94, `Best ${best === null ? "—" : formatMoney(best)}`, 10, MUTED);
    this.label(
      x + width - 14,
      y + 94,
      `Day ${Math.min(state.day, def.dayLimit)}/${def.dayLimit}`,
      10,
      MUTED,
      1,
      0,
    );
  }

  private drawMessage(): void {
    this.label(VIEW_W / 2, 372, this.session.state.message, 13, TEXT, 0.5, 0).setWordWrapWidth(900);
  }

  private drawHint(): void {
    this.label(
      VIEW_W / 2,
      446,
      "B branch · -/+ rate · M marketing · Space/Enter next day · R restart · H help · C cheats",
      11,
      MUTED,
      0.5,
      0,
    );
  }

  private drawButtons(g: Phaser.GameObjects.Graphics): void {
    const specs = this.buttonSpecs();
    const margin = 14;
    const gap = 8;
    const width = (VIEW_W - margin * 2 - gap * (specs.length - 1)) / specs.length;
    const top = 476;
    const height = 46;

    specs.forEach((spec, index) => {
      const x = margin + index * (width + gap);
      const fill = spec.primary ? 0x1d4ed8 : spec.enabled ? PANEL : 0x1f2937;
      g.fillStyle(fill, spec.enabled || spec.primary ? 1 : 0.6);
      g.fillRoundedRect(x, top, width, height, 6);
      g.lineStyle(1, spec.primary ? 0x60a5fa : spec.enabled ? EDGE : 0x374151, 1);
      g.strokeRoundedRect(x, top, width, height, 6);

      const titleColor = spec.primary ? WHITE : spec.enabled ? TEXT : MUTED;
      this.label(x + width / 2, top + 9, spec.title, 11, titleColor, 0.5, 0);
      this.label(
        x + width / 2,
        top + 26,
        spec.detail,
        10,
        spec.primary ? "#dbeafe" : spec.enabled ? ACCENT : MUTED,
        0.5,
        0,
      );

      const zone = this.add.zone(x + width / 2, top + height / 2, width, height).setInteractive({ useHandCursor: true });
      zone.on("pointerdown", spec.onClick);
      this.world?.add(zone);
    });
  }

  private buttonSpecs(): ButtonSpec[] {
    const state = this.session.state;
    const def = this.session.level;
    const over = this.session.over;
    return [
      {
        id: "branch",
        title: "OPEN BRANCH",
        detail: formatMoney(BRANCH_COST),
        enabled: !over,
        primary: false,
        onClick: () => this.act("branch"),
      },
      {
        id: "rate-down",
        title: "RATE -1",
        detail: `now ${state.interestRate}%`,
        enabled: !over,
        primary: false,
        onClick: () => this.act("rateDown"),
      },
      {
        id: "rate-up",
        title: "RATE +1",
        detail: `now ${state.interestRate}%`,
        enabled: !over,
        primary: false,
        onClick: () => this.act("rateUp"),
      },
      {
        id: "marketing",
        title: "MARKETING",
        detail: formatMoney(MARKETING_COST),
        enabled: !over,
        primary: false,
        onClick: () => this.act("marketing"),
      },
      {
        id: "next",
        title: "NEXT DAY",
        detail: `day ${Math.min(state.day, def.dayLimit)}/${def.dayLimit}`,
        enabled: !over,
        primary: true,
        onClick: () => this.act("next"),
      },
    ];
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
        fontSize: `${size}px`,
        color,
        fontStyle: "bold",
      })
      .setOrigin(originX, originY);
    this.world?.add(node);
    return node;
  }

  private toast(message: string): void {
    this.toastTimer?.remove(false);
    this.toastTimer = null;
    if (!this.toastText) {
      this.toastText = this.add
        .text(0, 0, "", {
          fontFamily: UI_FONT,
          fontSize: "12px",
          color: WHITE,
          backgroundColor: INK,
          padding: { left: 12, right: 12, top: 6, bottom: 6 },
        })
        .setOrigin(0.5)
        .setDepth(30);
    }
    this.toastText.setText(message).setVisible(true).setAlpha(1);
    this.toastText.setPosition(this.scale.width / 2, this.scale.height - 18);
    this.toastTimer = this.time.delayedCall(2200, () => {
      this.toastTimer = null;
      this.toastText?.setVisible(false);
    });
  }
}
