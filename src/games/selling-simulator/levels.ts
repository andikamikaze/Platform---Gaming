/*
 * Campaign data for selling-simulator. Levels 1-100 are the handcrafted
 * LEVEL_SPECS table from Gaming/selling-simulator.js (extracted verbatim);
 * 101+ reuses the legacy deterministic endless generator.
 */
import { getLevel, staticLevels } from "../../engine/levels/campaign";
import type { LevelCampaign, LevelEnvelope } from "../../engine/levels/types";
import {
  clamp,
  seed,
  type LevelMods,
  type LevelStart,
  type ScriptedEvent,
  type ScriptedEventType,
  type SellingLevelData,
  type Weather,
} from "./logic";

export const SELLING_LEVELS = 100;

type LevelSpec = readonly [
  number,
  string,
  number,
  number,
  Weather,
  number,
  number,
  LevelStart,
  LevelMods,
  readonly { atMin: number; type: ScriptedEventType }[],
];

const LEVEL_SPECS: readonly LevelSpec[] = [
        // 1-10: Tutorial / warung baru
        [1,"Warung Pertama",120000,2,"Cerah",360,1320,{money:300000,rep:50,energy:100,stockMul:1,ingMul:1},{spawnMul:1.15,patienceMul:1.2,priceMul:1},[]],
        [2,"Sarapan Tetangga",150000,3,"Cerah",360,1320,{money:0,rep:0,energy:100,stockMul:1,ingMul:1},{spawnMul:1.1,patienceMul:1.15,priceMul:1},[]],
        [3,"Menu Nasi Rame",180000,4,"Cerah",360,1320,{money:0,rep:0,energy:100,stockMul:1,ingMul:1},{spawnMul:1.05,patienceMul:1.1,priceMul:1},[{atMin:720,type:"big"}]],
        [4,"Siang yang Ramai",220000,5,"Berawan",360,1320,{money:0,rep:0,energy:100,stockMul:1,ingMul:1},{spawnMul:1,patienceMul:1.1,priceMul:1},[{atMin:660,type:"big"}]],
        [5,"Belajar Kembalian",250000,5,"Cerah",360,1320,{money:0,rep:0,energy:100,stockMul:1,ingMul:1},{spawnMul:1,patienceMul:1.05,priceMul:1},[{atMin:900,type:"big"}]],
        [6,"Hujan Tipis",280000,6,"Hujan",360,1320,{money:0,rep:0,energy:100,stockMul:1,ingMul:1},{spawnMul:1.05,patienceMul:1.1,priceMul:1},[{atMin:780,type:"shower"}]],
        [7,"Jumat Berkah",320000,7,"Cerah",360,1320,{money:0,rep:0,energy:100,stockMul:1,ingMul:1},{spawnMul:0.98,patienceMul:1.05,priceMul:1},[{atMin:690,type:"big"}]],
        [8,"Promo Pertama",350000,8,"Cerah",360,1320,{money:0,rep:0,energy:100,stockMul:1.1,ingMul:1},{spawnMul:0.95,patienceMul:1.05,priceMul:1},[{atMin:600,type:"big"},{atMin:1020,type:"big"}]],
        [9,"Malam Mingguan",380000,8,"Berawan",360,1350,{money:0,rep:0,energy:100,stockMul:1,ingMul:1},{spawnMul:0.95,patienceMul:1,priceMul:1},[{atMin:1140,type:"big"}]],
        [10,"Ujian Minggu 1",420000,10,"Cerah",360,1320,{money:0,rep:0,energy:100,stockMul:1,ingMul:1},{spawnMul:0.92,patienceMul:1,priceMul:1},[{atMin:720,type:"big"},{atMin:1080,type:"big"}]],
        // 11-25: Awal berkembang
        [11,"Pasar Pagi",450000,10,"Cerah",330,1320,{money:0,rep:0,energy:100,stockMul:1.1,ingMul:1.1},{spawnMul:0.92,patienceMul:1,priceMul:1},[{atMin:480,type:"big"}]],
        [12,"Pelanggan Tetap",480000,11,"Cerah",360,1320,{money:0,rep:0,energy:100,stockMul:1,ingMul:1},{spawnMul:0.9,patienceMul:1,priceMul:1},[{atMin:720,type:"big"}]],
        [13,"Cuaca Panas",500000,11,"Cerah",360,1320,{money:0,rep:0,energy:100,stockMul:1,ingMul:1},{spawnMul:0.9,patienceMul:0.95,priceMul:1},[{atMin:840,type:"shower"}]],
        [14,"Hujan Deras",520000,12,"Hujan",360,1320,{money:0,rep:0,energy:100,stockMul:1,ingMul:1},{spawnMul:0.95,patienceMul:1.05,priceMul:1},[{atMin:660,type:"rain"},{atMin:1020,type:"big"}]],
        [15,"Gajian Kampung",560000,12,"Cerah",360,1320,{money:0,rep:0,energy:100,stockMul:1.1,ingMul:1},{spawnMul:0.88,patienceMul:1,priceMul:1.02},[{atMin:600,type:"big"},{atMin:1140,type:"big"}]],
        [16,"Order Bungkus",580000,13,"Berawan",360,1320,{money:0,rep:0,energy:100,stockMul:1,ingMul:1},{spawnMul:0.9,patienceMul:0.98,priceMul:1},[{atMin:780,type:"big"}]],
        [17,"Kerja Bakti",600000,13,"Cerah",360,1320,{money:0,rep:0,energy:100,stockMul:1.1,ingMul:1},{spawnMul:0.88,patienceMul:1,priceMul:1},[{atMin:540,type:"big"},{atMin:900,type:"big"}]],
        [18,"Mati Lampu",620000,14,"Berawan",360,1320,{money:0,rep:0,energy:100,stockMul:1,ingMul:1},{spawnMul:0.9,patienceMul:0.95,priceMul:1},[{atMin:780,type:"blackout"},{atMin:1080,type:"big"}]],
        [19,"Lomba Masak",650000,14,"Cerah",360,1320,{money:0,rep:0,energy:100,stockMul:1,ingMul:1.1},{spawnMul:0.86,patienceMul:0.95,priceMul:1},[{atMin:720,type:"big"}]],
        [20,"Puncak Bulan",700000,15,"Cerah",360,1320,{money:0,rep:0,energy:100,stockMul:1.1,ingMul:1.1},{spawnMul:0.85,patienceMul:0.95,priceMul:1.02},[{atMin:660,type:"big"},{atMin:1020,type:"big"}]],
        [21,"Pagi Mendung",720000,15,"Berawan",330,1320,{money:0,rep:0,energy:100,stockMul:1,ingMul:1},{spawnMul:0.86,patienceMul:0.98,priceMul:1},[{atMin:480,type:"big"}]],
        [22,"Serbuan Anak Sekolah",750000,16,"Cerah",360,1320,{money:0,rep:0,energy:100,stockMul:1.1,ingMul:1},{spawnMul:0.84,patienceMul:0.95,priceMul:1},[{atMin:900,type:"big"},{atMin:960,type:"big"}]],
        [23,"Harga Naik",780000,16,"Cerah",360,1320,{money:0,rep:0,energy:100,stockMul:1,ingMul:0.9},{spawnMul:0.86,patienceMul:0.95,priceMul:1.05},[{atMin:720,type:"big"}]],
        [24,"Hujan Petir",800000,17,"Hujan",360,1290,{money:0,rep:0,energy:100,stockMul:1,ingMul:1},{spawnMul:0.9,patienceMul:0.95,priceMul:1},[{atMin:600,type:"blackout"},{atMin:960,type:"rain"}]],
        [25,"Separuh Jalan",850000,18,"Cerah",360,1320,{money:0,rep:0,energy:100,stockMul:1.15,ingMul:1.1},{spawnMul:0.82,patienceMul:0.95,priceMul:1.02},[{atMin:660,type:"big"},{atMin:1080,type:"big"}]],
        // 26-40: Ramai & variasi
        [26,"Rombongan Arisan",880000,18,"Cerah",360,1320,{money:0,rep:0,energy:100,stockMul:1.1,ingMul:1},{spawnMul:0.82,patienceMul:0.93,priceMul:1},[{atMin:840,type:"big"},{atMin:870,type:"big"}]],
        [27,"Hari Sial",900000,18,"Berawan",360,1320,{money:0,rep:0,energy:100,stockMul:1,ingMul:1},{spawnMul:0.84,patienceMul:0.92,priceMul:1},[{atMin:600,type:"blackout"},{atMin:1020,type:"thief"}]],
        [28,"Festival Kecil",950000,20,"Cerah",330,1350,{money:0,rep:0,energy:100,stockMul:1.2,ingMul:1.1},{spawnMul:0.8,patienceMul:0.95,priceMul:1.03},[{atMin:480,type:"big"},{atMin:900,type:"big"},{atMin:1200,type:"big"}]],
        [29,"Pelanggan Rewel",980000,20,"Cerah",360,1320,{money:0,rep:0,energy:100,stockMul:1,ingMul:1},{spawnMul:0.82,patienceMul:0.88,priceMul:1},[{atMin:720,type:"big"}]],
        [30,"Banjir Kanal",1000000,20,"Hujan",360,1290,{money:0,rep:0,energy:100,stockMul:1,ingMul:1},{spawnMul:0.9,patienceMul:0.9,priceMul:1},[{atMin:540,type:"rain"},{atMin:780,type:"blackout"}]],
        [31,"Shift Panjang",1050000,21,"Cerah",330,1380,{money:0,rep:0,energy:100,stockMul:1.2,ingMul:1.1},{spawnMul:0.82,patienceMul:0.92,priceMul:1},[{atMin:720,type:"big"},{atMin:1140,type:"big"}]],
        [32,"Warung Viral",1100000,22,"Cerah",360,1320,{money:0,rep:0,energy:100,stockMul:1.2,ingMul:1.1},{spawnMul:0.76,patienceMul:0.9,priceMul:1.05},[{atMin:600,type:"big"},{atMin:840,type:"big"},{atMin:1080,type:"big"}]],
        [33,"Stok Tipis",1120000,22,"Berawan",360,1320,{money:0,rep:0,energy:100,stockMul:0.8,ingMul:0.8},{spawnMul:0.84,patienceMul:0.92,priceMul:1},[{atMin:720,type:"big"}]],
        [34,"Borongan Kantor",1150000,23,"Cerah",360,1320,{money:0,rep:0,energy:100,stockMul:1.2,ingMul:1.1},{spawnMul:0.82,patienceMul:0.9,priceMul:1},[{atMin:660,type:"big"},{atMin:690,type:"big"},{atMin:720,type:"big"}]],
        [35,"Minggu Sibuk",1200000,24,"Cerah",330,1320,{money:0,rep:0,energy:100,stockMul:1.1,ingMul:1},{spawnMul:0.8,patienceMul:0.9,priceMul:1.02},[{atMin:480,type:"big"},{atMin:960,type:"big"}]],
        [36,"Hujan Seharian",1220000,24,"Hujan",360,1320,{money:0,rep:0,energy:100,stockMul:1,ingMul:1},{spawnMul:0.92,patienceMul:0.95,priceMul:1},[{atMin:600,type:"rain"},{atMin:900,type:"rain"},{atMin:1140,type:"big"}]],
        [37,"Promo Gila",1250000,25,"Cerah",360,1320,{money:0,rep:0,energy:100,stockMul:1.2,ingMul:1.1},{spawnMul:0.78,patienceMul:0.9,priceMul:0.95},[{atMin:540,type:"big"},{atMin:780,type:"big"},{atMin:1020,type:"big"}]],
        [38,"Pelanggan Malam",1280000,25,"Berawan",420,1410,{money:0,rep:0,energy:100,stockMul:1.1,ingMul:1},{spawnMul:0.8,patienceMul:0.9,priceMul:1},[{atMin:1200,type:"big"},{atMin:1260,type:"big"}]],
        [39,"Audit Rasa",1300000,26,"Cerah",360,1320,{money:0,rep:0,energy:100,stockMul:1,ingMul:1},{spawnMul:0.8,patienceMul:0.85,priceMul:1.05},[{atMin:720,type:"big"}]],
        [40,"Ujian Tengah",1400000,28,"Cerah",360,1320,{money:0,rep:0,energy:100,stockMul:1.2,ingMul:1.1},{spawnMul:0.76,patienceMul:0.88,priceMul:1.02},[{atMin:600,type:"big"},{atMin:900,type:"blackout"},{atMin:1140,type:"big"}]],
        // 41-60: Sulit / operasi serius
        [41,"Serbuan Pabrik",1450000,28,"Cerah",330,1320,{money:0,rep:0,energy:100,stockMul:1.2,ingMul:1.1},{spawnMul:0.76,patienceMul:0.88,priceMul:1},[{atMin:480,type:"big"},{atMin:510,type:"big"},{atMin:900,type:"big"}]],
        [42,"Cuaca Ekstrem",1480000,28,"Hujan",360,1290,{money:0,rep:0,energy:100,stockMul:1,ingMul:1},{spawnMul:0.85,patienceMul:0.85,priceMul:1},[{atMin:600,type:"blackout"},{atMin:840,type:"rain"},{atMin:1080,type:"big"}]],
        [43,"Bahan Mahal",1500000,29,"Berawan",360,1320,{money:0,rep:0,energy:100,stockMul:0.9,ingMul:0.8},{spawnMul:0.78,patienceMul:0.88,priceMul:1.08},[{atMin:720,type:"big"}]],
        [44,"Antrean Panjang",1550000,30,"Cerah",360,1320,{money:0,rep:0,energy:100,stockMul:1.2,ingMul:1.1},{spawnMul:0.74,patienceMul:0.86,priceMul:1},[{atMin:660,type:"big"},{atMin:720,type:"big"},{atMin:1080,type:"big"}]],
        [45,"Jumat Padat",1600000,30,"Cerah",360,1350,{money:0,rep:0,energy:100,stockMul:1.2,ingMul:1.1},{spawnMul:0.74,patienceMul:0.88,priceMul:1.02},[{atMin:690,type:"big"},{atMin:1200,type:"big"}]],
        [46,"Komplain Beruntun",1620000,30,"Cerah",360,1320,{money:0,rep:0,energy:100,stockMul:1,ingMul:1},{spawnMul:0.76,patienceMul:0.8,priceMul:1},[{atMin:780,type:"big"},{atMin:960,type:"thief"}]],
        [47,"Malam Takbiran",1650000,31,"Berawan",420,1410,{money:0,rep:0,energy:100,stockMul:1.3,ingMul:1.2},{spawnMul:0.72,patienceMul:0.9,priceMul:1.03},[{atMin:1080,type:"big"},{atMin:1200,type:"big"},{atMin:1260,type:"big"}]],
        [48,"Blackout Panjang",1680000,31,"Hujan",360,1320,{money:0,rep:0,energy:100,stockMul:1.1,ingMul:1},{spawnMul:0.82,patienceMul:0.85,priceMul:1},[{atMin:600,type:"blackout"},{atMin:900,type:"blackout"}]],
        [49,"Order Spesial",1700000,32,"Cerah",360,1320,{money:0,rep:0,energy:100,stockMul:1.2,ingMul:1.1},{spawnMul:0.74,patienceMul:0.86,priceMul:1.05},[{atMin:720,type:"big"},{atMin:750,type:"big"}]],
        [50,"Setengah Abad",1800000,34,"Cerah",330,1350,{money:0,rep:0,energy:100,stockMul:1.3,ingMul:1.2},{spawnMul:0.72,patienceMul:0.86,priceMul:1.03},[{atMin:480,type:"big"},{atMin:840,type:"big"},{atMin:1140,type:"big"}]],
        [51,"Pasar Sengit",1850000,34,"Cerah",360,1320,{money:0,rep:0,energy:100,stockMul:1.1,ingMul:1},{spawnMul:0.72,patienceMul:0.84,priceMul:1},[{atMin:660,type:"big"},{atMin:1020,type:"big"}]],
        [52,"Hujan & Listrik",1880000,34,"Hujan",360,1290,{money:0,rep:0,energy:100,stockMul:1.1,ingMul:1},{spawnMul:0.78,patienceMul:0.84,priceMul:1},[{atMin:540,type:"rain"},{atMin:780,type:"blackout"},{atMin:1080,type:"big"}]],
        [53,"Menu Langka",1900000,35,"Berawan",360,1320,{money:0,rep:0,energy:100,stockMul:0.85,ingMul:0.85},{spawnMul:0.74,patienceMul:0.86,priceMul:1.08},[{atMin:720,type:"big"}]],
        [54,"Rush Hour",1950000,36,"Cerah",360,1320,{money:0,rep:0,energy:100,stockMul:1.25,ingMul:1.15},{spawnMul:0.7,patienceMul:0.84,priceMul:1},[{atMin:720,type:"big"},{atMin:780,type:"big"},{atMin:840,type:"big"}]],
        [55,"Kritik Pedas",2000000,36,"Cerah",360,1320,{money:0,rep:0,energy:100,stockMul:1.1,ingMul:1},{spawnMul:0.72,patienceMul:0.78,priceMul:1},[{atMin:900,type:"big"}]],
        [56,"Bahan Terbatas",2050000,36,"Berawan",360,1320,{money:0,rep:0,energy:100,stockMul:0.8,ingMul:0.75},{spawnMul:0.76,patienceMul:0.86,priceMul:1.1},[{atMin:660,type:"big"}]],
        [57,"Minggu Penuh",2100000,38,"Cerah",330,1350,{money:0,rep:0,energy:100,stockMul:1.3,ingMul:1.2},{spawnMul:0.7,patienceMul:0.84,priceMul:1.02},[{atMin:480,type:"big"},{atMin:900,type:"big"},{atMin:1200,type:"big"}]],
        [58,"Badai",2150000,38,"Hujan",360,1290,{money:0,rep:0,energy:100,stockMul:1.1,ingMul:1},{spawnMul:0.8,patienceMul:0.82,priceMul:1},[{atMin:540,type:"blackout"},{atMin:720,type:"rain"},{atMin:960,type:"blackout"}]],
        [59,"Borongan Besar",2200000,38,"Cerah",360,1320,{money:0,rep:0,energy:100,stockMul:1.35,ingMul:1.2},{spawnMul:0.72,patienceMul:0.84,priceMul:1.04},[{atMin:600,type:"big"},{atMin:630,type:"big"},{atMin:1020,type:"big"}]],
        [60,"Target Korporat",2300000,40,"Cerah",360,1320,{money:0,rep:0,energy:100,stockMul:1.3,ingMul:1.2},{spawnMul:0.7,patienceMul:0.82,priceMul:1.03},[{atMin:660,type:"big"},{atMin:900,type:"big"},{atMin:1140,type:"big"}]],
        // 61-80: Expert
        [61,"Reputasi Dipertaruhkan",2350000,40,"Berawan",360,1320,{money:0,rep:0,energy:100,stockMul:1.1,ingMul:1},{spawnMul:0.7,patienceMul:0.78,priceMul:1},[{atMin:720,type:"thief"},{atMin:1020,type:"big"}]],
        [62,"Jam Sibuk Ganda",2400000,42,"Cerah",330,1320,{money:0,rep:0,energy:100,stockMul:1.3,ingMul:1.2},{spawnMul:0.68,patienceMul:0.82,priceMul:1},[{atMin:480,type:"big"},{atMin:540,type:"big"},{atMin:1080,type:"big"},{atMin:1140,type:"big"}]],
        [63,"Cuaca Buruk",2450000,42,"Hujan",360,1260,{money:0,rep:0,energy:100,stockMul:1.1,ingMul:1},{spawnMul:0.76,patienceMul:0.8,priceMul:1},[{atMin:600,type:"blackout"},{atMin:840,type:"rain"},{atMin:1020,type:"blackout"}]],
        [64,"Harga Tinggi",2500000,42,"Cerah",360,1320,{money:0,rep:0,energy:100,stockMul:1,ingMul:0.9},{spawnMul:0.72,patienceMul:0.78,priceMul:1.1},[{atMin:720,type:"big"}]],
        [65,"Maraton Ramadhan",2550000,44,"Berawan",420,1410,{money:0,rep:0,energy:100,stockMul:1.4,ingMul:1.3},{spawnMul:0.68,patienceMul:0.84,priceMul:1.02},[{atMin:1020,type:"big"},{atMin:1080,type:"big"},{atMin:1140,type:"big"}]],
        [66,"Stok Krisis",2600000,44,"Cerah",360,1320,{money:0,rep:0,energy:100,stockMul:0.75,ingMul:0.7},{spawnMul:0.74,patienceMul:0.82,priceMul:1.12},[{atMin:660,type:"big"},{atMin:960,type:"big"}]],
        [67,"Operasi Malam",2650000,44,"Berawan",420,1440,{money:0,rep:0,energy:100,stockMul:1.3,ingMul:1.2},{spawnMul:0.7,patienceMul:0.8,priceMul:1.03},[{atMin:1200,type:"big"},{atMin:1260,type:"big"},{atMin:1320,type:"big"}]],
        [68,"Kombo Bencana",2700000,45,"Hujan",360,1290,{money:0,rep:0,energy:100,stockMul:1.1,ingMul:1},{spawnMul:0.74,patienceMul:0.78,priceMul:1},[{atMin:540,type:"blackout"},{atMin:780,type:"thief"},{atMin:1020,type:"rain"}]],
        [69,"Pesta Kampung",2800000,46,"Cerah",330,1380,{money:0,rep:0,energy:100,stockMul:1.4,ingMul:1.3},{spawnMul:0.66,patienceMul:0.82,priceMul:1.05},[{atMin:480,type:"big"},{atMin:720,type:"big"},{atMin:960,type:"big"},{atMin:1200,type:"big"}]],
        [70,"Ujian Master",2900000,48,"Cerah",360,1320,{money:0,rep:0,energy:100,stockMul:1.3,ingMul:1.2},{spawnMul:0.66,patienceMul:0.78,priceMul:1.03},[{atMin:600,type:"big"},{atMin:840,type:"blackout"},{atMin:1080,type:"big"}]],
        [71,"Serangan Lapar",2950000,48,"Cerah",330,1320,{money:0,rep:0,energy:100,stockMul:1.3,ingMul:1.2},{spawnMul:0.65,patienceMul:0.8,priceMul:1},[{atMin:480,type:"big"},{atMin:540,type:"big"},{atMin:900,type:"big"},{atMin:960,type:"big"}]],
        [72,"Badai Petir",3000000,48,"Hujan",360,1260,{money:0,rep:0,energy:100,stockMul:1.1,ingMul:1},{spawnMul:0.72,patienceMul:0.76,priceMul:1},[{atMin:540,type:"blackout"},{atMin:720,type:"blackout"},{atMin:960,type:"rain"}]],
        [73,"Inflasi",3050000,48,"Berawan",360,1320,{money:0,rep:0,energy:100,stockMul:0.85,ingMul:0.75},{spawnMul:0.7,patienceMul:0.78,priceMul:1.12},[{atMin:720,type:"big"}]],
        [74,"Double Shift",3100000,50,"Cerah",300,1410,{money:0,rep:0,energy:100,stockMul:1.4,ingMul:1.3},{spawnMul:0.68,patienceMul:0.8,priceMul:1.02},[{atMin:480,type:"big"},{atMin:840,type:"big"},{atMin:1200,type:"big"}]],
        [75,"Pelanggan VIP",3200000,50,"Cerah",360,1320,{money:0,rep:0,energy:100,stockMul:1.2,ingMul:1.1},{spawnMul:0.68,patienceMul:0.75,priceMul:1.08},[{atMin:660,type:"big"},{atMin:1020,type:"big"}]],
        [76,"Krisis Minyak",3250000,50,"Berawan",360,1320,{money:0,rep:0,energy:100,stockMul:0.9,ingMul:0.7},{spawnMul:0.7,patienceMul:0.8,priceMul:1.1},[{atMin:780,type:"big"},{atMin:1080,type:"big"}]],
        [77,"Hujan Badai",3300000,52,"Hujan",360,1290,{money:0,rep:0,energy:100,stockMul:1.2,ingMul:1.1},{spawnMul:0.72,patienceMul:0.76,priceMul:1},[{atMin:540,type:"rain"},{atMin:780,type:"blackout"},{atMin:1020,type:"blackout"}]],
        [78,"Kota Rame",3400000,52,"Cerah",330,1350,{money:0,rep:0,energy:100,stockMul:1.4,ingMul:1.3},{spawnMul:0.64,patienceMul:0.78,priceMul:1.04},[{atMin:480,type:"big"},{atMin:720,type:"big"},{atMin:960,type:"big"},{atMin:1200,type:"big"}]],
        [79,"Reputasi Nol Toleransi",3450000,52,"Cerah",360,1320,{money:0,rep:0,energy:100,stockMul:1.2,ingMul:1.1},{spawnMul:0.66,patienceMul:0.72,priceMul:1},[{atMin:720,type:"thief"},{atMin:960,type:"big"}]],
        [80,"Gerbang Legenda",3600000,55,"Cerah",360,1320,{money:0,rep:0,energy:100,stockMul:1.4,ingMul:1.3},{spawnMul:0.64,patienceMul:0.76,priceMul:1.05},[{atMin:600,type:"big"},{atMin:840,type:"big"},{atMin:1080,type:"big"}]],
        // 81-99: Legendaris
        [81,"Malam Tanpa Henti",3700000,55,"Berawan",420,1440,{money:0,rep:0,energy:100,stockMul:1.4,ingMul:1.3},{spawnMul:0.64,patienceMul:0.76,priceMul:1.03},[{atMin:1020,type:"big"},{atMin:1140,type:"big"},{atMin:1260,type:"big"},{atMin:1380,type:"big"}]],
        [82,"Badai Total",3750000,55,"Hujan",360,1260,{money:0,rep:0,energy:100,stockMul:1.2,ingMul:1.1},{spawnMul:0.7,patienceMul:0.72,priceMul:1},[{atMin:540,type:"blackout"},{atMin:720,type:"rain"},{atMin:900,type:"blackout"},{atMin:1080,type:"thief"}]],
        [83,"Modal Pas-pasan",3800000,56,"Cerah",360,1320,{money:0,rep:0,energy:100,stockMul:0.75,ingMul:0.65},{spawnMul:0.68,patienceMul:0.78,priceMul:1.15},[{atMin:660,type:"big"},{atMin:960,type:"big"}]],
        [84,"Serbu Serentak",3900000,58,"Cerah",330,1320,{money:0,rep:0,energy:100,stockMul:1.5,ingMul:1.4},{spawnMul:0.62,patienceMul:0.76,priceMul:1.02},[{atMin:480,type:"big"},{atMin:510,type:"big"},{atMin:900,type:"big"},{atMin:930,type:"big"}]],
        [85,"Hari Terpanas",3950000,58,"Cerah",360,1320,{money:0,rep:0,energy:100,stockMul:1.1,ingMul:1},{spawnMul:0.66,patienceMul:0.7,priceMul:1},[{atMin:780,type:"blackout"},{atMin:1020,type:"big"}]],
        [86,"Mega Borongan",4000000,58,"Cerah",360,1350,{money:0,rep:0,energy:100,stockMul:1.5,ingMul:1.4},{spawnMul:0.64,patienceMul:0.76,priceMul:1.06},[{atMin:600,type:"big"},{atMin:630,type:"big"},{atMin:660,type:"big"},{atMin:1140,type:"big"}]],
        [87,"Hujan Malam",4050000,60,"Hujan",420,1410,{money:0,rep:0,energy:100,stockMul:1.3,ingMul:1.2},{spawnMul:0.68,patienceMul:0.74,priceMul:1},[{atMin:900,type:"rain"},{atMin:1140,type:"blackout"},{atMin:1260,type:"big"}]],
        [88,"Ekonomi Sulit",4100000,60,"Berawan",360,1320,{money:0,rep:0,energy:100,stockMul:0.8,ingMul:0.7},{spawnMul:0.7,patienceMul:0.76,priceMul:1.15},[{atMin:720,type:"big"},{atMin:1080,type:"big"}]],
        [89,"Tanpa Ampun",4200000,60,"Cerah",360,1320,{money:0,rep:0,energy:100,stockMul:1.3,ingMul:1.2},{spawnMul:0.62,patienceMul:0.7,priceMul:1.02},[{atMin:660,type:"big"},{atMin:900,type:"thief"},{atMin:1140,type:"big"}]],
        [90,"Maraton Final",4300000,62,"Cerah",300,1410,{money:0,rep:0,energy:100,stockMul:1.5,ingMul:1.4},{spawnMul:0.62,patienceMul:0.74,priceMul:1.04},[{atMin:480,type:"big"},{atMin:720,type:"big"},{atMin:960,type:"big"},{atMin:1200,type:"big"}]],
        [91,"Badai Legendaris",4400000,62,"Hujan",360,1260,{money:0,rep:0,energy:100,stockMul:1.3,ingMul:1.2},{spawnMul:0.68,patienceMul:0.7,priceMul:1},[{atMin:480,type:"blackout"},{atMin:720,type:"rain"},{atMin:960,type:"blackout"},{atMin:1140,type:"big"}]],
        [92,"Stok Minimal",4500000,62,"Berawan",360,1320,{money:0,rep:0,energy:100,stockMul:0.7,ingMul:0.65},{spawnMul:0.66,patienceMul:0.76,priceMul:1.18},[{atMin:600,type:"big"},{atMin:900,type:"big"}]],
        [93,"Rush Tanpa Akhir",4600000,64,"Cerah",330,1380,{money:0,rep:0,energy:100,stockMul:1.5,ingMul:1.4},{spawnMul:0.6,patienceMul:0.74,priceMul:1.03},[{atMin:480,type:"big"},{atMin:660,type:"big"},{atMin:900,type:"big"},{atMin:1140,type:"big"},{atMin:1260,type:"big"}]],
        [94,"Kombo Maut",4700000,64,"Hujan",360,1290,{money:0,rep:0,energy:100,stockMul:1.2,ingMul:1.1},{spawnMul:0.66,patienceMul:0.7,priceMul:1},[{atMin:600,type:"blackout"},{atMin:780,type:"thief"},{atMin:960,type:"rain"},{atMin:1140,type:"big"}]],
        [95,"Harga Puncak",4800000,65,"Cerah",360,1320,{money:0,rep:0,energy:100,stockMul:1,ingMul:0.9},{spawnMul:0.64,patienceMul:0.72,priceMul:1.2},[{atMin:720,type:"big"},{atMin:1020,type:"big"}]],
        [96,"Kampung Gempar",4900000,66,"Cerah",300,1410,{money:0,rep:0,energy:100,stockMul:1.6,ingMul:1.5},{spawnMul:0.6,patienceMul:0.72,priceMul:1.05},[{atMin:420,type:"big"},{atMin:660,type:"big"},{atMin:900,type:"big"},{atMin:1140,type:"big"},{atMin:1320,type:"big"}]],
        [97,"Ujian Hati",5000000,68,"Berawan",360,1320,{money:0,rep:0,energy:100,stockMul:1.2,ingMul:1.1},{spawnMul:0.62,patienceMul:0.68,priceMul:1.05},[{atMin:600,type:"thief"},{atMin:840,type:"blackout"},{atMin:1080,type:"big"}]],
        [98,"Hampir Puncak",5200000,70,"Cerah",330,1350,{money:0,rep:0,energy:100,stockMul:1.5,ingMul:1.4},{spawnMul:0.6,patienceMul:0.7,priceMul:1.06},[{atMin:480,type:"big"},{atMin:720,type:"big"},{atMin:960,type:"big"},{atMin:1200,type:"big"}]],
        [99,"Penentuan",5500000,72,"Hujan",360,1320,{money:0,rep:0,energy:100,stockMul:1.4,ingMul:1.3},{spawnMul:0.6,patienceMul:0.68,priceMul:1.05},[{atMin:540,type:"blackout"},{atMin:780,type:"big"},{atMin:1020,type:"rain"},{atMin:1200,type:"big"}]],
        [100,"Festival Sumber Rasa",6000000,75,"Cerah",300,1440,{money:0,rep:0,energy:100,stockMul:1.8,ingMul:1.6},{spawnMul:0.58,patienceMul:0.72,priceMul:1.08},[{atMin:420,type:"big"},{atMin:600,type:"big"},{atMin:840,type:"big"},{atMin:1020,type:"big"},{atMin:1200,type:"big"},{atMin:1320,type:"big"}]],
    ];

const LEGACY_LEVELS: SellingLevelData[] = LEVEL_SPECS.map(
  ([, name, profit, served, weather, open, close, start, mod, events]) => ({
    name,
    target: { profit, served },
    time: { open, close },
    weather,
    start: { ...start },
    mod: { ...mod },
    events: events.map((event): ScriptedEvent => ({ atMin: event.atMin, type: event.type })),
  }),
);

function difficultyFor(index: number): number {
  return Math.min(10, Math.max(1, Math.ceil(index / 10)));
}

/** Endless day 101+, ported from the legacy generateEndlessLevel(). Deterministic per day. */
export function generateEndlessLevel(day: number): LevelEnvelope<SellingLevelData> {
  const n = day - 100;
  const rng = (k: number): number => seed(day * 97 + k * 41);
  const weathers: readonly Weather[] = ["Cerah", "Cerah", "Berawan", "Hujan", "Cerah", "Berawan"];
  const weather = weathers[Math.floor(rng(1) * weathers.length)] ?? "Cerah";
  const open = 300 + Math.floor(rng(2) * 3) * 30; // 300-360
  const close = 1260 + Math.floor(rng(3) * 7) * 30; // 1260-1440
  const profit = 6000000 + n * 120000 + Math.floor(rng(4) * 250000);
  const served = 75 + Math.floor(n * 0.8) + Math.floor(rng(5) * 8);
  const spawnMul = clamp(0.58 - n * 0.0015, 0.42, 0.58);
  const patienceMul = clamp(0.72 - n * 0.0012, 0.55, 0.72);
  const priceMul = 1.05 + Math.min(0.2, n * 0.002);
  const stockMul = 1.4 + Math.min(0.6, n * 0.01);
  const ingMul = 1.3 + Math.min(0.5, n * 0.008);
  const evCount = Math.min(8, 4 + Math.floor(n / 8) + Math.floor(rng(6) * 2));
  const types: readonly ScriptedEventType[] = ["big", "blackout", "rain", "thief", "shower"];
  const events: ScriptedEvent[] = [];
  const span = close - open - 120;
  for (let i = 0; i < evCount; i += 1) {
    const atMin = open + 60 + Math.floor(rng(10 + i) * Math.max(60, span));
    const type = types[Math.floor(rng(30 + i) * types.length)] ?? "big";
    events.push({ atMin, type });
  }
  events.sort((a, b) => a.atMin - b.atMin);
  const namesA = ["Endless Rush", "Skenario Acak", "Ujian Warung", "Puncak Kampung", "Operasi Dadakan", "Hari Ekstrem"];
  const namesB = ["Badai", "Ramai", "Krisis", "Borongan", "Maraton", "Kecepatan"];
  const name =
    `${namesA[Math.floor(rng(7) * namesA.length)] ?? "Endless"} ` +
    `${namesB[Math.floor(rng(8) * namesB.length)] ?? "Rush"} #${n}`;
  return {
    id: `selling-simulator-${day}`,
    index: day,
    difficulty: 10,
    data: {
      name,
      target: { profit, served },
      time: { open, close },
      weather,
      start: { money: 0, rep: 0, energy: 100, stockMul, ingMul },
      mod: { spawnMul, patienceMul, priceMul },
      events,
      endless: true,
    },
  };
}

export const sellingSimulatorCampaign: LevelCampaign<SellingLevelData> = {
  gameId: "selling-simulator",
  levels: staticLevels("selling-simulator", LEGACY_LEVELS, { difficulty: difficultyFor }),
  generate: generateEndlessLevel,
};

export function levelConfig(index: number): SellingLevelData {
  return getLevel(sellingSimulatorCampaign, index).data;
}
