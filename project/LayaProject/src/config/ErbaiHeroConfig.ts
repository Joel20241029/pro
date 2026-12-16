/** 双手棒的基础值。24 波接续翟毅，普通挥棒按命中范围内的目标数决定连带命中。 */
export const ERBAI = {
    actorId: "Hero:erbai",
    name: "妇女之友·二百",
    portrait: "erbai_portrait",
    spritePrefix: "hero_erbai",
    skill: "看人下棒",
    lore: "二百原本专替乡亲调解邻里纠纷，自封妇女之友。村里一有人喊他撑场，他就拍拍粉毛衣，抄起那根比胳膊还粗的木棒。怪物敢挤在一块儿，他一棒就能扫中两只。",
    recruitment: { waves: 24, coins: 200 },
    damage: 18, intervalSeconds: 5.4, walkSpeed: 48,
    // 起手给大棒留一步余量，接触帧读四格挥棒中的第二格。
    windupRange: 60, hitRange: 78, sweepCos: 0,
    poseSeconds: .8, contactSeconds: .2,
    tour: { fightSeconds: 15, restSeconds: 12 },
    // 村民改版定稿。命中帧前方扇区内至少三只活怪时，普通挥棒才会多扫一只；重棒独立取上限。
    crowdThreshold: 3, crowdTargets: 2,
} as const;

/** 近战预判、协同伤害预留与落棒共用同一门槛，参数只统计命中范围内的敌人。 */
export function erbaiTargets(inReach: number) {
    return inReach >= ERBAI.crowdThreshold ? ERBAI.crowdTargets : Math.min(1, inReach);
}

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
