/** 双手棒的基础值。24 波接续翟毅，基础间隔支持 107 人差下的最高攻速。 */
export const ERBAI = {
    actorId: "Hero:erbai",
    name: "妇女之友·二百",
    portrait: "erbai_portrait",
    spritePrefix: "hero_erbai",
    skill: "看人下棒",
    lore: "二百原本专替乡亲调解邻里纠纷，自封妇女之友。村里一有人喊他撑场，他就拍拍粉毛衣，抄起那根比胳膊还粗的木棒。至于这回抡得有多起劲，全看他开工前数到了多少人。",
    recruitment: { waves: 24, coins: 200 },
    damage: 18, intervalSeconds: 5.4, walkSpeed: 48,
    // 起手给大棒留一步余量，接触帧读四格挥棒中的第二格。
    windupRange: 60, hitRange: 78, sweepCos: 0,
    poseSeconds: .8, contactSeconds: .2,
    tour: { fightSeconds: 15, restSeconds: 12 },
    // 1.0.252 的新夜把在册人口净差限制在单击伤害和普通挥棒目标数。
    // 每人差按方案增加或减少 5 个百分点，80%–125% 限制养成的影响，3 人差开启第二目标。
    audience: { rule: "ERBAI_AUDIENCE_V1", damagePerPerson: .05, minimum: .80, maximum: 1.25, secondTargetDifference: 3 },
} as const;

/** 新开的 V13 守夜采用 260 点一星基础攻击和约 2.81 战斗秒的挥棒间隔。
 * 标记冻结到当夜，旧守夜继续用历史攻击、节奏和重棒。重棒冷却仍按常速实际秒换算。
 */
export const ERBAI_COMBAT = {
    rule: "ERBAI_COMBAT_V2",
    damage: 260,
    intervalScale: .52,
    heavy: { chance: 65, cooldown: 3, targets: 4, damageBonus: 100 },
} as const;
export type ErbaiCombatRule = typeof ERBAI_COMBAT.rule;
