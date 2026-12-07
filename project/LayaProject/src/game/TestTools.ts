import { PATROL_SKILL_CARDS } from "../config/CardDrawConfig";
import { FEATURE_WINS } from "../config/DailyTaskConfig";
import { BOSS_INTERVAL_NIGHTS } from "../config/EnemyConfig";
import { HERO_CARD_ROSTER, HERO_CARDS } from "../config/HeroCardConfig";
import { HERO_TRAINING } from "../config/HeroTeamConfig";
import { PATROL_MODE } from "../config/PatrolConfig";
import { DEFAULT_TACTIC, TACTICS, TACTIC_SLOTS } from "../config/TacticConfig";
import { validExpedition } from "./Expedition";
import type { GameState, HeroChoice } from "./GameState";
import { heroCardPool } from "./HeroCollection";
import { newPatrolCollection } from "./PatrolSkills";
import { requireRule } from "./VillageStateOps";
import { generateWave } from "./WaveGenerator";

/** 只供测试面板。首领预设从实际出场周期取值，系统预设覆盖所有左侧入口门槛。 */
export const TEST_WAVES = [10, 20, 30, 50, 100, BOSS_INTERVAL_NIGHTS] as const;
export const TEST_SYSTEM_WAVE = Math.max(...Object.values(FEATURE_WINS)) + 1;
/** 沿用原测试的 500 资源规模，并提供一档足够连续升级的余额增量。 */
export const TEST_COIN_AMOUNTS = [500, 5000] as const;
export type TestAction =
    | { type: "coins"; amount: typeof TEST_COIN_AMOUNTS[number] }
    | { type: "wave"; wave: typeof TEST_WAVES[number] }
    | { type: "hero"; hero: HeroChoice }
    | { type: "zhouboTransform" }
    | { type: "skills" | "heroes" | "systems" | "prepare" | "repair" | "gate" | "return" };

export function grantTestHero(s: GameState, actorId: HeroChoice) {
    const collection = s.heroCards!;
    if (collection.living[actorId]) return;
    const generation = (collection.generations[actorId] ?? 0) + 1;
    requireRule(Number.isSafeInteger(generation), "英雄代数已达安全范围");
    collection.generations[actorId] = generation;
    collection.living[actorId] = {
        generation, stars: HERO_TRAINING.initialLevel, years: HERO_CARDS.startingYears, lived: 0
    };
}

export function grantTestHeroes(s: GameState) {
    for (const { actorId } of HERO_CARD_ROSTER) grantTestHero(s, actorId);
}

export function grantTestSkills(s: GameState) {
    s.tactics.learned = TACTICS.map(({ id }) => id);
    const collection = s.patrol.skillCards ??= newPatrolCollection(false);
    for (const id of Object.values(PATROL_MODE))
        collection.skills[id] ??= { stars: PATROL_SKILL_CARDS.initialStars, cards: 0 };
    s.patrol.mode ??= PATROL_MODE.spin;
}

export function grantTestSystems(s: GameState) {
    const slots = s.tactics.extraSlots ??= [];
    while (slots.length < TACTIC_SLOTS.length) slots.push(null);
    s.iceAmmoUnlocked = true;
}

/** 只在明确准备试战时补齐开局。单独发放英雄或技能仍可保留首次抽卡流程。 */
export function prepareTestOpening(s: GameState, selected?: HeroChoice) {
    if (s.openingGuide?.complete || !s.openingGuide) return;
    const heroes = s.heroCards!;
    const hero = selected ?? s.selectedHeroes?.[0] ?? HERO_CARD_ROSTER[0].actorId;
    grantTestHero(s, hero);
    if (!s.selectedHeroes?.length) s.selectedHeroes = [hero];
    const patrol = s.patrol.skillCards ??= newPatrolCollection(false);
    s.patrol.mode ??= PATROL_MODE.spin;
    patrol.skills[s.patrol.mode] ??= { stars: PATROL_SKILL_CARDS.initialStars, cards: 0 };
    patrol.starter = heroes.starter = false;
    if (!s.tactics.learned.includes(DEFAULT_TACTIC)) s.tactics.learned.push(DEFAULT_TACTIC);
    if (s.tactics.equipped === null) {
        s.tactics.equipped = DEFAULT_TACTIC;
        if (s.tactics.extraSlots?.includes(DEFAULT_TACTIC))
            s.tactics.extraSlots = s.tactics.extraSlots.map(id => id === DEFAULT_TACTIC ? null : id);
    }
    s.openingGuide.complete = true;
}

/** 测试跳波沿用实际波次、装备和地图配置。归零当天电子厂批次，日期型村务按相对进度平移。 */
export function setTestWave(s: GameState, day: number) {
    const completed = day - 1, offset = completed - s.completed;
    s.day = day;
    s.completed = completed;
    s.legacy.bestNight = Math.max(s.legacy.bestNight, completed);
    s.factory = { ...s.factory, batches: 0, earned: 0, elapsedMs: 0 };
    if (!offset) return;
    if (s.lastTraveler !== null) s.lastTraveler = Math.min(completed, Math.max(1, s.lastTraveler + offset)) || null;
    for (const f of s.families)
        if (f.lastBirth !== null) f.lastBirth = Math.max(0, f.lastBirth + offset);
    if (s.expedition) s.expedition.departedAfter += offset;
    s.wave = generateWave(s);
}

/** 只作用于内存场景的副本，保留出战配置，去掉目标波次尚无法容纳的历史引用。 */
export function adaptTemporaryTestWave(s: GameState) {
    const heroes = s.heroCards!;
    heroes.history = heroes.history.filter(entry => entry.wave <= s.completed);
    for (const hero of Object.values(heroes.living)) hero.lived = Math.min(hero.lived, s.completed);
    if (heroes.wish !== undefined && !heroCardPool(s.completed).some(hero => hero.actorId === heroes.wish)) {
        delete heroes.wish; heroes.wishMisses = 0;
    }
    if (!validExpedition(s)) delete s.expedition;
    delete s.deliveryUnlocked; delete s.songLeiUnlocked; delete s.zhaoUnlocked;
    delete s.ernanUnlocked; delete s.zhaiyiUnlocked; delete s.erbaiUnlocked;
    s.summary = "";
}
