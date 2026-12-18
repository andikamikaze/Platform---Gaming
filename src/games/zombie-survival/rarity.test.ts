import { describe, expect, it } from "vitest";
import { PIXEL_ICON_ROWS } from "../../assets/generated/pixel-icons.generated";
import {
  ABILITIES,
  RARITY,
  RARITY_ORDER,
  SKILLS,
  STAT_CAPS,
  computeStats,
  mulberry32,
  pickDraft,
  pickRarity,
  skillAvailable,
  type AbilityDef,
  type AbilityId,
  type SkillCounts,
  type SkillDef,
} from "./logic";

describe("rarity table", () => {
  /** The 50 passive names requested for Zombie Survival. */
  const REQUESTED_POWERUPS = [
    "Berserker Core",
    "Critical Lens",
    "Deadly Precision",
    "Executioner Mark",
    "Glass Cannon",
    "Armor Breaker",
    "Combo Master",
    "Bloodlust",
    "Heavy Impact",
    "Piercing Soul",
    "Fire Essence",
    "Frost Heart",
    "Thunder Core",
    "Venom Blood",
    "Shadow Essence",
    "Elemental Mastery",
    "Burning Soul",
    "Frozen Curse",
    "Chain Reaction",
    "Elemental Overload",
    "Vitality Stone",
    "Iron Skin",
    "Regeneration Core",
    "Vampire Fang",
    "Second Chance",
    "Energy Shield",
    "Thorns Armor",
    "Evasion Boots",
    "Last Stand",
    "Healing Harvest",
    "Swift Boots",
    "Quick Hands",
    "Cooldown Engine",
    "Extended Power",
    "Range Amplifier",
    "Lucky Charm",
    "Treasure Hunter",
    "Experience Magnet",
    "Fortune Core",
    "Resource Saver",
    "Doppelganger",
    "Echo Soul",
    "Soul Collector",
    "Overcharge",
    "Explosive Blood",
    "Spirit Companion",
    "Momentum Drive",
    "Adaptation Core",
    "Combo Evolution",
    "Chaos Relic",
  ] as const;

  /** The 50 active skill names requested for Zombie Survival. */
  const REQUESTED_SKILLS = [
    "Fireball",
    "Triple Shot",
    "Piercing Bolt",
    "Homing Missile",
    "Ricochet Arrow",
    "Split Projectile",
    "Heavy Cannon",
    "Spiral Shot",
    "Boomerang Blade",
    "Chain Lightning",
    "Meteor Strike",
    "Flame Nova",
    "Ice Storm",
    "Poison Cloud",
    "Earthquake",
    "Thunder Field",
    "Shadow Explosion",
    "Holy Rain",
    "Spinning Blades",
    "Gravity Well",
    "Whirlwind Slash",
    "Dash Strike",
    "Ground Slam",
    "Shadow Dash",
    "Blade Dance",
    "Uppercut",
    "Phantom Slash",
    "Execution Strike",
    "Counter Attack",
    "Spin Attack",
    "Spirit Wolves",
    "Skeleton Army",
    "Fire Turret",
    "Ice Golem",
    "Shadow Clone",
    "Lightning Familiar",
    "Healing Fairy",
    "Phantom Archer",
    "Explosive Drone",
    "Guardian Spirit",
    "Berserk Mode",
    "Time Freeze",
    "Blood Sacrifice",
    "Invisibility",
    "Divine Shield",
    "Soul Drain",
    "Time Warp",
    "Dragon Transformation",
    "Void Rift",
    "Apocalypse",
  ] as const;

  it("ships every requested powerup name", () => {
    const names = new Set(SKILLS.map((skill) => skill.name));
    expect(REQUESTED_POWERUPS.filter((name) => !names.has(name))).toEqual([]);
  });

  it("ships every requested active skill name", () => {
    const names = new Set(SKILLS.map((skill) => skill.name));
    expect(REQUESTED_SKILLS.filter((name) => !names.has(name))).toEqual([]);
  });

  it("maps every requested skill name to the matching ability", () => {
    const all: readonly SkillDef[] = SKILLS;
    for (const name of REQUESTED_SKILLS) {
      const skill = all.find((entry) => entry.name === name);
      expect(skill, name).toBeDefined();
      expect(skill?.ability, name).toBeDefined();
      if (!skill?.ability) continue;
      expect(ABILITIES[skill.ability].name, name).toBe(name);
    }
  });

  it("gives every active ability a skill that grants it", () => {
    const all: readonly SkillDef[] = SKILLS;
    const granted = new Set(
      all.map((skill) => skill.ability).filter((id): id is AbilityId => id !== undefined),
    );
    for (const id of Object.keys(ABILITIES) as AbilityId[]) {
      expect(granted.has(id), id).toBe(true);
    }
  });

  it("resolves every ability and summon icon", () => {
    const names = PIXEL_ICON_ROWS as Record<string, readonly string[]>;
    for (const def of Object.values(ABILITIES) as AbilityDef[]) {
      expect(names[def.icon], `${def.id} icon`).toBeDefined();
      if (def.summon) expect(names[def.summon.icon], `${def.id} summon icon`).toBeDefined();
    }
  });

  it("sums to one hundred percent", () => {
    const total = RARITY_ORDER.reduce((sum, rarity) => sum + RARITY[rarity].w, 0);
    expect(total).toBe(100);
  });

  it("gives every rarity a label, a pip count and a flat tag pair", () => {
    expect(RARITY_ORDER.map((rarity) => RARITY[rarity].label)).toEqual([
      "Common",
      "Uncommon",
      "Rare",
      "Epic",
      "Legendary",
    ]);
    expect(RARITY_ORDER.map((rarity) => RARITY[rarity].pips)).toEqual([0, 1, 2, 3, 4]);
    expect(new Set(RARITY_ORDER.map((rarity) => RARITY[rarity].bg)).size).toBe(5);
  });

  it("keeps at least four skills in every tier", () => {
    for (const rarity of RARITY_ORDER) {
      expect(SKILLS.filter((skill) => skill.rarity === rarity).length).toBeGreaterThanOrEqual(4);
    }
  });

  it("rolls the documented distribution", () => {
    const rnd = mulberry32(0x5eed);
    const rolls = 100_000;
    const counts = new Map(RARITY_ORDER.map((rarity) => [rarity, 0]));
    for (let i = 0; i < rolls; i += 1) {
      const rarity = pickRarity(rnd);
      counts.set(rarity, (counts.get(rarity) ?? 0) + 1);
    }
    for (const rarity of RARITY_ORDER) {
      expect(Math.abs((counts.get(rarity) ?? 0) / rolls - RARITY[rarity].w / 100)).toBeLessThan(0.01);
    }
  });

  it("drafts three unique skills and honours availability", () => {
    const first = pickDraft(mulberry32(7));
    expect(first).toHaveLength(3);
    expect(new Set(first).size).toBe(3);

    const picked = pickDraft(mulberry32(7), (skill) => skill.id !== first[0]);
    expect(picked).not.toContain(first[0]);
  });

  it("can reach every rarity across drafts", () => {
    const seen = new Set<string>();
    for (let seed = 1; seed <= 200; seed += 1) {
      for (const id of pickDraft(mulberry32(seed))) {
        seen.add(RARITY[SKILLS.find((skill) => skill.id === id)!.rarity].label);
      }
    }
    expect(seen).toEqual(new Set(RARITY_ORDER.map((rarity) => RARITY[rarity].label)));
  });
});

describe("stack caps", () => {
  it("keeps every percentage stat inside its cap", () => {
    const maxed = {
      power: 40,
      swift: 40,
      frenzy: 40,
      crit: 40,
      frost: 40,
      dash: 40,
      "iron-skin": 40,
      "evasion-boots": 40,
      orbit: 40,
      "time-warp": 8,
      "glass-cannon": 40,
    } as SkillCounts;
    const stats = computeStats(maxed);
    expect(stats.spdMul).toBeLessThanOrEqual(STAT_CAPS.spdMul);
    expect(stats.cdMul).toBeGreaterThanOrEqual(STAT_CAPS.cdMul);
    expect(stats.crit).toBeLessThanOrEqual(STAT_CAPS.crit);
    expect(stats.slow).toBeLessThanOrEqual(STAT_CAPS.slow);
    expect(stats.dashCd).toBeGreaterThanOrEqual(STAT_CAPS.dashCd);
    expect(stats.orbits).toBeLessThanOrEqual(STAT_CAPS.orbits);
    expect(stats.damageReduction).toBeLessThanOrEqual(STAT_CAPS.damageReduction);
    expect(stats.evade).toBeLessThanOrEqual(STAT_CAPS.evade);
    expect(stats.enemySpdMul).toBeGreaterThanOrEqual(STAT_CAPS.enemySpdMul);
    expect(stats.maxHp).toBeGreaterThanOrEqual(STAT_CAPS.minHp);
  });

  it("keeps unique legendary stacks limited", () => {
    const all: readonly SkillDef[] = SKILLS;
    const unique = all.find((skill) => skill.maxStacks === 1);
    expect(unique).toBeDefined();
    expect(skillAvailable(unique!, 0)).toBe(true);
    expect(skillAvailable(unique!, 1)).toBe(false);
    const unlimited = all.find((skill) => skill.maxStacks === undefined);
    expect(unlimited).toBeDefined();
    expect(skillAvailable(unlimited!, 99)).toBe(true);
  });
});
