import { PATROL, PATROL_MODE, type PatrolMode } from "../config/PatrolConfig";
import { PATROL_SKILL_CARDS } from "../config/CardDrawConfig";
import { STRAIGHT_NIGHT, WAVE_RHYTHM, isStraightNight, type WaveRhythm } from "../config/DefenseConfig";
import { CARD_BATTLE_BALANCE, BATTLE_BALANCE } from "../config/BattleBalanceConfig";
import { PATROL_RATION } from "../config/ShopConfig";
import { RULE } from "../config/RuleConfig";
import { VILLAGER_QUALITY } from "../config/VillagerQuality";
import { GameState, Person } from "./GameState";
import { levelPower, upgradeCost, upgradeUnavailableReason } from "./Growth";
import { patrolSkillStars, patrolStarCardCost } from "./PatrolSkills";
import { patrolRapidDamage } from "./PatrolRapid";

export function patrolCost(s: GameState) {
    return upgradeCost("PATROL", s.patrol.level);
}

export function patrolUpgradeReason(s: GameState) {
    if (!Object.values(PATROL_MODE).every(mode => patrolDamageSafe(s, mode, patrolSkillStars(s, mode), s.patrol.level + 1)))
        return "建设数值已达安全范围";
    return upgradeUnavailableReason(s, patrolCost(s));
}

export function patrolDamageSafe(s: GameState, mode: PatrolMode, stars: number, level = s.patrol.level, captain = patrolCaptain(s)) {
    const spin = mode === PATROL_MODE.spin, rhythm = s.wave?.rhythm;
    const damage = patrolSpinStats(level, captain, spin && !!(s.patrol.rationReady || s.night?.patrolRation), rhythm, stars).damage;
    return Number.isSafeInteger(spin ? damage : patrolRapidDamage(damage, rhythm));
}

export function patrolSkillUpgradeReason(s: GameState, mode: PatrolMode) {
    if (mode !== PATROL_MODE.spin && mode !== PATROL_MODE.rapid) return "未知的淡紫儿打法";
    const skill = s.patrol.skillCards?.skills[mode];
    if (!skill || skill.cards < patrolStarCardCost(skill.stars)) return "同名技能卡不足";
    return Number.isSafeInteger(skill.stars + 1) && patrolDamageSafe(s, mode, skill.stars + 1) ? null : "技能伤害已达安全范围";
}

/** 队长选择、建筑预览与战斗使用同一取整，间隔对齐实际固定步。 */
export function patrolStats(level: number, captain?: Person, squad = true, rhythm?: WaveRhythm) {
    const quality = captain?.quality ?? "COMMON";
    const strength = captain?.traits.includes("trait_strong") ? PATROL.strongBonus : 0;
    const haste = PATROL.qualityHaste[quality] + (captain?.traits.includes("trait_nimble") ? PATROL.nimbleBonus : 0);
    const perPerson = squad ? PATROL.squad.damage : PATROL.legacy.damage;
    const interval = squad ? PATROL.interval : PATROL.interval - PATROL.legacy.perLevel * (level - 1);
    const ticks = Math.round(Math.max(PATROL.minimum, interval * (1 - haste)) / RULE.step);
    return {
        damage: Math.round(perPerson * (1 + PATROL.powerShare * (levelPower(level) - 1)) * (1 + strength) * VILLAGER_QUALITY[quality].damage
            * (isStraightNight(rhythm) ? STRAIGHT_NIGHT.patrolDamage : 1)),
        ticks, seconds: Number((ticks * RULE.step).toFixed(2))
    };
}

export function patrolCaptain(s: GameState) {
    return s.people.find(p => p.id === s.patrol.captain);
}

export function patrolSpinStats(level: number, captain?: Person, ration = false, rhythm?: WaveRhythm,
    stars: number = PATROL_SKILL_CARDS.initialStars): ReturnType<typeof patrolStats> {
    const quality = captain?.quality ?? "COMMON", spec = PATROL.spin, n = level - 1;
    const damageLevel = n + Math.max(0, stars - PATROL_SKILL_CARDS.initialStars);
    if (rhythm === WAVE_RHYTHM.rebalanced || rhythm === WAVE_RHYTHM.cardTuned) {
        const spin = rhythm === WAVE_RHYTHM.cardTuned ? CARD_BATTLE_BALANCE.patrol.spin : BATTLE_BALANCE.patrol.spin;
        const strength = captain?.traits.includes("trait_strong") ? spin.strength : 0;
        const haste = PATROL.qualityHaste[quality] + (captain?.traits.includes("trait_nimble") ? spin.nimble : 0);
        const reserve = spin.interval - spin.floor;
        const interval = (spin.floor + reserve / (1 + spin.intervalGrowth * n)) * (1 - haste);
        const ticks = Math.round(Math.max(spin.minimum, interval) / RULE.step);
        const power = 1 + spin.growth * damageLevel + spin.firstGrowth * Math.sqrt(damageLevel);
        const damage = Math.round(spin.damage * power * (1 + strength) * BATTLE_BALANCE.tower.quality[quality]);
        return { damage: ration ? Math.round(damage * spin.ration) : damage, ticks, seconds: Number((ticks * RULE.step).toFixed(2)) };
    }
    const strength = captain?.traits.includes("trait_strong") ? PATROL.strongBonus : 0;
    const haste = PATROL.qualityHaste[quality] + (captain?.traits.includes("trait_nimble") ? PATROL.nimbleBonus : 0);
    const reserve = spec.interval - spec.intervalFloor;
    const interval = (spec.intervalFloor + reserve / (1 + spec.intervalGrowth * n)) * (1 - haste);
    const ticks = Math.round(Math.max(spec.minimum, interval) / RULE.step);
    const power = 1 + spec.damageGrowth * damageLevel + spec.earlyDamageGrowth * Math.sqrt(damageLevel);
    const damage = Math.round(PATROL.squad.damage * power * (1 + strength) * VILLAGER_QUALITY[quality].damage
        * (isStraightNight(rhythm) ? STRAIGHT_NIGHT.patrolDamage : 1));
    return { damage: ration ? Math.round(damage * PATROL_RATION.damageMultiplier) : damage, ticks, seconds: Number((ticks * RULE.step).toFixed(2)) };
}
