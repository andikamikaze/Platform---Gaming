/**
 * Rise of Empires - Phaser map/city view and input. All rules live in
 * `logic.ts`, campaign data in `levels.ts` and progress in `session.ts`. The
 * shared GameShell owns the HUD chips, the touch pad and the help/cheats/
 * result dialogs, so this file only draws the board and translates input into
 * actions.
 *
 * Visuals follow the shared pixel kit as an "empire map table": a maroon
 * desktop, a silver-framed map where every territory tile is a sunken well,
 * stamped resource/camp/city markers (cities shape-coded per faction), march
 * tokens, a raised resource rail, stepped level nodes and a sunken hint panel.
 * Cartridge colours come from `cartridge("rise-of-empires")`; shading is VGA
 * steps and dithering, never alpha.
 */
import Phaser from "phaser";
import {
  DITHER,
  MIX,
  VGA,
  bevelRect,
  cartridge,
  ditherFill,
  fillPolygon,
  hardShadow,
  hex,
  patternTexture,
  pixelEllipse,
  pixelEllipseOutline,
  pixelLine,
  pixelRect,
  pixelTextStyle,
  stampSprite,
  wellRect,
} from "../../engine/pixel";
import { h } from "../../app/dom";
import { cheatAction, cheatCustom, cheatSection, cheatToggle } from "../../shell/CheatMenu";
import type { DialogAction, GameShell } from "../../shell/GameShell";
import {
  BUILD,
  BUILD_MENU,
  CITY_HP,
  COLS,
  GARRISON,
  KINDS,
  MAX_LV,
  MAX_MARCH,
  NODE_LABEL,
  RES_OF,
  ROWS,
  TROOPS,
  applyAction,
  bLv,
  canPay,
  campAlive,
  campPower,
  capOf,
  cityNode,
  costFor,
  hintText,
  hospCap,
  mixUnits,
  newState,
  nodeById,
  oddsForNode,
  outUnits,
  runBotTurn,
  scoreOf,
  tcLv,
  tot,
  trainCostFor,
  woundedTotal,
} from "./logic";
import type {
  BuildingType,
  MapNode,
  NodeType,
  PlayerState,
  RoeAction,
  RoeState,
  Seat,
  TroopKind,
  Units,
} from "./logic";
import { LEGACY_LEVEL_COUNT, levelFor } from "./levels";
import { bestFor, loadProgress, recordLoss, recordWin, rememberLevel } from "./session";
import type { CampaignProgress } from "./session";

/** Bottom strip kept clear for the shared touch pad. */
const PAD_RESERVE = 96;
/** Height of the in-canvas command bar. */
const TOP_BAR = 38;
/** Height of the hint strip above the pad reserve. */
const HINT_BAR = 26;
/** Seconds the bot waits before playing its turn. */
const BOT_DELAY = 0.7;

const C = cartridge("rise-of-empires");

/* Empire map table: maroon desktop, olive table, yellow accent. */
const DESKTOP = C.field;
const DESKTOP_DEEP = C.fieldDeep;
const TABLE = C.surface;
const TABLE_DEEP = C.surfaceDeep;
const ACCENT = C.accent;

/* OS 9x chrome: silver machine, white paper, hard 2px bevels. */
const CHROME = VGA.silver;
const CHROME_LIGHT = VGA.white;
const CHROME_DARK = MIX.inkMuted;
const PAPER = VGA.white;
const INK = VGA.black;
const MUTED = MIX.inkMuted;
const TITLE = VGA.navy;

/* Factions keep one colour and one shape each: square keep vs round spire. */
const PLAYER = VGA.purple;
const PLAYER_DEEP = MIX.deepPurple;
const RIVAL = VGA.red;
const RIVAL_DEEP = MIX.deepMaroon;

/* Status colours, always paired with a shape or a label. */
const OK = VGA.lime;
const BAD = VGA.red;
const GOLD = VGA.yellow;
const NEUTRAL = VGA.gray;
const TIER_COLORS: Record<number, number> = { 1: VGA.lime, 2: VGA.yellow, 3: VGA.red };

/* Canvas text needs CSS colour strings; they all derive from the palette. */
const TEXT = hex(PAPER);
const INK_TEXT = hex(INK);
const MUTED_TEXT = hex(MUTED);

type Tab = "map" | "city";
type ButtonId = "map" | "city" | "troops" | "end";

interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

function contains(rect: Rect, x: number, y: number): boolean {
  return x >= rect.x && x <= rect.x + rect.w && y >= rect.y && y <= rect.y + rect.h;
}

/* --------------------------- stamped pixel art --------------------------- */

interface Stamp {
  rows: readonly string[];
  palette: Record<string, number>;
}

const artWidth = (art: readonly string[]): number => Math.max(0, ...art.map((row) => row.length));

/* Resources: crops, trees, rocks and coin - one silhouette per yield. */
const FARM_ART = ["Y.Y.Y.Y", ".Y.Y.Y.", "Y.Y.Y.Y", ".Y.Y.Y.", "DDDDDDD"] as const;
const FARM_PALETTE = { Y: VGA.yellow, D: MIX.brown };

const TREE_ART = ["...L...", "..LGL..", ".LGGGL.", ".GGGGG.", "..GGG..", "...B...", "...B..."] as const;
const TREE_PALETTE = { L: VGA.lime, G: VGA.green, B: MIX.brown };

const ROCK_ART = [
  "....W....",
  "...WWW...",
  "..WWLWW..",
  ".WWWLLWW.",
  ".WWLLLLW.",
  "WWWLLLLWW",
  "DDDDDDDDD",
] as const;
const ROCK_PALETTE = { W: VGA.gray, L: VGA.silver, D: MIX.inkMuted };

const COIN_ART = [
  "..YYY..",
  ".YGGGY.",
  "YGGWGGY",
  "YGWGGGY",
  "YGGGGGY",
  ".YGGGY.",
  "..YYY..",
] as const;
const COIN_PALETTE = { Y: VGA.yellow, G: VGA.olive, W: VGA.white };

const TENT_ART = ["...Y...", "...R...", "..RRR..", ".RRRRR.", "RRRRRRR", "DRDRDRD"] as const;
const TENT_PALETTE = { Y: VGA.yellow, R: VGA.red, D: MIX.deepMaroon };

/*
 * Cities are shape-coded: the player fields a square keep, the rival a pointed
 * spire. Colour is a second cue, never the only one.
 */
const KEEP_ART = [
  "K.KKKK.K",
  "KKKKKKKK",
  "KKWKKWKK",
  "KKKKKKKK",
  "KKKWWKKK",
  "KKKWWKKK",
  "DDDDDDDD",
] as const;
const SPIRE_ART = ["...W...", "..WWW..", "...K...", "..KKK..", "..KKK..", ".KKKKK.", ".KKKKK.", "DDDDDDD"] as const;
const KEEP_PLAYER = { K: PLAYER, W: PAPER, D: PLAYER_DEEP };
const KEEP_RIVAL = { K: RIVAL, W: PAPER, D: RIVAL_DEEP };

const SWORD_ART = [
  "W.....W",
  "WW...WW",
  ".WW.WW.",
  "..WWW..",
  "..WWW..",
  ".WW.WW.",
  "WW...WW",
  "Y.....Y",
] as const;
const SWORD_PALETTE = { W: CHROME_LIGHT, Y: VGA.yellow };

const CROSS_ART = [
  "GGGGGGGG",
  "GGGGGGGG",
  "GGGWWGGG",
  "GGGWWGGG",
  "GGWWWWGG",
  "GGWWWWGG",
  "GGGWWGGG",
  "GGGWWGGG",
  "GGGGGGGG",
] as const;
const CROSS_PALETTE = { G: VGA.green, W: PAPER };

const CRATE_ART = [
  "...YY...",
  "..YYYY..",
  ".YYYYYY.",
  "YYYYYYYY",
  "BBBBBBBB",
  "BBWBBWBB",
  "BBBBBBBB",
  "DDDDDDDD",
] as const;
const CRATE_PALETTE = { Y: VGA.yellow, B: MIX.brown, W: PAPER, D: MIX.deepMaroon };

const BRICK_ART = [
  "XXXXXXXX",
  "XXDXXDXX",
  "XXXXXXXX",
  "DXXDXXDX",
  "XXXXXXXX",
  "DDDDDDDD",
] as const;
const BRICK_PALETTE = { X: VGA.silver, D: MIX.inkMuted };

const ICON_ART: Record<NodeType | BuildingType, Stamp> = {
  farm: { rows: FARM_ART, palette: FARM_PALETTE },
  forest: { rows: TREE_ART, palette: TREE_PALETTE },
  lumber: { rows: TREE_ART, palette: TREE_PALETTE },
  quarry: { rows: ROCK_ART, palette: ROCK_PALETTE },
  gold: { rows: COIN_ART, palette: COIN_PALETTE },
  goldmine: { rows: COIN_ART, palette: COIN_PALETTE },
  camp: { rows: TENT_ART, palette: TENT_PALETTE },
  city: { rows: KEEP_ART, palette: KEEP_PLAYER },
  tc: { rows: KEEP_ART, palette: KEEP_PLAYER },
  barracks: { rows: SWORD_ART, palette: SWORD_PALETTE },
  hospital: { rows: CROSS_ART, palette: CROSS_PALETTE },
  warehouse: { rows: CRATE_ART, palette: CRATE_PALETTE },
  wall: { rows: BRICK_ART, palette: BRICK_PALETTE },
};

/** Strongest troop kind in a march, for its shape mark. */
function dominantKind(units: Units): TroopKind | null {
  let best: TroopKind | null = null;
  for (const kind of KINDS) {
    if (units[kind] <= 0) continue;
    if (!best || units[kind] > units[best]) best = kind;
  }
  return best;
}

export class RiseOfEmpiresScene extends Phaser.Scene {
  private readonly shell: GameShell;
  private readonly progress: CampaignProgress;

  private state: RoeState;
  private levelIndex: number;
  private tab: Tab = "map";
  private cursor = { col: 7, row: 5 };
  private cityCursor = 4;
  private frac = 0.5;
  private paused = false;
  private resultShown = false;
  private botClock = 0;
  private dirty = true;
  private selectedNodeId: string | null = null;
  private lastClick: { id: string; at: number } | null = null;

  private wallpaper: Phaser.GameObjects.TileSprite | null = null;
  private barLayer!: Phaser.GameObjects.Graphics;
  private mapLayer!: Phaser.GameObjects.Graphics;
  private nodeLayer!: Phaser.GameObjects.Graphics;
  private marchLayer!: Phaser.GameObjects.Graphics;
  private cityLayer!: Phaser.GameObjects.Graphics;
  private uiLayer!: Phaser.GameObjects.Graphics;

  private hintLabel!: Phaser.GameObjects.Text;
  private tabLabels: Phaser.GameObjects.Text[] = [];
  private endLabel!: Phaser.GameObjects.Text;
  private pool: Phaser.GameObjects.Text[] = [];
  private poolIndex = 0;

  private buttons: { id: ButtonId; rect: Rect }[] = [];
  private slotRects: Rect[] = [];
  private trainRects: { kind: TroopKind; rect: Rect }[] = [];

  private cell = 24;
  private offsetX = 0;
  private offsetY = 0;
  private padUnsubscribe: (() => void) | null = null;

  constructor(shell: GameShell) {
    super("rise-of-empires");
    this.shell = shell;
    this.progress = loadProgress();
    this.levelIndex = Math.max(1, Math.min(this.progress.unlocked, this.progress.last || 1));
    this.state = this.buildLevel(this.levelIndex);
  }

  /* ------------------------------------------------------------------ */
  /* Lifecycle                                                           */
  /* ------------------------------------------------------------------ */

  create(): void {
    this.cameras.main.setBackgroundColor(DESKTOP_DEEP);
    this.input.mouse?.disableContextMenu();

    // The desktop wallpaper is one cached dither texture, not a per-frame fill.
    if (this.textures) {
      this.wallpaper = this.add
        .tileSprite(
          0,
          0,
          this.scale.width,
          this.scale.height,
          patternTexture(this, "rise-of-empires-desktop", DESKTOP, DESKTOP_DEEP, DITHER.check50, 4),
        )
        .setOrigin(0, 0)
        .setDepth(-10);
    }

    this.barLayer = this.add.graphics();
    this.mapLayer = this.add.graphics();
    this.nodeLayer = this.add.graphics();
    this.marchLayer = this.add.graphics();
    this.cityLayer = this.add.graphics();
    this.uiLayer = this.add.graphics();

    this.hintLabel = this.add
      .text(0, 0, "", pixelTextStyle(12, INK_TEXT))
      .setOrigin(0.5, 1);
    this.tabLabels = [0, 1, 2].map(() =>
      this.add.text(0, 0, "", pixelTextStyle(12, INK_TEXT)).setOrigin(0.5),
    );
    this.endLabel = this.add.text(0, 0, "Akhiri", pixelTextStyle(12, INK_TEXT)).setOrigin(0.5);

    this.input.on("pointerdown", this.handlePointer);
    this.scale.on("resize", this.handleResize);
    this.padUnsubscribe = this.shell.onPad((event) => {
      if (event.pressed) this.handlePad(event.control);
    });
    this.bindKeyboard();

    this.events.once("shutdown", this.shutdown);
    this.events.once("destroy", this.shutdown);

    this.layout();
    this.announce();
    this.updateHud();
    this.renderFrame();
  }

  update(_time: number, delta: number): void {
    if (!this.state || this.state.winner !== null) return;
    if (this.frozen()) {
      this.botClock = 0;
      return;
    }
    if (this.state.current === 1) {
      this.botClock += Math.min(0.1, delta / 1000);
      if (this.botClock >= BOT_DELAY) {
        this.botClock = 0;
        this.runBot();
      }
    } else {
      this.botClock = 0;
    }
    if (this.dirty) this.renderFrame();
  }

  /* ------------------------------------------------------------------ */
  /* GameInstance API                                                    */
  /* ------------------------------------------------------------------ */

  setPaused(paused: boolean): void {
    this.paused = paused;
    this.botClock = 0;
    this.updateHud();
    this.renderFrame();
  }

  restartLevel(): void {
    this.startLevel(this.levelIndex);
  }

  nextLevel(): void {
    this.startLevel(this.levelIndex + 1);
  }

  previousLevel(): void {
    this.startLevel(Math.max(1, this.levelIndex - 1));
  }

  setLevel(index: number): void {
    const allowed = Math.max(1, Math.min(Math.floor(index) || 1, this.progress.unlocked));
    this.startLevel(allowed);
  }

  openHelp(): void {
    this.shell.hideDialog("cheats");
    const section = (title: string, items: string[]): HTMLElement =>
      h("div", {}, h("h3", { text: title }), h("ul", {}, items.map((item) => h("li", { text: item }))));
    const body = h(
      "div",
      {},
      section("Tujuan", [
        "Ratakan kota lawan (HP 100 ke 0). Kamu bermain sebagai kekaisaran Ungu; posisi spawn & siapa jalan duluan diacak tiap pertandingan.",
      ]),
      section("Alur giliran", [
        "Bangun di Kota: ketuk slot kosong, pilih bangunan. Ketuk bangunan untuk upgrade. Town Center membuka level bangunan lain.",
        "Latih pasukan di dialog Pasukan (butuh Barracks). Instan, tanpa antrean.",
        "Ketuk node peta: pilih porsi pasukan (25/50/100%), tekan Kirim. Pasukan berjalan, mengumpulkan / bertempur, lalu pulang.",
        "Akhiri Giliran: produksi masuk, hospital menyembuhkan, pasukan bergerak & bertempur. Lalu giliran lawan.",
      ]),
      section("Peta", [
        "Ladang / Hutan / Tambang / Emas: kirim pasukan untuk mengumpulkan (tier makin tinggi = hasil makin besar).",
        "Camp Barbar: kalahkan untuk loot. Respawn setelah 12 ronde.",
        "Kota lawan: menangkan siege untuk merusak HP kota (siege memberi damage ekstra). HP 0 = menang.",
      ]),
      section("Counter pasukan", [
        "Infanteri menang lawan Kavaleri - Kavaleri menang lawan Pemanah - Pemanah menang lawan Infanteri - Siege x2 vs tembok.",
        "Korban perang 60% menjadi pasukan luka dan sembuh otomatis di Hospital - jangan takut bertempur.",
      ]),
      section("Kontrol", [
        "Mouse/sentuh: ketuk node atau slot - ketuk dua kali node = kirim 50% pasukan - klik kanan = tutup panel.",
        "Keyboard: panah/WASD pilih - Enter/Spasi konfirmasi - E akhiri giliran - M/1 Peta - K/2 Kota - H bantuan - C cheat - I hint - R ulang - P jeda.",
        "Pad sentuh: D-pad pilih - A konfirmasi - B tutup - End akhiri giliran - Hint - Map - City. Tombol Pasukan ada di bar atas.",
      ]),
      section("HUD", [
        "LEVEL: level campaign (Endless 101+) - ROUND: ronde - FOOD/WOOD/STONE/GOLD: sumber daya - ARMY: pasukan di kota (+di lapangan).",
        "HP: HP kotamu - ENEMY: HP kota lawan - WOUNDED: luka/kapasitas - STATUS: giliran, jeda, atau hasil - WINS: total kemenangan.",
        "Progres level tersimpan otomatis di perangkat ini.",
      ]),
    );
    this.shell.showDialog("help", {
      title: "Cara Bermain - Rise of Empires",
      wide: true,
      body,
      actions: [{ label: "Mulai bermain", variant: "primary" }],
    });
  }

  openCheats(): void {
    this.shell.hideDialog("help");
    this.shell.showCheats(() => {
      const me = this.state.players[0];
      return {
        note: "Cheat hanya untuk mode AI. Kemenangan cheat tetap dihitung seperti di game lama.",
        sections: [
          cheatSection("cheats", "Cheats", [
            cheatAction("res", "+1000 semua sumber daya", () => this.cheat("res")),
            cheatAction("troops", "+20 setiap pasukan", () => this.cheat("troops")),
            cheatAction("heal", "Pulihkan kota & luka", () => this.cheat("heal")),
            cheatAction("build", "Bangunan level max", () => this.cheat("build")),
            cheatAction("weaken", "Lemahkan lawan", () => this.cheat("weaken")),
            cheatAction("win", "Menang instan", () => this.cheat("win")),
            cheatToggle("passive", "Bot pasif", this.state.cheats.botPassive, () =>
              this.cheat("passive"),
            ),
          ]),
          cheatSection("hint", "Hint", [
            cheatCustom("hint", "Hint", h("p", { text: hintText(this.state, 0) })),
          ]),
          cheatSection("level", `Level ${this.levelIndex}`, [
            cheatAction("prev", "Level sebelumnya", () => this.previousLevel(), {
              disabled: this.levelIndex <= 1,
            }),
            cheatAction("next", "Level berikutnya", () => this.nextLevel(), {
              disabled: this.levelIndex >= this.progress.unlocked,
            }),
            cheatAction("pick", "Pilih level...", () => this.openCampaignDialog()),
          ]),
          cheatSection("city", "Kota", [
            cheatCustom(
              "stats",
              "Status",
              h("p", {
                text: `HP ${me.hp} - pasukan ${tot(me.army)} - luka ${woundedTotal(me)} - kapasitas ${capOf(me)}`,
              }),
            ),
            cheatAction("surrender", "Menyerah...", () => this.confirmSurrender()),
          ]),
        ],
      };
    });
  }

  dispose(): void {
    this.shutdown();
  }

  /* ------------------------------------------------------------------ */
  /* Level flow                                                          */
  /* ------------------------------------------------------------------ */

  private buildLevel(index: number): RoeState {
    return newState(levelFor(index), index, { playerIndex: 0, playerName: "Kamu" });
  }

  private announce(): void {
    const st = this.state;
    const line1 = `Level ${st.levelNum}: ${st.levelName}. ${st.levelBriefing}`;
    const line2 = `Peta #${st.seed}. ${st.players[st.first].name} jalan duluan.`;
    st.log.unshift({ r: st.round, m: line1 });
    st.log.unshift({ r: st.round, m: line2 });
  }

  private startLevel(index: number): void {
    this.levelIndex = Math.max(1, Math.floor(index) || 1);
    this.state = this.buildLevel(this.levelIndex);
    this.frac = 0.5;
    this.selectedNodeId = null;
    this.lastClick = null;
    this.resultShown = false;
    this.botClock = 0;
    this.cityCursor = 4;
    const home = cityNode(this.state, 0);
    this.cursor = { col: home.col, row: home.row };
    rememberLevel(this.progress, this.levelIndex);
    for (const name of ["result", "help", "cheats", "node", "city", "troops", "campaign", "surrender"]) {
      this.shell.hideDialog(name);
    }
    this.announce();
    this.updateHud();
    this.renderFrame();
  }

  private showResult(): void {
    const st = this.state;
    if (this.resultShown || st.winner === null) return;
    this.resultShown = true;
    const won = st.winner === 0;
    let bestLine = "";
    if (won) {
      const result = recordWin(this.progress, this.levelIndex, scoreOf(st, 0));
      bestLine = result.newBest ? `Skor terbaik baru: ${result.best}` : `Skor terbaik: ${result.best}`;
    } else {
      recordLoss(this.progress, this.levelIndex);
    }
    const me = st.players[0];
    const body = h("div", {});
    body.append(h("p", { text: st.reason || (won ? "Kamu menang." : "Kotamu jatuh.") }));
    body.append(
      h("p", {
        text:
          `Ronde ${st.round} - ${me.stats.wins} menang dari ${me.stats.battles} pertempuran - ` +
          `HP kota ${me.hp} - Pasukan ${tot(me.army)}`,
      }),
    );
    if (bestLine) body.append(h("p", { text: bestLine }));
    if (won && this.levelIndex === LEGACY_LEVEL_COUNT) {
      body.append(
        h("p", {
          text: "Kamu menaklukkan semua 100 level campaign! Level 101+ adalah mode endless terkurasi (deterministik).",
        }),
      );
    }
    const actions: DialogAction[] = [
      { label: "Ulangi Level", onClick: () => this.restartLevel() },
      { label: "Lihat Peta", onClick: () => this.renderFrame() },
    ];
    if (won) {
      actions.push({
        label: st.levelEndless ? "Endless Berikutnya" : "Level Berikutnya",
        variant: "primary",
        onClick: () => this.nextLevel(),
      });
    }
    for (const name of ["help", "cheats", "node", "city", "troops", "campaign", "surrender"]) {
      this.shell.hideDialog(name);
    }
    this.shell.showDialog("result", {
      title: won ? "Kemenangan!" : "Kekalahan",
      body,
      actions,
    });
    this.updateHud();
  }

  /* ------------------------------------------------------------------ */
  /* Actions                                                             */
  /* ------------------------------------------------------------------ */

  private doAction(action: RoeAction): boolean {
    if (this.frozen()) return false;
    const applied = applyAction(this.state, 0, action);
    if (!applied) {
      this.renderFrame();
      return false;
    }
    this.afterAction();
    return true;
  }

  private afterAction(): void {
    this.updateHud();
    this.renderFrame();
    if (this.state.winner !== null) this.showResult();
  }

  private cheat(kind: "res" | "troops" | "heal" | "build" | "weaken" | "win" | "passive"): void {
    if (this.state.winner !== null && kind !== "passive") return;
    applyAction(this.state, 0, { type: "cheat", cheat: kind });
    this.updateHud();
    this.renderFrame();
    if (this.state.winner !== null) this.showResult();
  }

  private runBot(): void {
    if (this.state.winner !== null || this.state.current !== 1) return;
    runBotTurn(this.state, 1);
    this.updateHud();
    this.renderFrame();
    if (this.state.winner !== null) this.showResult();
  }

  private endTurn(): void {
    if (this.state.current !== 0 || this.state.winner !== null) return;
    this.doAction({ type: "end" });
  }

  private marchTo(nodeId: string, frac: number): void {
    const me = this.state.players[0];
    const units: Units = mixUnits(me.army, frac);
    if (tot(units) <= 0) return;
    this.shell.hideDialog("node");
    if (this.doAction({ type: "march", target: nodeId, units })) {
      this.selectedNodeId = null;
    }
  }

  private train(kind: TroopKind, n: number): void {
    const reopen = this.shell.isDialogOpen("troops");
    if (reopen) this.shell.hideDialog("troops");
    this.doAction({ type: "train", kind, n });
    if (reopen) this.openTroopsDialog();
  }

  private useHint(): void {
    if (this.state.current !== 0 || this.state.winner !== null) return;
    const me = this.state.players[0];
    const home = cityNode(this.state, 0);
    if (!bLv(me, "barracks")) {
      this.tab = "city";
      this.cityCursor = 1;
    } else if (me.marches.length === 0) {
      this.tab = "map";
      const target =
        this.state.map.nodes.find((n) => n.type === "farm") ??
        this.state.map.nodes.find((n) => n.type === "camp");
      if (target) this.cursor = { col: target.col, row: target.row };
    } else {
      this.cursor = { col: home.col, row: home.row };
    }
    this.renderFrame();
  }

  /* ------------------------------------------------------------------ */
  /* Dialogs                                                             */
  /* ------------------------------------------------------------------ */

  private button(label: string, onClick: () => void, disabled = false): HTMLElement {
    return h("button", { class: "shell-button", type: "button", disabled, onclick: onClick }, label);
  }

  private openNodeDialog(nodeId: string): void {
    const node = nodeById(this.state, nodeId);
    if (!node) return;
    this.selectedNodeId = node.id;
    const me = this.state.players[0];
    const myTurn = this.state.current === 0 && this.state.winner === null;
    const body = h("div", {});
    body.append(
      h("h3", { text: `${NODE_LABEL[node.type]}${node.tier ? ` - tier ${node.tier}` : ""} (${node.col},${node.row})` }),
    );

    if (node.type === "city" && node.owner === 0) {
      body.append(h("p", { text: `Ini kotamu. HP ${me.hp}. Kelola bangunan di tab Kota."` }));
      body.append(
        h(
          "div",
          { class: "shell-cheats" },
          this.button("Menyerah...", () => this.confirmSurrender()),
        ),
      );
      this.shell.showDialog("node", {
        title: "Kotamu",
        body,
        actions: [
          {
            label: "Buka Kota",
            variant: "primary",
            onClick: () => {
              this.tab = "city";
              this.renderFrame();
            },
          },
          { label: "Tutup" },
        ],
      });
      return;
    }

    if (RES_OF[node.type]) {
      const resource = RES_OF[node.type] ?? "food";
      const amount = (resource === "gold" ? 60 : 120) * node.tier;
      body.append(
        h("p", {
          text: `Hasil: ${amount} ${resource} per ekspedisi. Pasukan otomatis pulang setelah mengumpulkan.`,
        }),
      );
      this.appendComposer(body, node, myTurn);
    } else if (node.type === "camp") {
      if (!campAlive(this.state, node)) {
        body.append(h("p", { text: `Camp sudah ditaklukkan - respawn ronde ${node.clearedUntil}.` }));
      } else {
        const garrison = GARRISON[node.tier] ?? GARRISON[1];
        const [label, color] = oddsForNode(this.state, node, this.frac, 0);
        body.append(
          h("p", {
            text:
              `Garnisun: ${garrison ? tot(garrison) : 0} pasukan. Loot: ${70 * node.tier} makanan/kayu, ` +
              `${40 * node.tier} batu, ${35 * node.tier} emas. Peluang: ${label}.`,
          }),
        );
        body.append(h("p", { text: `Kekuatan camp ${Math.round(campPower(node.tier))}.`, style: `color:${color}` }));
        this.appendComposer(body, node, myTurn);
      }
    } else if (node.type === "city") {
      const enemy = this.state.players[node.owner];
      if (enemy) {
        const [label] = oddsForNode(this.state, node, this.frac, 0);
        body.append(
          h("p", {
            text:
              `Kota ${enemy.name} - HP ${enemy.hp}, garnisun ${tot(enemy.army)}. ` +
              `Menang siege = damage 20 (+5/siege yang selamat). Peluang: ${label}.`,
          }),
        );
        this.appendComposer(body, node, myTurn);
      }
    }

    this.shell.showDialog("node", { title: NODE_LABEL[node.type], wide: true, body });
  }

  private appendComposer(body: HTMLElement, node: MapNode, myTurn: boolean): void {
    const me = this.state.players[0];
    const units = mixUnits(me.army, this.frac);
    const count = tot(units);
    const full = me.marches.length >= MAX_MARCH;
    const fracRow = h("div", { class: "shell-cheats" });
    for (const value of [0.25, 0.5, 1]) {
      fracRow.append(
        this.button(
          `${Math.round(value * 100)}%`,
          () => {
            this.frac = value;
            this.openNodeDialog(node.id);
          },
          false,
        ),
      );
    }
    body.append(fracRow);
    body.append(
      h("p", {
        text:
          `Dikirim: ${KINDS.filter((kind) => units[kind] > 0)
            .map((kind) => `${units[kind]} ${TROOPS[kind].label}`)
            .join(", ") || "-"} - tiba ${Math.max(1, Math.ceil(Math.hypot(cityNode(this.state, 0).col - node.col, cityNode(this.state, 0).row - node.row) / 4))} giliran.`,
      }),
    );
    const row = h("div", { class: "shell-cheats" });
    row.append(
      this.button(
        `Kirim ${count} pasukan`,
        () => this.marchTo(node.id, this.frac),
        !myTurn || count <= 0 || full,
      ),
      this.button("Tutup", () => this.shell.hideDialog("node")),
    );
    body.append(row);
    if (full) body.append(h("p", { text: `Maksimal ${MAX_MARCH} barisan di lapangan.` }));
    if (!myTurn) body.append(h("p", { text: "Tunggu giliranmu." }));
  }

  private openCityDialog(slotIndex: number): void {
    this.cityCursor = slotIndex;
    const me = this.state.players[0];
    const slot = me.slots[slotIndex];
    const myTurn = this.state.current === 0 && this.state.winner === null;
    if (!slot) {
      const grid = h("div", { class: "shell-cheats" });
      for (const type of BUILD_MENU) {
        const cost = costFor(type, 1);
        const affordable = myTurn && canPay(me, cost);
        grid.append(
          this.button(
            `${BUILD[type].label} (${cost.food}m ${cost.wood}k${cost.stone ? ` ${cost.stone}b` : ""})`,
            () => {
              this.shell.hideDialog("city");
              this.doAction({ type: "build", slot: slotIndex, btype: type });
            },
            !affordable,
          ),
        );
      }
      this.shell.showDialog("city", {
        title: `Bangun di slot ${slotIndex + 1}`,
        wide: true,
        body: h(
          "div",
          {},
          h("p", { text: "Pilih bangunan (biaya = level 1). Town Center ada di tengah." }),
          grid,
        ),
        actions: [{ label: "Batal" }],
      });
      return;
    }
    const max = slot.type === "tc" ? MAX_LV : Math.min(MAX_LV, tcLv(me));
    const cost = costFor(slot.type, slot.level + 1);
    const body = h(
      "div",
      {},
      h("p", { text: BUILD[slot.type].desc }),
      h("p", { text: `Level ${slot.level} / ${max}` }),
    );
    const actions: DialogAction[] = [];
    if (slot.level < max) {
      const affordable = myTurn && canPay(me, cost);
      body.append(
        h("p", {
          text: `Upgrade ke Lv ${slot.level + 1}: ${cost.food} makanan, ${cost.wood} kayu, ${cost.stone} batu`,
        }),
      );
      actions.push({
        label: "Upgrade",
        variant: "primary",
        onClick: () => {
          this.doAction({ type: "upgrade", slot: slotIndex });
          this.openCityDialog(slotIndex);
        },
      });
      if (!affordable) body.append(h("p", { text: "Sumber daya belum cukup atau bukan giliranmu." }));
    } else {
      body.append(h("p", { text: slot.level >= MAX_LV ? "Sudah level maksimal." : `Butuh Town Center level ${slot.level + 1}.` }));
    }
    actions.push({ label: "Tutup" });
    if (slot.type === "tc") {
      body.append(
        h(
          "div",
          { class: "shell-cheats" },
          this.button("Menyerah...", () => this.confirmSurrender()),
        ),
      );
    }
    this.shell.showDialog("city", {
      title: `${BUILD[slot.type].label} - level ${slot.level}`,
      wide: true,
      body,
      actions,
    });
  }

  private openTroopsDialog(): void {
    const me = this.state.players[0];
    const barracks = bLv(me, "barracks");
    const myTurn = this.state.current === 0 && this.state.winner === null;
    const body = h("div", {});
    body.append(
      h("p", {
        text: barracks
          ? `Barracks Lv ${barracks} - diskon ${Math.round((1 - Math.max(0.6, 1 - 0.08 * (barracks - 1))) * 100)}%`
          : "Bangun Barracks di Kota untuk melatih pasukan.",
      }),
    );
    const grid = h("div", { class: "shell-cheats" });
    for (const kind of KINDS) {
      const cost = barracks ? trainCostFor(barracks, kind, 1) : { food: 0, wood: 0, stone: 0 };
      const locked = kind === "sie" && barracks < 2;
      const ok = myTurn && barracks > 0 && !locked && canPay(me, cost);
      grid.append(
        this.button(
          `${TROOPS[kind].label} +5 - ${cost.food}m ${cost.wood}k${cost.stone ? ` ${cost.stone}b` : ""}${locked ? " (Barracks Lv2)" : ""}`,
          () => this.train(kind, 1),
          !ok,
        ),
      );
      grid.append(
        this.button(
          `${TROOPS[kind].label} +15`,
          () => this.train(kind, 3),
          !(myTurn && barracks > 0 && !locked && canPay(me, trainCostFor(barracks, kind, 3))),
        ),
      );
    }
    body.append(grid);
    body.append(
      h("p", {
        text: `Pasukan ${tot(me.army)} - di lapangan ${tot(outUnits(me))} - luka ${woundedTotal(me)}/${hospCap(me)} - HP kota ${me.hp}`,
      }),
    );
    const marches = h("div", {});
    body.append(h("h3", { text: `Barisan (${me.marches.length}/${MAX_MARCH})` }));
    if (me.marches.length === 0) marches.append(h("p", { text: "Tidak ada pasukan di lapangan." }));
    for (const march of me.marches) {
      const dest = march.phase === "back" ? cityNode(this.state, 0) : nodeById(this.state, march.target);
      const icon = march.phase === "back" ? "[kembali]" : RES_OF[dest?.type ?? ""] ? "[kumpul]" : "[serang]";
      marches.append(
        h(
          "p",
          {},
          `${icon} ${dest ? NODE_LABEL[dest.type] : "?"} - ${tot(march.units)} pasukan - ${march.eta} giliran `,
          this.button("Tarik", () => {
            this.shell.hideDialog("troops");
            this.doAction({ type: "recall", id: march.id });
            this.openTroopsDialog();
          }, !myTurn || march.phase !== "out"),
        ),
      );
    }
    body.append(marches);
    body.append(h("h3", { text: "Catatan" }));
    const logBox = h("div", {});
    if (this.state.log.length === 0) logBox.append(h("p", { text: "-" }));
    for (const entry of this.state.log.slice(0, 8)) {
      logBox.append(h("p", { text: `R${entry.r} ${entry.m}` }));
    }
    body.append(logBox);
    this.shell.showDialog("troops", {
      title: "Pasukan",
      wide: true,
      body,
      actions: [{ label: "Tutup" }],
    });
  }

  private openCampaignDialog(): void {
    const input = h("input", {
      type: "number",
      min: 1,
      max: 99999,
      value: String(this.levelIndex),
      "aria-label": "Level number",
    });
    const body = h(
      "div",
      {},
      h("p", {
        text:
          `${LEGACY_LEVEL_COUNT} level handcrafted, lalu generator endless deterministik dari 101+. ` +
          `Terbuka: ${this.progress.unlocked}. Menang: ${this.progress.wins}.`,
      }),
      h(
        "div",
        { class: "shell-cheats" },
        this.button("Sebelumnya", () => this.previousLevel(), this.levelIndex <= 1),
        this.button("Berikutnya", () => this.nextLevel(), this.levelIndex >= this.progress.unlocked),
        input,
        this.button("Muat level", () => this.setLevel(Number(input.value))),
      ),
      h("p", { text: `Skor terbaik level ini: ${bestFor(this.progress, this.levelIndex) ?? "-"}` }),
    );
    this.shell.showDialog("campaign", { title: "Campaign", body, actions: [{ label: "Tutup" }] });
  }

  private closeTopDialog(): void {
    for (const name of ["surrender", "campaign", "troops", "city", "node"]) {
      if (this.shell.isDialogOpen(name)) {
        this.shell.hideDialog(name);
        return;
      }
    }
  }

  private confirmSurrender(): void {
    this.shell.showDialog("surrender", {
      title: "Menyerah?",
      body: h("p", { text: "Pertandingan akan berakhir dengan kekalahan." }),
      actions: [
        { label: "Batal" },
        {
          label: "Menyerah",
          variant: "primary",
          onClick: () => this.doAction({ type: "surrender" }),
        },
      ],
    });
  }

  /* ------------------------------------------------------------------ */
  /* HUD                                                                 */
  /* ------------------------------------------------------------------ */

  private updateHud(): void {
    const st = this.state;
    if (!st) return;
    const me = st.players[0];
    const enemy = st.players[1];
    this.shell.setChip("level", st.levelEndless ? `Endless ${st.levelNum}` : `${st.levelNum}/${LEGACY_LEVEL_COUNT}`);
    this.shell.setChip("round", String(st.round));
    this.shell.setChip("food", String(Math.floor(me.res.food)));
    this.shell.setChip("wood", String(Math.floor(me.res.wood)));
    this.shell.setChip("stone", String(Math.floor(me.res.stone)));
    this.shell.setChip("gold", String(Math.floor(me.res.gold)));
    this.shell.setChip("army", `${tot(me.army)}${tot(outUnits(me)) ? `+${tot(outUnits(me))}` : ""}`);
    this.shell.setChip("hp", String(me.hp));
    this.shell.setChip("enemy", String(enemy.hp));
    this.shell.setChip("wounded", `${woundedTotal(me)}/${hospCap(me)}`);
    this.shell.setChip("status", this.statusText());
    this.shell.setChip("best", String(this.progress.wins));
  }

  private statusText(): string {
    const st = this.state;
    if (st.winner !== null) return st.winner === 0 ? "Menang!" : "Kalah";
    if (this.paused || this.shell.isPaused()) return "Jeda";
    if (st.current === 0) return "Giliranmu";
    return "Bot bergerak...";
  }

  /* ------------------------------------------------------------------ */
  /* Rendering                                                           */
  /* ------------------------------------------------------------------ */

  private readonly handleResize = (): void => {
    this.layout();
    this.renderFrame();
  };

  private layout(): void {
    const { width, height } = this.scale;
    this.wallpaper?.setSize(width, height);
    const margin = 8;
    const gap = 4;
    const buttonW = Math.max(56, Math.min(110, (width - margin * 2 - gap * 3) / 4));
    const ids: ButtonId[] = ["map", "city", "troops", "end"];
    this.buttons = ids.map((id, index) => ({
      id,
      rect: { x: margin + index * (buttonW + gap), y: 6, w: buttonW, h: 26 },
    }));
    this.tabLabels.forEach((label, index) => {
      const button = this.buttons[index];
      if (button) label.setPosition(button.rect.x + button.rect.w / 2, button.rect.y + button.rect.h / 2);
    });
    const endButton = this.buttons[3];
    if (endButton) {
      this.endLabel.setPosition(endButton.rect.x + endButton.rect.w / 2, endButton.rect.y + endButton.rect.h / 2);
    }

    const availW = Math.max(120, width - 16);
    const availH = Math.max(120, height - TOP_BAR - HINT_BAR - PAD_RESERVE - 8);
    this.cell = Math.max(8, Math.min(availW / COLS, availH / ROWS));
    this.offsetX = (width - this.cell * COLS) / 2;
    this.offsetY = TOP_BAR + Math.max(0, (availH - this.cell * ROWS) / 2) + 2;

    this.hintLabel.setPosition(width / 2, height - PAD_RESERVE - 6);
    this.hintLabel.setWordWrapWidth(Math.max(120, width - 24));

    const areaTop = TOP_BAR + 4;
    const areaH = Math.max(100, height - TOP_BAR - HINT_BAR - PAD_RESERVE - 8);
    const gridW = Math.min(availW, 620);
    const gridH = Math.min(areaH - 64, 430);
    const cellW = Math.max(60, (gridW - 16) / 3);
    // Keep the train row above the hint strip on short screens.
    const trainLimit = height - PAD_RESERVE - HINT_BAR - 12 - 34;
    const startY = areaTop + 28;
    const maxCellH = Math.max(48, (trainLimit - startY - 24 - 16) / 3);
    const cellH = Math.max(48, Math.min((gridH - 16) / 3, maxCellH));
    const startX = (width - (cellW * 3 + 16)) / 2;
    this.slotRects = Array.from({ length: 9 }, (_, i) => ({
      x: startX + (i % 3) * (cellW + 8),
      y: startY + Math.floor(i / 3) * (cellH + 8),
      w: cellW,
      h: cellH,
    }));
    const trainY = Math.min(areaTop + 28 + cellH * 3 + 24, trainLimit);
    const trainW = Math.min(84, (availW - 18) / 4);
    const trainStart = (width - (trainW * 4 + 18)) / 2;
    this.trainRects = KINDS.map((kind, index) => ({
      kind,
      rect: { x: trainStart + index * (trainW + 6), y: trainY, w: trainW, h: 34 },
    }));
  }

  private px(col: number): number {
    return this.offsetX + col * this.cell + this.cell / 2;
  }

  private py(row: number): number {
    return this.offsetY + row * this.cell + this.cell / 2;
  }

  private renderFrame(): void {
    if (!this.mapLayer || !this.state) return;
    this.poolIndex = 0;
    this.renderTopBar();
    if (this.tab === "map") this.renderMap();
    else this.renderCity();
    this.renderHint();
    this.endPool();
    this.dirty = false;
  }

  /* ------------------------------- top bar --------------------------------- */

  private renderTopBar(): void {
    const g = this.barLayer;
    g.clear();
    const myTurn = this.state.current === 0 && this.state.winner === null;
    for (const button of this.buttons) {
      const { x, y, w, h: height } = button.rect;
      const active = (button.id === "map" && this.tab === "map") || (button.id === "city" && this.tab === "city");
      const primary = button.id === "end" && myTurn;
      if (active && !primary) {
        // Pressed tab: a sunken paper well with an accent rule.
        wellRect(g, x, y, w, height, PAPER, { light: CHROME_LIGHT, dark: CHROME_DARK, thickness: 2 });
        pixelRect(g, x + 3, y + height - 5, w - 6, 2, ACCENT);
      } else {
        bevelRect(g, x, y, w, height, {
          fill: primary ? VGA.green : CHROME,
          light: primary ? VGA.lime : CHROME_LIGHT,
          dark: primary ? MIX.deepGreen : CHROME_DARK,
          thickness: 2,
        });
        if (primary) pixelRect(g, x + 3, y + height - 5, w - 6, 2, ACCENT);
      }
    }
    // A march marker on the Pasukan button when troops are in the field.
    const troopsButton = this.buttons[2];
    if (troopsButton && this.state.players[0].marches.length > 0) {
      pixelRect(g, troopsButton.rect.x + troopsButton.rect.w - 7, troopsButton.rect.y + 3, 4, 4, ACCENT);
    }

    const labels = ["Peta", "Kota", "Pasukan", "Akhiri"];
    this.tabLabels.forEach((label, index) => {
      const active = (index === 0 && this.tab === "map") || (index === 1 && this.tab === "city");
      label.setText(labels[index] ?? "");
      // Inactive tabs sink to muted ink; the Pasukan action stays full ink.
      label.setColor(index < 2 && !active ? MUTED_TEXT : INK_TEXT);
    });
    this.endLabel.setText("Akhiri");
    this.endLabel.setColor(myTurn ? TEXT : MUTED_TEXT);

    this.drawResourceRail(g);
  }

  /** Raised rail of sunken readout cells, shown when the bar has room. */
  private drawResourceRail(g: Phaser.GameObjects.Graphics): void {
    const last = this.buttons[this.buttons.length - 1];
    if (!last) return;
    const x = last.rect.x + last.rect.w + 8;
    const width = this.scale.width - x - 8;
    if (width < 190) return;
    const y = 6;
    const height = 26;
    bevelRect(g, x, y, width, height, { fill: CHROME, light: CHROME_LIGHT, dark: CHROME_DARK, thickness: 2 });
    const me = this.state.players[0];
    const entries: [number, number][] = [
      [me.res.food, VGA.lime],
      [me.res.wood, VGA.green],
      [me.res.stone, VGA.silver],
      [me.res.gold, GOLD],
    ];
    const cellW = Math.floor((width - 4) / entries.length);
    entries.forEach(([value, color], index) => {
      const cx = x + 2 + index * cellW;
      wellRect(g, cx, y + 2, cellW - 2, height - 4, PAPER, { thickness: 1 });
      pixelRect(g, cx + 4, y + 9, 8, 8, color);
      this.label(cx + cellW / 2 + 5, y + height / 2, String(Math.floor(value)), INK_TEXT, 12);
    });
  }

  /* --------------------------------- map ----------------------------------- */

  private renderMap(): void {
    const g = this.mapLayer;
    g.clear();
    this.drawBoardFrame(g);
    this.drawMapTiles(g);

    const nodes = this.nodeLayer;
    nodes.clear();
    for (const node of this.state.map.nodes) this.drawNode(nodes, node);

    const marches = this.marchLayer;
    marches.clear();
    this.drawMarches(marches);

    const ui = this.uiLayer;
    ui.clear();
    this.drawMapMarks(ui);
  }

  /** Raised silver ruler frame around the open map table. */
  private drawBoardFrame(g: Phaser.GameObjects.Graphics): void {
    const x = Math.round(this.offsetX) - 4;
    const y = Math.round(this.offsetY) - 4;
    const w = Math.round(this.cell * COLS) + 8;
    const height = Math.round(this.cell * ROWS) + 8;
    if (w <= 8 || height <= 8) return;
    hardShadow(g, x, y, w, height, 2, INK);
    bevelRect(g, x, y, w, height, { fill: CHROME, light: CHROME_LIGHT, dark: CHROME_DARK, thickness: 2 });
    // Ruler ticks along the top edge of the table.
    for (let tick = 8; tick < w - 8; tick += 16) {
      pixelRect(g, x + tick, y + 2, 1, tick % 64 === 0 ? 4 : 2, CHROME_DARK);
    }
  }

  /** Every territory tile is a sunken well, alternating two olive steps. */
  private drawMapTiles(g: Phaser.GameObjects.Graphics): void {
    const s = Math.round(this.cell);
    for (let col = 0; col < COLS; col += 1) {
      for (let row = 0; row < ROWS; row += 1) {
        const x = Math.round(this.offsetX + col * this.cell);
        const y = Math.round(this.offsetY + row * this.cell);
        const lightTile = (col + row) % 2 === 0;
        wellRect(g, x + 1, y + 1, s - 2, s - 2, lightTile ? TABLE : TABLE_DEEP, {
          light: TABLE,
          dark: TABLE_DEEP,
          thickness: 1,
        });
      }
    }
  }

  private drawNode(g: Phaser.GameObjects.Graphics, node: MapNode): void {
    const x = this.px(node.col);
    const y = this.py(node.row);
    const s = this.cell;
    if (node.type === "city") {
      this.drawCityNode(g, node, x, y, s);
      return;
    }
    const dead = node.type === "camp" && !campAlive(this.state, node);
    const r = Math.max(4, Math.round(s * 0.3));
    // Ground shadow, then the marker plate.
    pixelEllipse(g, x, y + Math.round(s * 0.24), Math.round(s * 0.24), Math.max(1, Math.round(s * 0.06)), MIX.deepOlive);
    if (dead) {
      ditherFill(g, Math.round(x - r), Math.round(y - r), r * 2, r * 2, MIX.deepGray, VGA.gray, DITHER.check25, 2);
    } else {
      wellRect(g, Math.round(x - r), Math.round(y - r), r * 2, r * 2, TABLE_DEEP, {
        light: TABLE,
        dark: MIX.deepOlive,
        thickness: 1,
      });
    }
    this.drawIcon(
      g,
      node.type,
      x,
      y,
      s * 0.52,
      dead ? { Y: VGA.gray, R: VGA.gray, D: MIX.deepGray } : undefined,
    );
    if (!dead) this.drawTierPips(g, x, y, r, node.tier);
  }

  private drawCityNode(
    g: Phaser.GameObjects.Graphics,
    node: MapNode,
    x: number,
    y: number,
    s: number,
  ): void {
    const mine = node.owner === 0;
    const r = Math.max(5, Math.round(s * 0.36));
    // Faction shape first: square keep for the player, stepped round for the rival.
    if (mine) {
      pixelRect(g, x - r - 1, y - r - 1, r * 2 + 3, r * 2 + 3, INK);
      pixelRect(g, x - r, y - r, r * 2 + 1, r * 2 + 1, PLAYER_DEEP);
    } else {
      pixelEllipse(g, x, y, r + 1, r + 1, INK);
      pixelEllipse(g, x, y, r, r, RIVAL_DEEP);
    }
    const art = mine ? KEEP_ART : SPIRE_ART;
    const palette = mine ? KEEP_PLAYER : KEEP_RIVAL;
    const scale = Math.max(1, Math.min(3, Math.floor((s * 0.55) / artWidth(art))));
    this.stampWithShadow(g, art, palette, x, y, scale);
  }

  /** Stamp with a 1px ink drop so art stays legible on any plate colour. */
  private stampWithShadow(
    g: Phaser.GameObjects.Graphics,
    rows: readonly string[],
    palette: Record<string, number>,
    x: number,
    y: number,
    scale: number,
  ): void {
    const shadow: Record<string, number> = {};
    for (const key of Object.keys(palette)) shadow[key] = INK;
    stampSprite(g, rows, shadow, x + 1, y + 1, scale);
    stampSprite(g, rows, palette, x, y, scale);
  }

  /** Tier as 1-3 pips in the tier colour, so no tiny text is needed. */
  private drawTierPips(
    g: Phaser.GameObjects.Graphics,
    x: number,
    y: number,
    radius: number,
    tier: number,
  ): void {
    const color = TIER_COLORS[tier] ?? NEUTRAL;
    const total = tier * 3 - 1;
    for (let i = 0; i < tier; i += 1) {
      const pipX = Math.round(x - total / 2 + i * 3);
      const pipY = Math.round(y + radius + 2);
      pixelRect(g, pipX, pipY, 2, 2, INK);
      pixelRect(g, pipX, pipY, 2, 1, color);
    }
  }

  private drawIcon(
    g: Phaser.GameObjects.Graphics,
    type: NodeType | BuildingType,
    x: number,
    y: number,
    size: number,
    override?: Record<string, number>,
  ): void {
    const stamp = ICON_ART[type];
    if (!stamp) return;
    const width = Math.max(1, artWidth(stamp.rows));
    const scale = Math.max(1, Math.min(4, Math.floor(size / width)));
    stampSprite(g, stamp.rows, override ?? stamp.palette, x, y, scale);
  }

  private drawMarches(g: Phaser.GameObjects.Graphics): void {
    // Route lines first, tokens on top.
    for (const seat of [0, 1] as Seat[]) {
      const color = seat === 0 ? PLAYER : RIVAL;
      for (const march of this.state.players[seat].marches) {
        const dest =
          march.phase === "back" ? cityNode(this.state, seat) : nodeById(this.state, march.target);
        if (!dest) continue;
        pixelLine(g, this.px(march.pos.x), this.py(march.pos.y), this.px(dest.col), this.py(dest.row), color, 1);
      }
    }
    for (const seat of [0, 1] as Seat[]) {
      const mine = seat === 0;
      for (const march of this.state.players[seat].marches) {
        const x = this.px(march.pos.x);
        const y = this.py(march.pos.y);
        const r = Math.max(5, Math.round(this.cell * 0.26));
        if (mine) {
          pixelRect(g, Math.round(x - r - 1), Math.round(y - r - 1), r * 2 + 3, r * 2 + 3, INK);
          pixelRect(g, Math.round(x - r), Math.round(y - r), r * 2 + 1, r * 2 + 1, PLAYER);
        } else {
          pixelEllipse(g, x, y, r + 1, r + 1, INK);
          pixelEllipse(g, x, y, r, r, RIVAL);
        }
        const kind = dominantKind(march.units);
        if (kind) this.drawKindMark(g, kind, x, y);
        if (march.carry) pixelRect(g, Math.round(x + r), Math.round(y - r - 2), 4, 4, GOLD);
        if (this.cell >= 18) this.label(x, y - r - 8, String(tot(march.units)), INK_TEXT, 12);
      }
    }
  }

  /** Troop kinds as tiny silhouettes: square, diamond, triangle, disc. */
  private drawKindMark(
    g: Phaser.GameObjects.Graphics,
    kind: TroopKind,
    x: number,
    y: number,
  ): void {
    const cx = Math.round(x);
    const cy = Math.round(y);
    if (kind === "inf") {
      pixelRect(g, cx - 2, cy - 2, 4, 4, PAPER);
    } else if (kind === "cav") {
      fillPolygon(g, [[cx, cy - 2], [cx + 2, cy], [cx, cy + 2], [cx - 2, cy]], PAPER);
    } else if (kind === "arc") {
      fillPolygon(g, [[cx, cy - 2], [cx + 2, cy + 2], [cx - 2, cy + 2]], PAPER);
    } else {
      pixelEllipse(g, cx, cy, 2, 2, PAPER);
    }
  }

  private drawMapMarks(g: Phaser.GameObjects.Graphics): void {
    const selected = this.selectedNodeId ? nodeById(this.state, this.selectedNodeId) : null;
    if (selected) {
      pixelEllipseOutline(
        g,
        this.px(selected.col),
        this.py(selected.row),
        Math.round(this.cell * 0.55),
        Math.round(this.cell * 0.55),
        ACCENT,
        2,
      );
    }
    // Cursor: stepped ring plus corner ticks.
    const cx = this.px(this.cursor.col);
    const cy = this.py(this.cursor.row);
    const cr = Math.round(this.cell * 0.5);
    pixelEllipseOutline(g, cx, cy, cr, cr, PAPER, 2);
    for (const [tx, ty] of [
      [cx - cr, cy - cr],
      [cx + cr - 3, cy - cr],
      [cx - cr, cy + cr - 3],
      [cx + cr - 3, cy + cr - 3],
    ] as const) {
      pixelRect(g, tx, ty, 4, 1, INK);
      pixelRect(g, tx, ty, 1, 4, INK);
    }

    for (const node of this.state.map.nodes) {
      if (node.type !== "city") continue;
      const owner = this.state.players[node.owner];
      const x = this.px(node.col);
      const y = this.py(node.row);
      const barW = Math.max(20, Math.round(this.cell * 0.9));
      this.drawHpBar(g, x, y - Math.round(this.cell * 0.5) - 8, barW, owner?.hp ?? 0);
      if (this.cell >= 16) {
        const text = node.owner === 0 ? "Kotamu" : (owner?.name ?? "Kota");
        this.plateLabel(g, x, y + Math.round(this.cell * 0.42) + 8, text);
      }
    }
  }

  /** Segmented HP track in a sunken ink well. */
  private drawHpBar(
    g: Phaser.GameObjects.Graphics,
    x: number,
    y: number,
    width: number,
    hp: number,
  ): void {
    const height = 5;
    const left = Math.round(x - width / 2);
    const top = Math.round(y);
    pixelRect(g, left - 1, top - 1, width + 2, height + 2, INK);
    pixelRect(g, left, top, width, height, MIX.deepGray);
    const filled = Math.round((width * Math.max(0, Math.min(CITY_HP, hp))) / CITY_HP);
    const color = hp > 40 ? OK : BAD;
    for (let i = 0; i + 3 <= filled; i += 4) pixelRect(g, left + i, top, 3, height, color);
  }

  /** Small paper plate so map labels stay readable on the olive table. */
  private plateLabel(g: Phaser.GameObjects.Graphics, x: number, y: number, text: string): void {
    const w = text.length * 7 + 6;
    const height = 14;
    const left = Math.round(x - w / 2);
    const top = Math.round(y - height / 2);
    wellRect(g, left, top, w, height, PAPER, { thickness: 1 });
    this.label(x, y, text, INK_TEXT, 12);
  }

  /* --------------------------------- city ---------------------------------- */

  private renderCity(): void {
    this.mapLayer.clear();
    this.nodeLayer.clear();
    this.marchLayer.clear();
    this.uiLayer.clear();
    const g = this.cityLayer;
    g.clear();
    const me = this.state.players[0];
    this.drawCityHeader(g, me);
    for (let i = 0; i < 9; i += 1) this.drawSlot(g, me, i);
    this.drawTrainRow(g, me);
  }

  private drawCityHeader(g: Phaser.GameObjects.Graphics, me: PlayerState): void {
    const width = this.scale.width;
    pixelRect(g, 8, TOP_BAR + 2, width - 16, 16, TITLE);
    pixelRect(g, 11, TOP_BAR + 4, 12, 12, ACCENT);
    pixelRect(g, 14, TOP_BAR + 7, 6, 6, TITLE);
    const line =
      `KOTA ${me.name} - HP ${me.hp} - PASUKAN ${tot(me.army)} - LUKA ${woundedTotal(me)}/${hospCap(me)} - ` +
      `BARRACKS Lv ${bLv(me, "barracks")}`;
    this.label(width / 2 + 8, TOP_BAR + 10, this.fit(line, width - 52), TEXT, 12);
  }

  private drawSlot(g: Phaser.GameObjects.Graphics, me: PlayerState, index: number): void {
    const rect = this.slotRects[index];
    if (!rect) return;
    const x = Math.round(rect.x);
    const y = Math.round(rect.y);
    const w = Math.round(rect.w);
    const height = Math.round(rect.h);
    if (w <= 10 || height <= 10) return;
    const slot = me.slots[index];
    const selected = this.cityCursor === index;
    // Raised plate holding a sunken plot.
    bevelRect(g, x, y, w, height, { fill: CHROME, light: CHROME_LIGHT, dark: CHROME_DARK, thickness: 2 });
    wellRect(g, x + 4, y + 4, w - 8, height - 8, TABLE_DEEP, {
      light: TABLE,
      dark: MIX.deepOlive,
      thickness: 1,
    });
    if (selected) this.frame(g, x - 1, y - 1, w + 2, height + 2, ACCENT, 2);
    const cx = x + w / 2;
    const cy = y + height / 2;
    if (slot) {
      pixelRect(g, x + 5, y + 5, w - 10, 2, slot.type === "tc" ? ACCENT : TABLE);
      if (slot.type === "tc") {
        const scale = Math.max(1, Math.min(4, Math.floor((Math.min(w, height) * 0.5) / artWidth(KEEP_ART))));
        this.stampWithShadow(g, KEEP_ART, KEEP_PLAYER, cx, cy - height * 0.12, scale);
      } else {
        this.drawIcon(g, slot.type, cx, cy - height * 0.12, Math.min(w, height) * 0.42);
      }
      if (height >= 46) this.label(cx, cy + height * 0.16, BUILD[slot.type].label, TEXT, 12);
      this.steppedNodes(g, cx, Math.round(y + height - 12), MAX_LV, slot.level, ACCENT);
    } else {
      ditherFill(g, x + 5, y + 5, w - 10, height - 10, TABLE_DEEP, MIX.deepOlive, DITHER.check25, 4);
      this.label(cx, cy - 2, "+", TEXT, 24);
      if (height >= 46) this.label(cx, cy + height * 0.24, "slot kosong", TEXT, 12);
    }
  }

  /** Stepped level nodes: filled pips for earned levels, wells for the rest. */
  private steppedNodes(
    g: Phaser.GameObjects.Graphics,
    cx: number,
    y: number,
    count: number,
    filled: number,
    color: number,
  ): void {
    const node = 4;
    const gap = 2;
    const total = count * node + (count - 1) * gap;
    const start = Math.round(cx - total / 2);
    for (let i = 0; i < count; i += 1) {
      const x = start + i * (node + gap);
      if (i < filled) {
        pixelRect(g, x, y, node, node, color);
        pixelRect(g, x, y, node, 1, CHROME_LIGHT);
      } else {
        wellRect(g, x, y, node, node, TABLE_DEEP, { light: TABLE, dark: MIX.deepOlive, thickness: 1 });
      }
    }
  }

  private drawTrainRow(g: Phaser.GameObjects.Graphics, me: PlayerState): void {
    const myTurn = this.state.current === 0 && this.state.winner === null;
    const barracks = bLv(me, "barracks");
    for (const entry of this.trainRects) {
      const { rect, kind } = entry;
      const x = Math.round(rect.x);
      const y = Math.round(rect.y);
      const w = Math.round(rect.w);
      const height = Math.round(rect.h);
      if (w <= 8 || height <= 8) continue;
      const cost = barracks ? trainCostFor(barracks, kind, 1) : { food: 0, wood: 0, stone: 0 };
      const locked = kind === "sie" && barracks < 2;
      const enabled = myTurn && barracks > 0 && !locked && canPay(me, cost);
      bevelRect(g, x, y, w, height, {
        fill: enabled ? PAPER : CHROME,
        light: CHROME_LIGHT,
        dark: CHROME_DARK,
        thickness: 2,
      });
      if (!enabled) ditherFill(g, x + 2, y + 2, w - 4, height - 4, CHROME, VGA.gray, DITHER.check25, 2);
      const short = kind === "inf" ? "Inf" : kind === "cav" ? "Cav" : kind === "arc" ? "Arc" : "Sie";
      this.label(x + w / 2, y + height / 2, `${short} +5`, enabled ? INK_TEXT : MUTED_TEXT, 12);
    }
  }

  /* --------------------------------- hint ---------------------------------- */

  private renderHint(): void {
    const g = this.barLayer;
    const width = this.scale.width;
    const y = this.scale.height - PAD_RESERVE - HINT_BAR - 4;
    wellRect(g, 8, y, width - 16, HINT_BAR, PAPER, {
      light: CHROME_LIGHT,
      dark: CHROME_DARK,
      thickness: 2,
    });
    pixelRect(g, 13, y + HINT_BAR / 2 - 3, 6, 6, ACCENT);
    this.hintLabel.setText(hintText(this.state, 0));
  }

  /* -------------------------------- shared --------------------------------- */

  private label(
    x: number,
    y: number,
    value: string,
    color: string = INK_TEXT,
    size = 12,
  ): void {
    let text = this.pool[this.poolIndex];
    if (!text) {
      text = this.add.text(0, 0, "", pixelTextStyle(12, INK_TEXT)).setOrigin(0.5);
      this.pool.push(text);
    }
    text
      .setPosition(x, y)
      .setOrigin(0.5)
      .setVisible(true)
      .setText(value)
      .setColor(color)
      .setFontSize(size);
    this.poolIndex += 1;
  }

  private endPool(): void {
    for (let i = this.poolIndex; i < this.pool.length; i += 1) this.pool[i]?.setVisible(false);
    this.poolIndex = 0;
  }

  private frame(
    g: Phaser.GameObjects.Graphics,
    x: number,
    y: number,
    width: number,
    height: number,
    color: number,
    thickness = 2,
  ): void {
    const px = Math.round(x);
    const py = Math.round(y);
    const w = Math.round(width);
    const ht = Math.round(height);
    pixelRect(g, px, py, w, thickness, color);
    pixelRect(g, px, py + ht - thickness, w, thickness, color);
    pixelRect(g, px, py, thickness, ht, color);
    pixelRect(g, px + w - thickness, py, thickness, ht, color);
  }

  /** Truncate to what fits a single line of pixel text. */
  private fit(text: string, maxWidth: number, size = 12): string {
    const max = Math.max(4, Math.floor(maxWidth / (size * 0.62)));
    return text.length > max ? `${text.slice(0, max - 1)}...` : text;
  }

  /* ------------------------------------------------------------------ */
  /* Input                                                               */
  /* ------------------------------------------------------------------ */

  private readonly handlePointer = (pointer: Phaser.Input.Pointer): void => {
    const right = (pointer as { rightButtonDown?: () => boolean }).rightButtonDown?.() ?? false;
    if (right) {
      this.closeTopDialog();
      return;
    }
    if (this.frozen()) return;
    const x = pointer.x;
    const y = pointer.y;
    for (const button of this.buttons) {
      if (!contains(button.rect, x, y)) continue;
      this.pressButton(button.id);
      return;
    }
    if (this.tab === "map") {
      const node = this.nodeAt(x, y);
      if (node) this.clickNode(node);
      return;
    }
    for (let i = 0; i < this.slotRects.length; i += 1) {
      const rect = this.slotRects[i];
      if (rect && contains(rect, x, y)) {
        this.openCityDialog(i);
        return;
      }
    }
    for (const entry of this.trainRects) {
      if (contains(entry.rect, x, y)) {
        this.train(entry.kind, 1);
        return;
      }
    }
  };

  private pressButton(id: ButtonId): void {
    if (id === "map") {
      this.tab = "map";
      this.renderFrame();
    } else if (id === "city") {
      this.tab = "city";
      this.renderFrame();
    } else if (id === "troops") {
      this.openTroopsDialog();
    } else {
      this.endTurn();
    }
  }

  private nodeAt(x: number, y: number): MapNode | null {
    let best: MapNode | null = null;
    let bestDist = Infinity;
    for (const node of this.state.map.nodes) {
      const d = Phaser.Math.Distance.Between(x, y, this.px(node.col), this.py(node.row));
      if (d < bestDist) {
        bestDist = d;
        best = node;
      }
    }
    return bestDist <= this.cell * 0.6 ? best : null;
  }

  private clickNode(node: MapNode): void {
    this.cursor = { col: node.col, row: node.row };
    const now = Date.now();
    if (
      this.lastClick &&
      this.lastClick.id === node.id &&
      now - this.lastClick.at < 400 &&
      this.state.current === 0
    ) {
      this.lastClick = null;
      this.marchTo(node.id, 0.5);
      return;
    }
    this.lastClick = { id: node.id, at: now };
    this.openNodeDialog(node.id);
  }

  private moveCursor(dx: number, dy: number): void {
    if (this.tab === "map") {
      this.cursor.col = clamp(this.cursor.col + dx, 0, COLS - 1);
      this.cursor.row = clamp(this.cursor.row + dy, 0, ROWS - 1);
    } else {
      const col = this.cityCursor % 3;
      const row = Math.floor(this.cityCursor / 3);
      this.cityCursor = clamp(row + dy, 0, 2) * 3 + clamp(col + dx, 0, 2);
    }
    this.renderFrame();
  }

  private activateCursor(): void {
    if (this.tab === "map") {
      const node = this.state.map.nodes.find(
        (n) => n.col === this.cursor.col && n.row === this.cursor.row,
      );
      if (node) this.openNodeDialog(node.id);
    } else {
      this.openCityDialog(this.cityCursor);
    }
  }

  private confirmPrimary(): void {
    if (this.shell.isDialogOpen("node") && this.selectedNodeId) {
      this.marchTo(this.selectedNodeId, this.frac);
      return;
    }
    if (this.shell.isDialogOpen("city")) {
      const slot = this.state.players[0].slots[this.cityCursor];
      if (slot) {
        this.shell.hideDialog("city");
        this.doAction({ type: "upgrade", slot: this.cityCursor });
        this.openCityDialog(this.cityCursor);
        return;
      }
    }
    this.activateCursor();
  }

  private handlePad(control: string): void {
    if (control === "back") {
      this.closeTopDialog();
      return;
    }
    if (this.frozen()) return;
    switch (control) {
      case "up":
      case "down":
      case "left":
      case "right":
        this.moveCursor(
          control === "left" ? -1 : control === "right" ? 1 : 0,
          control === "up" ? -1 : control === "down" ? 1 : 0,
        );
        break;
      case "ok":
        this.confirmPrimary();
        break;
      case "end":
        this.endTurn();
        break;
      case "hint":
        this.useHint();
        break;
      case "map":
        this.tab = "map";
        this.renderFrame();
        break;
      case "city":
        this.tab = "city";
        this.renderFrame();
        break;
      default:
        break;
    }
  }

  private bindKeyboard(): void {
    const keyboard = this.input.keyboard;
    if (!keyboard) return;
    const on = (code: string, run: () => void): void => {
      keyboard.on(`keydown-${code}`, (event?: KeyboardEvent) => {
        if (this.typing(event)) return;
        run();
      });
    };
    on("H", () => (this.shell.isDialogOpen("help") ? this.shell.hideDialog("help") : this.openHelp()));
    on("C", () => (this.shell.isDialogOpen("cheats") ? this.shell.hideDialog("cheats") : this.openCheats()));
    on("R", () => {
      if (!this.shell.isDialogOpen() || this.shell.isDialogOpen("result")) this.restartLevel();
    });
    on("E", () => this.endTurn());
    on("I", () => this.useHint());
    on("M", () => {
      this.tab = "map";
      this.renderFrame();
    });
    on("K", () => {
      this.tab = "city";
      this.renderFrame();
    });
    on("ONE", () => {
      this.tab = "map";
      this.renderFrame();
    });
    on("TWO", () => {
      this.tab = "city";
      this.renderFrame();
    });
    on("ENTER", () => this.confirmPrimary());
    on("SPACE", () => this.confirmPrimary());
    const dirs: [string, number, number][] = [
      ["UP", 0, -1],
      ["DOWN", 0, 1],
      ["LEFT", -1, 0],
      ["RIGHT", 1, 0],
      ["W", 0, -1],
      ["S", 0, 1],
      ["A", -1, 0],
      ["D", 1, 0],
    ];
    for (const [code, dx, dy] of dirs) {
      on(code, () => {
        if (!this.frozen()) this.moveCursor(dx, dy);
      });
    }
  }

  private typing(event?: KeyboardEvent): boolean {
    const target = event?.target;
    return (
      target instanceof HTMLInputElement ||
      target instanceof HTMLTextAreaElement ||
      target instanceof HTMLSelectElement
    );
  }

  private frozen(): boolean {
    return this.paused || this.shell.isPaused() || this.shell.isDialogOpen();
  }

  /* ------------------------------------------------------------------ */
  /* Cleanup                                                             */
  /* ------------------------------------------------------------------ */

  private readonly shutdown = (): void => {
    this.padUnsubscribe?.();
    this.padUnsubscribe = null;
    this.input.keyboard?.removeAllListeners();
    this.scale.off("resize", this.handleResize);
    this.input.off("pointerdown", this.handlePointer);
    this.pool = [];
    this.tabLabels = [];
  };
}
