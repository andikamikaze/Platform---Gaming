/*
 * Campaign data for railway-empire-tycoon. Levels 1-100 are the handcrafted
 * LEVELS table ported from Gaming/railway-empire-tycoon.js; 101+ reuses the
 * legacy seeded endless generator (never Math.random()).
 */
import { getLevel, staticLevels } from "../../engine/levels/campaign";
import type { LevelCampaign } from "../../engine/levels/types";
import {
  CAMPAIGN_TOTAL,
  clampLevel,
  generateEndlessLevel,
  type GridPoint,
  type RailwayLevelDef,
} from "./logic";

export const CAMPAIGN_LEVELS = CAMPAIGN_TOTAL;

/* Raw legacy shape: city and blocked pairs are plain arrays in the source. */
interface LegacyLevel {
  id: number;
  name: string;
  cities: number[][];
  startCapital: number;
  targetMoney: number;
  ai: { skill: number; aggression: number };
  objective: string;
  modifiers: { blocked?: number[][] };
  note: string;
}

/* Ported verbatim from Gaming/railway-empire-tycoon.js LEVELS. */
const LEGACY_LEVELS: LegacyLevel[] = [
  {"id":1,"name":"Stasiun Awal","cities":[[5,2],[5,9],[2,5]],"startCapital":2700,"targetMoney":900,"ai":{"skill":0.1,"aggression":0.05},"objective":"connect_all","modifiers":{},"note":"Santai: banyak ruang percobaan. Par 9 rel."},
  {"id":2,"name":"Jalur Lurus","cities":[[5,3],[5,8],[8,5]],"startCapital":2500,"targetMoney":900,"ai":{"skill":0.11,"aggression":0.06},"objective":"connect_all","modifiers":{},"note":"Santai: banyak ruang percobaan. Par 7 rel."},
  {"id":3,"name":"Belok Pertama","cities":[[2,2],[2,9],[9,5]],"startCapital":3100,"targetMoney":800,"ai":{"skill":0.12,"aggression":0.07},"objective":"connect_all","modifiers":{},"note":"Santai: banyak ruang percobaan. Par 13 rel."},
  {"id":4,"name":"Simpang Tiga","cities":[[3,3],[8,3],[5,8]],"startCapital":2700,"targetMoney":800,"ai":{"skill":0.13,"aggression":0.08},"objective":"connect_all","modifiers":{},"note":"Santai: banyak ruang percobaan. Par 9 rel."},
  {"id":5,"name":"Sepuluh Rel","cities":[[3,8],[8,8],[5,3]],"startCapital":2700,"targetMoney":800,"ai":{"skill":0.13,"aggression":0.09},"objective":"connect_all","modifiers":{},"note":"Santai: banyak ruang percobaan. Par 9 rel."},
  {"id":6,"name":"Kota Pelabuhan","cities":[[1,5],[5,1],[9,5]],"startCapital":2900,"targetMoney":800,"ai":{"skill":0.14,"aggression":0.1},"objective":"connect_all","modifiers":{},"note":"Santai: banyak ruang percobaan. Par 11 rel."},
  {"id":7,"name":"Persimpangan","cities":[[1,1],[1,9],[9,5]],"startCapital":3200,"targetMoney":800,"ai":{"skill":0.15,"aggression":0.11},"objective":"connect_all","modifiers":{},"note":"Santai: banyak ruang percobaan. Par 15 rel."},
  {"id":8,"name":"Rel Pegunungan","cities":[[2,6],[6,2],[9,8]],"startCapital":2900,"targetMoney":800,"ai":{"skill":0.16,"aggression":0.12},"objective":"connect_all","modifiers":{},"note":"Santai: banyak ruang percobaan. Par 12 rel."},
  {"id":9,"name":"Jembatan Kecil","cities":[[1,3],[6,10],[10,1]],"startCapital":3400,"targetMoney":800,"ai":{"skill":0.17,"aggression":0.13},"objective":"connect_all","modifiers":{},"note":"Santai: banyak ruang percobaan. Par 17 rel."},
  {"id":10,"name":"Ujian Pertama","cities":[[3,1],[3,10],[9,6]],"startCapital":3100,"targetMoney":800,"ai":{"skill":0.18,"aggression":0.14},"objective":"connect_all","modifiers":{},"note":"Santai: banyak ruang percobaan. Par 14 rel."},
  {"id":11,"name":"Empat Kota","cities":[[3,3],[3,8],[8,3],[8,8]],"startCapital":2900,"targetMoney":800,"ai":{"skill":0.19,"aggression":0.15},"objective":"connect_all","modifiers":{},"note":"Santai: banyak ruang percobaan. Par 12 rel."},
  {"id":12,"name":"Kota Silang","cities":[[2,5],[5,2],[5,9],[9,5]],"startCapital":3000,"targetMoney":800,"ai":{"skill":0.19,"aggression":0.16},"objective":"connect_all","modifiers":{},"note":"Santai: banyak ruang percobaan. Par 13 rel."},
  {"id":13,"name":"Sudut Kota","cities":[[2,2],[2,9],[9,2],[9,9]],"startCapital":3500,"targetMoney":800,"ai":{"skill":0.2,"aggression":0.17},"objective":"connect_all","modifiers":{},"note":"Santai: banyak ruang percobaan. Par 18 rel."},
  {"id":14,"name":"Diagonal","cities":[[4,1],[1,4],[7,10],[10,7]],"startCapital":3300,"targetMoney":800,"ai":{"skill":0.21,"aggression":0.17},"objective":"connect_all","modifiers":{},"note":"Santai: banyak ruang percobaan. Par 17 rel."},
  {"id":15,"name":"Pelabuhan Timu","cities":[[2,6],[6,2],[6,9],[10,5]],"startCapital":3000,"targetMoney":800,"ai":{"skill":0.22,"aggression":0.18},"objective":"connect_all","modifiers":{},"note":"Santai: banyak ruang percobaan. Par 14 rel."},
  {"id":16,"name":"Pusat Kota","cities":[[1,1],[5,5],[1,9],[9,5]],"startCapital":3000,"targetMoney":800,"ai":{"skill":0.23,"aggression":0.19},"objective":"connect_all","modifiers":{},"note":"Santai: banyak ruang percobaan. Par 14 rel."},
  {"id":17,"name":"Segitiga Emas","cities":[[3,3],[3,9],[8,6],[9,2]],"startCapital":3000,"targetMoney":800,"ai":{"skill":0.24,"aggression":0.2},"objective":"connect_all","modifiers":{},"note":"Santai: banyak ruang percobaan. Par 14 rel."},
  {"id":18,"name":"Jaringan Kecil","cities":[[2,2],[6,6],[10,2],[6,10]],"startCapital":3000,"targetMoney":800,"ai":{"skill":0.25,"aggression":0.21},"objective":"connect_all","modifiers":{},"note":"Santai: banyak ruang percobaan. Par 14 rel."},
  {"id":19,"name":"Rel Malam","cities":[[4,5],[1,8],[7,1],[10,9]],"startCapital":3400,"targetMoney":800,"ai":{"skill":0.25,"aggression":0.22},"objective":"connect_all","modifiers":{},"note":"Santai: banyak ruang percobaan. Par 18 rel."},
  {"id":20,"name":"Depo Pertama","cities":[[1,6],[6,1],[9,6],[6,10]],"startCapital":3200,"targetMoney":800,"ai":{"skill":0.26,"aggression":0.23},"objective":"connect_all","modifiers":{},"note":"Santai: banyak ruang percobaan. Par 16 rel."},
  {"id":21,"name":"Kota Metropolitan","cities":[[1,1],[1,10],[10,1],[10,10]],"startCapital":3900,"targetMoney":800,"ai":{"skill":0.27,"aggression":0.24},"objective":"connect_all","modifiers":{},"note":"Santai: banyak ruang percobaan. Par 24 rel."},
  {"id":22,"name":"Jalur Lingkar","cities":[[0,5],[5,0],[11,5],[5,11]],"startCapital":3600,"targetMoney":800,"ai":{"skill":0.28,"aggression":0.25},"objective":"connect_all","modifiers":{},"note":"Santai: banyak ruang percobaan. Par 21 rel."},
  {"id":23,"name":"Empat Penjuru","cities":[[0,0],[0,11],[11,0],[11,11]],"startCapital":4500,"targetMoney":800,"ai":{"skill":0.29,"aggression":0.26},"objective":"connect_all","modifiers":{},"note":"Santai: banyak ruang percobaan. Par 30 rel."},
  {"id":24,"name":"Rel Pesisir","cities":[[2,2],[2,9],[9,4],[6,11]],"startCapital":3300,"targetMoney":800,"ai":{"skill":0.3,"aggression":0.27},"objective":"connect_all","modifiers":{},"note":"Santai: banyak ruang percobaan. Par 18 rel."},
  {"id":25,"name":"Bukit Besi","cities":[[1,4],[4,10],[9,8],[10,1]],"startCapital":3500,"targetMoney":800,"ai":{"skill":0.31,"aggression":0.28},"objective":"connect_all","modifiers":{},"note":"Santai: banyak ruang percobaan. Par 20 rel."},
  {"id":26,"name":"Lembah Hijau","cities":[[0,3],[7,0],[11,8],[4,11]],"startCapital":3900,"targetMoney":800,"ai":{"skill":0.31,"aggression":0.29},"objective":"connect_all","modifiers":{},"note":"Santai: banyak ruang percobaan. Par 24 rel."},
  {"id":27,"name":"Jembatan Panjang","cities":[[3,0],[0,8],[8,11],[11,3]],"startCapital":4100,"targetMoney":800,"ai":{"skill":0.32,"aggression":0.3},"objective":"connect_all","modifiers":{},"note":"Santai: banyak ruang percobaan. Par 26 rel."},
  {"id":28,"name":"Stasiun Tengah","cities":[[2,10],[10,9],[9,2],[1,2]],"startCapital":3600,"targetMoney":700,"ai":{"skill":0.33,"aggression":0.31},"objective":"connect_all","modifiers":{},"note":"Santai: banyak ruang percobaan. Par 22 rel."},
  {"id":29,"name":"Rel Terpanjang","cities":[[0,6],[6,11],[11,5],[5,0]],"startCapital":3600,"targetMoney":700,"ai":{"skill":0.34,"aggression":0.32},"objective":"connect_all","modifiers":{},"note":"Santai: banyak ruang percobaan. Par 22 rel."},
  {"id":30,"name":"Ujian Strategi","cities":[[4,0],[0,4],[7,11],[11,7]],"startCapital":3500,"targetMoney":800,"ai":{"skill":0.35,"aggression":0.33},"objective":"connect_all","modifiers":{},"note":"Seimbang: rencanakan jalur utama. Par 21 rel."},
  {"id":31,"name":"Sungai Tua","cities":[[2,2],[2,9],[9,2],[9,9]],"startCapital":3200,"targetMoney":800,"ai":{"skill":0.36,"aggression":0.34},"objective":"connect_all","modifiers":{"blocked":[[5,5],[5,6],[6,5],[6,6]]},"note":"Seimbang: rencanakan jalur utama. Ada penghalang alam di peta. Par 18 rel."},
  {"id":32,"name":"Batu Penghalang","cities":[[1,5],[5,10],[10,6],[6,1]],"startCapital":3200,"targetMoney":700,"ai":{"skill":0.37,"aggression":0.35},"objective":"connect_all","modifiers":{"blocked":[[3,3],[4,3],[3,4],[7,8],[8,8],[7,7]]},"note":"Santai: banyak ruang percobaan. Ada penghalang alam di peta. Par 18 rel."},
  {"id":33,"name":"Pulau Kecil","cities":[[3,2],[3,9],[8,5],[5,1]],"startCapital":2700,"targetMoney":700,"ai":{"skill":0.37,"aggression":0.36},"objective":"connect_all","modifiers":{"blocked":[[0,0],[0,11],[11,0],[11,11]]},"note":"Santai: banyak ruang percobaan. Ada penghalang alam di peta. Par 13 rel."},
  {"id":34,"name":"Jembatan Sempit","cities":[[2,5],[9,2],[9,9],[5,6]],"startCapital":2700,"targetMoney":700,"ai":{"skill":0.38,"aggression":0.37},"objective":"connect_all","modifiers":{"blocked":[[5,0],[5,1],[6,0],[6,1],[0,5],[0,6]]},"note":"Santai: banyak ruang percobaan. Ada penghalang alam di peta. Par 13 rel."},
  {"id":35,"name":"Rawa Timur","cities":[[1,1],[1,10],[10,1],[10,10]],"startCapital":3700,"targetMoney":700,"ai":{"skill":0.39,"aggression":0.38},"objective":"connect_all","modifiers":{"blocked":[[5,5],[5,6],[6,5],[6,6],[0,5],[11,6]]},"note":"Seimbang: rencanakan jalur utama. Ada penghalang alam di peta. Par 24 rel."},
  {"id":36,"name":"Gunung Ganda","cities":[[4,4],[4,7],[7,4],[7,7]],"startCapital":1900,"targetMoney":700,"ai":{"skill":0.4,"aggression":0.39},"objective":"connect_all","modifiers":{"blocked":[[0,0],[0,11],[11,0],[11,11],[2,2],[2,9],[9,2],[9,9]]},"note":"Seimbang: rencanakan jalur utama. Ada penghalang alam di peta. Par 6 rel."},
  {"id":37,"name":"Lorong Sempit","cities":[[0,2],[2,11],[11,9],[9,0]],"startCapital":4100,"targetMoney":700,"ai":{"skill":0.41,"aggression":0.4},"objective":"connect_all","modifiers":{"blocked":[[4,4],[4,5],[4,6],[5,4],[5,6],[6,4],[6,5],[6,6]]},"note":"Seimbang: rencanakan jalur utama. Ada penghalang alam di peta. Par 28 rel."},
  {"id":38,"name":"Kota Tepi","cities":[[2,6],[6,2],[8,10],[10,6]],"startCapital":2800,"targetMoney":700,"ai":{"skill":0.42,"aggression":0.41},"objective":"connect_all","modifiers":{"blocked":[[0,0],[0,1],[1,0],[0,10],[0,11],[1,11],[10,0],[11,0],[11,1],[10,11],[11,10],[11,11]]},"note":"Seimbang: rencanakan jalur utama. Ada penghalang alam di peta. Par 15 rel."},
  {"id":39,"name":"Rel Berliku","cities":[[5,1],[1,5],[5,10],[10,5]],"startCapital":3200,"targetMoney":700,"ai":{"skill":0.43,"aggression":0.41},"objective":"connect_all","modifiers":{"blocked":[[5,5],[5,6],[6,5],[6,6]]},"note":"Seimbang: rencanakan jalur utama. Ada penghalang alam di peta. Par 19 rel."},
  {"id":40,"name":"Ujian Insinyur","cities":[[1,2],[1,9],[9,9],[9,2]],"startCapital":3200,"targetMoney":700,"ai":{"skill":0.43,"aggression":0.42},"objective":"connect_all","modifiers":{"blocked":[[5,5],[5,6],[6,5],[6,6],[0,5],[11,6]]},"note":"Seimbang: rencanakan jalur utama. Ada penghalang alam di peta. Par 19 rel."},
  {"id":41,"name":"Lima Kota","cities":[[2,2],[2,9],[6,5],[9,2],[9,9]],"startCapital":3200,"targetMoney":700,"ai":{"skill":0.44,"aggression":0.43},"objective":"connect_all","modifiers":{},"note":"Seimbang: rencanakan jalur utama. Par 19 rel."},
  {"id":42,"name":"Bintang Lima","cities":[[1,5],[5,1],[5,10],[9,5],[6,6]],"startCapital":2900,"targetMoney":700,"ai":{"skill":0.45,"aggression":0.44},"objective":"connect_all","modifiers":{},"note":"Seimbang: rencanakan jalur utama. Par 16 rel."},
  {"id":43,"name":"Jaringan Emas","cities":[[3,3],[3,8],[8,3],[8,8],[6,6]],"startCapital":2500,"targetMoney":700,"ai":{"skill":0.46,"aggression":0.45},"objective":"connect_all","modifiers":{},"note":"Seimbang: rencanakan jalur utama. Par 13 rel."},
  {"id":44,"name":"Pusat Nusantara","cities":[[1,1],[1,10],[6,6],[10,1],[10,10]],"startCapital":3700,"targetMoney":700,"ai":{"skill":0.47,"aggression":0.46},"objective":"connect_all","modifiers":{},"note":"Seimbang: rencanakan jalur utama. Par 25 rel."},
  {"id":45,"name":"Rel Lintas","cities":[[2,6],[5,2],[5,9],[8,6],[10,3]],"startCapital":2800,"targetMoney":700,"ai":{"skill":0.48,"aggression":0.47},"objective":"connect_all","modifiers":{},"note":"Seimbang: rencanakan jalur utama. Par 16 rel."},
  {"id":46,"name":"Kota Pelangi","cities":[[0,5],[4,0],[4,11],[8,5],[11,6]],"startCapital":3300,"targetMoney":700,"ai":{"skill":0.49,"aggression":0.48},"objective":"connect_all","modifiers":{},"note":"Seimbang: rencanakan jalur utama. Par 21 rel."},
  {"id":47,"name":"Lima Menara","cities":[[2,2],[2,9],[6,0],[6,11],[10,6]],"startCapital":3400,"targetMoney":700,"ai":{"skill":0.49,"aggression":0.49},"objective":"connect_all","modifiers":{},"note":"Seimbang: rencanakan jalur utama. Par 22 rel."},
  {"id":48,"name":"Simpang Lima","cities":[[1,4],[4,10],[8,1],[10,8],[5,5]],"startCapital":3200,"targetMoney":700,"ai":{"skill":0.5,"aggression":0.5},"objective":"connect_all","modifiers":{},"note":"Seimbang: rencanakan jalur utama. Par 20 rel."},
  {"id":49,"name":"Jembatan Emas","cities":[[3,1],[1,8],[6,10],[9,4],[10,10]],"startCapital":3400,"targetMoney":700,"ai":{"skill":0.51,"aggression":0.51},"objective":"connect_all","modifiers":{},"note":"Seimbang: rencanakan jalur utama. Par 22 rel."},
  {"id":50,"name":"Setengah Jalan","cities":[[0,0],[0,11],[5,5],[11,0],[11,11]],"startCapital":4200,"targetMoney":600,"ai":{"skill":0.52,"aggression":0.52},"objective":"connect_all","modifiers":{},"note":"Seimbang: rencanakan jalur utama. Par 31 rel."},
  {"id":51,"name":"Sungai Lebar","cities":[[2,2],[2,9],[6,6],[9,2],[9,9]],"startCapital":3000,"targetMoney":600,"ai":{"skill":0.53,"aggression":0.53},"objective":"connect_all","modifiers":{"blocked":[[0,5],[0,6],[11,5],[11,6]]},"note":"Seimbang: rencanakan jalur utama. Ada penghalang alam di peta. Par 19 rel."},
  {"id":52,"name":"Batu Cadas","cities":[[1,5],[5,1],[5,10],[9,5],[6,6]],"startCapital":2700,"targetMoney":600,"ai":{"skill":0.54,"aggression":0.54},"objective":"connect_all","modifiers":{"blocked":[[3,3],[3,4],[4,3],[4,4],[7,7],[7,8],[8,7],[8,8]]},"note":"Seimbang: rencanakan jalur utama. Ada penghalang alam di peta. Par 16 rel."},
  {"id":53,"name":"Danau Dalam","cities":[[3,3],[3,8],[8,3],[8,8],[6,5]],"startCapital":2400,"targetMoney":600,"ai":{"skill":0.55,"aggression":0.55},"objective":"connect_all","modifiers":{"blocked":[[5,9],[6,9],[7,9],[5,10],[7,10]]},"note":"Seimbang: rencanakan jalur utama. Ada penghalang alam di peta. Par 13 rel."},
  {"id":54,"name":"Pulau Terpencil","cities":[[1,1],[1,10],[6,5],[10,1],[10,10]],"startCapital":3600,"targetMoney":600,"ai":{"skill":0.56,"aggression":0.56},"objective":"connect_all","modifiers":{"blocked":[[5,0],[6,0],[7,0],[5,11],[6,11],[7,11]]},"note":"Seimbang: rencanakan jalur utama. Ada penghalang alam di peta. Par 25 rel."},
  {"id":55,"name":"Rawa Barat","cities":[[2,6],[5,2],[5,9],[8,6],[10,3]],"startCapital":2700,"targetMoney":600,"ai":{"skill":0.56,"aggression":0.57},"objective":"connect_all","modifiers":{"blocked":[[0,0],[0,1],[0,2],[11,9],[11,10],[11,11]]},"note":"Seimbang: rencanakan jalur utama. Ada penghalang alam di peta. Par 16 rel."},
  {"id":56,"name":"Gunung Kembar","cities":[[0,5],[4,0],[4,11],[8,5],[11,6]],"startCapital":3200,"targetMoney":600,"ai":{"skill":0.57,"aggression":0.58},"objective":"connect_all","modifiers":{"blocked":[[6,3],[6,4],[6,7],[6,8],[2,3],[2,8]]},"note":"Seimbang: rencanakan jalur utama. Ada penghalang alam di peta. Par 21 rel."},
  {"id":57,"name":"Lorong Baja","cities":[[2,2],[2,9],[6,0],[6,11],[10,6]],"startCapital":3300,"targetMoney":600,"ai":{"skill":0.58,"aggression":0.59},"objective":"connect_all","modifiers":{"blocked":[[0,0],[0,11],[11,0],[11,11],[4,5],[4,6],[7,5],[7,6]]},"note":"Seimbang: rencanakan jalur utama. Ada penghalang alam di peta. Par 23 rel."},
  {"id":58,"name":"Kota Tua","cities":[[1,4],[4,10],[8,1],[10,8],[5,5]],"startCapital":3000,"targetMoney":600,"ai":{"skill":0.59,"aggression":0.6},"objective":"connect_all","modifiers":{"blocked":[[3,3],[3,8],[7,3],[7,8],[0,7],[11,4]]},"note":"Seimbang: rencanakan jalur utama. Ada penghalang alam di peta. Par 20 rel."},
  {"id":59,"name":"Rel Malam Panjang","cities":[[3,1],[1,8],[6,10],[9,4],[10,10]],"startCapital":3200,"targetMoney":600,"ai":{"skill":0.6,"aggression":0.61},"objective":"connect_all","modifiers":{"blocked":[[5,5],[5,6],[6,5],[6,6],[2,2],[8,2]]},"note":"Seimbang: rencanakan jalur utama. Ada penghalang alam di peta. Par 22 rel."},
  {"id":60,"name":"Ujian Perunggu","cities":[[0,0],[0,11],[5,5],[11,0],[11,11]],"startCapital":4100,"targetMoney":600,"ai":{"skill":0.61,"aggression":0.62},"objective":"connect_all","modifiers":{"blocked":[[5,9],[6,9],[7,9],[5,10],[6,10],[7,10]]},"note":"Seimbang: rencanakan jalur utama. Ada penghalang alam di peta. Par 31 rel."},
  {"id":61,"name":"Lima Penjuru","cities":[[0,3],[0,8],[5,5],[11,3],[11,8]],"startCapital":2900,"targetMoney":600,"ai":{"skill":0.62,"aggression":0.63},"objective":"connect_all","modifiers":{},"note":"Seimbang: rencanakan jalur utama. Par 19 rel."},
  {"id":62,"name":"Menara Air","cities":[[2,0],[2,11],[6,5],[9,1],[9,10]],"startCapital":3300,"targetMoney":600,"ai":{"skill":0.62,"aggression":0.64},"objective":"connect_all","modifiers":{},"note":"Seimbang: rencanakan jalur utama. Par 23 rel."},
  {"id":63,"name":"Kota Hilang","cities":[[0,5],[4,0],[8,11],[11,6],[6,3]],"startCapital":3200,"targetMoney":600,"ai":{"skill":0.63,"aggression":0.64},"objective":"connect_all","modifiers":{},"note":"Seimbang: rencanakan jalur utama. Par 22 rel."},
  {"id":64,"name":"Jalur Sutra","cities":[[1,2],[1,9],[5,5],[9,2],[9,9]],"startCapital":2900,"targetMoney":500,"ai":{"skill":0.64,"aggression":0.65},"objective":"connect_all","modifiers":{},"note":"Seimbang: rencanakan jalur utama. Par 20 rel."},
  {"id":65,"name":"Gerbang Timur","cities":[[3,0],[0,7],[7,11],[11,4],[5,5]],"startCapital":3200,"targetMoney":500,"ai":{"skill":0.65,"aggression":0.66},"objective":"connect_all","modifiers":{},"note":"Seimbang: rencanakan jalur utama. Par 23 rel."},
  {"id":66,"name":"Jembatan Baja","cities":[[2,4],[2,7],[6,0],[6,11],[10,5]],"startCapital":2900,"targetMoney":500,"ai":{"skill":0.66,"aggression":0.67},"objective":"connect_all","modifiers":{},"note":"Seimbang: rencanakan jalur utama. Par 20 rel."},
  {"id":67,"name":"Pulau Naga","cities":[[0,0],[0,11],[5,5],[11,1],[11,10]],"startCapital":3800,"targetMoney":600,"ai":{"skill":0.67,"aggression":0.68},"objective":"connect_all","modifiers":{},"note":"Ketat: hindari rel buntu. Par 29 rel."},
  {"id":68,"name":"Lembah Kabut","cities":[[1,6],[4,1],[8,10],[10,3],[6,6]],"startCapital":2800,"targetMoney":500,"ai":{"skill":0.68,"aggression":0.69},"objective":"connect_all","modifiers":{},"note":"Seimbang: rencanakan jalur utama. Par 19 rel."},
  {"id":69,"name":"Kota Cahaya","cities":[[3,3],[3,9],[9,3],[9,9],[6,6]],"startCapital":2500,"targetMoney":500,"ai":{"skill":0.68,"aggression":0.7},"objective":"connect_all","modifiers":{},"note":"Seimbang: rencanakan jalur utama. Par 16 rel."},
  {"id":70,"name":"Ujian Perak","cities":[[0,4],[4,11],[11,7],[7,0],[5,5]],"startCapital":3200,"targetMoney":500,"ai":{"skill":0.69,"aggression":0.71},"objective":"connect_all","modifiers":{},"note":"Seimbang: rencanakan jalur utama. Par 23 rel."},
  {"id":71,"name":"Enam Kota","cities":[[1,1],[1,6],[1,10],[9,1],[9,6],[9,10]],"startCapital":2900,"targetMoney":500,"ai":{"skill":0.7,"aggression":0.72},"objective":"connect_all","modifiers":{},"note":"Ketat: hindari rel buntu. Par 21 rel."},
  {"id":72,"name":"Bintang Enam","cities":[[1,1],[1,10],[5,4],[7,7],[10,1],[10,10]],"startCapital":3400,"targetMoney":500,"ai":{"skill":0.71,"aggression":0.73},"objective":"connect_all","modifiers":{},"note":"Ketat: hindari rel buntu. Par 26 rel."},
  {"id":73,"name":"Jaringan Raksasa","cities":[[2,2],[2,9],[5,5],[8,2],[8,9],[11,6]],"startCapital":2900,"targetMoney":500,"ai":{"skill":0.72,"aggression":0.74},"objective":"connect_all","modifiers":{},"note":"Ketat: hindari rel buntu. Par 21 rel."},
  {"id":74,"name":"Pusat Kerajaan","cities":[[0,5],[3,0],[3,11],[8,0],[8,11],[11,5]],"startCapital":3600,"targetMoney":500,"ai":{"skill":0.73,"aggression":0.75},"objective":"connect_all","modifiers":{},"note":"Ketat: hindari rel buntu. Par 28 rel."},
  {"id":75,"name":"Rel Lintas Pulau","cities":[[1,3],[1,8],[5,0],[5,11],[9,3],[9,8]],"startCapital":3200,"targetMoney":500,"ai":{"skill":0.74,"aggression":0.76},"objective":"connect_all","modifiers":{},"note":"Ketat: hindari rel buntu. Par 24 rel."},
  {"id":76,"name":"Kota Pelangi II","cities":[[2,5],[5,2],[5,9],[8,5],[10,1],[10,10]],"startCapital":3000,"targetMoney":500,"ai":{"skill":0.74,"aggression":0.77},"objective":"connect_all","modifiers":{},"note":"Ketat: hindari rel buntu. Par 22 rel."},
  {"id":77,"name":"Enam Menara","cities":[[0,2],[0,9],[4,5],[7,1],[7,10],[11,5]],"startCapital":3300,"targetMoney":500,"ai":{"skill":0.75,"aggression":0.78},"objective":"connect_all","modifiers":{},"note":"Ketat: hindari rel buntu. Par 25 rel."},
  {"id":78,"name":"Simpang Enam","cities":[[3,1],[3,10],[6,5],[9,1],[9,10],[6,0]],"startCapital":2700,"targetMoney":400,"ai":{"skill":0.76,"aggression":0.79},"objective":"connect_all","modifiers":{},"note":"Ketat: hindari rel buntu. Par 20 rel."},
  {"id":79,"name":"Jembatan Raksasa","cities":[[1,5],[4,2],[4,9],[7,2],[7,9],[10,5]],"startCapital":2500,"targetMoney":400,"ai":{"skill":0.77,"aggression":0.8},"objective":"connect_all","modifiers":{},"note":"Ketat: hindari rel buntu. Par 18 rel."},
  {"id":80,"name":"Ujian Emas","cities":[[0,0],[0,11],[4,5],[7,6],[11,0],[11,11]],"startCapital":3800,"targetMoney":400,"ai":{"skill":0.78,"aggression":0.81},"objective":"connect_all","modifiers":{},"note":"Ketat: hindari rel buntu. Par 31 rel."},
  {"id":81,"name":"Sungai Purba","cities":[[1,1],[1,10],[5,5],[8,2],[8,9],[11,6]],"startCapital":3200,"targetMoney":400,"ai":{"skill":0.79,"aggression":0.82},"objective":"connect_all","modifiers":{"blocked":[[3,3],[3,4],[4,3],[4,4],[7,7],[7,8],[8,7],[8,8]]},"note":"Ketat: hindari rel buntu. Ada penghalang alam di peta. Par 25 rel."},
  {"id":82,"name":"Batu Raksasa","cities":[[2,2],[2,9],[5,5],[8,2],[8,9],[11,6]],"startCapital":2800,"targetMoney":400,"ai":{"skill":0.8,"aggression":0.83},"objective":"connect_all","modifiers":{"blocked":[[0,0],[0,11],[11,0],[11,11]]},"note":"Ketat: hindari rel buntu. Ada penghalang alam di peta. Par 21 rel."},
  {"id":83,"name":"Danau Beku","cities":[[0,5],[3,0],[3,11],[8,0],[8,11],[11,5]],"startCapital":3500,"targetMoney":400,"ai":{"skill":0.8,"aggression":0.84},"objective":"connect_all","modifiers":{"blocked":[[5,5],[5,6],[6,5],[6,6]]},"note":"Ketat: hindari rel buntu. Ada penghalang alam di peta. Par 28 rel."},
  {"id":84,"name":"Pulau Tenggelam","cities":[[1,3],[1,8],[5,0],[5,11],[9,3],[9,8]],"startCapital":3100,"targetMoney":400,"ai":{"skill":0.81,"aggression":0.85},"objective":"connect_all","modifiers":{"blocked":[[3,5],[3,6],[7,5],[7,6],[0,0],[11,11]]},"note":"Ketat: hindari rel buntu. Ada penghalang alam di peta. Par 24 rel."},
  {"id":85,"name":"Rawa Hitam","cities":[[2,5],[5,2],[5,9],[8,5],[10,1],[10,10]],"startCapital":2800,"targetMoney":400,"ai":{"skill":0.82,"aggression":0.86},"objective":"connect_all","modifiers":{"blocked":[[0,0],[0,1],[1,0],[0,10],[0,11],[1,11],[11,0],[11,1],[11,10],[11,11]]},"note":"Ketat: hindari rel buntu. Ada penghalang alam di peta. Par 22 rel."},
  {"id":86,"name":"Gunung Api","cities":[[0,2],[0,9],[4,5],[7,1],[7,10],[11,5]],"startCapital":3100,"targetMoney":400,"ai":{"skill":0.83,"aggression":0.87},"objective":"connect_all","modifiers":{"blocked":[[3,3],[3,8],[8,3],[8,8],[2,6],[9,6]]},"note":"Ketat: hindari rel buntu. Ada penghalang alam di peta. Par 25 rel."},
  {"id":87,"name":"Lorong Maut","cities":[[3,1],[3,10],[6,5],[9,1],[9,10],[6,0]],"startCapital":2600,"targetMoney":400,"ai":{"skill":0.84,"aggression":0.88},"objective":"connect_all","modifiers":{"blocked":[[1,5],[1,6],[8,5],[8,6],[0,0],[0,11],[11,0],[11,11]]},"note":"Ketat: hindari rel buntu. Ada penghalang alam di peta. Par 20 rel."},
  {"id":88,"name":"Kota Bayangan","cities":[[1,5],[4,2],[4,9],[7,2],[7,9],[10,5]],"startCapital":2400,"targetMoney":400,"ai":{"skill":0.85,"aggression":0.88},"objective":"connect_all","modifiers":{"blocked":[[5,5],[5,6],[6,5],[6,6],[0,0],[0,11],[11,0],[11,11]]},"note":"Ketat: hindari rel buntu. Ada penghalang alam di peta. Par 18 rel."},
  {"id":89,"name":"Rel Terakhir","cities":[[0,0],[0,11],[4,4],[4,7],[8,4],[8,7]],"startCapital":2700,"targetMoney":300,"ai":{"skill":0.86,"aggression":0.89},"objective":"connect_all","modifiers":{"blocked":[[6,5],[6,6],[2,5],[2,6],[9,5],[9,6]]},"note":"Ketat: hindari rel buntu. Ada penghalang alam di peta. Par 21 rel."},
  {"id":90,"name":"Ujian Berlian","cities":[[0,0],[0,11],[4,5],[7,6],[11,0],[11,11]],"startCapital":3900,"targetMoney":300,"ai":{"skill":0.86,"aggression":0.9},"objective":"connect_all","modifiers":{"blocked":[[2,2],[2,9],[9,2],[9,9],[2,5],[9,6]]},"note":"Ketat: hindari rel buntu. Ada penghalang alam di peta. Par 33 rel."},
  {"id":91,"name":"Enam Penjuru","cities":[[1,1],[1,10],[5,5],[8,2],[8,9],[11,6]],"startCapital":3200,"targetMoney":400,"ai":{"skill":0.87,"aggression":0.91},"objective":"connect_all","modifiers":{"blocked":[[3,6],[3,7],[4,6],[4,7],[7,4],[7,5],[8,4],[8,5]]},"note":"Ketat: hindari rel buntu. Ada penghalang alam di peta. Par 26 rel."},
  {"id":92,"name":"Menara Langit","cities":[[2,2],[2,9],[5,5],[8,2],[8,9],[11,6]],"startCapital":2700,"targetMoney":400,"ai":{"skill":0.88,"aggression":0.92},"objective":"connect_all","modifiers":{"blocked":[[0,3],[0,8],[11,3],[11,8],[5,0],[5,1],[6,0],[6,1]]},"note":"Ketat: hindari rel buntu. Ada penghalang alam di peta. Par 21 rel."},
  {"id":93,"name":"Kota Abadi","cities":[[0,5],[3,0],[3,11],[8,0],[8,11],[11,5]],"startCapital":3300,"targetMoney":300,"ai":{"skill":0.89,"aggression":0.93},"objective":"connect_all","modifiers":{"blocked":[[5,5],[5,6],[6,5],[6,6],[0,0],[0,11],[11,0],[11,11]]},"note":"Ketat: hindari rel buntu. Ada penghalang alam di peta. Par 28 rel."},
  {"id":94,"name":"Jalur Naga","cities":[[1,3],[1,8],[5,0],[5,11],[9,3],[9,8]],"startCapital":2900,"targetMoney":300,"ai":{"skill":0.9,"aggression":0.94},"objective":"connect_all","modifiers":{"blocked":[[3,5],[3,6],[7,5],[7,6],[0,2],[0,9],[10,2],[10,9]]},"note":"Ketat: hindari rel buntu. Ada penghalang alam di peta. Par 24 rel."},
  {"id":95,"name":"Gerbang Barat","cities":[[2,5],[5,2],[5,9],[8,5],[10,1],[10,10]],"startCapital":2700,"targetMoney":300,"ai":{"skill":0.91,"aggression":0.95},"objective":"connect_all","modifiers":{"blocked":[[0,0],[0,1],[1,0],[0,10],[0,11],[1,11],[11,0],[11,1],[11,10],[11,11]]},"note":"Ketat: hindari rel buntu. Ada penghalang alam di peta. Par 22 rel."},
  {"id":96,"name":"Jembatan Emas II","cities":[[0,2],[0,9],[4,5],[7,1],[7,10],[11,5]],"startCapital":3000,"targetMoney":300,"ai":{"skill":0.92,"aggression":0.96},"objective":"connect_all","modifiers":{"blocked":[[3,3],[3,8],[8,3],[8,8],[2,6],[9,6]]},"note":"Ketat: hindari rel buntu. Ada penghalang alam di peta. Par 25 rel."},
  {"id":97,"name":"Pulau Legenda","cities":[[3,1],[3,10],[6,5],[9,1],[9,10],[6,0]],"startCapital":2500,"targetMoney":300,"ai":{"skill":0.92,"aggression":0.97},"objective":"connect_all","modifiers":{"blocked":[[1,5],[1,6],[8,5],[8,6],[0,0],[0,11],[11,0],[11,11]]},"note":"Ketat: hindari rel buntu. Ada penghalang alam di peta. Par 20 rel."},
  {"id":98,"name":"Lembah Terakhir","cities":[[1,5],[4,2],[4,9],[7,2],[7,9],[10,5]],"startCapital":2300,"targetMoney":300,"ai":{"skill":0.93,"aggression":0.98},"objective":"connect_all","modifiers":{"blocked":[[5,5],[5,6],[6,5],[6,6]]},"note":"Ketat: hindari rel buntu. Ada penghalang alam di peta. Par 18 rel."},
  {"id":99,"name":"Kota Puncak","cities":[[0,0],[0,11],[4,4],[4,7],[8,4],[8,7]],"startCapital":2600,"targetMoney":300,"ai":{"skill":0.94,"aggression":0.99},"objective":"connect_all","modifiers":{"blocked":[[6,5],[6,6],[2,5],[2,6],[9,5],[9,6]]},"note":"Ketat: hindari rel buntu. Ada penghalang alam di peta. Par 21 rel."},
  {"id":100,"name":"Imperium Rel","cities":[[0,0],[0,11],[4,5],[7,6],[11,0],[11,11]],"startCapital":3700,"targetMoney":300,"ai":{"skill":0.95,"aggression":1},"objective":"connect_all","modifiers":{"blocked":[[2,2],[2,9],[9,2],[9,9],[2,5],[9,6]]},"note":"Sangat ketat: butuh jalur mendekati par. Ada penghalang alam di peta. Par 33 rel."},
];

function point(pair: number[]): GridPoint {
  return [pair[0] ?? 0, pair[1] ?? 0];
}

function normalize(raw: LegacyLevel): RailwayLevelDef {
  const blocked = raw.modifiers.blocked?.map(point);
  return {
    id: raw.id,
    name: raw.name,
    cities: raw.cities.map(point),
    startCapital: raw.startCapital,
    targetMoney: raw.targetMoney,
    ai: { ...raw.ai },
    objective: "connect_all",
    modifiers: blocked ? { blocked } : {},
    note: raw.note,
  };
}

const LEVELS: RailwayLevelDef[] = LEGACY_LEVELS.map(normalize);

function difficultyFor(index: number): number {
  const level = LEVELS[index - 1];
  return level ? Math.max(1, Math.min(10, Math.round(1 + level.ai.skill * 9))) : 1;
}

export const railwayEmpireTycoonCampaign: LevelCampaign<RailwayLevelDef> = {
  gameId: "railway-empire-tycoon",
  levels: staticLevels("railway-empire-tycoon", LEVELS, { difficulty: difficultyFor }),
  generate(index) {
    const data = generateEndlessLevel(index);
    return {
      id: `railway-empire-tycoon-${index}`,
      index,
      difficulty: Math.max(1, Math.min(10, Math.round(1 + data.ai.skill * 9))),
      data,
    };
  },
};

export function levelConfig(index: number): RailwayLevelDef {
  return getLevel(railwayEmpireTycoonCampaign, clampLevel(index)).data;
}
