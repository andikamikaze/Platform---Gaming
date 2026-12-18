/*
 * Phaser view for Livestock Empire. All rules live in logic.ts/session.ts;
 * this file draws the ranch ledger, the three livestock pens and the
 * management panel, and turns pointer, keyboard and touch-pad input into
 * barn actions.
 *
 * Visuals come from the shared pixel kit: an OS 9x ranch office on a dithered
 * pasture desktop. Ledger panels are raised silver, money/feed/stock numbers
 * sit in sunken wells, each pen is a sunken pasture plot with stamped pixel
 * livestock, and the management panel is a raised grid of beveled buttons.
 * Behaviour, HUD cadence and the result flow are unchanged.
 */
import Phaser from "phaser";
import {
  DITHER,
  MIX,
  VGA,
  bevelRect,
  cartridge,
  ditherFill,
  ditherPolygon,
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
  type PixelTextSize,
} from "../../engine/pixel";
import type { CheatLevelNav } from "../../shell/CheatMenu";
import type { GameShell } from "../../shell/GameShell";
import {
  CAMPAIGN_MAX,
  FEED_BATCH,
  LIVESTOCK_IDS,
  SPECIES,
  buyCost,
  clamp,
  feedUnitCost,
  formatMoney,
  herdSize,
  sellPrice,
  type LivestockAction,
  type LivestockId,
} from "./logic";
import { LivestockSession, type LivestockCheatId, type LivestockResultInfo } from "./session";

/* Cartridge roles: brown ranch field, green pasture surface, yellow accent. */
const C = cartridge("livestock-empire");
const FIELD = C.field;
const FIELD_DEEP = C.fieldDeep;
const SURFACE = C.surface;
const SURFACE_DEEP = C.surfaceDeep;
const ACCENT = C.accent;
const DANGER = C.danger;
const REWARD = C.reward;
const TEXT = C.text;

/* OS 9x chrome. Status colour is carried by filled marks, never tinted text. */
const INK = VGA.black;
const PAPER = VGA.white;
const CHROME = VGA.silver;
const CHROME_LIGHT = VGA.white;
const CHROME_DARK = MIX.inkMuted;
const MUTED = MIX.inkMuted;
const TITLE = VGA.navy;
const TITLE_DEEP = MIX.deepNavy;
const PASTURE = SURFACE;
const PASTURE_DEEP = SURFACE_DEEP;
const SOIL = FIELD;
const SOIL_DEEP = FIELD_DEEP;
const HAY = ACCENT;

/* Cached dither tile: the pasture wallpaper is baked once, not per frame. */
const TEX_WALL = "livestock-empire-wall";

type BarnButtonId =
  | "buy-chicken"
  | "buy-cow"
  | "buy-sheep"
  | "buy-feed"
  | "feed"
  | "next-day"
  | "sell-chicken"
  | "sell-cow"
  | "sell-sheep";

interface AnimalTexts {
  label: Phaser.GameObjects.Text;
  count: Phaser.GameObjects.Text;
  pct: Phaser.GameObjects.Text;
  price: Phaser.GameObjects.Text;
  ready: Phaser.GameObjects.Text;
}

interface ButtonNode {
  zone: Phaser.GameObjects.Zone;
  label: Phaser.GameObjects.Text;
  detail: Phaser.GameObjects.Text;
}

interface CardGeom {
  x: number;
  y: number;
  w: number;
  h: number;
  plotX: number;
  plotY: number;
  plotW: number;
  plotH: number;
  scale: number;
  tall: boolean;
}

interface CellGeom {
  x: number;
  y: number;
  w: number;
  h: number;
}

interface WellGeom {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface LivestockSceneHooks {
  onHelp: () => void;
  onCheats: () => void;
}

const BUTTON_ORDER: readonly BarnButtonId[] = [
  "buy-chicken",
  "buy-cow",
  "buy-sheep",
  "buy-feed",
  "feed",
  "next-day",
  "sell-chicken",
  "sell-cow",
  "sell-sheep",
];

const BUTTON_LABELS: Record<BarnButtonId, string> = {
  "buy-chicken": "Buy Chicken Max",
  "buy-cow": "Buy Cow Max",
  "buy-sheep": "Buy Sheep Max",
  "buy-feed": "Buy Feed (10)",
  feed: "Feed (10)",
  "next-day": "Next Day",
  "sell-chicken": "Sell Chicken",
  "sell-cow": "Sell Cow",
  "sell-sheep": "Sell Sheep",
};

/* Stamped pixel livestock: character grids with one palette per species. */
const CHICKEN_ART = [
  "....RR......",
  "...RRRR.....",
  "....WWW.....",
  "...WWWWW....",
  "..WWWWKWW...",
  ".WWWWWWWWW..",
  ".WWWWWWWWWY.",
  ".WWWWWWWWYY.",
  "..WWWWWWW...",
  "...WW.WW....",
  "...K...K....",
] as const;

const COW_ART = [
  "..H........H..",
  "..HH......HH..",
  "...WWWWWWWW...",
  "..WWWWWWWWWW..",
  ".WWKWWWWWWKWW.",
  ".WWKWWWWWWKWW.",
  ".WWWWWWWWWWWW.",
  ".WWWKKWWKKWWW.",
  ".WWWKKWWKKWWW.",
  "..WWWWWWWWWW..",
  "..WW.WWWW.WW..",
  "..K...KK...K..",
] as const;

const SHEEP_ART = [
  "...GG.GG.....",
  "..GGGGGGG....",
  ".GGGGGGGGG...",
  "GGGGGGGGGGG..",
  "GGGGGGGGGGGG.",
  "GGGGGGGGGGGG.",
  "GGGGGGGGGGGG.",
  ".GGGGGGGGGG..",
  "..GGGGGGGG...",
  "...D....D....",
  "...D....D....",
] as const;

const ANIMAL_ART: Record<LivestockId, readonly string[]> = {
  chicken: CHICKEN_ART,
  cow: COW_ART,
  sheep: SHEEP_ART,
};

const ANIMAL_PALETTES: Record<LivestockId, Record<string, number>> = {
  chicken: { R: DANGER, W: PAPER, K: INK, Y: ACCENT },
  cow: { H: MIX.brownLight, W: PAPER, K: INK },
  sheep: { G: PAPER, D: INK },
};

const ANIMAL_MUTED: Record<LivestockId, Record<string, number>> = {
  chicken: { R: MUTED, W: CHROME, K: MUTED, Y: MUTED },
  cow: { H: MUTED, W: CHROME, K: MUTED },
  sheep: { G: CHROME, D: MUTED },
};

export class LivestockScene extends Phaser.Scene {
  private readonly shell: GameShell;
  private readonly hooks: LivestockSceneHooks;
  private readonly session: LivestockSession;

  private wall: Phaser.GameObjects.TileSprite | null = null;
  private bgGfx!: Phaser.GameObjects.Graphics;
  private cardGfx!: Phaser.GameObjects.Graphics;

  private titleText!: Phaser.GameObjects.Text;
  private dayText!: Phaser.GameObjects.Text;
  private moneyText!: Phaser.GameObjects.Text;
  private targetText!: Phaser.GameObjects.Text;
  private feedText!: Phaser.GameObjects.Text;
  private noteText!: Phaser.GameObjects.Text;
  private noticeText!: Phaser.GameObjects.Text;

  private animalTexts!: Record<LivestockId, AnimalTexts>;
  private readonly buttonNodes = new Map<BarnButtonId, ButtonNode>();

  private selected: LivestockId = "chicken";
  private hudSignature = "";

  private pad = 10;
  private headerTop = 10;
  private headerH = 40;
  private titleMaxWidth = 160;
  private headerWells: WellGeom[] = [];
  private noteWell: WellGeom = { x: 0, y: 0, w: 0, h: 0 };
  private noticeWell: WellGeom = { x: 0, y: 0, w: 0, h: 0 };
  private panel: WellGeom = { x: 0, y: 0, w: 0, h: 0 };
  private cards: CardGeom[] = [];
  private cells: CellGeom[] = [];

  constructor(shell: GameShell, hooks: LivestockSceneHooks) {
    super("livestock-empire");
    this.shell = shell;
    this.hooks = hooks;
    this.session = new LivestockSession({
      onHud: () => this.updateHud(),
      onResult: (info) => this.handleResult(info),
    });
  }

  create(): void {
    this.cameras.main.setBackgroundColor(PASTURE_DEEP);
    const wallKey = patternTexture(this, TEX_WALL, PASTURE, PASTURE_DEEP, DITHER.check50, 2);
    this.wall = this.add
      .tileSprite(0, 0, this.scale.width, this.scale.height, wallKey)
      .setOrigin(0, 0)
      .setDepth(-1);
    this.bgGfx = this.add.graphics().setDepth(0);
    this.cardGfx = this.add.graphics().setDepth(1);

    this.titleText = this.makeText(12, TEXT, true);
    this.dayText = this.makeText(12, ACCENT, true).setOrigin(1, 0);
    this.moneyText = this.makeText(12, INK, true).setOrigin(1, 0);
    this.targetText = this.makeText(12, INK, true).setOrigin(1, 0);
    this.feedText = this.makeText(12, INK, true).setOrigin(1, 0);
    this.noteText = this.makeText(12, MUTED);
    this.noticeText = this.makeText(12, MIX.deepMaroon, true);

    const animals = {} as Record<LivestockId, AnimalTexts>;
    for (const id of LIVESTOCK_IDS) {
      animals[id] = {
        label: this.makeText(14, INK, true).setOrigin(0.5, 0),
        count: this.makeText(14, INK, true).setOrigin(0, 0.5),
        pct: this.makeText(12, INK).setOrigin(1, 0.5),
        price: this.makeText(12, MIX.deepOlive, true).setOrigin(0.5, 0),
        ready: this.makeText(12, INK, true).setOrigin(0.5, 0),
      };
    }
    this.animalTexts = animals;

    for (const id of BUTTON_ORDER) {
      const zone = this.add.zone(0, 0, 10, 10);
      zone
        .setInteractive({ useHandCursor: true })
        .on("pointerdown", () => {
          if (this.isButtonEnabled(id)) this.runButton(id);
        });
      this.buttonNodes.set(id, {
        zone,
        label: this.makeText(12, INK, true).setOrigin(0.5),
        detail: this.makeText(12, MUTED, true).setOrigin(0.5),
      });
    }

    this.bindInput();
    this.layout();
    this.refreshLevelView();
    this.scale.on("resize", this.layout, this);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, this.onShutdown, this);
  }

  update(): void {
    if (this.shell.isPaused() || this.shell.isDialogOpen()) return;
    if (this.shell.consumePress(0, "select")) this.cycleSelected(1);
    if (this.shell.consumePress(0, "buy")) this.buyMax(this.selected);
    if (this.shell.consumePress(0, "sell")) this.sell(this.selected);
    if (this.shell.consumePress(0, "feed")) this.feed();
    if (this.shell.consumePress(0, "next")) this.nextDay();
  }

  setPaused(paused: boolean): void {
    if (paused) this.scene.pause();
    else this.scene.resume();
  }

  restartLevel(): void {
    this.shell.hideDialog("result");
    this.session.restart();
    this.refreshLevelView();
  }

  /** Pause menu: wipe progress and start the campaign over at level 1. */
  newGame(): void {
    this.shell.hideDialog("result");
    this.shell.hideDialog("cheats");
    this.shell.hideDialog("help");
    this.session.newGame();
    this.refreshLevelView();
  }

  nextLevel(): void {
    this.shell.hideDialog("result");
    if (this.session.state.phase === "won") this.session.next();
    else this.session.restart();
    this.refreshLevelView();
  }

  changeLevel(direction: number): void {
    this.shell.hideDialog("result");
    if (direction < 0) this.session.prev();
    else this.session.next();
    this.refreshLevelView();
  }

  /** Loads an arbitrary level for practice; progress is never saved. */
  loadLevel(index: number): void {
    this.shell.hideDialog("result");
    this.session.cheatJump(Math.max(1, Math.floor(index)));
    this.refreshLevelView();
  }

  /** Level block for the shared cheat menu. */
  cheatLevels(): CheatLevelNav {
    const session = this.session;
    return {
      level: session.levelIndex,
      hint: "Jumps are practice runs: no best or unlocks are saved.",
      select: (level) => this.loadLevel(level),
      next: () => this.loadLevel(session.levelIndex + 1),
      prev: () => this.loadLevel(session.levelIndex - 1),
    };
  }

  runCheat(id: LivestockCheatId): void {
    this.session.applyCheat(id);
    this.refreshLevelView();
  }

  private makeText(size: PixelTextSize, color: number, bold = false): Phaser.GameObjects.Text {
    return this.add
      .text(0, 0, "", pixelTextStyle(size, hex(color), { bold }))
      .setDepth(2);
  }

  /* -------------------------------- layout -------------------------------- */

  private layout(): void {
    const width = this.scale.width;
    const height = this.scale.height;
    this.wall?.setSize(width, height);

    const pad = Math.round(clamp(width * 0.02, 8, 20));
    this.pad = pad;
    this.headerTop = pad;
    this.headerH = 40;

    const pensTop = this.headerTop + this.headerH + 8;
    const buttonAreaH = Math.round(clamp(height * 0.32, 108, 190));
    const gridTop = height - pad - buttonAreaH;
    const pensBottom = Math.max(pensTop + 76, gridTop - 58);

    /* Header wells: money, target, feed. */
    const innerX = pad + 4;
    const innerW = width - pad * 2 - 8;
    const wellGap = 4;
    const wellW = Math.floor((innerW - wellGap * 2) / 3);
    const wellY = this.headerTop + 20;
    this.headerWells = [0, 1, 2].map((index) => ({
      x: innerX + index * (wellW + wellGap),
      y: wellY,
      w: wellW,
      h: 16,
    }));

    this.noteWell = { x: pad, y: gridTop - 54, w: width - pad * 2, h: 34 };
    this.noticeWell = { x: pad, y: gridTop - 18, w: width - pad * 2, h: 18 };

    this.titleText.setPosition(pad + 6, this.headerTop + 2);
    this.dayText.setPosition(width - pad - 6, this.headerTop + 2);
    const [moneyWell, targetWell, feedWell] = this.headerWells;
    if (moneyWell) this.moneyText.setPosition(moneyWell.x + moneyWell.w - 4, moneyWell.y + 2);
    if (targetWell) this.targetText.setPosition(targetWell.x + targetWell.w - 4, targetWell.y + 2);
    if (feedWell) this.feedText.setPosition(feedWell.x + feedWell.w - 4, feedWell.y + 2);

    this.noteText
      .setPosition(this.noteWell.x + 6, this.noteWell.y + 3)
      .setWordWrapWidth(this.noteWell.w - 12, true);
    this.noticeText
      .setPosition(this.noticeWell.x + 12, this.noticeWell.y + 3)
      .setWordWrapWidth(this.noticeWell.w - 18, true);

    /* Pens. */
    const cardGap = Math.round(clamp(width * 0.008, 6, 10));
    const cardW = Math.floor((width - pad * 2 - cardGap * 2) / 3);
    const cardH = pensBottom - pensTop;
    this.cards = LIVESTOCK_IDS.map((id, index) => {
      const x = pad + index * (cardW + cardGap);
      const y = pensTop;
      const plotX = x + 4;
      const plotY = y + 22;
      const plotW = cardW - 8;
      const tall = cardH >= 150;
      const bottom = tall ? 32 : 18;
      const plotH = Math.max(34, cardH - 22 - bottom - 2);
      const scale = Math.max(
        2,
        Math.min(
          12,
          Math.floor(Math.min((plotW - 24) / 14, (plotH - 40) / 12)),
        ),
      );
      const texts = this.animalTexts[id];
      texts.label.setPosition(x + cardW / 2, y + 2);
      texts.count.setPosition(plotX + 8, plotY + 12);
      texts.pct.setPosition(plotX + plotW - 8, plotY + 12);
      texts.price.setPosition(x + cardW / 2, plotY + plotH + 2);
      texts.ready.setPosition(x + cardW / 2, plotY + plotH + 17).setVisible(tall);
      return { x, y, w: cardW, h: cardH, plotX, plotY, plotW, plotH, scale, tall };
    });

    /* Management panel: 3x3 beveled buttons in BUTTON_ORDER. */
    this.panel = { x: pad, y: gridTop, w: width - pad * 2, h: buttonAreaH };
    const cellGap = 4;
    const cellW = Math.floor((this.panel.w - 12 - cellGap * 2) / 3);
    const cellH = Math.floor((this.panel.h - 12 - cellGap * 2) / 3);
    this.cells = BUTTON_ORDER.map((id, index) => {
      const col = index % 3;
      const row = Math.floor(index / 3);
      const x = this.panel.x + 6 + col * (cellW + cellGap);
      const y = this.panel.y + 6 + row * (cellH + cellGap);
      const node = this.buttonNodes.get(id);
      if (node) {
        node.zone.setPosition(x + cellW / 2, y + cellH / 2).setSize(cellW, cellH);
        // The hit area is captured when input is enabled; rebuild it after a
        // resize so the whole button stays clickable at every size.
        node.zone.removeInteractive();
        node.zone.setInteractive({ useHandCursor: true });
        const showDetail = cellH >= 46;
        node.label
          .setPosition(x + cellW / 2, y + cellH / 2 - (showDetail ? 7 : 0))
          .setWordWrapWidth(Math.max(40, cellW - 8), true);
        node.detail.setPosition(x + cellW / 2, y + cellH / 2 + 8).setVisible(showDetail);
      }
      return { x, y, w: cellW, h: cellH };
    });

    this.drawChrome();
    this.drawCards();
  }

  private drawChrome(): void {
    const g = this.bgGfx;
    g.clear();
    const width = this.scale.width;
    const pad = this.pad;

    /* Header ledger: navy title strip over three sunken value wells. */
    hardShadow(g, pad, this.headerTop, width - pad * 2, this.headerH, 3, INK);
    bevelRect(g, pad, this.headerTop, width - pad * 2, this.headerH, {
      fill: CHROME,
      light: CHROME_LIGHT,
      dark: CHROME_DARK,
      thickness: 2,
    });
    pixelRect(g, pad + 2, this.headerTop + 2, width - pad * 2 - 4, 16, TITLE);
    pixelRect(g, pad + 2, this.headerTop + 18, width - pad * 2 - 4, 1, TITLE_DEEP);
    for (const well of this.headerWells) {
      wellRect(g, well.x, well.y, well.w, well.h, PAPER, {
        light: CHROME_LIGHT,
        dark: CHROME_DARK,
        thickness: 1,
      });
    }
    this.headerWells.forEach((well, index) => this.drawWellIcon(g, well, index));

    /* Level note and barn notice strips. */
    wellRect(g, this.noteWell.x, this.noteWell.y, this.noteWell.w, this.noteWell.h, PAPER, {
      light: CHROME_LIGHT,
      dark: CHROME_DARK,
      thickness: 2,
    });
    wellRect(g, this.noticeWell.x, this.noticeWell.y, this.noticeWell.w, this.noticeWell.h, PAPER, {
      light: CHROME_LIGHT,
      dark: CHROME_DARK,
      thickness: 2,
    });
  }

  /** Small ledger marks at the left edge of the money, target and feed wells. */
  private drawWellIcon(g: Phaser.GameObjects.Graphics, well: WellGeom, index: number): void {
    const cx = well.x + 10;
    const cy = well.y + Math.round(well.h / 2);
    if (index === 0) {
      pixelEllipseOutline(g, cx, cy, 5, 5, MIX.deepOlive, 1);
      pixelRect(g, cx - 1, cy - 3, 2, 7, MIX.deepOlive);
      pixelRect(g, cx - 3, cy - 2, 6, 1, MIX.deepOlive);
      pixelRect(g, cx - 3, cy + 1, 6, 1, MIX.deepOlive);
    } else if (index === 1) {
      pixelEllipseOutline(g, cx, cy, 5, 5, DANGER, 1);
      pixelEllipse(g, cx, cy, 2, 2, DANGER);
    } else {
      pixelRect(g, cx - 5, cy - 4, 10, 8, HAY);
      pixelRect(g, cx - 5, cy - 2, 10, 1, MIX.deepOlive);
      pixelRect(g, cx - 5, cy + 1, 10, 1, MIX.deepOlive);
      pixelRect(g, cx - 1, cy - 4, 1, 8, MIX.deepOlive);
    }
  }

  /* -------------------------------- refresh -------------------------------- */

  private refreshLevelView(): void {
    const state = this.session.state;
    this.titleText.setText(
      `LEVEL ${this.session.levelIndex}${this.session.endless ? "+" : ""} · ${state.levelName}`,
    );
    this.dayText.setText(`Day ${state.day}/${state.dayLimit} · Sales ${state.salesToday}/${state.salesPerDay}`);
    this.moneyText.setText(`Money ${formatMoney(state.money)}`);
    this.targetText.setText(`Target ${formatMoney(state.targetMoney)}`);
    this.feedText.setText(`Feed ${state.feed}`);
    this.noteText.setText(this.wrapNote(state.levelNote));
    this.ellipsize(this.noticeText, state.notice, Math.max(20, this.noticeWell.w - 18));
    this.titleMaxWidth = Math.max(
      60,
      this.scale.width - this.pad * 2 - 12 - Math.ceil(this.dayText.width) - 8,
    );
    this.ellipsize(this.titleText, this.titleText.text, this.titleMaxWidth);

    for (const id of LIVESTOCK_IDS) {
      const texts = this.animalTexts[id];
      const allowed = state.species.includes(id);
      const count = state.livestock[id];
      const maturity = state.maturity[id];
      const selected = this.selected === id;
      texts.label.setText(SPECIES[id].label).setColor(hex(selected ? INK : TEXT));
      if (!allowed) {
        texts.count.setText("Locked");
        texts.pct.setText("");
        texts.price.setText("");
        texts.ready.setText("");
        continue;
      }
      texts.count.setText(`x${count.toLocaleString("en-US")}`);
      texts.pct.setText(`${Math.round(maturity)}%`);
      texts.price.setText(`Sell ${formatMoney(sellPrice(id, state.modifiers))}`);
      texts.ready.setText(maturity >= 100 && count > 0 ? "READY TO SELL" : "");
    }

    for (const id of BUTTON_ORDER) {
      const node = this.buttonNodes.get(id);
      if (!node) continue;
      const enabled = this.isButtonEnabled(id);
      const primary = id === "next-day";
      node.label
        .setText(BUTTON_LABELS[id])
        .setColor(hex(!enabled ? (primary ? CHROME : MUTED) : primary ? ACCENT : INK));
      node.detail
        .setText(this.buttonDetail(id))
        .setColor(hex(!enabled ? MUTED : primary ? ACCENT : MIX.deepOlive));
    }

    this.drawCards();
    this.updateHud();
  }

  private drawCards(): void {
    const g = this.cardGfx;
    g.clear();
    const state = this.session.state;
    LIVESTOCK_IDS.forEach((id, index) => {
      const card = this.cards[index];
      if (!card) return;
      const texts = this.animalTexts[id];
      const allowed = state.species.includes(id);
      const selected = this.selected === id;
      const maturity = state.maturity[id];
      const count = state.livestock[id];
      const ready = maturity >= 100 && count > 0;

      hardShadow(g, card.x, card.y, card.w, card.h, 2, INK);
      bevelRect(g, card.x, card.y, card.w, card.h, {
        fill: CHROME,
        light: CHROME_LIGHT,
        dark: CHROME_DARK,
        thickness: 2,
      });

      /* Title strip: the selected pen lifts to the accent with a pennant. */
      pixelRect(g, card.x + 2, card.y + 2, card.w - 4, 16, selected ? ACCENT : TITLE);
      pixelRect(g, card.x + 2, card.y + 18, card.w - 4, 1, selected ? MIX.deepOlive : TITLE_DEEP);
      if (selected) {
        const poleX = card.x + card.w - 10;
        pixelLine(g, poleX, card.y + 3, poleX, card.y + 15, INK, 2);
        fillPolygon(
          g,
          [
            [poleX + 2, card.y + 3],
            [poleX + 8, card.y + 6],
            [poleX + 2, card.y + 9],
          ],
          ACCENT,
        );
      }

      /* Sunken pasture plot. */
      wellRect(g, card.plotX, card.plotY, card.plotW, card.plotH, allowed ? PASTURE : CHROME, {
        light: CHROME_LIGHT,
        dark: allowed ? PASTURE_DEEP : CHROME_DARK,
        thickness: 2,
      });

      if (!allowed) {
        ditherPolygon(
          g,
          [
            [card.plotX + 2, card.plotY + 2],
            [card.plotX + card.plotW - 2, card.plotY + 2],
            [card.plotX + card.plotW - 2, card.plotY + card.plotH - 2],
            [card.plotX + 2, card.plotY + card.plotH - 2],
          ],
          CHROME_DARK,
          { rowStep: 4, period: 8, duty: 3 },
        );
        stampSprite(
          g,
          ANIMAL_ART[id],
          ANIMAL_MUTED[id],
          card.plotX + Math.round(card.plotW / 2),
          card.plotY + Math.round(card.plotH / 2),
          Math.max(2, card.scale - 1),
        );
        this.drawTags(g, card, texts);
        return;
      }

      ditherFill(
        g,
        card.plotX + 2,
        card.plotY + 2,
        card.plotW - 4,
        card.plotH - 4,
        PASTURE,
        PASTURE_DEEP,
        DITHER.check25,
        2,
      );
      this.drawPastureDressing(g, card, index);
      this.drawFence(g, card);
      this.drawAnimal(g, card, id);
      this.drawMaturity(g, card, maturity);
      this.drawTags(g, card, texts);
      if (ready && card.tall) this.drawReadyTag(g, card, texts);
    });

    this.drawNoticeMark();
    this.drawButtons();
  }

  private drawFence(g: Phaser.GameObjects.Graphics, card: CardGeom): void {
    const top = card.plotY + 6;
    pixelRect(g, card.plotX + 4, top, card.plotW - 8, 2, SOIL);
    for (let x = card.plotX + 6; x <= card.plotX + card.plotW - 8; x += 14) {
      pixelRect(g, x, top - 3, 2, 8, SOIL_DEEP);
    }
  }

  /** Scattered grass tufts keep a large pen from reading as an empty well. */
  private drawPastureDressing(
    g: Phaser.GameObjects.Graphics,
    card: CardGeom,
    index: number,
  ): void {
    const seed = index * 37 + 11;
    const spanX = Math.max(12, card.plotW - 24);
    const spanY = Math.max(10, card.plotH - 48);
    for (let i = 0; i < 3; i += 1) {
      const gx = card.plotX + 12 + ((seed * (i + 3)) % spanX);
      const gy = card.plotY + 26 + ((seed * (i + 7)) % spanY);
      pixelRect(g, gx, gy, 2, 5, PASTURE_DEEP);
      pixelRect(g, gx - 2, gy + 2, 2, 3, PASTURE_DEEP);
      pixelRect(g, gx + 2, gy + 1, 2, 4, PASTURE_DEEP);
    }
  }

  private drawAnimal(g: Phaser.GameObjects.Graphics, card: CardGeom, id: LivestockId): void {
    const cx = card.plotX + Math.round(card.plotW / 2);
    const barY = card.plotY + card.plotH - 12;
    const cy = card.plotY + 22 + Math.round((barY - card.plotY - 22) / 2);
    const footY = cy + Math.round(6 * card.scale);
    pixelEllipse(g, cx, footY, Math.round(5 * card.scale), Math.max(2, card.scale), PASTURE_DEEP);
    pixelEllipseOutline(
      g,
      cx,
      footY,
      Math.round(7 * card.scale),
      Math.max(3, Math.round(1.6 * card.scale)),
      SOIL_DEEP,
      1,
    );
    stampSprite(g, ANIMAL_ART[id], ANIMAL_PALETTES[id], cx, cy, card.scale);
  }

  private drawMaturity(g: Phaser.GameObjects.Graphics, card: CardGeom, maturity: number): void {
    const barX = card.plotX + 4;
    const barY = card.plotY + card.plotH - 12;
    const barW = card.plotW - 8;
    wellRect(g, barX, barY, barW, 10, TITLE_DEEP, {
      light: CHROME_LIGHT,
      dark: INK,
      thickness: 1,
    });
    const seg = 4;
    const gap = 2;
    const segments = Math.max(1, Math.floor((barW - 4) / (seg + gap)));
    const filled = Math.round((clamp(maturity, 0, 100) / 100) * segments);
    const tone = maturity >= 100 ? REWARD : ACCENT;
    for (let i = 0; i < segments; i += 1) {
      pixelRect(g, barX + 2 + i * (seg + gap), barY + 3, seg, 4, i < filled ? tone : MUTED);
    }
  }

  private drawTags(
    g: Phaser.GameObjects.Graphics,
    card: CardGeom,
    texts: AnimalTexts,
  ): void {
    if (texts.count.text) {
      const w = Math.ceil(texts.count.width) + 8;
      wellRect(g, card.plotX + 4, card.plotY + 4, w, 16, PAPER, {
        light: CHROME_LIGHT,
        dark: CHROME_DARK,
        thickness: 1,
      });
    }
    if (texts.pct.text) {
      const w = Math.ceil(texts.pct.width) + 8;
      wellRect(g, card.plotX + card.plotW - 4 - w, card.plotY + 4, w, 16, PAPER, {
        light: CHROME_LIGHT,
        dark: CHROME_DARK,
        thickness: 1,
      });
    }
  }

  private drawReadyTag(
    g: Phaser.GameObjects.Graphics,
    card: CardGeom,
    texts: AnimalTexts,
  ): void {
    const w = Math.ceil(texts.ready.width) + 8;
    pixelRect(
      g,
      card.x + Math.round(card.w / 2) - Math.round(w / 2),
      card.plotY + card.plotH + 16,
      w,
      16,
      REWARD,
    );
  }

  private drawNoticeMark(): void {
    const notice = this.session.state.notice;
    if (!notice) return;
    const g = this.cardGfx;
    const positive = notice.startsWith("Sold");
    pixelRect(g, this.noticeWell.x + 4, this.noticeWell.y + 5, 8, 8, positive ? REWARD : ACCENT);
    pixelRect(g, this.noticeWell.x + 6, this.noticeWell.y + 7, 4, 4, positive ? MIX.deepGreen : MIX.deepOlive);
  }

  private drawButtons(): void {
    const g = this.cardGfx;
    const panel = this.panel;
    hardShadow(g, panel.x, panel.y, panel.w, panel.h, 3, INK);
    bevelRect(g, panel.x, panel.y, panel.w, panel.h, {
      fill: CHROME,
      light: CHROME_LIGHT,
      dark: CHROME_DARK,
      thickness: 2,
    });
    pixelRect(g, panel.x + 4, panel.y + 3, panel.w - 8, 1, CHROME_DARK);
    pixelRect(g, panel.x + 4, panel.y + 4, panel.w - 8, 1, CHROME_LIGHT);

    BUTTON_ORDER.forEach((id, index) => {
      const cell = this.cells[index];
      if (!cell) return;
      const enabled = this.isButtonEnabled(id);
      const primary = id === "next-day";
      hardShadow(g, cell.x, cell.y, cell.w, cell.h, 2, INK);
      bevelRect(g, cell.x, cell.y, cell.w, cell.h, {
        fill: primary ? TITLE : enabled ? PAPER : CHROME,
        light: primary ? ACCENT : CHROME_LIGHT,
        dark: primary ? TITLE_DEEP : CHROME_DARK,
        thickness: 2,
      });
      if (!enabled) {
        ditherFill(
          g,
          cell.x + 2,
          cell.y + 2,
          cell.w - 4,
          cell.h - 4,
          primary ? TITLE : CHROME,
          primary ? TITLE_DEEP : CHROME_DARK,
          DITHER.check25,
          2,
        );
      }
      pixelRect(g, cell.x + 4, cell.y + 4, 4, 4, primary ? REWARD : enabled ? REWARD : MUTED);
    });
  }

  /* ------------------------------- actions -------------------------------- */

  private isButtonEnabled(id: BarnButtonId): boolean {
    const state = this.session.state;
    if (state.phase !== "play") return false;
    switch (id) {
      case "buy-chicken":
      case "buy-cow":
      case "buy-sheep": {
        const type = id.slice(4) as LivestockId;
        return state.species.includes(type) && state.money >= buyCost(type, state.modifiers);
      }
      case "buy-feed":
        return state.money >= FEED_BATCH * feedUnitCost(state.modifiers);
      case "feed":
        return state.feed >= FEED_BATCH && herdSize(state) > 0;
      case "next-day":
        return true;
      case "sell-chicken":
      case "sell-cow":
      case "sell-sheep": {
        const type = id.slice(5) as LivestockId;
        return (
          state.species.includes(type) &&
          state.livestock[type] > 0 &&
          state.maturity[type] >= 100 &&
          !state.soldToday[type] &&
          state.salesToday < state.salesPerDay
        );
      }
    }
  }

  private runButton(id: BarnButtonId): void {
    switch (id) {
      case "buy-chicken":
        this.buyMax("chicken");
        break;
      case "buy-cow":
        this.buyMax("cow");
        break;
      case "buy-sheep":
        this.buyMax("sheep");
        break;
      case "buy-feed":
        this.buyFeed();
        break;
      case "feed":
        this.feed();
        break;
      case "next-day":
        this.nextDay();
        break;
      case "sell-chicken":
        this.sell("chicken");
        break;
      case "sell-cow":
        this.sell("cow");
        break;
      case "sell-sheep":
        this.sell("sheep");
        break;
    }
  }

  private act(action: LivestockAction): void {
    this.session.act(action);
    this.refreshLevelView();
  }

  private buyMax(type: LivestockId): void {
    this.selected = type;
    this.act({ type: "buy", kind: type, max: true });
  }

  private sell(type: LivestockId): void {
    this.selected = type;
    this.act({ type: "sell", kind: type });
  }

  private feed(): void {
    this.act({ type: "feed", amount: FEED_BATCH });
  }

  private buyFeed(): void {
    this.act({ type: "buyFeed", amount: FEED_BATCH });
  }

  private nextDay(): void {
    this.act({ type: "nextDay" });
  }

  private select(type: LivestockId): void {
    this.selected = type;
    this.refreshLevelView();
  }

  private updateHud(): void {
    const state = this.session.state;
    const values: Record<string, string> = {
      level: `${this.session.levelIndex}${this.session.endless ? "+" : `/${CAMPAIGN_MAX}`}`,
      day: `${state.day}/${state.dayLimit}`,
      money: formatMoney(state.money),
      target: formatMoney(state.targetMoney),
      feed: String(state.feed),
      sales: `${state.salesToday}/${state.salesPerDay}`,
      best: this.session.best === null ? "\u2013" : formatMoney(this.session.best),
    };
    const signature = Object.values(values).join("|");
    if (signature === this.hudSignature) return;
    this.hudSignature = signature;
    for (const [key, value] of Object.entries(values)) this.shell.setChip(key, value);
  }

  /** Second line on the management buttons: unit cost, price or day. */
  private buttonDetail(id: BarnButtonId): string {
    const state = this.session.state;
    const m = state.modifiers;
    if (id === "buy-feed") return formatMoney(FEED_BATCH * feedUnitCost(m));
    if (id === "feed") return `uses ${FEED_BATCH} feed`;
    if (id === "next-day") return `Day ${state.day}/${state.dayLimit}`;
    const type: LivestockId = id.endsWith("chicken") ? "chicken" : id.endsWith("cow") ? "cow" : "sheep";
    return `${formatMoney(id.startsWith("buy") ? buyCost(type, m) : sellPrice(type, m))} ea`;
  }

  private cycleSelected(direction: number): void {
    const index = LIVESTOCK_IDS.indexOf(this.selected);
    const next = LIVESTOCK_IDS[(index + direction + LIVESTOCK_IDS.length) % LIVESTOCK_IDS.length];
    if (next) this.select(next);
  }

  /* --------------------------------- input --------------------------------- */

  private bindInput(): void {
    this.input.keyboard?.on("keydown", this.onKeyDown, this);
    this.input.keyboard?.addCapture("SPACE,UP,DOWN,LEFT,RIGHT");
  }

  private onKeyDown(event: KeyboardEvent): void {
    if (event.ctrlKey || event.metaKey || event.altKey) return;
    const target = event.target;
    if (target instanceof HTMLElement && target.closest("input, textarea, select, [contenteditable]")) return;

    if (this.shell.isDialogOpen("help") && event.code === "KeyH") {
      this.shell.hideDialog("help");
      event.preventDefault();
      return;
    }
    if (this.shell.isDialogOpen("cheats") && event.code === "KeyC") {
      this.shell.hideDialog("cheats");
      event.preventDefault();
      return;
    }
    if (this.shell.isDialogOpen("result")) {
      if (event.code === "KeyR") {
        this.restartLevel();
        event.preventDefault();
      } else if (event.code === "Enter" || event.code === "KeyN" || event.code === "Space") {
        this.nextLevel();
        event.preventDefault();
      }
      return;
    }
    if (this.shell.isDialogOpen() || this.shell.isPaused()) return;

    switch (event.code) {
      case "Digit1":
        this.select("chicken");
        break;
      case "Digit2":
        this.select("cow");
        break;
      case "Digit3":
        this.select("sheep");
        break;
      case "ArrowLeft":
        this.cycleSelected(-1);
        break;
      case "ArrowRight":
        this.cycleSelected(1);
        break;
      case "KeyB":
      case "Space":
      case "Enter":
        this.buyMax(this.selected);
        break;
      case "KeyS":
        this.sell(this.selected);
        break;
      case "KeyF":
        this.feed();
        break;
      case "KeyG":
        this.buyFeed();
        break;
      case "KeyN":
        this.nextDay();
        break;
      case "KeyR":
        this.restartLevel();
        break;
      case "KeyH":
        this.hooks.onHelp();
        break;
      case "KeyC":
        this.hooks.onCheats();
        break;
      default:
        return;
    }
    event.preventDefault();
  }

  /* -------------------------------- result -------------------------------- */

  private handleResult(info: LivestockResultInfo): void {
    this.updateHud();
    const finished = this.session.state;
    this.time.delayedCall(300, () => {
      if (this.session.state !== finished) return;
      this.shell.hideDialog("cheats");
      this.shell.hideDialog("help");
      const title = info.won
        ? info.cheated
          ? "Level complete (assisted)"
          : "Level complete!"
        : "Out of days";
      const lines: string[] = [];
      if (info.won) {
        lines.push(`Reached ${formatMoney(info.target)} on day ${info.day} with ${formatMoney(info.money)}.`);
        if (info.best !== null) {
          lines.push(`Best on this level: ${formatMoney(info.best)}${info.newBest ? " (new best!)" : ""}.`);
        }
        if (info.cheated) lines.push("Assisted run - progress was not saved.");
      } else {
        lines.push(
          `You collected ${formatMoney(info.money)} of ${formatMoney(info.target)} in ${info.dayLimit} days.`,
        );
        lines.push("Try again: buy livestock, feed them to 100%, then sell before the day ends.");
      }
      const actions: Array<{ label: string; variant?: "primary"; onClick: () => void }> = [
        { label: "Replay", onClick: () => this.restartLevel() },
      ];
      if (info.won) {
        actions.push({ label: "Next level", variant: "primary", onClick: () => this.nextLevel() });
      } else {
        actions[0] = { label: "Retry", variant: "primary", onClick: () => this.restartLevel() };
      }
      this.shell.showDialog("result", { title, body: lines.join(" "), actions });
    });
  }

  private onShutdown(): void {
    this.scale.off("resize", this.layout, this);
    this.input.keyboard?.removeAllListeners();
  }

  /* --------------------------------- text ---------------------------------- */

  /** Shortens a single line to fit a width, with a trailing ellipsis. */
  private ellipsize(node: Phaser.GameObjects.Text, value: string, maxWidth: number): void {
    node.setText(value);
    let text = value;
    while (text.length > 1 && node.width > maxWidth) {
      text = `${text.slice(0, Math.max(0, text.length - 2)).trimEnd()}…`;
      node.setText(text);
    }
  }

  /** Caps the level note at two wrapped lines so it stays inside its well. */
  private wrapNote(value: string): string {
    this.noteText.setText(value);
    const lines = this.noteText.getWrappedText(value);
    if (lines.length <= 2) return value;
    const first = lines[0] ?? "";
    const second = lines[1] ?? "";
    return `${first} ${second.slice(0, Math.max(0, second.length - 1))}…`;
  }
}
