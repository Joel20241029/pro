import { PATROL_SKILL_CARDS } from "../config/CardDrawConfig";
import { FEATURE_WINS } from "../config/DailyTaskConfig";
import { CHICKEN_STREAK } from "../config/ChickenStreakConfig";
import { BOSS_INTERVAL_NIGHTS, BOSS_ROTATION, ENEMIES, PRINCESS_BOSS, STUMP_BOSS, type EnemyKind } from "../config/EnemyConfig";
import { HERO_CARD_ROSTER, HERO_CARDS } from "../config/HeroCardConfig";
import { HERO_TRAINING } from "../config/HeroTeamConfig";
import { PATROL_MODE } from "../config/PatrolConfig";
import { DEFAULT_TACTIC, TACTICS, TACTIC_SLOTS } from "../config/TacticConfig";
import type { GameState, HeroChoice } from "./GameState";
import { AMMO_SUPPLY, PAID_AMMO } from "../config/DefenseConfig";
import { initialAmmoSupply } from "./AmmoSupply";
import { heroCardPool } from "./HeroCollection";
import { newPatrolCollection } from "./PatrolSkills";
import { requireRule } from "./VillageStateOps";
import { generateWave } from "./WaveGenerator";

/** 只供测试面板。首领预设从实际出场周期取值，系统预设覆盖两侧入口门槛。 */
export const TEST_WAVES = [10, 20, 30, 50, 100, BOSS_INTERVAL_NIGHTS, PRINCESS_BOSS.debutWave, STUMP_BOSS.debutWave] as const;
/** 单首领试战取每个首领的初登场波次。轮换或名称调整后，测试入口同步显示实际配置。 */
export const TEST_BOSS_TRIALS = BOSS_ROTATION.map((kind, index) => ({
    kind, wave: (index + 1) * BOSS_INTERVAL_NIGHTS
}));
export const TEST_SYSTEM_WAVE = Math.max(...Object.values(FEATURE_WINS)) + 1;
/** 沿用原测试的 500 资源规模，并提供一档足够连续升级的余额增量。 */
export const TEST_COIN_AMOUNTS = [500, 5000] as const;
export type TestAction =
    | { type: "coins"; amount: typeof TEST_COIN_AMOUNTS[number] }
    | { type: "wave"; wave: typeof TEST_WAVES[number] }
    | { type: "boss"; kind: EnemyKind }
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
    collection.skills.spin ??= { stars: PATROL_SKILL_CARDS.initialStars, cards: 0 };
    s.patrol.mode ??= PATROL_MODE.spin;
}

export function grantTestSystems(s: GameState) {
    const supply = s.ammoSupply ??= initialAmmoSupply(s);
    for (const kind of PAID_AMMO) supply[kind] = Math.max(supply[kind] ?? 0, AMMO_SUPPLY.pack);
    const slots = s.tactics.extraSlots ??= [];
    while (slots.length < TACTIC_SLOTS.length) slots.push(null);
    s.iceAmmoUnlocked = true;
    s.ammoLevels.PIERCE ??= 1;
    s.ammoLevels.PEA ??= 1;
    s.ammoLevels.STARFRUIT ??= 1;
    s.ammoLevels.POPCORN ??= 1;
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
    delete s.bbq;
    if (s.lastTraveler !== null) s.lastTraveler = Math.min(completed, Math.max(1, s.lastTraveler + offset)) || null;
    for (const f of s.families)
        if (f.lastBirth !== null) f.lastBirth = Math.max(0, f.lastBirth + offset);
    if (offset < 0) delete s.lastSpecialDay;
    s.wave = generateWave(s);
}

/** 仅用于临时村庄，保留首登场波次的数值、词缀和外观种子，将首领移到开场。 */
export function prepareBossTrial(s: GameState, kind: EnemyKind) {
    const trial = TEST_BOSS_TRIALS.find(entry => entry.kind === kind);
    requireRule(trial, "测试首领不存在");
    const sameWave = s.day === trial.wave;
    setTestWave(s, trial.wave);
    const wave = sameWave ? generateWave(s) : s.wave!;
    const boss = wave.entries.find(entry => entry.kind === kind);
    requireRule(boss, "测试波次缺少首领");
    s.wave = { ...wave, budget: ENEMIES[kind].cost, entries: [{ ...boss, tick: 0 }] };
    prepareTestOpening(s);
}

/** 只作用于内存场景的副本，保留出战配置，去掉目标波次尚无法容纳的历史引用。 */
export function adaptTemporaryTestWave(s: GameState) {
    const heroes = s.heroCards!;
    for (const hero of Object.values(heroes.living)) hero.lived = Math.min(hero.lived, s.completed);
    if (heroes.wish !== undefined && !heroCardPool(s.completed).some(hero => hero.actorId === heroes.wish)) {
        delete heroes.wish; heroes.wishMisses = 0;
    }
    delete s.deliveryUnlocked; delete s.songLeiUnlocked; delete s.zhaoUnlocked;
    delete s.ernanUnlocked; delete s.zhaiyiUnlocked; delete s.erbaiUnlocked;
    // 回跳只调整临时村庄。目标波次不足以承载已取得的连胜时，原活动留在实际村庄。
    if (s.chickenStreak && s.completed < CHICKEN_STREAK.unlockWaves + s.chickenStreak.wins) delete s.chickenStreak;
    s.summary = "";
}
