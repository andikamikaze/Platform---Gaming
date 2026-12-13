/*
 * Campaign data for Alphabet Match. Levels 1-100 are the handcrafted
 * letter sets ported from Gaming/alphabet-match.js; 101+ reuses the legacy
 * deterministic endless generator.
 */
import { getLevel, staticLevels } from "../../engine/levels/campaign";
import type { LevelCampaign } from "../../engine/levels/types";
import {
  CAMPAIGN_LEVELS,
  type AlphabetMatchLevel,
  difficultyFor,
  generateEndlessLevel,
} from "./logic";

/* Ported verbatim from Gaming/alphabet-match.js (100 handcrafted levels). */
const LEGACY_LEVELS: readonly AlphabetMatchLevel[] = [
  { letters: "AB" }, // 1  intro: 2 familiar letters
  { letters: "CD" }, // 2
  { letters: "EF" }, // 3
  { letters: "GH" }, // 4
  { letters: "IJ" }, // 5
  { letters: "KL" }, // 6
  { letters: "MN" }, // 7
  { letters: "OP" }, // 8
  { letters: "QR" }, // 9
  { letters: "ST" }, // 10
  { letters: "UV" }, // 11
  { letters: "WX" }, // 12
  { letters: "YZ" }, // 13 end of alphabet pairs
  { letters: "ACE" }, // 14 3-pair sets begin (spaced)
  { letters: "BDF" }, // 15
  { letters: "GHI" }, // 16
  { letters: "JKL" }, // 17
  { letters: "MNO" }, // 18
  { letters: "PQR" }, // 19
  { letters: "STU" }, // 20
  { letters: "VWX" }, // 21
  { letters: "YZA" }, // 22 wrap-around
  { letters: "CFL" }, // 23 mixed
  { letters: "DIO" }, // 24
  { letters: "EHR" }, // 25
  { letters: "KNT" }, // 26
  { letters: "MPU" }, // 27
  { letters: "QSW" }, // 28
  { letters: "BGJ" }, // 29
  { letters: "AXY" }, // 30
  { letters: "ABCD" }, // 31 4-pair sets begin
  { letters: "EFGH" }, // 32
  { letters: "IJKL" }, // 33
  { letters: "MNOP" }, // 34
  { letters: "QRST" }, // 35
  { letters: "UVWX" }, // 36
  { letters: "YZAB" }, // 37
  { letters: "CDEF" }, // 38
  { letters: "GHIJ" }, // 39
  { letters: "KLMN" }, // 40
  { letters: "OPQR" }, // 41
  { letters: "STUV" }, // 42
  { letters: "WXYZ" }, // 43
  { letters: "AEIM" }, // 44 spaced mix
  { letters: "BFJN" }, // 45
  { letters: "CGKO" }, // 46
  { letters: "DHLP" }, // 47
  { letters: "QTXZ" }, // 48
  { letters: "RSUY" }, // 49
  { letters: "AJKW" }, // 50
  { letters: "ABCDE" }, // 51 5-pair sets begin
  { letters: "FGHIJ" }, // 52
  { letters: "KLMNO" }, // 53
  { letters: "PQRST" }, // 54
  { letters: "UVWXY" }, // 55
  { letters: "ZABCD" }, // 56
  { letters: "EFGHK" }, // 57
  { letters: "IJLMN" }, // 58
  { letters: "OPQRV" }, // 59
  { letters: "STUWX" }, // 60
  { letters: "ACFHO" }, // 61 mixed
  { letters: "BDGIQ" }, // 62
  { letters: "EJLRT" }, // 63
  { letters: "KMPSU" }, // 64
  { letters: "NVWYZ" }, // 65
  { letters: "AHMUX" }, // 66
  { letters: "BINSY" }, // 67
  { letters: "CJOTZ" }, // 68
  { letters: "DEKPW" }, // 69
  { letters: "FGLQR" }, // 70
  { letters: "ABCDEF" }, // 71 6-pair sets begin
  { letters: "GHIJKL" }, // 72
  { letters: "MNOPQR" }, // 73
  { letters: "STUVWX" }, // 74
  { letters: "YZABCD" }, // 75
  { letters: "EFGHIJ" }, // 76
  { letters: "KLMNOP" }, // 77
  { letters: "QRSTUV" }, // 78
  { letters: "WXYZAB" }, // 79
  { letters: "CDEFGH" }, // 80
  { letters: "AEGIKM" }, // 81 spaced mix
  { letters: "BFHJLN" }, // 82
  { letters: "CGKOSW" }, // 83
  { letters: "DHLPVX" }, // 84
  { letters: "EIMQTY" }, // 85
  { letters: "FJNRUZ" }, // 86
  { letters: "ADGJMP" }, // 87
  { letters: "BEHKNS" }, // 88
  { letters: "CFILOR" }, // 89
  { letters: "QTUVWZ" }, // 90
  { letters: "ABCDEFG" }, // 91 7-pair sets
  { letters: "HIJKLMN" }, // 92
  { letters: "OPQRSTU" }, // 93
  { letters: "VWXYZAB" }, // 94
  { letters: "CDEFGHI" }, // 95
  { letters: "ABCDEFGH" }, // 96 8-pair sets (finale)
  { letters: "IJKLMNOP" }, // 97
  { letters: "QRSTUVWX" }, // 98
  { letters: "YZABCDEF" }, // 99
  { letters: "ADGJMQTW" }, // 100 mixed 8-pair finale
];

export const alphabetMatchCampaign: LevelCampaign<AlphabetMatchLevel> = {
  gameId: "alphabet-match",
  levels: staticLevels("alphabet-match", LEGACY_LEVELS, {
    difficulty: (index) => {
      const level = LEGACY_LEVELS[index - 1];
      return level ? difficultyFor(level) : undefined;
    },
  }),
  generate(index) {
    const levelNumber = Math.max(
      CAMPAIGN_LEVELS + 1,
      Math.floor(Number.isFinite(index) ? index : CAMPAIGN_LEVELS + 1),
    );
    const data = generateEndlessLevel(levelNumber);
    return {
      id: `alphabet-match-${String(levelNumber).padStart(3, "0")}`,
      index: levelNumber,
      difficulty: difficultyFor(data),
      data,
    };
  },
};

/** Level payload for a 1-based campaign index (static or generated). */
export function levelConfig(index: number): AlphabetMatchLevel {
  return getLevel(alphabetMatchCampaign, index).data;
}
