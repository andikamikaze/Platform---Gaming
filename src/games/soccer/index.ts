import { h } from "../../app/dom";
import { getFirebaseServices } from "../../core/firebase/client";
import type { RoomContext } from "../../core/rooms/types";
import { createRoomMesh } from "../../core/rooms/webrtc-room";
import type { GameDefinition, GameInstance } from "../../engine/types";
import { cheatAction, cheatSection, cheatToggle } from "../../shell/CheatMenu";
import type { GameShell } from "../../shell/GameShell";
import { ONLINE_MAX_SEATS, MiniSoccerOnline } from "./online";
import { CHEAT_LIST } from "./session";
import { MiniSoccerScene } from "./scene";

class MiniSoccerGame implements GameInstance {
  readonly scenes: GameInstance["scenes"];
  private readonly shell: GameShell;
  private readonly scene: MiniSoccerScene;
  private readonly online: MiniSoccerOnline | null;

  constructor(shell: GameShell, room?: RoomContext) {
    this.shell = shell;
    this.scene = new MiniSoccerScene(shell, {
      onHelp: () => this.help(),
      onCheats: () => this.cheats(),
    });
    this.online = room
      ? new MiniSoccerOnline(
          this.scene.session,
          createRoomMesh(room, { db: getFirebaseServices().database }),
          room.seat,
          room.isHost,
          room.code,
          Math.min(ONLINE_MAX_SEATS, Math.max(2, room.players().length)),
        )
      : null;
    if (this.online) this.scene.session.setOnline(this.online);
    this.scenes = [this.scene];
  }

  startRoom(): void {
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
      title: "Cara Main \u2014 Soccer",
      wide: true,
      body: helpBody(),
      actions: [{ label: "Mengerti", variant: "primary" }],
    });
  }

  cheats(): void {
    this.shell.hideDialog("help");
    if (this.online) {
      this.shell.showCheats({
        note: "Cheat dinonaktifkan di room online.",
        sections: [
          cheatSection("online", "Online", [
            cheatAction("close", "Tutup", () => this.shell.hideDialog("cheats")),
          ]),
        ],
      });
      return;
    }
    const scene = this.scene;
    this.shell.showCheats(() => ({
      note: "Cheat hanya untuk mode lokal. Level yang diselesaikan dengan cheat tetap dihitung seperti game lama.",
      sections: [
        cheatSection(
          "cheats",
          "Cheat",
          CHEAT_LIST.map(([key, label]) =>
            cheatToggle(key, label, scene.cheatEnabled(key), () => scene.toggleCheat(key)),
          ),
        ),
        cheatSection("actions", "Aksi", [
          cheatAction("goal", "+1 Gol", () => scene.cheatGoal()),
          cheatAction("clear", "Selesaikan level", () => scene.cheatClear()),
          cheatAction("reset", "Reset cheat", () => {
            scene.resetCheats();
            this.shell.hideDialog("cheats");
          }),
          cheatAction("friendly", "Friendly match", () => scene.startFriendly()),
          cheatAction("campaign", "Kembali ke campaign", () => scene.resumeCampaign()),
          cheatAction("level-prev", "Level -1", () => scene.goLevel(-1)),
          cheatAction("level-next", "Level +1", () => scene.goLevel(1)),
        ]),
      ],
    }));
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
      "Sepak bola arcade top-down: cetak gol ke gawang kanan sebelum waktu habis.",
      "Campaign: tiap level punya target gol, waktu, AI lawan, dan arena rintangan.",
      "Level 1-100 handcrafted dari game lama, lalu endless 101+ deterministik.",
      "Skor lawan tidak menghentikanmu \u2014 target gol dan jam yang menentukan.",
    ]),
    section("Gerak & bidik", [
      "Desktop: WASD / panah untuk bergerak; arah hadap mengikuti gerakan atau kursor mouse.",
      "Mobile: D-pad untuk bergerak; pad sentuh muncul otomatis di perangkat sentuh (B menyembunyikan / menampilkan).",
      "Bidik dengan mouse lalu tahan Spasi / klik / tombol SHOOT untuk mengisi tenaga; lepas untuk menendang.",
    ]),
    section("Mekanik", [
      "Dribble \u2014 sentuh bola agar lengket di depan kaki saat bergerak.",
      "Shoot \u2014 tahan Spasi / klik / SHOOT, lepas untuk menendang (makin lama makin kuat).",
      "Slide tackle \u2014 Shift / klik kanan / SLIDE untuk merebut bola.",
      "Pass \u2014 E / PASS \u00b7 ganti pemain \u2014 Q / GANTI.",
    ]),
    section("Aturan", [
      "Kick off: setelah gol, tim yang kebobolan yang memulai.",
      "Level selesai saat target gol tercapai; waktu habis tanpa target = gagal.",
      "Friendly match: 90 detik vs bot, skor terbanyak menang (seri bila sama).",
      "Rekor level terbaik disimpan di gamespace.v2.soccer.",
    ]),
    section("HUD", [
      "LEVEL level campaign / FRIENDLY / ONLINE \u00b7 SKOR skor kedua tim \u00b7 TARGET gol kamu / target level.",
      "WAKTU sisa detik \u00b7 BEST level terbaik \u00b7 STATUS fase pertandingan.",
    ]),
    section("Tombol", [
      "H bantuan \u00b7 C cheat \u00b7 P / Esc jeda \u00b7 R ulang \u00b7 I hint.",
      "[ / ] level sebelumnya / berikutnya \u00b7 B tampilkan pad sentuh.",
      "Spasi / Enter setelah level selesai untuk lanjut.",
    ]),
    section("Pad sentuh", [
      "Muncul otomatis di perangkat sentuh (atau tekan B).",
      "D-pad gerak, GANTI pindah pemain, PASS oper, SLIDE tekel, SHOOT tahan-lepas, HINT petunjuk.",
    ]),
    section("Private room", [
      "2-4 pemain berbagi lapangan lewat satu kode undangan; kursi dibagi ke kedua tim (2 kursi = 1v1, 3 kursi = 2v1, 4 kursi = 2v2).",
      "Kiper tetap dikendalikan bot; cheat nonaktif dan HUD menampilkan ONLINE.",
    ]),
  );
}

export const miniSoccerGame: GameDefinition = {
  meta: {
    id: "soccer",
    name: "Soccer",
    category: "sports",
    catLabel: "Sports",
    description:
      "Sepak bola arcade top-down: dribble, slide, pass dan tembak ke gawang bot. 100 level campaign lalu endless 101+.",
    modes: ["soloBot", "room"],
    layouts: ["single"],
    maxPlayers: 4,
    hiddenInfo: false,
    pixelArt: true,
    hud: [
      { key: "level", label: "LEVEL", initial: "1/100" },
      { key: "score", label: "SKOR", initial: "0 : 0" },
      { key: "target", label: "TARGET", initial: "0/1" },
      { key: "timer", label: "WAKTU", initial: "60" },
      { key: "best", label: "BEST", initial: "1" },
      { key: "status", label: "STATUS", initial: "Kick off" },
    ],
    pad: {
      dpad: true,
      actions: [
        { id: "switch", label: "Ganti" },
        { id: "pass", label: "Pass" },
        { id: "slide", label: "Slide" },
        { id: "shoot", label: "Shoot", variant: "primary" },
        { id: "hint", label: "Hint", variant: "ghost" },
      ],
    },
  },
  create({ shell, room }) {
    return new MiniSoccerGame(shell, room);
  },
};
