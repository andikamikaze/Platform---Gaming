/*
 * Phaser view for Risk. Rules and state live in logic.ts/session.ts; this
 * file draws the world map in a silver OS 9x window and turns territory taps
 * plus the staged bottom panel (reinforce, card trading, battles, move-in
 * and fortify) into session actions.
 */
import Phaser from "phaser";
import { MIX, VGA, bevelRect, hardShadow, hex, pixelRect, pixelTextStyle, wellRect } from "../../engine/pixel";
import type { DialogAction, GameShell } from "../../shell/GameShell";
import {
  TERRITORIES,
  territoryById,
  tradeInValue,
  type Territory,
} from "./logic";
import { RiskSession, type SetupKind } from "./session";

const DESKTOP = VGA.teal;
const CHROME = VGA.silver;
const TITLE = VGA.navy;
const INK = VGA.black;

const SEAT_COLORS = [VGA.red, VGA.blue, VGA.green, 0xd26900] as const;
const NEUTRAL_COLOR = 0x8a8f98;

export interface RiskHooks {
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

export class RiskScene extends Phaser.Scene {
  private readonly shell: GameShell;
  private readonly hooks: RiskHooks;
  readonly session: RiskSession;

  private layer: Phaser.GameObjects.Container | null = null;
  private destroyed = false;
  private created = false;
  private botTimer: Phaser.Time.TimerEvent | null = null;
  private resultTimer: Phaser.Time.TimerEvent | null = null;
  private selFrom: string | null = null;
  private selTo: string | null = null;
  private diceCount = 3;
  private moveInCount: number | null = null;
  private fortifyCount: number | null = null;
  private tradeOpen = false;
  private readonly tradeSelected = new Set<string>();
  private passShieldOpen = false;

  constructor(shell: GameShell, hooks: RiskHooks) {
    super("risk");
    this.shell = shell;
    this.hooks = hooks;
    this.session = new RiskSession({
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
    if (this.shell.consumePress(0, "done")) this.primaryAction();
    if (this.shell.consumePress(0, "hint")) this.showHint();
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

  /** Pause menu: abandon the current match and start a fresh default game. */
  newGame(): void {
    for (const name of ["result", "help", "cheats"]) this.shell.hideDialog(name);
    this.setupGame("vsBot", 3);
  }

  setupGame(kind: SetupKind, seatCount: number): void {
    this.cancelTimers();
    this.resetTransient();
    this.session.setup(kind, seatCount);
    if (this.created && !this.destroyed) {
      this.layout();
      this.refreshHud();
      this.maybeScheduleBot();
    }
  }

  private resetTransient(): void {
    this.selFrom = null;
    this.selTo = null;
    this.diceCount = 3;
    this.moveInCount = null;
    this.fortifyCount = null;
    this.tradeOpen = false;
    this.tradeSelected.clear();
    this.passShieldOpen = false;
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
    this.addText(winX + 10, winY + 6, "RISK", 14, hex(VGA.white), true);
    const turnSeat = this.session.current;
    this.addText(
      winX + winW - 10,
      winY + 6,
      this.session.over ? "WORLD CONQUERED" : turnSeat ? `${turnSeat.name.toUpperCase()} TO PLAY` : "",
      12,
      hex(VGA.yellow),
      true,
      1,
    );
    const standings = this.session.seats
      .map((s, i) => `${s.name} ${this.session.ownedTerritories(i).length}t${s.eliminated ? " OUT" : ""}`)
      .join("  |  ");
    this.addText(winX + 10, winY + 32, standings, 12, hex(INK), true);

    const panelH = 214;
    const panelY = winY + winH - panelH - 6;
    const boardX = winX + 8;
    const boardY = winY + 50;
    const boardW = winW - 16;
    const boardH = panelY - boardY - 8;
    wellRect(g, boardX, boardY, boardW, boardH, 0x9fd8e8);

    const scale = Math.min(boardW / 104, boardH / 74);
    const originX = boardX + (boardW - 100 * scale) / 2;
    const originY = boardY + (boardH - 70 * scale) / 2;
    const toPx = (t: Territory): readonly [number, number] => [
      originX + t.x * scale,
      originY + t.y * scale,
    ];
    const radius = Math.max(9, Math.min(17, scale * 1.7));

    // Adjacency links (drawn once per pair).
    const drawn = new Set<string>();
    g.lineStyle(1, INK, 0.35);
    for (const territory of TERRITORIES) {
      for (const neighbourId of territory.adjacent) {
        const key = [territory.id, neighbourId].sort().join("|");
        if (drawn.has(key)) continue;
        drawn.add(key);
        const a = toPx(territory);
        const b = toPx(territoryById(neighbourId));
        g.lineBetween(a[0], a[1], b[0], b[1]);
      }
    }

    const legalTargets = this.legalTargets();
    for (const territory of TERRITORIES) {
      const [cx, cy] = toPx(territory);
      const owner = this.session.ownerOf(territory.id);
      const fill = owner === -1 ? NEUTRAL_COLOR : (SEAT_COLORS[owner] ?? VGA.red);
      const selected = this.selFrom === territory.id || this.selTo === territory.id;
      g.fillStyle(INK, 1);
      g.fillRect(Math.round(cx - radius - 1), Math.round(cy - radius - 1), radius * 2 + 2, radius * 2 + 2);
      g.fillStyle(fill, 1);
      g.fillRect(Math.round(cx - radius), Math.round(cy - radius), radius * 2, radius * 2);
      if (legalTargets.has(territory.id)) {
        g.lineStyle(2, VGA.yellow, 1);
        g.strokeRect(cx - radius - 2, cy - radius - 2, radius * 2 + 4, radius * 2 + 4);
      }
      if (selected) {
        g.lineStyle(2, VGA.white, 1);
        g.strokeRect(cx - radius - 3, cy - radius - 3, radius * 2 + 6, radius * 2 + 6);
      }
      this.addText(cx, cy - 6, String(this.session.armiesOf(territory.id)), 14, hex(owner === 3 || owner === -1 ? INK : VGA.white), true, 0.5);
      // Names only when the map scale leaves room for them; the bottom
      // panel always spells out the selected territories.
      if (scale >= 6.5) {
        this.addText(cx, cy + radius + 1, territory.name, 12, hex(INK), true, 0.5);
      }
      const zone = this.add
        .rectangle(cx, cy, Math.max(30, radius * 2 + 8), Math.max(30, radius * 2 + 8), VGA.black, 0.001)
        .setDepth(5)
        .setInteractive({ useHandCursor: true });
      zone.on("pointerdown", () => this.onTerritoryTap(territory.id));
      this.layer.add(zone);
    }

    this.drawPanel(g, winX + 8, panelY, winW - 16, panelH);
  }

  private legalTargets(): Set<string> {
    const session = this.session;
    const result = new Set<string>();
    if (!this.canHumanAct()) return result;
    if (session.phase === "reinforce") {
      if (session.mustTradeFirst) return result;
      for (const id of session.ownedTerritories(session.turn)) result.add(id);
      return result;
    }
    if (session.phase === "attack") {
      if (!this.selFrom) {
        for (const id of session.ownedTerritories(session.turn)) {
          if (session.armiesOf(id) >= 2) result.add(id);
        }
      } else {
        for (const next of territoryById(this.selFrom).adjacent) {
          if (session.ownerOf(next) !== session.turn) result.add(next);
        }
      }
      return result;
    }
    if (session.phase === "fortify") {
      if (!this.selFrom) {
        for (const id of session.ownedTerritories(session.turn)) {
          if (session.armiesOf(id) >= 2) result.add(id);
        }
      } else {
        for (const id of session.ownedTerritories(session.turn)) {
          if (id !== this.selFrom) result.add(id);
        }
      }
      return result;
    }
    return result;
  }

  /* ---------------------------------- panel --------------------------------- */

  private drawPanel(g: Phaser.GameObjects.Graphics, x: number, y: number, w: number, h: number): void {
    bevelRect(g, x, y, w, h, { fill: MIX.silverLight });
    const session = this.session;
    const msg = this.add
      .text(x + 10, y + 6, session.message, {
        ...pixelTextStyle(12, hex(INK)),
        wordWrap: { width: w - 20, useAdvancedWrap: true },
      })
      .setDepth(2);
    this.layer?.add(msg);

    const seat = session.current;
    const mine = seat?.kind === "human" && !this.isFrozen() && !session.over;
    const by = y + 40;

    if (this.tradeOpen || session.pendingForcedTrades > 0 || session.mustTradeFirst) {
      if (mine || session.pendingForcedTrades > 0) {
        this.drawCardTrade(g, x + 8, by + 4, w - 16, h - 52);
        return;
      }
    }
    if (seat?.kind === "bot") {
      this.addText(x + 10, by + 8, `${seat.name} is playing...`, 14, hex(MIX.inkMuted), true);
      this.drawHandLine(g, x + 10, by + 34, seat);
      return;
    }
    if (!mine) return;

    if (session.phase === "reinforce") {
      this.addText(x + 10, by, `Place ${session.reinforcementsLeft} armies (tap your territories)`, 12, hex(INK), true);
      const buttons: ButtonSpec[] = [
        { label: "Trade cards", x: x + 8, y: by + 34, w: 150, h: 38, onClick: () => { if ((seat?.hand.length ?? 0) >= 3) { this.tradeOpen = true; this.layout(); } } },
        { label: "Done placing", x: x + w - 168, y: by + 34, w: 160, h: 38, primary: session.reinforcementsLeft === 0 && !session.mustTradeFirst, onClick: () => this.decide(() => session.finishReinforce()) },
      ];
      this.drawButtons(g, buttons);
      this.drawHandLine(g, x + 10, by + 84, seat as (typeof session.seats)[number]);
      return;
    }

    if (session.phase === "attack") {
      if (session.pendingMoveIn) {
        this.drawMoveIn(g, x + 8, by + 4, w - 16);
        return;
      }
      const last = session.lastBattle;
      if (last) {
        this.addText(
          x + 10,
          by,
          `Last: ${last.attackerDice.join(",")} vs ${last.defenderDice.join(",")} - lost ${last.attackerLosses}/${last.defenderLosses}${last.conquered ? " CONQUERED" : ""}`,
          12,
          hex(INK),
          true,
        );
      }
      if (this.selFrom && this.selTo) {
        const fromArmies = session.armiesOf(this.selFrom);
        const maxDice = Math.min(3, fromArmies - 1);
        this.diceCount = Math.max(1, Math.min(this.diceCount, maxDice));
        this.addText(
          x + 10,
          by + 20,
          `${territoryById(this.selFrom).name} (${fromArmies}) -> ${territoryById(this.selTo).name} (${session.armiesOf(this.selTo)})`,
          12,
          hex(INK),
          true,
        );
        this.drawButtons(g, [
          ...[1, 2, 3].map((n): ButtonSpec => ({
            label: `${n} dice`,
            x: x + 8 + (n - 1) * 92,
            y: by + 44,
            w: 84,
            h: 34,
            primary: this.diceCount === n && n <= maxDice,
            onClick: () => { this.diceCount = n; this.layout(); },
          })),
          { label: "ATTACK", x: x + 292, y: by + 44, w: 110, h: 34, primary: true, onClick: () => this.decide(() => session.battle(this.selFrom as string, this.selTo as string, this.diceCount)) },
          { label: "BLITZ", x: x + 410, y: by + 44, w: 100, h: 34, onClick: () => this.decide(() => session.blitz(this.selFrom as string, this.selTo as string)) },
        ]);
      } else {
        this.addText(x + 10, by + 20, this.selFrom ? "Now tap a neighbouring enemy territory." : "Tap one of your territories with 2+ armies.", 12, hex(INK), true);
      }
      this.drawButtons(g, [
        { label: "End attack", x: x + w - 168, y: by + 92, w: 160, h: 38, primary: !this.selFrom, onClick: () => this.decide(() => session.endAttack()) },
      ]);
      this.drawHandLine(g, x + 10, by + 92, seat as (typeof session.seats)[number]);
      return;
    }

    if (session.phase === "fortify") {
      if (session.fortifyUsed) {
        this.addText(x + 10, by, "Fortified. End your turn!", 12, hex(INK), true);
        this.drawButtons(g, [
          { label: "END TURN", x: x + 8, y: by + 34, w: 170, h: 42, primary: true, onClick: () => this.decide(() => session.endTurn()) },
        ]);
        return;
      }
      if (this.selFrom && this.selTo) {
        const movable = session.armiesOf(this.selFrom) - 1;
        if (this.fortifyCount === null || this.fortifyCount > movable) this.fortifyCount = movable;
        this.addText(x + 10, by, `Move ${this.fortifyCount} armies ${territoryById(this.selFrom).name} -> ${territoryById(this.selTo).name}`, 12, hex(INK), true);
        this.drawButtons(g, [
          { label: "-", x: x + 8, y: by + 34, w: 48, h: 38, onClick: () => { this.fortifyCount = Math.max(1, (this.fortifyCount ?? 1) - 1); this.layout(); } },
          { label: `${this.fortifyCount}`, x: x + 64, y: by + 34, w: 64, h: 38, onClick: () => { this.fortifyCount = movable; this.layout(); } },
          { label: "+", x: x + 136, y: by + 34, w: 48, h: 38, onClick: () => { this.fortifyCount = Math.min(movable, (this.fortifyCount ?? 1) + 1); this.layout(); } },
          { label: "FORTIFY", x: x + 200, y: by + 34, w: 150, h: 38, primary: true, onClick: () => this.decide(() => session.fortify(this.selFrom as string, this.selTo as string, this.fortifyCount ?? 1)) },
        ]);
      } else {
        this.addText(x + 10, by, this.selFrom ? "Tap a connected own territory as destination." : "Tap a territory with 2+ armies to fortify from.", 12, hex(INK), true);
      }
      this.drawButtons(g, [
        { label: "Skip - end turn", x: x + w - 196, y: by + 84, w: 188, h: 38, onClick: () => this.decide(() => session.endTurn()) },
      ]);
      return;
    }
    void h;
  }

  private drawHandLine(g: Phaser.GameObjects.Graphics, x: number, y: number, seat: (typeof this.session.seats)[number]): void {
    void g;
    const names = seat.hand
      .map((id) => {
        const card = this.session.cardById.get(id);
        return card?.territoryId ? territoryById(card.territoryId).name : "Wild";
      })
      .join(", ");
    this.addText(x, y, names ? `Cards: ${names}` : "No territory cards.", 12, hex(MIX.inkMuted), false);
  }

  private drawMoveIn(g: Phaser.GameObjects.Graphics, x: number, y: number, w: number): void {
    const pending = this.session.pendingMoveIn;
    if (!pending) return;
    const movable = this.session.armiesOf(pending.from) - 1;
    if (this.moveInCount === null) this.moveInCount = Math.min(movable, pending.min);
    this.moveInCount = Math.max(pending.min, Math.min(movable, this.moveInCount));
    this.addText(
      x + 2,
      y,
      `Conquered ${territoryById(pending.to).name}! Move at least ${pending.min} armies in:`,
      12,
      hex(INK),
      true,
    );
    this.drawButtons(g, [
      { label: "-", x, y: y + 24, w: 52, h: 38, onClick: () => { this.moveInCount = Math.max(pending.min, (this.moveInCount ?? pending.min) - 1); this.layout(); } },
      { label: `${this.moveInCount}`, x: x + 60, y: y + 24, w: 70, h: 38, onClick: () => { this.moveInCount = movable; this.layout(); } },
      { label: "+", x: x + 138, y: y + 24, w: 52, h: 38, onClick: () => { this.moveInCount = Math.min(movable, (this.moveInCount ?? pending.min) + 1); this.layout(); } },
      { label: "MOVE IN", x: x + 206, y: y + 24, w: 150, h: 38, primary: true, onClick: () => this.decide(() => { if (this.session.moveIn(this.moveInCount ?? pending.min)) this.moveInCount = null; }) },
    ]);
    void w;
    void g;
    // g is used by drawButtons via closure parameter below.
  }

  private drawCardTrade(g: Phaser.GameObjects.Graphics, x: number, y: number, w: number, h: number): void {
    const session = this.session;
    const seat = session.current;
    if (!seat) return;
    const forced = session.pendingForcedTrades > 0 || session.mustTradeFirst;
    const nextValue = tradeInValue(session.setsTraded + 1);
    this.addText(
      x + 2,
      y,
      `${seat.name}: trade a set for ${nextValue} armies (tap 3 cards)${forced ? " - REQUIRED" : ""}`,
      12,
      hex(forced ? VGA.maroon : INK),
      true,
    );
    const cards = session.cardsOf(seat);
    const bw = Math.floor((w - 16) / 5);
    cards.forEach((card, i) => {
      const bx = x + (i % 5) * (bw + 8);
      const by = y + 24 + Math.floor(i / 5) * 34;
      const selected = this.tradeSelected.has(card.id);
      bevelRect(g, bx, by, bw, 28, { fill: selected ? TITLE : CHROME });
      const label = card.territoryId ? territoryById(card.territoryId).name : "Wild";
      this.addText(bx + bw / 2, by + 8, `${label} ${card.icon[0]?.toUpperCase()}`, 12, hex(selected ? VGA.white : INK), true, 0.5);
      const zone = this.add.rectangle(bx, by, bw, 28, VGA.black, 0.001).setOrigin(0, 0).setInteractive({ useHandCursor: true });
      zone.on("pointerdown", () => {
        if (this.tradeSelected.has(card.id)) this.tradeSelected.delete(card.id);
        else if (this.tradeSelected.size < 3) this.tradeSelected.add(card.id);
        this.layout();
      });
      this.layer?.add(zone);
    });
    const ready = this.tradeSelected.size === 3;
    this.drawButtons(g, [
      {
        label: ready ? "TRADE SET" : `Pick ${3 - this.tradeSelected.size} more`,
        x,
        y: y + h - 42,
        w: 180,
        h: 36,
        primary: ready,
        onClick: () => {
          if (!ready) return;
          const ids = [...this.tradeSelected];
          this.tradeSelected.clear();
          this.decide(() => {
            session.tradeCards(ids);
            if (!session.mustTradeFirst && session.pendingForcedTrades <= 0) this.tradeOpen = false;
          });
        },
      },
      ...(forced
        ? []
        : [
            {
              label: "Close",
              x: x + 192,
              y: y + h - 42,
              w: 120,
              h: 36,
              onClick: () => { this.tradeOpen = false; this.tradeSelected.clear(); this.layout(); },
            } satisfies ButtonSpec,
          ]),
    ]);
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
      this.primaryAction();
    });
    keyboard.on("keydown-ESC", () => {
      this.selFrom = null;
      this.selTo = null;
      this.tradeOpen = false;
      this.tradeSelected.clear();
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
    this.shell.consumePress(0, "done");
    this.shell.consumePress(0, "hint");
  }

  private isFrozen(): boolean {
    return this.shell.isPaused() || this.shell.isDialogOpen() || this.passShieldOpen;
  }

  private canHumanAct(): boolean {
    return !this.session.over && !this.isFrozen() && this.session.current?.kind === "human";
  }

  private primaryAction(): void {
    if (!this.canHumanAct()) return;
    const session = this.session;
    if (session.phase === "reinforce") this.decide(() => session.finishReinforce());
    else if (session.phase === "attack" && !session.pendingMoveIn) this.decide(() => session.endAttack());
    else if (session.phase === "fortify") this.decide(() => session.endTurn());
  }

  private onTerritoryTap(territoryId: string): void {
    if (!this.canHumanAct() || this.tradeOpen || this.session.mustTradeFirst || this.session.pendingForcedTrades > 0) return;
    const session = this.session;
    if (session.phase === "reinforce") {
      this.decide(() => session.placeArmies(territoryId, 1));
      return;
    }
    if (session.phase === "attack") {
      if (session.pendingMoveIn) return;
      if (!this.selFrom) {
        if (session.ownerOf(territoryId) === session.turn && session.armiesOf(territoryId) >= 2) {
          this.selFrom = territoryId;
          this.diceCount = Math.min(3, session.armiesOf(territoryId) - 1);
          this.layout();
        }
        return;
      }
      if (territoryId === this.selFrom) {
        this.selFrom = null;
        this.layout();
        return;
      }
      if (session.ownerOf(territoryId) !== session.turn && territoryById(this.selFrom).adjacent.includes(territoryId)) {
        this.selTo = territoryId;
        this.layout();
      }
      return;
    }
    if (session.phase === "fortify") {
      if (session.fortifyUsed) return;
      if (!this.selFrom) {
        if (session.ownerOf(territoryId) === session.turn && session.armiesOf(territoryId) >= 2) {
          this.selFrom = territoryId;
          this.layout();
        }
        return;
      }
      if (territoryId === this.selFrom) {
        this.selFrom = null;
        this.fortifyCount = null;
        this.layout();
        return;
      }
      if (session.ownerOf(territoryId) === session.turn) {
        this.selTo = territoryId;
        this.fortifyCount = null;
        this.layout();
      }
    }
  }

  private showHint(): void {
    if (!this.canHumanAct()) return;
    const session = this.session;
    const seat = session.current;
    if (!seat) return;
    const owned = session.ownedTerritories(session.turn);
    let best: string | null = null;
    let bestCount = -1;
    for (const continent of ["north-america", "south-america", "europe", "africa", "asia", "oceania"] as const) {
      const territories = TERRITORIES.filter((t) => t.continent === continent);
      const count = territories.filter((t) => owned.includes(t.id)).length;
      if (count > bestCount) {
        bestCount = count;
        best = continent;
      }
    }
    session.message = `${seat.name}: closest continent is ${best} (${bestCount} held). Border territories need troops!`;
    this.layout();
  }

  private decide(run: () => void): void {
    const beforeTurn = this.session.turn;
    const beforePhase = this.session.phase;
    run();
    if (this.session.turn !== beforeTurn || this.session.phase !== beforePhase) {
      this.selFrom = null;
      this.selTo = null;
      this.moveInCount = null;
      this.fortifyCount = null;
    }
    void beforePhase;
    this.layout();
    this.refreshHud();
    this.afterTurnChange(beforeTurn);
    this.maybeScheduleBot();
  }

  private afterTurnChange(beforeTurn: number): void {
    const session = this.session;
    if (session.setupKind !== "pass" || session.over) return;
    if (session.turn === beforeTurn) return;
    const next = session.current;
    if (!next || next.kind !== "human") return;
    this.passShieldOpen = true;
    this.shell.passTurn(next.name, () => {
      this.passShieldOpen = false;
      this.layout();
      this.maybeScheduleBot();
    });
  }

  /* ---------------------------------- bot ---------------------------------- */

  private maybeScheduleBot(): void {
    this.cancelBot();
    if (this.destroyed || !this.created || this.session.over || this.isFrozen()) return;
    if (this.session.current?.kind !== "bot") return;
    this.botTimer = this.time.delayedCall(620, () => {
      if (this.destroyed) return;
      if (this.isFrozen()) {
        this.maybeScheduleBot();
        return;
      }
      const beforeTurn = this.session.turn;
      if (this.session.botStep()) {
        this.layout();
        this.refreshHud();
        this.afterTurnChange(beforeTurn);
        this.maybeScheduleBot();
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
    const myArmies = me
      ? session.ownedTerritories(0).reduce((sum, id) => sum + session.armiesOf(id), 0)
      : 0;
    this.shell.setChip("turn", session.over ? "Over" : (session.current?.name ?? "-"));
    this.shell.setChip("terr", me ? String(session.ownedTerritories(0).length) : "-");
    this.shell.setChip("armies", String(myArmies));
    this.shell.setChip("cards", me ? String(me.hand.length) : "-");
    this.shell.setChip("sets", String(session.setsTraded));
  }

  private handleResult(): void {
    this.refreshHud();
    this.cancelTimers();
    this.resultTimer = this.time.delayedCall(600, () => {
      if (this.destroyed) return;
      const session = this.session;
      const winnerSeat = session.winner !== null ? session.seats[session.winner] : null;
      const actions: DialogAction[] = [
        { label: "Play again", variant: "primary", onClick: () => this.restartLevel() },
        { label: "Close" },
      ];
      this.shell.showDialog("result", {
        title:
          session.setupKind === "vsBot"
            ? session.winner === 0
              ? "You conquer the world!"
              : "Bot conquers the world"
            : `${winnerSeat?.name ?? "Someone"} conquers the world!`,
        body: "World domination achieved. Well played, commander!",
        actions,
      });
    });
  }

  private shutdown(): void {
    this.destroyed = true;
    this.cancelTimers();
    this.scale.off("resize", this.layout, this);
  }
}
