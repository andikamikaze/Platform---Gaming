/*
 * Battle Royale - top-down 12-player battle royale migrated from
 * Gaming/mini-battle-royale.js. The campaign keeps the legacy 100 match
 * scenarios and the endless generator for 101+, with progress stored under
 * gamespace.v2.battle-royale.
 */
import { h } from "../../app/dom";
import type { GameDefinition, GameInstance } from "../../engine/types";
import { cheatAction, cheatSection } from "../../shell/CheatMenu";
import type { GameShell } from "../../shell/GameShell";
import { HEROES, HERO_IDS } from "./logic";
import { MiniBattleRoyaleScene } from "./scene";

class MiniBattleRoyaleGame implements GameInstance {
  readonly scenes: GameInstance["scenes"];
  private readonly shell: GameShell;
  private readonly scene: MiniBattleRoyaleScene;

  constructor(shell: GameShell) {
    this.shell = shell;
    this.scene = new MiniBattleRoyaleScene(shell, {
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

  help(): void {
    this.shell.hideDialog("cheats");
    this.shell.showDialog("help", {
      title: "Cara bermain — Battle Royale",
      wide: true,
      body: helpBody(),
      actions: [{ label: "Mengerti", variant: "primary" }],
    });
  }

  cheats(): void {
    this.shell.hideDialog("help");
    this.shell.showCheats(() => {
      const session = this.scene.session;
      const heroControls = HERO_IDS.map((id) => {
        const hero = HEROES[id];
        const unlocked = session.isHeroUnlocked(id);
        const marker = session.hero === id ? "◉" : "○";
        return cheatAction(`hero-${id}`, `${marker} Hero: ${hero.name}${unlocked ? "" : " 🔒"}`, () => {
          if (unlocked) this.scene.selectHero(id);
          else this.scene.unlockHero(id, "coins");
        });
      });
      if (!session.isHeroUnlocked("tani")) {
        heroControls.push(
          cheatAction("tani-coins", "Unlock Tani • 250 koin", () => this.scene.unlockHero("tani", "coins")),
          cheatAction("tani-frags", "Unlock Tani • 20 fragmen", () => this.scene.unlockHero("tani", "frags")),
        );
      }
      return {
        note:
          `Koin ${session.coins} · fragmen ${session.frags} · ` +
          `match ${session.matches} · win ${session.wins}. ` +
          "Cheat menandai match: progres level, reward dan rekor tidak disimpan.",
        sections: [
          cheatSection("actions", "Aksi", [
            cheatAction("hp", "+HP penuh", () => this.scene.cheat("hp")),
            cheatAction("coins", "+200 koin", () => this.scene.cheat("coins")),
            cheatAction("exp", "+50 EXP", () => this.scene.cheat("exp")),
            cheatAction("crate", "Spawn crate", () => this.scene.cheat("crate")),
          ]),
          cheatSection("heroes", "Hero", heroControls),
          cheatSection("match", "Match", [
            cheatAction("prev", "Level sebelumnya", () => {
              this.scene.previousLevel();
              this.shell.hideDialog("cheats");
            }),
            cheatAction("next", "Level berikutnya", () => {
              this.scene.nextLevel();
              this.shell.hideDialog("cheats");
            }),
            cheatAction("info", "Info pertandingan", () => {
              this.scene.openInfo();
              this.shell.hideDialog("cheats");
            }),
            cheatAction("surrender", "Menyerah", () => {
              this.scene.surrender();
              this.shell.hideDialog("cheats");
            }),
          ]),
        ],
      };
    });
  }

  destroy(): void {}
}

function helpBody(): HTMLElement {
  const section = (title: string, items: string[]): HTMLElement =>
    h("div", {}, h("h3", { text: title }), h("ul", {}, items.map((item) => h("li", { text: item }))));

  return h(
    "div",
    {},
    section("Tujuan", [
      "Battle royale kilat 12 pemain: kamu + 11 bot. Terakhir bertahan = menang.",
      "Campaign: 100 skenario match (target peringkat, eliminasi, bertahan) lalu endless 101+.",
      "Zona bahaya merah menyusut tiap menit — tetap di dalam lingkaran!",
    ]),
    section("HUD", [
      "Minimap kiri atas: posisi pemain, crate, zona sekarang dan zona berikutnya.",
      "Panel di bawah minimap: sisa pemain, HP, dan fase zona + waktu.",
      "Di luar zona, panah kuning menunjuk ke pusat zona dan HP terus berkurang.",
    ]),
    section("Kontrol Desktop", [
      "WASD / panah — gerak · Spasi (tahan) — serang auto-aim.",
      "Klik/tahan mouse di arena untuk membidik manual.",
      "J / K / L — skill 1, skill 2, ultimate · Shift — dodge · 1 / 2 — potion · E — emote.",
      "I info · H bantuan · C cheat · P/Esc jeda · R ulangi level.",
    ]),
    section("Mobile", [
      "D-pad kiri untuk gerak; tombol aksi untuk serang, skill, ultimate, dodge dan potion.",
      "Total potion maksimal 2 (HP + energi digabung).",
      "Tombol info menampilkan jadwal zona, misi dan statistik.",
    ]),
    section("Aturan", [
      "Kill & pickup memberi EXP; naik level menambah HP dan damage.",
      "Loot: potion, koin, kunci, crate & senjata (SMG, shotgun, DMR).",
      "Crate butuh kunci; di dalamnya ada koin, potion, senjata dan orb EXP.",
      "Tereliminasi = spektator; peringkat tetap dihitung untuk misi campaign.",
    ]),
    section("Campaign", [
      "Menang misi membuka level berikutnya. Progres, koin, hero dan rekor disimpan di gamespace.v2.battle-royale.",
      "Hero Tani terbuka dengan 250 koin atau 20 fragmen.",
    ]),
  );
}

export const miniBattleRoyaleGame: GameDefinition = {
  meta: {
    id: "battle-royale",
    name: "Battle Royale",
    category: "arcade",
    catLabel: "Arcade",
    description:
      "Battle royale kilat 12 pemain: zona neon menyusut, loot, crate, hero dengan skill dan ultimate. 100 skenario campaign lalu endless 101+.",
    modes: ["soloBot"],
    layouts: ["single"],
    maxPlayers: 1,
    hiddenInfo: false,
    pixelArt: true,
    hud: [
      { key: "level", label: "LEVEL", initial: "1/100" },
      { key: "kills", label: "KILLS", initial: "0" },
      { key: "alive", label: "ALIVE", initial: "12" },
      { key: "zone", label: "ZONE", initial: "0:00 · Z1" },
      { key: "hp", label: "HP", initial: "110/110" },
      { key: "skills", label: "SKILLS", initial: "S1 S2 U" },
      { key: "coins", label: "COINS", initial: "0" },
      { key: "best", label: "BEST", initial: "0" },
    ],
    pad: {
      dpad: true,
      actions: [
        { id: "attack", label: "Attack", variant: "primary" },
        { id: "s1", label: "Skill 1" },
        { id: "s2", label: "Skill 2" },
        { id: "ult", label: "Ultimate" },
        { id: "dodge", label: "Dodge" },
        { id: "hp", label: "HP Potion" },
        { id: "en", label: "Energy Potion" },
        { id: "info", label: "Info", variant: "ghost" },
      ],
    },
  },
  create({ shell }) {
    return new MiniBattleRoyaleGame(shell);
  },
};
