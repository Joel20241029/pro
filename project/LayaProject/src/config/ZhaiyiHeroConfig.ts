import { RULE } from "./RuleConfig";

/** 翟毅是短程持续伤害英雄。招募接续二楠，出手与光环数值仅用于本人的战斗模拟。 */
export const ZHAIYI = {
    actorId: "Hero:zhaiyi",
    name: "暴露者·翟毅",
    portrait: "zhaiyi_portrait",
    spritePrefix: "hero_zhaiyi",
    attackName: "当头一拍",
    auraName: "恶臭光环",
    lore: "翟毅是「百毅靓」最年轻的成员。入伙时赵靓让他带件趁手的家伙，他倒真带来了。如今村口一阵怪味，大家就知道翟毅已经上工。",
    recruitment: { waves: 22, coins: 182 },
    // 短手低伤，换来较宽的地面光环。四格下砸的第三格为接触帧。
    damage: 8, walkSpeed: 48, windupRange: 49, hitRange: 68,
    intervalSeconds: 2.7, poseSeconds: .8, contactSeconds: .4,
    // 按正常三倍战速下的前台秒设定技能。战斗步暂停或减速时，两项技能随之停止或减速。
    aura: { radius: 104, percent: 1, seconds: RULE.battleSpeed },
    weakness: { chancePercent: 20, percent: 10, bossPercent: 3, displaySeconds: 4, seconds: 4 * RULE.battleSpeed },
    // 较短的驻场时间限制群体百分比伤害。单人、组队共用，组队另遵循错峰仲裁。
    tour: { fightSeconds: 14, restSeconds: 12 }
} as const;
