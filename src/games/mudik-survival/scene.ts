/*
 * Phaser view for Mudik Survival prototype: vehicle/goal picking,
 * a route progress map, resource panel and leg-action buttons.
 * Rules live in logic.ts/session.ts. Logical space 480x270.
 */
import Phaser from "phaser";
import { VGA, MIX, hex } from "../../engine/pixel";
import type { GameShell } from "../../shell/GameShell";
import { DESTINATIONS, GOALS, VEHICLES, type LegAction } from "./logic";
import { MudikSession } from "./session";

export interface MudikHooks {
  onHelp: () => void;
  onCheats: () => void;
}

export class MudikSurvivalScene extends Phaser.Scene {
  private readonly shell: GameShell;
  private readonly hooks: MudikHooks;
  readonly session: MudikSession;
  private layer: Phaser.GameObjects.Container | null = null;
  private created = false;
  private destroyed = false;

  constructor(shell: GameShell, hooks: MudikHooks) {
    super("mudik-survival");
    this.shell = shell;
    this.hooks = hooks;
    this.session = new MudikSession({
      onHud: () => this.layout(),
      onResult: (score, won) => this.showResult(score, won),
    });
  }

  create(): void {
    this.created = true;
    this.cameras.main.setBackgroundColor(hex(MIX.deepTeal));
    this.layout();
    this.bindInput();
    this.scale.on("resize", this.layout, this);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => this.shutdown());
    this.refreshHud();
  }

  update(_time: number, _delta: number): void {
    void _time;
    void _delta;
    if (this.shell.consumePress(0, "lanjut")) this.act("lanjut");
    if (this.shell.consumePress(0, "pintasan")) this.act("pintasan");
    if (this.shell.consumePress(0, "tol")) this.act("tol");
    if (this.shell.consumePress(0, "istirahat")) this.act("istirahat");
    if (this.shell.consumePress(0, "bekal")) this.act("bekal");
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

  /** Pause menu: wipe progress and return to the run setup. */
  newGame(): void {
    this.shell.hideDialog("result");
    this.shell.hideDialog("cheats");
    this.shell.hideDialog("help");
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
    const run = this.session.run;
    this.shell.setChip("pos", run ? `${run.pos}/${run.legsTotal}` : "-");
    this.shell.setChip("fuel", run ? `${run.fuel}` : "-");
    this.shell.setChip("food", run ? `${run.food}` : "-");
    this.shell.setChip("stamina", run ? `${run.stamina}` : "-");
    this.shell.setChip("money", run ? `Rp${run.money}` : "-");
    this.shell.setChip("best", `${this.session.bestScore}`);
  }

  private showResult(score: number, won: boolean): void {
    this.refreshHud();
    this.shell.showDialog("result", {
      title: won ? "Sampai Kampung!" : "Perjalanan Berhenti",
      body: won
        ? `Kamu sampai tujuan. Skor mudik: ${score}. Terbaik: ${this.session.bestScore}. Bus/Kereta baru mungkin terbuka!`
        : "Mudik tahun ini belum berhasil. Istirahat dan bensin adalah nyawa perjalanan.",
      actions: [{ label: "Pakai Kendaraan Lain", variant: "primary", onClick: () => this.restartLevel() }],
    });
  }

  private act(action: LegAction): void {
    if (this.shell.isPaused() || this.shell.isDialogOpen()) return;
    this.session.act(action);
  }

  private pick(index: number): void {
    const s = this.session;
    if (s.phase === "pickVehicle") {
      const vehicle = VEHICLES[index];
      if (vehicle) s.pickVehicle(vehicle.id);
    } else if (s.phase === "pickDestination") {
      const dest = DESTINATIONS[index];
      if (dest) s.pickDestination(dest.id);
    } else if (s.phase === "pickGoal") {
      const goal = GOALS[index];
      if (goal) s.pickGoal(goal.id);
    } else if (s.phase === "run") {
      const actions: LegAction[] = ["lanjut", "pintasan", "tol", "istirahat", "bekal"];
      const action = actions[index];
      if (action) this.act(action);
    }
  }

  private bindInput(): void {
    const kb = this.input.keyboard;
    if (!kb) return;
    kb.on("keydown-ONE", () => this.pick(0));
    kb.on("keydown-TWO", () => this.pick(1));
    kb.on("keydown-THREE", () => this.pick(2));
    kb.on("keydown-FOUR", () => this.pick(3));
    kb.on("keydown-FIVE", () => this.pick(4));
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
    const button = (x: number, y: number, w: number, h: number, label: string, color: number, cb: () => void) => {
      g.fillStyle(color, 1);
      g.fillRect(X(x), Y(y), w * u, h * u);
      text(x + 8, y + h / 2 - 6, label, 11, "#ffffff");
      const zone = this.add.zone(X(x + w / 2), Y(y + h / 2), w * u, h * u).setDepth(4).setInteractive({ useHandCursor: true });
      zone.on("pointerdown", cb);
      layer.add(zone);
    };

    g.fillStyle(VGA.teal, 1);
    g.fillRect(0, 0, W, H);
    const s = this.session;

    if (s.phase === "pickVehicle") {
      text(16, 14, "PILIH KENDARAAN MUDIK", 16, "#ffe27a");
      text(16, 36, "Tiap kendaraan punya biaya & rasa berbeda. Selesai mudik membuka yang terkunci.", 10, "#ffffff", 440);
      VEHICLES.forEach((v, i) => {
        const locked = !s.isUnlocked(v.id);
        button(16 + i * 114, 80, 104, 110, `${i + 1}. ${v.name}`, locked ? VGA.gray : [VGA.red, VGA.blue, 0xd26900, VGA.purple][i] ?? VGA.blue, () => this.pick(i));
        text(24 + i * 114, 140, locked ? `TERKUNCI\nselesaikan mudik` : `Bensin ${v.fuelCost}/leg`, 9, "#ffffff");
      });
    } else if (s.phase === "pickDestination") {
      text(16, 14, "PILIH TUJUAN MUDIK", 16, "#ffe27a");
      text(16, 36, "Rute lebih jauh melelahkan, tetapi skor akhir bisa lebih tinggi.", 10, "#ffffff", 440);
      DESTINATIONS.forEach((dest, i) => {
        button(16 + i * 156, 70, 144, 90, `${i + 1}. ${dest.name}`, [VGA.maroon, VGA.blue, VGA.purple][i] ?? VGA.blue, () => this.pick(i));
        text(24 + i * 156, 124, `${dest.hint} (${dest.legs} leg)`, 9, "#ffffff", 130);
      });
    } else if (s.phase === "pickGoal") {
      text(16, 14, "APA TUJUAN EMOSIONALMU?", 16, "#ffe27a");
      GOALS.forEach((goal, i) => {
        button(16 + i * 156, 70, 144, 90, `${i + 1}. ${goal.name}`, [VGA.maroon, VGA.green, VGA.purple][i] ?? VGA.blue, () => this.pick(i));
        text(24 + i * 156, 124, goal.hint, 9, "#ffffff", 130);
      });
    } else if (s.run) {
      const run = s.run;
      text(16, 12, `PERJALANAN PULANG — naik ${run.vehicle.toUpperCase()}`, 14, "#ffe27a");
      // Route
      g.fillStyle(VGA.silver, 1);
      g.fillRect(X(24), Y(88), X(456) - X(24), 5 * u);
      const legStep = 432 / run.legsTotal;
      for (let i = 0; i <= run.legsTotal; i += 1) {
        const nx = X(24 + i * legStep);
        g.fillStyle(i <= run.pos ? VGA.yellow : VGA.white, 1);
        g.fillCircle(nx, Y(90), (i === run.pos ? 11 : 7) * u);
      }
      text(308, 56, "TUJUAN", 10, "#ffffff");
      text(16, 56, "KOTA", 10, "#ffffff");
      g.fillStyle(0xd26900, 1);
      g.fillRect(X(20 + run.pos * legStep), Y(70), 26 * u, 14 * u);

      text(16, 112, `Bensin ${run.fuel}   Makanan ${run.food}   Uang Rp${run.money}\nStamina ${run.stamina}   Mood keluarga ${run.mood}   Leg ke-${run.legs + 1}`, 12, "#ffffff", 448);
      text(16, 146, run.notice, 11, "#ffe27a", 448);

      const actions: Array<[LegAction, string]> = [
        ["lanjut", "1 Jalan Terus"],
        ["pintasan", "2 Tikus"],
        ["tol", "3 Tol"],
        ["istirahat", "4 Istirahat"],
        ["bekal", "5 Bekal"],
      ];
      actions.forEach(([action, label], i) => {
        button(16 + i * 92, 196, 84, 44, label, [VGA.blue, VGA.maroon, VGA.green, VGA.purple, VGA.teal][i] ?? VGA.blue, () => this.act(action));
      });
    }
    this.refreshHud();
  }
}
