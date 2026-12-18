/*
 * Phaser view for Ticket to Ride. Rules and state live in
 * logic.ts/session.ts; this file draws the USA route map in a silver OS 9x
 * window, the face-up train cards and hand counts, ticket offers, and turns
 * pointer, keyboard and touch-pad input into the three turn actions.
 */
import Phaser from "phaser";
import { MIX, VGA, bevelRect, hardShadow, hex, pixelRect, pixelTextStyle, wellRect } from "../../engine/pixel";
import type { DialogAction, GameShell } from "../../shell/GameShell";
import {
  CITIES,
  cityById,
  formatTicket,
  planClaim,
  ticketCompleted,
  type CardColor,
  type Route,
} from "./logic";
import { RideSession, type SetupKind } from "./session";

const DESKTOP = VGA.teal;
const CHROME = VGA.silver;
const TITLE = VGA.navy;
const INK = VGA.black;
const PAPER = VGA.white;

const CARD_COLORS: Record<CardColor, number> = {
  red: VGA.red,
  orange: 0xd26900,
  yellow: VGA.yellow,
  green: VGA.green,
  blue: VGA.blue,
  pink: 0xe08bb5,
  black: MIX.deepGray,
  white: VGA.white,
  gray: VGA.silver,
  loco: VGA.yellow,
};

const HAND_COLORS: readonly CardColor[] = [
  "red",
  "orange",
  "yellow",
  "green",
  "blue",
  "pink",
  "black",
  "white",
  "loco",
];
const SEAT_COLORS = [VGA.red, VGA.blue, VGA.green, 0xd26900] as const;

export interface RideHooks {
  onHelp: () => void;
  onCheats: () => void;
}

type ActionMode = "draw" | "claim" | "tickets";

interface ButtonSpec {
  label: string;
  x: number;
  y: number;
  w: number;
  h: number;
  primary?: boolean;
  onClick: () => void;
}

export class TicketRideScene extends Phaser.Scene {
  private readonly shell: GameShell;
  private readonly hooks: RideHooks;
  readonly session: RideSession;

  private layer: Phaser.GameObjects.Container | null = null;
  private destroyed = false;
  private created = false;
  private botTimer: Phaser.Time.TimerEvent | null = null;
  private resultTimer: Phaser.Time.TimerEvent | null = null;
  private mode: ActionMode = "draw";
  private selectedRoute: string | null = null;
  private readonly keptTickets = new Set<number>();
  private passShieldOpen = false;

  constructor(shell: GameShell, hooks: RideHooks) {
    super("ticket-to-ride");
    this.shell = shell;
    this.hooks = hooks;
    this.session = new RideSession({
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
    this.syncTicketSelection();
    this.maybeScheduleBot();
  }

  update(): void {
    if (this.shell.consumePress(0, "draw")) this.padDraw();
    if (this.shell.consumePress(0, "claim")) this.padClaim();
    if (this.shell.consumePress(0, "tickets")) this.padTickets();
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
    this.selectedRoute = null;
    this.mode = "draw";
    this.session.restart();
    this.layout();
    this.refreshHud();
    this.syncTicketSelection();
    this.maybeScheduleBot();
  }

  setupGame(kind: SetupKind, seatCount: number): void {
    this.cancelTimers();
    this.selectedRoute = null;
    this.mode = "draw";
    this.session.setup(kind, seatCount);
    if (this.created && !this.destroyed) {
      this.layout();
      this.refreshHud();
      this.syncTicketSelection();
      this.maybeScheduleBot();
    }
  }

  /** Pause menu: start a brand-new match. */
  newGame(): void {
    this.shell.hideDialog("result");
    this.shell.hideDialog("help");
    this.shell.hideDialog("cheats");
    this.cancelTimers();
    this.selectedRoute = null;
    this.mode = "draw";
    this.session.newGame();
    if (this.created && !this.destroyed) {
      this.layout();
      this.refreshHud();
      this.syncTicketSelection();
      this.maybeScheduleBot();
    }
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
    this.addText(winX + 10, winY + 6, "TICKET TO RIDE", 14, hex(VGA.white), true);
    const turnSeat = this.session.seats[this.session.turn];
    this.addText(
      winX + winW - 10,
      winY + 6,
      this.session.over ? "GAME OVER" : turnSeat ? `${turnSeat.name.toUpperCase()} TO PLAY` : "",
      12,
      hex(VGA.yellow),
      true,
      1,
    );

    const standings = this.session.seats
      .map((s) => `${s.name} ${s.routeScore}pts ${s.trainsLeft}t`)
      .join("  |  ");
    this.addText(winX + 10, winY + 32, standings, 12, hex(INK), true);

    const panelH = 190;
    const panelY = winY + winH - panelH - 6;
    const mapX = winX + 8;
    const mapY = winY + 50;
    const mapW = winW - 16;
    const mapH = panelY - mapY - 8;
    wellRect(g, mapX, mapY, mapW, mapH, PAPER);

    const scale = Math.min(mapW / 100, mapH / 70);
    const originX = mapX + (mapW - 100 * scale) / 2;
    const originY = mapY + (mapH - 70 * scale) / 2;
    const point = (cityId: string): readonly [number, number] => {
      const city = cityById(cityId);
      return [originX + city.x * scale, originY + city.y * scale];
    };

    const partnerIds = new Set(
      this.session.routes.filter((r) => r.doubleOf).map((r) => r.doubleOf as string),
    );
    for (const route of this.session.routes) {
      const owner = this.session.claimedBy.get(route.id);
      const [x1, y1] = point(route.from);
      const [x2, y2] = point(route.to);
      const dx = x2 - x1;
      const dy = y2 - y1;
      const len = Math.max(1, Math.hypot(dx, dy));
      const nx = (-dy / len) * (route.doubleOf ? 3 : partnerIds.has(route.id) ? -3 : 0);
      const ny = (dx / len) * (route.doubleOf ? 3 : partnerIds.has(route.id) ? -3 : 0);
      const color = owner !== undefined ? (SEAT_COLORS[owner] ?? VGA.red) : CARD_COLORS[route.color];
      g.lineStyle(owner !== undefined ? 4 : 2, color, 1);
      g.lineBetween(x1 + nx, y1 + ny, x2 + nx, y2 + ny);
      const selected = this.selectedRoute === route.id;
      const seg = owner !== undefined ? 6 : 5;
      for (let s = 0; s < route.length; s += 1) {
        const t = (s + 0.5) / route.length;
        const px = x1 + dx * t + nx;
        const py = y1 + dy * t + ny;
        g.fillStyle(color, 1);
        g.fillRect(Math.round(px - seg / 2), Math.round(py - seg / 2), seg, seg);
        if (selected) {
          g.fillStyle(VGA.yellow, 1);
          g.fillRect(Math.round(px - 1), Math.round(py - 1), 2, 2);
        }
      }
      if (selected) {
        g.lineStyle(2, VGA.yellow, 1);
        g.lineBetween(x1 + nx, y1 + ny, x2 + nx, y2 + ny);
      }
      // Clickable midpoint zone for claiming.
      const mx = (x1 + x2) / 2 + nx;
      const my = (y1 + y2) / 2 + ny;
      const zone = this.add
        .rectangle(mx, my, 34, 20, VGA.black, 0.001)
        .setDepth(5)
        .setInteractive({ useHandCursor: true });
      zone.on("pointerdown", () => this.onRouteTap(route));
      this.layer.add(zone);
    }

    for (const city of CITIES) {
      const [cx, cy] = point(city.id);
      g.fillStyle(INK, 1);
      g.fillRect(Math.round(cx - 5), Math.round(cy - 5), 10, 10);
      g.fillStyle(PAPER, 1);
      g.fillRect(Math.round(cx - 3), Math.round(cy - 3), 6, 6);
      const labelX = Math.min(cx + 6, winX + winW - 90);
      this.addText(labelX, cy - 6, city.name, 12, hex(INK), true);
    }

    this.drawTicketsOverlay(g, mapX + 6, mapY + 6);

    // Bottom panel.
    const panelX = winX + 8;
    const panelW = winW - 16;
    bevelRect(g, panelX, panelY, panelW, panelH, { fill: MIX.silverLight });
    this.drawHandChips(g, panelX + 8, panelY + 8);
    if (!this.selectedRoute) {
      this.drawCardsRow(g, panelX + 8, panelY + 44, panelW);
      this.drawPanelButtons(g, panelX + 8, panelY + panelH - 44, panelW);
    }
    if (this.session.pendingTickets) this.drawTicketOffer(g, panelX + 8, panelY + 40, panelW, panelH - 48);
    if (this.selectedRoute && !this.session.pendingTickets) {
      this.drawClaimConfirm(g, panelX + 8, panelY + 40, panelW);
    }
    const msg = this.add
      .text(panelX + 8, panelY + panelH - 26, this.session.message, {
        ...pixelTextStyle(12, hex(INK)),
        wordWrap: { width: panelW - 16, useAdvancedWrap: true },
      })
      .setDepth(2);
    this.layer.add(msg);
  }

  private drawTicketsOverlay(g: Phaser.GameObjects.Graphics, x: number, y: number): void {
    const seat = this.session.current;
    if (!seat || seat.kind !== "human" || seat.tickets.length === 0) return;
    const lines = seat.tickets.map(
      (ticket) =>
        `${formatTicket(ticket)} ${ticketCompleted(seat.routes, ticket.from, ticket.to) ? "done" : "..."}`,
    );
    const boxW = 230;
    const boxH = 20 + lines.length * 14;
    g.fillStyle(PAPER, 0.92);
    g.fillRect(x, y, boxW, boxH);
    g.lineStyle(1, INK, 1);
    g.strokeRect(x + 0.5, y + 0.5, boxW - 1, boxH - 1);
    lines.forEach((line, i) => {
      this.addText(x + 6, y + 4 + i * 14, line, 12, hex(INK), false);
    });
  }

  private drawHandChips(g: Phaser.GameObjects.Graphics, x: number, y: number): void {
    const seat = this.session.current;
    const showHand = seat?.kind === "human";
    this.addText(x, y - 1, "HAND", 12, hex(INK), true);
    let cx = x + 44;
    for (const color of HAND_COLORS) {
      const count = showHand ? (seat.hand[color] ?? 0) : 0;
      pixelRect(g, cx, y, 26, 18, CARD_COLORS[color]);
      g.lineStyle(1, INK, 1);
      g.strokeRect(cx + 0.5, y + 0.5, 25, 17);
      this.addText(
        cx + 13,
        y + 3,
        showHand ? (color === "loco" ? `L${count}` : String(count)) : "?",
        12,
        hex(color === "yellow" || color === "white" ? INK : VGA.white),
        true,
        0.5,
      );
      cx += 30;
    }
    const trains = seat ? `${seat.name}: ${seat.trainsLeft} trains, ${seat.routeScore} pts` : "";
    this.addText(cx + 8, y + 1, trains, 12, hex(INK), true);
  }

  private drawCardsRow(g: Phaser.GameObjects.Graphics, x: number, y: number, panelW: number): void {
    if (this.session.pendingTickets) return;
    const canDraw = this.canHumanAct() && this.mode === "draw";
    // Blind deck.
    const deckW = 58;
    const deckH = 44;
    hardShadow(g, x, y, deckW, deckH, 2);
    bevelRect(g, x, y, deckW, deckH, { fill: TITLE });
    this.addText(x + deckW / 2, y + 8, "DECK", 12, hex(VGA.white), true, 0.5);
    this.addText(x + deckW / 2, y + 24, String(this.session.deck.length), 12, hex(VGA.yellow), true, 0.5);
    const deckZone = this.add
      .rectangle(x, y, deckW, deckH, VGA.black, 0.001)
      .setOrigin(0, 0)
      .setInteractive({ useHandCursor: true });
    deckZone.on("pointerdown", () => {
      if (canDraw) this.decide(() => this.session.drawCard(true));
      else this.hintSwitchMode("draw");
    });
    this.layer?.add(deckZone);

    const gap = 6;
    const cardW = Math.max(30, Math.floor((panelW - deckW - gap * 6 - 8) / 5));
    const cardH = 44;
    this.session.faceUp.forEach((card, index) => {
      const cx = x + deckW + gap + index * (cardW + gap);
      hardShadow(g, cx, y, cardW, cardH, 2);
      bevelRect(g, cx, y, cardW, cardH, { fill: card ? CARD_COLORS[card] : MIX.deepGray });
      const label = !card ? "-" : card === "loco" ? "LOCO" : card.slice(0, 3).toUpperCase();
      this.addText(
        cx + cardW / 2,
        y + cardH / 2 - 6,
        label,
        12,
        hex(card === "yellow" || card === "white" ? INK : VGA.white),
        true,
        0.5,
      );
      const zone = this.add
        .rectangle(cx, y, cardW, cardH, VGA.black, 0.001)
        .setOrigin(0, 0)
        .setInteractive({ useHandCursor: true });
      zone.on("pointerdown", () => {
        if (canDraw) this.decide(() => this.session.drawCard(false, index));
        else this.hintSwitchMode("draw");
      });
      this.layer?.add(zone);
    });
    void canDraw;
  }

  private drawPanelButtons(g: Phaser.GameObjects.Graphics, x: number, y: number, panelW: number): void {
    if (this.session.pendingTickets) return;
    const seat = this.session.current;
    const mine = seat?.kind === "human" && !this.isFrozen();
    const bw = Math.floor((panelW - 16) / 3);
    const buttons: ButtonSpec[] = [
      {
        label: `Draw (${this.session.drawsLeft} left)`,
        x,
        y,
        w: bw,
        h: 34,
        primary: this.mode === "draw",
        onClick: () => {
          if (mine) this.mode = "draw";
          this.layout();
        },
      },
      {
        label: "Claim route",
        x: x + bw + 8,
        y,
        w: bw,
        h: 34,
        primary: this.mode === "claim",
        onClick: () => {
          if (mine) this.mode = "claim";
          this.layout();
        },
      },
      {
        label: "Tickets",
        x: x + (bw + 8) * 2,
        y,
        w: bw,
        h: 34,
        primary: this.mode === "tickets",
        onClick: () => this.padTickets(),
      },
    ];
    this.drawButtons(g, buttons);
  }

  private drawTicketOffer(g: Phaser.GameObjects.Graphics, x: number, y: number, w: number, h: number): void {
    const pending = this.session.pendingTickets;
    if (!pending) return;
    const seat = this.session.seats[pending.seat];
    wellRect(g, x, y, w, h, PAPER);
    this.addText(
      x + 10,
      y + 6,
      `${seat?.name ?? "Player"}: tap tickets to keep (at least ${pending.minKeep})`,
      12,
      hex(INK),
      true,
    );
    const botTurn = seat?.kind === "bot";
    const bw = Math.floor((w - 28) / 3);
    pending.offer.forEach((ticket, i) => {
      const bx = x + 10 + i * (bw + 8);
      const by = y + 28;
      const kept = this.keptTickets.has(i);
      hardShadow(g, bx, by, bw, 52, 2);
      bevelRect(g, bx, by, bw, 52, { fill: kept ? TITLE : CHROME });
      this.addText(bx + bw / 2, by + 6, `${ticket.points} pts`, 12, hex(kept ? VGA.yellow : INK), true, 0.5);
      this.addText(bx + bw / 2, by + 22, cityById(ticket.from).name, 12, hex(kept ? VGA.white : INK), true, 0.5);
      this.addText(bx + bw / 2, by + 36, cityById(ticket.to).name, 12, hex(kept ? VGA.white : INK), true, 0.5);
      if (!botTurn) {
        const zone = this.add
          .rectangle(bx, by, bw, 52, VGA.black, 0.001)
          .setOrigin(0, 0)
          .setInteractive({ useHandCursor: true });
        zone.on("pointerdown", () => {
          if (this.keptTickets.has(i)) this.keptTickets.delete(i);
          else this.keptTickets.add(i);
          this.layout();
        });
        this.layer?.add(zone);
      }
    });
    const canKeep = !botTurn && this.keptTickets.size >= pending.minKeep;
    const buttons: ButtonSpec[] = [
      {
        label: `Keep ${this.keptTickets.size} selected`,
        x: x + 10,
        y: y + h - 40,
        w: 190,
        h: 32,
        primary: canKeep,
        onClick: () => {
          if (!canKeep) return;
          this.decide(() => {
            const ok = this.session.keepTickets([...this.keptTickets]);
            if (ok) this.syncTicketSelection();
          });
        },
      },
    ];
    this.drawButtons(g, buttons);
  }

  private drawClaimConfirm(g: Phaser.GameObjects.Graphics, x: number, y: number, w: number): void {
    const route = this.session.routes.find((r) => r.id === this.selectedRoute);
    const seat = this.session.current;
    if (!route || !seat) return;
    const plan = planClaim(seat.hand, route);
    const cost = plan
      ? plan.color
        ? `${plan.colorCards} ${plan.color}${plan.locos > 0 ? ` + ${plan.locos} loco` : ""}`
        : `${plan.locos} loco`
      : "cannot afford";
    wellRect(g, x, y, w, 44, PAPER);
    this.addText(
      x + 10,
      y + 6,
      `${cityById(route.from).name} - ${cityById(route.to).name} len ${route.length}: pay ${cost}`,
      12,
      hex(INK),
      true,
    );
    const buttons: ButtonSpec[] = [
      {
        label: "Confirm claim",
        x: x + 10,
        y: y + 9,
        w: 150,
        h: 28,
        primary: plan !== null,
        onClick: () => {
          if (plan) this.decide(() => this.session.claimRoute(route.id));
        },
      },
      { label: "Cancel", x: x + 170, y: y + 9, w: 90, h: 28, onClick: () => {
        this.selectedRoute = null;
        this.layout();
      } },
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
     this.primaryAction();
    });
    keyboard.on("keydown-ENTER", (event: KeyboardEvent) => {
      event.preventDefault();
      this.primaryAction();
    });
    keyboard.on("keydown-ONE", () => {
      this.mode = "draw";
      this.layout();
    });
    keyboard.on("keydown-TWO", () => {
      this.mode = "claim";
      this.layout();
    });
    keyboard.on("keydown-THREE", () => this.padTickets());
    keyboard.on("keydown-ESC", () => {
      this.selectedRoute = null;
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
    for (const control of ["draw", "claim", "tickets", "hint"]) this.shell.consumePress(0, control);
  }

  private isFrozen(): boolean {
    return this.shell.isPaused() || this.shell.isDialogOpen() || this.passShieldOpen;
  }

  private canHumanAct(): boolean {
    return !this.session.over && !this.isFrozen() && this.session.current?.kind === "human";
  }

  private hintSwitchMode(mode: ActionMode): void {
    this.mode = mode;
    this.session.message = mode === "draw" ? "Tap the deck or a face-up card to draw." : "Tap a route on the map to claim it.";
    this.layout();
  }

  private onRouteTap(route: Route): void {
    if (!this.canHumanAct() || this.session.pendingTickets) return;
    if (this.mode !== "claim") {
      this.mode = "claim";
      this.session.message = "Claim mode: tap a route, then confirm the cards to spend.";
      this.layout();
      return;
    }
    if (this.session.claimedBy.has(route.id)) {
      this.session.message = "That route is already claimed.";
      this.layout();
      return;
    }
    this.selectedRoute = route.id;
    this.layout();
  }

  private primaryAction(): void {
    if (!this.canHumanAct()) return;
    if (this.session.pendingTickets) return;
    if (this.selectedRoute) {
      this.decide(() => this.session.claimRoute(this.selectedRoute as string));
      return;
    }
    if (this.mode === "claim") {
      this.session.message = "Tap a route on the map to claim it.";
      this.layout();
      return;
    }
    this.decide(() => this.session.drawCard(true));
  }

  private padDraw(): void {
    if (!this.canHumanAct() || this.session.pendingTickets) return;
    this.mode = "draw";
    this.decide(() => this.session.drawCard(true));
  }

  private padClaim(): void {
    if (!this.canHumanAct()) return;
    if (this.selectedRoute) {
      this.decide(() => this.session.claimRoute(this.selectedRoute as string));
      return;
    }
    this.mode = "claim";
    this.layout();
  }

  private padTickets(): void {
    if (!this.canHumanAct() || this.session.pendingTickets) return;
    if (this.session.drawTickets()) {
      this.syncTicketSelection();
      this.layout();
    }
  }

  private showHint(): void {
    if (this.shell.isPaused() || this.shell.isDialogOpen()) return;
    const seat = this.session.current;
    if (!seat || seat.kind !== "human") return;
    const open = seat.tickets
      .filter((t) => !ticketCompleted(seat.routes, t.from, t.to))
      .map((t) => formatTicket(t));
    this.session.message =
      open.length > 0
        ? `Open tickets: ${open.join("; ")}. Claim routes that shrink the gap!`
        : "Draw cards and claim long routes for points. Watch the locomotive count!";
    this.layout();
  }

  /** Run a human action, then refresh view/HUD, pass-device shield and bots. */
  private decide(run: () => void): void {
    const beforeTurn = this.session.turn;
    run();
    this.selectedRoute = null;
    this.mode = "draw";
    this.syncTicketSelection();
    this.layout();
    this.refreshHud();
    this.afterTurnChange(beforeTurn);
    this.maybeScheduleBot();
  }

  private afterTurnChange(beforeTurn: number): void {
    const session = this.session;
    if (session.setupKind !== "pass" || session.over) return;
    if (session.turn === beforeTurn) return;
    // Setup ticket keeping also advances seats without a shield here: the
    // offer panel itself is the privacy screen for the next seat.
    if (session.pendingTickets?.setup) return;
    const next = session.current;
    if (!next || next.kind !== "human") return;
    this.passShieldOpen = true;
    this.shell.passTurn(next.name, () => {
      this.passShieldOpen = false;
      this.layout();
      this.maybeScheduleBot();
    });
  }

  private syncTicketSelection(): void {
    this.keptTickets.clear();
    const pending = this.session.pendingTickets;
    if (pending && this.session.seats[pending.seat]?.kind === "human") {
      for (let i = 0; i < pending.minKeep && i < pending.offer.length; i += 1) {
        this.keptTickets.add(i);
      }
    }
  }

  /* ---------------------------------- bot ---------------------------------- */

  private maybeScheduleBot(): void {
    this.cancelBot();
    if (this.destroyed || !this.created || this.session.over || this.isFrozen()) return;
    const pending = this.session.pendingTickets;
    const botPending = pending && this.session.seats[pending.seat]?.kind === "bot";
    if (!botPending && this.session.current?.kind !== "bot") return;
    this.botTimer = this.time.delayedCall(650, () => {
      if (this.destroyed) return;
      if (this.isFrozen()) {
        this.maybeScheduleBot();
        return;
      }
      const beforeTurn = this.session.turn;
      const beforePending = this.session.pendingTickets?.seat ?? -1;
      if (this.session.botAct()) {
        this.layout();
        this.refreshHud();
        if (this.session.pendingTickets?.seat !== beforePending || this.session.turn !== beforeTurn || this.session.pendingTickets) {
          this.syncTicketSelection();
        }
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
    this.shell.setChip("turn", session.over ? "Over" : (session.current?.name ?? "-"));
    this.shell.setChip("score", me ? String(me.routeScore) : "-");
    this.shell.setChip("trains", me ? String(me.trainsLeft) : "-");
    this.shell.setChip("hand", me ? String(this.session.handTotal(me)) : "-");
    this.shell.setChip("tickets", me ? String(me.tickets.length) : "-");
  }

  private handleResult(): void {
    this.refreshHud();
    this.cancelTimers();
    this.resultTimer = this.time.delayedCall(600, () => {
      if (this.destroyed) return;
      const session = this.session;
      const result = session.result;
      if (!result) return;
      const lines = session.seats
        .map((seat, i) => {
          const total = result.totals[i] ?? 0;
          const adjustment = result.ticketAdjustment[i] ?? 0;
          const longest = result.longest[i] ?? 0;
          return `${seat.name}: ${total}pts (tickets ${adjustment >= 0 ? "+" : ""}${adjustment}, longest ${longest})`;
        })
        .join("  |  ");
      const actions: DialogAction[] = [
        { label: "Play again", variant: "primary", onClick: () => this.restartLevel() },
        { label: "Close" },
      ];
      this.shell.showDialog("result", {
        title:
          session.setupKind === "vsBot"
            ? result.winner === 0
              ? "You win!"
              : "Bot wins"
            : `${session.seats[result.winner]?.name ?? "Someone"} wins!`,
        body: lines,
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
