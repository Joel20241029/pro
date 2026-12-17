/** 「今晚有点怪」首版规则。版本号随已排波次保存。调整下列战斗参数需保留旧版重演口径。
 * 最早第 8 波，两次特殊波编号至少差 4，符合条件的非首领波独立抽签，不累计保底。
 * seedDomain 为独立随机域（SPCL），避免影响村务、英雄或日常出怪序列。 */
export const SPECIAL = {
    rule: "SPECIAL_NIGHT_V1", first: 8, gap: 4, chance: 25, seedDomain: 0x5350434c,
    // 引怪香提供两个不同的预约选项。独立的 INCS 域固定当波候选，取消和重开不会重抽，也不推进自然排波。
    incenseChoices: 2, incenseSeed: 0x494e4353,
    // 收益只乘基础报酬，百分比按方案固定，钱袋只在获胜后兑付。
    bonus: 20, holdBonus: 30, twinsBonus: 50, bagCap: 100,
    // 常速秒，均由固定战斗步换算。开场另用界面时间，期间不开始战斗。
    intro: 1.5, green: 5, red: 3, survival: 60, sprint: 5, stage: 15,
    // 以下为首版编队及相对于同波同种来敌的倍率，不影响普通夜。
    migration: { count: 2.5, hp: .31, gate: .25, packs: 6 },
    race: { pack: 10, hp: .83, speed: 1.14, goldSpeed: 1.38, lead: 3 },
    giant: { hpPerEnemy: .28, speed: .19, rush: 1.8, gate: 72, thresholds: [.8,.6,.4], rage: .2,
        batch: .12, childHP: .72, scale: 3.55 },
    split: { family: 7, hp: [1.75, .76, .34], speed: [.65, 1, 1.32], size: [1.7, 1.15, .76],
        spread: .17, gate: [1, .75, .5] },
    // 每列按占道宽度判定碰撞，同一冲锋对同一目标最多结算一次。
    bowling: { pack: 12, width: 56, impact: .8, stun: 1.25, full: 8, start: .23, dash: 1.65, spreadSeconds: 1.2, pinSpeed: .84 },
    tour: { count: .24, hp: 1.8, speed: .78, radius: 180, armor: 1.25, pause: 2 },
    lights: { speed: 1.56 },
    // 每包值按普通/银/金/逃跑的相对份额累计，分母取本场总份额。
    rich: { gold: 14, silver: 5, runner: 9, values: [1, 2, 5, 3], hp: [1, 1.1, 1.6, .72], cross: 3.5, at: .44 },
    hold: { countPerSecond: 1.75, rush: 1.45 },
    twins: { hp: .56, gate: .56, escort: .57, headStart: 7, between: 9 }
} as const;

export type SpecialId = "MIGRATION" | "RACE" | "GIANT" | "SPLIT" | "BOWLING" | "TOUR" | "LIGHTS" | "RICH" | "HOLD" | "TWINS";
export type SpecialPlan = {
    rule: typeof SPECIAL.rule; id: SpecialId; seed: number;
    /** 排普通编队前的世界种子。附加关结束后复原同波，旧计划未保存此值。 */
    ordinarySeed?: number;
};
/** 首批十种玩法，有放回抽取。开放波次与相对权重取自随机池方案，改变只影响尚未排定的夜晚。 */
export const SPECIAL_NIGHTS: Record<SpecialId, { first: number; weight: number; name: string; brief: string; tip: string; quote: string }> = {
    MIGRATION: { first: SPECIAL.first, weight: 15, name: "史莱姆大迁徙", brief: "成群涌入，最后一批最多", tip: "等它们挤在一起再用范围攻击", quote: "隔壁池塘干了，全搬咱这儿啦！" },
    RACE: { first: SPECIAL.first, weight: 12, name: "青蛙运动会", brief: "分组起跑，金色冠军队压轴", tip: "看起跑倒计时，提前留好减速", quote: "谁把终点线画咱们村门口了？" },
    GIANT: { first: 16, weight: 10, name: "一只顶一百只", brief: "巨怪三次吐怪，残血加速", tip: "留一招范围攻击清掉小家伙", quote: "只来了一只……怎么这么大！" },
    SPLIT: { first: 16, weight: 12, name: "分裂吧！史莱姆", brief: "大变二，中变四，越小越快", tip: "趁离城门还远就打散它们", quote: "怎么回事？越打越多啊！" },
    BOWLING: { first: SPECIAL.first, weight: 12, name: "撞头芋保龄球", brief: "冲锋会撞翻沿途的同伴", tip: "留意红虚线，看看能撞飞几只", quote: "都让开！这帮家伙刹不住了！" },
    TOUR: { first: SPECIAL.first, weight: 10, name: "田螺旅游团", brief: "红旗导游保护附近的田螺", tip: "击败导游，其他田螺会停下找路", quote: "走了半天，怎么还没到？" },
    LIGHTS: { first: SPECIAL.first, weight: 12, name: "一二三，木头人！", brief: "绿灯快跑五秒，红灯定住三秒", tip: "趁红灯瞄准扎堆的怪物", quote: "我喊不许动，它们还真听话！" },
    RICH: { first: SPECIAL.first, weight: 5, name: "有钱真的可以为所欲为", brief: "打落钱袋，守住后带回村", tip: "看准金袋子，别漏掉横穿的快腿", quote: "听！钱袋子叮当响！" },
    HOLD: { first: 16, weight: 7, name: "坚持一分钟", brief: "守满60秒即胜，最后5秒冲锋", tip: "留好保门战技，撑到援军赶来", quote: "再坚持一分钟，援军就到！" },
    TWINS: { first: 28, weight: 5, name: "双王炸村", brief: "两位老对手先后登场", tip: "压低第一位的血量，再迎战第二位", quote: "一个还不够，还叫了帮手！" }
};
export const SPECIAL_IDS = Object.keys(SPECIAL_NIGHTS) as SpecialId[];
export const specialPercent = (id: SpecialId) => id === "HOLD" ? SPECIAL.holdBonus : id === "TWINS" ? SPECIAL.twinsBonus :
    id === "RICH" ? SPECIAL.bagCap : SPECIAL.bonus;
