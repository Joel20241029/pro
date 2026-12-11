import { XUCHAO_RULES, type XuchaoNight } from "./XuchaoHeroConfig";
import { ERBAI_COMBAT, type ErbaiCombatRule } from "./ErbaiHeroConfig";

/** 1.0.238–1.0.242 的强化技能规则，给已开的守夜续接。 */
export const HERO_SKILL_RULES_V1 = "HERO_SKILLS_V1" as const;
/** 1.0.243 新夜的强化技能规则，开战时冻结宋磊的连锁触发率。无标记夜沿用原始技能。 */
export const HERO_SKILL_RULES = "HERO_SKILLS_V2" as const;
export type HeroSkillRules = typeof HERO_SKILL_RULES_V1 | typeof HERO_SKILL_RULES;

export function isHeroSkillRules(rules: unknown): rules is HeroSkillRules {
    return rules === HERO_SKILL_RULES_V1 || rules === HERO_SKILL_RULES;
}

/** 守夜常速下的整数秒及百分比。换算由当夜负责，表现和名册共用这些配置。 */
export const HERO_SKILLS = {
    zhizhuo: { chance: 60, duration: 3, cooldown: 3, radius: 110, sweepsPerSecond: 4 },
    delivery: { chance: 50, cooldown: 3, radiusBonus: 35, slowPercent: 35, duration: 3 },
    // 当前连锁触发率减半，主副目标和首领的麻痹时长照常。
    songlei: { chance: 35, duration: 4, chainTargets: 2, chainRadius: 90, chainDuration: 2, bossDuration: 2 },
    zhao: { chance: 65, bossChance: 40, duration: 3, bossDuration: 2, extraLiftTargets: 2 },
    ernan: { chance: 85, targets: 3, duration: 5, damageBonus: 55 },
    zhaiyi: { auraChance: 70, auraRollInterval: 1, auraDuration: 4, auraCooldown: 2, auraRadius: 150,
        auraDamagePercent: 3, auraDamageBonus: 30, weaknessChance: 85, weaknessPercent: 15, weaknessDuration: 5 },
    erbai: { chance: 55, cooldown: 3, targets: 3, damageBonus: 80 },
    // 强化同时用于同伴攻速和拳伤。V4 采用用户确认的 +100%，旧英雄技能快照保留 +50%。
    xuchao: { buffChance: 60, buffDuration: 4, buffBonus: 100, previousBuffBonus: 50, devourChance: 45, devourCooldown: 3,
        // 1.0.247 的战斗快照扣普通怪最大生命的比例，首领免疫。
        devourHpPercent: 50 },
    // 首领能够继续行动后才起算恢复窗口。吞噬字效和瞬发技能余波使用同一阅读时长。
    bossControlRecovery: 4, impactDuration: 2,
} as const;

export function erbaiHeavySwing(rule?: ErbaiCombatRule) {
    return rule === ERBAI_COMBAT.rule ? ERBAI_COMBAT.heavy : HERO_SKILLS.erbai;
}

export function xuchaoBuffBonus(rules: XuchaoNight["rules"]) {
    return rules === XUCHAO_RULES ? HERO_SKILLS.xuchao.buffBonus : HERO_SKILLS.xuchao.previousBuffBonus;
}

/** 战斗与名册共用开战版本。白天预览当前概率，V1 夜重演原有 70% 的连锁判定。 */
export function songleiChainChance(rules?: HeroSkillRules) {
    return rules === HERO_SKILL_RULES_V1 ? 70 : HERO_SKILLS.songlei.chance;
}

/** 将常速实际秒换算为本夜固定步，暂停及瞄准减速仍由战斗推进处理。 */
export type HeroSkillClock = (seconds: number) => number;
