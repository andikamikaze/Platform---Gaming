/**
 * Rise of Empires - Phaser map/city view and input. All rules live in
 * `logic.ts`, campaign data in `levels.ts` and progress in `session.ts`. The
 * shared GameShell owns the HUD chips, the touch pad and the help/cheats/
 * result dialogs, so this file only draws the board and translates input into
 * actions.
 */
import Phaser from "phaser";
import { h } from "../../app/dom";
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
  RoeAction,
  RoeState,
  Seat,
  TroopKind,
  Units,
} from "./logic";
import { LEGACY_LEVEL_COUNT, levelFor } from "./levels";
import { bestFor, loadProgress, recordLoss, recordWin, rememberLevel } from "./session";
import type { CampaignProgress } from "./session";

const PAD_RESERVE = 96;
const TOP_BAR = 38;
const HINT_BAR = 26;
const BOT_DELAY = 0.7;
const BACKGROUND = 0x0b1020;
const TEXT_COLOR = "#e5e7eb";
const MUTED_COLOR = "#94a3b8";

const PANEL = 0x111a30;
const LINE = 0x334155;
const GOLD = 0xfbbf24;
const OK = 0x34d399;
const BAD = 0xf87171;
const PLAYER_COLORS = [0x8b5cf6, 0xfb7185];
const TIER_COLORS: Record<number, number> = { 1: 0x4ade80, 2: 0xfbbf24, 3: 0xf87171 };
const FONT = "ui-monospace, SFMono-Regular, Menlo, monospace";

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
    this.cameras.main.setBackgroundColor(BACKGROUND);
    this.barLayer = this.add.graphics();
    this.mapLayer = this.add.graphics();
    this.nodeLayer = this.add.graphics();
    this.marchLayer = this.add.graphics();
    this.cityLayer = this.add.graphics();
    this.uiLayer = this.add.graphics();

    this.hintLabel = this.add
      .text(0, 0, "", { fontFamily: FONT, fontSize: "11px", color: MUTED_COLOR, align: "center" })
      .setOrigin(0.5, 1);
    this.tabLabels = [0, 1, 2].map(() =>
      this.add.text(0, 0, "", { fontFamily: FONT, fontSize: "12px", color: TEXT_COLOR }).setOrigin(0.5),
    );
    this.endLabel = this.add
      .text(0, 0, "Akhiri", { fontFamily: FONT, fontSize: "12px", color: TEXT_COLOR })
      .setOrigin(0.5);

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
        "Mouse: klik node/slot, klik ganda node = kirim 50% pasukan otomatis, klik kanan = tutup panel.",
        "Keyboard: panah/WASD pilih - Enter/Spasi konfirmasi - E giliran - 1/2 Peta/Kota - H bantuan - C cheat - P jeda - R ulang - I hint.",
        "Mobile: tombol virtual D-pad + A/B di bawah peta (atau tombol Pad), semua aksi bisa disentuh.",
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
    const me = this.state.players[0];
    const passive = this.state.cheats.botPassive;
    const cheatButton = (label: string, kind: "res" | "troops" | "heal" | "build" | "weaken" | "win" | "passive"): HTMLElement =>
      h(
        "button",
        {
          class: "shell-button",
          type: "button",
          onclick: () => {
            this.cheat(kind);
            this.openCheats();
          },
        },
        label,
      );
    const body = h(
      "div",
      {},
      h("p", {
        class: "shell-cheat-note",
        text: "Cheat hanya untuk mode AI. Kemenangan cheat tetap dihitung seperti di game lama.",
      }),
      h(
        "div",
        { class: "shell-cheats" },
        cheatButton("+1000 semua sumber daya", "res"),
        cheatButton("+20 setiap pasukan", "troops"),
        cheatButton("Pulihkan kota & luka", "heal"),
        cheatButton("Bangunan level max", "build"),
        cheatButton("Lemahkan lawan", "weaken"),
        cheatButton("Menang instan", "win"),
        cheatButton(`Bot pasif: ${passive ? "ON" : "OFF"}`, "passive"),
      ),
      h("h3", { text: "Hint" }),
      h("p", { text: hintText(this.state, 0) }),
      h("h3", { text: "Level" }),
      h(
        "div",
        { class: "shell-cheats" },
        h(
          "button",
          {
            class: "shell-button",
            type: "button",
            disabled: this.levelIndex <= 1,
            onclick: () => this.previousLevel(),
          },
          "Level sebelumnya",
        ),
        h(
          "button",
          {
            class: "shell-button",
            type: "button",
            disabled: this.levelIndex >= this.progress.unlocked,
            onclick: () => this.nextLevel(),
          },
          "Level berikutnya",
        ),
        h(
          "button",
          { class: "shell-button", type: "button", onclick: () => this.openCampaignDialog() },
          "Pilih level...",
        ),
      ),
      h("h3", { text: "Kota" }),
      h("p", {
        text: `HP ${me.hp} - pasukan ${tot(me.army)} - luka ${woundedTotal(me)} - kapasitas ${capOf(me)}`,
      }),
      h(
        "div",
        { class: "shell-cheats" },
        this.button("Menyerah...", () => this.confirmSurrender()),
      ),
    );
    this.shell.hideDialog("help");
    this.shell.showDialog("cheats", {
      title: `Cheats - Level ${this.levelIndex}`,
      wide: true,
      body,
      actions: [{ label: "Tutup" }],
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
    const cellH = Math.max(48, (gridH - 16) / 3);
    const startX = (width - (cellW * 3 + 16)) / 2;
    const startY = areaTop + 28;
    this.slotRects = Array.from({ length: 9 }, (_, i) => ({
      x: startX + (i % 3) * (cellW + 8),
      y: startY + Math.floor(i / 3) * (cellH + 8),
      w: cellW,
      h: cellH,
    }));
    const trainY = areaTop + 28 + cellH * 3 + 24;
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

  private renderTopBar(): void {
    const g = this.barLayer;
    g.clear();
    const myTurn = this.state.current === 0 && this.state.winner === null;
    for (const button of this.buttons) {
      const active =
        (button.id === "map" && this.tab === "map") ||
        (button.id === "city" && this.tab === "city") ||
        (button.id === "end" && myTurn);
      const fill = button.id === "end" && myTurn ? OK : active ? 0x2a2f52 : PANEL;
      g.fillStyle(fill, 1);
      g.fillRoundedRect(button.rect.x, button.rect.y, button.rect.w, button.rect.h, 8);
      g.lineStyle(1, button.id === "end" && myTurn ? OK : active ? GOLD : LINE, 1);
      this.strokeRect(g, button.rect);
    }
    const labels = ["Peta", "Kota", "Pasukan", "Akhiri"];
    this.tabLabels.forEach((label, index) => {
      label.setText(labels[index] ?? "");
      label.setColor(index === 3 && !myTurn ? "#64748b" : TEXT_COLOR);
    });
    this.endLabel.setText("Akhiri");
    this.endLabel.setColor(myTurn ? "#052e22" : "#64748b");
  }

  private strokeRect(g: Phaser.GameObjects.Graphics, rect: Rect): void {
    g.beginPath();
    g.moveTo(rect.x, rect.y);
    g.lineTo(rect.x + rect.w, rect.y);
    g.lineTo(rect.x + rect.w, rect.y + rect.h);
    g.lineTo(rect.x, rect.y + rect.h);
    g.closePath();
    g.strokePath();
  }

  private renderMap(): void {
    const g = this.mapLayer;
    g.clear();
    g.fillStyle(0xffffff, 0.035);
    for (let col = 0; col < COLS; col += 1) {
      for (let row = 0; row < ROWS; row += 1) g.fillCircle(this.px(col), this.py(row), 1.1);
    }

    const nodes = this.nodeLayer;
    nodes.clear();
    for (const node of this.state.map.nodes) this.drawNode(nodes, node);

    const marches = this.marchLayer;
    marches.clear();
    for (const seat of [0, 1] as Seat[]) {
      const player = this.state.players[seat];
      for (const march of player.marches) {
        const dest =
          march.phase === "back" ? cityNode(this.state, seat) : nodeById(this.state, march.target);
        if (!dest) continue;
        marches.lineStyle(1.5, PLAYER_COLORS[seat] ?? 0xffffff, 0.45);
        marches.lineBetween(
          this.px(march.pos.x),
          this.py(march.pos.y),
          this.px(dest.col),
          this.py(dest.row),
        );
      }
    }
    for (const seat of [0, 1] as Seat[]) {
      const player = this.state.players[seat];
      for (const march of player.marches) {
        const x = this.px(march.pos.x);
        const y = this.py(march.pos.y);
        marches.fillStyle(PLAYER_COLORS[seat] ?? 0xffffff, 1);
        marches.fillCircle(x, y, Math.max(7, this.cell * 0.28));
        marches.lineStyle(1.5, 0xffffff, 0.9);
        marches.strokeCircle(x, y, Math.max(7, this.cell * 0.28));
        this.label(x, y, String(tot(march.units)), "#ffffff", 9);
        if (march.carry) {
          marches.fillStyle(GOLD, 1);
          marches.fillCircle(x + 9, y - 9, 3.5);
        }
      }
    }

    const ui = this.uiLayer;
    ui.clear();
    const selected = this.selectedNodeId ? nodeById(this.state, this.selectedNodeId) : null;
    if (selected) this.dashedCircle(ui, this.px(selected.col), this.py(selected.row), this.cell * 0.55, GOLD);
    this.dashedCircle(ui, this.px(this.cursor.col), this.py(this.cursor.row), this.cell * 0.5, 0xf8fafc);

    for (const node of this.state.map.nodes) {
      if (node.type === "city") {
        const owner = this.state.players[node.owner];
        this.label(
          this.px(node.col),
          this.py(node.row) + this.cell * 0.62,
          node.owner === 0 ? "Kotamu" : (owner?.name ?? "Kota"),
          node.owner === 0 ? "#c4b5fd" : "#fda4af",
          9,
        );
        const hp = owner?.hp ?? 0;
        const barW = this.cell * 0.9;
        const barY = this.py(node.row) + this.cell * 0.4;
        ui.fillStyle(0x0b1020, 1);
        ui.fillRect(this.px(node.col) - barW / 2, barY, barW, 4);
        ui.fillStyle(hp > 40 ? OK : BAD, 1);
        ui.fillRect(this.px(node.col) - barW / 2, barY, (barW * Math.max(0, Math.min(CITY_HP, hp))) / CITY_HP, 4);
      } else {
        if (node.type === "camp" && !campAlive(this.state, node)) continue;
        const color = TIER_COLORS[node.tier] ?? 0x94a3b8;
        nodes.fillStyle(0x0b1020, 1);
        nodes.fillCircle(this.px(node.col) + this.cell * 0.28, this.py(node.row) - this.cell * 0.28, this.cell * 0.16);
        nodes.lineStyle(1.5, color, 1);
        nodes.strokeCircle(this.px(node.col) + this.cell * 0.28, this.py(node.row) - this.cell * 0.28, this.cell * 0.16);
        this.label(
          this.px(node.col) + this.cell * 0.28,
          this.py(node.row) - this.cell * 0.28,
          String(node.tier),
          `#${color.toString(16).padStart(6, "0")}`,
          8,
        );
      }
    }
  }

  private drawNode(g: Phaser.GameObjects.Graphics, node: MapNode): void {
    const x = this.px(node.col);
    const y = this.py(node.row);
    const s = this.cell;
    if (node.type === "city") {
      const color = PLAYER_COLORS[node.owner] ?? 0x94a3b8;
      g.fillStyle(color, 0.14);
      g.fillCircle(x, y, s * 0.46);
      g.lineStyle(2, color, 1);
      g.strokeCircle(x, y, s * 0.46);
      this.drawIcon(g, "city", x, y, s * 0.62, color);
      return;
    }
    const dead = node.type === "camp" && !campAlive(this.state, node);
    const alpha = dead ? 0.3 : 1;
    g.fillStyle(0x0d1530, 1);
    g.fillCircle(x, y, s * 0.36);
    g.lineStyle(1, LINE, alpha);
    g.strokeCircle(x, y, s * 0.36);
    this.drawIcon(g, node.type, x, y, s * 0.55, 0xffffff, alpha);
  }

  private drawIcon(
    g: Phaser.GameObjects.Graphics,
    type: NodeType | BuildingType,
    x: number,
    y: number,
    size: number,
    _tint: number,
    alpha = 1,
  ): void {
    const s = size;
    switch (type) {
      case "farm":
        g.lineStyle(2, 0xa16207, alpha);
        g.lineBetween(x - s * 0.4, y - s * 0.1, x + s * 0.4, y - s * 0.1);
        g.lineBetween(x - s * 0.4, y + s * 0.1, x + s * 0.4, y + s * 0.1);
        g.lineBetween(x - s * 0.4, y + s * 0.3, x + s * 0.4, y + s * 0.3);
        g.fillStyle(0xfde047, alpha);
        for (const dx of [-0.3, -0.1, 0.1, 0.3]) g.fillCircle(x + s * dx, y - s * 0.32, Math.max(1.5, s * 0.07));
        break;
      case "forest":
      case "lumber":
        g.fillStyle(0x16a34a, alpha);
        g.fillTriangle(x - s * 0.4, y + s * 0.35, x - s * 0.1, y - s * 0.4, x + s * 0.2, y + s * 0.35);
        g.fillStyle(0x15803d, alpha);
        g.fillTriangle(x - s * 0.05, y + s * 0.4, x + s * 0.25, y - s * 0.3, x + s * 0.45, y + s * 0.4);
        break;
      case "quarry":
        g.fillStyle(0x6b7280, alpha);
        g.fillTriangle(x - s * 0.45, y + s * 0.35, x - s * 0.15, y - s * 0.3, x + s * 0.15, y + s * 0.35);
        g.fillStyle(0x9ca3af, alpha);
        g.fillTriangle(x - s * 0.05, y + s * 0.4, x + s * 0.25, y - s * 0.15, x + s * 0.5, y + s * 0.4);
        break;
      case "gold":
      case "goldmine":
        g.fillStyle(0xb45309, alpha);
        g.fillCircle(x, y, s * 0.34);
        g.fillStyle(0xfbbf24, alpha);
        g.fillCircle(x, y, s * 0.2);
        break;
      case "camp":
        g.fillStyle(0x7f1d1d, alpha);
        g.fillTriangle(x - s * 0.4, y + s * 0.35, x, y - s * 0.4, x + s * 0.4, y + s * 0.35);
        g.lineStyle(1.5, 0xfecaca, alpha);
        g.lineBetween(x, y - s * 0.4, x, y + s * 0.35);
        g.fillStyle(0xef4444, alpha);
        g.fillTriangle(x + s * 0.2, y - s * 0.55, x + s * 0.5, y - s * 0.45, x + s * 0.2, y - s * 0.35);
        break;
      case "city":
      case "tc":
        g.fillStyle(0x4c1d95, alpha);
        g.fillRoundedRect(x - s * 0.35, y - s * 0.05, s * 0.7, s * 0.4, 2);
        g.fillStyle(0x5b21b6, alpha);
        g.fillRect(x - s * 0.48, y - s * 0.2, s * 0.16, s * 0.55);
        g.fillRect(x + s * 0.32, y - s * 0.2, s * 0.16, s * 0.55);
        g.fillStyle(0xfbbf24, alpha);
        g.fillTriangle(x, y - s * 0.5, x + s * 0.25, y - s * 0.4, x, y - s * 0.3);
        break;
      case "barracks":
        g.lineStyle(Math.max(1.5, s * 0.09), 0xe5e7eb, alpha);
        g.lineBetween(x - s * 0.3, y + s * 0.3, x + s * 0.25, y - s * 0.3);
        g.lineBetween(x + s * 0.3, y + s * 0.3, x - s * 0.25, y - s * 0.3);
        g.lineStyle(Math.max(1.5, s * 0.09), GOLD, alpha);
        g.lineBetween(x - s * 0.4, y + s * 0.38, x - s * 0.15, y + s * 0.38);
        g.lineBetween(x + s * 0.15, y + s * 0.38, x + s * 0.4, y + s * 0.38);
        break;
      case "hospital":
        g.fillStyle(0x0f2b26, alpha);
        g.fillRoundedRect(x - s * 0.35, y - s * 0.3, s * 0.7, s * 0.65, 3);
        g.fillStyle(0x34d399, alpha);
        g.fillRect(x - s * 0.06, y - s * 0.18, s * 0.12, s * 0.4);
        g.fillRect(x - s * 0.2, y - s * 0.04, s * 0.4, s * 0.12);
        break;
      case "warehouse":
        g.fillStyle(0x3f2d12, alpha);
        g.fillRoundedRect(x - s * 0.38, y - s * 0.1, s * 0.76, s * 0.5, 2);
        g.fillStyle(0xfcd34d, alpha);
        g.fillTriangle(x - s * 0.4, y - s * 0.1, x, y - s * 0.42, x + s * 0.4, y - s * 0.1);
        break;
      case "wall":
        g.fillStyle(0x334155, alpha);
        g.fillRect(x - s * 0.42, y - s * 0.15, s * 0.84, s * 0.5);
        g.lineStyle(1, 0xcbd5e1, alpha);
        g.lineBetween(x - s * 0.42, y + s * 0.02, x + s * 0.42, y + s * 0.02);
        g.lineBetween(x - s * 0.42, y + s * 0.2, x + s * 0.42, y + s * 0.2);
        for (const dx of [-0.28, 0, 0.28]) {
          g.lineBetween(x + s * dx, y - s * 0.15, x + s * dx, y + s * 0.35);
        }
        break;
      default:
        break;
    }
  }

  private dashedCircle(
    g: Phaser.GameObjects.Graphics,
    x: number,
    y: number,
    radius: number,
    color: number,
  ): void {
    g.lineStyle(1.5, color, 0.8);
    for (let i = 0; i < 12; i += 1) {
      const start = (i / 12) * Math.PI * 2;
      g.beginPath();
      g.arc(x, y, radius, start, start + Math.PI / 18, false);
      g.strokePath();
    }
  }

  private renderCity(): void {
    this.mapLayer.clear();
    this.nodeLayer.clear();
    this.marchLayer.clear();
    this.uiLayer.clear();
    const g = this.cityLayer;
    g.clear();
    const me = this.state.players[0];
    this.label(
      this.scale.width / 2,
      TOP_BAR + 14,
      `Kota ${me.name} - HP ${me.hp} - pasukan ${tot(me.army)} - luka ${woundedTotal(me)}/${hospCap(me)} - barracks Lv ${bLv(me, "barracks")}`,
      TEXT_COLOR,
      11,
    );
    for (let i = 0; i < 9; i += 1) {
      const rect = this.slotRects[i];
      if (!rect) continue;
      const slot = me.slots[i];
      const selected = this.cityCursor === i;
      g.fillStyle(0x101a36, 1);
      g.fillRoundedRect(rect.x, rect.y, rect.w, rect.h, 10);
      g.lineStyle(selected ? 2 : 1.2, selected ? GOLD : slot?.type === "tc" ? PLAYER_COLORS[0] ?? LINE : LINE, selected ? 1 : 0.9);
      this.strokeRect(g, rect);
      const cx = rect.x + rect.w / 2;
      const cy = rect.y + rect.h / 2;
      if (slot) {
        this.drawIcon(g, slot.type, cx, cy - rect.h * 0.12, Math.min(rect.w, rect.h) * 0.4, 0xffffff);
        this.label(cx, cy + rect.h * 0.18, BUILD[slot.type].label, TEXT_COLOR, 10);
        for (let level = 0; level < MAX_LV; level += 1) {
          g.fillStyle(level < slot.level ? GOLD : 0xffffff, level < slot.level ? 1 : 0.12);
          g.fillCircle(cx - 18 + level * 9, cy + rect.h * 0.32, 3);
        }
      } else {
        this.label(cx, cy, "+", "#475569", 24);
        this.label(cx, cy + rect.h * 0.22, "slot kosong", "#475569", 9);
      }
    }

    const myTurn = this.state.current === 0 && this.state.winner === null;
    const barracks = bLv(me, "barracks");
    for (const entry of this.trainRects) {
      const { rect, kind } = entry;
      const cost = barracks ? trainCostFor(barracks, kind, 1) : { food: 0, wood: 0, stone: 0 };
      const locked = kind === "sie" && barracks < 2;
      const enabled = myTurn && barracks > 0 && !locked && canPay(me, cost);
      g.fillStyle(enabled ? 0x182148 : 0x0f1730, 1);
      g.fillRoundedRect(rect.x, rect.y, rect.w, rect.h, 8);
      g.lineStyle(1, enabled ? 0x475569 : 0x1e293b, 1);
      this.strokeRect(g, rect);
      this.label(
        rect.x + rect.w / 2,
        rect.y + rect.h / 2,
        `${kind === "inf" ? "Inf" : kind === "cav" ? "Cav" : kind === "arc" ? "Arc" : "Sie"} +5`,
        enabled ? TEXT_COLOR : "#475569",
        10,
      );
    }
  }

  private renderHint(): void {
    this.hintLabel.setText(hintText(this.state, 0));
  }

  private label(
    x: number,
    y: number,
    value: string,
    color: string = TEXT_COLOR,
    size = 11,
  ): void {
    let text = this.pool[this.poolIndex];
    if (!text) {
      text = this.add.text(0, 0, "", { fontFamily: FONT, fontSize: "11px", color: TEXT_COLOR }).setOrigin(0.5);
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
