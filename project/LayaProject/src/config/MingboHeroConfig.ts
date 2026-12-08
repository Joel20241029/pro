import { RULE } from "./RuleConfig";

export const MINGBO = {
    actorId: "Hero:mingbo",
    name: "当铺老板·明波",
    portrait: "mingbo_portrait",
    spritePrefix: "hero_mingbo",
    attackName: "狗鸡当铺",
    lore: "狗鸡当铺的老板，靠典当家禽发了财。心情好时大撒币，心情差时就涨价，连守夜也改不了这脾气。",
    // 和龙龙、周博同档开放，初始伤害用同档单体英雄的量级。
    recruitment: { waves: 24 },
    damage: 70,
    strike: {
        // 六张整帧以每格四个战斗步播放，第四格接触，之后完整收斧。
        frames: 6, stepsPerFrame: 4, contactFrame: 3,
        // 单体近战范围参考智卓的起手与接触距离，留出敌人在起手期间移动的余量。
        windupRange: 46, hitRange: 64, sweep: .42, interval: 1.6
    },
    // 战前标记固定击杀抽签规则。两档互斥，关闭战斗时才操作村庄余额。
    coins: { rule: "MINGBO_COINS_V1", gainChance: 50, lossChance: 50, gain: [3, 5], loss: [1, 3], randomDomain: 0x4d494e47 }
} as const;

export const MINGBO_CONTACT_STEPS = MINGBO.strike.contactFrame * MINGBO.strike.stepsPerFrame;
export const MINGBO_CONTACT_SECONDS = MINGBO_CONTACT_STEPS * RULE.step;
