/*
 * Wordle campaign: the 100 handcrafted levels from Gaming/wordle.js followed
 * by the legacy deterministic endless generator for level 101+.
 */
import { getLevel, staticLevels } from "../../engine/levels/campaign";
import type { LevelCampaign, LevelEnvelope, LevelProblem, LevelValidator } from "../../engine/levels/types";
import { BASE_TRIES, MAX_TRIES, WORD_LENGTH, WORDS, createRng, isDictionaryWord } from "./logic";

/** Everything a Wordle level needs to be replayed deterministically. */
export interface WordleLevelData {
  /** Five uppercase letters. */
  answer: string;
  clue: string;
  /** Guesses allowed before the level fails. */
  tries: number;
  endless?: boolean;
}

/* Ported verbatim from Gaming/wordle.js (100 handcrafted levels, in order). */
const LEGACY_LEVELS: readonly WordleLevelData[] = [
  { answer: "APPLE", clue: "Buah renyah, sering merah atau hijau", tries: 6 },
  { answer: "HOUSE", clue: "Tempat orang tinggal", tries: 6 },
  { answer: "HAPPY", clue: "Perasaan senang dan gembira", tries: 6 },
  { answer: "MUSIC", clue: "Nada dan lagu yang enak didengar", tries: 6 },
  { answer: "LIGHT", clue: "Lawan dari gelap; menerangi ruangan", tries: 6 },
  { answer: "BREAD", clue: "Makanan dari tepung yang dipanggang", tries: 6 },
  { answer: "GREEN", clue: "Warna rumput dan daun", tries: 6 },
  { answer: "RIVER", clue: "Aliran air besar menuju laut", tries: 6 },
  { answer: "DANCE", clue: "Gerakan tubuh mengikuti irama", tries: 6 },
  { answer: "LAUGH", clue: "Suara saat sesuatu terasa lucu", tries: 6 },
  { answer: "CHAIR", clue: "Perabot untuk duduk", tries: 6 },
  { answer: "CLOCK", clue: "Alat penunjuk waktu di dinding", tries: 6 },
  { answer: "CLOUD", clue: "Gumpalan putih di langit", tries: 6 },
  { answer: "HEART", clue: "Organ yang memompa darah", tries: 6 },
  { answer: "MONEY", clue: "Alat tukar untuk membeli barang", tries: 6 },
  { answer: "NIGHT", clue: "Waktu setelah matahari terbenam", tries: 6 },
  { answer: "OCEAN", clue: "Lautan yang sangat luas", tries: 6 },
  { answer: "PIZZA", clue: "Makanan bundar dengan topping keju", tries: 6 },
  { answer: "QUEEN", clue: "Ratu; pasangan raja", tries: 6 },
  { answer: "BEACH", clue: "Tepi laut berpasir", tries: 6 },
  { answer: "FRUIT", clue: "Makanan manis dari tanaman", tries: 6 },
  { answer: "GRAPE", clue: "Buah kecil yang tumbuh bergerombol", tries: 6 },
  { answer: "LEMON", clue: "Buah kuning yang rasanya asam", tries: 6 },
  { answer: "MANGO", clue: "Buah tropis manis berwarna kuning", tries: 6 },
  { answer: "PEACH", clue: "Buah lembut berkulit berbulu halus", tries: 6 },
  { answer: "HONEY", clue: "Cairan manis dari lebah", tries: 6 },
  { answer: "HORSE", clue: "Hewan tunggangan berkaki empat", tries: 6 },
  { answer: "MOUSE", clue: "Hewan pengerat kecil", tries: 6 },
  { answer: "PANDA", clue: "Beruang hitam putih pemakan bambu", tries: 6 },
  { answer: "EAGLE", clue: "Burung pemangsa yang terbang tinggi", tries: 6 },
  { answer: "PIANO", clue: "Alat musik dengan tuts hitam putih", tries: 6 },
  { answer: "HOTEL", clue: "Tempat menginap saat bepergian", tries: 6 },
  { answer: "PLANT", clue: "Makhluk hidup hijau yang tumbuh di tanah", tries: 6 },
  { answer: "PLATE", clue: "Piring untuk menyajikan makanan", tries: 6 },
  { answer: "CROWN", clue: "Hiasan kepala seorang raja atau ratu", tries: 6 },
  { answer: "FLAME", clue: "Nyala api", tries: 6 },
  { answer: "GLASS", clue: "Bahan bening; juga gelas minum", tries: 6 },
  { answer: "BRICK", clue: "Batu bata untuk membangun dinding", tries: 6 },
  { answer: "CABIN", clue: "Rumah kecil dari kayu", tries: 6 },
  { answer: "BENCH", clue: "Bangku panjang di taman", tries: 6 },
  { answer: "BEGIN", clue: "Mulai melakukan sesuatu", tries: 6 },
  { answer: "BRING", clue: "Membawa sesuatu ke suatu tempat", tries: 6 },
  { answer: "BUILD", clue: "Membangun atau membuat struktur", tries: 6 },
  { answer: "CARRY", clue: "Membawa dengan tangan atau punggung", tries: 6 },
  { answer: "CATCH", clue: "Menangkap sesuatu yang bergerak", tries: 6 },
  { answer: "CLEAN", clue: "Bersih; tidak kotor", tries: 6 },
  { answer: "CLIMB", clue: "Naik ke atas dengan tangan dan kaki", tries: 6 },
  { answer: "COUNT", clue: "Menghitung jumlah", tries: 6 },
  { answer: "DRIVE", clue: "Mengemudi kendaraan", tries: 6 },
  { answer: "ENJOY", clue: "Menikmati sesuatu dengan senang", tries: 6 },
  { answer: "BRAVE", clue: "Berani menghadapi bahaya", tries: 6 },
  { answer: "DIARY", clue: "Buku harian untuk menulis cerita pribadi", tries: 6 },
  { answer: "EARTH", clue: "Planet tempat kita hidup", tries: 6 },
  { answer: "FIELD", clue: "Lahan terbuka luas, sering untuk bertani", tries: 6 },
  { answer: "FRESH", clue: "Segar; baru", tries: 6 },
  { answer: "GIANT", clue: "Sangat besar; raksasa", tries: 6 },
  { answer: "GRAND", clue: "Megah dan besar", tries: 6 },
  { answer: "GUARD", clue: "Penjaga; melindungi", tries: 6 },
  { answer: "MAGIC", clue: "Sihir; keajaiban", tries: 6 },
  { answer: "NOBLE", clue: "Mulia; bangsawan", tries: 6 },
  { answer: "ANGEL", clue: "Makhluk surgawi bersayap", tries: 6 },
  { answer: "BEAST", clue: "Hewan buas; makhluk besar", tries: 6 },
  { answer: "BRAIN", clue: "Organ berpikir di kepala", tries: 6 },
  { answer: "CHESS", clue: "Permainan papan strategi hitam putih", tries: 6 },
  { answer: "COAST", clue: "Garis pantai", tries: 6 },
  { answer: "CRANE", clue: "Burung berleher panjang; juga alat angkat", tries: 6 },
  { answer: "DRIFT", clue: "Hanyut terbawa arus", tries: 6 },
  { answer: "CRASH", clue: "Tabrakan keras yang tiba-tiba", tries: 6 },
  { answer: "GHOST", clue: "Hantu; roh", tries: 6 },
  { answer: "GLOBE", clue: "Bola dunia", tries: 6 },
  { answer: "ORBIT", clue: "Jalur melingkar benda langit", tries: 6 },
  { answer: "POLAR", clue: "Berkaitan dengan kutub", tries: 6 },
  { answer: "PRIDE", clue: "Rasa bangga; kebanggaan", tries: 6 },
  { answer: "RADAR", clue: "Alat pendeteksi objek dengan gelombang", tries: 6 },
  { answer: "RIVAL", clue: "Lawan; saingan", tries: 6 },
  { answer: "ROAST", clue: "Memanggang dengan panas", tries: 6 },
  { answer: "METAL", clue: "Bahan keras seperti besi atau emas", tries: 6 },
  { answer: "BLAST", clue: "Ledakan kuat yang tiba-tiba", tries: 6 },
  { answer: "BLADE", clue: "Bilah tajam pada pisau atau pedang", tries: 6 },
  { answer: "CLAIM", clue: "Klaim; menyatakan sesuatu sebagai milik", tries: 6 },
  { answer: "BADGE", clue: "Lencana atau tanda pengenal", tries: 6 },
  { answer: "CLERK", clue: "Pegawai administrasi atau kasir", tries: 6 },
  { answer: "CRISP", clue: "Renyah dan segar", tries: 6 },
  { answer: "CLOTH", clue: "Kain untuk pakaian atau lap", tries: 6 },
  { answer: "KNEEL", clue: "Berlutut", tries: 6 },
  { answer: "MORAL", clue: "Ajaran tentang benar dan salah", tries: 6 },
  { answer: "NURSE", clue: "Perawat di rumah sakit", tries: 6 },
  { answer: "PLAZA", clue: "Alun-alun atau lapangan kota", tries: 6 },
  { answer: "POUND", clue: "Satuan berat; juga memukul", tries: 6 },
  { answer: "PROUD", clue: "Merasa bangga", tries: 6 },
  { answer: "ANKLE", clue: "Pergelangan kaki", tries: 5 },
  { answer: "CHOIR", clue: "Kelompok penyanyi paduan suara", tries: 5 },
  { answer: "CHORD", clue: "Gabungan nada dalam musik", tries: 5 },
  { answer: "CLIFF", clue: "Tebing curam di tepi laut", tries: 5 },
  { answer: "QUICK", clue: "Cepat; bergerak dengan laju tinggi", tries: 5 },
  { answer: "OTTER", clue: "Hewan air pemakan ikan yang lucu", tries: 5 },
  { answer: "ONION", clue: "Bumbu dapur berlapis-lapis", tries: 5 },
  { answer: "CHARM", clue: "Daya tarik; pesona", tries: 5 },
  { answer: "EAGER", clue: "Sangat bersemangat; antusias", tries: 5 },
  { answer: "ROCKY", clue: "Medan berbatu; penuh batu karang", tries: 5 },
];

/** Handcrafted levels before the endless generator. */
export const CAMPAIGN_LEVELS = LEGACY_LEVELS.length;

function difficultyFor(index: number, tries: number): number {
  const pressure = tries <= WORD_LENGTH ? 3 : 0;
  const ramp = Math.min(3, Math.floor((index - 1) / 25));
  return Math.max(1, Math.min(10, 3 + pressure + ramp));
}

/**
 * Legacy endless generator for 101+. It is seeded from the level index only
 * (the legacy `prevAnswer` guard is replaced by the deterministic recent
 * window), so the same index always yields the same answer.
 */
function generateEndlessLevel(index: number): LevelEnvelope<WordleLevelData> {
  const rand = createRng(((index * 0x9e3779b1) ^ 0xa5c34d29) >>> 0);
  const recent = new Set<string>();

  // Avoid repeating the campaign tail and a small window of prior endless levels.
  const tailStart = Math.max(0, CAMPAIGN_LEVELS - 12);
  for (let i = tailStart; i < CAMPAIGN_LEVELS; i += 1) {
    const entry = LEGACY_LEVELS[i];
    if (entry) recent.add(entry.answer);
  }
  for (let n = Math.max(CAMPAIGN_LEVELS + 1, index - 8); n < index; n += 1) {
    const r2 = createRng(((n * 0x9e3779b1) ^ 0xa5c34d29) >>> 0);
    for (let k = 0; k < 4; k += 1) {
      const word = WORDS[Math.floor(r2() * WORDS.length)];
      if (word) recent.add(word);
    }
  }

  let answer = WORDS[Math.floor(rand() * WORDS.length)] ?? WORDS[0] ?? "APPLE";
  for (let attempt = 0; attempt < 200; attempt += 1) {
    const candidate = WORDS[Math.floor(rand() * WORDS.length)];
    if (candidate && !recent.has(candidate)) {
      answer = candidate;
      break;
    }
  }

  const tries = index >= 130 ? 5 : BASE_TRIES;
  return {
    id: `wordle-${index}`,
    index,
    difficulty: difficultyFor(index, tries),
    data: {
      answer,
      clue: "Level endless - tebak kata acak dari kamus",
      tries,
      endless: true,
    },
  };
}

export const wordleCampaign: LevelCampaign<WordleLevelData> = {
  gameId: "wordle",
  levels: staticLevels("wordle", LEGACY_LEVELS, {
    difficulty: (index) => {
      const level = LEGACY_LEVELS[index - 1];
      return level ? difficultyFor(index, level.tries) : undefined;
    },
  }),
  generate: generateEndlessLevel,
};

/** Level 1-100 from the static campaign, 101+ from the generator. */
export function getWordleLevel(index: number): LevelEnvelope<WordleLevelData> {
  return getLevel(wordleCampaign, index);
}

export const wordleValidator: LevelValidator<WordleLevelData> = {
  validate(level) {
    const problems: LevelProblem[] = [];
    const { answer, clue, tries } = level.data;
    if (!new RegExp(`^[A-Z]{${WORD_LENGTH}}$`).test(answer)) {
      problems.push({
        severity: "error",
        code: "wordle/answer",
        message: `Answer "${answer}" must be ${WORD_LENGTH} uppercase letters.`,
      });
    }
    if (!isDictionaryWord(answer)) {
      problems.push({
        severity: "error",
        code: "wordle/dictionary",
        message: `Answer "${answer}" is missing from the dictionary.`,
      });
    }
    if (!clue.trim()) {
      problems.push({ severity: "error", code: "wordle/clue", message: "Clue must not be empty." });
    }
    if (!Number.isInteger(tries) || tries < 1 || tries > MAX_TRIES) {
      problems.push({
        severity: "error",
        code: "wordle/tries",
        message: `Tries must be an integer between 1 and ${MAX_TRIES}.`,
      });
    }
    return problems;
  },
  isSolvable(level) {
    const { answer, tries } = level.data;
    return isDictionaryWord(answer) && answer.length === WORD_LENGTH && tries >= 1;
  },
};
