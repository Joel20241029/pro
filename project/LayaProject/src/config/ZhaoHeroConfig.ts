/** 赵靓在继宋磊后的招募档开放。缺少平衡标记的旧夜仍按旧英雄参数重演。 */
export const HERO_BALANCE = "FOUR_HEROES" as const;
/** 1.0.178 已开夜的回抛仍按原速度重演，未标记的历史夜战原地悬停。 */
export const ZHAO_RETURN = "RETURN_TO_SPAWN" as const;
/** 1.0.179 新开夜把回程放慢，范围、伤害和触发率都取升空震波原有配置。 */
export const ZHAO_SLOW_RETURN = "SLOW_RETURN_TO_SPAWN" as const;
/** 新夜按抬升、送回统一出场口、垂直落地三个阶段推进。旧夜保留已保存的节奏。 */
export const ZHAO_OUTLET_RETURN = "OUTLET_RETURN" as const;
export type ZhaoReturnMode = typeof ZHAO_RETURN | typeof ZHAO_SLOW_RETURN | typeof ZHAO_OUTLET_RETURN;
export const ZHAO = {
    actorId: "Hero:zhaoliang",
    name: "X教授·赵靓",
    portrait: "zhaoliang_portrait",
    spritePrefix: "hero_zhaoliang",
    attackName: "升空震波",
    lore: "相传，赵靓是文明里村的先贤，也是令村人闻风丧胆的「百毅靓」团伙的组织者和头领。他上知天文，下肢残疾，常年坐着轮椅，平日最爱捉弄村里的孩子。孩子们老远一听见轮子响，就知道这位赵先生又来了。",
    recruitment: { waves: 16, coins: 138 },
    // 射程和出战窗口沿用大王的同档巡路节奏。升空、坠地和弹道均使用战斗秒。
    damage: 38, intervalSeconds: 2.7, fightSeconds: 20, restSeconds: 8, range: 220,
    windupSeconds: .45, flightSeconds: .44, launchHeight: 22,
    lift: { chancePercent: 35, seconds: 3.6, bossSeconds: 1.2, fallRatio: .3 },
    // 固定三倍战速下分别约 2 秒和 1.2 秒；仅新回抛模式使用。
    slowReturn: { seconds: 6, bossSeconds: 3.6 },
    // 新回抛从总时长中留出垂直升降，剩余时间在空中平移。单位为战斗秒。
    outletStages: { ordinary: { rise: .75, fall: .9 }, boss: { rise: .55, fall: .65 } }
} as const;

/** 同防线实战对照的伤害基数。仅用于打上 HERO_BALANCE 标记的新夜。 */
export const HERO_TUNING = { bottle: 13, delivery: 24, electric: 15 } as const;
