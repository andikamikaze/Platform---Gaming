import { GAME_MODES } from "./game-modes.js";

/* Detail tambahan untuk kartu game.
 * Entri khusus dipakai bila tersedia; sisanya diisi oleh template per kategori
 * lewat resolveGameInfo(), supaya setiap dialog selalu punya:
 * deskripsi, Musuh / rintangan, Mode, dan Kontrol. */
export const GAME_INFO = Object.freeze({
  "alien-siege": {
    overview:
      "Bangun markas, pasang turret, dan kerahkan pasukan darat, laut, udara, serta robot untuk menahan invasi. Setiap level dibuat acak tetapi selalu bisa diselesaikan.",
    enemies: ["Alien serangga", "Robot penyerang", "Pasukan darat", "Unit laut dan udara"],
    modes: ["Solo vs AI", "Co-op 2 pemain"],
    controls: "Klik kiri untuk memilih atau menyeret kotak, klik kanan untuk bergerak/serang. WASD/panah menggeser kamera dan roda mouse zoom. Di layar sentuh, tap unit lalu tap target; tombol virtual muncul otomatis.",
  },
  "cave-explorer": {
    overview:
      "Jelajahi gua yang dibuat secara acak. Kumpulkan permata, hindari jebakan, dan capai pintu keluar lebih cepat dari lawan.",
    challenges: ["Spike", "Gergaji berputar", "Kelelawar", "Stalaktit jatuh"],
    modes: ["Balapan solo", "Lawan bot atau teman"],
    controls: "Gunakan panah/WASD atau tombol arah di layar untuk bergerak. Ambil permata dengan menyentuhnya dan hindari jebakan yang terlihat.",
  },
  "count-master": {
    overview:
      "Arahkan kerumunan angka melewati gerbang matematika yang lebih menguntungkan. Hindari rintangan dan kalahkan bos di akhir lintasan.",
    challenges: ["Gerbang operasi hitung", "Palu", "Bos di akhir level"],
    modes: ["Solo", "Lawan rival"],
    controls: "Geser atau gesek kerumunan ke gerbang pilihan. Hindari palu dan serangan musuh dengan mengubah arah lintasan.",
  },
  "fruit-slice": {
    overview:
      "Tebas buah yang beterbangan dengan gerakan mengiris. Rantai kombo untuk skor lebih tinggi, tetapi jangan pernah menyentuh bom.",
    enemies: ["Bom"],
    modes: ["Solo"],
    controls: "Geser atau gesek layar mengikuti arah datangnya buah. Lepaskan saat pisau melewati buah, dan menjauh dari bom.",
  },
  "knife-throw": {
    overview:
      "Lempar pisau bergantian ke balok yang berputar. Setiap pisau harus menancap tanpa saling bertabrakan.",
    challenges: ["Balok berputar", "Pisau yang sudah tertanam"],
    modes: ["Solo"],
    controls: "Klik atau tap pada posisi balok untuk melempar pisau berikutnya. Perhatikan rotasi dan celah di antara pisau lama.",
  },
  "haunted-house": {
    overview:
      "Jelajahi rumah gelap, kumpulkan empat petunjuk kode, dan keluar sebelum hantu menangkapmu. Cahayamu terus menipis sehingga pintu harus ditemukan dengan cepat.",
    enemies: ["Hantu penjaga rumah", "Kegelapan"],
    modes: ["Solo"],
    controls: "Gunakan panah/WASD atau tombol layar untuk berjalan. Dekati petunjuk atau pintu lalu klik/tap untuk berinteraksi.",
  },
  "mini-dungeon": {
    overview:
      "Lorong bawah tanah bertema irama. Ambil kunci emas, menghindari makhluk yang tidak bisa disentuh, lalu keluar dari ruang bawah tanah.",
    enemies: ["Makhluk mati yang berkeliaran"],
    modes: ["Solo"],
    controls: "Geser karakter mengikuti irama menuju kunci dan pintu keluar. Hindari makhluk yang lewat di lorong.",
  },
  "maze-escape": {
    overview:
      "Telusuri labirin buatan tangan, ambil kunci dan permata, lalu keluar sebelum hantu menangkapmu.",
    enemies: ["Hantu pengejar"],
    modes: ["Solo", "Lawan bot atau teman"],
    controls: "Gunakan panah/WASD atau tombol arah di layar untuk bergerak di labirin. Ambil kunci untuk membuka pintu keluar.",
  },
  "cat-crash": {
    overview:
      "Lempar kucing ke kennel untuk meruntuhkannya. Singkirkan semua anjing di tiga arena yang berbeda.",
    enemies: ["Anjing penjaga", "Kennel"],
    modes: ["Solo", "Tiga arena"],
    controls: "Tarik kucing lalu lepas untuk menembakkan. Atur sudut dan kekuatan sebelum melepas, lalu amati pantulan di arena.",
  },
  "mob-control": {
    overview:
      "Geser meriam dan alirkan pasukan kecil melalui gerbang pengali. Hancurkan markas musuh lebih dulu dari rivalmu.",
    enemies: ["Markas musuh", "Rival"],
    challenges: ["Gerbang pengali yang bergerak"],
    modes: ["Solo", "Lawan rival"],
    controls: "Geser meriam ke kiri/kanan untuk mengatur arah, lepas pasukan, dan pilih gerbang pengali yang paling menguntungkan.",
  },
  "airport-manager": {
    overview:
      "Atur lalu lintas bandara: arahkan pesawat untuk mendarat, kelola landasan dan gerbang, lalu selesaikan sepuluh penerbangan.",
    challenges: ["Sepuluh penerbangan", "Landasan dan gerbang terbatas"],
    modes: ["Solo · 1P"],
    controls: "Klik atau tap pesawat untuk memilihnya, lalu pilih landasan atau gerbang yang kosong. Gunakan tombol aksi untuk mengatur antrean.",
  },
  "mini-soccer": {
    overview:
      "Sepak bola arcade dengan hingga lima pemain per tim, termasuk kiper. Dribble, slide tackle, dan tendangan bertenaga melawan bot atau teman.",
    challenges: ["Lawan bot atau teman", "Level acak"],
    modes: ["Solo vs bot", "Multiplayer"],
    controls: "Pilih pemain dengan klik/tap, lalu gunakan tombol arah untuk bergerak dan tombol aksi untuk tackle, oper, atau tendang.",
  },
  "farming-mini": {
    overview:
      "Jelajahi kebun open-world 2D secara singleplayer: olah tanah, tanam benih, siram, panen, lalu jual di bin sebelum musim berakhir.",
    challenges: ["Tanaman layu bila tanah kering terlalu lama", "Teko harus diisi ulang di kolam", "Target koin sebelum musim habis"],
    modes: ["Solo"],
    controls: "Gunakan WASD/panah atau stik di layar untuk berjalan. Klik/tap petak atau tombol AKSI untuk memakai alat; pilih alat dan benih di panel atas.",
  },
  "crossword-mini": {
    overview:
      "Isi teka-teki silang mini 5x5 yang dibuat acak. Setiap huruf yang benar terkunci, sampai semua kotak putih terisi.",
    challenges: ["Petunjuk Across dan Down", "Kotak hitam yang membatasi panjang kata"],
    modes: ["Solo"],
    controls: "Klik/tap sel lalu ketik huruf A–Z, atau pakai keyboard di layar. Panah berpindah sel, Enter mengganti arah kata, Tab berpindah kata.",
  },
  "guess-who": {
    overview:
      "Tebak hewan tersembunyi dari petunjuk yang diberikan satu per satu. Dimainkan sendiri — tanpa lawan AI, bot, atau mode versus.",
    challenges: ["Empat nama hewan sebagai pilihan setiap babak", "Hanya tiga nyawa", "Salah tebak mengurangi nyawa dan membuka petunjuk tambahan"],
    modes: ["Solo"],
    controls: "Klik/tap nama hewan atau tekan 1–4 untuk menebak. Tombol More clues membuka petunjuk berikutnya dengan biaya satu nyawa.",
  },
  tangram: {
    overview:
      "Susun potongan geometri berwarna ke dalam siluet target hingga terisi sempurna. Ada 60 level dalam 4 paket kesulitan.",
    challenges: ["Siluet harus terisi penuh tanpa celah", "Potongan tidak boleh tumpang tindih", "Setiap potongan harus dipakai"],
    modes: ["Solo"],
    controls: "Seret potongan ke papan. Putar dengan tombol/R/double-tap, balik dengan tombol/F untuk potongan yang bisa dibalik. Gunakan Undo, Reset, dan Hint (3 per level).",
  },
  "pusher-square": {
    overview:
      "Dorong balok ke target di 20 level gaya Sokoban. Rencanakan langkah, gunakan undo, dan kejar rating par.",
    challenges: ["Balok hanya bisa didorong, tidak bisa ditarik", "Balok tidak bisa didorong ke tembok atau balok lain", "Semua target harus tertutup balok"],
    modes: ["Solo"],
    controls: "Gunakan panah/WASD atau D-pad/swipe untuk bergerak. Z/Ctrl+Z undo, R restart. Pilih level dari peta level.",
  },
  chomp: {
    overview:
      "Gigit papan cokelat persegi panjang: pilih sel lalu hapus sel itu beserta semua sel di kanan-atasnya. Jangan makan kotak beracun di pojok kiri-bawah.",
    challenges: ["Kotak beracun di pojok kiri-bawah", "Setiap gigitan menghapus area kanan-atas", "Lawan bisa memaksa posisi kalah"],
    modes: ["Solo VS Bot (Mudah/Sulit)", "2 Pemain Lokal (Hot-seat)"],
    controls: "Klik/tap sel untuk preview gigitan, lalu konfirmasi untuk memakan. Pilih ukuran papan dan mode sebelum mulai.",
  },
  "block-puzzle": {
    overview:
      "Tempatkan semua potongan polyomino ke papan 8x8 sampai penuh. Beberapa potongan terkunci sebagai tantangan awal.",
    challenges: ["Potongan tidak boleh tumpang tindih atau keluar papan", "Potongan terkunci tidak bisa dipindah", "Semua sel kosong harus terisi"],
    modes: ["Solo"],
    controls: "Seret potongan dari tray ke papan. Tap/klik untuk rotasi, double-tap/F untuk flip. Gunakan Undo, Reset, dan Hint.",
  },
  "block-pop": {
    overview: "Ketuk grup balok sewarna yang terhubung untuk memecahkannya, penuhi target skor, dan gunakan power-up di 12 level.",
    challenges: ["Grup balok sewarna", "Batas langkah", "Target skor/collect per level"],
    modes: ["Solo"],
    controls: "Klik/tap grup 2+ balok sewarna yang terhubung. Ketuk power-up untuk mengaktifkannya. Gunakan tombol Hint/Shuffle bila tersedia.",
  },
  "clash-quest": {
    overview: "Gabungkan pasukan di grid 5x4, bangun kombo, lalu kirim pasukan ke auto-battle melawan gelombang dan bos.",
    challenges: ["Gelombang musuh dan bos", "Batas waktu battle", "Grid dan kombo yang harus dikelola"],
    modes: ["Solo"],
    controls: "Klik/tap pasukan untuk memilih, lalu pilih sel tujuan untuk pindah/merge. Tekan Battle saat siap.",
  },
  "clash-smash": {
    overview: "Tarik arah slingshot lalu lepas untuk dash-smash melewati musuh di arena top-down.",
    challenges: ["Lebah, minion, dan bos laba-laba", "Rintangan arena", "Cooldown dash dan HP hero"],
    modes: ["Solo"],
    controls: "Seret untuk membidik arah dash, lepas untuk menyerang. Hindari musuh saat cooldown dan manfaatkan rintangan.",
  },
  "clash-tactic": {
    overview: "Auto-battler 1 lawan 3 bot: beli unit, tempatkan di papan, gabungkan 3 unit selevel, lalu menangkan battle otomatis.",
    challenges: ["3 bot lawan", "Batas unit/elixir", "Sinergi trait dan posisi"],
    modes: ["Solo VS Bot"],
    controls: "Klik kartu shop untuk beli, klik papan/bench untuk tempatkan atau jual unit. Gunakan Reroll dan End Deploy saat fase deploy.",
  },
  "clash-royale": {
    overview: "Duel kartu 1v1 melawan bot. Deploy pasukan/mantra/bangunan, kelola elixir, dan hancurkan tower lawan.",
    challenges: ["Bot lawan", "Tower Princess/King", "Timer dan elixir ganda"],
    modes: ["Solo VS Bot"],
    controls: "Pilih kartu di hand lalu klik/tap area sisi sendiri untuk deploy. Mantra bisa ditempatkan sesuai efek kartu.",
  },
});

/* Game yang sudah punya tombol bantuan di dalam game-nya sendiri.
 * Tombol "How to play" global disembunyikan untuk game-game ini. */
export const GAMES_WITH_INTERNAL_HELP = Object.freeze([
  "alien-siege", "airplane-combat", "airport-manager", "alphabet-learning", "alphabet-match", "arrow-maze", "atom-merge", "badminton", "balloon-pop", "basketball-shot", "battleship", "beat-maker", "blackjack", "block-fill", "block-paint", "block-puzzle", "block-shift", "border-desk",
  "bowling", "boat-slalom", "bubble-shooter", "bunker-prepper", "carrom", "cat-crash", "cat-vs-dog", "cave-explorer", "checkers", "chess", "chomp", "circuit-sprint", "city-take-over", "clash-village", "coin-flip", "color-block", "connect-four", "count-master", "count-the-cube", "counting-farm", "crossword-mini", "dice-roller", "domino", "dont-blink", "dots-and-boxes", "drag-strip", "emoji-guess", "escape-room", "farkle", "freecell", "fruit-slice", "geography-quiz", "golf-mini", "guess-who", "hill-climb", "hole-io", "jigsaw-puzzle", "knife-throw", "lane-rush", "lost-island", "lucky-wheel", "ludo", "mahjong", "marble-blast", "math-challenge", "maze-escape", "minesweeper", "mini-dungeon", "music-memory", "nonogram", "cats-wars", "edm-pad", "farming-mini", "food-match-swipe",
  "haunted-house", "hexa-polis", "little-detective", "mini-city-builder", "mini-gta",
  "mini-soccer", "mob-control", "monopoly", "number-connect", "number-hunt", "number-learning", "one-page-quest", "pairs-memory", "paper-io", "reversi", "rock-paper-scissors", "sliding-puzzle", "sprout-defense", "stickman-war", "sword-master", "target-24", "tic-tac-toe", "virtual-piano", "arena-battle", "mini-battle-royale", "number-link", "pesta-bintang", "who-is-it",
  "number-merge", "odd-one-out", "pac-man", "parking-jam", "pattern-party",
  "pemimpin-nusantara", "periodic-quiz", "petdoku", "piano-tiles", "pipe-connect",
  "poker", "poly-tribes", "pong", "pool", "pusher-square", "rally-racer", "remember-where",
  "rise-of-empires", "road-crossing", "roulette", "screw-out", "shape-sorter", "selling-simulator",
  "shikaku", "ship-combat", "sling-puck", "slot-machine", "snake",
  "snakes-and-ladders", "snakes-io", "solitaire", "sorry", "space-invaders",
  "space-shooter", "stack-tower", "star-catcher", "stickman-beat-em-up",
  "stickman-fighter", "stickman-hack-slash", "stickman-ninja", "stickman-shooter",
  "sudoku", "tangram", "tank-battle", "tank-combat", "tap-match", "tennis", "tetris",
  "tower-guard", "traffic-control", "true-or-false", "uno", "war-of-survivors",
  "water-sort", "whack-a-mole", "word-builder", "word-chain", "word-guess",
  "wordle", "word-scramble", "word-search", "yahtzee", "zombie-survival",
  "block-pop", "clash-quest", "clash-smash", "clash-tactic", "clash-royale",
]);

/* Tujuan dan kondisi menang khusus untuk game yang punya entri kurasi. */
const GAME_GOALS = Object.freeze({
  "alien-siege": { goal: "Lindungi HQ dan selesaikan misi yang ditampilkan di atas layar.", win: "Misi selesai sambil HQ tetap berdiri; HQ hancur berarti kalah." },
  "cave-explorer": { goal: "Kumpulkan permata lalu capai pintu keluar gua.", win: "Keluar lebih cepat dari lawan; tertangkap jebakan atau makhluk berarti kalah." },
  "count-master": { goal: "Arahkan kerumunan melewati gerbang terbaik dan kalahkan bos.", win: "Bos dikalahkan dengan sisa angka lebih banyak dari angka bos; kerumunan habis berarti kalah." },
  "fruit-slice": { goal: "Iris buah sebanyak mungkin tanpa menyentuh bom.", win: "Skor target tercapai sebelum nyawa habis; bom yang terkena mengakhiri sesi." },
  "knife-throw": { goal: "Tancapkan semua pisau ke balok berputar.", win: "Semua pisau berhasil tertancap tanpa bertabrakan; tabrakan berarti kalah." },
  "haunted-house": { goal: "Temukan empat petunjuk kode dan buka pintu keluar.", win: "Keluar dari rumah sebelum hantu menangkapmu atau cahaya habis." },
  "mini-dungeon": { goal: "Ambil kunci emas dan keluar dari ruang bawah tanah.", win: "Kunci didapat dan pintu tercapai; menyentuh makhluk berarti kalah." },
  "maze-escape": { goal: "Ambil kunci dan permata lalu keluar dari labirin.", win: "Pintu keluar terbuka dan tercapai sebelum hantu menangkapmu." },
  "cat-crash": { goal: "Runtuhkan kennel dan singkirkan semua anjing di arena.", win: "Semua anjing tersingkir dalam batas tembakan yang tersedia." },
  "mob-control": { goal: "Alirkan pasukan melalui gerbang pengali dan hancurkan markas musuh.", win: "Markas musuh hancur lebih dulu dari rival." },
  "airport-manager": { goal: "Arahkan pesawat mendarat dan kelola landasan/gerbang untuk 10 penerbangan.", win: "Sepuluh penerbangan selesai tanpa tabrakan; antrean yang gagal berarti kalah." },
  "mini-soccer": { goal: "Cetak gol lebih banyak dari lawan.", win: "Skor akhir lebih tinggi ketika pertandingan selesai." },
  tangram: { goal: "Isi siluet target dengan semua potongan tanpa tumpang tindih.", win: "Semua potongan terpasang dan siluet tertutup penuh; lanjut ke level berikutnya." },
  "pusher-square": { goal: "Dorong semua balok ke target.", win: "Semua target tertutup balok; langkah lebih sedikit memberi bintang lebih banyak." },
  chomp: { goal: "Paksa lawan memakan kotak beracun.", win: "Lawan memilih kotak beracun berarti kamu menang; kamu memakannya berarti kalah." },
  "block-puzzle": { goal: "Tempatkan semua potongan agar papan 8x8 terisi penuh.", win: "Papan penuh dan tray kosong; hint lebih sedikit dan waktu lebih baik memberi bintang lebih tinggi." },
  "block-pop": { goal: "Pecahkan grup balok sewarna dan penuhi target level sebelum langkah habis.", win: "Target level tercapai; kehabisan langkah sebelum target berarti kalah." },
  "clash-quest": { goal: "Gabungkan pasukan dan kalahkan gelombang/bos di setiap level.", win: "Semua musuh dikalahkan sebelum timer habis; pasukan habis atau timer habis berarti kalah." },
  "clash-smash": { goal: "Dash-smash musuh, bersihkan stage, dan kalahkan bos.", win: "Semua wave/gate/boss selesai; HP habis berarti kalah." },
  "clash-tactic": { goal: "Bangun pasukan, aktifkan sinergi, dan bertahan lebih lama dari 3 bot.", win: "Menjadi pemain terakhir yang bertahan; HP pemain habis berarti tereliminasi." },
  "clash-royale": { goal: "Hancurkan tower lawan dan menangkan duel elixir.", win: "Crown lebih banyak saat waktu habis atau tower utama hancur; kehilangan tower utama berarti kalah." },
});

/* Template per kategori. Dipakai bila sebuah game tidak punya entri khusus. */
const CATEGORY_INFO = Object.freeze({
  arcade: {
    obstacles: ["Gelombang musuh atau rintangan yang muncul berulang", "Batas waktu, nyawa, atau target skor"],
    controls: "Gunakan mouse, keyboard, atau tombol di layar untuk menggerakkan karakter dan melakukan aksi utama.",
  },
  simulation: {
    obstacles: ["Sumber daya dan antrean yang terus bertambah", "Rival yang mengejar target yang sama"],
    controls: "Klik/tap objek untuk memilih, lalu gunakan panel atau tombol aksi untuk mengatur, membeli, atau memperbaiki.",
  },
  strategy: {
    obstacles: ["Lawan yang mengembangkan pasukan atau basis", "Sumber daya dan wilayah yang terbatas"],
    controls: "Pilih unit atau bangunan, lalu tentukan target/lokasi lewat klik atau tap. Gunakan panel aksi untuk perintah lanjutan.",
  },
  educational: {
    obstacles: ["Jawaban yang salah", "Batas waktu atau nyawa pada beberapa level"],
    controls: "Pilih jawaban atau pasangan yang tepat dengan klik/tap. Beberapa game juga menerima input keyboard.",
  },
  puzzle: {
    obstacles: ["Tata letak atau urutan yang harus dipecahkan", "Batas gerak, waktu, atau skor target"],
    controls: "Klik, geser, atau seret elemen di layar untuk menyusun, menghubungkan, atau memindahkan bagian.",
  },
  sports: {
    obstacles: ["Lawan, baik bot maupun pemain lain", "Aturan pertandingan serta batas skor/waktu"],
    controls: "Arahkan bidikan atau gerakan dengan mouse/keyboard, lalu klik/tap untuk memukul, melempar, atau menendang.",
  },
  kids: {
    obstacles: ["Pilihan yang salah", "Waktu terbatas pada beberapa level"],
    controls: "Klik/tap pilihan yang benar atau ikuti petunjuk yang ditampilkan di layar.",
  },
  board: {
    obstacles: ["Lawan, baik bot maupun pemain lain", "Aturan giliran dan kondisi kemenangan"],
    controls: "Klik/tap bidak atau kartu untuk memilih, lalu pilih langkah atau posisi tujuan yang tersedia.",
  },
  music: {
    obstacles: ["Pola target yang harus diulang", "Ritme dan urutan nada"],
    controls: "Klik/tap pad atau tombol nada sesuai urutan. Gunakan keyboard bila kontrol tersebut tersedia di layar.",
  },
  casino: {
    obstacles: ["Dealer atau lawan taruhan", "Keberuntungan serta batas taruhan/koin"],
    controls: "Pilih taruhan atau aksi lewat tombol yang tersedia, lalu konfirmasi giliranmu.",
  },
  racing: {
    obstacles: ["Rintangan lintasan dan lawan balapan", "Penalti, waktu, atau batas kerusakan"],
    controls: "Gunakan panah/WASD atau tombol kemudi di layar untuk mengarahkan kendaraan.",
  },
  casual: {
    obstacles: ["Rival yang mengejar skor lebih tinggi", "Target skor atau batas percobaan"],
    controls: "Ikuti petunjuk di layar dan klik/tap elemen untuk mengambil keputusan atau melakukan aksi.",
  },
  adventure: {
    obstacles: ["Musuh, jebakan, atau makhluk penjaga", "Petunjuk dan objek yang harus dikumpulkan"],
    controls: "Gunakan panah/WASD atau tombol layar untuk menjelajah, lalu klik/tap objek untuk berinteraksi.",
  },
  words: {
    obstacles: ["Lawan yang menyusun kata lebih cepat", "Batas waktu atau jumlah kata"],
    controls: "Ketik atau klik huruf untuk menyusun kata, lalu kirimkan jawaban.",
  },
  trivia: {
    obstacles: ["Jawaban yang salah", "Waktu atau jumlah nyawa terbatas"],
    controls: "Pilih jawaban dengan klik/tap sebelum waktu habis.",
  },
  cards: {
    obstacles: ["Lawan, baik bot maupun pemain lain", "Aturan kartu dan urutan giliran"],
    controls: "Klik/tap kartu untuk memilih, lalu letakkan atau mainkan di area yang ditentukan.",
  },
  action: {
    obstacles: ["Musuh atau proyektil yang datang", "Bahaya yang harus dihindari"],
    controls: "Arahkan gerakan atau bidikan dengan mouse/sentuhan, lalu klik/tap untuk menyerang.",
  },
  rpg: {
    obstacles: ["Monster dan bos pada setiap act", "Sumber daya, deck, atau nyawa yang terbatas"],
    controls: "Pilih aksi, kartu, atau kombinasi lewat panel yang tersedia, lalu konfirmasi giliranmu.",
  },
});

/* Tujuan dan kondisi menang berdasarkan mekanik tiap kategori. */
const CATEGORY_GOALS = Object.freeze({
  arcade: { goal: "Capai skor tertinggi atau selesaikan seluruh gelombang yang tersedia.", win: "Skor target tercapai atau semua gelombang selesai; nyawa habis berarti kalah." },
  simulation: { goal: "Kelola sumber daya dan selesaikan target sebelum rival melakukannya.", win: "Target selesai lebih dulu; pengelolaan yang buruk membuatmu tertinggal." },
  strategy: { goal: "Kembangkan basis dan pasukan untuk menguasai peta.", win: "Lawan dikalahkan atau misi tercapai; markas hancur berarti kalah." },
  educational: { goal: "Jawab atau cocokkan semua pertanyaan dengan tepat.", win: "Jumlah jawaban benar memenuhi target; nyawa atau waktu habis berarti kalah." },
  puzzle: { goal: "Selesaikan teka-teki sesuai aturan level.", win: "Tata letak atau target tercapai; kebuntuan atau waktu habis berarti kalah." },
  sports: { goal: "Kumpulkan poin lebih banyak dari lawan.", win: "Skor akhir lebih tinggi atau target poin tercapai saat pertandingan berakhir." },
  kids: { goal: "Pilih jawaban atau objek yang diminta.", win: "Semua pilihan benar terkumpul; waktu habis atau salah pilih mengurangi kesempatan." },
  board: { goal: "Gunakan giliranmu untuk mencapai kondisi kemenangan.", win: "Aturan kemenangan game terpenuhi lebih dulu dari lawan." },
  music: { goal: "Bangun atau ulangi pola nada yang diminta.", win: "Pola target berhasil dibuat atau diulang tanpa kesalahan." },
  casino: { goal: "Kumpulkan koin atau skor melalui taruhan dan kombinasi.", win: "Skor/koin target tercapai; kehabisan koin berarti kalah." },
  racing: { goal: "Selesaikan lintasan secepat atau sebersih mungkin.", win: "Waktu dan penalti terbaik; lawan tiba duluan atau kerusakan maksimal berarti kalah." },
  casual: { goal: "Capai target skor atau selesaikan serangkaian aksi.", win: "Target tercapai sebelum lawan atau sebelum percobaan habis." },
  adventure: { goal: "Kumpulkan objek/petunjuk lalu keluar dari area.", win: "Objek terkumpul dan pintu keluar tercapai; tertangkap musuh berarti kalah." },
  words: { goal: "Susun kata atau jawab teka-teki kata.", win: "Jumlah kata atau target tercapai lebih dulu dari lawan." },
  trivia: { goal: "Jawab pertanyaan dengan benar.", win: "Skor minimum tercapai; nyawa atau waktu habis berarti kalah." },
  cards: { goal: "Mainkan kartu sesuai aturan untuk mengalahkan lawan.", win: "Lawan kalah atau tumpukan/posisi target selesai lebih dulu." },
  action: { goal: "Serang musuh dan hindari bahaya yang datang.", win: "Musuh/bos dikalahkan atau skor target tercapai; nyawa habis berarti kalah." },
  rpg: { goal: "Bangun deck/kombinasi dan kalahkan monster di setiap act.", win: "Bos terakhir dikalahkan; nyawa atau deck habis berarti kalah." },
});

const DEFAULT_GOAL = Object.freeze({
  goal: "Selesaikan tantangan level dan capai skor target.",
  win: "Target tercapai; kehabisan nyawa/waktu atau lawan menang duluan berarti kalah.",
});

const DEFAULT_INFO = Object.freeze({
  obstacles: ["Rintangan dan aturan yang berubah sesuai level", "Target skor atau batas waktu"],
  controls: "Gunakan klik/tap atau tombol yang tersedia di layar untuk berinteraksi.",
});

const asList = (value) => (Array.isArray(value) ? value.filter(Boolean) : []);

function inferGameModes(game) {
  const text = (game?.description || "").toLowerCase();
  const modes = [];
  const coop = /co-?op/.test(text);
  if (coop) modes.push("Co-op 2 pemain");
  if (!coop && /2 pemain|two.player|friend|versus|\bvs\b|duel/.test(text)) modes.push("2 pemain / lawan teman");
  if (/online|realtime|room/.test(text)) modes.push("Online");
  if (/\bbot\b|\bai\b/.test(text)) modes.push("Lawan bot / AI");
  if (!modes.length || /solo|single/.test(text)) modes.unshift("Solo");
  return modes;
}

/** Satu titik resolusi detail game, dipakai app.js. */
export function resolveGameInfo(game) {
  const info = GAME_INFO[game?.id] || {};
  const fallback = CATEGORY_INFO[game?.category] || DEFAULT_INFO;
  const goals = GAME_GOALS[game?.id] || CATEGORY_GOALS[game?.category] || DEFAULT_GOAL;
  const curated = [...asList(info.enemies), ...asList(info.challenges)];
  return {
    overview: info.overview || game?.description || "Belum ada deskripsi tambahan untuk game ini.",
    obstacles: curated.length ? curated : fallback.obstacles,
    modes: GAME_MODES[game?.id] || inferGameModes(game),
    controls: info.controls || fallback.controls,
    goal: goals.goal,
    win: goals.win,
  };
}
