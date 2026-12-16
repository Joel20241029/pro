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
import { cardArt, detailTabs, unknownCardArt } from "./PanelCards";
import type { Panel, PanelContext } from "./PanelContext";

type RosterEntry = {
    id: HeroChoice; name: string; spritePrefix: string;
    skill: string; describe: (state: GameState, attack?: number) => string; lore: string;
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
                `挥瓶命中并收招后有 ${SKILL.zhizhuo.chance}% 概率发动旋风，原地转 ${SKILL.zhizhuo.duration} 秒`,
                `每秒扫 ${SKILL.zhizhuo.sweepsPerSecond} 次，单次伤害 ${amount(Math.floor(damage * ZHIZHUO_WHIRL.damageMultiplier))}`,
                cappedWhirl ? `一次旋风最多命中 ${ZHIZHUO_WHIRL.castTargets} 只圈内怪物，含首领` : "击中圈内所有地面怪物",
                `收招后冷却 ${SKILL.zhizhuo.cooldown} 秒`
            ].join("\n");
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
                    `每袋落地必定爆包，直击伤害 ${amount(direct)}`,
                    `最多溅射 ${DELIVERY.solo.splashTargets + tuned.deliveryExtraTargets} 只，各受 ${amount(Math.floor(direct * tuned.deliverySplashRatio))} 伤害`,
                    `命中的普通怪减速 ${SKILL.delivery.slowPercent}%，持续 ${SKILL.delivery.duration} 秒`
                ].join("\n");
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
        describe: (s, attack) => (!s.night || s.night.songleiStrike === SONGLEI.singleStrike.rule ? [
            `胸前单棍击中一只怪物，伤害 ${amount(attack ?? heroStrikeDamage(s.day, s.wave?.rhythm, true, true) * SONGLEI.singleStrike.damageMultiplier)}`,
            `命中有 ${SKILL.songlei.chance}% 概率麻痹，普通怪 ${SKILL.songlei.duration} 秒，首领 ${SKILL.songlei.bossDuration} 秒`,
            "每只怪物最多被麻痹一次"
        ] : usesPercentCombat(s.night) ? [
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
        describe: (s, attack) => (usesNewSkills(s) ? [
            `震波命中普通怪有 ${SKILL.zhao.chance}% 概率抬起附近最多 ${1 + SKILL.zhao.extraLiftTargets} 只，持续 ${SKILL.zhao.duration} 秒`,
            `首领有 ${SKILL.zhao.bossChance}% 概率被单独抬起 ${SKILL.zhao.bossDuration} 秒`,
            `升空后被送回入口，途中不受攻击，落地追加 ${Math.round((effects(s)?.fallRatio ?? ZHAO.lift.fallRatio) * 100)}% 伤害`,
            `首领落地后有 ${SKILL.bossControlRecovery} 秒硬控间隔`
        ] : [
            `远程主目标伤害 ${amount(attack ?? zhaoDamage(s.day, s.wave?.rhythm))}`,
            `${effects(s)?.liftChance ?? ZHAO.lift.chancePercent}% 概率升空停步，落地追加 ${Math.round((effects(s)?.fallRatio ?? ZHAO.lift.fallRatio) * 100)}% 摔落伤害`,
            pressureActions(s) ? `震波溅射附近 ${pressureActions(s)!.zhaoSplashTargets} 只，主目标可抬回入口` : "抬高后送回统一刷怪入口，落地再受伤"
        ]).join("\n"),
        lore: ZHAO.lore },
    { id: ERNAN.actorId, name: ERNAN.name, spritePrefix: ERNAN.spritePrefix, skill: ERNAN.attackName,
        describe: (s, attack) => (usesNewSkills(s) ? [
            `中距离横扫，主目标伤害 ${amount(attack ?? ernanDamage(s.day, s.wave?.rhythm))}`,
            `命中有 ${SKILL.ernan.chance}% 概率给最多 ${SKILL.ernan.targets} 只存活目标加辣，持续 ${SKILL.ernan.duration} 秒`,
            `二楠和塔对加辣目标伤害提高 ${SKILL.ernan.damageBonus}%，再次加辣刷新时长`
        ] : [
            `中距离横扫，主目标伤害 ${amount(attack ?? ernanDamage(s.day, s.wave?.rhythm))}`,
            `存活的主目标有 ${effects(s)?.spiceChance ?? ERNAN.spice.chancePercent}% 几率加辣，二楠与塔对其伤害 +${Math.round(((effects(s)?.spiceMultiplier ?? ERNAN.spice.multiplier) - 1) * 100)}%`,
            `加辣持续 ${seconds(s, ERNAN.spice.seconds)} 秒，重复触发刷新`
        ]).join("\n"),
        lore: ERNAN.lore },
    { id: ZHAIYI.actorId, name: ZHAIYI.name, spritePrefix: ZHAIYI.spritePrefix, skill: ZHAIYI.auraName,
        describe: (s, attack) => (usesNewSkills(s) ? [
            `光环每秒扣圈内怪物原始最大生命的 ${SKILL.zhaiyi.auraDamagePercent}%`,
            `圈内有敌人时有 ${SKILL.zhaiyi.auraChance}% 概率强化恶臭 ${SKILL.zhaiyi.auraDuration} 秒，范围和伤害增加，结束后冷却 ${SKILL.zhaiyi.auraCooldown} 秒`,
            `下砸有 ${SKILL.zhaiyi.weaknessChance}% 概率压低生命上限 ${SKILL.zhaiyi.weaknessPercent}%，首领 ${ZHAIYI.weakness.bossPercent}%，持续 ${SKILL.zhaiyi.weaknessDuration} 秒`
        ] : [
            `贴身下砸，单次伤害 ${amount(attack ?? zhaiyiDamage(s.day, s.wave?.rhythm))}`,
            `光环每 ${seconds(s, Math.round(ZHAIYI.aura.seconds * (effects(s)?.auraCadence ?? 1) / RULE.step) * RULE.step)} 秒扣圈内怪物原始最大生命的 ${effects(s)?.auraPercent ?? ZHAIYI.aura.percent}%`,
            `普攻有 ${effects(s)?.weaknessChance ?? ZHAIYI.weakness.chancePercent}% 概率压低上限 ${ZHAIYI.weakness.percent}%，首领 ${ZHAIYI.weakness.bossPercent}%`,
            `持续 ${seconds(s, ZHAIYI.weakness.seconds)} 秒，可刷新，到期不回血`
        ]).join("\n"),
        lore: ZHAIYI.lore },
    { id: ERBAI.actorId, name: ERBAI.name, spritePrefix: ERBAI.spritePrefix, skill: ERBAI.skill,
        describe: (s, attack) => {
            const rules = erbaiRules(s), heavy = erbaiHeavySwing(rules);
            const hit = attack ?? erbaiCombatDamage(erbaiDamage(s.day, s.wave?.rhythm), rules);
            return [
                `普通挥棒单击伤害 ${amount(hit)}`,
                `挥棒范围内有 ${ERBAI.crowdThreshold} 只及以上敌人时打 ${ERBAI.crowdTargets} 只，否则打 1 只。`,
                ...(usesNewSkills(s) ? [
                    `命中有 ${heavy.chance}% 概率出重棒，伤害提高 ${heavy.damageBonus}%，最多扫 ${heavy.targets} 只，冷却 ${heavy.cooldown} 秒`
                ] : []),
                ...(rules ? [`持续接敌时，常速约每 ${seconds(s, ERBAI.intervalSeconds * ERBAI_COMBAT.intervalScale)} 秒挥棒一次。`] : []),
            ].join("\n");
        },
        lore: ERBAI.lore },
    { id: XUCHAO.actorId, name: XUCHAO.name, spritePrefix: XUCHAO.spritePrefix, skill: XUCHAO.attackName,
        describe: (s, attack) => {
            const rules = s.night?.xuchao?.rules ?? XUCHAO_RULES;
            const devour = XUCHAO_DEVOUR[rules];
            const effect = s.night?.combatRules === PERCENT_COMBAT_RULES_V1
                ? `吞噬并扣除 ${SKILL.xuchao.devourHpPercent}% 最大生命` : "直接吞噬";
            if (usesNewSkills(s)) return [
                `能量波伤害 ${amount(attack ?? XUCHAO.damage)}。抵达战场后召出${XUCHAO.summon.name}，随后一同作战。`,
                `发射时有 ${SKILL.xuchao.buffChance}% 概率让同伴攻速和伤害提高 ${xuchaoBuffBonus(rules)}%，持续 ${SKILL.xuchao.buffDuration} 秒`,
                `平时单锤攻击。命中普通怪有 ${SKILL.xuchao.devourChance}% 概率双锤砸地，${effect}。冷却 ${SKILL.xuchao.devourCooldown} 秒，首领免疫。`
            ].join("\n");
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
                `投音符，单发伤害 ${amount(attack ?? LONGLONG.damage)}。`,
                `命中有 ${dance.chance}% 概率触发「${dance.name}」，热舞 ${dance.seconds} 秒。`,
                `全队范围+${Math.round((dance.range - 1) * 100)}%、伤害+${Math.round((dance.damage - 1) * 100)}%、攻速+${Math.round((dance.attackSpeed - 1) * 100)}%。`,
                `全场怪物减速 ${Math.round(dance.enemySlow * 100)}%。`,
                "trackingNote" in dance
                    ? `每 ${dance.trackingNote.intervalSeconds} 秒发出一枚音符，优先追踪靠近村门的怪物。\n每枚造成发射时攻击力 ${dance.trackingNote.damagePercent}% 的伤害。`
                    : "舞中停投，舞后下一击即可再触发。"
            ].join("\n");
        }, lore: LONGLONG.lore },
    { id: ZHOUBO.actorId, name: ZHOUBO.name, spritePrefix: ZHOUBO.spritePrefix, skill: ZHOUBO_DEMON.name,
        describe: (s, attack) => {
            const { shotPermille, burnPermille, attackAuraBonusPercent, chancePercent } = zhouboRules(s);
            const power = attack ?? ZHOUBO.damage;
            return [
                ...(attackAuraBonusPercent ? [`登场后至变身前，全图友方攻击伤害 +${attackAuraBonusPercent}%。`, "作用于英雄、召唤同伴和防御塔。"] : []),
                `每秒有 ${chancePercent}% 概率变身，持续到本场结束。`,
                shotPermille ? `暗影球命中时，普通怪扣 ${zhouboShotPercent(shotPermille.common, power)}、首领扣 ${zhouboShotPercent(shotPermille.boss, power)} 最大生命。`
                    : `恶魔双手发射暗影球，落点周围的怪物均受 ${amount(power)} 点伤害。`,
                `变身后每秒灼烧全场，按最大生命扣血。`,
                `普通怪 ${burnPermille.common / 10}%，首领 ${burnPermille.boss / 10}%。`
            ].join("\n");
        }, lore: ZHOUBO.lore },
    { id: MINGBO.actorId, name: MINGBO.name, spritePrefix: MINGBO.spritePrefix, skill: MINGBO.attackName,
        describe: (s, attack) => [
                `挥斧攻击一只怪物，伤害 ${amount(attack ?? MINGBO.damage)}。`,
                s.night?.mingboCoins === MINGBO_KILL_COINS_RULE
                    ? "本场亲手击杀后抽签。"
                    : `每次有效命中有 ${MINGBO.coins.hitChance}% 概率抽签。`,
                "抽中后按下方比例奖惩，胜败统一结算，余额最低为 0。主动退出或重来撤销本场奖惩。"
            ].join("\n"), lore: MINGBO.lore },
    { id: MAGUOCHENG.actorId, name: MAGUOCHENG.name, spritePrefix: MAGUOCHENG.spritePrefix, skill: MAGUOCHENG.slam.name,
        describe: (_s, attack) => {
            const { chance, cooldown, radius, primaryDamage, splashDamage, stun, bossStun } = MAGUOCHENG.slam;
            const power = attack ?? MAGUOCHENG.damage;
            return [
                `两拳追打同一只怪物，合计 ${amount(power)} 点伤害。`,
                `对普通怪起手时有 ${chance}% 概率改用坐摔，冷却 ${cooldown} 秒。`,
                `坐摔主目标受 ${amount(power * primaryDamage)} 点伤害；${radius} 范围内其他怪物受 ${amount(power * splashDamage)} 点伤害。`,
                `普通怪眩晕 ${stun} 秒，首领受冲击波后眩晕 ${bossStun} 秒。`
            ].join("\n");
        }, lore: MAGUOCHENG.lore },
    { id: MENGZHAOYI.actorId, name: MENGZHAOYI.name, spritePrefix: MENGZHAOYI.spritePrefix, skill: MENGZHAOYI_TOTEM.name,
        describe: (_s, attack) => {
            const { chance, seconds, buff, wave, slow } = MENGZHAOYI_TOTEM;
            const percent = (factor: number) => Math.round(factor * 100);
            return [
                `远程投蛋，单发伤害 ${amount(attack ?? MENGZHAOYI.damage)}。命中有 ${chance}% 概率立起一种图腾，持续 ${seconds} 秒，场上限一个。`,
                `助阵：附近友军移速 +${percent(buff.movement - 1)}%、攻速 +${percent(buff.attackSpeed - 1)}%、伤害 +${percent(buff.damage - 1)}%。`,
                `鸡鸣：每 ${wave.interval} 秒发光波，最多打中 ${wave.targets} 只怪，每只受到 ${percent(wave.damage)}% 基础普攻伤害。`,
                `寒羽：附近普通怪减速 ${percent(slow.ordinary)}%，首领减速 ${percent(slow.boss)}%。`
            ].join("\n");
        }, lore: MENGZHAOYI.lore },
    { id: HANDA.actorId, name: HANDA.name, spritePrefix: HANDA.spritePrefix, skill: HANDA.attackName,
        describe: (s, attack) => {
            const contact = attack ?? HANDA.damage;
            return [
                `白天战场投胸罩，单发伤害 ${amount(handaBraDamage(contact))}，每 ${seconds(s, HANDA.day.interval)} 秒投一次`,
                `夜晚变成飞行三角裤，贴身冲撞伤害 ${amount(contact)}，间隔 ${seconds(s, HANDA.night.interval)} 秒`,
                `本体击杀后产生同款分身，最多 ${HANDA.copy.limit} 个，各持续 ${HANDA.copy.seconds} 秒`,
                `分身每 ${seconds(s, HANDA.copy.interval)} 秒冲撞，单击伤害 ${amount(Math.floor(contact * HANDA.copy.damageRatio))}`
            ].join("\n");
        }, lore: HANDA.lore },
    { id: SIBEIER.actorId, name: SIBEIER.name, spritePrefix: SIBEIER.spritePrefix, skill: SIBEIER.copy.name,
        describe: (_s, attack) => {
            const { prayer, copy } = SIBEIER;
            return [
                "只为队友祈祷，不直接攻击。单独上阵时在场内念经。",
                `到场 ${prayer.first} 秒后首次祈祷，每 ${prayer.interval} 秒祝福一名队友。`,
                `攻击力 +${(prayer.damage-1)*100}%，移速 +${(prayer.movement-1)*100}%，攻速 +${(prayer.attackSpeed-1)*100}%，持续 ${prayer.duration} 秒。`,
                `${copy.name}在第 ${copy.first} 秒首次发动，每 ${copy.interval} 秒随机复制一名队友，持续 ${copy.duration} 秒。`,
                `分身仅普攻，伤害为原英雄的 ${amount(attack ?? SIBEIER.copyPercent)}%。`
            ].join("\n");
        }, lore: SIBEIER.lore },
    { id: CAODAZHUANG.actorId, name: CAODAZHUANG.name, spritePrefix: CAODAZHUANG.spritePrefix, skill: CAODAZHUANG.burst.name,
        describe: (_s, attack) => {
            const { chance, seconds, cooldown, maximum, targets, ratio } = CAODAZHUANG.burst;
            return [
                `${CAODAZHUANG.attackName}，单体伤害 ${amount(attack ?? CAODAZHUANG.damage)}。`,
                `普攻命中有 ${chance}% 概率连发，${seconds} 秒最多 ${maximum} 发。`,
                `腰爆另打附近最多 ${targets} 只，各受 ${Math.round(ratio * 100)}% 伤害。`,
                `余额不足只普攻，连发结束后冷却 ${cooldown} 秒。`
            ].join("\n");
        }, lore: CAODAZHUANG.lore },
];

// 只让卡片内容滚动。名单、详情和阵容顶部使用同一面板尺寸。
const LAYOUT = { width: 668, inset: 25, lineupTop: 104, lineupHeight: 92,
    listTop: 211, viewport: 520, screenRatio: .56, bottom: 22, footer: 98,
    rowHeight: 236, detailHeight: 397, gap: 10 } as const;
const contentWidth = LAYOUT.width - LAYOUT.inset * 2;

// 720 逻辑画布下的审阅稿尺寸。立绘宽高约为第一版的二分之一，短屏等比收紧图像区域。
const PORTRAIT = { width: 488, height: 572, artHeight: 332, inset: 25,
    headerTop: 22, headerHeight: 106, artTop: 151, closeSize: 54 } as const;

export function drawHeroCommittee(ctx: PanelContext, s: GameState, p: Panel, available: number) {
    const equipped = selectedHeroes(s);
    const detail = ROSTER.find(hero => hero.id === (p.heroPreview ?? p.id) && heroInfoUnlocked(s, hero.id));
    if (p.heroPortrait && !heroInfoUnlocked(s, p.heroPortrait)) delete p.heroPortrait;
    const section = p.tab ?? 0;
    const listHeight = Math.min(LAYOUT.viewport, Math.floor(available * LAYOUT.screenRatio),
        available - LAYOUT.listTop - LAYOUT.footer - LAYOUT.bottom);
    const box = ctx.modal("英雄名册", "", true,
        { width: LAYOUT.width, height: LAYOUT.listTop + listHeight + LAYOUT.footer });
    const canAct = () => ctx.current === p && !actionHintsBlocked(ctx.game);
    const canPreview = (id: HeroChoice) => canAct() && ctx.game.state === s && heroInfoUnlocked(s, id) &&
        !p.heroPortrait && (!s.openingGuide || s.openingGuide.complete);
    const portraitButton = (hero: RosterEntry, parent: Laya.Sprite, x: number, y: number, width: number, height: number) => {
        const portrait = cardArt(ctx, parent, heroFullPortrait(hero), x, y, width, height);
        if (canPreview(hero.id)) {
            portrait.name = `HeroPortrait:${hero.id}`;
            ctx.ui.bindClick(portrait, event => {
                if (!canPreview(hero.id)) return;
                event.stopPropagation();
                p.heroPortrait = hero.id;
                ctx.refresh();
            });
        }
    };
    const back = () => {
        if (detail) { p.heroPreview = undefined; p.id = undefined; p.tab = 0; ctx.refresh(); }
        else if (p.back) ctx.open(p.back, true);
        else ctx.close();
    };
    if (detail || p.back) ctx.ui.backButton(box, back, "heroCommittee:back");

    const slotWidth = (contentWidth - (HERO_TEAM.limit - 1) * LAYOUT.gap) / HERO_TEAM.limit;
    for (let index = 0; index < HERO_TEAM.limit; index++) {
        const hero = ROSTER.find(entry => entry.id === equipped[index]);
        const slot = new Laya.Sprite();
        slot.name = `HeroTeamSlot:${index + 1}`;
        box.addChild(slot);
        slot.pos(LAYOUT.inset + index * (slotWidth + LAYOUT.gap), LAYOUT.lineupTop).size(slotWidth, LAYOUT.lineupHeight);
        ctx.art.panel(slot, "panel_card", slotWidth, LAYOUT.lineupHeight);
        if (hero) portraitButton(hero, slot, 11, 12, 64, 68);
        const textX = hero ? 77 : 16, textWidth = slotWidth - textX - (hero ? 11 : 16);
        const label = ctx.ui.label(slot, hero?.name ?? "空位", textX, 38,
            textWidth, 24, hero ? C.ink : C.muted, true, 34);
        label.align = "center"; label.valign = "middle"; label.wordWrap = false; label.overflow = Laya.Text.SHRINK;
        ctx.ui.label(slot, `出场 ${index + 1}`, textX, 14, textWidth, 20, C.muted, false, 27).align = "center";
    }
    const contentHeight = detail ? LAYOUT.detailHeight : ROSTER.length * (LAYOUT.rowHeight + LAYOUT.gap) - LAYOUT.gap;
    const list = new ScrollList(contentWidth, listHeight, contentHeight, detail ? 0 : p.scroll,
        offset => { if (!detail) p.scroll = offset; });
    list.pos(LAYOUT.inset, LAYOUT.listTop);
    box.addChild(list);
    const rowWidth = contentWidth - UI.scrollGutter;
    const guiding = s.openingGuide && !s.openingGuide.complete && !equipped.length;
    for (const [index, hero] of (detail ? [detail] : ROSTER).entries()) {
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
        const card = new Laya.Sprite();
        const discovered = heroDiscovered(s, hero.id);
        card.name = discovered ? `heroCommittee:${hero.id}` : `heroCommittee:unknown:${index}`;
        const height = detail ? LAYOUT.detailHeight : LAYOUT.rowHeight;
        card.pos(0, index * (LAYOUT.rowHeight + LAYOUT.gap)).size(rowWidth, height);
        list.content.addChild(card);
        ctx.art.panel(card, "panel_card", rowWidth, height);
        if (!discovered) {
            unknownCardArt(ctx, card, 24, 26, 140, 184);
            const note = ctx.ui.label(card, "尚未发现", 182, 48, rowWidth - 205, 32, C.muted, true, 50);
            note.align = "center"; note.valign = "middle";
            if (s.phase === "DAY") {
                const link = ctx.ui.button(card, "去商城抽卡 ›", (182 + rowWidth - 226) / 2, 118, 226, () => openCardShop(ctx, p), C.green, 62, canAct());
                link.name = "HeroLockedShopLink";
            }
            continue;
        }
        const unlocked = heroInfoUnlocked(s, hero.id);
        const effectsUnlocked = heroEffectsUnlocked(s, hero.id);
        if (detail) portraitButton(hero, card, 19, 15, 84, 82);
        else if (unlocked) portraitButton(hero, card, 24, 26, 140, 184);
        else cardArt(ctx, card, avatar, 24, 26, 140, 184, C.petal, true);
        const textX = detail ? 112 : 182;
        const textWidth = rowWidth - textX - 24;
        const line = (text: string, y: number, color: string, size = 24, height = 31) => {
            const label = ctx.ui.label(card, text, textX, y, textWidth, size, color, true, height);
            label.align = "center"; label.valign = "middle"; label.wordWrap = false; label.overflow = Laya.Text.SHRINK;
            return label;
        };
        const lifeColor = life && life.years <= HERO_CARDS.warningYears ? C.red : C.muted;
        line(unlocked ? hero.name : "尚未合成", detail ? 15 : 22, C.ink, detail ? 30 : 36, 44);
        const stats = line(life ? lifeText : unlocked ? "等待合成下一代" : "合成后可上阵", detail ? 62 : 68, lifeColor);
        stats.name = "HeroLifeStats";
        if (life) {
            const rankWidth = 90;
            stats.width -= rankWidth;
            ctx.ui.starRank(card, life.stars, textX + stats.width, stats.y, rankWidth, stats.height, C.timber);
        }
        if (!detail) {
            const nextBase = life ? heroAttackAt(hero.id, life.stars + 1, s.wave?.rhythm) * multiplier : undefined;
            const nextAttack = isErbai && nextBase !== undefined ? erbaiCombatDamage(nextBase, erbaiRules(s)) : nextBase;
            const skill = singleStrike ? SONGLEI.singleStrike.attackName
                : hero.id === HERO.actorId && s.night && !s.night.zhizhuoWhirl ? HERO.legacyAttackName : hero.skill;
            if (effectsUnlocked) line(attack === undefined ? skill : hero.id === SIBEIER.actorId ?
                `分身普攻 ${amount(attack)}% · ${skill}` : shadowRate ?
                `暗影球 ${zhouboShotPercent(shadowRate.common, attack)} / ${zhouboShotPercent(shadowRate.boss, attack)} · ${skill}` :
                `基础攻击 ${amount(attack)} · ${skill}`, 104, C.ink);
            else if (unlocked && isCao) {
                // 首战前保留技能保密规则，但上阵前必须看得到自动扣费。
                ctx.ui.iconValue(card, "icon_coin", `大招每 ${CAODAZHUANG.burst.shotsPerCoin} 发自动扣 1`,
                    textX, 104, textWidth, 31, C.red, 24, "center", true);
            } else if (unlocked) line(HERO_TRIAL_HINT, 104, C.muted);
            const progress = line(`同名卡 ${amount(count)} / ${amount(cost)}`, unlocked ? 139 : 119, count >= cost ? C.green : C.muted);
            progress.name = "HeroCardProgress";
            const gap = 10, y = 174, width = (textWidth - gap * 2) / 3;
            if (unlocked) ctx.ui.button(card, "资料", textX, y, width, () => {
                if (!canAct() || ctx.game.state !== s) return;
                p.heroPreview = hero.id; p.tab = 0; ctx.refresh();
            }, C.muted, 50);
            const action = life ? "升星" : "合成";
            const available = heroCardSpendReady(s, hero.id);
            const actionWidth = unlocked ? width : Math.min(186, textWidth);
            const cardAction = ctx.ui.button(card, action, unlocked ? textX + width + gap : textX + (textWidth - actionWidth) / 2, y, actionWidth, () => {
                if (!canAct() || ctx.game.state !== s || !available) return;
                ctx.confirmSpend({ title: unlocked ? `${action} · ${hero.name}` : "合成英雄",
                    actionText: `确认${action}`, ...(unlocked ? {} : { image: avatar, avatarOnly: true }),
                    starChange: life ? [life.stars, life.stars + 1] : undefined,
                    detail: life ? !effectsUnlocked ? undefined : hero.id === SIBEIER.actorId ?
                        `分身普攻 ${amount(attack!)}% → ${amount(nextAttack!)}%` : shadowRate ?
                        `暗影球 普通怪 ${zhouboShotPercent(shadowRate.common, attack!)} → ${zhouboShotPercent(shadowRate.common, nextAttack!)}，` +
                        `首领 ${zhouboShotPercent(shadowRate.boss, attack!)} → ${zhouboShotPercent(shadowRate.boss, nextAttack!)}` :
                        `基础攻击 ${growthPreview(attack!, nextAttack!)}`
                        : unlocked ? `第 ${generation + 1} 代加入村庄，初始寿命 ${HERO_CARDS.startingYears} 天。` : HERO_TRIAL_HINT,
                    quantity: `${unlocked ? hero.name + "卡" : "同名英雄卡"} ×${amount(cost)}`, showBadge: true },
                () => ctx.send({ type: "SPEND_HERO_CARDS", id: hero.id, stars: life?.stars ?? 0, generation }));
            }, C.gold, 50, canAct() && available);
            cardAction.name = life ? "HeroStarAction" : "HeroCombineAction";
            const armed = !!life && (selected || equipped.length < HERO_TEAM.limit);
            if (unlocked) {
                const arm = ctx.ui.button(card, selected ? "移出" : "上阵", textX + (width + gap) * 2, y, width, () => {
                    if (!canAct() || !armed) return;
                    const ids = selected ? equipped.filter(id => id !== hero.id) : [...equipped, hero.id];
                    ctx.send({ type: "SET_HERO_TEAM", ids });
                }, selected ? C.muted : C.green, 50, canAct() && armed);
                arm.name = "HeroLineupAction";
            }
            if (guiding && hero.id === HERO.actorId) list.revealRow(card.y + y, 50);
            if (p.heroFocus === hero.id) {
                list.revealRow(card.y, height);
                delete p.heroFocus;
            }
            if (available && canAct()) ctx.ui.cellActionBadge(card, "HeroCardActionHint");
        } else {
            card.graphics.drawLine(24, 108, rowWidth - 24, 108, C.trim, 2);
            if (effectsUnlocked) detailTabs(ctx, card, ["技能", "传闻"], section, 24, 120, rowWidth - 48, next => {
                p.tab = next; ctx.refresh();
            });
            const copy = !effectsUnlocked ? HERO_TRIAL_HINT : section === 1 ? hero.lore : hero.describe(s, attack);
            const pawnshop = effectsUnlocked && section === 0 && hero.id === MINGBO.actorId;
            const showCost = isCao && (!effectsUnlocked || section === 0);
            const coinRow = 40, bodyWidth = rowWidth - 48;
            const body = ctx.ui.label(card, copy, 24, 189, bodyWidth, 25, C.ink, false, LAYOUT.detailHeight - 207 - (pawnshop || showCost ? coinRow : 0));
            body.name = `HeroDetailSection:${section}`;
            body.align = "center"; body.leading = 6; body.wordWrap = true; body.overflow = Laya.Text.SHRINK;
            if (pawnshop) {
                const { gainChance, lossChance, gain, loss } = MINGBO.coins;
                const amounts = [`${gainChance}% 获得 ${gain.join("–")}`, `${lossChance}% 扣除 ${loss.join("–")}`] as const;
                ctx.ui.coinPair(card, amounts, 24, body.y + body.height, bodyWidth, coinRow, 24);
            } else if (showCost) {
                const { maximum, shotsPerCoin } = CAODAZHUANG.burst;
                ctx.ui.iconValue(card, "icon_coin", `大招每 ${shotsPerCoin} 发自动扣 1，单次最多扣 ${maximum / shotsPerCoin}`,
                    24, body.y + body.height, bodyWidth, coinRow, C.red, 24, "center", true);
            }
        }
    }
    const buttonWidth = 150;
    const full = equipped.length === HERO_TEAM.limit;
    const shopLink = !detail && s.phase === "DAY";
    ctx.ui.label(box, full ? "阵容已满，可先移出一位" : `本场已选 ${equipped.length} / ${HERO_TEAM.limit} 位`,
        LAYOUT.inset + 6, LAYOUT.listTop + listHeight + 22, shopLink ? 242 : 406, 22, C.muted, false, 45);
    if (shopLink) {
        const button = ctx.ui.button(box, "去商城抽卡 ›", 294, LAYOUT.listTop + listHeight + 18, 165,
            () => openCardShop(ctx, p), C.muted, 52, canAct());
        button.name = "HeroRosterShopLink";
    }
    const done = ctx.ui.button(box, detail ? "返回名单" : "完成", LAYOUT.width - LAYOUT.inset - buttonWidth,
        LAYOUT.listTop + listHeight + 18, buttonWidth, back, C.green, 52);
    done.name = "HeroRosterDone";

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
        ctx.art.panel(viewer, "panel_parchment", width, height);
        const header = new Laya.Sprite().pos(inset, headerTop);
        viewer.addChild(header);
        ctx.art.panel(header, "panel_header_fern", width - inset * 2, headerHeight);
        const title = ctx.ui.label(viewer, preview.name, inset + closeSize, headerTop,
            width - (inset + closeSize) * 2, UI.title, C.outline, true, headerHeight);
        title.name = "PortraitHeaderTitle";
        title.align = "center"; title.valign = "middle"; title.wordWrap = false; title.overflow = Laya.Text.SHRINK;
        title.y = headerTop + headerHeight / 2 - ctx.ui.glyphInk(title).center;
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
