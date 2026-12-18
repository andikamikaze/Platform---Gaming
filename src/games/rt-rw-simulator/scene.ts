/*
 * Phaser view for RT/RW Simulator prototype: top-down RW map on the
 * left (player walks to field locations), citizen chat + reply options
 * on the right. Rules live in logic.ts/session.ts.
 *
 * Logical art space is 480x270 (PRD Dasar); the scene scales it to the
 * host viewport and draws chunky nearest-neighbour pixel blocks.
 */
import Phaser from "phaser";
import { VGA, MIX, hex } from "../../engine/pixel";
import type { GameShell } from "../../shell/GameShell";
import { MAP_H, MAP_W, MESSAGES, type Direction } from "./logic";
import { RtRwSession } from "./session";

export interface RtRwHooks {
  onHelp: () => void;
  onCheats: () => void;
}

const TILE = 20;

export class RtRwScene extends Phaser.Scene {
  private readonly shell: GameShell;
  private readonly hooks: RtRwHooks;
  readonly session: RtRwSession;
  private layer: Phaser.GameObjects.Container | null = null;
  private created = false;
  private destroyed = false;

  constructor(shell: GameShell, hooks: RtRwHooks) {
    super("rt-rw-simulator");
    this.shell = shell;
    this.hooks = hooks;
    this.session = new RtRwSession({
      onHud: () => this.layout(),
      onResult: (score) => this.showResult(score),
    });
  }

  create(): void {
    this.created = true;
    this.cameras.main.setBackgroundColor(hex(VGA.teal));
    this.layout();
    this.bindInput();
    this.scale.on("resize", this.layout, this);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => this.shutdown());
    this.refreshHud();
  }

  update(_time: number, _delta: number): void {
    void _time;
    void _delta;
    if (this.shell.consumePress(0, "up")) this.step("up");
    if (this.shell.consumePress(0, "down")) this.step("down");
    if (this.shell.consumePress(0, "left")) this.step("left");
    if (this.shell.consumePress(0, "right")) this.step("right");
    if (this.shell.consumePress(0, "respond")) this.choose(0);
    if (this.shell.consumePress(0, "hint")) this.showHint();
  }

  setPaused(paused: boolean): void {
    if (paused) this.scene.pause();
    else this.scene.resume();
  }

  restartLevel(): void {
    this.shell.hideDialog("result");
    this.session.restart();
    this.layout();
    this.refreshHud();
  }

  /** Pause menu: wipe saved progress and start a fresh run from week 1. */
  newGame(): void {
    this.shell.hideDialog("result");
    this.shell.hideDialog("help");
    this.shell.hideDialog("cheats");
    this.session.newGame();
    this.layout();
    this.refreshHud();
  }

  private shutdown(): void {
    this.destroyed = true;
    this.layer?.destroy(true);
    this.layer = null;
  }

  private refreshHud(): void {
    const m = this.session.meters;
    this.shell.setChip("trust", String(m.trust));
    this.shell.setChip("harmony", String(m.harmony));
    this.shell.setChip("security", String(m.security));
    this.shell.setChip("cash", `Rp${m.cash}`);
    this.shell.setChip("msg", this.session.over ? "SELESAI" : `${this.session.messageIndex + 1}/${MESSAGES.length}`);
  }

  private showResult(score: number): void {
    this.refreshHud();
    this.shell.showDialog("result", {
      title: "Minggu Selesai",
      body: `Minggu ke-${this.session.week} selesai. Skor kerukunan RW: ${score}/100. Kepercayaan ${this.session.meters.trust}, kerukunan ${this.session.meters.harmony}, keamanan ${this.session.meters.security}, kas Rp${this.session.meters.cash}. Terbaik: ${this.session.bestScore}.`,
      actions: [
        {
          label: "Minggu Berikutnya",
          variant: "primary",
          onClick: () => {
            this.shell.hideDialog("result");
            this.session.nextWeek();
            this.layout();
          },
        },
        { label: "Ulang dari Awal", onClick: () => this.restartLevel() },
      ],
    });
  }

  private step(dir: Direction): void {
    if (this.shell.isPaused() || this.shell.isDialogOpen() || this.session.over) return;
    this.session.move(dir);
  }

  private choose(index: number): void {
    if (this.shell.isPaused() || this.shell.isDialogOpen() || this.session.over) return;
    const option = this.session.message?.options[index];
    if (option) this.session.chooseOption(option);
  }

  private showHint(): void {
    const msg = this.session.message;
    if (!msg) return;
    if (msg.fieldRequired && msg.fieldTile && !this.session.visitedField) {
      const dx = msg.fieldTile.x - this.session.pos.x;
      const dy = msg.fieldTile.y - this.session.pos.y;
      this.session.notice = `Lokasi: ${dx > 0 ? `${dx} kanan` : dx < 0 ? `${-dx} kiri` : ""} ${dy > 0 ? `${dy} bawah` : dy < 0 ? `${-dy} atas` : ""}`.trim() || "Sudah di lokasi.";
    } else {
      this.session.notice = "Pilih balasan 1–3. Yang sopan biasanya menjaga kerukunan.";
    }
    this.layout();
  }

  private bindInput(): void {
    const kb = this.input.keyboard;
    if (!kb) return;
    const move = (dir: Direction) => () => this.step(dir);
    kb.on("keydown-UP", move("up"));
    kb.on("keydown-DOWN", move("down"));
    kb.on("keydown-LEFT", move("left"));
    kb.on("keydown-RIGHT", move("right"));
    kb.on("keydown-W", move("up"));
    kb.on("keydown-S", move("down"));
    kb.on("keydown-A", move("left"));
    kb.on("keydown-D", move("right"));
    kb.on("keydown-ONE", () => this.choose(0));
    kb.on("keydown-TWO", () => this.choose(1));
    kb.on("keydown-THREE", () => this.choose(2));
    kb.on("keydown-H", () => this.toggle("help", this.hooks.onHelp));
    kb.on("keydown-C", () => this.toggle("cheats", this.hooks.onCheats));
    kb.on("keydown-R", () => {
      if (!this.shell.isPaused() && !this.shell.isDialogOpen()) this.restartLevel();
    });
  }

  private toggle(name: "help" | "cheats", open: () => void): void {
    if (this.shell.isDialogOpen(name)) this.shell.hideDialog(name);
    else if (!this.shell.isDialogOpen()) open();
  }

  private layout(): void {
    if (!this.created || this.destroyed) return;
    this.layer?.destroy(true);
    const layer = this.add.container(0, 0).setDepth(0);
    this.layer = layer;
    const W = this.scale.width || 480;
    const H = this.scale.height || 270;
    const u = Math.max(0.5, Math.min(W / 480, H / 270));
    const ox = (W - 480 * u) / 2;
    const oy = (H - 270 * u) / 2;
    const X = (x: number) => ox + x * u;
    const Y = (y: number) => oy + y * u;
    const g = this.add.graphics().setDepth(1);
    layer.add(g);

    g.fillStyle(VGA.teal, 1);
    g.fillRect(0, 0, W, H);
    // Map ground + houses
    g.fillStyle(MIX.deepGreen, 1);
    g.fillRect(X(4), Y(18), X(300) - X(4), Y(178) - Y(18));
    for (let ty = 0; ty < MAP_H; ty += 1) {
      for (let tx = 0; tx < MAP_W; tx += 1) {
        const px = X(4 + tx * TILE);
        const py = Y(18 + ty * TILE);
        const s = TILE * u;
        if ((tx * 7 + ty * 13) % 5 === 0) {
          g.fillStyle(0xd26900, 1);
          g.fillRect(px + s * 0.12, py + s * 0.25, s * 0.76, s * 0.62);
          g.fillStyle(VGA.maroon, 1);
          g.fillRect(px + s * 0.05, py + s * 0.08, s * 0.9, s * 0.24);
        } else if ((tx + ty) % 4 === 0) {
          g.fillStyle(VGA.green, 1);
          g.fillRect(px + 1, py + 1, s - 2, 2);
        }
      }
    }
    // Balai warga marker
    g.fillStyle(VGA.blue, 1);
    g.fillRect(X(4 + 7 * TILE), Y(18 + 4 * TILE), TILE * u, TILE * u);

    const session = this.session;
    const msg = session.message;
    if (msg?.fieldRequired && msg.fieldTile && !session.visitedField) {
      const mx = X(4 + msg.fieldTile.x * TILE + TILE / 2);
      const my = Y(18 + msg.fieldTile.y * TILE);
      g.fillStyle(VGA.yellow, 1);
      g.fillCircle(mx, my, 8 * u);
    }
    // Player
    const px = X(4 + session.pos.x * TILE + 3);
    const py = Y(18 + session.pos.y * TILE + 3);
    g.fillStyle(VGA.black, 1);
    g.fillRect(px + 2 * u, py + 12 * u, 12 * u, 4 * u);
    g.fillStyle(0xd26900, 1);
    g.fillRect(px, py, 14 * u, 14 * u);
    g.fillStyle(VGA.white, 1);
    g.fillRect(px + 4 * u, py + 3 * u, 6 * u, 5 * u);

    const text = (x: number, y: number, str: string, size: number, color = "#ffffff", wrap = 0) => {
      const style: Phaser.Types.GameObjects.Text.TextStyle = {
        fontFamily: "monospace",
        fontSize: `${Math.max(8, Math.round(size * u))}px`,
        color,
      };
      if (wrap > 0) style.wordWrap = { width: wrap * u };
      const t = this.add.text(X(x), Y(y), str, style).setDepth(3);
      layer.add(t);
      return t;
    };

    text(6, 4, "RW 05 — PETA LAPANGAN", 11, "#ffe27a");
    text(6, 182, session.notice, 10, "#ffffff", 296);
    text(6, 252, "Panah/WASD jalan • 1–3 balas • H bantuan", 9, "#bfe8ff");

    // Chat panel
    g.fillStyle(VGA.white, 1);
    g.fillRect(X(312), Y(8), X(472) - X(312), Y(262) - Y(8));
    g.fillStyle(VGA.navy, 1);
    g.fillRect(X(312), Y(8), X(472) - X(312), Y(26) - Y(8));
    text(318, 13, "Grup WA Warga", 11, "#ffffff");
    if (msg) {
      text(318, 32, msg.from, 10, "#0b3d91");
      text(318, 48, msg.text, 10, "#111111", 150);
      if (msg.fieldRequired && !session.visitedField) {
        text(318, 118, "→ datangi penanda ! dulu", 9, "#b3540a");
      }
      msg.options.forEach((option, i) => {
        const by = 132 + i * 34;
        g.fillStyle(i === 0 ? VGA.blue : VGA.silver, 1);
        g.fillRect(X(318), Y(by), X(466) - X(318), Y(by + 28) - Y(by));
        const t = text(322, by + 7, `${i + 1}. ${option.label}`, 10, i === 0 ? "#ffffff" : "#111111");
        const zone = this.add.zone(X(392), Y(by + 14), 148 * u, 28 * u).setDepth(4).setInteractive({ useHandCursor: true });
        zone.on("pointerdown", () => this.choose(i));
        layer.add(zone);
        void t;
      });
    } else {
      text(318, 40, "Tidak ada pesan baru.", 10, "#111111");
    }
    this.refreshHud();
  }
}
