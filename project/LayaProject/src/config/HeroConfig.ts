/** 新夜的慢速档。战前快照旧值 true 继续用 1.0.127 的半速。 */
export const SLOWER_HERO_SORTIE = "SLOWER" as const;
export type ExtendedHeroSortie = true | typeof SLOWER_HERO_SORTIE;

/** 新开常驻守夜统一到智卓的走路速度。旧夜重演继续使用原角色速度。 */
export const HERO_UNIFIED_WALK = "HERO_UNIFIED_WALK_V1" as const;

/** 村委会、智卓引导与召唤战技共用这套公开称呼和已交付的四向角色素材。 */
const ZHIZHUO = "智卓";

/** 村委会首位英雄开局赠送。时长、移动与攻击均按战斗时间，跟随暂停和淡紫瞄准。 */
export const HERO = {
    actorId: "Hero:zhizhuo",
    givenName: ZHIZHUO,
    name: `村长·${ZHIZHUO}`,
    portrait: "zhizhuo_portrait",
    spritePrefix: "hero_zhizhuo",
    committeeName: "文明里村委会",
    legacyAttackName: "双瓶连挥",
    attackName: "单瓶挥击",
    lore: "文明里村首任村长。一身花泳装、两只旧酒瓶，是他守村口的行头。村民听见瓶子一碰，就知道该给他的旋风让道了。",
    // 出门、追怪都计入一轮出击；回到门内后才开始休息。
    sortieSeconds: 12,
    restSeconds: 8,
    walkSpeed: 150,
    returnSpeed: 175,
    // 新夜的出门和回程放慢两成。留存原速度供升级前已开始的夜战重放。
    movementScale: .8,
    // 新开夜战的出门、追击和回程均为 1.0.126 的一半。出战窗口翻倍，进门后的休息沿用 8 秒。
    extendedMovementScale: .4,
    extendedSortieSeconds: 24,
    // 步态随移速减半，攻击动作仍和命中帧共用秒轴。
    extendedWalkTempo: .5,
    // 新档按上次半速再减三成，行走动画和实际移动采用同一减速比。
    slowerPace: .7,
    // 当前夜把已连续调过的出战速度列成最终值，旧夜仍保留上面的历史组合。
    steadyMovement: { walk: 42, return: 49, walkTempo: .35 },
    // 参考地图城门基线 830。门内站点和落脚余量只控制往返路线及开门反馈。
    gateY: 830,
    restPoint: { x: 360, y: 852 },
    gateTriggerDistance: 27,
    roadEdgeInset: 8,
    // 新普攻以四帧表现蓄力、命中、卸力和收回。旧夜及宋磊保留两段接触。
    attackSeconds: 1,
    attackFrames: 4,
    strikeFrames: [1, 2],
    walkFps: 8,
    // 留出起手距离差，敌人在摆臂期间走动仍可被实际挥瓶命中。
    windupRange: 46,
    hitRange: 64,
    sweepCos: .42,
    targetsPerBottle: 2,
    // 基础伤害低于石弹；随波次体质等比例成长，固定的休息时长约束总出手数。
    bottleDamage: 9,
    // 单英雄夜战锁定一只。首领加伤突出贴身集火，与群伤英雄区分。
    duel: { bottleDamage: 13, interval: 1.25, bossMultiplier: 1.35 },
    // 按同波次的有/无英雄试算，仅增加参战新夜战普通怪的生命，首领、出怪与撞门规则沿用。
    ordinaryHealthBonus: .05
} as const;

/** 单瓶命中后的原地群攻。前三个时长按守夜常速的实际秒配置，并换成固定模拟步。 */
export const ZHIZHUO_WHIRL = {
    // 历史 V1 每次扫四个，V2 不限目标。V3 起按整次旋风累计不同目标。
    legacyRules: "ZHIZHUO_WHIRL_V1",
    wideRules: "ZHIZHUO_WHIRL_V2",
    closeRules: "ZHIZHUO_WHIRL_V3",
    rules: "ZHIZHUO_WHIRL_V4",
    name: "双瓶旋风",
    // 新夜只有一次普攻接触，合并旧版每轮两次接触的伤害。旋风仍按原单瓶基础计算。
    strikesPerSwing: 1, formerHitsPerSwing: 2,
    chance: 20,
    duration: 1.75, pulseInterval: .25, cooldown: 4,
    // V1/V2 的基础半径和 V3 的半径保留给已保存的守夜。
    radius: 96, legacyTargets: 4, damageMultiplier: 1.5,
    closeRadius: 56, castTargets: 6,
    // V4 使用确认后的 72 地图单位作为新夜基础命中半径。红风带继续使用独立的原版绘制参数。
    hitRadius: 72,
    // 表现每实际秒四圈。转速只决定取帧和风带角度，伤害用独立的扫击间隔。
    turnSeconds: .25
} as const;
export type ZhizhuoWhirlRules = typeof ZHIZHUO_WHIRL["legacyRules" | "wideRules" | "closeRules" | "rules"];
export function cappedZhizhuoWhirl(rule?: ZhizhuoWhirlRules) {
    return rule === ZHIZHUO_WHIRL.closeRules || rule === ZHIZHUO_WHIRL.rules;
}

/** 第三名英雄在首领波后招募。用较低单击伤害换单体控制，随同波怪物生命倍率成长。
 * 时长均为战斗秒，受暂停及瞄准减速影响。首领按较短麻痹时长计算。
 */
export const SONGLEI = {
    actorId: "Hero:songlei",
    name: "大夫·宋磊",
    portrait: "songlei_portrait",
    spritePrefix: "hero_songlei",
    attackName: "双棍麻痹",
    // 新守夜的单手动作沿用首次命中时点，把原来两棍的基础伤害结算为一下。
    singleStrike: { rule: "SONGLEI_SINGLE_STRIKE_V1", attackName: "单棍麻痹", damageMultiplier: 2 },
    lore: "吴家窑诊所关门后，宋磊拎着两根电棍去了城门。守门人问他来做什么，他说，看看谁跑得最急。",
    // 第一只首领之后开放。尔币费用按开村经营实跑校准，给守门与招募都留支出空间。
    recruitment: { waves: 12, coins: 112 },
    damage: 11, interval: 1.6, walkSpeed: 57, windupRange: 55, hitRange: 74,
    // 每棍独立抽样；三倍战速下普通怪停步 2.4 秒，首领停步 1 秒。
    paralysis: { chancePercent: 30, seconds: 7.2, bossSeconds: 3 }
} as const;
