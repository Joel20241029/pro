/** 开战快照冻结英雄触发规则。无标记的历史守夜继续用各英雄的原始参数。 */
export const HERO_SKILL_RULES = "HERO_SKILLS_V1" as const;

/** 守夜常速下的整数秒及百分比。换算由当夜负责，表现和名册共用这些配置。 */
export const HERO_SKILLS = {
    zhizhuo: { chance: 60, duration: 3, cooldown: 3, radius: 110, sweepsPerSecond: 4 },
    delivery: { chance: 50, cooldown: 3, radiusBonus: 35, slowPercent: 35, duration: 3 },
    songlei: { chance: 70, duration: 4, chainTargets: 2, chainRadius: 90, chainDuration: 2, bossDuration: 2 },
    zhao: { chance: 65, bossChance: 40, duration: 3, bossDuration: 2, extraLiftTargets: 2 },
    ernan: { chance: 85, targets: 3, duration: 5, damageBonus: 55 },
    zhaiyi: { auraChance: 70, auraRollInterval: 1, auraDuration: 4, auraCooldown: 2, auraRadius: 150,
        auraDamagePercent: 3, auraDamageBonus: 30, weaknessChance: 85, weaknessPercent: 15, weaknessDuration: 5 },
    erbai: { chance: 55, cooldown: 3, targets: 3, damageBonus: 80 },
    xuchao: { buffChance: 60, buffDuration: 4, buffBonus: 50, devourChance: 45, devourCooldown: 3 },
    // 首领能够继续行动后才起算恢复窗口。秒杀艺术字和瞬发技能余波使用同一阅读时长。
    bossControlRecovery: 4, impactDuration: 2,
} as const;

/** 将常速实际秒换算为本夜固定步，暂停及瞄准减速仍由战斗推进处理。 */
export type HeroSkillClock = (seconds: number) => number;
