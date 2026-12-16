/*
 * Pixel art tables for petdoku: chunky 12x12 pet faces, the title-bar mark and
 * the palette variants used by the tray (selected, already placed, error).
 * Every colour comes from the VGA palette so the pets sit inside the same
 * 16-colour family as the OS chrome.
 */
import { MIX, VGA } from "../../engine/pixel";

export interface PetSprite {
  /** Character grid; "M" main fur, "D" dark edge, "L" light accent, "E" eye. */
  rows: readonly string[];
  palette: Record<string, number>;
}

export type PetMood = "normal" | "given" | "selected" | "used" | "flash";

export const PET_SPRITES: readonly PetSprite[] = [
  {
    // Dog: floppy ears and a light muzzle.
    rows: [
      "............",
      ".M........M.",
      ".MM......MM.",
      ".MM......MM.",
      ".MMMMMMMMMM.",
      ".MMDMMMMDMM.",
      ".MMEMMMMEMM.",
      ".MMMMMMMMMM.",
      ".MMMLLLLMMM.",
      "..MMLLLLMM..",
      "...MMMMMM...",
      "............",
    ],
    palette: { M: MIX.brown, D: MIX.deepMaroon, L: MIX.brownLight, E: VGA.black },
  },
  {
    // Bear: round ears and a broad snout.
    rows: [
      "............",
      "..MM....MM..",
      ".MDDM..MDDM.",
      ".MMMM..MMMM.",
      ".MMMMMMMMMM.",
      ".MMMMMMMMMM.",
      ".MMEMMMMEMM.",
      ".MMMMMMMMMM.",
      "..MMLLLLMM..",
      "..MMMMMMMM..",
      "...MMMMMM...",
      "............",
    ],
    palette: { M: MIX.brownLight, D: MIX.brown, L: VGA.white, E: VGA.black },
  },
  {
    // Cat: pointed ears and lime eyes.
    rows: [
      "............",
      ".M........M.",
      ".MM......MM.",
      ".MMM....MMM.",
      ".MMMMMMMMMM.",
      ".MMMMMMMMMM.",
      ".MMEMMMMEMM.",
      ".MMMMMMMMMM.",
      "..MMMMMMMM..",
      "..MMMLLMMM..",
      "...MMMMMM...",
      "............",
    ],
    palette: { M: VGA.gray, D: MIX.inkMuted, L: MIX.silverLight, E: VGA.lime },
  },
  {
    // Rabbit: tall ears on a silver-outlined white head.
    rows: [
      "............",
      "..D......D..",
      "..D......D..",
      ".DDD....DDD.",
      ".DMMMMMMMMD.",
      ".DMMMMMMMMD.",
      ".DMEMMMMEMD.",
      ".DMMMMMMMMD.",
      ".DMMMLLMMMD.",
      "..DMMMMMMD..",
      "...DDDDDD...",
      "............",
    ],
    palette: { M: VGA.white, D: VGA.silver, L: VGA.magenta, E: VGA.black },
  },
  {
    // Fox: pointed ears and a white mask.
    rows: [
      "............",
      ".M........M.",
      ".MM......MM.",
      ".MMM....MMM.",
      ".MMMMMMMMMM.",
      ".MMLMMMMLMM.",
      ".MLEMMMMELM.",
      ".MMLMMMMLMM.",
      "..MMLLLLMM..",
      "...MLLLLM...",
      "....MMMM....",
      "............",
    ],
    palette: { M: VGA.olive, D: MIX.deepOlive, L: VGA.white, E: VGA.black },
  },
  {
    // Panda: black ears, eye patches and nose on a white face.
    rows: [
      "............",
      "..D......D..",
      ".DDD....DDD.",
      ".DDD....DDD.",
      ".DMMMMMMMMD.",
      ".DMMMMMMMMD.",
      ".DDEEMMEEDD.",
      ".DMMMMMMMMD.",
      "..DMMMMMMD..",
      "..DMMLLMMD..",
      "...DDDDDD...",
      "............",
    ],
    palette: { M: VGA.white, D: VGA.black, L: VGA.black, E: VGA.white },
  },
];

const BASE_PALETTES: ReadonlyArray<Record<string, number>> = PET_SPRITES.map((sprite) => sprite.palette);

const MOOD_TINTS: Record<Exclude<PetMood, "normal">, Record<string, number>> = {
  /** Silver given tiles need a darker outline to separate white fur. */
  given: { D: MIX.inkMuted },
  selected: { M: VGA.white, D: VGA.silver, L: VGA.cyan, E: VGA.navy },
  used: { M: VGA.gray, D: MIX.inkMuted, L: VGA.silver, E: MIX.inkMuted },
  flash: { M: VGA.white, D: VGA.silver, L: VGA.yellow, E: VGA.maroon },
};

/** Pet palette for a mood: base VGA fur, or a tray/error variant. */
export function petPalette(pet: number, mood: PetMood = "normal"): Record<string, number> {
  const base = BASE_PALETTES[pet] ?? BASE_PALETTES[0] ?? {};
  if (mood === "normal") return base;
  return { ...base, ...MOOD_TINTS[mood] };
}

/** Title-bar mark: the dog sprite stamped white on navy. */
export const TITLE_MARK: PetSprite = {
  rows: PET_SPRITES[0]?.rows ?? [],
  palette: { M: VGA.white, D: VGA.silver, L: VGA.navy, E: VGA.navy },
};
