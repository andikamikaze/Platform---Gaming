/* ==== GAME: sudoku.js ==== */
/* =============================================================
SUDOKU - minimalist 9x9 sudoku (template: export META + mount)
- Generator: randomized backtracking + symmetric removal with a
  solution-counting solver => every puzzle has EXACTLY one solution.
- Modes: Solo, VS Bot (local AI), Room (online 2-player race).
- Race rules: shared board, alternate turns, correct digit = +1 cell,
  wrong digit = mistake (not placed), 3 mistakes = lose.
  First turn AND player seats are re-randomized every round.
- Notes (pencil marks): only digits still possible for that cell's
  row / column / box are allowed & shown; auto-pruned on placement.
- Cheat overlay, mobile virtual pad + D-pad, full keyboard/mouse.
============================================================= */

import { iconSVG } from "../JS/icons.js";
import { createGameShell, ensureGameStyle, removeGameStyle } from "../JS/game-ui.js";

const GAME_CSS = `
/* ---- sudoku (.sdk-) ---- */
.sdk{--ink:#0f172a;--mut:#64748b;--line:#e2e8f0;--box:#94a3b8;--soft:#f8fafc;--blue:#2563eb;--blue-bg:#dbeafe;--amber:#d97706;--green:#059669;--red:#dc2626}
.sdk :where(svg,canvas,img){max-width:100%;height:auto}
.sdk-dot{width:8px;height:8px;border-radius:50%;display:inline-block;flex:none}
.sdk.game-fill>.sdk-board[data-board]{flex:1 1 auto;min-height:0;aspect-ratio:auto}
.sdk-board{position:relative;display:flex;align-items:center;justify-content:center;min-width:0;min-height:0;padding:calc(var(--sdk-top, 56px) + 16px) 8px 8px;border:1px solid var(--line);border-radius:12px;background:#fff;overflow:hidden;container-type:size}
.sdk-board:has(.gui-ov:not([hidden])){min-height:min(70dvh,620px)}
.sdk-gridboard{width:min(100cqw,100cqh,432px);height:auto;max-width:100%;aspect-ratio:1;display:grid;grid-template-columns:repeat(9,1fr);grid-template-rows:repeat(9,1fr);background:#fff;border:2px solid #334155;border-radius:10px;overflow:hidden;box-shadow:0 4px 12px rgba(15,23,42,.08);user-select:none;touch-action:manipulation}
.sdk-cell{position:relative;display:flex;align-items:center;justify-content:center;font-size:clamp(15px,4.6cqw,22px);font-weight:600;color:var(--blue);cursor:pointer;background:#fff;border-right:1px solid var(--line);border-bottom:1px solid var(--line);transition:background .12s;box-sizing:border-box}
.sdk-cell:hover{background:#f1f5f9}
.sdk-cell.sdk-given{color:var(--ink);font-weight:700}
.sdk-cell.sdk-sel{background:var(--blue-bg)!important;box-shadow:inset 0 0 0 2px var(--blue)}
.sdk-cell.sdk-peer{background:#f1f5f9}
.sdk-cell.sdk-same:not(.sdk-sel){background:#bfdbfe}
.sdk-cell.sdk-ghost{color:#94a3b8;font-style:italic}
.sdk-cell.sdk-p1{color:var(--amber)}
.sdk-cell.sdk-bl{border-left:2px solid #334155}
.sdk-cell.sdk-bt{border-top:2px solid #334155}
.sdk-cell.sdk-nr{border-right:0}
.sdk-cell.sdk-nb{border-bottom:0}
.sdk-notes{display:grid;grid-template-columns:repeat(3,1fr);grid-template-rows:repeat(3,1fr);width:100%;height:100%;font-size:clamp(7px,1.5cqw,10px);line-height:1;color:var(--mut);font-weight:600}
.sdk-notes i{display:flex;align-items:center;justify-content:center;font-style:normal}
.sdk-hintv{color:var(--green)}
.sdk-flash{animation:sdk-fl .5s}
.sdk-pop{animation:sdk-pop .25s}
@keyframes sdk-fl{0%,100%{background:#fee2e2}50%{background:#fecaca}}
@keyframes sdk-pop{0%{transform:scale(1.16)}100%{transform:scale(1)}}
/* pad */
.sdk-padmain{display:flex;gap:10px;align-items:flex-start;justify-content:center;flex-wrap:wrap;width:100%}
.sdk-padkeys{display:grid;grid-template-columns:repeat(3,1fr);gap:6px;flex:1 1 180px;max-width:300px}
.sdk-key{display:flex;flex-direction:column;align-items:center;justify-content:center;gap:1px;height:46px;border:1px solid var(--line);border-radius:10px;background:#fff;cursor:pointer;font-family:inherit;touch-action:manipulation}
.sdk-key b{font-size:19px;font-weight:700;color:var(--ink)}
.sdk-key small{font-size:9.5px;color:var(--mut);line-height:1}
.sdk-key:hover:not(:disabled){background:var(--soft);border-color:var(--box)}
.sdk-key:disabled{opacity:.3;cursor:default}
.sdk-sidrest{display:flex;flex-direction:column;gap:8px;align-items:center;flex:0 0 auto}
.sdk-tools{display:flex;gap:6px;flex-wrap:wrap;justify-content:center}
.sdk-tool{min-height:36px;padding:6px 12px;font-size:11px;font-weight:700;border:1px solid var(--line);border-radius:9px;background:#fff;color:var(--ink);cursor:pointer;font-family:inherit}
.sdk-tool:hover:not(:disabled){border-color:var(--box);background:var(--soft)}
.sdk-tool:disabled{opacity:.45;cursor:not-allowed}
.sdk-dpad{display:grid;grid-template-columns:repeat(3,40px);grid-template-rows:repeat(2,40px);gap:4px;justify-items:center;align-items:center}
.sdk-dpad>span{width:40px;height:40px}
.sdk-dbtn{width:40px;height:40px;min-height:40px;padding:0;border:1px solid var(--line);border-radius:10px;background:#fff;color:var(--ink);font-size:14px;cursor:pointer;display:grid;place-items:center;font-family:inherit}
.sdk-dbtn:hover:not(:disabled){background:var(--soft);border-color:var(--box)}
.sdk-dbtn:disabled{opacity:.35;cursor:not-allowed}
.sdk-legend{display:flex;flex-wrap:wrap;gap:8px 12px;justify-content:center;font-size:11px;color:var(--mut)}
.sdk-legend span{display:inline-flex;align-items:center;gap:4px}
/* overlay content */
.sdk-head{flex:none;display:flex;align-items:center;justify-content:space-between;gap:10px;margin-bottom:12px}
.sdk-head h3{margin:0;font-size:13px;font-weight:700;color:var(--ink)}
.sdk-body{flex:1 1 auto;min-height:0;overflow:auto;font-size:12px;line-height:1.6;color:var(--mut)}
.sdk-body p{margin:0 0 10px}
.sdk-sub{margin:0 0 10px;font-size:12px;line-height:1.6;color:var(--mut)}
.sdk-foot{flex:none;display:flex;align-items:center;justify-content:space-between;gap:10px;margin-top:14px;flex-wrap:wrap}
.sdk-note{font-size:10px;color:var(--mut);font-weight:600}
.sdk-tag{font:600 10px/1 ui-monospace,monospace;letter-spacing:.08em;color:var(--mut);border:1px solid var(--line);border-radius:999px;padding:5px 9px}
.sdk-seg{display:flex;gap:6px;flex-wrap:wrap;margin:10px 0}
.sdk-btn{display:inline-flex;align-items:center;justify-content:center;gap:6px;border:1px solid var(--line);background:#fff;color:var(--ink);border-radius:9px;padding:8px 12px;min-height:36px;font-size:11px;font-weight:700;letter-spacing:.04em;cursor:pointer;font-family:inherit}
.sdk-btn:hover:not(:disabled){border-color:var(--box);background:var(--soft)}
.sdk-btn:disabled{opacity:.45;cursor:not-allowed}
.sdk-btn.primary{background:var(--blue);border-color:var(--blue);color:#fff}
.sdk-btn.primary:hover:not(:disabled){opacity:.92;background:var(--blue)}
.sdk-btn.active,.sdk-btn.on{border-color:var(--blue);color:var(--blue);background:var(--blue-bg)}
.sdk-btn.sdk-big{min-height:42px;padding:10px 18px}
.sdk-stats{display:flex;flex-wrap:wrap;gap:8px;margin:8px 0}
.sdk-chips{display:flex;flex-wrap:wrap;gap:6px;align-items:center}
.sdk-chip{display:inline-flex;align-items:center;gap:6px;border:1px solid var(--line);border-radius:999px;padding:5px 10px;font-size:11px;font-weight:600;color:var(--mut);background:var(--soft);white-space:nowrap}
.sdk-chip b{color:var(--ink);font-weight:700}
.sdk-badge{display:inline-block;margin:6px 0;padding:4px 10px;border-radius:999px;background:#fef3c7;color:#92400e;font-size:11px;font-weight:700}
.sdk-cheats{display:grid;grid-template-columns:repeat(auto-fill,minmax(180px,1fr));gap:8px;margin-top:10px}
.sdk-cheat{display:flex;flex-direction:column;align-items:flex-start;gap:2px;text-align:left;min-height:56px;padding:10px 12px;border:1px solid var(--line);border-radius:10px;background:#fff;cursor:pointer;font-family:inherit}
.sdk-cheat span{font-size:12px;font-weight:700;color:var(--ink)}
.sdk-cheat small{font-size:10px;color:var(--mut);line-height:1.4;font-weight:500}
.sdk-cheat:hover:not(:disabled){border-color:var(--box);background:var(--soft)}
.sdk-cheat:disabled{opacity:.45;cursor:not-allowed}
@media (max-width:640px){
.sdk-board{padding:calc(var(--sdk-top, 56px) + 12px) 6px 8px}
.sdk.game-fill>.sdk-board[data-board]{flex:0 0 auto;min-height:min(70dvh,620px);aspect-ratio:auto}
.sdk .sdk-gridboard{width:min(100cqw,100cqh,432px)}
.sdk .sdk-padkeys{flex:1 1 100%;max-width:none}
.sdk-dpad{grid-template-columns:repeat(3,36px);grid-template-rows:repeat(2,36px)}
.sdk-dpad>span,.sdk-dbtn{width:36px;height:36px;min-height:36px}
.sdk-cheats{grid-template-columns:1fr}
}
`;


export const META = {
    id: "sudoku",
    name: "Sudoku",
    category: "puzzle",
    catLabel: "Puzzle",
    desc: "Fill the 9x9 grid so every row, column and box holds 1-9. 100 handcrafted campaign levels, then endless 101+.",
    art: '<svg viewBox="0 0 48 48" width="54" height="54" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" aria-hidden="true"><rect x="5" y="5" width="38" height="38" rx="3"/><path stroke-width="1" opacity=".3" d="M9.2 5v38M13.4 5v38M21.9 5v38M26.1 5v38M34.5 5v38M38.7 5v38M5 9.2h38M5 13.4h38M5 21.9h38M5 26.1h38M5 34.5h38M5 38.7h38"/><path stroke-width="2" opacity=".85" d="M17.7 5v38M30.3 5v38M5 17.7h38M5 30.3h38"/><g fill="currentColor" stroke="none" font-family="inherit" font-size="8" text-anchor="middle"><text x="11.3" y="14.1">5</text><text x="32.4" y="14.1">8</text><text x="24" y="26.8">7</text><text x="36.6" y="39.4">3</text></g></svg>',
    bg: ["#dcfce7", "#bbf7d0"],
    bestKey: "sudokuCampaign_v1",
};

/* ---------------- grid engine (pure, testable) ---------------- */
const ROW = (i) => (i / 9) | 0;
const COL = (i) => i % 9;
const BOX = (i) => ((i / 27) | 0) * 3 + (((i % 9) / 3) | 0);

function shuffle(a) {
    for (let i = a.length - 1; i > 0; i--) {
        const j = (Math.random() * (i + 1)) | 0;
        const t = a[i];
        a[i] = a[j];
        a[j] = t;
    }
    return a;
}

function initMasks(g) {
    const rows = [0, 0, 0, 0, 0, 0, 0, 0, 0];
    const cols = [0, 0, 0, 0, 0, 0, 0, 0, 0];
    const boxes = [0, 0, 0, 0, 0, 0, 0, 0, 0];
    for (let i = 0; i < 81; i++) {
        const v = g[i];
        if (!v) continue;
        const bit = 1 << v;
        const r = ROW(i), c = COL(i), b = BOX(i);
        if ((rows[r] | cols[c] | boxes[b]) & bit) return null;
        rows[r] |= bit;
        cols[c] |= bit;
        boxes[b] |= bit;
    }
    return { rows: rows, cols: cols, boxes: boxes };
}

/* MRV backtracking. Counts solutions up to `limit`; the first
solution found is copied into out.solved. Returns the count. */
function search(g, limit, rand, out) {
    const m = initMasks(g);
    if (!m) return 0;
    let count = 0;
    const bt = () => {
        let best = -1, bestMask = 0, bestN = 10;
        for (let i = 0; i < 81; i++) {
            if (g[i]) continue;
            const mask = ~(m.rows[ROW(i)] | m.cols[COL(i)] | m.boxes[BOX(i)]) & 0x3fe;
            let n = 0;
            let t = mask;
            while (t) {
                n++;
                t &= t - 1;
            }
            if (n === 0) return;
            if (n < bestN) {
                bestN = n;
                best = i;
                bestMask = mask;
                if (n === 1) break;
            }
        }
        if (best < 0) {
            if (out && count === 0) out.solved = g.slice();
            count += 1;
            return;
        }
        const digits = [];
        for (let d = 1; d <= 9; d++) if (bestMask & (1 << d)) digits.push(d);
        if (rand) shuffle(digits);
        const r = ROW(best), c = COL(best), b = BOX(best);
        for (let k = 0; k < digits.length; k++) {
            const d = digits[k];
            const bit = 1 << d;
            g[best] = d;
            m.rows[r] |= bit;
            m.cols[c] |= bit;
            m.boxes[b] |= bit;
            bt();
            g[best] = 0;
            m.rows[r] ^= bit;
            m.cols[c] ^= bit;
            m.boxes[b] ^= bit;
            if (count >= limit) return;
        }
    };
    bt();
    return count;
}

function countSolutions(grid, limit) {
    const lim = typeof limit === "number" && limit > 0 ? limit : 2;
    return search(grid.slice(), lim, false, {});
}

function generateFull() {
    const g = new Array(81).fill(0);
    const out = {};
    search(g, 1, true, out);
    return out.solved || null;
}

const TARGETS = { easy: 40, medium: 32, hard: 26 };

/* Remove symmetric pairs while the solution stays unique.
A 2.5s budget guarantees this never hangs; the result is always
a valid, uniquely solvable puzzle. */
function generate(difficulty) {
    const target = typeof difficulty === 'number' ? difficulty : (TARGETS[difficulty] || TARGETS.medium);
    const t0 = Date.now();
    const solution = generateFull();
    const puzzle = solution.slice();
    let givens = 81;
    const anchors = [];
    for (let p = 0; p <= 40; p++) anchors.push(p);
    shuffle(anchors);
    for (let k = 0; k < anchors.length && givens > target; k++) {
        if (Date.now() - t0 > 2500) break;
        const p = anchors[k];
        const q = 80 - p;
        const a = puzzle[p];
        const b = puzzle[q];
        if (!a && !b) continue;
        puzzle[p] = 0;
        puzzle[q] = 0;
        if (countSolutions(puzzle, 2) === 1) {
            givens -= p === q ? 1 : (a ? 1 : 0) + (b ? 1 : 0);
        } else {
            puzzle[p] = a;
            puzzle[q] = b;
        }
    }
    return { puzzle: puzzle, solution: solution, givens: givens };
}

/* Bitmask of digits still possible at cell i (row/col/box scan). */
function candMask(grid, i) {
    if (grid[i]) return 0;
    const r = ROW(i), c = COL(i);
    const br = ((r / 3) | 0) * 3, bc = ((c / 3) | 0) * 3;
    let used = 0;
    for (let k = 0; k < 9; k++) {
        const a = grid[r * 9 + k], b = grid[k * 9 + c];
        if (a) used |= 1 << a;
        if (b) used |= 1 << b;
    }
    for (let rr = 0; rr < 3; rr++)
        for (let cc = 0; cc < 3; cc++) {
            const v = grid[(br + rr) * 9 + bc + cc];
            if (v) used |= 1 << v;
        }
    return ~used & 0x3fe;
}

function eachPeer(i, fn) {
    const r = ROW(i), c = COL(i);
    const br = ((r / 3) | 0) * 3, bc = ((c / 3) | 0) * 3;
    for (let k = 0; k < 9; k++) {
        fn(r * 9 + k);
        fn(k * 9 + c);
        fn((br + ((k / 3) | 0)) * 9 + bc + (k % 3));
    }
}

function popcount(x) {
    let n = 0;
    while (x) {
        n++;
        x &= x - 1;
    }
    return n;
}

/* ---------------- campaign: 100 handcrafted predefined + endless 101+ ---------------- */
const CAMPAIGN_KEY = "sudokuCampaign_v1";
const CAMPAIGN_VER = 1;
const LEGACY_BEST_KEY = "sudokuBestTimes";

const LEVELS = [
  { id:1, diff:"easy", g:44, p:"009305000008040015502791830140860002023509460900014083054937108280050300000408600", s:"419385276738642915562791834145863792823579461976214583654937128287156349391428657" },
  { id:2, diff:"easy", g:44, p:"070030609830004501156089047020050103590000062603020050240860935905300078307090010", s:"472135689839674521156289347728456193594713862613928754241867935965341278387592416" },
  { id:3, diff:"easy", g:44, p:"034072000091386007800000310709510284005208100182049503013000008600931740000820630", s:"534172896291386457876495312769513284345268179182749563413657928628931745957824631" },
  { id:4, diff:"easy", g:44, p:"012507080507080621900601573006002140100000009094100700765908002389010407020703890", s:"612537984537489621948621573876392145153874269294165738765948312389216457421753896" },
  { id:5, diff:"easy", g:43, p:"009030056045090010678001000204073980901258604086910503000700148060040390410080200", s:"129437856345896712678521439254673981931258674786914523593762148862145397417389265" },
  { id:6, diff:"easy", g:43, p:"005600030071000805043008716500410380430285091028063004369800140804000250050004900", s:"285671439671349825943528716596417382437285691128963574369852147814796253752134968" },
  { id:7, diff:"easy", g:43, p:"005007020000603958409500763073200006906874302200006570324005607891702000060400200", s:"635987124712643958489521763173259846956874312248316579324195687891762435567438291" },
  { id:8, diff:"easy", g:42, p:"580460002700502001900010854105308200340000089008905703672030005800106007400057038", s:"581469372734582961926713854195378246347621589268945713672834195853196427419257638" },
  { id:9, diff:"easy", g:42, p:"820590670501340002970200400256009004400000001100400759005008047700014506049035028", s:"824591673561347892973286415256179384497853261138462759315628947782914536649735128" },
  { id:10, diff:"easy", g:42, p:"167020300054376200038050760805700420000000000072001903049010630001965840006030519", s:"167428395954376281238159764815793426693542178472681953549817632321965847786234519" },
  { id:11, diff:"easy", g:41, p:"000710290769032480002008700800403070057080360010206008004300800085140637071065000", s:"538714296769532481142698753826453179457981362913276548694327815285149637371865924" },
  { id:12, diff:"easy", g:41, p:"007059000030004200200863007054928370090541020012637590400376005008100060000480700", s:"187259643936714258245863917654928371793541826812637594429376185378195462561482739" },
  { id:13, diff:"easy", g:41, p:"062400785800600192107080000608300950500070006031009807000040209789005003426003510", s:"962431785843657192157982634678324951594178326231569847315846279789215463426793518" },
  { id:14, diff:"easy", g:40, p:"100820090089000320070039008802401070560302041010607802300960080048000150090048003", s:"153824697489716325276539418832491576567382941914657832321965784648273159795148263" },
  { id:15, diff:"easy", g:40, p:"270483560015020300800007400700800090192000856030002004001200007006070180027318045", s:"279483561415629378863157429754861293192734856638592714581246937346975182927318645" },
  { id:16, diff:"easy", g:40, p:"007800013091604020030021004000506309716000245309207000400970060060102430170005800", s:"247859613591634728638721954824516379716398245359247186482973561965182437173465892" },
  { id:17, diff:"easy", g:39, p:"900206004870030190052800736069000000005129600000000350541002870097010065600705001", s:"913276584876534192452891736769453218385129647124687359541962873297318465638745921" },
  { id:18, diff:"easy", g:39, p:"700600050326805104000010602000901547004060200152407000208040000607209418010008006", s:"741692853326875194589314672863921547974563281152487369298146735637259418415738926" },
  { id:19, diff:"easy", g:39, p:"070480093020079100504203800740090020005040900080020046007908602008160070610054080", s:"176485293823679154594213867741396528265847931389521746457938612938162475612754389" },
  { id:20, diff:"easy", g:38, p:"259103804070200000030000205043700920102000507085002340904000030000009010307401659", s:"259163874876245193431897265643758921192634587785912346914526738568379412327481659" },
  { id:21, diff:"easy", g:37, p:"089005003000049500570060001240038009708010406900450032300080024002790000800300170", s:"189275643623149587574863291245638719738912456961457832317586924452791368896324175" },
  { id:22, diff:"easy", g:37, p:"090080003203570009108060024009400000730628045000007800980040701400039206300010090", s:"594182673263574189178963524829451367731628945645397812986245731417839256352716498" },
  { id:23, diff:"easy", g:37, p:"006400002000093070007560009460701095720050064390602017800076900050380000100005600", s:"936417582584293176217568439468731295721859364395642817842176953659384721173925648" },
  { id:24, diff:"easy", g:37, p:"700000004904060005218050609007590000540628097000073200102040983800010502400000006", s:"756289134934167825218354679327591468541628397689473251162745983873916542495832716" },
  { id:25, diff:"easy", g:37, p:"061003802003690014004020003602000350005080700097000208300010400540036100708400630", s:"961543872273698514854127963682974351435281796197365248326719485549836127718452639" },
  { id:26, diff:"easy", g:37, p:"020350070038607000000001620092843500800090004003176890059700000000509380080062050", s:"621354978938627415475981623792843561816295734543176892159738246264519387387462159" },
  { id:27, diff:"easy", g:36, p:"047002600520000000008709520830265700010000060005418092082904100000000047006100250", s:"947532681523681479168749523839265714214397865675418392782954136351826947496173258" },
  { id:28, diff:"easy", g:36, p:"486300710300070004107000083000034001001507400900680000740000806500040002013002549", s:"486329715325178694197456283678234951231597468954681327742915836569843172813762549" },
  { id:29, diff:"easy", g:36, p:"000090021170605400040000008720560300408903207005042086600000040007406015850020000", s:"586394721172685439349271568721568394468913257935742186613857942297436815854129673" },
  { id:30, diff:"easy", g:36, p:"003168009104000060000403002300500906940306051805001004400602000030000608700819400", s:"523168749184297365679453182312584976947326851865971234498632517231745698756819423" },
  { id:31, diff:"easy", g:36, p:"068040017012800300040120000005600470600209003083005900000092030009001640820060750", s:"568943217912857364347126895295638471674219583183475926456792138739581642821364759" },
  { id:32, diff:"easy", g:36, p:"806009300702086401100004009071600004400000008600002910500200006307840205004900703", s:"846519372792386451153724869971638524425197638638452917589273146367841295214965783" },
  { id:33, diff:"easy", g:35, p:"034000215000201460801500030508400000300070001000005906080003107013702000275000690", s:"634897215759231468821546739568419372392678541147325986486953127913762854275184693" },
  { id:34, diff:"medium", g:35, p:"000300100009400270060800395020900003013642950700003010947008030032005400005004000", s:"278359164359416278461827395526971843813642957794583612947268531132795486685134729" },
  { id:35, diff:"medium", g:35, p:"007400000030107900924000007000948025609010408840356000700000589008503060000001200", s:"187429356536187942924635817371948625659712438842356791713264589298573164465891273" },
  { id:36, diff:"medium", g:35, p:"020035800304200500080060040096047000100386004000920670040010030003004206002850010", s:"921435867364278591785169342296547183157386924438921675549612738813794256672853419" },
  { id:37, diff:"medium", g:35, p:"010700603084300900700905040543200000008050400000007235060408009001009760409006080", s:"915784623684312957732965148543291876278653491196847235367428519821539764459176382" },
  { id:38, diff:"medium", g:35, p:"542010603006008521003200000050090000069070210000050040000001900981600400205080167", s:"542719683796348521813265794158492376469873215327156849674521938981637452235984167" },
  { id:39, diff:"medium", g:34, p:"107200050090080070280307610600010720000000000018020009061803047050070060070002503", s:"137246958496581372285397614643918725529734186718625439961853247352479861874162593" },
  { id:40, diff:"medium", g:34, p:"310000200082000000609042000060108900971203486008604010000420605000000120005000094", s:"317586249482319567659742831264178953971253486538694712893421675746935128125867394" },
  { id:41, diff:"medium", g:34, p:"520009800070831005830240070180000050000000000090000041050024037300578060007300089", s:"524769813976831425831245976183497652462153798795682341658924137319578264247316589" },
  { id:42, diff:"medium", g:34, p:"008700020400500160076029500507004090800000001020100406005870630089003005030005800", s:"358716924492538167176429583517364298864952371923187456245871639689243715731695842" },
  { id:43, diff:"medium", g:34, p:"080020704420009000536040002800200070790000053040005009200010398000800061108030040", s:"981526734427389615536741982815293476792468153643175829254617398379854261168932547" },
  { id:44, diff:"medium", g:34, p:"030050020280003100001048070000007051018302760720500000060870500009400012040020080", s:"637951428284763195951248376493687251518392764726514839162879543879435612345126987" },
  { id:45, diff:"medium", g:33, p:"409000000520139040600007050080790630000060000036012080040900008090876024000000107", s:"479625813528139746613487952182794635954368271736512489247951368391876524865243197" },
  { id:46, diff:"medium", g:33, p:"090600000045300069010905200008200090002796100050008700007803050520009370000002040", s:"893624517245317869716985234678251493432796185951438726167843952524169378389572641" },
  { id:47, diff:"medium", g:33, p:"380000001041709058000003070000201030510060097030504000070900000860407210200000089", s:"387645921641729358925813674496271835512368497738594162173982546869457213254136789" },
  { id:48, diff:"medium", g:33, p:"040000107007500003010024000006800302023615870401007500000480030500002600604000090", s:"249368157867591423315724986756849312923615874481237569192486735538972641674153298" },
  { id:49, diff:"medium", g:33, p:"000300100005008306800002450510407603000030000403809072054200008601900700009005000", s:"296354187145798326837162459518427693972536814463819572354271968621983745789645231" },
  { id:50, diff:"medium", g:32, p:"007900204649000805230000000700801000003609500000302007000000046105000728904006100", s:"517968234649237815238514679756841392423679581891352467372185946165493728984726153" },
  { id:51, diff:"medium", g:31, p:"010000000002604950900130007040050068090010070570080040300041005054907300000000010", s:"417295836832674951965138427243759168698412573571386249326841795154967382789523614" },
  { id:52, diff:"medium", g:31, p:"000001000301075002050290060500400030409050708030007005040086090900340601000700000", s:"624831579391675842758294163517428936469153728832967415143586297975342681286719354" },
  { id:53, diff:"medium", g:31, p:"102008009300002080059030102700000000008469200000000008607090520090200006200100307", s:"172658439364912785859734162726581943538469271941327658617893524493275816285146397" },
  { id:54, diff:"medium", g:31, p:"050009740006000850030800120008190007000040000500023400083001090014000600095200010", s:"852619743146372859937854126428196537371548962569723481783461295214935678695287314" },
  { id:55, diff:"medium", g:31, p:"201000047000840000704001600000034800603080901008670000007400509000065000510000403", s:"281956347365847192794321685972134856643582971158679234827413569439265718516798423" },
  { id:56, diff:"medium", g:31, p:"000900073090304500700000040030100480075040230048005010010000002007609050860002000", s:"452968173691374528783521946236197485175846239948235617519483762327619854864752391" },
  { id:57, diff:"medium", g:30, p:"603708000809000307007090000400081000160000089000960004000070600706000901000306205", s:"653718492819624357247593816495281763162437589378965124524179638736852941981346275" },
  { id:58, diff:"medium", g:30, p:"002095071900000000000000985008406302500000008209107500395000000000000004720610800", s:"482395671957861423613724985178456392546932718239187546395248167861579234724613859" },
  { id:59, diff:"medium", g:30, p:"009005820506010003130020000090602300000000000004108070000050048400080602083200500", s:"749365821526817493138429765891672354267534189354198276612753948475981632983246517" },
  { id:60, diff:"medium", g:30, p:"069000308400080600300100000075802000080304070000601820000008004001020006804000530", s:"769245318412983657358167249175892463286354971943671825627538194531429786894716532" },
  { id:61, diff:"medium", g:30, p:"720090045003060000900400320090000200008501700002000030049002003000010600610050082", s:"726193845483265917951487326594738261368521794172946538849672153235814679617359482" },
  { id:62, diff:"medium", g:30, p:"806000040000000082000204601790040206000608000605030078203705000980000000050000903", s:"826157349514369782379284651798541236132678495645932178263795814981423567457816923" },
  { id:63, diff:"medium", g:29, p:"004002003000030524030500000008370200100090008009058400000005060285010000600900100", s:"574162983916837524832549716468371295153294678729658431391425867285716349647983152" },
  { id:64, diff:"medium", g:29, p:"070000600080140000000300052010208065600090007350407090430005000000083070005000010", s:"273859641586142739194376852719238465648591327352467198437915286921683574865724913" },
  { id:65, diff:"medium", g:29, p:"900038050010000403405000000001302008300090002200604300000000805608000010070810009", s:"962438157817965423435271986741352698386197542259684371123749865698523714574816239" },
  { id:66, diff:"medium", g:29, p:"500090038020000100090043000200005700080472090004300002000510080007000020840020003", s:"516297438423658179798143265231985746685472391974361852362514987157839624849726513" },
  { id:67, diff:"hard", g:29, p:"000200100182000046009004078000007069000050000910400000790800400450000683003001000", s:"674298135182573946539164278245317869368952714917486352796835421451729683823641597" },
  { id:68, diff:"hard", g:29, p:"000480701010029500082000000030004000056030480000800060000000610003940050801052000", s:"395486721614729538782513946938164275156237489427895163549378612263941857871652394" },
  { id:69, diff:"hard", g:28, p:"700030950003000000089001030910040620000000000037020045090600780000000200024010003", s:"746238951153479862289561437915743628462185379837926145391652784578394216624817593" },
  { id:70, diff:"hard", g:28, p:"500094000070500000000700950008051032400000006120480700084006000000005070000140008", s:"561394827972518643843762951798651432435927186126483795384276519619835274257149368" },
  { id:71, diff:"hard", g:28, p:"000020030008500000510007402800900010069000750050003006402700061000005900080010000", s:"947821635328564179516397482873956214169482753254173896492738561731645928685219347" },
  { id:72, diff:"hard", g:28, p:"300050900009037006026040000060704500000000000007509060000090840900620700005070003", s:"341856927859237416726941385162784539598362174437519268673195842984623751215478693" },
  { id:73, diff:"hard", g:28, p:"400500720002900000300870400908000000006107900000000605001026004000009100094008003", s:"469531728872964531315872469928645317536187942147293685751326894283459176694718253" },
  { id:74, diff:"hard", g:28, p:"030480005000063700000100090080000967060000050357000080090002000002570000800019020", s:"936487215521963748748125693284351967169748352357296481495832176612574839873619524" },
  { id:75, diff:"hard", g:27, p:"000000102034200005690017000068000000000849000000000710000760021200001350807000000", s:"785436192134298675692517483368172549571849236429653718953764821246981357817325964" },
  { id:76, diff:"hard", g:27, p:"000007120000200300200940000060300050102070806070009040000091002005002000029800000", s:"453687129697215384281943675964328751132574896578169243846791532715432968329856417" },
  { id:77, diff:"hard", g:27, p:"308500004009013007070000050420700000000020000000006015040000060600150900900004503", s:"368572194259413687174968352421795836586321479793846215845239761632157948917684523" },
  { id:78, diff:"hard", g:27, p:"000006901050000003007020004080001047100080002760200080300050200200000070801900000", s:"423876951658419723917325864582691347134587692769234185346758219295163478871942536" },
  { id:79, diff:"hard", g:27, p:"500003020002004000010090043006040100100020008009050400690010070000900300080500009", s:"564183927932674581718295643376849152145326798829751436693412875257968314481537269" },
  { id:80, diff:"hard", g:26, p:"000031086600000007090780000045000008009000500100000230000025010800000009920170000", s:"572431986618259347394786152745312698239864571186597234467925813851643729923178465" },
  { id:81, diff:"hard", g:25, p:"005609000300040090100000000041080900006010800009050740000000006050060003000807200", s:"475629318362148597198375624541783962726914835839256741283591476957462183614837259" },
  { id:82, diff:"hard", g:25, p:"205403000009010000800000003090600008010070090300009010600000001000060400000504607", s:"265483179439715862871926543792641358516378294348259716654837921987162435123594687" },
  { id:83, diff:"hard", g:25, p:"030060001000009080870200000040500003000372000100006050000005092060100000700090040", s:"439867521521439786876251439247518963695372814183946257314785692968124375752693148" },
  { id:84, diff:"hard", g:24, p:"090300010000065003507000900000000008006801200100000000009000705800540000040009060", s:"694378512218965473537412986973624158456891237182753694329186745861547329745239861" },
  { id:85, diff:"hard", g:26, p:"061000000750004800004097000027040030000000000040030250000950600009600087000000120", s:"961382475753164892284597316527846931398215764146739258872951643419623587635478129" },
  { id:86, diff:"hard", g:26, p:"000840000000901000269300000700000903601000208902000005000003197000405000000069000", s:"513846729874921536269357481785612943631594278942738615456283197198475362327169854" },
  { id:87, diff:"hard", g:26, p:"500082090008000000002340006005200008010000060200007400900076300000000700080430005", s:"537682194648791532192345876475263918813954267269817453924576381356128749781439625" },
  { id:88, diff:"hard", g:26, p:"000005001000920000600040500307019020200000004090230706004070003000092000800600000", s:"943785261158926347672143589367419825281567934495238716524871693716392458839654172" },
  { id:89, diff:"hard", g:24, p:"700000500000000100030086040045703000001000200000401870020530080008000000003000002", s:"716942538984375126532186947845723619371698254269451873627539481498217365153864792" },
  { id:90, diff:"hard", g:26, p:"907061405050003000000000200000000780890000061074000000002000000000400070109850603", s:"987261435256943817413578296621395784895724361374186952732619548568432179149857623" },
  { id:91, diff:"hard", g:26, p:"063000200050003400700406003000000025008000700620000000900508006006700030007000580", s:"463985217851273469792416853179834625348652791625197348934528176586741932217369584" },
  { id:92, diff:"hard", g:24, p:"950004060000800000400000510008210000040000020000097600035000002000002000060100098", s:"951724863376851249482963517598216734647538921123497685835649172719382456264175398" },
  { id:93, diff:"hard", g:25, p:"000904000000000700904000631000100002106020304300008000451000903008000000000709000", s:"637914285815362749924875631579143862186527394342698157451286973798431526263759418" },
  { id:94, diff:"hard", g:25, p:"010500043003071800000000000000900052600080007290005000000000000007290400840007060", s:"916528743423671895578349126784913652635482917291765384369854271157296438842137569" },
  { id:95, diff:"hard", g:26, p:"500090007004600002090005100000300074010000060480006000008900020900007800100040006", s:"531294687874631952296785143629318574315479268487526319768953421942167835153842796" },
  { id:96, diff:"hard", g:24, p:"000008600000901500010060097070000000201000805000000040940070060005402000008600000", s:"459738612637921584812564397374859126291346875586217943943175268165482739728693451" },
  { id:97, diff:"hard", g:24, p:"900500000005010820000000760060200100700000002009004050034000000078040500000002008", s:"987526314645713829312489765463295187751638942829174653534867291278941536196352478" },
  { id:98, diff:"hard", g:26, p:"067500108000000072000400050010080500004000800008030040020009000140000000709008630", s:"467523198935861472281497356312984567694175823578632941826349715143756289759218634" },
  { id:99, diff:"hard", g:25, p:"000605040930000600000089200701000000006010400000000708004390000007000024060701000", s:"172635849938274651645189273781423596596817432423956718854392167317568924269741385" },
  { id:100, diff:"hard", g:25, p:"004600000000700090903000002020000506007194800408000010800000301050006000000005600", s:"274689135615723498983451762129378546567194823438562917896247351751936284342815679" }
];

function levelDifficulty(n) {
  if (n <= 33) return "easy";
  if (n <= 66) return "medium";
  return "hard";
}

function loadCampaign() {
  try {
    const raw = localStorage.getItem(CAMPAIGN_KEY);
    if (!raw) return { version: CAMPAIGN_VER, unlocked: 1, best: {} };
    const data = JSON.parse(raw);
    if (!data || data.version !== CAMPAIGN_VER) return { version: CAMPAIGN_VER, unlocked: 1, best: {} };
    const unlocked = Math.max(1, Math.min(9999, Number(data.unlocked) || 1));
    const best = (data.best && typeof data.best === "object") ? data.best : {};
    return { version: CAMPAIGN_VER, unlocked, best };
  } catch {
    return { version: CAMPAIGN_VER, unlocked: 1, best: {} };
  }
}

function saveCampaign(c) {
  try { localStorage.setItem(CAMPAIGN_KEY, JSON.stringify(c)); } catch { }
}

function bestForLevel(c, n) {
  const v = c && c.best ? c.best[String(n)] : null;
  return typeof v === "number" && v > 0 ? v : null;
}

function markLevelCleared(n, secs) {
  const c = loadCampaign();
  if (n >= c.unlocked) c.unlocked = Math.min(9999, n + 1);
  const k = String(n);
  if (!c.best[k] || secs < c.best[k]) c.best[k] = secs;
  saveCampaign(c);
  return c;
}

function parseGrid81(str) {
  const a = new Array(81);
  for (let i = 0; i < 81; i++) {
    const ch = str.charCodeAt(i) - 48;
    a[i] = ch >= 1 && ch <= 9 ? ch : 0;
  }
  return a;
}

function getLevelData(n) {
  if (n <= 100) {
    const L = LEVELS[n - 1];
    return { puzzle: parseGrid81(L.p), solution: parseGrid81(L.s), givens: L.g, difficulty: L.diff };
  }
  // 101+ endless: graded, unique-solution generator
  const tier = n <= 130 ? "hard" : (n <= 160 ? "hard" : "hard");
  const target = n <= 120 ? 26 : n <= 150 ? 24 : 22;
  const gen = generateEndless(target, n);
  return { puzzle: gen.puzzle, solution: gen.solution, givens: gen.givens, difficulty: "hard" };
}

function generateEndless(target, _seed) {
  // Endless 101+: unique-solution, graded by target givens. Uses existing solver-backed generator.
  let best = null;
  const attempts = target <= 24 ? 8 : 5;
  for (let attempt = 0; attempt < attempts; attempt++) {
    const g = generate(target);
    if (!best || Math.abs(g.givens - target) < Math.abs(best.givens - target)) best = g;
    if (g.givens <= target) { best = g; break; }
  }
  if (!best || countSolutions(best.puzzle, 2) !== 1) {
    let fallback = generate("hard");
    let tries = 0;
    while (countSolutions(fallback.puzzle, 2) !== 1 && tries < 10) { fallback = generate("hard"); tries++; }
    return fallback;
  }
  return best;
}

/* ---------------- game mount ---------------- */
export function mount(root, context = {}) {
  ensureGameStyle(((typeof META!=="undefined"&&META.id)||"sudoku"), GAME_CSS);
    const { mode = "ai", room = null, playerName = "Player", onExit = () => { } , category = META.category} = context;
    const online = mode === "room" && Boolean(room);
    const playerIndex = online && !room.isHost ? 1 : 0;
    let roomData = room?.room || null;
    let state = null;

    /* ----- local (per-client) UI state: never published ----- */
    const HELP_KEY = "sudokuHelpSeen";
    const icon = (name) => iconSVG(name, { size: 14 });
    const ZERO = new Array(81).fill(0);
    let notes = new Array(81).fill(0);   // pencil bitmask per cell (private)
    let notesMode = false;
    let reveal = false;                  // cheat: ghost solution (private)
    let selected = -1;
    let showHelp = false;
    let showCheats = false;
    let paused = false;
    let pauseStart = 0;
    let toast = "";
    let toastTimer = null;
    let botTimer = null;
    let tickTimer = null;
    let lastRound;
    let lastEvt = 0;
    let gridCache = new Array(81).fill(0);
    const flashSet = new Set();
    const popSet = new Set();
    const fxTimers = [];
    const unsubs = [];
    let destroyed = false;
    // Campaign: 100 handcrafted predefined levels, 101+ endless generator.
    // Old progress (sudokuBestTimes) is intentionally ignored; campaign uses sudokuCampaign_v1.

    const esc = (s) =>
        String(s)
            .replaceAll("&", "&amp;")
            .replaceAll("<", "&lt;")
            .replaceAll(">", "&gt;")
            .replaceAll('"', "&quot;")
            .replaceAll("'", "&#39;");
    const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);
    const fmt = (s) => ((s / 60) | 0) + ":" + String(s % 60).padStart(2, "0");
    const SEAT_COLORS = ["#2563eb", "#d97706"];
    const blocked = () => paused || showHelp || showCheats;

    function loadBest() {
        // Legacy API kept for compatibility; campaign best is per-level in sudokuCampaign_v1.
        return loadCampaign().best || {};
    }
    function saveBest(_diff, secs) {
        if (state && state.opp === "none") markLevelCleared(state.level || 1, secs);
    }
    function currentLevelBest(n) {
        const c = loadCampaign();
        return bestForLevel(c, n);
    }

    /* ----- skeleton: single HUD + fill-height board + sibling pad ----- */  const kitUI = createGameShell(root, {
    prefix: "sdk",
    boardClass: "sdk-board",
    category: context.category || META.category,
    hud: { keys: { time: "time" }, },
    info: [
    { raw: "<span class=\"sdk-chip gui-chip\"><i class=\"sdk-dot\" data-el=\"dot\"></i><b data-el=\"statustxt\">Ready</b></span>" },
    { raw: "<span class=\"sdk-chips\" data-el=\"chips\"></span>" }
    ],
    controls: [
    { label: "Easy", attrs: "type=\"button\" data-act=\"diff\" data-el=\"diff\"" },
    { label: "Notes", attrs: "type=\"button\" data-act=\"notestoggle\" data-el=\"notesbtn\"" },
    { label: "Hint 3", attrs: "type=\"button\" data-act=\"hint\" data-el=\"hintbtn\"" }
    ],
    board: {
      type: "builder",
      build(board, { mk }) {
        board.insertAdjacentHTML("beforeend", "<div class=\"sdk-gridboard\" data-el=\"board\" role=\"grid\" aria-label=\"Sudoku board\"></div>");
      },
    },
    overlays: {
      help: {
        title: "How to play",
        closeLabel: "Close", closeAction: "help-close",
        sections: [
      { title: "Goal", items: ["Fill the 9×9 grid so every row, column and 3×3 box contains the digits 1–9 exactly once.","Given digits are locked. Solo campaign has <b>100 handcrafted predefined levels</b> with exactly one solution, then level 101+ is endless generated (also unique-solution)."], paragraphs: [] },
      { title: "Modes", items: ["<b>Solo</b> — campaign levels. A wrong digit is not placed and costs a mistake; 3 mistakes ends the run. You get 3 hints. Best clean times are saved per level.","<b>VS Bot / Room race</b> — one shared board, alternating turns. A correct digit scores that cell for you and locks it; a wrong digit costs a mistake. <b>Who starts and which player seat you get are randomized every round.</b>"], paragraphs: [] },
      { title: "Desktop controls", items: ["Click a cell, then type <span class=\"gui-kbd\">1</span>–<span class=\"gui-kbd\">9</span> to place. <span class=\"gui-kbd\">Shift</span>+digit adds a note in any mode.","<span class=\"gui-kbd\">N</span> notes mode · <span class=\"gui-kbd\">←↑↓→</span> / <span class=\"gui-kbd\">WASD</span> move · <span class=\"gui-kbd\">Backspace</span>/<span class=\"gui-kbd\">0</span> erase notes.","<span class=\"gui-kbd\">T</span> hint · <span class=\"gui-kbd\">H</span> help · <span class=\"gui-kbd\">C</span> cheats · <span class=\"gui-kbd\">P</span> pause · <span class=\"gui-kbd\">R</span> restart · right-click toggles notes."], paragraphs: [] },
      { title: "Mobile controls", items: ["Tap a cell, then tap the virtual number pad. Use <b>Notes</b>, <b>Erase</b>, <b>Hint</b> and the on-screen D-pad."], paragraphs: [] }
        ],
        note: "Press H to reopen this guide",
        primary: "Got it", primaryAction: "help-close",
      },
      cheats: {
        title: "Cheats",
        closeLabel: "Close", closeAction: "cheat-close",
        body: "",
      },
      pause: {
        title: "Paused",
        primary: "Resume", primaryAction: "resume",
      },
    wait: {
      title: "Connecting…",
      body: "<p class=\"sdk-sub\">Waiting for the host to set up the game.</p>",
    },
    lobby: {
      title: "Sudoku",
      body: "<p class=\"sdk-sub\">Preparing game…</p>",
    },
    over: {
      title: "Game over",
      body: "<p class=\"sdk-sub\">Preparing results…</p>",
    }
    },
  pad: {
    build(padEl, { mk }) {
      
      padEl.insertAdjacentHTML("beforeend", "<div class=\"sdk-padmain\">\r\n      <div class=\"sdk-padkeys\" data-el=\"pad\"></div>\r\n      <div class=\"sdk-sidrest\">\r\n        <div class=\"sdk-tools\">\r\n          <button class=\"sdk-btn sdk-tool\" type=\"button\" data-act=\"erase\" data-el=\"erasebtn\" title=\"Clear notes (Backspace)\">Erase</button>\r\n        </div>\r\n        <div class=\"sdk-dpad\">\r\n          <span></span><button class=\"sdk-btn sdk-dbtn\" type=\"button\" data-act=\"move\" data-dir=\"up\" aria-label=\"Move up\">▲</button><span></span>\r\n          <button class=\"sdk-btn sdk-dbtn\" type=\"button\" data-act=\"move\" data-dir=\"left\" aria-label=\"Move left\">◀</button><button class=\"sdk-btn sdk-dbtn\" type=\"button\" data-act=\"move\" data-dir=\"down\" aria-label=\"Move down\">▼</button><button class=\"sdk-btn sdk-dbtn\" type=\"button\" data-act=\"move\" data-dir=\"right\" aria-label=\"Move right\">▶</button>\r\n        </div>\r\n        <div class=\"sdk-legend\" data-el=\"legend\"></div>\r\n      </div>\r\n    </div>");
    },
  },
  });

  if (window.matchMedia && window.matchMedia("(pointer: coarse)").matches) kitUI.app.classList.add("touch");
  (() => { let w = root.querySelector('[data-pause-icon]'); if (!w) { const pb = root.querySelector('[data-ui-action="pause"]'); if (pb) { w = document.createElement("span"); w.setAttribute("data-pause-icon", ""); const svgEl = pb.querySelector("svg"); if (svgEl) w.appendChild(svgEl); pb.prepend(w); } } if (w) w.setAttribute("data-el", "pauseicon"); })();
  root.querySelectorAll("[data-ui-action]").forEach((b) => {
    const a = b.dataset.uiAction;
    b.dataset.act = a;
    if (a === "pause") { b.dataset.pauseBtn = ""; b.dataset.pauseBtn2 = ""; }
    if (a === "restart") { b.dataset.restartBtn = ""; b.dataset.restartHud = ""; }
    if (a === "cheats") b.dataset.cheatOpen = "";
  });
  (() => {
    const pb = root.querySelector('[data-ui-action="pause"]');
    if (pb && !root.querySelector('[data-pause-icon]')) {
      const w = document.createElement("span"); w.setAttribute("data-pause-icon", "");
      const svgEl = pb.querySelector("svg"); if (svgEl) w.appendChild(svgEl);
      pb.prepend(w);
    }
  })();
  root.querySelectorAll(".gui-hud .gui-btn-label").forEach((s) => s.classList.add("sdk-btn-label"));


    const $ = (s, r) => (r || root).querySelector(s);
    const els = {
        board: $('[data-el="board"]'),
        pad: $('[data-el="pad"]'),
        chips: $('[data-el="chips"]'),
        legend: $('[data-el="legend"]'),
        lobbycard: $('[data-ov="lobby"] .gui-card'),
        overcard: $('[data-ov="over"] .gui-card'),
        cheatcard: $('[data-ov="cheats"] .gui-card'),
        dot: $('[data-el="dot"]'),
        statustxt: $('[data-el="statustxt"]'),
        time: $('[data-hud="time"]'),
        diff: $('[data-el="diff"]'),
        restart: $('[data-restart]'),
        pausebtn: $('[data-pause]'),
        pauseicon: $('[data-el="pauseicon"]'),
        cheatbtn: $('[data-cheats]'),
        notesbtn: $('[data-el="notesbtn"]'),
        hintbtn: $('[data-el="hintbtn"]'),
        erasebtn: $('[data-el="erasebtn"]'),
        ovWait: $('[data-ov="wait"]'),
        ovLobby: $('[data-ov="lobby"]'),
        ovOver: $('[data-ov="over"]'),
        ovPause: $('[data-ov="pause"]'),
        ovCheats: $('[data-ov="cheats"]'),
        ovHelp: $('[data-ov="help"]'),
    };
    const dpadBtns = root.querySelectorAll('[data-act="move"]');
    const boardTop = root.querySelector(".gui-board-top");
    function syncBoardTop() {
        if (!boardTop) return;
        const h = Math.ceil(boardTop.getBoundingClientRect().height);
        els.board.style.setProperty("--sdk-top", h + "px");
    }

    /* ----- board + pad DOM (built once) ----- */
    const cells = [];
    const baseCls = [];
    for (let i = 0; i < 81; i++) {
        const r = ROW(i), c = COL(i);
        let cls = "sdk-cell";
        if (c === 3 || c === 6) cls += " sdk-bl";
        if (r === 3 || r === 6) cls += " sdk-bt";
        if (c === 8) cls += " sdk-nr";
        if (r === 8) cls += " sdk-nb";
        const el = document.createElement("div");
        el.className = cls;
        el.dataset.i = String(i);
        el.setAttribute("role", "gridcell");
        els.board.appendChild(el);
        cells.push(el);
        baseCls.push(cls);
    }
    const padKeys = [];
    for (let d = 1; d <= 9; d++) {
        const b = document.createElement("button");
        b.type = "button";
        b.className = "sdk-key";
        b.dataset.d = String(d);
        b.innerHTML = `<b>${d}</b><small>9</small>`;
        els.pad.appendChild(b);
        padKeys.push({ btn: b, small: b.querySelector("small") });
    }

    /* ----- small helpers ----- */
    function mySeat() {
        if (!online) return 0;
        if (!state) return playerIndex;
        return room.isHost ? state.hostSeat : 1 - state.hostSeat;
    }
    function seatName(s) {
        if (!state || state.opp === "none") return "You";
        if (s === mySeat()) return "You";
        return online ? "Opponent" : "Bot";
    }
    function elapsed() {
        if (!state || !state.startedAt) return 0;
        const end = state.endedAt || (paused && pauseStart ? pauseStart : Date.now());
        return Math.max(0, Math.floor((end - state.startedAt) / 1000));
    }
    function emptyCells() {
        const a = [];
        for (let i = 0; i < 81; i++) if (!state.grid[i]) a.push(i);
        return a;
    }
    function complete() {
        for (let i = 0; i < 81; i++) if (!state.grid[i]) return false;
        return true;
    }
    function nudge(msg) {
        toast = msg;
        clearTimeout(toastTimer);
        toastTimer = setTimeout(() => {
            toast = "";
            if (!destroyed) render();
        }, 1500);
        render();
    }
    function addFx(set, i, ms) {
        set.add(i);
        const t = setTimeout(() => {
            set.delete(i);
            const idx = fxTimers.indexOf(t);
            if (idx >= 0) fxTimers.splice(idx, 1);
            if (!destroyed && cells[i])
                cells[i].classList.remove(set === flashSet ? "sdk-flash" : "sdk-pop");
        }, ms);
        fxTimers.push(t);
    }

    /* ----- state factory ----- */
    function makeLobby(diff, opp, level) {
        const camp = loadCampaign();
        const lvl = Math.max(1, (Number(level) || camp.unlocked || 1) | 0);
        const ld = getLevelData(lvl);
        const isSolo = opp === "none";
        return {
            v: 2, phase: "lobby", difficulty: isSolo ? ld.difficulty : (diff || ld.difficulty), opp: opp,
            level: lvl,
            puzzle: new Array(81).fill(0), solution: new Array(81).fill(0),
            grid: new Array(81).fill(0), owner: new Array(81).fill(-1),
            hinted: new Array(81).fill(0),
            scores: [0, 0], mistakes: [0, 0], hints: [3, 3],
            turn: 0, first: 0,
            hostSeat: online ? ((Math.random() < 0.5) ? 0 : 1) : 0,
            winner: null, endKind: "", cheated: false,
            startedAt: null, endedAt: null, lastEvent: null,
        };
    }
    function newRound() {
        const solo = state.opp === "none";
        const level = solo ? Math.max(1, (state.level || 1) | 0) : (state.level || 1);
        const gen = solo ? getLevelData(level) : generate(state.difficulty);
        const first = (Math.random() < 0.5) ? 0 : 1;   // random first move
        state = {
            v: 2, phase: "playing", difficulty: solo ? gen.difficulty : state.difficulty, opp: state.opp,
            level: level,
            puzzle: gen.puzzle, solution: gen.solution, grid: gen.puzzle.slice(),
            owner: new Array(81).fill(-1), hinted: new Array(81).fill(0),
            scores: [0, 0], mistakes: [0, 0], hints: [3, 3],
            turn: first, first: first,
            hostSeat: online ? ((Math.random() < 0.5) ? 0 : 1) : 0, // random seats
            winner: null, endKind: "", cheated: false,
            startedAt: Date.now(), endedAt: null, lastEvent: null,
        };
    }
    function fill(i, actor, isHint) {
        state.grid[i] = state.solution[i];
        state.owner[i] = actor;
        state.hinted[i] = isHint ? 1 : 0;
        state.scores[actor] += 1;
    }
    function evt(type, i, actor) {
        state.lastEvent = { type: type, i: i, actor: actor, n: (state.lastEvent ? state.lastEvent.n : 0) + 1 };
    }
    function finish(kind, elimLoser) {
        state.phase = "over";
        state.endedAt = Date.now();
        state.endKind = kind;
        if (kind === "elim") {
            state.winner = state.opp === "none" ? -1 : 1 - elimLoser;
        } else if (state.opp === "none") {
            state.winner = 0;
        } else {
            const a = state.scores[0], b = state.scores[1];
            state.winner = a === b ? -1 : (a > b ? 0 : 1);
        }
        if (!online && state.opp === "none" && state.winner === 0 && !state.cheated) {
            saveBest(state.difficulty, elapsed());
        }
    }

    /* ----- canonical state transitions (host / local only) ----- */
    function applyAction(action, actor) {
        if (destroyed || !state || !action || typeof action.type !== "string") return;
        if (actor !== 0 && actor !== 1) return;
        const versus = state.opp !== "none";
        switch (action.type) {
            case "start":
                if (state.phase !== "lobby") return;
                newRound();
                break;
            case "rematch":
                if (state.phase === "lobby") return;
                newRound();
                break;
            case "difficulty":
                if (!TARGETS[action.value]) return;
                if (state.opp === "none") return; // solo uses campaign levels
                state.difficulty = action.value;
                if (state.phase !== "lobby") newRound();
                break;
            case "level": {
                const n = Math.max(1, (Number(action.value) || 1) | 0);
                const camp = loadCampaign();
                const max = state.opp === "none" ? Math.max(1, camp.unlocked || 1) : 9999;
                state.level = Math.min(n, max);
                const ld = getLevelData(state.level);
                state.difficulty = ld.difficulty;
                if (state.phase !== "lobby") newRound();
                break;
            }
            case "nextlevel": {
                if (state.opp !== "none") return;
                const camp = loadCampaign();
                const next = Math.max(1, (state.level || 1) + 1);
                state.level = Math.min(next, Math.max(1, camp.unlocked || 1));
                const ld = getLevelData(state.level);
                state.difficulty = ld.difficulty;
                newRound();
                break;
            }
            case "mode":
                if (online || state.phase !== "lobby") return;
                if (action.value !== "bot" && action.value !== "none") return;
                state.opp = action.value;
                if (state.opp === "none") {
                    const camp = loadCampaign();
                    state.level = Math.max(1, state.level || camp.unlocked || 1);
                    state.difficulty = getLevelData(state.level).difficulty;
                }
                break;
            case "lobby":
                state = makeLobby(state.difficulty, state.opp, state.level || 1);
                break;
            case "place": {
                if (state.phase !== "playing") return;
                const i = action.i | 0, d = action.d | 0;
                if (i < 0 || i > 80 || d < 1 || d > 9) return;
                if (state.puzzle[i] || state.grid[i]) return;
                if (versus && state.turn !== actor) return;
                if (d === state.solution[i]) {
                    fill(i, actor, false);
                    evt("place", i, actor);
                    if (complete()) finish("complete");
                    else if (versus) state.turn = 1 - state.turn;
                } else {
                    state.mistakes[actor] += 1;
                    evt("miss", i, actor);
                    if (state.mistakes[actor] >= 3) finish("elim", actor);
                    else if (versus) state.turn = 1 - state.turn;
                }
                break;
            }
            case "hint": {
                if (state.phase !== "playing" || state.hints[actor] <= 0) return;
                if (versus && state.turn !== actor) return;
                const empt = emptyCells();
                if (!empt.length) return;
                const i = empt[(Math.random() * empt.length) | 0];
                fill(i, actor, true);
                state.hints[actor] -= 1;
                evt("hint", i, actor);
                if (complete()) finish("complete");
                else if (versus) state.turn = 1 - state.turn;
                break;
            }
            case "cheat": {
                if (state.phase !== "playing") return;
                const c = action.cheat;
                if (c === "cell") {
                    const i = action.i | 0;
                    if (i < 0 || i > 80 || state.grid[i]) return;
                    state.cheated = true;
                    fill(i, actor, false);
                    evt("cheat", i, actor);
                    if (complete()) finish("complete");
                } else if (c === "five") {
                    state.cheated = true;
                    shuffle(emptyCells()).slice(0, 5).forEach((i) => fill(i, actor, false));
                    if (complete()) finish("complete");
                } else if (c === "mistakes") {
                    state.cheated = true;
                    state.mistakes[actor] = 0;
                } else if (c === "hints") {
                    state.cheated = true;
                    state.hints[actor] = Math.min(9, state.hints[actor] + 3);
                } else if (c === "turn") {
                    if (!versus) return;
                    state.cheated = true;
                    state.turn = actor;
                } else if (c === "solve") {
                    state.cheated = true;
                    emptyCells().forEach((i) => fill(i, actor, false));
                    finish("complete");
                } else if (c === "flag") {
                    state.cheated = true;
                } else {
                    return;
                }
                break;
            }
            default:
                return;
        }
        publish();
    }

    function submitAction(action) {
        if (online && !room.isHost) {
            room.sendAction?.(action)?.catch?.(console.warn);
            return;
        }
        applyAction(action, mySeat());
    }

    function publish() {
        if (destroyed) return;
        render();
        // Only the host writes canonical state to Firebase.
        if (online && room.isHost && state)
            room.publishState?.(state)?.catch?.(console.warn);
        if (!online) scheduleBot();
    }

    /* ----- local bot (AI mode only) ----- */
    const BOT_ACC = { easy: 0.86, medium: 0.93, hard: 0.97 };
    function scheduleBot() {
        clearTimeout(botTimer);
        botTimer = null;
        if (destroyed || online || !state) return;
        if (blocked()) return;
        if (state.phase === "playing" && state.opp === "bot" && state.turn === 1) {
            botTimer = setTimeout(botMove, 700 + Math.random() * 900);
        }
    }
    function botMove() {
        botTimer = null;
        if (destroyed || !state || state.phase !== "playing") return;
        if (blocked() || state.opp !== "bot" || state.turn !== 1) return;
        const empt = emptyCells();
        if (!empt.length) return;
        // look smart: prefer cells with fewest candidates (MRV), random tie-break
        let best = [], bestN = 10;
        for (let k = 0; k < empt.length; k++) {
            const i = empt[k];
            const n = popcount(candMask(state.grid, i));
            if (n < bestN) { bestN = n; best = [i]; }
            else if (n === bestN) best.push(i);
        }
        const i = best[(Math.random() * best.length) | 0];
        const right = state.solution[i];
        let d = right;
        if (Math.random() > (BOT_ACC[state.difficulty] || 0.9)) {
            const wrong = [];
            const m = candMask(state.grid, i) & ~(1 << right);
            for (let x = 1; x <= 9; x++) if (m & (1 << x)) wrong.push(x);
            if (wrong.length) d = wrong[(Math.random() * wrong.length) | 0];
            else {
                const alt = [];
                for (let x = 1; x <= 9; x++) if (x !== right) alt.push(x);
                d = alt[(Math.random() * alt.length) | 0];
            }
        }
        applyAction({ type: "place", i: i, d: d }, 1);
    }

    /* ----- pause: freeze clock + bot, shift time anchors on resume ----- */
    function setPaused(on) {
        if (destroyed || paused === on) return;
        if (on) {
            pauseStart = Date.now();
            paused = true;
            clearTimeout(botTimer);
            botTimer = null;
        } else {
            const delta = Date.now() - pauseStart;
            if (state && (!online || room.isHost)) {
                if (state.startedAt) {
                    state.startedAt += delta;
                    lastRound = state.startedAt; // do not re-trigger round reset
                }
                if (state.endedAt) state.endedAt += delta;
            }
            paused = false;
            pauseStart = 0;
            if (online && room.isHost) publish();
            else scheduleBot();
        }
        render();
    }
    function togglePause() {
        if (showHelp) toggleHelp(false);
        else if (showCheats) toggleCheats(false);
        else setPaused(!paused);
    }
    function toggleHelp(on) {
        const next = typeof on === "boolean" ? on : !showHelp;
        showHelp = next;
        if (showHelp) {
            showCheats = false;
            if (paused) setPaused(false);
        } else scheduleBot();
        render();
    }
    function toggleCheats(on) {
        if (!state || state.phase !== "playing") return;
        const next = typeof on === "boolean" ? on : !showCheats;
        showCheats = next;
        if (showCheats) {
            showHelp = false;
            if (paused) setPaused(false);
        } else scheduleBot();
        render();
    }
    function doRestart() {
        if (!state) return;
        if (paused) setPaused(false);
        submitAction({ type: state.phase === "lobby" ? "start" : "rematch" });
    }

    /* ----- local sync: notes pruning, round resets, event FX ----- */
    function syncLocal() {
        if (!state) return;
        if (state.startedAt !== lastRound) {
            lastRound = state.startedAt;
            notes = new Array(81).fill(0);
            selected = -1;
            reveal = false;
            notesMode = false;
            lastEvt = state.lastEvent ? state.lastEvent.n : 0;
            gridCache = state.grid.slice();
            flashSet.clear();
            popSet.clear();
            if (state.phase === "playing" && state.opp !== "none") {
                const my = mySeat();
                toast = seatName(state.first) + (state.first === my ? " start" : " starts") +
                    " first" + (online ? " · you are P" + (my + 1) : "");
                clearTimeout(toastTimer);
                toastTimer = setTimeout(() => { toast = ""; if (!destroyed) render(); }, 2400);
            }
        } else {
            for (let i = 0; i < 81; i++) {
                if (state.grid[i] && !gridCache[i]) {
                    notes[i] = 0;
                    const keep = ~(1 << state.grid[i]);
                    eachPeer(i, (j) => { notes[j] &= keep; });
                }
            }
            gridCache = state.grid.slice();
            const ev = state.lastEvent;
            if (ev && ev.n !== lastEvt) {
                lastEvt = ev.n;
                if (ev.type === "miss") {
                    addFx(flashSet, ev.i, 520);
                    toast = seatName(ev.actor) + " missed (" + state.mistakes[ev.actor] + "/3)";
                    clearTimeout(toastTimer);
                    toastTimer = setTimeout(() => { toast = ""; if (!destroyed) render(); }, 1500);
                } else {
                    addFx(popSet, ev.i, 260);
                }
            }
        }
    }

    /* ----- render helpers ----- */
    function chip(label, val, dotColor) {
        return '<span class="sdk-chip">' +
            (dotColor ? '<span class="sdk-dot" style="background:' + dotColor + '"></span>' : "") +
            label + " <b>" + val + "</b></span>";
    }
    function notesHTML(mask) {
        let h = '<span class="sdk-notes">';
        for (let d = 1; d <= 9; d++) h += "<i>" + ((mask & (1 << d)) ? d : "") + "</i>";
        return h + "</span>";
    }
    function statusInfo() {
        if (!state) return { t: "Connecting…", c: "#94a3b8" };
        if (state.phase === "lobby") return { t: "Ready — pick settings", c: "#94a3b8" };
        if (state.phase === "over") {
            const w = state.winner;
            if (state.opp === "none")
                return w === 0 ? { t: "Solved!", c: "#22c55e" } : { t: "Game over", c: "#ef4444" };
            if (w === -1) return { t: "Draw", c: "#94a3b8" };
            return w === mySeat() ? { t: "You win!", c: "#22c55e" } : { t: "You lose", c: "#ef4444" };
        }
        if (paused) return { t: "Paused", c: "#f59e0b" };
        if (state.opp === "none") return { t: "Your move", c: "#22c55e" };
        return state.turn === mySeat()
            ? { t: "Your turn", c: "#22c55e" }
            : { t: online ? "Opponent's turn" : "Bot is thinking…", c: "#f59e0b" };
    }
    function lobbyHTML() {
        const versus = state.opp !== "none";
        const my = mySeat();
        const camp = loadCampaign();
        let h = '<div class="sdk-head"><h3>Sudoku</h3><span class="sdk-tag">' + (versus ? "Race" : "Campaign") + "</span></div>";
        h += '<div class="sdk-body">';
        if (versus) {
            h += '<p class="sdk-sub">Turn-based race on one shared board: a correct digit scores that cell for you, a wrong digit costs a mistake (3 = lose). Most cells wins. First turn and player seats are randomized every round.</p>';
            h += '<div class="sdk-seg">' + ["easy", "medium", "hard"].map((d) =>
                '<button class="sdk-btn' + (state.difficulty === d ? " active" : "") +
                '" type="button" data-act="setdiff" data-diff="' + d + '">' + cap(d) + "</button>").join("") + "</div>";
        } else {
            h += '<p class="sdk-sub">Complete 100 handcrafted Sudoku levels (1 solution). Then level 101+ is endless. Wrong digits cost mistakes (3 = game over). You get 3 hints.</p>';
            const lvl = state.level || 1;
            const best = bestForLevel(camp, lvl);
            h += '<div class="sdk-seg">' +
                '<button class="sdk-btn" type="button" data-act="levelprev">◀</button>' +
                '<span class="sdk-chip"><b>Level ' + lvl + (lvl > 100 ? ' (Endless)' : '') + '</b></span>' +
                '<button class="sdk-btn" type="button" data-act="levelnext">▶</button></div>';
            h += '<p class="sdk-sub">Best time (Lv ' + lvl + '): <b>' + (best ? fmt(best) : "—") + "</b> · Unlocked: <b>" + camp.unlocked + (camp.unlocked > 100 ? '+' : '') + "</b></p>";
        }
        if (!online) {
            h += '<div class="sdk-seg">' +
                '<button class="sdk-btn' + (state.opp === "none" ? " active" : "") + '" type="button" data-act="mode" data-mode="none">Solo</button>' +
                '<button class="sdk-btn' + (state.opp === "bot" ? " active" : "") + '" type="button" data-act="mode" data-mode="bot">VS Bot</button></div>';
        } else {
            h += '<p class="sdk-sub">' + esc(playerName) + ' — you are <b style="color:' + SEAT_COLORS[my] + '">Player ' + (my + 1) + "</b> this round.</p>";
        }
        h += "</div>";
        h += '<div class="sdk-foot"><span class="sdk-note">Press Enter to start</span><button class="sdk-btn primary sdk-big" type="button" data-act="start">Start game</button></div>';
        return h;
    }
    function overHTML() {
        const st = state, versus = st.opp !== "none", my = mySeat();
        const w = st.winner, time = fmt(elapsed());
        let title, color, reason;
        if (!versus) {
            title = w === 0 ? "Level " + (st.level || 1) + " Cleared!" : "Out of mistakes";
            color = w === 0 ? "#059669" : "#dc2626";
            reason = w === 0
                ? "All 81 cells correct in " + time + " on level " + (st.level || 1) + " (" + cap(st.difficulty) + ")."
                : "Three wrong digits — run ended at " + time + ".";
        } else if (st.endKind === "elim") {
            title = w === my ? "You win!" : "You lose";
            color = w === my ? "#059669" : "#dc2626";
            reason = seatName(1 - w) + " hit 3 mistakes. " + seatName(w) + " takes the round.";
        } else if (w === -1) {
            title = "Draw"; color = "#64748b";
            reason = "Even split " + st.scores[0] + "–" + st.scores[1] + " in " + time + ".";
        } else {
            title = w === my ? "You win!" : "You lose";
            color = w === my ? "#059669" : "#dc2626";
            reason = seatName(w) + " filled " + st.scores[w] + " cells vs " + st.scores[1 - w] + " in " + time + ".";
        }
        const camp = loadCampaign();
        let h = '<div class="sdk-head"><h3 style="color:' + color + '">' + title + "</h3><span class=\"sdk-tag\">" + (!versus ? ("Lv " + (st.level || 1)) : cap(st.difficulty)) + "</span></div>";
        h += '<div class="sdk-body"><p class="sdk-sub">' + reason + "</p>";
        if (st.cheated) h += '<span class="sdk-badge">Cheats used — no record saved</span>';
        h += '<div class="sdk-stats">' + chip("Time", time);
        if (versus) {
            h += chip("You", st.scores[my], SEAT_COLORS[my]);
            h += chip(seatName(1 - my), st.scores[1 - my], SEAT_COLORS[1 - my]);
            h += chip("Miss", st.mistakes[my] + "/3");
        } else {
            h += chip("Miss", st.mistakes[0] + "/3");
            h += chip("Hints left", st.hints[0]);
            h += chip("Unlocked", camp.unlocked + (camp.unlocked > 100 ? '+' : ''));
        }
        h += "</div></div>";
        h += '<div class="sdk-foot">';
        if (!versus && w === 0) h += '<button class="sdk-btn primary" type="button" data-act="nextlevel">Next level</button>';
        h += '<button class="sdk-btn' + (versus || w !== 0 ? ' primary' : '') + '" type="button" data-act="again">' + (!versus && w === 0 ? 'Replay' : 'Play again') + '</button>' +
            '<button class="sdk-btn" type="button" data-act="settings">Settings</button></div>';
        return h;
    }
    function cheatHTML() {
        const versus = state.opp !== "none";
        const cellOk = selected >= 0 && !state.grid[selected];
        const item = (key, label, sub, dis) =>
            '<button class="sdk-btn sdk-cheat" type="button" data-act="cheat" data-cheat="' + key + '"' +
            (dis ? " disabled" : "") + "><span>" + label + "</span><small>" + sub + "</small></button>";
        let h = '<div class="sdk-head"><h3>Cheats</h3><button class="sdk-btn" type="button" data-act="closecheats">Close</button></div>';
        h += '<div class="sdk-body"><p class="sdk-sub">Fun-only helpers. Using any cheat flags this round and blocks best-time records.</p></div>';
        h += '<div class="sdk-cheats">';
        h += item("reveal", "◉ Reveal solution — " + (reveal ? "ON" : "OFF"), "Ghost digits on empty cells (private to you).");
        h += item("cell", "✎ Fill selected cell", "Places the correct digit for free.", !cellOk);
        h += item("five", "⚄ Fill 5 random cells", "Five correct cells credited to you.");
        h += item("notes", "✐ Auto notes", "Write every possible candidate in all empty cells.");
        h += item("mistakes", "♥ Reset my mistakes", "Back to 0/3.");
        h += item("hints", "✦ +3 hints", "Top up your hint budget.");
        if (versus) h += item("turn", "⏭ Force my turn", "Steal the move from your rival.");
        h += item("solve", "⚑ Solve everything", "Fill the whole board and win instantly.");
        h += "</div>";
        h += '<div class="sdk-foot"><span class="sdk-note">Press Esc to close</span></div>';
        return h;
    }

    function render() {
        if (destroyed) return;
        syncLocal();
        const st = state;
        const playing = !!st && st.phase === "playing";
        const versus = !!st && st.opp !== "none";
        const my = mySeat();
        const grid = st ? st.grid : ZERO;
        const pz = st ? st.puzzle : ZERO;
        const hd = st ? st.hinted : ZERO;
        const ow = st ? st.owner : ZERO;
        const sol = st ? st.solution : ZERO;
        const selVal = selected >= 0 ? grid[selected] : 0;
        const sr = selected >= 0 ? ROW(selected) : -1;
        const sc = selected >= 0 ? COL(selected) : -1;
        const sb = selected >= 0 ? BOX(selected) : -1;

        /* board */
        for (let i = 0; i < 81; i++) {
            const el = cells[i];
            const v = grid[i];
            let cls = baseCls[i];
            if (pz[i]) cls += " sdk-given";
            else if (v) {
                if (hd[i]) cls += " sdk-hintv";
                else if (ow[i] === 1) cls += " sdk-p1";
            }
            if (i === selected) cls += " sdk-sel";
            else if (selected >= 0 && (ROW(i) === sr || COL(i) === sc || BOX(i) === sb)) cls += " sdk-peer";
            if (v && selVal && v === selVal && i !== selected) cls += " sdk-same";
            if (reveal && !v && sol[i]) cls += " sdk-ghost";
            if (flashSet.has(i)) cls += " sdk-flash";
            if (popSet.has(i)) cls += " sdk-pop";
            el.className = cls;
            if (v) el.textContent = String(v);
            else if (reveal && sol[i]) el.textContent = String(sol[i]);
            else if (notes[i]) el.innerHTML = notesHTML(notes[i]);
            else if (el.innerHTML !== "") el.innerHTML = "";
        }

        /* pad: remaining counts; in notes mode dim impossible digits */
        const counts = new Array(10).fill(0);
        for (let i = 0; i < 81; i++) counts[grid[i]]++;
        const cand = selected >= 0 ? candMask(grid, selected) : 0;
        for (let d = 1; d <= 9; d++) {
            const left = 9 - counts[d];
            const k = padKeys[d - 1];
            k.small.textContent = String(left);
            let dis = !playing || blocked();
            if (playing && !blocked()) dis = notesMode ? (selected >= 0 && !(cand & (1 << d))) : left <= 0;
            k.btn.disabled = dis;
        }

        /* HUD chips (all info lives in the HUD bar) */
        let chips = "";
        if (st && versus) {
            chips += chip("You · P" + (my + 1), st.scores[my], SEAT_COLORS[my]);
            chips += chip(seatName(1 - my) + " · P" + (2 - my), st.scores[1 - my], SEAT_COLORS[1 - my]);
            chips += chip("Miss", st.mistakes[my] + "/3");
            chips += chip("Hints", st.hints[my]);
        } else if (st) {
            const lvl = st.level || 1;
            const best = currentLevelBest(lvl);
            chips += chip("Lv", lvl + (lvl > 100 ? '+' : ''));
            chips += chip("Miss", st.mistakes[0] + "/3");
            chips += chip("Hints", st.hints[0]);
            chips += chip("Best", best ? fmt(best) : "—", null).replace('class="sdk-chip"', 'class="sdk-chip" data-hud="best"');
        }
        els.chips.innerHTML = chips;
        els.time.textContent = fmt(elapsed());

        /* status */
        const si = statusInfo();
        els.statustxt.textContent = toast || si.t;
        els.dot.style.background = si.c;

        /* HUD controls: update labels, never button.textContent */
        const diffLabel = els.diff.querySelector(".gui-btn-label");
        const diffText = st ? (st.opp === "none" ? ("Lv " + (st.level || 1)) : cap(st.difficulty)) : "Easy";
        if (diffLabel) diffLabel.textContent = diffText;
        else els.diff.textContent = diffText;
        els.diff.disabled = !st || blocked();
        els.erasebtn.disabled = !playing || blocked();
        els.notesbtn.disabled = !playing || blocked();
        els.notesbtn.classList.toggle("active", notesMode);
        els.notesbtn.classList.toggle("on", notesMode);
        els.notesbtn.setAttribute("aria-pressed", String(notesMode));
        els.notesbtn.setAttribute("aria-label", notesMode ? "Notes on" : "Notes off");
        const hintLabel = els.hintbtn.querySelector(".sdk-btn-label");
        if (hintLabel) hintLabel.textContent = "Hint " + (st ? st.hints[my] : 3);
        els.hintbtn.setAttribute("aria-label", "Hint " + (st ? st.hints[my] : 3));
        els.hintbtn.disabled = !playing || blocked() || st.hints[my] <= 0 || (versus && st.turn !== my);
        els.cheatbtn.disabled = !playing;
        const restartLabel = els.restart.querySelector(".sdk-btn-label");
        if (restartLabel) restartLabel.textContent = !st ? "Restart" : st.phase === "over" ? "Play again" : st.phase === "lobby" ? "Start" : "Restart";
        els.restart.setAttribute("aria-label", restartLabel ? restartLabel.textContent : "Restart");
        const pauseLabel = els.pausebtn.querySelector(".sdk-btn-label");
        if (pauseLabel) pauseLabel.textContent = paused ? "Resume" : "Pause";
        els.pausebtn.setAttribute("aria-label", paused ? "Resume" : "Pause");
        els.pausebtn.setAttribute("title", paused ? "Resume (P)" : "Pause (P)");
        els.pauseicon.innerHTML = icon(paused ? "play" : "pause");
        els.pausebtn.disabled = !playing;
        dpadBtns.forEach((b) => { b.disabled = !playing || blocked(); });

        /* legend */
        let leg = '<span><span class="sdk-dot" style="background:#0f172a"></span>Given</span>' +
            '<span><span class="sdk-dot" style="background:' + SEAT_COLORS[versus ? my : 0] + '"></span>You</span>' +
            '<span><span class="sdk-dot" style="background:#059669"></span>Hint</span>';
        if (versus)
            leg += '<span><span class="sdk-dot" style="background:' + SEAT_COLORS[1 - my] + '"></span>' + seatName(1 - my) + "</span>";
        els.legend.innerHTML = leg;

        /* overlays: help → cheats → pause → phase, all mutually suppressing */
        if (showCheats && !playing) showCheats = false;
        els.ovWait.hidden = !(online && !st) || showCheats || showHelp || paused;
        els.ovLobby.hidden = !(st && st.phase === "lobby") || showCheats || showHelp || paused;
        els.ovOver.hidden = !(st && st.phase === "over") || showCheats || showHelp || paused;
        els.ovPause.hidden = !paused || showCheats || showHelp;
        els.ovCheats.hidden = !showCheats || showHelp;
        els.ovHelp.hidden = !showHelp;
        if (!els.ovLobby.hidden && els.lobbycard) els.lobbycard.innerHTML = lobbyHTML();
        if (!els.ovOver.hidden && els.overcard) els.overcard.innerHTML = overHTML();
        if (showCheats && els.cheatcard) els.cheatcard.innerHTML = cheatHTML();
        syncBoardTop();
    }

    /* ----- player input ----- */
    function selectCell(i) {
        if (blocked() || !state || state.phase !== "playing") return;
        selected = i;
        render();
    }
    function placeDigit(d) {
        if (blocked() || !state || state.phase !== "playing" || selected < 0) return;
        const i = selected;
        if (state.puzzle[i] || state.grid[i]) { nudge("That cell is locked"); return; }
        if (state.opp !== "none" && state.turn !== mySeat()) { nudge("Wait for your turn"); return; }
        submitAction({ type: "place", i: i, d: d });
    }
    function toggleNote(i, d) {
        if (blocked() || !state || state.phase !== "playing" || i < 0) return;
        if (state.puzzle[i] || state.grid[i]) { nudge("That cell is filled"); return; }
        if (!(candMask(state.grid, i) & (1 << d))) { nudge(d + " is not possible here"); return; }
        notes[i] ^= 1 << d;
        render();
    }
    function padPress(d) {
        if (blocked() || !state || state.phase !== "playing") return;
        if (selected < 0) { nudge("Select a cell first"); return; }
        if (notesMode) toggleNote(selected, d);
        else placeDigit(d);
    }
    function eraseNotes() {
        if (blocked() || !state || state.phase !== "playing" || selected < 0) return;
        if (notes[selected]) { notes[selected] = 0; render(); }
        else if (state.grid[selected] && !state.puzzle[selected]) nudge("Correct digits are locked");
    }
    function moveSel(dir) {
        if (blocked() || !state || state.phase !== "playing") return;
        let r = selected >= 0 ? ROW(selected) : 4;
        let c = selected >= 0 ? COL(selected) : 4;
        if (dir === "left") c = Math.max(0, c - 1);
        else if (dir === "right") c = Math.min(8, c + 1);
        else if (dir === "up") r = Math.max(0, r - 1);
        else if (dir === "down") r = Math.min(8, r + 1);
        selected = r * 9 + c;
        render();
    }
    function fillAllNotes() {
        for (let i = 0; i < 81; i++)
            if (!state.grid[i]) notes[i] = candMask(state.grid, i);
    }
    function doCheat(kind) {
        if (blocked() || !state || state.phase !== "playing") return;
        if (kind === "reveal") {
            reveal = !reveal;
            if (reveal) submitAction({ type: "cheat", cheat: "flag" });
            render();
            return;
        }
        if (kind === "notes") {
            fillAllNotes();
            submitAction({ type: "cheat", cheat: "flag" });
            render();
            return;
        }
        if (kind === "cell") {
            if (selected < 0 || state.grid[selected]) { nudge("Select an empty cell first"); return; }
            submitAction({ type: "cheat", cheat: "cell", i: selected });
            return;
        }
        submitAction({ type: "cheat", cheat: kind });
    }

    function handleClick(event) {
        const t = event.target;
        if (!t || !t.closest) return;
        if (t.closest("[data-help]")) { toggleHelp(); return; }
        if (t.closest("[data-help-close]")) { toggleHelp(false); return; }
        if (t.closest("[data-exit]")) { onExit(); return; }
        if (t.closest("[data-cheats]")) { toggleCheats(); return; }
        if (t.closest("[data-pause]")) { togglePause(); return; }
        if (t.closest("[data-resume]")) { setPaused(false); return; }
        if (t.closest("[data-restart]")) { doRestart(); return; }
        const cell = t.closest("[data-i]");
        if (cell) { selectCell(Number(cell.dataset.i)); return; }
        const key = t.closest("[data-d]");
        if (key) { padPress(Number(key.dataset.d)); return; }
        const actEl = t.closest("[data-act]");
        if (!actEl) return;
        switch (actEl.dataset.act) {
            case "help": toggleHelp(true); break;
            case "closehelp": toggleHelp(false); break;
            case "cheats": toggleCheats(); break;
            case "closecheats": toggleCheats(false); break;
            case "restart": doRestart(); break;
            case "diff": {
                if (!state || blocked()) break;
                if (state.opp === "none") {
                    const camp = loadCampaign();
                    const next = Math.min((state.level || 1) + 1, Math.max(1, camp.unlocked || 1));
                    submitAction({ type: "level", value: next });
                } else {
                    const next = state.difficulty === "easy" ? "medium" : state.difficulty === "medium" ? "hard" : "easy";
                    submitAction({ type: "difficulty", value: next });
                }
                break;
            }
            case "start": if (!blocked()) submitAction({ type: "start" }); break;
            case "again": if (!blocked()) submitAction({ type: "rematch" }); break;
            case "settings": if (!blocked()) submitAction({ type: "lobby" }); break;
            case "setdiff": if (!blocked()) submitAction({ type: "difficulty", value: actEl.dataset.diff }); break;
            case "levelprev": {
                if (blocked() || !state) break;
                submitAction({ type: "level", value: Math.max(1, (state.level || 1) - 1) });
                break;
            }
            case "levelnext": {
                if (blocked() || !state) break;
                const camp = loadCampaign();
                submitAction({ type: "level", value: Math.min((state.level || 1) + 1, Math.max(1, camp.unlocked || 1)) });
                break;
            }
            case "nextlevel": if (!blocked()) submitAction({ type: "nextlevel" }); break;
            case "mode": if (!blocked()) submitAction({ type: "mode", value: actEl.dataset.mode }); break;
            case "erase": eraseNotes(); break;
            case "notestoggle": if (!blocked()) { notesMode = !notesMode; render(); } break;
            case "hint": if (!blocked()) submitAction({ type: "hint" }); break;
            case "move": moveSel(actEl.dataset.dir); break;
            case "cheat": doCheat(actEl.dataset.cheat); break;
        }
    }

    const DIRS = {
        ArrowLeft: "left", ArrowRight: "right", ArrowUp: "up", ArrowDown: "down",
        a: "left", d: "right", w: "up", s: "down",
        A: "left", D: "right", W: "up", S: "down",
    };
    function onKey(e) {
        if (destroyed || !root.isConnected) return;
        const tag = e.target && e.target.tagName;
        if ((tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") && root.contains(e.target)) return;
        const k = e.key;
        /* keyboard priority: help → cheats → pause → Escape → game actions */
        if (k === "h" || k === "H" || k === "?" || k === "F1") { e.preventDefault(); toggleHelp(); return; }
        if (k === "c" || k === "C") { e.preventDefault(); toggleCheats(); return; }
        if (k === "p" || k === "P") { e.preventDefault(); togglePause(); return; }
        if (k === "r" || k === "R") { e.preventDefault(); doRestart(); return; }
        if (k === "Escape") {
            if (showHelp) toggleHelp(false);
            else if (showCheats) toggleCheats(false);
            else if (paused) setPaused(false);
            e.preventDefault();
            return;
        }
        if (blocked()) {
            if (k === "Enter") {
                if (showHelp) toggleHelp(false);
                else if (showCheats) toggleCheats(false);
                else if (paused) setPaused(false);
                e.preventDefault();
            }
            return;
        }
        if (k === "Enter") {
            if (state && state.phase === "lobby") submitAction({ type: "start" });
            else if (state && state.phase === "over") submitAction({ type: "rematch" });
            return;
        }
        if (!state || state.phase !== "playing") return;
        if (k === "n" || k === "N" || k === " ") {
            e.preventDefault();
            notesMode = !notesMode;
            render();
            return;
        }
        if (k === "t" || k === "T") { submitAction({ type: "hint" }); return; }
        if (DIRS[k]) { e.preventDefault(); moveSel(DIRS[k]); return; }
        // digits: also read e.code so Shift+digit works on every layout
        let num = 0;
        if (k.length === 1 && k >= "1" && k <= "9") num = Number(k);
        else if (e.code && e.code.startsWith("Digit")) num = Number(e.code.slice(5)) || 0;
        else if (e.code && e.code.startsWith("Numpad") && e.code.length === 7) num = Number(e.code.slice(6)) || 0;
        if (num >= 1 && num <= 9) {
            e.preventDefault();
            if (selected < 0) { nudge("Select a cell first"); return; }
            if (e.shiftKey || notesMode) toggleNote(selected, num);
            else placeDigit(num);
            return;
        }
        if (k === "Backspace" || k === "Delete" || k === "0") {
            e.preventDefault();
            eraseNotes();
        }
    }
    function onCtx(e) {
        e.preventDefault();
        if (!blocked() && state && state.phase === "playing") { notesMode = !notesMode; render(); }
    }

    /* ----- wiring ----- */
    root.addEventListener("click", handleClick);
    document.addEventListener("keydown", onKey);
    els.board.addEventListener("contextmenu", onCtx);
    window.addEventListener("resize", syncBoardTop);
    tickTimer = setInterval(() => {
        if (!destroyed && state && state.phase === "playing" && !paused)
            els.time.textContent = fmt(elapsed());
    }, 500);

    /* ----- first-run internal help (once per browser) ----- */
    let seenHelp = true;
    try { seenHelp = localStorage.getItem(HELP_KEY) === "1"; } catch (_) { seenHelp = true; }
    if (!seenHelp) {
        showHelp = true;
        try { localStorage.setItem(HELP_KEY, "1"); } catch (_) { /* storage blocked */ }
    }

    if (online) {
        const offRoom = room.onRoom?.((nextRoom) => { roomData = nextRoom; render(); });
        if (typeof offRoom === "function") unsubs.push(offRoom);
        if (room.isHost) {
            const camp = loadCampaign();
            state = makeLobby("easy", "human", camp.unlocked || 1);
            publish();
            // guest acts with the guest seat (seats are randomized per round)
            const offAct = room.onAction?.((action) => applyAction(action, 1 - (state ? state.hostSeat : 0)));
            if (typeof offAct === "function") unsubs.push(offAct);
        } else {
            const offState = room.onState?.((nextState) => {
                if (destroyed) return;
                state = nextState;
                render();
            });
            if (typeof offState === "function") unsubs.push(offState);
            render();
        }
    } else {
        const camp = loadCampaign();
        state = makeLobby("easy", "none", camp.unlocked || 1);
        render();
    }

    return {
        destroy() {
      removeGameStyle(((typeof META!=="undefined"&&META.id)||"sudoku"));
            destroyed = true;
            root.removeEventListener("click", handleClick);
            document.removeEventListener("keydown", onKey);
            els.board.removeEventListener("contextmenu", onCtx);
            window.removeEventListener("resize", syncBoardTop);
            clearInterval(tickTimer);
            clearTimeout(botTimer);
            clearTimeout(toastTimer);
            fxTimers.forEach(clearTimeout);
            unsubs.forEach((fn) => { try { fn(); } catch { } });
        },
    };
}
