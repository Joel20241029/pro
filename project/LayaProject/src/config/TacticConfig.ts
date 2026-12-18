import { NIGHT_PACE, RULE, secondsAtBattlePace } from "./RuleConfig";
import { RESOURCE_CONTRACT } from "./ResourceManifest";
import { CURRENT_WAVE_RHYTHM, WAVE_RHYTHM, type WaveRhythm } from "./DefenseConfig";
import { SPREAD_STRAIGHT_ENTRY_Y, STRAIGHT_ROAD } from "./StraightRoadConfig";

/** 单次战技保留原内部冷却。耗尽时本夜以次数为准。 */
const SINGLE_USE_COOLDOWN = 7;
/** 额外槽按次序购买；解锁后增加可携带的战技。 */
export const TACTIC_SLOTS = [{ unlockWaves: 15, coins: 105 }, { unlockWaves: 35, coins: 210 }] as const;

/** 村庄战技目录只登记已实现的效果。
 * 波数是当前村庄成功防守数，尔币为一次学习费用。
 * 持续时间使用固定战斗步，暂停与倍速由原战斗时钟管理；更改效果需重新调平。
 */
interface TacticBase {
    id: string; name: string; buttonName?: string; icon: string; order: number;
    summary: string; lore: string;
    unlockWaves: number; coins: number;
    ticks: number;
    /** 常速下的实际秒。 */
    cooldownSeconds: number;
    /** 冷却型省略本字段。 */
    usesPerNight?: number;
}
// 各效果只携带自己的参数；保护城门、齐射不能被当成攻速倍率。
export type TacticDefinition = TacticBase & (
    { effect: "ATTACK_SPEED" | "ATTACK_DAMAGE"; multiplier: number } |
    { effect: "MULTI_TARGET"; targets: number } |
    { effect: "GATE_INVULNERABLE" } |
    { effect: "MIND_LOCK" | "TIMED_BLAST" | "DRAGON_POISON" | "LAOTANER_CHARGE" | "DAMAGE_SHARE" }
);
export const DEFAULT_TACTIC = "KING_HEART";
/** 用户确认的第二种战技标识；存档及战前快照使用，不能随显示名称改动。 */
export const RAGE_TACTIC = "BAIYILIANG_RAGE";
/** 2026-11-15确认的城门保护战技；用于存档和战前快照，显示名调整不改此标识。 */
export const SHIELD_TACTIC = "ERNAN_SHIELD";
/** 2026-11-16确认的三目标齐射战技；存档/战前快照标识，不随显示名称改变。 */
export const SPLIT_TACTIC = "SPLIT_SUPER";
/** 全体罚站的稳定存档标识；显示名称可独立调整。 */
export const MIND_LOCK_TACTIC = "SONGLEI_MIND_LOCK";
/** 脚下有惊喜的命中半径由规则版本决定，预览、波纹与判定共用。 */
export const BLAST_TACTIC = "MENGZHAOYI_BLAST";
export const TIMED_BLAST = {
    icon: "icon_tactic_blast", delaySeconds: 3, radius: 140
} as const;
/** 稳定存档标识。本夜来敌在施放时或入场时染毒，伤害按最大生命的千分比结算。 */
export const DRAGON_POISON_TACTIC = "LONGLONG_POISON";
/** 一次施放覆盖本波；每只怪的基础毒效单独计时，击杀最多给当时仍中毒的敌人延长三秒。 */
export const DRAGON_POISON = {
    icon: "icon_tactic_dragon_poison", seconds: 6, intervalTicks: 1 / RULE.step,
    smallPermille: 40, bossPermille: 15, maxExtraSeconds: 3
} as const;
/** 稳定存档标识。第 30 胜后加入商城卡池，抽到即学会。 */
export const LAOTANER_TACTIC = "LAOTANER_CHARGE";
/** 屎来运转沿用旧队列的 3 路各 4 颗、碰撞和伤害。旧夜仍使用 groupGap 与 laneDelay 重演。
 * 新夜采用独立 DUNG 随机域，各路在中心线左右 0.17 个半路宽内错开。门前展开至 42%，让相近的球分开。
 * 常速每秒 48 步，首球依次错开 3 步，同行间隔 8~10 步，最迟第 36 步出门。
 * 变动采样或步距会改变战斗结果，需另立规则版本。 */
export const LAOTANER = {
    unlockWaves: 30, cooldownSeconds: 24, groups: 4, lanes: [-.68, 0, .68], groupGap: .16, laneDelay: [.02, .05, 0],
    scatter: { rule: "DUNG_ROLL_V1", seedDomain: 0x44554e47, laneJitter: .17, entryShare: .42, firstGap: 3, gapMin: 8, gapMax: 10 },
    speed: 268, gateInset: 14, spreadDistance: 102, entryLaneShare: .18, foot: { halfWidth: 8, back: 0, front: 0 },
    ordinaryPercent: 10, bossPercent: 5, targetLimit: 3, ordinaryContact: { x: 26, y: 21 }, bossContact: { x: 36, y: 28 }
} as const;
/** 拉个群的卡池和存档标识。名称可改，标识必须稳定。 */
export const GROUP_CHAT_TACTIC = "GROUP_CHAT";
/** 用户确认的固定群组。至少两只才能发动，数量不足五只时全选。
 * 1.1.0107 按用户要求，小怪和首领各自承受其他群员实际掉血的 100%，不按人数分摊。
 * 调整比例只改变对应目标的共享伤害和说明，不影响原命中和结算轮数。
 * 常速每半秒一次，以轮数决定结束步。修改轮数或间隔会同步改变战技占用时长，冷却从施放算起。
 * 独立随机域 GRUP 只影响选人，不能消耗村庄或下一只怪物的随机序列。 */
export const GROUP_CHAT = {
    icon: "icon_tactic_group_chat", minReady: 2, minGroup: 5, maxGroup: 20, seedDomain: 0x47525550,
    ordinaryPercent: 100, bossPercent: 100, intervalSeconds: .5, rounds: 12, cooldownSeconds: 20
} as const;

function groupChatTicks(pace: number) {
    return Math.round(GROUP_CHAT.intervalSeconds * pace / RULE.step) * GROUP_CHAT.rounds;
}
/** 最后一颗滚至入口的最晚步数。若全部提前命中，战斗步会提前结束效果。 */
export function laotanerChargeTicks(roadLength: number, pace: number = NIGHT_PACE.normal, scatter = true) {
    const { gateInset, speed, groups, groupGap, laneDelay, scatter: timing } = LAOTANER;
    const lastStart = scatter ? (groups - 1) * timing.gapMax + (laneDelay.length - 1) * timing.firstGap :
        Math.round(((groups - 1) * groupGap + Math.max(...laneDelay)) * pace / RULE.step);
    return lastStart + Math.ceil((roadLength - gateInset) * pace / (speed * RULE.step)) + 1;
}
/** 爆弹伤害以敌人最大生命计，普通怪和首领使用各自比例。 */
export const PERCENT_TACTIC_DAMAGE = { blastOrdinary: 55, blastBoss: 25 } as const;
/** 以战斗秒配置沿用固定逻辑步，卡片显示常速下玩家看到的秒数。 */
const SHIELD_SECONDS = 12, SPLIT_SECONDS = 15, MIND_LOCK_SECONDS = 9;
const ATTACK_BOOST_SECONDS = secondsAtBattlePace(RULE.bellTicks * RULE.step);

/** 保留各战技原有开放波数与历史定价。过期卤汁沿用第 45 波的档位。 */
const tacticLearning = [
    { unlockWaves: 0, coins: 0 },
    { unlockWaves: 5, coins: 45 },
    { unlockWaves: 10, coins: 60 },
    { unlockWaves: 15, coins: 80 },
    { unlockWaves: 20, coins: 100 },
    { unlockWaves: 25, coins: 125 },
    { unlockWaves: 45, coins: 230 }
] as const;
export const TACTICS: readonly TacticDefinition[] = [{
    id: DEFAULT_TACTIC, name: "全塔加班", icon: "icon_stone", order: 0,
    summary: `炮塔自动加班 · 全塔攻速 +50%，持续 ${ATTACK_BOOST_SECONDS} 秒`,
    lore: "从前下工铃和加班铃用的是同一口钟。炮塔一听见铃响，刚歇下来的齿轮又咔哒咔哒转了起来。",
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
    lore: "村里送喜饼讲究见者有份。炮塔也学会了这规矩，三只怪物同时上门，一只分到一发。",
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
    lore: "守村人一嗓子喊出「都给我站住」。山下的怪全停了，连首领都下意识背起手。他愣了片刻才想起，自己早就毕业了。",
    ...tacticLearning[5],
    effect: "MIND_LOCK", ticks: MIND_LOCK_SECONDS / RULE.step, cooldownSeconds: 16
}, {
    id: DRAGON_POISON_TACTIC, name: "过期卤汁", icon: DRAGON_POISON.icon, order: 6,
    summary: `这口卤汁喝早了 · 入场染毒，击倒中毒怪续时\n小怪基础扣 ${DRAGON_POISON.smallPermille * DRAGON_POISON.seconds / 10}%，首领扣 ${DRAGON_POISON.bossPermille * DRAGON_POISON.seconds / 10}% 最大生命`,
    lore: "村里有口老卤锅，锅盖上写着「闻着没事」。有怪偷尝了一勺，吃完也说没事，就是一路走、一路掉血。",
    ...tacticLearning[6],
    effect: "DRAGON_POISON", ticks: DRAGON_POISON.seconds * DRAGON_POISON.intervalTicks, cooldownSeconds: SINGLE_USE_COOLDOWN, usesPerNight: 1
}, {
    id: LAOTANER_TACTIC, name: "屎来运转", icon: "fx_dung_roll_0", order: 7,
    summary: `滚出 ${LAOTANER.groups * LAOTANER.lanes.length} 颗粪球，沿路错开冲撞。每撞一次，普通怪扣 ${LAOTANER.ordinaryPercent}%、首领扣 ${LAOTANER.bossPercent}% 最大生命，同一目标最多被撞 ${LAOTANER.targetLimit} 次。`,
    lore: "村里的旱厕三年没掏了。村长说，不能浪费，往外推。",
    unlockWaves: LAOTANER.unlockWaves, coins: 0,
    effect: "LAOTANER_CHARGE", ticks: laotanerChargeTicks(STRAIGHT_ROAD.wallY - SPREAD_STRAIGHT_ENTRY_Y), cooldownSeconds: LAOTANER.cooldownSeconds
}, {
    id: GROUP_CHAT_TACTIC, name: "拉个群", icon: GROUP_CHAT.icon, order: 8,
    summary: `随机拉入 ${GROUP_CHAT.minGroup}～${GROUP_CHAT.maxGroup} 只怪，只有 ${GROUP_CHAT.minReady}～${GROUP_CHAT.minGroup - 1} 只时全选。每 ${GROUP_CHAT.intervalSeconds} 秒共享其他群员受到的伤害，小怪承受 ${GROUP_CHAT.ordinaryPercent}%，首领 ${GROUP_CHAT.bossPercent}%，共 ${GROUP_CHAT.rounds} 轮。`,
    lore: "第一只怪在群里发了句「谁打我？」底下齐刷刷回了一排「我也疼」。",
    unlockWaves: 0, coins: 0,
    effect: "DAMAGE_SHARE", ticks: groupChatTicks(NIGHT_PACE.normal), cooldownSeconds: GROUP_CHAT.cooldownSeconds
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
                t.effect === "DRAGON_POISON" ? t.icon === DRAGON_POISON.icon :
                t.effect === "DAMAGE_SHARE" ? t.icon === GROUP_CHAT.icon : RESOURCE_CONTRACT.village.frames.includes(t.icon)) ||
            ![t.order, t.unlockWaves, t.coins].every(n => Number.isSafeInteger(n) && n >= 0) ||
            !["ATTACK_SPEED", "ATTACK_DAMAGE", "GATE_INVULNERABLE", "MULTI_TARGET", "MIND_LOCK", "TIMED_BLAST", "DRAGON_POISON", "LAOTANER_CHARGE", "DAMAGE_SHARE"].includes(t.effect) ||
            (t.usesPerNight !== undefined && (!Number.isSafeInteger(t.usesPerNight) || t.usesPerNight < 1)) ||
            !Number.isSafeInteger(t.cooldownSeconds) || !Number.isSafeInteger(tacticCooldownTicks(t)) ||
            t.cooldownSeconds <= 0 ||
            !Number.isSafeInteger(t.ticks) || t.ticks <= 0 ||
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
const LEARN_COINS = [0, 40, 56, 74, 92, 112, 218] as const;
const BALANCED_TACTICS: readonly TacticDefinition[] = TACTICS.map((skill): TacticDefinition => {
    if (skill.effect === "LAOTANER_CHARGE" || skill.effect === "DAMAGE_SHARE") return skill;
    const price = { ...skill, coins: LEARN_COINS[skill.order] };
    const { overtime, rage, shieldSeconds, splitSeconds, mindLockSeconds } = TACTIC_BALANCE;
    switch (price.effect) {
        case "ATTACK_SPEED":
            return { ...price, multiplier: overtime.multiplier, ticks: overtime.seconds / RULE.step, cooldownSeconds: overtime.cooldown,
                summary: `炮塔自动加班 · 全塔攻速 +${Math.round((overtime.multiplier - 1) * 100)}%，持续 ${secondsAtBattlePace(overtime.seconds)} 秒` };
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
        default: return price;
    }
});
/** V13 从对照试跑调整的战技参数。非 V13 读原配方，存量夜晚沿原参数复演。 */
export const CARD_TACTIC_EFFECTS = {
    blast: { ...TIMED_BLAST, delaySeconds: 2, radius: 182 },
    poison: { ...DRAGON_POISON, seconds: 5, smallPermille: 31, bossPermille: 14, maxExtraSeconds: 2 }
} as const;

const LEGACY_TACTIC_EFFECTS = { blast: TIMED_BLAST, poison: DRAGON_POISON } as const;

export function tacticEffects(rhythm?: WaveRhythm) {
    return rhythm === WAVE_RHYTHM.cardTuned ? CARD_TACTIC_EFFECTS : LEGACY_TACTIC_EFFECTS;
}

const CARD_TACTICS: readonly TacticDefinition[] = BALANCED_TACTICS.map((skill): TacticDefinition => {
    const { blast, poison } = CARD_TACTIC_EFFECTS;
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
        case "DRAGON_POISON": return { ...skill, ticks: poison.seconds * poison.intervalTicks,
            summary: `入场染毒 · 小怪基础扣 ${poison.smallPermille * poison.seconds / 10}%，首领扣 ${poison.bossPermille * poison.seconds / 10}% 最大生命` };
        case "LAOTANER_CHARGE":
        case "DAMAGE_SHARE": return skill;
    }
});

export function tacticDefinition(id: string, rhythm: WaveRhythm = CURRENT_WAVE_RHYTHM, pace: number = NIGHT_PACE.normal,
    percentCombat = rhythm === CURRENT_WAVE_RHYTHM): TacticDefinition {
    const found = TACTICS.find(t => t.id === id);
    if (!found) throw new Error("战技不存在");
    let skill = rhythm === WAVE_RHYTHM.cardTuned ? CARD_TACTICS[found.order]
        : rhythm === WAVE_RHYTHM.rebalanced ? BALANCED_TACTICS[found.order] : found;
    if (skill.effect === "DAMAGE_SHARE") return { ...skill, ticks: groupChatTicks(pace) };
    const duration = skill.ticks * RULE.step;
    if (percentCombat && skill.effect === "TIMED_BLAST") {
        const { blastOrdinary, blastBoss } = PERCENT_TACTIC_DAMAGE;
        skill = { ...skill, summary: `埋弹 ${secondsAtBattlePace(duration)} 秒后引爆。圈内普通怪扣 ${blastOrdinary}%，首领扣 ${blastBoss}% 最大生命。` };
    }
    if (pace === NIGHT_PACE.normal || !skill.summary.includes(" 秒")) return skill;
    // 带秒的摘要由同一份持续步数生成。续接旧夜时按它自己的常速呈现。
    return { ...skill, summary: skill.summary.replace(`${secondsAtBattlePace(duration)} 秒`, `${secondsAtBattlePace(duration, pace)} 秒`) };
}
validateTactics();
validateTactics(BALANCED_TACTICS);
validateTactics(CARD_TACTICS);
