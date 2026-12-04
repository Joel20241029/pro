import { NIGHT_PACE, RULE, secondsAtBattlePace } from "./RuleConfig";
import { RESOURCE_CONTRACT } from "./ResourceManifest";
import { PATH_LENGTH } from "../game/BattleRoad";
import { CURRENT_WAVE_RHYTHM, WAVE_RHYTHM, type WaveRhythm } from "./DefenseConfig";

/** 单次战技保留原内部冷却。耗尽时本夜以次数为准。 */
const SINGLE_USE_COOLDOWN = 7;
/** 额外槽按次序购买；解锁后增加可携带的战技。 */
export const TACTIC_SLOTS = [{ unlockWaves: 15, coins: 105 }, { unlockWaves: 35, coins: 210 }] as const;

/** 村庄战技与村民天赋分离；目录只登记已实现的效果。
 * 波数是当前村庄成功防守数，尔币为一次学习费用。加钱修门另在施放时扣费。
 * 持续时间使用固定战斗步，暂停与倍速由原战斗时钟管理；更改效果需重新调平。
 */
interface TacticBase {
    id: string; name: string; buttonName?: string; icon: string; order: number;
    summary: string; detail?: string; lore: string;
    unlockWaves: number; coins: number;
    ticks: number;
    /** 常速下的实际秒。加钱修门仅按胜利波数冷却。 */
    cooldownSeconds: number;
    /** 冷却型省略本字段。 */
    usesPerNight?: number;
}
// 各效果只携带自己的参数；保护城门、齐射不能被当成攻速倍率。
export type TacticDefinition = TacticBase & (
    { effect: "ATTACK_SPEED" | "ATTACK_DAMAGE"; multiplier: number } |
    { effect: "MULTI_TARGET"; targets: number } |
    { effect: "GATE_INVULNERABLE" } |
    { effect: "SUMMON_CHARGE" | "MIND_LOCK" | "TIMED_BLAST" | "HAND_SPEED" | "ZHOU_LOVE" | "DRAGON_POISON" | "KING_MERCY" }
);
/** 召集村民的冲锋节奏；时间用战斗步，距离用720图宽逻辑单位。 */
const summonPace = { gatherTicks: 12, startDelayTicks: 7, minSpeed: 125, maxSpeed: 175, gateInset: 7 } as const;
/** 村民散在约两个塔身长的路段内；横向分位覆盖两侧，前后间距错开避免形成横排。 */
export const SUMMON_CHARGE = {
    ...summonPace,
    count: 20, formationDepth: 166, laneSpread: .94,
    // 冲锋村民用较窄的脚部占地贴路；角色素材和显示尺寸的调整只影响表现。
    footprint: { halfWidth: 10, back: 16, front: 3 },
    // 半径涵盖村民与怪物的脚部，首领占地更宽。纵深以脚底而非头部或武器判定。
    contact: { ordinary: { x: 24, y: 14 }, boss: { x: 33, y: 19 } },
    // 对每只首领每次冲锋最多结算三次伤害；百分比基于出生生命值。
    bossHitPercent: 15, bossMaxPercent: 45,
    // 覆盖最迟起跑和最慢村民跑完整段路；全员退场时提前结束。
    maxTicks: summonPace.gatherTicks + summonPace.startDelayTicks +
        Math.ceil((PATH_LENGTH - summonPace.gateInset) / (summonPace.minSpeed * RULE.step))
} as const;
export const DEFAULT_TACTIC = "KING_HEART";
/** 用户确认的第二种战技标识；存档及战前快照使用，不能随显示名称改动。 */
export const RAGE_TACTIC = "BAIYILIANG_RAGE";
/** 2026-11-15确认的城门保护战技；用于存档和战前快照，显示名调整不改此标识。 */
export const SHIELD_TACTIC = "ERNAN_SHIELD";
/** 2026-11-16确认的三目标齐射战技；存档/战前快照标识，不随显示名称改变。 */
export const SPLIT_TACTIC = "SPLIT_SUPER";
/** 1.0.53 的召唤战技标识，用于战前快照和已学战技列表。 */
export const SUMMON_TACTIC = "ZHIZHUO_SUMMON";
/** 全体罚站的稳定存档标识；显示名称可独立调整。 */
export const MIND_LOCK_TACTIC = "SONGLEI_MIND_LOCK";
/** 脚下有惊喜的命中半径由规则版本决定，预览、波纹与判定共用。 */
export const BLAST_TACTIC = "MENGZHAOYI_BLAST";
export const TIMED_BLAST = {
    icon: "icon_tactic_blast", delaySeconds: 3, radius: 140
} as const;
/** 连点战技的稳定存档标识。用最大生命比例维持后期作用，首领倍率保留撞门压力。 */
export const HAND_SPEED_TACTIC = "MINGBO_HAND_SPEED";
/** 4 个实际游玩秒内第 15 次有效点按立即压低在场敌人血量。比例以各自最大生命计，只减不增。 */
export const HAND_SPEED = {
    icon: "icon_tactic_hand_speed", seconds: 4, burstTaps: 15, burstRemainingPercent: 10,
    ordinaryPermille: 30, bossPermille: 10
} as const;
/** 村口抽签的持久身份。成功清场后，本夜后续来敌（包括首领和召唤怪）以此比例进入，最大生命沿用原值。 */
export const ZHOU_LOVE_TACTIC = "ZHOU_BO_LOVE";
export const ZHOU_LOVE_SPAWN_HEALTH_PERCENT = 65;
/** 男村民更多或人数持平时，沿用按最大生命恢复的比例。 */
export const ZHOU_LOVE_HEAL = 0.25;
/** 稳定存档标识。本夜来敌在施放时或入场时染毒，伤害按最大生命的千分比结算。 */
export const DRAGON_POISON_TACTIC = "LONGLONG_POISON";
/** 一次施放覆盖本波；每只怪的基础毒效单独计时，击杀最多给当时仍中毒的敌人延长三秒。 */
export const DRAGON_POISON = {
    icon: "icon_tactic_dragon_poison", seconds: 6, intervalTicks: 1 / RULE.step,
    smallPermille: 40, bossPermille: 15, maxExtraSeconds: 3
} as const;
/** 加钱修门的固定存档标识。费用按确认时的库存向上取整，冷却为基础波数加累计成功施放次数。 */
export const KING_MERCY_TACTIC = "KING_MERCY";
export const KING_MERCY = { offeringPercent: 50, minimumCoins: 20, baseCooldownWaves: 5 } as const;
/** 代替直接清怪的新战技伤害，按敌人最大生命计算。冲锋每次对同一普通怪只扣一笔。 */
export const PERCENT_TACTIC_DAMAGE = { blastOrdinary: 55, blastBoss: 25, summonOrdinary: 40, love: 35 } as const;
/** 以战斗秒配置沿用固定逻辑步，卡片显示常速下玩家看到的秒数。 */
const SHIELD_SECONDS = 12, SPLIT_SECONDS = 15, MIND_LOCK_SECONDS = 9;
const ATTACK_BOOST_SECONDS = secondsAtBattlePace(RULE.bellTicks * RULE.step);

/** 每守住五波开放一项。档位费用随学习进度递增，最高档仍可用初始仓储支付。 */
const tacticLearning = [
    { unlockWaves: 0, coins: 0 },
    { unlockWaves: 5, coins: 45 },
    { unlockWaves: 10, coins: 60 },
    { unlockWaves: 15, coins: 80 },
    { unlockWaves: 20, coins: 100 },
    { unlockWaves: 25, coins: 125 },
    { unlockWaves: 30, coins: 150 },
    { unlockWaves: 35, coins: 180 },
    // 可一次清掉在场首领，学习安排在目前技能阶梯的最后一档。
    { unlockWaves: 40, coins: 205 },
    // 保持五波阶梯，最高价格仍可用初始仓储支付。
    { unlockWaves: 45, coins: 230 },
    { unlockWaves: 50, coins: 260 }
] as const;
export const TACTICS: readonly TacticDefinition[] = [{
    id: DEFAULT_TACTIC, name: "全塔加班", icon: "icon_stone", order: 0,
    summary: `守塔人加个班 · 全塔攻速 +50%，持续 ${ATTACK_BOOST_SECONDS} 秒`,
    lore: "从前下工铃和加班铃用的是同一口钟。守塔人听见铃声，刚把凳子搬来坐下，楼下又喊了一声「再打一轮！」",
    ...tacticLearning[0],
    effect: "ATTACK_SPEED", ticks: RULE.bellTicks, cooldownSeconds: 18, multiplier: RULE.bellSpeedMultiplier
}, {
    id: SHIELD_TACTIC, name: "城门打烊", icon: "icon_tactic_shield", order: 1,
    summary: `打烊谢客 · 城门无敌 ${secondsAtBattlePace(SHIELD_SECONDS)} 秒`,
    lore: "守门人把「今日打烊」挂得格外低，怕来客瞧不见。怪物还是上来撞门，他只好隔着门回一句「明天也别来了。」",
    ...tacticLearning[1],
    effect: "GATE_INVULNERABLE", ticks: SHIELD_SECONDS / RULE.step, cooldownSeconds: 18
}, {
    id: RAGE_TACTIC, name: "塔塔发火", icon: "icon_tactic_rage", order: 2,
    summary: `全塔都上火 · 全塔伤害 +50%，持续 ${ATTACK_BOOST_SECONDS} 秒`,
    lore: "怪物在塔下骂了一句「打得还没我扔得疼」。那一晚，附近几座塔谁都没接话，只是默默把弹药换成了大号。",
    ...tacticLearning[2],
    // 与全塔加班等长；独立伤害乘区1.5在最终取整前计算。
    effect: "ATTACK_DAMAGE", ticks: RULE.bellTicks, cooldownSeconds: 18, multiplier: 1.5
}, {
    id: SPLIT_TACTIC, name: "一炮管三家", icon: "icon_arrow", order: 3,
    summary: `一轮照顾三家 · 全塔齐射 3 个目标，持续 ${secondsAtBattlePace(SPLIT_SECONDS)} 秒`,
    lore: "村里送喜饼讲究见者有份。这规矩传到守塔人耳朵里，当晚三拨怪物都挨了一发。他回去还特地在账本上记了个「均分」。",
    ...tacticLearning[3],
    // 保持每轮三目标及各塔原攻速。
    effect: "MULTI_TARGET", ticks: SPLIT_SECONDS / RULE.step, cooldownSeconds: 19, targets: 3
}, {
    id: BLAST_TACTIC, name: "脚下有惊喜", icon: TIMED_BLAST.icon, order: 4,
    summary: `点路面埋份惊喜 · ${secondsAtBattlePace(TIMED_BLAST.delaySeconds)} 秒后引爆，圈内敌人全灭`,
    lore: "村里给友谊路立了块牌子，上面只写「小心脚下」。跑头一个的怪还回头嘱咐大伙别踩坑，话刚说完，他就替大家试了。",
    ...tacticLearning[4],
    effect: "TIMED_BLAST", ticks: TIMED_BLAST.delaySeconds / RULE.step, cooldownSeconds: 20, usesPerNight: 2
}, {
    id: MIND_LOCK_TACTIC, name: "全体罚站", icon: "icon_slow", order: 5,
    summary: `全场怪物原地罚站 ${secondsAtBattlePace(MIND_LOCK_SECONDS)} 秒 · 首领也得站`,
    lore: "守夜人一嗓子喊出「都给我站住」。山下的怪全停了，连首领都下意识背起手。他愣了片刻才想起，自己早就毕业了。",
    ...tacticLearning[5],
    effect: "MIND_LOCK", ticks: MIND_LOCK_SECONDS / RULE.step, cooldownSeconds: 16
}, {
    id: HAND_SPEED_TACTIC, name: "手指打卡", icon: HAND_SPEED.icon, order: 6,
    summary: `冻结战场 · 连点打卡 ${HAND_SPEED.burstTaps} 次，压至 ${HAND_SPEED.burstRemainingPercent}% 血量`,
    lore: "打卡机只认手指，守夜人就替全村按了一遍。怪物等着看他什么时候下班，一抬头才发现，挨这顿的都是自己人。",
    ...tacticLearning[6],
    // 连点结束后战斗时钟恢复，26 秒后可再次使用。长夜能再出手，近门时仍需要把握时机。
    effect: "HAND_SPEED", ticks: HAND_SPEED.seconds / RULE.step, cooldownSeconds: 26
}, {
    id: SUMMON_TACTIC, name: "临时工来了", icon: "icon_population", order: 7,
    summary: `${SUMMON_CHARGE.count} 名村民临时上岗 · 集结后冲锋`,
    detail: `${SUMMON_CHARGE.count} 名普通村民集结冲锋\n一人换一只小怪\n每只首领最多扣 ${SUMMON_CHARGE.bossMaxPercent}% 最大生命`,
    lore: "村口招临时工，说是只干一趟，管一顿饭。大伙领着袖标刚跑出去，就听见后面喊「说好了，只跑一趟！」",
    ...tacticLearning[7],
    effect: "SUMMON_CHARGE", ticks: SUMMON_CHARGE.maxTicks, cooldownSeconds: 24, usesPerNight: 2
}, {
    id: ZHOU_LOVE_TACTIC, name: "村口抽签", icon: "icon_tactic_scroll", order: 8,
    summary: `女村民更多 · 清场，后续来敌剩 ${ZHOU_LOVE_SPAWN_HEALTH_PERCENT}% 生命\n男多或持平 · 在场来敌回 ${ZHOU_LOVE_HEAL * 100}% 最大生命`,
    lore: "签筒里就两根签，一根写着「送走」，一根写着「送补汤」。守门人每次摇完都先数人头，最怕村里恰好来了位大爷。",
    ...tacticLearning[8],
    effect: "ZHOU_LOVE", ticks: 0, cooldownSeconds: SINGLE_USE_COOLDOWN, usesPerNight: 1
}, {
    id: DRAGON_POISON_TACTIC, name: "过期卤汁", icon: DRAGON_POISON.icon, order: 9,
    summary: `这口卤汁喝早了 · 入场染毒，击倒中毒怪续时\n小怪基础扣 ${DRAGON_POISON.smallPermille * DRAGON_POISON.seconds / 10}%，首领扣 ${DRAGON_POISON.bossPermille * DRAGON_POISON.seconds / 10}% 最大生命`,
    lore: "村里有口老卤锅，锅盖上写着「闻着没事」。有怪偷尝了一勺，吃完也说没事，就是一路走、一路掉血。",
    ...tacticLearning[9],
    effect: "DRAGON_POISON", ticks: DRAGON_POISON.seconds * DRAGON_POISON.intervalTicks, cooldownSeconds: SINGLE_USE_COOLDOWN, usesPerNight: 1
}, {
    id: KING_MERCY_TACTIC, name: "加钱修门", icon: "icon_build", order: 10,
    summary: "付出半数余额 · 清走在场敌军，修满城门",
    lore: "夜里敲开木匠的门，他看了一眼排到路口的怪，只问「加班费谁出？」加班费刚到手，木匠连门带堵门的客人一起收拾了。",
    ...tacticLearning[10],
    effect: "KING_MERCY", ticks: 0, cooldownSeconds: 0, usesPerNight: 1
}];

/** 从常速显示换算到战斗步。暂停、减速由战斗时钟统一管理。 */
export function tacticCooldownTicks(tactic: TacticDefinition, pace: number = NIGHT_PACE.normal) {
    return Math.round(tactic.cooldownSeconds * pace / RULE.step);
}

/** 配置错误直接暴露，不能把未知技能静默当成默认技能。供启动与配置测试共用。 */
export function validateTactics(definitions: readonly TacticDefinition[] = TACTICS) {
    const seen = new Set<string>();
    for (const t of definitions) {
        // 战技选择在守夜前即可打开，图标随进村素材准备。
        if (![t.id, t.name, t.icon, t.summary, t.lore].every(v => typeof v === "string" && v.trim().length > 0) ||
            seen.has(t.id) || !(t.effect === "TIMED_BLAST" ? t.icon === TIMED_BLAST.icon :
                t.effect === "HAND_SPEED" ? t.icon === HAND_SPEED.icon :
                    t.effect === "DRAGON_POISON" ? t.icon === DRAGON_POISON.icon : RESOURCE_CONTRACT.village.frames.includes(t.icon)) ||
            ![t.order, t.unlockWaves, t.coins].every(n => Number.isSafeInteger(n) && n >= 0) ||
            !["ATTACK_SPEED", "ATTACK_DAMAGE", "GATE_INVULNERABLE", "MULTI_TARGET", "SUMMON_CHARGE", "MIND_LOCK", "TIMED_BLAST", "HAND_SPEED", "ZHOU_LOVE", "DRAGON_POISON", "KING_MERCY"].includes(t.effect) ||
            (t.usesPerNight !== undefined && (!Number.isSafeInteger(t.usesPerNight) || t.usesPerNight < 1)) ||
            !Number.isSafeInteger(t.cooldownSeconds) || !Number.isSafeInteger(tacticCooldownTicks(t)) ||
            (t.effect === "KING_MERCY" ? t.cooldownSeconds !== 0 || t.usesPerNight !== 1 : t.cooldownSeconds <= 0) ||
            !Number.isSafeInteger(t.ticks) || (t.effect === "ZHOU_LOVE" || t.effect === "KING_MERCY" ? t.ticks !== 0 : t.ticks <= 0) ||
            (t.effect === "MULTI_TARGET" ? !Number.isSafeInteger(t.targets) || t.targets < 2 || t.targets > RULE.effectCap || "multiplier" in t :
                t.effect === "ATTACK_SPEED" || t.effect === "ATTACK_DAMAGE" ?
                    !Number.isFinite(t.multiplier) || t.multiplier <= 0 : "multiplier" in t))
            throw new Error("战技配置无效");
        seen.add(t.id);
    }
    const initial = definitions.find(t => t.id === DEFAULT_TACTIC);
    if (!initial || initial.unlockWaves !== 0 || initial.coins !== 0)
        throw new Error("初始战技必须免费可用");
}
/** 新夜把冷却型战技的出手机会与更长的波次配平。时长按战斗秒，冷却按现实秒。 */
export const TACTIC_BALANCE = {
    overtime: { multiplier: 1.45, seconds: 18, cooldown: 16 },
    rage: { multiplier: 1.60, seconds: 15, cooldown: 18 },
    shieldSeconds: 15, splitSeconds: 12, mindLockSeconds: 10.5
} as const;
const LEARN_COINS = [0, 40, 56, 74, 92, 112, 135, 165, 195, 218, 250] as const;
const BALANCED_TACTICS: readonly TacticDefinition[] = TACTICS.map((skill): TacticDefinition => {
    const price = { ...skill, coins: LEARN_COINS[skill.order] };
    const { overtime, rage, shieldSeconds, splitSeconds, mindLockSeconds } = TACTIC_BALANCE;
    switch (price.effect) {
        case "ATTACK_SPEED":
            return { ...price, multiplier: overtime.multiplier, ticks: overtime.seconds / RULE.step, cooldownSeconds: overtime.cooldown,
                summary: `守塔人加个班 · 全塔攻速 +${Math.round((overtime.multiplier - 1) * 100)}%，持续 ${secondsAtBattlePace(overtime.seconds)} 秒` };
        case "ATTACK_DAMAGE":
            return { ...price, multiplier: rage.multiplier, ticks: rage.seconds / RULE.step, cooldownSeconds: rage.cooldown,
                summary: `全塔都上火 · 全塔伤害 +${Math.round((rage.multiplier - 1) * 100)}%，持续 ${secondsAtBattlePace(rage.seconds)} 秒` };
        case "GATE_INVULNERABLE":
            return { ...price, ticks: shieldSeconds / RULE.step, cooldownSeconds: 17,
                summary: `打烊谢客 · 城门无敌 ${secondsAtBattlePace(shieldSeconds)} 秒` };
        case "MULTI_TARGET":
            return { ...price, ticks: splitSeconds / RULE.step, cooldownSeconds: 20,
                summary: `一轮照顾三家 · 全塔齐射 ${price.targets} 个目标，持续 ${secondsAtBattlePace(splitSeconds)} 秒` };
        case "MIND_LOCK":
            return { ...price, ticks: mindLockSeconds / RULE.step, cooldownSeconds: 17,
                summary: `全场怪物原地罚站 ${secondsAtBattlePace(mindLockSeconds)} 秒 · 首领也得站` };
        case "TIMED_BLAST": return { ...price, cooldownSeconds: 25 };
        case "SUMMON_CHARGE": return { ...price, cooldownSeconds: 22 };
        case "HAND_SPEED": return { ...price, cooldownSeconds: 30 };
        default: return price;
    }
});
/** V13 从对照试跑调整的战技参数。非 V13 读原配方，存量夜晚沿原参数复演。 */
export const CARD_TACTIC_EFFECTS = {
    blast: { ...TIMED_BLAST, delaySeconds: 2, radius: 182 },
    hand: { ...HAND_SPEED, burstRemainingPercent: 33, ordinaryPermille: 29, bossPermille: 11 },
    poison: { ...DRAGON_POISON, seconds: 5, smallPermille: 31, bossPermille: 14, maxExtraSeconds: 2 },
    summon: { ...SUMMON_CHARGE, count: 18, bossHitPercent: 13, bossMaxPercent: 39 },
    love: { spawnHealth: 73, heal: .10 },
    mercy: { ...KING_MERCY, offeringPercent: 60 }
} as const;

const LEGACY_TACTIC_EFFECTS = { blast: TIMED_BLAST, hand: HAND_SPEED, poison: DRAGON_POISON, summon: SUMMON_CHARGE,
    love: { spawnHealth: ZHOU_LOVE_SPAWN_HEALTH_PERCENT, heal: ZHOU_LOVE_HEAL }, mercy: KING_MERCY } as const;

export function tacticEffects(rhythm?: WaveRhythm) {
    return rhythm === WAVE_RHYTHM.cardTuned ? CARD_TACTIC_EFFECTS : LEGACY_TACTIC_EFFECTS;
}

const CARD_TACTICS: readonly TacticDefinition[] = BALANCED_TACTICS.map((skill): TacticDefinition => {
    const { blast, hand, poison, summon, love, mercy } = CARD_TACTIC_EFFECTS;
    switch (skill.effect) {
        case "ATTACK_SPEED": return { ...skill, multiplier: 1.51, cooldownSeconds: 15,
            summary: "全塔攻速 +51%，持续 " + secondsAtBattlePace(18) + " 秒" };
        case "ATTACK_DAMAGE": return { ...skill, multiplier: 1.56, cooldownSeconds: 17,
            summary: "全塔伤害 +56%，持续 " + secondsAtBattlePace(15) + " 秒" };
        case "GATE_INVULNERABLE": return { ...skill, ticks: Math.round(21 / RULE.step), cooldownSeconds: 16,
            summary: "城门无敌 " + secondsAtBattlePace(21) + " 秒" };
        case "MULTI_TARGET": return { ...skill, ticks: Math.round(8.5 / RULE.step), cooldownSeconds: 21,
            summary: `全塔每轮最多齐射 ${skill.targets} 个目标，持续 ${secondsAtBattlePace(8.5)} 秒` };
        case "MIND_LOCK": return { ...skill, ticks: Math.round(13 / RULE.step), cooldownSeconds: 15,
            summary: "全场怪物停步 " + secondsAtBattlePace(13) + " 秒 · 首领也得站" };
        case "TIMED_BLAST": return { ...skill, ticks: Math.round(blast.delaySeconds / RULE.step), usesPerNight: 3, cooldownSeconds: 15,
            summary: `在路面埋弹，${secondsAtBattlePace(blast.delaySeconds)} 秒后引爆，击倒半径 ${blast.radius} 内的敌人` };
        case "HAND_SPEED": return { ...skill, cooldownSeconds: 32,
            summary: `冻结战场 · 连点 ${hand.burstTaps} 次，压至 ${hand.burstRemainingPercent}% 血量` };
        case "SUMMON_CHARGE": return { ...skill, cooldownSeconds: 24,
            summary: `${summon.count} 位村民集结后冲锋`,
            detail: `${summon.count} 位村民集结冲锋，一人换一只小怪。每只首领最多扣 ${summon.bossMaxPercent}% 最大生命。` };
        case "ZHOU_LOVE": return { ...skill,
            summary: `女村民更多 · 清场，后续来敌剩 ${love.spawnHealth}% 生命\n男多或持平 · 在场来敌回复 ${love.heal * 100}% 最大生命` };
        case "DRAGON_POISON": return { ...skill, ticks: poison.seconds * poison.intervalTicks,
            summary: `入场染毒 · 小怪基础扣 ${poison.smallPermille * poison.seconds / 10}%，首领扣 ${poison.bossPermille * poison.seconds / 10}% 最大生命` };
        case "KING_MERCY": return { ...skill, summary: `付出 ${mercy.offeringPercent}% 余额 · 清走在场敌军，修满城门` };
    }
});

export function tacticDefinition(id: string, rhythm: WaveRhythm = CURRENT_WAVE_RHYTHM, pace: number = NIGHT_PACE.normal,
    percentCombat = rhythm === CURRENT_WAVE_RHYTHM): TacticDefinition {
    const found = TACTICS.find(t => t.id === id);
    if (!found) throw new Error("战技不存在");
    let skill = rhythm === WAVE_RHYTHM.cardTuned ? CARD_TACTICS[found.order]
        : rhythm === WAVE_RHYTHM.rebalanced ? BALANCED_TACTICS[found.order] : found;
    const duration = skill.ticks * RULE.step;
    if (percentCombat) {
        const { blastOrdinary, blastBoss, summonOrdinary, love } = PERCENT_TACTIC_DAMAGE;
        const spec = tacticEffects(rhythm);
        switch (skill.effect) {
            case "TIMED_BLAST": skill = { ...skill, summary: `埋弹 ${secondsAtBattlePace(duration)} 秒后引爆。圈内普通怪扣 ${blastOrdinary}%，首领扣 ${blastBoss}% 最大生命。` }; break;
            case "SUMMON_CHARGE": skill = { ...skill, detail: `${spec.summon.count} 位村民集结冲锋。每次对同一普通怪最多扣 ${summonOrdinary}% 最大生命。首领每撞一次扣 ${spec.summon.bossHitPercent}%，单次冲锋最多扣 ${spec.summon.bossMaxPercent}%。` }; break;
            case "ZHOU_LOVE": skill = { ...skill, summary: `女村民更多 · 在场怪物各扣 ${love}% 最大生命，之后来敌以 ${spec.love.spawnHealth}% 生命入场\n男多或持平 · 在场怪物各回复 ${spec.love.heal * 100}% 最大生命` }; break;
        }
    }
    if (pace === NIGHT_PACE.normal || !skill.summary.includes(" 秒")) return skill;
    // 带秒的摘要由同一份持续步数生成。续接旧夜时按它自己的常速呈现。
    return { ...skill, summary: skill.summary.replace(`${secondsAtBattlePace(duration)} 秒`, `${secondsAtBattlePace(duration, pace)} 秒`) };
}
validateTactics();
validateTactics(BALANCED_TACTICS);
validateTactics(CARD_TACTICS);
