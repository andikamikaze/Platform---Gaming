import { h } from "../../app/dom";
import { getFirebaseServices } from "../../core/firebase/client";
import type { RoomContext } from "../../core/rooms/types";
import { createRoomMesh } from "../../core/rooms/webrtc-room";
import type { GameDefinition, GameInstance } from "../../engine/types";
import type { GameShell } from "../../shell/GameShell";
import { fighterAt } from "./logic";
import { ArenaOnline } from "./online";
import { ArenaBattleScene } from "./scene";

class ArenaBattleGame implements GameInstance {
  readonly scenes: GameInstance["scenes"];
  private readonly shell: GameShell;
  private readonly scene: ArenaBattleScene;
  private readonly room: RoomContext | null;
  private online: ArenaOnline | null = null;

  constructor(shell: GameShell, room?: RoomContext) {
    this.shell = shell;
    this.room = room ?? null;
    this.scene = new ArenaBattleScene(shell, {
      onHelp: () => this.help(),
      onCheats: () => this.cheats(),
    });
    this.scenes = [this.scene];
  }

  startRoom(): void {
    if (this.room && !this.online) {
      this.online = new ArenaOnline(
        this.scene.session,
        createRoomMesh(this.room, { db: getFirebaseServices().database }),
        this.room.seat <= 1 ? (this.room.seat as 0 | 1) : 0,
        this.room.isHost,
        this.room.code,
      );
      this.scene.session.setOnline(this.online);
    }
    this.online?.start();
    this.shell.hideRoomLobby();
  }

  pause(paused: boolean): void {
    this.scene.setPaused(paused);
  }

  restart(): void {
    this.scene.restartLevel();
  }

  help(): void {
    this.shell.hideDialog("cheats");
    this.shell.showDialog("help", {
      title: "Cara Main \u2014 Arena Battle",
      wide: true,
      body: helpBody(),
      actions: [{ label: "Mengerti", variant: "primary" }],
    });
  }

  cheats(): void {
    this.shell.hideDialog("help");
    if (this.online) {
      this.shell.showDialog("cheats", {
        title: "Cheat",
        body: h("p", { class: "shell-cheat-note", text: "Cheat dinonaktifkan di room online." }),
        actions: [{ label: "Tutup" }],
      });
      return;
    }
    const session = this.scene.session;
    const grid = h("div", { class: "shell-cheats" });
    const action = (label: string, run: () => void): void => {
      const button = h("button", { class: "shell-button", type: "button" }, label);
      button.addEventListener("click", run);
      grid.append(button);
    };
    action("+ Energi tim", () => session.cheatEnergy());
    action("+ Pulihkan HP", () => session.cheatHp());
    action("+ Gol instan", () => session.cheatGoal());
    action("Lewati ronde", () => session.cheatSkip());
    action(`Ganti fighter P1 (${fighterAt(session.fighter).name})`, () => {
      this.scene.cycleFighter(1);
    });
    this.shell.showDialog("cheats", {
      title: "Cheat",
      body: h(
        "div",
        {},
        h("p", {
          class: "shell-cheat-note",
          text: "Cheat tetap menyelesaikan level seperti game lama; rekor streak hanya menghitung progres asli.",
        }),
        grid,
      ),
    });
  }

  destroy(): void {
    this.online?.destroy();
  }
}

function helpBody(): HTMLElement {
  const section = (title: string, items: string[]): HTMLElement =>
    h("div", {}, h("h3", { text: title }), h("ul", {}, items.map((item) => h("li", { text: item }))));

  return h(
    "div",
    {},
    section("Tujuan", [
      "Brawl bola 2v2: rebut bola, hantam lawan, cetak gol ke gawang lawan.",
      "Menangkan 2 ronde (best of 3). Gol langsung mengakhiri ronde.",
      "Waktu habis dengan skor seri memicu Sudden Death; gol pertama menang.",
      "Barrier di tengah bisa dihancurkan dan pulih setiap ronde.",
    ]),
    section("Kontrol P1", [
      "WASD gerak, mouse bidik, klik kiri serang / pukul bola.",
      "Klik kanan skill, Spasi dash, E ambil / oper bola.",
      "F ganti fighter, I hint, B tampilkan pad sentuh.",
    ]),
    section("Tombol panel", [
      "H bantuan, C cheat, P/Esc jeda, R ulangi level.",
      "Overlay bantuan/cheat membekukan simulasi dan timer.",
    ]),
    section("Aturan arena", [
      "KO respawn 5 detik; HP dan energi pulih setiap ronde.",
      "Jangan diam di area gawang sendiri lebih dari 3 detik (anti-camp).",
      "RED di kiri, CYAN di kanan. Gol ke gawang sendiri untuk tim lawan.",
    ]),
    section("Campaign", [
      "100 level handcrafted dari game lama, lalu endless 101+ deterministik.",
      "Menang membuka level berikutnya; progres disimpan di gamespace.v2.arena-battle.",
      "Slot kosong diisi bot; P1 memilih fighter sendiri dan rekan/lawan mengikuti level.",
    ]),
    section("Pad sentuh", [
      "D-pad gerak dan bidik; tombol Attack, Skill, Dash, Grab, Hint dan Fighter.",
      "Pad muncul otomatis di perangkat sentuh (atau tekan B).",
    ]),
  );
}

export const arenaBattleGame: GameDefinition = {
  meta: {
    id: "arena-battle",
    name: "Arena Battle",
    category: "sports",
    catLabel: "Sports",
    description:
      "Brawl bola 2v2 di arena: pukul bola ke gawang lawan, pakai skill dan dash, rebut ronde. 100 level campaign lalu endless 101+.",
    modes: ["soloBot", "local", "room"],
    layouts: ["single"],
    maxPlayers: 2,
    hiddenInfo: false,
    hud: [
      { key: "level", label: "LEVEL", initial: "1/100" },
      { key: "score", label: "SCORE", initial: "0 : 0" },
      { key: "timer", label: "TIMER", initial: "1:15" },
      { key: "round", label: "ROUND", initial: "R1 \u00b7 0-0" },
      { key: "best", label: "BEST", initial: "0" },
      { key: "status", label: "STATUS", initial: "Kickoff" },
    ],
    pad: {
      dpad: true,
      actions: [
        { id: "attack", label: "Attack", variant: "primary" },
        { id: "skill", label: "Skill" },
        { id: "dash", label: "Dash" },
        { id: "grab", label: "Grab" },
        { id: "hint", label: "Hint", variant: "ghost" },
        { id: "fighter", label: "Fighter", variant: "ghost" },
      ],
    },
  },
  create({ shell, room }) {
    return new ArenaBattleGame(shell, room);
  },
};
