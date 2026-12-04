/* ==== GAME: word-search.js ==== */
/*
  - File ini mengikuti template game baru (META + mount).
  - id harus sama dengan nama file tanpa .js  ->  "word-search"
  - Setelah menambah/mengubah file ini, jalankan:
      node tools/build-games-manifest.mjs
*/

export const META = {
    id: "word-search",
    name: "Word Search",
    category: "words",
    catLabel: "Word",
    desc: "Find hidden words in the grid across 100 handcrafted campaign levels, then endless generated levels from 101+. Drag, tap, or use the keyboard — two misses in a row unlock a hint.",
    art: '<svg viewBox="0 0 48 48" width="54" height="54" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="7" y="7" width="34" height="34" rx="4"/><path d="M7 15.5h34M7 24h34M7 32.5h34M15.5 7v34M24 7v34M32.5 7v34"/><rect x="9.5" y="19.8" width="29" height="8.4" rx="4.2" fill="#4f46e5" stroke="none" opacity=".85"/></svg>',
    bg: ["#eef2ff", "#c7d2fe"],
    bestKey: "wordSearchCampaignV1",
};

import { iconSVG } from "../JS/icons.js";
import { createGameShell, ensureGameStyle, removeGameStyle } from "../JS/game-ui.js";

const GAME_CSS = `
/* ---- word-search (.wse) ---- */
.wse.game-fill>[data-board].wse-board{position:relative;display:flex;flex-direction:column;flex:1 1 auto;min-height:0;aspect-ratio:auto;padding:12px;overflow:hidden}
.wse.game-fill>[data-board].wse-board:has(.gui-ov:not([hidden])){min-height:min(70dvh,620px)}
.wse-main{display:flex;gap:16px;flex:1 1 auto;min-height:0;align-items:stretch}
.wse-boardcol{display:flex;flex-direction:column;align-items:center;gap:10px;flex:1 1 auto;min-width:0;min-height:0}
.wse-grid{display:grid;grid-template-columns:repeat(10,minmax(0,1fr));gap:4px;width:min(100%,520px);aspect-ratio:1;user-select:none;touch-action:none;outline:none}
.wse-cell{display:grid;place-items:center;aspect-ratio:1;border:1px solid var(--gui-line);border-radius:8px;background:var(--gui-surface);color:var(--gui-ink);font:700 clamp(12px,2.2vw,18px)/1 ui-monospace,SFMono-Regular,Menlo,monospace;cursor:pointer;transition:background .12s,border-color .12s,color .12s,transform .08s}
.wse-cell:hover{border-color:color-mix(in srgb,var(--gui-accent) 45%,var(--gui-line))}
.wse-cell.wse-sel{background:var(--gui-accent-soft);border-color:var(--gui-accent);color:var(--gui-accent)}
.wse-cell.wse-found{background:color-mix(in srgb,var(--gui-green) 18%,var(--gui-surface));border-color:color-mix(in srgb,var(--gui-green) 45%,var(--gui-line));color:var(--gui-green);font-weight:800}
.wse-cell.wse-reveal{background:color-mix(in srgb,var(--gui-amber) 12%,var(--gui-surface));border-color:color-mix(in srgb,var(--gui-amber) 35%,var(--gui-line))}
.wse-cell.wse-hint{box-shadow:inset 0 0 0 2px color-mix(in srgb,var(--gui-amber) 55%,transparent)}
.wse-cell.wse-hintpulse{animation:wse-hintpulse 1.1s ease-in-out 3}
.wse-cell.wse-cur{outline:2px solid var(--gui-accent);outline-offset:1px;z-index:1}
.wse-cell.wse-good{background:color-mix(in srgb,var(--gui-green) 28%,var(--gui-surface));border-color:var(--gui-green)}
.wse-cell.wse-bad{background:color-mix(in srgb,var(--gui-red) 14%,var(--gui-surface));border-color:color-mix(in srgb,var(--gui-red) 45%,var(--gui-line));animation:wse-shake .35s ease}
@keyframes wse-hintpulse{0%,100%{box-shadow:inset 0 0 0 2px color-mix(in srgb,var(--gui-amber) 55%,transparent)}50%{box-shadow:inset 0 0 0 2px var(--gui-amber),0 0 0 3px color-mix(in srgb,var(--gui-amber) 20%,transparent)}}
@keyframes wse-shake{0%,100%{transform:translateX(0)}25%{transform:translateX(-2px)}75%{transform:translateX(2px)}}
.wse-msg{margin:0;min-height:1.4em;font:600 12px/1.4 ui-monospace,SFMono-Regular,Menlo,monospace;color:var(--gui-muted);text-align:center}
.wse-side{flex:0 0 220px;min-width:0;display:flex;flex-direction:column;gap:14px;padding:12px;border:1px solid var(--gui-line);border-radius:12px;background:var(--gui-surface-soft);overflow:auto}
.wse-side h3{margin:0 0 8px;font:700 11px/1 ui-monospace,SFMono-Regular,Menlo,monospace;letter-spacing:.1em;text-transform:uppercase;color:var(--gui-muted)}
.wse-list,.wse-hints{list-style:none;margin:0;padding:0;display:flex;flex-direction:column;gap:6px}
.wse-item{display:flex;align-items:center;gap:8px;padding:7px 10px;border:1px solid var(--gui-line);border-radius:8px;background:var(--gui-surface);font:700 12px/1.2 ui-monospace,SFMono-Regular,Menlo,monospace;color:var(--gui-ink)}
.wse-item.wse-done{color:var(--gui-green);border-color:color-mix(in srgb,var(--gui-green) 30%,var(--gui-line));background:color-mix(in srgb,var(--gui-green) 8%,var(--gui-surface))}
.wse-item.wse-done .wse-word{text-decoration:line-through;text-decoration-color:color-mix(in srgb,var(--gui-green) 55%,transparent)}
.wse-coord{margin-left:auto;font:600 10px/1 ui-monospace,SFMono-Regular,Menlo,monospace;color:var(--gui-muted);font-style:normal}
.wse-hintchip{padding:7px 10px;border:1px solid color-mix(in srgb,var(--gui-amber) 30%,var(--gui-line));border-radius:8px;background:color-mix(in srgb,var(--gui-amber) 8%,var(--gui-surface));font:600 11px/1.35 ui-monospace,SFMono-Regular,Menlo,monospace;color:var(--gui-ink)}
.wse-hintchip b{color:var(--gui-amber)}
.wse-dot{width:8px;height:8px;border-radius:50%;background:var(--gui-accent);display:inline-block;flex:none}
.wse-cheatbadge{display:inline-flex;align-items:center;padding:2px 8px;border-radius:999px;background:color-mix(in srgb,var(--gui-amber) 14%,transparent);color:var(--gui-amber);font:700 10px/1 ui-monospace,SFMono-Regular,Menlo,monospace;letter-spacing:.04em}
.wse-rules{margin:10px 0 0;padding-left:18px;display:flex;flex-direction:column;gap:6px;color:var(--gui-muted);font-size:13px;line-height:1.45}
.wse-rules li::marker{color:var(--gui-accent)}
.wse .gui-pad.custom-pad{display:none;justify-content:center;padding:8px 0 0}
.wse.wse-pad-on .gui-pad.custom-pad{display:flex}
.wse-padwrap{display:flex;flex-direction:column;align-items:center;gap:8px}
.wse-pad{display:grid;grid-template-columns:repeat(3,52px);grid-template-rows:repeat(3,52px);gap:6px}
.wse-padbtn{display:grid;place-items:center;border:1px solid var(--gui-line);border-radius:12px;background:var(--gui-surface);color:var(--gui-ink);font:700 13px/1 ui-monospace,SFMono-Regular,Menlo,monospace;cursor:pointer;touch-action:manipulation;-webkit-user-select:none;user-select:none}
.wse-padbtn:hover{border-color:var(--gui-accent);color:var(--gui-accent)}
.wse-padbtn:active{transform:translateY(1px)}
.wse-padbtn.wse-up{grid-column:2;grid-row:1}
.wse-padbtn.wse-left{grid-column:1;grid-row:2}
.wse-padbtn.wse-ok{grid-column:2;grid-row:2;background:var(--gui-accent-soft);border-color:color-mix(in srgb,var(--gui-accent) 35%,var(--gui-line));color:var(--gui-accent);font-size:12px;letter-spacing:.04em}
.wse-padbtn.wse-right{grid-column:3;grid-row:2}
.wse-padbtn.wse-down{grid-column:2;grid-row:3}
.wse-padcancel{border:1px solid var(--gui-line);border-radius:10px;background:var(--gui-surface);color:var(--gui-muted);font:600 12px/1 ui-monospace,SFMono-Regular,Menlo,monospace;padding:8px 12px;cursor:pointer}
.wse-padcancel:hover:not(:disabled){color:var(--gui-ink);border-color:color-mix(in srgb,var(--gui-accent) 35%,var(--gui-line))}
.wse-padcancel:disabled{opacity:.45;cursor:default}
@media (max-width:900px){.wse-side{flex-basis:190px}}
@media (max-width:640px){
  .wse.game-fill>[data-board].wse-board{padding:8px}
  .wse-main{flex-direction:column;gap:10px}
  .wse-boardcol{width:100%;flex:none}
  .wse-grid{width:min(100%,420px);gap:3px}
  .wse-cell{border-radius:6px;font-size:clamp(11px,3.8vw,16px)}
  .wse-side{flex:none;width:100%;max-height:none;padding:10px;gap:10px}
  .wse-list{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:6px}
  .wse-item{padding:6px 8px;font-size:11px}
}
@media (pointer:coarse){.wse.wse-pad-on .gui-pad.custom-pad{display:flex}}
@media (prefers-reduced-motion:reduce){.wse-cell,.wse-padbtn{transition:none!important;animation:none!important}}
`;


/* ============================================================
   PURE LOGIC — seeded, deterministik, bisa dites (export _test)
   ============================================================ */
const SIZE = 10;
const WORD_COUNT = 6;
const POOL = [
    "MONKEY", "PENCIL", "SAILOR", "WIZARD", "TREASURE", "VOLCANO",
    "BUTTER", "PILLOW", "CACTUS", "DINNER", "GOLDEN", "MARBLE",
];
const DIRS = [
    [-1, 0], [1, 0], [0, -1], [0, 1],
    [-1, -1], [-1, 1], [1, -1], [1, 1],
];

/* 100 handcrafted predefined campaign levels (static data). Level 101+ uses generator. */
const LEVELS = [
  {
    "id": 1,
    "theme": "Farm Animals",
    "timeLimit": 0,
    "attempts": 0,
    "words": [
      {
        "word": "CAT",
        "clue": "Pet feline"
      },
      {
        "word": "COW",
        "clue": "Gives milk"
      },
      {
        "word": "PIG",
        "clue": "Pink farm animal"
      },
      {
        "word": "HEN",
        "clue": "Lays eggs"
      },
      {
        "word": "DUCK",
        "clue": "Quacks"
      },
      {
        "word": "GOAT",
        "clue": "Has horns"
      }
    ],
    "grid": [
      "QGISLGSABN",
      "TOGXRZMMGC",
      "AANNIDMBND",
      "PTLPLITIIS",
      "IHMQTDUCKB",
      "GNECMRAECZ",
      "GCBNMTHLSQ",
      "HTOQAAIETW",
      "XYLWIEAMNK",
      "FABXLKBNTW"
    ],
    "placements": [
      {
        "word": "CAT",
        "cells": [
          [
            4,
            7
          ],
          [
            5,
            6
          ],
          [
            6,
            5
          ]
        ]
      },
      {
        "word": "COW",
        "cells": [
          [
            6,
            1
          ],
          [
            7,
            2
          ],
          [
            8,
            3
          ]
        ]
      },
      {
        "word": "PIG",
        "cells": [
          [
            3,
            0
          ],
          [
            4,
            0
          ],
          [
            5,
            0
          ]
        ]
      },
      {
        "word": "HEN",
        "cells": [
          [
            4,
            1
          ],
          [
            5,
            2
          ],
          [
            6,
            3
          ]
        ]
      },
      {
        "word": "DUCK",
        "cells": [
          [
            4,
            5
          ],
          [
            4,
            6
          ],
          [
            4,
            7
          ],
          [
            4,
            8
          ]
        ]
      },
      {
        "word": "GOAT",
        "cells": [
          [
            0,
            1
          ],
          [
            1,
            1
          ],
          [
            2,
            1
          ],
          [
            3,
            1
          ]
        ]
      }
    ]
  },
  {
    "id": 2,
    "theme": "Colors",
    "timeLimit": 0,
    "attempts": 0,
    "words": [
      {
        "word": "RED",
        "clue": "Color of apple"
      },
      {
        "word": "BLUE",
        "clue": "Color of sky"
      },
      {
        "word": "GREEN",
        "clue": "Color of grass"
      },
      {
        "word": "PINK",
        "clue": "Light red"
      },
      {
        "word": "BLACK",
        "clue": "Darkest color"
      },
      {
        "word": "WHITE",
        "clue": "Snow color"
      }
    ],
    "grid": [
      "LYJTRDROLD",
      "FYQEOZESJJ",
      "OTHIZMURIQ",
      "BLACKULBDI",
      "AGMNJGBUSM",
      "FOQRKQRUYJ",
      "FTWTANWEEF",
      "BVQIOVIPEX",
      "BYDPQNTPFN",
      "ETIHWEPIZO"
    ],
    "placements": [
      {
        "word": "RED",
        "cells": [
          [
            2,
            7
          ],
          [
            1,
            6
          ],
          [
            0,
            5
          ]
        ]
      },
      {
        "word": "BLUE",
        "cells": [
          [
            4,
            6
          ],
          [
            3,
            6
          ],
          [
            2,
            6
          ],
          [
            1,
            6
          ]
        ]
      },
      {
        "word": "GREEN",
        "cells": [
          [
            4,
            5
          ],
          [
            5,
            6
          ],
          [
            6,
            7
          ],
          [
            7,
            8
          ],
          [
            8,
            9
          ]
        ]
      },
      {
        "word": "PINK",
        "cells": [
          [
            8,
            7
          ],
          [
            7,
            6
          ],
          [
            6,
            5
          ],
          [
            5,
            4
          ]
        ]
      },
      {
        "word": "BLACK",
        "cells": [
          [
            3,
            0
          ],
          [
            3,
            1
          ],
          [
            3,
            2
          ],
          [
            3,
            3
          ],
          [
            3,
            4
          ]
        ]
      },
      {
        "word": "WHITE",
        "cells": [
          [
            9,
            4
          ],
          [
            9,
            3
          ],
          [
            9,
            2
          ],
          [
            9,
            1
          ],
          [
            9,
            0
          ]
        ]
      }
    ]
  },
  {
    "id": 3,
    "theme": "Fruits",
    "timeLimit": 0,
    "attempts": 0,
    "words": [
      {
        "word": "APPLE",
        "clue": "Red fruit"
      },
      {
        "word": "MANGO",
        "clue": "Tropical fruit"
      },
      {
        "word": "GRAPE",
        "clue": "Small bunch fruit"
      },
      {
        "word": "LEMON",
        "clue": "Sour yellow"
      },
      {
        "word": "PEACH",
        "clue": "Fuzzy fruit"
      },
      {
        "word": "MELON",
        "clue": "Big juicy fruit"
      }
    ],
    "grid": [
      "QBNCXDUYVS",
      "NJGUMEPRAA",
      "OHMRLATIHP",
      "LTBPQBNCTC",
      "ESPLGLAGOT",
      "MAMREEBWOP",
      "DCAMPPISCU",
      "JPOYYSIRUW",
      "ENPOONNLXA",
      "XOKJBEABII"
    ],
    "placements": [
      {
        "word": "APPLE",
        "cells": [
          [
            5,
            1
          ],
          [
            4,
            2
          ],
          [
            3,
            3
          ],
          [
            2,
            4
          ],
          [
            1,
            5
          ]
        ]
      },
      {
        "word": "MANGO",
        "cells": [
          [
            1,
            4
          ],
          [
            2,
            5
          ],
          [
            3,
            6
          ],
          [
            4,
            7
          ],
          [
            5,
            8
          ]
        ]
      },
      {
        "word": "GRAPE",
        "cells": [
          [
            4,
            4
          ],
          [
            5,
            3
          ],
          [
            6,
            2
          ],
          [
            7,
            1
          ],
          [
            8,
            0
          ]
        ]
      },
      {
        "word": "LEMON",
        "cells": [
          [
            4,
            5
          ],
          [
            5,
            4
          ],
          [
            6,
            3
          ],
          [
            7,
            2
          ],
          [
            8,
            1
          ]
        ]
      },
      {
        "word": "PEACH",
        "cells": [
          [
            6,
            4
          ],
          [
            5,
            5
          ],
          [
            4,
            6
          ],
          [
            3,
            7
          ],
          [
            2,
            8
          ]
        ]
      },
      {
        "word": "MELON",
        "cells": [
          [
            5,
            0
          ],
          [
            4,
            0
          ],
          [
            3,
            0
          ],
          [
            2,
            0
          ],
          [
            1,
            0
          ]
        ]
      }
    ]
  },
  {
    "id": 4,
    "theme": "Body",
    "timeLimit": 0,
    "attempts": 0,
    "words": [
      {
        "word": "HAND",
        "clue": "Has fingers"
      },
      {
        "word": "HEAD",
        "clue": "Top of body"
      },
      {
        "word": "FACE",
        "clue": "Has eyes"
      },
      {
        "word": "FOOT",
        "clue": "You walk on it"
      },
      {
        "word": "NOSE",
        "clue": "You smell with it"
      },
      {
        "word": "KNEE",
        "clue": "Leg joint"
      }
    ],
    "grid": [
      "GDAEHJEXXF",
      "SOORXKLASR",
      "VHANDGJUFW",
      "CXGXCLTOZZ",
      "NNENLLOJES",
      "UHXSSTQPZR",
      "CWUUOYXWSE",
      "ACFXPNBAXC",
      "WKPSEENKXA",
      "DYRBCLCIMF"
    ],
    "placements": [
      {
        "word": "HAND",
        "cells": [
          [
            2,
            1
          ],
          [
            2,
            2
          ],
          [
            2,
            3
          ],
          [
            2,
            4
          ]
        ]
      },
      {
        "word": "HEAD",
        "cells": [
          [
            0,
            4
          ],
          [
            0,
            3
          ],
          [
            0,
            2
          ],
          [
            0,
            1
          ]
        ]
      },
      {
        "word": "FACE",
        "cells": [
          [
            9,
            9
          ],
          [
            8,
            9
          ],
          [
            7,
            9
          ],
          [
            6,
            9
          ]
        ]
      },
      {
        "word": "FOOT",
        "cells": [
          [
            2,
            8
          ],
          [
            3,
            7
          ],
          [
            4,
            6
          ],
          [
            5,
            5
          ]
        ]
      },
      {
        "word": "NOSE",
        "cells": [
          [
            7,
            5
          ],
          [
            6,
            4
          ],
          [
            5,
            3
          ],
          [
            4,
            2
          ]
        ]
      },
      {
        "word": "KNEE",
        "cells": [
          [
            8,
            7
          ],
          [
            8,
            6
          ],
          [
            8,
            5
          ],
          [
            8,
            4
          ]
        ]
      }
    ]
  },
  {
    "id": 5,
    "theme": "Home",
    "timeLimit": 0,
    "attempts": 0,
    "words": [
      {
        "word": "DOOR",
        "clue": "You open it"
      },
      {
        "word": "WALL",
        "clue": "Room side"
      },
      {
        "word": "ROOF",
        "clue": "Top of house"
      },
      {
        "word": "ROOM",
        "clue": "Space inside"
      },
      {
        "word": "LAMP",
        "clue": "Gives light"
      },
      {
        "word": "SOFA",
        "clue": "Soft seat"
      }
    ],
    "grid": [
      "MYDAJAGOUD",
      "MUBXVNSAJO",
      "GETFRTKIMO",
      "FKSOMUVEIR",
      "CVJOMERULO",
      "LKQRROOMAB",
      "LLNUTKSAMJ",
      "ANWSCOEOPR",
      "WNBCFVRPIG",
      "EUTAHAXFEM"
    ],
    "placements": [
      {
        "word": "DOOR",
        "cells": [
          [
            0,
            9
          ],
          [
            1,
            9
          ],
          [
            2,
            9
          ],
          [
            3,
            9
          ]
        ]
      },
      {
        "word": "WALL",
        "cells": [
          [
            8,
            0
          ],
          [
            7,
            0
          ],
          [
            6,
            0
          ],
          [
            5,
            0
          ]
        ]
      },
      {
        "word": "ROOF",
        "cells": [
          [
            5,
            3
          ],
          [
            4,
            3
          ],
          [
            3,
            3
          ],
          [
            2,
            3
          ]
        ]
      },
      {
        "word": "ROOM",
        "cells": [
          [
            5,
            4
          ],
          [
            5,
            5
          ],
          [
            5,
            6
          ],
          [
            5,
            7
          ]
        ]
      },
      {
        "word": "LAMP",
        "cells": [
          [
            4,
            8
          ],
          [
            5,
            8
          ],
          [
            6,
            8
          ],
          [
            7,
            8
          ]
        ]
      },
      {
        "word": "SOFA",
        "cells": [
          [
            6,
            6
          ],
          [
            7,
            5
          ],
          [
            8,
            4
          ],
          [
            9,
            3
          ]
        ]
      }
    ]
  },
  {
    "id": 6,
    "theme": "School",
    "timeLimit": 0,
    "attempts": 0,
    "words": [
      {
        "word": "BOOK",
        "clue": "You read it"
      },
      {
        "word": "DESK",
        "clue": "Study table"
      },
      {
        "word": "PEN",
        "clue": "Ink tool"
      },
      {
        "word": "TEST",
        "clue": "Exam"
      },
      {
        "word": "READ",
        "clue": "Use a book"
      },
      {
        "word": "MATH",
        "clue": "Numbers subject"
      }
    ],
    "grid": [
      "VZAIVUYKDL",
      "BXMATHCDFK",
      "KSHVDBNVOH",
      "NDIAYVHOMK",
      "NNELXRBRBN",
      "BRXXCIEING",
      "UFUQEJKPQT",
      "ENJMFSODSS",
      "UEVPEOJEVM",
      "UPVDPPTYNC"
    ],
    "placements": [
      {
        "word": "BOOK",
        "cells": [
          [
            4,
            6
          ],
          [
            3,
            7
          ],
          [
            2,
            8
          ],
          [
            1,
            9
          ]
        ]
      },
      {
        "word": "DESK",
        "cells": [
          [
            9,
            3
          ],
          [
            8,
            4
          ],
          [
            7,
            5
          ],
          [
            6,
            6
          ]
        ]
      },
      {
        "word": "PEN",
        "cells": [
          [
            9,
            1
          ],
          [
            8,
            1
          ],
          [
            7,
            1
          ]
        ]
      },
      {
        "word": "TEST",
        "cells": [
          [
            9,
            6
          ],
          [
            8,
            7
          ],
          [
            7,
            8
          ],
          [
            6,
            9
          ]
        ]
      },
      {
        "word": "READ",
        "cells": [
          [
            5,
            1
          ],
          [
            4,
            2
          ],
          [
            3,
            3
          ],
          [
            2,
            4
          ]
        ]
      },
      {
        "word": "MATH",
        "cells": [
          [
            1,
            2
          ],
          [
            1,
            3
          ],
          [
            1,
            4
          ],
          [
            1,
            5
          ]
        ]
      }
    ]
  },
  {
    "id": 7,
    "theme": "Nature",
    "timeLimit": 0,
    "attempts": 0,
    "words": [
      {
        "word": "TREE",
        "clue": "Tall plant"
      },
      {
        "word": "LEAF",
        "clue": "Green on tree"
      },
      {
        "word": "RAIN",
        "clue": "Falls from cloud"
      },
      {
        "word": "WIND",
        "clue": "Moving air"
      },
      {
        "word": "ROCK",
        "clue": "Hard stone"
      },
      {
        "word": "SEED",
        "clue": "Plant start"
      }
    ],
    "grid": [
      "QQEQBMGSWW",
      "FXQTPEDBXP",
      "TLERXREBET",
      "ZLEAFLENGT",
      "OATREESIEM",
      "SWFRYLVAPL",
      "TUYDBAIRRD",
      "NROCKYZPNO",
      "YJEPJBSIFD",
      "HCIHYNWUTY"
    ],
    "placements": [
      {
        "word": "TREE",
        "cells": [
          [
            4,
            2
          ],
          [
            4,
            3
          ],
          [
            4,
            4
          ],
          [
            4,
            5
          ]
        ]
      },
      {
        "word": "LEAF",
        "cells": [
          [
            3,
            1
          ],
          [
            3,
            2
          ],
          [
            3,
            3
          ],
          [
            3,
            4
          ]
        ]
      },
      {
        "word": "RAIN",
        "cells": [
          [
            6,
            7
          ],
          [
            5,
            7
          ],
          [
            4,
            7
          ],
          [
            3,
            7
          ]
        ]
      },
      {
        "word": "WIND",
        "cells": [
          [
            9,
            6
          ],
          [
            8,
            7
          ],
          [
            7,
            8
          ],
          [
            6,
            9
          ]
        ]
      },
      {
        "word": "ROCK",
        "cells": [
          [
            7,
            1
          ],
          [
            7,
            2
          ],
          [
            7,
            3
          ],
          [
            7,
            4
          ]
        ]
      },
      {
        "word": "SEED",
        "cells": [
          [
            4,
            6
          ],
          [
            3,
            6
          ],
          [
            2,
            6
          ],
          [
            1,
            6
          ]
        ]
      }
    ]
  },
  {
    "id": 8,
    "theme": "Food",
    "timeLimit": 0,
    "attempts": 0,
    "words": [
      {
        "word": "RICE",
        "clue": "Grain staple"
      },
      {
        "word": "BREAD",
        "clue": "Baked loaf"
      },
      {
        "word": "CAKE",
        "clue": "Sweet dessert"
      },
      {
        "word": "SOUP",
        "clue": "Hot liquid food"
      },
      {
        "word": "EGG",
        "clue": "Breakfast item"
      },
      {
        "word": "MILK",
        "clue": "White drink"
      }
    ],
    "grid": [
      "WWHTHNZAWE",
      "VOMRTXQRGC",
      "UYKIHIIGVQ",
      "OZDULCPBVS",
      "SOUPEKQDVN",
      "VDGLVAAYBT",
      "EKACWEGTFP",
      "VQTFRPXPYH",
      "EDOBOBAHGB",
      "WODEZRLPBC"
    ],
    "placements": [
      {
        "word": "RICE",
        "cells": [
          [
            1,
            7
          ],
          [
            2,
            6
          ],
          [
            3,
            5
          ],
          [
            4,
            4
          ]
        ]
      },
      {
        "word": "BREAD",
        "cells": [
          [
            8,
            3
          ],
          [
            7,
            4
          ],
          [
            6,
            5
          ],
          [
            5,
            6
          ],
          [
            4,
            7
          ]
        ]
      },
      {
        "word": "CAKE",
        "cells": [
          [
            6,
            3
          ],
          [
            6,
            2
          ],
          [
            6,
            1
          ],
          [
            6,
            0
          ]
        ]
      },
      {
        "word": "SOUP",
        "cells": [
          [
            4,
            0
          ],
          [
            4,
            1
          ],
          [
            4,
            2
          ],
          [
            4,
            3
          ]
        ]
      },
      {
        "word": "EGG",
        "cells": [
          [
            0,
            9
          ],
          [
            1,
            8
          ],
          [
            2,
            7
          ]
        ]
      },
      {
        "word": "MILK",
        "cells": [
          [
            1,
            2
          ],
          [
            2,
            3
          ],
          [
            3,
            4
          ],
          [
            4,
            5
          ]
        ]
      }
    ]
  },
  {
    "id": 9,
    "theme": "Toys",
    "timeLimit": 0,
    "attempts": 0,
    "words": [
      {
        "word": "BALL",
        "clue": "Round toy"
      },
      {
        "word": "DOLL",
        "clue": "Toy person"
      },
      {
        "word": "KITE",
        "clue": "Flies in wind"
      },
      {
        "word": "YOYO",
        "clue": "Up and down toy"
      },
      {
        "word": "BLOCK",
        "clue": "Building toy"
      },
      {
        "word": "ROBOT",
        "clue": "Machine toy"
      }
    ],
    "grid": [
      "ZKKOAWCMZM",
      "OWXYVRLNTH",
      "LNMODYSOAE",
      "RVQYIYBGAU",
      "GDOLLODBWM",
      "FJQBRAIAST",
      "GCMYLERLBZ",
      "IPUFDOTLXY",
      "YFZXBLCIDF",
      "MQYQYPKKKW"
    ],
    "placements": [
      {
        "word": "BALL",
        "cells": [
          [
            4,
            7
          ],
          [
            5,
            7
          ],
          [
            6,
            7
          ],
          [
            7,
            7
          ]
        ]
      },
      {
        "word": "DOLL",
        "cells": [
          [
            4,
            1
          ],
          [
            4,
            2
          ],
          [
            4,
            3
          ],
          [
            4,
            4
          ]
        ]
      },
      {
        "word": "KITE",
        "cells": [
          [
            9,
            8
          ],
          [
            8,
            7
          ],
          [
            7,
            6
          ],
          [
            6,
            5
          ]
        ]
      },
      {
        "word": "YOYO",
        "cells": [
          [
            3,
            3
          ],
          [
            2,
            3
          ],
          [
            1,
            3
          ],
          [
            0,
            3
          ]
        ]
      },
      {
        "word": "BLOCK",
        "cells": [
          [
            5,
            3
          ],
          [
            6,
            4
          ],
          [
            7,
            5
          ],
          [
            8,
            6
          ],
          [
            9,
            7
          ]
        ]
      },
      {
        "word": "ROBOT",
        "cells": [
          [
            5,
            4
          ],
          [
            4,
            5
          ],
          [
            3,
            6
          ],
          [
            2,
            7
          ],
          [
            1,
            8
          ]
        ]
      }
    ]
  },
  {
    "id": 10,
    "theme": "Family",
    "timeLimit": 0,
    "attempts": 0,
    "words": [
      {
        "word": "MOM",
        "clue": "Mother"
      },
      {
        "word": "DAD",
        "clue": "Father"
      },
      {
        "word": "BABY",
        "clue": "Very young"
      },
      {
        "word": "AUNT",
        "clue": "Parent sister"
      },
      {
        "word": "SON",
        "clue": "Male child"
      },
      {
        "word": "WIFE",
        "clue": "Married woman"
      }
    ],
    "grid": [
      "XFZMKDWVKX",
      "NATUZYUNRM",
      "SOOYHBZKOE",
      "RVRMNACLSS",
      "UWSOPBGGXK",
      "OTOMLTCXHC",
      "FFEFIWNPEI",
      "NWBDPOHUVZ",
      "GPKALLUNAS",
      "QBTDWDNKJW"
    ],
    "placements": [
      {
        "word": "MOM",
        "cells": [
          [
            3,
            3
          ],
          [
            4,
            3
          ],
          [
            5,
            3
          ]
        ]
      },
      {
        "word": "DAD",
        "cells": [
          [
            7,
            3
          ],
          [
            8,
            3
          ],
          [
            9,
            3
          ]
        ]
      },
      {
        "word": "BABY",
        "cells": [
          [
            4,
            5
          ],
          [
            3,
            5
          ],
          [
            2,
            5
          ],
          [
            1,
            5
          ]
        ]
      },
      {
        "word": "AUNT",
        "cells": [
          [
            8,
            8
          ],
          [
            7,
            7
          ],
          [
            6,
            6
          ],
          [
            5,
            5
          ]
        ]
      },
      {
        "word": "SON",
        "cells": [
          [
            3,
            9
          ],
          [
            2,
            8
          ],
          [
            1,
            7
          ]
        ]
      },
      {
        "word": "WIFE",
        "cells": [
          [
            6,
            5
          ],
          [
            6,
            4
          ],
          [
            6,
            3
          ],
          [
            6,
            2
          ]
        ]
      }
    ]
  },
  {
    "id": 11,
    "theme": "Ocean",
    "timeLimit": 0,
    "attempts": 0,
    "words": [
      {
        "word": "WAVE",
        "clue": "Sea motion"
      },
      {
        "word": "FISH",
        "clue": "Swims"
      },
      {
        "word": "SHIP",
        "clue": "Sails sea"
      },
      {
        "word": "REEF",
        "clue": "Coral home"
      },
      {
        "word": "SAND",
        "clue": "Beach grains"
      },
      {
        "word": "SHELL",
        "clue": "Beach find"
      }
    ],
    "grid": [
      "FFEERSHELL",
      "NAUDSZSNQC",
      "QIOHHPOELD",
      "YBPEIBHXZY",
      "TREHMUDAXN",
      "IJSVFTZAAX",
      "RRGGANMDFW",
      "QVBGRWEDIJ",
      "LYOQPPKKSO",
      "DNASEGPFHA"
    ],
    "placements": [
      {
        "word": "WAVE",
        "cells": [
          [
            7,
            5
          ],
          [
            6,
            4
          ],
          [
            5,
            3
          ],
          [
            4,
            2
          ]
        ]
      },
      {
        "word": "FISH",
        "cells": [
          [
            6,
            8
          ],
          [
            7,
            8
          ],
          [
            8,
            8
          ],
          [
            9,
            8
          ]
        ]
      },
      {
        "word": "SHIP",
        "cells": [
          [
            5,
            2
          ],
          [
            4,
            3
          ],
          [
            3,
            4
          ],
          [
            2,
            5
          ]
        ]
      },
      {
        "word": "REEF",
        "cells": [
          [
            0,
            4
          ],
          [
            0,
            3
          ],
          [
            0,
            2
          ],
          [
            0,
            1
          ]
        ]
      },
      {
        "word": "SAND",
        "cells": [
          [
            9,
            3
          ],
          [
            9,
            2
          ],
          [
            9,
            1
          ],
          [
            9,
            0
          ]
        ]
      },
      {
        "word": "SHELL",
        "cells": [
          [
            0,
            5
          ],
          [
            0,
            6
          ],
          [
            0,
            7
          ],
          [
            0,
            8
          ],
          [
            0,
            9
          ]
        ]
      }
    ]
  },
  {
    "id": 12,
    "theme": "Weather",
    "timeLimit": 0,
    "attempts": 0,
    "words": [
      {
        "word": "SUNNY",
        "clue": "Bright day"
      },
      {
        "word": "CLOUD",
        "clue": "In the sky"
      },
      {
        "word": "STORM",
        "clue": "Wild weather"
      },
      {
        "word": "SNOW",
        "clue": "Cold flakes"
      },
      {
        "word": "FOGGY",
        "clue": "Hard to see"
      },
      {
        "word": "WINDY",
        "clue": "Lots of wind"
      }
    ],
    "grid": [
      "RHBFQWINDY",
      "SGDMROTSYX",
      "UUICCXHSXQ",
      "SSQYKRNRTX",
      "UPWHEOCZYQ",
      "NNEBWLZGFG",
      "NPJZOQGSEP",
      "YBTUUOBPZH",
      "LDDJFEQIYM",
      "LOZCBITADP"
    ],
    "placements": [
      {
        "word": "SUNNY",
        "cells": [
          [
            3,
            0
          ],
          [
            4,
            0
          ],
          [
            5,
            0
          ],
          [
            6,
            0
          ],
          [
            7,
            0
          ]
        ]
      },
      {
        "word": "CLOUD",
        "cells": [
          [
            4,
            6
          ],
          [
            5,
            5
          ],
          [
            6,
            4
          ],
          [
            7,
            3
          ],
          [
            8,
            2
          ]
        ]
      },
      {
        "word": "STORM",
        "cells": [
          [
            1,
            7
          ],
          [
            1,
            6
          ],
          [
            1,
            5
          ],
          [
            1,
            4
          ],
          [
            1,
            3
          ]
        ]
      },
      {
        "word": "SNOW",
        "cells": [
          [
            2,
            7
          ],
          [
            3,
            6
          ],
          [
            4,
            5
          ],
          [
            5,
            4
          ]
        ]
      },
      {
        "word": "FOGGY",
        "cells": [
          [
            8,
            4
          ],
          [
            7,
            5
          ],
          [
            6,
            6
          ],
          [
            5,
            7
          ],
          [
            4,
            8
          ]
        ]
      },
      {
        "word": "WINDY",
        "cells": [
          [
            0,
            5
          ],
          [
            0,
            6
          ],
          [
            0,
            7
          ],
          [
            0,
            8
          ],
          [
            0,
            9
          ]
        ]
      }
    ]
  },
  {
    "id": 13,
    "theme": "Sports",
    "timeLimit": 0,
    "attempts": 0,
    "words": [
      {
        "word": "BALL",
        "clue": "Used in games"
      },
      {
        "word": "GOAL",
        "clue": "Score target"
      },
      {
        "word": "TEAM",
        "clue": "Play together"
      },
      {
        "word": "KICK",
        "clue": "Hit with foot"
      },
      {
        "word": "RACE",
        "clue": "Speed contest"
      },
      {
        "word": "SWIM",
        "clue": "Move in water"
      }
    ],
    "grid": [
      "CSTGLRZDKK",
      "IBWERNNBCI",
      "AEHYAMKIGC",
      "ALSUDMRFEK",
      "LLLKQMAFCM",
      "AAKVCVWRAX",
      "OBZESQMQRH",
      "GIRONNLILM",
      "SIOPYXCSWQ",
      "XFEPGCUSOS"
    ],
    "placements": [
      {
        "word": "BALL",
        "cells": [
          [
            6,
            1
          ],
          [
            5,
            1
          ],
          [
            4,
            1
          ],
          [
            3,
            1
          ]
        ]
      },
      {
        "word": "GOAL",
        "cells": [
          [
            7,
            0
          ],
          [
            6,
            0
          ],
          [
            5,
            0
          ],
          [
            4,
            0
          ]
        ]
      },
      {
        "word": "TEAM",
        "cells": [
          [
            0,
            2
          ],
          [
            1,
            3
          ],
          [
            2,
            4
          ],
          [
            3,
            5
          ]
        ]
      },
      {
        "word": "KICK",
        "cells": [
          [
            0,
            9
          ],
          [
            1,
            9
          ],
          [
            2,
            9
          ],
          [
            3,
            9
          ]
        ]
      },
      {
        "word": "RACE",
        "cells": [
          [
            6,
            8
          ],
          [
            5,
            8
          ],
          [
            4,
            8
          ],
          [
            3,
            8
          ]
        ]
      },
      {
        "word": "SWIM",
        "cells": [
          [
            9,
            9
          ],
          [
            8,
            8
          ],
          [
            7,
            7
          ],
          [
            6,
            6
          ]
        ]
      }
    ]
  },
  {
    "id": 14,
    "theme": "Music",
    "timeLimit": 0,
    "attempts": 0,
    "words": [
      {
        "word": "SONG",
        "clue": "You sing it"
      },
      {
        "word": "DRUM",
        "clue": "Beat instrument"
      },
      {
        "word": "NOTE",
        "clue": "Music symbol"
      },
      {
        "word": "BAND",
        "clue": "Music group"
      },
      {
        "word": "SING",
        "clue": "Use your voice"
      },
      {
        "word": "TUNE",
        "clue": "Melody"
      }
    ],
    "grid": [
      "CIWPKQRNVJ",
      "NITKWFSOBZ",
      "XAPSYIFTHY",
      "TUNEQZEEBM",
      "JRYDSDVGMY",
      "MEQIRRYDTZ",
      "CQNUWGLNOW",
      "YGMLBANDGQ",
      "AMVKCCXOHV",
      "XZVCYOKOSU"
    ],
    "placements": [
      {
        "word": "SONG",
        "cells": [
          [
            9,
            8
          ],
          [
            8,
            7
          ],
          [
            7,
            6
          ],
          [
            6,
            5
          ]
        ]
      },
      {
        "word": "DRUM",
        "cells": [
          [
            4,
            5
          ],
          [
            5,
            4
          ],
          [
            6,
            3
          ],
          [
            7,
            2
          ]
        ]
      },
      {
        "word": "NOTE",
        "cells": [
          [
            0,
            7
          ],
          [
            1,
            7
          ],
          [
            2,
            7
          ],
          [
            3,
            7
          ]
        ]
      },
      {
        "word": "BAND",
        "cells": [
          [
            7,
            4
          ],
          [
            7,
            5
          ],
          [
            7,
            6
          ],
          [
            7,
            7
          ]
        ]
      },
      {
        "word": "SING",
        "cells": [
          [
            4,
            4
          ],
          [
            5,
            3
          ],
          [
            6,
            2
          ],
          [
            7,
            1
          ]
        ]
      },
      {
        "word": "TUNE",
        "cells": [
          [
            3,
            0
          ],
          [
            3,
            1
          ],
          [
            3,
            2
          ],
          [
            3,
            3
          ]
        ]
      }
    ]
  },
  {
    "id": 15,
    "theme": "Clothes",
    "timeLimit": 0,
    "attempts": 0,
    "words": [
      {
        "word": "SHIRT",
        "clue": "Top wear"
      },
      {
        "word": "PANTS",
        "clue": "Leg wear"
      },
      {
        "word": "SHOES",
        "clue": "Foot wear"
      },
      {
        "word": "DRESS",
        "clue": "One-piece outfit"
      },
      {
        "word": "COAT",
        "clue": "Warm outerwear"
      },
      {
        "word": "SOCKS",
        "clue": "Feet cover"
      }
    ],
    "grid": [
      "XXXSMDMTXW",
      "CGDIKFIJPM",
      "MITRMCTAOC",
      "FTNIECOFLX",
      "RDRWASQSPL",
      "ISRIPYSGXK",
      "BEEAHVUBEN",
      "AFNOBSSOUV",
      "HTURHBJOTJ",
      "SZEYISJLAI"
    ],
    "placements": [
      {
        "word": "SHIRT",
        "cells": [
          [
            7,
            5
          ],
          [
            6,
            4
          ],
          [
            5,
            3
          ],
          [
            4,
            2
          ],
          [
            3,
            1
          ]
        ]
      },
      {
        "word": "PANTS",
        "cells": [
          [
            5,
            4
          ],
          [
            6,
            3
          ],
          [
            7,
            2
          ],
          [
            8,
            1
          ],
          [
            9,
            0
          ]
        ]
      },
      {
        "word": "SHOES",
        "cells": [
          [
            9,
            5
          ],
          [
            8,
            4
          ],
          [
            7,
            3
          ],
          [
            6,
            2
          ],
          [
            5,
            1
          ]
        ]
      },
      {
        "word": "DRESS",
        "cells": [
          [
            1,
            2
          ],
          [
            2,
            3
          ],
          [
            3,
            4
          ],
          [
            4,
            5
          ],
          [
            5,
            6
          ]
        ]
      },
      {
        "word": "COAT",
        "cells": [
          [
            2,
            9
          ],
          [
            2,
            8
          ],
          [
            2,
            7
          ],
          [
            2,
            6
          ]
        ]
      },
      {
        "word": "SOCKS",
        "cells": [
          [
            4,
            7
          ],
          [
            3,
            6
          ],
          [
            2,
            5
          ],
          [
            1,
            4
          ],
          [
            0,
            3
          ]
        ]
      }
    ]
  },
  {
    "id": 16,
    "theme": "Jobs",
    "timeLimit": 0,
    "attempts": 0,
    "words": [
      {
        "word": "PILOT",
        "clue": "Flies plane"
      },
      {
        "word": "NURSE",
        "clue": "Helps sick"
      },
      {
        "word": "CHEF",
        "clue": "Cooks food"
      },
      {
        "word": "TEACH",
        "clue": "School job"
      },
      {
        "word": "FARMER",
        "clue": "Grows food"
      },
      {
        "word": "GUARD",
        "clue": "Keeps safe"
      }
    ],
    "grid": [
      "LYIUUYIRQE",
      "JOGYYEBWIR",
      "WJYRCHEFJF",
      "OVDWGIYKAB",
      "WAMIVTLFXU",
      "WOSGUARDSH",
      "VKESRUNOGE",
      "DDBLTOLIPA",
      "EJNOREMRAF",
      "BCHJCHCAET"
    ],
    "placements": [
      {
        "word": "PILOT",
        "cells": [
          [
            7,
            8
          ],
          [
            7,
            7
          ],
          [
            7,
            6
          ],
          [
            7,
            5
          ],
          [
            7,
            4
          ]
        ]
      },
      {
        "word": "NURSE",
        "cells": [
          [
            6,
            6
          ],
          [
            6,
            5
          ],
          [
            6,
            4
          ],
          [
            6,
            3
          ],
          [
            6,
            2
          ]
        ]
      },
      {
        "word": "CHEF",
        "cells": [
          [
            2,
            4
          ],
          [
            2,
            5
          ],
          [
            2,
            6
          ],
          [
            2,
            7
          ]
        ]
      },
      {
        "word": "TEACH",
        "cells": [
          [
            9,
            9
          ],
          [
            9,
            8
          ],
          [
            9,
            7
          ],
          [
            9,
            6
          ],
          [
            9,
            5
          ]
        ]
      },
      {
        "word": "FARMER",
        "cells": [
          [
            8,
            9
          ],
          [
            8,
            8
          ],
          [
            8,
            7
          ],
          [
            8,
            6
          ],
          [
            8,
            5
          ],
          [
            8,
            4
          ]
        ]
      },
      {
        "word": "GUARD",
        "cells": [
          [
            5,
            3
          ],
          [
            5,
            4
          ],
          [
            5,
            5
          ],
          [
            5,
            6
          ],
          [
            5,
            7
          ]
        ]
      }
    ]
  },
  {
    "id": 17,
    "theme": "Garden",
    "timeLimit": 0,
    "attempts": 0,
    "words": [
      {
        "word": "PLANT",
        "clue": "Grows in soil"
      },
      {
        "word": "BLOOM",
        "clue": "Flower opens"
      },
      {
        "word": "GRASS",
        "clue": "Green ground"
      },
      {
        "word": "FRUIT",
        "clue": "Tree product"
      },
      {
        "word": "WATER",
        "clue": "Plants need it"
      },
      {
        "word": "SHOVEL",
        "clue": "Digging tool"
      }
    ],
    "grid": [
      "NUPFRUITDD",
      "SILQJFAHRL",
      "HOTNALPNMW",
      "OXJRUHQNXU",
      "VXMWEXWNUZ",
      "ETFIGTFNGB",
      "LUWOPRASWL",
      "FEWBPXAWSO",
      "TOIMFWASWO",
      "JIZQSHTRSM"
    ],
    "placements": [
      {
        "word": "PLANT",
        "cells": [
          [
            2,
            6
          ],
          [
            2,
            5
          ],
          [
            2,
            4
          ],
          [
            2,
            3
          ],
          [
            2,
            2
          ]
        ]
      },
      {
        "word": "BLOOM",
        "cells": [
          [
            5,
            9
          ],
          [
            6,
            9
          ],
          [
            7,
            9
          ],
          [
            8,
            9
          ],
          [
            9,
            9
          ]
        ]
      },
      {
        "word": "GRASS",
        "cells": [
          [
            5,
            4
          ],
          [
            6,
            5
          ],
          [
            7,
            6
          ],
          [
            8,
            7
          ],
          [
            9,
            8
          ]
        ]
      },
      {
        "word": "FRUIT",
        "cells": [
          [
            0,
            3
          ],
          [
            0,
            4
          ],
          [
            0,
            5
          ],
          [
            0,
            6
          ],
          [
            0,
            7
          ]
        ]
      },
      {
        "word": "WATER",
        "cells": [
          [
            7,
            7
          ],
          [
            6,
            6
          ],
          [
            5,
            5
          ],
          [
            4,
            4
          ],
          [
            3,
            3
          ]
        ]
      },
      {
        "word": "SHOVEL",
        "cells": [
          [
            1,
            0
          ],
          [
            2,
            0
          ],
          [
            3,
            0
          ],
          [
            4,
            0
          ],
          [
            5,
            0
          ],
          [
            6,
            0
          ]
        ]
      }
    ]
  },
  {
    "id": 18,
    "theme": "City",
    "timeLimit": 0,
    "attempts": 0,
    "words": [
      {
        "word": "ROAD",
        "clue": "Cars drive on it"
      },
      {
        "word": "PARK",
        "clue": "Green space"
      },
      {
        "word": "SHOP",
        "clue": "Buy things"
      },
      {
        "word": "BANK",
        "clue": "Money place"
      },
      {
        "word": "CAFE",
        "clue": "Coffee place"
      },
      {
        "word": "BUS",
        "clue": "City transport"
      }
    ],
    "grid": [
      "EUBPBWOSMG",
      "NMKYOZIJFT",
      "DOYGBWIMEN",
      "YTCUEJTQJP",
      "WHEESBIPAL",
      "AGCDPJURWC",
      "KEAKMAKSDG",
      "UOFNDKWXKK",
      "RPGAJPOHSQ",
      "DVNBCKCVKU"
    ],
    "placements": [
      {
        "word": "ROAD",
        "cells": [
          [
            8,
            0
          ],
          [
            7,
            1
          ],
          [
            6,
            2
          ],
          [
            5,
            3
          ]
        ]
      },
      {
        "word": "PARK",
        "cells": [
          [
            3,
            9
          ],
          [
            4,
            8
          ],
          [
            5,
            7
          ],
          [
            6,
            6
          ]
        ]
      },
      {
        "word": "SHOP",
        "cells": [
          [
            8,
            8
          ],
          [
            8,
            7
          ],
          [
            8,
            6
          ],
          [
            8,
            5
          ]
        ]
      },
      {
        "word": "BANK",
        "cells": [
          [
            9,
            3
          ],
          [
            8,
            3
          ],
          [
            7,
            3
          ],
          [
            6,
            3
          ]
        ]
      },
      {
        "word": "CAFE",
        "cells": [
          [
            9,
            4
          ],
          [
            8,
            3
          ],
          [
            7,
            2
          ],
          [
            6,
            1
          ]
        ]
      },
      {
        "word": "BUS",
        "cells": [
          [
            4,
            5
          ],
          [
            5,
            6
          ],
          [
            6,
            7
          ]
        ]
      }
    ]
  },
  {
    "id": 19,
    "theme": "Space",
    "timeLimit": 0,
    "attempts": 0,
    "words": [
      {
        "word": "STAR",
        "clue": "Shines at night"
      },
      {
        "word": "MOON",
        "clue": "Earth satellite"
      },
      {
        "word": "MARS",
        "clue": "Red planet"
      },
      {
        "word": "SHIP",
        "clue": "Space vehicle"
      },
      {
        "word": "ORBIT",
        "clue": "Path around"
      },
      {
        "word": "COMET",
        "clue": "Icy space object"
      }
    ],
    "grid": [
      "SQBSXVGRJE",
      "BSTBCZIQTM",
      "PAYAGQPHKM",
      "RSEVSSHIPO",
      "VSRDBNFHZB",
      "HSQAOBFILX",
      "RIMRMZJVLL",
      "SUBNMOONAQ",
      "DIQHCOMETO",
      "TJVRHHIXJA"
    ],
    "placements": [
      {
        "word": "STAR",
        "cells": [
          [
            0,
            3
          ],
          [
            1,
            2
          ],
          [
            2,
            1
          ],
          [
            3,
            0
          ]
        ]
      },
      {
        "word": "MOON",
        "cells": [
          [
            7,
            4
          ],
          [
            7,
            5
          ],
          [
            7,
            6
          ],
          [
            7,
            7
          ]
        ]
      },
      {
        "word": "MARS",
        "cells": [
          [
            6,
            4
          ],
          [
            5,
            3
          ],
          [
            4,
            2
          ],
          [
            3,
            1
          ]
        ]
      },
      {
        "word": "SHIP",
        "cells": [
          [
            3,
            5
          ],
          [
            3,
            6
          ],
          [
            3,
            7
          ],
          [
            3,
            8
          ]
        ]
      },
      {
        "word": "ORBIT",
        "cells": [
          [
            5,
            4
          ],
          [
            6,
            3
          ],
          [
            7,
            2
          ],
          [
            8,
            1
          ],
          [
            9,
            0
          ]
        ]
      },
      {
        "word": "COMET",
        "cells": [
          [
            8,
            4
          ],
          [
            8,
            5
          ],
          [
            8,
            6
          ],
          [
            8,
            7
          ],
          [
            8,
            8
          ]
        ]
      }
    ]
  },
  {
    "id": 20,
    "theme": "Kitchen",
    "timeLimit": 0,
    "attempts": 0,
    "words": [
      {
        "word": "SPOON",
        "clue": "Eating tool"
      },
      {
        "word": "PLATE",
        "clue": "Holds food"
      },
      {
        "word": "KNIFE",
        "clue": "Cuts food"
      },
      {
        "word": "OVEN",
        "clue": "Bakes food"
      },
      {
        "word": "STOVE",
        "clue": "Cooks food"
      },
      {
        "word": "CUP",
        "clue": "Holds drink"
      }
    ],
    "grid": [
      "BBPUOWEHIQ",
      "HPLEISENYC",
      "ASAXYPFBEX",
      "FTTRBOIFBT",
      "ODENSONTZA",
      "LVFKCNKSUD",
      "GOEJPEVOTS",
      "PIONXQFQMY",
      "UFDAMQKWZK",
      "CANUWIWWCU"
    ],
    "placements": [
      {
        "word": "SPOON",
        "cells": [
          [
            1,
            5
          ],
          [
            2,
            5
          ],
          [
            3,
            5
          ],
          [
            4,
            5
          ],
          [
            5,
            5
          ]
        ]
      },
      {
        "word": "PLATE",
        "cells": [
          [
            0,
            2
          ],
          [
            1,
            2
          ],
          [
            2,
            2
          ],
          [
            3,
            2
          ],
          [
            4,
            2
          ]
        ]
      },
      {
        "word": "KNIFE",
        "cells": [
          [
            5,
            6
          ],
          [
            4,
            6
          ],
          [
            3,
            6
          ],
          [
            2,
            6
          ],
          [
            1,
            6
          ]
        ]
      },
      {
        "word": "OVEN",
        "cells": [
          [
            4,
            0
          ],
          [
            5,
            1
          ],
          [
            6,
            2
          ],
          [
            7,
            3
          ]
        ]
      },
      {
        "word": "STOVE",
        "cells": [
          [
            6,
            9
          ],
          [
            6,
            8
          ],
          [
            6,
            7
          ],
          [
            6,
            6
          ],
          [
            6,
            5
          ]
        ]
      },
      {
        "word": "CUP",
        "cells": [
          [
            9,
            0
          ],
          [
            8,
            0
          ],
          [
            7,
            0
          ]
        ]
      }
    ]
  },
  {
    "id": 21,
    "theme": "Jungle",
    "timeLimit": 0,
    "attempts": 0,
    "words": [
      {
        "word": "TIGER",
        "clue": "Striped cat"
      },
      {
        "word": "SNAKE",
        "clue": "Slithers"
      },
      {
        "word": "MONKEY",
        "clue": "Swings in trees"
      },
      {
        "word": "PARROT",
        "clue": "Colorful bird"
      },
      {
        "word": "RIVER",
        "clue": "Flowing water"
      },
      {
        "word": "VINES",
        "clue": "Hanging plants"
      }
    ],
    "grid": [
      "QKGXPQRLFY",
      "LSWSCXWWRR",
      "IPXUDGKDEI",
      "AAHAOUOUGV",
      "PSNAKEEAIE",
      "BSYEKNOMTR",
      "OWGAZBQTDY",
      "WTZPARROTV",
      "PVFAVINESK",
      "PBIVFLTDVD"
    ],
    "placements": [
      {
        "word": "TIGER",
        "cells": [
          [
            5,
            8
          ],
          [
            4,
            8
          ],
          [
            3,
            8
          ],
          [
            2,
            8
          ],
          [
            1,
            8
          ]
        ]
      },
      {
        "word": "SNAKE",
        "cells": [
          [
            4,
            1
          ],
          [
            4,
            2
          ],
          [
            4,
            3
          ],
          [
            4,
            4
          ],
          [
            4,
            5
          ]
        ]
      },
      {
        "word": "MONKEY",
        "cells": [
          [
            5,
            7
          ],
          [
            5,
            6
          ],
          [
            5,
            5
          ],
          [
            5,
            4
          ],
          [
            5,
            3
          ],
          [
            5,
            2
          ]
        ]
      },
      {
        "word": "PARROT",
        "cells": [
          [
            7,
            3
          ],
          [
            7,
            4
          ],
          [
            7,
            5
          ],
          [
            7,
            6
          ],
          [
            7,
            7
          ],
          [
            7,
            8
          ]
        ]
      },
      {
        "word": "RIVER",
        "cells": [
          [
            1,
            9
          ],
          [
            2,
            9
          ],
          [
            3,
            9
          ],
          [
            4,
            9
          ],
          [
            5,
            9
          ]
        ]
      },
      {
        "word": "VINES",
        "cells": [
          [
            8,
            4
          ],
          [
            8,
            5
          ],
          [
            8,
            6
          ],
          [
            8,
            7
          ],
          [
            8,
            8
          ]
        ]
      }
    ]
  },
  {
    "id": 22,
    "theme": "Desert",
    "timeLimit": 0,
    "attempts": 0,
    "words": [
      {
        "word": "CAMEL",
        "clue": "Desert animal"
      },
      {
        "word": "SANDY",
        "clue": "Like desert"
      },
      {
        "word": "CACTUS",
        "clue": "Spiky plant"
      },
      {
        "word": "DUNES",
        "clue": "Sand hills"
      },
      {
        "word": "OASIS",
        "clue": "Water in desert"
      },
      {
        "word": "HEAT",
        "clue": "Very hot"
      }
    ],
    "grid": [
      "NQTZXYUUQD",
      "KWUESUTCAC",
      "TOVCDUNESU",
      "DATTMISVPW",
      "JLERZGARSG",
      "TQEHFSNDXN",
      "KXQMIPDVRO",
      "LLMSASYCKS",
      "SSAZPCPDDM",
      "HOTVXCLENZ"
    ],
    "placements": [
      {
        "word": "CAMEL",
        "cells": [
          [
            8,
            5
          ],
          [
            7,
            4
          ],
          [
            6,
            3
          ],
          [
            5,
            2
          ],
          [
            4,
            1
          ]
        ]
      },
      {
        "word": "SANDY",
        "cells": [
          [
            3,
            6
          ],
          [
            4,
            6
          ],
          [
            5,
            6
          ],
          [
            6,
            6
          ],
          [
            7,
            6
          ]
        ]
      },
      {
        "word": "CACTUS",
        "cells": [
          [
            1,
            9
          ],
          [
            1,
            8
          ],
          [
            1,
            7
          ],
          [
            1,
            6
          ],
          [
            1,
            5
          ],
          [
            1,
            4
          ]
        ]
      },
      {
        "word": "DUNES",
        "cells": [
          [
            2,
            4
          ],
          [
            2,
            5
          ],
          [
            2,
            6
          ],
          [
            2,
            7
          ],
          [
            2,
            8
          ]
        ]
      },
      {
        "word": "OASIS",
        "cells": [
          [
            9,
            1
          ],
          [
            8,
            2
          ],
          [
            7,
            3
          ],
          [
            6,
            4
          ],
          [
            5,
            5
          ]
        ]
      },
      {
        "word": "HEAT",
        "cells": [
          [
            5,
            3
          ],
          [
            4,
            2
          ],
          [
            3,
            1
          ],
          [
            2,
            0
          ]
        ]
      }
    ]
  },
  {
    "id": 23,
    "theme": "Arctic",
    "timeLimit": 0,
    "attempts": 0,
    "words": [
      {
        "word": "POLAR",
        "clue": "North or south"
      },
      {
        "word": "SEAL",
        "clue": "Arctic animal"
      },
      {
        "word": "WHALE",
        "clue": "Big sea mammal"
      },
      {
        "word": "FROST",
        "clue": "Icy coating"
      },
      {
        "word": "IGLOO",
        "clue": "Snow house"
      },
      {
        "word": "SLEET",
        "clue": "Icy rain"
      }
    ],
    "grid": [
      "EHWRQSTTON",
      "LWGSLCVCOQ",
      "AGBEPDAZLV",
      "HSEEOJEMGF",
      "WTPPLLZYIO",
      "RXEEAFMXNG",
      "WFUIRVCODN",
      "HSFXAGLBQT",
      "CLNZRTSORF",
      "VRGPJSEALC"
    ],
    "placements": [
      {
        "word": "POLAR",
        "cells": [
          [
            2,
            4
          ],
          [
            3,
            4
          ],
          [
            4,
            4
          ],
          [
            5,
            4
          ],
          [
            6,
            4
          ]
        ]
      },
      {
        "word": "SEAL",
        "cells": [
          [
            9,
            5
          ],
          [
            9,
            6
          ],
          [
            9,
            7
          ],
          [
            9,
            8
          ]
        ]
      },
      {
        "word": "WHALE",
        "cells": [
          [
            4,
            0
          ],
          [
            3,
            0
          ],
          [
            2,
            0
          ],
          [
            1,
            0
          ],
          [
            0,
            0
          ]
        ]
      },
      {
        "word": "FROST",
        "cells": [
          [
            8,
            9
          ],
          [
            8,
            8
          ],
          [
            8,
            7
          ],
          [
            8,
            6
          ],
          [
            8,
            5
          ]
        ]
      },
      {
        "word": "IGLOO",
        "cells": [
          [
            4,
            8
          ],
          [
            3,
            8
          ],
          [
            2,
            8
          ],
          [
            1,
            8
          ],
          [
            0,
            8
          ]
        ]
      },
      {
        "word": "SLEET",
        "cells": [
          [
            0,
            5
          ],
          [
            1,
            4
          ],
          [
            2,
            3
          ],
          [
            3,
            2
          ],
          [
            4,
            1
          ]
        ]
      }
    ]
  },
  {
    "id": 24,
    "theme": "Forest",
    "timeLimit": 0,
    "attempts": 0,
    "words": [
      {
        "word": "BIRCH",
        "clue": "White bark tree"
      },
      {
        "word": "MAPLE",
        "clue": "Syrup tree"
      },
      {
        "word": "FERN",
        "clue": "Green plant"
      },
      {
        "word": "MOSS",
        "clue": "Soft green cover"
      },
      {
        "word": "OWL",
        "clue": "Night bird"
      },
      {
        "word": "DEER",
        "clue": "Forest animal"
      }
    ],
    "grid": [
      "QWECSSMNVF",
      "JBBNKHJSWW",
      "KXEFRXJSKL",
      "ESCREEDOHV",
      "MLGAVUFMMD",
      "JJPLKHLLVO",
      "ZFPAMEGFWC",
      "CIHOMMHFTO",
      "BIRCHHAUNS",
      "NWXAGGXKRX"
    ],
    "placements": [
      {
        "word": "BIRCH",
        "cells": [
          [
            8,
            0
          ],
          [
            8,
            1
          ],
          [
            8,
            2
          ],
          [
            8,
            3
          ],
          [
            8,
            4
          ]
        ]
      },
      {
        "word": "MAPLE",
        "cells": [
          [
            7,
            4
          ],
          [
            6,
            3
          ],
          [
            5,
            2
          ],
          [
            4,
            1
          ],
          [
            3,
            0
          ]
        ]
      },
      {
        "word": "FERN",
        "cells": [
          [
            4,
            6
          ],
          [
            3,
            5
          ],
          [
            2,
            4
          ],
          [
            1,
            3
          ]
        ]
      },
      {
        "word": "MOSS",
        "cells": [
          [
            4,
            7
          ],
          [
            3,
            7
          ],
          [
            2,
            7
          ],
          [
            1,
            7
          ]
        ]
      },
      {
        "word": "OWL",
        "cells": [
          [
            7,
            9
          ],
          [
            6,
            8
          ],
          [
            5,
            7
          ]
        ]
      },
      {
        "word": "DEER",
        "cells": [
          [
            3,
            6
          ],
          [
            3,
            5
          ],
          [
            3,
            4
          ],
          [
            3,
            3
          ]
        ]
      }
    ]
  },
  {
    "id": 25,
    "theme": "Birds",
    "timeLimit": 0,
    "attempts": 0,
    "words": [
      {
        "word": "EAGLE",
        "clue": "Big bird of prey"
      },
      {
        "word": "ROBIN",
        "clue": "Red-breasted bird"
      },
      {
        "word": "CRANE",
        "clue": "Tall bird"
      },
      {
        "word": "SWAN",
        "clue": "Graceful bird"
      },
      {
        "word": "FINCH",
        "clue": "Small bird"
      },
      {
        "word": "HERON",
        "clue": "Wading bird"
      }
    ],
    "grid": [
      "PEGQCWEOQR",
      "UNPQRUNIHF",
      "YAXHJSOPQK",
      "NRACNSBGUH",
      "ECGNYEEYEC",
      "ARRIGDNRRR",
      "GFQFBHOAWK",
      "LRXFVNSKWB",
      "EDJOROBINS",
      "EZYHUFABVJ"
    ],
    "placements": [
      {
        "word": "EAGLE",
        "cells": [
          [
            4,
            0
          ],
          [
            5,
            0
          ],
          [
            6,
            0
          ],
          [
            7,
            0
          ],
          [
            8,
            0
          ]
        ]
      },
      {
        "word": "ROBIN",
        "cells": [
          [
            8,
            4
          ],
          [
            8,
            5
          ],
          [
            8,
            6
          ],
          [
            8,
            7
          ],
          [
            8,
            8
          ]
        ]
      },
      {
        "word": "CRANE",
        "cells": [
          [
            4,
            1
          ],
          [
            3,
            1
          ],
          [
            2,
            1
          ],
          [
            1,
            1
          ],
          [
            0,
            1
          ]
        ]
      },
      {
        "word": "SWAN",
        "cells": [
          [
            8,
            9
          ],
          [
            7,
            8
          ],
          [
            6,
            7
          ],
          [
            5,
            6
          ]
        ]
      },
      {
        "word": "FINCH",
        "cells": [
          [
            6,
            3
          ],
          [
            5,
            3
          ],
          [
            4,
            3
          ],
          [
            3,
            3
          ],
          [
            2,
            3
          ]
        ]
      },
      {
        "word": "HERON",
        "cells": [
          [
            3,
            9
          ],
          [
            4,
            8
          ],
          [
            5,
            7
          ],
          [
            6,
            6
          ],
          [
            7,
            5
          ]
        ]
      }
    ]
  },
  {
    "id": 26,
    "theme": "Insects",
    "timeLimit": 0,
    "attempts": 0,
    "words": [
      {
        "word": "ANT",
        "clue": "Tiny worker"
      },
      {
        "word": "BEE",
        "clue": "Makes honey"
      },
      {
        "word": "MOTH",
        "clue": "Night flyer"
      },
      {
        "word": "BEETLE",
        "clue": "Hard shell bug"
      },
      {
        "word": "WASP",
        "clue": "Stinging insect"
      },
      {
        "word": "CRICKET",
        "clue": "Chirping bug"
      }
    ],
    "grid": [
      "KNYNAWWWWV",
      "FDWLCNMOTH",
      "PAJABFTCXC",
      "ETIJSQAHRG",
      "LARJUPZIYA",
      "TGYGZOCDPW",
      "ECUPOKATGC",
      "EAIZEMYVEP",
      "BASTQKCEOS",
      "KVFREZBTWQ"
    ],
    "placements": [
      {
        "word": "ANT",
        "cells": [
          [
            0,
            4
          ],
          [
            1,
            5
          ],
          [
            2,
            6
          ]
        ]
      },
      {
        "word": "BEE",
        "cells": [
          [
            9,
            6
          ],
          [
            8,
            7
          ],
          [
            7,
            8
          ]
        ]
      },
      {
        "word": "MOTH",
        "cells": [
          [
            1,
            6
          ],
          [
            1,
            7
          ],
          [
            1,
            8
          ],
          [
            1,
            9
          ]
        ]
      },
      {
        "word": "BEETLE",
        "cells": [
          [
            8,
            0
          ],
          [
            7,
            0
          ],
          [
            6,
            0
          ],
          [
            5,
            0
          ],
          [
            4,
            0
          ],
          [
            3,
            0
          ]
        ]
      },
      {
        "word": "WASP",
        "cells": [
          [
            1,
            2
          ],
          [
            2,
            3
          ],
          [
            3,
            4
          ],
          [
            4,
            5
          ]
        ]
      },
      {
        "word": "CRICKET",
        "cells": [
          [
            2,
            9
          ],
          [
            3,
            8
          ],
          [
            4,
            7
          ],
          [
            5,
            6
          ],
          [
            6,
            5
          ],
          [
            7,
            4
          ],
          [
            8,
            3
          ]
        ]
      }
    ]
  },
  {
    "id": 27,
    "theme": "Vehicles",
    "timeLimit": 0,
    "attempts": 0,
    "words": [
      {
        "word": "TRUCK",
        "clue": "Big vehicle"
      },
      {
        "word": "TRAIN",
        "clue": "Runs on rails"
      },
      {
        "word": "PLANE",
        "clue": "Flies"
      },
      {
        "word": "BOAT",
        "clue": "On water"
      },
      {
        "word": "BIKE",
        "clue": "Two wheels"
      },
      {
        "word": "TAXI",
        "clue": "Hired car"
      }
    ],
    "grid": [
      "NQYFNBMFWB",
      "QWTTTYSDYF",
      "DSAUMRLZUQ",
      "ZMOKOERUCT",
      "KWBEKNKJAH",
      "THLIECWXEG",
      "EMBEUNIUEV",
      "NIARTFATDH",
      "FDTYSQJLFY",
      "FIMFGWGRPT"
    ],
    "placements": [
      {
        "word": "TRUCK",
        "cells": [
          [
            8,
            2
          ],
          [
            7,
            3
          ],
          [
            6,
            4
          ],
          [
            5,
            5
          ],
          [
            4,
            6
          ]
        ]
      },
      {
        "word": "TRAIN",
        "cells": [
          [
            7,
            4
          ],
          [
            7,
            3
          ],
          [
            7,
            2
          ],
          [
            7,
            1
          ],
          [
            7,
            0
          ]
        ]
      },
      {
        "word": "PLANE",
        "cells": [
          [
            9,
            8
          ],
          [
            8,
            7
          ],
          [
            7,
            6
          ],
          [
            6,
            5
          ],
          [
            5,
            4
          ]
        ]
      },
      {
        "word": "BOAT",
        "cells": [
          [
            4,
            2
          ],
          [
            3,
            2
          ],
          [
            2,
            2
          ],
          [
            1,
            2
          ]
        ]
      },
      {
        "word": "BIKE",
        "cells": [
          [
            6,
            2
          ],
          [
            5,
            3
          ],
          [
            4,
            4
          ],
          [
            3,
            5
          ]
        ]
      },
      {
        "word": "TAXI",
        "cells": [
          [
            3,
            9
          ],
          [
            4,
            8
          ],
          [
            5,
            7
          ],
          [
            6,
            6
          ]
        ]
      }
    ]
  },
  {
    "id": 28,
    "theme": "Tools",
    "timeLimit": 0,
    "attempts": 0,
    "words": [
      {
        "word": "HAMMER",
        "clue": "Hits nails"
      },
      {
        "word": "WRENCH",
        "clue": "Turns bolts"
      },
      {
        "word": "DRILL",
        "clue": "Makes holes"
      },
      {
        "word": "SAW",
        "clue": "Cuts wood"
      },
      {
        "word": "PLIERS",
        "clue": "Grips things"
      },
      {
        "word": "LEVEL",
        "clue": "Checks straight"
      }
    ],
    "grid": [
      "YIBJZKRPTZ",
      "SHEDRILLXP",
      "HUEQCBTIDB",
      "ZAEXRLJEFL",
      "ZVMHCNERWG",
      "DQDMSTCSCW",
      "GHCTEASULE",
      "VWDENRWBLQ",
      "DGZANYGNHG",
      "FSTUWLEVEL"
    ],
    "placements": [
      {
        "word": "HAMMER",
        "cells": [
          [
            2,
            0
          ],
          [
            3,
            1
          ],
          [
            4,
            2
          ],
          [
            5,
            3
          ],
          [
            6,
            4
          ],
          [
            7,
            5
          ]
        ]
      },
      {
        "word": "WRENCH",
        "cells": [
          [
            4,
            8
          ],
          [
            4,
            7
          ],
          [
            4,
            6
          ],
          [
            4,
            5
          ],
          [
            4,
            4
          ],
          [
            4,
            3
          ]
        ]
      },
      {
        "word": "DRILL",
        "cells": [
          [
            1,
            3
          ],
          [
            1,
            4
          ],
          [
            1,
            5
          ],
          [
            1,
            6
          ],
          [
            1,
            7
          ]
        ]
      },
      {
        "word": "SAW",
        "cells": [
          [
            5,
            4
          ],
          [
            6,
            5
          ],
          [
            7,
            6
          ]
        ]
      },
      {
        "word": "PLIERS",
        "cells": [
          [
            0,
            7
          ],
          [
            1,
            7
          ],
          [
            2,
            7
          ],
          [
            3,
            7
          ],
          [
            4,
            7
          ],
          [
            5,
            7
          ]
        ]
      },
      {
        "word": "LEVEL",
        "cells": [
          [
            9,
            9
          ],
          [
            9,
            8
          ],
          [
            9,
            7
          ],
          [
            9,
            6
          ],
          [
            9,
            5
          ]
        ]
      }
    ]
  },
  {
    "id": 29,
    "theme": "Shapes",
    "timeLimit": 0,
    "attempts": 0,
    "words": [
      {
        "word": "CIRCLE",
        "clue": "Round shape"
      },
      {
        "word": "SQUARE",
        "clue": "Four equal sides"
      },
      {
        "word": "TRIANGLE",
        "clue": "Three sides"
      },
      {
        "word": "OVAL",
        "clue": "Egg shape"
      },
      {
        "word": "HEART",
        "clue": "Love shape"
      },
      {
        "word": "CROSS",
        "clue": "Plus shape"
      }
    ],
    "grid": [
      "SLIPWZPLWN",
      "DSJSIYHAFA",
      "EAOPGGKVPV",
      "LCWRVNUOQF",
      "CTOFCSQVLU",
      "RVIAZTRAEH",
      "IGTBKFQKDZ",
      "CCYQCYJCEK",
      "ERAUQSCTZU",
      "TRIANGLERG"
    ],
    "placements": [
      {
        "word": "CIRCLE",
        "cells": [
          [
            7,
            0
          ],
          [
            6,
            0
          ],
          [
            5,
            0
          ],
          [
            4,
            0
          ],
          [
            3,
            0
          ],
          [
            2,
            0
          ]
        ]
      },
      {
        "word": "SQUARE",
        "cells": [
          [
            8,
            5
          ],
          [
            8,
            4
          ],
          [
            8,
            3
          ],
          [
            8,
            2
          ],
          [
            8,
            1
          ],
          [
            8,
            0
          ]
        ]
      },
      {
        "word": "TRIANGLE",
        "cells": [
          [
            9,
            0
          ],
          [
            9,
            1
          ],
          [
            9,
            2
          ],
          [
            9,
            3
          ],
          [
            9,
            4
          ],
          [
            9,
            5
          ],
          [
            9,
            6
          ],
          [
            9,
            7
          ]
        ]
      },
      {
        "word": "OVAL",
        "cells": [
          [
            3,
            7
          ],
          [
            2,
            7
          ],
          [
            1,
            7
          ],
          [
            0,
            7
          ]
        ]
      },
      {
        "word": "HEART",
        "cells": [
          [
            5,
            9
          ],
          [
            5,
            8
          ],
          [
            5,
            7
          ],
          [
            5,
            6
          ],
          [
            5,
            5
          ]
        ]
      },
      {
        "word": "CROSS",
        "cells": [
          [
            4,
            4
          ],
          [
            3,
            3
          ],
          [
            2,
            2
          ],
          [
            1,
            1
          ],
          [
            0,
            0
          ]
        ]
      }
    ]
  },
  {
    "id": 30,
    "theme": "Emotions",
    "timeLimit": 0,
    "attempts": 0,
    "words": [
      {
        "word": "HAPPY",
        "clue": "Feeling joy"
      },
      {
        "word": "ANGRY",
        "clue": "Feeling mad"
      },
      {
        "word": "BRAVE",
        "clue": "Not afraid"
      },
      {
        "word": "PROUD",
        "clue": "Feeling good"
      },
      {
        "word": "CALM",
        "clue": "Peaceful"
      },
      {
        "word": "SILLY",
        "clue": "Playful funny"
      }
    ],
    "grid": [
      "CRVKACFYKL",
      "XFYLLISCIH",
      "AYYVBLWXSA",
      "PROUDRMRTU",
      "YRGNAMALDO",
      "SPPIRPEVAG",
      "BVPKWGNZEC",
      "SOZAXEGYAC",
      "ZYQNHFZROQ",
      "EBEHDADAHO"
    ],
    "placements": [
      {
        "word": "HAPPY",
        "cells": [
          [
            8,
            4
          ],
          [
            7,
            3
          ],
          [
            6,
            2
          ],
          [
            5,
            1
          ],
          [
            4,
            0
          ]
        ]
      },
      {
        "word": "ANGRY",
        "cells": [
          [
            4,
            4
          ],
          [
            4,
            3
          ],
          [
            4,
            2
          ],
          [
            4,
            1
          ],
          [
            4,
            0
          ]
        ]
      },
      {
        "word": "BRAVE",
        "cells": [
          [
            2,
            4
          ],
          [
            3,
            5
          ],
          [
            4,
            6
          ],
          [
            5,
            7
          ],
          [
            6,
            8
          ]
        ]
      },
      {
        "word": "PROUD",
        "cells": [
          [
            3,
            0
          ],
          [
            3,
            1
          ],
          [
            3,
            2
          ],
          [
            3,
            3
          ],
          [
            3,
            4
          ]
        ]
      },
      {
        "word": "CALM",
        "cells": [
          [
            6,
            9
          ],
          [
            5,
            8
          ],
          [
            4,
            7
          ],
          [
            3,
            6
          ]
        ]
      },
      {
        "word": "SILLY",
        "cells": [
          [
            1,
            6
          ],
          [
            1,
            5
          ],
          [
            1,
            4
          ],
          [
            1,
            3
          ],
          [
            1,
            2
          ]
        ]
      }
    ]
  },
  {
    "id": 31,
    "theme": "Camping",
    "timeLimit": 0,
    "attempts": 0,
    "words": [
      {
        "word": "TENT",
        "clue": "Camp shelter"
      },
      {
        "word": "FIRE",
        "clue": "Camp warmth"
      },
      {
        "word": "TRAIL",
        "clue": "Walking path"
      },
      {
        "word": "MAP",
        "clue": "Shows way"
      },
      {
        "word": "GEAR",
        "clue": "Equipment"
      },
      {
        "word": "CABIN",
        "clue": "Wood house"
      }
    ],
    "grid": [
      "JOQXOZLMLI",
      "QLQDTMPQNB",
      "QIIWPEWQIO",
      "LAWDEANOBX",
      "YRMRPSETAZ",
      "STDXRXAWCS",
      "QQVEARCYFM",
      "XWRJELYAPA",
      "SIPFGCABKP",
      "FNUQUFKUNK"
    ],
    "placements": [
      {
        "word": "TENT",
        "cells": [
          [
            1,
            4
          ],
          [
            2,
            5
          ],
          [
            3,
            6
          ],
          [
            4,
            7
          ]
        ]
      },
      {
        "word": "FIRE",
        "cells": [
          [
            9,
            0
          ],
          [
            8,
            1
          ],
          [
            7,
            2
          ],
          [
            6,
            3
          ]
        ]
      },
      {
        "word": "TRAIL",
        "cells": [
          [
            5,
            1
          ],
          [
            4,
            1
          ],
          [
            3,
            1
          ],
          [
            2,
            1
          ],
          [
            1,
            1
          ]
        ]
      },
      {
        "word": "MAP",
        "cells": [
          [
            6,
            9
          ],
          [
            7,
            9
          ],
          [
            8,
            9
          ]
        ]
      },
      {
        "word": "GEAR",
        "cells": [
          [
            8,
            4
          ],
          [
            7,
            4
          ],
          [
            6,
            4
          ],
          [
            5,
            4
          ]
        ]
      },
      {
        "word": "CABIN",
        "cells": [
          [
            5,
            8
          ],
          [
            4,
            8
          ],
          [
            3,
            8
          ],
          [
            2,
            8
          ],
          [
            1,
            8
          ]
        ]
      }
    ]
  },
  {
    "id": 32,
    "theme": "Beach",
    "timeLimit": 0,
    "attempts": 0,
    "words": [
      {
        "word": "COAST",
        "clue": "Land by sea"
      },
      {
        "word": "TOWEL",
        "clue": "Dry off"
      },
      {
        "word": "SURF",
        "clue": "Ride waves"
      },
      {
        "word": "CORAL",
        "clue": "Sea structure"
      },
      {
        "word": "PIER",
        "clue": "Walk over water"
      },
      {
        "word": "TIDE",
        "clue": "Sea level change"
      }
    ],
    "grid": [
      "IDYSKQWTPT",
      "ENRUUIPIVE",
      "BGHFJRNDWS",
      "LAROCEFEWP",
      "JCQTFWDGIH",
      "DCFDSKBEPY",
      "CFPACARQUB",
      "QSEYRTOWEL",
      "FEWBHGRCIQ",
      "YTEVECCUZD"
    ],
    "placements": [
      {
        "word": "COAST",
        "cells": [
          [
            8,
            7
          ],
          [
            7,
            6
          ],
          [
            6,
            5
          ],
          [
            5,
            4
          ],
          [
            4,
            3
          ]
        ]
      },
      {
        "word": "TOWEL",
        "cells": [
          [
            7,
            5
          ],
          [
            7,
            6
          ],
          [
            7,
            7
          ],
          [
            7,
            8
          ],
          [
            7,
            9
          ]
        ]
      },
      {
        "word": "SURF",
        "cells": [
          [
            0,
            3
          ],
          [
            1,
            4
          ],
          [
            2,
            5
          ],
          [
            3,
            6
          ]
        ]
      },
      {
        "word": "CORAL",
        "cells": [
          [
            3,
            4
          ],
          [
            3,
            3
          ],
          [
            3,
            2
          ],
          [
            3,
            1
          ],
          [
            3,
            0
          ]
        ]
      },
      {
        "word": "PIER",
        "cells": [
          [
            3,
            9
          ],
          [
            4,
            8
          ],
          [
            5,
            7
          ],
          [
            6,
            6
          ]
        ]
      },
      {
        "word": "TIDE",
        "cells": [
          [
            0,
            7
          ],
          [
            1,
            7
          ],
          [
            2,
            7
          ],
          [
            3,
            7
          ]
        ]
      }
    ]
  },
  {
    "id": 33,
    "theme": "Castle",
    "timeLimit": 0,
    "attempts": 0,
    "words": [
      {
        "word": "CROWN",
        "clue": "Royal headwear"
      },
      {
        "word": "SWORD",
        "clue": "Knight weapon"
      },
      {
        "word": "TOWER",
        "clue": "Tall castle part"
      },
      {
        "word": "MOAT",
        "clue": "Water around castle"
      },
      {
        "word": "THRONE",
        "clue": "Royal seat"
      },
      {
        "word": "ARMOR",
        "clue": "Metal protection"
      }
    ],
    "grid": [
      "ZZBCUJKEOX",
      "REWOTAJTJU",
      "UGXJTBHHPI",
      "RZYUARDENM",
      "AWPVOPATWC",
      "NXFNMRXSOK",
      "SOEBMNWFRR",
      "RDZOIOHHCW",
      "ODRRRNNOGU",
      "EDADUTXIVW"
    ],
    "placements": [
      {
        "word": "CROWN",
        "cells": [
          [
            7,
            8
          ],
          [
            6,
            8
          ],
          [
            5,
            8
          ],
          [
            4,
            8
          ],
          [
            3,
            8
          ]
        ]
      },
      {
        "word": "SWORD",
        "cells": [
          [
            5,
            7
          ],
          [
            6,
            6
          ],
          [
            7,
            5
          ],
          [
            8,
            4
          ],
          [
            9,
            3
          ]
        ]
      },
      {
        "word": "TOWER",
        "cells": [
          [
            1,
            4
          ],
          [
            1,
            3
          ],
          [
            1,
            2
          ],
          [
            1,
            1
          ],
          [
            1,
            0
          ]
        ]
      },
      {
        "word": "MOAT",
        "cells": [
          [
            5,
            4
          ],
          [
            4,
            4
          ],
          [
            3,
            4
          ],
          [
            2,
            4
          ]
        ]
      },
      {
        "word": "THRONE",
        "cells": [
          [
            1,
            7
          ],
          [
            2,
            6
          ],
          [
            3,
            5
          ],
          [
            4,
            4
          ],
          [
            5,
            3
          ],
          [
            6,
            2
          ]
        ]
      },
      {
        "word": "ARMOR",
        "cells": [
          [
            4,
            6
          ],
          [
            5,
            5
          ],
          [
            6,
            4
          ],
          [
            7,
            3
          ],
          [
            8,
            2
          ]
        ]
      }
    ]
  },
  {
    "id": 34,
    "theme": "Pirates",
    "timeLimit": 0,
    "attempts": 0,
    "words": [
      {
        "word": "SKULL",
        "clue": "Pirate symbol"
      },
      {
        "word": "CHEST",
        "clue": "Treasure box"
      },
      {
        "word": "COINS",
        "clue": "Gold money"
      },
      {
        "word": "SAILOR",
        "clue": "Sea worker"
      },
      {
        "word": "ISLAND",
        "clue": "Land in sea"
      },
      {
        "word": "PARROT",
        "clue": "Pirate bird"
      }
    ],
    "grid": [
      "WESBHSMLCI",
      "VXUZQSFWHR",
      "VGDIKIBLEO",
      "DPHUFRCLSL",
      "NWLTMQBZTI",
      "ALKPOPDUAA",
      "LUQDZRCQMS",
      "SFCEQLREYZ",
      "IPPMZNUACL",
      "SQSNIOCTPD"
    ],
    "placements": [
      {
        "word": "SKULL",
        "cells": [
          [
            1,
            5
          ],
          [
            2,
            4
          ],
          [
            3,
            3
          ],
          [
            4,
            2
          ],
          [
            5,
            1
          ]
        ]
      },
      {
        "word": "CHEST",
        "cells": [
          [
            0,
            8
          ],
          [
            1,
            8
          ],
          [
            2,
            8
          ],
          [
            3,
            8
          ],
          [
            4,
            8
          ]
        ]
      },
      {
        "word": "COINS",
        "cells": [
          [
            9,
            6
          ],
          [
            9,
            5
          ],
          [
            9,
            4
          ],
          [
            9,
            3
          ],
          [
            9,
            2
          ]
        ]
      },
      {
        "word": "SAILOR",
        "cells": [
          [
            6,
            9
          ],
          [
            5,
            9
          ],
          [
            4,
            9
          ],
          [
            3,
            9
          ],
          [
            2,
            9
          ],
          [
            1,
            9
          ]
        ]
      },
      {
        "word": "ISLAND",
        "cells": [
          [
            8,
            0
          ],
          [
            7,
            0
          ],
          [
            6,
            0
          ],
          [
            5,
            0
          ],
          [
            4,
            0
          ],
          [
            3,
            0
          ]
        ]
      },
      {
        "word": "PARROT",
        "cells": [
          [
            9,
            8
          ],
          [
            8,
            7
          ],
          [
            7,
            6
          ],
          [
            6,
            5
          ],
          [
            5,
            4
          ],
          [
            4,
            3
          ]
        ]
      }
    ]
  },
  {
    "id": 35,
    "theme": "Circus",
    "timeLimit": 0,
    "attempts": 0,
    "words": [
      {
        "word": "CLOWN",
        "clue": "Funny performer"
      },
      {
        "word": "TENT",
        "clue": "Big top"
      },
      {
        "word": "MAGIC",
        "clue": "Illusion trick"
      },
      {
        "word": "JUGGLE",
        "clue": "Toss objects"
      },
      {
        "word": "TICKET",
        "clue": "Entry pass"
      },
      {
        "word": "ACROBAT",
        "clue": "Aerial performer"
      }
    ],
    "grid": [
      "KTDLIWHLYM",
      "GEEWTYBIPV",
      "ELPKYXBQUH",
      "TGRVCYOKRD",
      "NGIJBIFOBR",
      "YUASCLTLKX",
      "MJQLLZUGVT",
      "PZOSHBPCVN",
      "PWIQMAGICE",
      "NKACROBATT"
    ],
    "placements": [
      {
        "word": "CLOWN",
        "cells": [
          [
            5,
            4
          ],
          [
            6,
            3
          ],
          [
            7,
            2
          ],
          [
            8,
            1
          ],
          [
            9,
            0
          ]
        ]
      },
      {
        "word": "TENT",
        "cells": [
          [
            9,
            9
          ],
          [
            8,
            9
          ],
          [
            7,
            9
          ],
          [
            6,
            9
          ]
        ]
      },
      {
        "word": "MAGIC",
        "cells": [
          [
            8,
            4
          ],
          [
            8,
            5
          ],
          [
            8,
            6
          ],
          [
            8,
            7
          ],
          [
            8,
            8
          ]
        ]
      },
      {
        "word": "JUGGLE",
        "cells": [
          [
            6,
            1
          ],
          [
            5,
            1
          ],
          [
            4,
            1
          ],
          [
            3,
            1
          ],
          [
            2,
            1
          ],
          [
            1,
            1
          ]
        ]
      },
      {
        "word": "TICKET",
        "cells": [
          [
            5,
            6
          ],
          [
            4,
            5
          ],
          [
            3,
            4
          ],
          [
            2,
            3
          ],
          [
            1,
            2
          ],
          [
            0,
            1
          ]
        ]
      },
      {
        "word": "ACROBAT",
        "cells": [
          [
            9,
            2
          ],
          [
            9,
            3
          ],
          [
            9,
            4
          ],
          [
            9,
            5
          ],
          [
            9,
            6
          ],
          [
            9,
            7
          ],
          [
            9,
            8
          ]
        ]
      }
    ]
  },
  {
    "id": 36,
    "theme": "Bakery",
    "timeLimit": 0,
    "attempts": 0,
    "words": [
      {
        "word": "BREAD",
        "clue": "Baked staple"
      },
      {
        "word": "DONUT",
        "clue": "Ring pastry"
      },
      {
        "word": "MUFFIN",
        "clue": "Small cake"
      },
      {
        "word": "COOKIE",
        "clue": "Sweet snack"
      },
      {
        "word": "PASTRY",
        "clue": "Baked treat"
      },
      {
        "word": "BUTTER",
        "clue": "Spread"
      }
    ],
    "grid": [
      "CCNRKEHPEA",
      "JBAEVPAILM",
      "HMMDTSKBMB",
      "JBEITOXTRU",
      "RCMROKRTOA",
      "ECYCUADUCY",
      "TGZNXLANFO",
      "TYDAERBOLR",
      "UHEPKILDYY",
      "BQUPNIFFUM"
    ],
    "placements": [
      {
        "word": "BREAD",
        "cells": [
          [
            7,
            6
          ],
          [
            7,
            5
          ],
          [
            7,
            4
          ],
          [
            7,
            3
          ],
          [
            7,
            2
          ]
        ]
      },
      {
        "word": "DONUT",
        "cells": [
          [
            8,
            7
          ],
          [
            7,
            7
          ],
          [
            6,
            7
          ],
          [
            5,
            7
          ],
          [
            4,
            7
          ]
        ]
      },
      {
        "word": "MUFFIN",
        "cells": [
          [
            9,
            9
          ],
          [
            9,
            8
          ],
          [
            9,
            7
          ],
          [
            9,
            6
          ],
          [
            9,
            5
          ],
          [
            9,
            4
          ]
        ]
      },
      {
        "word": "COOKIE",
        "cells": [
          [
            5,
            3
          ],
          [
            4,
            4
          ],
          [
            3,
            5
          ],
          [
            2,
            6
          ],
          [
            1,
            7
          ],
          [
            0,
            8
          ]
        ]
      },
      {
        "word": "PASTRY",
        "cells": [
          [
            0,
            7
          ],
          [
            1,
            6
          ],
          [
            2,
            5
          ],
          [
            3,
            4
          ],
          [
            4,
            3
          ],
          [
            5,
            2
          ]
        ]
      },
      {
        "word": "BUTTER",
        "cells": [
          [
            9,
            0
          ],
          [
            8,
            0
          ],
          [
            7,
            0
          ],
          [
            6,
            0
          ],
          [
            5,
            0
          ],
          [
            4,
            0
          ]
        ]
      }
    ]
  },
  {
    "id": 37,
    "theme": "Dairy",
    "timeLimit": 0,
    "attempts": 0,
    "words": [
      {
        "word": "CHEESE",
        "clue": "From milk"
      },
      {
        "word": "CREAM",
        "clue": "Rich milk part"
      },
      {
        "word": "YOGURT",
        "clue": "Cultured milk"
      },
      {
        "word": "BUTTER",
        "clue": "Churned cream"
      },
      {
        "word": "MILK",
        "clue": "Dairy drink"
      },
      {
        "word": "WHEY",
        "clue": "Milk liquid"
      }
    ],
    "grid": [
      "BQBDIBLCEH",
      "ULTMAERCFE",
      "TCVRYEHWKU",
      "TCERURCXTA",
      "EPKGZGNMJK",
      "RNMFMNONFL",
      "ESOYAKFYMI",
      "CHEESEIIOM",
      "MTVREECMPS",
      "YCPOHYASRG"
    ],
    "placements": [
      {
        "word": "CHEESE",
        "cells": [
          [
            7,
            0
          ],
          [
            7,
            1
          ],
          [
            7,
            2
          ],
          [
            7,
            3
          ],
          [
            7,
            4
          ],
          [
            7,
            5
          ]
        ]
      },
      {
        "word": "CREAM",
        "cells": [
          [
            1,
            7
          ],
          [
            1,
            6
          ],
          [
            1,
            5
          ],
          [
            1,
            4
          ],
          [
            1,
            3
          ]
        ]
      },
      {
        "word": "YOGURT",
        "cells": [
          [
            6,
            7
          ],
          [
            5,
            6
          ],
          [
            4,
            5
          ],
          [
            3,
            4
          ],
          [
            2,
            3
          ],
          [
            1,
            2
          ]
        ]
      },
      {
        "word": "BUTTER",
        "cells": [
          [
            0,
            0
          ],
          [
            1,
            0
          ],
          [
            2,
            0
          ],
          [
            3,
            0
          ],
          [
            4,
            0
          ],
          [
            5,
            0
          ]
        ]
      },
      {
        "word": "MILK",
        "cells": [
          [
            7,
            9
          ],
          [
            6,
            9
          ],
          [
            5,
            9
          ],
          [
            4,
            9
          ]
        ]
      },
      {
        "word": "WHEY",
        "cells": [
          [
            2,
            7
          ],
          [
            2,
            6
          ],
          [
            2,
            5
          ],
          [
            2,
            4
          ]
        ]
      }
    ]
  },
  {
    "id": 38,
    "theme": "Sports Gear",
    "timeLimit": 0,
    "attempts": 0,
    "words": [
      {
        "word": "GLOVE",
        "clue": "Hand cover"
      },
      {
        "word": "BAT",
        "clue": "Hitting tool"
      },
      {
        "word": "HELMET",
        "clue": "Head guard"
      },
      {
        "word": "RACKET",
        "clue": "Tennis tool"
      },
      {
        "word": "SKATES",
        "clue": "Ice footwear"
      },
      {
        "word": "WHISTLE",
        "clue": "Ref tool"
      }
    ],
    "grid": [
      "BMCADBJWAW",
      "QAMINKACLH",
      "FLTJMBGTII",
      "AHTEKCARHS",
      "XAHBEGRTCT",
      "RFEGLOVEZL",
      "VPLWMWPCYE",
      "GSMDRQQQRA",
      "MWESKATESS",
      "IJTZIRMETY"
    ],
    "placements": [
      {
        "word": "GLOVE",
        "cells": [
          [
            5,
            3
          ],
          [
            5,
            4
          ],
          [
            5,
            5
          ],
          [
            5,
            6
          ],
          [
            5,
            7
          ]
        ]
      },
      {
        "word": "BAT",
        "cells": [
          [
            0,
            5
          ],
          [
            1,
            6
          ],
          [
            2,
            7
          ]
        ]
      },
      {
        "word": "HELMET",
        "cells": [
          [
            4,
            2
          ],
          [
            5,
            2
          ],
          [
            6,
            2
          ],
          [
            7,
            2
          ],
          [
            8,
            2
          ],
          [
            9,
            2
          ]
        ]
      },
      {
        "word": "RACKET",
        "cells": [
          [
            3,
            7
          ],
          [
            3,
            6
          ],
          [
            3,
            5
          ],
          [
            3,
            4
          ],
          [
            3,
            3
          ],
          [
            3,
            2
          ]
        ]
      },
      {
        "word": "SKATES",
        "cells": [
          [
            8,
            3
          ],
          [
            8,
            4
          ],
          [
            8,
            5
          ],
          [
            8,
            6
          ],
          [
            8,
            7
          ],
          [
            8,
            8
          ]
        ]
      },
      {
        "word": "WHISTLE",
        "cells": [
          [
            0,
            9
          ],
          [
            1,
            9
          ],
          [
            2,
            9
          ],
          [
            3,
            9
          ],
          [
            4,
            9
          ],
          [
            5,
            9
          ],
          [
            6,
            9
          ]
        ]
      }
    ]
  },
  {
    "id": 39,
    "theme": "Rainy Day",
    "timeLimit": 0,
    "attempts": 0,
    "words": [
      {
        "word": "PUDDLE",
        "clue": "Water pool"
      },
      {
        "word": "BOOTS",
        "clue": "Rain footwear"
      },
      {
        "word": "COAT",
        "clue": "Rain wear"
      },
      {
        "word": "STORM",
        "clue": "Heavy rain"
      },
      {
        "word": "CLOUD",
        "clue": "Rain source"
      },
      {
        "word": "DROPS",
        "clue": "Rain bits"
      }
    ],
    "grid": [
      "RVSMCOATGU",
      "OFTTMODIIW",
      "ATOCSMBGKX",
      "QORLTAJQSS",
      "ARMOOLHIPF",
      "MEHUOEMMOV",
      "RNVDBQBCRX",
      "UMSXXBISDQ",
      "KMKIELDDUP",
      "LWGVVCFGTQ"
    ],
    "placements": [
      {
        "word": "PUDDLE",
        "cells": [
          [
            8,
            9
          ],
          [
            8,
            8
          ],
          [
            8,
            7
          ],
          [
            8,
            6
          ],
          [
            8,
            5
          ],
          [
            8,
            4
          ]
        ]
      },
      {
        "word": "BOOTS",
        "cells": [
          [
            6,
            4
          ],
          [
            5,
            4
          ],
          [
            4,
            4
          ],
          [
            3,
            4
          ],
          [
            2,
            4
          ]
        ]
      },
      {
        "word": "COAT",
        "cells": [
          [
            0,
            4
          ],
          [
            0,
            5
          ],
          [
            0,
            6
          ],
          [
            0,
            7
          ]
        ]
      },
      {
        "word": "STORM",
        "cells": [
          [
            0,
            2
          ],
          [
            1,
            2
          ],
          [
            2,
            2
          ],
          [
            3,
            2
          ],
          [
            4,
            2
          ]
        ]
      },
      {
        "word": "CLOUD",
        "cells": [
          [
            2,
            3
          ],
          [
            3,
            3
          ],
          [
            4,
            3
          ],
          [
            5,
            3
          ],
          [
            6,
            3
          ]
        ]
      },
      {
        "word": "DROPS",
        "cells": [
          [
            7,
            8
          ],
          [
            6,
            8
          ],
          [
            5,
            8
          ],
          [
            4,
            8
          ],
          [
            3,
            8
          ]
        ]
      }
    ]
  },
  {
    "id": 40,
    "theme": "Morning",
    "timeLimit": 0,
    "attempts": 0,
    "words": [
      {
        "word": "SUNRISE",
        "clue": "Morning sun"
      },
      {
        "word": "COFFEE",
        "clue": "Morning drink"
      },
      {
        "word": "ALARM",
        "clue": "Wake up sound"
      },
      {
        "word": "SHOWER",
        "clue": "Morning wash"
      },
      {
        "word": "TOAST",
        "clue": "Breakfast bread"
      },
      {
        "word": "WAKE",
        "clue": "Stop sleeping"
      }
    ],
    "grid": [
      "JNGSCRYVDL",
      "EWKCOFFEEF",
      "TANNISNGNG",
      "MOKXAUZXSH",
      "RRAOVNORTL",
      "OEASIRPBND",
      "YKWLTIPJGU",
      "QRDOASNGNJ",
      "FFZOHEWAKE",
      "SSAQLSZXYG"
    ],
    "placements": [
      {
        "word": "SUNRISE",
        "cells": [
          [
            2,
            5
          ],
          [
            3,
            5
          ],
          [
            4,
            5
          ],
          [
            5,
            5
          ],
          [
            6,
            5
          ],
          [
            7,
            5
          ],
          [
            8,
            5
          ]
        ]
      },
      {
        "word": "COFFEE",
        "cells": [
          [
            1,
            3
          ],
          [
            1,
            4
          ],
          [
            1,
            5
          ],
          [
            1,
            6
          ],
          [
            1,
            7
          ],
          [
            1,
            8
          ]
        ]
      },
      {
        "word": "ALARM",
        "cells": [
          [
            7,
            4
          ],
          [
            6,
            3
          ],
          [
            5,
            2
          ],
          [
            4,
            1
          ],
          [
            3,
            0
          ]
        ]
      },
      {
        "word": "SHOWER",
        "cells": [
          [
            9,
            5
          ],
          [
            8,
            4
          ],
          [
            7,
            3
          ],
          [
            6,
            2
          ],
          [
            5,
            1
          ],
          [
            4,
            0
          ]
        ]
      },
      {
        "word": "TOAST",
        "cells": [
          [
            2,
            0
          ],
          [
            3,
            1
          ],
          [
            4,
            2
          ],
          [
            5,
            3
          ],
          [
            6,
            4
          ]
        ]
      },
      {
        "word": "WAKE",
        "cells": [
          [
            8,
            6
          ],
          [
            8,
            7
          ],
          [
            8,
            8
          ],
          [
            8,
            9
          ]
        ]
      }
    ]
  },
  {
    "id": 41,
    "theme": "Mountains",
    "timeLimit": 0,
    "attempts": 0,
    "words": [
      {
        "word": "SUMMIT",
        "clue": "Mountain top"
      },
      {
        "word": "RIDGE",
        "clue": "Mountain line"
      },
      {
        "word": "SLOPE",
        "clue": "Mountain side"
      },
      {
        "word": "CLIFF",
        "clue": "Steep drop"
      },
      {
        "word": "VALLEY",
        "clue": "Low land"
      },
      {
        "word": "ALPINE",
        "clue": "Mountain type"
      }
    ],
    "grid": [
      "RWUAFXCHJW",
      "SMTYERNESN",
      "FELUGRKEYA",
      "DNBXDAZSRY",
      "YIVPINUEER",
      "VPTQRMPLKR",
      "FLBNMOLDOK",
      "XAYILAMOCT",
      "GXTSVFAKTZ",
      "CLIFFIILHO"
    ],
    "placements": [
      {
        "word": "SUMMIT",
        "cells": [
          [
            3,
            7
          ],
          [
            4,
            6
          ],
          [
            5,
            5
          ],
          [
            6,
            4
          ],
          [
            7,
            3
          ],
          [
            8,
            2
          ]
        ]
      },
      {
        "word": "RIDGE",
        "cells": [
          [
            5,
            4
          ],
          [
            4,
            4
          ],
          [
            3,
            4
          ],
          [
            2,
            4
          ],
          [
            1,
            4
          ]
        ]
      },
      {
        "word": "SLOPE",
        "cells": [
          [
            8,
            3
          ],
          [
            7,
            4
          ],
          [
            6,
            5
          ],
          [
            5,
            6
          ],
          [
            4,
            7
          ]
        ]
      },
      {
        "word": "CLIFF",
        "cells": [
          [
            9,
            0
          ],
          [
            9,
            1
          ],
          [
            9,
            2
          ],
          [
            9,
            3
          ],
          [
            9,
            4
          ]
        ]
      },
      {
        "word": "VALLEY",
        "cells": [
          [
            8,
            4
          ],
          [
            7,
            5
          ],
          [
            6,
            6
          ],
          [
            5,
            7
          ],
          [
            4,
            8
          ],
          [
            3,
            9
          ]
        ]
      },
      {
        "word": "ALPINE",
        "cells": [
          [
            7,
            1
          ],
          [
            6,
            1
          ],
          [
            5,
            1
          ],
          [
            4,
            1
          ],
          [
            3,
            1
          ],
          [
            2,
            1
          ]
        ]
      }
    ]
  },
  {
    "id": 42,
    "theme": "River",
    "timeLimit": 0,
    "attempts": 0,
    "words": [
      {
        "word": "STREAM",
        "clue": "Small river"
      },
      {
        "word": "BRIDGE",
        "clue": "Crosses water"
      },
      {
        "word": "CURRENT",
        "clue": "Water flow"
      },
      {
        "word": "BANK",
        "clue": "River edge"
      },
      {
        "word": "DELTA",
        "clue": "River mouth"
      },
      {
        "word": "RAPIDS",
        "clue": "Fast water"
      }
    ],
    "grid": [
      "BRIDGEAUPD",
      "ATJRJCGSIN",
      "VCVAAYNEWW",
      "AEHPDMMFWX",
      "ASYIMNJDIY",
      "TILDBANKSV",
      "LDESTREAMM",
      "ETNVKNDEMZ",
      "DHEOIGJRUW",
      "TNERRUCZEZ"
    ],
    "placements": [
      {
        "word": "STREAM",
        "cells": [
          [
            6,
            3
          ],
          [
            6,
            4
          ],
          [
            6,
            5
          ],
          [
            6,
            6
          ],
          [
            6,
            7
          ],
          [
            6,
            8
          ]
        ]
      },
      {
        "word": "BRIDGE",
        "cells": [
          [
            0,
            0
          ],
          [
            0,
            1
          ],
          [
            0,
            2
          ],
          [
            0,
            3
          ],
          [
            0,
            4
          ],
          [
            0,
            5
          ]
        ]
      },
      {
        "word": "CURRENT",
        "cells": [
          [
            9,
            6
          ],
          [
            9,
            5
          ],
          [
            9,
            4
          ],
          [
            9,
            3
          ],
          [
            9,
            2
          ],
          [
            9,
            1
          ],
          [
            9,
            0
          ]
        ]
      },
      {
        "word": "BANK",
        "cells": [
          [
            5,
            4
          ],
          [
            5,
            5
          ],
          [
            5,
            6
          ],
          [
            5,
            7
          ]
        ]
      },
      {
        "word": "DELTA",
        "cells": [
          [
            8,
            0
          ],
          [
            7,
            0
          ],
          [
            6,
            0
          ],
          [
            5,
            0
          ],
          [
            4,
            0
          ]
        ]
      },
      {
        "word": "RAPIDS",
        "cells": [
          [
            1,
            3
          ],
          [
            2,
            3
          ],
          [
            3,
            3
          ],
          [
            4,
            3
          ],
          [
            5,
            3
          ],
          [
            6,
            3
          ]
        ]
      }
    ]
  },
  {
    "id": 43,
    "theme": "Reptiles",
    "timeLimit": 0,
    "attempts": 0,
    "words": [
      {
        "word": "LIZARD",
        "clue": "Small reptile"
      },
      {
        "word": "TURTLE",
        "clue": "Shelled reptile"
      },
      {
        "word": "GECKO",
        "clue": "Wall climber"
      },
      {
        "word": "IGUANA",
        "clue": "Big lizard"
      },
      {
        "word": "PYTHON",
        "clue": "Large snake"
      },
      {
        "word": "COBRA",
        "clue": "Hooded snake"
      }
    ],
    "grid": [
      "DBLEPBNGGA",
      "RKXLQNIDPW",
      "ALLTKSGBAX",
      "ZTPREQUPRW",
      "ITMUKQAYBC",
      "LCQTYANXOQ",
      "OGECKOADCI",
      "SVUIFJBLIH",
      "SLVBPPONKX",
      "PYTHONDNFN"
    ],
    "placements": [
      {
        "word": "LIZARD",
        "cells": [
          [
            5,
            0
          ],
          [
            4,
            0
          ],
          [
            3,
            0
          ],
          [
            2,
            0
          ],
          [
            1,
            0
          ],
          [
            0,
            0
          ]
        ]
      },
      {
        "word": "TURTLE",
        "cells": [
          [
            5,
            3
          ],
          [
            4,
            3
          ],
          [
            3,
            3
          ],
          [
            2,
            3
          ],
          [
            1,
            3
          ],
          [
            0,
            3
          ]
        ]
      },
      {
        "word": "GECKO",
        "cells": [
          [
            6,
            1
          ],
          [
            6,
            2
          ],
          [
            6,
            3
          ],
          [
            6,
            4
          ],
          [
            6,
            5
          ]
        ]
      },
      {
        "word": "IGUANA",
        "cells": [
          [
            1,
            6
          ],
          [
            2,
            6
          ],
          [
            3,
            6
          ],
          [
            4,
            6
          ],
          [
            5,
            6
          ],
          [
            6,
            6
          ]
        ]
      },
      {
        "word": "PYTHON",
        "cells": [
          [
            9,
            0
          ],
          [
            9,
            1
          ],
          [
            9,
            2
          ],
          [
            9,
            3
          ],
          [
            9,
            4
          ],
          [
            9,
            5
          ]
        ]
      },
      {
        "word": "COBRA",
        "cells": [
          [
            6,
            8
          ],
          [
            5,
            8
          ],
          [
            4,
            8
          ],
          [
            3,
            8
          ],
          [
            2,
            8
          ]
        ]
      }
    ]
  },
  {
    "id": 44,
    "theme": "Mammals",
    "timeLimit": 0,
    "attempts": 0,
    "words": [
      {
        "word": "RABBIT",
        "clue": "Long ears"
      },
      {
        "word": "OTTER",
        "clue": "Playful swimmer"
      },
      {
        "word": "BEAVER",
        "clue": "Dam builder"
      },
      {
        "word": "BADGER",
        "clue": "Striped face"
      },
      {
        "word": "DONKEY",
        "clue": "Stubborn animal"
      },
      {
        "word": "COYOTE",
        "clue": "Wild canine"
      }
    ],
    "grid": [
      "RYDICMZNYA",
      "TEIXQASAGQ",
      "GQVTOTHAIR",
      "AYZAITSQHU",
      "XEDEEBTLBF",
      "VKNKLBBEQE",
      "INBGZMTARF",
      "ROMPVGJLRE",
      "EDIREGDABQ",
      "ETOYOCWBWA"
    ],
    "placements": [
      {
        "word": "RABBIT",
        "cells": [
          [
            7,
            8
          ],
          [
            6,
            7
          ],
          [
            5,
            6
          ],
          [
            4,
            5
          ],
          [
            3,
            4
          ],
          [
            2,
            3
          ]
        ]
      },
      {
        "word": "OTTER",
        "cells": [
          [
            2,
            4
          ],
          [
            3,
            5
          ],
          [
            4,
            6
          ],
          [
            5,
            7
          ],
          [
            6,
            8
          ]
        ]
      },
      {
        "word": "BEAVER",
        "cells": [
          [
            5,
            5
          ],
          [
            4,
            4
          ],
          [
            3,
            3
          ],
          [
            2,
            2
          ],
          [
            1,
            1
          ],
          [
            0,
            0
          ]
        ]
      },
      {
        "word": "BADGER",
        "cells": [
          [
            8,
            8
          ],
          [
            8,
            7
          ],
          [
            8,
            6
          ],
          [
            8,
            5
          ],
          [
            8,
            4
          ],
          [
            8,
            3
          ]
        ]
      },
      {
        "word": "DONKEY",
        "cells": [
          [
            8,
            1
          ],
          [
            7,
            1
          ],
          [
            6,
            1
          ],
          [
            5,
            1
          ],
          [
            4,
            1
          ],
          [
            3,
            1
          ]
        ]
      },
      {
        "word": "COYOTE",
        "cells": [
          [
            9,
            5
          ],
          [
            9,
            4
          ],
          [
            9,
            3
          ],
          [
            9,
            2
          ],
          [
            9,
            1
          ],
          [
            9,
            0
          ]
        ]
      }
    ]
  },
  {
    "id": 45,
    "theme": "Flowers",
    "timeLimit": 0,
    "attempts": 0,
    "words": [
      {
        "word": "TULIP",
        "clue": "Spring flower"
      },
      {
        "word": "DAISY",
        "clue": "White petals"
      },
      {
        "word": "ORCHID",
        "clue": "Exotic flower"
      },
      {
        "word": "POPPY",
        "clue": "Red flower"
      },
      {
        "word": "VIOLET",
        "clue": "Purple flower"
      },
      {
        "word": "LILAC",
        "clue": "Fragrant flower"
      }
    ],
    "grid": [
      "KVIOLETXJQ",
      "ICALILJDLG",
      "VZQJBYAGUY",
      "YSIADLLTEJ",
      "KLFZPYYUFS",
      "DIHCROMLFC",
      "WLNZOEPIJU",
      "SIQRQXSPDC",
      "PJBHVOGDYQ",
      "DEJRAVXWPM"
    ],
    "placements": [
      {
        "word": "TULIP",
        "cells": [
          [
            3,
            7
          ],
          [
            4,
            7
          ],
          [
            5,
            7
          ],
          [
            6,
            7
          ],
          [
            7,
            7
          ]
        ]
      },
      {
        "word": "DAISY",
        "cells": [
          [
            3,
            4
          ],
          [
            3,
            3
          ],
          [
            3,
            2
          ],
          [
            3,
            1
          ],
          [
            3,
            0
          ]
        ]
      },
      {
        "word": "ORCHID",
        "cells": [
          [
            5,
            5
          ],
          [
            5,
            4
          ],
          [
            5,
            3
          ],
          [
            5,
            2
          ],
          [
            5,
            1
          ],
          [
            5,
            0
          ]
        ]
      },
      {
        "word": "POPPY",
        "cells": [
          [
            4,
            4
          ],
          [
            5,
            5
          ],
          [
            6,
            6
          ],
          [
            7,
            7
          ],
          [
            8,
            8
          ]
        ]
      },
      {
        "word": "VIOLET",
        "cells": [
          [
            0,
            1
          ],
          [
            0,
            2
          ],
          [
            0,
            3
          ],
          [
            0,
            4
          ],
          [
            0,
            5
          ],
          [
            0,
            6
          ]
        ]
      },
      {
        "word": "LILAC",
        "cells": [
          [
            1,
            5
          ],
          [
            1,
            4
          ],
          [
            1,
            3
          ],
          [
            1,
            2
          ],
          [
            1,
            1
          ]
        ]
      }
    ]
  },
  {
    "id": 46,
    "theme": "Trees",
    "timeLimit": 0,
    "attempts": 0,
    "words": [
      {
        "word": "WILLOW",
        "clue": "Drooping tree"
      },
      {
        "word": "CEDAR",
        "clue": "Fragrant wood"
      },
      {
        "word": "SPRUCE",
        "clue": "Needle tree"
      },
      {
        "word": "BAMBOO",
        "clue": "Hollow stalk"
      },
      {
        "word": "ASPEN",
        "clue": "Quaking leaves"
      },
      {
        "word": "WALNUT",
        "clue": "Nut tree"
      }
    ],
    "grid": [
      "FUGHVVQWCV",
      "ECURPSFZGH",
      "ICWPGDOFOO",
      "UVFOQVPIOC",
      "KUDCLKMBJC",
      "MZFEBLMAIN",
      "BIMDBAIYOE",
      "IGQABUFWHP",
      "ANCRSEBQZS",
      "OFYWALNUTA"
    ],
    "placements": [
      {
        "word": "WILLOW",
        "cells": [
          [
            7,
            7
          ],
          [
            6,
            6
          ],
          [
            5,
            5
          ],
          [
            4,
            4
          ],
          [
            3,
            3
          ],
          [
            2,
            2
          ]
        ]
      },
      {
        "word": "CEDAR",
        "cells": [
          [
            4,
            3
          ],
          [
            5,
            3
          ],
          [
            6,
            3
          ],
          [
            7,
            3
          ],
          [
            8,
            3
          ]
        ]
      },
      {
        "word": "SPRUCE",
        "cells": [
          [
            1,
            5
          ],
          [
            1,
            4
          ],
          [
            1,
            3
          ],
          [
            1,
            2
          ],
          [
            1,
            1
          ],
          [
            1,
            0
          ]
        ]
      },
      {
        "word": "BAMBOO",
        "cells": [
          [
            7,
            4
          ],
          [
            6,
            5
          ],
          [
            5,
            6
          ],
          [
            4,
            7
          ],
          [
            3,
            8
          ],
          [
            2,
            9
          ]
        ]
      },
      {
        "word": "ASPEN",
        "cells": [
          [
            9,
            9
          ],
          [
            8,
            9
          ],
          [
            7,
            9
          ],
          [
            6,
            9
          ],
          [
            5,
            9
          ]
        ]
      },
      {
        "word": "WALNUT",
        "cells": [
          [
            9,
            3
          ],
          [
            9,
            4
          ],
          [
            9,
            5
          ],
          [
            9,
            6
          ],
          [
            9,
            7
          ],
          [
            9,
            8
          ]
        ]
      }
    ]
  },
  {
    "id": 47,
    "theme": "Fruits Plus",
    "timeLimit": 0,
    "attempts": 0,
    "words": [
      {
        "word": "PAPAYA",
        "clue": "Tropical orange"
      },
      {
        "word": "BANANA",
        "clue": "Yellow fruit"
      },
      {
        "word": "CHERRY",
        "clue": "Small red fruit"
      },
      {
        "word": "APRICOT",
        "clue": "Orange stone fruit"
      },
      {
        "word": "FIG",
        "clue": "Sweet soft fruit"
      },
      {
        "word": "GUAVA",
        "clue": "Tropical green"
      }
    ],
    "grid": [
      "UVLZYQLJGA",
      "CHERRYAMNO",
      "XHTJASUANP",
      "ZAEOEHNGIF",
      "CYXTCAVAUG",
      "ZAHGBINYKO",
      "YPSOHNRGUH",
      "WABQAZSPHV",
      "HPTFSNCSAT",
      "YIVMTKVHZF"
    ],
    "placements": [
      {
        "word": "PAPAYA",
        "cells": [
          [
            8,
            1
          ],
          [
            7,
            1
          ],
          [
            6,
            1
          ],
          [
            5,
            1
          ],
          [
            4,
            1
          ],
          [
            3,
            1
          ]
        ]
      },
      {
        "word": "BANANA",
        "cells": [
          [
            5,
            4
          ],
          [
            4,
            5
          ],
          [
            3,
            6
          ],
          [
            2,
            7
          ],
          [
            1,
            8
          ],
          [
            0,
            9
          ]
        ]
      },
      {
        "word": "CHERRY",
        "cells": [
          [
            1,
            0
          ],
          [
            1,
            1
          ],
          [
            1,
            2
          ],
          [
            1,
            3
          ],
          [
            1,
            4
          ],
          [
            1,
            5
          ]
        ]
      },
      {
        "word": "APRICOT",
        "cells": [
          [
            8,
            8
          ],
          [
            7,
            7
          ],
          [
            6,
            6
          ],
          [
            5,
            5
          ],
          [
            4,
            4
          ],
          [
            3,
            3
          ],
          [
            2,
            2
          ]
        ]
      },
      {
        "word": "FIG",
        "cells": [
          [
            3,
            9
          ],
          [
            3,
            8
          ],
          [
            3,
            7
          ]
        ]
      },
      {
        "word": "GUAVA",
        "cells": [
          [
            4,
            9
          ],
          [
            4,
            8
          ],
          [
            4,
            7
          ],
          [
            4,
            6
          ],
          [
            4,
            5
          ]
        ]
      }
    ]
  },
  {
    "id": 48,
    "theme": "Vegetables",
    "timeLimit": 0,
    "attempts": 0,
    "words": [
      {
        "word": "CARROT",
        "clue": "Orange root"
      },
      {
        "word": "POTATO",
        "clue": "Starchy tuber"
      },
      {
        "word": "ONION",
        "clue": "Makes you cry"
      },
      {
        "word": "PEPPER",
        "clue": "Spicy or sweet"
      },
      {
        "word": "TOMATO",
        "clue": "Red salad fruit"
      },
      {
        "word": "RADISH",
        "clue": "Spicy root"
      }
    ],
    "grid": [
      "IPMPEPPERG",
      "OYGNOAOFHM",
      "TMXHORLWEC",
      "ADHSTIBNBW",
      "TOWIOXNBOZ",
      "OTWDRWDOYE",
      "PAGARWKGLJ",
      "CMVRAVKTPH",
      "BOMDCJTYUZ",
      "YTMCFLZFYU"
    ],
    "placements": [
      {
        "word": "CARROT",
        "cells": [
          [
            8,
            4
          ],
          [
            7,
            4
          ],
          [
            6,
            4
          ],
          [
            5,
            4
          ],
          [
            4,
            4
          ],
          [
            3,
            4
          ]
        ]
      },
      {
        "word": "POTATO",
        "cells": [
          [
            6,
            0
          ],
          [
            5,
            0
          ],
          [
            4,
            0
          ],
          [
            3,
            0
          ],
          [
            2,
            0
          ],
          [
            1,
            0
          ]
        ]
      },
      {
        "word": "ONION",
        "cells": [
          [
            5,
            7
          ],
          [
            4,
            6
          ],
          [
            3,
            5
          ],
          [
            2,
            4
          ],
          [
            1,
            3
          ]
        ]
      },
      {
        "word": "PEPPER",
        "cells": [
          [
            0,
            3
          ],
          [
            0,
            4
          ],
          [
            0,
            5
          ],
          [
            0,
            6
          ],
          [
            0,
            7
          ],
          [
            0,
            8
          ]
        ]
      },
      {
        "word": "TOMATO",
        "cells": [
          [
            9,
            1
          ],
          [
            8,
            1
          ],
          [
            7,
            1
          ],
          [
            6,
            1
          ],
          [
            5,
            1
          ],
          [
            4,
            1
          ]
        ]
      },
      {
        "word": "RADISH",
        "cells": [
          [
            7,
            3
          ],
          [
            6,
            3
          ],
          [
            5,
            3
          ],
          [
            4,
            3
          ],
          [
            3,
            3
          ],
          [
            2,
            3
          ]
        ]
      }
    ]
  },
  {
    "id": 49,
    "theme": "Spices",
    "timeLimit": 0,
    "attempts": 0,
    "words": [
      {
        "word": "GINGER",
        "clue": "Spicy root"
      },
      {
        "word": "PEPPER",
        "clue": "Common spice"
      },
      {
        "word": "CUMIN",
        "clue": "Earthy spice"
      },
      {
        "word": "NUTMEG",
        "clue": "Warm spice"
      },
      {
        "word": "CLOVE",
        "clue": "Aromatic bud"
      },
      {
        "word": "SAFFRON",
        "clue": "Precious spice"
      }
    ],
    "grid": [
      "SWNUTMEGUE",
      "AIREOGJDKZ",
      "FWEUVWXRXL",
      "FZGGLOEGXU",
      "RNNSEPLJFQ",
      "OQIAPQNCIW",
      "NPGEZHWWJE",
      "DIPDLYPADC",
      "UVGCUMINAI",
      "WRPVKNTJJA"
    ],
    "placements": [
      {
        "word": "GINGER",
        "cells": [
          [
            6,
            2
          ],
          [
            5,
            2
          ],
          [
            4,
            2
          ],
          [
            3,
            2
          ],
          [
            2,
            2
          ],
          [
            1,
            2
          ]
        ]
      },
      {
        "word": "PEPPER",
        "cells": [
          [
            7,
            2
          ],
          [
            6,
            3
          ],
          [
            5,
            4
          ],
          [
            4,
            5
          ],
          [
            3,
            6
          ],
          [
            2,
            7
          ]
        ]
      },
      {
        "word": "CUMIN",
        "cells": [
          [
            8,
            3
          ],
          [
            8,
            4
          ],
          [
            8,
            5
          ],
          [
            8,
            6
          ],
          [
            8,
            7
          ]
        ]
      },
      {
        "word": "NUTMEG",
        "cells": [
          [
            0,
            2
          ],
          [
            0,
            3
          ],
          [
            0,
            4
          ],
          [
            0,
            5
          ],
          [
            0,
            6
          ],
          [
            0,
            7
          ]
        ]
      },
      {
        "word": "CLOVE",
        "cells": [
          [
            5,
            7
          ],
          [
            4,
            6
          ],
          [
            3,
            5
          ],
          [
            2,
            4
          ],
          [
            1,
            3
          ]
        ]
      },
      {
        "word": "SAFFRON",
        "cells": [
          [
            0,
            0
          ],
          [
            1,
            0
          ],
          [
            2,
            0
          ],
          [
            3,
            0
          ],
          [
            4,
            0
          ],
          [
            5,
            0
          ],
          [
            6,
            0
          ]
        ]
      }
    ]
  },
  {
    "id": 50,
    "theme": "Drinks",
    "timeLimit": 0,
    "attempts": 0,
    "words": [
      {
        "word": "COFFEE",
        "clue": "Bitter drink"
      },
      {
        "word": "JUICE",
        "clue": "Fruit drink"
      },
      {
        "word": "WATER",
        "clue": "Essential drink"
      },
      {
        "word": "COCOA",
        "clue": "Chocolate drink"
      },
      {
        "word": "LATTE",
        "clue": "Milky coffee"
      },
      {
        "word": "MOCHA",
        "clue": "Coffee chocolate"
      }
    ],
    "grid": [
      "VDOTWMWFQK",
      "SMPCSBOTYT",
      "MCMOGJACTN",
      "SOFFOSUEHC",
      "KCSFCNTIRA",
      "VOJENTEECE",
      "GALEAMTJLE",
      "NJQLRAALDG",
      "AEXBWCKQYV",
      "FKVAGCMSMD"
    ],
    "placements": [
      {
        "word": "COFFEE",
        "cells": [
          [
            1,
            3
          ],
          [
            2,
            3
          ],
          [
            3,
            3
          ],
          [
            4,
            3
          ],
          [
            5,
            3
          ],
          [
            6,
            3
          ]
        ]
      },
      {
        "word": "JUICE",
        "cells": [
          [
            2,
            5
          ],
          [
            3,
            6
          ],
          [
            4,
            7
          ],
          [
            5,
            8
          ],
          [
            6,
            9
          ]
        ]
      },
      {
        "word": "WATER",
        "cells": [
          [
            8,
            4
          ],
          [
            7,
            5
          ],
          [
            6,
            6
          ],
          [
            5,
            7
          ],
          [
            4,
            8
          ]
        ]
      },
      {
        "word": "COCOA",
        "cells": [
          [
            2,
            1
          ],
          [
            3,
            1
          ],
          [
            4,
            1
          ],
          [
            5,
            1
          ],
          [
            6,
            1
          ]
        ]
      },
      {
        "word": "LATTE",
        "cells": [
          [
            7,
            3
          ],
          [
            6,
            4
          ],
          [
            5,
            5
          ],
          [
            4,
            6
          ],
          [
            3,
            7
          ]
        ]
      },
      {
        "word": "MOCHA",
        "cells": [
          [
            0,
            5
          ],
          [
            1,
            6
          ],
          [
            2,
            7
          ],
          [
            3,
            8
          ],
          [
            4,
            9
          ]
        ]
      }
    ]
  },
  {
    "id": 51,
    "theme": "Planets",
    "timeLimit": 0,
    "attempts": 0,
    "words": [
      {
        "word": "MERCURY",
        "clue": "Closest to sun"
      },
      {
        "word": "VENUS",
        "clue": "Second planet"
      },
      {
        "word": "SATURN",
        "clue": "Ringed planet"
      },
      {
        "word": "URANUS",
        "clue": "Ice giant"
      },
      {
        "word": "NEPTUNE",
        "clue": "Far planet"
      },
      {
        "word": "PLUTO",
        "clue": "Dwarf planet"
      }
    ],
    "grid": [
      "QPFITNZDDM",
      "OYIFNTJBGF",
      "TDYRUCREMR",
      "UJFWJGIAGN",
      "LZSUNARUFR",
      "PWGNUWUCEU",
      "MZBRTOUURT",
      "TQYGYEFRRA",
      "TTVVENUSFS",
      "BAEENUTPEN"
    ],
    "placements": [
      {
        "word": "MERCURY",
        "cells": [
          [
            2,
            8
          ],
          [
            2,
            7
          ],
          [
            2,
            6
          ],
          [
            2,
            5
          ],
          [
            2,
            4
          ],
          [
            2,
            3
          ],
          [
            2,
            2
          ]
        ]
      },
      {
        "word": "VENUS",
        "cells": [
          [
            8,
            3
          ],
          [
            8,
            4
          ],
          [
            8,
            5
          ],
          [
            8,
            6
          ],
          [
            8,
            7
          ]
        ]
      },
      {
        "word": "SATURN",
        "cells": [
          [
            8,
            9
          ],
          [
            7,
            9
          ],
          [
            6,
            9
          ],
          [
            5,
            9
          ],
          [
            4,
            9
          ],
          [
            3,
            9
          ]
        ]
      },
      {
        "word": "URANUS",
        "cells": [
          [
            4,
            7
          ],
          [
            4,
            6
          ],
          [
            4,
            5
          ],
          [
            4,
            4
          ],
          [
            4,
            3
          ],
          [
            4,
            2
          ]
        ]
      },
      {
        "word": "NEPTUNE",
        "cells": [
          [
            9,
            9
          ],
          [
            9,
            8
          ],
          [
            9,
            7
          ],
          [
            9,
            6
          ],
          [
            9,
            5
          ],
          [
            9,
            4
          ],
          [
            9,
            3
          ]
        ]
      },
      {
        "word": "PLUTO",
        "cells": [
          [
            5,
            0
          ],
          [
            4,
            0
          ],
          [
            3,
            0
          ],
          [
            2,
            0
          ],
          [
            1,
            0
          ]
        ]
      }
    ]
  },
  {
    "id": 52,
    "theme": "Science",
    "timeLimit": 0,
    "attempts": 0,
    "words": [
      {
        "word": "ATOM",
        "clue": "Tiny particle"
      },
      {
        "word": "FORCE",
        "clue": "Push or pull"
      },
      {
        "word": "ENERGY",
        "clue": "Power to work"
      },
      {
        "word": "LIGHT",
        "clue": "Makes things visible"
      },
      {
        "word": "SOUND",
        "clue": "What you hear"
      },
      {
        "word": "GRAVITY",
        "clue": "Pulls things down"
      }
    ],
    "grid": [
      "FORCEUMNCC",
      "XDRBFLXTJO",
      "JDSEIBGVMA",
      "YMNGQMRBUT",
      "GPHUCAAWOO",
      "RTEDOPVBYM",
      "ECDQTSIYPN",
      "NMHIAKTAME",
      "EKIVLYYHVJ",
      "NJFKKNOPIZ"
    ],
    "placements": [
      {
        "word": "ATOM",
        "cells": [
          [
            2,
            9
          ],
          [
            3,
            9
          ],
          [
            4,
            9
          ],
          [
            5,
            9
          ]
        ]
      },
      {
        "word": "FORCE",
        "cells": [
          [
            0,
            0
          ],
          [
            0,
            1
          ],
          [
            0,
            2
          ],
          [
            0,
            3
          ],
          [
            0,
            4
          ]
        ]
      },
      {
        "word": "ENERGY",
        "cells": [
          [
            8,
            0
          ],
          [
            7,
            0
          ],
          [
            6,
            0
          ],
          [
            5,
            0
          ],
          [
            4,
            0
          ],
          [
            3,
            0
          ]
        ]
      },
      {
        "word": "LIGHT",
        "cells": [
          [
            1,
            5
          ],
          [
            2,
            4
          ],
          [
            3,
            3
          ],
          [
            4,
            2
          ],
          [
            5,
            1
          ]
        ]
      },
      {
        "word": "SOUND",
        "cells": [
          [
            6,
            5
          ],
          [
            5,
            4
          ],
          [
            4,
            3
          ],
          [
            3,
            2
          ],
          [
            2,
            1
          ]
        ]
      },
      {
        "word": "GRAVITY",
        "cells": [
          [
            2,
            6
          ],
          [
            3,
            6
          ],
          [
            4,
            6
          ],
          [
            5,
            6
          ],
          [
            6,
            6
          ],
          [
            7,
            6
          ],
          [
            8,
            6
          ]
        ]
      }
    ]
  },
  {
    "id": 53,
    "theme": "Math",
    "timeLimit": 0,
    "attempts": 0,
    "words": [
      {
        "word": "ANGLE",
        "clue": "Corner measure"
      },
      {
        "word": "GRAPH",
        "clue": "Data picture"
      },
      {
        "word": "PRIME",
        "clue": "Special number"
      },
      {
        "word": "RATIO",
        "clue": "Comparison"
      },
      {
        "word": "EQUAL",
        "clue": "Same value"
      },
      {
        "word": "DIGIT",
        "clue": "Number symbol"
      }
    ],
    "grid": [
      "NWQCTSATAU",
      "EEROITARJP",
      "LMVFBILOIH",
      "ZIUMTGVLAG",
      "GRAPHICRNK",
      "BPEDXDIAGK",
      "FYRDWGZELT",
      "ZUAYZGHJEK",
      "SYQRCUCEZG",
      "EQUALEKZMV"
    ],
    "placements": [
      {
        "word": "ANGLE",
        "cells": [
          [
            3,
            8
          ],
          [
            4,
            8
          ],
          [
            5,
            8
          ],
          [
            6,
            8
          ],
          [
            7,
            8
          ]
        ]
      },
      {
        "word": "GRAPH",
        "cells": [
          [
            4,
            0
          ],
          [
            4,
            1
          ],
          [
            4,
            2
          ],
          [
            4,
            3
          ],
          [
            4,
            4
          ]
        ]
      },
      {
        "word": "PRIME",
        "cells": [
          [
            5,
            1
          ],
          [
            4,
            1
          ],
          [
            3,
            1
          ],
          [
            2,
            1
          ],
          [
            1,
            1
          ]
        ]
      },
      {
        "word": "RATIO",
        "cells": [
          [
            1,
            7
          ],
          [
            1,
            6
          ],
          [
            1,
            5
          ],
          [
            1,
            4
          ],
          [
            1,
            3
          ]
        ]
      },
      {
        "word": "EQUAL",
        "cells": [
          [
            9,
            0
          ],
          [
            9,
            1
          ],
          [
            9,
            2
          ],
          [
            9,
            3
          ],
          [
            9,
            4
          ]
        ]
      },
      {
        "word": "DIGIT",
        "cells": [
          [
            5,
            5
          ],
          [
            4,
            5
          ],
          [
            3,
            5
          ],
          [
            2,
            5
          ],
          [
            1,
            5
          ]
        ]
      }
    ]
  },
  {
    "id": 54,
    "theme": "Language",
    "timeLimit": 0,
    "attempts": 0,
    "words": [
      {
        "word": "WORD",
        "clue": "Language unit"
      },
      {
        "word": "STORY",
        "clue": "Narrative"
      },
      {
        "word": "POEM",
        "clue": "Verse writing"
      },
      {
        "word": "NOVEL",
        "clue": "Long story"
      },
      {
        "word": "QUOTE",
        "clue": "Exact words"
      },
      {
        "word": "LETTER",
        "clue": "Alphabet char"
      }
    ],
    "grid": [
      "YAMEOPYKKN",
      "DCQNIBAAOR",
      "MIUTXLEVON",
      "HEOXSYTNTD",
      "YLTKPLQEVR",
      "FREPMCWNEZ",
      "JYOFRORTSL",
      "RNLTRZTJZB",
      "ECZDSEGPZC",
      "VXECLFUURX"
    ],
    "placements": [
      {
        "word": "WORD",
        "cells": [
          [
            5,
            6
          ],
          [
            6,
            5
          ],
          [
            7,
            4
          ],
          [
            8,
            3
          ]
        ]
      },
      {
        "word": "STORY",
        "cells": [
          [
            8,
            4
          ],
          [
            7,
            3
          ],
          [
            6,
            2
          ],
          [
            5,
            1
          ],
          [
            4,
            0
          ]
        ]
      },
      {
        "word": "POEM",
        "cells": [
          [
            0,
            5
          ],
          [
            0,
            4
          ],
          [
            0,
            3
          ],
          [
            0,
            2
          ]
        ]
      },
      {
        "word": "NOVEL",
        "cells": [
          [
            2,
            9
          ],
          [
            2,
            8
          ],
          [
            2,
            7
          ],
          [
            2,
            6
          ],
          [
            2,
            5
          ]
        ]
      },
      {
        "word": "QUOTE",
        "cells": [
          [
            1,
            2
          ],
          [
            2,
            2
          ],
          [
            3,
            2
          ],
          [
            4,
            2
          ],
          [
            5,
            2
          ]
        ]
      },
      {
        "word": "LETTER",
        "cells": [
          [
            9,
            4
          ],
          [
            8,
            5
          ],
          [
            7,
            6
          ],
          [
            6,
            7
          ],
          [
            5,
            8
          ],
          [
            4,
            9
          ]
        ]
      }
    ]
  },
  {
    "id": 55,
    "theme": "Art",
    "timeLimit": 0,
    "attempts": 0,
    "words": [
      {
        "word": "PAINT",
        "clue": "Color medium"
      },
      {
        "word": "BRUSH",
        "clue": "Painting tool"
      },
      {
        "word": "CANVAS",
        "clue": "Painting surface"
      },
      {
        "word": "SKETCH",
        "clue": "Quick drawing"
      },
      {
        "word": "MURAL",
        "clue": "Wall art"
      },
      {
        "word": "COLOR",
        "clue": "Hue"
      }
    ],
    "grid": [
      "PZPKCQZQDJ",
      "JLWRHSURBY",
      "MFYDMBSLCU",
      "QUKUAENAZC",
      "FLRLMHNJSO",
      "IAPUJVHAWL",
      "LVAQAYNOCO",
      "WNISPZPBZR",
      "QXNHCTEKSW",
      "UCTHUXQEMC"
    ],
    "placements": [
      {
        "word": "PAINT",
        "cells": [
          [
            5,
            2
          ],
          [
            6,
            2
          ],
          [
            7,
            2
          ],
          [
            8,
            2
          ],
          [
            9,
            2
          ]
        ]
      },
      {
        "word": "BRUSH",
        "cells": [
          [
            1,
            8
          ],
          [
            1,
            7
          ],
          [
            1,
            6
          ],
          [
            1,
            5
          ],
          [
            1,
            4
          ]
        ]
      },
      {
        "word": "CANVAS",
        "cells": [
          [
            2,
            8
          ],
          [
            3,
            7
          ],
          [
            4,
            6
          ],
          [
            5,
            5
          ],
          [
            6,
            4
          ],
          [
            7,
            3
          ]
        ]
      },
      {
        "word": "SKETCH",
        "cells": [
          [
            8,
            8
          ],
          [
            8,
            7
          ],
          [
            8,
            6
          ],
          [
            8,
            5
          ],
          [
            8,
            4
          ],
          [
            8,
            3
          ]
        ]
      },
      {
        "word": "MURAL",
        "cells": [
          [
            2,
            4
          ],
          [
            3,
            3
          ],
          [
            4,
            2
          ],
          [
            5,
            1
          ],
          [
            6,
            0
          ]
        ]
      },
      {
        "word": "COLOR",
        "cells": [
          [
            3,
            9
          ],
          [
            4,
            9
          ],
          [
            5,
            9
          ],
          [
            6,
            9
          ],
          [
            7,
            9
          ]
        ]
      }
    ]
  },
  {
    "id": 56,
    "theme": "Theater",
    "timeLimit": 0,
    "attempts": 0,
    "words": [
      {
        "word": "STAGE",
        "clue": "Performance area"
      },
      {
        "word": "ACTOR",
        "clue": "Performer"
      },
      {
        "word": "SCENE",
        "clue": "Play part"
      },
      {
        "word": "DRAMA",
        "clue": "Serious play"
      },
      {
        "word": "SCRIPT",
        "clue": "Written lines"
      },
      {
        "word": "CURTAIN",
        "clue": "Stage cover"
      }
    ],
    "grid": [
      "EGATSFKDOY",
      "IRBOPKOJRN",
      "SOZAOIJFHI",
      "GTDUSRRFAA",
      "PCKYVCDCAT",
      "XAYGJSEMSR",
      "MUEGCZENIU",
      "NMDRUQCOEC",
      "KTQEYBJWAA",
      "FMKAAMARDC"
    ],
    "placements": [
      {
        "word": "STAGE",
        "cells": [
          [
            0,
            4
          ],
          [
            0,
            3
          ],
          [
            0,
            2
          ],
          [
            0,
            1
          ],
          [
            0,
            0
          ]
        ]
      },
      {
        "word": "ACTOR",
        "cells": [
          [
            5,
            1
          ],
          [
            4,
            1
          ],
          [
            3,
            1
          ],
          [
            2,
            1
          ],
          [
            1,
            1
          ]
        ]
      },
      {
        "word": "SCENE",
        "cells": [
          [
            3,
            4
          ],
          [
            4,
            5
          ],
          [
            5,
            6
          ],
          [
            6,
            7
          ],
          [
            7,
            8
          ]
        ]
      },
      {
        "word": "DRAMA",
        "cells": [
          [
            9,
            8
          ],
          [
            9,
            7
          ],
          [
            9,
            6
          ],
          [
            9,
            5
          ],
          [
            9,
            4
          ]
        ]
      },
      {
        "word": "SCRIPT",
        "cells": [
          [
            5,
            8
          ],
          [
            4,
            7
          ],
          [
            3,
            6
          ],
          [
            2,
            5
          ],
          [
            1,
            4
          ],
          [
            0,
            3
          ]
        ]
      },
      {
        "word": "CURTAIN",
        "cells": [
          [
            7,
            9
          ],
          [
            6,
            9
          ],
          [
            5,
            9
          ],
          [
            4,
            9
          ],
          [
            3,
            9
          ],
          [
            2,
            9
          ],
          [
            1,
            9
          ]
        ]
      }
    ]
  },
  {
    "id": 57,
    "theme": "Cinema",
    "timeLimit": 0,
    "attempts": 0,
    "words": [
      {
        "word": "MOVIE",
        "clue": "Film"
      },
      {
        "word": "ACTOR",
        "clue": "Movie star"
      },
      {
        "word": "SCENE",
        "clue": "Film part"
      },
      {
        "word": "CAMERA",
        "clue": "Records film"
      },
      {
        "word": "ACTION",
        "clue": "Exciting genre"
      },
      {
        "word": "COMEDY",
        "clue": "Funny genre"
      }
    ],
    "grid": [
      "KRJHAQNMCE",
      "SOKJMCMSVY",
      "JPPOAKTQEC",
      "ODDMXEAIFZ",
      "TREZCNCDOY",
      "ERPTOETKPN",
      "AZOIMCOPLO",
      "BPYAESRMIQ",
      "DBCFDMOVIE",
      "DOKMYUUALI"
    ],
    "placements": [
      {
        "word": "MOVIE",
        "cells": [
          [
            8,
            5
          ],
          [
            8,
            6
          ],
          [
            8,
            7
          ],
          [
            8,
            8
          ],
          [
            8,
            9
          ]
        ]
      },
      {
        "word": "ACTOR",
        "cells": [
          [
            3,
            6
          ],
          [
            4,
            6
          ],
          [
            5,
            6
          ],
          [
            6,
            6
          ],
          [
            7,
            6
          ]
        ]
      },
      {
        "word": "SCENE",
        "cells": [
          [
            7,
            5
          ],
          [
            6,
            5
          ],
          [
            5,
            5
          ],
          [
            4,
            5
          ],
          [
            3,
            5
          ]
        ]
      },
      {
        "word": "CAMERA",
        "cells": [
          [
            1,
            5
          ],
          [
            2,
            4
          ],
          [
            3,
            3
          ],
          [
            4,
            2
          ],
          [
            5,
            1
          ],
          [
            6,
            0
          ]
        ]
      },
      {
        "word": "ACTION",
        "cells": [
          [
            0,
            4
          ],
          [
            1,
            5
          ],
          [
            2,
            6
          ],
          [
            3,
            7
          ],
          [
            4,
            8
          ],
          [
            5,
            9
          ]
        ]
      },
      {
        "word": "COMEDY",
        "cells": [
          [
            4,
            4
          ],
          [
            5,
            4
          ],
          [
            6,
            4
          ],
          [
            7,
            4
          ],
          [
            8,
            4
          ],
          [
            9,
            4
          ]
        ]
      }
    ]
  },
  {
    "id": 58,
    "theme": "Travel",
    "timeLimit": 0,
    "attempts": 0,
    "words": [
      {
        "word": "HOTEL",
        "clue": "Place to stay"
      },
      {
        "word": "PASSPORT",
        "clue": "Travel document"
      },
      {
        "word": "TICKET",
        "clue": "Travel pass"
      },
      {
        "word": "FLIGHT",
        "clue": "Air travel"
      },
      {
        "word": "CRUISE",
        "clue": "Sea travel"
      },
      {
        "word": "LUGGAGE",
        "clue": "Travel bags"
      }
    ],
    "grid": [
      "ETMLTLERIP",
      "GGRTCRUISE",
      "AIWRTEKCIT",
      "GOHOGIUIFV",
      "GBOPDMFYPD",
      "UHTSWYFOCU",
      "LKESFLIGHT",
      "STLARFFAYG",
      "ZJMPJUELPO",
      "MNZTGEZTJZ"
    ],
    "placements": [
      {
        "word": "HOTEL",
        "cells": [
          [
            3,
            2
          ],
          [
            4,
            2
          ],
          [
            5,
            2
          ],
          [
            6,
            2
          ],
          [
            7,
            2
          ]
        ]
      },
      {
        "word": "PASSPORT",
        "cells": [
          [
            8,
            3
          ],
          [
            7,
            3
          ],
          [
            6,
            3
          ],
          [
            5,
            3
          ],
          [
            4,
            3
          ],
          [
            3,
            3
          ],
          [
            2,
            3
          ],
          [
            1,
            3
          ]
        ]
      },
      {
        "word": "TICKET",
        "cells": [
          [
            2,
            9
          ],
          [
            2,
            8
          ],
          [
            2,
            7
          ],
          [
            2,
            6
          ],
          [
            2,
            5
          ],
          [
            2,
            4
          ]
        ]
      },
      {
        "word": "FLIGHT",
        "cells": [
          [
            6,
            4
          ],
          [
            6,
            5
          ],
          [
            6,
            6
          ],
          [
            6,
            7
          ],
          [
            6,
            8
          ],
          [
            6,
            9
          ]
        ]
      },
      {
        "word": "CRUISE",
        "cells": [
          [
            1,
            4
          ],
          [
            1,
            5
          ],
          [
            1,
            6
          ],
          [
            1,
            7
          ],
          [
            1,
            8
          ],
          [
            1,
            9
          ]
        ]
      },
      {
        "word": "LUGGAGE",
        "cells": [
          [
            6,
            0
          ],
          [
            5,
            0
          ],
          [
            4,
            0
          ],
          [
            3,
            0
          ],
          [
            2,
            0
          ],
          [
            1,
            0
          ],
          [
            0,
            0
          ]
        ]
      }
    ]
  },
  {
    "id": 59,
    "theme": "Landmarks",
    "timeLimit": 0,
    "attempts": 0,
    "words": [
      {
        "word": "TOWER",
        "clue": "Tall structure"
      },
      {
        "word": "BRIDGE",
        "clue": "Crossing structure"
      },
      {
        "word": "PALACE",
        "clue": "Royal building"
      },
      {
        "word": "TEMPLE",
        "clue": "Sacred place"
      },
      {
        "word": "STATUE",
        "clue": "Sculpture"
      },
      {
        "word": "CASTLE",
        "clue": "Fortified home"
      }
    ],
    "grid": [
      "NPMEUTATSA",
      "SCARXDNGUW",
      "UEALUGWKWQ",
      "EMHSAOGCML",
      "NGTRTCEQGE",
      "VWHRELETNG",
      "VAFGFWEZXD",
      "XXVNPSORFI",
      "VJQBOYQTGR",
      "CTEMPLEKLB"
    ],
    "placements": [
      {
        "word": "TOWER",
        "cells": [
          [
            8,
            7
          ],
          [
            7,
            6
          ],
          [
            6,
            5
          ],
          [
            5,
            4
          ],
          [
            4,
            3
          ]
        ]
      },
      {
        "word": "BRIDGE",
        "cells": [
          [
            9,
            9
          ],
          [
            8,
            9
          ],
          [
            7,
            9
          ],
          [
            6,
            9
          ],
          [
            5,
            9
          ],
          [
            4,
            9
          ]
        ]
      },
      {
        "word": "PALACE",
        "cells": [
          [
            0,
            1
          ],
          [
            1,
            2
          ],
          [
            2,
            3
          ],
          [
            3,
            4
          ],
          [
            4,
            5
          ],
          [
            5,
            6
          ]
        ]
      },
      {
        "word": "TEMPLE",
        "cells": [
          [
            9,
            1
          ],
          [
            9,
            2
          ],
          [
            9,
            3
          ],
          [
            9,
            4
          ],
          [
            9,
            5
          ],
          [
            9,
            6
          ]
        ]
      },
      {
        "word": "STATUE",
        "cells": [
          [
            0,
            8
          ],
          [
            0,
            7
          ],
          [
            0,
            6
          ],
          [
            0,
            5
          ],
          [
            0,
            4
          ],
          [
            0,
            3
          ]
        ]
      },
      {
        "word": "CASTLE",
        "cells": [
          [
            1,
            1
          ],
          [
            2,
            2
          ],
          [
            3,
            3
          ],
          [
            4,
            4
          ],
          [
            5,
            5
          ],
          [
            6,
            6
          ]
        ]
      }
    ]
  },
  {
    "id": 60,
    "theme": "Countries",
    "timeLimit": 0,
    "attempts": 0,
    "words": [
      {
        "word": "JAPAN",
        "clue": "Island nation"
      },
      {
        "word": "BRAZIL",
        "clue": "South American"
      },
      {
        "word": "CANADA",
        "clue": "North American"
      },
      {
        "word": "FRANCE",
        "clue": "European nation"
      },
      {
        "word": "INDIA",
        "clue": "South Asian"
      },
      {
        "word": "EGYPT",
        "clue": "North African"
      }
    ],
    "grid": [
      "PYAHWIJODN",
      "YSDSBWNKXZ",
      "LAARDRADRX",
      "QNNBPPAIIE",
      "KPARYNEZRA",
      "YNCPXGCTIR",
      "WGKJAENPTL",
      "FFKMXJAYZS",
      "EXIAEWRGRE",
      "ZCUMYWFEMI"
    ],
    "placements": [
      {
        "word": "JAPAN",
        "cells": [
          [
            7,
            5
          ],
          [
            6,
            4
          ],
          [
            5,
            3
          ],
          [
            4,
            2
          ],
          [
            3,
            1
          ]
        ]
      },
      {
        "word": "BRAZIL",
        "cells": [
          [
            1,
            4
          ],
          [
            2,
            5
          ],
          [
            3,
            6
          ],
          [
            4,
            7
          ],
          [
            5,
            8
          ],
          [
            6,
            9
          ]
        ]
      },
      {
        "word": "CANADA",
        "cells": [
          [
            5,
            2
          ],
          [
            4,
            2
          ],
          [
            3,
            2
          ],
          [
            2,
            2
          ],
          [
            1,
            2
          ],
          [
            0,
            2
          ]
        ]
      },
      {
        "word": "FRANCE",
        "cells": [
          [
            9,
            6
          ],
          [
            8,
            6
          ],
          [
            7,
            6
          ],
          [
            6,
            6
          ],
          [
            5,
            6
          ],
          [
            4,
            6
          ]
        ]
      },
      {
        "word": "INDIA",
        "cells": [
          [
            0,
            5
          ],
          [
            1,
            6
          ],
          [
            2,
            7
          ],
          [
            3,
            8
          ],
          [
            4,
            9
          ]
        ]
      },
      {
        "word": "EGYPT",
        "cells": [
          [
            9,
            7
          ],
          [
            8,
            7
          ],
          [
            7,
            7
          ],
          [
            6,
            7
          ],
          [
            5,
            7
          ]
        ]
      }
    ]
  },
  {
    "id": 61,
    "theme": "Mythology",
    "timeLimit": 0,
    "attempts": 0,
    "words": [
      {
        "word": "DRAGON",
        "clue": "Mythic beast"
      },
      {
        "word": "HERO",
        "clue": "Brave figure"
      },
      {
        "word": "GIANT",
        "clue": "Huge being"
      },
      {
        "word": "MAGIC",
        "clue": "Mystic power"
      },
      {
        "word": "SWORD",
        "clue": "Hero weapon"
      },
      {
        "word": "QUEST",
        "clue": "Hero journey"
      }
    ],
    "grid": [
      "LDIOUFSOAN",
      "XAVXPNQYON",
      "WCURXBILVF",
      "DRAGONVDGD",
      "SWORDHTPDG",
      "BLEDDSECMI",
      "UPGYEDIRYA",
      "XEFUMGRNON",
      "GHQRAXNNQT",
      "OAHMOZJZUK"
    ],
    "placements": [
      {
        "word": "DRAGON",
        "cells": [
          [
            3,
            0
          ],
          [
            3,
            1
          ],
          [
            3,
            2
          ],
          [
            3,
            3
          ],
          [
            3,
            4
          ],
          [
            3,
            5
          ]
        ]
      },
      {
        "word": "HERO",
        "cells": [
          [
            4,
            5
          ],
          [
            5,
            6
          ],
          [
            6,
            7
          ],
          [
            7,
            8
          ]
        ]
      },
      {
        "word": "GIANT",
        "cells": [
          [
            4,
            9
          ],
          [
            5,
            9
          ],
          [
            6,
            9
          ],
          [
            7,
            9
          ],
          [
            8,
            9
          ]
        ]
      },
      {
        "word": "MAGIC",
        "cells": [
          [
            9,
            3
          ],
          [
            8,
            4
          ],
          [
            7,
            5
          ],
          [
            6,
            6
          ],
          [
            5,
            7
          ]
        ]
      },
      {
        "word": "SWORD",
        "cells": [
          [
            4,
            0
          ],
          [
            4,
            1
          ],
          [
            4,
            2
          ],
          [
            4,
            3
          ],
          [
            4,
            4
          ]
        ]
      },
      {
        "word": "QUEST",
        "cells": [
          [
            8,
            2
          ],
          [
            7,
            3
          ],
          [
            6,
            4
          ],
          [
            5,
            5
          ],
          [
            4,
            6
          ]
        ]
      }
    ]
  },
  {
    "id": 62,
    "theme": "Fantasy",
    "timeLimit": 0,
    "attempts": 0,
    "words": [
      {
        "word": "WIZARD",
        "clue": "Magic user"
      },
      {
        "word": "CASTLE",
        "clue": "Fortress"
      },
      {
        "word": "KNIGHT",
        "clue": "Armored warrior"
      },
      {
        "word": "GOBLIN",
        "clue": "Small creature"
      },
      {
        "word": "SPELL",
        "clue": "Magic words"
      },
      {
        "word": "POTION",
        "clue": "Magic drink"
      }
    ],
    "grid": [
      "ZKNIGHTRSL",
      "HLDWOLAGLC",
      "GOBLINWBMZ",
      "NHRDCIKYSN",
      "BOOLZNFFOU",
      "YIIALPPEHP",
      "AURTCERBIQ",
      "YDDSODPVKU",
      "FDPLLPSSAN",
      "UVELTSACRA"
    ],
    "placements": [
      {
        "word": "WIZARD",
        "cells": [
          [
            2,
            6
          ],
          [
            3,
            5
          ],
          [
            4,
            4
          ],
          [
            5,
            3
          ],
          [
            6,
            2
          ],
          [
            7,
            1
          ]
        ]
      },
      {
        "word": "CASTLE",
        "cells": [
          [
            9,
            7
          ],
          [
            9,
            6
          ],
          [
            9,
            5
          ],
          [
            9,
            4
          ],
          [
            9,
            3
          ],
          [
            9,
            2
          ]
        ]
      },
      {
        "word": "KNIGHT",
        "cells": [
          [
            0,
            1
          ],
          [
            0,
            2
          ],
          [
            0,
            3
          ],
          [
            0,
            4
          ],
          [
            0,
            5
          ],
          [
            0,
            6
          ]
        ]
      },
      {
        "word": "GOBLIN",
        "cells": [
          [
            2,
            0
          ],
          [
            2,
            1
          ],
          [
            2,
            2
          ],
          [
            2,
            3
          ],
          [
            2,
            4
          ],
          [
            2,
            5
          ]
        ]
      },
      {
        "word": "SPELL",
        "cells": [
          [
            8,
            7
          ],
          [
            7,
            6
          ],
          [
            6,
            5
          ],
          [
            5,
            4
          ],
          [
            4,
            3
          ]
        ]
      },
      {
        "word": "POTION",
        "cells": [
          [
            8,
            5
          ],
          [
            7,
            4
          ],
          [
            6,
            3
          ],
          [
            5,
            2
          ],
          [
            4,
            1
          ],
          [
            3,
            0
          ]
        ]
      }
    ]
  },
  {
    "id": 63,
    "theme": "Mystery",
    "timeLimit": 0,
    "attempts": 0,
    "words": [
      {
        "word": "CLUE",
        "clue": "Hint"
      },
      {
        "word": "SECRET",
        "clue": "Hidden thing"
      },
      {
        "word": "HIDDEN",
        "clue": "Not seen"
      },
      {
        "word": "PUZZLE",
        "clue": "Brain teaser"
      },
      {
        "word": "RIDDLE",
        "clue": "Word puzzle"
      },
      {
        "word": "DETECT",
        "clue": "Find out"
      }
    ],
    "grid": [
      "KKFRJLYVUT",
      "JIUGFUSNBL",
      "TELDDIRAIA",
      "EXHDELZZUP",
      "RPGTPXNHNE",
      "CKFCLUEHVP",
      "ELRECLDLAN",
      "SJJTVDDRED",
      "LFVEWMIWHX",
      "UKKDRZHYRR"
    ],
    "placements": [
      {
        "word": "CLUE",
        "cells": [
          [
            5,
            3
          ],
          [
            5,
            4
          ],
          [
            5,
            5
          ],
          [
            5,
            6
          ]
        ]
      },
      {
        "word": "SECRET",
        "cells": [
          [
            7,
            0
          ],
          [
            6,
            0
          ],
          [
            5,
            0
          ],
          [
            4,
            0
          ],
          [
            3,
            0
          ],
          [
            2,
            0
          ]
        ]
      },
      {
        "word": "HIDDEN",
        "cells": [
          [
            9,
            6
          ],
          [
            8,
            6
          ],
          [
            7,
            6
          ],
          [
            6,
            6
          ],
          [
            5,
            6
          ],
          [
            4,
            6
          ]
        ]
      },
      {
        "word": "PUZZLE",
        "cells": [
          [
            3,
            9
          ],
          [
            3,
            8
          ],
          [
            3,
            7
          ],
          [
            3,
            6
          ],
          [
            3,
            5
          ],
          [
            3,
            4
          ]
        ]
      },
      {
        "word": "RIDDLE",
        "cells": [
          [
            2,
            6
          ],
          [
            2,
            5
          ],
          [
            2,
            4
          ],
          [
            2,
            3
          ],
          [
            2,
            2
          ],
          [
            2,
            1
          ]
        ]
      },
      {
        "word": "DETECT",
        "cells": [
          [
            9,
            3
          ],
          [
            8,
            3
          ],
          [
            7,
            3
          ],
          [
            6,
            3
          ],
          [
            5,
            3
          ],
          [
            4,
            3
          ]
        ]
      }
    ]
  },
  {
    "id": 64,
    "theme": "Detective",
    "timeLimit": 0,
    "attempts": 0,
    "words": [
      {
        "word": "SUSPECT",
        "clue": "Possible culprit"
      },
      {
        "word": "EVIDENCE",
        "clue": "Proof"
      },
      {
        "word": "MOTIVE",
        "clue": "Reason why"
      },
      {
        "word": "ALIBI",
        "clue": "Whereabouts proof"
      },
      {
        "word": "CASE",
        "clue": "Investigation"
      },
      {
        "word": "SOLVE",
        "clue": "Find answer"
      }
    ],
    "grid": [
      "ECNEDIVELK",
      "OLUTWQHVSD",
      "OKNECGEXIY",
      "XPEVAEMGKO",
      "XUVLSVPATP",
      "GNIODIRSJY",
      "NBESKTNIUH",
      "IVKTCOKGIS",
      "SXUYIMOYKW",
      "AXTAKOESAC"
    ],
    "placements": [
      {
        "word": "SUSPECT",
        "cells": [
          [
            7,
            9
          ],
          [
            6,
            8
          ],
          [
            5,
            7
          ],
          [
            4,
            6
          ],
          [
            3,
            5
          ],
          [
            2,
            4
          ],
          [
            1,
            3
          ]
        ]
      },
      {
        "word": "EVIDENCE",
        "cells": [
          [
            0,
            7
          ],
          [
            0,
            6
          ],
          [
            0,
            5
          ],
          [
            0,
            4
          ],
          [
            0,
            3
          ],
          [
            0,
            2
          ],
          [
            0,
            1
          ],
          [
            0,
            0
          ]
        ]
      },
      {
        "word": "MOTIVE",
        "cells": [
          [
            8,
            5
          ],
          [
            7,
            5
          ],
          [
            6,
            5
          ],
          [
            5,
            5
          ],
          [
            4,
            5
          ],
          [
            3,
            5
          ]
        ]
      },
      {
        "word": "ALIBI",
        "cells": [
          [
            3,
            4
          ],
          [
            4,
            3
          ],
          [
            5,
            2
          ],
          [
            6,
            1
          ],
          [
            7,
            0
          ]
        ]
      },
      {
        "word": "CASE",
        "cells": [
          [
            9,
            9
          ],
          [
            9,
            8
          ],
          [
            9,
            7
          ],
          [
            9,
            6
          ]
        ]
      },
      {
        "word": "SOLVE",
        "cells": [
          [
            6,
            3
          ],
          [
            5,
            3
          ],
          [
            4,
            3
          ],
          [
            3,
            3
          ],
          [
            2,
            3
          ]
        ]
      }
    ]
  },
  {
    "id": 65,
    "theme": "Ocean Deep",
    "timeLimit": 0,
    "attempts": 0,
    "words": [
      {
        "word": "ANCHOR",
        "clue": "Ship holder"
      },
      {
        "word": "CORAL",
        "clue": "Reef builder"
      },
      {
        "word": "DOLPHIN",
        "clue": "Smart mammal"
      },
      {
        "word": "OCTOPUS",
        "clue": "Eight arms"
      },
      {
        "word": "SHARK",
        "clue": "Ocean predator"
      },
      {
        "word": "TURTLE",
        "clue": "Sea reptile"
      }
    ],
    "grid": [
      "AEJUZNWXKP",
      "LKRAHSABIY",
      "UDMYLFSEIM",
      "WYWOQDQCWQ",
      "HDWBGNAGNQ",
      "MHSUPOTCOJ",
      "QJIANCHORX",
      "ELTRUTYRRP",
      "LAROCQKYVH",
      "DOLPHINAGZ"
    ],
    "placements": [
      {
        "word": "ANCHOR",
        "cells": [
          [
            6,
            3
          ],
          [
            6,
            4
          ],
          [
            6,
            5
          ],
          [
            6,
            6
          ],
          [
            6,
            7
          ],
          [
            6,
            8
          ]
        ]
      },
      {
        "word": "CORAL",
        "cells": [
          [
            8,
            4
          ],
          [
            8,
            3
          ],
          [
            8,
            2
          ],
          [
            8,
            1
          ],
          [
            8,
            0
          ]
        ]
      },
      {
        "word": "DOLPHIN",
        "cells": [
          [
            9,
            0
          ],
          [
            9,
            1
          ],
          [
            9,
            2
          ],
          [
            9,
            3
          ],
          [
            9,
            4
          ],
          [
            9,
            5
          ],
          [
            9,
            6
          ]
        ]
      },
      {
        "word": "OCTOPUS",
        "cells": [
          [
            5,
            8
          ],
          [
            5,
            7
          ],
          [
            5,
            6
          ],
          [
            5,
            5
          ],
          [
            5,
            4
          ],
          [
            5,
            3
          ],
          [
            5,
            2
          ]
        ]
      },
      {
        "word": "SHARK",
        "cells": [
          [
            1,
            5
          ],
          [
            1,
            4
          ],
          [
            1,
            3
          ],
          [
            1,
            2
          ],
          [
            1,
            1
          ]
        ]
      },
      {
        "word": "TURTLE",
        "cells": [
          [
            7,
            5
          ],
          [
            7,
            4
          ],
          [
            7,
            3
          ],
          [
            7,
            2
          ],
          [
            7,
            1
          ],
          [
            7,
            0
          ]
        ]
      }
    ]
  },
  {
    "id": 66,
    "theme": "Jungle Plus",
    "timeLimit": 0,
    "attempts": 0,
    "words": [
      {
        "word": "PANTHER",
        "clue": "Black cat"
      },
      {
        "word": "GORILLA",
        "clue": "Great ape"
      },
      {
        "word": "TOUCAN",
        "clue": "Big beak bird"
      },
      {
        "word": "JAGUAR",
        "clue": "Spotted cat"
      },
      {
        "word": "BAMBOO",
        "clue": "Tall grass"
      },
      {
        "word": "CANOPY",
        "clue": "Tree top layer"
      }
    ],
    "grid": [
      "JWPUBFOWTR",
      "EUKSFOREAR",
      "CUYZBETULA",
      "QOUMHPFQLU",
      "CQATMSERIG",
      "TBNSBNRKRA",
      "NAISCEFAOJ",
      "PADCQKEGGO",
      "TYPONACFVN",
      "YCGRNACUOT"
    ],
    "placements": [
      {
        "word": "PANTHER",
        "cells": [
          [
            7,
            0
          ],
          [
            6,
            1
          ],
          [
            5,
            2
          ],
          [
            4,
            3
          ],
          [
            3,
            4
          ],
          [
            2,
            5
          ],
          [
            1,
            6
          ]
        ]
      },
      {
        "word": "GORILLA",
        "cells": [
          [
            7,
            8
          ],
          [
            6,
            8
          ],
          [
            5,
            8
          ],
          [
            4,
            8
          ],
          [
            3,
            8
          ],
          [
            2,
            8
          ],
          [
            1,
            8
          ]
        ]
      },
      {
        "word": "TOUCAN",
        "cells": [
          [
            9,
            9
          ],
          [
            9,
            8
          ],
          [
            9,
            7
          ],
          [
            9,
            6
          ],
          [
            9,
            5
          ],
          [
            9,
            4
          ]
        ]
      },
      {
        "word": "JAGUAR",
        "cells": [
          [
            6,
            9
          ],
          [
            5,
            9
          ],
          [
            4,
            9
          ],
          [
            3,
            9
          ],
          [
            2,
            9
          ],
          [
            1,
            9
          ]
        ]
      },
      {
        "word": "BAMBOO",
        "cells": [
          [
            5,
            1
          ],
          [
            4,
            2
          ],
          [
            3,
            3
          ],
          [
            2,
            4
          ],
          [
            1,
            5
          ],
          [
            0,
            6
          ]
        ]
      },
      {
        "word": "CANOPY",
        "cells": [
          [
            8,
            6
          ],
          [
            8,
            5
          ],
          [
            8,
            4
          ],
          [
            8,
            3
          ],
          [
            8,
            2
          ],
          [
            8,
            1
          ]
        ]
      }
    ]
  },
  {
    "id": 67,
    "theme": "Farm Life",
    "timeLimit": 0,
    "attempts": 0,
    "words": [
      {
        "word": "HARVEST",
        "clue": "Gather crops"
      },
      {
        "word": "TRACTOR",
        "clue": "Farm machine"
      },
      {
        "word": "BARN",
        "clue": "Farm building"
      },
      {
        "word": "CATTLE",
        "clue": "Farm animals"
      },
      {
        "word": "ORCHARD",
        "clue": "Fruit trees"
      },
      {
        "word": "PASTURE",
        "clue": "Grazing field"
      }
    ],
    "grid": [
      "DCYFQCHQCR",
      "RABVNFAQAK",
      "ABOFHLGCTY",
      "HUTSJCSPTB",
      "CTSEVRAHLZ",
      "RWNYZSBWEN",
      "OFSGTCUJJK",
      "VOAUZYNVZI",
      "GFROTCARTY",
      "NEGNRABHSF"
    ],
    "placements": [
      {
        "word": "HARVEST",
        "cells": [
          [
            4,
            7
          ],
          [
            4,
            6
          ],
          [
            4,
            5
          ],
          [
            4,
            4
          ],
          [
            4,
            3
          ],
          [
            4,
            2
          ],
          [
            4,
            1
          ]
        ]
      },
      {
        "word": "TRACTOR",
        "cells": [
          [
            8,
            8
          ],
          [
            8,
            7
          ],
          [
            8,
            6
          ],
          [
            8,
            5
          ],
          [
            8,
            4
          ],
          [
            8,
            3
          ],
          [
            8,
            2
          ]
        ]
      },
      {
        "word": "BARN",
        "cells": [
          [
            9,
            6
          ],
          [
            9,
            5
          ],
          [
            9,
            4
          ],
          [
            9,
            3
          ]
        ]
      },
      {
        "word": "CATTLE",
        "cells": [
          [
            0,
            8
          ],
          [
            1,
            8
          ],
          [
            2,
            8
          ],
          [
            3,
            8
          ],
          [
            4,
            8
          ],
          [
            5,
            8
          ]
        ]
      },
      {
        "word": "ORCHARD",
        "cells": [
          [
            6,
            0
          ],
          [
            5,
            0
          ],
          [
            4,
            0
          ],
          [
            3,
            0
          ],
          [
            2,
            0
          ],
          [
            1,
            0
          ],
          [
            0,
            0
          ]
        ]
      },
      {
        "word": "PASTURE",
        "cells": [
          [
            3,
            7
          ],
          [
            4,
            6
          ],
          [
            5,
            5
          ],
          [
            6,
            4
          ],
          [
            7,
            3
          ],
          [
            8,
            2
          ],
          [
            9,
            1
          ]
        ]
      }
    ]
  },
  {
    "id": 68,
    "theme": "Workshop",
    "timeLimit": 0,
    "attempts": 0,
    "words": [
      {
        "word": "CHISEL",
        "clue": "Carving tool"
      },
      {
        "word": "MALLET",
        "clue": "Soft hammer"
      },
      {
        "word": "CLAMP",
        "clue": "Holds tight"
      },
      {
        "word": "RULER",
        "clue": "Measures length"
      },
      {
        "word": "BRUSH",
        "clue": "Paint tool"
      },
      {
        "word": "NAILS",
        "clue": "Fasteners"
      }
    ],
    "grid": [
      "ADLHSURBRM",
      "HQXYKSARYU",
      "FTPJZORRAT",
      "KCTLSUSKIE",
      "CAHSGLOIDL",
      "LILIXOILGL",
      "ATXCSQQAIA",
      "MNLWSEMDNM",
      "PENTSBLYRQ",
      "GRELURBQOJ"
    ],
    "placements": [
      {
        "word": "CHISEL",
        "cells": [
          [
            3,
            1
          ],
          [
            4,
            2
          ],
          [
            5,
            3
          ],
          [
            6,
            4
          ],
          [
            7,
            5
          ],
          [
            8,
            6
          ]
        ]
      },
      {
        "word": "MALLET",
        "cells": [
          [
            7,
            9
          ],
          [
            6,
            9
          ],
          [
            5,
            9
          ],
          [
            4,
            9
          ],
          [
            3,
            9
          ],
          [
            2,
            9
          ]
        ]
      },
      {
        "word": "CLAMP",
        "cells": [
          [
            4,
            0
          ],
          [
            5,
            0
          ],
          [
            6,
            0
          ],
          [
            7,
            0
          ],
          [
            8,
            0
          ]
        ]
      },
      {
        "word": "RULER",
        "cells": [
          [
            9,
            5
          ],
          [
            9,
            4
          ],
          [
            9,
            3
          ],
          [
            9,
            2
          ],
          [
            9,
            1
          ]
        ]
      },
      {
        "word": "BRUSH",
        "cells": [
          [
            0,
            7
          ],
          [
            0,
            6
          ],
          [
            0,
            5
          ],
          [
            0,
            4
          ],
          [
            0,
            3
          ]
        ]
      },
      {
        "word": "NAILS",
        "cells": [
          [
            7,
            8
          ],
          [
            6,
            7
          ],
          [
            5,
            6
          ],
          [
            4,
            5
          ],
          [
            3,
            4
          ]
        ]
      }
    ]
  },
  {
    "id": 69,
    "theme": "Hospital",
    "timeLimit": 0,
    "attempts": 0,
    "words": [
      {
        "word": "DOCTOR",
        "clue": "Medical expert"
      },
      {
        "word": "NURSE",
        "clue": "Care giver"
      },
      {
        "word": "PATIENT",
        "clue": "Person treated"
      },
      {
        "word": "TABLET",
        "clue": "Medicine form"
      },
      {
        "word": "BANDAGE",
        "clue": "Wound cover"
      },
      {
        "word": "CLINIC",
        "clue": "Health center"
      }
    ],
    "grid": [
      "BDDQGNRHLM",
      "FPVRUCUOLD",
      "OWPPAYMRSI",
      "YBCLINICSL",
      "HROTCODCZE",
      "IEATELBATW",
      "ZLQNIMJDFY",
      "XLPATIENTG",
      "AGILUSPKDP",
      "EGADNABJEL"
    ],
    "placements": [
      {
        "word": "DOCTOR",
        "cells": [
          [
            4,
            6
          ],
          [
            4,
            5
          ],
          [
            4,
            4
          ],
          [
            4,
            3
          ],
          [
            4,
            2
          ],
          [
            4,
            1
          ]
        ]
      },
      {
        "word": "NURSE",
        "cells": [
          [
            0,
            5
          ],
          [
            1,
            6
          ],
          [
            2,
            7
          ],
          [
            3,
            8
          ],
          [
            4,
            9
          ]
        ]
      },
      {
        "word": "PATIENT",
        "cells": [
          [
            7,
            2
          ],
          [
            7,
            3
          ],
          [
            7,
            4
          ],
          [
            7,
            5
          ],
          [
            7,
            6
          ],
          [
            7,
            7
          ],
          [
            7,
            8
          ]
        ]
      },
      {
        "word": "TABLET",
        "cells": [
          [
            5,
            8
          ],
          [
            5,
            7
          ],
          [
            5,
            6
          ],
          [
            5,
            5
          ],
          [
            5,
            4
          ],
          [
            5,
            3
          ]
        ]
      },
      {
        "word": "BANDAGE",
        "cells": [
          [
            9,
            6
          ],
          [
            9,
            5
          ],
          [
            9,
            4
          ],
          [
            9,
            3
          ],
          [
            9,
            2
          ],
          [
            9,
            1
          ],
          [
            9,
            0
          ]
        ]
      },
      {
        "word": "CLINIC",
        "cells": [
          [
            3,
            2
          ],
          [
            3,
            3
          ],
          [
            3,
            4
          ],
          [
            3,
            5
          ],
          [
            3,
            6
          ],
          [
            3,
            7
          ]
        ]
      }
    ]
  },
  {
    "id": 70,
    "theme": "Library",
    "timeLimit": 0,
    "attempts": 0,
    "words": [
      {
        "word": "AUTHOR",
        "clue": "Book writer"
      },
      {
        "word": "NOVEL",
        "clue": "Long fiction"
      },
      {
        "word": "SHELF",
        "clue": "Holds books"
      },
      {
        "word": "QUIET",
        "clue": "Library rule"
      },
      {
        "word": "STUDY",
        "clue": "Learn deeply"
      },
      {
        "word": "PAGES",
        "clue": "Book parts"
      }
    ],
    "grid": [
      "WBTYZSLNBA",
      "ONDNYDUTSK",
      "FNUOOFSCVQ",
      "MGGIMVRPWU",
      "UASROSEXWI",
      "ZUHDXYELBE",
      "MTEMVAEGYT",
      "XHLDJYJAAB",
      "EOFPBOMAKP",
      "QRNQZNXMOF"
    ],
    "placements": [
      {
        "word": "AUTHOR",
        "cells": [
          [
            4,
            1
          ],
          [
            5,
            1
          ],
          [
            6,
            1
          ],
          [
            7,
            1
          ],
          [
            8,
            1
          ],
          [
            9,
            1
          ]
        ]
      },
      {
        "word": "NOVEL",
        "cells": [
          [
            1,
            3
          ],
          [
            2,
            4
          ],
          [
            3,
            5
          ],
          [
            4,
            6
          ],
          [
            5,
            7
          ]
        ]
      },
      {
        "word": "SHELF",
        "cells": [
          [
            4,
            2
          ],
          [
            5,
            2
          ],
          [
            6,
            2
          ],
          [
            7,
            2
          ],
          [
            8,
            2
          ]
        ]
      },
      {
        "word": "QUIET",
        "cells": [
          [
            2,
            9
          ],
          [
            3,
            9
          ],
          [
            4,
            9
          ],
          [
            5,
            9
          ],
          [
            6,
            9
          ]
        ]
      },
      {
        "word": "STUDY",
        "cells": [
          [
            1,
            8
          ],
          [
            1,
            7
          ],
          [
            1,
            6
          ],
          [
            1,
            5
          ],
          [
            1,
            4
          ]
        ]
      },
      {
        "word": "PAGES",
        "cells": [
          [
            8,
            9
          ],
          [
            7,
            8
          ],
          [
            6,
            7
          ],
          [
            5,
            6
          ],
          [
            4,
            5
          ]
        ]
      }
    ]
  },
  {
    "id": 71,
    "theme": "Market",
    "timeLimit": 0,
    "attempts": 0,
    "words": [
      {
        "word": "VENDOR",
        "clue": "Seller"
      },
      {
        "word": "BASKET",
        "clue": "Carry items"
      },
      {
        "word": "PRICE",
        "clue": "Cost"
      },
      {
        "word": "FRESH",
        "clue": "Just picked"
      },
      {
        "word": "BARGAIN",
        "clue": "Good deal"
      },
      {
        "word": "MARKET",
        "clue": "Buying place"
      }
    ],
    "grid": [
      "ISBBOVJTFT",
      "IBACTRBDPE",
      "SGRMEOCDRK",
      "RRGZKDEHIS",
      "CFADRNYSCA",
      "KVIXAEAEEB",
      "YLNAMVLRVZ",
      "EJRSIAVFGI",
      "RMEYGYBWRU",
      "SPHWSAZFWG"
    ],
    "placements": [
      {
        "word": "VENDOR",
        "cells": [
          [
            6,
            5
          ],
          [
            5,
            5
          ],
          [
            4,
            5
          ],
          [
            3,
            5
          ],
          [
            2,
            5
          ],
          [
            1,
            5
          ]
        ]
      },
      {
        "word": "BASKET",
        "cells": [
          [
            5,
            9
          ],
          [
            4,
            9
          ],
          [
            3,
            9
          ],
          [
            2,
            9
          ],
          [
            1,
            9
          ],
          [
            0,
            9
          ]
        ]
      },
      {
        "word": "PRICE",
        "cells": [
          [
            1,
            8
          ],
          [
            2,
            8
          ],
          [
            3,
            8
          ],
          [
            4,
            8
          ],
          [
            5,
            8
          ]
        ]
      },
      {
        "word": "FRESH",
        "cells": [
          [
            7,
            7
          ],
          [
            6,
            7
          ],
          [
            5,
            7
          ],
          [
            4,
            7
          ],
          [
            3,
            7
          ]
        ]
      },
      {
        "word": "BARGAIN",
        "cells": [
          [
            0,
            2
          ],
          [
            1,
            2
          ],
          [
            2,
            2
          ],
          [
            3,
            2
          ],
          [
            4,
            2
          ],
          [
            5,
            2
          ],
          [
            6,
            2
          ]
        ]
      },
      {
        "word": "MARKET",
        "cells": [
          [
            6,
            4
          ],
          [
            5,
            4
          ],
          [
            4,
            4
          ],
          [
            3,
            4
          ],
          [
            2,
            4
          ],
          [
            1,
            4
          ]
        ]
      }
    ]
  },
  {
    "id": 72,
    "theme": "Harbor",
    "timeLimit": 0,
    "attempts": 0,
    "words": [
      {
        "word": "HARBOR",
        "clue": "Safe port"
      },
      {
        "word": "VESSEL",
        "clue": "Ship"
      },
      {
        "word": "CARGO",
        "clue": "Ship goods"
      },
      {
        "word": "DOCK",
        "clue": "Mooring place"
      },
      {
        "word": "SAILOR",
        "clue": "Ship worker"
      },
      {
        "word": "BEACON",
        "clue": "Guiding light"
      }
    ],
    "grid": [
      "RHBEACONHA",
      "XQOAKZAAKX",
      "SAILORRHBX",
      "ORNXXBDMNF",
      "PMVDOIORXX",
      "AOERNHCXOX",
      "ROSUQJKVGZ",
      "IJSAYHKPRV",
      "LCEBCUNPAL",
      "AELPKPLHCS"
    ],
    "placements": [
      {
        "word": "HARBOR",
        "cells": [
          [
            0,
            8
          ],
          [
            1,
            7
          ],
          [
            2,
            6
          ],
          [
            3,
            5
          ],
          [
            4,
            4
          ],
          [
            5,
            3
          ]
        ]
      },
      {
        "word": "VESSEL",
        "cells": [
          [
            4,
            2
          ],
          [
            5,
            2
          ],
          [
            6,
            2
          ],
          [
            7,
            2
          ],
          [
            8,
            2
          ],
          [
            9,
            2
          ]
        ]
      },
      {
        "word": "CARGO",
        "cells": [
          [
            9,
            8
          ],
          [
            8,
            8
          ],
          [
            7,
            8
          ],
          [
            6,
            8
          ],
          [
            5,
            8
          ]
        ]
      },
      {
        "word": "DOCK",
        "cells": [
          [
            3,
            6
          ],
          [
            4,
            6
          ],
          [
            5,
            6
          ],
          [
            6,
            6
          ]
        ]
      },
      {
        "word": "SAILOR",
        "cells": [
          [
            2,
            0
          ],
          [
            2,
            1
          ],
          [
            2,
            2
          ],
          [
            2,
            3
          ],
          [
            2,
            4
          ],
          [
            2,
            5
          ]
        ]
      },
      {
        "word": "BEACON",
        "cells": [
          [
            0,
            2
          ],
          [
            0,
            3
          ],
          [
            0,
            4
          ],
          [
            0,
            5
          ],
          [
            0,
            6
          ],
          [
            0,
            7
          ]
        ]
      }
    ]
  },
  {
    "id": 73,
    "theme": "Airport",
    "timeLimit": 0,
    "attempts": 0,
    "words": [
      {
        "word": "PILOT",
        "clue": "Flies plane"
      },
      {
        "word": "RUNWAY",
        "clue": "Plane road"
      },
      {
        "word": "TICKET",
        "clue": "Boarding pass"
      },
      {
        "word": "CABIN",
        "clue": "Plane interior"
      },
      {
        "word": "LUGGAGE",
        "clue": "Bags"
      },
      {
        "word": "FLIGHT",
        "clue": "Air trip"
      }
    ],
    "grid": [
      "MPNIBACCEX",
      "RTICKETCAU",
      "EORJWRZPVN",
      "UGNCUAYITC",
      "QRANTLVLHX",
      "RTWGOTKOGE",
      "LADEGVATIF",
      "YMTNVUTKLS",
      "WVLNCQLQFP",
      "YREBNSUZWQ"
    ],
    "placements": [
      {
        "word": "PILOT",
        "cells": [
          [
            2,
            7
          ],
          [
            3,
            7
          ],
          [
            4,
            7
          ],
          [
            5,
            7
          ],
          [
            6,
            7
          ]
        ]
      },
      {
        "word": "RUNWAY",
        "cells": [
          [
            2,
            5
          ],
          [
            3,
            4
          ],
          [
            4,
            3
          ],
          [
            5,
            2
          ],
          [
            6,
            1
          ],
          [
            7,
            0
          ]
        ]
      },
      {
        "word": "TICKET",
        "cells": [
          [
            1,
            1
          ],
          [
            1,
            2
          ],
          [
            1,
            3
          ],
          [
            1,
            4
          ],
          [
            1,
            5
          ],
          [
            1,
            6
          ]
        ]
      },
      {
        "word": "CABIN",
        "cells": [
          [
            0,
            6
          ],
          [
            0,
            5
          ],
          [
            0,
            4
          ],
          [
            0,
            3
          ],
          [
            0,
            2
          ]
        ]
      },
      {
        "word": "LUGGAGE",
        "cells": [
          [
            8,
            6
          ],
          [
            7,
            5
          ],
          [
            6,
            4
          ],
          [
            5,
            3
          ],
          [
            4,
            2
          ],
          [
            3,
            1
          ],
          [
            2,
            0
          ]
        ]
      },
      {
        "word": "FLIGHT",
        "cells": [
          [
            8,
            8
          ],
          [
            7,
            8
          ],
          [
            6,
            8
          ],
          [
            5,
            8
          ],
          [
            4,
            8
          ],
          [
            3,
            8
          ]
        ]
      }
    ]
  },
  {
    "id": 74,
    "theme": "Station",
    "timeLimit": 0,
    "attempts": 0,
    "words": [
      {
        "word": "TRAIN",
        "clue": "Rail vehicle"
      },
      {
        "word": "TRACK",
        "clue": "Rail path"
      },
      {
        "word": "DEPOT",
        "clue": "Station building"
      },
      {
        "word": "ENGINE",
        "clue": "Train power"
      },
      {
        "word": "SIGNAL",
        "clue": "Train sign"
      },
      {
        "word": "TUNNEL",
        "clue": "Underground path"
      }
    ],
    "grid": [
      "OQEZDHSTHL",
      "QPLDFIIFPD",
      "JFDNGTGGOJ",
      "EJBNOKJZCX",
      "EUAPCFOLSZ",
      "NLEACBVEEG",
      "IDRGZYDNPP",
      "GTMZOOQNUD",
      "NNIARTGUHK",
      "EZHJQIITFI"
    ],
    "placements": [
      {
        "word": "TRAIN",
        "cells": [
          [
            8,
            5
          ],
          [
            8,
            4
          ],
          [
            8,
            3
          ],
          [
            8,
            2
          ],
          [
            8,
            1
          ]
        ]
      },
      {
        "word": "TRACK",
        "cells": [
          [
            7,
            1
          ],
          [
            6,
            2
          ],
          [
            5,
            3
          ],
          [
            4,
            4
          ],
          [
            3,
            5
          ]
        ]
      },
      {
        "word": "DEPOT",
        "cells": [
          [
            6,
            1
          ],
          [
            5,
            2
          ],
          [
            4,
            3
          ],
          [
            3,
            4
          ],
          [
            2,
            5
          ]
        ]
      },
      {
        "word": "ENGINE",
        "cells": [
          [
            9,
            0
          ],
          [
            8,
            0
          ],
          [
            7,
            0
          ],
          [
            6,
            0
          ],
          [
            5,
            0
          ],
          [
            4,
            0
          ]
        ]
      },
      {
        "word": "SIGNAL",
        "cells": [
          [
            0,
            6
          ],
          [
            1,
            5
          ],
          [
            2,
            4
          ],
          [
            3,
            3
          ],
          [
            4,
            2
          ],
          [
            5,
            1
          ]
        ]
      },
      {
        "word": "TUNNEL",
        "cells": [
          [
            9,
            7
          ],
          [
            8,
            7
          ],
          [
            7,
            7
          ],
          [
            6,
            7
          ],
          [
            5,
            7
          ],
          [
            4,
            7
          ]
        ]
      }
    ]
  },
  {
    "id": 75,
    "theme": "Volcano",
    "timeLimit": 0,
    "attempts": 0,
    "words": [
      {
        "word": "MAGMA",
        "clue": "Molten rock"
      },
      {
        "word": "LAVA",
        "clue": "Surface magma"
      },
      {
        "word": "CRATER",
        "clue": "Volcano opening"
      },
      {
        "word": "SMOKE",
        "clue": "Rising cloud"
      },
      {
        "word": "ERUPT",
        "clue": "Explode out"
      },
      {
        "word": "ASHES",
        "clue": "Volcano dust"
      }
    ],
    "grid": [
      "FKZLNTERUN",
      "UWBMEIRFCC",
      "RFPVDVUJRG",
      "XSYMZYPAVS",
      "LHEAFQTLOM",
      "VMGGMEAHAO",
      "PLYMRVZBKK",
      "MLEAALHRFE",
      "SVSEHSAAFX",
      "EVSDKAKPTJ"
    ],
    "placements": [
      {
        "word": "MAGMA",
        "cells": [
          [
            3,
            3
          ],
          [
            4,
            3
          ],
          [
            5,
            3
          ],
          [
            6,
            3
          ],
          [
            7,
            3
          ]
        ]
      },
      {
        "word": "LAVA",
        "cells": [
          [
            4,
            7
          ],
          [
            5,
            6
          ],
          [
            6,
            5
          ],
          [
            7,
            4
          ]
        ]
      },
      {
        "word": "CRATER",
        "cells": [
          [
            1,
            9
          ],
          [
            2,
            8
          ],
          [
            3,
            7
          ],
          [
            4,
            6
          ],
          [
            5,
            5
          ],
          [
            6,
            4
          ]
        ]
      },
      {
        "word": "SMOKE",
        "cells": [
          [
            3,
            9
          ],
          [
            4,
            9
          ],
          [
            5,
            9
          ],
          [
            6,
            9
          ],
          [
            7,
            9
          ]
        ]
      },
      {
        "word": "ERUPT",
        "cells": [
          [
            0,
            6
          ],
          [
            1,
            6
          ],
          [
            2,
            6
          ],
          [
            3,
            6
          ],
          [
            4,
            6
          ]
        ]
      },
      {
        "word": "ASHES",
        "cells": [
          [
            8,
            6
          ],
          [
            8,
            5
          ],
          [
            8,
            4
          ],
          [
            8,
            3
          ],
          [
            8,
            2
          ]
        ]
      }
    ]
  },
  {
    "id": 76,
    "theme": "Storm",
    "timeLimit": 0,
    "attempts": 0,
    "words": [
      {
        "word": "THUNDER",
        "clue": "Loud boom"
      },
      {
        "word": "LIGHTNING",
        "clue": "Sky flash"
      },
      {
        "word": "BREEZE",
        "clue": "Light wind"
      },
      {
        "word": "TORNADO",
        "clue": "Spinning wind"
      },
      {
        "word": "DELUGE",
        "clue": "Heavy rain"
      },
      {
        "word": "RUMBLE",
        "clue": "Low sound"
      }
    ],
    "grid": [
      "CAYCEAGORT",
      "MFNELWJDUS",
      "RUJZIUWAMP",
      "PXTEGMWNBT",
      "YEHEHEHRLF",
      "LGURTUBOEM",
      "VUNBNBYTWQ",
      "YLDVIGXVEX",
      "BEELNSSGYH",
      "CDRLGAWYJO"
    ],
    "placements": [
      {
        "word": "THUNDER",
        "cells": [
          [
            3,
            2
          ],
          [
            4,
            2
          ],
          [
            5,
            2
          ],
          [
            6,
            2
          ],
          [
            7,
            2
          ],
          [
            8,
            2
          ],
          [
            9,
            2
          ]
        ]
      },
      {
        "word": "LIGHTNING",
        "cells": [
          [
            1,
            4
          ],
          [
            2,
            4
          ],
          [
            3,
            4
          ],
          [
            4,
            4
          ],
          [
            5,
            4
          ],
          [
            6,
            4
          ],
          [
            7,
            4
          ],
          [
            8,
            4
          ],
          [
            9,
            4
          ]
        ]
      },
      {
        "word": "BREEZE",
        "cells": [
          [
            6,
            3
          ],
          [
            5,
            3
          ],
          [
            4,
            3
          ],
          [
            3,
            3
          ],
          [
            2,
            3
          ],
          [
            1,
            3
          ]
        ]
      },
      {
        "word": "TORNADO",
        "cells": [
          [
            6,
            7
          ],
          [
            5,
            7
          ],
          [
            4,
            7
          ],
          [
            3,
            7
          ],
          [
            2,
            7
          ],
          [
            1,
            7
          ],
          [
            0,
            7
          ]
        ]
      },
      {
        "word": "DELUGE",
        "cells": [
          [
            9,
            1
          ],
          [
            8,
            1
          ],
          [
            7,
            1
          ],
          [
            6,
            1
          ],
          [
            5,
            1
          ],
          [
            4,
            1
          ]
        ]
      },
      {
        "word": "RUMBLE",
        "cells": [
          [
            0,
            8
          ],
          [
            1,
            8
          ],
          [
            2,
            8
          ],
          [
            3,
            8
          ],
          [
            4,
            8
          ],
          [
            5,
            8
          ]
        ]
      }
    ]
  },
  {
    "id": 77,
    "theme": "Rainbow",
    "timeLimit": 0,
    "attempts": 0,
    "words": [
      {
        "word": "VIOLET",
        "clue": "Purple color"
      },
      {
        "word": "INDIGO",
        "clue": "Deep blue"
      },
      {
        "word": "YELLOW",
        "clue": "Sun color"
      },
      {
        "word": "ORANGE",
        "clue": "Citrus color"
      },
      {
        "word": "GREEN",
        "clue": "Grass color"
      },
      {
        "word": "SILVER",
        "clue": "Shiny gray"
      }
    ],
    "grid": [
      "VHASSXSHMR",
      "HAVXYPZKRX",
      "ZEGNAROCII",
      "MTISILVERT",
      "HYNAMZUWEC",
      "EEDBYQXLGX",
      "RLIALZORKM",
      "JLGHNIESTS",
      "LOOEVEPVGD",
      "SWZTNYFREY"
    ],
    "placements": [
      {
        "word": "VIOLET",
        "cells": [
          [
            8,
            4
          ],
          [
            7,
            5
          ],
          [
            6,
            6
          ],
          [
            5,
            7
          ],
          [
            4,
            8
          ],
          [
            3,
            9
          ]
        ]
      },
      {
        "word": "INDIGO",
        "cells": [
          [
            3,
            2
          ],
          [
            4,
            2
          ],
          [
            5,
            2
          ],
          [
            6,
            2
          ],
          [
            7,
            2
          ],
          [
            8,
            2
          ]
        ]
      },
      {
        "word": "YELLOW",
        "cells": [
          [
            4,
            1
          ],
          [
            5,
            1
          ],
          [
            6,
            1
          ],
          [
            7,
            1
          ],
          [
            8,
            1
          ],
          [
            9,
            1
          ]
        ]
      },
      {
        "word": "ORANGE",
        "cells": [
          [
            2,
            6
          ],
          [
            2,
            5
          ],
          [
            2,
            4
          ],
          [
            2,
            3
          ],
          [
            2,
            2
          ],
          [
            2,
            1
          ]
        ]
      },
      {
        "word": "GREEN",
        "cells": [
          [
            5,
            8
          ],
          [
            6,
            7
          ],
          [
            7,
            6
          ],
          [
            8,
            5
          ],
          [
            9,
            4
          ]
        ]
      },
      {
        "word": "SILVER",
        "cells": [
          [
            3,
            3
          ],
          [
            3,
            4
          ],
          [
            3,
            5
          ],
          [
            3,
            6
          ],
          [
            3,
            7
          ],
          [
            3,
            8
          ]
        ]
      }
    ]
  },
  {
    "id": 78,
    "theme": "Gems",
    "timeLimit": 0,
    "attempts": 0,
    "words": [
      {
        "word": "DIAMOND",
        "clue": "Hardest gem"
      },
      {
        "word": "RUBY",
        "clue": "Red gem"
      },
      {
        "word": "PEARL",
        "clue": "Ocean gem"
      },
      {
        "word": "TOPAZ",
        "clue": "Yellow gem"
      },
      {
        "word": "AMBER",
        "clue": "Fossil gem"
      },
      {
        "word": "OPAL",
        "clue": "Colorful gem"
      }
    ],
    "grid": [
      "CMEYBURYYT",
      "ZIBXUPODOM",
      "OCRUHCNPDI",
      "PRDMSOAPBC",
      "AHOIMZAEYW",
      "LQKAUXFAVP",
      "HUIZMCWRTT",
      "YDSZLBLLFY",
      "VCGBHZETWQ",
      "JFYFPWRRGH"
    ],
    "placements": [
      {
        "word": "DIAMOND",
        "cells": [
          [
            7,
            1
          ],
          [
            6,
            2
          ],
          [
            5,
            3
          ],
          [
            4,
            4
          ],
          [
            3,
            5
          ],
          [
            2,
            6
          ],
          [
            1,
            7
          ]
        ]
      },
      {
        "word": "RUBY",
        "cells": [
          [
            0,
            6
          ],
          [
            0,
            5
          ],
          [
            0,
            4
          ],
          [
            0,
            3
          ]
        ]
      },
      {
        "word": "PEARL",
        "cells": [
          [
            3,
            7
          ],
          [
            4,
            7
          ],
          [
            5,
            7
          ],
          [
            6,
            7
          ],
          [
            7,
            7
          ]
        ]
      },
      {
        "word": "TOPAZ",
        "cells": [
          [
            0,
            9
          ],
          [
            1,
            8
          ],
          [
            2,
            7
          ],
          [
            3,
            6
          ],
          [
            4,
            5
          ]
        ]
      },
      {
        "word": "AMBER",
        "cells": [
          [
            5,
            3
          ],
          [
            6,
            4
          ],
          [
            7,
            5
          ],
          [
            8,
            6
          ],
          [
            9,
            7
          ]
        ]
      },
      {
        "word": "OPAL",
        "cells": [
          [
            2,
            0
          ],
          [
            3,
            0
          ],
          [
            4,
            0
          ],
          [
            5,
            0
          ]
        ]
      }
    ]
  },
  {
    "id": 79,
    "theme": "Metals",
    "timeLimit": 0,
    "attempts": 0,
    "words": [
      {
        "word": "COPPER",
        "clue": "Reddish metal"
      },
      {
        "word": "SILVER",
        "clue": "Shiny metal"
      },
      {
        "word": "BRONZE",
        "clue": "Alloy metal"
      },
      {
        "word": "NICKEL",
        "clue": "Coin metal"
      },
      {
        "word": "COBALT",
        "clue": "Blue metal"
      },
      {
        "word": "STEEL",
        "clue": "Strong alloy"
      }
    ],
    "grid": [
      "CCBRONZEGR",
      "OYHGQPWVTT",
      "BRJWXJBTIS",
      "AEYCNICKEL",
      "LVIPOSONXL",
      "TLWKZBLQYL",
      "NICOPPERZK",
      "FSYEPURMQH",
      "WLOSUEEREW",
      "MMAMLEETSG"
    ],
    "placements": [
      {
        "word": "COPPER",
        "cells": [
          [
            6,
            2
          ],
          [
            6,
            3
          ],
          [
            6,
            4
          ],
          [
            6,
            5
          ],
          [
            6,
            6
          ],
          [
            6,
            7
          ]
        ]
      },
      {
        "word": "SILVER",
        "cells": [
          [
            7,
            1
          ],
          [
            6,
            1
          ],
          [
            5,
            1
          ],
          [
            4,
            1
          ],
          [
            3,
            1
          ],
          [
            2,
            1
          ]
        ]
      },
      {
        "word": "BRONZE",
        "cells": [
          [
            0,
            2
          ],
          [
            0,
            3
          ],
          [
            0,
            4
          ],
          [
            0,
            5
          ],
          [
            0,
            6
          ],
          [
            0,
            7
          ]
        ]
      },
      {
        "word": "NICKEL",
        "cells": [
          [
            3,
            4
          ],
          [
            3,
            5
          ],
          [
            3,
            6
          ],
          [
            3,
            7
          ],
          [
            3,
            8
          ],
          [
            3,
            9
          ]
        ]
      },
      {
        "word": "COBALT",
        "cells": [
          [
            0,
            0
          ],
          [
            1,
            0
          ],
          [
            2,
            0
          ],
          [
            3,
            0
          ],
          [
            4,
            0
          ],
          [
            5,
            0
          ]
        ]
      },
      {
        "word": "STEEL",
        "cells": [
          [
            9,
            8
          ],
          [
            9,
            7
          ],
          [
            9,
            6
          ],
          [
            9,
            5
          ],
          [
            9,
            4
          ]
        ]
      }
    ]
  },
  {
    "id": 80,
    "theme": "Fabric",
    "timeLimit": 0,
    "attempts": 0,
    "words": [
      {
        "word": "COTTON",
        "clue": "Soft fabric"
      },
      {
        "word": "DENIM",
        "clue": "Jeans fabric"
      },
      {
        "word": "LINEN",
        "clue": "Light fabric"
      },
      {
        "word": "SATIN",
        "clue": "Shiny fabric"
      },
      {
        "word": "VELVET",
        "clue": "Soft plush"
      },
      {
        "word": "WOOL",
        "clue": "Warm fabric"
      }
    ],
    "grid": [
      "YAUNWNQJND",
      "SQNOOQEIUX",
      "WGPOCTTNOB",
      "SKPQDATTIR",
      "JAUMSLWOTL",
      "WRJIKEOECR",
      "EBENKPOVQY",
      "DLZEINLUYD",
      "GFADZDNOFM",
      "WSSOTEVLEV"
    ],
    "placements": [
      {
        "word": "COTTON",
        "cells": [
          [
            5,
            8
          ],
          [
            4,
            7
          ],
          [
            3,
            6
          ],
          [
            2,
            5
          ],
          [
            1,
            4
          ],
          [
            0,
            3
          ]
        ]
      },
      {
        "word": "DENIM",
        "cells": [
          [
            8,
            3
          ],
          [
            7,
            3
          ],
          [
            6,
            3
          ],
          [
            5,
            3
          ],
          [
            4,
            3
          ]
        ]
      },
      {
        "word": "LINEN",
        "cells": [
          [
            4,
            9
          ],
          [
            3,
            8
          ],
          [
            2,
            7
          ],
          [
            1,
            6
          ],
          [
            0,
            5
          ]
        ]
      },
      {
        "word": "SATIN",
        "cells": [
          [
            4,
            4
          ],
          [
            3,
            5
          ],
          [
            2,
            6
          ],
          [
            1,
            7
          ],
          [
            0,
            8
          ]
        ]
      },
      {
        "word": "VELVET",
        "cells": [
          [
            9,
            9
          ],
          [
            9,
            8
          ],
          [
            9,
            7
          ],
          [
            9,
            6
          ],
          [
            9,
            5
          ],
          [
            9,
            4
          ]
        ]
      },
      {
        "word": "WOOL",
        "cells": [
          [
            4,
            6
          ],
          [
            5,
            6
          ],
          [
            6,
            6
          ],
          [
            7,
            6
          ]
        ]
      }
    ]
  },
  {
    "id": 81,
    "theme": "Astronomy",
    "timeLimit": 0,
    "attempts": 0,
    "words": [
      {
        "word": "GALAXY",
        "clue": "Star system"
      },
      {
        "word": "NEBULA",
        "clue": "Space cloud"
      },
      {
        "word": "COSMOS",
        "clue": "The universe"
      },
      {
        "word": "QUASAR",
        "clue": "Bright object"
      },
      {
        "word": "ZENITH",
        "clue": "Highest point"
      },
      {
        "word": "METEOR",
        "clue": "Shooting star"
      }
    ],
    "grid": [
      "WMGECWGHJD",
      "GHBAXBODZN",
      "SONGLBLGSP",
      "OLYEHAIUYF",
      "MSIHBFXQWA",
      "SLHPLUUYTB",
      "OHHPGALPSI",
      "CKNXSUTAQF",
      "ZTMAHTINEZ",
      "SKROETEMWG"
    ],
    "placements": [
      {
        "word": "GALAXY",
        "cells": [
          [
            0,
            2
          ],
          [
            1,
            3
          ],
          [
            2,
            4
          ],
          [
            3,
            5
          ],
          [
            4,
            6
          ],
          [
            5,
            7
          ]
        ]
      },
      {
        "word": "NEBULA",
        "cells": [
          [
            2,
            2
          ],
          [
            3,
            3
          ],
          [
            4,
            4
          ],
          [
            5,
            5
          ],
          [
            6,
            6
          ],
          [
            7,
            7
          ]
        ]
      },
      {
        "word": "COSMOS",
        "cells": [
          [
            7,
            0
          ],
          [
            6,
            0
          ],
          [
            5,
            0
          ],
          [
            4,
            0
          ],
          [
            3,
            0
          ],
          [
            2,
            0
          ]
        ]
      },
      {
        "word": "QUASAR",
        "cells": [
          [
            4,
            7
          ],
          [
            5,
            6
          ],
          [
            6,
            5
          ],
          [
            7,
            4
          ],
          [
            8,
            3
          ],
          [
            9,
            2
          ]
        ]
      },
      {
        "word": "ZENITH",
        "cells": [
          [
            8,
            9
          ],
          [
            8,
            8
          ],
          [
            8,
            7
          ],
          [
            8,
            6
          ],
          [
            8,
            5
          ],
          [
            8,
            4
          ]
        ]
      },
      {
        "word": "METEOR",
        "cells": [
          [
            9,
            7
          ],
          [
            9,
            6
          ],
          [
            9,
            5
          ],
          [
            9,
            4
          ],
          [
            9,
            3
          ],
          [
            9,
            2
          ]
        ]
      }
    ]
  },
  {
    "id": 82,
    "theme": "Geography",
    "timeLimit": 0,
    "attempts": 0,
    "words": [
      {
        "word": "CANYON",
        "clue": "Deep valley"
      },
      {
        "word": "ISLAND",
        "clue": "Land in water"
      },
      {
        "word": "TUNDRA",
        "clue": "Cold plain"
      },
      {
        "word": "DESERT",
        "clue": "Dry land"
      },
      {
        "word": "FOREST",
        "clue": "Tree land"
      },
      {
        "word": "LAGOON",
        "clue": "Shallow water"
      }
    ],
    "grid": [
      "UZJQQBPBOK",
      "NARDNUTWNR",
      "KOQGEGVHLT",
      "DNALSIZCZV",
      "TSEROFVXNP",
      "BDUULVCUQK",
      "DESERTQTJN",
      "AYHYGXOVIS",
      "WKGNOYNACT",
      "CLAGOONDLG"
    ],
    "placements": [
      {
        "word": "CANYON",
        "cells": [
          [
            8,
            8
          ],
          [
            8,
            7
          ],
          [
            8,
            6
          ],
          [
            8,
            5
          ],
          [
            8,
            4
          ],
          [
            8,
            3
          ]
        ]
      },
      {
        "word": "ISLAND",
        "cells": [
          [
            3,
            5
          ],
          [
            3,
            4
          ],
          [
            3,
            3
          ],
          [
            3,
            2
          ],
          [
            3,
            1
          ],
          [
            3,
            0
          ]
        ]
      },
      {
        "word": "TUNDRA",
        "cells": [
          [
            1,
            6
          ],
          [
            1,
            5
          ],
          [
            1,
            4
          ],
          [
            1,
            3
          ],
          [
            1,
            2
          ],
          [
            1,
            1
          ]
        ]
      },
      {
        "word": "DESERT",
        "cells": [
          [
            6,
            0
          ],
          [
            6,
            1
          ],
          [
            6,
            2
          ],
          [
            6,
            3
          ],
          [
            6,
            4
          ],
          [
            6,
            5
          ]
        ]
      },
      {
        "word": "FOREST",
        "cells": [
          [
            4,
            5
          ],
          [
            4,
            4
          ],
          [
            4,
            3
          ],
          [
            4,
            2
          ],
          [
            4,
            1
          ],
          [
            4,
            0
          ]
        ]
      },
      {
        "word": "LAGOON",
        "cells": [
          [
            9,
            1
          ],
          [
            9,
            2
          ],
          [
            9,
            3
          ],
          [
            9,
            4
          ],
          [
            9,
            5
          ],
          [
            9,
            6
          ]
        ]
      }
    ]
  },
  {
    "id": 83,
    "theme": "Architecture",
    "timeLimit": 0,
    "attempts": 0,
    "words": [
      {
        "word": "COLUMN",
        "clue": "Support pillar"
      },
      {
        "word": "ARCHES",
        "clue": "Curved structure"
      },
      {
        "word": "DOME",
        "clue": "Round roof"
      },
      {
        "word": "FACADE",
        "clue": "Building front"
      },
      {
        "word": "TURRET",
        "clue": "Small tower"
      },
      {
        "word": "PILLAR",
        "clue": "Upright support"
      }
    ],
    "grid": [
      "BWDJIWAYKW",
      "SEHCRALVVJ",
      "DXNLTHKWWO",
      "RCHMPUAMDT",
      "AEVOURRUDU",
      "LHEMVLERVU",
      "LLGFJFOBEN",
      "IFACADECIT",
      "PEVUMXSYHA",
      "FYKEIEMODL"
    ],
    "placements": [
      {
        "word": "COLUMN",
        "cells": [
          [
            7,
            7
          ],
          [
            6,
            6
          ],
          [
            5,
            5
          ],
          [
            4,
            4
          ],
          [
            3,
            3
          ],
          [
            2,
            2
          ]
        ]
      },
      {
        "word": "ARCHES",
        "cells": [
          [
            1,
            5
          ],
          [
            1,
            4
          ],
          [
            1,
            3
          ],
          [
            1,
            2
          ],
          [
            1,
            1
          ],
          [
            1,
            0
          ]
        ]
      },
      {
        "word": "DOME",
        "cells": [
          [
            9,
            8
          ],
          [
            9,
            7
          ],
          [
            9,
            6
          ],
          [
            9,
            5
          ]
        ]
      },
      {
        "word": "FACADE",
        "cells": [
          [
            7,
            1
          ],
          [
            7,
            2
          ],
          [
            7,
            3
          ],
          [
            7,
            4
          ],
          [
            7,
            5
          ],
          [
            7,
            6
          ]
        ]
      },
      {
        "word": "TURRET",
        "cells": [
          [
            2,
            4
          ],
          [
            3,
            5
          ],
          [
            4,
            6
          ],
          [
            5,
            7
          ],
          [
            6,
            8
          ],
          [
            7,
            9
          ]
        ]
      },
      {
        "word": "PILLAR",
        "cells": [
          [
            8,
            0
          ],
          [
            7,
            0
          ],
          [
            6,
            0
          ],
          [
            5,
            0
          ],
          [
            4,
            0
          ],
          [
            3,
            0
          ]
        ]
      }
    ]
  },
  {
    "id": 84,
    "theme": "Inventions",
    "timeLimit": 0,
    "attempts": 0,
    "words": [
      {
        "word": "ENGINE",
        "clue": "Power machine"
      },
      {
        "word": "COMPASS",
        "clue": "Direction tool"
      },
      {
        "word": "CAMERA",
        "clue": "Image device"
      },
      {
        "word": "ROCKET",
        "clue": "Space vehicle"
      },
      {
        "word": "RADIO",
        "clue": "Sound device"
      },
      {
        "word": "WHEEL",
        "clue": "Rolling invention"
      }
    ],
    "grid": [
      "AWABROCKET",
      "RILSHLLNXD",
      "ELGTSNWQQO",
      "MEEOZAGEGL",
      "AEXNKJPPUG",
      "CHPBGYEMZK",
      "HWXBTIRJOY",
      "NZYXWTNDWC",
      "HSCFXWXEVK",
      "DRADIOOEVQ"
    ],
    "placements": [
      {
        "word": "ENGINE",
        "cells": [
          [
            3,
            2
          ],
          [
            4,
            3
          ],
          [
            5,
            4
          ],
          [
            6,
            5
          ],
          [
            7,
            6
          ],
          [
            8,
            7
          ]
        ]
      },
      {
        "word": "COMPASS",
        "cells": [
          [
            7,
            9
          ],
          [
            6,
            8
          ],
          [
            5,
            7
          ],
          [
            4,
            6
          ],
          [
            3,
            5
          ],
          [
            2,
            4
          ],
          [
            1,
            3
          ]
        ]
      },
      {
        "word": "CAMERA",
        "cells": [
          [
            5,
            0
          ],
          [
            4,
            0
          ],
          [
            3,
            0
          ],
          [
            2,
            0
          ],
          [
            1,
            0
          ],
          [
            0,
            0
          ]
        ]
      },
      {
        "word": "ROCKET",
        "cells": [
          [
            0,
            4
          ],
          [
            0,
            5
          ],
          [
            0,
            6
          ],
          [
            0,
            7
          ],
          [
            0,
            8
          ],
          [
            0,
            9
          ]
        ]
      },
      {
        "word": "RADIO",
        "cells": [
          [
            9,
            1
          ],
          [
            9,
            2
          ],
          [
            9,
            3
          ],
          [
            9,
            4
          ],
          [
            9,
            5
          ]
        ]
      },
      {
        "word": "WHEEL",
        "cells": [
          [
            6,
            1
          ],
          [
            5,
            1
          ],
          [
            4,
            1
          ],
          [
            3,
            1
          ],
          [
            2,
            1
          ]
        ]
      }
    ]
  },
  {
    "id": 85,
    "theme": "Computing",
    "timeLimit": 0,
    "attempts": 0,
    "words": [
      {
        "word": "PIXEL",
        "clue": "Screen dot"
      },
      {
        "word": "MOUSE",
        "clue": "Computer device"
      },
      {
        "word": "CLOUD",
        "clue": "Online storage"
      },
      {
        "word": "ROUTER",
        "clue": "Network device"
      },
      {
        "word": "SERVER",
        "clue": "Host computer"
      },
      {
        "word": "BACKUP",
        "clue": "Copy data"
      }
    ],
    "grid": [
      "PKXXRJPTIL",
      "UQEPQJWDLC",
      "KISERVERGR",
      "CMSMOUSEDO",
      "AACGIYTMRU",
      "BWLLSPNXNT",
      "DGOZAUIVNE",
      "ILUDCZXXNR",
      "ETDEHTUKEF",
      "NIXWZYGXVL"
    ],
    "placements": [
      {
        "word": "PIXEL",
        "cells": [
          [
            5,
            5
          ],
          [
            6,
            6
          ],
          [
            7,
            7
          ],
          [
            8,
            8
          ],
          [
            9,
            9
          ]
        ]
      },
      {
        "word": "MOUSE",
        "cells": [
          [
            3,
            3
          ],
          [
            3,
            4
          ],
          [
            3,
            5
          ],
          [
            3,
            6
          ],
          [
            3,
            7
          ]
        ]
      },
      {
        "word": "CLOUD",
        "cells": [
          [
            4,
            2
          ],
          [
            5,
            2
          ],
          [
            6,
            2
          ],
          [
            7,
            2
          ],
          [
            8,
            2
          ]
        ]
      },
      {
        "word": "ROUTER",
        "cells": [
          [
            2,
            9
          ],
          [
            3,
            9
          ],
          [
            4,
            9
          ],
          [
            5,
            9
          ],
          [
            6,
            9
          ],
          [
            7,
            9
          ]
        ]
      },
      {
        "word": "SERVER",
        "cells": [
          [
            2,
            2
          ],
          [
            2,
            3
          ],
          [
            2,
            4
          ],
          [
            2,
            5
          ],
          [
            2,
            6
          ],
          [
            2,
            7
          ]
        ]
      },
      {
        "word": "BACKUP",
        "cells": [
          [
            5,
            0
          ],
          [
            4,
            0
          ],
          [
            3,
            0
          ],
          [
            2,
            0
          ],
          [
            1,
            0
          ],
          [
            0,
            0
          ]
        ]
      }
    ]
  },
  {
    "id": 86,
    "theme": "Robotics",
    "timeLimit": 0,
    "attempts": 0,
    "words": [
      {
        "word": "SENSOR",
        "clue": "Detects input"
      },
      {
        "word": "CIRCUIT",
        "clue": "Electric path"
      },
      {
        "word": "MOTOR",
        "clue": "Makes motion"
      },
      {
        "word": "SERVO",
        "clue": "Control motor"
      },
      {
        "word": "COBALT",
        "clue": "Metal element"
      },
      {
        "word": "MODULE",
        "clue": "Unit part"
      }
    ],
    "grid": [
      "MODULEHCWM",
      "QWUCOBALTW",
      "WYPFUAFJRQ",
      "PKCMMOTORS",
      "ASERVOHGEA",
      "WPWOGKCNQP",
      "JPJAUXSAGQ",
      "HRBVAOTWPD",
      "QRDJREHSJV",
      "TIUCRICGEI"
    ],
    "placements": [
      {
        "word": "SENSOR",
        "cells": [
          [
            3,
            9
          ],
          [
            4,
            8
          ],
          [
            5,
            7
          ],
          [
            6,
            6
          ],
          [
            7,
            5
          ],
          [
            8,
            4
          ]
        ]
      },
      {
        "word": "CIRCUIT",
        "cells": [
          [
            9,
            6
          ],
          [
            9,
            5
          ],
          [
            9,
            4
          ],
          [
            9,
            3
          ],
          [
            9,
            2
          ],
          [
            9,
            1
          ],
          [
            9,
            0
          ]
        ]
      },
      {
        "word": "MOTOR",
        "cells": [
          [
            3,
            4
          ],
          [
            3,
            5
          ],
          [
            3,
            6
          ],
          [
            3,
            7
          ],
          [
            3,
            8
          ]
        ]
      },
      {
        "word": "SERVO",
        "cells": [
          [
            4,
            1
          ],
          [
            4,
            2
          ],
          [
            4,
            3
          ],
          [
            4,
            4
          ],
          [
            4,
            5
          ]
        ]
      },
      {
        "word": "COBALT",
        "cells": [
          [
            1,
            3
          ],
          [
            1,
            4
          ],
          [
            1,
            5
          ],
          [
            1,
            6
          ],
          [
            1,
            7
          ],
          [
            1,
            8
          ]
        ]
      },
      {
        "word": "MODULE",
        "cells": [
          [
            0,
            0
          ],
          [
            0,
            1
          ],
          [
            0,
            2
          ],
          [
            0,
            3
          ],
          [
            0,
            4
          ],
          [
            0,
            5
          ]
        ]
      }
    ]
  },
  {
    "id": 87,
    "theme": "Economics",
    "timeLimit": 0,
    "attempts": 0,
    "words": [
      {
        "word": "PROFIT",
        "clue": "Money gained"
      },
      {
        "word": "BUDGET",
        "clue": "Money plan"
      },
      {
        "word": "MARKET",
        "clue": "Trade place"
      },
      {
        "word": "EXPORT",
        "clue": "Sell abroad"
      },
      {
        "word": "IMPORT",
        "clue": "Buy abroad"
      },
      {
        "word": "INCOME",
        "clue": "Money earned"
      }
    ],
    "grid": [
      "XZWVTEGDUB",
      "TROPMIFNIT",
      "DMPJZZENPI",
      "NVATDBGGAF",
      "SXNRRNVLVO",
      "EJRZKONIAR",
      "VWDNDEPKFP",
      "FMICZRTXXG",
      "HWKQMZGZEZ",
      "PHGYINCOME"
    ],
    "placements": [
      {
        "word": "PROFIT",
        "cells": [
          [
            6,
            9
          ],
          [
            5,
            9
          ],
          [
            4,
            9
          ],
          [
            3,
            9
          ],
          [
            2,
            9
          ],
          [
            1,
            9
          ]
        ]
      },
      {
        "word": "BUDGET",
        "cells": [
          [
            0,
            9
          ],
          [
            0,
            8
          ],
          [
            0,
            7
          ],
          [
            0,
            6
          ],
          [
            0,
            5
          ],
          [
            0,
            4
          ]
        ]
      },
      {
        "word": "MARKET",
        "cells": [
          [
            2,
            1
          ],
          [
            3,
            2
          ],
          [
            4,
            3
          ],
          [
            5,
            4
          ],
          [
            6,
            5
          ],
          [
            7,
            6
          ]
        ]
      },
      {
        "word": "EXPORT",
        "cells": [
          [
            8,
            8
          ],
          [
            7,
            7
          ],
          [
            6,
            6
          ],
          [
            5,
            5
          ],
          [
            4,
            4
          ],
          [
            3,
            3
          ]
        ]
      },
      {
        "word": "IMPORT",
        "cells": [
          [
            1,
            5
          ],
          [
            1,
            4
          ],
          [
            1,
            3
          ],
          [
            1,
            2
          ],
          [
            1,
            1
          ],
          [
            1,
            0
          ]
        ]
      },
      {
        "word": "INCOME",
        "cells": [
          [
            9,
            4
          ],
          [
            9,
            5
          ],
          [
            9,
            6
          ],
          [
            9,
            7
          ],
          [
            9,
            8
          ],
          [
            9,
            9
          ]
        ]
      }
    ]
  },
  {
    "id": 88,
    "theme": "Medicine",
    "timeLimit": 0,
    "attempts": 0,
    "words": [
      {
        "word": "VACCINE",
        "clue": "Prevents disease"
      },
      {
        "word": "DOSAGE",
        "clue": "Medicine amount"
      },
      {
        "word": "HEALTH",
        "clue": "Well being"
      },
      {
        "word": "CLINIC",
        "clue": "Care center"
      },
      {
        "word": "REMEDY",
        "clue": "Cure"
      },
      {
        "word": "SPRAIN",
        "clue": "Joint injury"
      }
    ],
    "grid": [
      "REMEDYWJVY",
      "BOJZPOKECO",
      "EKRWRISHFO",
      "ESNIHXNAHE",
      "CLINICTIGE",
      "BLHEALTHBE",
      "AISPRAINNT",
      "VGJVACCINE",
      "VMWSGHPEHD",
      "TVAGBMEKCD"
    ],
    "placements": [
      {
        "word": "VACCINE",
        "cells": [
          [
            7,
            3
          ],
          [
            7,
            4
          ],
          [
            7,
            5
          ],
          [
            7,
            6
          ],
          [
            7,
            7
          ],
          [
            7,
            8
          ],
          [
            7,
            9
          ]
        ]
      },
      {
        "word": "DOSAGE",
        "cells": [
          [
            0,
            4
          ],
          [
            1,
            5
          ],
          [
            2,
            6
          ],
          [
            3,
            7
          ],
          [
            4,
            8
          ],
          [
            5,
            9
          ]
        ]
      },
      {
        "word": "HEALTH",
        "cells": [
          [
            5,
            2
          ],
          [
            5,
            3
          ],
          [
            5,
            4
          ],
          [
            5,
            5
          ],
          [
            5,
            6
          ],
          [
            5,
            7
          ]
        ]
      },
      {
        "word": "CLINIC",
        "cells": [
          [
            4,
            0
          ],
          [
            4,
            1
          ],
          [
            4,
            2
          ],
          [
            4,
            3
          ],
          [
            4,
            4
          ],
          [
            4,
            5
          ]
        ]
      },
      {
        "word": "REMEDY",
        "cells": [
          [
            0,
            0
          ],
          [
            0,
            1
          ],
          [
            0,
            2
          ],
          [
            0,
            3
          ],
          [
            0,
            4
          ],
          [
            0,
            5
          ]
        ]
      },
      {
        "word": "SPRAIN",
        "cells": [
          [
            6,
            2
          ],
          [
            6,
            3
          ],
          [
            6,
            4
          ],
          [
            6,
            5
          ],
          [
            6,
            6
          ],
          [
            6,
            7
          ]
        ]
      }
    ]
  },
  {
    "id": 89,
    "theme": "Philosophy",
    "timeLimit": 0,
    "attempts": 0,
    "words": [
      {
        "word": "ETHICS",
        "clue": "Moral study"
      },
      {
        "word": "LOGIC",
        "clue": "Reasoning"
      },
      {
        "word": "TRUTH",
        "clue": "What is real"
      },
      {
        "word": "MORAL",
        "clue": "Right and wrong"
      },
      {
        "word": "IDEAL",
        "clue": "Perfect model"
      },
      {
        "word": "VALUE",
        "clue": "Worth belief"
      }
    ],
    "grid": [
      "IDHUPWVYNO",
      "SKMMYUXCAY",
      "YSCIHTEDLX",
      "HYTQLMZONV",
      "TDOARRGMFI",
      "YGEXVIHOEM",
      "WDIPCKTRLW",
      "IBHDELUAKZ",
      "EULAVXRLWK",
      "BILEFTTUBK"
    ],
    "placements": [
      {
        "word": "ETHICS",
        "cells": [
          [
            2,
            6
          ],
          [
            2,
            5
          ],
          [
            2,
            4
          ],
          [
            2,
            3
          ],
          [
            2,
            2
          ],
          [
            2,
            1
          ]
        ]
      },
      {
        "word": "LOGIC",
        "cells": [
          [
            2,
            8
          ],
          [
            3,
            7
          ],
          [
            4,
            6
          ],
          [
            5,
            5
          ],
          [
            6,
            4
          ]
        ]
      },
      {
        "word": "TRUTH",
        "cells": [
          [
            9,
            6
          ],
          [
            8,
            6
          ],
          [
            7,
            6
          ],
          [
            6,
            6
          ],
          [
            5,
            6
          ]
        ]
      },
      {
        "word": "MORAL",
        "cells": [
          [
            4,
            7
          ],
          [
            5,
            7
          ],
          [
            6,
            7
          ],
          [
            7,
            7
          ],
          [
            8,
            7
          ]
        ]
      },
      {
        "word": "IDEAL",
        "cells": [
          [
            7,
            0
          ],
          [
            6,
            1
          ],
          [
            5,
            2
          ],
          [
            4,
            3
          ],
          [
            3,
            4
          ]
        ]
      },
      {
        "word": "VALUE",
        "cells": [
          [
            8,
            4
          ],
          [
            8,
            3
          ],
          [
            8,
            2
          ],
          [
            8,
            1
          ],
          [
            8,
            0
          ]
        ]
      }
    ]
  },
  {
    "id": 90,
    "theme": "Literature",
    "timeLimit": 0,
    "attempts": 0,
    "words": [
      {
        "word": "POETRY",
        "clue": "Verse art"
      },
      {
        "word": "FABLE",
        "clue": "Moral story"
      },
      {
        "word": "SATIRE",
        "clue": "Mocking art"
      },
      {
        "word": "ESSAY",
        "clue": "Short writing"
      },
      {
        "word": "PROSE",
        "clue": "Plain writing"
      },
      {
        "word": "COMEDY",
        "clue": "Funny story"
      }
    ],
    "grid": [
      "FXRNFBNMEC",
      "CHKAERITAS",
      "NVBXWWSIBC",
      "CLYIBCPMSL",
      "EVZREWFPRM",
      "XTGSTREQMU",
      "WCSXTEDTAE",
      "DAIKESORPX",
      "YOXZLJJPLY",
      "YQUFYDEMOC"
    ],
    "placements": [
      {
        "word": "POETRY",
        "cells": [
          [
            8,
            7
          ],
          [
            7,
            6
          ],
          [
            6,
            5
          ],
          [
            5,
            4
          ],
          [
            4,
            3
          ],
          [
            3,
            2
          ]
        ]
      },
      {
        "word": "FABLE",
        "cells": [
          [
            0,
            4
          ],
          [
            1,
            3
          ],
          [
            2,
            2
          ],
          [
            3,
            1
          ],
          [
            4,
            0
          ]
        ]
      },
      {
        "word": "SATIRE",
        "cells": [
          [
            1,
            9
          ],
          [
            1,
            8
          ],
          [
            1,
            7
          ],
          [
            1,
            6
          ],
          [
            1,
            5
          ],
          [
            1,
            4
          ]
        ]
      },
      {
        "word": "ESSAY",
        "cells": [
          [
            4,
            4
          ],
          [
            5,
            3
          ],
          [
            6,
            2
          ],
          [
            7,
            1
          ],
          [
            8,
            0
          ]
        ]
      },
      {
        "word": "PROSE",
        "cells": [
          [
            7,
            8
          ],
          [
            7,
            7
          ],
          [
            7,
            6
          ],
          [
            7,
            5
          ],
          [
            7,
            4
          ]
        ]
      },
      {
        "word": "COMEDY",
        "cells": [
          [
            9,
            9
          ],
          [
            9,
            8
          ],
          [
            9,
            7
          ],
          [
            9,
            6
          ],
          [
            9,
            5
          ],
          [
            9,
            4
          ]
        ]
      }
    ]
  },
  {
    "id": 91,
    "theme": "Music Theory",
    "timeLimit": 0,
    "attempts": 0,
    "words": [
      {
        "word": "RHYTHM",
        "clue": "Beat pattern"
      },
      {
        "word": "MELODY",
        "clue": "Tune line"
      },
      {
        "word": "CHORD",
        "clue": "Notes together"
      },
      {
        "word": "TEMPO",
        "clue": "Speed of music"
      },
      {
        "word": "PITCH",
        "clue": "High or low"
      },
      {
        "word": "SCALE",
        "clue": "Note series"
      }
    ],
    "grid": [
      "RYRUKTTLKZ",
      "IHDUCJMDTG",
      "GCQOZFOLPJ",
      "UTSRLCJYUZ",
      "NIVCHEQIRN",
      "JPQHEYMCCA",
      "DMOOGLTBTI",
      "SSORJMAHAJ",
      "YINDTUFCMU",
      "TXQTEMPOSD"
    ],
    "placements": [
      {
        "word": "RHYTHM",
        "cells": [
          [
            3,
            3
          ],
          [
            4,
            4
          ],
          [
            5,
            5
          ],
          [
            6,
            6
          ],
          [
            7,
            7
          ],
          [
            8,
            8
          ]
        ]
      },
      {
        "word": "MELODY",
        "cells": [
          [
            5,
            6
          ],
          [
            4,
            5
          ],
          [
            3,
            4
          ],
          [
            2,
            3
          ],
          [
            1,
            2
          ],
          [
            0,
            1
          ]
        ]
      },
      {
        "word": "CHORD",
        "cells": [
          [
            4,
            3
          ],
          [
            5,
            3
          ],
          [
            6,
            3
          ],
          [
            7,
            3
          ],
          [
            8,
            3
          ]
        ]
      },
      {
        "word": "TEMPO",
        "cells": [
          [
            9,
            3
          ],
          [
            9,
            4
          ],
          [
            9,
            5
          ],
          [
            9,
            6
          ],
          [
            9,
            7
          ]
        ]
      },
      {
        "word": "PITCH",
        "cells": [
          [
            5,
            1
          ],
          [
            4,
            1
          ],
          [
            3,
            1
          ],
          [
            2,
            1
          ],
          [
            1,
            1
          ]
        ]
      },
      {
        "word": "SCALE",
        "cells": [
          [
            9,
            8
          ],
          [
            8,
            7
          ],
          [
            7,
            6
          ],
          [
            6,
            5
          ],
          [
            5,
            4
          ]
        ]
      }
    ]
  },
  {
    "id": 92,
    "theme": "Painting",
    "timeLimit": 0,
    "attempts": 0,
    "words": [
      {
        "word": "PASTEL",
        "clue": "Soft color"
      },
      {
        "word": "MOSAIC",
        "clue": "Tile art"
      },
      {
        "word": "FRESCO",
        "clue": "Wall painting"
      },
      {
        "word": "INKING",
        "clue": "Ink art"
      },
      {
        "word": "CANVAS",
        "clue": "Paint surface"
      },
      {
        "word": "ARTIST",
        "clue": "Creator"
      }
    ],
    "grid": [
      "SVADGYLFLJ",
      "AWWGTLPXFC",
      "RTBCBINRIN",
      "TQTHXAEAKC",
      "IPBMFSSHCA",
      "SAQMCODXTN",
      "TSXOMYGVKV",
      "FTFGMEYZKA",
      "UEXYUPIAOS",
      "JLOZINKING"
    ],
    "placements": [
      {
        "word": "PASTEL",
        "cells": [
          [
            4,
            1
          ],
          [
            5,
            1
          ],
          [
            6,
            1
          ],
          [
            7,
            1
          ],
          [
            8,
            1
          ],
          [
            9,
            1
          ]
        ]
      },
      {
        "word": "MOSAIC",
        "cells": [
          [
            6,
            4
          ],
          [
            5,
            5
          ],
          [
            4,
            6
          ],
          [
            3,
            7
          ],
          [
            2,
            8
          ],
          [
            1,
            9
          ]
        ]
      },
      {
        "word": "FRESCO",
        "cells": [
          [
            1,
            8
          ],
          [
            2,
            7
          ],
          [
            3,
            6
          ],
          [
            4,
            5
          ],
          [
            5,
            4
          ],
          [
            6,
            3
          ]
        ]
      },
      {
        "word": "INKING",
        "cells": [
          [
            9,
            4
          ],
          [
            9,
            5
          ],
          [
            9,
            6
          ],
          [
            9,
            7
          ],
          [
            9,
            8
          ],
          [
            9,
            9
          ]
        ]
      },
      {
        "word": "CANVAS",
        "cells": [
          [
            3,
            9
          ],
          [
            4,
            9
          ],
          [
            5,
            9
          ],
          [
            6,
            9
          ],
          [
            7,
            9
          ],
          [
            8,
            9
          ]
        ]
      },
      {
        "word": "ARTIST",
        "cells": [
          [
            1,
            0
          ],
          [
            2,
            0
          ],
          [
            3,
            0
          ],
          [
            4,
            0
          ],
          [
            5,
            0
          ],
          [
            6,
            0
          ]
        ]
      }
    ]
  },
  {
    "id": 93,
    "theme": "Dance",
    "timeLimit": 0,
    "attempts": 0,
    "words": [
      {
        "word": "BALLET",
        "clue": "Classical dance"
      },
      {
        "word": "SALSA",
        "clue": "Latin dance"
      },
      {
        "word": "TANGO",
        "clue": "Partner dance"
      },
      {
        "word": "SWING",
        "clue": "Jazz dance"
      },
      {
        "word": "WALTZ",
        "clue": "Ballroom dance"
      },
      {
        "word": "RHYTHM",
        "clue": "Dance beat"
      }
    ],
    "grid": [
      "XVQMDFHKGU",
      "QPMOUZQLHP",
      "SPOJJBFSLL",
      "SJGBWOLWGP",
      "AGNPAMGIOE",
      "LIAWLLENKW",
      "STTLTRLGBY",
      "AQOTZYUEHE",
      "ZUJPKVTNTI",
      "XMRHYTHMIN"
    ],
    "placements": [
      {
        "word": "BALLET",
        "cells": [
          [
            3,
            3
          ],
          [
            4,
            4
          ],
          [
            5,
            5
          ],
          [
            6,
            6
          ],
          [
            7,
            7
          ],
          [
            8,
            8
          ]
        ]
      },
      {
        "word": "SALSA",
        "cells": [
          [
            3,
            0
          ],
          [
            4,
            0
          ],
          [
            5,
            0
          ],
          [
            6,
            0
          ],
          [
            7,
            0
          ]
        ]
      },
      {
        "word": "TANGO",
        "cells": [
          [
            6,
            2
          ],
          [
            5,
            2
          ],
          [
            4,
            2
          ],
          [
            3,
            2
          ],
          [
            2,
            2
          ]
        ]
      },
      {
        "word": "SWING",
        "cells": [
          [
            2,
            7
          ],
          [
            3,
            7
          ],
          [
            4,
            7
          ],
          [
            5,
            7
          ],
          [
            6,
            7
          ]
        ]
      },
      {
        "word": "WALTZ",
        "cells": [
          [
            3,
            4
          ],
          [
            4,
            4
          ],
          [
            5,
            4
          ],
          [
            6,
            4
          ],
          [
            7,
            4
          ]
        ]
      },
      {
        "word": "RHYTHM",
        "cells": [
          [
            9,
            2
          ],
          [
            9,
            3
          ],
          [
            9,
            4
          ],
          [
            9,
            5
          ],
          [
            9,
            6
          ],
          [
            9,
            7
          ]
        ]
      }
    ]
  },
  {
    "id": 94,
    "theme": "Sports Pro",
    "timeLimit": 0,
    "attempts": 0,
    "words": [
      {
        "word": "HOCKEY",
        "clue": "Ice sport"
      },
      {
        "word": "SOCCER",
        "clue": "Football game"
      },
      {
        "word": "BOXING",
        "clue": "Ring sport"
      },
      {
        "word": "KARATE",
        "clue": "Martial art"
      },
      {
        "word": "TENNIS",
        "clue": "Racket sport"
      },
      {
        "word": "ROWING",
        "clue": "Boat sport"
      }
    ],
    "grid": [
      "CDAYPNVSSB",
      "PHQRPEKDOO",
      "MESSTVJXRT",
      "MLIAELIEXX",
      "KURMINCVSY",
      "UAAMGCQTID",
      "KLKJOQMXQG",
      "JMCSGNIWOR",
      "INMVYEKCOH",
      "CDESINNETQ"
    ],
    "placements": [
      {
        "word": "HOCKEY",
        "cells": [
          [
            8,
            9
          ],
          [
            8,
            8
          ],
          [
            8,
            7
          ],
          [
            8,
            6
          ],
          [
            8,
            5
          ],
          [
            8,
            4
          ]
        ]
      },
      {
        "word": "SOCCER",
        "cells": [
          [
            7,
            3
          ],
          [
            6,
            4
          ],
          [
            5,
            5
          ],
          [
            4,
            6
          ],
          [
            3,
            7
          ],
          [
            2,
            8
          ]
        ]
      },
      {
        "word": "BOXING",
        "cells": [
          [
            0,
            9
          ],
          [
            1,
            8
          ],
          [
            2,
            7
          ],
          [
            3,
            6
          ],
          [
            4,
            5
          ],
          [
            5,
            4
          ]
        ]
      },
      {
        "word": "KARATE",
        "cells": [
          [
            6,
            0
          ],
          [
            5,
            1
          ],
          [
            4,
            2
          ],
          [
            3,
            3
          ],
          [
            2,
            4
          ],
          [
            1,
            5
          ]
        ]
      },
      {
        "word": "TENNIS",
        "cells": [
          [
            9,
            8
          ],
          [
            9,
            7
          ],
          [
            9,
            6
          ],
          [
            9,
            5
          ],
          [
            9,
            4
          ],
          [
            9,
            3
          ]
        ]
      },
      {
        "word": "ROWING",
        "cells": [
          [
            7,
            9
          ],
          [
            7,
            8
          ],
          [
            7,
            7
          ],
          [
            7,
            6
          ],
          [
            7,
            5
          ],
          [
            7,
            4
          ]
        ]
      }
    ]
  },
  {
    "id": 95,
    "theme": "Adventure",
    "timeLimit": 0,
    "attempts": 0,
    "words": [
      {
        "word": "VOYAGE",
        "clue": "Long journey"
      },
      {
        "word": "RESCUE",
        "clue": "Save someone"
      },
      {
        "word": "JUNGLE",
        "clue": "Wild forest"
      },
      {
        "word": "SAFARI",
        "clue": "Wildlife trip"
      },
      {
        "word": "DANGER",
        "clue": "Risk"
      },
      {
        "word": "EXPLORE",
        "clue": "Discover"
      }
    ],
    "grid": [
      "EXPLORETWH",
      "QDQZTQVHAX",
      "NXASAFARIK",
      "JKENVEYKEQ",
      "GUSLGFEQEG",
      "GOFAGENXOH",
      "MSYUBNRCNV",
      "YOQIIEUREL",
      "VEUCSERJDC",
      "UQNLORTKBX"
    ],
    "placements": [
      {
        "word": "VOYAGE",
        "cells": [
          [
            8,
            0
          ],
          [
            7,
            1
          ],
          [
            6,
            2
          ],
          [
            5,
            3
          ],
          [
            4,
            4
          ],
          [
            3,
            5
          ]
        ]
      },
      {
        "word": "RESCUE",
        "cells": [
          [
            8,
            6
          ],
          [
            8,
            5
          ],
          [
            8,
            4
          ],
          [
            8,
            3
          ],
          [
            8,
            2
          ],
          [
            8,
            1
          ]
        ]
      },
      {
        "word": "JUNGLE",
        "cells": [
          [
            8,
            7
          ],
          [
            7,
            6
          ],
          [
            6,
            5
          ],
          [
            5,
            4
          ],
          [
            4,
            3
          ],
          [
            3,
            2
          ]
        ]
      },
      {
        "word": "SAFARI",
        "cells": [
          [
            2,
            3
          ],
          [
            2,
            4
          ],
          [
            2,
            5
          ],
          [
            2,
            6
          ],
          [
            2,
            7
          ],
          [
            2,
            8
          ]
        ]
      },
      {
        "word": "DANGER",
        "cells": [
          [
            1,
            1
          ],
          [
            2,
            2
          ],
          [
            3,
            3
          ],
          [
            4,
            4
          ],
          [
            5,
            5
          ],
          [
            6,
            6
          ]
        ]
      },
      {
        "word": "EXPLORE",
        "cells": [
          [
            0,
            0
          ],
          [
            0,
            1
          ],
          [
            0,
            2
          ],
          [
            0,
            3
          ],
          [
            0,
            4
          ],
          [
            0,
            5
          ],
          [
            0,
            6
          ]
        ]
      }
    ]
  },
  {
    "id": 96,
    "theme": "Exploration",
    "timeLimit": 0,
    "attempts": 0,
    "words": [
      {
        "word": "COMPASS",
        "clue": "Direction finder"
      },
      {
        "word": "SUMMIT",
        "clue": "Peak"
      },
      {
        "word": "CAVERN",
        "clue": "Large cave"
      },
      {
        "word": "ARCTIC",
        "clue": "Far north"
      },
      {
        "word": "VOYAGE",
        "clue": "Sea journey"
      },
      {
        "word": "BEACON",
        "clue": "Signal light"
      }
    ],
    "grid": [
      "ZXSBEBCWRC",
      "EFVMGUOOBW",
      "DWWEBNMAEZ",
      "CIFGPFPAAE",
      "YCUAHHAACY",
      "WLWYLVSROQ",
      "GXWOZCSCNQ",
      "INXVKQQTSP",
      "GXCSUMMITD",
      "CAVERNVCNF"
    ],
    "placements": [
      {
        "word": "COMPASS",
        "cells": [
          [
            0,
            6
          ],
          [
            1,
            6
          ],
          [
            2,
            6
          ],
          [
            3,
            6
          ],
          [
            4,
            6
          ],
          [
            5,
            6
          ],
          [
            6,
            6
          ]
        ]
      },
      {
        "word": "SUMMIT",
        "cells": [
          [
            8,
            3
          ],
          [
            8,
            4
          ],
          [
            8,
            5
          ],
          [
            8,
            6
          ],
          [
            8,
            7
          ],
          [
            8,
            8
          ]
        ]
      },
      {
        "word": "CAVERN",
        "cells": [
          [
            9,
            0
          ],
          [
            9,
            1
          ],
          [
            9,
            2
          ],
          [
            9,
            3
          ],
          [
            9,
            4
          ],
          [
            9,
            5
          ]
        ]
      },
      {
        "word": "ARCTIC",
        "cells": [
          [
            4,
            7
          ],
          [
            5,
            7
          ],
          [
            6,
            7
          ],
          [
            7,
            7
          ],
          [
            8,
            7
          ],
          [
            9,
            7
          ]
        ]
      },
      {
        "word": "VOYAGE",
        "cells": [
          [
            7,
            3
          ],
          [
            6,
            3
          ],
          [
            5,
            3
          ],
          [
            4,
            3
          ],
          [
            3,
            3
          ],
          [
            2,
            3
          ]
        ]
      },
      {
        "word": "BEACON",
        "cells": [
          [
            1,
            8
          ],
          [
            2,
            8
          ],
          [
            3,
            8
          ],
          [
            4,
            8
          ],
          [
            5,
            8
          ],
          [
            6,
            8
          ]
        ]
      }
    ]
  },
  {
    "id": 97,
    "theme": "Treasure",
    "timeLimit": 0,
    "attempts": 0,
    "words": [
      {
        "word": "RICHES",
        "clue": "Great wealth"
      },
      {
        "word": "JEWELS",
        "clue": "Precious stones"
      },
      {
        "word": "GOLDEN",
        "clue": "Made of gold"
      },
      {
        "word": "PIRATE",
        "clue": "Sea robber"
      },
      {
        "word": "SECRET",
        "clue": "Hidden"
      },
      {
        "word": "TROPHY",
        "clue": "Prize"
      }
    ],
    "grid": [
      "BVOARKIQOR",
      "HJRLJTIXUC",
      "JELIJYFZYE",
      "WOPBCXEJTT",
      "XGMOEHEORA",
      "OVMYRWENOR",
      "NEZPEZCSPI",
      "WGOLDENRHP",
      "LFSJJRUHYA",
      "IZTERCESLV"
    ],
    "placements": [
      {
        "word": "RICHES",
        "cells": [
          [
            1,
            2
          ],
          [
            2,
            3
          ],
          [
            3,
            4
          ],
          [
            4,
            5
          ],
          [
            5,
            6
          ],
          [
            6,
            7
          ]
        ]
      },
      {
        "word": "JEWELS",
        "cells": [
          [
            3,
            7
          ],
          [
            4,
            6
          ],
          [
            5,
            5
          ],
          [
            6,
            4
          ],
          [
            7,
            3
          ],
          [
            8,
            2
          ]
        ]
      },
      {
        "word": "GOLDEN",
        "cells": [
          [
            7,
            1
          ],
          [
            7,
            2
          ],
          [
            7,
            3
          ],
          [
            7,
            4
          ],
          [
            7,
            5
          ],
          [
            7,
            6
          ]
        ]
      },
      {
        "word": "PIRATE",
        "cells": [
          [
            7,
            9
          ],
          [
            6,
            9
          ],
          [
            5,
            9
          ],
          [
            4,
            9
          ],
          [
            3,
            9
          ],
          [
            2,
            9
          ]
        ]
      },
      {
        "word": "SECRET",
        "cells": [
          [
            9,
            7
          ],
          [
            9,
            6
          ],
          [
            9,
            5
          ],
          [
            9,
            4
          ],
          [
            9,
            3
          ],
          [
            9,
            2
          ]
        ]
      },
      {
        "word": "TROPHY",
        "cells": [
          [
            3,
            8
          ],
          [
            4,
            8
          ],
          [
            5,
            8
          ],
          [
            6,
            8
          ],
          [
            7,
            8
          ],
          [
            8,
            8
          ]
        ]
      }
    ]
  },
  {
    "id": 98,
    "theme": "Legends",
    "timeLimit": 0,
    "attempts": 0,
    "words": [
      {
        "word": "MYTHIC",
        "clue": "Legendary"
      },
      {
        "word": "HEROIC",
        "clue": "Very brave"
      },
      {
        "word": "ANCIENT",
        "clue": "Very old"
      },
      {
        "word": "TEMPLE",
        "clue": "Sacred building"
      },
      {
        "word": "ORACLE",
        "clue": "Prophet"
      },
      {
        "word": "SPIRIT",
        "clue": "Soul being"
      }
    ],
    "grid": [
      "XTFTITGALN",
      "BSDEJEHNQD",
      "QEMALEMCOQ",
      "CEFPRMCIRY",
      "DYMOTYDEAM",
      "GEIWITZNCT",
      "TCAGRHNTLT",
      "XQDXIIAQEB",
      "ASVKPCQMHI",
      "YVEDSDTGWF"
    ],
    "placements": [
      {
        "word": "MYTHIC",
        "cells": [
          [
            3,
            5
          ],
          [
            4,
            5
          ],
          [
            5,
            5
          ],
          [
            6,
            5
          ],
          [
            7,
            5
          ],
          [
            8,
            5
          ]
        ]
      },
      {
        "word": "HEROIC",
        "cells": [
          [
            1,
            6
          ],
          [
            2,
            5
          ],
          [
            3,
            4
          ],
          [
            4,
            3
          ],
          [
            5,
            2
          ],
          [
            6,
            1
          ]
        ]
      },
      {
        "word": "ANCIENT",
        "cells": [
          [
            0,
            7
          ],
          [
            1,
            7
          ],
          [
            2,
            7
          ],
          [
            3,
            7
          ],
          [
            4,
            7
          ],
          [
            5,
            7
          ],
          [
            6,
            7
          ]
        ]
      },
      {
        "word": "TEMPLE",
        "cells": [
          [
            6,
            0
          ],
          [
            5,
            1
          ],
          [
            4,
            2
          ],
          [
            3,
            3
          ],
          [
            2,
            4
          ],
          [
            1,
            5
          ]
        ]
      },
      {
        "word": "ORACLE",
        "cells": [
          [
            2,
            8
          ],
          [
            3,
            8
          ],
          [
            4,
            8
          ],
          [
            5,
            8
          ],
          [
            6,
            8
          ],
          [
            7,
            8
          ]
        ]
      },
      {
        "word": "SPIRIT",
        "cells": [
          [
            9,
            4
          ],
          [
            8,
            4
          ],
          [
            7,
            4
          ],
          [
            6,
            4
          ],
          [
            5,
            4
          ],
          [
            4,
            4
          ]
        ]
      }
    ]
  },
  {
    "id": 99,
    "theme": "Champions",
    "timeLimit": 0,
    "attempts": 0,
    "words": [
      {
        "word": "VICTOR",
        "clue": "Winner"
      },
      {
        "word": "MASTER",
        "clue": "Expert"
      },
      {
        "word": "LEGEND",
        "clue": "Famous hero"
      },
      {
        "word": "TROPHY",
        "clue": "Winner cup"
      },
      {
        "word": "SKILL",
        "clue": "Ability"
      },
      {
        "word": "HONOR",
        "clue": "High respect"
      }
    ],
    "grid": [
      "UTROPHYFGP",
      "FNOABXMSDO",
      "WETJLUBYRG",
      "FHCGBZXPEE",
      "NOILLIKSTT",
      "HNVGEXLTSO",
      "WOGMEGZKAP",
      "ZRVZUZEBMM",
      "VRKVZLYNAQ",
      "NMYJASCODB"
    ],
    "placements": [
      {
        "word": "VICTOR",
        "cells": [
          [
            5,
            2
          ],
          [
            4,
            2
          ],
          [
            3,
            2
          ],
          [
            2,
            2
          ],
          [
            1,
            2
          ],
          [
            0,
            2
          ]
        ]
      },
      {
        "word": "MASTER",
        "cells": [
          [
            7,
            8
          ],
          [
            6,
            8
          ],
          [
            5,
            8
          ],
          [
            4,
            8
          ],
          [
            3,
            8
          ],
          [
            2,
            8
          ]
        ]
      },
      {
        "word": "LEGEND",
        "cells": [
          [
            4,
            3
          ],
          [
            5,
            4
          ],
          [
            6,
            5
          ],
          [
            7,
            6
          ],
          [
            8,
            7
          ],
          [
            9,
            8
          ]
        ]
      },
      {
        "word": "TROPHY",
        "cells": [
          [
            0,
            1
          ],
          [
            0,
            2
          ],
          [
            0,
            3
          ],
          [
            0,
            4
          ],
          [
            0,
            5
          ],
          [
            0,
            6
          ]
        ]
      },
      {
        "word": "SKILL",
        "cells": [
          [
            4,
            7
          ],
          [
            4,
            6
          ],
          [
            4,
            5
          ],
          [
            4,
            4
          ],
          [
            4,
            3
          ]
        ]
      },
      {
        "word": "HONOR",
        "cells": [
          [
            3,
            1
          ],
          [
            4,
            1
          ],
          [
            5,
            1
          ],
          [
            6,
            1
          ],
          [
            7,
            1
          ]
        ]
      }
    ]
  },
  {
    "id": 100,
    "theme": "Grand Finale",
    "timeLimit": 0,
    "attempts": 0,
    "words": [
      {
        "word": "VICTORY",
        "clue": "Win"
      },
      {
        "word": "TRIUMPH",
        "clue": "Great success"
      },
      {
        "word": "PUZZLE",
        "clue": "Brain challenge"
      },
      {
        "word": "SEARCH",
        "clue": "Look for"
      },
      {
        "word": "WISDOM",
        "clue": "Deep knowledge"
      },
      {
        "word": "GENIUS",
        "clue": "Great mind"
      }
    ],
    "grid": [
      "PGFLGSVQZG",
      "CSEARCHLYW",
      "DTERQXBZRI",
      "OHRGYHQVOS",
      "SFTIPGYHTD",
      "FUCHUUFKCO",
      "ILIMWMZPIM",
      "FPENSSPZVD",
      "AFVUEBIHLV",
      "JEDBSGKCME"
    ],
    "placements": [
      {
        "word": "VICTORY",
        "cells": [
          [
            7,
            8
          ],
          [
            6,
            8
          ],
          [
            5,
            8
          ],
          [
            4,
            8
          ],
          [
            3,
            8
          ],
          [
            2,
            8
          ],
          [
            1,
            8
          ]
        ]
      },
      {
        "word": "TRIUMPH",
        "cells": [
          [
            2,
            1
          ],
          [
            3,
            2
          ],
          [
            4,
            3
          ],
          [
            5,
            4
          ],
          [
            6,
            5
          ],
          [
            7,
            6
          ],
          [
            8,
            7
          ]
        ]
      },
      {
        "word": "PUZZLE",
        "cells": [
          [
            4,
            4
          ],
          [
            5,
            5
          ],
          [
            6,
            6
          ],
          [
            7,
            7
          ],
          [
            8,
            8
          ],
          [
            9,
            9
          ]
        ]
      },
      {
        "word": "SEARCH",
        "cells": [
          [
            1,
            1
          ],
          [
            1,
            2
          ],
          [
            1,
            3
          ],
          [
            1,
            4
          ],
          [
            1,
            5
          ],
          [
            1,
            6
          ]
        ]
      },
      {
        "word": "WISDOM",
        "cells": [
          [
            1,
            9
          ],
          [
            2,
            9
          ],
          [
            3,
            9
          ],
          [
            4,
            9
          ],
          [
            5,
            9
          ],
          [
            6,
            9
          ]
        ]
      },
      {
        "word": "GENIUS",
        "cells": [
          [
            9,
            5
          ],
          [
            8,
            4
          ],
          [
            7,
            3
          ],
          [
            6,
            2
          ],
          [
            5,
            1
          ],
          [
            4,
            0
          ]
        ]
      }
    ]
  }
];

const CAMPAIGN_MAX = LEVELS.length;
const PROGRESS_KEY = "wordSearchCampaignV1";
const LEGACY_BEST_KEY = "wordSearchBestTime";


function rng(seed) {
    let t = seed >>> 0;
    return function () {
        t += 0x6d2b79f5;
        let r = Math.imul(t ^ (t >>> 15), 1 | t);
        r ^= r + Math.imul(r ^ (r >>> 7), 61 | r);
        return ((r ^ (r >>> 14)) >>> 0) / 4294967296;
    };
}
function shuffle(arr, rnd) {
    const a = arr.slice();
    for (let i = a.length - 1; i > 0; i--) {
        const j = Math.floor(rnd() * (i + 1));
        const t = a[i]; a[i] = a[j]; a[j] = t;
    }
    return a;
}
function genPuzzle(seed, attempts = 90, words = POOL, count = WORD_COUNT) {
    const rnd = rng(seed);
    const grid = Array.from({ length: SIZE }, () => new Array(SIZE).fill(""));
    const placed = [];
    for (const w of shuffle(words, rnd)) {
        if (placed.length >= count) break;
        let done = null;
        for (let att = 0; att < attempts && !done; att++) {
            const d = DIRS[Math.floor(rnd() * DIRS.length)];
            const r0 = Math.floor(rnd() * SIZE);
            const c0 = Math.floor(rnd() * SIZE);
            const r1 = r0 + d[0] * (w.length - 1);
            const c1 = c0 + d[1] * (w.length - 1);
            if (r1 < 0 || r1 >= SIZE || c1 < 0 || c1 >= SIZE) continue;
            let ok = true;
            const cells = [];
            for (let i = 0; i < w.length; i++) {
                const r = r0 + d[0] * i, c = c0 + d[1] * i;
                if (grid[r][c] && grid[r][c] !== w[i]) { ok = false; break; }
                cells.push([r, c]);
            }
            if (ok) done = cells;
        }
        if (done) {
            done.forEach((rc, i) => { grid[rc[0]][rc[1]] = w[i]; });
            placed.push({ word: w, cells: done });
        }
    }
    const AZ = "ABCDEFGHIJKLMNOPQRSTUVWXYZ";
    for (let r = 0; r < SIZE; r++)
        for (let c = 0; c < SIZE; c++)
            if (!grid[r][c]) grid[r][c] = AZ[Math.floor(rnd() * 26)];
    return { grid, placed };
}
/* Validasi: semua kata benar-benar terbaca lurus di grid */
function verifyPuzzle(p, count = WORD_COUNT) {
    if (!p || p.placed.length !== count) return false;
    for (const { word, cells } of p.placed) {
        if (cells.length !== word.length) return false;
        const a = cells[0], b = cells[cells.length - 1];
        const line = lineCells(a[0], a[1], b[0], b[1]);
        if (!line || line.length !== cells.length) return false;
        for (let i = 0; i < cells.length; i++) {
            if (line[i][0] !== cells[i][0] || line[i][1] !== cells[i][1]) return false;
            if (p.grid[cells[i][0]][cells[i][1]] !== word[i]) return false;
        }
    }
    return true;
}
/* Random level generator yang DIJAMIN bisa diselesaikan.
   Deterministik dari seed -> menghasilkan grid yang sama untuk seed yang sama. */
function genSolvable(seed, words = POOL, count = WORD_COUNT) {
    let s = seed >>> 0;
    for (let i = 0; i < 256; i++) {
        const p = genPuzzle(s, 90, words, count);
        if (verifyPuzzle(p, count)) return p;
        s = (s + 0x9e3779b9) >>> 0;
    }
    for (let i = 0; i < 64; i++) {
        const p = genPuzzle(s, 500, words, count);
        if (verifyPuzzle(p, count)) return p;
        s = (s + 0x9e3779b9) >>> 0;
    }
    throw new Error("word-search: could not generate a solvable puzzle");
}

/* Endless 101+ generator: curated word pool + deterministic seed from level number. */
const ENDLESS_POOL = [
    "MONKEY","PENCIL","SAILOR","WIZARD","TREASURE","VOLCANO","BUTTER","PILLOW","CACTUS","DINNER","GOLDEN","MARBLE",
    "PLANET","ROCKET","CASTLE","FOREST","SILVER","BRIDGE","GARDEN","MARKET","JUNGLE","DESERT","ISLAND","RIVER",
    "THUNDER","BREEZE","SUNSET","AUTUMN","WINTER","SPRING","SUMMER","BLOSSOM","HARVEST","MEADOW","CANYON","VALLEY",
    "LANTERN","ANCHOR","COMPASS","VOYAGE","PIRATE","DRAGON","KNIGHT","SHIELD","HELMET","ARMOR","ARROW","BATTLE",
    "COOKIE","COFFEE","HONEY","ORANGE","BANANA","CHERRY","TOMATO","PEPPER","CARROT","POTATO","GINGER","CINNAMON".replace(/CINNAMON/,'NUTMEG'),
    "GUITAR","VIOLIN","TRUMPET","PIANO","DRUMS","MELODY","RHYTHM","DANCER","ARTIST","POETRY","CANVAS","MUSEUM",
    "RABBIT","TURTLE","DOLPHIN","PENGUIN","GIRAFFE","LEOPARD","PANTHER","EAGLE","PARROT","SPIDER","BEETLE","OCTOPUS",
    "SOCCER","TENNIS","HOCKEY","BOXING","RACING","SKIING","DIVING","ARCHER","RUNNER","JUMPER","CYCLING","ROWING",
    "WINDOW","MIRROR","CARPET","PILLOW","CANDLE","BASKET","BOTTLE","CAMERA","LAPTOP","PHONE","TABLET","REMOTE"
].map(w => String(w).toUpperCase()).filter(w => /^[A-Z]{3,10}$/.test(w));

function getLevelDef(levelNum) {
    const n = Number(levelNum);
    if (n >= 1 && n <= CAMPAIGN_MAX) return LEVELS[n - 1];
    return null;
}

function makePuzzleForLevel(levelNum) {
    const n = Math.max(1, Math.floor(Number(levelNum) || 1));
    const def = getLevelDef(n);
    if (def) {
        const grid = def.grid.map((row) => row.split(""));
        const placed = def.placements.map((p) => ({ word: p.word, cells: p.cells.map((rc) => [rc[0], rc[1]]) }));
        const words = def.words.map((w) => ({ word: w.word, clue: w.clue || "" }));
        return { grid, placed, words, theme: def.theme || "Level " + n, timeLimit: def.timeLimit || 0, attempts: def.attempts || 0, levelNum: n, predefined: true };
    }
    // Level 101+: endless generator from curated pool/rules.
    const seed = ((n * 0x9e3779b1) ^ 0xA5C34D29) >>> 0;
    const rnd = rng(seed);
    const pool = shuffle(ENDLESS_POOL, rnd).filter((w, i, a) => a.indexOf(w) === i);
    const count = Math.min(6, pool.length);
    const picked = pool.slice(0, Math.max(count, WORD_COUNT));
    const gen = genSolvable(seed, picked, WORD_COUNT);
    const words = gen.placed.map((p) => ({ word: p.word, clue: "Find the word" }));
    return { grid: gen.grid, placed: gen.placed, words, theme: "Endless " + (n - CAMPAIGN_MAX), timeLimit: 0, attempts: 0, levelNum: n, predefined: false };
}

function loadProgress() {
    try {
        const raw = localStorage.getItem(PROGRESS_KEY);
        if (!raw) return { version: 1, unlocked: 1, bestByLevel: {} };
        const data = JSON.parse(raw);
        if (!data || data.version !== 1) return { version: 1, unlocked: 1, bestByLevel: {} };
        const unlocked = Math.max(1, Math.min(9999, Math.floor(Number(data.unlocked) || 1)));
        const bestByLevel = (data.bestByLevel && typeof data.bestByLevel === "object") ? data.bestByLevel : {};
        return { version: 1, unlocked, bestByLevel };
    } catch (_) {
        return { version: 1, unlocked: 1, bestByLevel: {} };
    }
}
function saveProgress(p) {
    try { localStorage.setItem(PROGRESS_KEY, JSON.stringify(p)); } catch (_) { /* storage blocked */ }
}
function lineCells(r1, c1, r2, c2) {
    const lr = Math.abs(r2 - r1), lc = Math.abs(c2 - c1);
    if (lr === 0 && lc === 0) return null;
    if (lr !== 0 && lc !== 0 && lr !== lc) return null;
    const dr = Math.sign(r2 - r1), dc = Math.sign(c2 - c1);
    const n = Math.max(lr, lc) + 1;
    const cells = [];
    for (let i = 0; i < n; i++) cells.push([r1 + dr * i, c1 + dc * i]);
    return cells;
}
function matchLine(grid, r1, c1, r2, c2, placed) {
    const cells = lineCells(r1, c1, r2, c2);
    if (!cells) return null;
    const s = cells.map((rc) => grid[rc[0]][rc[1]]).join("");
    const rev = s.split("").reverse().join("");
    for (const p of placed) {
        if (p.found) continue;
        if (p.word === s || p.word === rev) return { word: p.word, cells };
    }
    return null;
}

export const _test = {
    SIZE, WORD_COUNT, POOL, DIRS, LEVELS, CAMPAIGN_MAX, ENDLESS_POOL,
    rng, shuffle, genPuzzle, genSolvable, verifyPuzzle, lineCells, matchLine,
    getLevelDef, makePuzzleForLevel, loadProgress, saveProgress, PROGRESS_KEY,
};

/* ============================================================
   MOUNT
   ============================================================ */
export function mount(root, context = {}) {
  ensureGameStyle(((typeof META!=="undefined"&&META.id)||"word-search"), GAME_CSS);
    const { onExit = () => { } } = context;

    /* ---------- state & locals ---------- */
    let state = null;
    let puzzle = null;
    let gridSeed = -1;
    let anchor = null, cur = null, cursor = [0, 0];
    let dragging = false, dragMode = "fresh";
    let helpOpen = true; /* How to play shown first every time the game opens */
    let cheatOpen = false, paused = false;
    const cheats = { reveal: false };
    let tickTimer = null, padRepeat = null;
    let flashTimer = null, noteTimer = null;
    let activeFlash = null, localNote = "", seenMoveTs = 0, recordNote = "";
    let progress = loadProgress();
    // Versioned campaign progress: ignore legacy best-time key (old random-progress model).
    try { localStorage.removeItem(LEGACY_BEST_KEY); } catch (_) { /* storage blocked */ }
    let best = null;
    function bestForLevel(levelNum) {
        const v = progress.bestByLevel ? progress.bestByLevel[String(levelNum)] : null;
        return Number.isFinite(v) && v >= 0 ? v : null;
    }

    /* Virtual clock: help / cheats / pause freeze every Date.now()-based
       anchor and pending timer. On resume the frozen span is subtracted, so
       the clock and hint pulses never jump forward. */
    let frozenAtReal = 0, pauseShift = 0;
    let timers = [], timerTick = null;
    const now = () => (frozenAtReal || Date.now()) - pauseShift;
    const frozen = () => paused || helpOpen || cheatOpen;
    function ensureTimer() {
        if (timerTick || frozen() || !timers.length) return;
        const next = Math.min.apply(null, timers.map((t) => t.due));
        timerTick = setTimeout(() => {
            timerTick = null;
            if (frozen()) return;
            const t = now();
            const due = timers.filter((x) => x.due <= t);
            timers = timers.filter((x) => x.due > t);
            due.forEach((x) => x.fn());
            ensureTimer();
        }, Math.max(0, next - now()));
    }
    function later(fn, ms) {
        const t = { fn, due: now() + ms };
        timers.push(t);
        ensureTimer();
        return t;
    }
    function cancelLater(t) {
        if (!t) return;
        timers = timers.filter((x) => x !== t);
        if (!timers.length && timerTick) { clearTimeout(timerTick); timerTick = null; }
    }
    function clearTimers() {
        if (timerTick) { clearTimeout(timerTick); timerTick = null; }
        timers = [];
        flashTimer = noteTimer = null;
    }
    function freezeClock() {
        if (frozenAtReal) return;
        frozenAtReal = Date.now();
        if (timerTick) { clearTimeout(timerTick); timerTick = null; }
    }
    function thawClock() {
        if (!frozenAtReal) return;
        pauseShift += Date.now() - frozenAtReal;
        frozenAtReal = 0;
        ensureTimer();
    }
    const syncFreeze = () => { if (frozen()) freezeClock(); else thawClock(); };

    const clamp = (n) => Math.max(0, Math.min(SIZE - 1, n));
    const fmt = (s) => Math.floor(s / 60) + ":" + String(s % 60).padStart(2, "0");
    const key = (r, c) => r + "," + c;

    function freshState(phase, levelNum) {
        const n = Math.max(1, Math.floor(Number(levelNum) || progress.unlocked || 1));
        return {
            v: 3,
            levelNum: n,
            phase,                       // 'intro' | 'play' | 'over'
            found: [],
            misses: 0,
            hints: [],                   // {word, r, c, ts}
            moves: 0,
            lastMove: { ts: 0, ok: false, word: "", cells: [] },
            startAt: phase === "play" ? now() : 0,
            endAt: 0,
        };
    }

    /* ---------- shell (UI kit bersama) ---------- */
    const ui = createGameShell(root, {
        prefix: "wse",
        category: context.category || META.category,
        hud: {},
        info: [
            { raw: '<span class="gui-chip"><i class="wse-dot"></i><b data-status>Ready</b></span>' },
            { raw: '<b class="wse-cheatbadge" data-cheatbadge hidden>CHEATS</b>' },
        ],
        controls: [
            { label: "D-pad", icon: "gamepad2", attrs: ' data-act="pad" aria-label="Toggle D-pad" title="Toggle D-pad (G)" aria-pressed="false"' },
        ],
        board: {
            type: "builder",
            build(board, { mk }) {
                const main = mk("div", { class: "wse-main" }, board);
                const col = mk("div", { class: "wse-boardcol" }, main);
                mk("div", { class: "wse-grid", "data-grid": "", tabindex: "0", "aria-label": "Word search grid" }, col);
                mk("p", { class: "wse-msg", "data-msg": "", "aria-live": "polite" }, col);
                const side = mk("aside", { class: "wse-side" }, main);
                const words = mk("div", {}, side);
                mk("h3", { text: "Hidden words" }, words);
                mk("ul", { class: "wse-list", "data-list": "" }, words);
                const hints = mk("div", { "data-hintwrap": "", hidden: "" }, side);
                mk("h3", { text: "Hints" }, hints);
                mk("ul", { class: "wse-hints", "data-hints": "" }, hints);
                return {};
            },
        },
        overlays: {
            intro: {
                title: "Word Search",
                headExtra: '<span class="gui-note" data-intro-meta></span>',
                body: '<p data-intro-body>Find all hidden words in the 10×10 grid — forwards, backwards, across, down, diagonally. Complete 100 handcrafted levels, then continue into endless mode.</p>' +
                    '<ul class="wse-rules"><li>Correct word = found. Keep going until all six are found.</li>' +
                    '<li>Wrong line = try again. Two misses in a row reveal a hint.</li>' +
                    '<li>Arrows / WASD + Enter · drag or click both ends · D-pad below the board.</li></ul>',
                primary: "Start game", primaryAction: "start",
                actions: [{ label: "How to play", attrs: ' data-act="help"' }],
            },
            over: {
                title: '<span data-over-title>Finished</span>',
                body: '<p data-over-sub></p><p class="gui-note" data-over-level></p>',
                primary: "Next level", primaryAction: "nextlevel",
                actions: [{ label: "Replay level", attrs: ' data-act="restart"' }, { label: "Exit game", attrs: " data-exit" }],
            },
            pause: {
                title: "Paused",
                primary: "Resume", primaryAction: "resume",
            },
            cheats: {
                title: "Cheats",
                closeLabel: "Close", closeAction: "cheatsclose",
                paragraphs: ['<p>Casual helpers. Reveal is local-only; the rest go through normal game actions.</p>'],
                toggles: [
                    { key: "cheat", value: "reveal", label: "Reveal hidden words", attrs: ' data-act="cheat-reveal"' },
                ],
                cardActions: [
                    { key: "act", value: "cheat-hint", label: "Hint now" },
                    { key: "act", value: "cheat-find", label: "Auto-find one word" },
                    { key: "act", value: "cheat-solve", label: "Solve everything" },
                ],
            },
            help: {
                title: "How to play",
                closeLabel: "Close", closeAction: "helpclose",
                sections: [
                    { title: "Goal", paragraphs: [
                        "Find all hidden words in the 10×10 grid. Words run in straight lines — horizontal, vertical, diagonal — and may read backwards. Complete 100 handcrafted levels, then play endless generated levels from 101+.",
                    ] },
                    { title: "Hints", paragraphs: [
                        "A wrong selection counts as a miss. After <b>two misses in a row</b>, a hint reveals where one hidden word starts (its first cell pulses amber). Finding a word resets your misses.",
                    ] },
                    { title: "Desktop", paragraphs: [
                        'Mouse: drag from the first letter to the last, or click the first letter then the last.<br>Keyboard: <span class="gui-kbd">↑</span><span class="gui-kbd">↓</span><span class="gui-kbd">←</span><span class="gui-kbd">→</span> or <span class="gui-kbd">WASD</span> move the cursor · <span class="gui-kbd">Enter</span>/<span class="gui-kbd">Space</span> set the start, then the end · <span class="gui-kbd">Esc</span> cancel · <span class="gui-kbd">H</span> help · <span class="gui-kbd">C</span> cheats · <span class="gui-kbd">P</span> pause · <span class="gui-kbd">R</span> new game · <span class="gui-kbd">G</span> D-pad · <span class="gui-kbd">?</span> this guide.',
                    ] },
                    { title: "Mobile", paragraphs: [
                        "Drag on the grid, or tap the first letter then the last. Prefer buttons? Toggle the D-pad in the control bar: arrows move the cursor, OK sets start/end, Cancel selection resets.",
                    ] },
                ],
                note: "Press H to reopen this guide",
                primary: "Got it", primaryAction: "helpclose",
            },
        },
        pad: {
            build(padEl, { mk }) {
                const wrap = mk("div", { class: "wse-padwrap" }, padEl);
                const pad = mk("div", { class: "wse-pad", "data-pad": "" }, wrap);
                const dirs = [
                    ["arrowUp", "up", "u", "wse-up", "Move up"],
                    ["arrowLeft", "left", "l", "wse-left", "Move left"],
                    ["arrowRight", "right", "r", "wse-right", "Move right"],
                    ["arrowDown", "down", "d", "wse-down", "Move down"],
                ];
                for (const [icon, dir, , cls, label] of dirs) {
                    const b = mk("button", { type: "button", class: "wse-padbtn " + cls, "data-dir": dir, "aria-label": label }, pad);
                    b.innerHTML = iconSVG(icon, { size: 16 });
                }
                mk("button", { type: "button", class: "wse-padbtn wse-ok", "data-act": "pad-ok", "aria-label": "Select", text: "OK" }, pad);
                mk("button", { class: "wse-btn wse-padcancel", type: "button", "data-act": "pad-cancel", text: "Cancel selection" }, wrap);
                return {};
            },
        },
    });

    /* UI-kit alias: tombol overlay & kontrol memakai data-act lama. */
    root.querySelectorAll("[data-ui-action]").forEach((b) => {
        const a = b.dataset.uiAction;
        if (["start", "restart", "resume", "helpclose", "cheatsclose", "nextlevel"].includes(a)) b.dataset.act = a;
    });

    /* ---------- refs ---------- */
    const $ = (s, r) => (r || root).querySelector(s);
    const wrapper = ui.app;
    const gridEl = $("[data-grid]");
    const listEl = $("[data-list]");
    const hintsEl = $("[data-hints]");
    const hintWrap = $("[data-hintwrap]");
    const msgEl = $("[data-msg]");
    const statusEl = $("[data-status]");
    const cheatBadge = $("[data-cheatbadge]");
    const scoreEl = $('[data-hud="score"]');
    const bestEl = $('[data-hud="best"]');
    const timeEl = $('[data-hud="time"]');
    const bestChip = $('[data-chip="best"]');
    const ovIntro = $('[data-ov="intro"]');
    const ovOver = $('[data-ov="over"]');
    const ovPause = $('[data-ov="pause"]');
    const ovHelp = $('[data-ov="help"]');
    const ovCheats = $('[data-ov="cheats"]');
    const introMeta = $("[data-intro-meta]");
    const overTitle = $("[data-over-title]");
    const overSub = $("[data-over-sub]");
    const overLevel = $("[data-over-level]");
    const padCancel = $('[data-act="pad-cancel"]');
    const cheatBtns = {
        reveal: $('[data-cheat="reveal"]'),
        hint: $('[data-act="cheat-hint"]'),
        find: $('[data-act="cheat-find"]'),
        solve: $('[data-act="cheat-solve"]'),
    };

    const cellEls = [];
    for (let r = 0; r < SIZE; r++) {
        cellEls.push([]);
        for (let c = 0; c < SIZE; c++) {
            const d = document.createElement("div");
            d.className = "wse-cell";
            d.dataset.cell = "1";
            d.dataset.r = r;
            d.dataset.c = c;
            gridEl.appendChild(d);
            cellEls[r].push(d);
        }
    }

    /* ---------- puzzle cache & helpers ---------- */
    function ensurePuzzle() {
        if (!state) return;
        const levelNum = Math.max(1, Math.floor(Number(state.levelNum) || 1));
        if (!puzzle || puzzle.levelNum !== levelNum) {
            puzzle = makePuzzleForLevel(levelNum);
            gridSeed = -1;
            if (!Array.isArray(state.found) || state.found.length !== puzzle.placed.length) {
                state.found = Array(puzzle.placed.length).fill(false);
            }
        } else if (!Array.isArray(state.found) || state.found.length !== puzzle.placed.length) {
            state.found = Array(puzzle.placed.length).fill(false);
        }
    }
    function placedView() {
        return puzzle.placed.map((p, i) => ({
            word: p.word, cells: p.cells, found: !!state.found[i],
        }));
    }
    function unfoundList() {
        return puzzle.placed
            .map((p, i) => ({ p, i }))
            .filter((x) => !state.found[x.i]);
    }
    function foundCount() {
        let n = 0;
        for (let i = 0; i < state.found.length; i++) if (state.found[i]) n++;
        return n;
    }
    function elapsed() {
        if (!state || !state.startAt) return 0;
        const end = state.phase === "over" ? state.endAt : now();
        return Math.max(0, Math.floor((end - state.startAt) / 1000));
    }
    function note(text) {
        localNote = text;
        if (noteTimer) cancelLater(noteTimer);
        noteTimer = later(() => { localNote = ""; noteTimer = null; render(); }, 1800);
    }
    function flashCells(cells, cls) {
        if (flashTimer) cancelLater(flashTimer);
        activeFlash = { set: new Set(cells.map((rc) => key(rc[0], rc[1]))), cls };
        flashTimer = later(() => { activeFlash = null; flashTimer = null; render(); }, 700);
    }
    function addHint() {
        const un = unfoundList().filter((x) => !state.hints.some((h) => h.word === x.p.word));
        if (!un.length) return false;
        const { p } = un[(Math.random() * un.length) | 0];
        state.hints.push({ word: p.word, r: p.cells[0][0], c: p.cells[0][1], ts: now() });
        return true;
    }
    function finish() {
        state.phase = "over";
        state.endAt = now();
        const t = elapsed();
        const ln = state.levelNum;
        const prev = bestForLevel(ln);
        if (prev == null || t < prev) {
            progress.bestByLevel[String(ln)] = t;
            recordNote = " New best!";
        }
        if (ln >= progress.unlocked) progress.unlocked = Math.min(9999, ln + 1);
        saveProgress(progress);
        best = bestForLevel(ln);
    }

    /* ---------- render ---------- */
    function render() {
        if (!state) return;
        ensurePuzzle();

        if (gridSeed !== puzzle.levelNum) {
            for (let r = 0; r < SIZE; r++)
                for (let c = 0; c < SIZE; c++)
                    cellEls[r][c].textContent = puzzle.grid[r][c];
            gridSeed = puzzle.levelNum;
        }

        const active = state.phase === "play" && !helpOpen && !cheatOpen && !paused;
        const reveal = new Set(), hintSet = new Set(), pulseSet = new Set();
        puzzle.placed.forEach((p, i) => {
            if (!state.found[i] && cheats.reveal) p.cells.forEach((rc) => reveal.add(key(rc[0], rc[1])));
        });
        state.hints.forEach((h) => {
            const idx = puzzle.placed.findIndex((p) => p.word === h.word);
            if (idx === -1 || state.found[idx]) return;
            hintSet.add(key(h.r, h.c));
            if (now() - h.ts < 4000) pulseSet.add(key(h.r, h.c));
        });
        const sel = new Set();
        if (state.phase === "play" && anchor) {
            const line = cur ? lineCells(anchor[0], anchor[1], cur[0], cur[1]) : null;
            (line || [anchor, cur].filter(Boolean)).forEach((rc) => sel.add(key(rc[0], rc[1])));
        }

        for (let r = 0; r < SIZE; r++)
            for (let c = 0; c < SIZE; c++) {
                const k = key(r, c);
                let cls = "wse-cell";
                if (state.found.some((f, i) => f && puzzle.placed[i].cells.some((rc) => rc[0] === r && rc[1] === c))) cls += " wse-found";
                else if (reveal.has(k)) cls += " wse-reveal";
                if (hintSet.has(k)) cls += " wse-hint" + (pulseSet.has(k) ? " wse-hintpulse" : "");
                if (sel.has(k) && !cls.includes("wse-found")) cls += " wse-sel";
                if (activeFlash && activeFlash.set.has(k)) cls += " " + activeFlash.cls;
                if (active && cursor[0] === r && cursor[1] === c) cls += " wse-cur";
                cellEls[r][c].className = cls;
            }

        listEl.innerHTML = puzzle.placed.map((p, i) => {
            const done = !!state.found[i];
            const coord = cheats.reveal && !done
                ? '<em class="wse-coord">R' + (p.cells[0][0] + 1) + "C" + (p.cells[0][1] + 1) + "</em>" : "";
            return '<li class="wse-item' + (done ? " wse-done" : "") + '">' +
                '<span class="wse-word">' + p.word + "</span>" + coord + "</li>";
        }).join("");

        hintWrap.hidden = state.hints.length === 0;
        hintsEl.innerHTML = state.hints.map((h) =>
            '<li class="wse-hintchip"><b>' + h.word + "</b> starts at R" + (h.r + 1) + "·C" + (h.c + 1) + "</li>"
        ).join("");

        const found = foundCount();
        const total = puzzle.placed.length;
        const levelNum = state.levelNum;
        best = bestForLevel(levelNum);
        if (scoreEl) scoreEl.textContent = found + "/" + total;
        if (timeEl) timeEl.textContent = fmt(elapsed());
        if (bestEl) bestEl.textContent = best == null ? "—" : fmt(best);
        if (bestChip) bestChip.hidden = false;
        const levelEl = root.querySelector('[data-hud="level"]');
        if (levelEl) levelEl.textContent = levelNum <= CAMPAIGN_MAX ? String(levelNum) : String(levelNum) + "+";
        statusEl.textContent = state.phase === "play" ? (active ? "Level " + levelNum : "Paused")
            : state.phase === "over" ? "Complete" : "Ready";
        cheatBadge.hidden = !cheats.reveal;

        const lm = state.lastMove;
        const lastHint = state.hints[state.hints.length - 1];
        let msg = "";
        if (localNote) msg = localNote;
        else if (lastHint && lastHint.ts > (lm ? lm.ts : 0))
            msg = "Hint unlocked: " + lastHint.word + " starts at R" + (lastHint.r + 1) + "·C" + (lastHint.c + 1) + ".";
        else if (lm && lm.ts > 0) {
            if (lm.ok) msg = lm.word === "ALL" ? "Everything solved! (cheat)" : "Found " + lm.word + " ✔";
            else msg = "No word there — try again.";
        } else if (state.phase === "play") msg = "Select a word.";
        msgEl.textContent = msg;

        ovIntro.hidden = state.phase !== "intro" || helpOpen || cheatOpen || paused;
        ovOver.hidden = state.phase !== "over" || helpOpen || cheatOpen || paused;
        ovPause.hidden = !paused || helpOpen || cheatOpen;
        ovCheats.hidden = !cheatOpen || helpOpen || paused;
        ovHelp.hidden = !helpOpen;

        if (state.phase === "intro") {
            const total = puzzle.placed.length;
            const def = getLevelDef(state.levelNum);
            const tag = state.levelNum <= CAMPAIGN_MAX ? "Level " + state.levelNum + "/" + CAMPAIGN_MAX : "Endless " + (state.levelNum - CAMPAIGN_MAX);
            introMeta.textContent = tag + " · " + (puzzle.theme || "Word Search");
            const introP = ovIntro ? ovIntro.querySelector(".gui-ov-body p") : null;
            if (introP) introP.textContent = (def ? def.theme + ": " : "") + "Find all " + total + " hidden words in the 10×10 grid. Drag, tap, or use the keyboard.";
        }
        if (state.phase === "over") {
            const total = puzzle.placed.length;
            const nextN = state.levelNum + 1;
            const nextIsEndless = nextN > CAMPAIGN_MAX;
            overTitle.textContent = "Level " + state.levelNum + " Complete!";
            overSub.textContent = "You found all " + total + " words in " + fmt(elapsed()) +
                (best != null ? " · Best " + fmt(best) + recordNote : "");
            if (overLevel) overLevel.textContent = nextIsEndless
                ? "Endless mode unlocked from level " + nextN + "."
                : "Next: Level " + nextN + (getLevelDef(nextN) ? " — " + getLevelDef(nextN).theme : "");
            const nextBtn = ovOver ? ovOver.querySelector('[data-ui-action="nextlevel"], [data-act="nextlevel"]') : null;
            if (nextBtn) {
                const lbl = nextBtn.querySelector('.gui-btn-label');
                const txt = nextIsEndless ? "Start Endless" : "Next Level";
                if (lbl) lbl.textContent = txt; else nextBtn.textContent = txt;
            }
        }

        const setCheatToggle = (b, on) => {
            if (!b) return;
            const em = b.querySelector("em");
            if (em) em.textContent = on ? "ON" : "OFF";
            b.classList.toggle("on", on);
        };
        setCheatToggle(cheatBtns.reveal, cheats.reveal);
        const canAct = state.phase === "play" && !helpOpen && !cheatOpen && !paused;
        cheatBtns.hint.disabled = !canAct;
        cheatBtns.find.disabled = !canAct || unfoundList().length === 0;
        cheatBtns.solve.disabled = !canAct;
        padCancel.disabled = !anchor;
        syncHudButtons();
    }

    /* Update label spans only — never button.textContent (it kills the icon). */
    function syncHudButtons() {
        const pbtn = root.querySelector("[data-pause]");
        if (pbtn) {
            const label = pbtn.querySelector(".gui-btn-label");
            if (label) label.textContent = paused ? "Resume" : "Pause";
            pbtn.setAttribute("aria-label", paused ? "Resume" : "Pause");
            pbtn.setAttribute("title", paused ? "Resume (P)" : "Pause (P)");
        }
        const cbtn = root.querySelector("[data-cheats]");
        if (cbtn) {
            const active = cheats.reveal;
            cbtn.classList.toggle("on", active || cheatOpen);
            const label = cbtn.querySelector(".gui-btn-label");
            if (label) label.textContent = cheatOpen ? "Close cheats" : (active ? "Cheats •" : "Cheats");
        }
        const padbtn = root.querySelector('[data-act="pad"]');
        if (padbtn) padbtn.setAttribute("aria-pressed", String(wrapper.classList.contains("wse-pad-on")));
    }

    /* ---------- state flow ---------- */
    function syncFromState() {
        ensurePuzzle();
        const lm = state.lastMove;
        if (lm && lm.ts > 0 && lm.ts !== seenMoveTs) {
            seenMoveTs = lm.ts;
            if (lm.cells && lm.cells.length) flashCells(lm.cells, lm.ok ? "wse-good" : "wse-bad");
        }
        render();
    }
    function applyAction(action) {
        if (!state || !action) return;
        ensurePuzzle();
        const t = action.type;

        if (t === "start") {
            if (state.phase !== "intro") return;
            ensurePuzzle();
            if (!Array.isArray(state.found) || state.found.length !== puzzle.placed.length) state.found = Array(puzzle.placed.length).fill(false);
            state.phase = "play";
            state.startAt = now();
        } else if (t === "restart") {
            const ln = state ? state.levelNum : (progress.unlocked || 1);
            state = freshState("play", ln);
            puzzle = null;
            gridSeed = -1;
            anchor = cur = null;
            cursor = [0, 0];
            activeFlash = null;
            seenMoveTs = 0;
            recordNote = "";
            paused = false;
            frozenAtReal = 0;
            pauseShift = 0;
            clearTimers();
            ensurePuzzle();
        } else if (t === "nextlevel") {
            const ln = Math.max(1, (state ? state.levelNum : 1) + 1);
            state = freshState("play", ln);
            puzzle = null;
            gridSeed = -1;
            anchor = cur = null;
            cursor = [0, 0];
            activeFlash = null;
            seenMoveTs = 0;
            recordNote = "";
            paused = false;
            frozenAtReal = 0;
            pauseShift = 0;
            clearTimers();
            ensurePuzzle();
        } else if (t === "select") {
            if (state.phase !== "play") return;
            const { r1, c1, r2, c2 } = action;
            if (![r1, c1, r2, c2].every((n) => Number.isInteger(n) && n >= 0 && n < SIZE)) return;
            const cells = lineCells(r1, c1, r2, c2);
            if (!cells) return;
            const hit = matchLine(puzzle.grid, r1, c1, r2, c2, placedView());
            state.moves++;
            if (hit) {
                const idx = puzzle.placed.findIndex((p) => p.word === hit.word);
                if (idx !== -1 && !state.found[idx]) {
                    state.found[idx] = true;
                    state.misses = 0;
                    state.lastMove = { ts: now(), ok: true, word: hit.word, cells };
                    if (state.found.every(Boolean)) finish();
                }
            } else {
                state.misses++;
                state.lastMove = { ts: now(), ok: false, word: "", cells };
                if (state.misses >= 2) { addHint(); state.misses = 0; }
            }
        } else if (t === "hint") {
            if (state.phase !== "play") return;
            addHint();
        } else if (t === "solve") {
            if (state.phase !== "play") return;
            state.found = state.found.map(() => true);
            state.lastMove = { ts: now(), ok: true, word: "ALL", cells: [] };
            finish();
        } else return;

        syncFromState();
    }

    function submitAction(action) { applyAction(action); }

    /* ---------- selection: mouse / touch / keyboard / pad ---------- */
    function cellFromPoint(x, y) {
        const el = document.elementFromPoint(x, y);
        const c = el && el.closest ? el.closest("[data-cell]") : null;
        if (!c || !gridEl.contains(c)) return null;
        return [+c.dataset.r, +c.dataset.c];
    }
    function trySelect(a, b) {
        if (!a || !b) return;
        const line = lineCells(a[0], a[1], b[0], b[1]);
        if (!line) { note("Straight lines only — across, down or diagonal."); return; }
        submitAction({ type: "select", r1: a[0], c1: a[1], r2: b[0], c2: b[1] });
        anchor = cur = null;
    }
    function confirmSelect() {
        if (!state || state.phase !== "play" || helpOpen || cheatOpen || paused) return;
        if (!anchor) { anchor = [...cursor]; cur = [...cursor]; }
        else if (cur && cur[0] === anchor[0] && cur[1] === anchor[1]) anchor = cur = null;
        else trySelect(anchor, cur || cursor);
        render();
    }
    function stepCursor(v) {
        if (helpOpen || cheatOpen || paused) return;
        cursor = [clamp(cursor[0] + v[0]), clamp(cursor[1] + v[1])];
        if (anchor) cur = [...cursor];
        render();
    }

    function onGridDown(e) {
        if (!state || state.phase !== "play" || helpOpen || cheatOpen || paused) return;
        const cell = e.target.closest && e.target.closest("[data-cell]");
        if (!cell) return;
        e.preventDefault();
        try { gridEl.setPointerCapture(e.pointerId); } catch (_) { /* unsupported */ }
        const rc = [+cell.dataset.r, +cell.dataset.c];
        if (anchor && (rc[0] !== anchor[0] || rc[1] !== anchor[1])) {
            dragMode = "complete"; cur = rc;
        } else {
            dragMode = "fresh"; anchor = rc; cur = rc; cursor = [...rc];
        }
        dragging = true;
        render();
    }
    function onGridMove(e) {
        if (!dragging) return;
        const rc = cellFromPoint(e.clientX, e.clientY);
        if (rc) { cur = rc; cursor = [...rc]; render(); }
    }
    function onGridCancel() {
        dragging = false;
        cur = anchor ? [...anchor] : null;
        render();
    }
    function onDocPointerUp(e) {
        stopPadRepeat();
        if (!dragging) return;
        dragging = false;
        cur = cellFromPoint(e.clientX, e.clientY) || cur;
        if (anchor && cur) {
            if (cur[0] === anchor[0] && cur[1] === anchor[1]) {
                if (dragMode === "complete") anchor = cur = null; /* tap sama = batal */
                /* tap pertama: anchor tetap menunggu ujung kedua */
            } else trySelect(anchor, cur);
        }
        render();
    }

    /* virtual D-pad (mobile) — tahan tombol arah untuk repeat */
    const PAD_DIRS = { up: [-1, 0], down: [1, 0], left: [0, -1], right: [0, 1] };
    function stopPadRepeat() {
        if (padRepeat) { clearInterval(padRepeat); padRepeat = null; }
    }
    function padPointerDown(e) {
        const b = e.target.closest && e.target.closest("[data-dir]");
        if (!b || !root.contains(b)) return;
        e.preventDefault();
        const v = PAD_DIRS[b.dataset.dir];
        if (!v) return;
        stepCursor(v);
        stopPadRepeat();
        padRepeat = setInterval(() => stepCursor(v), 150);
    }

    /* keyboard (desktop) */
    const KEYMAP = {
        ArrowUp: [-1, 0], ArrowDown: [1, 0], ArrowLeft: [0, -1], ArrowRight: [0, 1],
        w: [-1, 0], s: [1, 0], a: [0, -1], d: [0, 1],
    };
    /* Overlays are mutually exclusive and share the frozen clock. */
    function toggleHelp(on) {
        helpOpen = typeof on === "boolean" ? on : !helpOpen;
        if (helpOpen) { cheatOpen = false; paused = false; }
        stopPadRepeat();
        syncFreeze();
        render();
    }
    function toggleCheats(on) {
        cheatOpen = typeof on === "boolean" ? on : !cheatOpen;
        if (cheatOpen) { helpOpen = false; paused = false; }
        stopPadRepeat();
        syncFreeze();
        render();
    }
    function setPaused(on) {
        paused = typeof on === "boolean" ? on : !paused;
        if (paused) { helpOpen = false; cheatOpen = false; }
        stopPadRepeat();
        syncFreeze();
        render();
    }
    function togglePad() {
        const on = wrapper.classList.toggle("wse-pad-on");
        const b = root.querySelector('[data-act="pad"]');
        if (b) b.setAttribute("aria-pressed", String(on));
    }
    function restartGame() {
        if (!state) return;
        paused = false;
        frozenAtReal = 0;
        pauseShift = 0;
        clearTimers();
        stopPadRepeat();
        submitAction({ type: "restart" });
    }

    function onKey(e) {
        if (!root.isConnected || e.defaultPrevented) return;
        const t = e.target;
        if (t && t.closest && t.closest('input,textarea,select,[contenteditable="true"]')) return;
        if (e.ctrlKey || e.metaKey || e.altKey) return;
        const k = e.key, code = e.code || "";
        const hit = (c) => code === c || String(k).toLowerCase() === c.slice(3).toLowerCase();
        /* priority: help → cheats → pause/Escape → restart → game actions */
        if (hit("KeyH") || k === "?") { toggleHelp(); e.preventDefault(); return; }
        if (hit("KeyC")) { if (!helpOpen) toggleCheats(); e.preventDefault(); return; }
        if (hit("KeyP")) {
            if (helpOpen) toggleHelp(false);
            else if (cheatOpen) toggleCheats(false);
            else setPaused();
            e.preventDefault(); return;
        }
        if (k === "Escape") {
            if (helpOpen) toggleHelp(false);
            else if (cheatOpen) toggleCheats(false);
            else if (paused) setPaused(false);
            else if (anchor) { anchor = cur = null; render(); }
            e.preventDefault(); return;
        }
        if (hit("KeyR") || hit("KeyN")) { restartGame(); e.preventDefault(); return; }
        if (hit("KeyG")) { togglePad(); e.preventDefault(); return; }
        if (helpOpen || cheatOpen || paused) return;
        if (!state) return;
        const onButton = t && t.closest && t.closest("button");
        if (state.phase === "intro" && (k === "Enter" || k === " ") && !onButton) {
            submitAction({ type: "start" }); e.preventDefault(); return;
        }
        const mv = KEYMAP[k] || KEYMAP[String(k).toLowerCase()];
        if (mv) { stepCursor(mv); e.preventDefault(); return; }
        if ((k === "Enter" || k === " ") && !onButton) { confirmSelect(); e.preventDefault(); }
    }

    /* ---------- click delegation ---------- */
    function cheatFind() {
        if (!state || state.phase !== "play" || helpOpen || cheatOpen || paused) return;
        ensurePuzzle();
        const un = unfoundList();
        if (!un.length) return;
        const { p } = un[(Math.random() * un.length) | 0];
        const a = p.cells[0], b = p.cells[p.cells.length - 1];
        submitAction({ type: "select", r1: a[0], c1: a[1], r2: b[0], c2: b[1] });
    }
    function handleClick(e) {
        const el = e.target.closest && e.target.closest("[data-exit],[data-act],[data-help],[data-cheats],[data-pause],[data-restart]");
        if (!el || !root.contains(el)) return;
        if (el.hasAttribute("data-exit")) { onExit(); return; }
        if (el.hasAttribute("data-help")) { toggleHelp(); return; }
        if (el.hasAttribute("data-cheats")) { toggleCheats(); return; }
        if (el.hasAttribute("data-pause")) { setPaused(); return; }
        if (el.hasAttribute("data-restart")) { restartGame(); return; }
        switch (el.dataset.act) {
            case "start": submitAction({ type: "start" }); break;
            case "restart": restartGame(); break;
            case "nextlevel": submitAction({ type: "nextlevel" }); break;
            case "help": toggleHelp(); break;
            case "helpclose": toggleHelp(false); break;
            case "cheats": toggleCheats(); break;
            case "cheatsclose": toggleCheats(false); break;
            case "resume": setPaused(false); break;
            case "pad": togglePad(); break;
            case "pad-ok": confirmSelect(); break;
            case "pad-cancel": anchor = cur = null; render(); break;
            case "cheat-reveal": cheats.reveal = !cheats.reveal; render(); break;
            case "cheat-hint": if (state && state.phase === "play") submitAction({ type: "hint" }); break;
            case "cheat-find": cheatFind(); break;
            case "cheat-solve": if (state && state.phase === "play") submitAction({ type: "solve" }); break;
        }
    }

    /* ---------- wiring ---------- */
    root.addEventListener("click", handleClick);
    root.addEventListener("pointerdown", padPointerDown);
    gridEl.addEventListener("pointerdown", onGridDown);
    gridEl.addEventListener("pointermove", onGridMove);
    gridEl.addEventListener("pointercancel", onGridCancel);
    document.addEventListener("pointerup", onDocPointerUp);
    document.addEventListener("keydown", onKey);
    tickTimer = setInterval(() => {
        if (frozen()) return;
        if (state && state.phase !== "intro" && timeEl) timeEl.textContent = fmt(elapsed());
    }, 500);
    syncFreeze();

    state = freshState("intro", progress.unlocked || 1);
    render();

    return {
        destroy() {
      removeGameStyle(((typeof META!=="undefined"&&META.id)||"word-search"));
            root.removeEventListener("click", handleClick);
            root.removeEventListener("pointerdown", padPointerDown);
            gridEl.removeEventListener("pointerdown", onGridDown);
            gridEl.removeEventListener("pointermove", onGridMove);
            gridEl.removeEventListener("pointercancel", onGridCancel);
            document.removeEventListener("pointerup", onDocPointerUp);
            document.removeEventListener("keydown", onKey);
            if (tickTimer) clearInterval(tickTimer);
            clearTimers();
            stopPadRepeat();
            state = null;
            root.replaceChildren();
        },
    };
}
