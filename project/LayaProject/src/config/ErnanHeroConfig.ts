import { RULE } from "./RuleConfig";

/** 审定的第五位英雄。招募承接赵靓档位；加辣 3 秒按固定战速下的画面时间计。 */
export const ERNAN = {
    actorId: "Hero:ernan",
    name: "板面王·二楠",
    portrait: "ernan_portrait",
    spritePrefix: "hero_ernan",
    attackName: "甩板面",
    lore: "二楠幼年逃荒来到文明里村，长大后在村里开了家板面馆。二楠做面，旭勇送面。守夜时他也不歇灶，见怪扎堆就喊一声：「这碗加辣！」",
    recruitment: { waves: 20, coins: 175 },
    // 单次低伤害，靠整夜出勤与有限溅射补足。接触落在出手序列的第三格。
    damage: 9, walkSpeed: 48, windupRange: 100, hitRange: 116, sweepCos: .5,
    intervalSeconds: 3.6, poseSeconds: .8, contactSeconds: .4,
    splashTargets: 2, splashRatio: .45,
    spice: { chancePercent: 20, multiplier: 1.15, displaySeconds: 3, seconds: 3 * RULE.battleSpeed }
} as const;
