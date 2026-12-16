import { PATROL, PATROL_MODE, type PatrolMode } from "../config/PatrolConfig";
import { PATROL_SKILL_CARDS } from "../config/CardDrawConfig";
import { STRAIGHT_NIGHT, WAVE_RHYTHM, isStraightNight, type WaveRhythm } from "../config/DefenseConfig";
import { CARD_BATTLE_BALANCE, BATTLE_BALANCE } from "../config/BattleBalanceConfig";
import { PATROL_RATION } from "../config/ShopConfig";
import { RULE } from "../config/RuleConfig";
import { GameState } from "./GameState";
import { levelPower, upgradeCost, upgradeUnavailableReason } from "./Growth";
import { patrolSkillStars, patrolStarCardCost } from "./PatrolSkills";
import { patrolRapidDamage } from "./PatrolRapid";

export function patrolCost(s: GameState) {
    return upgradeCost("PATROL", s.patrol.level);
}

export function patrolUpgradeReason(s: GameState) {
    if (!patrolDamageSafe(s, PATROL_MODE.spin, patrolSkillStars(s, PATROL_MODE.spin), s.patrol.level + 1))
        return "训练数值已达安全范围";
    return upgradeUnavailableReason(s, patrolCost(s));
}

export function patrolDamageSafe(s: GameState, mode: PatrolMode, stars: number, level = s.patrol.level) {
    const spin = mode === PATROL_MODE.spin, rhythm = s.wave?.rhythm;
    const damage = patrolSpinStats(level, spin && !!(s.patrol.rationReady || s.night?.patrolRation), rhythm, stars).damage;
    return Number.isSafeInteger(spin ? damage : patrolRapidDamage(damage, rhythm));
}

export function patrolSkillUpgradeReason(s: GameState, mode: PatrolMode) {
    if (mode !== PATROL_MODE.spin) return "该技能已停用";
    const skill = s.patrol.skillCards?.skills[mode];
    if (!skill || skill.cards < patrolStarCardCost(skill.stars)) return "同名技能卡不足";
    return Number.isSafeInteger(skill.stars + 1) && patrolDamageSafe(s, mode, skill.stars + 1) ? null : "技能伤害已达安全范围";
}

/** 训练预览与战斗使用同一取整，间隔对齐实际固定步。 */
export function patrolStats(level: number, squad = true, rhythm?: WaveRhythm) {
    const perPerson = squad ? PATROL.squad.damage : PATROL.legacy.damage;
    const interval = squad ? PATROL.interval : PATROL.interval - PATROL.legacy.perLevel * (level - 1);
    const ticks = Math.round(Math.max(PATROL.minimum, interval) / RULE.step);
    return {
        damage: Math.round(perPerson * (1 + PATROL.powerShare * (levelPower(level) - 1))
            * (isStraightNight(rhythm) ? STRAIGHT_NIGHT.patrolDamage : 1)),
        ticks, seconds: Number((ticks * RULE.step).toFixed(2))
    };
}

export function patrolSpinStats(level: number, ration = false, rhythm?: WaveRhythm,
    stars: number = PATROL_SKILL_CARDS.initialStars): ReturnType<typeof patrolStats> {
    const spec = PATROL.spin, n = level - 1;
    const damageLevel = n + Math.max(0, stars - PATROL_SKILL_CARDS.initialStars);
    if (rhythm === WAVE_RHYTHM.rebalanced || rhythm === WAVE_RHYTHM.cardTuned) {
        const spin = rhythm === WAVE_RHYTHM.cardTuned ? CARD_BATTLE_BALANCE.patrol.spin : BATTLE_BALANCE.patrol.spin;
        const reserve = spin.interval - spin.floor;
        const interval = spin.floor + reserve / (1 + spin.intervalGrowth * n);
        const ticks = Math.round(Math.max(spin.minimum, interval) / RULE.step);
        const power = 1 + spin.growth * damageLevel + spin.firstGrowth * Math.sqrt(damageLevel);
        const damage = Math.round(spin.damage * power);
        return { damage: ration ? Math.round(damage * spin.ration) : damage, ticks, seconds: Number((ticks * RULE.step).toFixed(2)) };
    }
    const reserve = spec.interval - spec.intervalFloor;
    const interval = spec.intervalFloor + reserve / (1 + spec.intervalGrowth * n);
    const ticks = Math.round(Math.max(spec.minimum, interval) / RULE.step);
    const power = 1 + spec.damageGrowth * damageLevel + spec.earlyDamageGrowth * Math.sqrt(damageLevel);
    const damage = Math.round(PATROL.squad.damage * power
        * (isStraightNight(rhythm) ? STRAIGHT_NIGHT.patrolDamage : 1));
    return { damage: ration ? Math.round(damage * PATROL_RATION.damageMultiplier) : damage, ticks, seconds: Number((ticks * RULE.step).toFixed(2)) };
}
