/*
 * Campaign data for stickman-war. Levels 1-100 are the handcrafted LEVELS
 * table from Gaming/stickman-war.js (extracted verbatim); 101+ reuses the
 * legacy deterministic endless generator (seeded by level number).
 */
import { getLevel, staticLevels } from "../../engine/levels/campaign";
import type { LevelCampaign } from "../../engine/levels/types";
import {
  type StickmanLevel,
  clampLevel,
  generateCampaignLevel,
} from "./logic";

export const CAMPAIGN_LEVELS = 100;

/* Ported verbatim from Gaming/stickman-war.js (100 handcrafted levels). */
const LEGACY_LEVELS: readonly StickmanLevel[] = [
{"id":1,"name":"Padang Latihan","scenario":{"ebase":160,"inc":4,"iv":3.2,"mul":0.9,"pGold":90,"pBase":300,"pInc":8,"pIv":1.2,"eGold":20},"ai":{"sword":5,"archer":0.2,"shield":0.2,"medic":0.1},"objective":{"type":"destroy_base","label":"Ratakan markas lawan"}},
  {"id":2,"name":"Langkah Pertama","scenario":{"ebase":180,"inc":4,"iv":3,"mul":0.92,"pGold":80,"pBase":300,"pInc":8,"pIv":1.2,"eGold":25},"ai":{"sword":4,"archer":0.8,"shield":0.3,"medic":0.1},"objective":{"type":"destroy_base","label":"Ratakan markas lawan"}},
  {"id":3,"name":"Busur Pertama","scenario":{"ebase":190,"inc":5,"iv":3,"mul":0.94,"pGold":75,"pBase":300,"pInc":8,"pIv":1.2,"eGold":30},"ai":{"sword":2,"archer":4,"shield":0.4,"medic":0.1},"objective":{"type":"destroy_base","label":"Ratakan markas lawan"}},
  {"id":4,"name":"Tembok Kayu","scenario":{"ebase":200,"inc":5,"iv":2.9,"mul":0.96,"pGold":70,"pBase":300,"pInc":8,"pIv":1.2,"eGold":40},"ai":{"sword":2,"archer":1,"shield":4,"medic":0.2},"objective":{"type":"destroy_base","label":"Ratakan markas lawan"}},
  {"id":5,"name":"Medik Tiba","scenario":{"ebase":210,"inc":5,"iv":2.8,"mul":0.98,"pGold":70,"pBase":300,"pInc":8,"pIv":1.2,"eGold":40},"ai":{"sword":2,"archer":1,"shield":1.5,"medic":3},"objective":{"type":"destroy_base","label":"Ratakan markas lawan"}},
  {"id":6,"name":"Patroli Pagi","scenario":{"ebase":220,"inc":6,"iv":2.9,"mul":1,"pGold":60,"pBase":300,"pInc":8,"pIv":1.2,"eGold":40},"ai":{"sword":3,"archer":2,"shield":1,"medic":0.4},"objective":{"type":"destroy_base","label":"Ratakan markas lawan"}},
  {"id":7,"name":"Garis Sungai","scenario":{"ebase":230,"inc":6,"iv":2.8,"mul":1,"pGold":60,"pBase":300,"pInc":8,"pIv":1.2,"eGold":40},"ai":{"sword":2,"archer":3,"shield":1.5,"medic":0.5},"objective":{"type":"destroy_base","label":"Ratakan markas lawan"}},
  {"id":8,"name":"Dua Jalur","scenario":{"ebase":235,"inc":6,"iv":2.7,"mul":1.02,"pGold":60,"pBase":300,"pInc":8,"pIv":1.2,"eGold":40},"ai":{"sword":3,"archer":2,"shield":2,"medic":0.6},"objective":{"type":"destroy_base","label":"Ratakan markas lawan"}},
  {"id":9,"name":"Benteng Kecil","scenario":{"ebase":250,"inc":6,"iv":2.6,"mul":1.02,"pGold":60,"pBase":300,"pInc":8,"pIv":1.2,"eGold":50},"ai":{"sword":2,"archer":2,"shield":3,"medic":0.8},"objective":{"type":"destroy_base","label":"Ratakan markas lawan"}},
  {"id":10,"name":"Ujian Dasar","scenario":{"ebase":260,"inc":7,"iv":2.8,"mul":1.04,"pGold":60,"pBase":300,"pInc":8,"pIv":1.2,"eGold":40},"ai":{"sword":3,"archer":2,"shield":2,"medic":1},"objective":{"type":"destroy_base","label":"Ratakan markas lawan"}},
  {"id":11,"name":"Serbuan Fajar","scenario":{"ebase":250,"inc":7,"iv":2.7,"mul":1.04,"pGold":60,"pBase":300,"pInc":8,"pIv":1.2,"eGold":40},"ai":{"sword":4,"archer":1,"shield":1,"medic":0.5},"objective":{"type":"destroy_base","label":"Ratakan markas lawan"}},
  {"id":12,"name":"Hujan Panah","scenario":{"ebase":245,"inc":7,"iv":2.7,"mul":1.05,"pGold":60,"pBase":300,"pInc":8,"pIv":1.2,"eGold":40},"ai":{"sword":1,"archer":5,"shield":1,"medic":0.5},"objective":{"type":"destroy_base","label":"Ratakan markas lawan"}},
  {"id":13,"name":"Dinding Perisai","scenario":{"ebase":270,"inc":7,"iv":2.6,"mul":1.05,"pGold":60,"pBase":300,"pInc":8,"pIv":1.2,"eGold":40},"ai":{"sword":1.5,"archer":1,"shield":4.5,"medic":0.8},"objective":{"type":"destroy_base","label":"Ratakan markas lawan"}},
  {"id":14,"name":"Barisan Medis","scenario":{"ebase":255,"inc":7,"iv":2.6,"mul":1.06,"pGold":60,"pBase":300,"pInc":8,"pIv":1.2,"eGold":40},"ai":{"sword":2,"archer":1.5,"shield":1.5,"medic":3.5},"objective":{"type":"destroy_base","label":"Ratakan markas lawan"}},
  {"id":15,"name":"Lembah Kabut","scenario":{"ebase":275,"inc":7,"iv":2.5,"mul":1.06,"pGold":60,"pBase":300,"pInc":8,"pIv":1.2,"eGold":40},"ai":{"sword":3,"archer":2.5,"shield":2,"medic":1},"objective":{"type":"destroy_base","label":"Ratakan markas lawan"}},
  {"id":16,"name":"Jembatan Batu","scenario":{"ebase":280,"inc":8,"iv":2.7,"mul":1.06,"pGold":60,"pBase":300,"pInc":8,"pIv":1.2,"eGold":40},"ai":{"sword":2.5,"archer":2,"shield":2.5,"medic":1},"objective":{"type":"destroy_base","label":"Ratakan markas lawan"}},
  {"id":17,"name":"Tebing Angin","scenario":{"ebase":270,"inc":8,"iv":2.7,"mul":1.07,"pGold":60,"pBase":300,"pInc":8,"pIv":1.2,"eGold":40},"ai":{"sword":2,"archer":3.5,"shield":1.5,"medic":1},"objective":{"type":"destroy_base","label":"Ratakan markas lawan"}},
  {"id":18,"name":"Rawa Kelabu","scenario":{"ebase":290,"inc":8,"iv":2.7,"mul":1.07,"pGold":60,"pBase":300,"pInc":8,"pIv":1.2,"eGold":40},"ai":{"sword":3.5,"archer":1.5,"shield":2,"medic":1.2},"objective":{"type":"destroy_base","label":"Ratakan markas lawan"}},
  {"id":19,"name":"Bukit Besi","scenario":{"ebase":300,"inc":8,"iv":2.6,"mul":1.08,"pGold":60,"pBase":300,"pInc":8,"pIv":1.2,"eGold":40},"ai":{"sword":2,"archer":2,"shield":3.5,"medic":1.2},"objective":{"type":"destroy_base","label":"Ratakan markas lawan"}},
  {"id":20,"name":"Gerbang Utara","scenario":{"ebase":310,"inc":8,"iv":2.6,"mul":1.08,"pGold":60,"pBase":300,"pInc":8,"pIv":1.2,"eGold":40},"ai":{"sword":3,"archer":2.5,"shield":2,"medic":1.5},"objective":{"type":"destroy_base","label":"Ratakan markas lawan"}},
  {"id":21,"name":"Pasukan Campuran","scenario":{"ebase":300,"inc":8,"iv":2.5,"mul":1.09,"pGold":60,"pBase":300,"pInc":8,"pIv":1.2,"eGold":40},"ai":{"sword":2.5,"archer":2.5,"shield":2.5,"medic":1.5},"objective":{"type":"destroy_base","label":"Ratakan markas lawan"}},
  {"id":22,"name":"Tombak Senja","scenario":{"ebase":290,"inc":8,"iv":2.5,"mul":1.1,"pGold":60,"pBase":300,"pInc":8,"pIv":1.2,"eGold":40},"ai":{"sword":4.5,"archer":1.5,"shield":1.5,"medic":1},"objective":{"type":"destroy_base","label":"Ratakan markas lawan"}},
  {"id":23,"name":"Badai Panah","scenario":{"ebase":285,"inc":8,"iv":2.5,"mul":1.1,"pGold":60,"pBase":300,"pInc":8,"pIv":1.2,"eGold":40},"ai":{"sword":1,"archer":5.5,"shield":1,"medic":1.2},"objective":{"type":"destroy_base","label":"Ratakan markas lawan"}},
  {"id":24,"name":"Benteng Hidup","scenario":{"ebase":330,"inc":8,"iv":2.5,"mul":1.1,"pGold":60,"pBase":300,"pInc":8,"pIv":1.2,"eGold":40},"ai":{"sword":1.5,"archer":1.5,"shield":5,"medic":1.5},"objective":{"type":"destroy_base","label":"Ratakan markas lawan"}},
  {"id":25,"name":"Rumah Sakit Medan","scenario":{"ebase":300,"inc":8,"iv":2.4,"mul":1.1,"pGold":60,"pBase":300,"pInc":8,"pIv":1.2,"eGold":40},"ai":{"sword":2,"archer":2,"shield":2,"medic":4},"objective":{"type":"destroy_base","label":"Ratakan markas lawan"}},
  {"id":26,"name":"Gurun Panas","scenario":{"ebase":310,"inc":9,"iv":2.7,"mul":1.1,"pGold":60,"pBase":300,"pInc":8,"pIv":1.2,"eGold":40},"ai":{"sword":3,"archer":3,"shield":2,"medic":1},"objective":{"type":"destroy_base","label":"Ratakan markas lawan"}},
  {"id":27,"name":"Hutan Duri","scenario":{"ebase":320,"inc":9,"iv":2.7,"mul":1.11,"pGold":60,"pBase":300,"pInc":8,"pIv":1.2,"eGold":40},"ai":{"sword":3.5,"archer":2,"shield":2.5,"medic":1.2},"objective":{"type":"destroy_base","label":"Ratakan markas lawan"}},
  {"id":28,"name":"Pesisir Berkabut","scenario":{"ebase":315,"inc":9,"iv":2.6,"mul":1.11,"pGold":60,"pBase":300,"pInc":8,"pIv":1.2,"eGold":40},"ai":{"sword":2,"archer":4,"shield":2,"medic":1.5},"objective":{"type":"destroy_base","label":"Ratakan markas lawan"}},
  {"id":29,"name":"Tambang Tua","scenario":{"ebase":340,"inc":9,"iv":2.6,"mul":1.11,"pGold":50,"pBase":300,"pInc":8,"pIv":1.2,"eGold":40},"ai":{"sword":2.5,"archer":2,"shield":3.5,"medic":1.5},"objective":{"type":"destroy_base","label":"Ratakan markas lawan"}},
  {"id":30,"name":"Pengepungan Siang","scenario":{"ebase":330,"inc":9,"iv":2.6,"mul":1.12,"pGold":60,"pBase":300,"pInc":8,"pIv":1.2,"eGold":40},"ai":{"sword":3,"archer":2.5,"shield":2.5,"medic":1.5},"objective":{"type":"destroy_base","label":"Ratakan markas lawan"}},
  {"id":31,"name":"Ladang Bara","scenario":{"ebase":325,"inc":9,"iv":2.5,"mul":1.12,"pGold":60,"pBase":300,"pInc":8,"pIv":1.2,"eGold":40},"ai":{"sword":4,"archer":2.5,"shield":1.5,"medic":1},"objective":{"type":"destroy_base","label":"Ratakan markas lawan"}},
  {"id":32,"name":"Menara Bayangan","scenario":{"ebase":340,"inc":9,"iv":2.5,"mul":1.12,"pGold":60,"pBase":300,"pInc":8,"pIv":1.2,"eGold":40},"ai":{"sword":2,"archer":4.5,"shield":2,"medic":1.5},"objective":{"type":"destroy_base","label":"Ratakan markas lawan"}},
  {"id":33,"name":"Parit Baja","scenario":{"ebase":350,"inc":9,"iv":2.5,"mul":1.13,"pGold":60,"pBase":300,"pInc":8,"pIv":1.2,"eGold":40},"ai":{"sword":2,"archer":2,"shield":4.5,"medic":1.5},"objective":{"type":"destroy_base","label":"Ratakan markas lawan"}},
  {"id":34,"name":"Kafilah Terluka","scenario":{"ebase":320,"inc":9,"iv":2.4,"mul":1.12,"pGold":80,"pBase":300,"pInc":8,"pIv":1.2,"eGold":40},"ai":{"sword":2.5,"archer":2.5,"shield":2,"medic":3},"objective":{"type":"destroy_base","label":"Ratakan markas lawan"}},
  {"id":35,"name":"Gerbang Tengah","scenario":{"ebase":345,"inc":9,"iv":2.5,"mul":1.13,"pGold":60,"pBase":300,"pInc":8,"pIv":1.2,"eGold":40},"ai":{"sword":3,"archer":3,"shield":2.5,"medic":1.5},"objective":{"type":"destroy_base","label":"Ratakan markas lawan"}},
  {"id":36,"name":"Serbu Cepat","scenario":{"ebase":330,"inc":9,"iv":2.4,"mul":1.14,"pGold":60,"pBase":300,"pInc":8,"pIv":1.2,"eGold":40},"ai":{"sword":5,"archer":1.5,"shield":1,"medic":1},"objective":{"type":"destroy_base","label":"Ratakan markas lawan"}},
  {"id":37,"name":"Pemanah Tebing","scenario":{"ebase":330,"inc":9,"iv":2.4,"mul":1.14,"pGold":60,"pBase":300,"pInc":8,"pIv":1.2,"eGold":40},"ai":{"sword":1.5,"archer":5,"shield":1.5,"medic":1.5},"objective":{"type":"destroy_base","label":"Ratakan markas lawan"}},
  {"id":38,"name":"Perisai Ganda","scenario":{"ebase":360,"inc":9,"iv":2.4,"mul":1.14,"pGold":60,"pBase":300,"pInc":8,"pIv":1.2,"eGold":40},"ai":{"sword":1.5,"archer":2,"shield":5,"medic":2},"objective":{"type":"destroy_base","label":"Ratakan markas lawan"}},
  {"id":39,"name":"Klinik Perang","scenario":{"ebase":340,"inc":9,"iv":2.4,"mul":1.14,"pGold":60,"pBase":300,"pInc":8,"pIv":1.2,"eGold":40},"ai":{"sword":2,"archer":2,"shield":2.5,"medic":4.5},"objective":{"type":"destroy_base","label":"Ratakan markas lawan"}},
  {"id":40,"name":"Lembah Petir","scenario":{"ebase":350,"inc":10,"iv":2.6,"mul":1.14,"pGold":60,"pBase":300,"pInc":8,"pIv":1.2,"eGold":40},"ai":{"sword":3,"archer":3,"shield":2.5,"medic":1.5},"objective":{"type":"destroy_base","label":"Ratakan markas lawan"}},
  {"id":41,"name":"Benteng Pasir","scenario":{"ebase":360,"inc":10,"iv":2.6,"mul":1.15,"pGold":60,"pBase":300,"pInc":8,"pIv":1.2,"eGold":40},"ai":{"sword":2.5,"archer":2.5,"shield":3.5,"medic":1.5},"objective":{"type":"destroy_base","label":"Ratakan markas lawan"}},
  {"id":42,"name":"Malam Panjang","scenario":{"ebase":345,"inc":10,"iv":2.6,"mul":1.15,"pGold":60,"pBase":300,"pInc":8,"pIv":1.2,"eGold":40},"ai":{"sword":3.5,"archer":3,"shield":2,"medic":1.5},"objective":{"type":"destroy_base","label":"Ratakan markas lawan"}},
  {"id":43,"name":"Rute Perdagangan","scenario":{"ebase":370,"inc":10,"iv":2.5,"mul":1.15,"pGold":45,"pBase":300,"pInc":8,"pIv":1.2,"eGold":40},"ai":{"sword":2.5,"archer":2.5,"shield":3,"medic":2},"objective":{"type":"destroy_base","label":"Ratakan markas lawan"}},
  {"id":44,"name":"Serangan Balik","scenario":{"ebase":355,"inc":10,"iv":2.5,"mul":1.16,"pGold":60,"pBase":300,"pInc":8,"pIv":1.2,"eGold":40},"ai":{"sword":4,"archer":2.5,"shield":2,"medic":1.5},"objective":{"type":"destroy_base","label":"Ratakan markas lawan"}},
  {"id":45,"name":"Hujan Besi","scenario":{"ebase":350,"inc":10,"iv":2.5,"mul":1.16,"pGold":60,"pBase":300,"pInc":8,"pIv":1.2,"eGold":40},"ai":{"sword":1.5,"archer":5.5,"shield":2,"medic":1.5},"objective":{"type":"destroy_base","label":"Ratakan markas lawan"}},
  {"id":46,"name":"Tembok Ganda","scenario":{"ebase":380,"inc":10,"iv":2.5,"mul":1.16,"pGold":60,"pBase":300,"pInc":8,"pIv":1.2,"eGold":40},"ai":{"sword":2,"archer":2,"shield":5,"medic":2},"objective":{"type":"destroy_base","label":"Ratakan markas lawan"}},
  {"id":47,"name":"Rawa Merah","scenario":{"ebase":360,"inc":10,"iv":2.5,"mul":1.16,"pGold":60,"pBase":300,"pInc":8,"pIv":1.2,"eGold":40},"ai":{"sword":3,"archer":3,"shield":2.5,"medic":2.5},"objective":{"type":"destroy_base","label":"Ratakan markas lawan"}},
  {"id":48,"name":"Garda Depan","scenario":{"ebase":365,"inc":10,"iv":2.4,"mul":1.16,"pGold":60,"pBase":300,"pInc":8,"pIv":1.2,"eGold":40},"ai":{"sword":3.5,"archer":2.5,"shield":3,"medic":2},"objective":{"type":"destroy_base","label":"Ratakan markas lawan"}},
  {"id":49,"name":"Puncak Kabut","scenario":{"ebase":370,"inc":10,"iv":2.4,"mul":1.17,"pGold":60,"pBase":300,"pInc":8,"pIv":1.2,"eGold":40},"ai":{"sword":2.5,"archer":3.5,"shield":2.5,"medic":2},"objective":{"type":"destroy_base","label":"Ratakan markas lawan"}},
  {"id":50,"name":"Setengah Jalan","scenario":{"ebase":380,"inc":10,"iv":2.4,"mul":1.17,"pGold":60,"pBase":300,"pInc":8,"pIv":1.2,"eGold":60},"ai":{"sword":3,"archer":3,"shield":3,"medic":2},"objective":{"type":"destroy_base","label":"Ratakan markas lawan"}},
  {"id":51,"name":"Fajar Berdarah","scenario":{"ebase":370,"inc":10,"iv":2.4,"mul":1.18,"pGold":60,"pBase":300,"pInc":8,"pIv":1.2,"eGold":40},"ai":{"sword":4.5,"archer":2,"shield":2,"medic":1.5},"objective":{"type":"destroy_base","label":"Ratakan markas lawan"}},
  {"id":52,"name":"Badai Selatan","scenario":{"ebase":365,"inc":10,"iv":2.4,"mul":1.18,"pGold":60,"pBase":300,"pInc":8,"pIv":1.2,"eGold":40},"ai":{"sword":2,"archer":5,"shield":2,"medic":2},"objective":{"type":"destroy_base","label":"Ratakan markas lawan"}},
  {"id":53,"name":"Benteng Es","scenario":{"ebase":400,"inc":10,"iv":2.4,"mul":1.18,"pGold":60,"pBase":300,"pInc":8,"pIv":1.2,"eGold":40},"ai":{"sword":2,"archer":2,"shield":5.5,"medic":2},"objective":{"type":"destroy_base","label":"Ratakan markas lawan"}},
  {"id":54,"name":"Pasukan Sembuh","scenario":{"ebase":375,"inc":10,"iv":2.4,"mul":1.18,"pGold":60,"pBase":300,"pInc":8,"pIv":1.2,"eGold":40},"ai":{"sword":2.5,"archer":2.5,"shield":2.5,"medic":4.5},"objective":{"type":"destroy_base","label":"Ratakan markas lawan"}},
  {"id":55,"name":"Jurang Api","scenario":{"ebase":380,"inc":10,"iv":2.3,"mul":1.18,"pGold":60,"pBase":300,"pInc":8,"pIv":1.2,"eGold":40},"ai":{"sword":3.5,"archer":3,"shield":2.5,"medic":2},"objective":{"type":"destroy_base","label":"Ratakan markas lawan"}},
  {"id":56,"name":"Kota Terbakar","scenario":{"ebase":385,"inc":11,"iv":2.6,"mul":1.18,"pGold":60,"pBase":300,"pInc":8,"pIv":1.2,"eGold":40},"ai":{"sword":4,"archer":3,"shield":2,"medic":1.5},"objective":{"type":"destroy_base","label":"Ratakan markas lawan"}},
  {"id":57,"name":"Hutan Gelap","scenario":{"ebase":390,"inc":11,"iv":2.6,"mul":1.19,"pGold":60,"pBase":300,"pInc":8,"pIv":1.2,"eGold":40},"ai":{"sword":2.5,"archer":4,"shield":2.5,"medic":2},"objective":{"type":"destroy_base","label":"Ratakan markas lawan"}},
  {"id":58,"name":"Garis Terakhir","scenario":{"ebase":400,"inc":11,"iv":2.6,"mul":1.19,"pGold":60,"pBase":300,"pInc":8,"pIv":1.2,"eGold":40},"ai":{"sword":2.5,"archer":2.5,"shield":4,"medic":2.5},"objective":{"type":"destroy_base","label":"Ratakan markas lawan"}},
  {"id":59,"name":"Pabrik Perang","scenario":{"ebase":385,"inc":11,"iv":2.5,"mul":1.19,"pGold":50,"pBase":300,"pInc":8,"pIv":1.2,"eGold":40},"ai":{"sword":3,"archer":3,"shield":3,"medic":2.5},"objective":{"type":"destroy_base","label":"Ratakan markas lawan"}},
  {"id":60,"name":"Badai Gurun","scenario":{"ebase":395,"inc":11,"iv":2.5,"mul":1.2,"pGold":60,"pBase":300,"pInc":8,"pIv":1.2,"eGold":40},"ai":{"sword":3.5,"archer":3.5,"shield":2.5,"medic":2},"objective":{"type":"destroy_base","label":"Ratakan markas lawan"}},
  {"id":61,"name":"Pasukan Elite","scenario":{"ebase":400,"inc":11,"iv":2.5,"mul":1.2,"pGold":60,"pBase":300,"pInc":8,"pIv":1.2,"eGold":40},"ai":{"sword":3,"archer":3,"shield":3.5,"medic":2.5},"objective":{"type":"destroy_base","label":"Ratakan markas lawan"}},
  {"id":62,"name":"Serbu Malam","scenario":{"ebase":390,"inc":11,"iv":2.5,"mul":1.2,"pGold":60,"pBase":300,"pInc":8,"pIv":1.2,"eGold":40},"ai":{"sword":5,"archer":2,"shield":2,"medic":2},"objective":{"type":"destroy_base","label":"Ratakan markas lawan"}},
  {"id":63,"name":"Panah Beracun","scenario":{"ebase":385,"inc":11,"iv":2.5,"mul":1.21,"pGold":60,"pBase":300,"pInc":8,"pIv":1.2,"eGold":40},"ai":{"sword":2,"archer":5.5,"shield":2,"medic":2},"objective":{"type":"destroy_base","label":"Ratakan markas lawan"}},
  {"id":64,"name":"Tembok Besi","scenario":{"ebase":420,"inc":11,"iv":2.5,"mul":1.21,"pGold":60,"pBase":300,"pInc":8,"pIv":1.2,"eGold":40},"ai":{"sword":2,"archer":2.5,"shield":5.5,"medic":2.5},"objective":{"type":"destroy_base","label":"Ratakan markas lawan"}},
  {"id":65,"name":"Medan Merah","scenario":{"ebase":400,"inc":11,"iv":2.4,"mul":1.2,"pGold":60,"pBase":300,"pInc":8,"pIv":1.2,"eGold":40},"ai":{"sword":3.5,"archer":3,"shield":3,"medic":2.5},"objective":{"type":"destroy_base","label":"Ratakan markas lawan"}},
  {"id":66,"name":"Lembah Tengkorak","scenario":{"ebase":405,"inc":11,"iv":2.4,"mul":1.21,"pGold":60,"pBase":300,"pInc":8,"pIv":1.2,"eGold":40},"ai":{"sword":4,"archer":3,"shield":2.5,"medic":2},"objective":{"type":"destroy_base","label":"Ratakan markas lawan"}},
  {"id":67,"name":"Benteng Hitam","scenario":{"ebase":430,"inc":11,"iv":2.4,"mul":1.21,"pGold":60,"pBase":300,"pInc":8,"pIv":1.2,"eGold":40},"ai":{"sword":2.5,"archer":2.5,"shield":5,"medic":2.5},"objective":{"type":"destroy_base","label":"Ratakan markas lawan"}},
  {"id":68,"name":"Artileri Jauh","scenario":{"ebase":400,"inc":11,"iv":2.4,"mul":1.22,"pGold":60,"pBase":300,"pInc":8,"pIv":1.2,"eGold":40},"ai":{"sword":1.5,"archer":6,"shield":2,"medic":2.5},"objective":{"type":"destroy_base","label":"Ratakan markas lawan"}},
  {"id":69,"name":"Gelombang Baja","scenario":{"ebase":410,"inc":11,"iv":2.4,"mul":1.22,"pGold":60,"pBase":300,"pInc":8,"pIv":1.2,"eGold":40},"ai":{"sword":4.5,"archer":2.5,"shield":2.5,"medic":2},"objective":{"type":"destroy_base","label":"Ratakan markas lawan"}},
  {"id":70,"name":"Pengepungan Besar","scenario":{"ebase":420,"inc":11,"iv":2.3,"mul":1.21,"pGold":60,"pBase":300,"pInc":8,"pIv":1.2,"eGold":70},"ai":{"sword":3.5,"archer":3,"shield":3,"medic":2.5},"objective":{"type":"destroy_base","label":"Ratakan markas lawan"}},
  {"id":71,"name":"Kota Mati","scenario":{"ebase":415,"inc":12,"iv":2.6,"mul":1.22,"pGold":60,"pBase":300,"pInc":8,"pIv":1.2,"eGold":40},"ai":{"sword":3,"archer":3.5,"shield":3,"medic":2.5},"objective":{"type":"destroy_base","label":"Ratakan markas lawan"}},
  {"id":72,"name":"Jalur Neraka","scenario":{"ebase":410,"inc":12,"iv":2.6,"mul":1.22,"pGold":60,"pBase":300,"pInc":8,"pIv":1.2,"eGold":40},"ai":{"sword":4,"archer":3,"shield":2.5,"medic":2.5},"objective":{"type":"destroy_base","label":"Ratakan markas lawan"}},
  {"id":73,"name":"Perisai Abadi","scenario":{"ebase":440,"inc":12,"iv":2.6,"mul":1.22,"pGold":60,"pBase":300,"pInc":8,"pIv":1.2,"eGold":40},"ai":{"sword":2,"archer":2.5,"shield":5.5,"medic":3},"objective":{"type":"destroy_base","label":"Ratakan markas lawan"}},
  {"id":74,"name":"Hujan Meteor","scenario":{"ebase":405,"inc":12,"iv":2.5,"mul":1.22,"pGold":60,"pBase":300,"pInc":8,"pIv":1.2,"eGold":40},"ai":{"sword":2,"archer":5.5,"shield":2.5,"medic":2.5},"objective":{"type":"destroy_base","label":"Ratakan markas lawan"}},
  {"id":75,"name":"Benteng Ganda","scenario":{"ebase":435,"inc":12,"iv":2.5,"mul":1.22,"pGold":50,"pBase":300,"pInc":8,"pIv":1.2,"eGold":40},"ai":{"sword":3,"archer":3,"shield":4,"medic":3},"objective":{"type":"destroy_base","label":"Ratakan markas lawan"}},
  {"id":76,"name":"Medan Berduri","scenario":{"ebase":420,"inc":12,"iv":2.5,"mul":1.23,"pGold":60,"pBase":300,"pInc":8,"pIv":1.2,"eGold":40},"ai":{"sword":3.5,"archer":3.5,"shield":3,"medic":2.5},"objective":{"type":"destroy_base","label":"Ratakan markas lawan"}},
  {"id":77,"name":"Pasukan Hantu","scenario":{"ebase":415,"inc":12,"iv":2.5,"mul":1.23,"pGold":60,"pBase":300,"pInc":8,"pIv":1.2,"eGold":40},"ai":{"sword":4.5,"archer":3,"shield":2,"medic":2.5},"objective":{"type":"destroy_base","label":"Ratakan markas lawan"}},
  {"id":78,"name":"Dinding Api","scenario":{"ebase":430,"inc":12,"iv":2.5,"mul":1.23,"pGold":60,"pBase":300,"pInc":8,"pIv":1.2,"eGold":40},"ai":{"sword":2.5,"archer":4,"shield":3.5,"medic":3},"objective":{"type":"destroy_base","label":"Ratakan markas lawan"}},
  {"id":79,"name":"Serangan Total","scenario":{"ebase":425,"inc":12,"iv":2.5,"mul":1.23,"pGold":60,"pBase":300,"pInc":8,"pIv":1.2,"eGold":40},"ai":{"sword":4,"archer":3.5,"shield":3,"medic":2.5},"objective":{"type":"destroy_base","label":"Ratakan markas lawan"}},
  {"id":80,"name":"Gerbang Akhir","scenario":{"ebase":440,"inc":12,"iv":2.5,"mul":1.24,"pGold":60,"pBase":300,"pInc":8,"pIv":1.2,"eGold":40},"ai":{"sword":3.5,"archer":3.5,"shield":3.5,"medic":3},"objective":{"type":"destroy_base","label":"Ratakan markas lawan"}},
  {"id":81,"name":"Malam Tanpa Bulan","scenario":{"ebase":435,"inc":12,"iv":2.5,"mul":1.24,"pGold":60,"pBase":300,"pInc":8,"pIv":1.2,"eGold":40},"ai":{"sword":4,"archer":4,"shield":2.5,"medic":2.5},"objective":{"type":"destroy_base","label":"Ratakan markas lawan"}},
  {"id":82,"name":"Benteng Terakhir","scenario":{"ebase":455,"inc":12,"iv":2.5,"mul":1.24,"pGold":60,"pBase":300,"pInc":8,"pIv":1.2,"eGold":40},"ai":{"sword":2.5,"archer":3,"shield":5.5,"medic":3},"objective":{"type":"destroy_base","label":"Ratakan markas lawan"}},
  {"id":83,"name":"Lautan Panah","scenario":{"ebase":430,"inc":12,"iv":2.5,"mul":1.25,"pGold":60,"pBase":300,"pInc":8,"pIv":1.2,"eGold":40},"ai":{"sword":2,"archer":6,"shield":2.5,"medic":3},"objective":{"type":"destroy_base","label":"Ratakan markas lawan"}},
  {"id":84,"name":"Badai Pedang","scenario":{"ebase":435,"inc":12,"iv":2.5,"mul":1.25,"pGold":60,"pBase":300,"pInc":8,"pIv":1.2,"eGold":40},"ai":{"sword":5.5,"archer":2,"shield":2.5,"medic":2.5},"objective":{"type":"destroy_base","label":"Ratakan markas lawan"}},
  {"id":85,"name":"Parit Darah","scenario":{"ebase":445,"inc":12,"iv":2.5,"mul":1.24,"pGold":60,"pBase":300,"pInc":8,"pIv":1.2,"eGold":70},"ai":{"sword":3.5,"archer":3.5,"shield":3.5,"medic":3},"objective":{"type":"destroy_base","label":"Ratakan markas lawan"}},
  {"id":86,"name":"Kubah Baja","scenario":{"ebase":460,"inc":12,"iv":2.5,"mul":1.24,"pGold":60,"pBase":300,"pInc":8,"pIv":1.2,"eGold":40},"ai":{"sword":2.5,"archer":3,"shield":5,"medic":3.5},"objective":{"type":"destroy_base","label":"Ratakan markas lawan"}},
  {"id":87,"name":"Angin Maut","scenario":{"ebase":440,"inc":12,"iv":2.5,"mul":1.25,"pGold":60,"pBase":300,"pInc":8,"pIv":1.2,"eGold":40},"ai":{"sword":3,"archer":5,"shield":3,"medic":3},"objective":{"type":"destroy_base","label":"Ratakan markas lawan"}},
  {"id":88,"name":"Gempuran Pagi","scenario":{"ebase":445,"inc":12,"iv":2.5,"mul":1.25,"pGold":60,"pBase":300,"pInc":8,"pIv":1.2,"eGold":40},"ai":{"sword":4.5,"archer":3,"shield":3,"medic":2.5},"objective":{"type":"destroy_base","label":"Ratakan markas lawan"}},
  {"id":89,"name":"Benteng Abu","scenario":{"ebase":455,"inc":12,"iv":2.5,"mul":1.25,"pGold":60,"pBase":300,"pInc":8,"pIv":1.2,"eGold":40},"ai":{"sword":3,"archer":3.5,"shield":4.5,"medic":3},"objective":{"type":"destroy_base","label":"Ratakan markas lawan"}},
  {"id":90,"name":"Garis Depan Neraka","scenario":{"ebase":450,"inc":12,"iv":2.5,"mul":1.25,"pGold":60,"pBase":300,"pInc":8,"pIv":1.2,"eGold":40},"ai":{"sword":4,"archer":4,"shield":3,"medic":3},"objective":{"type":"destroy_base","label":"Ratakan markas lawan"}},
  {"id":91,"name":"Pasukan Kutukan","scenario":{"ebase":445,"inc":12,"iv":2.5,"mul":1.26,"pGold":60,"pBase":300,"pInc":8,"pIv":1.2,"eGold":40},"ai":{"sword":3.5,"archer":3.5,"shield":3.5,"medic":3.5},"objective":{"type":"destroy_base","label":"Ratakan markas lawan"}},
  {"id":92,"name":"Topan Besi","scenario":{"ebase":450,"inc":12,"iv":2.5,"mul":1.26,"pGold":60,"pBase":300,"pInc":8,"pIv":1.2,"eGold":40},"ai":{"sword":4.5,"archer":3.5,"shield":3,"medic":3},"objective":{"type":"destroy_base","label":"Ratakan markas lawan"}},
  {"id":93,"name":"Penjaga Gerbang","scenario":{"ebase":465,"inc":12,"iv":2.5,"mul":1.26,"pGold":60,"pBase":300,"pInc":8,"pIv":1.2,"eGold":40},"ai":{"sword":3,"archer":3,"shield":5.5,"medic":3.5},"objective":{"type":"destroy_base","label":"Ratakan markas lawan"}},
  {"id":94,"name":"Langit Merah","scenario":{"ebase":450,"inc":12,"iv":2.5,"mul":1.26,"pGold":60,"pBase":300,"pInc":8,"pIv":1.2,"eGold":75},"ai":{"sword":3.5,"archer":4,"shield":3.5,"medic":3},"objective":{"type":"destroy_base","label":"Ratakan markas lawan"}},
  {"id":95,"name":"Ambang Kehancuran","scenario":{"ebase":460,"inc":12,"iv":2.5,"mul":1.26,"pGold":60,"pBase":300,"pInc":8,"pIv":1.2,"eGold":40},"ai":{"sword":4,"archer":4,"shield":3.5,"medic":3},"objective":{"type":"destroy_base","label":"Ratakan markas lawan"}},
  {"id":96,"name":"Panglima Perang","scenario":{"ebase":465,"inc":12,"iv":2.5,"mul":1.27,"pGold":60,"pBase":300,"pInc":8,"pIv":1.2,"eGold":40},"ai":{"sword":4.5,"archer":3.5,"shield":3.5,"medic":3},"objective":{"type":"destroy_base","label":"Ratakan markas lawan"}},
  {"id":97,"name":"Benteng Kiamat","scenario":{"ebase":480,"inc":12,"iv":2.5,"mul":1.27,"pGold":60,"pBase":300,"pInc":8,"pIv":1.2,"eGold":40},"ai":{"sword":3,"archer":3.5,"shield":5.5,"medic":3.5},"objective":{"type":"destroy_base","label":"Ratakan markas lawan"}},
  {"id":98,"name":"Armada Terakhir","scenario":{"ebase":470,"inc":12,"iv":2.5,"mul":1.27,"pGold":60,"pBase":300,"pInc":8,"pIv":1.2,"eGold":40},"ai":{"sword":4,"archer":4.5,"shield":3.5,"medic":3.5},"objective":{"type":"destroy_base","label":"Ratakan markas lawan"}},
  {"id":99,"name":"Raja Medan","scenario":{"ebase":475,"inc":12,"iv":2.5,"mul":1.27,"pGold":60,"pBase":300,"pInc":8,"pIv":1.2,"eGold":80},"ai":{"sword":4,"archer":4,"shield":4,"medic":3.5},"objective":{"type":"destroy_base","label":"Ratakan markas lawan"}},
  {"id":100,"name":"Takhta Stickman","scenario":{"ebase":500,"inc":12,"iv":2.5,"mul":1.27,"pGold":70,"pBase":300,"pInc":8,"pIv":1.2,"eGold":80},"ai":{"sword":4,"archer":4,"shield":4,"medic":3.5},"objective":{"type":"destroy_base","label":"Kalahkan panglima terakhir dan ratakan markas lawan"}},
];

function difficultyFor(index: number): number {
  return Math.max(1, Math.min(10, 1 + Math.floor((index - 1) / 10)));
}

export const stickmanWarCampaign: LevelCampaign<StickmanLevel> = {
  gameId: "stickman-war",
  levels: staticLevels("stickman-war", LEGACY_LEVELS, { difficulty: difficultyFor }),
  generate(index) {
    return {
      id: `stickman-war-${String(index).padStart(3, "0")}`,
      index,
      difficulty: 10,
      data: generateCampaignLevel(index),
    };
  },
};

export function levelConfig(index: number): StickmanLevel {
  return getLevel(stickmanWarCampaign, clampLevel(index)).data;
}
