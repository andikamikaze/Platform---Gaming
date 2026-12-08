/* ==== GAME: math-challenge.js ==== */

/* =============================================================== */
/* Math Challenge - educational game                                 */
/* Timed arithmetic quiz: questions scale with level, 4 answer       */
/* options, 3 lives. Answer 10 questions correctly to win.           */
/* Layout: HUD bar + fill-height board + internal help/cheat/pause.  */
/* =============================================================== */

import { createGameShell, ensureGameStyle, removeGameStyle } from "../JS/game-ui.js";

const GAME_CSS = `
/* ---- math-challenge (.mch-) ---- */
.game-app[data-mch].game-fill > .game-panel.mch-board[data-board]{
  position:relative;display:flex;flex:1 1 auto;min-height:0;width:100%;
  padding:56px clamp(12px,2vw,20px) clamp(12px,2vw,20px);overflow:hidden;
  border:1px solid var(--gui-line);border-radius:12px;background:var(--gui-surface-soft);
}
.game-app[data-mch].game-fill > .game-panel.mch-board[data-board]:has(.gui-ov:not([hidden])){
  flex:0 0 auto;min-height:min(70dvh,620px);
}
.game-app[data-mch] [data-board] .gui-board-top{z-index:3}
.game-app[data-mch] [data-board] .gui-ov{z-index:4}
.game-app[data-mch] .mch-wrap{
  display:flex;flex-direction:column;align-items:center;justify-content:center;
  gap:clamp(12px,2vh,20px);flex:1 1 auto;min-height:0;width:min(100%,720px);margin:0 auto;
}
.game-app[data-mch] .mch-timer{
  flex:none;width:100%;height:10px;border:1px solid var(--gui-line);border-radius:999px;
  background:var(--gui-surface);overflow:hidden;
}
.game-app[data-mch] .mch-timer-fill{
  width:100%;height:100%;border-radius:inherit;background:var(--gui-accent);
  transition:width .15s linear, background-color .2s ease;
}
.game-app[data-mch] .mch-timer-fill.warn{background:var(--gui-amber,#d97706)}
.game-app[data-mch] .mch-timer-fill.danger{background:var(--gui-red,#dc2626)}
.game-app[data-mch] .mch-question{
  flex:none;width:100%;padding:clamp(16px,3vw,28px);text-align:center;
  border:1px solid var(--gui-line);border-radius:14px;background:var(--gui-surface);
  color:var(--gui-ink);font:800 clamp(28px,5vw,48px)/1.2 ui-monospace,SFMono-Regular,Menlo,monospace;
  letter-spacing:.02em;font-variant-numeric:tabular-nums;
}
.game-app[data-mch] .mch-feedback{
  flex:none;min-height:24px;text-align:center;color:var(--gui-muted);
  font:700 14px/1.4 ui-sans-serif,system-ui,-apple-system,"Segoe UI",Roboto,sans-serif;
}
.game-app[data-mch] .mch-feedback.good{color:var(--gui-green,#16a34a)}
.game-app[data-mch] .mch-feedback.bad{color:var(--gui-red,#dc2626)}
.game-app[data-mch] .mch-opts{
  display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:12px;width:100%;
}
.game-app[data-mch] .mch-opt{
  min-height:56px;padding:14px 16px;border:1px solid var(--gui-line);border-radius:12px;
  background:var(--gui-surface);color:var(--gui-ink);
  font:700 clamp(18px,3vw,28px)/1.2 ui-monospace,SFMono-Regular,Menlo,monospace;
  font-variant-numeric:tabular-nums;cursor:pointer;touch-action:manipulation;
  transition:border-color .15s,background-color .15s,color .15s,transform .15s;
}
.game-app[data-mch] .mch-opt:hover:not(:disabled){
  border-color:var(--gui-accent);background:var(--gui-accent-soft);color:var(--gui-accent);transform:translateY(-1px);
}
.game-app[data-mch] .mch-opt:focus-visible{outline:2px solid var(--gui-accent);outline-offset:2px}
.game-app[data-mch] .mch-opt:disabled{cursor:default;opacity:.92}
.game-app[data-mch] .mch-opt.good{
  border-color:var(--gui-green,#16a34a);background:color-mix(in srgb,var(--gui-green,#16a34a) 14%,var(--gui-surface));
  color:var(--gui-green,#16a34a);
}
.game-app[data-mch] .mch-opt.bad{
  border-color:var(--gui-red,#dc2626);background:color-mix(in srgb,var(--gui-red,#dc2626) 12%,var(--gui-surface));
  color:var(--gui-red,#dc2626);
}
.game-app[data-mch] .mch-win{color:var(--gui-green,#16a34a)}
.game-app[data-mch] .mch-lose{color:var(--gui-red,#dc2626)}
@media (max-width:640px){
  .game-app[data-mch].game-fill > .game-panel.mch-board[data-board]{padding:52px 10px 10px}
  .game-app[data-mch] .mch-wrap{gap:10px}
  .game-app[data-mch] .mch-question{padding:14px 12px;border-radius:12px}
  .game-app[data-mch] .mch-opts{gap:8px}
  .game-app[data-mch] .mch-opt{min-height:52px;padding:12px 10px;border-radius:10px}
}
@media (prefers-reduced-motion:reduce){
  .game-app[data-mch] .mch-timer-fill,.game-app[data-mch] .mch-opt{transition:none}
}
`;


export const META = {
    id: "math-challenge",
    name: "Math Challenge",
    category: "educational",
    catLabel: "Educational",
    desc: "Beat the clock: solve 10 arithmetic questions with 3 lives.",
    art: '<svg viewBox="0 0 48 48" width="54" height="54" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="6" y="8" width="36" height="30" rx="5"/><path d="M8 18h32"/><path d="M17 27h6M17 31h10"/><path d="M31 26v8M27 30h8"/></svg>',
    bg: ["#fde68a", "#f59e0b"],
};

/* ---------- pure rules (exposed via _test) ---------- */
const TARGET = 10,
    LIVES = 3,
    TIME_LIMIT = 10,
    CAMPAIGN_KEY = "mathChallengeCampaign_v1",
    LEGACY_KEYS = ["mathChallengeCampaign", "mathChallengeProgress", "mathChallengeBest", "mathChallengeBestLevel"];

function mulberry32(seed) {
    let t = seed >>> 0;
    return function () {
        t += 0x6d2b79f5;
        let r = Math.imul(t ^ (t >>> 15), t | 1);
        r ^= r + Math.imul(r ^ (r >>> 7), r | 61);
        return ((r ^ (r >>> 14)) >>> 0) / 4294967296;
    };
}
function rnd(a, b, rng = Math.random) {
    return a + Math.floor(rng() * (b - a + 1));
}
function shuffle(arr, rng = Math.random) {
    const a = arr.slice();
    for (let i = a.length - 1; i > 0; i--) {
        const j = Math.floor(rng() * (i + 1));
        [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
}

function materializeQuestion(spec) {
    const [a, op, b] = spec;
    let ans, sym;
    if (op === "+") { ans = a + b; sym = "+"; }
    else if (op === "-") { ans = a - b; sym = "-"; }
    else if (op === "*") { ans = a * b; sym = "×"; }
    else { ans = Math.floor(a / b); sym = "÷"; }
    const opts = new Set([ans]);
    const deltas = [1, -1, 2, -2, 3, -3, 4, -4, 5, -5, 10, -10, 6, -6, 7, -7];
    for (const d of deltas) {
        if (opts.size >= 4) break;
        const v = ans + d;
        if (v >= 0 && v !== ans) opts.add(v);
    }
    let k = 8;
    while (opts.size < 4) { const v = ans + k; if (v >= 0 && !opts.has(v)) opts.add(v); k++; }
    const options = Array.from(opts).slice(0, 4).sort((x, y) => x - y);
    return { text: a + " " + sym + " " + b + " = ?", answer: ans, options, hint: a + " " + sym + " " + b };
}

/* 100 handcrafted predefined levels (static, in-file). Each level is a curated 10-question pack. */
const LEVEL_SPECS = [
  {id:1,name:"First Sums",desc:"Single-digit addition",q:[[1,"+",1],[2,"+",2],[3,"+",1],[2,"+",3],[4,"+",1],[3,"+",3],[5,"+",2],[4,"+",3],[6,"+",1],[5,"+",4]]},
  {id:2,name:"Add Within 10",desc:"More single-digit sums",q:[[2,"+",5],[3,"+",4],[6,"+",2],[1,"+",7],[4,"+",4],[3,"+",6],[5,"+",3],[7,"+",2],[6,"+",3],[4,"+",5]]},
  {id:3,name:"Make 10",desc:"Pairs that make 10",q:[[1,"+",9],[2,"+",8],[3,"+",7],[4,"+",6],[5,"+",5],[6,"+",4],[7,"+",3],[8,"+",2],[9,"+",1],[0,"+",10]]},
  {id:4,name:"Tiny Takeaways",desc:"Single-digit subtraction",q:[[3,"-",1],[5,"-",2],[4,"-",3],[6,"-",1],[7,"-",2],[8,"-",3],[9,"-",4],[6,"-",4],[8,"-",5],[7,"-",5]]},
  {id:5,name:"Minus Moves",desc:"Subtraction within 10",q:[[9,"-",1],[10,"-",2],[8,"-",6],[10,"-",3],[9,"-",6],[7,"-",4],[10,"-",5],[9,"-",7],[8,"-",4],[10,"-",7]]},
  {id:6,name:"Add to 20",desc:"Sums crossing 10",q:[[8,"+",5],[9,"+",4],[7,"+",6],[9,"+",3],[8,"+",7],[6,"+",9],[7,"+",8],[9,"+",7],[8,"+",6],[9,"+",9]]},
  {id:7,name:"Teens Minus",desc:"Subtraction from teens",q:[[11,"-",2],[12,"-",3],[13,"-",4],[14,"-",5],[15,"-",6],[12,"-",5],[13,"-",7],[14,"-",6],[16,"-",8],[15,"-",9]]},
  {id:8,name:"Mixed Easy",desc:"Add and subtract mix",q:[[6,"+",7],[14,"-",5],[8,"+",8],[15,"-",7],[9,"+",6],[13,"-",6],[7,"+",9],[16,"-",9],[5,"+",8],[12,"-",4]]},
  {id:9,name:"Double Up",desc:"Doubles and near doubles",q:[[2,"+",2],[3,"+",3],[4,"+",4],[6,"+",6],[7,"+",7],[8,"+",8],[9,"+",9],[6,"+",7],[7,"+",8],[8,"+",9]]},
  {id:10,name:"Level 10 Check",desc:"Mixed basics review",q:[[9,"+",8],[17,"-",9],[6,"+",6],[14,"-",8],[7,"+",5],[13,"-",9],[8,"+",4],[16,"-",7],[9,"+",9],[15,"-",8]]},
  {id:11,name:"Tens Addition",desc:"Add tens and ones",q:[[10,"+",4],[12,"+",3],[15,"+",4],[11,"+",8],[13,"+",6],[14,"+",5],[16,"+",3],[17,"+",2],[18,"+",1],[12,"+",7]]},
  {id:12,name:"Tens Subtraction",desc:"Subtract within 20",q:[[15,"-",3],[18,"-",5],[20,"-",4],[17,"-",6],[19,"-",7],[16,"-",8],[20,"-",9],[14,"-",7],[13,"-",8],[18,"-",9]]},
  {id:13,name:"Add to 30",desc:"Sums up to 30",q:[[12,"+",9],[14,"+",8],[15,"+",9],[16,"+",7],[13,"+",9],[17,"+",8],[18,"+",6],[19,"+",5],[16,"+",9],[14,"+",12]]},
  {id:14,name:"Subtract to 30",desc:"Subtraction with teens/twenties",q:[[20,"-",8],[21,"-",6],[22,"-",9],[23,"-",7],[24,"-",8],[25,"-",9],[26,"-",7],[27,"-",8],[28,"-",9],[30,"-",6]]},
  {id:15,name:"Bigger Sums",desc:"Addition to 40",q:[[15,"+",12],[18,"+",11],[17,"+",14],[16,"+",15],[19,"+",13],[21,"+",12],[22,"+",14],[23,"+",11],[24,"+",13],[25,"+",15]]},
  {id:16,name:"Bigger Gaps",desc:"Subtraction to 40",q:[[25,"-",12],[28,"-",13],[30,"-",14],[32,"-",15],[35,"-",17],[34,"-",16],[36,"-",18],[38,"-",19],[40,"-",15],[33,"-",14]]},
  {id:17,name:"Add/Sub Mix 1",desc:"Mixed operations",q:[[14,"+",17],[35,"-",18],[16,"+",19],[32,"-",14],[23,"+",15],[40,"-",22],[18,"+",18],[29,"-",13],[27,"+",12],[31,"-",16]]},
  {id:18,name:"Round Numbers",desc:"Work with tens",q:[[20,"+",30],[50,"-",20],[30,"+",25],[60,"-",15],[40,"+",18],[70,"-",25],[35,"+",35],[80,"-",30],[45,"+",25],[90,"-",45]]},
  {id:19,name:"Speed Mix 20s",desc:"Quick mixed within 40",q:[[19,"+",14],[33,"-",17],[25,"+",16],[41,"-",23],[18,"+",19],[37,"-",19],[26,"+",14],[28,"-",15],[17,"+",23],[40,"-",18]]},
  {id:20,name:"Level 20 Check",desc:"Review add/sub",q:[[24,"+",18],[45,"-",27],[33,"+",19],[52,"-",28],[29,"+",29],[48,"-",19],[37,"+",16],[60,"-",34],[28,"+",25],[43,"-",17]]},
  {id:21,name:"Times 2",desc:"Multiplication by 2",q:[[2,"*",1],[2,"*",2],[2,"*",3],[2,"*",4],[2,"*",5],[2,"*",6],[2,"*",7],[2,"*",8],[2,"*",9],[2,"*",10]]},
  {id:22,name:"Times 3",desc:"Multiplication by 3",q:[[3,"*",1],[3,"*",2],[3,"*",3],[3,"*",4],[3,"*",5],[3,"*",6],[3,"*",7],[3,"*",8],[3,"*",9],[3,"*",10]]},
  {id:23,name:"Times 4",desc:"Multiplication by 4",q:[[4,"*",1],[4,"*",2],[4,"*",3],[4,"*",4],[4,"*",5],[4,"*",6],[4,"*",7],[4,"*",8],[4,"*",9],[4,"*",10]]},
  {id:24,name:"Times 5",desc:"Multiplication by 5",q:[[5,"*",1],[5,"*",2],[5,"*",3],[5,"*",4],[5,"*",5],[5,"*",6],[5,"*",7],[5,"*",8],[5,"*",9],[5,"*",10]]},
  {id:25,name:"2-5 Mix",desc:"Multiply 2 to 5",q:[[2,"*",7],[3,"*",8],[4,"*",6],[5,"*",7],[3,"*",9],[4,"*",8],[2,"*",9],[5,"*",6],[4,"*",7],[3,"*",6]]},
  {id:26,name:"Times 6",desc:"Multiplication by 6",q:[[6,"*",2],[6,"*",3],[6,"*",4],[6,"*",5],[6,"*",6],[6,"*",7],[6,"*",8],[6,"*",9],[6,"*",10],[6,"*",1]]},
  {id:27,name:"Times 7",desc:"Multiplication by 7",q:[[7,"*",2],[7,"*",3],[7,"*",4],[7,"*",5],[7,"*",6],[7,"*",7],[7,"*",8],[7,"*",9],[7,"*",10],[7,"*",1]]},
  {id:28,name:"Times 8",desc:"Multiplication by 8",q:[[8,"*",2],[8,"*",3],[8,"*",4],[8,"*",5],[8,"*",6],[8,"*",7],[8,"*",8],[8,"*",9],[8,"*",10],[8,"*",1]]},
  {id:29,name:"Times 9",desc:"Multiplication by 9",q:[[9,"*",2],[9,"*",3],[9,"*",4],[9,"*",5],[9,"*",6],[9,"*",7],[9,"*",8],[9,"*",9],[9,"*",10],[9,"*",1]]},
  {id:30,name:"Level 30 Check",desc:"Multiplication review",q:[[3,"*",7],[6,"*",8],[4,"*",9],[7,"*",7],[8,"*",6],[9,"*",5],[5,"*",8],[7,"*",9],[6,"*",6],[8,"*",9]]},
  {id:31,name:"Times 10 & 11",desc:"Easy tens and elevens",q:[[10,"*",3],[10,"*",7],[11,"*",2],[11,"*",4],[10,"*",9],[11,"*",5],[11,"*",6],[10,"*",8],[11,"*",7],[11,"*",9]]},
  {id:32,name:"Times 12",desc:"Multiplication by 12",q:[[12,"*",2],[12,"*",3],[12,"*",4],[12,"*",5],[12,"*",6],[12,"*",7],[12,"*",8],[12,"*",9],[12,"*",10],[12,"*",11]]},
  {id:33,name:"Mul Mix 6-12",desc:"Mixed multiplication",q:[[6,"*",7],[8,"*",7],[9,"*",6],[7,"*",8],[12,"*",4],[11,"*",6],[9,"*",8],[12,"*",7],[11,"*",8],[12,"*",9]]},
  {id:34,name:"Add/Sub Bigger",desc:"Larger add/sub",q:[[35,"+",27],[64,"-",28],[48,"+",36],[73,"-",29],[57,"+",25],[81,"-",34],[46,"+",39],[92,"-",47],[68,"+",24],[75,"-",38]]},
  {id:35,name:"Mul + Add",desc:"Multiply and add/sub",q:[[4,"*",6],[7,"*",3],[8,"*",5],[9,"*",4],[23,"+",19],[56,"-",28],[6,"*",7],[8,"*",8],[45,"+",37],[72,"-",35]]},
  {id:36,name:"Triple Mix",desc:"Add, subtract, multiply",q:[[7,"*",6],[38,"+",27],[63,"-",25],[9,"*",7],[54,"+",29],[81,"-",46],[8,"*",4],[47,"+",38],[70,"-",33],[6,"*",9]]},
  {id:37,name:"Bigger Products",desc:"Two-digit friendly products",q:[[3,"*",12],[4,"*",15],[5,"*",13],[6,"*",12],[7,"*",11],[8,"*",12],[9,"*",11],[4,"*",18],[5,"*",16],[6,"*",15]]},
  {id:38,name:"Subtraction Sprint",desc:"Bigger subtraction",q:[[100,"-",23],[84,"-",37],[91,"-",46],[76,"-",29],[88,"-",39],[95,"-",48],[73,"-",27],[82,"-",35],[90,"-",54],[67,"-",28]]},
  {id:39,name:"Addition Sprint",desc:"Bigger addition",q:[[27,"+",36],[45,"+",28],[39,"+",47],[56,"+",18],[68,"+",27],[34,"+",59],[73,"+",19],[48,"+",36],[57,"+",38],[66,"+",27]]},
  {id:40,name:"Level 40 Check",desc:"Mixed review",q:[[8,"*",7],[56,"+",29],[93,"-",47],[9,"*",6],[38,"+",45],[71,"-",36],[12,"*",5],[67,"+",28],[84,"-",39],[7,"*",12]]},
  {id:41,name:"Divide by 2",desc:"Division by 2",q:[[4,"/",2],[6,"/",2],[8,"/",2],[10,"/",2],[12,"/",2],[14,"/",2],[16,"/",2],[18,"/",2],[20,"/",2],[24,"/",2]]},
  {id:42,name:"Divide by 3",desc:"Division by 3",q:[[6,"/",3],[9,"/",3],[12,"/",3],[15,"/",3],[18,"/",3],[21,"/",3],[24,"/",3],[27,"/",3],[30,"/",3],[33,"/",3]]},
  {id:43,name:"Divide by 4",desc:"Division by 4",q:[[8,"/",4],[12,"/",4],[16,"/",4],[20,"/",4],[24,"/",4],[28,"/",4],[32,"/",4],[36,"/",4],[40,"/",4],[44,"/",4]]},
  {id:44,name:"Divide by 5",desc:"Division by 5",q:[[10,"/",5],[15,"/",5],[20,"/",5],[25,"/",5],[30,"/",5],[35,"/",5],[40,"/",5],[45,"/",5],[50,"/",5],[60,"/",5]]},
  {id:45,name:"Div 2-5 Mix",desc:"Mixed division 2-5",q:[[18,"/",2],[21,"/",3],[32,"/",4],[45,"/",5],[16,"/",4],[27,"/",3],[35,"/",5],[24,"/",2],[28,"/",4],[30,"/",5]]},
  {id:46,name:"Divide by 6",desc:"Division by 6",q:[[12,"/",6],[18,"/",6],[24,"/",6],[30,"/",6],[36,"/",6],[42,"/",6],[48,"/",6],[54,"/",6],[60,"/",6],[66,"/",6]]},
  {id:47,name:"Divide by 7",desc:"Division by 7",q:[[14,"/",7],[21,"/",7],[28,"/",7],[35,"/",7],[42,"/",7],[49,"/",7],[56,"/",7],[63,"/",7],[70,"/",7],[77,"/",7]]},
  {id:48,name:"Divide by 8",desc:"Division by 8",q:[[16,"/",8],[24,"/",8],[32,"/",8],[40,"/",8],[48,"/",8],[56,"/",8],[64,"/",8],[72,"/",8],[80,"/",8],[88,"/",8]]},
  {id:49,name:"Divide by 9",desc:"Division by 9",q:[[18,"/",9],[27,"/",9],[36,"/",9],[45,"/",9],[54,"/",9],[63,"/",9],[72,"/",9],[81,"/",9],[90,"/",9],[99,"/",9]]},
  {id:50,name:"Level 50 Milestone",desc:"Division review",q:[[24,"/",6],[35,"/",7],[48,"/",8],[54,"/",9],[42,"/",6],[56,"/",7],[72,"/",8],[63,"/",9],[36,"/",4],[45,"/",5]]},
  {id:51,name:"Mul/Div Pair",desc:"Multiplication and division",q:[[6,"*",7],[42,"/",6],[8,"*",9],[72,"/",8],[7,"*",8],[56,"/",7],[9,"*",9],[81,"/",9],[6,"*",8],[48,"/",6]]},
  {id:52,name:"All Four Easy",desc:"All operations easy mix",q:[[25,"+",17],[48,"-",19],[6,"*",4],[36,"/",6],[33,"+",28],[52,"-",27],[7,"*",5],[35,"/",7],[44,"+",18],[61,"-",24]]},
  {id:53,name:"All Four Mix",desc:"All operations mix",q:[[47,"+",36],[83,"-",45],[8,"*",7],[63,"/",9],[58,"+",27],[74,"-",38],[9,"*",6],[48,"/",8],[39,"+",46],[91,"-",53]]},
  {id:54,name:"Bigger Division",desc:"Larger division facts",q:[[84,"/",7],[96,"/",8],[108,"/",9],[72,"/",6],[66,"/",6],[88,"/",8],[91,"/",7],[99,"/",9],[96,"/",12],[84,"/",12]]},
  {id:55,name:"Three-Step Mind",desc:"Mixed medium",q:[[15,"*",4],[60,"/",5],[37,"+",48],[95,"-",57],[12,"*",6],[72,"/",6],[29,"+",56],[88,"-",39],[14,"*",5],[70,"/",7]]},
  {id:56,name:"Tens and Products",desc:"Round tens with multiply",q:[[20,"*",3],[30,"*",2],[40,"*",2],[25,"*",4],[15,"*",6],[50,"+",35],[90,"-",45],[12,"*",8],[96,"/",8],[60,"/",12]]},
  {id:57,name:"Smart Subtract",desc:"Subtraction across tens",q:[[100,"-",37],[120,"-",45],[110,"-",68],[130,"-",54],[105,"-",29],[115,"-",47],[140,"-",63],[125,"-",58],[150,"-",76],[135,"-",69]]},
  {id:58,name:"Smart Add",desc:"Addition across tens",q:[[67,"+",58],[74,"+",39],[86,"+",47],[95,"+",38],[59,"+",67],[78,"+",56],[69,"+",74],[88,"+",45],[93,"+",59],[77,"+",68]]},
  {id:59,name:"Mixed Challenge 1",desc:"Harder mixed",q:[[13,"*",6],[78,"/",6],[68,"+",57],[134,"-",59],[14,"*",7],[98,"/",7],[76,"+",48],[123,"-",67],[15,"*",8],[120,"/",8]]},
  {id:60,name:"Level 60 Check",desc:"All operations review",q:[[9,"*",8],[72,"/",9],[87,"+",65],[143,"-",76],[12,"*",7],[84,"/",7],[96,"+",57],[152,"-",88],[11,"*",9],[99,"/",11]]},
  {id:61,name:"Products 11-15",desc:"Multiply 11 to 15",q:[[11,"*",3],[12,"*",4],[13,"*",3],[14,"*",3],[15,"*",3],[11,"*",7],[12,"*",6],[13,"*",5],[14,"*",4],[15,"*",5]]},
  {id:62,name:"Products 13-15",desc:"Harder products",q:[[13,"*",6],[14,"*",5],[15,"*",6],[13,"*",7],[14,"*",6],[15,"*",7],[13,"*",4],[14,"*",7],[15,"*",4],[13,"*",8]]},
  {id:63,name:"Divide 11-15",desc:"Division with 11-15",q:[[33,"/",11],[48,"/",12],[39,"/",13],[42,"/",14],[45,"/",15],[77,"/",11],[84,"/",12],[65,"/",13],[70,"/",14],[75,"/",15]]},
  {id:64,name:"Hundreds Add",desc:"Addition into hundreds",q:[[125,"+",48],[137,"+",56],[148,"+",37],[156,"+",29],[164,"+",58],[173,"+",49],[182,"+",67],[195,"+",38],[209,"+",46],[218,"+",57]]},
  {id:65,name:"Hundreds Sub",desc:"Subtraction in hundreds",q:[[150,"-",67],[163,"-",48],[175,"-",89],[182,"-",56],[194,"-",78],[205,"-",69],[213,"-",87],[228,"-",59],[241,"-",76],[236,"-",98]]},
  {id:66,name:"Mixed 60s",desc:"Mixed with hundreds",q:[[16,"*",5],[80,"/",5],[145,"+",78],[223,"-",96],[17,"*",4],[68,"/",4],[168,"+",57],[234,"-",87],[18,"*",5],[90,"/",6]]},
  {id:67,name:"Times Tables 13",desc:"Multiplication by 13",q:[[13,"*",2],[13,"*",3],[13,"*",4],[13,"*",5],[13,"*",6],[13,"*",7],[13,"*",8],[13,"*",9],[13,"*",10],[13,"*",11]]},
  {id:68,name:"Times Tables 14",desc:"Multiplication by 14",q:[[14,"*",2],[14,"*",3],[14,"*",4],[14,"*",5],[14,"*",6],[14,"*",7],[14,"*",8],[14,"*",9],[14,"*",10],[14,"*",11]]},
  {id:69,name:"Times Tables 15",desc:"Multiplication by 15",q:[[15,"*",2],[15,"*",3],[15,"*",4],[15,"*",5],[15,"*",6],[15,"*",7],[15,"*",8],[15,"*",9],[15,"*",10],[15,"*",11]]},
  {id:70,name:"Level 70 Check",desc:"Review 61-69",q:[[14,"*",7],[98,"/",14],[167,"+",85],[252,"-",126],[13,"*",9],[117,"/",13],[189,"+",76],[265,"-",138],[15,"*",8],[120,"/",15]]},
  {id:71,name:"Big Add",desc:"Bigger additions",q:[[234,"+",128],[345,"+",217],[456,"+",138],[267,"+",329],[389,"+",156],[478,"+",245],[563,"+",129],[618,"+",274],[427,"+",386],[539,"+",248]]},
  {id:72,name:"Big Sub",desc:"Bigger subtractions",q:[[456,"-",128],[583,"-",247],[672,"-",358],[491,"-",165],[735,"-",289],[804,"-",376],[628,"-",259],[917,"-",468],[753,"-",327],[642,"-",218]]},
  {id:73,name:"Big Mul",desc:"Larger multiplication",q:[[16,"*",6],[17,"*",5],[18,"*",6],[19,"*",5],[16,"*",8],[17,"*",7],[18,"*",7],[19,"*",6],[16,"*",9],[17,"*",8]]},
  {id:74,name:"Big Div",desc:"Larger division",q:[[96,"/",16],[85,"/",17],[108,"/",18],[95,"/",19],[128,"/",16],[119,"/",17],[126,"/",18],[114,"/",19],[144,"/",16],[136,"/",17]]},
  {id:75,name:"Mixed 70s",desc:"Mixed large operations",q:[[245,"+",167],[412,"-",185],[16,"*",7],[112,"/",16],[358,"+",246],[604,"-",278],[18,"*",8],[144,"/",18],[427,"+",358],[785,"-",369]]},
  {id:76,name:"Times 16-19",desc:"Multiplication 16-19",q:[[16,"*",4],[17,"*",4],[18,"*",4],[19,"*",4],[16,"*",7],[17,"*",6],[18,"*",5],[19,"*",5],[16,"*",9],[17,"*",9]]},
  {id:77,name:"Divide 16-19",desc:"Division 16-19",q:[[64,"/",16],[68,"/",17],[72,"/",18],[76,"/",19],[112,"/",16],[102,"/",17],[90,"/",18],[95,"/",19],[144,"/",16],[153,"/",17]]},
  {id:78,name:"Add/Sub 700s",desc:"Addition and subtraction",q:[[345,"+",278],[623,"-",347],[458,"+",367],[781,"-",394],[569,"+",284],[845,"-",468],[637,"+",295],[912,"-",476],[486,"+",379],[734,"-",358]]},
  {id:79,name:"Mul/Div Mix",desc:"Multiply and divide mix",q:[[18,"*",9],[162,"/",18],[17,"*",8],[136,"/",17],[19,"*",7],[133,"/",19],[16,"*",9],[144,"/",16],[15,"*",12],[180,"/",15]]},
  {id:80,name:"Level 80 Check",desc:"Review 71-79",q:[[478,"+",356],[834,"-",457],[19,"*",8],[152,"/",19],[567,"+",289],[856,"-",378],[17,"*",9],[153,"/",17],[694,"+",258],[952,"-",476]]},
  {id:81,name:"Speed Add",desc:"Fast addition",q:[[123,"+",456],[234,"+",345],[345,"+",234],[456,"+",123],[567,"+",212],[321,"+",478],[654,"+",135],[432,"+",267],[543,"+",356],[615,"+",284]]},
  {id:82,name:"Speed Sub",desc:"Fast subtraction",q:[[579,"-",123],[689,"-",234],[798,"-",345],[867,"-",456],[756,"-",234],[645,"-",312],[934,"-",523],[823,"-",412],[712,"-",301],[901,"-",490]]},
  {id:83,name:"Times 20s",desc:"Multiplication with 20s",q:[[20,"*",6],[20,"*",7],[20,"*",8],[20,"*",9],[25,"*",4],[25,"*",6],[24,"*",5],[22,"*",6],[23,"*",5],[21,"*",8]]},
  {id:84,name:"Divide 20s",desc:"Division with 20s",q:[[120,"/",20],[140,"/",20],[160,"/",20],[180,"/",20],[100,"/",25],[150,"/",25],[120,"/",24],[132,"/",22],[115,"/",23],[168,"/",21]]},
  {id:85,name:"Big Mixed 1",desc:"Large mixed operations",q:[[345,"+",678],[1023,"-",456],[24,"*",6],[144,"/",24],[567,"+",289],[834,"-",367],[23,"*",7],[161,"/",23],[789,"+",156],[945,"-",478]]},
  {id:86,name:"Big Mixed 2",desc:"Large mixed operations",q:[[428,"+",395],[911,"-",487],[26,"*",5],[130,"/",26],[639,"+",284],[923,"-",568],[27,"*",4],[108,"/",27],[756,"+",189],[864,"-",397]]},
  {id:87,name:"Big Mixed 3",desc:"Large mixed operations",q:[[512,"+",389],[1005,"-",628],[28,"*",5],[140,"/",28],[673,"+",258],[941,"-",473],[29,"*",4],[116,"/",29],[847,"+",168],[915,"-",489]]},
  {id:88,name:"Times 25",desc:"Multiplication by 25",q:[[25,"*",2],[25,"*",3],[25,"*",4],[25,"*",5],[25,"*",6],[25,"*",7],[25,"*",8],[25,"*",9],[25,"*",10],[25,"*",12]]},
  {id:89,name:"Hundreds Mix",desc:"Add/sub in high hundreds",q:[[678,"+",234],[912,"-",345],[567,"+",389],[856,"-",478],[745,"+",198],[934,"-",567],[689,"+",275],[823,"-",356],[798,"+",167],[901,"-",444]]},
  {id:90,name:"Level 90 Check",desc:"Review 81-89",q:[[456,"+",378],[834,"-",459],[25,"*",8],[200,"/",25],[693,"+",247],[940,"-",385],[24,"*",9],[216,"/",24],[587,"+",368],[955,"-",487]]},
  {id:91,name:"Master Mix 1",desc:"All operations, larger numbers",q:[[368,"+",457],[825,"-",368],[16,"*",12],[192,"/",16],[479,"+",286],[763,"-",295],[18,"*",11],[198,"/",18],[594,"+",378],[972,"-",486]]},
  {id:92,name:"Master Mix 2",desc:"All operations, larger numbers",q:[[587,"+",346],[914,"-",527],[17,"*",12],[204,"/",17],[468,"+",395],[851,"-",364],[19,"*",9],[171,"/",19],[675,"+",289],[964,"-",578]]},
  {id:93,name:"Master Mix 3",desc:"All operations, larger numbers",q:[[729,"+",184],[913,"-",436],[14,"*",15],[210,"/",14],[658,"+",275],[842,"-",357],[13,"*",16],[208,"/",13],[746,"+",189],[935,"-",468]]},
  {id:94,name:"Master Mix 4",desc:"All operations, larger numbers",q:[[836,"+",157],[924,"-",368],[15,"*",16],[240,"/",15],[567,"+",398],[873,"-",486],[12,"*",18],[216,"/",12],[684,"+",279],[963,"-",587]]},
  {id:95,name:"Master Mix 5",desc:"All operations, larger numbers",q:[[918,"+",76],[1007,"-",529],[16,"*",15],[240,"/",16],[759,"+",184],[862,"-",395],[18,"*",13],[234,"/",18],[647,"+",298],[951,"-",476]]},
  {id:96,name:"Speed Master",desc:"Quick mixed mastery",q:[[275,"+",486],[761,"-",284],[9,"*",14],[126,"/",9],[398,"+",567],[965,"-",478],[8,"*",16],[128,"/",8],[684,"+",259],[943,"-",367]]},
  {id:97,name:"Brain Stretch",desc:"Tricky mixed",q:[[487,"+",368],[855,"-",389],[17,"*",11],[187,"/",17],[596,"+",347],[943,"-",458],[19,"*",8],[152,"/",19],[738,"+",196],[934,"-",569]]},
  {id:98,name:"Mental Math Pro",desc:"Mental math mix",q:[[625,"+",275],[900,"-",425],[25,"*",7],[175,"/",25],[348,"+",562],[910,"-",463],[24,"*",7],[168,"/",24],[739,"+",185],[924,"-",387]]},
  {id:99,name:"Grand Mix",desc:"Grand mixed review",q:[[999,"+",1],[1000,"-",1],[20,"*",15],[300,"/",20],[456,"+",544],[1000,"-",456],[25,"*",16],[400,"/",25],[789,"+",211],[1000,"-",789]]},
  {id:100,name:"Level 100 Finale",desc:"Final mastery challenge",q:[[375,"+",625],[1000,"-",375],[18,"*",15],[270,"/",18],[648,"+",352],[1000,"-",648],[16,"*",16],[256,"/",16],[864,"+",136],[1000,"-",864]]}
];

const LEVELS = LEVEL_SPECS.map((lvl) => ({
    id: lvl.id,
    name: lvl.name,
    desc: lvl.desc,
    questions: lvl.q.map(materializeQuestion),
}));

function makeQuestionFromSpec(spec, rng) {
    const q = materializeQuestion(spec);
    // shuffle options deterministically when rng provided
    if (rng) q.options = shuffle(q.options, rng);
    return q;
}

/* Endless generator for level 101+: deterministic/seeded from level number. */
function generateEndlessLevel(levelNum) {
    const n = Math.max(101, levelNum | 0);
    const rng = mulberry32((n * 1103515245 + 12345) >>> 0);
    const tier = Math.min(8, Math.floor((n - 101) / 10)); // grows slowly
    const specs = [];
    for (let i = 0; i < TARGET; i++) {
        const roll = rng();
        let spec;
        if (tier <= 1) {
            // mixed add/sub/mul/div medium
            const kind = i % 4;
            if (kind === 0) spec = [rnd(20 + tier * 20, 120 + tier * 30, rng), '+', rnd(15 + tier * 10, 90 + tier * 20, rng)];
            else if (kind === 1) { const a = rnd(60 + tier * 20, 180 + tier * 30, rng); const b = rnd(15, a - 5, rng); spec = [a, '-', b]; }
            else if (kind === 2) spec = [rnd(6, 12 + tier, rng), '*', rnd(3, 9 + Math.min(3, tier), rng)];
            else { const b = rnd(3, 9 + tier, rng); const ans = rnd(4, 12 + tier, rng); spec = [b * ans, '/', b]; }
        } else if (tier <= 4) {
            const kind = i % 4;
            if (kind === 0) spec = [rnd(100, 500 + tier * 40, rng), '+', rnd(50, 350 + tier * 30, rng)];
            else if (kind === 1) { const a = rnd(200, 700 + tier * 40, rng); const b = rnd(50, a - 20, rng); spec = [a, '-', b]; }
            else if (kind === 2) spec = [rnd(12, 20 + tier, rng), '*', rnd(4, 12, rng)];
            else { const b = rnd(6, 15 + tier, rng); const ans = rnd(6, 20 + tier, rng); spec = [b * ans, '/', b]; }
        } else {
            const kind = i % 4;
            if (kind === 0) spec = [rnd(250, 900, rng), '+', rnd(120, 700, rng)];
            else if (kind === 1) { const a = rnd(400, 1200, rng); const b = rnd(100, a - 30, rng); spec = [a, '-', b]; }
            else if (kind === 2) spec = [rnd(15, 30, rng), '*', rnd(5, 15, rng)];
            else { const b = rnd(8, 25, rng); const ans = rnd(8, 30, rng); spec = [b * ans, '/', b]; }
        }
        // small deterministic variation so packs differ
        if (roll < 0.08 && spec[1] !== '/') { spec = [spec[0] + 1, spec[1], spec[2]]; }
        specs.push(spec);
    }
    const questions = specs.map((s) => {
        const q = materializeQuestion(s);
        q.options = shuffle(q.options, rng); // deterministic shuffle
        return q;
    });
    return { id: n, name: "Endless " + n, desc: "Generated challenge level " + n, questions, endless: true };
}

function getLevelDef(levelNum) {
    const n = Math.max(1, levelNum | 0);
    if (n <= LEVELS.length) return LEVELS[n - 1];
    return generateEndlessLevel(n);
}

/* Legacy single-question generator kept for compatibility/testing. */
function makeQuestion(i, rng = Math.random) {
    const lvl = Math.min(4, Math.floor(i / 3));
    let a, b, op;
    if (lvl === 0) { op = '+'; a = rnd(2, 9, rng); b = rnd(2, 9, rng); }
    else if (lvl === 1) { op = '-'; a = rnd(6, 15, rng); b = rnd(2, 5, rng); }
    else if (lvl === 2) { op = '*'; a = rnd(2, 9, rng); b = rnd(2, 6, rng); }
    else if (lvl === 3) { op = '+'; a = rnd(12, 40, rng); b = rnd(12, 40, rng); }
    else { const bb = rnd(2, 9, rng); const ans = rnd(2, 9, rng); a = bb * ans; b = bb; op = '/'; }
    return materializeQuestion([a, op, b]);
}

function loadCampaign() {
    try {
        // clear legacy keys so old random/progress cannot leak
        for (const k of LEGACY_KEYS) { try { localStorage.removeItem(k); } catch (_) {} }
        const raw = localStorage.getItem(CAMPAIGN_KEY);
        if (!raw) return { version: 1, unlocked: 1, completed: 0 };
        const data = JSON.parse(raw);
        if (!data || data.version !== 1) return { version: 1, unlocked: 1, completed: 0 };
        const unlocked = Math.max(1, Math.min(100000, data.unlocked | 0));
        const completed = Math.max(0, Math.min(100000, data.completed | 0));
        return { version: 1, unlocked, completed };
    } catch (_) {
        return { version: 1, unlocked: 1, completed: 0 };
    }
}
function saveCampaign(state) {
    try {
        localStorage.setItem(CAMPAIGN_KEY, JSON.stringify({
            version: 1,
            unlocked: Math.max(1, state.unlocked | 0),
            completed: Math.max(0, state.completed | 0),
        }));
    } catch (_) { /* storage may be unavailable */ }
}

export const _test = { TARGET, LIVES, TIME_LIMIT, CAMPAIGN_KEY, LEVELS, getLevelDef, generateEndlessLevel, materializeQuestion, makeQuestion, loadCampaign, saveCampaign };

export function mount(root, context = {}) {
  ensureGameStyle(((typeof META!=="undefined"&&META.id)||"math-challenge"), GAME_CSS);
    const { onExit = () => {} } = context;
    const $ = (s) => root.querySelector(s);

    /* "How to play" selalu tampil lebih dulu saat game dibuka. */
    let helpOpen = true;

    /* campaign progress (versioned; legacy keys cleared on load) */
    let campaign = loadCampaign();
    let levelNum = campaign.unlocked || 1;
    let levelDef = getLevelDef(levelNum);
    let pack = levelDef.questions;

    /* ---------------- shell (UI kit) ---------------- */
    const ui = createGameShell(root, {
      prefix: "mch",
      category: context.category || META.category,
      hud: { keys: { round: "level" }, values: { level: levelNum, score: 0, lives: LIVES, time: TIME_LIMIT } },
      info: [
        { raw: '<span class="gui-chip">STATUS <b data-hud="status">Ready</b></span>' },
        { raw: '<span class="gui-chip">PACK <b data-hud="levelname">Level 1</b></span>' },
        { raw: '<span class="gui-chip">SOLVED <b data-hud="solved">0</b>/' + TARGET + '</span>' },
      ],
      board: {
        type: "builder",
        build(board, { mk }) {
          const wrap = mk("div", { class: "mch-wrap" }, board);
          const timer = mk("div", { class: "mch-timer" }, wrap);
          mk("div", { class: "mch-timer-fill", "data-el": "timer" }, timer);
          mk("div", { class: "mch-question", "data-el": "q", text: "Ready?" }, wrap);
          mk("div", { class: "mch-feedback", "data-el": "fb" }, wrap);
          mk("div", { class: "mch-opts", "data-el": "opts" }, wrap);
          return {};
        },
      },
      overlays: {
        start: {
          title: "Math Challenge",
          paragraphs: [
            '<span data-el="startInfo">100 handcrafted arithmetic levels, then endless challenges from level 101+. Each level is a 10-question pack with 3 lives and 10 seconds per question.</span>',
          ],
          primary: "Start level", primaryAction: "start",
        },
        over: {
          title: '<span data-el="ovTitle">Game over</span>',
          body: '<p data-el="ovReason"></p>',
          primary: "Next level", primaryAction: "start",
        },
        pause: { title: "Paused", primary: "Resume", primaryAction: "resume" },
        cheat: {
          title: "Cheats",
          closeLabel: "Close", closeAction: "cheat-close",
          cardActions: [
            { key: "cheatact", value: "reveal", label: "Reveal answer" },
            { key: "cheatact", value: "time", label: "+10 seconds on this question" },
            { key: "cheatact", value: "solve", label: "Auto-answer this question" },
          ],
          note: "Practice helpers. Using them marks the run as assisted.",
        },
        help: {
          title: "How to play",
          closeLabel: "Close", closeAction: "help-close",
          sections: [
            { title: "Desktop", items: [
              'Click an answer or press <span class="gui-kbd">1</span>-<span class="gui-kbd">4</span> to answer.',
              '<span class="gui-kbd">H</span> help · <span class="gui-kbd">C</span> cheats · <span class="gui-kbd">P</span> pause · <span class="gui-kbd">R</span> restart.',
              '<span class="gui-kbd">Space</span> / <span class="gui-kbd">Enter</span> starts or continues; <span class="gui-kbd">Esc</span> closes a panel.',
            ] },
            { title: "Mobile", items: [
              "Tap one of the four answer tiles before the timer runs out.",
              "Use the icon buttons in the HUD for help, cheats, pause, restart and exit.",
            ] },
            { title: "Rules", items: [
              "Each level is a curated 10-question arithmetic pack. Solve all " + TARGET + " to clear the level.",
              "You get " + TIME_LIMIT + " seconds per question and " + LIVES + " lives per level.",
              "Levels 1-100 are handcrafted with gradual difficulty. Level 101+ is endless generated challenges.",
              "Faster correct answers earn a bigger speed bonus. Progress is saved per campaign level.",
            ] },
          ],
          note: "Press H to reopen this guide",
          primary: "Got it", primaryAction: "help-close",
        },
      },
    });

    /* UI-kit alias: tombol standar & aksi cheat memakai data-act lama. */
    root.querySelectorAll("[data-ui-action]").forEach((b) => { b.dataset.act = b.dataset.uiAction; });
    root.querySelectorAll("[data-cheatact]").forEach((b) => { b.dataset.cheatAct = b.dataset.cheatact; });

    /* ---------------- refs ---------------- */
    const qEl = $('[data-el="q"]'),
        fbEl = $('[data-el="fb"]'),
        optsEl = $('[data-el="opts"]'),
        timerEl = $('[data-el="timer"]');
    const hud = {
        status: $('[data-hud="status"]'),
        level: $('[data-hud="level"]'),
        levelname: $('[data-hud="levelname"]'),
        solved: $('[data-hud="solved"]'),
        score: $('[data-hud="score"]'),
        lives: $('[data-hud="lives"]'),
        time: $('[data-hud="time"]'),
    };
    const ov = {
        start: $('[data-ov="start"]'),
        over: $('[data-ov="over"]'),
        pause: $('[data-ov="pause"]'),
        cheat: $('[data-ov="cheat"]'),
        help: $('[data-ov="help"]'),
    };
    const ovTitle = $('[data-el="ovTitle"]'),
        ovReason = $('[data-el="ovReason"]'),
        startInfo = $('[data-el="startInfo"]');
    const pauseBtn = $('[data-pause]');
    const startBtn = ov.start ? ov.start.querySelector('[data-act="start"]') : null;
    const overBtn = ov.over ? ov.over.querySelector('[data-act="start"]') : null;

    /* ---------------- state ---------------- */
    let destroyed = false,
        started = false,
        over = false;
    let idx = 0,
        solved = 0,
        lives = LIVES,
        score = 0;
    let q = null,
        lock = false,
        tLeft = TIME_LIMIT;
    let paused = false,
        cheatsOpen = false;
    let deadline = 0,          /* performance.now() timestamp for the question timer */
        nextAt = 0,            /* performance.now() timestamp for the pending step   */
        pendingAction = null,
        tickId = null;
    let frozen = false,
        frozenAt = 0;
    let wonLast = false;

    const blocked = () => paused || helpOpen || cheatsOpen;

    function stopTick() {
        if (tickId) {
            clearInterval(tickId);
            tickId = null;
        }
    }
    function startTick() {
        stopTick();
        if (!destroyed && started && !over && !blocked())
            tickId = setInterval(tick, 100);
    }
    function schedule(fn, ms) {
        pendingAction = fn;
        nextAt = performance.now() + ms;
        startTick();
    }
    function applyFreeze() {
        if (blocked() && !frozen) {
            frozen = true;
            frozenAt = performance.now();
            stopTick();
        } else if (!blocked() && frozen) {
            const shift = performance.now() - frozenAt;
            if (deadline) deadline += shift;
            if (nextAt) nextAt += shift;
            frozen = false;
            startTick();
        }
    }

    function setStartInfo() {
        const d = getLevelDef(levelNum);
        if (startInfo) startInfo.textContent = "Level " + d.id + " — " + d.name + ": " + d.desc + ". Solve " + TARGET + " questions with " + LIVES + " lives. " + (d.id > 100 ? "Endless generated challenge." : "100 handcrafted levels, then endless from 101+.");
        if (startBtn) startBtn.textContent = "Start level " + d.id;
    }
    function updateHud() {
        hud.solved.textContent = String(solved);
        hud.lives.textContent = String(lives);
        hud.score.textContent = String(score);
        hud.level.textContent = String(levelNum);
        if (hud.levelname) hud.levelname.textContent = (levelNum > 100 ? "Endless " : "Lv ") + levelNum;
    }
    function setTimer() {
        const pct = Math.max(0, (tLeft / TIME_LIMIT) * 100);
        timerEl.style.width = pct + "%";
        timerEl.className =
            "mch-timer-fill" +
            (tLeft <= 3 ? " danger" : tLeft <= 6 ? " warn" : "");
        hud.time.textContent = String(tLeft);
    }
    function syncUI() {
        applyFreeze();
        ov.start.hidden = started || blocked();
        ov.over.hidden = !over || blocked();
        ov.pause.hidden = !paused || helpOpen || cheatsOpen;
        ov.cheat.hidden = !cheatsOpen || helpOpen;
        ov.help.hidden = !helpOpen;
        hud.status.textContent = helpOpen ? "Help"
            : cheatsOpen ? "Cheats"
                : paused ? "Paused"
                    : over ? (wonLast ? "Cleared" : "Lost")
                        : started ? "Playing" : "Ready";
        const label = paused ? "Resume" : "Pause";
        ui.setButton("pause", { label, icon: paused ? "play" : "pause" });
        pauseBtn.setAttribute("aria-label", label);
        pauseBtn.setAttribute("title", label + " (P)");
        root.querySelectorAll("[data-cheatact]").forEach((b) => { b.disabled = !started || over; });
        setStartInfo();
    }

    /* ---------------- flow ---------------- */
    function tick() {
        if (destroyed || !started || over || blocked()) return;
        const now = performance.now();
        if (pendingAction) {
            if (now >= nextAt) {
                const fn = pendingAction;
                pendingAction = null;
                fn();
            }
            return;
        }
        if (lock) return;
        tLeft = Math.max(0, Math.ceil((deadline - now) / 1000));
        setTimer();
        if (now >= deadline) answer(-1);
    }

    function nextQuestion() {
        if (over || destroyed) return;
        lock = false;
        pendingAction = null;
        q = pack[idx];
        if (!q) { win(); return; }
        qEl.textContent = q.text;
        fbEl.textContent = "";
        fbEl.className = "mch-feedback";
        optsEl.innerHTML = "";
        q.options.forEach((o, i) => {
            const b = document.createElement("button");
            b.type = "button";
            b.className = "mch-opt";
            b.dataset.i = String(i);
            b.dataset.v = String(o);
            b.textContent = String(o);
            optsEl.appendChild(b);
        });
        tLeft = TIME_LIMIT;
        setTimer();
        updateHud();
        deadline = performance.now() + TIME_LIMIT * 1000;
        startTick();
        syncUI();
    }

    function answer(i) {
        if (lock || over || !started || blocked() || destroyed) return;
        lock = true;
        stopTick();
        pendingAction = null;
        const btns = Array.from(optsEl.children);
        const correctIdx = q.options.indexOf(q.answer);
        btns.forEach((b) => (b.disabled = true));
        if (i >= 0)
            btns[i].classList.add(
                q.options[i] === q.answer ? "good" : "bad",
            );
        if (correctIdx >= 0 && q.options[i] !== q.answer)
            btns[correctIdx].classList.add("good");

        if (i >= 0 && q.options[i] === q.answer) {
            solved++;
            score += 10 + Math.max(0, tLeft); /* speed bonus */
            fbEl.textContent = "Correct! +" + (10 + Math.max(0, tLeft));
            fbEl.className = "mch-feedback good";
            updateHud();
            if (solved >= TARGET) {
                win();
                return;
            }
            idx++;
            schedule(() => {
                if (started && !over) nextQuestion();
            }, 700);
        } else {
            lives--;
            updateHud();
            fbEl.textContent =
                (i < 0 ? "Time's up! " : "Wrong! ") + "Answer: " + q.answer;
            fbEl.className = "mch-feedback bad";
            if (lives <= 0) {
                schedule(lose, 900);
                return;
            }
            schedule(() => {
                if (started && !over) nextQuestion();
            }, 1100);
        }
        syncUI();
    }

    function finish(title, reason, winFlag) {
        over = true;
        lock = true;
        wonLast = !!winFlag;
        stopTick();
        pendingAction = null;
        ovTitle.textContent = title;
        ovTitle.className = winFlag ? "mch-win" : "mch-lose";
        ovReason.textContent = reason;
        if (overBtn) overBtn.textContent = winFlag ? ("Next level " + (levelNum + 1)) : ("Try level " + levelNum + " again");
        syncUI();
    }
    function win() {
        // persist campaign progress
        const cleared = levelNum;
        campaign.completed = Math.max(campaign.completed || 0, cleared);
        campaign.unlocked = Math.max(campaign.unlocked || 1, cleared + 1);
        saveCampaign(campaign);
        const nextId = cleared + 1;
        const nextDef = getLevelDef(nextId);
        finish(
            "Level " + cleared + " complete!",
            "You solved all " + TARGET + " questions in " + levelDef.name + " with " + lives +
            (lives === 1 ? " life" : " lives") + " left. Score: " + score + ". Next: Level " + nextId + " — " + nextDef.name + ".",
            true,
        );
    }
    function lose() {
        finish(
            "Out of lives",
            "Level " + levelNum + " (" + levelDef.name + "): you solved " + solved + " of " + TARGET + " questions. Score: " + score + ". Try again!",
            false,
        );
    }

    function startGame(mode) {
        if (destroyed) return;
        // if called after a win, advance to next level (unless explicit retry)
        if (mode === "retry") {
            // restart current level
        } else if (mode === true || (over && wonLast)) {
            levelNum = Math.max(1, levelNum + 1);
        } else if (over && !wonLast) {
            // retry same level
        } else if (!started && !over) {
            // first start uses current unlocked levelNum
        }
        levelDef = getLevelDef(levelNum);
        pack = levelDef.questions;
        stopTick();
        pendingAction = null;
        lock = false;
        idx = 0;
        solved = 0;
        lives = LIVES;
        score = 0;
        over = false;
        wonLast = false;
        started = true;
        helpOpen = false;
        cheatsOpen = false;
        paused = false;
        frozen = false;
        deadline = 0;
        nextAt = 0;
        updateHud();
        nextQuestion();
    }

    function toggleHelp(on) {
        if (destroyed) return;
        helpOpen = typeof on === "boolean" ? on : !helpOpen;
        if (helpOpen) cheatsOpen = false;
        syncUI();
    }
    function toggleCheats(on) {
        if (destroyed) return;
        cheatsOpen = typeof on === "boolean" ? on : !cheatsOpen;
        if (cheatsOpen) helpOpen = false;
        syncUI();
    }
    function togglePause(on) {
        if (destroyed) return;
        paused = typeof on === "boolean" ? on : !paused;
        if (paused) cheatsOpen = false;
        syncUI();
    }
    function doCheat(kind) {
        /* panel cheat sengaja terbuka saat tombol ini ditekan */
        if (!started || over || !q || paused || helpOpen || destroyed) return;
        if (kind === "reveal") {
            const i = q.options.indexOf(q.answer);
            const b = optsEl.children[i];
            if (b) b.classList.add("good");
            fbEl.textContent = "Answer: " + q.answer;
            fbEl.className = "mch-feedback good";
        } else if (kind === "time") {
            tLeft = TIME_LIMIT;
            deadline = performance.now() + TIME_LIMIT * 1000;
            setTimer();
        } else if (kind === "solve") {
            cheatsOpen = false;
            syncUI();
            answer(q.options.indexOf(q.answer));
            return;
        }
        cheatsOpen = false;
        syncUI();
    }

    /* ---------------- events ---------------- */
    function handleClick(e) {
        if (destroyed) return;
        const t = e.target;
        if (!t || !t.closest) return;
        if (t.closest("[data-help-close]")) { toggleHelp(false); return; }
        if (t.closest("[data-help]")) { toggleHelp(); return; }
        if (t.closest("[data-cheat-close]")) { toggleCheats(false); return; }
        if (t.closest("[data-cheats]")) {
            if (paused) togglePause(false);
            toggleCheats();
            return;
        }
        if (t.closest("[data-pause]")) {
            if (helpOpen) toggleHelp(false);
            togglePause();
            return;
        }
        if (t.closest("[data-resume]")) { togglePause(false); return; }
        if (t.closest("[data-restart]")) { startGame("retry"); return; }
        if (t.closest("[data-exit]")) {
            try { onExit(); } catch (_) { /* shell handles cleanup */ }
            return;
        }
        const cheatBtn = t.closest("[data-cheatact]");
        if (cheatBtn) { doCheat(cheatBtn.dataset.cheatact); return; }
        if (t.closest("[data-act='start']")) { startGame(); return; }
        const opt = t.closest(".mch-opt");
        if (opt && !blocked()) answer(Number(opt.dataset.i));
    }

    /* Prioritas keyboard: help -> cheats -> pause/Escape -> aksi game. */
    function handleKey(e) {
        if (destroyed || !root.isConnected) return;
        if (e.metaKey || e.ctrlKey || e.altKey) return;
        const tag = e.target && e.target.tagName;
        if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return;
        const code = e.code, k = e.key;
        if (code === "KeyH") { toggleHelp(); e.preventDefault(); return; }
        if (code === "KeyC") {
            if (!helpOpen) {
                if (paused) togglePause(false);
                toggleCheats();
            }
            e.preventDefault(); return;
        }
        if (code === "KeyP" || code === "Escape" || k === "Escape") {
            if (helpOpen) toggleHelp(false);
            else if (cheatsOpen) toggleCheats(false);
            else togglePause();
            e.preventDefault(); return;
        }
        if (code === "KeyR") { startGame("retry"); e.preventDefault(); return; }
        if (blocked()) { e.preventDefault(); return; }
        if (k >= "1" && k <= "4") { answer(Number(k) - 1); e.preventDefault(); return; }
        if (k === " " || code === "Space" || k === "Enter") {
            if (!started || over) { startGame(); e.preventDefault(); }
        }
    }

    root.addEventListener("click", handleClick);
    document.addEventListener("keydown", handleKey);

    updateHud();
    setTimer();
    syncUI();

    return {
        destroy() {
      removeGameStyle(((typeof META!=="undefined"&&META.id)||"math-challenge"));
            destroyed = true;
            stopTick();
            root.removeEventListener("click", handleClick);
            document.removeEventListener("keydown", handleKey);
            root.replaceChildren();
        },
    };
}
