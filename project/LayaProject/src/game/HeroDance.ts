import { LONGLONG_DANCE, LONGLONG_DANCE_RULES, type LonglongDanceRule } from "../config/LonglongHeroConfig";

/** 数值快照供单次攻击从起手到命中沿用，持续型技能每次脉冲重新取值。 */
export const BASE_HERO_COMBAT = { range: 1, damage: 1, attackSpeed: 1, enemySlow: 0 } as const;

export type HeroAttackBoost = { beforePrayer?: HeroAttackBoost; range: number; damage: number; attackSpeed: number; enemySlow: number; attackAuraBonusPercent?: number; totemAttackSpeed?: number; totemDamageScale?: number; airdrop?: { speed: number; damage: number } };
export type HeroAttackBoostSource = { at(tick: number): HeroAttackBoost };

export function boostedHeroDamage(damage: number, boost: HeroAttackBoost) {
    // 用整数百分比计算，避免 100×1.15 的浮点尾差在取整时少算 1。
    const damagePercent = Math.round(boost.damage * 100);
    const base = boost.attackAuraBonusPercent !== undefined
        ? damage * damagePercent * (100 + boost.attackAuraBonusPercent) / 10000
        : boost.damage === 1 ? damage : damage * damagePercent / 100;
    const result = boost.totemDamageScale === undefined ? base : base * boost.totemDamageScale;
    return boost.airdrop?.damage ? result * (100 + boost.airdrop.damage) / 100 : result;
}

export class HeroDance {
    private start = 0;
    private end = 0;

    readonly rules: typeof LONGLONG_DANCE_RULES[LonglongDanceRule];
    /** 仅新夜有攻击节拍，首拍对齐舞池正弦波的第一个波峰。时间均为本场的战斗步。 */
    readonly beat?: { first: number; interval: number; flight: number; damagePercent: number };

    constructor(readonly duration: number, rule: LonglongDanceRule = LONGLONG_DANCE.rule) {
        this.rules = LONGLONG_DANCE_RULES[rule];
        if ("trackingNote" in this.rules) {
            const note = this.rules.trackingNote, rate = duration / this.rules.seconds;
            const interval = Math.round(note.intervalSeconds * rate);
            this.beat = { first: Math.round(interval / 4), interval, flight: Math.round(note.flightSeconds * rate),
                damagePercent: note.damagePercent };
        }
    }

    /** 临时龙龙离场即停止团队加速和全场减速。 */
    stop(tick: number) { this.end = tick; }

    get startsAt() { return this.start; }
    get endsAt() { return this.end; }
    active(tick: number) { return this.start <= tick && tick < this.end; }
    at(tick: number) { return this.active(tick) ? this.rules : BASE_HERO_COMBAT; }

    /** 音符在本步已命中。下一步统一更新全场移动、索敌、伤害和演出。 */
    startAfterHit(tick: number) {
        if (tick < this.end) return false;
        this.start = tick + 1;
        this.end = this.start + this.duration;
        return true;
    }
}
