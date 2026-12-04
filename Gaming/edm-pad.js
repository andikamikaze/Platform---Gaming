/* ==== GAME: edm-pad.js ==== */
/* EDM Pad — minimalist synth pads, loop studio, VS Bot / online battle. */

import { createGameShell, ensureGameStyle, removeGameStyle } from "../JS/game-ui.js";

const GAME_CSS = `
/* ---- edm-pad (.ep-) ---- */
.ep{--ep-tile:var(--gui-surface);--ep-bg:var(--gui-surface-soft);--ep-ink:var(--gui-ink);--ep-mut:var(--gui-muted);--ep-line:var(--gui-line)}
.ep *{box-sizing:border-box}
.ep.game-fill{display:flex;flex-direction:column;flex:1 1 auto;gap:10px;width:100%;min-height:0}
.ep.game-fill>.ep-board[data-board]{position:relative;display:flex;flex-direction:column;flex:1 1 auto;min-height:0;aspect-ratio:auto;padding:calc(52px + clamp(10px,1.6vw,16px)) clamp(10px,1.6vw,16px) clamp(10px,1.6vw,16px);border:1px solid var(--ep-line);border-radius:14px;background:var(--ep-bg);overflow:hidden}
.ep.game-fill>.ep-board[data-board]>.gui-board-top{z-index:3}
.ep.game-fill>.ep-board[data-board]>.gui-ov{z-index:4}
.ep.game-fill>.ep-board[data-board]:has(.gui-ov:not([hidden])){flex:0 0 auto;min-height:min(70dvh,620px)}
.ep-pads{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:clamp(8px,1.2vw,14px);width:100%;max-width:760px;margin:0 auto;flex:0 0 auto}
.ep-pad{position:relative;display:flex;align-items:center;justify-content:center;gap:9px;min-width:0;min-height:clamp(64px,10vh,92px);padding:10px 12px;border:1px solid var(--h);border-radius:14px;background:linear-gradient(155deg,var(--hs),var(--ep-tile));color:var(--ep-ink);font:800 clamp(11px,1.3vw,14px)/1.15 ui-monospace,SFMono-Regular,Menlo,monospace;letter-spacing:.02em;cursor:pointer;user-select:none;-webkit-user-select:none;touch-action:manipulation;transition:transform .12s,background .12s,box-shadow .12s,color .12s;overflow:hidden}
.ep-pad i{flex:none;width:14px;height:14px;border-radius:50%;background:var(--h);box-shadow:0 0 12px color-mix(in srgb,var(--h) 65%,transparent)}
.ep-pad .ep-keys{position:absolute;top:6px;right:8px;font:700 9px/1 ui-monospace,SFMono-Regular,Menlo,monospace;color:var(--ep-mut)}
.ep-pad:hover{transform:translateY(-2px);box-shadow:0 6px 18px color-mix(in srgb,var(--h) 24%,transparent)}
.ep-pad:active{transform:translateY(0)}
.ep-pad.lit{background:var(--h);border-color:var(--h);color:#0b1020;box-shadow:0 0 24px color-mix(in srgb,var(--h) 70%,transparent),inset 0 0 0 1px #ffffff80;transform:translateY(-2px)}
.ep-pad.lit i{background:#0b1020;box-shadow:none}
.ep-pad.lit .ep-keys{color:#0b1020aa}
.ep-pad .ripple{position:absolute;border-radius:50%;background:radial-gradient(circle,rgba(255,255,255,.7) 0%,rgba(255,255,255,0) 70%);transform:scale(0);animation:ep-ripple .6s ease-out forwards;pointer-events:none}
@keyframes ep-ripple{0%{transform:scale(0);opacity:1}100%{transform:scale(3);opacity:0}}
.ep-visualizer{display:flex;align-items:flex-end;justify-content:center;gap:3px;height:40px;margin:0 auto 10px;padding:6px 10px;width:100%;max-width:760px;border:1px solid var(--ep-line);border-radius:10px;background:color-mix(in srgb,var(--ep-tile) 88%,transparent);overflow:hidden;flex:0 0 auto}
.ep-viz-bar{width:6px;min-height:2px;height:2px;border-radius:3px;background:linear-gradient(to top,var(--gui-accent),#fff);box-shadow:0 0 6px color-mix(in srgb,var(--gui-accent) 45%,transparent);transition:height .08s ease-out}
.ep-steps{display:grid;grid-template-columns:repeat(16,minmax(0,1fr));gap:clamp(3px,.5vw,6px);width:100%;max-width:760px;margin:clamp(12px,2vh,20px) auto 0;flex:0 0 auto}
.ep-bar{display:block;min-width:0;height:clamp(22px,4vh,34px);border:1px solid var(--ep-line);border-radius:6px;background:var(--ep-tile);transition:background .08s,box-shadow .08s,border-color .08s}
.ep-bar:nth-child(4n+1){border-color:color-mix(in srgb,var(--gui-accent) 55%,var(--ep-line))}
.ep-bar.rec{background:var(--gui-accent);border-color:var(--gui-accent);box-shadow:0 0 12px var(--gui-accent-soft)}
.ep-bar.hint{outline:2px solid var(--gui-amber);outline-offset:-2px}
.ep-bar.cur{box-shadow:inset 0 0 0 2px var(--ep-ink)}
.ep-bar.rec.cur{box-shadow:inset 0 0 0 2px var(--ep-ink),0 0 14px var(--gui-accent);filter:brightness(1.2)}
.ep-transport{display:flex;flex-wrap:wrap;align-items:center;justify-content:center;gap:8px;width:100%;margin-top:auto;padding-top:clamp(12px,2vh,20px)}
.ep-btn{min-height:38px;padding:8px 14px;border:1px solid var(--ep-line);border-radius:9px;background:var(--ep-tile);color:var(--ep-ink);font:700 10px/1 ui-monospace,SFMono-Regular,Menlo,monospace;letter-spacing:.06em;text-transform:uppercase;cursor:pointer;transition:border-color .12s,background .12s,color .12s}
.ep-btn:hover:not(:disabled){border-color:var(--gui-accent);color:var(--gui-accent)}
.ep-btn.primary{background:var(--gui-accent);border-color:var(--gui-accent);color:var(--gui-on-primary)}
.ep-btn.on{border-color:var(--gui-accent);background:var(--gui-accent-soft);color:var(--gui-accent)}
.ep-btn:disabled{opacity:.45;cursor:not-allowed}
.ep-status i{flex:none;width:7px;height:7px;border-radius:50%;background:var(--gui-accent);box-shadow:0 0 8px var(--gui-accent-soft)}
.ep-status.good i{background:var(--gui-green);box-shadow:0 0 8px color-mix(in srgb,var(--gui-green) 55%,transparent)}
.ep-status.bad i{background:var(--gui-red);box-shadow:0 0 8px color-mix(in srgb,var(--gui-red) 55%,transparent)}
.ep-lives{display:inline-flex;gap:3px;vertical-align:middle}
.ep-life{display:inline-block;width:8px;height:8px;border-radius:50%;background:var(--gui-red)}
.ep-life.off{background:var(--gui-line);opacity:.8}
.ep-empty{padding:18px;text-align:center;color:var(--ep-mut);font:600 11px/1.6 ui-monospace,SFMono-Regular,Menlo,monospace}
.ep-loop-item{display:flex;align-items:center;flex-wrap:wrap;gap:8px;margin-bottom:8px;padding:8px 10px;border:1px solid var(--ep-line);border-radius:10px;background:var(--ep-tile)}
.ep-loop-item .name{flex:1 1 auto;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-weight:700;color:var(--ep-ink)}
.ep-loop-item .meta{font:600 10px/1 ui-monospace,SFMono-Regular,Menlo,monospace;color:var(--ep-mut)}
.ep-loop-item .ep-btn{min-height:32px;padding:5px 10px;font-size:9px}
@media (max-width:640px){
  .ep.game-fill>.ep-board[data-board]{padding:calc(52px + 10px) 10px 10px}
  .ep-pads{grid-template-columns:repeat(2,minmax(0,1fr));gap:8px}
  .ep-pad{min-height:56px;padding:8px 10px}
  .ep-bar{height:24px;border-radius:4px}
  .ep-transport{gap:6px}
  .ep-btn{min-height:44px;padding:6px 10px;font-size:9px}
  .ep-loop-item .ep-btn{min-height:44px}
}
@media (prefers-reduced-motion:reduce){.ep-pad,.ep-bar,.ep-btn,.ep-viz-bar,.ep-pad .ripple{transition:none;animation:none}}
`;


export const META = {
    id: "edm-pad", // harus sama dengan nama file (tanpa .js)
    name: "EDM Pad",
    category: "music",
    catLabel: "Music",
    desc: "Jam on synth pads, record loops, and battle a bot or a friend by echoing beat patterns.",
    art: '<svg viewBox="0 0 48 48" width="54" height="54" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="5" y="6" width="17" height="16" rx="4"/><rect x="26" y="6" width="17" height="16" rx="4"/><rect x="5" y="26" width="17" height="16" rx="4"/><rect x="26" y="26" width="17" height="16" rx="4"/><circle cx="13.5" cy="14" r="2.6" fill="currentColor" stroke="none"/><circle cx="34.5" cy="34" r="2.6" fill="currentColor" stroke="none"/></svg>',
    bg: ["#0a0a12", "#1a1a2e"], // Dark Neon Theme
    bestKey: "edmPadBest",
};

export function mount(root, context = {}) {
  ensureGameStyle(((typeof META!=="undefined"&&META.id)||"edm-pad"), GAME_CSS);
    const { mode = "ai", room = null, playerName = "Player", onExit = () => { } } = context;
    const online = mode === "room" && Boolean(room);
    const playerIndex = online && !room.isHost ? 1 : 0; 
    const isHost = !online || room.isHost;
    let roomData = room?.room || null;
    let destroyed = false;

    /* ---------------- constants & pure rules ---------------- */
    const PADS = 8, STEPS = 16, BASE_STEP = 150, LIVES = 3, TOL = 1;
    const CYCLES = { lead: 2, preview: 2, input: 2, bot: 1 };
    const CAMPAIGN_LEVELS = 100;
    const PROGRESS_KEY = "edmPadCampaignV1"; // versioned; resets old random battle progress
    const LEGACY_BEST_KEY = "edmPadBest";

const LEVELS = [
    {
        "id": 1,
        "bpm": 80,
        "tol": 2,
        "targetScore": 2,
        "events": [
            {
                "step": 1,
                "pad": 0
            },
            {
                "step": 7,
                "pad": 0
            }
        ]
    },
    {
        "id": 2,
        "bpm": 82,
        "tol": 2,
        "targetScore": 2,
        "events": [
            {
                "step": 2,
                "pad": 0
            },
            {
                "step": 13,
                "pad": 1
            }
        ]
    },
    {
        "id": 3,
        "bpm": 84,
        "tol": 2,
        "targetScore": 2,
        "events": [
            {
                "step": 2,
                "pad": 1
            },
            {
                "step": 15,
                "pad": 2
            }
        ]
    },
    {
        "id": 4,
        "bpm": 86,
        "tol": 2,
        "targetScore": 2,
        "events": [
            {
                "step": 7,
                "pad": 2
            },
            {
                "step": 11,
                "pad": 0
            }
        ]
    },
    {
        "id": 5,
        "bpm": 88,
        "tol": 2,
        "targetScore": 3,
        "events": [
            {
                "step": 0,
                "pad": 3
            },
            {
                "step": 5,
                "pad": 1
            },
            {
                "step": 8,
                "pad": 1
            }
        ]
    },
    {
        "id": 6,
        "bpm": 90,
        "tol": 2,
        "targetScore": 3,
        "events": [
            {
                "step": 2,
                "pad": 2
            },
            {
                "step": 7,
                "pad": 2
            },
            {
                "step": 14,
                "pad": 2
            }
        ]
    },
    {
        "id": 7,
        "bpm": 92,
        "tol": 2,
        "targetScore": 3,
        "events": [
            {
                "step": 2,
                "pad": 2
            },
            {
                "step": 6,
                "pad": 1
            },
            {
                "step": 14,
                "pad": 2
            }
        ]
    },
    {
        "id": 8,
        "bpm": 94,
        "tol": 2,
        "targetScore": 3,
        "events": [
            {
                "step": 2,
                "pad": 1
            },
            {
                "step": 7,
                "pad": 2
            },
            {
                "step": 12,
                "pad": 3
            }
        ]
    },
    {
        "id": 9,
        "bpm": 96,
        "tol": 2,
        "targetScore": 4,
        "events": [
            {
                "step": 2,
                "pad": 2
            },
            {
                "step": 7,
                "pad": 3
            },
            {
                "step": 10,
                "pad": 1
            },
            {
                "step": 14,
                "pad": 2
            }
        ]
    },
    {
        "id": 10,
        "bpm": 98,
        "tol": 2,
        "targetScore": 4,
        "events": [
            {
                "step": 0,
                "pad": 2
            },
            {
                "step": 4,
                "pad": 0
            },
            {
                "step": 7,
                "pad": 0
            },
            {
                "step": 13,
                "pad": 0
            }
        ]
    },
    {
        "id": 11,
        "bpm": 95,
        "tol": 1,
        "targetScore": 3,
        "events": [
            {
                "step": 4,
                "pad": 3
            },
            {
                "step": 9,
                "pad": 1
            },
            {
                "step": 13,
                "pad": 0
            }
        ]
    },
    {
        "id": 12,
        "bpm": 96,
        "tol": 1,
        "targetScore": 3,
        "events": [
            {
                "step": 0,
                "pad": 4
            },
            {
                "step": 2,
                "pad": 5
            },
            {
                "step": 9,
                "pad": 1
            }
        ]
    },
    {
        "id": 13,
        "bpm": 97,
        "tol": 1,
        "targetScore": 3,
        "events": [
            {
                "step": 3,
                "pad": 0
            },
            {
                "step": 7,
                "pad": 2
            },
            {
                "step": 9,
                "pad": 4
            }
        ]
    },
    {
        "id": 14,
        "bpm": 98,
        "tol": 1,
        "targetScore": 3,
        "events": [
            {
                "step": 2,
                "pad": 2
            },
            {
                "step": 9,
                "pad": 2
            },
            {
                "step": 14,
                "pad": 1
            }
        ]
    },
    {
        "id": 15,
        "bpm": 99,
        "tol": 1,
        "targetScore": 3,
        "events": [
            {
                "step": 3,
                "pad": 2
            },
            {
                "step": 5,
                "pad": 1
            },
            {
                "step": 8,
                "pad": 3
            }
        ]
    },
    {
        "id": 16,
        "bpm": 100,
        "tol": 1,
        "targetScore": 4,
        "events": [
            {
                "step": 1,
                "pad": 3
            },
            {
                "step": 5,
                "pad": 5
            },
            {
                "step": 8,
                "pad": 0
            },
            {
                "step": 15,
                "pad": 5
            }
        ]
    },
    {
        "id": 17,
        "bpm": 101,
        "tol": 1,
        "targetScore": 4,
        "events": [
            {
                "step": 3,
                "pad": 5
            },
            {
                "step": 7,
                "pad": 1
            },
            {
                "step": 11,
                "pad": 2
            },
            {
                "step": 15,
                "pad": 0
            }
        ]
    },
    {
        "id": 18,
        "bpm": 102,
        "tol": 1,
        "targetScore": 4,
        "events": [
            {
                "step": 0,
                "pad": 1
            },
            {
                "step": 2,
                "pad": 0
            },
            {
                "step": 5,
                "pad": 3
            },
            {
                "step": 8,
                "pad": 4
            }
        ]
    },
    {
        "id": 19,
        "bpm": 103,
        "tol": 1,
        "targetScore": 4,
        "events": [
            {
                "step": 0,
                "pad": 4
            },
            {
                "step": 3,
                "pad": 4
            },
            {
                "step": 7,
                "pad": 4
            },
            {
                "step": 10,
                "pad": 3
            }
        ]
    },
    {
        "id": 20,
        "bpm": 104,
        "tol": 1,
        "targetScore": 4,
        "events": [
            {
                "step": 4,
                "pad": 4
            },
            {
                "step": 6,
                "pad": 5
            },
            {
                "step": 10,
                "pad": 2
            },
            {
                "step": 14,
                "pad": 3
            }
        ]
    },
    {
        "id": 21,
        "bpm": 105,
        "tol": 1,
        "targetScore": 5,
        "events": [
            {
                "step": 4,
                "pad": 1
            },
            {
                "step": 6,
                "pad": 3
            },
            {
                "step": 9,
                "pad": 4
            },
            {
                "step": 12,
                "pad": 5
            },
            {
                "step": 15,
                "pad": 0
            }
        ]
    },
    {
        "id": 22,
        "bpm": 106,
        "tol": 1,
        "targetScore": 5,
        "events": [
            {
                "step": 0,
                "pad": 2
            },
            {
                "step": 2,
                "pad": 3
            },
            {
                "step": 5,
                "pad": 3
            },
            {
                "step": 7,
                "pad": 3
            },
            {
                "step": 13,
                "pad": 1
            }
        ]
    },
    {
        "id": 23,
        "bpm": 107,
        "tol": 1,
        "targetScore": 5,
        "events": [
            {
                "step": 1,
                "pad": 2
            },
            {
                "step": 4,
                "pad": 4
            },
            {
                "step": 8,
                "pad": 1
            },
            {
                "step": 12,
                "pad": 0
            },
            {
                "step": 14,
                "pad": 1
            }
        ]
    },
    {
        "id": 24,
        "bpm": 108,
        "tol": 1,
        "targetScore": 5,
        "events": [
            {
                "step": 1,
                "pad": 0
            },
            {
                "step": 3,
                "pad": 1
            },
            {
                "step": 5,
                "pad": 3
            },
            {
                "step": 7,
                "pad": 0
            },
            {
                "step": 15,
                "pad": 3
            }
        ]
    },
    {
        "id": 25,
        "bpm": 109,
        "tol": 1,
        "targetScore": 5,
        "events": [
            {
                "step": 3,
                "pad": 1
            },
            {
                "step": 6,
                "pad": 1
            },
            {
                "step": 8,
                "pad": 0
            },
            {
                "step": 12,
                "pad": 3
            },
            {
                "step": 14,
                "pad": 2
            }
        ]
    },
    {
        "id": 26,
        "bpm": 110,
        "tol": 1,
        "targetScore": 4,
        "events": [
            {
                "step": 4,
                "pad": 7
            },
            {
                "step": 6,
                "pad": 1
            },
            {
                "step": 9,
                "pad": 6
            },
            {
                "step": 12,
                "pad": 7
            }
        ]
    },
    {
        "id": 27,
        "bpm": 111,
        "tol": 1,
        "targetScore": 4,
        "events": [
            {
                "step": 6,
                "pad": 0
            },
            {
                "step": 9,
                "pad": 2
            },
            {
                "step": 13,
                "pad": 0
            },
            {
                "step": 15,
                "pad": 4
            }
        ]
    },
    {
        "id": 28,
        "bpm": 112,
        "tol": 1,
        "targetScore": 4,
        "events": [
            {
                "step": 3,
                "pad": 0
            },
            {
                "step": 5,
                "pad": 7
            },
            {
                "step": 7,
                "pad": 3
            },
            {
                "step": 14,
                "pad": 4
            }
        ]
    },
    {
        "id": 29,
        "bpm": 113,
        "tol": 1,
        "targetScore": 4,
        "events": [
            {
                "step": 0,
                "pad": 0
            },
            {
                "step": 2,
                "pad": 1
            },
            {
                "step": 8,
                "pad": 5
            },
            {
                "step": 14,
                "pad": 6
            }
        ]
    },
    {
        "id": 30,
        "bpm": 114,
        "tol": 1,
        "targetScore": 4,
        "events": [
            {
                "step": 1,
                "pad": 7
            },
            {
                "step": 6,
                "pad": 6
            },
            {
                "step": 9,
                "pad": 7
            },
            {
                "step": 13,
                "pad": 4
            }
        ]
    },
    {
        "id": 31,
        "bpm": 115,
        "tol": 1,
        "targetScore": 4,
        "events": [
            {
                "step": 0,
                "pad": 7
            },
            {
                "step": 2,
                "pad": 2
            },
            {
                "step": 11,
                "pad": 3
            },
            {
                "step": 14,
                "pad": 1
            }
        ]
    },
    {
        "id": 32,
        "bpm": 116,
        "tol": 1,
        "targetScore": 4,
        "events": [
            {
                "step": 0,
                "pad": 4
            },
            {
                "step": 3,
                "pad": 2
            },
            {
                "step": 6,
                "pad": 4
            },
            {
                "step": 8,
                "pad": 1
            }
        ]
    },
    {
        "id": 33,
        "bpm": 117,
        "tol": 1,
        "targetScore": 5,
        "events": [
            {
                "step": 3,
                "pad": 4
            },
            {
                "step": 5,
                "pad": 3
            },
            {
                "step": 8,
                "pad": 0
            },
            {
                "step": 11,
                "pad": 2
            },
            {
                "step": 14,
                "pad": 6
            }
        ]
    },
    {
        "id": 34,
        "bpm": 118,
        "tol": 1,
        "targetScore": 5,
        "events": [
            {
                "step": 1,
                "pad": 2
            },
            {
                "step": 6,
                "pad": 5
            },
            {
                "step": 8,
                "pad": 2
            },
            {
                "step": 10,
                "pad": 0
            },
            {
                "step": 13,
                "pad": 7
            }
        ]
    },
    {
        "id": 35,
        "bpm": 119,
        "tol": 1,
        "targetScore": 5,
        "events": [
            {
                "step": 1,
                "pad": 3
            },
            {
                "step": 4,
                "pad": 7
            },
            {
                "step": 7,
                "pad": 2
            },
            {
                "step": 10,
                "pad": 7
            },
            {
                "step": 13,
                "pad": 1
            }
        ]
    },
    {
        "id": 36,
        "bpm": 120,
        "tol": 1,
        "targetScore": 5,
        "events": [
            {
                "step": 2,
                "pad": 2
            },
            {
                "step": 5,
                "pad": 1
            },
            {
                "step": 8,
                "pad": 5
            },
            {
                "step": 10,
                "pad": 4
            },
            {
                "step": 13,
                "pad": 7
            }
        ]
    },
    {
        "id": 37,
        "bpm": 121,
        "tol": 1,
        "targetScore": 5,
        "events": [
            {
                "step": 1,
                "pad": 4
            },
            {
                "step": 3,
                "pad": 0
            },
            {
                "step": 8,
                "pad": 6
            },
            {
                "step": 12,
                "pad": 3
            },
            {
                "step": 15,
                "pad": 2
            }
        ]
    },
    {
        "id": 38,
        "bpm": 122,
        "tol": 1,
        "targetScore": 5,
        "events": [
            {
                "step": 0,
                "pad": 1
            },
            {
                "step": 2,
                "pad": 3
            },
            {
                "step": 4,
                "pad": 5
            },
            {
                "step": 8,
                "pad": 0
            },
            {
                "step": 14,
                "pad": 2
            }
        ]
    },
    {
        "id": 39,
        "bpm": 123,
        "tol": 1,
        "targetScore": 5,
        "events": [
            {
                "step": 1,
                "pad": 4
            },
            {
                "step": 5,
                "pad": 4
            },
            {
                "step": 8,
                "pad": 4
            },
            {
                "step": 11,
                "pad": 7
            },
            {
                "step": 15,
                "pad": 6
            }
        ]
    },
    {
        "id": 40,
        "bpm": 124,
        "tol": 1,
        "targetScore": 6,
        "events": [
            {
                "step": 2,
                "pad": 4
            },
            {
                "step": 4,
                "pad": 4
            },
            {
                "step": 6,
                "pad": 1
            },
            {
                "step": 9,
                "pad": 5
            },
            {
                "step": 11,
                "pad": 5
            },
            {
                "step": 13,
                "pad": 2
            }
        ]
    },
    {
        "id": 41,
        "bpm": 125,
        "tol": 1,
        "targetScore": 6,
        "events": [
            {
                "step": 1,
                "pad": 0
            },
            {
                "step": 3,
                "pad": 1
            },
            {
                "step": 5,
                "pad": 5
            },
            {
                "step": 10,
                "pad": 5
            },
            {
                "step": 12,
                "pad": 5
            },
            {
                "step": 15,
                "pad": 5
            }
        ]
    },
    {
        "id": 42,
        "bpm": 126,
        "tol": 1,
        "targetScore": 6,
        "events": [
            {
                "step": 0,
                "pad": 6
            },
            {
                "step": 2,
                "pad": 7
            },
            {
                "step": 5,
                "pad": 6
            },
            {
                "step": 8,
                "pad": 6
            },
            {
                "step": 12,
                "pad": 5
            },
            {
                "step": 14,
                "pad": 7
            }
        ]
    },
    {
        "id": 43,
        "bpm": 127,
        "tol": 1,
        "targetScore": 6,
        "events": [
            {
                "step": 0,
                "pad": 5
            },
            {
                "step": 3,
                "pad": 2
            },
            {
                "step": 5,
                "pad": 3
            },
            {
                "step": 7,
                "pad": 4
            },
            {
                "step": 10,
                "pad": 4
            },
            {
                "step": 13,
                "pad": 6
            }
        ]
    },
    {
        "id": 44,
        "bpm": 128,
        "tol": 1,
        "targetScore": 6,
        "events": [
            {
                "step": 0,
                "pad": 0
            },
            {
                "step": 2,
                "pad": 7
            },
            {
                "step": 4,
                "pad": 4
            },
            {
                "step": 7,
                "pad": 6
            },
            {
                "step": 10,
                "pad": 5
            },
            {
                "step": 12,
                "pad": 2
            }
        ]
    },
    {
        "id": 45,
        "bpm": 129,
        "tol": 1,
        "targetScore": 6,
        "events": [
            {
                "step": 1,
                "pad": 7
            },
            {
                "step": 3,
                "pad": 5
            },
            {
                "step": 7,
                "pad": 7
            },
            {
                "step": 9,
                "pad": 3
            },
            {
                "step": 12,
                "pad": 1
            },
            {
                "step": 15,
                "pad": 2
            }
        ]
    },
    {
        "id": 46,
        "bpm": 125,
        "tol": 1,
        "targetScore": 5,
        "events": [
            {
                "step": 1,
                "pad": 4
            },
            {
                "step": 4,
                "pad": 0
            },
            {
                "step": 6,
                "pad": 5
            },
            {
                "step": 10,
                "pad": 2
            },
            {
                "step": 13,
                "pad": 3
            }
        ]
    },
    {
        "id": 47,
        "bpm": 125,
        "tol": 1,
        "targetScore": 5,
        "events": [
            {
                "step": 2,
                "pad": 1
            },
            {
                "step": 7,
                "pad": 0
            },
            {
                "step": 10,
                "pad": 7
            },
            {
                "step": 13,
                "pad": 2
            },
            {
                "step": 15,
                "pad": 7
            }
        ]
    },
    {
        "id": 48,
        "bpm": 126,
        "tol": 1,
        "targetScore": 5,
        "events": [
            {
                "step": 1,
                "pad": 7
            },
            {
                "step": 4,
                "pad": 6
            },
            {
                "step": 7,
                "pad": 4
            },
            {
                "step": 12,
                "pad": 5
            },
            {
                "step": 14,
                "pad": 5
            }
        ]
    },
    {
        "id": 49,
        "bpm": 127,
        "tol": 1,
        "targetScore": 5,
        "events": [
            {
                "step": 0,
                "pad": 1
            },
            {
                "step": 4,
                "pad": 1
            },
            {
                "step": 7,
                "pad": 4
            },
            {
                "step": 9,
                "pad": 5
            },
            {
                "step": 14,
                "pad": 7
            }
        ]
    },
    {
        "id": 50,
        "bpm": 128,
        "tol": 1,
        "targetScore": 5,
        "events": [
            {
                "step": 1,
                "pad": 1
            },
            {
                "step": 5,
                "pad": 4
            },
            {
                "step": 7,
                "pad": 0
            },
            {
                "step": 10,
                "pad": 7
            },
            {
                "step": 13,
                "pad": 5
            }
        ]
    },
    {
        "id": 51,
        "bpm": 129,
        "tol": 1,
        "targetScore": 5,
        "events": [
            {
                "step": 3,
                "pad": 4
            },
            {
                "step": 5,
                "pad": 0
            },
            {
                "step": 7,
                "pad": 5
            },
            {
                "step": 10,
                "pad": 4
            },
            {
                "step": 12,
                "pad": 1
            }
        ]
    },
    {
        "id": 52,
        "bpm": 129,
        "tol": 1,
        "targetScore": 5,
        "events": [
            {
                "step": 0,
                "pad": 7
            },
            {
                "step": 4,
                "pad": 7
            },
            {
                "step": 6,
                "pad": 4
            },
            {
                "step": 8,
                "pad": 5
            },
            {
                "step": 11,
                "pad": 6
            }
        ]
    },
    {
        "id": 53,
        "bpm": 130,
        "tol": 1,
        "targetScore": 6,
        "events": [
            {
                "step": 2,
                "pad": 0
            },
            {
                "step": 6,
                "pad": 3
            },
            {
                "step": 8,
                "pad": 2
            },
            {
                "step": 11,
                "pad": 3
            },
            {
                "step": 13,
                "pad": 4
            },
            {
                "step": 15,
                "pad": 7
            }
        ]
    },
    {
        "id": 54,
        "bpm": 131,
        "tol": 1,
        "targetScore": 6,
        "events": [
            {
                "step": 0,
                "pad": 4
            },
            {
                "step": 2,
                "pad": 2
            },
            {
                "step": 5,
                "pad": 4
            },
            {
                "step": 7,
                "pad": 7
            },
            {
                "step": 9,
                "pad": 0
            },
            {
                "step": 14,
                "pad": 0
            }
        ]
    },
    {
        "id": 55,
        "bpm": 132,
        "tol": 1,
        "targetScore": 6,
        "events": [
            {
                "step": 0,
                "pad": 4
            },
            {
                "step": 2,
                "pad": 6
            },
            {
                "step": 4,
                "pad": 2
            },
            {
                "step": 8,
                "pad": 3
            },
            {
                "step": 10,
                "pad": 7
            },
            {
                "step": 14,
                "pad": 6
            }
        ]
    },
    {
        "id": 56,
        "bpm": 133,
        "tol": 1,
        "targetScore": 6,
        "events": [
            {
                "step": 0,
                "pad": 2
            },
            {
                "step": 3,
                "pad": 5
            },
            {
                "step": 6,
                "pad": 5
            },
            {
                "step": 8,
                "pad": 5
            },
            {
                "step": 11,
                "pad": 2
            },
            {
                "step": 14,
                "pad": 0
            }
        ]
    },
    {
        "id": 57,
        "bpm": 133,
        "tol": 1,
        "targetScore": 6,
        "events": [
            {
                "step": 2,
                "pad": 5
            },
            {
                "step": 6,
                "pad": 1
            },
            {
                "step": 8,
                "pad": 3
            },
            {
                "step": 10,
                "pad": 4
            },
            {
                "step": 13,
                "pad": 2
            },
            {
                "step": 15,
                "pad": 1
            }
        ]
    },
    {
        "id": 58,
        "bpm": 134,
        "tol": 1,
        "targetScore": 6,
        "events": [
            {
                "step": 0,
                "pad": 2
            },
            {
                "step": 2,
                "pad": 0
            },
            {
                "step": 4,
                "pad": 5
            },
            {
                "step": 8,
                "pad": 2
            },
            {
                "step": 10,
                "pad": 1
            },
            {
                "step": 12,
                "pad": 6
            }
        ]
    },
    {
        "id": 59,
        "bpm": 135,
        "tol": 1,
        "targetScore": 6,
        "events": [
            {
                "step": 2,
                "pad": 6
            },
            {
                "step": 4,
                "pad": 5
            },
            {
                "step": 8,
                "pad": 3
            },
            {
                "step": 10,
                "pad": 0
            },
            {
                "step": 13,
                "pad": 1
            },
            {
                "step": 15,
                "pad": 1
            }
        ]
    },
    {
        "id": 60,
        "bpm": 136,
        "tol": 1,
        "targetScore": 6,
        "events": [
            {
                "step": 0,
                "pad": 2
            },
            {
                "step": 2,
                "pad": 2
            },
            {
                "step": 4,
                "pad": 3
            },
            {
                "step": 8,
                "pad": 4
            },
            {
                "step": 10,
                "pad": 5
            },
            {
                "step": 12,
                "pad": 6
            },
            {
                "step": 14,
                "pad": 6
            }
        ]
    },
    {
        "id": 61,
        "bpm": 137,
        "tol": 1,
        "targetScore": 6,
        "events": [
            {
                "step": 0,
                "pad": 3
            },
            {
                "step": 2,
                "pad": 2
            },
            {
                "step": 4,
                "pad": 1
            },
            {
                "step": 7,
                "pad": 7
            },
            {
                "step": 9,
                "pad": 5
            },
            {
                "step": 11,
                "pad": 6
            },
            {
                "step": 14,
                "pad": 4
            }
        ]
    },
    {
        "id": 62,
        "bpm": 137,
        "tol": 1,
        "targetScore": 6,
        "events": [
            {
                "step": 0,
                "pad": 7
            },
            {
                "step": 3,
                "pad": 2
            },
            {
                "step": 5,
                "pad": 2
            },
            {
                "step": 7,
                "pad": 3
            },
            {
                "step": 9,
                "pad": 3
            },
            {
                "step": 11,
                "pad": 3
            },
            {
                "step": 13,
                "pad": 3
            }
        ]
    },
    {
        "id": 63,
        "bpm": 138,
        "tol": 1,
        "targetScore": 6,
        "events": [
            {
                "step": 0,
                "pad": 3
            },
            {
                "step": 2,
                "pad": 5
            },
            {
                "step": 4,
                "pad": 0
            },
            {
                "step": 7,
                "pad": 1
            },
            {
                "step": 10,
                "pad": 3
            },
            {
                "step": 13,
                "pad": 0
            }
        ]
    },
    {
        "id": 64,
        "bpm": 139,
        "tol": 1,
        "targetScore": 6,
        "events": [
            {
                "step": 0,
                "pad": 0
            },
            {
                "step": 2,
                "pad": 7
            },
            {
                "step": 4,
                "pad": 7
            },
            {
                "step": 7,
                "pad": 0
            },
            {
                "step": 9,
                "pad": 2
            },
            {
                "step": 12,
                "pad": 7
            },
            {
                "step": 14,
                "pad": 3
            }
        ]
    },
    {
        "id": 65,
        "bpm": 140,
        "tol": 1,
        "targetScore": 6,
        "events": [
            {
                "step": 1,
                "pad": 1
            },
            {
                "step": 5,
                "pad": 0
            },
            {
                "step": 7,
                "pad": 5
            },
            {
                "step": 9,
                "pad": 4
            },
            {
                "step": 11,
                "pad": 5
            },
            {
                "step": 13,
                "pad": 2
            },
            {
                "step": 15,
                "pad": 4
            }
        ]
    },
    {
        "id": 66,
        "bpm": 140,
        "tol": 1,
        "targetScore": 6,
        "events": [
            {
                "step": 0,
                "pad": 1
            },
            {
                "step": 4,
                "pad": 7
            },
            {
                "step": 6,
                "pad": 4
            },
            {
                "step": 7,
                "pad": 4
            },
            {
                "step": 11,
                "pad": 6
            },
            {
                "step": 15,
                "pad": 3
            }
        ]
    },
    {
        "id": 67,
        "bpm": 140,
        "tol": 1,
        "targetScore": 6,
        "events": [
            {
                "step": 2,
                "pad": 0
            },
            {
                "step": 6,
                "pad": 5
            },
            {
                "step": 8,
                "pad": 2
            },
            {
                "step": 9,
                "pad": 7
            },
            {
                "step": 12,
                "pad": 3
            },
            {
                "step": 13,
                "pad": 4
            }
        ]
    },
    {
        "id": 68,
        "bpm": 141,
        "tol": 1,
        "targetScore": 6,
        "events": [
            {
                "step": 2,
                "pad": 3
            },
            {
                "step": 5,
                "pad": 7
            },
            {
                "step": 8,
                "pad": 1
            },
            {
                "step": 10,
                "pad": 4
            },
            {
                "step": 12,
                "pad": 1
            },
            {
                "step": 13,
                "pad": 3
            }
        ]
    },
    {
        "id": 69,
        "bpm": 141,
        "tol": 1,
        "targetScore": 6,
        "events": [
            {
                "step": 0,
                "pad": 5
            },
            {
                "step": 3,
                "pad": 1
            },
            {
                "step": 10,
                "pad": 7
            },
            {
                "step": 11,
                "pad": 2
            },
            {
                "step": 12,
                "pad": 5
            },
            {
                "step": 14,
                "pad": 4
            }
        ]
    },
    {
        "id": 70,
        "bpm": 142,
        "tol": 1,
        "targetScore": 6,
        "events": [
            {
                "step": 1,
                "pad": 4
            },
            {
                "step": 2,
                "pad": 6
            },
            {
                "step": 5,
                "pad": 2
            },
            {
                "step": 9,
                "pad": 6
            },
            {
                "step": 10,
                "pad": 7
            },
            {
                "step": 15,
                "pad": 5
            }
        ]
    },
    {
        "id": 71,
        "bpm": 143,
        "tol": 1,
        "targetScore": 6,
        "events": [
            {
                "step": 0,
                "pad": 6
            },
            {
                "step": 3,
                "pad": 3
            },
            {
                "step": 4,
                "pad": 5
            },
            {
                "step": 12,
                "pad": 2
            },
            {
                "step": 13,
                "pad": 3
            },
            {
                "step": 15,
                "pad": 0
            }
        ]
    },
    {
        "id": 72,
        "bpm": 143,
        "tol": 1,
        "targetScore": 6,
        "events": [
            {
                "step": 0,
                "pad": 0
            },
            {
                "step": 2,
                "pad": 0
            },
            {
                "step": 3,
                "pad": 5
            },
            {
                "step": 10,
                "pad": 6
            },
            {
                "step": 11,
                "pad": 5
            },
            {
                "step": 14,
                "pad": 6
            }
        ]
    },
    {
        "id": 73,
        "bpm": 144,
        "tol": 1,
        "targetScore": 6,
        "events": [
            {
                "step": 4,
                "pad": 1
            },
            {
                "step": 5,
                "pad": 6
            },
            {
                "step": 12,
                "pad": 7
            },
            {
                "step": 13,
                "pad": 5
            },
            {
                "step": 14,
                "pad": 3
            },
            {
                "step": 15,
                "pad": 3
            }
        ]
    },
    {
        "id": 74,
        "bpm": 144,
        "tol": 1,
        "targetScore": 6,
        "events": [
            {
                "step": 0,
                "pad": 3
            },
            {
                "step": 4,
                "pad": 0
            },
            {
                "step": 6,
                "pad": 5
            },
            {
                "step": 12,
                "pad": 5
            },
            {
                "step": 14,
                "pad": 2
            },
            {
                "step": 15,
                "pad": 0
            }
        ]
    },
    {
        "id": 75,
        "bpm": 145,
        "tol": 1,
        "targetScore": 6,
        "events": [
            {
                "step": 0,
                "pad": 7
            },
            {
                "step": 1,
                "pad": 6
            },
            {
                "step": 2,
                "pad": 7
            },
            {
                "step": 3,
                "pad": 0
            },
            {
                "step": 8,
                "pad": 7
            },
            {
                "step": 11,
                "pad": 4
            }
        ]
    },
    {
        "id": 76,
        "bpm": 146,
        "tol": 1,
        "targetScore": 6,
        "events": [
            {
                "step": 3,
                "pad": 7
            },
            {
                "step": 7,
                "pad": 4
            },
            {
                "step": 8,
                "pad": 5
            },
            {
                "step": 9,
                "pad": 3
            },
            {
                "step": 10,
                "pad": 4
            },
            {
                "step": 11,
                "pad": 5
            },
            {
                "step": 14,
                "pad": 5
            }
        ]
    },
    {
        "id": 77,
        "bpm": 146,
        "tol": 1,
        "targetScore": 6,
        "events": [
            {
                "step": 1,
                "pad": 5
            },
            {
                "step": 2,
                "pad": 3
            },
            {
                "step": 6,
                "pad": 7
            },
            {
                "step": 8,
                "pad": 7
            },
            {
                "step": 12,
                "pad": 7
            },
            {
                "step": 13,
                "pad": 7
            },
            {
                "step": 15,
                "pad": 2
            }
        ]
    },
    {
        "id": 78,
        "bpm": 147,
        "tol": 1,
        "targetScore": 6,
        "events": [
            {
                "step": 0,
                "pad": 4
            },
            {
                "step": 3,
                "pad": 7
            },
            {
                "step": 6,
                "pad": 6
            },
            {
                "step": 8,
                "pad": 1
            },
            {
                "step": 10,
                "pad": 6
            },
            {
                "step": 11,
                "pad": 5
            },
            {
                "step": 14,
                "pad": 0
            }
        ]
    },
    {
        "id": 79,
        "bpm": 147,
        "tol": 1,
        "targetScore": 6,
        "events": [
            {
                "step": 0,
                "pad": 5
            },
            {
                "step": 2,
                "pad": 6
            },
            {
                "step": 5,
                "pad": 7
            },
            {
                "step": 6,
                "pad": 3
            },
            {
                "step": 9,
                "pad": 7
            },
            {
                "step": 12,
                "pad": 0
            },
            {
                "step": 15,
                "pad": 5
            }
        ]
    },
    {
        "id": 80,
        "bpm": 148,
        "tol": 1,
        "targetScore": 6,
        "events": [
            {
                "step": 1,
                "pad": 4
            },
            {
                "step": 2,
                "pad": 2
            },
            {
                "step": 4,
                "pad": 0
            },
            {
                "step": 5,
                "pad": 6
            },
            {
                "step": 12,
                "pad": 6
            },
            {
                "step": 13,
                "pad": 6
            },
            {
                "step": 15,
                "pad": 1
            }
        ]
    },
    {
        "id": 81,
        "bpm": 149,
        "tol": 1,
        "targetScore": 6,
        "events": [
            {
                "step": 1,
                "pad": 6
            },
            {
                "step": 4,
                "pad": 4
            },
            {
                "step": 5,
                "pad": 2
            },
            {
                "step": 6,
                "pad": 3
            },
            {
                "step": 7,
                "pad": 7
            },
            {
                "step": 10,
                "pad": 6
            },
            {
                "step": 15,
                "pad": 2
            }
        ]
    },
    {
        "id": 82,
        "bpm": 149,
        "tol": 1,
        "targetScore": 6,
        "events": [
            {
                "step": 2,
                "pad": 5
            },
            {
                "step": 3,
                "pad": 7
            },
            {
                "step": 4,
                "pad": 7
            },
            {
                "step": 6,
                "pad": 6
            },
            {
                "step": 8,
                "pad": 2
            },
            {
                "step": 14,
                "pad": 2
            },
            {
                "step": 15,
                "pad": 2
            }
        ]
    },
    {
        "id": 83,
        "bpm": 150,
        "tol": 1,
        "targetScore": 6,
        "events": [
            {
                "step": 2,
                "pad": 4
            },
            {
                "step": 5,
                "pad": 7
            },
            {
                "step": 6,
                "pad": 5
            },
            {
                "step": 7,
                "pad": 2
            },
            {
                "step": 10,
                "pad": 6
            },
            {
                "step": 13,
                "pad": 4
            },
            {
                "step": 14,
                "pad": 2
            }
        ]
    },
    {
        "id": 84,
        "bpm": 150,
        "tol": 1,
        "targetScore": 6,
        "events": [
            {
                "step": 0,
                "pad": 5
            },
            {
                "step": 1,
                "pad": 3
            },
            {
                "step": 2,
                "pad": 7
            },
            {
                "step": 7,
                "pad": 7
            },
            {
                "step": 8,
                "pad": 5
            },
            {
                "step": 14,
                "pad": 7
            },
            {
                "step": 15,
                "pad": 3
            }
        ]
    },
    {
        "id": 85,
        "bpm": 151,
        "tol": 1,
        "targetScore": 6,
        "events": [
            {
                "step": 0,
                "pad": 5
            },
            {
                "step": 2,
                "pad": 4
            },
            {
                "step": 4,
                "pad": 0
            },
            {
                "step": 9,
                "pad": 3
            },
            {
                "step": 12,
                "pad": 6
            },
            {
                "step": 13,
                "pad": 1
            },
            {
                "step": 14,
                "pad": 1
            }
        ]
    },
    {
        "id": 86,
        "bpm": 150,
        "tol": 1,
        "targetScore": 6,
        "events": [
            {
                "step": 2,
                "pad": 4
            },
            {
                "step": 3,
                "pad": 6
            },
            {
                "step": 8,
                "pad": 3
            },
            {
                "step": 9,
                "pad": 2
            },
            {
                "step": 11,
                "pad": 0
            },
            {
                "step": 12,
                "pad": 5
            },
            {
                "step": 14,
                "pad": 2
            }
        ]
    },
    {
        "id": 87,
        "bpm": 151,
        "tol": 1,
        "targetScore": 6,
        "events": [
            {
                "step": 0,
                "pad": 6
            },
            {
                "step": 3,
                "pad": 6
            },
            {
                "step": 4,
                "pad": 2
            },
            {
                "step": 5,
                "pad": 6
            },
            {
                "step": 9,
                "pad": 5
            },
            {
                "step": 10,
                "pad": 7
            },
            {
                "step": 11,
                "pad": 4
            }
        ]
    },
    {
        "id": 88,
        "bpm": 152,
        "tol": 1,
        "targetScore": 6,
        "events": [
            {
                "step": 0,
                "pad": 7
            },
            {
                "step": 3,
                "pad": 6
            },
            {
                "step": 4,
                "pad": 4
            },
            {
                "step": 5,
                "pad": 7
            },
            {
                "step": 8,
                "pad": 0
            },
            {
                "step": 14,
                "pad": 4
            },
            {
                "step": 15,
                "pad": 0
            }
        ]
    },
    {
        "id": 89,
        "bpm": 153,
        "tol": 1,
        "targetScore": 6,
        "events": [
            {
                "step": 0,
                "pad": 5
            },
            {
                "step": 1,
                "pad": 6
            },
            {
                "step": 2,
                "pad": 2
            },
            {
                "step": 10,
                "pad": 5
            },
            {
                "step": 11,
                "pad": 1
            },
            {
                "step": 14,
                "pad": 0
            },
            {
                "step": 15,
                "pad": 5
            }
        ]
    },
    {
        "id": 90,
        "bpm": 154,
        "tol": 1,
        "targetScore": 6,
        "events": [
            {
                "step": 2,
                "pad": 3
            },
            {
                "step": 4,
                "pad": 6
            },
            {
                "step": 6,
                "pad": 2
            },
            {
                "step": 7,
                "pad": 1
            },
            {
                "step": 8,
                "pad": 3
            },
            {
                "step": 13,
                "pad": 1
            },
            {
                "step": 15,
                "pad": 3
            }
        ]
    },
    {
        "id": 91,
        "bpm": 156,
        "tol": 1,
        "targetScore": 6,
        "events": [
            {
                "step": 2,
                "pad": 1
            },
            {
                "step": 4,
                "pad": 7
            },
            {
                "step": 7,
                "pad": 7
            },
            {
                "step": 8,
                "pad": 5
            },
            {
                "step": 9,
                "pad": 3
            },
            {
                "step": 13,
                "pad": 3
            },
            {
                "step": 15,
                "pad": 5
            }
        ]
    },
    {
        "id": 92,
        "bpm": 157,
        "tol": 1,
        "targetScore": 6,
        "events": [
            {
                "step": 0,
                "pad": 2
            },
            {
                "step": 1,
                "pad": 2
            },
            {
                "step": 3,
                "pad": 7
            },
            {
                "step": 5,
                "pad": 5
            },
            {
                "step": 6,
                "pad": 1
            },
            {
                "step": 9,
                "pad": 5
            },
            {
                "step": 12,
                "pad": 6
            }
        ]
    },
    {
        "id": 93,
        "bpm": 158,
        "tol": 1,
        "targetScore": 6,
        "events": [
            {
                "step": 0,
                "pad": 0
            },
            {
                "step": 4,
                "pad": 4
            },
            {
                "step": 5,
                "pad": 7
            },
            {
                "step": 6,
                "pad": 0
            },
            {
                "step": 7,
                "pad": 5
            },
            {
                "step": 8,
                "pad": 2
            },
            {
                "step": 14,
                "pad": 5
            }
        ]
    },
    {
        "id": 94,
        "bpm": 159,
        "tol": 1,
        "targetScore": 7,
        "events": [
            {
                "step": 1,
                "pad": 0
            },
            {
                "step": 3,
                "pad": 3
            },
            {
                "step": 5,
                "pad": 7
            },
            {
                "step": 9,
                "pad": 0
            },
            {
                "step": 10,
                "pad": 5
            },
            {
                "step": 11,
                "pad": 5
            },
            {
                "step": 14,
                "pad": 5
            },
            {
                "step": 15,
                "pad": 3
            }
        ]
    },
    {
        "id": 95,
        "bpm": 160,
        "tol": 1,
        "targetScore": 7,
        "events": [
            {
                "step": 0,
                "pad": 1
            },
            {
                "step": 1,
                "pad": 0
            },
            {
                "step": 3,
                "pad": 5
            },
            {
                "step": 4,
                "pad": 4
            },
            {
                "step": 5,
                "pad": 7
            },
            {
                "step": 9,
                "pad": 3
            },
            {
                "step": 10,
                "pad": 7
            },
            {
                "step": 15,
                "pad": 0
            }
        ]
    },
    {
        "id": 96,
        "bpm": 162,
        "tol": 1,
        "targetScore": 7,
        "events": [
            {
                "step": 4,
                "pad": 3
            },
            {
                "step": 5,
                "pad": 7
            },
            {
                "step": 6,
                "pad": 7
            },
            {
                "step": 7,
                "pad": 2
            },
            {
                "step": 9,
                "pad": 4
            },
            {
                "step": 10,
                "pad": 1
            },
            {
                "step": 11,
                "pad": 1
            },
            {
                "step": 14,
                "pad": 7
            }
        ]
    },
    {
        "id": 97,
        "bpm": 163,
        "tol": 1,
        "targetScore": 7,
        "events": [
            {
                "step": 0,
                "pad": 6
            },
            {
                "step": 1,
                "pad": 3
            },
            {
                "step": 4,
                "pad": 1
            },
            {
                "step": 7,
                "pad": 4
            },
            {
                "step": 9,
                "pad": 2
            },
            {
                "step": 11,
                "pad": 5
            },
            {
                "step": 14,
                "pad": 4
            },
            {
                "step": 15,
                "pad": 5
            }
        ]
    },
    {
        "id": 98,
        "bpm": 164,
        "tol": 1,
        "targetScore": 7,
        "events": [
            {
                "step": 1,
                "pad": 0
            },
            {
                "step": 2,
                "pad": 1
            },
            {
                "step": 4,
                "pad": 3
            },
            {
                "step": 5,
                "pad": 4
            },
            {
                "step": 6,
                "pad": 6
            },
            {
                "step": 12,
                "pad": 0
            },
            {
                "step": 13,
                "pad": 6
            },
            {
                "step": 15,
                "pad": 4
            }
        ]
    },
    {
        "id": 99,
        "bpm": 165,
        "tol": 1,
        "targetScore": 7,
        "events": [
            {
                "step": 2,
                "pad": 7
            },
            {
                "step": 5,
                "pad": 2
            },
            {
                "step": 6,
                "pad": 3
            },
            {
                "step": 7,
                "pad": 5
            },
            {
                "step": 10,
                "pad": 1
            },
            {
                "step": 12,
                "pad": 7
            },
            {
                "step": 13,
                "pad": 1
            },
            {
                "step": 15,
                "pad": 0
            }
        ]
    },
    {
        "id": 100,
        "bpm": 166,
        "tol": 1,
        "targetScore": 7,
        "events": [
            {
                "step": 0,
                "pad": 2
            },
            {
                "step": 1,
                "pad": 6
            },
            {
                "step": 2,
                "pad": 2
            },
            {
                "step": 3,
                "pad": 2
            },
            {
                "step": 5,
                "pad": 3
            },
            {
                "step": 12,
                "pad": 3
            },
            {
                "step": 14,
                "pad": 2
            },
            {
                "step": 15,
                "pad": 0
            }
        ]
    }
];

    function levelStepMs(lvl) {
        const bpm = Math.max(60, Math.min(220, Number(lvl && lvl.bpm) || 100));
        return Math.round(60000 / bpm / 4);
    }
    function levelTol(lvl) {
        const t = Number(lvl && lvl.tol);
        return Number.isFinite(t) ? Math.max(0, Math.min(3, t)) : TOL;
    }
    function levelTarget(lvl) {
        const ev = (lvl && lvl.events) ? lvl.events : [];
        const t = Number(lvl && lvl.targetScore);
        return Math.max(1, Math.min(ev.length || 1, Number.isFinite(t) ? t : (ev.length || 1)));
    }
    function normalizeLevel(raw, id) {
        const events = Array.isArray(raw && raw.events) ? raw.events.map((e) => ({
            step: ((Number(e.step) || 0) % STEPS + STEPS) % STEPS,
            pad: Math.max(0, Math.min(PADS - 1, Number(e.pad) | 0)),
        })) : [];
        return {
            id: Number(raw && raw.id) || id,
            bpm: Math.max(60, Math.min(220, Number(raw && raw.bpm) || 100)),
            tol: levelTol(raw),
            targetScore: Math.max(1, Math.min(events.length || 1, Number(raw && raw.targetScore) || (events.length || 1))),
            events,
        };
    }
    function getCampaignLevel(n) {
        const idx = Math.max(0, Math.min(CAMPAIGN_LEVELS - 1, (n | 0) - 1));
        return normalizeLevel(LEVELS[idx], idx + 1);
    }
    function makeEndlessEvents(levelNum) {
        const seed = (levelNum * 1103515245 + 12345) >>> 0;
        let s = seed;
        const rnd = () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 0x100000000; };
        const n = Math.min(8, 4 + Math.floor((levelNum - 101) / 15));
        const poolMax = levelNum < 130 ? 6 : 8;
        const pool = Array.from({ length: poolMax }, (_, i) => i);
        const minGap = levelNum < 140 ? 2 : 1;
        const steps = [];
        let guard = 0;
        while (steps.length < n && guard++ < 800) {
            const st = (rnd() * STEPS) | 0;
            if (steps.every((x) => circDiff(x, st) >= minGap)) steps.push(st);
        }
        for (let i = 0; steps.length < n; i++) {
            const st = (i * Math.max(1, minGap)) % STEPS;
            if (steps.every((x) => circDiff(x, st) >= minGap)) steps.push(st);
        }
        steps.sort((a, b) => a - b);
        return steps.map((st) => ({ step: st, pad: pool[(rnd() * pool.length) | 0] }));
    }
    function generateEndlessLevel(levelNum) {
        const n = Math.max(101, levelNum | 0);
        const events = makeEndlessEvents(n);
        const bpm = Math.min(190, 150 + Math.floor((n - 101) * 0.7));
        const tol = n >= 180 ? 0 : 1;
        const targetScore = Math.max(1, Math.ceil(events.length * (n >= 160 ? 0.8 : 0.85)));
        return { id: n, bpm, tol, targetScore, events, endless: true };
    }
    function getLevelDef(levelNum) {
        const n = Math.max(1, levelNum | 0);
        if (n <= CAMPAIGN_LEVELS) return getCampaignLevel(n);
        return generateEndlessLevel(n);
    }
    function loadCampaign() {
        try {
            const raw = JSON.parse(localStorage.getItem(PROGRESS_KEY));
            if (raw && raw.schemaVersion === 1) {
                return {
                    schemaVersion: 1,
                    maxUnlocked: Math.max(1, Math.min(CAMPAIGN_LEVELS + 999, raw.maxUnlocked | 0 || 1)),
                    bestLevel: Math.max(0, raw.bestLevel | 0),
                    bestScore: Math.max(0, raw.bestScore | 0),
                };
            }
        } catch (e) { }
        try { localStorage.removeItem(LEGACY_BEST_KEY); } catch (e) { }
        return { schemaVersion: 1, maxUnlocked: 1, bestLevel: 0, bestScore: 0 };
    }
    function saveCampaign(p) {
        try { localStorage.setItem(PROGRESS_KEY, JSON.stringify(p)); } catch (e) { }
    }
    const PAD_DEFS = [
        { label: "Kick", type: "kick", icon: '<svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="10"/><circle cx="12" cy="12" r="4" fill="currentColor"/></svg>' },
        { label: "Snare", type: "snare", icon: '<svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="9"/><path d="M8 12h8M12 8v8" stroke-width="1.5"/></svg>' },
        { label: "Hat", type: "hat", icon: '<svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M4 16l4-8 4 8 4-8 4 8"/><line x1="2" y1="18" x2="22" y2="18" stroke-width="3"/></svg>' },
        { label: "Clap", type: "clap", icon: '<svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M12 2v20M2 12h20M5 5l14 14M19 5l-14 14"/></svg>' },
        { label: "Bass C", type: "bass", icon: '<svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="8" width="18" height="8" rx="3"/><circle cx="7" cy="12" r="1.5" fill="currentColor"/></svg>' },
        { label: "Bass F", type: "bass", icon: '<svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="8" width="18" height="8" rx="3"/><circle cx="12" cy="12" r="1.5" fill="currentColor"/></svg>' },
        { label: "Stab", type: "stab", icon: '<svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polygon points="12,2 22,20 2,20"/></svg>' },
        { label: "Lead", type: "lead", icon: '<svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M12 2l3 7h7l-5.5 4.5 2 7.5-6.5-4.5-6.5 4.5 2-7.5-5.5-4.5h7z" fill="currentColor" fill-opacity="0.2"/></svg>' },
    ];
    const HUES = ["#f472b6", "#fb923c", "#facc15", "#4ade80", "#38bdf8", "#a78bfa", "#f87171", "#2dd4bf"];

    function circDiff(a, b) {
        const d = Math.abs(a - b) % STEPS;
        return Math.min(d, STEPS - d);
    }
    /* Solvable random patterns: circular spacing >= 2, drums only on early rounds, capped size. */
    function makeEvents(round) {
        const n = Math.min(2 + round, 8);
        const pool = round <= 2 ? [0, 1, 2, 3] : [0, 1, 2, 3, 4, 5, 6, 7];
        const steps = [];
        let guard = 0;
        while (steps.length < n && guard++ < 600) {
            const s = (Math.random() * STEPS) | 0;
            if (steps.every((x) => circDiff(x, s) >= 2)) steps.push(s);
        }
        for (let i = 0; steps.length < n; i++) {
            const s = (i * 2) % STEPS;
            if (steps.every((x) => circDiff(x, s) >= 2)) steps.push(s);
        }
        steps.sort((a, b) => a - b);
        return steps.map((s) => ({ step: s, pad: pool[(Math.random() * pool.length) | 0] }));
    }
    function campaignEventsFor(levelNum) {
        const def = getLevelDef(levelNum);
        return def.events.map((e) => ({ step: e.step, pad: e.pad }));
    }
    function currentLevelDef() {
        return getLevelDef(state.levelNum || state.round || 1);
    }
    function currentTargetScore() {
        if (!online && uiMode === "battle") return levelTarget(currentLevelDef());
        return state.events.length;
    }
    function matchEvents(player, target, tol) {
        const used = new Array(target.length).fill(false);
        let matched = 0;
        for (const ph of player) {
            for (let i = 0; i < target.length; i++) {
                if (used[i]) continue;
                if (target[i].pad === ph.pad && circDiff(target[i].step, ph.step) <= tol) {
                    used[i] = true; matched++; break;
                }
            }
        }
        return { matched, extras: player.length - matched, total: target.length };
    }
    /* Bot echo: imperfect on purpose so it can lose. */
    function genBotHits(evs, round) {
        const acc = Math.max(0.5, 0.92 - (round - 1) * 0.05);
        const hits = [];
        for (const ev of evs) {
            if (Math.random() < acc) {
                const j = Math.random() < 0.7 ? 0 : (Math.random() < 0.5 ? -1 : 1);
                hits.push({ step: (ev.step + j + STEPS) % STEPS, pad: ev.pad, cycle: 0 });
            }
        }
        if (Math.random() < 0.12) hits.push({ step: (Math.random() * STEPS) | 0, pad: (Math.random() * PADS) | 0, cycle: 0 });
        return hits;
    }

    /* ---------------- tiny synth ---------------- */
    let AC = null, muted = false, noiseBuf = null;
    function actx() {
        if (!AC) { try { AC = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) { AC = null; } }
        if (AC && AC.state === "suspended") AC.resume();
        return AC;
    }
    function noise() {
        const c = actx(); if (!c) return null;
        if (!noiseBuf) {
            noiseBuf = c.createBuffer(1, c.sampleRate * 0.25, c.sampleRate);
            const d = noiseBuf.getChannelData(0);
            for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
        }
        const src = c.createBufferSource(); src.buffer = noiseBuf; return src;
    }
    function blip(freq, dur, type, vol, slideTo) {
        const c = actx(); if (!c || muted) return;
        try {
            const t = c.currentTime, o = c.createOscillator(), g = c.createGain();
            o.type = type || "sine";
            o.frequency.setValueAtTime(freq, t);
            if (slideTo) o.frequency.exponentialRampToValueAtTime(slideTo, t + dur * 0.85);
            g.gain.setValueAtTime(0.0001, t);
            g.gain.exponentialRampToValueAtTime(vol || 0.25, t + 0.008);
            g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
            o.connect(g); g.connect(c.destination);
            o.start(t); o.stop(t + dur + 0.05);
        } catch (e) { }
    }
    function burst(dur, vol, delay) {
        const c = actx(); if (!c || muted) return;
        try {
            const t = c.currentTime + (delay || 0), src = noise(), g = c.createGain();
            g.gain.setValueAtTime(0.0001, t);
            g.gain.exponentialRampToValueAtTime(vol || 0.2, t + 0.006);
            g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
            src.connect(g); g.connect(c.destination);
            src.start(t); src.stop(t + dur + 0.02);
        } catch (e) { }
    }
    const SOUNDS = [
        () => blip(150, 0.16, "sine", 0.5, 45),
        () => { burst(0.14, 0.3); blip(190, 0.08, "triangle", 0.22); },
        () => burst(0.045, 0.18),
        () => { burst(0.05, 0.26); burst(0.05, 0.24, 0.03); burst(0.08, 0.22, 0.06); },
        () => blip(65.41, 0.3, "sawtooth", 0.24),
        () => blip(87.31, 0.3, "sawtooth", 0.24),
        () => { blip(262, 0.13, "square", 0.14); blip(330, 0.13, "square", 0.12); },
        () => blip(659.25, 0.2, "sine", 0.2),
    ];

    /* ---------------- local state ---------------- */
    let uiMode = online ? "battle" : "free"; // free | loop | battle
    const loop = { playing: false, pos: 0, last: 0, record: true, hits: [] };
    let saved = loadJSON("edmPadLoops", []);
    let campaign = loadCampaign();
    let best = campaign.bestLevel;
    const cheats = { reveal: false, auto: false }; // purely local assists
    let cheatsUsed = false;
    // "How to play" tampil lebih dulu setiap kali game dibuka (sama seperti beat-maker).
    let helpOpen = true, cheatsOpen = false, loopsOpen = false, paused = false;
    let frozen = false, pauseStart = 0;
    let lastAbs = -1, lastLoopAbs = -1, prevT0 = 0, prevHitsLen = 0;
    const isFrozen = () => paused || helpOpen || cheatsOpen || loopsOpen;

    function loadJSON(k, fb) { try { const v = JSON.parse(localStorage.getItem(k)); return v == null ? fb : v; } catch (e) { return fb; } }
    function saveJSON(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { } }

    /* ---------------- battle state (serializable, host-authoritative) ---------------- */
    function freshState(levelNum) {
        const lvl = Math.max(1, levelNum | 0 || (campaign.maxUnlocked || 1));
        const def = getLevelDef(lvl);
        return {
            phase: "lobby", round: lvl, levelNum: lvl, leader: 0, hostSeat: 0,
            lives: [LIVES, LIVES], scores: [0, 0],
            events: [], hits: [], botHits: [], result: null, winner: null,
            t0: 0, until: 0, stepMs: online ? BASE_STEP : levelStepMs(def),
            shields: [false, false], tols: [TOL, TOL],
            names: ["Player 1", "Player 2"],
            targetScore: online ? 0 : levelTarget(def),
            levelBpm: def.bpm, levelTol: levelTol(def),
        };
    }
    let state = freshState();

    const seatOfActor = (actor) => (actor === 0 ? state.hostSeat : 1 - state.hostSeat);
    const mySeat = () => (online ? seatOfActor(playerIndex) : 0);
    const isBot = (seat) => !online && seat === 1;
    const follower = () => 1 - state.leader;
    const seatLabel = (seat) => (seat === mySeat() ? "You" : state.names[seat] || "P" + (seat + 1));
    const anyCheatActive = () =>
        cheats.reveal || cheats.auto || state.shields.some(Boolean) ||
        state.tols.some((t) => t > TOL) || state.stepMs !== BASE_STEP;

    function battleClock() {
        if (!state.t0) return { abs: 0, s: 0, cycle: 0 };
        const abs = Math.floor((Date.now() - state.t0) / state.stepMs);
        return { abs, s: abs % STEPS, cycle: Math.floor(abs / STEPS) };
    }
    const phaseDur = (p) => (CYCLES[p] || 0) * STEPS * state.stepMs;

    /* ---------------- shell (UI kit) ---------------- */
    const ui = createGameShell(root, {
      prefix: "ep",
      category: context.category || META.category,
      hud: {
        values: { mode: "Free jam", score: 0, best: "\u2014", step: 0 },
      },
      info: [
        { raw: '<span class="gui-chip ep-chip ep-status" data-el="status"><i></i><span data-status>Ready</span></span>' },
        { raw: '<span class="gui-chip ep-chip" data-el="battleInfo" hidden>LEAD <b data-el="lead">&mdash;</b> &middot; SCORE <b data-el="me-score">0</b>-<b data-el="op-score">0</b> &middot; <span class="ep-lives" data-el="me-lives"></span>/<span class="ep-lives" data-el="op-lives"></span></span>' },
      ],
      controls: [
        { label: "Free", icon: "music", attrs: ' data-act="tab-free" aria-label="Free jam" title="Free jam"' },
        { label: "Loop", icon: "repeat", attrs: ' data-act="tab-loop" aria-label="Loop studio" title="Loop studio"' },
        { label: "Battle", icon: "swords", attrs: ' data-act="tab-battle" aria-label="Pattern battle" title="Pattern battle"' },
        { label: "Loops", icon: "library", attrs: ' data-act="loops" data-el="loopsbtn" aria-label="Recordings" title="Recordings"', hidden: true },
        { label: "Mute", icon: "volume", attrs: ' data-act="mute" data-el="mute" aria-label="Mute sound" title="Mute sound"' },
      ],
      board: {
        type: "builder",
        build(board, { mk }) {
          board.classList.add('ep-board');
          
          const viz = mk("div", { class: "ep-visualizer", "data-el": "viz" }, board);
          for (let i = 0; i < 32; i++) mk("div", { class: "ep-viz-bar" }, viz);

          const pads = mk("div", { class: "ep-pads", "data-el": "pads" }, board);
          PAD_DEFS.forEach((p, i) => {
            const btn = mk("button", { 
              type: "button", 
              class: `ep-pad type-${p.type}`, 
              "data-pad": i, 
              style: `--h:${HUES[i]}; --pad-bg:${HUES[i]}cc; --pad-bg-dark:${HUES[i]}88; --rec-color:${HUES[i]}` 
            }, pads);
            
            const iconWrap = mk("i", {}, btn);
            iconWrap.innerHTML = p.icon;
            
            btn.appendChild(document.createTextNode(p.label));
            mk("small", { class: "ep-keys", text: String(i + 1) }, btn);
          });
          const steps = mk("div", { class: "ep-steps", "data-el": "steps" }, board);
          for (let i = 0; i < STEPS; i++) mk("span", { class: "ep-bar", "data-step": i, style: `--rec-color:${HUES[0]}` }, steps);
          const transport = mk("div", { class: "ep-transport", "data-el": "transport", hidden: "" }, board);
          mk("button", { type: "button", class: "ep-btn primary", "data-act": "play", "data-el": "play", text: "Play" }, transport);
          mk("button", { type: "button", class: "ep-btn", "data-act": "stop", text: "Stop" }, transport);
          mk("button", { type: "button", class: "ep-btn", "data-act": "restart-loop", text: "Restart" }, transport);
          mk("button", { type: "button", class: "ep-btn", "data-act": "rec", "data-el": "rec", text: "Rec" }, transport);
          mk("button", { type: "button", class: "ep-btn", "data-act": "clear", text: "Clear" }, transport);
          mk("button", { type: "button", class: "ep-btn", "data-act": "save", "data-el": "save", text: "Save" }, transport);
          return {};
        },
      },
      overlays: {
        lobby: {
          title: "EDM Campaign",
          paragraphs: ["100 handcrafted echo-pattern levels, then endless from level 101+. Listen to the pattern, then echo it back. Match the target score to clear the level. 3 lives."],
          primary: "Start", primaryAction: "start",
        },
        over: {
          title: '<span data-el="over-title"></span>',
          body: '<p data-el="over-sub"></p>',
          primary: "Play again", primaryAction: "start",
        },
        pause: {
          title: "Paused",
          primary: "Resume", primaryAction: "resume",
        },
        cheat: {
          title: "Cheats",
          closeLabel: "Close", closeAction: "cheat-close",
          toggles: [
            { key: "cheat", value: "lives", label: "Infinite lives (you)" },
            { key: "cheat", value: "slow", label: "Slow tempo" },
            { key: "cheat", value: "lenient", label: "Lenient timing (3 steps)" },
            { key: "cheat", value: "reveal", label: "Reveal pattern on grid" },
            { key: "cheat", value: "auto", label: "Auto-echo (plays for you)" },
          ],
        },
        loops: {
          title: "Recordings",
          body: '<div data-el="looplist"></div>',
          closeLabel: "Close", closeAction: "close-loops",
        },
        help: {
          title: "How to play",
          closeLabel: "Close", closeAction: "help-close",
          sections: [
            { title: "Controls", items: [
              '<span class="gui-kbd">1</span>-<span class="gui-kbd">8</span> / tap pads — play a sound (records a hit in Loop / Battle).',
              '<span class="gui-kbd">Space</span> — play/pause loop or start battle.',
              '<span class="gui-kbd">S</span> — stop loop · <span class="gui-kbd">R</span> — restart.',
              '<span class="gui-kbd">H</span> help · <span class="gui-kbd">C</span> cheats · <span class="gui-kbd">P</span>/<span class="gui-kbd">Esc</span> pause.',
              "Use the icons above the board to switch Free / Loop / Battle and mute audio.",
            ] },
            { title: "Rules", items: [
              "<b>Free</b> — tap pads to jam.",
              "<b>Loop</b> — keep Rec on and tap pads: hits snap to the 16-step grid and replay. Save stores the loop.",
              "<b>Battle/Campaign</b> — 100 handcrafted levels (BPM/complexity naik), then endless 101+ generated patterns. Listen, then echo the pattern. Match target score to clear; miss loses a life. 3 lives. Online keeps VS battle.",
            ] },
          ],
          note: "Press H to reopen this guide",
          primary: "Got it", primaryAction: "help-close",
        },
      },
    });

    const $ = (s) => root.querySelector(s);
    const padsEl = $('[data-el="pads"]'), stepsEl = $('[data-el="steps"]');
    const statusEl = $('[data-status]'), statusChip = $('[data-el="status"]');

    let vizBars = [];
    function initViz() {
        vizBars = Array.from(root.querySelectorAll(".ep-viz-bar"));
    }
    function triggerViz(intensity = 1, color = '#ff0055') {
        if (!vizBars.length) return;
        const center = Math.floor(vizBars.length / 2);
        vizBars.forEach((bar, i) => {
            const dist = Math.abs(center - i);
            const maxH = Math.max(5, 50 - dist * 2.5) * intensity;
            const h = Math.random() * maxH;
            bar.style.height = `${h}px`;
            bar.style.background = `linear-gradient(to top, ${color}, #fff)`;
            bar.style.boxShadow = `0 0 8px ${color}`;
            setTimeout(() => {
                if (!destroyed) bar.style.height = "2px";
            }, 100 + dist * 15);
        });
    }
    function screenShake() {
        const board = root.querySelector('.ep-board');
        if (!board) return;
        board.style.transition = 'transform 0.05s';
        board.style.transform = `translate(${(Math.random()-0.5)*8}px, ${(Math.random()-0.5)*8}px)`;
        setTimeout(() => {
            if (!destroyed) {
                board.style.transform = 'translate(0,0)';
            }
        }, 50);
    }
    initViz();

    const ov = {
        lobby: $('[data-ov="lobby"]'), over: $('[data-ov="over"]'), pause: $('[data-ov="pause"]'),
        cheat: $('[data-ov="cheat"]'), loops: $('[data-ov="loops"]'), help: $('[data-ov="help"]'),
    };


    function flashPad(i) {
        const el = padsEl.children[i];
        if (!el) return;
        el.classList.add("lit");
        
        // Ripple effect
        const rect = el.getBoundingClientRect();
        const ripple = document.createElement("span");
        ripple.className = "ripple";
        const size = Math.max(rect.width, rect.height);
        ripple.style.width = ripple.style.height = `${size}px`;
        ripple.style.left = `50%`;
        ripple.style.top = `50%`;
        ripple.style.marginLeft = `-${size/2}px`;
        ripple.style.marginTop = `-${size/2}px`;
        el.appendChild(ripple);
        setTimeout(() => {
            if (!destroyed) {
                el.classList.remove("lit");
                ripple.remove();
            }
        }, 600);
        
        triggerViz(0.8 + Math.random() * 0.4, HUES[i]);
        
        // Screen shake for Kick (index 0) and Snare (index 1)
        if (i === 0 || i === 1) screenShake();
    }

    /* ---------------- render ---------------- */
    function livesHTML(n) {
        let h = "";
        for (let i = 0; i < LIVES; i++) h += `<span class="ep-life${i < n ? "" : " off"}"></span>`;
        return h;
    }
    function statusText() {
        if (uiMode === "free") return ["Tap pads to jam.", ""];
        if (uiMode === "loop")
            return [`Loop · ${loop.playing ? "Playing" : "Paused"} · ${loop.hits.length} hits · Rec ${loop.record ? "on" : "off"}`, ""];
        const lead = seatLabel(state.leader), fol = seatLabel(follower());
        switch (state.phase) {
            case "lobby": return ["Press Start.", ""];
            case "lead": return [state.leader === mySeat() ? `You lead — play a pattern (${CYCLES.lead} loops).` : `${lead} is composing…`, ""];
            case "preview": return [`Listen — ${lead}'s pattern.`, ""];
            case "input": return [follower() === mySeat() ? `Your turn — echo it (${CYCLES.input} loops).` : `${fol} echoes…`, ""];
            case "bot": return ["Bot echoes…", ""];
            case "end": {
                const r = state.result; if (!r) return ["", ""];
                if (r.ok) return [`Clean echo! ${seatLabel(r.seat)} +1.`, "good"];
                const shielded = state.shields[r.seat];
                return [`Missed ${r.matched}/${r.total} — ${seatLabel(r.seat)} ${shielded ? "shielded (cheat)" : "-1 life"}.`, "bad"];
            }
            case "over": return [state.winner === mySeat() ? "You win!" : `${seatLabel(state.winner)} wins.`, state.winner === mySeat() ? "good" : "bad"];
        }
        return ["", ""];
    }
    function paintSteps(cur) {
        const marks = uiMode === "loop" ? loop.hits
            : (uiMode === "battle" && (state.phase === "lead" || state.phase === "input")) ? state.hits : [];
        const hints = uiMode === "battle" && cheats.reveal && (state.phase === "preview" || state.phase === "input") ? state.events : [];
        for (let i = 0; i < STEPS; i++) {
            const el = stepsEl.children[i];
            const markHit = marks.find((h) => h.step === i);
            const isRec = Boolean(markHit);
            const isHint = hints.some((h) => h.step === i);
            
            el.className = "ep-bar"
                + (isRec ? " rec" : "")
                + (isHint ? " hint" : "")
                + (i === cur ? " cur" : "");
                
            if (isRec) {
                el.style.setProperty('--rec-color', HUES[markHit.pad]);
            } else {
                el.style.removeProperty('--rec-color');
            }
        }
    }
    function renderLoopList() {
        const el = $('[data-el="looplist"]');
        if (!saved.length) { el.innerHTML = `<div class="ep-empty">No recordings yet — make a loop and press Save.</div>`; return; }
        el.innerHTML = saved.map((l) =>
            `<div class="ep-loop-item"><span class="name">${l.name}</span><span class="meta">${l.hits.length} hits</span>` +
            `<button class="ep-btn" type="button" data-loop="play" data-id="${l.id}">Play</button>` +
            `<button class="ep-btn" type="button" data-loop="load" data-id="${l.id}">Load</button>` +
            `<button class="ep-btn" type="button" data-loop="del" data-id="${l.id}">✕</button></div>`
        ).join("");
    }
    function render() {
        if (destroyed) return;
        if (state.t0 !== prevT0) { prevT0 = state.t0; lastAbs = -1; prevHitsLen = 0; }
        const battle = uiMode === "battle";
        $('[data-hud="mode"]').textContent = online ? `Online · P${mySeat() + 1}` : ({ free: "Free jam", loop: "Loop studio", battle: "VS Bot" })[uiMode];
        $('[data-hud="best"]').textContent = best > 0 ? `R${best}` : "—";
        $('[data-hud="score"]').textContent = battle ? String(state.scores[mySeat()]) : uiMode === "loop" ? String(loop.hits.length) : "0";
        $('[data-hud="step"]').textContent = battle ? String(state.round) : "0";
        for (const m of ["free", "loop", "battle"]) $(`[data-act="tab-${m}"]`).hidden = online;
        for (const m of ["free", "loop", "battle"]) $(`[data-act="tab-${m}"]`).classList.toggle("on", uiMode === m);
        $('[data-el="loopsbtn"]').hidden = uiMode !== "loop";
        const muteLabel = $('[data-el="mute"]').querySelector(".gui-btn-label");
        if (muteLabel) muteLabel.textContent = muted ? "Unmute" : "Mute";
        $('[data-el="mute"]').classList.toggle("on", muted);
        $('[data-el="mute"]').setAttribute("aria-label", muted ? "Unmute sound" : "Mute sound");

        const [txt, cls] = statusText();
        statusEl.textContent = txt;
        statusChip.className = "gui-chip ep-chip ep-status" + (cls ? " " + cls : "");

        $('[data-el="battleInfo"]').hidden = !battle;
        $('[data-el="transport"]').hidden = uiMode !== "loop";
        if (battle) {
            const me = mySeat(), op = 1 - me;
            $('[data-el="me-lives"]').innerHTML = livesHTML(state.lives[me]);
            $('[data-el="op-lives"]').innerHTML = livesHTML(state.lives[op]);
            $('[data-el="me-score"]').textContent = state.scores[me];
            $('[data-el="op-score"]').textContent = state.scores[op];
            $('[data-el="lead"]').textContent = state.phase === "lobby" ? "—" : seatLabel(state.leader);
        }
        if (uiMode === "loop") {
            $('[data-el="play"]').textContent = loop.playing ? "Pause" : "Play";
            $('[data-el="rec"]').classList.toggle("on", loop.record);
            $('[data-el="save"]').disabled = loop.hits.length === 0;
            renderLoopList();
        }
        const cheatState = {
            lives: state.shields[mySeat()], slow: state.stepMs !== BASE_STEP,
            lenient: state.tols[mySeat()] > TOL, reveal: cheats.reveal, auto: cheats.auto,
        };
        root.querySelectorAll("[data-cheat]").forEach((b) => {
            const on = cheatState[b.dataset.cheat];
            b.classList.toggle("on", on);
            const em = b.querySelector("em");
            if (em) em.textContent = on ? "ON" : "OFF";
        });

        ov.lobby.hidden = !(battle && state.phase === "lobby") || cheatsOpen || helpOpen || loopsOpen || paused;
        ov.over.hidden = !(battle && state.phase === "over") || cheatsOpen || helpOpen || loopsOpen || paused;
        ov.pause.hidden = !paused || cheatsOpen || helpOpen || loopsOpen;
        ov.cheat.hidden = !cheatsOpen || helpOpen;
        ov.loops.hidden = !loopsOpen || helpOpen;
        ov.help.hidden = !helpOpen;
        if (battle && state.phase === "over" && !helpOpen && !cheatsOpen && !loopsOpen && !paused) {
            const win = state.winner === mySeat();
            $('[data-el="over-title"]').textContent = win ? "You win!" : `${seatLabel(state.winner)} wins`;
            $('[data-el="over-sub"]').textContent = `Rounds: ${state.round} · Score ${state.scores[mySeat()]} – ${state.scores[1 - mySeat()]}`;
        }

        $('[data-help]').classList.toggle("on", helpOpen);
        $('[data-cheats]').classList.toggle("on", cheatsOpen || anyCheatActive());
        $('[data-el="loopsbtn"]').classList.toggle("on", loopsOpen);
        ui.setButton("pause", {
            label: paused ? "Resume" : "Pause",
            icon: paused ? "play" : "pause",
        });
        paintSteps(uiMode === "loop" ? Math.floor(loop.pos / BASE_STEP) % STEPS : (battle && state.t0 ? battleClock().s : -1));
    }

    /* ---------------- network plumbing (template pattern) ---------------- */
    function publish() {
        render();
        if (online && room.isHost) room.publishState(state).catch(console.warn);
    }
    function submitAction(action) {
        if (online && !room.isHost) { room.sendAction(action).catch(console.warn); return; }
        applyAction(action, playerIndex);
    }
    function applyAction(action, actor) {
        if (!action || typeof action !== "object") return;
        const seat = seatOfActor(actor);
        if (action.type === "start") {
            if (state.phase === "lobby" || state.phase === "over") startBattle();
        } else if (action.type === "restart") {
            startBattle();
        } else if (action.type === "hit") {
            const pad = action.pad | 0, step = action.step | 0, cycle = action.cycle | 0;
            if (pad < 0 || pad >= PADS || step < 0 || step >= STEPS || cycle < 0) return;
            let ok = false;
            if (state.phase === "lead" && seat === state.leader && cycle < CYCLES.lead) {
                if (!state.hits.some((h) => h.step === step && h.pad === pad)) { state.hits.push({ step, pad, cycle }); ok = true; }
            } else if (state.phase === "input" && seat === follower() && cycle < CYCLES.input) {
                if (state.hits.length < 64) { state.hits.push({ step, pad, cycle }); ok = true; }
            }
            if (!ok) return;
            if (actor !== playerIndex) SOUNDS[pad]();
            flashPad(pad);
            publish();
        } else if (action.type === "cheat") {
            if (action.key === "lives") state.shields[seat] = !!action.on;
            else if (action.key === "lenient") state.tols[seat] = action.on ? 3 : TOL;
            else if (action.key === "slow") state.stepMs = action.on ? 240 : BASE_STEP;
            else return;
            publish();
        }
    }

    /* ---------------- battle flow (host only) ---------------- */
    function setPhase(p) {
        state.phase = p;
        state.t0 = Date.now();
        state.hits = [];
        state.botHits = p === "bot" ? genBotHits(state.events, state.round) : [];
        lastAbs = -1;
        publish();
    }
    function applyLevelConfig(levelNum) {
        const lvl = Math.max(1, levelNum | 0);
        const def = getLevelDef(lvl);
        state.levelNum = lvl;
        state.round = lvl;
        state.targetScore = online ? 0 : levelTarget(def);
        state.levelBpm = def.bpm;
        state.levelTol = levelTol(def);
        state.stepMs = online ? state.stepMs : levelStepMs(def);
        if (!online) state.tols = [state.tols[0] > levelTol(def) ? state.tols[0] : levelTol(def), state.tols[1]];
        return def;
    }
    function startBattle(levelNum) {
        const startLevel = !online ? Math.max(1, levelNum | 0 || campaign.maxUnlocked || 1) : 1;
        state.hostSeat = online ? (Math.random() < 0.5 ? 0 : 1) : 0;
        state.leader = online ? (Math.random() < 0.5 ? 0 : 1) : 1;
        state.round = startLevel;
        state.levelNum = startLevel;
        state.lives = [LIVES, LIVES];
        state.scores = [0, 0];
        state.result = null; state.winner = null; state.events = []; state.hits = [];
        const hostName = (roomData?.players?.[0]?.name) || (isHost ? playerName : "Player 1");
        const guestName = (roomData?.players?.[1]?.name) || "Player 2";
        state.names = ["", ""];
        state.names[state.hostSeat] = online ? hostName : playerName;
        state.names[1 - state.hostSeat] = online ? guestName : "Bot";
        const def = applyLevelConfig(startLevel);
        if (!online) {
            state.events = def.events.map((e) => ({ step: e.step, pad: e.pad }));
            setPhase("preview");
        } else if (isBot(state.leader)) { state.events = makeEvents(1); setPhase("preview"); }
        else setPhase("lead");
    }
    function judge() {
        const fol = follower(), tol = state.tols[fol];
        const botEcho = state.phase === "bot";
        const pool = botEcho ? state.botHits : state.hits;
        const cycles = botEcho ? 1 : CYCLES.input;
        let bestRes = { matched: -1, extras: 0, total: state.events.length };
        for (let cy = 0; cy < cycles; cy++) {
            const r = matchEvents(pool.filter((h) => h.cycle === cy), state.events, tol);
            if (r.matched > bestRes.matched || (r.matched === bestRes.matched && r.extras < bestRes.extras)) bestRes = r;
        }
        const target = (!online && uiMode === "battle") ? (state.targetScore || state.events.length) : state.events.length;
        const ok = (!online && uiMode === "battle") ? (bestRes.matched >= target) : (bestRes.matched === bestRes.total && bestRes.extras === 0);
        if (ok) state.scores[fol] += (!online && uiMode === "battle") ? Math.max(1, bestRes.matched) : 1;
        else if (!state.shields[fol]) state.lives[fol]--;
        state.result = { seat: fol, ok, ...bestRes, target };
        state.phase = "end";
        state.until = Date.now() + 1500;
        publish();
    }
    function afterEnd() {
        const dead = state.lives.findIndex((l) => l <= 0);
        if (!online && uiMode === "battle") {
            const passed = state.result && state.result.ok;
            if (passed) {
                const cleared = state.levelNum | 0;
                campaign.bestLevel = Math.max(campaign.bestLevel || 0, cleared);
                campaign.maxUnlocked = Math.max(campaign.maxUnlocked || 1, Math.min(CAMPAIGN_LEVELS + 999, cleared + 1));
                campaign.bestScore = Math.max(campaign.bestScore || 0, state.scores[mySeat()] | 0);
                if (!cheatsUsed && !anyCheatActive()) saveCampaign(campaign);
                best = campaign.bestLevel;
                if (state.lives[mySeat()] <= 0) {
                    state.winner = 1 - mySeat();
                    state.phase = "over";
                    publish();
                    return;
                }
                state.levelNum = cleared + 1;
                state.round = state.levelNum;
                state.leader = 1; // bot leads curated pattern
                state.result = null; state.hits = [];
                const def = applyLevelConfig(state.levelNum);
                state.events = def.events.map((e) => ({ step: e.step, pad: e.pad }));
                setPhase("preview");
                return;
            }
            if (dead >= 0) {
                state.winner = 1 - dead;
                state.phase = "over";
                publish();
                return;
            }
            // failed but still alive: retry same level
            state.leader = 1;
            state.result = null; state.hits = [];
            const def = applyLevelConfig(state.levelNum);
            state.events = def.events.map((e) => ({ step: e.step, pad: e.pad }));
            setPhase("preview");
            return;
        }
        if (dead >= 0) {
            state.winner = 1 - dead;
            state.phase = "over";
            if (!cheatsUsed && !anyCheatActive() && state.round > best) { best = state.round; saveJSON(META.bestKey, best); }
            publish();
            return;
        }
        state.round++;
        state.leader = Math.random() < 0.5 ? 0 : 1; // random leader every round
        if (isBot(state.leader)) { state.events = makeEvents(state.round); setPhase("preview"); }
        else setPhase("lead");
    }
    function hostAdvance(now) {
        const p = state.phase;
        if (p === "end") { if (now >= state.until) afterEnd(); return; }
        if (!CYCLES[p] || now < state.t0 + phaseDur(p)) return;
        if (p === "lead") {
            const evs = state.hits.map(({ step, pad }) => ({ step, pad }));
            if (!online && uiMode === "battle") {
                const def = getLevelDef(state.levelNum || state.round || 1);
                state.events = evs.length >= 2 ? evs : def.events.map((e) => ({ step: e.step, pad: e.pad }));
            } else {
                state.events = evs.length >= 2 ? evs : makeEvents(state.round);
            }
            setPhase("preview");
        } else if (p === "preview") {
            setPhase(isBot(follower()) ? "bot" : "input");
        } else if (p === "input" || p === "bot") {
            judge();
        }
    }

    /* ---------------- clock / ticker ---------------- */
    function onBattleStep(s, cycle) {
        if (state.phase === "preview") {
            for (const ev of state.events) if (ev.step === s) { SOUNDS[ev.pad](); flashPad(ev.pad); }
        } else if (state.phase === "bot" && cycle === 0) {
            for (const h of state.botHits) if (h.step === s) { SOUNDS[h.pad](); flashPad(h.pad); }
        } else if (state.phase === "input" && cycle === 0 && cheats.auto && mySeat() === follower()) {
            for (const ev of state.events) if (ev.step === s) doHit(ev.pad);
        }
    }
    const ticker = setInterval(() => {
        if (destroyed || isFrozen()) return;
        const now = Date.now();
        if (uiMode === "loop") {
            if (loop.playing) {
                loop.pos += now - loop.last;
                const abs = Math.floor(loop.pos / BASE_STEP);
                if (abs !== lastLoopAbs) {
                    lastLoopAbs = abs;
                    const s = abs % STEPS;
                    for (const h of loop.hits) if (h.step === s) { SOUNDS[h.pad](); flashPad(h.pad); }
                }
            }
            loop.last = now;
            paintSteps(Math.floor(loop.pos / BASE_STEP) % STEPS);
        } else if (uiMode === "battle") {
            if (state.t0 && CYCLES[state.phase]) {
                const c = battleClock();
                if (c.abs !== lastAbs) { lastAbs = c.abs; onBattleStep(c.s, c.cycle); }
                paintSteps(c.s);
            }
            if (isHost) hostAdvance(now);
        }
    }, 25);

    /* ---------------- pad input ---------------- */
    function doHit(pad) {
        if (destroyed || isFrozen()) return;
        actx();
        SOUNDS[pad]();
        flashPad(pad);
        if (uiMode === "loop") {
            if (loop.record) {
                if (!loop.playing) { loop.playing = true; loop.pos = 0; loop.last = Date.now(); lastLoopAbs = -1; }
                const st = Math.round(loop.pos / BASE_STEP) % STEPS;
                if (!loop.hits.some((h) => h.step === st && h.pad === pad)) loop.hits.push({ step: st, pad });
                render();
            }
            return;
        }
        if (uiMode !== "battle" || !state.t0) return;
        const c = battleClock();
        if ((state.phase === "lead" && mySeat() === state.leader) ||
            (state.phase === "input" && mySeat() === follower())) {
            submitAction({ type: "hit", pad, step: c.s, cycle: c.cycle });
        }
    }

    /* ---------------- overlays / freeze ---------------- */
    function shiftAnchors(ms) {
        if (ms <= 0) return;
        if (!online || isHost) {
            if (state.t0) { state.t0 += ms; prevT0 = state.t0; }
            if (state.until) state.until += ms;
        }
        if (loop.last) loop.last += ms;
        if (online && isHost) publish();
    }
    function syncFreeze() {
        const shouldFreeze = isFrozen();
        if (shouldFreeze === frozen) return;
        if (shouldFreeze) pauseStart = Date.now();
        else { shiftAnchors(Date.now() - pauseStart); pauseStart = 0; }
        frozen = shouldFreeze;
    }
    function setPause(on) {
        paused = Boolean(on);
        if (paused) { cheatsOpen = false; loopsOpen = false; }
        syncFreeze(); render();
    }
    function toggleHelp(on) {
        helpOpen = typeof on === "boolean" ? on : !helpOpen;
        if (helpOpen) { cheatsOpen = false; loopsOpen = false; paused = false; }
        syncFreeze(); render();
    }
    function toggleCheatsPanel(on) {
        cheatsOpen = typeof on === "boolean" ? on : !cheatsOpen;
        if (cheatsOpen) { helpOpen = false; loopsOpen = false; paused = false; }
        syncFreeze(); render();
    }
    function toggleLoops(on) {
        loopsOpen = typeof on === "boolean" ? on : !loopsOpen;
        if (loopsOpen) { helpOpen = false; cheatsOpen = false; paused = false; }
        syncFreeze(); render();
    }
    function closeTopOverlay() {
        if (helpOpen) { toggleHelp(false); return true; }
        if (cheatsOpen) { toggleCheatsPanel(false); return true; }
        if (loopsOpen) { toggleLoops(false); return true; }
        if (paused) { setPause(false); return true; }
        return false;
    }
    function restartGame() {
        helpOpen = false; cheatsOpen = false; loopsOpen = false; paused = false;
        syncFreeze();
        if (uiMode === "loop") {
            loop.pos = 0; lastLoopAbs = -1; loop.playing = true; loop.last = Date.now();
        } else if (uiMode === "battle") {
            submitAction({ type: "restart", levelNum: !online ? (state.levelNum || campaign.maxUnlocked || 1) : (state.round || 1) });
        }
        render();
    }

    /* ---------------- UI actions ---------------- */
    function setUiMode(m) {
        if (online || uiMode === m) return;
        loop.playing = false;
        if (m !== "battle") state = freshState();
        uiMode = m;
        helpOpen = false; cheatsOpen = false; loopsOpen = false; paused = false;
        syncFreeze(); render();
    }
    function toggleCheat(key) {
        if (key === "reveal" || key === "auto") {
            cheats[key] = !cheats[key];
            if (cheats[key]) cheatsUsed = true;
            render();
        } else {
            const cur = key === "lives" ? state.shields[mySeat()] : key === "lenient" ? state.tols[mySeat()] > TOL : state.stepMs !== BASE_STEP;
            if (!cur) cheatsUsed = true;
            submitAction({ type: "cheat", key, on: !cur });
        }
    }
    function loopAction(act, id) {
        const item = saved.find((l) => l.id === id);
        if (act === "del") { saved = saved.filter((l) => l.id !== id); saveJSON("edmPadLoops", saved); render(); return; }
        if (!item) return;
        loop.hits = item.hits.map((h) => ({ ...h }));
        loop.pos = 0; lastLoopAbs = -1;
        loop.playing = act === "play";
        loop.last = Date.now();
        render();
    }
    function handleClick(event) {
        const t = event.target;
        if (t.closest("[data-exit]")) { onExit(); return; }
        if (t.closest("[data-help-close]")) { toggleHelp(false); return; }
        if (t.closest("[data-help]")) { toggleHelp(); return; }
        if (t.closest("[data-cheat-close]")) { toggleCheatsPanel(false); return; }
        if (t.closest("[data-close-loops]")) { toggleLoops(false); return; }
        if (t.closest("[data-pause]") || t.closest("[data-resume]")) {
            if (t.closest("[data-resume]")) { setPause(false); return; }
            if (!closeTopOverlay()) setPause(true);
            return;
        }
        if (t.closest("[data-restart]")) { restartGame(); return; }
        if (t.closest("[data-start]")) { submitAction({ type: "start", levelNum: !online ? (campaign.maxUnlocked || 1) : 1 }); return; }
        if (t.closest("[data-cheats]")) { toggleCheatsPanel(); return; }
        const cheatBtn = t.closest("[data-cheat]");
        if (cheatBtn) { toggleCheat(cheatBtn.dataset.cheat); return; }
        const loopBtn = t.closest("[data-loop]");
        if (loopBtn) { loopAction(loopBtn.dataset.loop, Number(loopBtn.dataset.id)); return; }
        const btn = t.closest("[data-act]");
        if (!btn) return;
        switch (btn.dataset.act) {
            case "tab-free": setUiMode("free"); break;
            case "tab-loop": setUiMode("loop"); break;
            case "tab-battle": setUiMode("battle"); break;
            case "loops": toggleLoops(); break;
            case "mute": muted = !muted; render(); break;
            case "start": submitAction({ type: "start", levelNum: !online ? (campaign.maxUnlocked || 1) : 1 }); break;
            case "play":
                loop.playing = !loop.playing; loop.last = Date.now(); render(); break;
            case "stop":
                loop.playing = false; loop.pos = 0; lastLoopAbs = -1; render(); break;
            case "restart-loop":
                loop.pos = 0; lastLoopAbs = -1; loop.playing = true; loop.last = Date.now(); render(); break;
            case "rec": loop.record = !loop.record; render(); break;
            case "clear": loop.hits = []; render(); break;
            case "save":
                if (loop.hits.length) {
                    saved.push({ id: Date.now(), name: `Loop ${saved.length + 1}`, hits: loop.hits.map((h) => ({ ...h })) });
                    saveJSON("edmPadLoops", saved); render();
                }
                break;
        }
    }
    function handlePointer(event) {
        if (destroyed || isFrozen() || event.target.closest(".gui-ov,[data-ov]")) return;
        const el = event.target.closest("[data-pad]");
        if (el) { event.preventDefault(); doHit(Number(el.dataset.pad)); }
    }
    function handleKey(event) {
        if (destroyed || event.repeat) return;
        if (event.target.closest?.("input,textarea,[contenteditable]")) return;
        const k = event.key, code = event.code;
        if (code === "KeyH" || k === "?") { toggleHelp(); event.preventDefault(); return; }
        if (code === "KeyC") { if (!helpOpen) toggleCheatsPanel(); event.preventDefault(); return; }
        if (code === "KeyP" || k === "Escape") {
            if (!closeTopOverlay()) setPause(true);
            event.preventDefault(); return;
        }
        if (code === "KeyR") {
            if (isFrozen()) closeTopOverlay(); else restartGame();
            event.preventDefault(); return;
        }
        if (isFrozen()) {
            if (k === " " || code === "Space" || k === "Enter") { closeTopOverlay(); event.preventDefault(); }
            return;
        }
        if (k >= "1" && k <= "8") { doHit(Number(k) - 1); return; }
        if (k === " " || code === "Space") {
            event.preventDefault();
            if (uiMode === "loop") { loop.playing = !loop.playing; loop.last = Date.now(); render(); }
            else if (uiMode === "battle" && (state.phase === "lobby" || state.phase === "over")) submitAction({ type: "start", levelNum: !online ? (campaign.maxUnlocked || 1) : 1 });
            return;
        }
        if (k === "s" || k === "S") { if (uiMode === "loop") { loop.playing = false; loop.pos = 0; lastLoopAbs = -1; render(); } }
    }

    root.addEventListener("click", handleClick);
    root.addEventListener("pointerdown", handlePointer);
    document.addEventListener("keydown", handleKey);

    /* ---------------- boot ---------------- */
    if (online) {
        room.onRoom((nextRoom) => { if (destroyed) return; roomData = nextRoom; render(); });
        if (room.isHost) {
            state = freshState();
            publish();
            room.onAction((action) => { if (!destroyed) applyAction(action, 1); });
        } else {
            room.onState((nextState) => {
                if (destroyed || !nextState) return;
                const hitter = nextState.phase === "lead" ? nextState.leader : 1 - nextState.leader;
                if (nextState.t0 === state.t0 && nextState.hits.length > prevHitsLen && hitter !== mySeat()) {
                    const h = nextState.hits[nextState.hits.length - 1];
                    SOUNDS[h.pad](); flashPad(h.pad);
                }
                prevHitsLen = nextState.hits.length;
                state = nextState;
                render();
            });
        }
    } else {
        state = freshState();
    }
    syncFreeze();
    render();

    return {
        destroy() {
      removeGameStyle(((typeof META!=="undefined"&&META.id)||"edm-pad"));
            destroyed = true;
            clearInterval(ticker);
            root.removeEventListener("click", handleClick);
            root.removeEventListener("pointerdown", handlePointer);
            document.removeEventListener("keydown", handleKey);
            loop.playing = false;
            try { if (AC) AC.close(); } catch (e) { }
            root.replaceChildren();
        },
    };
}