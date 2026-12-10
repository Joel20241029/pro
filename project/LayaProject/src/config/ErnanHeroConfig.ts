/** 审定的第五位英雄。招募承接赵靓档位。 */
export const ERNAN = {
    actorId: "Hero:ernan",
    name: "板面王·二楠",
    portrait: "ernan_portrait",
    spritePrefix: "hero_ernan",
    attackName: "甩板面",
    lore: "二楠幼年逃荒来到文明里村，长大后在村里开了家板面馆。二楠做面，旭勇送面。守村时他也不歇灶，见怪扎堆就喊一声：「这碗加辣！」",
    recruitment: { waves: 20, coins: 166 },
    // 单次低伤害，靠整夜出勤与有限溅射补足。接触落在出手序列的第三格。
    damage: 9, walkSpeed: 48, windupRange: 100, hitRange: 116, sweepCos: .5,
    intervalSeconds: 3.6, poseSeconds: .8, contactSeconds: .4,
    splashTargets: 2, splashRatio: .45,
    // 已校准的加辣时长是旧常速 3 秒对应的 9 个逻辑秒。暂停和瞄准继承守夜节拍。
    spice: { chancePercent: 20, multiplier: 1.15, seconds: 9 }
} as const;
