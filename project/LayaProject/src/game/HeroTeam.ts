import { XUCHAO_CALL } from "../config/ShopConfig";
import { HERO_CARD_ROSTER } from "../config/HeroCardConfig";
import { appearanceSeed } from "./EnemySeed";
import { SeededRandom } from "./SeededRandom";
import { XUCHAO } from "../config/XuchaoHeroConfig";
import { ZHAIYI } from "../config/ZhaiyiHeroConfig";
import { ERBAI } from "../config/ErbaiHeroConfig";
import { DELIVERY_EXPRESS, DELIVERY_HERO } from "../config/DeliveryHeroConfig";
import { ERNAN } from "../config/ErnanHeroConfig";
import { HERO, SONGLEI } from "../config/HeroConfig";
import { HERO_TEAM, HERO_TRAINING, REBALANCED_HERO_PERCENT, heroBaseDamage } from "../config/HeroTeamConfig";
import { CURRENT_WAVE_RHYTHM, WAVE_RHYTHM, usesBalancedCombat, type WaveRhythm } from "../config/DefenseConfig";
import { RULE } from "../config/RuleConfig";
import { ZHAO } from "../config/ZhaoHeroConfig";
import type { GameState, HeroChoice } from "./GameState";
import { upgradeCost, upgradeUnavailableReason } from "./Growth";

export function heroAvailable(state: GameState, id: unknown): id is HeroChoice {
    if (state.heroCards) {
        return typeof id === "string" && Object.prototype.hasOwnProperty.call(state.heroCards.living, id);
    }
    return id === HERO.actorId || id === DELIVERY_HERO.actorId && state.deliveryUnlocked === true ||
        id === SONGLEI.actorId && state.songLeiUnlocked === true || id === ZHAO.actorId && state.zhaoUnlocked === true ||
        id === ERNAN.actorId && state.ernanUnlocked === true || id === ZHAIYI.actorId && state.zhaiyiUnlocked === true ||
        id === ERBAI.actorId && state.erbaiUnlocked === true;
}

export function heroAttackAt(id: HeroChoice, level: number, rhythm: WaveRhythm = CURRENT_WAVE_RHYTHM) {
    const base = id === DELIVERY_HERO.actorId && rhythm === WAVE_RHYTHM.cardTuned ? DELIVERY_EXPRESS.damage : heroBaseDamage(id, rhythm);
    return attackAtLevel(base, level, rhythm);
}

/** 同伴随同一席位的等级成长，使用自己的基数和英雄的整数舍入。 */
export function xuchaoSummonAttackAt(level: number, rhythm: WaveRhythm = CURRENT_WAVE_RHYTHM) {
    return attackAtLevel(XUCHAO.summon.damage, level, rhythm);
}

function attackAtLevel(base: number, level: number, rhythm: WaveRhythm) {
    const upgrades = level - HERO_TRAINING.initialLevel;
    const perHundred = base * (usesBalancedCombat(rhythm) ? REBALANCED_HERO_PERCENT : HERO_TRAINING.attackPerLevelPercent);
    // 百级整段先换算，避免高等级在百分数除法前丢失整数精度。
    return base + Math.floor(upgrades / 100) * perHundred + Math.round(upgrades % 100 * perHundred / 100);
}

export function heroUpgradeQuote(state: GameState, id: HeroChoice) {
    const level = state.heroLevels?.[id] ?? HERO_TRAINING.initialLevel;
    const rhythm = state.wave?.rhythm ?? CURRENT_WAVE_RHYTHM;
    const attack = heroAttackAt(id, level, rhythm), nextAttack = heroAttackAt(id, level + 1, rhythm), cost = upgradeCost("HERO", level);
    const canRepresentUpgrade = Number.isSafeInteger(level + 1) && Number.isSafeInteger(nextAttack) && Number.isSafeInteger(cost.coins);
    const reason = state.phase !== "DAY" ? "请在备战时升级" :
        !canRepresentUpgrade ? "升级数值已达安全范围" : upgradeUnavailableReason(state, cost);
    return { level, attack, nextAttack: canRepresentUpgrade ? nextAttack : undefined, cost, reason };
}

/** 旧村只有单选字段。没有单选记录的开局沿用免费英雄。 */
export function heroLevelForNight(state: GameState, id: HeroChoice) {
    return state.heroCards?.living[id]?.stars ?? state.heroLevels?.[id];
}

export function selectedHeroes(state: GameState): readonly HeroChoice[] {
    return state.selectedHeroes ?? (state.heroCards ? [] : [state.selectedHero ?? HERO.actorId]);
}

/** 备战与开战均排除正式席位，包括尚未出门或暂时受控的英雄。 */
export function reserveHeroes(s: GameState) {
    const team = selectedHeroes(s);
    return HERO_CARD_ROSTER.map(h => h.actorId).filter(id => !!s.heroCards?.living[id] && !team.includes(id));
}

/** 单独抽签并存入本夜道具。相同阵容重开同波得到相同结果，空候补留给点击时提示。 */
export function reinforcementForNight(s: GameState): HeroChoice | null {
    const pool = reserveHeroes(s);
    if (!pool.length) return null;
    const rng = new SeededRandom(appearanceSeed(XUCHAO_CALL.seedDomain, s.rng.world, s.run, s.day));
    return pool[rng.range(pool.length)];
}

export function validHeroTeam(state: GameState, value: unknown, minimum = state.heroCards ? 0 : 1): value is HeroChoice[] {
    if (!Array.isArray(value) || value.length < minimum || value.length > HERO_TEAM.limit ||
        new Set(value).size !== value.length) return false;
    // Array.every 会跳过稀疏项。逐槽验证，确保命令和存档都没有空槽或未招募者。
    for (const id of value) if (!heroAvailable(state, id)) return false;
    return true;
}

type Transition = "depart" | "return" | "rest";
export type HeroDeparture = { firstTick: number; rotation: HeroRotation };
export type HeroTour = HeroDeparture & { fightSeconds: number; restSeconds: number };

/** 同步模拟中的进退冲突由一场战斗独立仲裁，不改变英雄或怪物的全局战斗步。 */
export class HeroRotation {
    private readonly last: Record<Transition, number> = {
        depart: -Infinity, return: -Infinity, rest: -Infinity
    };
    private readonly gap = Math.ceil(HERO_TEAM.separationSeconds / RULE.step);

    allow(kind: Transition, tick: number): boolean {
        if (tick - this.last[kind] < this.gap) return false;
        this.last[kind] = tick;
        return true;
    }
}
