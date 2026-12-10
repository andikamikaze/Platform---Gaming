/*
 * Campaign data for tennis. Levels 1-100 are the legacy handcrafted tuning
 * table from Gaming/tennis.js (verbatim); 101+ is the legacy deterministic
 * endless generator, seeded by level number so it never uses Math.random().
 */
import { getLevel, staticLevels } from "../../engine/levels/campaign";
import type { LevelCampaign } from "../../engine/levels/types";
import { CAMPAIGN_LEVELS, generateLevel, type TennisLevel } from "./logic";

export { CAMPAIGN_LEVELS };

/* Ported verbatim from Gaming/tennis.js (100 handcrafted levels). */
const LEGACY_LEVELS: readonly TennisLevel[] = [
  { id:1, name:"Rally Pertama", surf:"hard", target:2, speed:100, reaction:0.44, error:0.34, aggr:0.12, lob:0.05, drop:0.04, serveErr:0.22, style:"Baseliner" },
  { id:2, name:"Sentuhan Awal", surf:"hard", target:2, speed:104, reaction:0.42, error:0.32, aggr:0.14, lob:0.05, drop:0.05, serveErr:0.2, style:"Baseliner" },
  { id:3, name:"Arah Bola", surf:"hard", target:2, speed:108, reaction:0.4, error:0.3, aggr:0.16, lob:0.06, drop:0.06, serveErr:0.19, style:"Baseliner" },
  { id:4, name:"Servis Mudah", surf:"hard", target:2, speed:110, reaction:0.38, error:0.28, aggr:0.18, lob:0.06, drop:0.06, serveErr:0.18, style:"Baseliner" },
  { id:5, name:"Ritme Tenang", surf:"hard", target:3, speed:112, reaction:0.37, error:0.27, aggr:0.2, lob:0.08, drop:0.07, serveErr:0.17, style:"Baseliner" },
  { id:6, name:"Lapangan Hijau", surf:"grass", target:3, speed:113, reaction:0.36, error:0.26, aggr:0.22, lob:0.07, drop:0.08, serveErr:0.17, style:"Baseliner" },
  { id:7, name:"Pantulan Rendah", surf:"grass", target:3, speed:114, reaction:0.35, error:0.25, aggr:0.24, lob:0.06, drop:0.1, serveErr:0.16, style:"Counterpuncher" },
  { id:8, name:"Tanah Liat", surf:"clay", target:3, speed:115, reaction:0.35, error:0.25, aggr:0.22, lob:0.1, drop:0.08, serveErr:0.16, style:"Baseliner" },
  { id:9, name:"Rally Panjang", surf:"clay", target:3, speed:116, reaction:0.34, error:0.24, aggr:0.2, lob:0.12, drop:0.08, serveErr:0.15, style:"Counterpuncher" },
  { id:10, name:"Ujian Pemula", surf:"hard", target:3, speed:118, reaction:0.33, error:0.23, aggr:0.24, lob:0.1, drop:0.1, serveErr:0.15, style:"All-Court" },
  { id:11, name:"Langkah Lebih Cepat", surf:"hard", target:3, speed:119, reaction:0.32, error:0.22, aggr:0.26, lob:0.1, drop:0.1, serveErr:0.15, style:"Baseliner" },
  { id:12, name:"Pojok Lapangan", surf:"hard", target:3, speed:120, reaction:0.32, error:0.22, aggr:0.28, lob:0.08, drop:0.12, serveErr:0.14, style:"All-Court" },
  { id:13, name:"Drop Shot Perdana", surf:"clay", target:3, speed:120, reaction:0.31, error:0.21, aggr:0.26, lob:0.1, drop:0.16, serveErr:0.14, style:"All-Court" },
  { id:14, name:"Lob Tinggi", surf:"clay", target:3, speed:121, reaction:0.31, error:0.21, aggr:0.24, lob:0.18, drop:0.08, serveErr:0.14, style:"Moonballer" },
  { id:15, name:"Sprint Grass", surf:"grass", target:3, speed:122, reaction:0.3, error:0.2, aggr:0.3, lob:0.08, drop:0.12, serveErr:0.14, style:"Net Rusher" },
  { id:16, name:"Servis Tajam", surf:"hard", target:3, speed:122, reaction:0.3, error:0.2, aggr:0.3, lob:0.08, drop:0.1, serveErr:0.13, style:"All-Court" },
  { id:17, name:"Balik Arah", surf:"clay", target:3, speed:123, reaction:0.29, error:0.2, aggr:0.28, lob:0.12, drop:0.12, serveErr:0.13, style:"Counterpuncher" },
  { id:18, name:"Net Rusher Muda", surf:"grass", target:3, speed:124, reaction:0.29, error:0.19, aggr:0.36, lob:0.08, drop:0.14, serveErr:0.13, style:"Net Rusher" },
  { id:19, name:"Bola Bulan", surf:"clay", target:4, speed:124, reaction:0.29, error:0.19, aggr:0.22, lob:0.22, drop:0.08, serveErr:0.13, style:"Moonballer" },
  { id:20, name:"Ujian Set", surf:"hard", target:4, speed:125, reaction:0.28, error:0.19, aggr:0.3, lob:0.12, drop:0.12, serveErr:0.12, style:"All-Court" },
  { id:21, name:"Angin Pagi", surf:"grass", target:4, speed:126, reaction:0.28, error:0.18, aggr:0.32, lob:0.1, drop:0.12, serveErr:0.12, style:"Baseliner" },
  { id:22, name:"Clay Grinder", surf:"clay", target:4, speed:126, reaction:0.28, error:0.18, aggr:0.26, lob:0.16, drop:0.1, serveErr:0.12, style:"Counterpuncher" },
  { id:23, name:"Hard Hitter", surf:"hard", target:4, speed:127, reaction:0.27, error:0.18, aggr:0.38, lob:0.08, drop:0.1, serveErr:0.12, style:"Net Rusher" },
  { id:24, name:"Sentuhan Halus", surf:"grass", target:4, speed:127, reaction:0.27, error:0.17, aggr:0.3, lob:0.1, drop:0.18, serveErr:0.12, style:"All-Court" },
  { id:25, name:"Rally Cepat", surf:"hard", target:4, speed:128, reaction:0.27, error:0.17, aggr:0.34, lob:0.1, drop:0.1, serveErr:0.11, style:"Baseliner" },
  { id:26, name:"Moonball Spesialis", surf:"clay", target:4, speed:128, reaction:0.26, error:0.17, aggr:0.24, lob:0.24, drop:0.08, serveErr:0.11, style:"Moonballer" },
  { id:27, name:"Serangan Net", surf:"grass", target:4, speed:129, reaction:0.26, error:0.17, aggr:0.42, lob:0.08, drop:0.14, serveErr:0.11, style:"Net Rusher" },
  { id:28, name:"Pertahanan Baja", surf:"hard", target:4, speed:129, reaction:0.26, error:0.16, aggr:0.28, lob:0.12, drop:0.12, serveErr:0.11, style:"Counterpuncher" },
  { id:29, name:"Variasi Spin", surf:"clay", target:4, speed:130, reaction:0.25, error:0.16, aggr:0.32, lob:0.16, drop:0.14, serveErr:0.11, style:"All-Court" },
  { id:30, name:"Checkpoint 30", surf:"hard", target:4, speed:130, reaction:0.25, error:0.16, aggr:0.36, lob:0.14, drop:0.12, serveErr:0.1, style:"All-Court" },
  { id:31, name:"Tempo Naik", surf:"hard", target:4, speed:131, reaction:0.25, error:0.16, aggr:0.38, lob:0.12, drop:0.12, serveErr:0.1, style:"Baseliner" },
  { id:32, name:"Grass Sprint", surf:"grass", target:4, speed:131, reaction:0.24, error:0.15, aggr:0.44, lob:0.1, drop:0.14, serveErr:0.1, style:"Net Rusher" },
  { id:33, name:"Clay Marathon", surf:"clay", target:4, speed:132, reaction:0.24, error:0.15, aggr:0.28, lob:0.2, drop:0.1, serveErr:0.1, style:"Counterpuncher" },
  { id:34, name:"Smash Hunter", surf:"hard", target:4, speed:132, reaction:0.24, error:0.15, aggr:0.46, lob:0.08, drop:0.1, serveErr:0.1, style:"Net Rusher" },
  { id:35, name:"Lob Master", surf:"clay", target:4, speed:133, reaction:0.23, error:0.15, aggr:0.26, lob:0.26, drop:0.1, serveErr:0.1, style:"Moonballer" },
  { id:36, name:"Drop Artist", surf:"grass", target:4, speed:133, reaction:0.23, error:0.14, aggr:0.34, lob:0.1, drop:0.2, serveErr:0.1, style:"All-Court" },
  { id:37, name:"Flat Power", surf:"hard", target:4, speed:134, reaction:0.23, error:0.14, aggr:0.4, lob:0.1, drop:0.1, serveErr:0.09, style:"Baseliner" },
  { id:38, name:"Side Spin", surf:"clay", target:4, speed:134, reaction:0.22, error:0.14, aggr:0.32, lob:0.18, drop:0.14, serveErr:0.09, style:"All-Court" },
  { id:39, name:"Serve and Volley", surf:"grass", target:4, speed:135, reaction:0.22, error:0.14, aggr:0.5, lob:0.08, drop:0.16, serveErr:0.09, style:"Net Rusher" },
  { id:40, name:"Midway Wall", surf:"hard", target:4, speed:135, reaction:0.22, error:0.13, aggr:0.34, lob:0.14, drop:0.12, serveErr:0.09, style:"Counterpuncher" },
  { id:41, name:"Topspin Berat", surf:"clay", target:4, speed:136, reaction:0.22, error:0.13, aggr:0.3, lob:0.2, drop:0.1, serveErr:0.09, style:"Moonballer" },
  { id:42, name:"Ace Hunter", surf:"hard", target:4, speed:136, reaction:0.21, error:0.13, aggr:0.44, lob:0.1, drop:0.1, serveErr:0.08, style:"Net Rusher" },
  { id:43, name:"Grass Cutter", surf:"grass", target:4, speed:137, reaction:0.21, error:0.13, aggr:0.48, lob:0.08, drop:0.16, serveErr:0.08, style:"Net Rusher" },
  { id:44, name:"Baseline Duel", surf:"hard", target:4, speed:137, reaction:0.21, error:0.13, aggr:0.36, lob:0.12, drop:0.1, serveErr:0.08, style:"Baseliner" },
  { id:45, name:"Red Clay Pro", surf:"clay", target:4, speed:138, reaction:0.2, error:0.12, aggr:0.32, lob:0.18, drop:0.12, serveErr:0.08, style:"Counterpuncher" },
  { id:46, name:"All-Court Ace", surf:"hard", target:4, speed:138, reaction:0.2, error:0.12, aggr:0.4, lob:0.14, drop:0.14, serveErr:0.08, style:"All-Court" },
  { id:47, name:"Lob Trap", surf:"clay", target:4, speed:139, reaction:0.2, error:0.12, aggr:0.28, lob:0.28, drop:0.1, serveErr:0.08, style:"Moonballer" },
  { id:48, name:"Net Pressure", surf:"grass", target:4, speed:139, reaction:0.2, error:0.12, aggr:0.52, lob:0.08, drop:0.16, serveErr:0.08, style:"Net Rusher" },
  { id:49, name:"Counter Storm", surf:"hard", target:4, speed:140, reaction:0.19, error:0.12, aggr:0.36, lob:0.14, drop:0.12, serveErr:0.08, style:"Counterpuncher" },
  { id:50, name:"Half Century", surf:"hard", target:4, speed:140, reaction:0.19, error:0.11, aggr:0.42, lob:0.14, drop:0.14, serveErr:0.07, style:"All-Court" },
  { id:51, name:"Pro Debut", surf:"hard", target:4, speed:141, reaction:0.19, error:0.11, aggr:0.44, lob:0.12, drop:0.12, serveErr:0.07, style:"Baseliner" },
  { id:52, name:"Clay Specialist", surf:"clay", target:4, speed:141, reaction:0.19, error:0.11, aggr:0.34, lob:0.22, drop:0.12, serveErr:0.07, style:"Counterpuncher" },
  { id:53, name:"Grass Assassin", surf:"grass", target:4, speed:142, reaction:0.18, error:0.11, aggr:0.54, lob:0.08, drop:0.18, serveErr:0.07, style:"Net Rusher" },
  { id:54, name:"Power Baseline", surf:"hard", target:4, speed:142, reaction:0.18, error:0.11, aggr:0.46, lob:0.1, drop:0.1, serveErr:0.07, style:"Baseliner" },
  { id:55, name:"Sky Lobber", surf:"clay", target:4, speed:143, reaction:0.18, error:0.11, aggr:0.3, lob:0.28, drop:0.1, serveErr:0.07, style:"Moonballer" },
  { id:56, name:"Soft Hands", surf:"grass", target:4, speed:143, reaction:0.18, error:0.1, aggr:0.4, lob:0.12, drop:0.2, serveErr:0.07, style:"All-Court" },
  { id:57, name:"Hard Court King", surf:"hard", target:4, speed:144, reaction:0.17, error:0.1, aggr:0.48, lob:0.12, drop:0.12, serveErr:0.07, style:"Net Rusher" },
  { id:58, name:"Dirt Defender", surf:"clay", target:4, speed:144, reaction:0.17, error:0.1, aggr:0.36, lob:0.2, drop:0.12, serveErr:0.07, style:"Counterpuncher" },
  { id:59, name:"Lawn Dancer", surf:"grass", target:4, speed:145, reaction:0.17, error:0.1, aggr:0.52, lob:0.1, drop:0.18, serveErr:0.06, style:"Net Rusher" },
  { id:60, name:"Iron Rally", surf:"hard", target:4, speed:145, reaction:0.17, error:0.1, aggr:0.42, lob:0.14, drop:0.14, serveErr:0.06, style:"All-Court" },
  { id:61, name:"Relentless", surf:"hard", target:4, speed:146, reaction:0.17, error:0.1, aggr:0.46, lob:0.12, drop:0.12, serveErr:0.06, style:"Baseliner" },
  { id:62, name:"Clay Storm", surf:"clay", target:4, speed:146, reaction:0.16, error:0.1, aggr:0.38, lob:0.22, drop:0.14, serveErr:0.06, style:"Moonballer" },
  { id:63, name:"Quick Serve", surf:"grass", target:4, speed:147, reaction:0.16, error:0.09, aggr:0.56, lob:0.08, drop:0.16, serveErr:0.06, style:"Net Rusher" },
  { id:64, name:"Deep Return", surf:"hard", target:4, speed:147, reaction:0.16, error:0.09, aggr:0.44, lob:0.14, drop:0.12, serveErr:0.06, style:"Counterpuncher" },
  { id:65, name:"Spin Doctor", surf:"clay", target:4, speed:148, reaction:0.16, error:0.09, aggr:0.36, lob:0.24, drop:0.14, serveErr:0.06, style:"All-Court" },
  { id:66, name:"Volley Master", surf:"grass", target:4, speed:148, reaction:0.16, error:0.09, aggr:0.58, lob:0.08, drop:0.18, serveErr:0.06, style:"Net Rusher" },
  { id:67, name:"Baseline Boss", surf:"hard", target:4, speed:149, reaction:0.15, error:0.09, aggr:0.48, lob:0.12, drop:0.12, serveErr:0.06, style:"Baseliner" },
  { id:68, name:"Clay Wall", surf:"clay", target:4, speed:149, reaction:0.15, error:0.09, aggr:0.34, lob:0.2, drop:0.12, serveErr:0.06, style:"Counterpuncher" },
  { id:69, name:"Grass Blitz", surf:"grass", target:4, speed:150, reaction:0.15, error:0.09, aggr:0.6, lob:0.08, drop:0.18, serveErr:0.05, style:"Net Rusher" },
  { id:70, name:"Elite Four", surf:"hard", target:4, speed:150, reaction:0.15, error:0.09, aggr:0.5, lob:0.14, drop:0.14, serveErr:0.05, style:"All-Court" },
  { id:71, name:"Champion Heat", surf:"hard", target:4, speed:150, reaction:0.15, error:0.08, aggr:0.52, lob:0.12, drop:0.12, serveErr:0.05, style:"Net Rusher" },
  { id:72, name:"Red Dust", surf:"clay", target:4, speed:151, reaction:0.14, error:0.08, aggr:0.4, lob:0.24, drop:0.14, serveErr:0.05, style:"Moonballer" },
  { id:73, name:"Green Flash", surf:"grass", target:4, speed:151, reaction:0.14, error:0.08, aggr:0.6, lob:0.08, drop:0.2, serveErr:0.05, style:"Net Rusher" },
  { id:74, name:"Precision Pro", surf:"hard", target:4, speed:152, reaction:0.14, error:0.08, aggr:0.48, lob:0.14, drop:0.12, serveErr:0.05, style:"Counterpuncher" },
  { id:75, name:"Clay Titan", surf:"clay", target:4, speed:152, reaction:0.14, error:0.08, aggr:0.38, lob:0.22, drop:0.14, serveErr:0.05, style:"Counterpuncher" },
  { id:76, name:"Smash Circuit", surf:"hard", target:4, speed:153, reaction:0.14, error:0.08, aggr:0.56, lob:0.1, drop:0.12, serveErr:0.05, style:"Net Rusher" },
  { id:77, name:"Touch Master", surf:"grass", target:4, speed:153, reaction:0.13, error:0.08, aggr:0.46, lob:0.14, drop:0.22, serveErr:0.05, style:"All-Court" },
  { id:78, name:"Lob Nightmare", surf:"clay", target:4, speed:154, reaction:0.13, error:0.08, aggr:0.34, lob:0.3, drop:0.1, serveErr:0.05, style:"Moonballer" },
  { id:79, name:"Hard Serve", surf:"hard", target:4, speed:154, reaction:0.13, error:0.08, aggr:0.54, lob:0.12, drop:0.12, serveErr:0.05, style:"Baseliner" },
  { id:80, name:"Final Push", surf:"grass", target:4, speed:155, reaction:0.13, error:0.07, aggr:0.58, lob:0.1, drop:0.18, serveErr:0.05, style:"Net Rusher" },
  { id:81, name:"Grand Rally", surf:"hard", target:4, speed:155, reaction:0.13, error:0.07, aggr:0.52, lob:0.14, drop:0.14, serveErr:0.05, style:"All-Court" },
  { id:82, name:"Clay Emperor", surf:"clay", target:4, speed:156, reaction:0.13, error:0.07, aggr:0.42, lob:0.24, drop:0.14, serveErr:0.05, style:"Counterpuncher" },
  { id:83, name:"Lawn King", surf:"grass", target:4, speed:156, reaction:0.12, error:0.07, aggr:0.62, lob:0.1, drop:0.18, serveErr:0.05, style:"Net Rusher" },
  { id:84, name:"Power Drive", surf:"hard", target:4, speed:156, reaction:0.12, error:0.07, aggr:0.54, lob:0.12, drop:0.12, serveErr:0.05, style:"Baseliner" },
  { id:85, name:"Moonshot", surf:"clay", target:4, speed:157, reaction:0.12, error:0.07, aggr:0.36, lob:0.3, drop:0.12, serveErr:0.05, style:"Moonballer" },
  { id:86, name:"Net Phantom", surf:"grass", target:4, speed:157, reaction:0.12, error:0.07, aggr:0.62, lob:0.08, drop:0.2, serveErr:0.05, style:"Net Rusher" },
  { id:87, name:"Counter King", surf:"hard", target:4, speed:158, reaction:0.12, error:0.07, aggr:0.46, lob:0.16, drop:0.14, serveErr:0.05, style:"Counterpuncher" },
  { id:88, name:"Clay Fortress", surf:"clay", target:4, speed:158, reaction:0.12, error:0.07, aggr:0.4, lob:0.22, drop:0.14, serveErr:0.05, style:"Counterpuncher" },
  { id:89, name:"Grass Storm", surf:"grass", target:4, speed:158, reaction:0.12, error:0.07, aggr:0.64, lob:0.1, drop:0.18, serveErr:0.04, style:"Net Rusher" },
  { id:90, name:"Penultimate", surf:"hard", target:4, speed:159, reaction:0.12, error:0.07, aggr:0.56, lob:0.14, drop:0.14, serveErr:0.04, style:"All-Court" },
  { id:91, name:"Master Rally", surf:"hard", target:4, speed:159, reaction:0.12, error:0.07, aggr:0.54, lob:0.14, drop:0.14, serveErr:0.04, style:"Baseliner" },
  { id:92, name:"Master Clay", surf:"clay", target:4, speed:160, reaction:0.11, error:0.07, aggr:0.44, lob:0.24, drop:0.16, serveErr:0.04, style:"Counterpuncher" },
  { id:93, name:"Master Grass", surf:"grass", target:4, speed:160, reaction:0.11, error:0.07, aggr:0.64, lob:0.1, drop:0.2, serveErr:0.04, style:"Net Rusher" },
  { id:94, name:"Master Lob", surf:"clay", target:4, speed:160, reaction:0.11, error:0.06, aggr:0.38, lob:0.3, drop:0.12, serveErr:0.04, style:"Moonballer" },
  { id:95, name:"Master Drop", surf:"grass", target:4, speed:161, reaction:0.11, error:0.06, aggr:0.5, lob:0.12, drop:0.22, serveErr:0.04, style:"All-Court" },
  { id:96, name:"Master Speed", surf:"hard", target:4, speed:161, reaction:0.11, error:0.06, aggr:0.58, lob:0.12, drop:0.12, serveErr:0.04, style:"Net Rusher" },
  { id:97, name:"Master Defense", surf:"clay", target:4, speed:161, reaction:0.11, error:0.06, aggr:0.42, lob:0.2, drop:0.14, serveErr:0.04, style:"Counterpuncher" },
  { id:98, name:"Master Power", surf:"hard", target:5, speed:160, reaction:0.11, error:0.06, aggr:0.6, lob:0.12, drop:0.14, serveErr:0.04, style:"Baseliner" },
  { id:99, name:"Master Mind", surf:"hard", target:5, speed:161, reaction:0.1, error:0.06, aggr:0.56, lob:0.16, drop:0.16, serveErr:0.04, style:"All-Court" },
  { id:100, name:"Grand Champion", surf:"hard", target:5, speed:161, reaction:0.1, error:0.06, aggr:0.62, lob:0.14, drop:0.16, serveErr:0.04, style:"All-Court" },
];

/** Deterministic seed for a generated level (stable across sessions). */
export function levelSeed(index: number, variation = 0): number {
  return ((index * 2654435761) ^ (variation * 2246822519)) >>> 0;
}

function difficultyFor(index: number): number {
  return Math.max(1, Math.min(10, 1 + Math.floor((index - 1) / 10)));
}

export const tennisCampaign: LevelCampaign<TennisLevel> = {
  gameId: "tennis",
  levels: staticLevels("tennis", LEGACY_LEVELS, { difficulty: difficultyFor }),
  generate(index) {
    return {
      id: `tennis-${index}`,
      index,
      difficulty: 10,
      data: generateLevel(index, levelSeed(index)),
    };
  },
};

/** Level config for the play session; `variation` rerolls endless opponents. */
export function levelConfig(index: number, variation = 0): TennisLevel {
  const n = Math.max(1, Math.floor(Number(index) || 1));
  if (n <= CAMPAIGN_LEVELS) return getLevel(tennisCampaign, n).data;
  return generateLevel(n, levelSeed(n, variation));
}
