import { ERJIE } from "../config/ErjieHeroConfig";
import { validEndless } from "../game/Endless";
import { validPatient } from "../game/Clinic";
import { CLINIC } from "../config/ClinicConfig";
import { SIBEIER } from "../config/SibeierHeroConfig";
import { BBQ } from "../game/Barbecue";
import { hasPermitPair } from "../game/Tactics";
import { reinforcementForNight } from "../game/HeroTeam";
import { XUCHAO_CALL, PAGER, REWIND, PERMIT } from "../config/ShopConfig";
import { AIRDROP, isAirdropRule } from "../config/AirdropConfig";
import { MAGUOCHENG, MAGUOCHENG_SLAM_RULES } from "../config/MaguochengHeroConfig";
import { CAODAZHUANG } from "../config/CaodazhuangHeroConfig";
import { HANDA } from "../config/HandaHeroConfig";
import { MENGZHAOYI, validMengzhaoyiTotemRule } from "../config/MengzhaoyiHeroConfig";
import { BATTLE_LOOT, battleLootItem, isBattleLootRule } from "../config/BattleLootConfig";
import { XUYONG_EXPRESS } from "../config/XuyongExpressConfig";
import { CHICKEN_STREAK } from "../config/ChickenStreakConfig";
import { isMingboCoinRule, MINGBO } from "../config/MingboHeroConfig";
import { ZHOUBO, ZHOUBO_DEMON_RULES } from "../config/ZhouboHeroConfig";
import { LONGLONG, LONGLONG_DANCE_RULES } from "../config/LonglongHeroConfig";
import { SPRING_ROAD_V2 } from "../config/SpringRoadConfig";
import { SIX_TOWER_PADS, STRAIGHT_PADS, STRAIGHT_ROAD_V6 } from "../config/StraightRoadConfig";
import { isSixTowerRoad, isStraightRoad, roadFor } from "../game/BattleRoad";
import { BATTLE_LIGHTING } from "../game/EnemySeed";
import { ZHAIYI } from "../config/ZhaiyiHeroConfig";
import { XUCHAO, XUCHAO_FIELD_SUMMON, XUCHAO_PREVIOUS_RULES, XUCHAO_RULES, isXuchaoRules } from "../config/XuchaoHeroConfig";
import { NIGHT_PACE, PERCENT_COMBAT_RULES, POPULATION, isPercentCombatRules } from "../config/RuleConfig";
import { GOUBULI, BUTTON_RABBIT_KIND, ENDLESS_ENEMY_HEALTH, FLOATFACE_BOSS, LIZARD_CHARGE, NANLOU_BOSS, PRINCESS_BOSS, REDUCED_ENEMY_MOVEMENT, BAMBOO_COPTER, SNAIL_TAUNT, STUMP_BOSS, TRACTOR_BOSS } from "../config/EnemyConfig";
import { ERBAI, ERBAI_COMBAT } from "../config/ErbaiHeroConfig";
import { ERNAN } from "../config/ErnanHeroConfig";
import { HERO_BALANCE, ZHAO, ZHAO_RETURN, ZHAO_SLOW_RETURN, ZHAO_OUTLET_RETURN } from "../config/ZhaoHeroConfig";
import { PATROL, PATROL_MODE, isPatrolSpinEntry } from "../config/PatrolConfig";
import { SLOWER_HERO_SORTIE, SONGLEI } from "../config/HeroConfig";
import { HERO_FIELD, HERO_TEAM, HERO_TRAINING, continuousHeroField, tacticalHeroField, usesTeamForecasts } from "../config/HeroTeamConfig";
import { DELIVERY_EXPRESS, DELIVERY_GATE_ENTRY, DELIVERY_HERO, DELIVERY_PATROL_HUNT, DELIVERY_ROADSIDE_PARKING, DELIVERY_ROAD_CENTER_PARKING } from "../config/DeliveryHeroConfig";
import { patrolDamageSafe, patrolSpinStats } from "../game/PatrolRules";
import { validDailyTaskDay } from "../game/DailyTaskState";
import { ENEMIES, RULE, TOWERS } from "../game/GameConfig";
import { GameState, ownsTowerAmmo } from "../game/GameState";
import { AGE_COUNT, populationCounts } from "../game/Population";
import { HERO_CARDS } from "../config/HeroCardConfig";
import { cappedZhizhuoWhirl, HERO, HERO_UNIFIED_WALK, ZHIZHUO_WHIRL } from "../config/HeroConfig";
import { HERO_SKILL_RULES, isHeroSkillRules } from "../config/HeroSkillConfig";
import { CARD_DRAW, PAID_OPENING_DRAW, PATROL_SKILL_CARDS } from "../config/CardDrawConfig";
import { isTacticCard, type CardBatch } from "../game/CardDraw";
import { patrolSkillStars } from "../game/PatrolSkills";
import { heroCardId, heroCardPool } from "../game/HeroCollection";
import { heroAttackAt, heroAvailable, heroLevelForNight, validHeroTeam } from "../game/HeroTeam";
import { gateCapacity, levelPower, residentialCost } from "../game/Growth";
import { validGiftDate } from "../game/DailyRation";
import { LAOHU521 } from "../config/Laohu521Config";
import { isLaohuJackpot } from "../game/Laohu521";
import { capacity } from "../game/VillageQueries";
import { AMMO_SUPPLY, isPaidAmmo, PAID_AMMO, TOWER_AMMO_HIT_BONUS, WAVE_PROGRESSION, WAVE, WAVE_RHYTHM, usesBalancedCombat, isStraightNight, usesSustainedCombat } from "../config/DefenseConfig";
import { SPECIAL, SPECIAL_IDS, SPECIAL_NIGHTS } from "../config/SpecialNightConfig";
import { BOSS_INTERVAL_NIGHTS } from "../config/EnemyConfig";
import { specialEntries } from "../game/SpecialWave";
import { waveDifficulty } from "../game/WaveDifficulty";
import { DEFAULT_TACTIC, LAOTANER, TACTICS, TACTIC_SLOTS } from "../config/TacticConfig";
/** 与生成器共用预算配置；覆盖一年末、累计跨年加成及最高挑战档，调难度后不会误拒合法存档。 */
const MAX_ENEMY_COST = Math.max(...Object.values(ENEMIES).map(e => e.cost));
function check(v: unknown, message = "存档数据不完整"): asserts v { if (!v) throw new Error(message); }
const int = (v: unknown, low = 0, high = Number.MAX_SAFE_INTEGER) => Number.isSafeInteger(v) && (v as number) >= low && (v as number) <= high;
const text = (v: unknown) => typeof v === "string" && v.length > 0 && v.length <= 80;
const ids = (v: unknown, max: number) => Array.isArray(v) && v.length <= max && v.every(text) && new Set(v).size === v.length;
const own = (v: unknown, table: object) => typeof v === "string" && Object.prototype.hasOwnProperty.call(table, v);
function validCardBatch(batch: CardBatch, validId: (id: unknown) => boolean, starterRewards: Readonly<Record<string, number>>, showNew = false) {
    if (!batch || !int(batch.serial, 1) || !CARD_DRAW.sizes.includes(batch.size) || typeof batch.starter !== "boolean" ||
        !Array.isArray(batch.entries) || !batch.entries.length ||
        batch.entries.length > (batch.starter ? Object.keys(starterRewards).length : batch.size)) return false;
    const entries = new Set<string>();
    let total = 0;
    for (const card of batch.entries) {
        if (!card || !validId(card.id) || entries.has(card.id) ||
            (batch.starter ? !int(card.count, 1) || card.count !== starterRewards[card.id] : !int(card.count, 1, batch.size)) ||
            (card.learned !== undefined && (!showNew || card.learned !== true))) return false;
        entries.add(card.id);
        total += card.count;
    }
    return batch.starter ? batch.size === CARD_DRAW.single : total === batch.size;
}

function validateHeroCollection(s: GameState) {
    const box = s.heroCards;
    const record = (v: unknown) => v && typeof v === "object" && !Array.isArray(v);
    const message = "英雄卡与寿命存档无效";
    check(box && typeof box.starter === "boolean" && int(box.rng, 0, 0xffffffff) &&
        int(box.wishMisses, 0, HERO_CARDS.wishPity - 1) &&
        (box.wish === undefined ? box.wishMisses === 0 : heroCardPool(s.completed).some(h => h.actorId === box.wish)) &&
        record(box.cards) && record(box.living) && record(box.generations) &&
        !("history" in box || "misses" in box || "lastDraw" in box || "lastBatch" in box) &&
        s.selectedHero === undefined && s.heroLevels === undefined &&
        validHeroTeam(s, s.selectedHeroes), message);
    check(Object.entries(box.cards).every(([id, count]) => heroCardId(id) && int(count)), message);
    check(Object.entries(box.generations).every(([id, generation]) => heroCardId(id) && int(generation, 1)), message);
    const untried = box.untried;
    check(untried === undefined || Array.isArray(untried) && new Set(untried).size === untried.length &&
        untried.every(id => heroCardId(id) && int(box.generations[id], 1)), message);
    check(Object.entries(box.living).every(([id, life]) => heroCardId(id) && life &&
        life.generation === box.generations[id] && int(life.generation, 1) && int(life.stars, 1) &&
        int(heroAttackAt(id, life.stars), 1) && int(life.years, 1) && int(life.lived, 0, s.completed + s.defeats)), message);
}

/** 载入即验证业务引用；损坏内容不自动补值、不自动清档。 */
export function validateState(s: GameState) {
    check(s && int(s.run, 1) && int(s.day, 1) && int(s.completed) && s.day === s.completed + 1);
    check(int(s.defeats) && Number.isSafeInteger(s.completed + s.defeats), "正式守村场次无效");
    if (s.bbq !== undefined) check(s.bbq && typeof s.bbq.retry === "boolean" && s.completed >= BBQ.interval &&
        s.completed % BBQ.interval === 0 && (s.phase === "DAY" || s.phase === "DAWN" ||
            s.phase === "NIGHT" && s.wave?.special !== undefined), "吃腰子邀请无效");
    if (s.clinic !== undefined) {
        const day = s.clinic;
        check(day && s.completed >= CLINIC.unlockWaves && validGiftDate(day.date) &&
            int(day.issued, 1, CLINIC.dailyLimit) && int(day.remaining, 0, day.issued) &&
            (day.patient === undefined || validPatient(day.patient)), "诊所接诊记录无效");
    }
    const streak = s.chickenStreak;
    if (streak !== undefined) {
        check(streak && s.completed >= CHICKEN_STREAK.unlockWaves &&
            int(streak.target, CHICKEN_STREAK.minimumTarget, CHICKEN_STREAK.maximumTarget) &&
            int(streak.wins, 0, Math.min(streak.target, s.completed - CHICKEN_STREAK.unlockWaves)) &&
            int(streak.shown, 0, streak.wins) &&
            (streak.failed === undefined || streak.failed === true && streak.wins < streak.target && s.phase === "DAY"), "鸡头连胜存档无效");
    }
    const laohu = s.laohu521;
    if (laohu !== undefined) {
        check(laohu && Array.isArray(laohu.reels) && laohu.reels.length === 3 &&
            [...laohu.reels].every(symbol => LAOHU521.symbols.includes(symbol)), "521存档无效");
        check(laohu.kind === "paid" && int(laohu.serial, 1) &&
            (laohu.rewardRule === LAOHU521.previousRewardRule && !("cardCount" in laohu) ||
                (laohu.rewardRule === LAOHU521.triplesCardRule || laohu.rewardRule === LAOHU521.rewardRule) &&
                (laohu.cardCount === 0 || laohu.cardCount === LAOHU521.bonus.count && isLaohuJackpot(laohu.reels))), "521存档无效");
    }
    check(s.deliveryUnlocked === undefined || (s.deliveryUnlocked === true && s.completed >= DELIVERY_HERO.recruitment.waves), "外卖大王招募状态无效");
    check(s.songLeiUnlocked === undefined || (s.songLeiUnlocked === true && s.completed >= SONGLEI.recruitment.waves), "宋磊招募状态无效");
    check(s.zhaoUnlocked === undefined || (s.zhaoUnlocked === true && s.completed >= ZHAO.recruitment.waves), "赵靓招募状态无效");
    check(s.zhaiyiUnlocked === undefined || (s.zhaiyiUnlocked === true && s.completed >= ZHAIYI.recruitment.waves), "翟毅招募状态无效");
    check(s.erbaiUnlocked === undefined || (s.erbaiUnlocked === true && s.completed >= ERBAI.recruitment.waves), "二百招募状态无效");
    check(s.ernanUnlocked === undefined || (s.ernanUnlocked === true && s.completed >= ERNAN.recruitment.waves), "二楠招募状态无效");
    if (s.heroCards !== undefined) validateHeroCollection(s);
    check(s.selectedHero === undefined || heroAvailable(s, s.selectedHero), "出战英雄无效");
    check(s.selectedHeroes === undefined || s.selectedHero === undefined && validHeroTeam(s, s.selectedHeroes), "出战名单无效");
    if (s.heroLevels !== undefined) {
        const levels = s.heroLevels;
        check(levels && typeof levels === "object" && !Array.isArray(levels) &&
            Object.entries(levels).every(([id, level]) => heroAvailable(s, id) && int(level, HERO_TRAINING.initialLevel + 1) &&
                int(heroAttackAt(id, level), 1)), "英雄等级存档无效");
    }
    check(["DAY", "NIGHT", "DAWN"].includes(s.phase));
    check(s.tactics && ids(s.tactics.learned, TACTICS.length) && s.tactics.learned.every(isTacticCard) &&
        (s.tactics.equipped === null ? s.openingGuide !== undefined : s.tactics.learned.includes(s.tactics.equipped)), "战技存档无效");
    if (s.openingGuide !== undefined) {
        check(s.openingGuide && (s.openingGuide.firstDraw === undefined || s.openingGuide.firstDraw === PAID_OPENING_DRAW) &&
            (s.openingGuide.complete === undefined || s.openingGuide.complete === true) &&
            !!s.heroCards && (!s.openingGuide.complete || !s.heroCards.starter), "开村引导存档无效");
    }
    const extra = s.tactics.extraSlots;
    if (extra !== undefined) {
        check(Array.isArray(extra) && extra.length <= TACTIC_SLOTS.length && extra.every(id => id === null || s.tactics.learned.includes(id)), "战技槽存档无效");
        const carried = [s.tactics.equipped, ...extra.filter(id => id !== null)];
        check(new Set(carried).size === carried.length, "战技槽重复携带");
    }
    check(int(s.gateLevel, 1) && int(gateCapacity(s), RULE.gateMax));
    check(int(s.coins) && int(s.gate, 1, gateCapacity(s)));
    if (s.battleLoot !== undefined) {
        const inventory = s.battleLoot;
        check(inventory && typeof inventory === "object" && !Array.isArray(inventory) &&
            Object.entries(inventory).every(([id, count]) => !!battleLootItem(id) && int(count, 1)) &&
            Number.isSafeInteger(Object.values(inventory).reduce((sum, count) => sum + count, 0) * BATTLE_LOOT.saleCoins),
            "战斗杂物库存无效");
    }
    if (s.xuyongExpress !== undefined) {
        const express = s.xuyongExpress;
        check(express && s.completed >= XUYONG_EXPRESS.unlockWaves && int(express.orders) &&
            int(express.delivered, 0, XUYONG_EXPRESS.ordersPerBonus), "宅急送进度无效");
    }
    check(int(s.houses, 1) && int(capacity(s), 1) && int(residentialCost(s.houses).coins, 1) && s.tier === RULE.maxTier);
    check(!("wood" in s || "food" in s || "farm" in s || "logging" in s), "存档仍包含已停用的粮木字段");
    check(!("history" in s) && !("favorites" in s));
    const population = s.population;
    check(population && Array.isArray(population.ages) &&
        population.ages.length === AGE_COUNT && [...population.ages].every(count => int(count)) &&
        int(population.credit, 0, POPULATION.birthThreshold - 1) && int(population.pending), "村民年龄或劳作记录无效");
    const { workers, total, production, expense } = populationCounts(s);
    check(int(total, 0, capacity(s)), "村民人数超过住房容量");
    check(int(production) && int(expense), "村民收支超出安全范围");
    // 完成一次胜利即可关闭面板，余款可以留到以后领取。不能依据余额反推是否需要展示。
    const notice = population.notice;
    if (notice !== undefined) check(notice && (s.phase === "DAY" || s.phase === "DAWN") &&
        notice.day === s.completed && s.completed > 0 && int(notice.amount, 0, population.pending), "村民结算提示无效");
    check(s.towerLayout === undefined || s.towerLayout === STRAIGHT_ROAD_V6, "村庄塔位版本无效");
    check(Array.isArray(s.towers) && s.towers.length === (s.towerLayout ? SIX_TOWER_PADS.length : STRAIGHT_PADS.length));
    check(s.ammoLevels && Object.keys(TOWERS).every(k => (k === "PIERCE" || k === "PEA" || k === "STARFRUIT" || k === "POPCORN") && s.ammoLevels[k] === undefined ||
        int(s.ammoLevels[k as keyof typeof TOWERS], 1)), "弹药等级无效");
    const supply = s.ammoSupply;
    // 上市前仅有原三种库存键。杨桃和爆米花从补给开始记场次，存档没有买断赠送路径。
    if (supply !== undefined) check(supply && Object.keys(supply).every(kind => PAID_AMMO.some(ammo => ammo === kind)) &&
        PAID_AMMO.every(kind => kind === "STARFRUIT" || kind === "POPCORN" ||
            int(supply[kind], 0, AMMO_SUPPLY.legacy) && (supply[kind] === 0 || ownsTowerAmmo(s, kind))), "弹药场次无效");
    check(ownsTowerAmmo(s, "POPCORN") ? int(supply?.POPCORN, 0, AMMO_SUPPLY.pack) :
        supply?.POPCORN === undefined || supply.POPCORN === 0, "爆米花弹场次无效");
    check(ownsTowerAmmo(s, "STARFRUIT") ? int(supply?.STARFRUIT, 0, AMMO_SUPPLY.pack) :
        supply?.STARFRUIT === undefined || supply.STARFRUIT === 0, "杨桃弹场次无效");
    check(s.iceAmmoUnlocked === undefined || s.iceAmmoUnlocked === true, "秋葵弹解锁数据无效");
    for (const t of s.towers) {
        check(t.kind === null ? t.level === 0 : own(t.kind, TOWERS) && int(t.level, 1) && Number.isSafeInteger(Math.ceil(levelPower(t.level) * TOWERS[t.kind].damage)));
        if (t.kind === "SLOW") check(s.iceAmmoUnlocked === true, "未解锁秋葵弹");
        if (t.kind === "PIERCE") check(s.ammoLevels.PIERCE !== undefined, "未解锁春笋弹");
        if (t.kind === "PEA") check(s.ammoLevels.PEA !== undefined, "未解锁豌豆弹");
        if (t.kind === "POPCORN") check(ownsTowerAmmo(s, "POPCORN"), "未解锁爆米花弹");
        if (t.kind === "STARFRUIT") check(ownsTowerAmmo(s, "STARFRUIT"), "未解锁杨桃弹");
    }
    const { patrol } = s;
    check(patrol && int(patrol.level, PATROL.startLevel) &&
        int(patrolSpinStats(patrol.level, s.wave?.rhythm).damage, 1), "淡紫儿训练数据无效");
    check(patrol.mode === undefined || patrol.mode === PATROL_MODE.spin, "淡紫儿打法无效");
    const skillBox = patrol.skillCards, skillMessage = "淡紫儿技能卡存档无效";
    if (skillBox !== undefined) {
        check(skillBox && typeof skillBox.starter === "boolean" && typeof skillBox.firstPaid === "boolean" &&
            !("rng" in skillBox || "lastDraw" in skillBox) &&
            skillBox.skills && typeof skillBox.skills === "object" && !Array.isArray(skillBox.skills), skillMessage);
        check(Object.entries(skillBox.skills).every(([id, skill]) => id === PATROL_MODE.spin && skill &&
            int(skill.stars, PATROL_SKILL_CARDS.initialStars) && int(skill.cards) &&
            patrolDamageSafe(s, PATROL_MODE.spin, skill.stars)), skillMessage);
        check(patrol.mode === undefined ? !Object.keys(skillBox.skills).length : !!skillBox.skills[patrol.mode], skillMessage);
    }
    if (s.lastCardDraw !== undefined) {
        const batch = s.lastCardDraw, heroes = s.heroCards;
        check(heroes && validCardBatch(batch, id => heroCardId(id) || id === PATROL_MODE.spin || isTacticCard(id),
            { [HERO.actorId]: HERO_CARDS.recruitCards, [PATROL_MODE.spin]: CARD_DRAW.single, [DEFAULT_TACTIC]: CARD_DRAW.single }, true) &&
            (!batch.starter || !heroes.starter && !skillBox?.starter) &&
            batch.entries.every(card => heroCardId(card.id) || (card.id === PATROL_MODE.spin
                ? !!skillBox?.skills[card.id] : s.tactics.learned.includes(card.id))), "商城抽卡回执无效");
    }
    // 旋转出战时，已备道具与当夜快照同笔提交。
    check(s.handaNightReady === undefined || s.handaNightReady === true &&
        (s.phase === "DAY" || s.phase === "NIGHT" && s.night?.mapLighting === BATTLE_LIGHTING.night), "韩达夜景状态无效");
    check(s.reservedSpecial === undefined || SPECIAL_IDS.includes(s.reservedSpecial), "引怪香预约无效");
    // 同波正式防守即使随后失守，最后一次附加关仍记录在当日。
    const afterChallenge = (s.phase === "DAY" || s.phase === "NIGHT") && s.wave && !s.wave.special;
    check(s.lastSpecialDay === undefined || int(s.lastSpecialDay, SPECIAL.first, afterChallenge ? s.day : s.completed) &&
        s.lastSpecialDay % BOSS_INTERVAL_NIGHTS !== 0, "特殊守村间隔记录无效");
    if (s.phase === "DAY" || s.phase === "NIGHT") {
        const w = s.wave;
        check(w && w.tier === s.tier && ["NONE", "FAST", "STURDY", "GROUP"].includes(w.affix) && Array.isArray(w.entries) && w.entries.length > 0);
        check(w.rhythm === undefined || Object.values(WAVE_RHYTHM).includes(w.rhythm), "波次难度规则无效");
        const plan = w.rhythm === undefined ? null : waveDifficulty(s.day, w.rhythm);
        // 白天升级会保留此前已排的来敌；早期新版计划更短，旧队列仍需通过合法性检查。
        const count = usesBalancedCombat(w.rhythm)
            ? Math.max(RULE.planCap, waveDifficulty(s.day, WAVE_RHYTHM.increasedHealth).count, plan!.count)
            : plan?.count ?? RULE.planCap;
        let lastAllowedTick = plan?.spawnTicks ?? WAVE.spawnWindowTicks.maximum;
        if (w.special !== undefined) {
            const spec = w.special;
            check(spec && spec.rule === SPECIAL.rule && SPECIAL_IDS.includes(spec.id) && int(spec.seed, 0, 0xffffffff) &&
                (spec.ordinarySeed === undefined || int(spec.ordinarySeed, 0, 0xffffffff)) &&
                w.rhythm === WAVE_RHYTHM.cardTuned && w.affix === "NONE" && s.day >= SPECIAL_NIGHTS[spec.id].first &&
                s.day % BOSS_INTERVAL_NIGHTS !== 0 && (s.lastSpecialDay === undefined || s.day - s.lastSpecialDay >= SPECIAL.gap), "特殊守村规则无效");
            const expected = specialEntries(s.day, spec, plan!);
            check(w.entries.length === expected.length && w.entries.every((e, i) => e.kind === expected[i].kind &&
                e.appearanceSeed === expected[i].appearanceSeed && e.tick === expected[i].tick), "特殊守村队列无效");
            lastAllowedTick = expected[expected.length - 1].tick;
        } else check(w.entries.length <= count && int(w.budget, 1, count * MAX_ENEMY_COST));
        const healthBand = s.day >= WAVE.ordinaryHealthStageDay ? 1 : 0;
        check(plan ? w.ordinaryHealthPercent === WAVE_PROGRESSION.ordinaryHealthPercent :
            w.ordinaryHealthPercent === WAVE.ordinaryHealth[healthBand] || w.ordinaryHealthPercent === WAVE.legacyOrdinaryHealth[healthBand], "波次生命倍率不合法");
        let last = 0, budget = 0;
        for (const e of w.entries) { check(e.kind !== BUTTON_RABBIT_KIND && own(e.kind, ENEMIES) && int(e.tick, last, lastAllowedTick) && int(e.appearanceSeed, 0, 0xffffffff) && ENEMIES[e.kind].unlock <= s.day); last = e.tick; budget += ENEMIES[e.kind].cost; }
        const steamers = w.entries.filter(e => e.kind === GOUBULI.kind).length;
        if (steamers) check(!w.special && s.day % BOSS_INTERVAL_NIGHTS !== 0 &&
            !w.entries.some(e => ENEMIES[e.kind].boss) &&
            steamers <= [...GOUBULI.bands].reverse().find(b => s.day >= b.from)!.max, "包子怪编队无效");
        check(budget === w.budget);
    } else check(s.wave === null);
    if (s.phase === "NIGHT") {
        check(s.night && s.night.tactic === s.tactics.equipped, "本场战技快照不一致");
        const spent = s.night.ammoSpent;
        if (spent !== undefined) check(supply && Array.isArray(spent) && new Set(spent).size === spent.length &&
            spent.every(kind => isPaidAmmo(kind) && ownsTowerAmmo(s, kind) && s.towers.some(tower => tower.kind === kind)), "本场弹药扣次无效");
        check(s.night.mapLighting === undefined || s.night.mapLighting === BATTLE_LIGHTING.day || s.night.mapLighting === BATTLE_LIGHTING.night,
            "本场地图光照无效");
        check(s.night.lootRules === undefined || isBattleLootRule(s.night.lootRules), "战斗杂物掉落规则无效");
        check(s.night.expressDropRule === undefined || s.night.expressDropRule === XUYONG_EXPRESS.dropRule &&
            s.completed >= XUYONG_EXPRESS.unlockWaves, "宅急送掉落规则无效");
        check(s.night.ammoHitBonusRules === undefined || s.night.ammoHitBonusRules === TOWER_AMMO_HIT_BONUS.rule, "石炮塔附伤快照无效");
        check(s.night.airdropRule === undefined || (isAirdropRule(s.night.airdropRule) &&
            s.completed >= AIRDROP.unlockWaves && !!(s.night.activeHero || s.night.activeHeroes?.length)), "空投快照无效");
        const carriedItem = s.night.battleItem;
        check(carriedItem === undefined || ((carriedItem?.id === XUCHAO_CALL.id && s.completed >= XUCHAO_CALL.unlockWaves &&
                carriedItem.reinforcement === reinforcementForNight(s) ||
            carriedItem?.id === PAGER.id && s.night.airdropRule === AIRDROP.rule ||
            carriedItem?.id === REWIND.id && s.completed >= REWIND.unlockWaves ||
            carriedItem?.id === PERMIT.id && s.completed >= PERMIT.unlockWaves && hasPermitPair(s)) &&
            (carriedItem.id === XUCHAO_CALL.id || carriedItem.reinforcement === undefined) &&
            int(carriedItem.stock, 1) && Number.isSafeInteger(carriedItem.stock)), "战斗道具携带记录无效");
        check(s.night.bambooRule === undefined || (s.night.bambooRule === BAMBOO_COPTER.rule &&
            s.day >= BAMBOO_COPTER.firstWave && !s.wave.special), "竹蜻蜓快照无效");
        check(s.night.snailTauntRules === undefined || s.night.snailTauntRules === SNAIL_TAUNT.rule, "田螺嘲讽快照无效");
        check(s.night.paceRules === undefined || s.night.paceRules === NIGHT_PACE.rules, "本场守村节拍无效");
        check(s.night.combatRules === undefined || isPercentCombatRules(s.night.combatRules) &&
            s.night.paceRules === NIGHT_PACE.rules && s.wave!.rhythm === WAVE_RHYTHM.cardTuned, "本场战斗规则无效");
        check(s.night.enemyHealthGrowth === undefined ||
            (s.wave!.rhythm === WAVE_RHYTHM.cardTuned && s.night.enemyHealthGrowth === ENDLESS_ENEMY_HEALTH.rule), "本场敌人生命成长规则无效");
        check(s.night.enemyMovementRules === undefined || s.night.enemyMovementRules === REDUCED_ENEMY_MOVEMENT.rule &&
            s.night.combatRules === PERCENT_COMBAT_RULES, "本场敌人移速快照无效");
        check(s.night.dungRollRules === undefined || s.night.dungRollRules === LAOTANER.scatter.rule &&
            s.night.paceRules === NIGHT_PACE.rules, "粪球出击规则无效");
        check(s.night.lizardChargeRules === undefined || s.night.lizardChargeRules === LIZARD_CHARGE.rule &&
            s.night.enemyMovementRules === REDUCED_ENEMY_MOVEMENT.rule, "本场撞头芋冲锋快照无效");
        check(s.night.nanlouBossRules === undefined || s.night.nanlouBossRules === NANLOU_BOSS.rule &&
            s.night.enemyMovementRules === REDUCED_ENEMY_MOVEMENT.rule && s.wave!.entries.some(enemy => enemy.kind === NANLOU_BOSS.kind), "本场南楼大叔快照无效");
        check(s.night.princessBossRules === undefined || s.night.princessBossRules === PRINCESS_BOSS.rule &&
            s.wave!.rhythm === WAVE_RHYTHM.cardTuned && s.night.enemyMovementRules === REDUCED_ENEMY_MOVEMENT.rule &&
            (!s.night.activeHero && !s.night.activeHeroes?.length || s.night.heroFieldRules === HERO_FIELD.skillTacticsRules) &&
            s.wave!.entries.some(enemy => enemy.kind === PRINCESS_BOSS.kind), "本场滨湖大耍快照无效");
        check(s.night.stumpBossRules === undefined || s.night.stumpBossRules === STUMP_BOSS.rule &&
            s.wave!.rhythm === WAVE_RHYTHM.cardTuned && s.night.enemyMovementRules === REDUCED_ENEMY_MOVEMENT.rule &&
            s.wave!.entries.some(enemy => enemy.kind === STUMP_BOSS.kind), "本场泥根桩快照无效");
        check(s.night.floatfaceBossRules === undefined || s.night.floatfaceBossRules === FLOATFACE_BOSS.rule &&
            s.wave!.rhythm === WAVE_RHYTHM.cardTuned && s.night.enemyMovementRules === REDUCED_ENEMY_MOVEMENT.rule &&
            (!s.night.activeHero && !s.night.activeHeroes?.length || s.night.heroFieldRules === HERO_FIELD.skillTacticsRules) &&
            s.wave!.entries.some(enemy => enemy.kind === FLOATFACE_BOSS.kind), "本场歪门脸快照无效");
        check(s.night.tractorBossRules === undefined || s.night.tractorBossRules === TRACTOR_BOSS.rule &&
            s.wave!.rhythm === WAVE_RHYTHM.cardTuned && s.night.enemyMovementRules === REDUCED_ENEMY_MOVEMENT.rule &&
            s.wave!.entries.some(enemy => enemy.kind === TRACTOR_BOSS.kind), "本场突突老田快照无效");
        if (s.night.activeHero !== undefined)
            check(heroAvailable(s, s.night.activeHero) && s.night.heroSortie === undefined && s.night.deliveryHero === undefined, "本场出战英雄快照无效");
        if (s.night.activeHeroes !== undefined || s.night.heroTeamRules !== undefined) {
            check(s.night.heroTeamRules === HERO_TEAM.rules && validHeroTeam(s, s.night.activeHeroes, 2) && s.night.activeHero === undefined &&
                s.night.heroSortie === undefined && s.night.deliveryHero === undefined && s.night.heroBalance === HERO_BALANCE, "本场出战名单快照无效");
            if (s.night.activeHeroes.includes(DELIVERY_HERO.actorId))
                check(s.night.deliveryPatrol === DELIVERY_PATROL_HUNT, "本场大王巡路快照无效");
            if (s.night.activeHeroes.includes(ZHAO.actorId))
                check(s.night.zhaoReturn === ZHAO_OUTLET_RETURN, "本场赵靓回抛快照无效");
        }
        check(s.night.heroFieldRules === undefined || !!(s.night.activeHero || s.night.activeHeroes) &&
            (s.night.heroFieldRules === HERO_FIELD.rules && s.wave!.rhythm === WAVE_RHYTHM.wallApproach ||
             s.night.heroFieldRules === HERO_FIELD.stableRules &&
                (s.wave!.rhythm === WAVE_RHYTHM.slowSiege || s.wave!.rhythm === WAVE_RHYTHM.sustainedCombat) ||
             continuousHeroField(s.night.heroFieldRules) && usesSustainedCombat(s.wave!.rhythm)), "本场场上调度快照无效");
        check(s.night.heroMovementRules === undefined || s.night.heroMovementRules === HERO_UNIFIED_WALK &&
            s.night.heroFieldRules === HERO_FIELD.skillTacticsRules && s.night.paceRules === NIGHT_PACE.rules, "本场英雄移速快照无效");
        check(s.night.heroDecisionRules === undefined ||
            (usesTeamForecasts(s.night.heroDecisionRules) || s.night.heroDecisionRules === HERO_FIELD.initialDecisionRules) &&
            !!(s.night.activeHero || s.night.activeHeroes?.length) && s.night.heroRepositionRules === HERO_FIELD.repositionRules,
            "本场英雄协同决策快照无效");
        check(s.night.heroRepositionRules === undefined || s.night.heroRepositionRules === HERO_FIELD.repositionRules &&
            s.night.heroMovementRules === HERO_UNIFIED_WALK && s.night.heroFieldRules === HERO_FIELD.skillTacticsRules,
            "本场远程换位快照无效");
        const road = roadFor(s.night.roadVersion), straight = isStraightRoad(road);
        check(s.night.roadVersion === undefined || s.night.roadVersion === SPRING_ROAD_V2 || straight, "本场道路快照无效");
        check(straight === isStraightNight(s.wave!.rhythm), "本场道路与节奏版本不一致");
        if (straight) check(isSixTowerRoad(road) === (s.towerLayout === STRAIGHT_ROAD_V6), "本场塔位与村庄布局不一致");
        const heroes = s.night.activeHeroes ?? [s.night.activeHero];
        check(s.night.heroSkills === undefined || isHeroSkillRules(s.night.heroSkills) &&
            heroes.some(id => id !== undefined) && s.night.paceRules === NIGHT_PACE.rules &&
            (!heroes.includes(HERO.actorId) || s.night.zhizhuoWhirl === ZHIZHUO_WHIRL.wideRules ||
                cappedZhizhuoWhirl(s.night.zhizhuoWhirl)), "本场英雄技能快照无效");
        check(s.night.zhizhuoWhirl === undefined ||
            (s.night.zhizhuoWhirl === ZHIZHUO_WHIRL.legacyRules || s.night.zhizhuoWhirl === ZHIZHUO_WHIRL.wideRules ||
                cappedZhizhuoWhirl(s.night.zhizhuoWhirl)) &&
            heroes.includes(HERO.actorId) && s.night.paceRules === NIGHT_PACE.rules,
            "本场智卓旋风快照无效");
        check(s.night.songleiStrike === undefined || s.night.songleiStrike === SONGLEI.singleStrike.rule &&
            heroes.includes(SONGLEI.actorId) && s.night.heroSkills === HERO_SKILL_RULES, "本场宋磊出招快照无效");
        check(s.night.erbaiCombat === undefined || s.night.erbaiCombat === ERBAI_COMBAT.rule &&
            heroes.includes(ERBAI.actorId) && isHeroSkillRules(s.night.heroSkills) &&
            s.wave!.rhythm === WAVE_RHYTHM.cardTuned, "本场二百战斗快照无效");
        check(heroes.includes(LONGLONG.actorId)
            ? own(s.night.longlongDance, LONGLONG_DANCE_RULES) && tacticalHeroField(s.night.heroFieldRules) &&
                s.night.paceRules === NIGHT_PACE.rules && int(s.night.heroAttack?.[LONGLONG.actorId], 1)
            : s.night.longlongDance === undefined, "本场龙龙热舞快照无效");
        check(heroes.includes(ZHOUBO.actorId)
            ? own(s.night.zhouboDemon, ZHOUBO_DEMON_RULES) && s.night.heroFieldRules === HERO_FIELD.skillTacticsRules &&
                s.night.paceRules === NIGHT_PACE.rules && int(s.night.heroAttack?.[ZHOUBO.actorId], 1)
            : s.night.zhouboDemon === undefined, "本场周博变身快照无效");
        check(heroes.includes(ERJIE.actorId)
            ? (s.night.erjieCombat === ERJIE.rule || s.night.erjieCombat === ERJIE.legacy.rule) && s.night.heroFieldRules === HERO_FIELD.skillTacticsRules &&
                s.night.paceRules === NIGHT_PACE.rules && s.night.heroMovementRules === HERO_UNIFIED_WALK &&
                int(s.night.heroAttack?.[ERJIE.actorId], 1)
            : s.night.erjieCombat === undefined || carriedItem?.reinforcement === ERJIE.actorId && s.night.erjieCombat === ERJIE.rule, "本场二姐战斗快照无效");
        check(heroes.includes(MAGUOCHENG.actorId)
            ? own(s.night.maguochengCombat, MAGUOCHENG_SLAM_RULES) && s.night.heroFieldRules === HERO_FIELD.skillTacticsRules &&
                s.night.paceRules === NIGHT_PACE.rules && s.night.heroMovementRules === HERO_UNIFIED_WALK &&
                int(s.night.heroAttack?.[MAGUOCHENG.actorId], 1)
            : s.night.maguochengCombat === undefined || carriedItem?.reinforcement === MAGUOCHENG.actorId && s.night.maguochengCombat === MAGUOCHENG.slam.rule, "本场马国成战斗快照无效");
        check(heroes.includes(SIBEIER.actorId)
            ? s.night.sibeierPrayer === SIBEIER.rule && s.night.heroFieldRules === HERO_FIELD.skillTacticsRules &&
                s.night.heroMovementRules === HERO_UNIFIED_WALK && s.night.paceRules === NIGHT_PACE.rules &&
                int(s.night.heroAttack?.[SIBEIER.actorId], 1)
            : s.night.sibeierPrayer === undefined, "本场四辈儿祈祷快照无效");
        check(heroes.includes(CAODAZHUANG.actorId)
            ? (s.night.caodazhuangCombat === CAODAZHUANG.rule || s.night.caodazhuangCombat === CAODAZHUANG.legacy.rule) && s.night.heroFieldRules === HERO_FIELD.skillTacticsRules &&
                s.night.paceRules === NIGHT_PACE.rules && s.night.heroMovementRules === HERO_UNIFIED_WALK &&
                s.night.returnPoint?.coins === s.coins && int(s.night.heroAttack?.[CAODAZHUANG.actorId], 1)
            : s.night.caodazhuangCombat === undefined || carriedItem?.reinforcement === CAODAZHUANG.actorId && s.night.caodazhuangCombat === CAODAZHUANG.rule, "本场曹大壮腰爆快照无效");
        check(heroes.includes(MINGBO.actorId)
            ? isMingboCoinRule(s.night.mingboCoins) && s.night.heroFieldRules === HERO_FIELD.skillTacticsRules &&
                s.night.paceRules === NIGHT_PACE.rules && s.night.heroMovementRules === HERO_UNIFIED_WALK &&
                int(s.night.heroAttack?.[MINGBO.actorId], 1)
            : s.night.mingboCoins === undefined, "本场明波尔币快照无效");
        check(heroes.includes(HANDA.actorId)
            ? s.night.handa === HANDA.rule && s.night.mapLighting !== undefined && s.night.heroFieldRules === HERO_FIELD.skillTacticsRules &&
                s.night.paceRules === NIGHT_PACE.rules && s.night.heroMovementRules === HERO_UNIFIED_WALK && int(s.night.heroAttack?.[HANDA.actorId], 1)
            : s.night.handa === undefined, "本场韩达昼夜快照无效");
        check(heroes.includes(MENGZHAOYI.actorId)
            ? validMengzhaoyiTotemRule(s.night.mengzhaoyiTotem) && s.night.heroFieldRules === HERO_FIELD.skillTacticsRules &&
                s.night.paceRules === NIGHT_PACE.rules && s.night.heroMovementRules === HERO_UNIFIED_WALK &&
                int(s.night.heroAttack?.[MENGZHAOYI.actorId], 1)
            : s.night.mengzhaoyiTotem === undefined, "本场孟昭易图腾快照无效");
        const summon = s.night.xuchao;
        check(heroes.includes(XUCHAO.actorId)
            ? !!summon && isXuchaoRules(summon.rules) && int(summon.summonDamage, 1) &&
                (summon.arrival === undefined || summon.arrival === XUCHAO_FIELD_SUMMON &&
                    (summon.rules === XUCHAO_RULES || summon.rules === XUCHAO_PREVIOUS_RULES) && s.night.paceRules === NIGHT_PACE.rules) &&
                int(s.night.heroAttack?.[XUCHAO.actorId], 1) && continuousHeroField(s.night.heroFieldRules)
            : summon === undefined, `本场${XUCHAO.givenName}召唤规则快照无效`);
        const trained = heroes.filter(id => id !== undefined && heroLevelForNight(s, id) !== undefined);
        if (s.night.heroAttack !== undefined || trained.length) {
            const attack = s.night.heroAttack;
            check(attack && typeof attack === "object" && !Array.isArray(attack) &&
                Object.keys(attack).length === trained.length && trained.every(id => int(attack[id], 1)), "本场英雄攻击快照无效");
        }
        check(s.night.heroBalance === undefined || s.night.heroBalance === HERO_BALANCE, "英雄平衡快照无效");
        check(!heroes.includes(ZHAO.actorId) || s.night.heroBalance === HERO_BALANCE, "赵靓出战缺少规则标记");
        check(s.night.zhaoReturn === undefined ||
            (s.night.zhaoReturn === ZHAO_RETURN || s.night.zhaoReturn === ZHAO_SLOW_RETURN || s.night.zhaoReturn === ZHAO_OUTLET_RETURN) && heroes.includes(ZHAO.actorId), "赵靓回抛快照无效");
        if (s.night.deliveryPatrol !== undefined)
            check((s.night.deliveryPatrol === true || s.night.deliveryPatrol === DELIVERY_PATROL_HUNT) &&
                heroes.includes(DELIVERY_HERO.actorId), "本场大王巡路快照无效");
        check(s.night.deliveryExpress === undefined || s.night.deliveryExpress === DELIVERY_EXPRESS.rule &&
            heroes.includes(DELIVERY_HERO.actorId) && s.night.deliveryPatrol === DELIVERY_PATROL_HUNT &&
            s.night.combatRules === PERCENT_COMBAT_RULES && s.night.heroSkills === HERO_SKILL_RULES, "本场旭勇加急规则快照无效");
        check(s.night.deliveryRoadside === undefined ||
            (s.night.deliveryRoadside === DELIVERY_ROADSIDE_PARKING || s.night.deliveryRoadside === DELIVERY_ROAD_CENTER_PARKING) &&
            s.night.deliveryExpress === DELIVERY_EXPRESS.rule && s.night.heroFieldRules === HERO_FIELD.skillTacticsRules,
            "本场旭勇停车快照无效");
        check(s.night.deliveryGateEntry === undefined || s.night.deliveryGateEntry === DELIVERY_GATE_ENTRY &&
            s.night.deliveryRoadside === DELIVERY_ROAD_CENTER_PARKING, "本场旭勇出场快照无效");
        if (s.night.heroSortie !== undefined) check(s.night.heroSortie === true, "本场英雄快照无效");
        if (s.night.deliveryHero !== undefined) check(s.night.deliveryHero === true && s.deliveryUnlocked === true, "本场外卖大王快照无效");
        if (s.night.extendedHeroSortie !== undefined)
            check(s.night.extendedHeroSortie === true || s.night.extendedHeroSortie === SLOWER_HERO_SORTIE, "本场英雄出战快照无效");
        if (s.night.reinforcedEnemies !== undefined) check(s.night.reinforcedEnemies === true, "本场怪物强化快照无效");
        if (s.night.spreadEnemyFormation !== undefined) check(s.night.spreadEnemyFormation === true, "本场怪物阵型快照无效");
        const back = s.night.returnPoint;
        check(back && int(back.coins) && int(back.gate, 1, gateCapacity(s)) && !("wood" in back || "food" in back), "战前进度无效");
        check(back.dailyTasks === undefined || validDailyTaskDay(back.dailyTasks), "战前任务进度无效");
        const { reward, labor } = s.night;
        check(reward && int(reward.base) && int(reward.boss) && int(reward.total) &&
            reward.total === reward.base + reward.boss, "本场尔币奖励无效");
        check(labor && labor.workers === workers && labor.total === total, "本场村民人数快照不一致");
        const stars = patrolSkillStars(s, PATROL_MODE.spin);
        check(s.night.patrolSkillStars === stars && (stars > 0
            ? s.night.patrolMode === PATROL_MODE.spin && s.night.patrolSquad === true && s.night.patrolSpin === true &&
                isPatrolSpinEntry(s.night.patrolSpinEntry)
            : s.night.patrolMode === undefined && s.night.patrolSquad === undefined && s.night.patrolSpin === undefined &&
                s.night.patrolSpinEntry === undefined), "本场淡紫儿技能快照无效");
        const nightExtra = s.night.extraSlots;
        check(nightExtra === undefined ? extra === undefined : Array.isArray(nightExtra) && nightExtra.length === extra?.length &&
            nightExtra.every((id, i) => id === extra[i]), "本场战技槽快照不一致");
    } else check(s.night === null);
    check(s.rng && int(s.rng.world, 0, 0xffffffff));
    check(s.stats && int(s.stats.births) && int(s.stats.retirees));
    if (s.endless !== undefined) check(validEndless(s, s.endless), "无尽守村断点无效");
    if (s.legacy?.endlessKillBest !== undefined) {
        const b = s.legacy.endlessKillBest;
        check(b && int(b.kills, 1) && Array.isArray(b.team) && b.team.length > 0 && b.team.length <= 3 &&
            new Set(b.team).size === b.team.length && b.team.every(id => typeof id === "string" && heroCardId(id)), "无尽击杀纪录无效");
    }
    if (s.legacy?.endlessBest !== undefined) {
        const b = s.legacy.endlessBest;
        check(b && int(b.waves, 1) && Array.isArray(b.team) && b.team.length > 0 && b.team.length <= 3 &&
            new Set(b.team).size === b.team.length && b.team.every(id => typeof id === "string" && heroCardId(id)), "无尽纪录无效");
    }
    check(s.legacy && int(s.legacy.births, s.stats.births) && int(s.legacy.retirees, s.stats.retirees) && int(s.legacy.bestNight, s.completed) && int(s.legacy.nextRun, s.run + 1));
    if (s.dailyTasks !== undefined) check(validDailyTaskDay(s.dailyTasks), "每日任务存档无效");
    check(s.legacy.lastRationDate === null || validGiftDate(s.legacy.lastRationDate));
    // 简报会叠加多人寿终、荣休和掉落等已结算事件。展示文字的长度不能阻止战果入档。
    check(typeof s.summary === "string");
    check(s.settings && (s.settings.speed === RULE.legacySlowSpeed || s.settings.speed === RULE.battleSpeed) && typeof s.settings.music === "boolean");
}

/** 村庄双槽通过同一校验读写。战斗回归可以单独校验历史模拟数据。 */
export function validateCurrentSave(s: GameState) {
    validateState(s);
    check(s.towerLayout === STRAIGHT_ROAD_V6 && s.heroCards && s.openingGuide && s.patrol.skillCards &&
        s.settings.speed === RULE.battleSpeed && !("expedition" in s), "存档缺少当前版本的村庄数据");
    if (s.night) check(s.night.mapLighting && isBattleLootRule(s.night.lootRules) &&
        s.night.paceRules === NIGHT_PACE.rules, "存档缺少当前版本的战斗快照");
}
