import { ERJIE } from "../config/ErjieHeroConfig";
import { SIBEIER } from "../config/SibeierHeroConfig";
import { MAGUOCHENG, MAGUOCHENG_SLAM_RULES } from "../config/MaguochengHeroConfig";
import { CAODAZHUANG } from "../config/CaodazhuangHeroConfig";
import { HANDA } from "../config/HandaHeroConfig";
import { MENGZHAOYI, MENGZHAOYI_TOTEM } from "../config/MengzhaoyiHeroConfig";
import { MINGBO } from "../config/MingboHeroConfig";
import { ZHOUBO, ZHOUBO_DEMON } from "../config/ZhouboHeroConfig";
import { LONGLONG, LONGLONG_DANCE } from "../config/LonglongHeroConfig";
import { WAVE_RHYTHM } from "../config/DefenseConfig";
import { XUCHAO, XUCHAO_FIELD_SUMMON, XUCHAO_RULES } from "../config/XuchaoHeroConfig";
import { ERBAI, ERBAI_COMBAT } from "../config/ErbaiHeroConfig";
import { ZHAO, ZHAO_OUTLET_RETURN } from "../config/ZhaoHeroConfig";
import { HERO, SONGLEI, ZHIZHUO_WHIRL } from "../config/HeroConfig";
import { HERO_SKILL_RULES } from "../config/HeroSkillConfig";
import { DELIVERY_EXPRESS, DELIVERY_GATE_ENTRY, DELIVERY_HERO, DELIVERY_PATROL_HUNT, DELIVERY_ROAD_CENTER_PARKING } from "../config/DeliveryHeroConfig";
import { GameState, HeroChoice } from "./GameState";
import { heroAttackAt, heroLevelForNight, xuchaoSummonAttackAt } from "./HeroTeam";

/** 正式队伍写入开战快照，空降援军只向战斗的私有副本写入同一套星级与技能。 */
export function setHeroCombatRules(s: GameState, heroes: readonly HeroChoice[]) {
    if (heroes.includes(HERO.actorId)) s.night.zhizhuoWhirl = ZHIZHUO_WHIRL.rules;
    if (heroes.includes(SONGLEI.actorId)) s.night.songleiStrike = SONGLEI.singleStrike.rule;
    if (heroes.includes(ERBAI.actorId)) {
        if (s.wave.rhythm === WAVE_RHYTHM.cardTuned) s.night.erbaiCombat = ERBAI_COMBAT.rule;
    }
    if (heroes.length) s.night.heroSkills = HERO_SKILL_RULES;
    for (const id of heroes) {
        const level = heroLevelForNight(s, id);
        if (level !== undefined) {
            (s.night.heroAttack ??= {})[id] = heroAttackAt(id, level, s.wave.rhythm);
            if (id === LONGLONG.actorId) s.night.longlongDance = LONGLONG_DANCE.rule;
            if (id === ZHOUBO.actorId) s.night.zhouboDemon = ZHOUBO_DEMON.rule;
            if (id === HANDA.actorId) s.night.handa = HANDA.rule;
            if (id === ERJIE.actorId) {
                // 无尽断点和空投援军都在进入战斗时重建。旧档没有登记新拳法。
                const legacy = s.endless && !s.endless.erjieCombat ||
                    s.night.battleItem?.reinforcement === id && !s.night.erjieCombat;
                s.night.erjieCombat = legacy ? ERJIE.legacy.rule : ERJIE.rule;
            }
            if (id === MAGUOCHENG.actorId) {
                // 旧无尽和临时援军没有距离标记，沿用换距前的拉人落地版。正常守夜直接读取完整战前快照。
                const legacy = s.endless && !s.endless.maguochengCombat ||
                    s.night.battleItem?.reinforcement === id && !s.night.maguochengCombat;
                s.night.maguochengCombat = legacy ? MAGUOCHENG_SLAM_RULES.MAGUOCHENG_COMBAT_V2.rule : MAGUOCHENG.slam.rule;
            }
            if (id === SIBEIER.actorId) s.night.sibeierPrayer = SIBEIER.rule;
            if (id === CAODAZHUANG.actorId) {
                const legacy = s.endless && !s.endless.caodazhuangCombat ||
                    s.night.battleItem?.reinforcement === id && !s.night.caodazhuangCombat;
                s.night.caodazhuangCombat = legacy ? CAODAZHUANG.legacy.rule : CAODAZHUANG.rule;
            }
            if (id === MINGBO.actorId) s.night.mingboCoins = MINGBO.coins.rule;
            if (id === MENGZHAOYI.actorId) s.night.mengzhaoyiTotem = MENGZHAOYI_TOTEM.placementRule;
            if (id === XUCHAO.actorId) s.night.xuchao = {
                rules: XUCHAO_RULES, summonDamage: xuchaoSummonAttackAt(level, s.wave.rhythm), arrival: XUCHAO_FIELD_SUMMON
            };
        }
    }
    if (heroes.includes(DELIVERY_HERO.actorId)) {
        s.night.deliveryPatrol = DELIVERY_PATROL_HUNT;
        if (s.wave.rhythm === WAVE_RHYTHM.cardTuned) {
            s.night.deliveryExpress = DELIVERY_EXPRESS.rule;
            s.night.deliveryRoadside = DELIVERY_ROAD_CENTER_PARKING;
            s.night.deliveryGateEntry = DELIVERY_GATE_ENTRY;
        }
    }
    if (heroes.includes(ZHAO.actorId)) s.night.zhaoReturn = ZHAO_OUTLET_RETURN;
}
