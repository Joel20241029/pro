import { MAGUOCHENG } from "../config/MaguochengHeroConfig";
import { HANDA } from "../config/HandaHeroConfig";
import { depletedTowerAmmo, initialAmmoSupply } from "./AmmoSupply";
import { MENGZHAOYI, MENGZHAOYI_TOTEM } from "../config/MengzhaoyiHeroConfig";
import { MINGBO } from "../config/MingboHeroConfig";
import { BATTLE_LOOT } from "../config/BattleLootConfig";
import { ZHOUBO, ZHOUBO_DEMON } from "../config/ZhouboHeroConfig";
import { LONGLONG, LONGLONG_DANCE } from "../config/LonglongHeroConfig";
import { SPRING_ROAD_V2 } from "../config/SpringRoadConfig";
import { STRAIGHT_ROAD_V5, STRAIGHT_ROAD_V7 } from "../config/StraightRoadConfig";
import { isStraightNight, usesSlowSiege, usesSustainedCombat, WAVE_RHYTHM } from "../config/DefenseConfig";
import { ENDLESS_ENEMY_HEALTH, FLOATFACE_BOSS, LIZARD_CHARGE, NANLOU_BOSS, PRINCESS_BOSS, REDUCED_ENEMY_MOVEMENT, SNAIL_TAUNT, STUMP_BOSS, TRACTOR_BOSS } from "../config/EnemyConfig";
import { NIGHT_PACE, PERCENT_COMBAT_RULES } from "../config/RuleConfig";
import { ZHAIYI } from "../config/ZhaiyiHeroConfig";
import { XUYONG_EXPRESS } from "../config/XuyongExpressConfig";
import { XUCHAO, XUCHAO_FIELD_SUMMON, XUCHAO_RULES } from "../config/XuchaoHeroConfig";
import { ERBAI, ERBAI_COMBAT } from "../config/ErbaiHeroConfig";
import { erbaiRecruitmentReason } from "./ErbaiSortie";
import { zhaiyiRecruitmentReason } from "./ZhaiyiSortie";
import { ERNAN } from "../config/ErnanHeroConfig";
import { ernanRecruitmentReason } from "./ErnanSortie";
import { HERO_BALANCE, ZHAO, ZHAO_OUTLET_RETURN } from "../config/ZhaoHeroConfig";
import { zhaoRecruitmentReason } from "./DeliverySortie";
import { QUALITY_CHANCE_SCALE, rollVillagerQuality, VILLAGER_QUALITY } from "../config/VillagerQuality";
import { ADULT_APPEARANCE, RULE, TRAIT_POOL, TOWERS, TowerKind, VILLAGER_NAMES } from "./GameConfig";
import { PATROL_MODE, PATROL_SPIN_FAST_TWIN, PatrolMode } from "../config/PatrolConfig";
import type { DrawCount } from "../config/CardDrawConfig";
import { PAID_AMMO, STARTER_AMMO, TOWER_AMMO, TOWER_AMMO_HIT_BONUS, TOWER_BUILD_COINS } from "../config/DefenseConfig";
import { APPEARANCE_DOMAIN, appearanceSeed, BATTLE_LIGHTING, towerFlag } from "./EnemySeed";
import { HERO, HERO_UNIFIED_WALK, SLOWER_HERO_SORTIE, SONGLEI, ZHIZHUO_WHIRL } from "../config/HeroConfig";
import { HERO_SKILL_RULES } from "../config/HeroSkillConfig";
import { HERO_FIELD, HERO_TEAM } from "../config/HeroTeamConfig";
import { DELIVERY_EXPRESS, DELIVERY_GATE_ENTRY, DELIVERY_HERO, DELIVERY_PATROL_HUNT, DELIVERY_ROAD_CENTER_PARKING } from "../config/DeliveryHeroConfig";
import { deliveryRecruitmentReason } from "./DeliverySortie";
import { songLeiRecruitmentReason } from "./HeroSortie";
import { GameState, HeroChoice, ownsTowerAmmo, isElder, isWorkingAdult, Job, nightReturnPoint, Person } from "./GameState";
import { spendHeroCards } from "./HeroCollection";
import { drawCardBatch } from "./CardDraw";
import { patrolSkillStars, patrolStarCardCost, selectedPatrolMode } from "./PatrolSkills";
import { heroAttackAt, heroAvailable, heroLevelForNight, heroUpgradeQuote, selectedHeroes, validHeroTeam, xuchaoSummonAttackAt } from "./HeroTeam";
import { SeededRandom } from "./SeededRandom";
import { generateWave } from "./WaveGenerator";
import { gateCapacity, gateRepairQuote, sewingSlots, repairCost, residentialCost, residentialUpgradeReason, upgradeCost, upgradeUnavailableReason } from "./Growth";
import { nextSex } from "./Population";
import { dailyGiftAvailable } from "./DailyRation";
import { person, capacity, canMarry, birthUnavailableReason, economy } from "./VillageQueries";
import { autoAssignJobs, autoAssignNightDuties, autoAssignOperators, assignOperator } from "./VillageJobs";
import { requireRule, spend, newId, remember } from "./VillageStateOps";
import { patrolUpgradeReason, patrolCost, patrolSkillUpgradeReason } from "./PatrolRules";
import { applyTactic, unlockTacticSlot } from "./Tactics";
/** 原村务 API 保持不变；内部模块只依赖具体实现，禁止反向引用此入口。 */
export { createGame } from "./VillageCreation";
export { finishNight } from "./VillageLifecycle";
export { person, capacity, canMarry, birthUnavailableReason, economy } from "./VillageQueries";
export { JOB_NAMES, autoAssignJobs, autoAssignOperators, assignOperator } from "./VillageJobs";
export type Command = {
    type: "TACTIC_EQUIP";
    id: string;
    slot?: number;
} | {
    type: "TACTIC_UNLOCK_SLOT" | "TACTIC_CLEAR_SLOT";
    slot: number;
} | {
    type: "DAILY_RATION";
    date: string;
} | {
    type: "JOB";
    id: string;
    job: Job;
    replace?: string;
} | {
    type: "FAMILY";
    a: string;
    b: string;
} | {
    type: "BIRTH";
    family: string;
} | {
    type: "BUILD";
    kind: "HOUSE" | "FACTORY" | "GATE";
} | {
    type: "PATROL_MODE";
    mode: PatrolMode;
} | {
    type: "PATROL_UPGRADE";
} | {
    type: "RECRUIT_DELIVERY" | "RECRUIT_SONGLEI" | "RECRUIT_ZHAO" | "RECRUIT_ERNAN" | "RECRUIT_ZHAIYI" | "RECRUIT_ERBAI";
} | {
    type: "SELECT_HERO";
    id: HeroChoice;
} | {
    type: "SET_HERO_TEAM";
    ids: readonly HeroChoice[];
} | {
    type: "UPGRADE_HERO";
    id: HeroChoice;
    level: number;
} | {
    type: "DRAW_CARDS";
    size: DrawCount;
    starter: boolean;
    previousSerial: number;
} | {
    type: "PATROL_SKILL_UPGRADE";
    mode: PatrolMode;
    stars: number;
} | {
    type: "SPEND_HERO_CARDS";
    id: HeroChoice;
    stars: number;
    generation: number;
} | {
    type: "REPAIR";
    full?: boolean;
} | {
    type: "UPGRADE_AMMO";
    kind: TowerKind;
    level: number;
} | {
    type: "TOWER";
    index: number;
    kind: TowerKind;
} | {
    type: "UPGRADE";
    index: number;
} | {
    type: "OPERATOR";
    index: number;
    id: string | null;
} | {
    type: "NIGHT";
    useCherryForEmpty?: true;
} | {
    type: "CHOOSE";
    value: string;
} | {
    type: "FINALIZE";
} | {
    type: "MUSIC";
    enabled: boolean;
};
export function applyCommand(s: GameState, c: Command) {
    if (c.type === "DAILY_RATION") {
        requireRule(dailyGiftAvailable(s, c.date), "今天的村礼已领取，或当前需先完成村务");
        s.legacy.lastRationDate = c.date;
        return;
    }
    if (c.type === "MUSIC") {
        requireRule(typeof c.enabled === "boolean", "无效音乐设置");
        s.settings.music = c.enabled;
        return;
    }
    if (c.type === "CHOOSE") {
        requireRule(s.phase === "DAWN" && s.choices.length > 0, "当前没有待办事项");
        choose(s, c.value);
        autoAssignJobs(s);
        autoAssignNightDuties(s);
        return;
    }
    if (c.type === "FINALIZE") {
        requireRule(s.phase === "DAWN" && !s.choices.length, "请先完成清晨事项");
        autoAssignNightDuties(s);
        s.wave = generateWave(s);
        s.phase = "DAY";
        return;
    }
    requireRule(s.phase === "DAY", "请在备战时安排村务");
    if (s.heroCards) requireRule(!c.type.startsWith("RECRUIT_") && c.type !== "UPGRADE_HERO", "请在村委会使用英雄卡");
    switch (c.type) {
        case "DRAW_CARDS":
            drawCardBatch(s, c.size, c.starter, c.previousSerial);
            break;
        case "SPEND_HERO_CARDS":
            spendHeroCards(s, c.id, c.stars, c.generation);
            break;
        case "RECRUIT_DELIVERY": {
            const reason = deliveryRecruitmentReason(s);
            requireRule(reason === null, reason!);
            spend(s, DELIVERY_HERO.recruitment.coins);
            s.deliveryUnlocked = true;
            break;
        }
        case "RECRUIT_SONGLEI": {
            const reason = songLeiRecruitmentReason(s);
            requireRule(reason === null, reason!);
            spend(s, SONGLEI.recruitment.coins);
            s.songLeiUnlocked = true;
            break;
        }
        case "RECRUIT_ZHAO": {
            requireRule(s.phase === "DAY", "只能在备战时招募");
            const reason = zhaoRecruitmentReason(s);
            requireRule(!reason, reason ?? "");
            spend(s, ZHAO.recruitment.coins);
            s.zhaoUnlocked = true;
            break;
        }
        case "RECRUIT_ERNAN": {
            requireRule(s.phase === "DAY", "只能在备战时招募");
            const reason = ernanRecruitmentReason(s);
            requireRule(reason === null, reason ?? "");
            spend(s, ERNAN.recruitment.coins);
            s.ernanUnlocked = true;
            break;
        }
        case "RECRUIT_ZHAIYI": {
            requireRule(s.phase === "DAY", "只能在备战时招募");
            const reason = zhaiyiRecruitmentReason(s);
            requireRule(reason === null, reason ?? "");
            spend(s, ZHAIYI.recruitment.coins);
            s.zhaiyiUnlocked = true;
            break;
        }
        case "RECRUIT_ERBAI": {
            requireRule(s.phase === "DAY", "只能在备战时招募");
            const reason = erbaiRecruitmentReason(s);
            requireRule(reason === null, reason ?? "");
            spend(s, ERBAI.recruitment.coins);
            s.erbaiUnlocked = true;
            break;
        }
        case "SELECT_HERO":
            requireRule(heroAvailable(s, c.id), "此英雄尚未加入村庄");
            if (s.heroCards) s.selectedHeroes = [c.id];
            else {
                s.selectedHero = c.id;
                delete s.selectedHeroes;
            }
            break;
        case "SET_HERO_TEAM":
            requireRule(validHeroTeam(s, c.ids), s.heroCards ? `最多选择 ${HERO_TEAM.limit} 名不同的已招募英雄` : `请选择 1–${HERO_TEAM.limit} 名不同的已招募英雄`);
            s.selectedHeroes = c.ids.slice();
            delete s.selectedHero;
            break;
        case "UPGRADE_HERO": {
            requireRule(heroAvailable(s, c.id), "此英雄尚未加入村庄");
            const { level, cost, reason } = heroUpgradeQuote(s, c.id);
            requireRule(level === c.level, "英雄等级已变化");
            requireRule(!reason, reason!);
            spend(s, cost.coins);
            s.heroLevels = { ...s.heroLevels, [c.id]: level + 1 };
            break;
        }
        case "TACTIC_EQUIP":
            applyTactic(s, c.id, c.slot);
            break;
        case "TACTIC_UNLOCK_SLOT":
            unlockTacticSlot(s, c.slot);
            break;
        case "TACTIC_CLEAR_SLOT":
            requireRule(Number.isInteger(c.slot) && c.slot > 0 && !!s.tactics.extraSlots?.[c.slot - 1], "该槽位没有战技");
            s.tactics.extraSlots![c.slot - 1] = null;
            break;
        case "JOB": {
            const p = person(s, c.id);
            requireRule(isWorkingAdult(p), "只有在村且未荣休的成年村民可以调整岗位");
            if (c.job === "WAITING") {
                requireRule(p.job === "SEWING" && !c.replace, "请选择当前在岗的电子厂村民");
                p.job = "WAITING";
                s.factory.heldVacancies = (s.factory.heldVacancies ?? 0) + 1;
                break;
            }
            requireRule(c.job === "SEWING", "请选择电子厂岗位");
            requireRule(p.job !== "SEWING", "该村民已经在电子厂工作");
            const full = s.people.filter(q => q.job === "SEWING").length >= sewingSlots(s.factory.level);
            if (c.replace) {
                const replaced = person(s, c.replace);
                requireRule(replaced.job === "SEWING", "请选择当前在岗的电子厂村民");
                replaced.job = "WAITING";
            } else {
                requireRule(!full, "电子厂岗位已满，请选择替换对象或升级电子厂");
                if (s.factory.heldVacancies === 1) delete s.factory.heldVacancies;
                else if (s.factory.heldVacancies) s.factory.heldVacancies--;
            }
            p.job = "SEWING";
            break;
        }
        case "FAMILY": {
            requireRule(canMarry(s, person(s, c.a), person(s, c.b)), "成家需成年未退休、单身的男女，且非直系亲属或兄弟姐妹");
            requireRule(Number.isSafeInteger(s.nextFamily + 1), "家庭编号已达安全范围");
            s.families.push({ id: `${s.run}:f${s.nextFamily++}`, partners: [c.a, c.b], lastBirth: null });
            break;
        }
        case "BIRTH": {
            const reason = birthUnavailableReason(s, c.family);
            requireRule(reason === null, reason!);
            const f = s.families.find(f => f.id === c.family)!;
            const parents = f.partners.map(id => person(s, id));
            spend(s, RULE.birthCost);
            const rng = new SeededRandom(s.rng.family), sex = nextSex(s.people, rng);
            const id = newId(s);
            // 沿用先抽姓名、再抽品质的顺序，保持家族随机流。
            const nameIndex = rng.range(VILLAGER_NAMES.child.length);
            const quality = rollVillagerQuality(rng.range(QUALITY_CHANCE_SCALE), s.completed, "birth");
            const name = `小${VILLAGER_NAMES.child[nameIndex]}${s.nextPerson - 1}`;
            const pool = Array.from(new Set([...parents[0].traits, ...parents[1].traits]));
            const count = VILLAGER_QUALITY[quality].traitCount;
            const traits = rng.choices(pool, Math.min(count, pool.length));
            if (traits.length < count)
                traits.push(...rng.choices(TRAIT_POOL.filter(t => !traits.includes(t)), count - traits.length));
            const child: Person = { id, name, sex, origin: "BORN", quality, appearance: ADULT_APPEARANCE[sex], traits, generation: Math.max(...parents.map(p => p.generation)) + 1, parents: f.partners.slice(), ancestors: Array.from(new Set([...f.partners, ...parents[0].ancestors, ...parents[1].ancestors])), adult: false, nights: 0, elderNights: 0, growth: 0, job: "WAITING" };
            s.people.push(child);
            f.lastBirth = s.completed;
            s.stats.births++;
            s.legacy.births++;
            s.stats.generation = Math.max(s.stats.generation, child.generation);
            traits.forEach(t => remember(s, t));
            s.rng.family = rng.state;
            break;
        }
        case "BUILD": {
            if (c.kind === "HOUSE") {
                const reason = residentialUpgradeReason(s);
                requireRule(reason === null, reason!);
                spend(s, residentialCost(s.houses).coins);
                s.houses++;
            } else {
                requireRule(c.kind === "FACTORY" || c.kind === "GATE", "未知建设项目");
                const level = c.kind === "FACTORY" ? s.factory.level : s.gateLevel;
                const cost = upgradeCost(c.kind, level), reason = upgradeUnavailableReason(s, cost);
                requireRule(reason === null, reason!);
                spend(s, cost.coins);
                if (c.kind === "FACTORY") s.factory.level++;
                else {
                    const oldMax = gateCapacity(s);
                    s.gateLevel++;
                    s.gate += gateCapacity(s) - oldMax;
                }
            }
            break;
        }
        case "PATROL_MODE":
            requireRule(c.mode === PATROL_MODE.spin || c.mode === PATROL_MODE.rapid, "未知的淡紫儿打法");
            requireRule(patrolSkillStars(s, c.mode) > 0, "请先抽到这项技能");
            s.patrol.mode = c.mode;
            break;
        case "PATROL_SKILL_UPGRADE": {
            const reason = patrolSkillUpgradeReason(s, c.mode);
            requireRule(reason === null, reason!);
            const skill = s.patrol.skillCards!.skills[c.mode]!;
            requireRule(skill.stars === c.stars, "技能星级已变化");
            skill.cards -= patrolStarCardCost(skill.stars);
            skill.stars++;
            break;
        }
        case "PATROL_UPGRADE": {
            const reason = patrolUpgradeReason(s);
            requireRule(reason === null, reason!);
            spend(s, patrolCost(s).coins);
            s.patrol.level++;
            break;
        }
        case "REPAIR": {
            const quote = gateRepairQuote(s);
            requireRule(quote.count > 0, "城门完好");
            spend(s, c.full ? quote.fullCost : repairCost(s));
            s.gate = c.full ? quote.maximum : Math.min(quote.maximum, s.gate + quote.perRepair);
            break;
        }
        case "TOWER": {
            const t = s.towers[c.index];
            requireRule(t && Object.prototype.hasOwnProperty.call(TOWERS, c.kind), "塔位无效");
            requireRule(t.kind !== c.kind, "此弹药已装备");
            requireRule(ownsTowerAmmo(s, c.kind), "请先到商城购买" + TOWER_AMMO[c.kind].name);
            if (!t.kind) {
                requireRule(c.kind === STARTER_AMMO[0], "新塔默认使用樱桃弹");
                spend(s, TOWER_BUILD_COINS);
                t.flag = towerFlag(s.run, c.index, s.rng.world);
            }
            t.kind = c.kind;
            if (!t.level)
                t.level = 1;
            break;
        }
        case "UPGRADE_AMMO": {
            requireRule(ownsTowerAmmo(s, c.kind), "请先解锁弹药");
            const level = s.ammoLevels[c.kind];
            requireRule(level === c.level, "弹药等级已变化");
            const cost = upgradeCost("AMMO", level), reason = upgradeUnavailableReason(s, cost);
            requireRule(!reason, reason!);
            spend(s, cost.coins);
            s.ammoLevels[c.kind]++;
            break;
        }
        case "UPGRADE": {
            const t = s.towers[c.index];
            requireRule(t && t.kind, "此处尚未建塔");
            const cost = upgradeCost("TOWER", t.level), reason = upgradeUnavailableReason(s, cost);
            requireRule(!reason, reason!);
            spend(s, cost.coins);
            t.level++;
            break;
        }
        case "OPERATOR":
            assignOperator(s, c.index, c.id);
            break;
        case "NIGHT": {
            requireRule(s.wave !== null, "波次未准备好");
            requireRule(c.useCherryForEmpty === true || depletedTowerAmmo(s).length === 0, "请先补给或确认本场用樱桃弹");
            if (!s.ammoSupply && PAID_AMMO.some(kind => ownsTowerAmmo(s, kind))) s.ammoSupply = initialAmmoSupply(s);
            autoAssignNightDuties(s);
            const reward = economy(s), heroes = selectedHeroes(s);
            const lineup = heroes.length > 1 ? { activeHeroes: [...heroes], heroTeamRules: HERO_TEAM.rules } : heroes.length ? { activeHero: heroes[0] } : {};
            const straightRoadVersion = s.towerLayout ? STRAIGHT_ROAD_V7 : STRAIGHT_ROAD_V5;
            const lightingRoll = appearanceSeed(APPEARANCE_DOMAIN.battleLighting, s.rng.world, s.run, s.day);
            s.night = { adults: s.people.filter(isWorkingAdult).map(p => p.id), elders: s.people.filter(isElder).map(p => p.id),
                ...(s.ammoSupply ? { ammoSpent: [] } : {}),
                mapLighting: lightingRoll % 2 === 0 ? BATTLE_LIGHTING.day : BATTLE_LIGHTING.night,
                lootRules: BATTLE_LOOT.rule, snailTauntRules: SNAIL_TAUNT.rule,
                ...(s.completed >= XUYONG_EXPRESS.unlockWaves ? { expressDropRule: XUYONG_EXPRESS.dropRule } : {}),
                ammoHitBonusRules: TOWER_AMMO_HIT_BONUS.rule,
                reward, tactic: s.tactics.equipped, paceRules: NIGHT_PACE.rules, patrolUnstaffed: true, ...lineup, extendedHeroSortie: SLOWER_HERO_SORTIE,
                roadVersion: isStraightNight(s.wave.rhythm) ? straightRoadVersion : SPRING_ROAD_V2,
                ...(!heroes.length ? {} : usesSustainedCombat(s.wave.rhythm) ? {
                    heroFieldRules: HERO_FIELD.skillTacticsRules, heroMovementRules: HERO_UNIFIED_WALK,
                    heroRepositionRules: HERO_FIELD.repositionRules } :
                    usesSlowSiege(s.wave.rhythm) ? { heroFieldRules: HERO_FIELD.stableRules } :
                    s.wave.rhythm === WAVE_RHYTHM.wallApproach ? { heroFieldRules: HERO_FIELD.rules } : {}),
                reinforcedEnemies: true, spreadEnemyFormation: true, heroBalance: HERO_BALANCE, returnPoint: nightReturnPoint(s) };
            if (s.wave.rhythm === WAVE_RHYTHM.cardTuned) {
                s.night.enemyHealthGrowth = ENDLESS_ENEMY_HEALTH.rule;
                s.night.combatRules = PERCENT_COMBAT_RULES;
                s.night.enemyMovementRules = REDUCED_ENEMY_MOVEMENT.rule;
                s.night.lizardChargeRules = LIZARD_CHARGE.rule;
                if (s.wave.entries.some(enemy => enemy.kind === NANLOU_BOSS.kind)) s.night.nanlouBossRules = NANLOU_BOSS.rule;
                if (s.wave.entries.some(enemy => enemy.kind === PRINCESS_BOSS.kind)) s.night.princessBossRules = PRINCESS_BOSS.rule;
                if (s.wave.entries.some(enemy => enemy.kind === STUMP_BOSS.kind)) s.night.stumpBossRules = STUMP_BOSS.rule;
                if (s.wave.entries.some(enemy => enemy.kind === FLOATFACE_BOSS.kind)) s.night.floatfaceBossRules = FLOATFACE_BOSS.rule;
                if (s.wave.entries.some(enemy => enemy.kind === TRACTOR_BOSS.kind)) s.night.tractorBossRules = TRACTOR_BOSS.rule;
            }
            if (heroes.includes(HERO.actorId)) s.night.zhizhuoWhirl = ZHIZHUO_WHIRL.rules;
            if (heroes.includes(SONGLEI.actorId)) s.night.songleiStrike = SONGLEI.singleStrike.rule;
            if (heroes.includes(ERBAI.actorId)) {
                s.night.erbaiAudience = ERBAI.audience.rule;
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
                    if (id === MAGUOCHENG.actorId) s.night.maguochengCombat = MAGUOCHENG.slam.rule;
                    if (id === MINGBO.actorId) s.night.mingboCoins = MINGBO.coins.rule;
                    if (id === MENGZHAOYI.actorId) s.night.mengzhaoyiTotem = MENGZHAOYI_TOTEM.placementRule;
                    if (id === XUCHAO.actorId) s.night.xuchao = {
                        rules: XUCHAO_RULES, summonDamage: xuchaoSummonAttackAt(level, s.wave.rhythm), arrival: XUCHAO_FIELD_SUMMON
                    };
                }
            }
            if (s.rewardDie !== undefined) {
                s.night.rewardDie = s.rewardDie;
                delete s.rewardDie;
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
            if (s.tactics.extraSlots) s.night.extraSlots = s.tactics.extraSlots.slice();
            const patrolMode = selectedPatrolMode(s);
            s.night.patrolSkillStars = patrolMode ? patrolSkillStars(s, patrolMode) : 0;
            if (patrolMode && s.night.patrolSkillStars > 0) {
                s.night.patrolSquad = true;
                s.night.patrolMode = patrolMode;
                if (s.night.patrolMode === PATROL_MODE.spin) {
                    s.night.patrolSpin = true;
                    s.night.patrolSpinEntry = PATROL_SPIN_FAST_TWIN;
                }
            }
            if (s.night.patrolSpin && s.patrol.rationReady) {
                s.night.patrolRation = true;
                delete s.patrol.rationReady;
            }
            if (s.night.patrolSpin && s.patrol.radiusReady) {
                s.night.patrolWideImpact = true;
                delete s.patrol.radiusReady;
            }
            s.phase = "NIGHT";
            break;
        }
        default:
            requireRule(false, "当前操作已停用");
    }
    if (s.openingGuide && !s.openingGuide.complete && !s.heroCards?.starter &&
        selectedHeroes(s).length > 0 && selectedPatrolMode(s) && s.tactics.equipped) s.openingGuide.complete = true;
    if ((c.type === "JOB" && c.job === "SEWING" && !c.replace) || c.type === "BIRTH" || c.type === "BUILD")
        autoAssignJobs(s);
    if (c.type === "TOWER")
        autoAssignOperators(s);
}
function choose(s: GameState, value: string) {
    const q = s.choices[0];
    requireRule(value === "accept" || value === "decline", "旅人选项无效");
    if (value === "accept") {
        requireRule(s.people.length < capacity(s), "民居已满，可以谢绝旅人");
        s.people.push(q.person);
        q.person.traits.forEach(t => remember(s, t));
    }
    s.choices.shift();
}
