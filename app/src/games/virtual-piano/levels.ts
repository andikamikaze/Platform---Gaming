/*
 * Campaign data for virtual-piano. Levels 1-100 are the handcrafted challenge
 * melodies from Gaming/virtual-piano.js (kept verbatim, in order); 101+ is the
 * legacy seeded endless generator from logic.ts.
 */
import { getLevel, staticLevels } from "../../engine/levels/campaign";
import type { LevelCampaign } from "../../engine/levels/types";
import {
  CAMPAIGN_LEVELS,
  PUBLIC_SONGS,
  type Song,
  type VirtualPianoLevel,
  classicSong,
  generateEndlessLevel,
  normalizeLevelDef,
} from "./logic";

/* One handcrafted level: name, tempo, timing window, accuracy target, melody. */
function lvl(
  index: number,
  name: string,
  bpm: number,
  windowMs: number,
  targetScore: number,
  notes: readonly string[],
): VirtualPianoLevel {
  return normalizeLevelDef({ name, bpm, windowMs, targetScore, notes }, index);
}

/** Ported verbatim from the legacy LEVELS table (100 entries). */
const LEGACY_LEVELS: readonly VirtualPianoLevel[] = [
  lvl(1, "First Keys", 60, 418, 55, ["C4", "D4", "E4", "F4"]),
  lvl(2, "Step Up", 61, 416, 55, ["C4", "C#4", "D4", "D#4"]),
  lvl(3, "Step Down", 62, 414, 56, ["C4", "D4", "E4", "G4"]),
  lvl(4, "Three Notes", 63, 412, 56, ["C#4", "C4", "D4", "D#4"]),
  lvl(5, "Little Skip", 64, 410, 57, ["C#4", "E4", "D4", "F#4", "E4"]),
  lvl(6, "Echo", 65, 408, 57, ["C#4", "D4", "E4", "F#4", "E4"]),
  lvl(7, "Morning", 66, 406, 58, ["D4", "C#4", "D4", "F4", "E4"]),
  lvl(8, "Up & Down", 67, 404, 58, ["D4", "D4", "E4", "A4", "E4"]),
  lvl(9, "Five Step", 68, 402, 59, ["D4", "C4", "D4", "E4", "E4"]),
  lvl(10, "Simple Tune", 69, 400, 59, ["D#4", "E4", "D4", "G#4", "E4", "G4"]),
  lvl(11, "Twinkle Start", 69, 398, 59, ["C4", "D4", "E4", "F4", "E4", "D4"]),
  lvl(12, "Happy Steps", 70, 396, 60, ["C4", "C#4", "D4", "D#4", "E4", "D#4"]),
  lvl(13, "Soft Leap", 71, 394, 60, ["C4", "D4", "E4", "G4", "E4", "D4"]),
  lvl(14, "Mirror", 72, 392, 61, ["C#4", "C4", "D4", "D#4", "E4", "E4"]),
  lvl(15, "Little Waltz", 73, 390, 61, ["C#4", "E4", "D4", "F#4", "E4", "G4", "F#4"]),
  lvl(16, "Bell Ring", 74, 388, 62, ["C#4", "D4", "E4", "F#4", "E4", "D4", "C#4"]),
  lvl(17, "Sunny", 75, 386, 62, ["D4", "C#4", "D4", "F4", "E4", "D#4", "E4"]),
  lvl(18, "Cloud Hop", 76, 384, 63, ["D4", "D4", "E4", "A4", "E4", "D4", "D4"]),
  lvl(19, "Stepping Stones", 77, 382, 63, ["D4", "C4", "D4", "E4", "E4", "E4", "G4"]),
  lvl(20, "Round Trip", 78, 380, 64, ["D#4", "E4", "D4", "G#4", "E4", "G4", "G#4", "E4"]),
  lvl(21, "Jingle Bit", 78, 378, 64, ["C4", "D4", "E4", "G4", "A4", "G4", "E4", "D4"]),
  lvl(22, "Ode Spark", 79, 376, 64, ["C4", "E4", "G4", "C5", "G4", "E4", "C4", "D4"]),
  lvl(23, "Scale Walk", 80, 374, 65, ["C4", "D#4", "F4", "G4", "F4", "D#4", "C4", "A#3"]),
  lvl(24, "Leap Frog", 81, 372, 65, ["C#4", "D4", "F4", "G#4", "A4", "G4", "F#4", "D4"]),
  lvl(25, "Call & Reply", 82, 370, 66, ["C#4", "G4", "F4", "F4", "D4", "E4", "F#4", "G4", "C4"]),
  lvl(26, "High Low", 83, 368, 66, ["C#4", "D4", "E4", "G#4", "A4", "G4", "F4", "D4", "C4"]),
  lvl(27, "Major Mood", 84, 366, 67, ["D4", "E4", "G4", "D5", "G4", "E4", "D4", "D4", "C4"]),
  lvl(28, "Gentle Arc", 85, 364, 67, ["D4", "D#4", "F4", "A4", "F4", "D#4", "D4", "A#3", "C4"]),
  lvl(29, "Quick Steps", 86, 362, 68, ["D4", "D4", "F4", "A4", "A4", "G4", "G4", "D4", "C4"]),
  lvl(30, "Folk Tune", 87, 360, 68, ["D#4", "G4", "F4", "G4", "D4", "E4", "G#4", "G4", "C4", "A#4"]),
  lvl(31, "Dancing Notes", 87, 358, 68, ["C4", "D4", "E4", "G4", "A4", "G4", "E4", "D4", "C4", "D4"]),
  lvl(32, "Skipping Rope", 88, 356, 69, ["C4", "E4", "G4", "C5", "G4", "E4", "C4", "D4", "C4", "E4"]),
  lvl(33, "Star Path", 89, 354, 69, ["C4", "D#4", "F4", "G4", "F4", "D#4", "C4", "A#3", "C4", "D#4"]),
  lvl(34, "River Flow", 90, 352, 70, ["C#4", "D4", "F4", "G#4", "A4", "G4", "F#4", "D4", "C4", "D#4"]),
  lvl(35, "Mountain", 91, 350, 70, ["C#4", "G4", "F4", "F4", "D4", "E4", "F#4", "G4", "C4", "G#4", "F4"]),
  lvl(36, "Valley", 92, 348, 71, ["C#4", "D4", "E4", "G#4", "A4", "G4", "F4", "D4", "C4", "D#4", "E4"]),
  lvl(37, "Swing", 93, 346, 71, ["D4", "E4", "G4", "D5", "G4", "E4", "D4", "D4", "C4", "F#4", "G4"]),
  lvl(38, "March", 94, 344, 72, ["D4", "D#4", "F4", "A4", "F4", "D#4", "D4", "A#3", "C4", "F4", "F4"]),
  lvl(39, "Lullaby", 95, 342, 72, ["D4", "D4", "F4", "A4", "A4", "G4", "G4", "D4", "C4", "E4", "F4"]),
  lvl(40, "Carousel", 96, 340, 73, ["D#4", "G4", "F4", "G4", "D4", "E4", "G#4", "G4", "C4", "A#4", "F4", "E4"]),
  lvl(41, "Bright Run", 96, 338, 73, ["C4", "D4", "E4", "F4", "G4", "A4", "B4", "C5", "B4", "A4", "C4", "D4"]),
  lvl(42, "Shadow Play", 97, 336, 73, ["C4", "G4", "C5", "G4", "C4", "F4", "A4", "F4", "C4", "E4", "C4", "G4"]),
  lvl(43, "Spiral", 98, 334, 74, ["C4", "C#4", "E4", "F4", "G4", "G#4", "B4", "C5", "B4", "G4", "C4", "C#4"]),
  lvl(44, "Zigzag", 99, 332, 74, ["C#4", "E4", "G4", "C5", "C5", "B4", "G#4", "E4", "D4", "C#4", "C4", "E4"]),
  lvl(45, "Cascade", 100, 330, 75, ["C#4", "D4", "D#4", "F#4", "G4", "G#4", "B4", "C5", "A#4", "A4", "C4", "D4", "E4"]),
  lvl(46, "Fanfare", 101, 328, 75, ["C#4", "D4", "E4", "F#4", "G4", "A4", "C5", "C5", "B4", "A#4", "C4", "D4", "F4"]),
  lvl(47, "Minuet Bit", 102, 326, 76, ["D4", "G4", "C5", "A4", "C4", "F4", "B4", "F4", "C4", "F#4", "C4", "G4", "D5"]),
  lvl(48, "Gavotte", 103, 324, 76, ["D4", "C#4", "E4", "G4", "G4", "G#4", "C#5", "C5", "B4", "A4", "C4", "C#4", "F#4"]),
  lvl(49, "Serenade", 104, 322, 77, ["D4", "E4", "G4", "C#5", "C5", "B4", "A4", "E4", "D4", "D4", "C4", "E4", "A4"]),
  lvl(50, "Nocturne Bit", 105, 320, 77, ["D#4", "D4", "D#4", "G#4", "G4", "G#4", "C#5", "C5", "A#4", "B4", "C4", "D4", "F#4", "F4"]),
  lvl(51, "Chromatic Hint", 105, 318, 77, ["C5", "D5", "E5", "F5", "G5", "A5", "B5", "C6", "B5", "A5", "C5", "D5", "E5", "F5"]),
  lvl(52, "Blue Note", 106, 316, 78, ["C5", "G5", "C6", "G5", "C5", "F5", "A5", "F5", "C5", "E5", "C5", "G5", "C6", "G5"]),
  lvl(53, "Syncopation", 107, 314, 78, ["C5", "C#5", "E5", "F5", "G5", "G#5", "B5", "C6", "B5", "G5", "C5", "C#5", "E5", "F5"]),
  lvl(54, "Triplet Feel", 108, 312, 79, ["C#5", "E5", "G5", "C6", "C6", "B5", "G#5", "E5", "D5", "C#5", "C5", "E5", "G#5", "B5"]),
  lvl(55, "Wide Leap", 109, 310, 79, ["C#5", "D5", "D#5", "F#5", "G5", "G#5", "B5", "C6", "A#5", "A5", "C5", "D5", "E5", "F5", "G5"]),
  lvl(56, "Arpeggio", 110, 308, 80, ["C#5", "D5", "E5", "F#5", "G5", "A5", "C6", "C6", "B5", "A#5", "C5", "D5", "F5", "F5", "G5"]),
  lvl(57, "Broken Chord", 111, 306, 80, ["D5", "G5", "C6", "A5", "C5", "F5", "B5", "F5", "C5", "F#5", "C5", "G5", "C6", "G5", "C5"]),
  lvl(58, "Pedal Tone", 112, 304, 81, ["D5", "C#5", "E5", "G5", "G5", "G#5", "C6", "C6", "B5", "A5", "C5", "C#5", "F#5", "F5", "G5"]),
  lvl(59, "Sequence", 113, 302, 81, ["D5", "E5", "G5", "C6", "C6", "B5", "A5", "E5", "D5", "D5", "C5", "E5", "A5", "B5", "C6"]),
  lvl(60, "Inversion", 114, 300, 82, ["D#5", "D5", "D#5", "G#5", "G5", "G#5", "C6", "C6", "A#5", "B5", "C5", "D5", "F#5", "F5", "G5", "B5"]),
  lvl(61, "Fast Run", 114, 298, 82, ["C5", "D5", "D#5", "G5", "G#5", "G5", "D#5", "D5", "C5", "B4", "C5", "D5", "D#5", "G5", "G#5", "G5"]),
  lvl(62, "Cross Hand", 115, 296, 82, ["C5", "E5", "G5", "A#5", "C6", "A#5", "G5", "E5", "C5", "D5", "C5", "E5", "G5", "A#5", "C6", "A#5"]),
  lvl(63, "Octave Jump", 116, 294, 83, ["C5", "C#5", "D#5", "F#5", "G5", "F#5", "D#5", "C#5", "C5", "C#5", "C5", "C#5", "D#5", "F#5", "G5", "F#5"]),
  lvl(64, "Sixteenth Hint", 117, 292, 83, ["C#5", "F5", "G5", "C6", "G5", "F5", "C#5", "F5", "G5", "C6", "C5", "F5", "G#5", "C6", "G5", "F#5"]),
  lvl(65, "Jazz Step", 118, 290, 84, ["C#5", "D5", "F5", "A#5", "C6", "A5", "F#5", "D5", "C5", "D#5", "C5", "D5", "F#5", "A5", "C6", "A#5", "F5"]),
  lvl(66, "Blues Walk", 119, 288, 84, ["C#5", "D5", "D#5", "G#5", "G#5", "G5", "E5", "D5", "C5", "C5", "C5", "D5", "E5", "G5", "G#5", "G#5", "D#5"]),
  lvl(67, "Rock Riff", 120, 286, 85, ["D5", "E5", "G5", "C6", "C6", "A#5", "A5", "E5", "C5", "E5", "C5", "E5", "A5", "A#5", "C6", "C6", "G5"]),
  lvl(68, "Pop Hook", 121, 284, 85, ["D5", "C#5", "D#5", "G#5", "G5", "F#5", "F5", "C#5", "C5", "D#5", "C5", "C#5", "F5", "F#5", "G5", "G#5", "D#5"]),
  lvl(69, "Disco Beat", 122, 282, 86, ["D5", "F5", "G5", "C6", "G5", "F5", "D5", "F5", "G5", "C6", "C5", "F5", "A5", "C6", "G5", "G5", "C5"]),
  lvl(70, "Funk Pulse", 123, 280, 86, ["D#5", "D5", "F5", "C6", "C6", "A5", "G#5", "D5", "C5", "F5", "C5", "D5", "G#5", "A5", "C6", "C6", "F5", "D5"]),
  lvl(71, "Trill Prep", 123, 278, 86, ["A#4", "D5", "F5", "F#5", "A5", "F5", "D#5", "E5", "B4", "C5", "A#4", "D5", "F5", "F#5", "A5", "F5", "D#5", "E5"]),
  lvl(72, "Ornament", 124, 276, 87, ["A#4", "E5", "A5", "A5", "C6", "G#5", "G5", "F#5", "B4", "D#5", "A#4", "E5", "A5", "A5", "C6", "G#5", "G5", "F#5"]),
  lvl(73, "Grace Note", 125, 274, 87, ["A#4", "C#5", "F5", "F5", "G#5", "E5", "D#5", "D#5", "B4", "D5", "A#4", "C#5", "F5", "F5", "G#5", "E5", "D#5", "D#5"]),
  lvl(74, "Long Phrase", 126, 272, 88, ["B4", "F5", "A5", "C6", "G#5", "D#5", "C#5", "G5", "F#5", "C6", "A#4", "F5", "A#5", "B5", "G#5", "E5", "C5", "G5"]),
  lvl(75, "Two Voices", 127, 270, 88, ["B4", "D5", "G5", "A5", "C6", "G5", "F#5", "E5", "B4", "E5", "A#4", "D5", "G#5", "G#5", "C6", "G#5", "F5", "E5", "C5"]),
  lvl(76, "Counter Line", 128, 268, 89, ["B4", "D5", "F5", "G5", "A5", "F5", "E5", "E5", "B4", "C#5", "A#4", "D5", "F#5", "F#5", "A5", "F#5", "D#5", "E5", "C5"]),
  lvl(77, "Call Echo", 129, 266, 89, ["C5", "E5", "A5", "B5", "C6", "G#5", "A5", "F#5", "B4", "F5", "A#4", "E5", "B5", "A5", "C6", "A#5", "G5", "F#5", "C#5"]),
  lvl(78, "Rhythm Shift", 130, 264, 90, ["C5", "C#5", "F5", "G5", "G#5", "E5", "F5", "D#5", "B4", "E5", "A#4", "C#5", "G5", "F5", "G#5", "F#5", "D#5", "D#5", "C#5"]),
  lvl(79, "Accent Beat", 131, 262, 90, ["C5", "F5", "A5", "C6", "G#5", "D#5", "D5", "G5", "F#5", "C6", "A#4", "F5", "B5", "B5", "G#5", "F5", "C5", "G5", "G#5"]),
  lvl(80, "Off Beat", 132, 260, 91, ["C#5", "D5", "G5", "B5", "C6", "G5", "G#5", "E5", "B4", "F#5", "A#4", "D5", "A#5", "G#5", "C6", "A#5", "F5", "E5", "D5", "D#5"]),
  lvl(81, "Sprint", 132, 258, 91, ["A#4", "D5", "F#5", "F5", "A5", "G#5", "C6", "C6", "G5", "G5", "D5", "D5", "D5", "C#5", "F5", "E5", "G#5", "C6", "B5", "B5"]),
  lvl(82, "Marathon", 133, 256, 91, ["A#4", "D#5", "G#5", "G#5", "C6", "G5", "F#5", "F5", "B4", "E5", "E5", "A5", "D5", "D5", "G5", "G5", "C6", "B5", "F5", "E5"]),
  lvl(83, "Staccato", 134, 254, 92, ["A#4", "C#5", "F#5", "F#5", "B5", "B5", "A#5", "A5", "D#5", "D5", "A#4", "C#5", "D5", "C5", "F5", "F5", "A#5", "C6", "A5", "G#5"]),
  lvl(84, "Legato", 135, 252, 92, ["B4", "F5", "C6", "C6", "B5", "D#5", "C#5", "A5", "B5", "A5", "A#4", "F5", "D#5", "E5", "B5", "C6", "A#5", "G5", "C5", "G#5"]),
  lvl(85, "Chromatic Run", 136, 250, 93, ["B4", "D5", "G5", "G5", "C6", "A#5", "C6", "A5", "E5", "E5", "A#4", "B4", "D#5", "C#5", "F#5", "F#5", "B5", "C6", "B5", "G#5", "D#5"]),
  lvl(86, "Modal Mix", 137, 248, 93, ["B4", "D5", "F#5", "F#5", "A5", "G#5", "C6", "C6", "G5", "G#5", "D5", "D5", "D#5", "C#5", "F5", "F5", "G#5", "C6", "C6", "B5", "F#5"]),
  lvl(87, "Dorian Shade", 138, 246, 94, ["C5", "D#5", "G#5", "A#5", "C6", "G5", "G#5", "F5", "B4", "F#5", "E5", "A5", "E5", "D5", "G5", "A5", "C6", "B5", "G5", "E5", "A#4"]),
  lvl(88, "Pentatonic", 139, 244, 94, ["C5", "C#5", "F#5", "G#5", "B5", "B5", "C6", "A5", "D#5", "E5", "A#4", "C#5", "E5", "C5", "F5", "G5", "A#5", "C6", "B5", "G#5", "D5"]),
  lvl(89, "Whole Tone", 140, 242, 95, ["C5", "F5", "C6", "C6", "B5", "D#5", "D5", "A5", "B5", "A#5", "A#4", "F5", "E5", "E5", "B5", "C6", "A#5", "G5", "C#5", "G#5", "A#5"]),
  lvl(90, "Diminished", 141, 240, 95, ["C#5", "D5", "G5", "A5", "C6", "A#5", "C6", "A5", "E5", "F#5", "A#4", "B4", "F5", "C#5", "F#5", "G#5", "B5", "C6", "C6", "G#5", "D#5", "F5"]),
  lvl(91, "Finale Prep", 141, 238, 95, ["A#4", "D5", "F#5", "F5", "A5", "G#5", "C6", "C6", "G5", "G5", "D5", "D5", "D5", "C#5", "F5", "E5", "G#5", "C6", "B5", "B5", "F#5", "F#5"]),
  lvl(92, "Virtuoso Run", 142, 236, 96, ["A#4", "D#5", "G#5", "G#5", "C6", "G5", "F#5", "F5", "B4", "E5", "E5", "A5", "D5", "D5", "G5", "G5", "C6", "B5", "F5", "E5", "A#4", "D#5"]),
  lvl(93, "Grand Arpeggio", 143, 234, 96, ["A#4", "C#5", "F#5", "F#5", "B5", "B5", "A#5", "A5", "D#5", "D5", "A#4", "C#5", "D5", "C5", "F5", "F5", "A#5", "C6", "A5", "G#5", "D5", "C#5"]),
  lvl(94, "Double Time", 144, 232, 97, ["B4", "F5", "C6", "C6", "B5", "D#5", "C#5", "A5", "B5", "A5", "A#4", "F5", "D#5", "E5", "B5", "C6", "A#5", "G5", "C5", "G#5", "A#5", "G#5"]),
  lvl(95, "Lightning", 145, 230, 97, ["B4", "D5", "G5", "G5", "C6", "A#5", "C6", "A5", "E5", "E5", "A#4", "B4", "D#5", "C#5", "F#5", "F#5", "B5", "C6", "B5", "G#5", "D#5", "D#5", "D5"]),
  lvl(96, "Master Phrase", 146, 228, 98, ["B4", "D5", "F#5", "F#5", "A5", "G#5", "C6", "C6", "G5", "G#5", "D5", "D5", "D#5", "C#5", "F5", "F5", "G#5", "C6", "C6", "B5", "F#5", "G5", "F#5"]),
  lvl(97, "Cadenza", 147, 226, 98, ["C5", "D#5", "G#5", "A#5", "C6", "G5", "G#5", "F5", "B4", "F#5", "E5", "A5", "E5", "D5", "G5", "A5", "C6", "B5", "G5", "E5", "A#4", "F5", "G#5"]),
  lvl(98, "Encore", 148, 224, 99, ["C5", "C#5", "F#5", "G#5", "B5", "B5", "C6", "A5", "D#5", "E5", "A#4", "C#5", "E5", "C5", "F5", "G5", "A#5", "C6", "B5", "G#5", "D5", "D#5", "D5"]),
  lvl(99, "Legend", 149, 222, 99, ["C5", "F5", "C6", "C6", "B5", "D#5", "D5", "A5", "B5", "A#5", "A#4", "F5", "E5", "E5", "B5", "C6", "A#5", "G5", "C#5", "G#5", "A#5", "A5", "D5"]),
  lvl(100, "Grand Finale", 150, 220, 100, ["C#5", "D5", "G5", "A5", "C6", "A#5", "C6", "A5", "E5", "F#5", "A#4", "B4", "F5", "C#5", "F#5", "G#5", "B5", "C6", "C6", "G#5", "D#5", "F5", "D5", "A#4"]),
];

/** Listen / Learn song list: the legacy public-domain set plus the first 3 levels. */
export const SONGS: readonly Song[] = [
  ...PUBLIC_SONGS,
  ...LEGACY_LEVELS.slice(0, 3).map((level) => classicSong(level.name, level.notes)),
];

function difficultyFor(index: number): number {
  return Math.max(1, Math.min(10, 1 + Math.floor((index - 1) / 10)));
}

export const virtualPianoCampaign: LevelCampaign<VirtualPianoLevel> = {
  gameId: "virtual-piano",
  levels: staticLevels("virtual-piano", LEGACY_LEVELS, { difficulty: difficultyFor }),
  generate(index) {
    return {
      id: `virtual-piano-${index}`,
      index,
      difficulty: 10,
      data: generateEndlessLevel(index),
    };
  },
};

export function levelConfig(index: number): VirtualPianoLevel {
  return getLevel(virtualPianoCampaign, index).data;
}

export { CAMPAIGN_LEVELS };
export type { VirtualPianoLevel };
