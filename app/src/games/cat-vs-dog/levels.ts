/*
 * Campaign data for cat-vs-dog. Levels 1-100 are the handcrafted duel
 * scenarios from Gaming/cat-vs-dog.js (extracted verbatim); 101+ reuses the
 * legacy deterministic endless generator (seeded by level number, never
 * Math.random()).
 */
import { getLevel, staticLevels } from "../../engine/levels/campaign";
import type { LevelCampaign } from "../../engine/levels/types";
import { type DuelLevel, clamp, mulberry32 } from "./logic";

export const CAMPAIGN_LEVELS = 100;

/* Ported verbatim from Gaming/cat-vs-dog.js (100 handcrafted duel scenarios). */
const LEGACY_LEVELS: readonly DuelLevel[] = [
{ id:1, name:"Halaman Latihan", arena:{ wallH:60, wallW:16 }, wind:{ mode:"calm" }, setup:{ hp:{ player:100, bot:50 }, first:"player" }, ai:{ errA:18, errP:28, thinkMin:1500, thinkMax:2100, ability:false }, loadout:{ char:null, ability:true, autoAim:true }, target:{ kind:"win" } },
{ id:2, name:"Angin Sepoi", arena:{ wallH:70, wallW:16 }, wind:{ mode:"fixed", value:1.5 }, setup:{ hp:{ player:100, bot:54 }, first:"player" }, ai:{ errA:17, errP:26, thinkMin:1480, thinkMax:2050, ability:false }, loadout:{ char:"cat", ability:true, autoAim:true }, target:{ kind:"win" } },
{ id:3, name:"Tembok Rendah", arena:{ wallH:90, wallW:16 }, wind:{ mode:"calm" }, setup:{ hp:{ player:100, bot:58 }, first:"player" }, ai:{ errA:16.5, errP:25, thinkMin:1450, thinkMax:2000, ability:false }, loadout:{ char:"cat", ability:true, autoAim:true }, target:{ kind:"win" } },
{ id:4, name:"Lompatan Kucing", arena:{ wallH:80, wallW:16 }, wind:{ mode:"fixed", value:-2 }, setup:{ hp:{ player:100, bot:60 }, first:"player" }, ai:{ errA:16, errP:24, thinkMin:1420, thinkMax:1950, ability:false }, loadout:{ char:"cat", ability:true, autoAim:true }, target:{ kind:"win" } },
{ id:5, name:"Anjing Penjaga", arena:{ wallH:100, wallW:16 }, wind:{ mode:"calm" }, setup:{ hp:{ player:100, bot:62 }, first:"player" }, ai:{ errA:15.5, errP:23.5, thinkMin:1400, thinkMax:1900, ability:false }, loadout:{ char:"dog", ability:true, autoAim:true }, target:{ kind:"win" } },
{ id:6, name:"Angin Berubah", arena:{ wallH:100, wallW:16 }, wind:{ mode:"range", max:2.5 }, setup:{ hp:{ player:100, bot:64 }, first:"player" }, ai:{ errA:15, errP:23, thinkMin:1380, thinkMax:1880, ability:false }, loadout:{ char:"cat", ability:true, autoAim:true }, target:{ kind:"win" } },
{ id:7, name:"Ability Pertama", arena:{ wallH:110, wallW:16 }, wind:{ mode:"fixed", value:2 }, setup:{ hp:{ player:100, bot:66 }, first:"player" }, ai:{ errA:14.5, errP:22.5, thinkMin:1350, thinkMax:1850, ability:true }, loadout:{ char:"cat", ability:true, autoAim:true }, target:{ kind:"win" } },
{ id:8, name:"Tembok Tinggi", arena:{ wallH:130, wallW:16 }, wind:{ mode:"calm" }, setup:{ hp:{ player:100, bot:68 }, first:"player" }, ai:{ errA:14, errP:22, thinkMin:1320, thinkMax:1800, ability:true }, loadout:{ char:"dog", ability:true, autoAim:true }, target:{ kind:"win" } },
{ id:9, name:"Duel Seimbang", arena:{ wallH:118, wallW:16 }, wind:{ mode:"range", max:3.5 }, setup:{ hp:{ player:100, bot:72 }, first:"player" }, ai:{ errA:13.5, errP:21, thinkMin:1300, thinkMax:1780, ability:true }, loadout:{ char:"cat", ability:true, autoAim:true }, target:{ kind:"win" } },
{ id:10, name:"Bos Halaman", arena:{ wallH:120, wallW:16 }, wind:{ mode:"fixed", value:3.5 }, setup:{ hp:{ player:100, bot:75 }, first:"player" }, ai:{ errA:13, errP:20.5, thinkMin:1280, thinkMax:1750, ability:true }, loadout:{ char:"cat", ability:true, autoAim:true }, target:{ kind:"win" } },
{ id:11, name:"Pemanasan Angin", arena:{ wallH:110, wallW:16 }, wind:{ mode:"range", max:4 }, setup:{ hp:{ player:100, bot:78 }, first:"player" }, ai:{ errA:12.5, errP:20, thinkMin:1260, thinkMax:1720, ability:true }, loadout:{ char:"cat", ability:true, autoAim:true }, target:{ kind:"win" } },
{ id:12, name:"Tembok Tebal", arena:{ wallH:120, wallW:24 }, wind:{ mode:"calm" }, setup:{ hp:{ player:100, bot:80 }, first:"player" }, ai:{ errA:12, errP:19.5, thinkMin:1240, thinkMax:1700, ability:true }, loadout:{ char:"dog", ability:true, autoAim:true }, target:{ kind:"win" } },
{ id:13, name:"Angin Kencang", arena:{ wallH:100, wallW:16 }, wind:{ mode:"fixed", value:-5 }, setup:{ hp:{ player:100, bot:82 }, first:"player" }, ai:{ errA:11.8, errP:19, thinkMin:1220, thinkMax:1680, ability:true }, loadout:{ char:"cat", ability:true, autoAim:true }, target:{ kind:"win" } },
{ id:14, name:"Siklus Angin", arena:{ wallH:115, wallW:16 }, wind:{ mode:"cycle", values:[2,-3,4,-2] }, setup:{ hp:{ player:100, bot:84 }, first:"player" }, ai:{ errA:11.5, errP:18.5, thinkMin:1200, thinkMax:1650, ability:true }, loadout:{ char:"dog", ability:true, autoAim:true }, target:{ kind:"hp", hp:40 } },
{ id:15, name:"Menara", arena:{ wallH:150, wallW:16 }, wind:{ mode:"calm" }, setup:{ hp:{ player:100, bot:86 }, first:"player" }, ai:{ errA:11.2, errP:18, thinkMin:1180, thinkMax:1620, ability:true }, loadout:{ char:"cat", ability:true, autoAim:true }, target:{ kind:"win" } },
{ id:16, name:"Anjing Cepat", arena:{ wallH:90, wallW:16 }, wind:{ mode:"range", max:5 }, setup:{ hp:{ player:100, bot:88 }, first:"player" }, ai:{ errA:11, errP:17.5, thinkMin:1160, thinkMax:1600, ability:true }, loadout:{ char:"dog", ability:true, autoAim:true }, target:{ kind:"win" } },
{ id:17, name:"Kucing Licik", arena:{ wallH:125, wallW:16 }, wind:{ mode:"fixed", value:4 }, setup:{ hp:{ player:100, bot:90 }, first:"player" }, ai:{ errA:10.8, errP:17, thinkMin:1140, thinkMax:1580, ability:true }, loadout:{ char:"cat", ability:true, autoAim:true }, target:{ kind:"win" } },
{ id:18, name:"Duel Ketat", arena:{ wallH:118, wallW:16 }, wind:{ mode:"cycle", values:[-4,4,-2,2] }, setup:{ hp:{ player:100, bot:92 }, first:"player" }, ai:{ errA:10.5, errP:16.5, thinkMin:1120, thinkMax:1550, ability:true }, loadout:{ char:"dog", ability:true, autoAim:true }, target:{ kind:"turns", turns:10 } },
{ id:19, name:"Tembok Rendah 2", arena:{ wallH:40, wallW:16 }, wind:{ mode:"range", max:4 }, setup:{ hp:{ player:100, bot:92 }, first:"player" }, ai:{ errA:10.2, errP:16, thinkMin:1100, thinkMax:1520, ability:false }, loadout:{ char:"cat", ability:true, autoAim:true }, target:{ kind:"win" } },
{ id:20, name:"Bos Lapangan", arena:{ wallH:140, wallW:16 }, wind:{ mode:"fixed", value:-4.5 }, setup:{ hp:{ player:100, bot:94 }, first:"player" }, ai:{ errA:10, errP:15.5, thinkMin:1080, thinkMax:1500, ability:true }, loadout:{ char:"cat", ability:true, autoAim:true }, target:{ kind:"hp", hp:35 } },
{ id:21, name:"Angin Berputar", arena:{ wallH:110, wallW:16 }, wind:{ mode:"cycle", values:[5,-5,3,-3,6,-6] }, setup:{ hp:{ player:100, bot:96 }, first:"player" }, ai:{ errA:9.8, errP:15, thinkMin:1060, thinkMax:1480, ability:true }, loadout:{ char:"dog", ability:true, autoAim:true }, target:{ kind:"win" } },
{ id:22, name:"Tembok Tinggi 2", arena:{ wallH:160, wallW:16 }, wind:{ mode:"calm" }, setup:{ hp:{ player:100, bot:98 }, first:"player" }, ai:{ errA:9.5, errP:14.5, thinkMin:1040, thinkMax:1450, ability:true }, loadout:{ char:"cat", ability:true, autoAim:true }, target:{ kind:"win" } },
{ id:23, name:"Tanpa Tembok", arena:{ wallH:0, wallW:16 }, wind:{ mode:"range", max:4 }, setup:{ hp:{ player:100, bot:100 }, first:"player" }, ai:{ errA:9.2, errP:14, thinkMin:1020, thinkMax:1420, ability:true }, loadout:{ char:"dog", ability:true, autoAim:true }, target:{ kind:"win" } },
{ id:24, name:"Hujan Angin", arena:{ wallH:100, wallW:16 }, wind:{ mode:"range", max:6 }, setup:{ hp:{ player:95, bot:100 }, first:"player" }, ai:{ errA:9, errP:13.5, thinkMin:1000, thinkMax:1400, ability:true }, loadout:{ char:"cat", ability:true, autoAim:true }, target:{ kind:"win" } },
{ id:25, name:"Bos Angin", arena:{ wallH:130, wallW:16 }, wind:{ mode:"fixed", value:6 }, setup:{ hp:{ player:95, bot:102 }, first:"player" }, ai:{ errA:8.8, errP:13, thinkMin:980, thinkMax:1380, ability:true }, loadout:{ char:"dog", ability:true, autoAim:true }, target:{ kind:"hp", hp:30 } },
{ id:26, name:"Kucing Baja", arena:{ wallH:140, wallW:16 }, wind:{ mode:"cycle", values:[3,-6,5,-3] }, setup:{ hp:{ player:95, bot:104 }, first:"player" }, ai:{ errA:8.6, errP:12.8, thinkMin:960, thinkMax:1350, ability:true }, loadout:{ char:"cat", ability:true, autoAim:true }, target:{ kind:"win" } },
{ id:27, name:"Anjing Galak", arena:{ wallH:120, wallW:16 }, wind:{ mode:"range", max:6 }, setup:{ hp:{ player:95, bot:106 }, first:"player" }, ai:{ errA:8.4, errP:12.5, thinkMin:950, thinkMax:1330, ability:true }, loadout:{ char:"dog", ability:true, autoAim:true }, target:{ kind:"win" } },
{ id:28, name:"Menembus Celah", arena:{ wallH:150, wallW:16 }, wind:{ mode:"fixed", value:-3 }, setup:{ hp:{ player:95, bot:108 }, first:"player" }, ai:{ errA:8.2, errP:12.2, thinkMin:940, thinkMax:1310, ability:true }, loadout:{ char:"cat", ability:true, autoAim:true }, target:{ kind:"turns", turns:9 } },
{ id:29, name:"Angin Silang", arena:{ wallH:130, wallW:16 }, wind:{ mode:"cycle", values:[-7,7,-5,5] }, setup:{ hp:{ player:90, bot:108 }, first:"player" }, ai:{ errA:8, errP:12, thinkMin:930, thinkMax:1300, ability:true }, loadout:{ char:"dog", ability:true, autoAim:true }, target:{ kind:"win" } },
{ id:30, name:"Bos Turnamen", arena:{ wallH:155, wallW:16 }, wind:{ mode:"range", max:7 }, setup:{ hp:{ player:90, bot:110 }, first:"bot" }, ai:{ errA:7.8, errP:11.8, thinkMin:920, thinkMax:1280, ability:true }, loadout:{ char:"cat", ability:true, autoAim:true }, target:{ kind:"hp", hp:25 } },
{ id:31, name:"Tembok Raksasa", arena:{ wallH:175, wallW:16 }, wind:{ mode:"calm" }, setup:{ hp:{ player:95, bot:112 }, first:"player" }, ai:{ errA:7.6, errP:11.5, thinkMin:910, thinkMax:1260, ability:true }, loadout:{ char:"dog", ability:true, autoAim:true }, target:{ kind:"win" } },
{ id:32, name:"Lemparan Presisi", arena:{ wallH:120, wallW:16 }, wind:{ mode:"fixed", value:5 }, setup:{ hp:{ player:95, bot:108 }, first:"player" }, ai:{ errA:7, errP:11.5, thinkMin:900, thinkMax:1250, ability:false }, loadout:{ char:"cat", ability:true, autoAim:false }, target:{ kind:"win" } },
{ id:33, name:"Kucing Sembilan Nyawa", arena:{ wallH:135, wallW:16 }, wind:{ mode:"range", max:5 }, setup:{ hp:{ player:90, bot:112 }, first:"player" }, ai:{ errA:7.4, errP:11.2, thinkMin:890, thinkMax:1240, ability:true }, loadout:{ char:"cat", ability:true, autoAim:true }, target:{ kind:"win" } },
{ id:34, name:"Gigitan Ganda", arena:{ wallH:125, wallW:16 }, wind:{ mode:"cycle", values:[4,-4,6,-6] }, setup:{ hp:{ player:90, bot:114 }, first:"player" }, ai:{ errA:7.2, errP:11, thinkMin:880, thinkMax:1230, ability:true }, loadout:{ char:"dog", ability:true, autoAim:true }, target:{ kind:"win" } },
{ id:35, name:"Angin Badai", arena:{ wallH:110, wallW:16 }, wind:{ mode:"range", max:8 }, setup:{ hp:{ player:90, bot:116 }, first:"player" }, ai:{ errA:7, errP:10.8, thinkMin:870, thinkMax:1220, ability:true }, loadout:{ char:"cat", ability:true, autoAim:true }, target:{ kind:"hp", hp:30 } },
{ id:36, name:"Duel Panjang", arena:{ wallH:145, wallW:16 }, wind:{ mode:"fixed", value:-6 }, setup:{ hp:{ player:90, bot:118 }, first:"bot" }, ai:{ errA:6.8, errP:10.5, thinkMin:860, thinkMax:1210, ability:true }, loadout:{ char:"dog", ability:true, autoAim:true }, target:{ kind:"turns", turns:12 } },
{ id:37, name:"Tanpa Jaring", arena:{ wallH:0, wallW:16 }, wind:{ mode:"range", max:7 }, setup:{ hp:{ player:90, bot:114 }, first:"player" }, ai:{ errA:6.5, errP:10.5, thinkMin:850, thinkMax:1200, ability:false }, loadout:{ char:"cat", ability:true, autoAim:false }, target:{ kind:"win" } },
{ id:38, name:"Tembok Sempit", arena:{ wallH:160, wallW:10 }, wind:{ mode:"calm" }, setup:{ hp:{ player:90, bot:120 }, first:"player" }, ai:{ errA:6.6, errP:10.2, thinkMin:840, thinkMax:1190, ability:true }, loadout:{ char:"dog", ability:true, autoAim:true }, target:{ kind:"win" } },
{ id:39, name:"Kucing Terbang", arena:{ wallH:150, wallW:16 }, wind:{ mode:"cycle", values:[6,-6,4,-4,8] }, setup:{ hp:{ player:85, bot:120 }, first:"player" }, ai:{ errA:6.4, errP:10, thinkMin:830, thinkMax:1180, ability:true }, loadout:{ char:"cat", ability:true, autoAim:true }, target:{ kind:"win" } },
{ id:40, name:"Raja Lapangan", arena:{ wallH:165, wallW:16 }, wind:{ mode:"range", max:8 }, setup:{ hp:{ player:85, bot:122 }, first:"player" }, ai:{ errA:6.2, errP:9.8, thinkMin:820, thinkMax:1170, ability:true }, loadout:{ char:"dog", ability:true, autoAim:true }, target:{ kind:"hp", hp:30 } },
{ id:41, name:"Duel Bayangan", arena:{ wallH:140, wallW:16 }, wind:{ mode:"fixed", value:7 }, setup:{ hp:{ player:85, bot:120 }, first:"player" }, ai:{ errA:6, errP:9.6, thinkMin:810, thinkMax:1160, ability:true }, loadout:{ char:"cat", ability:true, autoAim:true }, target:{ kind:"turns", turns:10 } },
{ id:42, name:"Anjing Penjaga Gerbang", arena:{ wallH:155, wallW:16 }, wind:{ mode:"cycle", values:[-5,5,-8,8] }, setup:{ hp:{ player:85, bot:122 }, first:"bot" }, ai:{ errA:5.9, errP:9.4, thinkMin:800, thinkMax:1150, ability:true }, loadout:{ char:"dog", ability:true, autoAim:true }, target:{ kind:"win" } },
{ id:43, name:"Kucing Hemat", arena:{ wallH:130, wallW:16 }, wind:{ mode:"range", max:6 }, setup:{ hp:{ player:85, bot:118 }, first:"player" }, ai:{ errA:5.8, errP:9.4, thinkMin:790, thinkMax:1140, ability:false }, loadout:{ char:"cat", ability:false, autoAim:true }, target:{ kind:"win" } },
{ id:44, name:"Tembok Baja", arena:{ wallH:180, wallW:16 }, wind:{ mode:"calm" }, setup:{ hp:{ player:85, bot:124 }, first:"player" }, ai:{ errA:5.7, errP:9.2, thinkMin:780, thinkMax:1130, ability:true }, loadout:{ char:"dog", ability:true, autoAim:true }, target:{ kind:"win" } },
{ id:45, name:"Bos Liga", arena:{ wallH:160, wallW:16 }, wind:{ mode:"range", max:9 }, setup:{ hp:{ player:80, bot:126 }, first:"player" }, ai:{ errA:5.6, errP:9, thinkMin:770, thinkMax:1120, ability:true }, loadout:{ char:"cat", ability:true, autoAim:true }, target:{ kind:"hp", hp:25 } },
{ id:46, name:"Angin Liar", arena:{ wallH:125, wallW:16 }, wind:{ mode:"cycle", values:[9,-9,7,-7] }, setup:{ hp:{ player:80, bot:126 }, first:"player" }, ai:{ errA:5.5, errP:8.8, thinkMin:760, thinkMax:1110, ability:true }, loadout:{ char:"dog", ability:true, autoAim:true }, target:{ kind:"win" } },
{ id:47, name:"Presisi Tinggi", arena:{ wallH:150, wallW:16 }, wind:{ mode:"fixed", value:-7 }, setup:{ hp:{ player:80, bot:122 }, first:"player" }, ai:{ errA:4.8, errP:8.8, thinkMin:750, thinkMax:1100, ability:false }, loadout:{ char:"cat", ability:true, autoAim:false }, target:{ kind:"win" } },
{ id:48, name:"Anjing Tanpa Ampun", arena:{ wallH:145, wallW:16 }, wind:{ mode:"range", max:7 }, setup:{ hp:{ player:80, bot:128 }, first:"player" }, ai:{ errA:5.3, errP:8.6, thinkMin:740, thinkMax:1090, ability:true }, loadout:{ char:"dog", ability:true, autoAim:true }, target:{ kind:"win" } },
{ id:49, name:"Kucing Buntung", arena:{ wallH:135, wallW:16 }, wind:{ mode:"fixed", value:8 }, setup:{ hp:{ player:75, bot:128 }, first:"player" }, ai:{ errA:5.2, errP:8.4, thinkMin:730, thinkMax:1080, ability:true }, loadout:{ char:"cat", ability:true, autoAim:true }, target:{ kind:"win" } },
{ id:50, name:"Juara Liga", arena:{ wallH:170, wallW:16 }, wind:{ mode:"range", max:9 }, setup:{ hp:{ player:75, bot:130 }, first:"bot" }, ai:{ errA:5.1, errP:8.2, thinkMin:720, thinkMax:1070, ability:true }, loadout:{ char:"dog", ability:true, autoAim:true }, target:{ kind:"hp", hp:25 } },
{ id:51, name:"Angin Ganda", arena:{ wallH:150, wallW:16 }, wind:{ mode:"cycle", values:[5,-9,8,-6] }, setup:{ hp:{ player:75, bot:128 }, first:"player" }, ai:{ errA:5, errP:8, thinkMin:710, thinkMax:1060, ability:true }, loadout:{ char:"cat", ability:true, autoAim:true }, target:{ kind:"turns", turns:11 } },
{ id:52, name:"Duel Kilat", arena:{ wallH:120, wallW:16 }, wind:{ mode:"range", max:6 }, setup:{ hp:{ player:75, bot:130 }, first:"player" }, ai:{ errA:4.9, errP:7.8, thinkMin:700, thinkMax:1050, ability:true }, loadout:{ char:"dog", ability:true, autoAim:true }, target:{ kind:"turns", turns:8 } },
{ id:53, name:"Kucing Solo", arena:{ wallH:160, wallW:16 }, wind:{ mode:"fixed", value:9 }, setup:{ hp:{ player:75, bot:126 }, first:"player" }, ai:{ errA:4.8, errP:7.8, thinkMin:690, thinkMax:1040, ability:false }, loadout:{ char:"cat", ability:false, autoAim:true }, target:{ kind:"win" } },
{ id:54, name:"Anjing Solo", arena:{ wallH:160, wallW:16 }, wind:{ mode:"fixed", value:-9 }, setup:{ hp:{ player:75, bot:126 }, first:"player" }, ai:{ errA:4.8, errP:7.8, thinkMin:690, thinkMax:1040, ability:false }, loadout:{ char:"dog", ability:false, autoAim:true }, target:{ kind:"win" } },
{ id:55, name:"Bos Kejuaraan", arena:{ wallH:175, wallW:16 }, wind:{ mode:"range", max:10 }, setup:{ hp:{ player:70, bot:132 }, first:"bot" }, ai:{ errA:4.7, errP:7.6, thinkMin:680, thinkMax:1030, ability:true }, loadout:{ char:"cat", ability:true, autoAim:true }, target:{ kind:"hp", hp:25 } },
{ id:56, name:"Tembok Terjal", arena:{ wallH:190, wallW:16 }, wind:{ mode:"calm" }, setup:{ hp:{ player:75, bot:132 }, first:"player" }, ai:{ errA:4.6, errP:7.4, thinkMin:670, thinkMax:1020, ability:true }, loadout:{ char:"dog", ability:true, autoAim:true }, target:{ kind:"win" } },
{ id:57, name:"Angin Puyuh", arena:{ wallH:140, wallW:16 }, wind:{ mode:"cycle", values:[-10,10,-8,8,-6,6] }, setup:{ hp:{ player:70, bot:132 }, first:"player" }, ai:{ errA:4.5, errP:7.2, thinkMin:660, thinkMax:1010, ability:true }, loadout:{ char:"cat", ability:true, autoAim:true }, target:{ kind:"win" } },
{ id:58, name:"Dorongan Terakhir", arena:{ wallH:150, wallW:16 }, wind:{ mode:"fixed", value:10 }, setup:{ hp:{ player:70, bot:134 }, first:"player" }, ai:{ errA:4.4, errP:7, thinkMin:650, thinkMax:1000, ability:true }, loadout:{ char:"dog", ability:true, autoAim:true }, target:{ kind:"win" } },
{ id:59, name:"Kucing Waspada", arena:{ wallH:165, wallW:16 }, wind:{ mode:"range", max:7 }, setup:{ hp:{ player:70, bot:136 }, first:"player" }, ai:{ errA:4.3, errP:6.8, thinkMin:640, thinkMax:990, ability:true }, loadout:{ char:"cat", ability:true, autoAim:true }, target:{ kind:"turns", turns:10 } },
{ id:60, name:"Anjing Waspada", arena:{ wallH:165, wallW:16 }, wind:{ mode:"range", max:7 }, setup:{ hp:{ player:70, bot:136 }, first:"bot" }, ai:{ errA:4.2, errP:6.6, thinkMin:630, thinkMax:980, ability:true }, loadout:{ char:"dog", ability:true, autoAim:true }, target:{ kind:"turns", turns:10 } },
{ id:61, name:"Duel Tanpa Tembok", arena:{ wallH:0, wallW:16 }, wind:{ mode:"cycle", values:[6,-6,9,-9] }, setup:{ hp:{ player:80, bot:120 }, first:"player" }, ai:{ errA:4.1, errP:6.4, thinkMin:620, thinkMax:970, ability:true }, loadout:{ char:"cat", ability:true, autoAim:true }, target:{ kind:"win" } },
{ id:62, name:"Tembok Sempit Tinggi", arena:{ wallH:185, wallW:10 }, wind:{ mode:"fixed", value:-5 }, setup:{ hp:{ player:80, bot:122 }, first:"player" }, ai:{ errA:4.05, errP:6.3, thinkMin:610, thinkMax:960, ability:true }, loadout:{ char:"dog", ability:true, autoAim:true }, target:{ kind:"win" } },
{ id:63, name:"Kucing Bersayap", arena:{ wallH:170, wallW:16 }, wind:{ mode:"range", max:8 }, setup:{ hp:{ player:80, bot:124 }, first:"player" }, ai:{ errA:4, errP:6.2, thinkMin:600, thinkMax:950, ability:true }, loadout:{ char:"cat", ability:true, autoAim:true }, target:{ kind:"win" } },
{ id:64, name:"Anjing Baja", arena:{ wallH:175, wallW:16 }, wind:{ mode:"cycle", values:[8,-8,10,-10] }, setup:{ hp:{ player:80, bot:126 }, first:"player" }, ai:{ errA:3.95, errP:6.1, thinkMin:590, thinkMax:940, ability:true }, loadout:{ char:"dog", ability:true, autoAim:true }, target:{ kind:"win" } },
{ id:65, name:"Grandmaster", arena:{ wallH:185, wallW:16 }, wind:{ mode:"range", max:9 }, setup:{ hp:{ player:80, bot:128 }, first:"bot" }, ai:{ errA:3.9, errP:6, thinkMin:580, thinkMax:930, ability:true }, loadout:{ char:"cat", ability:true, autoAim:true }, target:{ kind:"hp", hp:25 } },
{ id:66, name:"Ujian Kesabaran", arena:{ wallH:160, wallW:16 }, wind:{ mode:"fixed", value:9 }, setup:{ hp:{ player:80, bot:128 }, first:"player" }, ai:{ errA:3.85, errP:5.9, thinkMin:570, thinkMax:920, ability:true }, loadout:{ char:"dog", ability:true, autoAim:true }, target:{ kind:"turns", turns:9 } },
{ id:67, name:"Angin Ekstrem", arena:{ wallH:150, wallW:16 }, wind:{ mode:"cycle", values:[10,-10,9,-9] }, setup:{ hp:{ player:80, bot:130 }, first:"player" }, ai:{ errA:3.8, errP:5.8, thinkMin:560, thinkMax:910, ability:true }, loadout:{ char:"cat", ability:true, autoAim:true }, target:{ kind:"win" } },
{ id:68, name:"Tembok Beku", arena:{ wallH:195, wallW:16 }, wind:{ mode:"calm" }, setup:{ hp:{ player:80, bot:130 }, first:"player" }, ai:{ errA:3.75, errP:5.7, thinkMin:550, thinkMax:900, ability:true }, loadout:{ char:"dog", ability:true, autoAim:true }, target:{ kind:"win" } },
{ id:69, name:"Kucing Kilat", arena:{ wallH:145, wallW:16 }, wind:{ mode:"range", max:8 }, setup:{ hp:{ player:75, bot:126 }, first:"player" }, ai:{ errA:3.7, errP:5.6, thinkMin:540, thinkMax:890, ability:true }, loadout:{ char:"cat", ability:true, autoAim:true }, target:{ kind:"turns", turns:8 } },
{ id:70, name:"Anjing Kilat", arena:{ wallH:145, wallW:16 }, wind:{ mode:"range", max:8 }, setup:{ hp:{ player:75, bot:128 }, first:"bot" }, ai:{ errA:3.65, errP:5.5, thinkMin:540, thinkMax:890, ability:true }, loadout:{ char:"dog", ability:true, autoAim:true }, target:{ kind:"turns", turns:8 } },
{ id:71, name:"Bos Elite", arena:{ wallH:190, wallW:16 }, wind:{ mode:"cycle", values:[-7,7,-10,10] }, setup:{ hp:{ player:75, bot:128 }, first:"player" }, ai:{ errA:3.6, errP:5.4, thinkMin:530, thinkMax:880, ability:true }, loadout:{ char:"cat", ability:true, autoAim:true }, target:{ kind:"hp", hp:20 } },
{ id:72, name:"Lemparan Buta", arena:{ wallH:170, wallW:16 }, wind:{ mode:"fixed", value:-8 }, setup:{ hp:{ player:75, bot:124 }, first:"player" }, ai:{ errA:3.55, errP:5.3, thinkMin:530, thinkMax:880, ability:false }, loadout:{ char:"dog", ability:true, autoAim:false }, target:{ kind:"win" } },
{ id:73, name:"Tanpa Ampun", arena:{ wallH:180, wallW:16 }, wind:{ mode:"range", max:9 }, setup:{ hp:{ player:75, bot:130 }, first:"player" }, ai:{ errA:3.5, errP:5.2, thinkMin:520, thinkMax:870, ability:true }, loadout:{ char:"cat", ability:true, autoAim:true }, target:{ kind:"win" } },
{ id:74, name:"Sembilan Nyawa", arena:{ wallH:165, wallW:16 }, wind:{ mode:"cycle", values:[9,-9,6,-6] }, setup:{ hp:{ player:75, bot:132 }, first:"player" }, ai:{ errA:3.45, errP:5.1, thinkMin:510, thinkMax:860, ability:true }, loadout:{ char:"dog", ability:true, autoAim:true }, target:{ kind:"win" } },
{ id:75, name:"Gigitan Maut", arena:{ wallH:175, wallW:16 }, wind:{ mode:"fixed", value:10 }, setup:{ hp:{ player:75, bot:132 }, first:"player" }, ai:{ errA:3.4, errP:5, thinkMin:500, thinkMax:850, ability:true }, loadout:{ char:"cat", ability:true, autoAim:true }, target:{ kind:"win" } },
{ id:76, name:"Tembok Terakhir", arena:{ wallH:200, wallW:16 }, wind:{ mode:"calm" }, setup:{ hp:{ player:80, bot:134 }, first:"player" }, ai:{ errA:3.35, errP:4.9, thinkMin:490, thinkMax:840, ability:true }, loadout:{ char:"dog", ability:true, autoAim:true }, target:{ kind:"win" } },
{ id:77, name:"Angin Neraka", arena:{ wallH:155, wallW:16 }, wind:{ mode:"cycle", values:[-10,10,-9,9,-8,8] }, setup:{ hp:{ player:80, bot:134 }, first:"player" }, ai:{ errA:3.3, errP:4.8, thinkMin:480, thinkMax:830, ability:true }, loadout:{ char:"cat", ability:true, autoAim:true }, target:{ kind:"win" } },
{ id:78, name:"Duel Sengit", arena:{ wallH:185, wallW:16 }, wind:{ mode:"range", max:10 }, setup:{ hp:{ player:80, bot:136 }, first:"player" }, ai:{ errA:3.25, errP:4.7, thinkMin:470, thinkMax:820, ability:true }, loadout:{ char:"dog", ability:true, autoAim:true }, target:{ kind:"turns", turns:9 } },
{ id:79, name:"Kucing Legenda", arena:{ wallH:180, wallW:16 }, wind:{ mode:"fixed", value:10 }, setup:{ hp:{ player:80, bot:136 }, first:"player" }, ai:{ errA:3.2, errP:4.6, thinkMin:460, thinkMax:810, ability:true }, loadout:{ char:"cat", ability:true, autoAim:true }, target:{ kind:"hp", hp:20 } },
{ id:80, name:"Anjing Legenda", arena:{ wallH:180, wallW:16 }, wind:{ mode:"fixed", value:-10 }, setup:{ hp:{ player:80, bot:138 }, first:"bot" }, ai:{ errA:3.15, errP:4.5, thinkMin:460, thinkMax:810, ability:true }, loadout:{ char:"dog", ability:true, autoAim:true }, target:{ kind:"hp", hp:20 } },
{ id:81, name:"Puncak Angin", arena:{ wallH:170, wallW:16 }, wind:{ mode:"cycle", values:[10,-10,8,-8,6,-6] }, setup:{ hp:{ player:85, bot:138 }, first:"player" }, ai:{ errA:3.1, errP:4.4, thinkMin:450, thinkMax:800, ability:true }, loadout:{ char:"cat", ability:true, autoAim:true }, target:{ kind:"win" } },
{ id:82, name:"Puncak Tembok", arena:{ wallH:200, wallW:16 }, wind:{ mode:"calm" }, setup:{ hp:{ player:85, bot:140 }, first:"player" }, ai:{ errA:3.05, errP:4.3, thinkMin:440, thinkMax:790, ability:true }, loadout:{ char:"dog", ability:true, autoAim:true }, target:{ kind:"win" } },
{ id:83, name:"Duel Bayangan 2", arena:{ wallH:190, wallW:16 }, wind:{ mode:"range", max:10 }, setup:{ hp:{ player:85, bot:140 }, first:"player" }, ai:{ errA:3, errP:4.2, thinkMin:430, thinkMax:780, ability:true }, loadout:{ char:"cat", ability:true, autoAim:true }, target:{ kind:"turns", turns:8 } },
{ id:84, name:"Anjing Tanpa Nama", arena:{ wallH:185, wallW:16 }, wind:{ mode:"fixed", value:9 }, setup:{ hp:{ player:85, bot:140 }, first:"player" }, ai:{ errA:2.95, errP:4.1, thinkMin:420, thinkMax:770, ability:true }, loadout:{ char:"dog", ability:true, autoAim:true }, target:{ kind:"win" } },
{ id:85, name:"Kucing Tanpa Nama", arena:{ wallH:185, wallW:16 }, wind:{ mode:"fixed", value:-9 }, setup:{ hp:{ player:85, bot:142 }, first:"bot" }, ai:{ errA:2.9, errP:4, thinkMin:410, thinkMax:760, ability:true }, loadout:{ char:"cat", ability:true, autoAim:true }, target:{ kind:"win" } },
{ id:86, name:"Tembok Titan", arena:{ wallH:200, wallW:16 }, wind:{ mode:"calm" }, setup:{ hp:{ player:90, bot:142 }, first:"player" }, ai:{ errA:2.85, errP:3.9, thinkMin:400, thinkMax:750, ability:true }, loadout:{ char:"dog", ability:true, autoAim:true }, target:{ kind:"win" } },
{ id:87, name:"Angin Titan", arena:{ wallH:175, wallW:16 }, wind:{ mode:"cycle", values:[10,-10,10,-10] }, setup:{ hp:{ player:90, bot:144 }, first:"player" }, ai:{ errA:2.8, errP:3.8, thinkMin:390, thinkMax:740, ability:true }, loadout:{ char:"cat", ability:true, autoAim:true }, target:{ kind:"win" } },
{ id:88, name:"Duel Kritis", arena:{ wallH:195, wallW:16 }, wind:{ mode:"range", max:10 }, setup:{ hp:{ player:90, bot:144 }, first:"player" }, ai:{ errA:2.75, errP:3.7, thinkMin:380, thinkMax:730, ability:true }, loadout:{ char:"dog", ability:true, autoAim:true }, target:{ kind:"hp", hp:20 } },
{ id:89, name:"Sisa Nyawa", arena:{ wallH:180, wallW:16 }, wind:{ mode:"fixed", value:10 }, setup:{ hp:{ player:90, bot:144 }, first:"player" }, ai:{ errA:2.7, errP:3.6, thinkMin:370, thinkMax:720, ability:true }, loadout:{ char:"cat", ability:true, autoAim:true }, target:{ kind:"hp", hp:20 } },
{ id:90, name:"Batu Terakhir", arena:{ wallH:200, wallW:16 }, wind:{ mode:"cycle", values:[-9,9,-7,7] }, setup:{ hp:{ player:90, bot:146 }, first:"bot" }, ai:{ errA:2.65, errP:3.5, thinkMin:360, thinkMax:710, ability:true }, loadout:{ char:"dog", ability:true, autoAim:true }, target:{ kind:"win" } },
{ id:91, name:"Kucing Abadi", arena:{ wallH:190, wallW:16 }, wind:{ mode:"range", max:9 }, setup:{ hp:{ player:90, bot:146 }, first:"player" }, ai:{ errA:2.6, errP:3.4, thinkMin:350, thinkMax:700, ability:true }, loadout:{ char:"cat", ability:true, autoAim:true }, target:{ kind:"win" } },
{ id:92, name:"Anjing Abadi", arena:{ wallH:190, wallW:16 }, wind:{ mode:"range", max:9 }, setup:{ hp:{ player:90, bot:148 }, first:"player" }, ai:{ errA:2.55, errP:3.3, thinkMin:340, thinkMax:690, ability:true }, loadout:{ char:"dog", ability:true, autoAim:true }, target:{ kind:"win" } },
{ id:93, name:"Duel Para Juara", arena:{ wallH:200, wallW:16 }, wind:{ mode:"cycle", values:[8,-8,10,-10] }, setup:{ hp:{ player:95, bot:148 }, first:"player" }, ai:{ errA:2.5, errP:3.2, thinkMin:330, thinkMax:680, ability:true }, loadout:{ char:"cat", ability:true, autoAim:true }, target:{ kind:"hp", hp:20 } },
{ id:94, name:"Tembok Akhir", arena:{ wallH:200, wallW:16 }, wind:{ mode:"calm" }, setup:{ hp:{ player:95, bot:150 }, first:"player" }, ai:{ errA:2.45, errP:3.1, thinkMin:320, thinkMax:670, ability:true }, loadout:{ char:"dog", ability:true, autoAim:true }, target:{ kind:"win" } },
{ id:95, name:"Angin Akhir", arena:{ wallH:180, wallW:16 }, wind:{ mode:"cycle", values:[10,-10,9,-9,8,-8] }, setup:{ hp:{ player:95, bot:150 }, first:"bot" }, ai:{ errA:2.4, errP:3, thinkMin:310, thinkMax:660, ability:true }, loadout:{ char:"cat", ability:true, autoAim:true }, target:{ kind:"win" } },
{ id:96, name:"Kucing Terakhir", arena:{ wallH:200, wallW:16 }, wind:{ mode:"fixed", value:10 }, setup:{ hp:{ player:100, bot:150 }, first:"player" }, ai:{ errA:2.35, errP:2.9, thinkMin:300, thinkMax:650, ability:true }, loadout:{ char:"cat", ability:true, autoAim:true }, target:{ kind:"win" } },
{ id:97, name:"Anjing Terakhir", arena:{ wallH:200, wallW:16 }, wind:{ mode:"fixed", value:-10 }, setup:{ hp:{ player:100, bot:150 }, first:"player" }, ai:{ errA:2.3, errP:2.8, thinkMin:300, thinkMax:650, ability:true }, loadout:{ char:"dog", ability:true, autoAim:true }, target:{ kind:"win" } },
{ id:98, name:"Gerbang Legenda", arena:{ wallH:200, wallW:16 }, wind:{ mode:"range", max:10 }, setup:{ hp:{ player:100, bot:152 }, first:"player" }, ai:{ errA:2.25, errP:2.7, thinkMin:290, thinkMax:640, ability:true }, loadout:{ char:"cat", ability:true, autoAim:true }, target:{ kind:"hp", hp:20 } },
{ id:99, name:"Penjaga Legenda", arena:{ wallH:200, wallW:16 }, wind:{ mode:"cycle", values:[-10,10,-9,9] }, setup:{ hp:{ player:100, bot:152 }, first:"bot" }, ai:{ errA:2.2, errP:2.6, thinkMin:280, thinkMax:630, ability:true }, loadout:{ char:"dog", ability:true, autoAim:true }, target:{ kind:"hp", hp:20 } },
{ id:100, name:"Raja Arena", arena:{ wallH:200, wallW:16 }, wind:{ mode:"cycle", values:[10,-10,8,-8,6,-6] }, setup:{ hp:{ player:100, bot:155 }, first:"bot" }, ai:{ errA:2.15, errP:2.5, thinkMin:270, thinkMax:620, ability:true }, loadout:{ char:null, ability:true, autoAim:true }, target:{ kind:"hp", hp:20 } }
];

/** Deterministic endless scenario for 101+, ported from the legacy generator. */
export function makeEndlessLevel(levelNum: number): DuelLevel {
  const num = Math.max(1, Math.floor(levelNum));
  const n = num - CAMPAIGN_LEVELS;
  const rng = mulberry32((num * 2654435761) >>> 0);
  const wallH = 90 + Math.floor(rng() * 110);
  const wallW = 12 + Math.floor(rng() * 9);
  const windRoll = rng();
  let wind: DuelLevel["wind"];
  if (windRoll < 0.18) wind = { mode: "calm" };
  else if (windRoll < 0.52) {
    wind = { mode: "range", max: Math.round(clamp(5 + n * 0.12, 5, 10) * 10) / 10 };
  } else if (windRoll < 0.8) {
    wind = { mode: "fixed", value: Math.round((rng() * 2 - 1) * 10 * 10) / 10 };
  } else {
    wind = { mode: "cycle", values: [10, -10, 7, -7].map((v) => Math.round(v * (0.6 + rng() * 0.4))) };
  }
  const errA = Math.round(Math.max(1.2, 2.15 - n * 0.015) * 100) / 100;
  const errP = Math.round(Math.max(1.6, 2.5 - n * 0.02) * 100) / 100;
  const botHp = Math.min(185, 155 + Math.floor(n * 0.8));
  const targetRoll = rng();
  const target: DuelLevel["target"] =
    targetRoll < 0.2 ? { kind: "hp", hp: 20 } : targetRoll < 0.3 ? { kind: "turns", turns: 8 } : { kind: "win" };
  return {
    id: num,
    name: `Endless ${n}`,
    arena: { wallH, wallW },
    wind,
    setup: { hp: { player: 100, bot: botHp }, first: rng() < 0.3 ? "bot" : "player" },
    ai: {
      errA,
      errP,
      thinkMin: Math.max(260, 620 - n * 3),
      thinkMax: Math.max(420, 900 - n * 4),
      ability: n % 4 !== 0,
    },
    loadout: { char: rng() < 0.5 ? "cat" : "dog", ability: true, autoAim: n % 9 !== 0 },
    target,
    endless: true,
  };
}

function difficultyFor(index: number): number {
  return Math.max(1, Math.min(10, 1 + Math.floor((index - 1) / 10)));
}

export const catVsDogCampaign: LevelCampaign<DuelLevel> = {
  gameId: "cat-vs-dog",
  levels: staticLevels("cat-vs-dog", LEGACY_LEVELS, { difficulty: difficultyFor }),
  generate(index) {
    const num = Math.max(1, Math.floor(index));
    return {
      id: `cat-vs-dog-${num}`,
      index: num,
      difficulty: 10,
      data: makeEndlessLevel(num),
    };
  },
};

export function levelConfig(index: number): DuelLevel {
  return getLevel(catVsDogCampaign, Math.max(1, Math.floor(index))).data;
}

export function levelLabel(index: number): string {
  return index > CAMPAIGN_LEVELS
    ? `Endless ${index - CAMPAIGN_LEVELS}`
    : `Level ${index}/${CAMPAIGN_LEVELS}`;
}
