/*
 * Blackjack campaign data. Levels 1-100 are the handcrafted bankroll/target
 * scenarios from Gaming/blackjack.js (the legacy LEVELS table, extracted
 * verbatim); 101+ is the legacy endless generator, deterministic per index.
 */
import { staticLevels } from "../../engine/levels/campaign";
import type { LevelCampaign, LevelEnvelope } from "../../engine/levels/types";
import type { BlackjackLevel, BlackjackLevelData } from "./logic";

export const CAMPAIGN_LEVELS = 100;

interface LegacyLevel extends BlackjackLevelData {
  id: number;
}

/**
 * The 100 legacy scenarios, in their original order:
 * { id, startBank, target, maxRounds, seed }.
 */
const LEGACY_LEVELS: readonly LegacyLevel[] = [
  {"id":1,"startBank":200,"target":222,"maxRounds":12,"seed":7137},
  {"id":2,"startBank":200,"target":224,"maxRounds":12,"seed":7274},
  {"id":3,"startBank":200,"target":225,"maxRounds":12,"seed":7411},
  {"id":4,"startBank":200,"target":227,"maxRounds":12,"seed":7548},
  {"id":5,"startBank":200,"target":229,"maxRounds":12,"seed":7685},
  {"id":6,"startBank":200,"target":231,"maxRounds":12,"seed":7822},
  {"id":7,"startBank":200,"target":233,"maxRounds":12,"seed":7959},
  {"id":8,"startBank":200,"target":234,"maxRounds":12,"seed":8096},
  {"id":9,"startBank":200,"target":236,"maxRounds":12,"seed":8233},
  {"id":10,"startBank":200,"target":238,"maxRounds":12,"seed":8370},
  {"id":11,"startBank":180,"target":220,"maxRounds":11,"seed":8507},
  {"id":12,"startBank":180,"target":222,"maxRounds":11,"seed":8644},
  {"id":13,"startBank":180,"target":223,"maxRounds":11,"seed":8781},
  {"id":14,"startBank":180,"target":225,"maxRounds":11,"seed":8918},
  {"id":15,"startBank":180,"target":227,"maxRounds":11,"seed":9055},
  {"id":16,"startBank":180,"target":229,"maxRounds":11,"seed":9192},
  {"id":17,"startBank":180,"target":231,"maxRounds":11,"seed":9329},
  {"id":18,"startBank":180,"target":232,"maxRounds":11,"seed":9466},
  {"id":19,"startBank":180,"target":234,"maxRounds":11,"seed":9603},
  {"id":20,"startBank":180,"target":234,"maxRounds":11,"seed":9740},
  {"id":21,"startBank":180,"target":238,"maxRounds":11,"seed":9877},
  {"id":22,"startBank":180,"target":240,"maxRounds":11,"seed":10014},
  {"id":23,"startBank":180,"target":241,"maxRounds":11,"seed":10151},
  {"id":24,"startBank":180,"target":243,"maxRounds":11,"seed":10288},
  {"id":25,"startBank":180,"target":245,"maxRounds":11,"seed":10425},
  {"id":26,"startBank":180,"target":247,"maxRounds":10,"seed":10562},
  {"id":27,"startBank":180,"target":249,"maxRounds":10,"seed":10699},
  {"id":28,"startBank":180,"target":250,"maxRounds":10,"seed":10836},
  {"id":29,"startBank":180,"target":252,"maxRounds":10,"seed":10973},
  {"id":30,"startBank":180,"target":254,"maxRounds":10,"seed":11110},
  {"id":31,"startBank":160,"target":236,"maxRounds":10,"seed":11247},
  {"id":32,"startBank":160,"target":238,"maxRounds":10,"seed":11384},
  {"id":33,"startBank":160,"target":239,"maxRounds":10,"seed":11521},
  {"id":34,"startBank":160,"target":241,"maxRounds":10,"seed":11658},
  {"id":35,"startBank":160,"target":243,"maxRounds":10,"seed":11795},
  {"id":36,"startBank":160,"target":245,"maxRounds":10,"seed":11932},
  {"id":37,"startBank":160,"target":247,"maxRounds":10,"seed":12069},
  {"id":38,"startBank":160,"target":248,"maxRounds":10,"seed":12206},
  {"id":39,"startBank":160,"target":250,"maxRounds":10,"seed":12343},
  {"id":40,"startBank":160,"target":252,"maxRounds":11,"seed":12480},
  {"id":41,"startBank":160,"target":254,"maxRounds":10,"seed":12617},
  {"id":42,"startBank":160,"target":256,"maxRounds":10,"seed":12754},
  {"id":43,"startBank":160,"target":257,"maxRounds":10,"seed":12891},
  {"id":44,"startBank":160,"target":259,"maxRounds":10,"seed":13028},
  {"id":45,"startBank":160,"target":261,"maxRounds":10,"seed":13165},
  {"id":46,"startBank":160,"target":263,"maxRounds":9,"seed":13302},
  {"id":47,"startBank":160,"target":265,"maxRounds":9,"seed":13439},
  {"id":48,"startBank":160,"target":266,"maxRounds":9,"seed":13576},
  {"id":49,"startBank":160,"target":268,"maxRounds":9,"seed":13713},
  {"id":50,"startBank":160,"target":275,"maxRounds":9,"seed":13850},
  {"id":51,"startBank":160,"target":272,"maxRounds":9,"seed":13987},
  {"id":52,"startBank":160,"target":275,"maxRounds":9,"seed":14124},
  {"id":53,"startBank":160,"target":277,"maxRounds":9,"seed":14261},
  {"id":54,"startBank":160,"target":280,"maxRounds":9,"seed":14398},
  {"id":55,"startBank":160,"target":282,"maxRounds":9,"seed":14535},
  {"id":56,"startBank":160,"target":284,"maxRounds":9,"seed":14672},
  {"id":57,"startBank":160,"target":287,"maxRounds":9,"seed":14809},
  {"id":58,"startBank":160,"target":289,"maxRounds":9,"seed":14946},
  {"id":59,"startBank":160,"target":292,"maxRounds":9,"seed":15083},
  {"id":60,"startBank":160,"target":294,"maxRounds":9,"seed":15220},
  {"id":61,"startBank":150,"target":286,"maxRounds":9,"seed":15357},
  {"id":62,"startBank":150,"target":289,"maxRounds":9,"seed":15494},
  {"id":63,"startBank":150,"target":291,"maxRounds":9,"seed":15631},
  {"id":64,"startBank":150,"target":294,"maxRounds":9,"seed":15768},
  {"id":65,"startBank":150,"target":296,"maxRounds":9,"seed":15905},
  {"id":66,"startBank":150,"target":298,"maxRounds":9,"seed":16042},
  {"id":67,"startBank":150,"target":301,"maxRounds":9,"seed":16179},
  {"id":68,"startBank":150,"target":303,"maxRounds":9,"seed":16316},
  {"id":69,"startBank":150,"target":306,"maxRounds":9,"seed":16453},
  {"id":70,"startBank":150,"target":308,"maxRounds":9,"seed":16590},
  {"id":71,"startBank":150,"target":310,"maxRounds":8,"seed":16727},
  {"id":72,"startBank":150,"target":313,"maxRounds":8,"seed":16864},
  {"id":73,"startBank":150,"target":315,"maxRounds":8,"seed":17001},
  {"id":74,"startBank":150,"target":318,"maxRounds":8,"seed":17138},
  {"id":75,"startBank":155,"target":320,"maxRounds":8,"seed":17275},
  {"id":76,"startBank":150,"target":322,"maxRounds":8,"seed":17412},
  {"id":77,"startBank":150,"target":325,"maxRounds":8,"seed":17549},
  {"id":78,"startBank":150,"target":327,"maxRounds":8,"seed":17686},
  {"id":79,"startBank":150,"target":330,"maxRounds":8,"seed":17823},
  {"id":80,"startBank":150,"target":332,"maxRounds":8,"seed":17960},
  {"id":81,"startBank":150,"target":334,"maxRounds":8,"seed":18097},
  {"id":82,"startBank":150,"target":337,"maxRounds":8,"seed":18234},
  {"id":83,"startBank":150,"target":339,"maxRounds":8,"seed":18371},
  {"id":84,"startBank":150,"target":342,"maxRounds":8,"seed":18508},
  {"id":85,"startBank":150,"target":344,"maxRounds":8,"seed":18645},
  {"id":86,"startBank":140,"target":336,"maxRounds":8,"seed":18782},
  {"id":87,"startBank":140,"target":339,"maxRounds":8,"seed":18919},
  {"id":88,"startBank":140,"target":341,"maxRounds":8,"seed":19056},
  {"id":89,"startBank":140,"target":344,"maxRounds":8,"seed":19193},
  {"id":90,"startBank":140,"target":351,"maxRounds":8,"seed":19330},
  {"id":91,"startBank":140,"target":348,"maxRounds":7,"seed":19467},
  {"id":92,"startBank":140,"target":351,"maxRounds":7,"seed":19604},
  {"id":93,"startBank":140,"target":353,"maxRounds":7,"seed":19741},
  {"id":94,"startBank":140,"target":356,"maxRounds":7,"seed":19878},
  {"id":95,"startBank":140,"target":358,"maxRounds":7,"seed":20015},
  {"id":96,"startBank":140,"target":360,"maxRounds":7,"seed":20152},
  {"id":97,"startBank":140,"target":363,"maxRounds":7,"seed":20289},
  {"id":98,"startBank":140,"target":365,"maxRounds":7,"seed":20426},
  {"id":99,"startBank":140,"target":368,"maxRounds":7,"seed":20563},
  {"id":100,"startBank":140,"target":380,"maxRounds":7,"seed":20700}
];

/** The legacy campaign payloads without the legacy numeric id. */
export const BLACKJACK_LEVELS: readonly BlackjackLevelData[] = LEGACY_LEVELS.map(
  ({ startBank, target, maxRounds, seed }) => ({ startBank, target, maxRounds, seed }),
);

/** Rough 1-10 curve from how much bankroll each round must earn. */
export function difficultyFor(index: number): number {
  const level = BLACKJACK_LEVELS[index - 1];
  if (!level) return 10;
  const perRound = (level.target - level.startBank) / Math.max(1, level.maxRounds);
  return Math.max(1, Math.min(10, Math.round(perRound / 4)));
}

/** Legacy endless generator (generateLevel) for level 101+. */
export function generateEndlessLevel(index: number): LevelEnvelope<BlackjackLevelData> {
  const n = Math.max(CAMPAIGN_LEVELS + 1, Math.trunc(index) || 0);
  const step = Math.max(1, n - CAMPAIGN_LEVELS);
  let startBank = Math.max(120, 160 - Math.floor(step / 12) * 5);
  const target = startBank + 210 + Math.floor(step * 4.5) + Math.floor(step / 5) * 4;
  const maxRounds = Math.max(5, 8 - Math.floor(step / 25));
  // Legacy target grows without bound while the bankroll floor stops at 120.
  // Once the target is more than 4x the bank, scale the bankroll up so deep
  // endless levels stay in the late-campaign difficulty band instead of
  // becoming mathematically unreachable.
  if (target > startBank * 4) startBank = Math.ceil(target / 3 / 5) * 5;
  const seed = 50000 + n * 173 + (n % 7) * 29;
  return {
    id: `blackjack-${n}`,
    index: n,
    difficulty: 10,
    data: { startBank, target, maxRounds, seed },
  };
}

export const blackjackCampaign: LevelCampaign<BlackjackLevelData> = {
  gameId: "blackjack",
  levels: staticLevels("blackjack", BLACKJACK_LEVELS, { difficulty: difficultyFor }),
  generate: generateEndlessLevel,
};

/** Level for gameplay: static 1-100, seeded endless 101+. */
export function levelConfig(index: number): BlackjackLevel {
  const safe = Math.max(1, Math.floor(index) || 1);
  const staticLevel = safe <= CAMPAIGN_LEVELS ? blackjackCampaign.levels[safe - 1] : undefined;
  const data = staticLevel?.data ?? generateEndlessLevel(safe).data;
  return { num: safe, ...data, endless: safe > CAMPAIGN_LEVELS };
}

export function levelLabel(index: number): string {
  return index <= CAMPAIGN_LEVELS ? `${index}/${CAMPAIGN_LEVELS}` : `E${index - CAMPAIGN_LEVELS}`;
}
