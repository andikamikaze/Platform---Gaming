/*
 * Stickman War - side-scrolling base-vs-base strategy migrated from
 * Gaming/stickman-war.js. The campaign keeps the legacy 100 handcrafted
 * levels and the endless generator for 101+, with progress stored under
 * gamespace.v2.stickman-war.
 */
import { h } from "../../app/dom";
import { getFirebaseServices } from "../../core/firebase/client";
import type { RoomContext } from "../../core/rooms/types";
import { createRoomMesh } from "../../core/rooms/webrtc-room";
import type { GameDefinition, GameInstance } from "../../engine/types";
import type { GameShell } from "../../shell/GameShell";
import { CAP, UNITS, UNIT_KEYS } from "./logic";
import { CAMPAIGN_LEVELS } from "./levels";
import { StickmanOnline } from "./online";
import { StickmanWarScene } from "./scene";
import { MAX_LEVEL } from "./session";

class StickmanWarGame implements GameInstance {
  readonly scenes: GameInstance["scenes"];
  private readonly shell: GameShell;
  private readonly scene: StickmanWarScene;
  private readonly online: StickmanOnline | null;

  constructor(shell: GameShell, room?: RoomContext) {
    this.shell = shell;
    this.scene = new StickmanWarScene(shell, {
      onHelp: () => this.help(),
      onCheats: () => this.cheats(),
    });
    this.online = room
      ? new StickmanOnline(
          this.scene.session,
          createRoomMesh(room, { db: getFirebaseServices().database }),
          room.seat === 1 ? 1 : 0,
          room.isHost,
          room.code,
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
      title: "How to play \u2014 Stickman War",
      wide: true,
      body: helpBody(),
      actions: [{ label: "Got it", variant: "primary" }],
    });
  }

  cheats(): void {
    this.shell.hideDialog("help");
    if (this.online) {
      this.shell.showDialog("cheats", {
        title: "Cheats",
        body: h("p", { class: "shell-cheat-note", text: "Cheats are disabled in online rooms." }),
        actions: [{ label: "Close" }],
      });
      return;
    }
    const session = this.scene.session;
    const sim = session.sim;
    const grid = h("div", { class: "shell-cheats" });
    const action = (label: string, run: () => void, keepOpen = true): void => {
      const button = h("button", { class: "shell-button", type: "button" }, label);
      button.addEventListener("click", () => {
        run();
        if (keepOpen) this.cheats();
        else this.shell.hideDialog("cheats");
      });
      grid.append(button);
    };
    const onOff = (value: boolean): string => (value ? "ON" : "OFF");

    action(`Emas tak terbatas: ${onOff(sim.cheats.gold)}`, () => this.scene.applyCheat("gold"));
    action(`Mode kebal: ${onOff(sim.cheats.god)}`, () => this.scene.applyCheat("god"));
    action(`Sekali pukul mati: ${onOff(sim.cheats.onehit)}`, () => this.scene.applyCheat("onehit"));
    action(`Bekukan musuh: ${onOff(sim.cheats.freeze)}`, () => this.scene.applyCheat("freeze"));
    action("+250 emas", () => this.scene.applyCheat("gold250"));
    action("Pulihkan markas & pasukan", () => this.scene.applyCheat("heal"));
    action("Pasukan gratis", () => this.scene.applyCheat("squad"));
    action("Ratakan markas musuh", () => this.scene.applyCheat("nuke"), false);
    action(`Kecepatan: ${session.speed}x`, () => this.scene.toggleSpeed());
    action(`Hint: ${onOff(session.hintOn)}`, () => this.scene.toggleHint());
    action(`Kamera auto: ${onOff(session.follow)}`, () => this.scene.toggleFollow());
    action("Level sebelumnya", () => this.scene.previousLevel(), false);
    action("Level berikutnya", () => this.scene.nextLevel(), false);
    action("Pilih level...", () => this.openLevels(), false);

    this.shell.showDialog("cheats", {
      title: "Cheats",
      body: h(
        "div",
        {},
        h("p", {
          class: "shell-cheat-note",
          text: "Biar santai. Rekor tidak dicatat selama cheat dipakai.",
        }),
        grid,
      ),
    });
  }

  destroy(): void {
    this.online?.destroy();
  }

  private openLevels(): void {
    this.shell.hideDialog("result");
    const session = this.scene.session;
    const input = h("input", {
      type: "number",
      min: 1,
      max: MAX_LEVEL,
      value: String(session.levelIndex),
      "aria-label": "Level number",
    });
    const load = (index: number): void => {
      if (!Number.isFinite(index) || index < 1) return;
      this.shell.hideDialog("levels");
      this.scene.loadLevel(Math.floor(index));
    };
    this.shell.showDialog("levels", {
      title: "Campaign levels",
      body: h(
        "div",
        {},
        h("p", {
          class: "shell-cheat-note",
          text: `${CAMPAIGN_LEVELS} level handcrafted, lalu generator endless deterministik 101+. Rekor: level ${session.bestLevel}. Menang ${session.wins} - kalah ${session.losses}.`,
        }),
        h(
          "div",
          { class: "shell-cheats" },
          h("button", { class: "shell-button", type: "button", onclick: () => load(session.levelIndex - 1) }, "Previous"),
          h("button", { class: "shell-button", type: "button", onclick: () => load(session.levelIndex + 1) }, "Next"),
          input,
          h("button", { class: "shell-button", type: "button", onclick: () => load(Number(input.value)) }, "Load level"),
        ),
      ),
      actions: [{ label: "Close" }],
    });
  }
}

function helpBody(): HTMLElement {
  const section = (title: string, items: string[]): HTMLElement =>
    h("div", {}, h("h3", { text: title }), h("ul", {}, items.map((item) => h("li", { text: item }))));

  const unitRows = UNIT_KEYS.map((key) => {
    const unit = UNITS[key];
    return h(
      "li",
      {},
      h("b", { text: `${unit.name} (${unit.cost} emas)` }),
      h("span", { text: ` \u00b7 ${unit.role} \u00b7 HP ${unit.hp} \u00b7 DMG ${unit.dmg}${unit.heal ? ` \u00b7 Heal ${unit.heal}` : ""}` }),
    );
  });

  return h(
    "div",
    {},
    section("Langkah", [
      "Emas mengalir otomatis. Bar kecil di HUD menunjukkan income berikutnya.",
      "Rekrut pasukan: tombol unit / pad sentuh / tombol 1-4. Unit berjalan dan bertarung sendiri.",
      "Ratakan markas lawan sebelum markasmu hancur. Membunuh musuh memberi bonus emas.",
    ]),
    h("div", {}, h("h3", { text: "Unit" }), h("ul", {}, ...unitRows)),
    section("Desktop", [
      `1-4 rekrut \u00b7 Space jeda \u00b7 F kamera auto \u00b7 A/D atau seret = geser \u00b7 scroll = geser \u00b7 H bantuan \u00b7 C cheat \u00b7 R ulang \u00b7 Enter mulai \u00b7 I hint \u00b7 T kecepatan`,
    ]),
    section("Mobile", [
      "Ketuk tombol unit \u00b7 seret medan untuk geser \u00b7 tombol panah kamera \u00b7 ketuk minimap untuk lompat.",
    ]),
    section("Tips", [
      `Maksimal ${CAP} unit di medan. Mulai dengan Shieldman di depan, Archer di belakang, lalu Medic. Sisi dan giliran pertama diacak tiap laga.`,
      "Setelah 2 menit damage meningkat agar pertempuran pasti selesai.",
      `Menang membuka level berikutnya. Progres disimpan di gamespace.v2.stickman-war; ${CAMPAIGN_LEVELS} level handcrafted lalu endless 101+.`,
    ]),
  );
}

export const stickmanWarGame: GameDefinition = {
  meta: {
    id: "stickman-war",
    name: "Stickman War",
    category: "strategy",
    catLabel: "Strategy",
    description:
      "Rekrut pasukan stickman, kelola emas, dan ratakan markas lawan dalam pertempuran realtime 2D side-scrolling. 100 level campaign lalu endless 101+.",
    modes: ["soloBot", "room"],
    layouts: ["single"],
    maxPlayers: 2,
    hiddenInfo: false,
    hud: [
      { key: "level", label: "LEVEL", initial: "1/100" },
      { key: "gold", label: "EMAS", initial: "60" },
      { key: "base", label: "MARKAS", initial: "300" },
      { key: "enemy", label: "LAWAN", initial: "160" },
      { key: "army", label: "PASUKAN", initial: "0/14" },
      { key: "first", label: "DULUAN", initial: "-" },
      { key: "best", label: "REKOR", initial: "0" },
      { key: "status", label: "STATUS", initial: "Siap" },
    ],
    pad: {
      dpad: true,
      actions: [
        { id: "sword", label: "Sword" },
        { id: "archer", label: "Archer" },
        { id: "shield", label: "Shield" },
        { id: "medic", label: "Medic" },
        { id: "speed", label: "2x", variant: "ghost" },
        { id: "hint", label: "Hint", variant: "ghost" },
      ],
    },
  },
  create({ shell, room }) {
    return new StickmanWarGame(shell, room);
  },
};
