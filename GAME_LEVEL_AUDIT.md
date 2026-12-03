# Audit Level Game — Referensi Predefined 1-100 + Endless 101+

> Dibuat: 2026-12-03 (diperbarui 2026-12-03)  
> Sumber data: `JS/games-manifest.js` (168 game) + grep sinyal `generateLevel` / random level / acak di `Gaming/*.js`.  
> Status: **Audit awal**. Detail implementasi perlu verifikasi per file saat eksekusi.

## Keputusan Produk (sudah dikonfirmasi)

- **Scope**: semua game, termasuk yang belum punya level/progresi.
- **Target**: 100 level predefined statis, handcrafted manual, **disimpan di file game masing-masing** (tanpa file baru per level data).
- **Setelah 100**: level 101+ pakai generator sebagai endless.
- **Progress lama**: reset ke progres predefined.
- **Constraint**: game dalam kategori sama memakai mekanik level yang sama.
- **Non-puzzle**: mekanik per kategori perlu keputusan final user (usulan disediakan di bawah).

## Ringkasan Inventaris

- **Total game terdaftar**: 168 (`JS/games-manifest.js`).
- **Perubahan vs audit awal**: dihapus `color-sort` (puzzle), ditambah `block-pop` (puzzle), `clash-quest` (strategy), `clash-royale` (strategy), `clash-smash` (action), `clash-tactic` (strategy). Beberapa file game dimodifikasi (`border-desk.js`, `mini-battle-royale.js`, `pesta-bintang.js`, `who-is-it.js`) — cek metadata manifest untuk kondisi terbaru.
- **File di `Gaming/`**: 169 file; `clash-village-gbis.js` ada di folder tapi tidak terdaftar sebagai game di manifest (kemungkinan modul pendukung).

## Kategori Non-Puzzle — Usulan Mekanik (Menunggu Keputusan)

| Kategori | Jumlah | Usulan mekanik level 1-100 (sama untuk semua game di kategori) | Bentuk data statis di file game | Catatan |
|---|---:|---|---|---|
| **arcade** | 24 | Setiap level = target misi terukur (skor/survive/wave/objek). Kesulitan naik lewat kecepatan, spawn, HP musuh, jumlah target. L101+ generator variasi misi/arena. | Array `LEVELS[100]`: target, spawn table, speed, durasi/wave, modifier. | Beberapa arcade sekarang endless/duel; perlu definisi “selesai level”. |
| **simulation** | 7 | Setiap level = skenario/hari dengan target KPI (profit, pelanggan terlayani, survivability, efisiensi). L101+ generator skenario/event acak. | `LEVELS[100]`: kondisi awal, event script, target, batas waktu/hari. | Sim open-ended perlu dibungkus “mode campaign level”. |
| **strategy** | 12 | Setiap level = map/skenario battle/merge/objective dengan komposisi musuh, resource awal, win condition. L101+ generator skenario/map. | `LEVELS[100]`: static data level (peta/setup/wave/aturan), objective, parameter AI. | Termasuk Clash series baru; definisi “level” perlu disamakan per subgaya. |
| **educational** | 9 | Setiap level = set soal/konten kurasi 10-20 item, kesulitan/konsep naik bertahap. L101+ generator soal dari pool aturan. | `LEVELS[100]`: item soal/jawaban/hint/distractor. | Cocok kuat untuk handcrafted. Pastikan konten akurat. |
| **sports** | 7 | Setiap level = tantangan match/drill (target poin, lawan AI level, handicap, kondisi arena). L101+ generator lawan/kondisi. | `LEVELS[100]`: aturan match, AI params, target skor/waktu, arena modifier. | Game duel perlu objektif level jelas. |
| **kids** | 5 | Setiap level = ronde kurasi dengan aturan visual sederhana, jumlah pilihan/waktu bertahap. L101+ generator ronde. | `LEVELS[100]`: item ronde, opsi, jawaban, timer. | Konten harus ramah anak dan sangat jelas. |
| **board** | 16 | Setiap level = puzzle/posisi/setup lawan terkurasi atau objective (menang dalam N langkah, capai skor, handicap). L101+ generator setup/AI. | `LEVELS[100]`: posisi awal, aturan varian, AI difficulty, objective. | Board klasik PvP perlu mode campaign vs AI. |
| **music** | 5 | Setiap level = lagu/pola not terkurasi dengan BPM/kompleksitas naik. L101+ generator pola. | `LEVELS[100]`: sequence not, BPM, window timing, target skor. | Butuh data lagu/pola handcrafted; cek lisensi/sumber suara jika ada. |
| **casino** | 8 | Setiap level = skenario target bankroll/modal/goal dengan seed/kondisi meja terkurasi. L101+ generator skenario/seed. | `LEVELS[100]`: modal awal, target, batas ronde, seed/deck/script event. | Harus tetap fair/solvable sesuai klaim game. |
| **racing** | 5 | Setiap level = track/lintasan + target waktu/posisi/lawan terkurasi. L101+ generator track/traffic. | `LEVELS[100]`: track data, lawan, target waktu, cuaca/obstacle. | Track handcrafted 100 buah = effort tinggi. |
| **casual** | 4 | Setiap level = target skor/clear dengan layout/parameter terkurasi. L101+ generator. | `LEVELS[100]`: layout, target, move/time limit, spawn. | Relatif cocok. |
| **adventure** | 5 | Setiap level = room/map/quest terkurasi dengan objektif dan puzzle/rintangan naik. L101+ generator map/quest. | `LEVELS[100]`: map layout, item placement, enemy/hazard script, objective. | Handcrafted map 100 level lumayan berat. |
| **words** | 7 | Setiap level = set kata/puzzle kurasi (tema, panjang, kesulitan). L101+ generator dari kamus/aturan. | `LEVELS[100]`: kata, clue, grid, batas waktu/attempt. | Cocok kuat; perlu QC ejaan/bahasa. |
| **trivia** | 4 | Setiap level = paket soal kurasi bertema/naik kesulitan. L101+ generator dari bank soal. | `LEVELS[100]`: pertanyaan, opsi, jawaban, penjelasan. | Perlu akurasi fakta. |
| **cards** | 4 | Setiap level = deal/seed/skenario terkurasi dengan objective. L101+ generator deal solvable/fair. | `LEVELS[100]`: seed/deck setup, aturan, target. | Untuk PvP card, level bisa campaign vs AI. |
| **action** | 11 | Setiap level = arena/wave/loadout musuh terkurasi dengan objective. L101+ generator wave/arena. | `LEVELS[100]`: arena, wave script, enemy mix, target. | Game duel/action perlu batas “clear level”. |
| **rpg** | 2 | Setiap level = encounter/act/floor terkurasi; boss/loot table bertahap. L101+ generator encounter endless. | `LEVELS[100]`: encounter, enemy stats, reward, event. | Roguelike; perlu dipetakan ke 100 step campaign. |

## Audit Per Game (Per Kategori)

**Legenda**
- **Prog/Gen saat ini**: sinyal progresi (`bestKey`), generator (`generateLevel`), random/acak/procedural dari deskripsi/kode, atau adanya `LEVELS` statis di kode.
- **Effort**: `S` kecil, `M` sedang, `L` besar, `XL` sangat besar (perkiraan relatif untuk 100 level handcrafted statis di file game).

### Arcade (24)

| Game | ID | Prog/Gen saat ini | Usulan level 1-100 | 101+ | Effort | Catatan |
|---|---|---|---|---|---|---|
| Airplane Combat | `airplane-combat` | Prog `sky-arcade-best` | 100 misi route, enemy wave, boss, weather terkurasi | Generator misi/wave | L | Sudah ada nuansa stage; cocok campaign. |
| Cat Crash | `cat-crash` | Prog `catCrashBest`; 3 arena | 100 stage arena/puzzle tembak susunan target terkurasi | Generator susunan arena | M | Mirip Angry Birds; handcrafted cocok. |
| Cat vs Dog | `cat-vs-dog` | Duel, no bestKey | 100 duel skenario (angin, tembok, HP, ability loadout) | Generator skenario duel | M | Perlu mode campaign vs AI. |
| Cats Wars Enhanced | `cats-wars` | Prog `catsWarsWins` | 100 battle skenario loadout musuh/terrain terkurasi | Generator battle | L | Banyak senjata; balancing ketat. |
| Count Master | `count-master` | Prog `countMasterBest` | 100 run gate, musuh, boss terkurasi | Generator run | M | Runner-level cocok. |
| Hole Io | `hole-io` | Prog `holeIoBest` | 100 arena target skor/ukuran batas waktu | Generator arena/target | M | Perlu objektif “clear”. |
| Marble Blast | `marble-blast` | Prog `marbleBlastBest`; “clear all levels” | 100 jalur spiral/layout terkurasi | Generator layout | M | Sudah level-based. |
| Mini Battle Royale | `mini-battle-royale` | Prog `mbrBest` (file dimodifikasi) | 100 match scenario terkurasi | Generator scenario | XL | BR match-based; campaign 100 perlu desain khusus. |
| Mob Control | `mob-control` | Prog `mobControlBest` | 100 stage gate/base layout terkurasi | Generator stage | M | Cocok. |
| Pac Man | `pac-man` | Prog `pacManBest`; maze generated | 100 maze + ghost/pellet layout terkurasi | Generator maze | M | Dari generated ke fixed 100. |
| Paper Io | `paper-io` | No bestKey | 100 arena target wilayah/waktu/lawan | Generator arena | M | Perlu objective jelas. |
| Pong | `pong` | Desc “randomly generated levels” | 100 level obstacle, pickup, AI profile terkurasi | Generator level | M | Sudah level-based. |
| Rally Racer | `rally-racer` | Mode time trial/stage/daily | 100 stage/time trial terkurasi | Generator stage/daily | L | Ada stage rally; cocok. |
| Road Crossing | `road-crossing` | Prog `roadCrossingBest`; procedural roads | 100 trek segmen terkurasi checkpoint/jarak | Generator segmen endless | M | Kamera tak berhenti; bisa checkpoint-level. |
| Ship Combat | `ship-combat` | Prog `shipCombatBest`; endless waves | 100 wave set/misi laut terkurasi | Generator endless waves | M | Cocok wave campaign. |
| Snake | `snake` | Prog `snakeBest`; random arenas | 100 arena + target makanan/skor terkurasi | Generator arena | S | Cocok. |
| Snakes Io | `snakes-io` | Prog `snakesIoBest`; `generateLevel` | 100 arena/orb/spawn skenario terkurasi | Generator arena | M | Bisa dibekukan jadi data. |
| Space Invaders | `space-invaders` | Prog `spaceInvadersBest`; random level solvable | 100 formasi invader terkurasi | Generator formasi | M | Sudah sangat cocok. |
| Sprout Defense | `sprout-defense` | Prog `sproutDefenseSave`; “New random level” | 100 wave/zombie lane setup terkurasi | Generator wave | M | Defense level-based cocok. |
| Star Catcher | `star-catcher` | Prog `starCatcherBest`; random solvable levels | 100 level target bintang/asteroid terkurasi | Generator level | M | Sudah level-based. |
| Stickman Beat Em Up | `stickman-beat-em-up` | Prog `stickmanBeatEmUpBest`; `generateLevel` | 100 block kota/enemy/wave terkurasi | Generator block | L | Konten beat-em-up berat. |
| Stickman Shooter | `stickman-shooter` | Prog `stickmanShooterBest`; arena acak | 100 arena duel/round setup terkurasi | Generator arena | M | Perlu objektif progresi. |
| Tank Combat | `tank-combat` | Prog `tankCombatBest`; wave acak tanpa akhir | 100 wave/terrain skenario terkurasi | Generator endless wave | M | Endless-first → campaign-first. |
| Tetris | `tetris` | Prog `tetrisBest`; random level solvable | 100 challenge seed/bag/target garis terkurasi | Generator challenge | M | Target line/garbage preset. |

### Simulation (7)

| Game | ID | Prog/Gen saat ini | Usulan level 1-100 | 101+ | Effort | Catatan |
|---|---|---|---|---|---|---|
| Airport Manager | `airport-manager` | `generateLevel`; 8 layout | 100 skenario bandara terkurasi | Generator skenario | L | Sudah ada layout/seed; cocok dibekukan. |
| Bunker Prepper | `bunker-prepper` | Prog `bunkerPrepperBest`; level generator | 100 skenario bunker/resource/inspector terkurasi | Generator skenario | M | Cocok. |
| Farming Mini | `farming-mini` | Prog `openFarmBest`; open-world season | 100 target musim/hari + pasar/cuaca terkurasi | Generator season/event | L | Open-world perlu mode campaign. |
| Mini City Builder | `mini-city-builder` | Target 150 citizens | 100 skenario kota terkurasi | Generator skenario | L | Cocok campaign. |
| Selling Simulator | `selling-simulator` | Prog `sellingSimBestProfit` | 100 hari/skenario warung terkurasi | Generator event harian | M | Sangat cocok. |
| Traffic Control | `traffic-control` | Prog `trafficControlBest` | 100 intersection scenario traffic terkurasi | Generator traffic pattern | M | Cocok. |
| War of Survivors | `war-of-survivors` | Prog `warOfSurvivorsBest` | 100 skenario hari/raid/resource terkurasi | Generator raid/event | M | Sudah day-based; cocok. |

### Strategy (12)

| Game | ID | Prog/Gen saat ini | Usulan level 1-100 | 101+ | Effort | Catatan |
|---|---|---|---|---|---|---|
| Alien Siege | `alien-siege` | Prog `alienSiegeBest`; level acak solvable | 100 map/wave invasi terkurasi | Generator map/wave | L | Sudah cocok. |
| City Take Over | `city-take-over` | `generateLevel` random adil solvable | 100 peta kota/node awal terkurasi | Generator peta | M | Cocok. |
| Clash Quest | `clash-quest` | `LEVELS` statis (makeLevels), desc “across 9 levels” | Ekspansi jadi 100 level merge+battle terkurasi | Generator level | M | Sudah ada struktur level; tinggal perluas ke 100 handcrafted. |
| Clash Royale | `clash-royale` | Prog `clashRoyaleBest`; arena battle (no LEVELS di grep) | 100 skenario arena/campaign (tower objective, deck/AI) terkurasi | Generator skenario | M | Definisikan “level campaign”. |
| Clash Tactic | `clash-tactic` | Auto-battler, no bestKey/LEVELS di grep | 100 stage/wave auto-battler terkurasi | Generator stage | M | Butuh objective/kemajuan per level. |
| Clash Village | `clash-village` | Prog `clashVillageBest`; campaign+GBIS | 100 misi campaign/base/layout lawan terkurasi | Generator/GBIS endless | XL | Sistem kompleks; jaga GBIS/campaign. |
| Hexa Polis | `hexa-polis` | No bestKey | 100 peta hex + objective terkurasi | Generator peta | L | Cocok campaign. |
| Pemimpin Nusantara | `pemimpin-nusantara` | Prog `pemimpinNusantaraBest` | 100 skenario jabatan/isu/kasus terkurasi | Generator kasus/event | L | Konten naratif berat. |
| Poly Tribes | `poly-tribes` | Desc peta acak | 100 peta/skenario suku terkurasi | Generator peta | L | 4X kecil; definisi kemenangan level. |
| Rise of Empires | `rise-of-empires` | Prog `riseOfEmpiresWins`; `generateLevel` | 100 peta kampanye terkurasi | Generator peta | L | Cocok. |
| Stickman War | `stickman-war` | Prog `stickmanWarBest` | 100 battle scenario terkurasi | Generator scenario | M | Cocok. |
| Tower Guard | `tower-guard` | Prog `towerGuardBest`; random map solvable | 100 map + 8-wave set terkurasi | Generator map/wave | M | Sudah cocok. |

### Educational (9)

| Game | ID | Prog/Gen saat ini | Usulan level 1-100 | 101+ | Effort | Catatan |
|---|---|---|---|---|---|---|
| Alphabet Learning | `alphabet-learning` | No bestKey | 100 lesson set A-Z + kombinasi terkurasi | Generator latihan | M | Mudah dikurasi. |
| Alphabet Match | `alphabet-match` | “no random level generator” | 100 set pasangan huruf-gambar terkurasi | Generator pasangan | S | Ekspansi dari fixed. |
| Count the Cube | `count-the-cube` | No bestKey | 100 susunan kubus 3D terkurasi | Generator susunan | M | Perlu data bentuk 3D. |
| Dont Blink | `dont-blink` | Prog `dontBlinkBest` | 100 grid/pola perubahan terkurasi | Generator pola | S | Cocok. |
| Geography Quiz | `geography-quiz` | Score 8/10 pass | 100 paket soal geografi terkurasi | Generator dari bank soal | M | Verifikasi fakta. |
| Guess Who | `guess-who` | 3 lives | 100 kasus hewan/clue set terkurasi | Generator kasus | M | Cocok. |
| Math Challenge | `math-challenge` | 10 soal, 3 lives | 100 paket soal aritmatika bertahap terkurasi | Generator soal | S | Sangat cocok. |
| Number Learning | `number-learning` | Prog `numberLearningBest` | 100 paket 12-soal bertahap terkurasi | Generator soal | M | Cocok. |
| Periodic Quiz | `periodic-quiz` | Prog `periodicQuizBest`; random level generator | 100 paket soal unsur terkurasi | Generator soal | M | Akurasi sains. |

### Sports (7)

| Game | ID | Prog/Gen saat ini | Usulan level 1-100 | 101+ | Effort | Catatan |
|---|---|---|---|---|---|---|
| Arena Battle | `arena-battle` | Prog `arenaBattleBest` | 100 skenario match terkurasi | Generator skenario | M | Duel jadi campaign. |
| Badminton | `badminton` | Rally to 11 | 100 match vs AI terkurasi | Generator lawan/parameter | S | Cocok. |
| Basketball Shot | `basketball-shot` | `generateLevel` random spot solvable | 100 setup posisi/jarak/angin terkurasi | Generator spot | S | Cocok. |
| Bowling | `bowling` | Prog `bowlingBest` | 100 tantangan frame/spare/AI terkurasi | Generator tantangan | M | Desain objective per level. |
| Golf Mini | `golf-mini` | 6 holes | 100 hole/layout terkurasi | Generator hole | M | Authoring layout cukup kerja. |
| Mini Soccer | `mini-soccer` | Prog `miniSoccerBestLevel`; desc level acak | 100 match/taktik/formasi terkurasi | Generator match | M | Sudah punya bestLevel. |
| Tennis | `tennis` | Prog `tennisBestLevel`; `generateLevel` | 100 lawan/parameter match terkurasi | Generator lawan/match | M | Sudah level-based. |

### Puzzle (33)

| Game | ID | Prog/Gen saat ini | Usulan level 1-100 | 101+ | Effort | Catatan |
|---|---|---|---|---|---|---|
| Arrow Maze | `arrow-maze` | No bestKey | 100 layout panah terkurasi | Generator layout | M | Handcrafted maze baik. |
| Atom Merge | `atom-merge` | No bestKey | 100 target/seed board terkurasi | Generator board | S | Define objective per level. |
| Block Fill | `block-fill` | `generateLevel(n)` cache | 100 puzzle fill path terkurasi | Generator puzzle | S | Ganti ke data statis. |
| Block Paint | `block-paint` | No bestKey | 100 papan paint terkurasi | Generator papan | M | Cocok. |
| Block Pop | `block-pop` | `LEVELS` statis di kode (sekitar 12 level di teks game) | 100 level goal/power-up terkurasi | Generator level | M | Sudah ada `LEVELS`; perlu ekspansi ke 100 handcrafted. |
| Block Puzzle | `block-puzzle` | Prog `blockPuzzleBest`; 60 handcrafted levels | Tambah jadi 100 handcrafted | Generator/relax generator | S | Tambah 40. |
| Block Shift | `block-shift` | Prog `blockShiftBest`; 1000 puzzle generatif | Pilih/author 100 puzzle kurasi terbaik | Generator tetap 101+ | M | Kurasi jadi 100 resmi. |
| Border Desk | `border-desk` | Prog `borderDeskBest`; shift harian (file dimodifikasi) | 100 shift/case terkurasi | Generator case | L | Narasi/dokumen berat. |
| Color Block | `color-block` | Prog `colorBlockBest` | 100 target skor/piece set terkurasi | Generator piece set | M | Perlu mode objective. |
| Food Match Swipe | `food-match-swipe` | Prog `foodMatchSwipeBest`; random level solvable | 100 board/objective terkurasi | Generator board | M | Cocok. |
| Jigsaw Puzzle | `jigsaw-puzzle` | Prog `jigsawPuzzleBestLevel`; `generateLevel` | 100 gambar/potongan konfigurasi terkurasi | Generator config | M | Art/asset jadi data. |
| Little Detective | `little-detective` | Prog `littleDetectiveBest` | 100 kasus/misteri terkurasi | Generator kasus | XL | Naratif sangat berat. |
| Mahjong | `mahjong` | No bestKey | 100 layout tile terkurasi | Generator layout | M | Pastikan solvable. |
| Maze Escape | `maze-escape` | Prog `mgp_maze_best`; handcrafted mazes | Ekspansi ke 100 maze handcrafted | Generator maze | M | Tambah. |
| Minesweeper | `minesweeper` | No bestKey | 100 board seed/layout terkurasi | Generator board | S | Seed statis. |
| Nonogram | `nonogram` | No bestKey | 100 puzzle gambar terkurasi | Generator puzzle | M | Cocok. |
| Number Connect | `number-connect` | Prog `numberConnectBest`; solvable level generator | 100 papan target terkurasi | Generator papan | M | Cocok. |
| Number Link | `number-link` | Prog `numberLinkTotalStars` | 100 puzzle path terkurasi | Generator puzzle | M | Cocok. |
| Number Merge | `number-merge` | Prog `numberMergeBest`; “New random level” | 100 target/seed board terkurasi | Generator board | S | Cocok. |
| Pairs Memory | `pairs-memory` | 8 pairs, timer | 100 layout set pasangan/ukuran terkurasi | Generator layout | S | Cocok. |
| Parking Jam | `parking-jam` | Prog `parkingJamBest` | 100 layout parkir terkurasi | Generator layout | M | Cocok. |
| Petdoku | `petdoku` | Prog `petdokuBestTime` | 100 papan pet placement terkurasi | Generator papan | M | Validasi unik/solvable. |
| Pipe Connect | `pipe-connect` | Prog `pipeConnectBest` | 100 papan pipa terkurasi | Generator papan | M | Cocok. |
| Pusher Square | `pusher-square` | Prog `pusherSquareBest`; 20 Sokoban levels | Ekspansi ke 100 level Sokoban handcrafted | Generator level | M | Tambah 80. |
| Remember Where | `remember-where` | Prog `rememberWhereBest` | 100 pola posisi/bentuk terkurasi | Generator pola | S | Cocok. |
| Screw Out | `screw-out` | `generateLevel` solvable random | 100 susunan panel/sekrup terkurasi | Generator susunan | M | Cocok. |
| Shikaku | `shikaku` | No bestKey | 100 puzzle Shikaku terkurasi | Generator puzzle | M | Validasi solusi unik. |
| Sliding Puzzle | `sliding-puzzle` | No bestKey | 100 konfigurasi papan terkurasi | Generator konfigurasi | S | Cocok. |
| Sudoku | `sudoku` | Prog `sudokuBestTimes` | 100 puzzle Sudoku terkurasi | Generator puzzle | M | Solusi unik & grading. |
| Tangram | `tangram` | Prog `tangramBest`; 60 levels, 4 packs | Tambah jadi 100 handcrafted silhouettes | Generator silhouette | M | Tambah 40. |
| Tap Match | `tap-match` | Prog `tapMatchBest`; `generateLevel` | 100 board/target skor terkurasi | Generator board | M | Cocok. |
| Water Sort | `water-sort` | Prog `waterSortBest`; random solvable | 100 susunan botol terkurasi | Generator solvable | S | Sangat cocok. |
| Who Is It? | `who-is-it` | Prog `whoIsItBest` (file dimodifikasi) | 100 set karakter/pertanyaan/case terkurasi | Generator case | M | Keseimbangan atribut. |

### Kids (5)

| Game | ID | Prog/Gen saat ini | Usulan level 1-100 | 101+ | Effort | Catatan |
|---|---|---|---|---|---|---|
| Balloon Pop | `balloon-pop` | Timer target color | 100 ronde warna/target terkurasi | Generator ronde | S | Cocok. |
| Counting Farm | `counting-farm` | No bestKey | 100 ronde hitung objek terkurasi | Generator ronde | S | Cocok. |
| Odd One Out | `odd-one-out` | Prog `oddOneOutBest`; 10 rounds | 100 ronde gambar terkurasi | Generator ronde | S | Cocok. |
| Pattern Party | `pattern-party` | Prog `patternPartyBest` | 100 pola terkurasi | Generator pola | S | Cocok. |
| Shape Sorter | `shape-sorter` | Prog `shapeSorterBestStreak` | 100 ronde bentuk/bin terkurasi | Generator ronde | S | Cocok. |

### Board (16)

| Game | ID | Prog/Gen saat ini | Usulan level 1-100 | 101+ | Effort | Catatan |
|---|---|---|---|---|---|---|
| Battleship | `battleship` | No bestKey | 100 skenario campaign vs AI terkurasi | Generator setup/AI | M | Perlu mode campaign. |
| Carrom | `carrom` | Prog `carromBest` | 100 skenario tembakan/setup terkurasi | Generator setup | M | Campaign trick-shot/duel. |
| Checkers | `checkers` | No bestKey | 100 puzzle/campaign posisi terkurasi | Generator posisi/AI | M | Cocok. |
| Chess | `chess` | 5 Elo bot | 100 puzzle/campaign posisi terkurasi | Generator puzzle/AI | L | Kurasi akurat. |
| Chomp | `chomp` | Prog `chompBest` | 100 posisi papan terkurasi | Generator posisi | S | Cocok. |
| Connect Four | `connect-four` | No bestKey; no generator | 100 puzzle/campaign posisi terkurasi | Generator posisi/AI | S | Cocok. |
| Domino | `domino` | No bestKey; no generator | 100 skenario tangan/deal terkurasi | Generator deal | M | Definisi objektif. |
| Dots and Boxes | `dots-and-boxes` | No bestKey; no generator | 100 puzzle posisi terkurasi | Generator posisi | M | Cocok. |
| Ludo | `ludo` | No bestKey | 100 skenario match/AI/handicap terkurasi | Generator skenario | M | Campaign vs AI. |
| Monopoly | `monopoly` | `generateLevel` random city board | 100 board kota/setup terkurasi | Generator board | L | Data besar. |
| Party Superstar | `pesta-bintang` | Prog `pestaBintangBest` (file dimodifikasi) | 100 skenario papan/minigame/objective terkurasi | Generator skenario | L | Banyak minigame; effort tinggi. |
| Reversi | `reversi` | No bestKey | 100 puzzle/campaign posisi terkurasi | Generator posisi/AI | M | Cocok. |
| Sling Puck | `sling-puck` | Prog `slingPuckBestTime`; “New random level” | 100 setup arena/obstacle terkurasi | Generator setup | S | Cocok. |
| Snakes and Ladders | `snakes-and-ladders` | Prog `snlBestRolls`; random solvable board | 100 papan ular/tangga terkurasi | Generator papan | S | Cocok. |
| Sorry | `sorry` | `generateLevel` random solvable | 100 skenario/deal/setup terkurasi | Generator setup | M | Definisi “level”. |
| Tic Tac Toe | `tic-tac-toe` | Prog `ticTacToeBestStreak` | 100 puzzle/variasi papan/objective terkurasi | Generator puzzle/AI | S | Variasi board besar/misi. |

### Music (5)

| Game | ID | Prog/Gen saat ini | Usulan level 1-100 | 101+ | Effort | Catatan |
|---|---|---|---|---|---|---|
| Beat Maker | `beat-maker` | No bestKey | 100 challenge pola beat terkurasi | Generator pola | M | Campaign tambahan. |
| EDM Pad | `edm-pad` | Prog `edmPadBest` | 100 challenge echo/pola terkurasi | Generator pola | M | Cocok. |
| Music Memory | `music-memory` | sequence to 8 notes | 100 sequence terkurasi | Generator sequence | S | Cocok. |
| Piano Tiles | `piano-tiles` | Prog `pianoTilesBest`; `generateLevel` | 100 chart lagu/pola terkurasi | Generator chart | L | 100 chart handcrafted berat. |
| Virtual Piano | `virtual-piano` | melody challenge | 100 lagu/melodi challenge terkurasi | Generator melodi | L | Butuh data notasi. |

### Casino (8)

| Game | ID | Prog/Gen saat ini | Usulan level 1-100 | 101+ | Effort | Catatan |
|---|---|---|---|---|---|---|
| Blackjack | `blackjack` | No bestKey | 100 skenario target bankroll/handicap terkurasi | Generator skenario | S | Campaign vs dealer. |
| Coin Flip | `coin-flip` | Prog `coinFlipBestStreak` | 100 skenario target/streak terkurasi | Generator skenario | S | Sederhana. |
| Dice Roller | `dice-roller` | random 150-350 target | 100 skenario target/modal terkurasi | Generator target | S | Ganti random jadi statis. |
| Farkle | `farkle` | Race to 10,000 | 100 skenario target/AI/modifier terkurasi | Generator skenario | S | Cocok. |
| Lucky Wheel | `lucky-wheel` | Prog `luckyWheelBest`; fixed wheel | 100 skenario objective koin/prize terkurasi | Generator skenario | S | Sudah fixed wheel. |
| Roulette | `roulette` | Prog `rouletteBestBank`; `generateLevel` | 100 skenario modal/target/spin limit terkurasi | Generator skenario | S | Sudah level-based. |
| Slot Machine | `slot-machine` | Prog `slotMachineBestLevel`; random level solvable | 100 skenario modal/target/bet terkurasi | Generator skenario | S | Sudah level-based. |
| Yahtzee | `yahtzee` | Prog `yahtzeeBest` | 100 skenario target skor/AI/handicap terkurasi | Generator skenario | S | Campaign vs AI. |

### Racing (5)

| Game | ID | Prog/Gen saat ini | Usulan level 1-100 | 101+ | Effort | Catatan |
|---|---|---|---|---|---|---|
| Boat Slalom | `boat-slalom` | 12 gates | 100 lintasan slalom terkurasi | Generator lintasan | M | Cocok. |
| Circuit Sprint | `circuit-sprint` | Prog `circuitSprintBest`; 5 circuits | Ekspansi ke 100 circuit terkurasi | Generator circuit | L | Banyak track data. |
| Drag Strip 3D | `drag-strip` | Prog `dragStripBestEt`; best of 3 | 100 matchup/tuning challenge terkurasi | Generator matchup | M | Cocok. |
| Hill Climb | `hill-climb` | Prog `hillClimbBest` | 100 track/terrain terkurasi | Generator terrain | L | Authoring berat. |
| Lane Rush | `lane-rush` | Prog `laneRushBest`; 2000m | 100 rute traffic/pattern terkurasi | Generator traffic | M | Cocok. |

### Casual (4)

| Game | ID | Prog/Gen saat ini | Usulan level 1-100 | 101+ | Effort | Catatan |
|---|---|---|---|---|---|---|
| Bubble Shooter | `bubble-shooter` | Prog `bubbleShooterBest` | 100 layout board terkurasi | Generator layout | M | Cocok. |
| Number Hunt | `number-hunt` | 1-100, 7 tries | 100 skenario/varian aturan terkurasi | Generator skenario | S | Variasi range/hint/attempt. |
| Pool | `pool` | Prog `poolBestLevel`; `generateLevel` solvable | 100 rack/setup tembakan terkurasi | Generator rack | M | Sudah level-based. |
| Stack Tower | `stack-tower` | Prog `stackTowerBest`; `generateLevel` | 100 pola kecepatan/lebar/target terkurasi | Generator pola | S | Cocok. |

### Adventure (5)

| Game | ID | Prog/Gen saat ini | Usulan level 1-100 | 101+ | Effort | Catatan |
|---|---|---|---|---|---|---|
| Cave Explorer | `cave-explorer` | Prog `caveExplorerBestTime`; procedurally generated cave | 100 gua/layout terkurasi | Generator gua | L | Desain platforming. |
| Escape Room | `escape-room` | Prog `escapeRoomBest`; kode acak | 100 ruangan/puzzle/clue terkurasi | Generator room | L | Naratif puzzle. |
| Haunted House | `haunted-house` | Prog `hauntedHouseBestTime` | 100 layout rumah/clue/ghost pattern terkurasi | Generator layout | L | Berat. |
| Lost Island | `lost-island` | No bestKey | 100 peta pulau/quest terkurasi | Generator peta | L | Cocok. |
| Mini Dungeon | `mini-dungeon` | Prog `miniDungeonBest` | 100 dungeon floor/layout terkurasi | Generator floor | M | Cocok. |

### Words (7)

| Game | ID | Prog/Gen saat ini | Usulan level 1-100 | 101+ | Effort | Catatan |
|---|---|---|---|---|---|---|
| Crossword Mini | `crossword-mini` | random generated 5x5 | 100 crossword paket terkurasi | Generator crossword | M | QC clue/isi. |
| Word Builder | `word-builder` | Prog `wordBuilderBest`; `generateLevel` | 100 set huruf/target kata terkurasi | Generator set | M | Cocok. |
| Word Chain | `word-chain` | Prog `wordChainBest`; `generateLevel` | 100 rantai kata terkurasi | Generator rantai | M | Validasi kamus. |
| Word Guess | `word-guess` | Prog `wordGuessBest`; `generateLevels` | 100 paket kata/hint terkurasi | Generator paket | S | Cocok. |
| Word Scramble | `word-scramble` | Prog `wordScrambleBest`; random level generator | 100 set kata scramble terkurasi | Generator set | S | Sudah struktur level. |
| Word Search | `word-search` | Prog `wordSearchBestTime`; random level solvable | 100 grid/kata terkurasi | Generator grid | M | Cocok. |
| Wordle | `wordle` | Prog `wordleBest` | 100 kata target terkurasi | Generator kata | S | Tentukan repeat setelah 100+. |

### Trivia (4)

| Game | ID | Prog/Gen saat ini | Usulan level 1-100 | 101+ | Effort | Catatan |
|---|---|---|---|---|---|---|
| Emoji Guess | `emoji-guess` | Prog `emojiGuessWins`; random level generator | 100 set puzzle emoji terkurasi | Generator set | M | Butuh konten. |
| Rock Paper Scissors | `rock-paper-scissors` | Best of duel first to 5 | 100 skenario AI pattern/target terkurasi | Generator AI pattern | S | Definisi campaign. |
| Target 24 | `target-24` | No bestKey | 100 puzzle angka terkurasi (solvable) | Generator puzzle | S | Cocok. |
| True or False | `true-or-false` | Prog `trueOrFalseBestLevel`; random level | 100 paket fakta/mitos terkurasi | Generator paket | M | Verifikasi fakta. |

### Cards (4)

| Game | ID | Prog/Gen saat ini | Usulan level 1-100 | 101+ | Effort | Catatan |
|---|---|---|---|---|---|---|
| FreeCell | `freecell` | Solvable deals | 100 deal terkurasi | Generator deal | S | Deal statis mudah. |
| Poker | `poker` | Prog `pokerBestLevel`; random level winnable | 100 skenario stack/blind/bot terkurasi | Generator skenario | M | Sudah level-based. |
| Solitaire | `solitaire` | Prog `solitaireBest`; winnable deal | 100 deal terkurasi | Generator deal | S | Cocok. |
| Uno | `uno` | Prog `unoBestLevel`; solvable random levels | 100 skenario deck/hand/objective terkurasi | Generator skenario | M | Definisi solvable/winnable. |

### Action (11)

| Game | ID | Prog/Gen saat ini | Usulan level 1-100 | 101+ | Effort | Catatan |
|---|---|---|---|---|---|---|
| Clash Smash | `clash-smash` | Prog `clashSmashBest`; desc waves/boss/stars | 100 arena/wave/boss terkurasi dengan target bintang | Generator arena/wave | M | Bentuknya mirip stage; cocok 100 level. |
| Fruit Slice | `fruit-slice` | Prog `fruitSliceBest` | 100 wave spawn/objective terkurasi | Generator wave | S | Cocok. |
| Knife Throw | `knife-throw` | Prog `knifeThrowBest` | 100 pola rotasi/log/knife count terkurasi | Generator pola | S | Cocok. |
| Mini GTA | `mini-gta` | 10 jobs, 3 districts | Ekspansi ke 100 job/misi terkurasi | Generator job | XL | Konten misi berat. |
| Space Shooter | `space-shooter` | Prog `spaceShooterBest`; random solvable sectors | 100 sector/wave terkurasi | Generator sector | M | Cocok. |
| Stickman Fighter | `stickman-fighter` | Prog `stickmanFighterWins`; random level solvable | 100 matchup/arena/loadout terkurasi | Generator matchup | M | Cocok. |
| Stickman Hack Slash | `stickman-hack-slash` | Prog `stickmanHsBest` | 100 stage rute/musuh terkurasi | Generator stage | L | Stage authoring. |
| Stickman Ninja | `stickman-ninja` | Prog `stickmanNinjaBest` | 100 stage stealth terkurasi | Generator stage | L | Butuh desain level. |
| Tank Battle | `tank-battle` | Prog `tankBattleBest`; random solvable maps | 100 map/setup terkurasi | Generator map | M | Cocok. |
| Whack A Mole | `whack-a-mole` | Prog `whackAMoleBest`; `generateLevel` | 100 wave target/pattern terkurasi | Generator wave | S | Sudah wave-level. |
| Zombie Survival | `zombie-survival` | Prog `zombieSurvivalBest`; `generateLevel` | 100 arena/wave/draft seed terkurasi | Generator endless | L | Roguelite; draft tetap adil. |

### RPG (2)

| Game | ID | Prog/Gen saat ini | Usulan level 1-100 | 101+ | Effort | Catatan |
|---|---|---|---|---|---|---|
| One Page Quest | `one-page-quest` | Prog `onePageQuestBest`; 3 acts then Endless | 100 encounter/act-step terkurasi | Generator endless encounter | M | Dipetakan dari struktur act. |
| Sword Master | `sword-master` | Prog `swordMasterBest`; 3 acts deckbuilder | 100 encounter/node map terkurasi | Generator endless run | L | Balancing kartu/encounter. |

## Sinyal "No Level Generator" (false positive grep)

Game berikut terdeteksi kata "level generator" di kode, tapi konteksnya menyatakan **tidak ada generator** (contoh): `alphabet-match`, `connect-four`, `domino`, `dots-and-boxes`, `lucky-wheel`.

## Rekomendasi Langkah Berikutnya

1. **Kunci mekanik per kategori** (terutama non-puzzle) berdasarkan tabel usulan.
2. **Pilih pilot 3-5 game**: mis. `block-pop`/`clash-quest` (sudah punya `LEVELS`), `water-sort`/`stack-tower` (generator jelas), `roulette`/`whack-a-mole` (non-puzzle sederhana), `alien-siege`/`tower-guard` (strategi).
3. **Format data statis umum** di dalam file game: `const LEVELS = [...]` + validator, tetap per-file.
4. **Migrasi progress**: reset/version-kan schema save (termasuk game baru seperti `clash-quest/royale/tactic/smash` jika punya progres).
5. **QA**: tiap level 1-100 lulus uji solvable/fair/playable; level 101+ lewat generator tervalidasi.
