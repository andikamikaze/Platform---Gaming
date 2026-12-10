/*
 * Campaign data for snakes-and-ladders. Levels 1-100 are the handcrafted
 * boards from Gaming/snakes-and-ladders.js; 101+ is the legacy deterministic
 * endless generator (seeded, never Math.random()).
 */
import { getLevel, staticLevels } from "../../engine/levels/campaign";
import type { LevelCampaign } from "../../engine/levels/types";
import {
  BOARD_STYLE_KEYS,
  type Board,
  type BoardStyleKey,
  type JumpPair,
  generateBoard,
} from "./logic";

export interface SnakesLevel extends Board {
  name: string;
  style: BoardStyleKey;
  /** Roll count for a "clean" clear. */
  targetRolls: number;
  /** Multiplier applied to the bot think delay. */
  aiDelayMul: number;
  endless?: boolean;
  seed?: number;
}

interface LegacyLevel {
  id: number;
  name: string;
  style: string;
  ladders: number[][];
  snakes: number[][];
  targetRolls: number;
  aiDelayMul: number;
}

export const CAMPAIGN_LEVELS = 100;

/* Ported verbatim from the LEVELS table in Gaming/snakes-and-ladders.js. */
const LEGACY_LEVELS: readonly LegacyLevel[] = [
  { id: 1, name: "First Steps", style: "climb", ladders: [[7, 35], [10, 28], [25, 43], [30, 47], [32, 65], [41, 71], [45, 77], [52, 81], [61, 83]], snakes: [[76, 39], [78, 54], [82, 60], [97, 56]], targetRolls: 18, aiDelayMul: 1.1 },
  { id: 2, name: "Easy Climb", style: "climb", ladders: [[12, 43], [22, 47], [23, 60], [28, 48], [44, 70], [52, 66], [56, 71], [61, 79], [63, 86]], snakes: [[32, 7], [58, 19], [81, 46], [92, 68]], targetRolls: 17, aiDelayMul: 1.1 },
  { id: 3, name: "Ladder Lane", style: "climb", ladders: [[6, 40], [12, 43], [19, 51], [35, 75], [50, 80], [54, 94], [55, 95], [58, 98], [64, 96]], snakes: [[37, 21], [74, 36], [85, 45], [91, 77]], targetRolls: 16, aiDelayMul: 1.1 },
  { id: 4, name: "Gentle Start", style: "climb", ladders: [[14, 47], [19, 35], [20, 42], [21, 43], [23, 52], [31, 69], [40, 72], [50, 68], [53, 89]], snakes: [[63, 48], [64, 38], [78, 51], [94, 60]], targetRolls: 15, aiDelayMul: 1.1 },
  { id: 5, name: "Warm Up", style: "climb", ladders: [[9, 41], [10, 49], [27, 43], [37, 62], [46, 85], [47, 78], [64, 79], [66, 95], [80, 97]], snakes: [[51, 19], [55, 32], [58, 25], [98, 75]], targetRolls: 14, aiDelayMul: 1.1 },
  { id: 6, name: "Step Up", style: "climb", ladders: [[5, 37], [19, 52], [33, 74], [40, 81], [44, 77], [47, 88], [59, 76], [62, 89], [67, 91]], snakes: [[27, 8], [56, 18], [57, 21], [75, 55]], targetRolls: 13, aiDelayMul: 1.1 },
  { id: 7, name: "Lucky Ladders", style: "climb", ladders: [[10, 42], [12, 26], [13, 48], [27, 69], [28, 46], [30, 63], [34, 52], [37, 62], [56, 87]], snakes: [[41, 16], [57, 38], [90, 66], [98, 84]], targetRolls: 12, aiDelayMul: 1.1 },
  { id: 8, name: "Bunny Hop", style: "climb", ladders: [[3, 41], [12, 34], [14, 36], [15, 51], [18, 44], [21, 59], [35, 77], [43, 57], [64, 83]], snakes: [[23, 7], [60, 20], [68, 27], [82, 58]], targetRolls: 11, aiDelayMul: 1.1 },
  { id: 9, name: "Smooth Ride", style: "climb", ladders: [[4, 21], [5, 29], [7, 37], [9, 34], [20, 50], [44, 78], [45, 84], [60, 85], [71, 98]], snakes: [[55, 14], [74, 54], [81, 61], [89, 47]], targetRolls: 10, aiDelayMul: 1.1 },
  { id: 10, name: "Open Road", style: "climb", ladders: [[2, 29], [4, 21], [24, 46], [25, 54], [26, 42], [37, 71], [44, 69], [50, 84], [51, 68]], snakes: [[75, 49], [76, 56], [88, 61], [92, 52]], targetRolls: 9, aiDelayMul: 1.1 },
  { id: 11, name: "Classic 1", style: "classic", ladders: [[30, 41], [35, 46], [38, 52], [40, 58], [44, 57], [55, 77]], snakes: [[47, 16], [48, 32], [56, 31], [65, 39], [83, 72], [92, 81], [98, 88]], targetRolls: 16, aiDelayMul: 1.05 },
  { id: 12, name: "Classic 2", style: "classic", ladders: [[5, 27], [10, 23], [21, 55], [44, 66], [58, 70], [71, 95]], snakes: [[35, 25], [48, 26], [60, 36], [62, 46], [83, 64], [84, 73], [87, 68]], targetRolls: 16, aiDelayMul: 1.05 },
  { id: 13, name: "Classic 3", style: "classic", ladders: [[14, 32], [15, 28], [16, 41], [39, 50], [46, 77], [67, 90]], snakes: [[34, 2], [37, 7], [48, 20], [53, 42], [61, 40], [73, 55], [85, 69]], targetRolls: 16, aiDelayMul: 1.05 },
  { id: 14, name: "Classic 4", style: "classic", ladders: [[2, 36], [12, 31], [24, 53], [27, 60], [43, 61], [57, 69]], snakes: [[25, 13], [30, 19], [50, 26], [52, 34], [80, 51], [87, 68], [95, 71]], targetRolls: 15, aiDelayMul: 1.05 },
  { id: 15, name: "Classic 5", style: "classic", ladders: [[18, 28], [35, 49], [37, 66], [41, 75], [48, 68], [61, 88]], snakes: [[22, 3], [33, 11], [42, 8], [71, 54], [72, 39], [77, 58], [97, 81]], targetRolls: 15, aiDelayMul: 1.05 },
  { id: 16, name: "Classic 6", style: "classic", ladders: [[24, 47], [27, 37], [30, 54], [34, 67], [57, 92], [69, 89]], snakes: [[32, 17], [39, 5], [44, 10], [70, 55], [73, 53], [83, 63], [85, 71]], targetRolls: 15, aiDelayMul: 1.05 },
  { id: 17, name: "Classic 7", style: "classic", ladders: [[15, 25], [34, 51], [35, 60], [55, 79], [66, 86], [69, 90]], snakes: [[27, 5], [36, 18], [37, 14], [71, 50], [73, 49], [84, 63], [94, 70]], targetRolls: 14, aiDelayMul: 1.05 },
  { id: 18, name: "Classic 8", style: "classic", ladders: [[23, 37], [34, 55], [35, 56], [57, 71], [64, 81], [72, 84]], snakes: [[40, 16], [44, 24], [49, 26], [74, 50], [82, 58], [93, 59], [96, 69]], targetRolls: 14, aiDelayMul: 1.05 },
  { id: 19, name: "Classic 9", style: "classic", ladders: [[6, 34], [30, 56], [37, 65], [48, 73], [74, 97], [78, 98]], snakes: [[24, 8], [54, 20], [67, 57], [70, 44], [88, 72], [90, 62], [96, 85]], targetRolls: 14, aiDelayMul: 1.05 },
  { id: 20, name: "Classic 10", style: "classic", ladders: [[8, 20], [14, 39], [24, 42], [28, 50], [57, 75], [65, 80]], snakes: [[30, 17], [35, 7], [36, 15], [55, 26], [73, 44], [85, 58], [92, 78]], targetRolls: 13, aiDelayMul: 1.05 },
  { id: 21, name: "Rush 1", style: "climb", ladders: [[13, 28], [17, 38], [27, 49], [44, 71], [52, 86], [58, 77], [62, 98], [64, 90], [75, 91]], snakes: [[21, 6], [42, 16], [88, 47], [94, 80]], targetRolls: 15, aiDelayMul: 1 },
  { id: 22, name: "Rush 2", style: "climb", ladders: [[5, 30], [11, 49], [21, 40], [28, 59], [32, 56], [34, 58], [36, 51], [46, 64], [60, 95]], snakes: [[68, 48], [70, 41], [83, 50], [89, 75]], targetRolls: 15, aiDelayMul: 1 },
  { id: 23, name: "Rush 3", style: "climb", ladders: [[5, 31], [19, 33], [22, 59], [27, 56], [32, 49], [35, 60], [51, 67], [66, 98], [77, 93]], snakes: [[34, 6], [82, 54], [88, 73], [95, 74]], targetRolls: 15, aiDelayMul: 1 },
  { id: 24, name: "Rush 4", style: "climb", ladders: [[11, 32], [14, 31], [24, 61], [37, 54], [38, 65], [40, 55], [41, 64], [42, 58], [43, 83]], snakes: [[84, 69], [95, 79], [96, 74], [97, 59]], targetRolls: 15, aiDelayMul: 1 },
  { id: 25, name: "Rush 5", style: "climb", ladders: [[7, 35], [12, 46], [15, 42], [27, 54], [29, 51], [30, 65], [31, 60], [53, 82], [66, 87]], snakes: [[32, 13], [33, 14], [40, 20], [50, 11]], targetRolls: 14, aiDelayMul: 1 },
  { id: 26, name: "Rush 6", style: "climb", ladders: [[4, 32], [8, 42], [12, 26], [14, 46], [16, 34], [17, 58], [18, 49], [24, 48], [51, 73]], snakes: [[29, 7], [59, 25], [86, 64], [91, 70]], targetRolls: 14, aiDelayMul: 1 },
  { id: 27, name: "Rush 7", style: "climb", ladders: [[4, 19], [5, 46], [29, 55], [31, 59], [35, 61], [38, 70], [49, 69], [57, 94], [75, 95]], snakes: [[23, 8], [48, 32], [53, 17], [64, 34]], targetRolls: 14, aiDelayMul: 1 },
  { id: 28, name: "Rush 8", style: "climb", ladders: [[5, 45], [14, 54], [18, 56], [39, 81], [43, 65], [51, 71], [55, 78], [57, 83], [67, 91]], snakes: [[44, 26], [52, 22], [59, 24], [85, 69]], targetRolls: 14, aiDelayMul: 1 },
  { id: 29, name: "Rush 9", style: "climb", ladders: [[2, 29], [3, 40], [7, 45], [28, 65], [33, 58], [36, 50], [37, 79], [42, 62], [47, 63]], snakes: [[53, 31], [56, 30], [59, 24], [61, 20]], targetRolls: 13, aiDelayMul: 1 },
  { id: 30, name: "Rush 10", style: "climb", ladders: [[2, 20], [10, 34], [14, 53], [23, 39], [46, 76], [54, 72], [62, 85], [74, 90], [77, 98]], snakes: [[28, 7], [55, 27], [65, 47], [86, 49]], targetRolls: 13, aiDelayMul: 1 },
  { id: 31, name: "Balance 1", style: "classic", ladders: [[3, 34], [14, 30], [19, 54], [50, 72], [66, 92], [68, 94]], snakes: [[36, 13], [38, 23], [39, 16], [47, 17], [57, 37], [58, 31], [75, 53]], targetRolls: 15, aiDelayMul: 1 },
  { id: 32, name: "Balance 2", style: "classic", ladders: [[2, 18], [7, 31], [23, 46], [32, 63], [59, 81], [64, 79]], snakes: [[44, 11], [54, 42], [60, 34], [65, 50], [77, 58], [85, 52], [86, 70]], targetRolls: 15, aiDelayMul: 1 },
  { id: 33, name: "Balance 3", style: "classic", ladders: [[15, 29], [22, 33], [38, 60], [40, 61], [71, 81], [80, 95]], snakes: [[23, 2], [41, 24], [50, 32], [56, 26], [75, 48], [78, 59], [98, 73]], targetRolls: 15, aiDelayMul: 1 },
  { id: 34, name: "Balance 4", style: "classic", ladders: [[7, 39], [11, 27], [29, 58], [65, 84], [73, 94], [77, 87]], snakes: [[35, 8], [49, 18], [70, 42], [80, 45], [85, 60], [95, 78], [99, 83]], targetRolls: 14, aiDelayMul: 1 },
  { id: 35, name: "Balance 5", style: "classic", ladders: [[10, 39], [14, 27], [24, 45], [30, 56], [51, 73], [52, 81]], snakes: [[37, 9], [38, 20], [42, 13], [43, 28], [46, 25], [58, 36], [83, 57]], targetRolls: 14, aiDelayMul: 1 },
  { id: 36, name: "Balance 6", style: "classic", ladders: [[25, 58], [28, 51], [38, 72], [61, 85], [63, 82], [78, 89]], snakes: [[19, 2], [37, 7], [39, 10], [65, 52], [66, 50], [73, 56], [75, 62]], targetRolls: 14, aiDelayMul: 1 },
  { id: 37, name: "Balance 7", style: "classic", ladders: [[2, 19], [18, 50], [32, 62], [39, 49], [53, 69], [56, 67]], snakes: [[36, 12], [38, 28], [43, 14], [61, 29], [89, 77], [90, 57], [98, 68]], targetRolls: 13, aiDelayMul: 1 },
  { id: 38, name: "Balance 8", style: "classic", ladders: [[11, 26], [23, 38], [46, 61], [56, 84], [60, 72], [78, 89]], snakes: [[25, 3], [45, 17], [52, 34], [54, 30], [67, 41], [77, 64], [94, 74]], targetRolls: 13, aiDelayMul: 1 },
  { id: 39, name: "Balance 9", style: "classic", ladders: [[15, 38], [17, 46], [27, 45], [29, 47], [37, 68], [52, 79]], snakes: [[19, 2], [31, 13], [33, 3], [40, 14], [55, 23], [69, 39], [85, 64]], targetRolls: 13, aiDelayMul: 1 },
  { id: 40, name: "Balance 10", style: "classic", ladders: [[27, 43], [30, 60], [40, 70], [48, 61], [56, 84], [57, 69]], snakes: [[13, 2], [26, 3], [37, 12], [53, 22], [75, 44], [81, 64], [92, 66]], targetRolls: 12, aiDelayMul: 1 },
  { id: 41, name: "Tricky 1", style: "classic", ladders: [[14, 37], [16, 48], [21, 38], [66, 85], [68, 91], [76, 97]], snakes: [[20, 6], [30, 3], [43, 24], [46, 32], [47, 35], [49, 31], [95, 65]], targetRolls: 14, aiDelayMul: 0.95 },
  { id: 42, name: "Tricky 2", style: "classic", ladders: [[10, 22], [17, 41], [37, 67], [47, 73], [64, 88], [72, 86]], snakes: [[30, 11], [31, 16], [42, 23], [43, 29], [70, 46], [76, 61], [89, 77]], targetRolls: 14, aiDelayMul: 0.95 },
  { id: 43, name: "Tricky 3", style: "classic", ladders: [[9, 40], [27, 42], [39, 63], [41, 69], [50, 61], [56, 87]], snakes: [[55, 28], [65, 38], [67, 36], [75, 44], [81, 52], [83, 49], [93, 80]], targetRolls: 14, aiDelayMul: 0.95 },
  { id: 44, name: "Tricky 4", style: "classic", ladders: [[2, 20], [17, 52], [21, 41], [55, 73], [62, 85], [65, 95]], snakes: [[33, 8], [38, 11], [40, 13], [56, 23], [59, 32], [71, 39], [82, 48]], targetRolls: 13, aiDelayMul: 0.95 },
  { id: 45, name: "Tricky 5", style: "classic", ladders: [[3, 27], [11, 29], [42, 56], [54, 80], [58, 93], [65, 97]], snakes: [[32, 14], [38, 12], [48, 30], [50, 28], [84, 52], [86, 71], [90, 77]], targetRolls: 13, aiDelayMul: 0.95 },
  { id: 46, name: "Tricky 6", style: "classic", ladders: [[5, 18], [38, 72], [41, 66], [44, 55], [56, 70], [68, 89]], snakes: [[28, 3], [37, 17], [39, 8], [48, 20], [64, 42], [75, 61], [98, 69]], targetRolls: 13, aiDelayMul: 0.95 },
  { id: 47, name: "Tricky 7", style: "classic", ladders: [[2, 30], [4, 25], [27, 42], [45, 62], [48, 59], [51, 76]], snakes: [[26, 8], [43, 17], [49, 31], [53, 33], [54, 41], [84, 70], [94, 82]], targetRolls: 12, aiDelayMul: 0.95 },
  { id: 48, name: "Tricky 8", style: "classic", ladders: [[3, 33], [18, 49], [25, 37], [30, 42], [51, 74], [66, 77]], snakes: [[28, 12], [35, 13], [40, 22], [43, 15], [87, 64], [91, 80], [92, 67]], targetRolls: 12, aiDelayMul: 0.95 },
  { id: 49, name: "Tricky 9", style: "classic", ladders: [[2, 28], [6, 38], [9, 35], [21, 41], [53, 88], [58, 74]], snakes: [[16, 3], [24, 14], [31, 17], [66, 32], [68, 51], [89, 56], [92, 63]], targetRolls: 12, aiDelayMul: 0.95 },
  { id: 50, name: "Tricky 10", style: "classic", ladders: [[10, 24], [11, 38], [13, 47], [35, 55], [69, 90], [77, 87]], snakes: [[43, 32], [51, 16], [53, 28], [63, 52], [78, 46], [82, 58], [98, 70]], targetRolls: 11, aiDelayMul: 0.95 },
  { id: 51, name: "Venom 1", style: "venom", ladders: [[6, 17], [9, 34], [48, 71], [54, 76]], snakes: [[24, 8], [27, 13], [32, 15], [41, 14], [43, 11], [57, 20], [70, 37], [94, 59], [99, 66]], targetRolls: 16, aiDelayMul: 0.95 },
  { id: 52, name: "Venom 2", style: "venom", ladders: [[12, 32], [31, 54], [52, 73], [62, 82]], snakes: [[24, 3], [35, 2], [36, 13], [39, 25], [41, 6], [57, 26], [72, 46], [77, 42], [78, 68]], targetRolls: 16, aiDelayMul: 0.95 },
  { id: 53, name: "Venom 3", style: "venom", ladders: [[8, 36], [10, 23], [16, 40], [65, 82]], snakes: [[29, 19], [42, 22], [57, 30], [60, 43], [66, 28], [76, 47], [79, 41], [93, 61], [98, 72]], targetRolls: 16, aiDelayMul: 0.95 },
  { id: 54, name: "Venom 4", style: "venom", ladders: [[10, 37], [19, 43], [24, 58], [57, 94]], snakes: [[28, 6], [30, 15], [52, 32], [65, 42], [75, 39], [82, 63], [84, 47], [96, 64], [99, 78]], targetRolls: 16, aiDelayMul: 0.95 },
  { id: 55, name: "Venom 5", style: "venom", ladders: [[24, 57], [63, 82], [64, 93], [88, 98]], snakes: [[27, 3], [38, 2], [43, 32], [44, 28], [52, 17], [60, 26], [70, 36], [76, 62], [89, 69]], targetRolls: 15, aiDelayMul: 0.95 },
  { id: 56, name: "Venom 6", style: "venom", ladders: [[23, 37], [42, 70], [57, 87], [58, 74]], snakes: [[26, 8], [30, 17], [32, 22], [54, 19], [71, 34], [78, 64], [83, 52], [91, 53], [93, 56]], targetRolls: 15, aiDelayMul: 0.95 },
  { id: 57, name: "Venom 7", style: "venom", ladders: [[2, 14], [25, 50], [43, 62], [54, 69]], snakes: [[31, 19], [32, 5], [34, 7], [45, 28], [67, 36], [75, 41], [84, 61], [93, 64], [95, 63]], targetRolls: 15, aiDelayMul: 0.95 },
  { id: 58, name: "Venom 8", style: "venom", ladders: [[11, 33], [59, 97], [66, 86], [77, 98]], snakes: [[17, 6], [20, 7], [36, 9], [42, 31], [57, 44], [63, 26], [72, 58], [73, 62], [74, 38]], targetRolls: 15, aiDelayMul: 0.95 },
  { id: 59, name: "Venom 9", style: "venom", ladders: [[3, 18], [17, 49], [32, 68], [53, 80]], snakes: [[23, 4], [35, 5], [38, 7], [39, 12], [52, 30], [67, 45], [75, 37], [77, 66], [94, 71]], targetRolls: 14, aiDelayMul: 0.95 },
  { id: 60, name: "Venom 10", style: "venom", ladders: [[6, 39], [10, 44], [13, 48], [59, 89]], snakes: [[43, 31], [45, 28], [50, 20], [54, 17], [57, 21], [68, 40], [93, 70], [94, 67], [95, 72]], targetRolls: 14, aiDelayMul: 0.95 },
  { id: 61, name: "Chaos 1", style: "chaos", ladders: [[3, 30], [7, 61], [13, 55], [26, 51], [34, 80], [44, 70], [47, 65], [74, 91]], snakes: [[29, 4], [46, 5], [50, 39], [71, 32], [83, 59], [84, 64], [92, 75], [94, 69]], targetRolls: 15, aiDelayMul: 0.9 },
  { id: 62, name: "Chaos 2", style: "chaos", ladders: [[2, 10], [3, 16], [4, 30], [15, 69], [18, 71], [23, 46], [26, 80], [53, 70]], snakes: [[27, 14], [42, 9], [44, 19], [66, 38], [76, 52], [78, 43], [81, 60], [98, 83]], targetRolls: 15, aiDelayMul: 0.9 },
  { id: 63, name: "Chaos 3", style: "chaos", ladders: [[10, 62], [14, 32], [17, 64], [22, 61], [24, 57], [39, 74], [43, 78], [53, 75]], snakes: [[20, 2], [54, 37], [73, 34], [79, 31], [87, 48], [89, 50], [91, 52], [95, 49]], targetRolls: 15, aiDelayMul: 0.9 },
  { id: 64, name: "Chaos 4", style: "chaos", ladders: [[9, 25], [20, 74], [29, 83], [34, 70], [41, 62], [51, 90], [64, 92], [84, 93]], snakes: [[36, 15], [46, 11], [48, 35], [53, 31], [60, 23], [63, 27], [82, 66], [98, 57]], targetRolls: 14, aiDelayMul: 0.9 },
  { id: 65, name: "Chaos 5", style: "chaos", ladders: [[6, 58], [7, 52], [9, 57], [15, 54], [33, 88], [34, 67], [38, 77], [74, 89]], snakes: [[60, 50], [62, 17], [73, 22], [75, 46], [78, 68], [80, 64], [86, 41], [99, 51]], targetRolls: 14, aiDelayMul: 0.9 },
  { id: 66, name: "Chaos 6", style: "chaos", ladders: [[3, 12], [4, 37], [7, 26], [29, 55], [48, 60], [61, 83], [68, 97], [70, 84]], snakes: [[30, 5], [34, 18], [51, 6], [58, 28], [59, 13], [75, 24], [88, 74], [96, 79]], targetRolls: 14, aiDelayMul: 0.9 },
  { id: 67, name: "Chaos 7", style: "chaos", ladders: [[6, 25], [23, 61], [28, 71], [32, 55], [39, 73], [49, 68], [60, 78], [64, 83]], snakes: [[30, 4], [44, 22], [59, 51], [62, 36], [70, 37], [72, 17], [90, 56], [96, 69]], targetRolls: 13, aiDelayMul: 0.9 },
  { id: 68, name: "Chaos 8", style: "chaos", ladders: [[7, 54], [36, 60], [38, 69], [42, 73], [45, 66], [52, 83], [56, 96], [57, 81]], snakes: [[27, 18], [34, 21], [44, 13], [49, 24], [55, 26], [74, 62], [94, 82], [95, 64]], targetRolls: 13, aiDelayMul: 0.9 },
  { id: 69, name: "Chaos 9", style: "chaos", ladders: [[19, 52], [21, 58], [24, 78], [36, 71], [45, 80], [49, 70], [54, 96], [81, 93]], snakes: [[11, 2], [34, 16], [64, 39], [69, 31], [72, 23], [73, 65], [76, 68], [84, 44]], targetRolls: 13, aiDelayMul: 0.9 },
  { id: 70, name: "Chaos 10", style: "chaos", ladders: [[19, 67], [24, 33], [34, 69], [37, 82], [45, 95], [47, 91], [60, 98], [71, 88]], snakes: [[11, 3], [43, 16], [46, 25], [58, 5], [75, 63], [78, 52], [89, 74], [92, 55]], targetRolls: 12, aiDelayMul: 0.9 },
  { id: 71, name: "Giant 1", style: "giants", ladders: [[17, 86], [20, 76], [26, 77], [33, 96], [40, 75]], snakes: [[60, 16], [69, 27], [78, 24], [95, 38], [98, 53]], targetRolls: 14, aiDelayMul: 0.9 },
  { id: 72, name: "Giant 2", style: "giants", ladders: [[17, 78], [23, 62], [27, 64], [33, 83], [35, 85]], snakes: [[63, 8], [79, 19], [82, 41], [91, 61], [99, 44]], targetRolls: 14, aiDelayMul: 0.9 },
  { id: 73, name: "Giant 3", style: "giants", ladders: [[10, 44], [14, 46], [26, 60], [29, 59], [31, 82]], snakes: [[62, 17], [67, 36], [68, 8], [70, 38], [83, 53]], targetRolls: 14, aiDelayMul: 0.9 },
  { id: 74, name: "Giant 4", style: "giants", ladders: [[26, 93], [27, 75], [30, 85], [43, 87], [54, 91]], snakes: [[49, 11], [57, 13], [66, 2], [67, 33], [80, 17]], targetRolls: 13, aiDelayMul: 0.9 },
  { id: 75, name: "Giant 5", style: "giants", ladders: [[13, 81], [20, 70], [22, 88], [40, 91], [45, 86]], snakes: [[75, 44], [77, 12], [83, 16], [89, 57], [90, 26]], targetRolls: 13, aiDelayMul: 0.9 },
  { id: 76, name: "Giant 6", style: "giants", ladders: [[2, 34], [15, 75], [24, 88], [36, 68], [52, 94]], snakes: [[43, 9], [58, 13], [72, 18], [89, 53], [97, 50]], targetRolls: 13, aiDelayMul: 0.9 },
  { id: 77, name: "Giant 7", style: "giants", ladders: [[16, 56], [22, 64], [32, 75], [42, 72], [53, 86]], snakes: [[50, 19], [63, 21], [81, 47], [82, 35], [99, 31]], targetRolls: 12, aiDelayMul: 0.9 },
  { id: 78, name: "Giant 8", style: "giants", ladders: [[15, 81], [16, 58], [26, 77], [27, 85], [31, 83]], snakes: [[50, 19], [70, 36], [82, 49], [92, 37], [94, 43]], targetRolls: 12, aiDelayMul: 0.9 },
  { id: 79, name: "Giant 9", style: "giants", ladders: [[5, 59], [10, 77], [14, 65], [40, 92], [41, 79]], snakes: [[83, 18], [88, 25], [89, 39], [95, 61], [97, 56]], targetRolls: 12, aiDelayMul: 0.9 },
  { id: 80, name: "Giant 10", style: "giants", ladders: [[5, 35], [11, 76], [12, 82], [14, 57], [26, 73]], snakes: [[45, 10], [51, 6], [60, 13], [90, 48], [97, 66]], targetRolls: 11, aiDelayMul: 0.9 },
  { id: 81, name: "Hard 1", style: "venom", ladders: [[16, 37], [35, 47], [36, 61], [38, 73]], snakes: [[30, 12], [42, 15], [68, 52], [84, 71], [85, 67], [86, 66], [92, 65], [93, 62], [94, 69]], targetRolls: 14, aiDelayMul: 0.85 },
  { id: 82, name: "Hard 2", style: "chaos", ladders: [[25, 76], [35, 44], [40, 64], [41, 79], [48, 63], [49, 57], [53, 91], [78, 98]], snakes: [[31, 9], [33, 24], [38, 16], [62, 27], [71, 51], [81, 70], [92, 54], [93, 80]], targetRolls: 14, aiDelayMul: 0.85 },
  { id: 83, name: "Hard 3", style: "venom", ladders: [[6, 23], [8, 39], [38, 68], [47, 65]], snakes: [[35, 18], [55, 40], [64, 31], [85, 56], [91, 76], [92, 81], [93, 73], [96, 79], [97, 69]], targetRolls: 14, aiDelayMul: 0.85 },
  { id: 84, name: "Hard 4", style: "chaos", ladders: [[14, 41], [16, 65], [28, 62], [29, 50], [43, 98], [54, 88], [60, 90], [70, 79]], snakes: [[33, 13], [37, 11], [42, 21], [46, 38], [67, 45], [69, 57], [89, 61], [96, 52]], targetRolls: 14, aiDelayMul: 0.85 },
  { id: 85, name: "Hard 5", style: "venom", ladders: [[23, 38], [27, 55], [33, 43], [66, 88]], snakes: [[32, 22], [36, 6], [37, 2], [49, 17], [73, 54], [76, 59], [81, 56], [93, 83], [97, 79]], targetRolls: 13, aiDelayMul: 0.85 },
  { id: 86, name: "Hard 6", style: "chaos", ladders: [[6, 47], [8, 53], [15, 62], [35, 87], [38, 69], [49, 68], [67, 89], [75, 88]], snakes: [[43, 31], [45, 21], [70, 51], [73, 36], [76, 27], [77, 57], [78, 33], [82, 55]], targetRolls: 13, aiDelayMul: 0.85 },
  { id: 87, name: "Hard 7", style: "venom", ladders: [[10, 33], [15, 49], [23, 51], [37, 61]], snakes: [[24, 5], [26, 14], [55, 36], [57, 29], [60, 38], [66, 45], [70, 42], [89, 71], [93, 76]], targetRolls: 13, aiDelayMul: 0.85 },
  { id: 88, name: "Hard 8", style: "chaos", ladders: [[3, 35], [4, 20], [12, 50], [18, 63], [37, 80], [55, 75], [66, 86], [70, 89]], snakes: [[40, 7], [56, 30], [62, 42], [64, 21], [69, 17], [76, 22], [79, 67], [95, 57]], targetRolls: 13, aiDelayMul: 0.85 },
  { id: 89, name: "Hard 9", style: "venom", ladders: [[3, 38], [11, 47], [13, 33], [57, 76]], snakes: [[23, 10], [61, 25], [62, 42], [73, 40], [84, 50], [85, 55], [88, 64], [91, 67], [98, 82]], targetRolls: 12, aiDelayMul: 0.85 },
  { id: 90, name: "Hard 10", style: "chaos", ladders: [[5, 17], [13, 58], [15, 29], [36, 68], [40, 77], [46, 78], [49, 59], [61, 96]], snakes: [[23, 4], [26, 11], [27, 6], [38, 2], [39, 7], [64, 16], [85, 66], [87, 70]], targetRolls: 12, aiDelayMul: 0.85 },
  { id: 91, name: "Gauntlet 1", style: "chaos", ladders: [[6, 46], [9, 31], [15, 36], [16, 62], [23, 48], [24, 57], [38, 90], [72, 81]], snakes: [[47, 3], [52, 18], [61, 34], [69, 37], [71, 55], [84, 74], [93, 85], [95, 78]], targetRolls: 13, aiDelayMul: 0.8 },
  { id: 92, name: "Gauntlet 2", style: "chaos", ladders: [[3, 25], [4, 16], [11, 58], [28, 47], [32, 84], [50, 74], [54, 69], [71, 88]], snakes: [[27, 2], [39, 12], [40, 7], [41, 23], [56, 46], [61, 9], [68, 20], [70, 62]], targetRolls: 13, aiDelayMul: 0.8 },
  { id: 93, name: "Gauntlet 3", style: "chaos", ladders: [[13, 46], [16, 59], [17, 72], [27, 42], [40, 49], [48, 58], [57, 69], [63, 93]], snakes: [[19, 2], [62, 24], [64, 43], [70, 39], [80, 31], [81, 47], [82, 29], [99, 61]], targetRolls: 13, aiDelayMul: 0.8 },
  { id: 94, name: "Gauntlet 4", style: "chaos", ladders: [[12, 33], [26, 66], [27, 77], [28, 36], [37, 62], [54, 76], [65, 84], [70, 87]], snakes: [[32, 22], [39, 31], [49, 9], [61, 16], [78, 51], [82, 52], [88, 41], [98, 69]], targetRolls: 13, aiDelayMul: 0.8 },
  { id: 95, name: "Gauntlet 5", style: "chaos", ladders: [[10, 39], [19, 41], [23, 75], [27, 76], [29, 59], [38, 53], [49, 78], [61, 97]], snakes: [[24, 11], [28, 6], [60, 9], [65, 43], [79, 36], [84, 68], [88, 66], [89, 71]], targetRolls: 12, aiDelayMul: 0.8 },
  { id: 96, name: "Gauntlet 6", style: "giants", ladders: [[2, 35], [5, 65], [9, 55], [32, 93], [49, 96]], snakes: [[52, 19], [68, 38], [71, 10], [83, 22], [85, 53]], targetRolls: 12, aiDelayMul: 0.8 },
  { id: 97, name: "Gauntlet 7", style: "giants", ladders: [[3, 33], [16, 62], [36, 92], [38, 71], [49, 88]], snakes: [[48, 9], [72, 17], [80, 12], [85, 41], [93, 40]], targetRolls: 12, aiDelayMul: 0.8 },
  { id: 98, name: "Gauntlet 8", style: "giants", ladders: [[14, 50], [19, 85], [32, 97], [36, 69], [43, 91]], snakes: [[33, 2], [48, 17], [63, 31], [81, 28], [96, 65]], targetRolls: 12, aiDelayMul: 0.8 },
  { id: 99, name: "Gauntlet 9", style: "giants", ladders: [[8, 69], [10, 56], [11, 70], [13, 77], [23, 57]], snakes: [[59, 18], [68, 34], [72, 20], [85, 37], [91, 44]], targetRolls: 11, aiDelayMul: 0.8 },
  { id: 100, name: "Final Board", style: "giants", ladders: [[9, 48], [12, 51], [20, 65], [22, 59], [35, 68]], snakes: [[43, 10], [44, 13], [55, 4], [61, 14], [62, 7]], targetRolls: 11, aiDelayMul: 0.8 },
];

function toStyle(value: string): BoardStyleKey {
  for (const key of BOARD_STYLE_KEYS) if (key === value) return key;
  return "classic";
}

function toPair(pair: readonly number[]): JumpPair {
  const [from = 1, to = 1] = pair;
  return { from, to };
}

function toLevel(entry: LegacyLevel): SnakesLevel {
  return {
    name: entry.name,
    style: toStyle(entry.style),
    ladders: entry.ladders.map(toPair),
    snakes: entry.snakes.map(toPair),
    targetRolls: entry.targetRolls,
    aiDelayMul: entry.aiDelayMul,
  };
}

/** Target roll count for the endless curve (legacy levelTargetRolls). */
export function targetRollsFor(index: number): number {
  const n = Math.max(1, Math.floor(index));
  if (n <= 20) return 16;
  if (n <= 50) return 14;
  if (n <= 100) return 12;
  return Math.max(9, 13 - Math.floor((n - 101) / 40));
}

/** Bot think multiplier for the endless curve (legacy levelAiDelayMul). */
export function aiDelayMultiplierFor(index: number): number {
  const n = Math.max(1, Math.floor(index));
  if (n <= 20) return 1.05;
  if (n <= 50) return 1;
  if (n <= 100) return 0.9;
  return Math.max(0.7, 0.9 - ((n - 101) % 50) * 0.004);
}

/** Insertion-order style cycle used by endless levels (legacy endlessStyleFor). */
export function styleFor(index: number): BoardStyleKey {
  const offset = Math.max(0, Math.floor(index) - 101);
  return BOARD_STYLE_KEYS[offset % BOARD_STYLE_KEYS.length] ?? "classic";
}

function difficultyFor(index: number): number {
  return Math.min(10, Math.max(1, 1 + Math.floor((index - 1) / 10)));
}

function generateEndless(index: number): SnakesLevel {
  const style = styleFor(index);
  const seed = ((index * 2654435761) ^ 0xa5f00d) >>> 0;
  const board = generateBoard(seed, style);
  return {
    name: `Endless ${index - CAMPAIGN_LEVELS}`,
    style,
    ladders: board.ladders,
    snakes: board.snakes,
    targetRolls: targetRollsFor(index),
    aiDelayMul: aiDelayMultiplierFor(index),
    endless: true,
    seed,
  };
}

export const snakesCampaign: LevelCampaign<SnakesLevel> = {
  gameId: "snakes-and-ladders",
  levels: staticLevels("snakes-and-ladders", LEGACY_LEVELS.map(toLevel), {
    difficulty: difficultyFor,
  }),
  generate(index) {
    return {
      id: `snakes-and-ladders-${index}`,
      index,
      difficulty: 10,
      data: generateEndless(index),
    };
  },
};

export function levelConfig(index: number): SnakesLevel {
  return getLevel(snakesCampaign, index).data;
}

export function levelLabel(index: number): string {
  return index > CAMPAIGN_LEVELS ? `E${index - CAMPAIGN_LEVELS}` : `${index}/${CAMPAIGN_LEVELS}`;
}
