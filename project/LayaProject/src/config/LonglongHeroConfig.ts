/** 首测支援型远程英雄。沿用后期卡池的 24 胜门槛，压低单发伤害以给队伍增益留空间。 */
export const LONGLONG = {
    actorId: "Hero:longlong",
    name: "舞男·龙龙",
    givenName: "龙龙",
    spritePrefix: "hero_longlong",
    portrait: "hero_longlong_down_idle",
    attackName: "投音符",
    lore: "龙龙平时在文明里村教村民跳舞。守村时，他把音符扔向怪物，一踩中节拍就招呼大家一起跟拍。",
    recruitment: { waves: 24 },
    damage: 70,
    // 出手、飞行和收招均用战斗秒。接触半径供落点判定，音符只击中锁定目标。
    note: { range: 205, contactRadius: 45, interval: 2.4, windup: .35, flight: .50, pose: .75 },
    tour: { fightSeconds: 54, restSeconds: 10 },
} as const;

/** 1.0.267 已开守夜使用的首测参数，续接时按原技能参数和地图移动速度重演。 */
const DANCE_V1 = {
    rule: "LONGLONG_DANCE_V1",
    name: "全场跟拍",
    chance: 25,
    seconds: 3.2,
    range: 1.25,
    damage: 1.15,
    attackSpeed: 1.15,
    enemySlow: .20,
    walkSpeed: 108,
    // 独立随机流保证增减龙龙不移动其他英雄、招募和出怪的随机序列。
    randomDomain: 0x4c4f4e47,
} as const;

/** 1.0.268 三人同波测试后的支援参数，保留给已开的守夜。 */
const DANCE_V2 = {
    ...DANCE_V1,
    rule: "LONGLONG_DANCE_V2",
    chance: 40,
    seconds: 5,
    range: 1.40,
    damage: 1.55,
    attackSpeed: 1.38,
    enemySlow: .35,
} as const;

/** 新夜位移校准。60 战斗单位/秒在常速下约为 144 地图单位/实秒，接近宋磊，影响追敌和到达预测。 */
const DANCE_V3 = { ...DANCE_V2, rule: "LONGLONG_DANCE_V3", walkSpeed: 60 } as const;

/** 新守夜保留 V3 的增益。每半秒舞池扩张至峰值时交替放出一枚音符，按发射时攻击力结算。
 * 飞行短于一个节拍，五秒内最多十枚。常速秒数按本场舞蹈步数换算，暂停或加速不改变发数。 */
export const LONGLONG_DANCE = {
    ...DANCE_V3, rule: "LONGLONG_DANCE_V4",
    trackingNote: { intervalSeconds: .5, flightSeconds: .35, damagePercent: 25 },
} as const;

export const LONGLONG_DANCE_RULES = {
    [DANCE_V1.rule]: DANCE_V1, [DANCE_V2.rule]: DANCE_V2, [DANCE_V3.rule]: DANCE_V3,
    [LONGLONG_DANCE.rule]: LONGLONG_DANCE,
};
export type LonglongDanceRule = keyof typeof LONGLONG_DANCE_RULES;
