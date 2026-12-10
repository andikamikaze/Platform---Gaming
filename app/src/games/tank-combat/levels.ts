/*
 * Campaign data for tank-combat. Levels 1-100 are the handcrafted LEVELS table
 * from Gaming/tank-combat.js (extracted verbatim: name, scenery seed, stat
 * modifiers and enemy mix); 101+ reuses the legacy deterministic endless wave
 * generator, seeded by level number (never Math.random()).
 */
import { getLevel, staticLevels } from "../../engine/levels/campaign";
import type { LevelCampaign } from "../../engine/levels/types";
import { CAMPAIGN_TOTAL, type TankCombatLevel } from "./logic";

export const CAMPAIGN_LEVELS = CAMPAIGN_TOTAL;

/* Ported verbatim from Gaming/tank-combat.js (100 handcrafted levels). */
const LEGACY_LEVELS: readonly TankCombatLevel[] = [
  { id: 1, name: "Kontak Pertama", terrain: 101, target: "eliminate", mods: { hp: 105, dmg: 105, ehp: 85, edmg: 85 }, mix: [{ t: "light", elite: 0 }] },
  { id: 2, name: "Dua Sasaran", terrain: 102, target: "eliminate", mods: { hp: 105, dmg: 105, ehp: 85, edmg: 85 }, mix: [{ t: "light", elite: 0 }, { t: "light", elite: 0 }] },
  { id: 3, name: "Garis Depan", terrain: 103, target: "eliminate", mods: { hp: 106, dmg: 106, ehp: 88, edmg: 86 }, mix: [{ t: "light", elite: 0 }, { t: "medium", elite: 0 }] },
  { id: 4, name: "Si Lincah", terrain: 104, target: "eliminate", mods: { hp: 106, dmg: 106, ehp: 88, edmg: 86 }, mix: [{ t: "light", elite: 0 }, { t: "light", elite: 0 }] },
  { id: 5, name: "Meriam Pertama", terrain: 105, target: "eliminate", mods: { hp: 107, dmg: 107, ehp: 90, edmg: 88 }, mix: [{ t: "medium", elite: 0 }, { t: "light", elite: 0 }] },
  { id: 6, name: "Mortir Bukit", terrain: 106, target: "eliminate", mods: { hp: 107, dmg: 107, ehp: 90, edmg: 88 }, mix: [{ t: "mortar", elite: 0 }, { t: "light", elite: 0 }] },
  { id: 7, name: "Berlapis", terrain: 107, target: "eliminate", mods: { hp: 108, dmg: 108, ehp: 92, edmg: 90 }, mix: [{ t: "medium", elite: 0 }, { t: "medium", elite: 0 }] },
  { id: 8, name: "Penembak Jitu", terrain: 108, target: "eliminate", mods: { hp: 108, dmg: 108, ehp: 92, edmg: 90 }, mix: [{ t: "light", elite: 1 }] },
  { id: 9, name: "Tiga Arah", terrain: 109, target: "eliminate", mods: { hp: 109, dmg: 109, ehp: 94, edmg: 90 }, mix: [{ t: "light", elite: 0 }, { t: "medium", elite: 0 }, { t: "light", elite: 0 }] },
  { id: 10, name: "Ujian Pertama", terrain: 110, target: "eliminate", mods: { hp: 110, dmg: 110, ehp: 95, edmg: 92 }, mix: [{ t: "medium", elite: 0 }, { t: "mortar", elite: 0 }] },
  { id: 11, name: "Roket Ringan", terrain: 111, target: "eliminate", mods: { hp: 110, dmg: 110, ehp: 95, edmg: 90 }, mix: [{ t: "rocket", elite: 0 }, { t: "light", elite: 0 }] },
  { id: 12, name: "Baja Tebal", terrain: 112, target: "eliminate", mods: { hp: 111, dmg: 110, ehp: 96, edmg: 92 }, mix: [{ t: "mbt", elite: 0 }, { t: "medium", elite: 0 }] },
  { id: 13, name: "Dua Mortir", terrain: 113, target: "eliminate", mods: { hp: 111, dmg: 111, ehp: 96, edmg: 92 }, mix: [{ t: "mortar", elite: 0 }, { t: "mortar", elite: 0 }] },
  { id: 14, name: "Garis Bertahan", terrain: 114, target: "eliminate", mods: { hp: 112, dmg: 111, ehp: 98, edmg: 94 }, mix: [{ t: "medium", elite: 0 }, { t: "medium", elite: 0 }, { t: "medium", elite: 0 }] },
  { id: 15, name: "Elite Pertama", terrain: 115, target: "eliminate", mods: { hp: 112, dmg: 112, ehp: 98, edmg: 94 }, mix: [{ t: "light", elite: 1 }, { t: "medium", elite: 0 }] },
  { id: 16, name: "Artileri", terrain: 116, target: "eliminate", mods: { hp: 113, dmg: 112, ehp: 100, edmg: 95 }, mix: [{ t: "artillery", elite: 0 }, { t: "light", elite: 0 }] },
  { id: 17, name: "Hujan Roket", terrain: 117, target: "eliminate", mods: { hp: 113, dmg: 113, ehp: 100, edmg: 95 }, mix: [{ t: "rocket", elite: 0 }, { t: "rocket", elite: 0 }, { t: "medium", elite: 0 }] },
  { id: 18, name: "Benteng Kecil", terrain: 118, target: "eliminate", mods: { hp: 114, dmg: 113, ehp: 101, edmg: 96 }, mix: [{ t: "mbt", elite: 0 }, { t: "mortar", elite: 0 }, { t: "light", elite: 0 }] },
  { id: 19, name: "Salvo", terrain: 119, target: "eliminate", mods: { hp: 114, dmg: 114, ehp: 102, edmg: 96 }, mix: [{ t: "rocket", elite: 1 }, { t: "medium", elite: 0 }] },
  { id: 20, name: "Bos Mini", terrain: 120, target: "eliminate", mods: { hp: 115, dmg: 114, ehp: 102, edmg: 96 }, mix: [{ t: "bunker", elite: 0 }, { t: "medium", elite: 0 }] },
  { id: 21, name: "Tiga Menara", terrain: 121, target: "eliminate", mods: { hp: 115, dmg: 115, ehp: 102, edmg: 96 }, mix: [{ t: "medium", elite: 0 }, { t: "mortar", elite: 0 }, { t: "light", elite: 0 }] },
  { id: 22, name: "Peluru Berat", terrain: 122, target: "eliminate", mods: { hp: 116, dmg: 115, ehp: 104, edmg: 98 }, mix: [{ t: "artillery", elite: 0 }, { t: "mbt", elite: 0 }] },
  { id: 23, name: "Elite Ganda", terrain: 123, target: "eliminate", mods: { hp: 116, dmg: 116, ehp: 104, edmg: 98 }, mix: [{ t: "medium", elite: 1 }, { t: "rocket", elite: 1 }] },
  { id: 24, name: "Garis Api", terrain: 124, target: "eliminate", mods: { hp: 117, dmg: 116, ehp: 105, edmg: 98 }, mix: [{ t: "light", elite: 0 }, { t: "rocket", elite: 0 }, { t: "mortar", elite: 0 }] },
  { id: 25, name: "Mortir Jauh", terrain: 125, target: "eliminate", mods: { hp: 117, dmg: 117, ehp: 106, edmg: 99 }, mix: [{ t: "mortar", elite: 1 }, { t: "medium", elite: 0 }] },
  { id: 26, name: "Tank Tempur", terrain: 126, target: "eliminate", mods: { hp: 118, dmg: 117, ehp: 106, edmg: 100 }, mix: [{ t: "mbt", elite: 0 }, { t: "mbt", elite: 0 }, { t: "light", elite: 0 }] },
  { id: 27, name: "Roket Salvo", terrain: 127, target: "eliminate", mods: { hp: 118, dmg: 118, ehp: 107, edmg: 100 }, mix: [{ t: "rocket", elite: 0 }, { t: "rocket", elite: 0 }, { t: "rocket", elite: 0 }] },
  { id: 28, name: "Artileri Berat", terrain: 128, target: "eliminate", mods: { hp: 119, dmg: 118, ehp: 108, edmg: 100 }, mix: [{ t: "artillery", elite: 0 }, { t: "artillery", elite: 0 }] },
  { id: 29, name: "Pengepungan", terrain: 129, target: "eliminate", mods: { hp: 119, dmg: 119, ehp: 108, edmg: 101 }, mix: [{ t: "medium", elite: 0 }, { t: "mortar", elite: 0 }, { t: "mbt", elite: 0 }, { t: "light", elite: 0 }] },
  { id: 30, name: "Bos Bunker II", terrain: 130, target: "eliminate", mods: { hp: 120, dmg: 119, ehp: 108, edmg: 101 }, mix: [{ t: "bunker", elite: 0 }, { t: "rocket", elite: 0 }, { t: "medium", elite: 0 }] },
  { id: 31, name: "Lembah Baja", terrain: 131, target: "eliminate", mods: { hp: 120, dmg: 119, ehp: 108, edmg: 100 }, mix: [{ t: "mbt", elite: 0 }, { t: "mbt", elite: 0 }, { t: "mortar", elite: 0 }] },
  { id: 32, name: "Elite Mortir", terrain: 132, target: "eliminate", mods: { hp: 120, dmg: 120, ehp: 109, edmg: 101 }, mix: [{ t: "mortar", elite: 1 }, { t: "medium", elite: 1 }] },
  { id: 33, name: "Tiga Artileri", terrain: 133, target: "eliminate", mods: { hp: 121, dmg: 120, ehp: 110, edmg: 101 }, mix: [{ t: "artillery", elite: 0 }, { t: "artillery", elite: 0 }, { t: "artillery", elite: 0 }] },
  { id: 34, name: "Roket Elite", terrain: 134, target: "eliminate", mods: { hp: 121, dmg: 121, ehp: 110, edmg: 102 }, mix: [{ t: "rocket", elite: 1 }, { t: "rocket", elite: 0 }] },
  { id: 35, name: "Garis Panjang", terrain: 135, target: "eliminate", mods: { hp: 122, dmg: 121, ehp: 110, edmg: 102 }, mix: [{ t: "light", elite: 0 }, { t: "medium", elite: 0 }, { t: "mbt", elite: 0 }, { t: "rocket", elite: 0 }] },
  { id: 36, name: "Bunker Mortir", terrain: 136, target: "eliminate", mods: { hp: 122, dmg: 122, ehp: 111, edmg: 102 }, mix: [{ t: "bunker", elite: 0 }, { t: "mortar", elite: 0 }, { t: "light", elite: 0 }] },
  { id: 37, name: "Tempur Elite", terrain: 137, target: "eliminate", mods: { hp: 123, dmg: 122, ehp: 112, edmg: 103 }, mix: [{ t: "mbt", elite: 1 }, { t: "medium", elite: 0 }] },
  { id: 38, name: "Hujan Peluru", terrain: 138, target: "eliminate", mods: { hp: 123, dmg: 123, ehp: 112, edmg: 103 }, mix: [{ t: "rocket", elite: 0 }, { t: "rocket", elite: 0 }, { t: "rocket", elite: 0 }, { t: "rocket", elite: 0 }] },
  { id: 39, name: "Artileri Elite", terrain: 139, target: "eliminate", mods: { hp: 124, dmg: 123, ehp: 113, edmg: 104 }, mix: [{ t: "artillery", elite: 1 }, { t: "mbt", elite: 0 }] },
  { id: 40, name: "Bos Bunker III", terrain: 140, target: "eliminate", mods: { hp: 124, dmg: 124, ehp: 113, edmg: 104 }, mix: [{ t: "bunker", elite: 0 }, { t: "artillery", elite: 0 }, { t: "rocket", elite: 0 }] },
  { id: 41, name: "Skuadron Ringan", terrain: 141, target: "eliminate", mods: { hp: 125, dmg: 124, ehp: 113, edmg: 103 }, mix: [{ t: "light", elite: 1 }, { t: "light", elite: 1 }, { t: "light", elite: 0 }] },
  { id: 42, name: "Garis Mortir", terrain: 142, target: "eliminate", mods: { hp: 125, dmg: 125, ehp: 114, edmg: 104 }, mix: [{ t: "mortar", elite: 0 }, { t: "mortar", elite: 0 }, { t: "mortar", elite: 0 }] },
  { id: 43, name: "Baja Berlapis", terrain: 143, target: "eliminate", mods: { hp: 126, dmg: 125, ehp: 114, edmg: 104 }, mix: [{ t: "mbt", elite: 0 }, { t: "mbt", elite: 0 }, { t: "mbt", elite: 0 }] },
  { id: 44, name: "Roket Bertubi", terrain: 144, target: "eliminate", mods: { hp: 126, dmg: 126, ehp: 115, edmg: 105 }, mix: [{ t: "rocket", elite: 0 }, { t: "rocket", elite: 0 }, { t: "rocket", elite: 0 }, { t: "rocket", elite: 0 }] },
  { id: 45, name: "Artileri Ganda", terrain: 145, target: "eliminate", mods: { hp: 127, dmg: 126, ehp: 115, edmg: 105 }, mix: [{ t: "artillery", elite: 1 }, { t: "artillery", elite: 0 }] },
  { id: 46, name: "Campuran", terrain: 146, target: "eliminate", mods: { hp: 127, dmg: 127, ehp: 116, edmg: 105 }, mix: [{ t: "medium", elite: 0 }, { t: "rocket", elite: 0 }, { t: "mbt", elite: 0 }, { t: "mortar", elite: 0 }] },
  { id: 47, name: "Bos Bunker IV", terrain: 147, target: "eliminate", mods: { hp: 128, dmg: 127, ehp: 116, edmg: 106 }, mix: [{ t: "bunker", elite: 0 }, { t: "mbt", elite: 0 }, { t: "rocket", elite: 0 }, { t: "light", elite: 0 }] },
  { id: 48, name: "Elite Berat", terrain: 148, target: "eliminate", mods: { hp: 128, dmg: 128, ehp: 117, edmg: 106 }, mix: [{ t: "mbt", elite: 1 }, { t: "artillery", elite: 1 }] },
  { id: 49, name: "Garis Pertahanan", terrain: 149, target: "eliminate", mods: { hp: 129, dmg: 128, ehp: 117, edmg: 106 }, mix: [{ t: "mortar", elite: 0 }, { t: "medium", elite: 0 }, { t: "mbt", elite: 0 }, { t: "artillery", elite: 0 }] },
  { id: 50, name: "Setengah Jalan", terrain: 150, target: "eliminate", mods: { hp: 130, dmg: 129, ehp: 118, edmg: 107 }, mix: [{ t: "bunker", elite: 0 }, { t: "artillery", elite: 0 }, { t: "mortar", elite: 0 }, { t: "rocket", elite: 0 }] },
  { id: 51, name: "Lembah Roket", terrain: 151, target: "eliminate", mods: { hp: 130, dmg: 129, ehp: 118, edmg: 106 }, mix: [{ t: "rocket", elite: 1 }, { t: "rocket", elite: 0 }, { t: "rocket", elite: 1 }] },
  { id: 52, name: "Baja Kembar", terrain: 152, target: "eliminate", mods: { hp: 130, dmg: 130, ehp: 118, edmg: 107 }, mix: [{ t: "mbt", elite: 1 }, { t: "mbt", elite: 1 }] },
  { id: 53, name: "Mortir Jitu", terrain: 153, target: "eliminate", mods: { hp: 131, dmg: 130, ehp: 119, edmg: 107 }, mix: [{ t: "mortar", elite: 1 }, { t: "mortar", elite: 1 }, { t: "light", elite: 0 }] },
  { id: 54, name: "Artileri Panjang", terrain: 154, target: "eliminate", mods: { hp: 131, dmg: 131, ehp: 119, edmg: 108 }, mix: [{ t: "artillery", elite: 0 }, { t: "artillery", elite: 0 }, { t: "artillery", elite: 0 }] },
  { id: 55, name: "Tembok Depan", terrain: 155, target: "eliminate", mods: { hp: 132, dmg: 131, ehp: 120, edmg: 108 }, mix: [{ t: "medium", elite: 0 }, { t: "medium", elite: 0 }, { t: "medium", elite: 0 }, { t: "medium", elite: 0 }] },
  { id: 56, name: "Bos Bunker V", terrain: 156, target: "eliminate", mods: { hp: 132, dmg: 132, ehp: 120, edmg: 108 }, mix: [{ t: "bunker", elite: 0 }, { t: "artillery", elite: 0 }, { t: "mbt", elite: 0 }, { t: "rocket", elite: 0 }] },
  { id: 57, name: "Roket Salvo Elite", terrain: 157, target: "eliminate", mods: { hp: 133, dmg: 132, ehp: 121, edmg: 109 }, mix: [{ t: "rocket", elite: 1 }, { t: "rocket", elite: 1 }, { t: "rocket", elite: 0 }] },
  { id: 58, name: "Batalyon Tempur", terrain: 158, target: "eliminate", mods: { hp: 133, dmg: 133, ehp: 121, edmg: 109 }, mix: [{ t: "mbt", elite: 0 }, { t: "mbt", elite: 0 }, { t: "mbt", elite: 0 }] },
  { id: 59, name: "Artileri Mortir", terrain: 159, target: "eliminate", mods: { hp: 134, dmg: 133, ehp: 122, edmg: 110 }, mix: [{ t: "artillery", elite: 0 }, { t: "mortar", elite: 0 }, { t: "artillery", elite: 0 }] },
  { id: 60, name: "Bos Baja", terrain: 160, target: "eliminate", mods: { hp: 134, dmg: 134, ehp: 122, edmg: 110 }, mix: [{ t: "bunker", elite: 0 }, { t: "mbt", elite: 1 }, { t: "rocket", elite: 0 }] },
  { id: 61, name: "Hujan Baja", terrain: 161, target: "eliminate", mods: { hp: 135, dmg: 134, ehp: 122, edmg: 109 }, mix: [{ t: "mbt", elite: 0 }, { t: "mbt", elite: 0 }, { t: "mbt", elite: 0 }, { t: "mbt", elite: 0 }] },
  { id: 62, name: "Hujan Mortir", terrain: 162, target: "eliminate", mods: { hp: 135, dmg: 135, ehp: 123, edmg: 110 }, mix: [{ t: "mortar", elite: 1 }, { t: "mortar", elite: 1 }, { t: "mortar", elite: 0 }] },
  { id: 63, name: "Badai Roket", terrain: 163, target: "eliminate", mods: { hp: 136, dmg: 135, ehp: 123, edmg: 110 }, mix: [{ t: "rocket", elite: 0 }, { t: "rocket", elite: 0 }, { t: "rocket", elite: 0 }, { t: "rocket", elite: 0 }] },
  { id: 64, name: "Artileri Gila", terrain: 164, target: "eliminate", mods: { hp: 136, dmg: 136, ehp: 124, edmg: 111 }, mix: [{ t: "artillery", elite: 1 }, { t: "artillery", elite: 0 }, { t: "artillery", elite: 0 }] },
  { id: 65, name: "Campuran Elite", terrain: 165, target: "eliminate", mods: { hp: 137, dmg: 136, ehp: 124, edmg: 111 }, mix: [{ t: "medium", elite: 1 }, { t: "rocket", elite: 1 }, { t: "mbt", elite: 0 }] },
  { id: 66, name: "Bos Bunker VI", terrain: 166, target: "eliminate", mods: { hp: 137, dmg: 137, ehp: 125, edmg: 111 }, mix: [{ t: "bunker", elite: 0 }, { t: "artillery", elite: 0 }, { t: "artillery", elite: 0 }, { t: "mortar", elite: 0 }] },
  { id: 67, name: "Barisan Baja", terrain: 167, target: "eliminate", mods: { hp: 138, dmg: 137, ehp: 125, edmg: 112 }, mix: [{ t: "light", elite: 0 }, { t: "medium", elite: 0 }, { t: "rocket", elite: 0 }, { t: "mbt", elite: 0 }, { t: "artillery", elite: 0 }] },
  { id: 68, name: "Baja Elite", terrain: 168, target: "eliminate", mods: { hp: 138, dmg: 138, ehp: 126, edmg: 112 }, mix: [{ t: "mbt", elite: 1 }, { t: "mbt", elite: 1 }] },
  { id: 69, name: "Mortir Artileri", terrain: 169, target: "eliminate", mods: { hp: 139, dmg: 138, ehp: 126, edmg: 112 }, mix: [{ t: "mortar", elite: 0 }, { t: "artillery", elite: 0 }, { t: "mortar", elite: 0 }, { t: "artillery", elite: 0 }] },
  { id: 70, name: "Bos Tengah", terrain: 170, target: "eliminate", mods: { hp: 139, dmg: 139, ehp: 127, edmg: 113 }, mix: [{ t: "bunker", elite: 0 }, { t: "mbt", elite: 0 }, { t: "artillery", elite: 0 }, { t: "rocket", elite: 0 }] },
  { id: 71, name: "Skuadron Roket", terrain: 171, target: "eliminate", mods: { hp: 140, dmg: 139, ehp: 126, edmg: 112 }, mix: [{ t: "rocket", elite: 1 }, { t: "rocket", elite: 0 }, { t: "rocket", elite: 1 }, { t: "rocket", elite: 0 }] },
  { id: 72, name: "Baja Raksasa", terrain: 172, target: "eliminate", mods: { hp: 140, dmg: 140, ehp: 127, edmg: 113 }, mix: [{ t: "mbt", elite: 1 }, { t: "mbt", elite: 0 }, { t: "mbt", elite: 1 }] },
  { id: 73, name: "Mortir Berat", terrain: 173, target: "eliminate", mods: { hp: 141, dmg: 140, ehp: 127, edmg: 113 }, mix: [{ t: "mortar", elite: 0 }, { t: "mortar", elite: 1 }, { t: "mortar", elite: 0 }, { t: "mortar", elite: 0 }] },
  { id: 74, name: "Artileri Maut", terrain: 174, target: "eliminate", mods: { hp: 141, dmg: 141, ehp: 128, edmg: 114 }, mix: [{ t: "artillery", elite: 1 }, { t: "artillery", elite: 1 }, { t: "artillery", elite: 0 }] },
  { id: 75, name: "Garis Campuran", terrain: 175, target: "eliminate", mods: { hp: 142, dmg: 141, ehp: 128, edmg: 114 }, mix: [{ t: "medium", elite: 1 }, { t: "mortar", elite: 0 }, { t: "mbt", elite: 0 }, { t: "rocket", elite: 0 }, { t: "artillery", elite: 0 }] },
  { id: 76, name: "Bos Bunker VII", terrain: 176, target: "eliminate", mods: { hp: 142, dmg: 142, ehp: 129, edmg: 114 }, mix: [{ t: "bunker", elite: 0 }, { t: "rocket", elite: 1 }, { t: "mbt", elite: 0 }, { t: "artillery", elite: 0 }] },
  { id: 77, name: "Roket Hujan", terrain: 177, target: "eliminate", mods: { hp: 143, dmg: 142, ehp: 129, edmg: 115 }, mix: [{ t: "rocket", elite: 0 }, { t: "rocket", elite: 0 }, { t: "rocket", elite: 0 }, { t: "rocket", elite: 0 }, { t: "rocket", elite: 0 }] },
  { id: 78, name: "Kembar Maut", terrain: 178, target: "eliminate", mods: { hp: 143, dmg: 143, ehp: 130, edmg: 115 }, mix: [{ t: "mbt", elite: 1 }, { t: "artillery", elite: 1 }] },
  { id: 79, name: "Mortir Presisi", terrain: 179, target: "eliminate", mods: { hp: 144, dmg: 143, ehp: 130, edmg: 115 }, mix: [{ t: "mortar", elite: 1 }, { t: "mortar", elite: 1 }, { t: "mortar", elite: 1 }] },
  { id: 80, name: "Bos Artileri", terrain: 180, target: "eliminate", mods: { hp: 144, dmg: 144, ehp: 131, edmg: 116 }, mix: [{ t: "bunker", elite: 0 }, { t: "artillery", elite: 1 }, { t: "artillery", elite: 0 }, { t: "artillery", elite: 0 }] },
  { id: 81, name: "Neraka Roket", terrain: 181, target: "eliminate", mods: { hp: 145, dmg: 144, ehp: 130, edmg: 114 }, mix: [{ t: "rocket", elite: 1 }, { t: "rocket", elite: 1 }, { t: "rocket", elite: 0 }, { t: "rocket", elite: 1 }] },
  { id: 82, name: "Baja Maksimal", terrain: 182, target: "eliminate", mods: { hp: 145, dmg: 145, ehp: 131, edmg: 115 }, mix: [{ t: "mbt", elite: 1 }, { t: "mbt", elite: 1 }, { t: "mbt", elite: 1 }] },
  { id: 83, name: "Mortir Gila", terrain: 183, target: "eliminate", mods: { hp: 146, dmg: 145, ehp: 131, edmg: 115 }, mix: [{ t: "mortar", elite: 0 }, { t: "mortar", elite: 0 }, { t: "mortar", elite: 0 }, { t: "mortar", elite: 1 }] },
  { id: 84, name: "Artileri Neraka", terrain: 184, target: "eliminate", mods: { hp: 146, dmg: 146, ehp: 132, edmg: 116 }, mix: [{ t: "artillery", elite: 1 }, { t: "artillery", elite: 1 }, { t: "artillery", elite: 0 }, { t: "artillery", elite: 0 }] },
  { id: 85, name: "Garis Terakhir", terrain: 185, target: "eliminate", mods: { hp: 147, dmg: 146, ehp: 132, edmg: 116 }, mix: [{ t: "light", elite: 1 }, { t: "medium", elite: 0 }, { t: "mortar", elite: 0 }, { t: "mbt", elite: 0 }, { t: "rocket", elite: 0 }, { t: "artillery", elite: 0 }] },
  { id: 86, name: "Bos Bunker VIII", terrain: 186, target: "eliminate", mods: { hp: 147, dmg: 147, ehp: 133, edmg: 116 }, mix: [{ t: "bunker", elite: 0 }, { t: "artillery", elite: 1 }, { t: "mbt", elite: 1 }, { t: "rocket", elite: 0 }, { t: "mortar", elite: 0 }] },
  { id: 87, name: "Roket Maut", terrain: 187, target: "eliminate", mods: { hp: 148, dmg: 147, ehp: 133, edmg: 117 }, mix: [{ t: "rocket", elite: 1 }, { t: "rocket", elite: 1 }, { t: "rocket", elite: 1 }] },
  { id: 88, name: "Baja Maut", terrain: 188, target: "eliminate", mods: { hp: 148, dmg: 148, ehp: 134, edmg: 117 }, mix: [{ t: "mbt", elite: 1 }, { t: "mbt", elite: 1 }, { t: "mortar", elite: 1 }] },
  { id: 89, name: "Duet Meriam", terrain: 189, target: "eliminate", mods: { hp: 149, dmg: 148, ehp: 134, edmg: 117 }, mix: [{ t: "artillery", elite: 0 }, { t: "mortar", elite: 0 }, { t: "artillery", elite: 0 }, { t: "mortar", elite: 0 }] },
  { id: 90, name: "Bos Baja II", terrain: 190, target: "eliminate", mods: { hp: 149, dmg: 149, ehp: 135, edmg: 118 }, mix: [{ t: "bunker", elite: 0 }, { t: "mbt", elite: 1 }, { t: "artillery", elite: 1 }, { t: "rocket", elite: 0 }] },
  { id: 91, name: "Skuadron Akhir", terrain: 191, target: "eliminate", mods: { hp: 150, dmg: 149, ehp: 134, edmg: 116 }, mix: [{ t: "light", elite: 1 }, { t: "medium", elite: 1 }, { t: "rocket", elite: 0 }, { t: "mbt", elite: 0 }, { t: "artillery", elite: 0 }, { t: "mortar", elite: 0 }] },
  { id: 92, name: "Baja Akhir", terrain: 192, target: "eliminate", mods: { hp: 150, dmg: 150, ehp: 135, edmg: 117 }, mix: [{ t: "mbt", elite: 1 }, { t: "mbt", elite: 1 }, { t: "mbt", elite: 1 }, { t: "mbt", elite: 0 }] },
  { id: 93, name: "Mortir Akhir", terrain: 193, target: "eliminate", mods: { hp: 151, dmg: 150, ehp: 135, edmg: 117 }, mix: [{ t: "mortar", elite: 1 }, { t: "mortar", elite: 0 }, { t: "mortar", elite: 1 }, { t: "mortar", elite: 0 }] },
  { id: 94, name: "Artileri Akhir", terrain: 194, target: "eliminate", mods: { hp: 151, dmg: 151, ehp: 136, edmg: 118 }, mix: [{ t: "artillery", elite: 1 }, { t: "artillery", elite: 0 }, { t: "artillery", elite: 1 }, { t: "artillery", elite: 0 }] },
  { id: 95, name: "Roket Akhir", terrain: 195, target: "eliminate", mods: { hp: 152, dmg: 151, ehp: 136, edmg: 118 }, mix: [{ t: "rocket", elite: 1 }, { t: "rocket", elite: 0 }, { t: "rocket", elite: 1 }, { t: "rocket", elite: 0 }, { t: "rocket", elite: 0 }] },
  { id: 96, name: "Bos Bunker IX", terrain: 196, target: "eliminate", mods: { hp: 152, dmg: 152, ehp: 137, edmg: 118 }, mix: [{ t: "bunker", elite: 0 }, { t: "artillery", elite: 1 }, { t: "mbt", elite: 1 }, { t: "rocket", elite: 0 }, { t: "mortar", elite: 0 }] },
  { id: 97, name: "Campuran Akhir", terrain: 197, target: "eliminate", mods: { hp: 153, dmg: 152, ehp: 137, edmg: 119 }, mix: [{ t: "medium", elite: 1 }, { t: "mortar", elite: 0 }, { t: "mbt", elite: 0 }, { t: "rocket", elite: 0 }, { t: "artillery", elite: 0 }, { t: "light", elite: 0 }] },
  { id: 98, name: "Elite Akhir", terrain: 198, target: "eliminate", mods: { hp: 153, dmg: 153, ehp: 138, edmg: 119 }, mix: [{ t: "mbt", elite: 1 }, { t: "artillery", elite: 1 }, { t: "mortar", elite: 1 }, { t: "rocket", elite: 1 }] },
  { id: 99, name: "Gerbang Terakhir", terrain: 199, target: "eliminate", mods: { hp: 155, dmg: 154, ehp: 139, edmg: 120 }, mix: [{ t: "bunker", elite: 0 }, { t: "mbt", elite: 1 }, { t: "artillery", elite: 1 }, { t: "rocket", elite: 0 }, { t: "mortar", elite: 0 }] },
  { id: 100, name: "Bos Agung", terrain: 200, target: "eliminate", mods: { hp: 160, dmg: 155, ehp: 140, edmg: 120 }, mix: [{ t: "bunker", elite: 0 }, { t: "artillery", elite: 1 }, { t: "mbt", elite: 1 }, { t: "mortar", elite: 1 }, { t: "rocket", elite: 0 }, { t: "light", elite: 0 }] },
];

/** Deterministic scenery/enemy seed for endless level n (legacy formula). */
export function endlessSeed(n: number): number {
  return (n * 2654435761) >>> 0;
}

export function clampLevel(n: number): number {
  return Math.max(1, Math.floor(Number(n) || 1));
}

export const tankCombatCampaign: LevelCampaign<TankCombatLevel> = {
  gameId: "tank-combat",
  levels: staticLevels("tank-combat", LEGACY_LEVELS, {
    difficulty: (index) => Math.min(10, Math.ceil(index / 10)),
  }),
  generate(index) {
    const n = clampLevel(index);
    return {
      id: `tank-combat-${n}`,
      index: n,
      difficulty: 10,
      data: {
        id: n,
        name: `Endless ${n - CAMPAIGN_TOTAL}`,
        terrain: endlessSeed(n),
        target: "eliminate",
        mods: {},
        mix: null,
        endless: true,
      },
    };
  },
};

export function levelConfig(index: number): TankCombatLevel {
  return getLevel(tankCombatCampaign, clampLevel(index)).data;
}

export function isEndless(index: number): boolean {
  return index > CAMPAIGN_LEVELS;
}

export function levelLabel(index: number): string {
  return index > CAMPAIGN_LEVELS ? `Endless ${index - CAMPAIGN_LEVELS}` : `${index}/${CAMPAIGN_LEVELS}`;
}
