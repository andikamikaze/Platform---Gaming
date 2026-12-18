/*
 * Phaser view for WNI Simulator: one top-down hub from birth to old
 * age. Bab 0 actions and adult job shifts are selected-day panels;
 * avatar movement is free on the hub tile map. Rules in logic/bab0/
 * adult/session. Logical space 480x270.
 */
import Phaser from "phaser";
import { VGA, MIX, hex } from "../../engine/pixel";
import type { GameShell } from "../../shell/GameShell";
import { ADULT_JOBS, jobsByBab, type AdultJob } from "./adult";
import type { Direction } from "./logic";
import { WniSession } from "./session";

export interface WniHooks {
  onHelp: () => void;
  onCheats: () => void;
}

const ZONES: Record<string, { x: number; y: number }> = {
  Rumah: { x: 2, y: 3 },
  "Kamar Bayi": { x: 2, y: 2 },
  Posyandu: { x: 7, y: 1 },
  Kelurahan: { x: 4, y: 6 },
  Halaman: { x: 9, y: 5 },
  "PAUD/TK": { x: 11, y: 2 },
  "Sekolah Dasar": { x: 8, y: 5 },
  SMP: { x: 11, y: 4 },
  "SMA/SMK": { x: 12, y: 3 },
  "Tempat PKL": { x: 5, y: 5 },
  Kantor: { x: 9, y: 6 },
  "Kos Transisi": { x: 3, y: 5 },
  Kota: { x: 13, y: 5 },
  Kampus: { x: 13, y: 2 },
};

export class WniScene extends Phaser.Scene {
  private readonly shell: GameShell;
  private readonly hooks: WniHooks;
  readonly session: WniSession;
  private layer: Phaser.GameObjects.Container | null = null;
  private created = false;
  private destroyed = false;
  private avatar = { x: 7, y: 3 };
  private faceDir: Direction = "down";
  private adultBab: AdultJob["bab"] = 1;

  constructor(shell: GameShell, hooks: WniHooks) {
    super("wni-simulator");
    this.shell = shell;
    this.hooks = hooks;
    this.session = new WniSession({
      onHud: () => this.layout(),
      onResult: (report) => {
        this.shell.showDialog("result", {
          title: `Life Grade ${report.grade} — ${report.gradeTitle}`,
          body: `Skor akhir ${report.score}/1000 pada usia ${this.session.life.ageYears}. Terbaik: ${this.session.bestScore}. Legacy membuka bonus kecil untuk run berikutnya.`,
          actions: [
            {
              label: "Kehidupan Baru",
              variant: "primary",
              onClick: () => {
                this.session.restartToCreate();
                this.layout();
              },
            },
          ],
        });
      },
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
    if (this.shell.consumePress(0, "up")) this.moveAvatar("up");
    if (this.shell.consumePress(0, "down")) this.moveAvatar("down");
    if (this.shell.consumePress(0, "left")) this.moveAvatar("left");
    if (this.shell.consumePress(0, "right")) this.moveAvatar("right");
    if (this.shell.consumePress(0, "act")) this.padAct();
    if (this.shell.consumePress(0, "rest")) {
      this.session.restDay();
      this.layout();
    }
    if (this.shell.consumePress(0, "year")) {
      this.session.advanceYear();
      this.layout();
    }
  }

  setPaused(paused: boolean): void {
    if (paused) this.scene.pause();
    else this.scene.resume();
  }

  restartLevel(): void {
    this.shell.hideDialog("result");
    this.session.restartToCreate();
    this.avatar = { x: 7, y: 3 };
    this.layout();
    this.refreshHud();
  }

  /** Pause menu: wipe the saved life and start over from the create screen. */
  newGame(): void {
    this.shell.hideDialog("result");
    this.shell.hideDialog("help");
    this.shell.hideDialog("cheats");
    this.session.newGame();
    this.adultBab = 1;
    this.avatar = { x: 7, y: 3 };
    this.layout();
    this.refreshHud();
  }

  private shutdown(): void {
    this.destroyed = true;
    this.layer?.destroy(true);
    this.layer = null;
  }

  private refreshHud(): void {
    const life = this.session.life;
    const phaseLabel =
      life.phase === "create" ? "LAHIR" : life.phase === "bab0" ? `BAB 0 · ${this.session.subphase.ageLabel}` : life.phase === "adult" ? `BAB ${this.adultBab} · ${life.ageYears} THN` : "REPORT";
    this.shell.setChip("age", life.phase === "create" ? "-" : `${life.ageYears} thn`);
    this.shell.setChip("phase", phaseLabel);
    this.shell.setChip("money", `Rp${life.money.toLocaleString("id-ID")}`);
    this.shell.setChip("energy", `${Math.round(life.stats.energy)}`);
    this.shell.setChip("health", `${Math.round(life.stats.health)}`);
    this.shell.setChip("stress", `${Math.round(life.stats.stress)}`);
    this.shell.setChip("best", `${life.bestScore}`);
  }

  private moveAvatar(dir: Direction): void {
    if (this.session.phase === "dead" || this.session.phase === "create") return;
    this.faceDir = dir;
    if (dir === "up") this.avatar.y = Math.max(0, this.avatar.y - 1);
    if (dir === "down") this.avatar.y = Math.min(8, this.avatar.y + 1);
    if (dir === "left") this.avatar.x = Math.max(0, this.avatar.x - 1);
    if (dir === "right") this.avatar.x = Math.min(14, this.avatar.x + 1);
    this.layout();
  }

  private padAct(): void {
    const s = this.session;
    if (s.phase === "bab0") {
      const next = s.subphase.actions.find((a) => a.required && !s.life.requiredDone.includes(a.id)) ?? s.subphase.actions[0];
      if (next) {
        this.teleportToZone(next.zone);
        s.performBab0Action(next.id);
      }
    } else if (s.phase === "adult") {
      const job = jobsByBab(this.adultBab)[0];
      if (job) this.performJob(job);
    }
  }

  private teleportToZone(zone: string): void {
    const point = ZONES[zone];
    if (point) this.avatar = { ...point };
  }

  private performJob(job: AdultJob): void {
    const idx = ADULT_JOBS.indexOf(job);
    this.avatar = { x: 1 + (idx % 13), y: 1 + (Math.floor(idx / 13) % 7) };
    this.session.performJob(job.id);
  }

  private bindInput(): void {
    const kb = this.input.keyboard;
    if (!kb) return;
    const move = (dir: Direction) => () => {
      if (!this.shell.isPaused() && !this.shell.isDialogOpen()) this.moveAvatar(dir);
    };
    kb.on("keydown-UP", move("up"));
    kb.on("keydown-DOWN", move("down"));
    kb.on("keydown-LEFT", move("left"));
    kb.on("keydown-RIGHT", move("right"));
    kb.on("keydown-W", move("up"));
    kb.on("keydown-S", move("down"));
    kb.on("keydown-A", move("left"));
    kb.on("keydown-D", move("right"));
    for (let n = 1; n <= 9; n += 1) {
      kb.on(`keydown-${["ZERO", "ONE", "TWO", "THREE", "FOUR", "FIVE", "SIX", "SEVEN", "EIGHT", "NINE"][n]}`, () => this.numberKey(n));
    }
    kb.on("keydown-Q", () => {
      if (this.session.phase === "adult") {
        this.adultBab = (Math.max(1, this.adultBab - 1) as AdultJob["bab"]);
        this.layout();
      }
    });
    kb.on("keydown-E", () => {
      if (this.session.phase === "adult") {
        this.adultBab = (Math.min(this.session.life.babUnlocked, this.adultBab + 1) as AdultJob["bab"]);
        this.layout();
      }
    });
    kb.on("keydown-R", () => {
      if (this.session.phase === "adult") this.session.restDay();
    });
    kb.on("keydown-T", () => {
      if (this.session.phase === "adult") this.session.advanceYear();
    });
    kb.on("keydown-H", () => this.toggle("help", this.hooks.onHelp));
    kb.on("keydown-C", () => this.toggle("cheats", this.hooks.onCheats));
  }

  private toggle(name: "help" | "cheats", open: () => void): void {
    if (this.shell.isDialogOpen(name)) this.shell.hideDialog(name);
    else if (!this.shell.isDialogOpen()) open();
  }

  private numberKey(n: number): void {
    if (this.shell.isPaused() || this.shell.isDialogOpen()) return;
    const s = this.session;
    if (s.phase === "create") {
      if (n === 1) s.startLife("L");
      if (n === 2) s.startLife("P");
      return;
    }
    if (s.phase === "bab0") {
      const action = s.subphase.actions[n - 1];
      if (action) {
        this.teleportToZone(action.zone);
        s.performBab0Action(action.id);
      }
      return;
    }
    if (s.phase === "adult") {
      const job = jobsByBab(this.adultBab)[n - 1];
      if (job) this.performJob(job);
    }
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
      const shown = label.length > 23 ? `${label.slice(0, 22)}…` : label;
      text(x + 6, y + h / 2 - 6, shown, 9, "#ffffff", w - 12);
      const zone = this.add.zone(X(x + w / 2), Y(y + h / 2), w * u, h * u).setDepth(4).setInteractive({ useHandCursor: true });
      zone.on("pointerdown", cb);
      layer.add(zone);
    };

    const s = this.session;
    const life = s.life;
    g.fillStyle(MIX.deepTeal, 1);
    g.fillRect(0, 0, W, H);

    if (life.phase === "create") {
      text(24, 26, "WNI SIMULATOR", 22, "#ffe27a");
      text(24, 56, "Satu kehidupan dari kelahiran sampai meninggal.\nPilih gender untuk memulai:", 11, "#ffffff");
      button(24, 96, 180, 52, "1  Laki-laki", VGA.blue, () => s.startLife("L"));
      button(220, 96, 180, 52, "2  Perempuan", VGA.maroon, () => s.startLife("P"));
      text(24, 170, life.bestScore > 0 ? `Terbaik sebelumnya: ${life.bestScore} (Grade ${life.bestGrade})` : "Bab 0 menunggumu di rumah keluarga.", 10, "#bfe8ff");
      this.refreshHud();
      return;
    }

    // Hub map in 2.5D three-quarter view: ground, then entities drawn
    // row by row (painter's algorithm) so buildings in front occlude
    // the player standing behind them. Buildings get a front wall,
    // stepped roof and ground shadow; the avatar is drawn head/body/legs.
    const tile = 20;
    const zoneAt = new Map(Object.entries(ZONES).map(([name, p]) => [`${p.x},${p.y}`, name]));
    const isHouse = (tx: number, ty: number) => (tx * 5 + ty * 11) % 6 === 0;
    const isTree = (tx: number, ty: number) => !isHouse(tx, ty) && (tx * 3 + ty * 7) % 9 === 0;
    const drawBuilding = (tx: number, ty: number) => {
      const bx = X(8 + tx * tile);
      const baseY = Y(30 + (ty + 1) * tile);
      const bw = tile * u;
      const wallH = 15 * u;
      g.fillStyle(VGA.black, 0.35);
      g.fillRect(bx + 3 * u, baseY - 3 * u, bw - 3 * u, 4 * u);
      g.fillStyle(0xd26900, 1);
      g.fillRect(bx + 2 * u, baseY - wallH, bw - 4 * u, wallH);
      g.fillStyle(MIX.brown, 1);
      g.fillRect(bx + bw - 6 * u, baseY - wallH, 4 * u, wallH);
      g.fillStyle(VGA.maroon, 1);
      g.fillRect(bx + 1 * u, baseY - wallH - 3 * u, bw - 2 * u, 3 * u);
      g.fillRect(bx + 3 * u, baseY - wallH - 6 * u, bw - 6 * u, 3 * u);
      g.fillRect(bx + 6 * u, baseY - wallH - 9 * u, bw - 12 * u, 3 * u);
      g.fillStyle(MIX.deepNavy, 1);
      g.fillRect(bx + bw / 2 - 2 * u, baseY - 8 * u, 4 * u, 8 * u);
      g.fillStyle(VGA.yellow, 1);
      g.fillRect(bx + 4 * u, baseY - 10 * u, 4 * u, 4 * u);
      g.fillRect(bx + bw - 8 * u, baseY - 10 * u, 4 * u, 4 * u);
    };
    const drawTree = (tx: number, ty: number) => {
      const cx = X(8 + tx * tile + tile / 2);
      const baseY = Y(30 + (ty + 1) * tile);
      g.fillStyle(VGA.black, 0.3);
      g.fillRect(cx - 6 * u, baseY - 3 * u, 12 * u, 3 * u);
      g.fillStyle(MIX.brown, 1);
      g.fillRect(cx - 1.5 * u, baseY - 9 * u, 3 * u, 9 * u);
      g.fillStyle(VGA.green, 1);
      g.fillCircle(cx, baseY - 13 * u, 7 * u);
      g.fillStyle(MIX.deepGreen, 1);
      g.fillCircle(cx - 4 * u, baseY - 10 * u, 5 * u);
      g.fillCircle(cx + 4 * u, baseY - 16 * u, 5 * u);
    };
    const drawPlayer = () => {
      const feetX = X(8 + this.avatar.x * tile);
      const feetY = Y(30 + (this.avatar.y + 1) * tile);
      const stride = (this.avatar.x + this.avatar.y) % 2 === 0 ? 1 : -1;
      g.fillStyle(VGA.black, 0.4);
      g.fillRect(feetX + 3 * u, feetY - 3 * u, 13 * u, 3 * u);
      g.fillStyle(MIX.deepNavy, 1);
      g.fillRect(feetX + 5 * u, feetY - 8 * u, 4 * u, 8 * u);
      g.fillRect(feetX + 10 * u + stride * u, feetY - 8 * u, 4 * u, 8 * u);
      g.fillStyle(life.ageYears < 6 ? VGA.white : VGA.blue, 1);
      g.fillRect(feetX + 3 * u, feetY - 17 * u, 13 * u, 9 * u);
      g.fillStyle(0xf2c89b, 1);
      g.fillCircle(feetX + 9.5 * u, feetY - 20 * u, 4.5 * u);
      g.fillStyle(VGA.black, 1);
      g.fillRect(feetX + 5 * u, feetY - 24 * u, 9 * u, 3 * u);
      const noseX = this.faceDir === "left" ? 2 : this.faceDir === "right" ? 13 : 8.5;
      const noseY = this.faceDir === "up" ? -23 : this.faceDir === "down" ? -18 : -20;
      g.fillRect(feetX + noseX * u, feetY + noseY * u, 2 * u, 2 * u);
    };
    for (let ty = 0; ty < 9; ty += 1) {
      for (let tx = 0; tx < 15; tx += 1) {
        const px = X(8 + tx * tile);
        const py = Y(30 + ty * tile);
        const s2 = tile * u;
        const zoneName = zoneAt.get(`${tx},${ty}`);
        if (ty === 3 || tx === 7) {
          g.fillStyle(MIX.brown, 1);
        } else if (zoneName) {
          g.fillStyle(VGA.gray, 1);
        } else {
          g.fillStyle((tx + ty) % 2 === 0 ? VGA.green : MIX.deepGreen, 1);
        }
        g.fillRect(px, py, s2, s2);
      }
      for (let tx = 0; tx < 15; tx += 1) {
        if (isHouse(tx, ty)) drawBuilding(tx, ty);
        else if (isTree(tx, ty)) drawTree(tx, ty);
        const zoneName = zoneAt.get(`${tx},${ty}`);
        if (zoneName) {
          const sx = X(8 + tx * tile + tile / 2);
          const sy = Y(30 + (ty + 1) * tile);
          g.fillStyle(MIX.brown, 1);
          g.fillRect(sx - 1 * u, sy - 12 * u, 2 * u, 12 * u);
          g.fillStyle(VGA.yellow, 1);
          g.fillRect(sx, sy - 12 * u, 8 * u, 5 * u);
          text(8 + tx * tile + 2, 30 + ty * tile + 1, zoneName.slice(0, 1), 8, "#111111");
        }
      }
      if (this.avatar.y === ty) drawPlayer();
    }

    const title = life.phase === "bab0" ? `BAB 0 · ${s.subphase.name} (${s.subphase.ageLabel})` : life.phase === "adult" ? `DEWASA · ${life.ageYears} TAHUN` : "LIFE REPORT";
    text(8, 8, title, 12, "#ffe27a");
    text(8, 214, life.notice, 10, "#ffffff", 464);

    // Right panel
    g.fillStyle(VGA.white, 1);
    g.fillRect(X(316), Y(24), X(472) - X(316), Y(204) - Y(24));
    if (life.phase === "bab0") {
      text(322, 30, "AKSI HARI INI", 10, "#0b3d91");
      s.subphase.actions.forEach((action, i) => {
        const done = action.required && life.requiredDone.includes(action.id);
        button(322, 48 + i * 17, 144, 15, `${i + 1} ${done ? "✓ " : ""}${action.label}`, done ? VGA.green : VGA.blue, () => {
          this.teleportToZone(action.zone);
          s.performBab0Action(action.id);
        });
      });
      text(322, 192, `Hari ${Math.min(life.selectedDays + 1, s.subphase.daysNeeded)}/${s.subphase.daysNeeded}`, 9, "#111111");
    } else if (life.phase === "adult") {
      if (this.adultBab > life.babUnlocked) this.adultBab = life.babUnlocked as AdultJob["bab"];
      text(322, 28, `BAB ${this.adultBab} · terbuka 1-${life.babUnlocked} (Q/E)`, 9, "#0b3d91");
      text(322, 40, `Utang Rp${life.debt.toLocaleString("id-ID")} · Kend ${life.vehicleCondition} · Bahan ${life.supplies} Stok ${life.stock}`, 8, "#111111", 144);
      const jobs = jobsByBab(this.adultBab);
      jobs.forEach((job, i) => {
        const active = life.jobRun?.jobId === job.id;
        const label = active ? `${i + 1} ${job.name} [${(life.jobRun?.step ?? 0) + 1}/${job.steps.length}]` : `${i + 1} ${job.name}`;
        button(322, 52 + i * 12, 144, 11, label, active ? VGA.maroon : VGA.blue, () => this.performJob(job));
      });
      const uy = 52 + jobs.length * 12 + 3;
      if (this.adultBab === 1) {
        button(322, uy, 144, 15, "Kos Layak (upgrade hunian)", VGA.maroon, () => s.upgradeHousing());
      } else if (this.adultBab === 2) {
        button(322, uy, 144, 15, "Servis Kendaraan", VGA.maroon, () => s.serviceVehicle());
      } else if (this.adultBab === 3) {
        button(322, uy, 70, 15, "Beli Bahan", VGA.maroon, () => s.buySupplies("culinary"));
        button(396, uy, 70, 15, "Masak/Saji", VGA.green, () => s.cookServe());
      } else if (this.adultBab === 4) {
        button(322, uy, 70, 15, "Restok", VGA.maroon, () => s.buySupplies("business"));
        button(396, uy, 70, 15, "Layani", VGA.green, () => s.serveCustomers());
      } else if (this.adultBab === 5) {
        button(322, uy, 144, 15, "Musim Lahan (tanam→panen)", VGA.maroon, () => s.farmCycle());
      } else {
        button(322, uy, 46, 15, "KK", VGA.maroon, () => s.adminAction("kk"));
        button(372, uy, 46, 15, "BPJS", VGA.maroon, () => s.adminAction("bpjs"));
        button(422, uy, 44, 15, "Pajak", VGA.maroon, () => s.adminAction("pajak"));
      }
      button(322, 238, 70, 20, "Istirahat", VGA.green, () => s.restDay());
      button(396, 238, 70, 20, "Tahun +1", VGA.purple, () => s.advanceYear());
    } else if (life.phase === "dead" && life.report) {
      const r = life.report;
      text(322, 30, `GRADE ${r.grade}`, 20, "#b3540a");
      text(322, 54, `${r.gradeTitle}\nSkor ${r.score}/1000\nUsia ${life.ageYears} tahun`, 11, "#111111");
      const cats = Object.entries(r.categories);
      cats.forEach(([name, val], i) => {
        text(322, 92 + i * 13, `${name}: ${val}`, 9, "#111111");
      });
      button(322, 196, 130, 24, "Kehidupan Baru", VGA.maroon, () => this.restartLevel());
    }
    this.refreshHud();
  }
}
