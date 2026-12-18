/*
 * Stickman Hack Slash - realtime side-scrolling sword race migrated from
 * Gaming/stickman-hack-slash.js. The campaign keeps the legacy 100
 * handcrafted levels and the endless generator for 101+, with progress
 * stored under gamespace.v2.stickman-hack-slash.
 */
import { h } from "../../app/dom";
import type { GameDefinition, GameInstance, GameMenuAction } from "../../engine/types";
import { cheatAction, cheatSection, cheatToggle, type CheatLevelNav } from "../../shell/CheatMenu";
import type { GameShell } from "../../shell/GameShell";
import { CHARMS, CHARM_NOTCHES, loadCharms, notchesUsed, saveCharms, toggleCharm } from "./charms";
import { CRESTS, crestDef, resolveCrest, saveCrest } from "./crests";
import { buildHackGuide } from "./guide";
import { StickmanHackSlashScene } from "./scene";

class StickmanHackSlashGame implements GameInstance {
  readonly scenes: GameInstance["scenes"];
  private readonly shell: GameShell;
  private readonly scene: StickmanHackSlashScene;
  private readonly inRoom: boolean;

  constructor(shell: GameShell, inRoom = false) {
    this.shell = shell;
    this.inRoom = inRoom;
    this.scene = new StickmanHackSlashScene(shell, {
      onHelp: () => this.help(),
      onCheats: () => this.cheats(),
    });
    this.scenes = [this.scene];
  }

  pause(paused: boolean): void {
    this.scene.setPaused(paused);
  }

  restart(): void {
    this.scene.restartLevel();
  }

  newGame(): void {
    if (this.inRoom) return;
    this.scene.newGame();
  }

  /** Host pressed Start in the room lobby. */
  startRoom(): void {
    this.scene.startMatch();
  }

  /** Extra main-menu entry: crest + charm loadout. */
  menuActions(): GameMenuAction[] {
    const equipped = loadCharms();
    return [
      {
        id: "loadout",
        label: "Loadout",
        hint: `${crestDef(resolveCrest(this.scene.session.unlocked)).name} \u00b7 notch ${notchesUsed(equipped)}/${CHARM_NOTCHES}`,
        keepOpen: true,
        onSelect: () => this.openLoadout(),
      },
    ];
  }

  /** Rebuilds the round so charm changes made in the menu apply on start. */
  menuStart(): void {
    this.scene.session.restart();
  }

  help(): void {
    this.shell.hideDialog("cheats");
    this.shell.hideDialog("guide");
    this.shell.showDialog("help", {
      title: "How to play: Stickman Hack Slash",
      wide: true,
      body: helpBody(),
      actions: [{ label: "Got it", variant: "primary" }],
    });
  }

  guide(): void {
    this.shell.hideDialog("help");
    this.shell.hideDialog("cheats");
    this.shell.showDialog("guide", {
      title: "Guide: Musuh & Boss",
      wide: true,
      body: buildHackGuide(),
      actions: [{ label: "Got it", variant: "primary" }],
    });
  }

  cheats(): void {
    this.shell.hideDialog("help");
    const scene = this.scene;
    const session = scene.session;
    this.shell.showCheats(() => {
      const cheats = session.cheats;
      return {
        note: "Biar santai. Seperti game lama, cheat tetap menyelesaikan level dan menyimpan progres.",
        sections: [
          cheatSection("toggles", "Toggles", [
            cheatToggle("unlock", "Unlock semua kemampuan", cheats.unlockAll, () => scene.toggleCheat("unlockAll")),
            cheatToggle("god", "Mode kebal", cheats.god, () => scene.toggleCheat("god")),
            cheatToggle("onehit", "Sekali pukul", cheats.onehit, () => scene.toggleCheat("onehit")),
            cheatToggle("speed", "Lari 1.5\u00d7", cheats.speed, () => scene.toggleCheat("speed")),
            cheatToggle("fly", "Terbang", cheats.fly, () => scene.toggleCheat("fly")),
            cheatToggle("freeze", "Bekukan musuh", cheats.freeze, () => scene.toggleCheat("freeze")),
            cheatToggle("slow", "Slow-mo", cheats.slow, () => scene.toggleCheat("slow")),
            cheatToggle("hint", "Hint", session.hintOn, () => scene.toggleHint()),
          ]),
          cheatSection("actions", "Actions", [
            cheatAction("heal", "Full HP", () => scene.cheatAction("heal")),
            cheatAction("kill", "Kill semua musuh", () => scene.cheatAction("kill")),
            cheatAction("skip", "Skip level", () => {
              scene.cheatAction("skip");
              this.shell.hideDialog("cheats");
            }),
          ]),
        ],
      };
    });
  }

  cheatLevels(): CheatLevelNav {
    if (this.inRoom) {
      return {
        level: 1,
        disabled: true,
        hint: "Cheats are disabled in online rooms.",
        select: () => {},
        next: () => {},
        prev: () => {},
      };
    }
    return this.scene.cheatLevels();
  }

  destroy(): void {}

  private openLoadout(): void {
    const render = (): void => {
      const equipped = loadCharms();
      const level = this.scene.session.unlocked;
      const crest = resolveCrest(level);
      const used = notchesUsed(equipped);
      this.shell.showDialog("loadout", {
        title: "Loadout",
        wide: true,
        body: h(
          "div",
          {},
          h("h3", { text: "Crest" }),
          h(
            "div",
            { class: "shell-cheats" },
            ...CRESTS.map((entry) => {
              const locked = level < entry.unlockLevel;
              return h(
                "button",
                {
                  class: `shell-button${entry.id === crest ? " primary" : ""}`,
                  type: "button",
                  disabled: locked,
                  onclick: () => {
                    if (locked) return;
                    saveCrest(entry.id);
                    render();
                  },
                },
                `${entry.id === crest ? "\u2713 " : ""}${entry.name}${locked ? ` (terbuka level ${entry.unlockLevel})` : `: ${entry.desc}`}`,
              );
            }),
          ),
          h("h3", { text: `Charms \u00b7 notch ${used}/${CHARM_NOTCHES}` }),
          h(
            "div",
            { class: "shell-cheats" },
            ...CHARMS.map((charm) => {
              const on = equipped.includes(charm.id);
              const affordable = on || used + charm.notch <= CHARM_NOTCHES;
              return h(
                "button",
                {
                  class: `shell-button${on ? " primary" : ""}`,
                  type: "button",
                  disabled: !affordable,
                  onclick: () => {
                    saveCharms(toggleCharm(loadCharms(), charm.id));
                    render();
                  },
                },
                `${on ? "\u2713 " : ""}${charm.name} (${charm.notch}): ${charm.desc}`,
              );
            }),
          ),
        ),
        actions: [{ label: "Tutup" }],
      });
    };
    render();
  }
}

/** One titled list block shared by the help and guide dialogs. */
function section(title: string, items: string[]): HTMLElement {
  return h("div", {}, h("h3", { text: title }), h("ul", {}, items.map((item) => h("li", { text: item }))));
}

function helpBody(): HTMLElement {
  return h(
    "div",
    {},
    section("Desktop", [
      "A/D atau panah kiri/kanan untuk bergerak.",
      "W / Space / panah atas untuk lompat; tekan sekali lagi di udara untuk lompat ganda.",
      "J / X / F atau klik mouse untuk menyerang. Tahan serang untuk ayunan beruntun (combo).",
      "Shift / K untuk dash, Q / L untuk serangan spesial, tahan E untuk fokus heal.",
      "Di udara: tahan panah bawah + serang untuk pogo (menebas ke bawah dan memantul).",
      "H bantuan, C cheat, I hint, P/Esc jeda, R ulang, B tampilkan pad, [ / ] level sebelumnya/berikutnya.",
    ]),
    section("Mobile", [
      "Pad sentuh: kiri/kanan, lompat, serang, dash, spesial dan fokus.",
      "Tap arena juga menyerang.",
    ]),
    section("Kemampuan", [
      "Dash: melesat cepat dengan kebal singkat, cooldown 1,1 detik. Meter biru di atas kepala menunjukkan kesiapan.",
      "Lompat ganda: satu lompatan tambahan di udara, terisi lagi saat mendarat.",
      "Spesial (Q / L) memakai SP sesuai arah: netral whirlwind (50), kiri/kanan Vengeful Spirit (33), atas Howling Wraiths (40), bawah Desolate Dive (40).",
      "Meter SP (bar kuning) terisi setiap hit ke musuh atau boss; SP juga dipakai untuk fokus heal.",
      "Nail Art: tahan serang 0,5 dtk lalu lepas - Great Slash di tanah, Cyclone Slash di udara, Dash Slash saat dash. Bar charge muncul di atas kepala.",
      "Pogo: tebasan ke bawah saat melayang; jika kena musuh/boss kamu memantul dan lompatan udara terisi ulang.",
      "Serang ke atas: tahan panah atas / W sambil menyerang untuk menebas ke atas.",
      "Wall cling: di udara, tekan arah dinding platform untuk menempel; lompat untuk melompat menjauh.",
      "Sprint: berlari terus dalam satu arah menaikkan kecepatan 25%.",
      "Shade Cloak: saat dash kamu menembus musuh dan proyektil tanpa menerima damage.",
      "Super dash: tahan dash di udara untuk meluncur panjang. Glide: tahan lompat saat jatuh setelah lompatan udara habis.",
      "Fokus: tahan E di tanah untuk menukar 33 SP menjadi +25 HP (kamu diam saat fokus).",
    ]),
    section("Crest & Charms", [
      "Buka menu Loadout di layar awal: pilih Crest (Hunter, Reaper, Wanderer) yang mengubah profil serangan.",
      "Pasang charm sesuai notch (total 3 notch): HP, damage, dash, SP, lompatan, lifesteal, heal atau pertahanan.",
      "Pilihan disimpan dan berlaku setiap kali kamu menekan Mulai.",
    ]),
    section("Rules", [
      "Susuri rute ke kanan, tebas musuh dan lompati jurang, lalu masuk arena boss di ujung rute.",
      "Boss punya pola serangan: dash, lompatan, gelombang tanah dan proyektil. Ada telegraph sebelum menyerang - hindari dulu, lalu serang balik.",
      "Saat boss diam atau terhuyung (stagger), damage seranganmu lebih besar. Fase 2 dimulai di HP 50% dan fase 3 di HP 25%.",
      "Tahan serang untuk ayunan beruntun - hit beruntun menaikkan combo dan damage.",
      "Hati memulihkan 25 HP. Tiang hijau = bench/checkpoint: menyimpan respawn dan memulihkan HP + SP. Jatuh ke jurang: -25 HP.",
      "Kamu punya 3 nyawa. Nyawa habis berarti ronde kalah.",
    ]),
    section("Musuh & Boss", [
      "Grunt: stickman merah kecil, cepat mendekat, pukulan ringan. Brute: ungu besar, HP tebal, pukulan berat.",
      "Grunt King (Raja Reruntuhan): dash cepat, lompatan, summon minion.",
      "Brute Warden (Penjaga Gerbang): slam tanah dan shockwave menyusur lantai.",
      "Shadow Knight (Bayangan Abyss): proyektil melengkung, blink mendekat, hujan proyektil.",
      "Elite: mini-boss bermahkota setiap level kelipatan 10, HP 35% lebih tebal. Duri arena muncul di fase 3.",
      "Menu Guide menampilkan sprite dan daftar skill tiap musuh serta boss.",
    ]),
    section("Campaign", [
      `Level 1-100 adalah level handcrafted dari game lama; 101+ memakai generator endless deterministik.`,
      "Menang membuka level berikutnya. Progres dan best score disimpan di gamespace.v2.stickman-hack-slash; progres lama sengaja di-reset.",
      "Kemampuan terbuka bertahap: dash level 10, lompat ganda 20, wall cling 30, Vengeful Spirit 40, Desolate Dive 50, Howling Wraiths 60, whirlwind 70, Nail Art 80.",
      "Crest Reaper terbuka di level 90 dan Crest Wanderer di level 100.",
    ]),
    section("Cheats", [
      "Mode kebal, sekali pukul, lari 1.5x, terbang, bekukan musuh dan slow-mo.",
      "Full HP, kill semua musuh, skip level, hint dan pilih level.",
    ]),
  );
}

export const stickmanHackSlashGame: GameDefinition = {
  meta: {
    id: "stickman-hack-slash",
    name: "Stickman Hack Slash",
    category: "action",
    catLabel: "Action",
    description:
      "Petualangan pedang 2D side-scrolling: susuri rute, tebas musuh, lalu kalahkan boss AI di ujungnya. 100 level campaign lalu endless 101+.",
    modes: ["soloBot"],
    layouts: ["single"],
    maxPlayers: 1,
    hiddenInfo: false,
    pixelArt: true,
    hud: [
      { key: "level", label: "LEVEL", initial: "1/100" },
      { key: "hp", label: "HP", initial: "100" },
      { key: "lives", label: "NYAWA", initial: "3" },
      { key: "special", label: "SP", initial: "0" },
      { key: "score", label: "SCORE", initial: "0" },
      { key: "progress", label: "RUTE", initial: "0%" },
      { key: "best", label: "BEST", initial: "0" },
      { key: "status", label: "STATUS", initial: "Siap" },
    ],
    pad: {
      dpad: true,
      actions: [
        { id: "jump", label: "Lompat", variant: "primary" },
        { id: "attack", label: "Serang" },
        { id: "dash", label: "Dash" },
        { id: "special", label: "Spesial" },
        { id: "heal", label: "Fokus" },
        { id: "hint", label: "Hint", variant: "ghost" },
        { id: "sound", label: "Sound", variant: "ghost" },
      ],
    },
  },
  create({ shell, room }) {
    return new StickmanHackSlashGame(shell, Boolean(room));
  },
};
