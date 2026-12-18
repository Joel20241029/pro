import { ERJIE } from "../../config/ErjieHeroConfig";
import { SIBEIER } from "../../config/SibeierHeroConfig";
import { CAODAZHUANG } from "../../config/CaodazhuangHeroConfig";
import { MAGUOCHENG } from "../../config/MaguochengHeroConfig";
import { HANDA, handaBraDamage } from "../../config/HandaHeroConfig";
import { MENGZHAOYI, MENGZHAOYI_TOTEM } from "../../config/MengzhaoyiHeroConfig";
import { MINGBO, MINGBO_KILL_COINS_RULE } from "../../config/MingboHeroConfig";
import { ZHOUBO, ZHOUBO_ATTACK_REFERENCE, ZHOUBO_DEMON, ZHOUBO_DEMON_RULES, type DemonRules } from "../../config/ZhouboHeroConfig";
import { LONGLONG, LONGLONG_DANCE, LONGLONG_DANCE_RULES } from "../../config/LonglongHeroConfig";
import { ZHAIYI } from "../../config/ZhaiyiHeroConfig";
import { XUCHAO, XUCHAO_DEVOUR, XUCHAO_RULES } from "../../config/XuchaoHeroConfig";
import { xuchaoSummonAttackAt } from "../../game/HeroTeam";
import { ERBAI, ERBAI_COMBAT } from "../../config/ErbaiHeroConfig";
import { erbaiCombatDamage, erbaiDamage } from "../../game/ErbaiSortie";
import { WAVE_RHYTHM, heroCombatMode, heroPressureAction, straightHeroEffects } from "../../config/DefenseConfig";
import { zhaiyiDamage } from "../../game/ZhaiyiSortie";
import { HERO_TEAM } from "../../config/HeroTeamConfig";
import { HERO_CARD_ROSTER, HERO_CARDS, heroFullPortrait } from "../../config/HeroCardConfig";
import { heroCardCost, heroCardSpendReady, heroDiscovered, heroEffectsUnlocked, heroInfoUnlocked, heroIsElder } from "../../game/HeroCollection";
import { heroAttackAt, selectedHeroes } from "../../game/HeroTeam";
import { ERNAN } from "../../config/ErnanHeroConfig";
import { ernanDamage } from "../../game/ErnanSortie";
import { ZHAO } from "../../config/ZhaoHeroConfig";
import { DELIVERY_EXPRESS, DELIVERY_HERO as DELIVERY } from "../../config/DeliveryHeroConfig";
import { cappedZhizhuoWhirl, HERO, SONGLEI, ZHIZHUO_WHIRL } from "../../config/HeroConfig";
import { HERO_SKILLS as SKILL, erbaiHeavySwing, isHeroSkillRules, songleiChainChance, xuchaoBuffBonus } from "../../config/HeroSkillConfig";
import type { GameState, HeroChoice } from "../../game/GameState";
import { deliveryDamage, zhaoDamage } from "../../game/DeliverySortie";
import { heroStrikeDamage } from "../../game/HeroSortie";
import { PERCENT_COMBAT_RULES_V1, RULE, nightPace, secondsAtBattlePace, usesPercentCombat } from "../../config/RuleConfig";
import { ScrollList } from "../ScrollList";
import { openCardShop } from "./CardDrawNavigation";
import { C, UI } from "../UiTheme";
import { amount, growthPreview } from "../ViewText";
import { actionHintsBlocked } from "../ActionHints";
import { drawCardImage } from "./CardDrawCards";
import { cardProgress, lineupPlate, lineupSlot, rosterLawn, rosterText, rosterTile, ROSTER_VIEW as LAYOUT, whirlwindBadge } from "./HeroRosterArt";
import type { Panel, PanelContext } from "./PanelContext";

/** 定稿里的短标签和整行效果成对维护，随战斗规则直接计算显示值。 */
type SkillLine = readonly [label: string, effect: string];
type RosterEntry = {
    id: HeroChoice; name: string; spritePrefix: string;
    skill: string; describe: (state: GameState, attack?: number) => string | readonly SkillLine[]; lore: string;
};

/** 名册与资料页共用首次实战的解锁条件。 */
const HERO_TRIAL_HINT = "上阵完成一场防守后解锁技能详情";

const pressureActions = (s: GameState) => heroPressureAction(heroCombatMode(s.wave?.rhythm));
const effects = (s: GameState) => straightHeroEffects(heroCombatMode(s.wave?.rhythm));
const seconds = (s: GameState, duration: number) => secondsAtBattlePace(duration, nightPace(s.night));
const usesNewSkills = (s: GameState) => !s.night || isHeroSkillRules(s.night.heroSkills);
const expressDelivery = (s: GameState) => s.night ? s.night.deliveryExpress === DELIVERY_EXPRESS.rule :
    !s.wave || s.wave.rhythm === WAVE_RHYTHM.cardTuned;
const erbaiRules = (s: GameState) => s.night ? s.night.erbaiCombat :
    s.wave?.rhythm === WAVE_RHYTHM.cardTuned ? ERBAI_COMBAT.rule : undefined;
const zhouboRules = (s: GameState): DemonRules => ZHOUBO_DEMON_RULES[s.night?.zhouboDemon ?? ZHOUBO_DEMON.rule];
const zhouboShotPercent = (permille: number, attack: number) =>
    `${Math.round(permille * attack * 10 / ZHOUBO_ATTACK_REFERENCE) / 100}%`;
const ROSTER: readonly RosterEntry[] = [
    { id: HERO.actorId, name: HERO.name, spritePrefix: HERO.spritePrefix,
        skill: ZHIZHUO_WHIRL.name,
        describe: (s, attack) => {
            const damage = attack ?? heroStrikeDamage(s.day, s.wave?.rhythm);
            const newSwing = !s.night || s.night.zhizhuoWhirl !== undefined;
            const cappedWhirl = !s.night || cappedZhizhuoWhirl(s.night.zhizhuoWhirl);
            const sweepTargets = s.night?.zhizhuoWhirl === ZHIZHUO_WHIRL.legacyRules
                ? `最多 ${ZHIZHUO_WHIRL.legacyTargets} 只圈内地面怪物` : "圈内所有地面怪物";
            const hits = newSwing ? ZHIZHUO_WHIRL.formerHitsPerSwing : 1;
            const bossDamage = Math.floor(damage * HERO.duel.bossMultiplier * (effects(s)?.bottleBossBoost ?? 1));
            if (usesNewSkills(s)) return [
                ["触发", `挥瓶命中并收招后，${SKILL.zhizhuo.chance}% 概率发动。`],
                ["连击", `原地旋转 ${SKILL.zhizhuo.duration} 秒，每秒扫击 ${SKILL.zhizhuo.sweepsPerSecond} 次。`],
                ["伤害", `每次命中造成 ${amount(Math.floor(damage * ZHIZHUO_WHIRL.damageMultiplier))} 点伤害。`],
                ["范围", cappedWhirl ? `最多命中 ${ZHIZHUO_WHIRL.castTargets} 个目标，包括首领。` : "击中圈内所有地面怪物。"]
            ];
            return [
                `每 ${seconds(s, Math.round(HERO.duel.interval * (effects(s)?.bottleInterval ?? 1) / RULE.step) * RULE.step)} 秒${newSwing ? HERO.attackName : HERO.legacyAttackName}${pressureActions(s) ? "，可同时扫到附近怪物" : "，瞄准同一敌人"}`,
                `单次命中伤害 ${amount(damage * hits)}，对首领 ${amount(bossDamage * hits)}`,
                ...(newSwing ? [
                    `挥瓶命中后有 ${ZHIZHUO_WHIRL.chance}% 概率原地转 ${ZHIZHUO_WHIRL.duration} 秒`,
                    `每 ${ZHIZHUO_WHIRL.pulseInterval} 秒扫${sweepTargets}，单次伤害 ${amount(Math.floor(damage * ZHIZHUO_WHIRL.damageMultiplier))}`,
                    `旋风结束后冷却 ${ZHIZHUO_WHIRL.cooldown} 秒，首领也能被扫中`
                ] : [])
            ].join("\n");
        },
        lore: HERO.lore },
    { id: DELIVERY.actorId, name: DELIVERY.name, spritePrefix: DELIVERY.spritePrefix,
        skill: DELIVERY.attackName,
        describe: (s, attack) => {
            if (expressDelivery(s)) {
                const tuned = straightHeroEffects(WAVE_RHYTHM.cardTuned)!;
                const direct = attack ?? DELIVERY_EXPRESS.damage;
                return [
                    ["直击", `外卖落地必爆，直击伤害 ${amount(direct)}。`],
                    ["溅射", `最多波及 ${DELIVERY.solo.splashTargets + tuned.deliveryExtraTargets} 只，各受 ${amount(Math.floor(direct * tuned.deliverySplashRatio))} 点伤害。`],
                    ["减速", `命中的普通怪减速 ${SKILL.delivery.slowPercent}%，持续 ${SKILL.delivery.duration} 秒。`]
                ];
            }
            return (usesNewSkills(s) ? [
                `纸袋直击伤害 ${amount(attack ?? deliveryDamage(s.day, s.wave?.rhythm))}，落地可溅射减速`,
                `命中有 ${SKILL.delivery.chance}% 概率加急爆包，爆炸范围增大 ${SKILL.delivery.radiusBonus}%`,
                `普通怪减速 ${SKILL.delivery.slowPercent}%，持续 ${SKILL.delivery.duration} 秒，爆包冷却 ${SKILL.delivery.cooldown} 秒`
            ] : [
                `每 ${seconds(s, DELIVERY.solo.intervalSeconds * (pressureActions(s)?.deliveryInterval ?? 1))} 秒一投，直击 ${amount(attack ?? deliveryDamage(s.day, s.wave?.rhythm))}`,
                `最多溅射 ${DELIVERY.solo.splashTargets + (effects(s)?.deliveryExtraTargets ?? 0)} 只，各受 ${Math.round((effects(s)?.deliverySplashRatio ?? DELIVERY.solo.splashRatio) * 100)}% 伤害`,
                `命中减速 ${Math.round(DELIVERY.patrol.slow * 100)}%，持续 ${seconds(s, DELIVERY.patrol.slowSeconds)} 秒`
            ]).join("\n");
        },
        lore: DELIVERY.lore },
    { id: SONGLEI.actorId, name: SONGLEI.name, spritePrefix: SONGLEI.spritePrefix,
        skill: SONGLEI.attackName,
        describe: (s, attack) => !s.night || s.night.songleiStrike === SONGLEI.singleStrike.rule ? [
            ["普攻", `双棒同时电击一只怪，造成一次伤害 ${amount(attack ?? heroStrikeDamage(s.day, s.wave?.rhythm, true, true) * SONGLEI.singleStrike.damageMultiplier)}。`],
            ["麻痹", `命中有 ${SKILL.songlei.chance}% 概率麻痹目标。`],
            ["时长", `普通怪 ${SKILL.songlei.duration} 秒，首领 ${SKILL.songlei.bossDuration} 秒。`],
            ["限制", "每只怪物最多被麻痹一次。"]
        ] : (usesPercentCombat(s.night) ? [
            `每次只击中一只怪物，单棍伤害 ${amount(attack ?? heroStrikeDamage(s.day, s.wave?.rhythm, true, true))}`,
            `命中有 ${SKILL.songlei.chance}% 概率麻痹，普通怪 ${SKILL.songlei.duration} 秒，首领 ${SKILL.songlei.bossDuration} 秒`,
            "每只怪物最多被麻痹一次"
        ] : usesNewSkills(s) ? [
            `单棍伤害 ${amount(attack ?? heroStrikeDamage(s.day, s.wave?.rhythm, true, true))}，有 ${songleiChainChance(s.night?.heroSkills)}% 概率触发连锁`,
            `主目标麻痹 ${SKILL.songlei.duration} 秒，附近最多 ${SKILL.songlei.chainTargets} 只普通怪各麻痹 ${SKILL.songlei.chainDuration} 秒`,
            `首领麻痹 ${SKILL.songlei.bossDuration} 秒，恢复后有 ${SKILL.bossControlRecovery} 秒硬控间隔`
        ] : [
            `先打最靠近城门的怪物，麻痹后换目标`,
            `单棍伤害 ${amount(attack ?? heroStrikeDamage(s.day, s.wave?.rhythm, true, true))}，存活的主目标有 ${effects(s)?.paralysisChance ?? SONGLEI.paralysis.chancePercent}% 概率麻痹`,
            `普通怪停步 ${seconds(s, SONGLEI.paralysis.seconds)} 秒，首领 ${seconds(s, SONGLEI.paralysis.bossSeconds)} 秒`
        ]).join("\n"),
        lore: SONGLEI.lore },
    { id: ZHAO.actorId, name: ZHAO.name, spritePrefix: ZHAO.spritePrefix, skill: ZHAO.attackName,
        describe: (s, attack) => usesNewSkills(s) ? [
            ["震波", `击中普通怪有 ${SKILL.zhao.chance}% 概率抬起附近怪物。`],
            ["浮空", `最多 ${1 + SKILL.zhao.extraLiftTargets} 只，持续 ${SKILL.zhao.duration} 秒。`],
            ["首领", `${SKILL.zhao.bossChance}% 概率单独抬起 ${SKILL.zhao.bossDuration} 秒。`],
            ["回送", "送回路口，途中不受攻击。"],
            ["落地", `追加 ${Math.round((effects(s)?.fallRatio ?? ZHAO.lift.fallRatio) * 100)}% 伤害，首领 ${SKILL.bossControlRecovery} 秒内免硬控。`]
        ] : [
            `远程主目标伤害 ${amount(attack ?? zhaoDamage(s.day, s.wave?.rhythm))}`,
            `${effects(s)?.liftChance ?? ZHAO.lift.chancePercent}% 概率升空停步，落地追加 ${Math.round((effects(s)?.fallRatio ?? ZHAO.lift.fallRatio) * 100)}% 摔落伤害`,
            pressureActions(s) ? `震波溅射附近 ${pressureActions(s)!.zhaoSplashTargets} 只，主目标可抬回入口` : "抬高后送回统一刷怪入口，落地再受伤"
        ].join("\n"),
        lore: ZHAO.lore },
    { id: ERNAN.actorId, name: ERNAN.name, spritePrefix: ERNAN.spritePrefix, skill: ERNAN.attackName,
        describe: (s, attack) => usesNewSkills(s) ? [
            ["横扫", `中距离攻击，主目标伤害 ${amount(attack ?? ernanDamage(s.day, s.wave?.rhythm))}。`],
            ["加辣", `命中有 ${SKILL.ernan.chance}% 概率给最多 ${SKILL.ernan.targets} 只存活怪加辣。`],
            ["增伤", `二楠和防塔对加辣目标增伤 ${SKILL.ernan.damageBonus}%。`],
            ["持续", `持续 ${SKILL.ernan.duration} 秒，再次加辣刷新时长。`]
        ] : [
            `中距离横扫，主目标伤害 ${amount(attack ?? ernanDamage(s.day, s.wave?.rhythm))}`,
            `存活的主目标有 ${effects(s)?.spiceChance ?? ERNAN.spice.chancePercent}% 几率加辣，二楠与塔对其伤害 +${Math.round(((effects(s)?.spiceMultiplier ?? ERNAN.spice.multiplier) - 1) * 100)}%`,
            `加辣持续 ${seconds(s, ERNAN.spice.seconds)} 秒，重复触发刷新`
        ].join("\n"),
        lore: ERNAN.lore },
    { id: ZHAIYI.actorId, name: ZHAIYI.name, spritePrefix: ZHAIYI.spritePrefix, skill: ZHAIYI.auraName,
        describe: (s, attack) => usesNewSkills(s) ? [
            ["光环", `每秒扣圈内怪原始最大生命的 ${SKILL.zhaiyi.auraDamagePercent}%。`],
            ["强化", `圈内有敌人时，${SKILL.zhaiyi.auraChance}% 概率强化恶臭。`],
            ["恶臭", `扩大范围、增伤 ${SKILL.zhaiyi.auraDuration} 秒，结束冷却 ${SKILL.zhaiyi.auraCooldown} 秒。`],
            ["下砸", `${SKILL.zhaiyi.weaknessChance}% 概率压低生命上限 ${SKILL.zhaiyi.weaknessDuration} 秒。`],
            ["虚弱", `普通怪降 ${SKILL.zhaiyi.weaknessPercent}%，首领降 ${ZHAIYI.weakness.bossPercent}%。`]
        ] : [
            `贴身下砸，单次伤害 ${amount(attack ?? zhaiyiDamage(s.day, s.wave?.rhythm))}`,
            `光环每 ${seconds(s, Math.round(ZHAIYI.aura.seconds * (effects(s)?.auraCadence ?? 1) / RULE.step) * RULE.step)} 秒扣圈内怪物原始最大生命的 ${effects(s)?.auraPercent ?? ZHAIYI.aura.percent}%`,
            `普攻有 ${effects(s)?.weaknessChance ?? ZHAIYI.weakness.chancePercent}% 概率压低上限 ${ZHAIYI.weakness.percent}%，首领 ${ZHAIYI.weakness.bossPercent}%`,
            `持续 ${seconds(s, ZHAIYI.weakness.seconds)} 秒，可刷新，到期不回血`
        ].join("\n"),
        lore: ZHAIYI.lore },
    { id: ERBAI.actorId, name: ERBAI.name, spritePrefix: ERBAI.spritePrefix, skill: ERBAI.skill,
        describe: (s, attack) => {
            const rules = erbaiRules(s), heavy = erbaiHeavySwing(rules);
            const hit = attack ?? erbaiCombatDamage(erbaiDamage(s.day, s.wave?.rhythm), rules);
            return [
                ["挥棒", `普通单击伤害 ${amount(hit)}。`],
                ["横扫", `范围内至少 ${ERBAI.crowdThreshold} 只时打 ${ERBAI.crowdTargets} 只，否则打 1 只。`],
                ...(usesNewSkills(s) ? [
                    ["重棒", `命中有 ${heavy.chance}% 概率增伤 ${heavy.damageBonus}%。`],
                    ["范围", `重棒最多扫 ${heavy.targets} 只，冷却 ${heavy.cooldown} 秒。`]
                ] as const : []),
                ...(rules ? [["间隔", `持续接敌时约每 ${seconds(s, ERBAI.intervalSeconds * ERBAI_COMBAT.intervalScale)} 秒挥棒一次。`]] as const : [])
            ];
        },
        lore: ERBAI.lore },
    { id: XUCHAO.actorId, name: XUCHAO.name, spritePrefix: XUCHAO.spritePrefix, skill: XUCHAO.attackName,
        describe: (s, attack) => {
            const rules = s.night?.xuchao?.rules ?? XUCHAO_RULES;
            const devour = XUCHAO_DEVOUR[rules];
            const effect = s.night?.combatRules === PERCENT_COMBAT_RULES_V1
                ? `吞噬并扣除 ${SKILL.xuchao.devourHpPercent}% 最大生命` : "直接吞噬";
            if (usesNewSkills(s)) return [
                ["普攻", `能量波伤害 ${amount(attack ?? XUCHAO.damage)}，登场召出${XUCHAO.summon.name}。`],
                ["助战", `发波时有 ${SKILL.xuchao.buffChance}% 概率强化同伴。`],
                ["强化", `攻速与伤害提高 ${xuchaoBuffBonus(rules)}%，持续 ${SKILL.xuchao.buffDuration} 秒。`],
                ["双锤", `单锤命中普通怪，${SKILL.xuchao.devourChance}% 概率双锤砸地。`],
                ["吞噬", `${effect}，冷却 ${SKILL.xuchao.devourCooldown} 秒，首领免疫。`]
            ];
            return [
                `单体能量波伤害 ${amount(attack ?? XUCHAO.damage)}。开战后${XUCHAO.summon.name}随他出战。`,
                `单锤伤害 ${amount(s.night?.xuchao?.summonDamage ?? xuchaoSummonAttackAt(s.heroCards?.living[XUCHAO.actorId]?.stars ?? 1))}。命中普通怪有 ${devour.chance}% 概率双锤砸地并吞噬，成功后冷却 ${seconds(s, devour.cooldown)} 秒。首领免疫。`,
                `发射能量波有 ${XUCHAO.buff.chance}% 概率让同伴攻速和伤害提高 ${Math.round((XUCHAO.buff.speed - 1) * 100)}%，持续 ${seconds(s, XUCHAO.buff.seconds)} 秒，可刷新。`
            ].join("\n");
        }, lore: XUCHAO.lore },
    { id: LONGLONG.actorId, name: LONGLONG.name, spritePrefix: LONGLONG.spritePrefix, skill: LONGLONG_DANCE.name,
        describe: (s, attack) => {
            const dance = LONGLONG_DANCE_RULES[s.night?.longlongDance ?? LONGLONG_DANCE.rule];
            return [
                ["音符", `单发伤害 ${amount(attack ?? LONGLONG.damage)}。`],
                ["热舞", `命中有 ${dance.chance}% 概率起舞 ${dance.seconds} 秒。`],
                ["全队", `范围 +${Math.round((dance.range - 1) * 100)}%，伤害 +${Math.round((dance.damage - 1) * 100)}%，攻速 +${Math.round((dance.attackSpeed - 1) * 100)}%。`],
                ["减速", `全场怪物减速 ${Math.round(dance.enemySlow * 100)}%。`],
                ...("trackingNote" in dance ? [
                    ["追踪", `每 ${dance.trackingNote.intervalSeconds} 秒一枚，优先追踪靠近村门的怪。`],
                    ["伤害", `每枚造成发射时攻击力 ${dance.trackingNote.damagePercent}% 的伤害。`]
                ] as const : [["停投", "舞中停投，舞后下一击即可再触发。"]] as const)
            ];
        }, lore: LONGLONG.lore },
    { id: ZHOUBO.actorId, name: ZHOUBO.name, spritePrefix: ZHOUBO.spritePrefix, skill: ZHOUBO_DEMON.name,
        describe: (s, attack) => {
            const { shotPermille, burnPermille, attackAuraBonusPercent, chancePercent } = zhouboRules(s);
            const power = attack ?? ZHOUBO.damage;
            return [
                ...(attackAuraBonusPercent ? [
                    ["光环", `登场至变身前，全图友方增伤 ${attackAuraBonusPercent}%。`],
                    ["范围", "英雄、召唤同伴和防御塔。"]
                ] as const : []),
                ["变身", `每秒 ${chancePercent}% 概率变身，持续至本场结束。`],
                ["暗影球", shotPermille ? `扣最大生命，普通怪 ${zhouboShotPercent(shotPermille.common, power)}，首领 ${zhouboShotPercent(shotPermille.boss, power)}。`
                    : `暗影球落点周围怪物各受 ${amount(power)} 点伤害。`],
                ["灼烧", "变身后对全场怪物按最大生命每秒扣血。"],
                ["伤害", `普通怪 ${burnPermille.common / 10}%，首领 ${burnPermille.boss / 10}%。`]
            ];
        }, lore: ZHOUBO.lore },
    { id: MINGBO.actorId, name: MINGBO.name, spritePrefix: MINGBO.spritePrefix, skill: MINGBO.attackName,
        describe: (s, attack) => [
            ["普攻", `挥斧攻击一只怪，伤害 ${amount(attack ?? MINGBO.damage)}。`],
            ["抽签", s.night?.mingboCoins === MINGBO_KILL_COINS_RULE ? "本场亲手击杀后抽签。"
                : `每次有效命中有 ${MINGBO.coins.hitChance}% 概率抽签。`],
            ["结算", "守住后按下方比例结算，余额最低为 0。"],
            ["撤销", "失守、退出或重来撤销本场奖惩。"]
        ], lore: MINGBO.lore },
    { id: MAGUOCHENG.actorId, name: MAGUOCHENG.name, spritePrefix: MAGUOCHENG.spritePrefix, skill: MAGUOCHENG.slam.name,
        describe: (_s, attack) => {
            const { chance, cooldown, radius, primaryDamage, splashDamage, stun, bossStun } = MAGUOCHENG.slam;
            const power = attack ?? MAGUOCHENG.damage;
            return [
                ["双拳", `追打同一只怪，合计 ${amount(power)} 点伤害。`],
                ["坐摔", `对普通怪起手时 ${chance}% 概率发动，冷却 ${cooldown} 秒。`],
                ["主攻", `坐摔主目标受 ${amount(power * primaryDamage)} 点伤害。`],
                ["冲击", `${radius} 范围内其他怪各受 ${amount(power * splashDamage)} 点伤害。`],
                ["眩晕", `普通怪 ${stun} 秒，首领受冲击波后晕 ${bossStun} 秒。`]
            ];
        }, lore: MAGUOCHENG.lore },
    { id: MENGZHAOYI.actorId, name: MENGZHAOYI.name, spritePrefix: MENGZHAOYI.spritePrefix, skill: MENGZHAOYI_TOTEM.name,
        describe: (_s, attack) => {
            const { chance, seconds, buff, wave, slow } = MENGZHAOYI_TOTEM;
            const percent = (factor: number) => Math.round(factor * 100);
            return [
                ["投蛋", `伤害 ${amount(attack ?? MENGZHAOYI.damage)}，命中有 ${chance}% 概率立图腾。`],
                ["图腾", `持续 ${seconds} 秒，场上限一个。`],
                ["助阵", `附近友军移速 +${percent(buff.movement - 1)}%，攻速 +${percent(buff.attackSpeed - 1)}%，伤害 +${percent(buff.damage - 1)}%。`],
                ["鸡鸣", `每 ${wave.interval} 秒发光波，最多打 ${wave.targets} 只怪。`],
                ["伤害", `光波对每只造成 ${percent(wave.damage)}% 基础普攻伤害。`],
                ["寒羽", `附近普通怪减速 ${percent(slow.ordinary)}%，首领 ${percent(slow.boss)}%。`]
            ];
        }, lore: MENGZHAOYI.lore },
    { id: HANDA.actorId, name: HANDA.name, spritePrefix: HANDA.spritePrefix, skill: HANDA.attackName,
        describe: (s, attack) => {
            const contact = attack ?? HANDA.damage;
            return [
                ["白天", `每 ${seconds(s, HANDA.day.interval)} 秒投胸罩，伤害 ${amount(handaBraDamage(contact))}。`],
                ["夜晚", `变飞行三角裤，贴身冲撞伤害 ${amount(contact)}。`],
                ["间隔", `夜间每 ${seconds(s, HANDA.night.interval)} 秒冲撞一次。`],
                ["分身", `本体击杀产生分身，最多 ${HANDA.copy.limit} 个，持续 ${HANDA.copy.seconds} 秒。`],
                ["冲撞", `分身每 ${seconds(s, HANDA.copy.interval)} 秒一击，伤害 ${amount(Math.floor(contact * HANDA.copy.damageRatio))}。`]
            ];
        }, lore: HANDA.lore },
    { id: SIBEIER.actorId, name: SIBEIER.name, spritePrefix: SIBEIER.spritePrefix, skill: SIBEIER.copy.name,
        describe: (_s, attack) => {
            const { prayer, copy } = SIBEIER;
            return [
                ["祈祷", "只祝福队友，单独上阵念经，不攻击。"],
                ["间隔", `到场 ${prayer.first} 秒后首次祈祷，每 ${prayer.interval} 秒祝福一人。`],
                ["祝福", `攻击 +${(prayer.damage-1)*100}%，移速 +${(prayer.movement-1)*100}%，攻速 +${(prayer.attackSpeed-1)*100}%。`],
                ["持续", `祝福 ${prayer.duration} 秒，分身 ${copy.duration} 秒。`],
                ["造人", `${copy.first} 秒后发动，每 ${copy.interval} 秒随机复制一名队友。`],
                ["分身", `仅普攻，伤害为原英雄的 ${amount(attack ?? SIBEIER.copyPercent)}%。`]
            ];
        }, lore: SIBEIER.lore },
    { id: CAODAZHUANG.actorId, name: CAODAZHUANG.name, spritePrefix: CAODAZHUANG.spritePrefix, skill: CAODAZHUANG.burst.name,
        describe: (_s, attack) => {
            const { chance, seconds, maximum, targets, ratio } = CAODAZHUANG.burst;
            return [
                ["普攻", `${CAODAZHUANG.attackName}，单体伤害 ${amount(attack ?? CAODAZHUANG.damage)}。`],
                ["连发", `命中 ${chance}% 概率发动，${seconds} 秒最多 ${maximum} 发。`],
                ["腰爆", `另打附近最多 ${targets} 只，各受 ${Math.round(ratio * 100)}% 伤害。`],
                ["限制", "余额不足只普攻，失守不扣费。"]
            ];
        }, lore: CAODAZHUANG.lore },
    { id: ERJIE.actorId, name: ERJIE.name, spritePrefix: ERJIE.spritePrefix, skill: ERJIE.uppercut.name,
        describe: (s, attack) => {
            const { chance, primaryDamage, splashDamage, liftSeconds, bossLiftSeconds } = ERJIE.uppercut;
            const legacy = s.night?.erjieCombat === ERJIE.legacy.rule;
            const radius = legacy ? ERJIE.legacy.radius : ERJIE.uppercut.radius;
            const power = attack ?? ERJIE.damage;
            return [
                ["普攻", `左右直拳连打同一目标，合计 ${amount(power)} 伤害。`],
                ["升拳", `起手 ${chance}% 概率，重击 ${amount(power * primaryDamage)}。`],
                ["波及", `目标周围 ${radius} 范围内其余敌人各受 ${amount(power * splashDamage)} 伤害。`],
                legacy ? ["冷却", `${ERJIE.legacy.cooldown} 秒。首领也会受到完整伤害。`]
                    : ["击飞", `无冷却。小怪 ${liftSeconds} 秒，首领 ${bossLiftSeconds} 秒。`]
            ];
        }, lore: ERJIE.lore },
];

const shortName = (hero: RosterEntry) => hero.name.slice(hero.name.lastIndexOf("·") + 1);

// 详情与出战位共享一个全身立绘查看器，关闭时不改变选中项。
const PORTRAIT = { width: 488, height: 572, artHeight: 332, inset: 25,
    headerTop: 22, headerHeight: 106, artTop: 151, closeSize: 54 } as const;

export function drawHeroCommittee(ctx: PanelContext, s: GameState, p: Panel, available: number) {
    const { ui } = ctx;
    const equipped = selectedHeroes(s);
    const detail = ROSTER.find(hero => hero.id === (p.heroPreview ?? p.id) && heroInfoUnlocked(s, hero.id));
    if (p.heroPortrait && !heroInfoUnlocked(s, p.heroPortrait)) delete p.heroPortrait;
    const guiding = !!s.openingGuide && !s.openingGuide.complete;
    const focus = p.heroFocus;
    const current = detail ?? ROSTER.find(hero => hero.id === (focus ?? p.heroSelection ?? p.id) && heroDiscovered(s, hero.id))
        ?? ROSTER.find(hero => heroDiscovered(s, hero.id));
    p.heroSelection = current?.id;
    const canAct = () => ctx.current === p && (ctx.game.endlessDraft ?? ctx.game.state) === s && !actionHintsBlocked(ctx.game);
    const box = ctx.modal(detail ? "英雄资料" : "英雄名册", "", true, { width: LAYOUT.width, height: LAYOUT.height });
    // PanelMotion 以面板对象和节点名判断入场。标题变化仍是同一名册，短屏只缩放内部整张画布。
    box.name = "panel:英雄名册";
    const scale = Math.min(1, (available - LAYOUT.safeGap) / LAYOUT.height);
    if (scale < 1) {
        const parent = box.parent;
        box.removeSelf();
        const holder = parent.addChild(new Laya.Sprite()).size(box.width * scale, box.height * scale);
        holder.name = box.name;
        holder.mouseEnabled = true;
        holder.addChild(box).pos(0, 0).scale(scale, scale);
    }
    const back = () => {
        if (detail) {
            if (p.id) p.heroFocus = detail.id;
            p.heroPreview = undefined; p.id = undefined; p.tab = 0;
            ctx.refresh();
        } else if (p.back) ctx.open(p.back, true);
        else ctx.close();
    };
    if (detail || p.back) ui.backButton(box, back, "heroCommittee:back");
    const portrait = (hero: RosterEntry, parent: Laya.Sprite, x: number, y: number, width: number, height: number) => {
        const figure = ui.image(parent, heroFullPortrait(hero), x, y, width, height);
        if (guiding || !heroInfoUnlocked(s, hero.id) || p.heroPortrait) return;
        figure.name = `HeroPortrait:${hero.id}`;
        ui.bindClick(figure, e => {
            if (!canAct() || p.heroPortrait || !heroInfoUnlocked(s, hero.id)) return;
            e.stopPropagation();
            p.heroPortrait = hero.id;
            ctx.refresh();
        });
    };
    const lawn = rosterLawn(ctx, box, !!detail);
    if (!detail) {
        for (let i = 0; i < HERO_TEAM.limit; i++) {
            const hero = ROSTER.find(entry => entry.id === equipped[i]);
            const slot = lineupSlot(ctx, lawn, i, hero && shortName(hero));
            if (hero) portrait(hero, slot, (slot.width - 158) / 2, 28, 158, 154);
        }
        rosterText(ctx, box, "我的英雄", 34, 421, 150, 32, C.ink, "left");
        const living = ROSTER.filter(hero => s.heroCards?.living[hero.id]).length;
        rosterText(ctx, box, `${living} / ${ROSTER.length}`, 190, 421, 124, 26, C.muted, "left");
        if (s.phase === "DAY" && !ctx.game.endlessDraft) {
            const shop = ui.button(box, "去抽卡", 464, 393, 170, () => openCardShop(ctx, p), C.muted, 55, canAct());
            ui.buttonIcon(shop, "icon_shop", 35);
            shop.name = "HeroRosterShopLink";
        }
        const { rowStep, columnStep, columns, visibleRows, tileHeight, tileInset, tileWidth } = LAYOUT;
        const rows = Math.ceil(ROSTER.length / columns);
        const list = new ScrollList(tileWidth + columnStep * (columns - 1) + tileInset * 2 + UI.scrollGutter,
            rowStep * visibleRows, rows * rowStep, p.scroll, offset => { p.scroll = offset; });
        box.addChild(list).pos(35 - tileInset, LAYOUT.listTop);
        ROSTER.forEach((hero, index) => {
            const top = Math.floor(index / columns) * rowStep;
            const tile = list.content.addChild(new Laya.Sprite()).size(tileWidth, tileHeight)
                .pos(tileInset + (index % columns) * columnStep, tileInset + top);
            const discovered = heroDiscovered(s, hero.id), active = current === hero, deployed = equipped.includes(hero.id);
            const life = s.heroCards?.living[hero.id], unlocked = heroInfoUnlocked(s, hero.id);
            const meta = HERO_CARD_ROSTER.find(entry => entry.actorId === hero.id)!;
            tile.name = discovered ? `heroCommittee:${hero.id}` : `heroCommittee:unknown:${index}`;
            rosterTile(ctx, tile, active, deployed, discovered ? meta : undefined, unlocked, life?.stars);
            if (!discovered) {
                if (s.phase === "DAY" && !ctx.game.endlessDraft) ui.bindClick(tile, () => { if (canAct()) openCardShop(ctx, p); });
                return;
            }
            const count = s.heroCards!.cards[hero.id] ?? 0;
            const cost = heroCardCost(hero.id, life?.stars ?? 0);
            const name = unlocked ? shortName(hero) : count >= cost ? "待合成" : "尚未合成";
            const warning = life && life.years <= HERO_CARDS.warningYears;
            if (warning || deployed) {
                const tag = warning ? `余${life.years}天` : "出战";
                const w = warning ? 81 : 57, nameWidth = Math.min(tileWidth - w - 12, name.length * 27 + 4);
                const left = Math.floor((tileWidth - nameWidth - w - 6) / 2);
                const x = warning ? left + nameWidth + 6 : left;
                tile.graphics.drawRoundRect(x, 134, w, 31, 12, 12, 12, 12, warning ? "#aa4634" : "#54803e");
                rosterText(ctx, tile, tag, x, 150, w, 22, C.lightEdge);
                rosterText(ctx, tile, name, warning ? left : left + w + 6, 150, nameWidth, 27);
            } else rosterText(ctx, tile, name, 7, 149, tileWidth - 14, 27);
            cardProgress(ctx, tile, 19, 170, 150, 30, count, cost);
            if (heroCardSpendReady(s, hero.id) && canAct()) ui.cellActionBadge(tile, "HeroCardActionHint");
            if (focus === hero.id || guiding && hero.id === HERO.actorId) list.revealRow(top, rowStep);
            ui.bindClick(tile, () => {
                if (!canAct() || guiding || p.heroPortrait) return;
                if (active && unlocked) p.heroPortrait = hero.id;
                else {
                    p.heroSelection = hero.id;
                    list.revealRow(top, rowStep);
                }
                ctx.refresh();
            });
        });
        delete p.heroFocus;
        box.graphics.drawLine(37, 921, 631, 921, "#d6b371", 2);
        if (!current) {
            rosterText(ctx, box, "尚未发现英雄", 34, 964, UI.contentWidth, 31);
            if (s.phase === "DAY") ui.button(box, "去商城抽卡", 34, LAYOUT.actions, UI.contentWidth,
                () => openCardShop(ctx, p), C.gold, LAYOUT.button, !ctx.game.endlessDraft && canAct()).name = "HeroLockedShopLink";
        }
    }
    if (current) {
        const hero = current;
        const selected = equipped.includes(hero.id);
        const collection = s.heroCards;
        const life = collection?.living[hero.id];
        const count = collection?.cards[hero.id] ?? 0;
        const generation = collection?.generations[hero.id] ?? 0;
        const avatar = HERO_CARD_ROSTER.find(entry => entry.actorId === hero.id)!.portrait;
        const cost = heroCardCost(hero.id, life?.stars ?? 0);
        const singleStrike = hero.id === SONGLEI.actorId && (!s.night || s.night.songleiStrike === SONGLEI.singleStrike.rule);
        const multiplier = singleStrike ? SONGLEI.singleStrike.damageMultiplier : 1;
        const isZhoubo = hero.id === ZHOUBO.actorId;
        const isErbai = hero.id === ERBAI.actorId;
        const isCao = hero.id === CAODAZHUANG.actorId;
        const baseAttack = life ? (isZhoubo || isErbai || hero.id === DELIVERY.actorId || hero.id === XUCHAO.actorId ? s.night?.heroAttack?.[hero.id] : undefined) ??
            heroAttackAt(hero.id, life.stars, s.wave?.rhythm) * multiplier : undefined;
        const attack = isErbai && baseAttack !== undefined ? erbaiCombatDamage(baseAttack, erbaiRules(s)) : baseAttack;
        const shadowRate = isZhoubo ? zhouboRules(s).shotPermille : undefined;
        const aging = !!life && heroIsElder(life);
        const lifeText = life ? `第 ${life.generation} 代 · ${aging ? "衰老" : "健壮"} · 剩 ${life.years} 天` : "";
        const unlocked = heroInfoUnlocked(s, hero.id), effectsUnlocked = heroEffectsUnlocked(s, hero.id);
        const ready = heroCardSpendReady(s, hero.id);
        const skill = singleStrike ? SONGLEI.singleStrike.attackName
            : hero.id === HERO.actorId && s.night && !s.night.zhizhuoWhirl ? HERO.legacyAttackName : hero.skill;
        const lifeColor = life && life.years <= HERO_CARDS.warningYears ? C.red : C.muted;
        const powerLabel = hero.id === SIBEIER.actorId ? "分身普攻" : shadowRate ? "暗影球" : "基础攻击";
        const power = attack === undefined ? "" : hero.id === SIBEIER.actorId ? `${amount(attack)}%` : shadowRate
            ? `${zhouboShotPercent(shadowRate.common, attack)} / ${zhouboShotPercent(shadowRate.boss, attack)}` : amount(attack);
        if (detail) {
            ui.image(lawn, "ground_tower_paving", 22, 299, 234, 63);
            portrait(hero, lawn, 22, 44, 232, 287);
            lineupPlate(ctx, lawn, 51, 336, 174, selected ? `第 ${equipped.indexOf(hero.id) + 1} 位出战` : life ? "待上阵" : "等待合成", "#486036");
            const info = lawn.addChild(new Laya.Sprite()).pos(268, 32).size(299, 334);
            ctx.art.panel(info, "panel_card", 299, 334);
            rosterText(ctx, info, hero.name, 8, 51, 283, 39);
            if (life) {
                // 高星英雄显示星标和总数，避免按无限成长星级创建节点。
                if (life.stars <= 5) {
                    for (let i = 0; i < life.stars; i++)
                        ui.image(info, "icon_victory_star", 124 + (i - (life.stars - 1) / 2) * 54, 89, 52);
                } else {
                    ui.image(info, "icon_victory_star", 68, 89, 52);
                    rosterText(ctx, info, String(life.stars), 131, 115, 105, 40, C.timber, "left");
                }
                info.graphics.drawLine(20, 157, 279, 157, "#d6b371", 2);
                if (effectsUnlocked) {
                    rosterText(ctx, info, powerLabel, 23, 192, 116, 26, C.muted, "left");
                    rosterText(ctx, info, power, 139, 192, 134, shadowRate ? 25 : 36, C.green, "right");
                } else rosterText(ctx, info, "尚未出战", 18, 192, 263, 26, C.muted);
                rosterText(ctx, info, `第 ${life.generation} 代`, 23, 240, 167, 26, C.muted, "left");
                rosterText(ctx, info, aging ? "衰老" : "健壮", 160, 240, 113, 26, aging ? C.red : C.green, "right");
                const age = info.addChild(new Laya.Sprite()).pos(26, 273).size(244, 35);
                age.name = "HeroLifeStats";
                age.graphics.drawRoundRect(0, 0, 244, 35, 15, 15, 15, 15, "#765335");
                const lifetime = life.lived + life.years;
                const fill = 238 * life.years / lifetime, radius = Math.min(13, fill / 2);
                age.graphics.drawRoundRect(3, 3, fill, 29, radius, radius, radius, radius, aging ? C.coral : "#8fbb54");
                ui.image(age, "icon_heart", -17, -4, 43);
                const years = rosterText(ctx, age, `剩余 ${life.years} / ${lifetime} 天`, 26, 18, 213, 24, C.lightEdge);
                years.stroke = 3; years.strokeColor = "#4d602b";
            } else {
                rosterText(ctx, info, `第 ${generation} 代已寿终`, 16, 132, 267, 28, C.muted);
                rosterText(ctx, info, "等待合成下一代", 16, 202, 267, 28, C.green);
                cardProgress(ctx, info, 28, 255, 243, 36, count, cost);
            }
            drawHeroStory(ctx, box, p, s, hero, skill, attack, effectsUnlocked);
            rosterText(ctx, box, "同名卡", 39, 985, 112, 27, C.muted, "left");
            cardProgress(ctx, box, 153, 967, 476, 36, count, cost);
        } else if (!unlocked) {
            rosterText(ctx, box, ready ? "同名卡已集齐" : "尚未合成", 39, 960, 314, 32, C.ink, "left");
            rosterText(ctx, box, ready ? "合成后可上阵" : `还差 ${cost - count} 张同名卡`, 39, 1001, 570, 25, C.green, "left");
            cardProgress(ctx, box, 356, 943, 272, 35, count, cost);
        } else {
            rosterText(ctx, box, hero.name, 36, 956, 237, 33, C.ink, "left");
            const stats = rosterText(ctx, box, life ? lifeText : "等待合成下一代", 279, 956, 350, 25, lifeColor, "right");
            if (life) stats.name = "HeroLifeStats";
            if (effectsUnlocked) rosterText(ctx, box, power ? `${powerLabel} ${power}  ·  ${skill}` : skill, 36, 997, 415, 26, C.green, "left");
            else if (isCao) ui.iconValue(box, "icon_coin", `大招每 ${CAODAZHUANG.burst.shotsPerCoin} 发自动扣 1`,
                36, 980, 410, 34, C.red, 24, "left", true);
            else rosterText(ctx, box, HERO_TRIAL_HINT, 36, 997, 410, 24, C.muted, "left");
            rosterText(ctx, box, `同名卡 ${amount(count)}/${amount(cost)}`, 457, 997, 172, 25, ready ? C.green : C.muted, "right");
        }
        const { actions: y, button: h } = LAYOUT;
        const action = life ? "升星" : "合成";
        const spend = () => {
            if (!canAct() || !heroCardSpendReady(s, hero.id)) return;
            const nextBase = life ? heroAttackAt(hero.id, life.stars + 1, s.wave?.rhythm) * multiplier : undefined;
            const nextAttack = isErbai && nextBase !== undefined ? erbaiCombatDamage(nextBase, erbaiRules(s)) : nextBase;
            ctx.confirmSpend({ title: unlocked ? `${action} · ${hero.name}` : "合成英雄",
                actionText: `确认${action}`, benefit: life ? [life.stars, life.stars + 1] : "新英雄加入",
                detail: life ? !effectsUnlocked ? undefined : hero.id === SIBEIER.actorId ?
                    `分身普攻 ${amount(attack!)}% → ${amount(nextAttack!)}%` : shadowRate ?
                    `暗影球 普通怪 ${zhouboShotPercent(shadowRate.common, attack!)} → ${zhouboShotPercent(shadowRate.common, nextAttack!)}\n` +
                    `首领 ${zhouboShotPercent(shadowRate.boss, attack!)} → ${zhouboShotPercent(shadowRate.boss, nextAttack!)}` :
                    `基础攻击 ${growthPreview(attack!, nextAttack!)}`
                    : unlocked ? `第 ${generation + 1} 代加入村庄\n初始寿命 ${HERO_CARDS.startingYears} 天` : "上阵完成一场防守后\n解锁技能详情",
                material: { image: avatar, avatarOnly: true, name: unlocked ? hero.name + "卡" : "同名英雄卡", count: cost }, showBadge: true },
            () => ctx.send({ type: "SPEND_HERO_CARDS", id: hero.id, stars: life?.stars ?? 0, generation }));
        };
        if (guiding && equipped.length) {
            ui.button(box, "完成", UI.inset, y, UI.contentWidth, back, C.green, h).name = "HeroRosterDone";
        } else {
            if (unlocked && !detail) {
                ui.button(box, "资料", 34, y, 168, () => {
                    if (!canAct()) return;
                    p.heroPreview = hero.id; p.tab = 0; ctx.refresh();
                }, C.muted, h, canAct());
            }
            const left = !unlocked || detail ? UI.inset : 218;
            const width = life ? (detail ? 293 : 195) : LAYOUT.width - UI.inset - left;
            const use = ui.button(box, life ? action : "合成英雄", left, y, width, spend, C.gold, h, !ctx.game.endlessDraft && canAct() && ready);
            use.name = life ? "HeroStarAction" : "HeroCombineAction";
            if (life) {
                const armed = selected || equipped.length < HERO_TEAM.limit;
                const title = selected ? detail ? "移出队伍" : "移出" : armed ? "上阵" : "阵容已满";
                const arm = ui.button(box, title, detail ? 341 : 429, y, detail ? 293 : 205, () => {
                    if (!canAct() || !armed) return;
                    const ids = selected ? equipped.filter(id => id !== hero.id) : [...equipped, hero.id];
                    ctx.send({ type: "SET_HERO_TEAM", ids });
                }, selected ? C.muted : C.green, h, canAct() && armed);
                arm.name = "HeroLineupAction";
            }
        }
    }

    const preview = ROSTER.find(hero => hero.id === p.heroPortrait && heroInfoUnlocked(s, hero.id));
    if (preview) {
        // 浮层挂在原名册上。遮罩接收点击，底下的列表、页签和关闭按钮保留原位置。
        const mask = new Laya.Sprite().size(box.width, box.height);
        mask.name = "HeroPortraitMask";
        mask.mouseEnabled = true;
        mask.hitArea = new Laya.Rectangle(0, 0, box.width, box.height);
        mask.graphics.drawRoundRect(0, 0, box.width, box.height, 24, 24, 24, 24, "rgba(28,36,25,0.38)");
        box.addChild(mask);
        const { width, inset, headerTop, headerHeight, artTop, closeSize } = PORTRAIT;
        const height = Math.min(PORTRAIT.height, box.height - inset * 2);
        const viewer = new Laya.Sprite().size(width, height);
        viewer.name = "panel:英雄立绘";
        viewer.pos((box.width - width) / 2, (box.height - height) / 2);
        mask.addChild(viewer);
        ctx.art.panel(viewer, "panel_parchment", width, height - headerTop, headerTop);
        const title = ctx.ui.ribbon(viewer, preview.name, headerTop + headerHeight / 2 - 10, "ui_pin_sword", false, inset + closeSize + 12);
        title.name = "PortraitHeaderTitle";
        const close = ctx.ui.button(viewer, "×", width - inset - closeSize - 12,
            headerTop + (headerHeight - closeSize) / 2, closeSize, () => {
                p.heroPortrait = undefined;
                ctx.refresh();
            }, C.red, closeSize);
        close.name = "HeroPortraitClose";
        const windowHeight = height - artTop - inset;
        viewer.graphics.drawRoundRect(inset, artTop, width - inset * 2, windowHeight,
            24, 24, 24, 24, C.cream, C.trim, 2);
        const figureHeight = Math.min(PORTRAIT.artHeight, windowHeight - inset);
        const art = ctx.ui.image(viewer, heroFullPortrait(preview), inset * 2,
            artTop + (windowHeight - figureHeight) / 2, width - inset * 4, figureHeight);
        art.name = "HeroPortraitFull";
    }
}

/** 资料页只滚动溢出的说明。金额独立留在技能框底部，不能随长段落滚走。 */
function drawHeroStory(ctx: PanelContext, box: Laya.Sprite, p: Panel, s: GameState, hero: RosterEntry,
    skill: string, attack: number | undefined, revealed: boolean) {
    const { ui } = ctx;
    const lore = revealed && p.tab === 1;
    if (revealed) {
        ["技能", "传闻"].forEach((title, index) => {
            ui.tabButton(box, title, 34 + 308 * index, 543, 292, 63, index === Number(lore), () => {
                if (ctx.current !== p || index === Number(lore)) return;
                p.tab = index;
                ctx.refresh();
            });
        });
    } else rosterText(ctx, box, "首次出战", 34, 575, UI.contentWidth, 31, C.green);

    const card = box.addChild(new Laya.Sprite()).pos(UI.inset, 622).size(UI.contentWidth, 321);
    ctx.art.panel(card, "panel_card", card.width, card.height);
    card.name = `HeroDetailSection:${Number(lore)}`;
    const pawnshop = !lore && revealed && hero.id === MINGBO.actorId;
    const showCost = !lore && hero.id === CAODAZHUANG.actorId;
    if (pawnshop) {
        const { gainChance, lossChance, gain, loss } = MINGBO.coins;
        ui.coinPair(card, [`${gainChance}% 获得 ${gain.join("–")}`, `${lossChance}% 扣除 ${loss.join("–")}`], 24, 265, 552, 40, 24);
    } else if (showCost) {
        const { maximum, shotsPerCoin } = CAODAZHUANG.burst;
        ui.iconValue(card, "icon_coin", `大招每 ${shotsPerCoin} 发自动扣 1，单次最多扣 ${maximum / shotsPerCoin}`,
            24, 265, 552, 40, C.red, 24, "center", true);
    }
    if (!revealed) {
        ui.image(card, "icon_slot_lock", 264, 55, 72);
        rosterText(ctx, card, HERO_TRIAL_HINT, 30, 182, 540, 28, C.muted);
        return;
    }
    const whirl = !lore && hero.id === HERO.actorId && usesNewSkills(s);
    if (lore) {
        rosterText(ctx, card, hero.id === HERO.actorId ? "村口那阵风" : `${shortName(hero)}的传闻`, 25, 53, 550, 33, C.green);
    } else if (whirl) {
        whirlwindBadge(card);
        rosterText(ctx, card, skill, 120, 58, 264, 34, C.ink, "left");
        card.graphics.drawRoundRect(407, 37, 165, 44, 18, 18, 18, 18, "#ede1bb");
        rosterText(ctx, card, `冷却 ${SKILL.zhizhuo.cooldown} 秒`, 407, 59, 165, 25, C.muted);
    } else {
        drawCardImage(ctx, card, HERO_CARD_ROSTER.find(entry => entry.actorId === hero.id)!.portrait, 27, 14, 62, 62, true);
        rosterText(ctx, card, skill, 105, 45, showCost ? 267 : 465, 32, C.ink, "left");
    }
    if (showCost) {
        card.graphics.drawRoundRect(382, 23, 192, 44, 18, 18, 18, 18, "#ede1bb");
        rosterText(ctx, card, `结束冷却 ${CAODAZHUANG.burst.cooldown} 秒`, 382, 45, 192, 24, C.muted);
    }
    const rule = whirl ? 105 : 89;
    card.graphics.drawLine(30, rule, 570, rule, "#d6b371", 2);
    const height = pawnshop || showCost ? 151 : 198;
    const copy = lore ? hero.lore : hero.describe(s, attack);
    if (typeof copy !== "string") {
        const step = Math.min(54, height / copy.length);
        const top = rule + 10 + (height - step * (copy.length - 1)) / 2;
        const chipHeight = Math.min(36, step - 4);
        copy.forEach(([label, text], i) => {
            const y = top + step * i;
            card.graphics.drawRoundRect(30, y - chipHeight / 2, 78, chipHeight, 11, 11, 11, 11, "#e5ebbf");
            rosterText(ctx, card, label, 31, y, 76, step < 40 ? 22 : 24, C.green);
            rosterText(ctx, card, text, 124, y, 456, step < 40 ? 24 : 26, C.ink, "left", false);
        });
        return;
    }
    const page = new Laya.Sprite();
    const body = ui.label(page, copy, 0, 0, 545, lore ? 26 : 24, C.ink, false, height);
    body.align = lore ? "center" : "left";
    body.wordWrap = true;
    body.leading = lore ? 14 : 7;
    body.height = Math.ceil(body.textHeight) + 4;
    if (body.height <= height) {
        card.addChild(page).pos(28, 103 + (height - body.height) / 2);
    } else {
        const scroll = new ScrollList(545 + UI.scrollGutter, height, body.height);
        card.addChild(scroll).pos(28, 103);
        scroll.content.addChild(page);
    }
}
