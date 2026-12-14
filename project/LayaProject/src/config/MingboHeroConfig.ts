import { RULE } from "./RuleConfig";

export const MINGBO = {
    actorId: "Hero:mingbo",
    name: "当铺老板·明波",
    portrait: "mingbo_portrait",
    spritePrefix: "hero_mingbo",
    attackName: "狗鸡当铺",
    lore: "狗鸡当铺的老板，靠典当家禽发了财。心情好时大撒币，心情差时就涨价，连守村也改不了这脾气。",
    // 和龙龙、周博同档开放，初始伤害用同档单体英雄的量级。
    recruitment: { waves: 24 },
    damage: 70,
    strike: {
        // 审片节拍按守村固定步登记。第三格仍在第 12 步结算，直到第 24 步才结束收斧。
        frameStartSteps: [0, 4, 12, 16], contactFrame: 2, poseSteps: 24,
        // 单体近战范围参考智卓的起手与接触距离，留出敌人在起手期间移动的余量。
        windupRange: 46, hitRange: 64, sweep: .42, interval: 1.6
    },
    // 新开守村每次有效命中独立判定。25% 是确认的触发率，奖惩权重只在抽中后使用。
    coins: { rule: "MINGBO_COINS_V2", hitChance: 25, gainChance: 50, lossChance: 50, gain: [3, 5], loss: [1, 3], randomDomain: 0x4d494e47 }
} as const;

/** 已开战的旧快照仍在亲手击杀时抽签，不额外消耗一次触发随机数。 */
export const MINGBO_KILL_COINS_RULE = "MINGBO_COINS_V1";
export type MingboCoinRule = typeof MINGBO_KILL_COINS_RULE | typeof MINGBO.coins.rule;

export function isMingboCoinRule(value: unknown): value is MingboCoinRule {
    return value === MINGBO_KILL_COINS_RULE || value === MINGBO.coins.rule;
}

export const MINGBO_CONTACT_STEPS = MINGBO.strike.frameStartSteps[MINGBO.strike.contactFrame];
export const MINGBO_CONTACT_SECONDS = MINGBO_CONTACT_STEPS * RULE.step;
