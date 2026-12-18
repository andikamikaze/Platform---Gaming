/*
 * Phaser view for Catan. Rules and state live in logic.ts/session.ts; this
 * file draws the hex island in a silver OS 9x window and turns tap input on
 * vertices, edges and tiles - plus the staged bottom panel for setup, the
 * robber, discards, building, trades and development cards - into actions.
 */
import Phaser from "phaser";
import { MIX, VGA, bevelRect, hardShadow, hex, pixelRect, pixelTextStyle, wellRect } from "../../engine/pixel";
import type { DialogAction, GameShell } from "../../shell/GameShell";
import {
  COSTS,
  RESOURCES,
  canAfford,
  formatHarbor,
  pips,
  type HandCounts,
  type Resource,
} from "./logic";
import { CatanSession, type SetupKind } from "./session";

const DESKTOP = VGA.teal;
const CHROME = VGA.silver;
const TITLE = VGA.navy;
const INK = VGA.black;
const PAPER = VGA.white;

const TERRAIN_COLORS: Record<string, number> = {
  forest: 0x2e7d32,
  pasture: 0x9ccc65,
  fields: 0xf2d13d,
  hills: 0xb5654d,
  mountains: 0x9e9e9e,
  desert: 0xe4d6ae,
};

const SEAT_COLORS = [VGA.red, VGA.blue, 0xd26900, VGA.white] as const;
const RESOURCE_COLORS: Record<Resource, number> = {
  lumber: VGA.green,
  brick: 0xb54a32,
  wool: 0x9ccc65,
  grain: VGA.yellow,
  ore: VGA.silver,
};

export interface CatanHooks {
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

type BuildMode = "road" | "settlement" | "city" | null;

export class CatanScene extends Phaser.Scene {
  private readonly shell: GameShell;
  private readonly hooks: CatanHooks;
  readonly session: CatanSession;

  private layer: Phaser.GameObjects.Container | null = null;
  private destroyed = false;
  private created = false;
  private botTimer: Phaser.Time.TimerEvent | null = null;
  private resultTimer: Phaser.Time.TimerEvent | null = null;
  private buildMode: BuildMode = null;
  private tradeOpen = false;
  private tradeTarget = 1;
  private tradeGiveResource: Resource = "lumber";
  private tradeGiveAmount = 1;
  private tradeWantResource: Resource = "ore";
  private tradeWantAmount = 1;
  private bankGive: Resource = "lumber";
  private bankGet: Resource = "brick";
  private readonly discardSel: Partial<HandCounts> = {};
  private passShieldOpen = false;
  private shieldedFor = "";
  private clearedShieldFor = "";

  constructor(shell: GameShell, hooks: CatanHooks) {
    super("catan");
    this.shell = shell;
    this.hooks = hooks;
    this.session = new CatanSession({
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
    this.afterAction();
  }

  update(): void {
    if (this.shell.consumePress(0, "roll")) this.primaryAction();
    if (this.shell.consumePress(0, "endturn")) {
      if (this.canHumanAct() && this.session.phase === "main") {
        this.decide(() => this.session.endTurn());
      }
    }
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
    this.afterAction();
  }

  /** Pause menu: starts a brand-new match at the default setup. */
  newGame(): void {
    this.shell.hideDialog("result");
    this.shell.hideDialog("help");
    this.shell.hideDialog("cheats");
    this.cancelTimers();
    this.resetTransient();
    this.session.newGame();
    this.layout();
    this.refreshHud();
    this.afterAction();
  }

  setupGame(kind: SetupKind, seatCount: number, targetVp = 10): void {
    this.cancelTimers();
    this.resetTransient();
    this.session.setup(kind, seatCount, targetVp);
    if (this.created && !this.destroyed) {
      this.layout();
      this.refreshHud();
      this.afterAction();
    }
  }

  private resetTransient(): void {
    this.buildMode = null;
    this.tradeOpen = false;
    this.tradeTarget = 1;
    this.tradeGiveAmount = 1;
    this.tradeWantAmount = 1;
    for (const key of Object.keys(this.discardSel)) delete this.discardSel[key as Resource];
    this.shieldedFor = "";
    this.clearedShieldFor = "";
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
    this.addText(winX + 10, winY + 6, "CATAN", 14, hex(VGA.white), true);
    const turnSeat = this.session.current;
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
      .map((s, i) => `${s.name} ${this.session.victoryPoints(i)}VP`)
      .join("  |  ");
    this.addText(winX + 10, winY + 32, standings, 12, hex(INK), true);

    const panelH = 212;
    const panelY = winY + winH - panelH - 6;
    const boardX = winX + 8;
    const boardY = winY + 50;
    const boardW = winW - 16;
    const boardH = panelY - boardY - 8;
    wellRect(g, boardX, boardY, boardW, boardH, 0x2a7f8c);

    // Fit hex space (vertices span roughly -4..4 in both axes).
    let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
    for (const v of this.session.board.vertices) {
      minX = Math.min(minX, v.x);
      maxX = Math.max(maxX, v.x);
      minY = Math.min(minY, v.y);
      maxY = Math.max(maxY, v.y);
    }
    const scale = Math.min(boardW / (maxX - minX + 1.4), boardH / (maxY - minY + 1.4));
    const originX = boardX + (boardW - (maxX - minX) * scale) / 2 - minX * scale;
    const originY = boardY + (boardH - (maxY - minY) * scale) / 2 - minY * scale;
    const toPx = (x: number, y: number): readonly [number, number] => [
      originX + x * scale,
      originY + y * scale,
    ];

    const legalVertices = this.legalTargetVertices();
    const legalEdges = this.legalTargetEdges();

    for (const tile of this.session.board.tiles) {
      const vids = this.session.board.verticesOfTile.get(tile.id) ?? [];
      g.fillStyle(TERRAIN_COLORS[tile.terrain] ?? PAPER, 1);
      g.beginPath();
      vids.forEach((vid, i) => {
        const vertex = this.session.board.vertexById.get(vid);
        if (!vertex) return;
        const [px, py] = toPx(vertex.x, vertex.y);
        if (i === 0) g.moveTo(px, py);
        else g.lineTo(px, py);
      });
      g.closePath();
      g.fillPath();
      g.lineStyle(1, INK, 0.6);
      g.strokePath();
      const [cx, cy] = toPx(tile.x, tile.y);
      if (tile.number !== null) {
        g.fillStyle(PAPER, 1);
        g.fillRect(Math.round(cx - 9), Math.round(cy - 9), 18, 18);
        g.lineStyle(1, INK, 1);
        g.strokeRect(cx - 9.5, cy - 9.5, 18, 18);
        const hot = tile.number === 6 || tile.number === 8;
        this.addText(cx, cy - 8, String(tile.number), 12, hex(hot ? VGA.red : INK), true, 0.5);
        for (let p = 0; p < pips(tile.number); p += 1) {
          g.fillStyle(hot ? VGA.red : INK, 1);
          g.fillRect(Math.round(cx - pips(tile.number) * 2 + p * 4), Math.round(cy + 4), 3, 3);
        }
      }
      if (tile.id === this.session.robberTile) {
        g.fillStyle(INK, 1);
        g.fillRect(Math.round(cx - 4), Math.round(cy - 16), 8, 12);
        g.fillStyle(VGA.red, 1);
        g.fillRect(Math.round(cx - 2), Math.round(cy - 18), 4, 4);
      }
      const zone = this.add
        .rectangle(cx, cy, Math.max(26, scale * 1.5), Math.max(26, scale * 1.5), VGA.black, 0.001)
        .setDepth(4)
        .setInteractive({ useHandCursor: true });
      zone.on("pointerdown", () => this.onTileTap(tile.id));
      this.layer.add(zone);
    }

    // Harbors at coastal edge midpoints.
    for (const harbor of this.session.board.harbors) {
      const edge = this.session.board.edgeById.get(harbor.edgeId);
      if (!edge) continue;
      const va = this.session.board.vertexById.get(edge.a);
      const vb = this.session.board.vertexById.get(edge.b);
      if (!va || !vb) continue;
      const mx = ((va.x + vb.x) / 2) * 1.22;
      const my = ((va.y + vb.y) / 2) * 1.22;
      const [rawPx, rawPy] = toPx(mx, my);
      const px = Math.max(boardX + 16, Math.min(boardX + boardW - 16, rawPx));
      const py = Math.max(boardY + 12, Math.min(boardY + boardH - 12, rawPy));
      g.fillStyle(PAPER, 1);
      g.fillRect(Math.round(px - 13), Math.round(py - 7), 26, 13);
      g.lineStyle(1, INK, 1);
      g.strokeRect(px - 13.5, py - 7.5, 26, 13);
      this.addText(px, py - 6, formatHarbor(harbor.kind), 12, hex(INK), true, 0.5);
    }

    // Roads.
    for (const [edgeId, owner] of this.session.roads) {
      const edge = this.session.board.edgeById.get(edgeId);
      if (!edge) continue;
      const va = this.session.board.vertexById.get(edge.a);
      const vb = this.session.board.vertexById.get(edge.b);
      if (!va || !vb) continue;
      const [x1, y1] = toPx(va.x, va.y);
      const [x2, y2] = toPx(vb.x, vb.y);
      g.lineStyle(5, INK, 1);
      g.lineBetween(x1, y1, x2, y2);
      g.lineStyle(3, SEAT_COLORS[owner] ?? VGA.red, 1);
      g.lineBetween(x1, y1, x2, y2);
    }
    // Legal edge highlights + tap zones.
    for (const edge of this.session.board.edges) {
      const va = this.session.board.vertexById.get(edge.a);
      const vb = this.session.board.vertexById.get(edge.b);
      if (!va || !vb) continue;
      const [x1, y1] = toPx(va.x, va.y);
      const [x2, y2] = toPx(vb.x, vb.y);
      if (legalEdges.has(edge.id)) {
        g.lineStyle(3, VGA.yellow, 1);
        g.lineBetween(x1, y1, x2, y2);
      }
      const zone = this.add
        .rectangle((x1 + x2) / 2, (y1 + y2) / 2, 34, 20, VGA.black, 0.001)
        .setDepth(5)
        .setInteractive({ useHandCursor: true });
      zone.on("pointerdown", () => this.onEdgeTap(edge.id));
      this.layer.add(zone);
    }

    // Buildings + legal vertex highlights/zones.
    for (const vertex of this.session.board.vertices) {
      const [px, py] = toPx(vertex.x, vertex.y);
      const owner = this.session.buildings.get(vertex.id);
      if (legalVertices.has(vertex.id)) {
        g.lineStyle(2, VGA.yellow, 1);
        g.strokeCircle(px, py, 11);
      }
      if (owner !== undefined) {
        const color = SEAT_COLORS[owner] ?? VGA.red;
        const isCity = this.session.cities.has(vertex.id);
        g.fillStyle(INK, 1);
        g.fillRect(Math.round(px - 8), Math.round(py - 7), 16, 14);
        g.fillStyle(color, 1);
        g.fillRect(Math.round(px - 7), Math.round(py - 6), 14, 12);
        if (isCity) {
          g.fillRect(Math.round(px - 7), Math.round(py - 10), 4, 5);
          g.fillRect(Math.round(px + 3), Math.round(py - 10), 4, 5);
        }
      }
      const zone = this.add
        .rectangle(px, py, 28, 28, VGA.black, 0.001)
        .setDepth(6)
        .setInteractive({ useHandCursor: true });
      zone.on("pointerdown", () => this.onVertexTap(vertex.id));
      this.layer.add(zone);
    }

    this.drawPanel(g, winX + 8, panelY, winW - 16, panelH);
  }

  private legalTargetVertices(): Set<string> {
    const result = new Set<string>();
    const session = this.session;
    if (session.phase === "setup") {
      if (session.setupStage !== "settlement") return result;
      const seatIndex = session.setupSeat;
      if (seatIndex === null || session.seats[seatIndex]?.kind !== "human") return result;
      for (const v of session.board.vertices) {
        if (session.legalSettlementVertex(seatIndex, v.id, true)) result.add(v.id);
      }
      return result;
    }
    if (session.phase !== "main" || !this.canHumanAct()) return result;
    const seat = session.current;
    if (!seat) return result;
    if (this.buildMode === "settlement" && canAfford(seat.hand, COSTS.settlement)) {
      for (const v of session.board.vertices) {
        if (session.legalSettlementVertex(session.turn, v.id, false)) result.add(v.id);
      }
    } else if (this.buildMode === "city") {
      for (const vid of seat.settlements) result.add(vid);
    }
    return result;
  }

  private legalTargetEdges(): Set<string> {
    const result = new Set<string>();
    const session = this.session;
    if (session.phase === "setup") {
      if (session.setupStage !== "road") return result;
      const seatIndex = session.setupSeat;
      if (seatIndex === null || session.seats[seatIndex]?.kind !== "human") return result;
      for (const e of session.board.edges) {
        if (session.legalRoadEdge(seatIndex, e.id, true)) result.add(e.id);
      }
      return result;
    }
    if (!this.canHumanAct()) return result;
    if (session.phase === "freeRoads") {
      for (const e of session.board.edges) {
        if (session.legalRoadEdge(session.turn, e.id, false)) result.add(e.id);
      }
    } else if (session.phase === "main" && this.buildMode === "road") {
      const seat = session.current;
      if (seat && canAfford(seat.hand, COSTS.road)) {
        for (const e of session.board.edges) {
          if (session.legalRoadEdge(session.turn, e.id, false)) result.add(e.id);
        }
      }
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

    if (session.phase === "discard") {
      this.drawDiscard(g, x + 8, y + 36, w - 16, h - 44);
      return;
    }
    if (session.phase === "tradeResponse" && session.pendingOffer) {
      this.drawTradeResponse(g, x + 8, y + 36, w - 16);
      return;
    }
    if (session.phase === "steal") {
      this.drawSteal(g, x + 8, y + 40, w - 16);
      return;
    }
    if (session.phase === "yearOfPlenty" || session.phase === "monopoly") {
      this.drawResourceChoice(g, x + 8, y + 44, w - 16);
      return;
    }
    if (session.phase === "roll" && session.current?.kind === "human" && !this.isFrozen()) {
      this.drawButtons(g, [
        {
          label: session.dice ? "ROLLED - wait" : "ROLL DICE",
          x: x + 8,
          y: y + 48,
          w: 170,
          h: 44,
          primary: !session.dice,
          onClick: () => this.decide(() => session.rollDice()),
        },
      ]);
      this.drawHandChips(g, x + 8, y + h - 52, session.current);
      return;
    }
    if (session.phase === "setup") {
      const seatIndex = session.setupSeat;
      const seat = seatIndex !== null ? session.seats[seatIndex] : null;
      if (seat?.kind === "bot") {
        this.addText(x + 10, y + 48, `${seat.name} is setting up...`, 14, hex(MIX.inkMuted), true);
      }
      return;
    }
    if (session.phase !== "main" && session.phase !== "freeRoads") {
      const seat = session.current;
      if (seat?.kind === "bot") {
        this.addText(x + 10, y + 48, `${seat.name} is playing...`, 14, hex(MIX.inkMuted), true);
      } else if (session.phase === "robberMove") {
        this.addText(x + 10, y + 48, "Tap a tile to move the robber!", 14, hex(INK), true);
      }
      return;
    }

    const seat = session.current;
    if (!seat) return;
    this.drawHandChips(g, x + 8, y + 36, seat.kind === "human" ? seat : null);
    if (seat.kind !== "human") {
      this.addText(x + 10, y + 66, `${seat.name} is playing...`, 14, hex(MIX.inkMuted), true);
      return;
    }
    if (this.tradeOpen && session.phase === "main") {
      this.drawTradePanel(g, x + 8, y + 64, w - 16, h - 72);
      return;
    }
    void x;
    void y;
    void w;
    const mine = this.canHumanAct();
    const by = y + 66;
    const bw = Math.floor((w - 40) / 5);
    const buttons: ButtonSpec[] = [
      { label: "Road", x: x + 8, y: by, w: bw, h: 40, primary: this.buildMode === "road", onClick: () => { this.buildMode = this.buildMode === "road" ? null : "road"; this.layout(); } },
      { label: "Settle", x: x + 16 + bw, y: by, w: bw, h: 40, primary: this.buildMode === "settlement", onClick: () => { this.buildMode = this.buildMode === "settlement" ? null : "settlement"; this.layout(); } },
      { label: "City", x: x + 24 + bw * 2, y: by, w: bw, h: 40, primary: this.buildMode === "city", onClick: () => { this.buildMode = this.buildMode === "city" ? null : "city"; this.layout(); } },
      { label: "Dev card", x: x + 32 + bw * 3, y: by, w: bw, h: 40, onClick: () => { if (mine) this.decide(() => session.buyDevCard()); } },
      { label: "Trade", x: x + 40 + bw * 4, y: by, w: bw, h: 40, primary: this.tradeOpen, onClick: () => { this.tradeOpen = !this.tradeOpen; this.layout(); } },
    ];
    this.drawButtons(g, buttons);
    if (session.phase === "freeRoads") {
      this.addText(x + 10, by + 48, `Free roads left: ${session.freeRoadsLeft} - tap a glowing edge.`, 12, hex(INK), true);
      this.drawButtons(g, [
        { label: "Done placing", x: x + 8, y: by + 72, w: 150, h: 36, onClick: () => this.decide(() => session.cancelFreeRoads()) },
      ]);
      return;
    }
    // Playable development cards row.
    const devButtons: ButtonSpec[] = [];
    (["knight", "roadBuilding", "yearOfPlenty", "monopoly"] as const).forEach((kind, i) => {
      if (session.playableDevIndex(session.turn, kind) < 0) return;
      const labels: Record<string, string> = {
        knight: "Knight",
        roadBuilding: "2 Roads",
        yearOfPlenty: "Plenty x2",
        monopoly: "Monopoly",
      };
      devButtons.push({
        label: labels[kind] as string,
        x: x + 8 + devButtons.length * 104,
        y: by + 50,
        w: 96,
        h: 34,
        onClick: () => this.decide(() => session.playDevCard(kind)),
      });
      void i;
    });
    this.drawButtons(g, devButtons);
    this.drawButtons(g, [
      {
        label: "END TURN",
        x: x + w - 168,
        y: by + 50,
        w: 160,
        h: 38,
        primary: true,
        onClick: () => { if (mine) this.decide(() => session.endTurn()); },
      },
    ]);
    if (seat.vpCards > 0) {
      this.addText(x + 10, by + 92, `Secret VP cards: ${seat.vpCards}`, 12, hex(MIX.inkMuted), false);
    }
  }

  private drawHandChips(g: Phaser.GameObjects.Graphics, x: number, y: number, seat: (typeof this.session.seats)[number] | null): void {
    this.addText(x, y, "HAND", 12, hex(INK), true);
    let cx = x + 44;
    for (const res of RESOURCES) {
      pixelRect(g, cx, y, 30, 20, RESOURCE_COLORS[res]);
      g.lineStyle(1, INK, 1);
      g.strokeRect(cx + 0.5, y + 0.5, 29, 19);
      this.addText(cx + 15, y + 4, seat ? String(seat.hand[res]) : "?", 12, hex(res === "grain" || res === "ore" ? INK : VGA.white), true, 0.5);
      cx += 34;
    }
    if (seat) {
      this.addText(cx + 4, y + 3, `${seat.name} - tap Trade for bank/player trades`, 12, hex(MIX.inkMuted), false);
    }
  }

  private drawDiscard(g: Phaser.GameObjects.Graphics, x: number, y: number, _w: number, h: number): void {
    const pending = this.session.discardQueue[0];
    if (!pending) return;
    const seat = this.session.seats[pending.seat];
    const shieldPending =
      this.session.setupKind === "pass" && this.clearedShieldFor !== this.shieldKey();
    if (!seat || seat.kind !== "human" || shieldPending) {
      this.addText(x + 2, y, `${seat?.name ?? "Someone"} must discard cards...`, 12, hex(MIX.inkMuted), true);
      return;
    }
    let selected = 0;
    for (const res of RESOURCES) selected += this.discardSel[res] ?? 0;
    this.addText(x + 2, y, `${seat.name}: discard ${pending.remaining} (selected ${selected})`, 12, hex(INK), true);
    let cy = y + 22;
    for (const res of RESOURCES) {
      this.addText(x + 2, cy + 2, `${res}: ${seat.hand[res]}`, 12, hex(INK), false);
      const sel = this.discardSel[res] ?? 0;
      this.addText(x + 150, cy + 2, `-${sel}`, 12, hex(VGA.maroon), true);
      const plus: ButtonSpec = {
        label: "+",
        x: x + 200,
        y: cy,
        w: 34,
        h: 24,
        onClick: () => {
          if (sel < seat.hand[res] && selected < pending.remaining) {
            this.discardSel[res] = sel + 1;
            this.layout();
          }
        },
      };
      const minus: ButtonSpec = {
        label: "-",
        x: x + 242,
        y: cy,
        w: 34,
        h: 24,
        onClick: () => {
          if (sel > 0) {
            this.discardSel[res] = sel - 1;
            this.layout();
          }
        },
      };
      this.drawButtons(g, [plus, minus]);
      cy += 28;
    }
    const ready = selected === pending.remaining;
    this.drawButtons(g, [
      {
        label: ready ? "CONFIRM DISCARD" : `Pick ${pending.remaining - selected} more`,
        x,
        y: y + h - 40,
        w: 200,
        h: 34,
        primary: ready,
        onClick: () => {
          if (!ready) return;
          const counts: Partial<HandCounts> = { ...this.discardSel };
          for (const key of Object.keys(this.discardSel)) delete this.discardSel[key as Resource];
          this.decide(() => this.session.discardCards(pending.seat, counts));
        },
      },
    ]);
  }

  private drawSteal(g: Phaser.GameObjects.Graphics, x: number, y: number, w: number): void {
    const active = this.session.current;
    this.addText(x + 2, y, `${active?.name ?? ""}: steal from`, 12, hex(INK), true);
    const buttons: ButtonSpec[] = this.session.stealCandidates.map((seatIndex, i) => ({
      label: this.session.seats[seatIndex]?.name ?? `Seat ${seatIndex + 1}`,
      x: x + i * 150,
      y: y + 24,
      w: 140,
      h: 36,
      primary: i === 0,
      onClick: () => this.decide(() => this.session.stealFrom(seatIndex)),
    }));
    this.drawButtons(g, buttons);
    void w;
  }

  private drawResourceChoice(g: Phaser.GameObjects.Graphics, x: number, y: number, w: number): void {
    const monopoly = this.session.phase === "monopoly";
    this.addText(x + 2, y, monopoly ? "Monopoly: choose a resource to take from everyone" : "Year of Plenty: choose a resource", 12, hex(INK), true);
    const bw = Math.floor((w - 32) / 5);
    const buttons: ButtonSpec[] = RESOURCES.map((res, i) => ({
      label: res,
      x: x + i * (bw + 8),
      y: y + 26,
      w: bw,
      h: 38,
      onClick: () =>
        this.decide(() => {
          if (monopoly) this.session.chooseMonopolyResource(res);
          else this.session.chooseYearOfPlentyResource(res);
        }),
    }));
    this.drawButtons(g, buttons);
  }

  private drawTradePanel(g: Phaser.GameObjects.Graphics, x: number, y: number, w: number, h: number): void {
    const session = this.session;
    const seat = session.current;
    if (!seat) return;
    void h;
    // Bank trade quick row.
    this.addText(x + 2, y, `Bank trade (ratio ${session.harborRatio(session.turn, this.bankGive)}:1): give`, 12, hex(INK), true);
    const bw = Math.floor((w - 48) / 5);
    RESOURCES.forEach((res, i) => {
      const bx = x + i * (bw + 6);
      const selected = this.bankGive === res;
      bevelRect(g, bx, y + 18, bw, 26, { fill: selected ? TITLE : CHROME });
      this.addText(bx + bw / 2, y + 25, res.slice(0, 3), 12, hex(selected ? VGA.white : INK), true, 0.5);
      const zone = this.add.rectangle(bx, y + 18, bw, 26, VGA.black, 0.001).setOrigin(0, 0).setInteractive({ useHandCursor: true });
      zone.on("pointerdown", () => { this.bankGive = res; this.layout(); });
      this.layer?.add(zone);
    });
    let bx = x + 2;
    for (const res of RESOURCES) {
      const selected = this.bankGet === res;
      bevelRect(g, bx, y + 50, bw, 26, { fill: selected ? TITLE : CHROME });
      this.addText(bx + bw / 2, y + 57, res.slice(0, 3), 12, hex(selected ? VGA.white : INK), true, 0.5);
      const zone = this.add.rectangle(bx, y + 50, bw, 26, VGA.black, 0.001).setOrigin(0, 0).setInteractive({ useHandCursor: true });
      const target = res;
      zone.on("pointerdown", () => { this.bankGet = target; this.layout(); });
      this.layer?.add(zone);
      bx += bw + 6;
    }
    this.drawButtons(g, [
      {
        label: "Bank trade",
        x: x + w - 140,
        y: y + 50,
        w: 132,
        h: 30,
        primary: true,
        onClick: () => this.decide(() => session.bankTrade(this.bankGive, this.bankGet)),
      },
    ]);

    // Player trade row.
    const ty = y + 88;
    const targets = session.seats.map((_s, i) => i).filter((i) => i !== session.turn);
    if (!targets.includes(this.tradeTarget)) this.tradeTarget = targets[0] ?? 1;
    this.addText(x + 2, ty, `Trade with ${session.seats[this.tradeTarget]?.name}: give ${this.tradeGiveAmount}x ${this.tradeGiveResource} for ${this.tradeWantAmount}x ${this.tradeWantResource}`, 12, hex(INK), true);
    const cycle = (current: Resource): Resource => {
      const idx = RESOURCES.indexOf(current);
      return RESOURCES[(idx + 1) % RESOURCES.length] as Resource;
    };
    this.drawButtons(g, [
      { label: "Target", x, y: ty + 22, w: 92, h: 30, onClick: () => { const i = targets.indexOf(this.tradeTarget); this.tradeTarget = targets[(i + 1) % targets.length] as number; this.layout(); } },
      { label: "Give type", x: x + 100, y: ty + 22, w: 110, h: 30, onClick: () => { this.tradeGiveResource = cycle(this.tradeGiveResource); this.layout(); } },
      { label: `Give ${this.tradeGiveAmount}`, x: x + 218, y: ty + 22, w: 100, h: 30, onClick: () => { this.tradeGiveAmount = this.tradeGiveAmount >= 5 ? 1 : this.tradeGiveAmount + 1; this.layout(); } },
      { label: "Want type", x: x + 326, y: ty + 22, w: 118, h: 30, onClick: () => { this.tradeWantResource = cycle(this.tradeWantResource); this.layout(); } },
      { label: `Want ${this.tradeWantAmount}`, x: x + 452, y: ty + 22, w: 104, h: 30, onClick: () => { this.tradeWantAmount = this.tradeWantAmount >= 5 ? 1 : this.tradeWantAmount + 1; this.layout(); } },
      {
        label: "PROPOSE",
        x,
        y: ty + 60,
        w: 150,
        h: 34,
        primary: true,
        onClick: () =>
          this.decide(() =>
            session.proposeTrade(this.tradeTarget, { [this.tradeGiveResource]: this.tradeGiveAmount }, { [this.tradeWantResource]: this.tradeWantAmount }),
          ),
      },
      { label: "Close trade", x: x + 162, y: ty + 60, w: 140, h: 34, onClick: () => { this.tradeOpen = false; this.layout(); } },
    ]);
  }

  private drawTradeResponse(g: Phaser.GameObjects.Graphics, x: number, y: number, w: number): void {
    const offer = this.session.pendingOffer;
    if (!offer) return;
    const shieldPending =
      this.session.setupKind === "pass" && this.clearedShieldFor !== this.shieldKey();
    if (shieldPending) {
      this.addText(x + 2, y, "Waiting for the next player...", 12, hex(MIX.inkMuted), true);
      return;
    }
    const format = (bundle: Partial<HandCounts>): string =>
      Object.entries(bundle)
        .map(([res, amount]) => `${amount}x ${res}`)
        .join(", ");
    this.addText(x + 2, y, `${this.session.seats[offer.from]?.name} offers: ${format(offer.give)} for ${format(offer.want)}`, 12, hex(INK), true);
    this.drawButtons(g, [
      { label: "Accept trade", x, y: y + 28, w: 160, h: 38, primary: true, onClick: () => this.decide(() => this.session.respondTrade(true)) },
      { label: "Decline", x: x + 172, y: y + 28, w: 130, h: 38, onClick: () => this.decide(() => this.session.respondTrade(false)) },
    ]);
    void w;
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
    keyboard.on("keydown-H", () => this.toggleDialog("help", this.hooks.onHelp));
    keyboard.on("keydown-C", () => this.toggleDialog("cheats", this.hooks.onCheats));
    keyboard.on("keydown-I", () => this.showHint());
    keyboard.on("keydown-R", () => {
      if (!this.shell.isPaused() && !this.shell.isDialogOpen()) this.restartLevel();
    });
    keyboard.on("keydown-ESC", () => {
      this.buildMode = null;
      this.tradeOpen = false;
      this.layout();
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
    for (const control of ["roll", "endturn", "hint"]) this.shell.consumePress(0, control);
  }

  private isFrozen(): boolean {
    return this.shell.isPaused() || this.shell.isDialogOpen() || this.passShieldOpen;
  }

  private canHumanAct(): boolean {
    return !this.session.over && !this.isFrozen() && this.session.current?.kind === "human";
  }

  private onVertexTap(vertexId: string): void {
    const session = this.session;
    if (session.phase === "setup") {
      if (session.setupStage !== "settlement") return;
      const seatIndex = session.setupSeat;
      if (seatIndex === null || session.seats[seatIndex]?.kind !== "human" || this.isFrozen()) return;
      this.decide(() => session.placeSettlement(seatIndex, vertexId));
      return;
    }
    if (session.phase !== "main" || !this.canHumanAct()) return;
    if (this.buildMode === "settlement") {
      this.decide(() => session.placeSettlement(session.turn, vertexId));
    } else if (this.buildMode === "city") {
      this.decide(() => session.buildCity(vertexId));
    }
  }

  private onEdgeTap(edgeId: string): void {
    const session = this.session;
    if (session.phase === "setup") {
      if (session.setupStage !== "road") return;
      const seatIndex = session.setupSeat;
      if (seatIndex === null || session.seats[seatIndex]?.kind !== "human" || this.isFrozen()) return;
      this.decide(() => session.placeRoad(seatIndex, edgeId));
      return;
    }
    if (!this.canHumanAct()) return;
    if (session.phase === "freeRoads") {
      this.decide(() => session.placeRoad(session.turn, edgeId));
    } else if (session.phase === "main" && this.buildMode === "road") {
      this.decide(() => session.placeRoad(session.turn, edgeId));
    }
  }

  private onTileTap(tileId: string): void {
    if (this.session.phase !== "robberMove" || !this.canHumanAct()) return;
    this.decide(() => this.session.moveRobber(tileId));
  }

  private primaryAction(): void {
    if (!this.canHumanAct()) return;
    if (this.session.phase === "roll") {
      this.decide(() => this.session.rollDice());
    }
  }

  private showHint(): void {
    if (!this.canHumanAct()) return;
    const session = this.session;
    const seat = session.current;
    if (!seat) return;
    const longest = session.longestHolder === session.turn ? " (you hold Longest Road)" : "";
    const army = session.largestArmyHolder === session.turn ? " (you hold Largest Army)" : "";
    session.message = `${seat.name}: ${session.victoryPoints(session.turn)} VP${longest}${army}. Cities pay double - upgrade your best settlements!`;
    this.layout();
  }

  private decide(run: () => void): void {
    run();
    this.buildMode = null;
    this.layout();
    this.refreshHud();
    this.afterAction();
  }

  private shieldKey(): string {
    const session = this.session;
    if (session.phase === "discard") {
      const pending = session.discardQueue[0];
      return pending ? `discard:${pending.seat}:${session.turnCounter}` : "";
    }
    if (session.phase === "tradeResponse" && session.pendingOffer) {
      return `trade:${session.pendingOffer.to}:${session.turnCounter}`;
    }
    return "";
  }

  private afterAction(): void {
    const session = this.session;
    if (session.setupKind === "pass" && !session.over) {
      const key = this.shieldKey();
      if (key && this.clearedShieldFor !== key && this.shieldedFor !== key) {
        const seatIndex =
          session.phase === "discard" ? (session.discardQueue[0]?.seat ?? -1) : session.pendingOffer?.to ?? -1;
        const seat = session.seats[seatIndex];
        if (seat && seat.kind === "human") {
          this.shieldedFor = key;
          this.passShieldOpen = true;
          this.shell.passTurn(seat.name, () => {
            this.passShieldOpen = false;
            this.clearedShieldFor = key;
            this.layout();
            this.maybeScheduleBot();
          });
          return;
        }
      }
    }
    this.maybeScheduleBot();
  }

  /* ---------------------------------- bot ---------------------------------- */

  private maybeScheduleBot(): void {
    this.cancelBot();
    if (this.destroyed || !this.created || this.session.over || this.isFrozen()) return;
    const session = this.session;
    const pendingHuman =
      (session.phase === "discard" && session.seats[session.discardQueue[0]?.seat ?? -1]?.kind === "human") ||
      (session.phase === "tradeResponse" && session.seats[session.pendingOffer?.to ?? -1]?.kind === "human");
    if (pendingHuman) return;
    const setupBot =
      session.phase === "setup" && session.seats[session.setupSeat ?? -1]?.kind === "bot";
    if (!setupBot && session.current?.kind !== "bot") return;
    this.botTimer = this.time.delayedCall(650, () => {
      if (this.destroyed) return;
      if (this.isFrozen()) {
        this.maybeScheduleBot();
        return;
      }
      if (session.botAct()) {
        this.layout();
        this.refreshHud();
        this.afterAction();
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
    const fmtHolder = (holder: number | null): string =>
      holder === null ? "-" : (session.seats[holder]?.name ?? "-");
    this.shell.setChip("turn", session.over ? "Over" : (session.current?.name ?? "-"));
    this.shell.setChip("vp", me ? String(session.victoryPoints(0)) : "-");
    this.shell.setChip("cards", me ? String(me.hand.lumber + me.hand.brick + me.hand.wool + me.hand.grain + me.hand.ore) : "-");
    this.shell.setChip("road", fmtHolder(session.longestHolder));
    this.shell.setChip("army", fmtHolder(session.largestArmyHolder));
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
        .map((seat, i) => `${seat.name} ${result.vp[i] ?? 0}VP`)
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
