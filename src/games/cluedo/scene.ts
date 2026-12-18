/*
 * Phaser view for Cluedo. Rules and state live in logic.ts/session.ts; this
 * file draws the mansion grid in a silver OS 9x window, suspect/weapon
 * tokens, reachable-square highlights, and the staged bottom panel for
 * rolling, suggesting, refuting, accusing and the detective notebook.
 */
import Phaser from "phaser";
import { MIX, VGA, bevelRect, hardShadow, hex, pixelRect, pixelTextStyle, wellRect } from "../../engine/pixel";
import type { DialogAction, GameShell } from "../../shell/GameShell";
import {
  GRID_H,
  GRID_W,
  ROOMS,
  SUSPECTS,
  WEAPONS,
  cardById,
  cellKey,
  isDoorRoomCell,
  roomAt,
  type SuspectId,
  type WeaponId,
} from "./logic";
import { CluedoSession, type SetupKind } from "./session";

const DESKTOP = VGA.teal;
const CHROME = VGA.silver;
const TITLE = VGA.navy;
const INK = VGA.black;
const PAPER = VGA.white;

const ROOM_COLORS: Record<string, number> = {
  study: 0xa08060,
  hall: 0xd8d8c8,
  lounge: 0x9090c8,
  library: 0x90b890,
  "billiard-room": 0x609060,
  "dining-room": 0xc89898,
  conservatory: 0x8fc8c8,
  ballroom: 0xe2c8e4,
  kitchen: 0xe8dca8,
};

const ROOM_SHORT: Record<string, string> = {
  study: "Study",
  hall: "Hall",
  lounge: "Lounge",
  library: "Library",
  "billiard-room": "Billiard",
  "dining-room": "Dining",
  conservatory: "Conserv.",
  ballroom: "Ballroom",
  kitchen: "Kitchen",
};

const SUSPECT_COLORS: Record<SuspectId, number> = {
  scarlett: VGA.red,
  mustard: 0xd8a018,
  white: VGA.white,
  green: VGA.green,
  peacock: VGA.blue,
  plum: VGA.purple,
};

export interface CluedoHooks {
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

type AccuseTab = "suspect" | "weapon" | "room";

export class CluedoScene extends Phaser.Scene {
  private readonly shell: GameShell;
  private readonly hooks: CluedoHooks;
  readonly session: CluedoSession;

  private layer: Phaser.GameObjects.Container | null = null;
  private destroyed = false;
  private created = false;
  private botTimer: Phaser.Time.TimerEvent | null = null;
  private resultTimer: Phaser.Time.TimerEvent | null = null;
  private passShieldOpen = false;
  private shieldedFor = "";
  private clearedShieldFor = "";

  private selSuspect: SuspectId | null = null;
  private selWeapon: WeaponId | null = null;
  private privateNote = "";
  private notebookOpen = false;
  private accuseOpen = false;
  private accuseTab: AccuseTab = "suspect";
  private accSuspect: SuspectId = "scarlett";
  private accWeapon: WeaponId = "rope";
  private accRoom = "hall";

  constructor(shell: GameShell, hooks: CluedoHooks) {
    super("cluedo");
    this.shell = shell;
    this.hooks = hooks;
    this.session = new CluedoSession({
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
    if (this.shell.consumePress(0, "roll")) this.primaryAction();
    if (this.shell.consumePress(0, "accuse")) this.toggleAccuse();
    if (this.shell.consumePress(0, "notebook")) {
      this.notebookOpen = !this.notebookOpen;
      this.layout();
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
    this.maybeScheduleBot();
  }

  /** Pause menu: start a brand-new case. */
  newGame(): void {
    this.shell.hideDialog("result");
    this.shell.hideDialog("help");
    this.shell.hideDialog("cheats");
    this.cancelTimers();
    this.resetTransient();
    this.session.newGame();
    this.layout();
    this.refreshHud();
    this.maybeScheduleBot();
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

  /** Cheat entry point used by the menu: flash the case file in the panel. */
  cheatPeek(): void {
    this.privateNote = `Case file: ${this.session.peekCaseFile()}`;
    this.session.cheated = true;
    this.layout();
  }

  private resetTransient(): void {
    this.selSuspect = null;
    this.selWeapon = null;
    this.privateNote = "";
    this.notebookOpen = false;
    this.accuseOpen = false;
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
    this.addText(winX + 10, winY + 6, "CLUEDO", 14, hex(VGA.white), true);
    const turnSeat = this.session.current;
    this.addText(
      winX + winW - 10,
      winY + 6,
      this.session.over ? "CASE CLOSED" : turnSeat ? `${turnSeat.name.toUpperCase()} TO PLAY` : "",
      12,
      hex(VGA.yellow),
      true,
      1,
    );

    const panelH = 234;
    const panelY = winY + winH - panelH - 6;
    const boardX = winX + 8;
    const boardY = winY + 34;
    const boardW = winW - 16;
    const boardH = panelY - boardY - 8;
    wellRect(g, boardX, boardY, boardW, boardH, PAPER);
    const cell = Math.max(14, Math.floor(Math.min(boardW / GRID_W, boardH / GRID_H)));
    const gridW = cell * GRID_W;
    const gridH = cell * GRID_H;
    const gridX = Math.round(boardX + (boardW - gridW) / 2);
    const gridY = Math.round(boardY + (boardH - gridH) / 2);

    for (let y = 0; y < GRID_H; y += 1) {
      for (let x = 0; x < GRID_W; x += 1) {
        const px = gridX + x * cell;
        const py = gridY + y * cell;
        const room = roomAt(x, y);
        pixelRect(g, px, py, cell, cell, room ? (ROOM_COLORS[room.id] ?? PAPER) : (x + y) % 2 === 0 ? 0xf2f2f2 : 0xe2e2e2);
        g.lineStyle(1, VGA.silver, 0.7);
        g.strokeRect(px + 0.5, py + 0.5, cell - 1, cell - 1);
        if (isDoorRoomCell(x, y)) {
          pixelRect(g, px + 2, py + cell - 6, cell - 4, 3, VGA.yellow);
        }
        if (this.session.reachable.has(cellKey(x, y))) {
          g.lineStyle(2, VGA.yellow, 1);
          g.strokeRect(px + 1, py + 1, cell - 2, cell - 2);
        }
        const zone = this.add
          .rectangle(px, py, cell, cell, VGA.black, 0.001)
          .setDepth(5)
          .setInteractive({ useHandCursor: true });
        zone.on("pointerdown", () => this.onCellTap(x, y));
        this.layer.add(zone);
      }
    }

    for (const room of ROOMS) {
      const label = ROOM_SHORT[room.id] ?? room.name;
      this.addText(
        gridX + (room.x + room.w / 2) * cell,
        gridY + room.y * cell + 3,
        label,
        12,
        hex(INK),
        true,
        0.5,
      );
    }

    // Weapon tokens (small dark rectangles in the room's top-left cell).
    for (const [weaponId, roomId] of this.session.weaponRooms) {
      const room = ROOMS.find((r) => r.id === roomId);
      if (!room) continue;
      const wx = gridX + room.x * cell + 3;
      const wy = gridY + room.y * cell + cell - 10;
      g.fillStyle(INK, 1);
      g.fillRect(wx, wy, 8, 7);
      g.fillStyle(VGA.yellow, 1);
      g.fillRect(wx + 2, wy + 2, 4, 3);
      void weaponId;
    }

    // Suspect tokens, offset when sharing a cell.
    const byCell = new Map<string, number>();
    for (const seat of this.session.seats) {
      const key = cellKey(seat.pos.x, seat.pos.y);
      const slot = byCell.get(key) ?? 0;
      byCell.set(key, slot + 1);
      const offsets: readonly (readonly [number, number])[] = [
        [0.3, 0.4],
        [0.68, 0.4],
        [0.3, 0.78],
        [0.68, 0.78],
      ];
      const [fx, fy] = offsets[slot % 4] as readonly [number, number];
      const cx = gridX + seat.pos.x * cell + cell * fx;
      const cy = gridY + seat.pos.y * cell + cell * fy;
      const r = Math.max(5, Math.floor(cell * 0.19));
      g.fillStyle(INK, 1);
      g.fillRect(Math.round(cx - r - 1), Math.round(cy - r - 1), r * 2 + 2, r * 2 + 2);
      g.fillStyle(SUSPECT_COLORS[seat.suspect], 1);
      g.fillRect(Math.round(cx - r), Math.round(cy - r), r * 2, r * 2);
      if (!seat.active) {
        g.lineStyle(2, VGA.red, 1);
        g.lineBetween(cx - r, cy - r, cx + r, cy + r);
      }
      if (this.session.turn === seat.index && !this.session.over) {
        g.lineStyle(2, VGA.yellow, 1);
        g.strokeRect(gridX + seat.pos.x * cell + 1, gridY + seat.pos.y * cell + 1, cell - 2, cell - 2);
      }
    }

    this.drawPanel(g, winX + 8, panelY, winW - 16, panelH);
  }

  private drawPanel(g: Phaser.GameObjects.Graphics, x: number, y: number, w: number, h: number): void {
    bevelRect(g, x, y, w, h, { fill: MIX.silverLight });
    if (this.notebookOpen) {
      this.drawNotebook(g, x + 8, y + 8, w - 16, h - 16);
      return;
    }
    if (this.accuseOpen) {
      this.drawAccuse(g, x + 8, y + 8, w - 16, h - 16);
      return;
    }
    const shown = this.privateNote ? ` ${this.privateNote}` : "";
    const msg = this.add
      .text(x + 10, y + 6, `${this.session.message}${shown}`, {
        ...pixelTextStyle(12, hex(INK)),
        wordWrap: { width: w - 20, useAdvancedWrap: true },
      })
      .setDepth(2);
    this.layer?.add(msg);

    const seat = this.session.current;
    const mine = seat?.kind === "human" && !this.isFrozen() && !this.session.over;
    const by = y + 44;
    const buttons: ButtonSpec[] = [];
    const bw = Math.floor((w - 24) / 4);

    if (this.session.phase === "refute") {
      this.drawRefute(g, x + 8, by + 6, w - 16, mine);
      return;
    }
    if (!mine) {
      if (seat && seat.kind === "bot") {
        this.addText(x + 10, by + 10, `${seat.name} is playing...`, 14, hex(MIX.inkMuted), true);
      }
      return;
    }

    if (this.session.phase === "move") {
      if (this.session.dice) {
        this.addText(x + 10, by + 4, `Rolled ${this.session.dice.total} - tap a highlighted square.`, 12, hex(INK), true);
        if (this.session.reachable.size === 0) {
          buttons.push({
            label: "Stay put",
            x: x + 8,
            y: by + 34,
            w: 140,
            h: 40,
            primary: true,
            onClick: () => this.decide(() => this.stayPut()),
          });
        }
      } else {
        buttons.push(
          { label: "ROLL DICE", x: x + 8, y: by, w: 150, h: 42, primary: true, onClick: () => this.decide(() => this.session.roll()) },
          { label: "Accuse", x: x + 168, y: by, w: 110, h: 42, onClick: () => this.toggleAccuse() },
          { label: "Notebook", x: x + 288, y: by, w: 120, h: 42, onClick: () => { this.notebookOpen = true; this.layout(); } },
        );
        if (this.session.canPassage()) {
          buttons.push({ label: "Secret passage", x: x + 8, y: by + 52, w: 190, h: 38, onClick: () => this.decide(() => this.session.usePassage()) });
        }
        if (this.session.canStayAndSuggest()) {
          buttons.push({ label: "Stay & suggest", x: x + 208, y: by + 52, w: 180, h: 38, primary: true, onClick: () => this.decide(() => this.session.stayAndSuggest()) });
        }
      }
    } else if (this.session.phase === "suggest") {
      this.drawSuggest(g, x + 8, by, w - 16, mine);
      return;
    } else if (this.session.phase === "endturn") {
      buttons.push(
        { label: "Accuse", x: x + 8, y: by, w: 130, h: 42, onClick: () => this.toggleAccuse() },
        { label: "Notebook", x: x + 148, y: by, w: 130, h: 42, onClick: () => { this.notebookOpen = true; this.layout(); } },
        { label: "END TURN", x: x + 288, y: by, w: 160, h: 42, primary: true, onClick: () => this.decide(() => this.session.endTurn()) },
      );
    }
    this.drawButtons(g, buttons);
    void bw;
  }

  private stayPut(): void {
    const seat = this.session.current;
    this.session.dice = null;
    this.session.reachable = new Map();
    if (seat) {
      const room = roomAt(seat.pos.x, seat.pos.y);
      this.session.phase = room ? "suggest" : "endturn";
      this.session.message = room
        ? `${seat.name} stayed in the ${room.name}. Make a suggestion!`
        : `${seat.name} stays put. End turn or accuse.`;
    }
  }

  private drawSuggest(g: Phaser.GameObjects.Graphics, x: number, y: number, w: number, mine: boolean): void {
    void mine;
    const roomName = this.session.currentRoomId()
      ? (ROOMS.find((r) => r.id === this.session.currentRoomId())?.name ?? "")
      : "";
    this.addText(x + 2, y, `Suggest in the ${roomName}: pick a suspect and a weapon`, 12, hex(INK), true);
    const bw = Math.floor((w - 16) / 3);
    SUSPECTS.forEach((suspect, i) => {
      const bx = x + (i % 3) * (bw + 8);
      const by = y + 20 + Math.floor(i / 3) * 34;
      const selected = this.selSuspect === suspect.id;
      bevelRect(g, bx, by, bw, 28, { fill: selected ? TITLE : CHROME });
      this.addText(bx + bw / 2, by + 8, suspect.name.replace("Miss ", "").replace("Colonel ", "Col. ").replace("Reverend ", "Rev. ").replace("Professor ", "Prof. "), 12, hex(selected ? VGA.white : INK), true, 0.5);
      const zone = this.add.rectangle(bx, by, bw, 28, VGA.black, 0.001).setOrigin(0, 0).setInteractive({ useHandCursor: true });
      zone.on("pointerdown", () => { this.selSuspect = suspect.id; this.layout(); });
      this.layer?.add(zone);
    });
    WEAPONS.forEach((weapon, i) => {
      const bx = x + (i % 3) * (bw + 8);
      const by = y + 94 + Math.floor(i / 3) * 34;
      const selected = this.selWeapon === weapon.id;
      bevelRect(g, bx, by, bw, 28, { fill: selected ? TITLE : CHROME });
      this.addText(bx + bw / 2, by + 8, weapon.name, 12, hex(selected ? VGA.white : INK), true, 0.5);
      const zone = this.add.rectangle(bx, by, bw, 28, VGA.black, 0.001).setOrigin(0, 0).setInteractive({ useHandCursor: true });
      zone.on("pointerdown", () => { this.selWeapon = weapon.id; this.layout(); });
      this.layer?.add(zone);
    });
    const ready = this.selSuspect !== null && this.selWeapon !== null;
    this.drawButtons(g, [
      {
        label: ready ? "MAKE SUGGESTION" : "Pick suspect + weapon",
        x,
        y: y + 168,
        w: 210,
        h: 34,
        primary: ready,
        onClick: () => this.trySuggestion(),
      },
    ]);
  }

  private drawRefute(g: Phaser.GameObjects.Graphics, x: number, y: number, _w: number, mine: boolean): void {
    const pending = this.session.pendingRefutation;
    if (!pending) return;
    const refuter = this.session.seats[pending.current ?? -1];
    const suggester = this.session.seats[pending.suggester];
    const shieldPending =
      this.session.setupKind === "pass" && this.clearedShieldFor !== this.shieldKey();
    if (!refuter || refuter.kind !== "human" || shieldPending) {
      this.addText(x + 2, y, `${suggester?.name ?? "Someone"} suggested - waiting for cards...`, 12, hex(MIX.inkMuted), true);
      return;
    }
    void mine;
    this.addText(x + 2, y, `${refuter.name}: show one matching card to ${suggester?.name}:`, 12, hex(INK), true);
    const buttons: ButtonSpec[] = pending.candidates.map((cardId, i) => ({
      label: cardById(cardId)?.name ?? cardId,
      x: x + (i % 3) * 150,
      y: y + 26 + Math.floor(i / 3) * 40,
      w: 140,
      h: 34,
      primary: i === 0,
      onClick: () => this.decideShow(cardId),
    }));
    this.drawButtons(g, buttons);
  }

  private drawAccuse(g: Phaser.GameObjects.Graphics, x: number, y: number, w: number, h: number): void {
    void h;
    this.addText(x + 2, y, "Accusation - once only! Name all three:", 12, hex(VGA.maroon), true);
    const tabs: readonly { id: AccuseTab; label: string }[] = [
      { id: "suspect", label: SUSPECTS.find((s) => s.id === this.accSuspect)?.name ?? "Suspect" },
      { id: "weapon", label: WEAPONS.find((wk) => wk.id === this.accWeapon)?.name ?? "Weapon" },
      { id: "room", label: ROOMS.find((r) => r.id === this.accRoom)?.name ?? "Room" },
    ];
    const bw = Math.floor((w - 16) / 3);
    tabs.forEach((tab, i) => {
      const bx = x + i * (bw + 8);
      const active = this.accuseTab === tab.id;
      bevelRect(g, bx, y + 22, bw, 32, { fill: active ? TITLE : CHROME });
      this.addText(bx + bw / 2, y + 32, tab.label, 12, hex(active ? VGA.white : INK), true, 0.5);
      const zone = this.add.rectangle(bx, y + 22, bw, 32, VGA.black, 0.001).setOrigin(0, 0).setInteractive({ useHandCursor: true });
      zone.on("pointerdown", () => { this.accuseTab = tab.id; this.layout(); });
      this.layer?.add(zone);
    });
    const by = y + 64;
    const options: { label: string; pick: () => void; selected: boolean }[] = [];
    if (this.accuseTab === "suspect") {
      for (const s of SUSPECTS) options.push({ label: s.name, selected: this.accSuspect === s.id, pick: () => { this.accSuspect = s.id; } });
    } else if (this.accuseTab === "weapon") {
      for (const wp of WEAPONS) options.push({ label: wp.name, selected: this.accWeapon === wp.id, pick: () => { this.accWeapon = wp.id; } });
    } else {
      for (const r of ROOMS) options.push({ label: r.name, selected: this.accRoom === r.id, pick: () => { this.accRoom = r.id; } });
    }
    options.forEach((option, i) => {
      const bx = x + (i % 3) * (bw + 8);
      const oy = by + Math.floor(i / 3) * 34;
      bevelRect(g, bx, oy, bw, 28, { fill: option.selected ? VGA.yellow : CHROME });
      this.addText(bx + bw / 2, oy + 8, option.label, 12, hex(INK), true, 0.5);
      const zone = this.add.rectangle(bx, oy, bw, 28, VGA.black, 0.001).setOrigin(0, 0).setInteractive({ useHandCursor: true });
      zone.on("pointerdown", () => { option.pick(); this.layout(); });
      this.layer?.add(zone);
    });
    this.drawButtons(g, [
      {
        label: "CONFIRM ACCUSATION",
        x,
        y: y + 168,
        w: 230,
        h: 36,
        primary: true,
        onClick: () => this.decide(() => {
          this.accuseOpen = false;
          this.session.accuse(this.accSuspect, this.accWeapon, this.accRoom);
        }),
      },
      {
        label: "Cancel",
        x: x + 242,
        y: y + 168,
        w: 110,
        h: 36,
        onClick: () => { this.accuseOpen = false; this.refreshAfterAction(); },
      },
    ]);
  }

  private drawNotebook(g: Phaser.GameObjects.Graphics, x: number, y: number, w: number, h: number): void {
    void h;
    const seat = this.session.current;
    this.addText(x + 2, y, "Detective notebook (tap to mark/clear)", 12, hex(INK), true);
    if (!seat) return;
    this.addText(x + w - 2, y, `Hand ${seat.hand.length} - seen ${seat.notebook.size}`, 12, hex(MIX.inkMuted), false, 1);
    const groups: readonly { title: string; cards: readonly string[] }[] = [
      { title: "Suspects", cards: SUSPECTS.map((s) => `suspect:${s.id}`) },
      { title: "Weapons", cards: WEAPONS.map((wp) => `weapon:${wp.id}`) },
      { title: "Rooms", cards: ROOMS.map((r) => `room:${r.id}`) },
    ];
    const colW = Math.floor((w - 16) / 3);
    groups.forEach((group, gi) => {
      const gx = x + gi * (colW + 8);
      this.addText(gx + 2, y + 22, group.title, 12, hex(TITLE), true);
      group.cards.forEach((cardId, i) => {
        const ey = y + 40 + i * 15;
        const seen = seat.notebook.has(cardId);
        const own = seat.hand.includes(cardId);
        pixelRect(g, gx + 2, ey + 1, 10, 10, seen ? TITLE : PAPER);
        g.lineStyle(1, INK, 1);
        g.strokeRect(gx + 2.5, ey + 1.5, 9, 9);
        const label = (cardById(cardId)?.name ?? cardId) + (own ? " (yours)" : "");
        this.addText(gx + 16, ey, label, 12, hex(seen ? INK : MIX.inkMuted), false);
        const zone = this.add.rectangle(gx, ey - 2, colW, 16, VGA.black, 0.001).setOrigin(0, 0).setInteractive({ useHandCursor: true });
        zone.on("pointerdown", () => {
          this.session.toggleNotebook(seat.index, cardId);
          this.layout();
        });
        this.layer?.add(zone);
      });
    });
    this.drawButtons(g, [
      {
        label: "Close notebook",
        x,
        y: y + h - 32,
        w: 170,
        h: 30,
        primary: true,
        onClick: () => {
          this.notebookOpen = false;
          this.layout();
        },
      },
    ]);
  }

  private drawButtons(g: Phaser.GameObjects.Graphics, buttons: readonly ButtonSpec[]): void {
    for (const button of buttons) {
      if (button.h <= 8) continue;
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
      this.accuseOpen = false;
      this.notebookOpen = false;
      this.layout();
    });
    keyboard.on("keydown-N", () => {
      this.notebookOpen = !this.notebookOpen;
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
    for (const control of ["roll", "accuse", "notebook", "hint"]) {
      this.shell.consumePress(0, control);
    }
  }

  private isFrozen(): boolean {
    return this.shell.isPaused() || this.shell.isDialogOpen() || this.passShieldOpen;
  }

  private canHumanAct(): boolean {
    return !this.session.over && !this.isFrozen() && this.session.current?.kind === "human";
  }

  private onCellTap(x: number, y: number): void {
    if (!this.canHumanAct() || this.session.phase !== "move" || !this.session.dice) return;
    this.decide(() => this.session.moveTo(x, y));
  }

  private primaryAction(): void {
    if (this.isFrozen()) return;
    if (this.session.phase === "refute") return;
    if (!this.canHumanAct()) return;
    if (this.session.phase === "move" && !this.session.dice) {
      this.decide(() => this.session.roll());
    } else if (this.session.phase === "endturn") {
      this.decide(() => this.session.endTurn());
    } else if (this.session.phase === "suggest") {
      this.trySuggestion();
    }
  }

  private trySuggestion(): void {
    if (!this.canHumanAct() || this.session.phase !== "suggest") return;
    if (!this.selSuspect || !this.selWeapon) return;
    const suspect = this.selSuspect;
    const weapon = this.selWeapon;
    this.decide(() => {
      const outcome = this.session.makeSuggestion(suspect, weapon);
      this.noteOutcome(outcome);
    });
  }

  private decideShow(cardId: string): void {
    this.decide(() => {
      const outcome = this.session.showCard(cardId);
      this.noteOutcome(outcome);
    });
  }

  private noteOutcome(outcome: { suggester: number; cardId: string | null } | null): void {
    if (!outcome?.cardId) return;
    const suggester = this.session.seats[outcome.suggester];
    if (suggester?.kind === "human" && this.session.setupKind === "vsBot") {
      this.privateNote = `Shown to you: ${cardById(outcome.cardId)?.name ?? outcome.cardId}.`;
    }
  }

  private toggleAccuse(): void {
    if (this.session.phase === "refute" || this.session.over) return;
    this.accuseOpen = !this.accuseOpen;
    if (this.accuseOpen) this.notebookOpen = false;
    this.layout();
  }

  private showHint(): void {
    if (!this.canHumanAct()) return;
    const seat = this.session.current;
    if (!seat) return;
    if (this.session.setupKind === "pass") {
      this.privateNote = "Notebook marks stick per player - check yours before you accuse!";
      this.layout();
      return;
    }
    const sets = this.session.deduce(seat.index);
    this.privateNote = `Still possible: ${sets.suspect.size} suspects, ${sets.weapon.size} weapons, ${sets.room.size} rooms.`;
    this.layout();
  }

  /** Run a human action and then handle shields/bots. */
  private decide(run: () => void): void {
    run();
    this.refreshAfterAction();
  }

  private refreshAfterAction(): void {
    this.layout();
    this.refreshHud();
    this.afterTurnChange();
    this.maybeScheduleBot();
  }

  private shieldKey(): string {
    const pending = this.session.pendingRefutation;
    if (!pending) return "";
    return `${pending.suggester}:${pending.current ?? -1}:${pending.suspect}:${pending.weapon}:${pending.roomId}:${this.session.turn}`;
  }

  private afterTurnChange(): void {
    const session = this.session;
    if (session.setupKind !== "pass" || session.over) return;
    const pending = session.pendingRefutation;
    const pendingCurrent = pending?.current;
    if (session.phase === "refute" && pendingCurrent !== null && pendingCurrent !== undefined) {
      const key = this.shieldKey();
      if (this.clearedShieldFor !== key && this.shieldedFor !== key) {
        const refuter = session.seats[pendingCurrent];
        if (refuter && refuter.kind === "human") {
          this.shieldedFor = key;
          this.passShieldOpen = true;
          this.shell.passTurn(refuter.name, () => {
            this.passShieldOpen = false;
            this.clearedShieldFor = key;
            this.layout();
            this.maybeScheduleBot();
          });
        }
      }
    }
  }

  /* ---------------------------------- bot ---------------------------------- */

  private maybeScheduleBot(): void {
    this.cancelBot();
    if (this.destroyed || !this.created || this.session.over || this.isFrozen()) return;
    if (this.session.phase === "refute" && this.session.pendingRefutation?.current !== null) return;
    if (this.session.current?.kind !== "bot") return;
    this.botTimer = this.time.delayedCall(650, () => {
      if (this.destroyed) return;
      if (this.isFrozen()) {
        this.maybeScheduleBot();
        return;
      }
      if (this.session.botStep()) {
        this.layout();
        this.refreshHud();
        this.afterTurnChange();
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
    const seat = session.current;
    const room = session.currentRoomId()
      ? (ROOMS.find((r) => r.id === session.currentRoomId())?.name ?? "-")
      : "Hallway";
    this.shell.setChip("turn", session.over ? "Over" : (seat?.name ?? "-"));
    this.shell.setChip("room", room);
    this.shell.setChip("dice", session.dice ? String(session.dice.total) : "-");
    this.shell.setChip("hand", seat ? String(seat.hand.length) : "-");
    this.shell.setChip("seen", seat ? String(seat.notebook.size) : "-");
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
        title: winnerSeat ? `${winnerSeat.name} solved it!` : "Case unsolved",
        body: `The case file was: ${session.peekCaseFile()}.`,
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
