import { ERJIE } from "../config/ErjieHeroConfig";
import type { LAOTANER } from "../config/TacticConfig";
import type { SIBEIER } from "../config/SibeierHeroConfig";
import type { BattleItemId } from "../config/ShopConfig";
import type { AirdropRule } from "../config/AirdropConfig";
import type { CAODAZHUANG } from "../config/CaodazhuangHeroConfig";
import type { MAGUOCHENG, MaguochengCombatRule } from "../config/MaguochengHeroConfig";
import type { HANDA } from "../config/HandaHeroConfig";
import type { MENGZHAOYI, MengzhaoyiTotemRule } from "../config/MengzhaoyiHeroConfig";
import type { MINGBO, MingboCoinRule } from "../config/MingboHeroConfig";
import type { ZHOUBO, ZhouboDemonRule } from "../config/ZhouboHeroConfig";
import type { RoadVersion } from "./BattleRoad";
import type { STRAIGHT_ROAD_V6 } from "../config/StraightRoadConfig";
import type { LONGLONG, LonglongDanceRule } from "../config/LonglongHeroConfig";
import type { XUCHAO, XuchaoNight } from "../config/XuchaoHeroConfig";
import type { ERBAI, ErbaiCombatRule } from "../config/ErbaiHeroConfig";
import type { ZHAIYI } from "../config/ZhaiyiHeroConfig";
import type { ERNAN } from "../config/ErnanHeroConfig";
import type { ZHAO, HERO_BALANCE, ZhaoReturnMode } from "../config/ZhaoHeroConfig";
import { EnemyKind, TowerKind } from "./GameConfig";
import type { PatrolSpinEntry, PatrolMode } from "../config/PatrolConfig";
import type { PaidAmmo, TOWER_AMMO_HIT_BONUS, WaveRhythm } from "../config/DefenseConfig";
import type { ENDLESS_ENEMY_HEALTH, FLOATFACE_BOSS, LIZARD_CHARGE, NANLOU_BOSS, PRINCESS_BOSS, REDUCED_ENEMY_MOVEMENT, BAMBOO_COPTER, SNAIL_TAUNT, STUMP_BOSS, TRACTOR_BOSS } from "../config/EnemyConfig";
import type { ExtendedHeroSortie, HERO, HERO_UNIFIED_WALK, SONGLEI, ZhizhuoWhirlRules } from "../config/HeroConfig";
import type { HeroSkillRules } from "../config/HeroSkillConfig";
import type { HERO_FIELD, HERO_TEAM, HeroDecisionRules } from "../config/HeroTeamConfig";
import type { DELIVERY_EXPRESS, DELIVERY_GATE_ENTRY, DELIVERY_HERO, DELIVERY_PATROL_HUNT, DeliveryParkingRule } from "../config/DeliveryHeroConfig";
import type { DailyTaskDay } from "./DailyTaskState";
import type { LaohuRound } from "./Laohu521";
import type { HeroCollection } from "./HeroCollection";
import type { PatrolCollection } from "./PatrolSkills";
import type { CardBatch } from "./CardDraw";
import type { NIGHT_PACE, PercentCombatRules } from "../config/RuleConfig";
import type { BattleLighting } from "./EnemySeed";

export type HeroChoice = typeof HERO.actorId | typeof DELIVERY_HERO.actorId | typeof SONGLEI.actorId | typeof ZHAO.actorId | typeof ERNAN.actorId | typeof ZHAIYI.actorId | typeof ERBAI.actorId | typeof XUCHAO.actorId | typeof LONGLONG.actorId | typeof ZHOUBO.actorId | typeof MINGBO.actorId | typeof MENGZHAOYI.actorId | typeof HANDA.actorId | typeof MAGUOCHENG.actorId | typeof CAODAZHUANG.actorId | typeof SIBEIER.actorId | typeof ERJIE.actorId;
/** 年龄下标为已度过的胜利夜数。收益和展示回执分开，关闭弹窗不会清空余额。 */
export interface VillagePopulation {
    ages: number[];
    credit: number;
    pending: number;
    notice?: { day: number; amount: number };
}
export interface LaborSnapshot { workers: number; total: number; }
/** kind 保存该塔所装弹种；null 表示塔位尚未建设。 */
export interface Tower {
    kind: TowerKind | null; level: number;
}
export interface Wave {
    /** 开战与重开均读取同一张排期。旧波次没有此字段。 */
    special?: import("../config/SpecialNightConfig").SpecialPlan;
    budget: number; tier: number; affix: "NONE" | "FAST" | "STURDY" | "GROUP";
    entries: { kind: EnemyKind; tick: number; appearanceSeed: number }[];
    /** 固化普通怪生命倍率，守夜和任务预演使用同一份波次数据。 */
    ordinaryHealthPercent: number;
    /** 可选规则标记。已经保存的旧波次继续使用原规则。 */
    rhythm?: WaveRhythm;
}
export interface Legacy {
    /** 同一存档的无尽纪录独立于正式最高波，重新开村仍保留最佳阵容。 */
    endlessKillBest?: { kills: number; team: HeroChoice[] };
    endlessBest?: { waves:number; team:HeroChoice[] };
    births: number; retirees: number; bestNight: number; nextRun: number;
    /** 每日村礼最后成功入档的本地日历日期 YYYY-MM-DD；null 表示未领过，每次新开村清空。 */
    lastRationDate: string | null;
}
/** 开战时冻结的战斗奖励，劳作结算使用本夜人口快照。 */
export interface NightReward { base: number; boss: number; total: number; }
export interface ChickenStreak {
    target: number;
    wins: number;
    /** 已播放跳步的累计波数。战斗保存与动画确认分开，重进可补播。 */
    shown: number;
    failed?: true;
}
export interface GameState {
    /** 可选无尽关口，和本波入库的杂物共用村庄提交。 */
    endless?: import("./Endless").EndlessRun;
    /** 上次结算附加关的正式波号。挑战结束至正式波结算之间可以等于 day。 */
    lastSpecialDay?: number;
    /** 引怪香已选玩法，排入正式波次时移入 wave.special。 */
    reservedSpecial?: import("../config/SpecialNightConfig").SpecialId;
    /** 韩达道具已激活。同波重来、读档和回村保留，胜负结算时清除。 */
    handaNightReady?: true;
    run: number; day: number; completed: number;
    /** 本村正式失守次数。与已守波数之和为英雄最多经历的天数，不计附加关及主动退出。 */
    defeats: number;
    phase: "DAY" | "NIGHT" | "DAWN"; coins: number; gate: number;
    /** 已守住的战斗杂物和尔币在同一份存档提交，缺席时背包杂物页为空。 */
    battleLoot?: Record<string, number>;
    /** 仅保留尚未处理的整十波邀请和唯一一次重试资格。 */
    bbq?: { retry: boolean };
    /** 本村已报名的活动，获奖或失败演出完成后删除。 */
    chickenStreak?: ChickenStreak;
    /** 诊所未用号和已扣号的患者随村庄存档，与每日任务刷新分开。 */
    clinic?: import("./Clinic").ClinicDay;
    /** 本村已入库餐盒和本轮送达数。与钱包同笔提交，重开村庄重新累计。 */
    xuyongExpress?: { orders: number; delivered: number };
    houses: number; gateLevel: number; tier: number;
    population: VillagePopulation;
    towers: Tower[];
    /** 区分当前六塔与历史六塔数组。旧夜仍使用自己的地图，回到村庄后才迁移。 */
    towerLayout?: typeof STRAIGHT_ROAD_V6;
    /** 秋葵弹首次补给获得的装配资格，也兼容此前的买断标记。 */
    iceAmmoUnlocked?: true;
    /** 外卖大王的招募和尔币扣款随本村一起提交。 */
    deliveryUnlocked?: true;
    /** 招募与尔币扣款同笔保存，缺席表示尚未招募。 */
    songLeiUnlocked?: true;
    zhaoUnlocked?: true;
    ernanUnlocked?: true;
    zhaiyiUnlocked?: true;
    erbaiUnlocked?: true;
    /** 旧村单选记录。缺席且无新名单时沿用开局英雄智卓。 */
    selectedHero?: HeroChoice;
    /** 有序出战名单，选人命令会一次提交各槽位。 */
    selectedHeroes?: HeroChoice[];
    /** 当前村庄已升级的英雄。未记录的英雄从初始等级起步。 */
    heroLevels?: Partial<Record<HeroChoice, number>>;
    heroCards?: HeroCollection;
    /** 最近一笔商城抽卡记录。已到账的卡分别记入名册与技能册。 */
    lastCardDraw?: CardBatch;
    /** 新村强引导。旧村缺省，完成后即使卸下能力也不再进入。 */
    openingGuide?: { complete?: true; firstDraw?: typeof import("../config/CardDrawConfig").PAID_OPENING_DRAW };
    /** 每村独立保存弹种等级。同弹种的所有塔共享升级结果。 */
    /** 春笋和豌豆等级由首次购买建立；旧档及未购买新村缺少对应字段。 */
    ammoLevels: Record<Exclude<TowerKind, "PIERCE" | "PEA" | "STARFRUIT" | "POPCORN">, number> & Partial<Record<"PIERCE" | "PEA" | "STARFRUIT" | "POPCORN", number>>;
    /** 缺项时按旧买断资格计算额度。额度用尽后保留 0 和原有装配资格。 */
    ammoSupply?: Record<Exclude<PaidAmmo, "STARFRUIT" | "POPCORN">, number> & Partial<Record<"STARFRUIT" | "POPCORN", number>>;
    /** 开局即有此建筑，夜战只读战前快照。 */
    patrol: { level: number; mode?: PatrolMode;
        skillCards?: PatrolCollection };
    /** 战技学习结果与当前携带；资格由本村成功波数推导，查看提醒使用独立的界面记录。 */
    // 旧档携带项仍是第一槽。额外数组的长度记录已购槽数，null 表示空槽。
    tactics: {
        learned: string[]; equipped: string | null; extraSlots?: (string | null)[];
    };
    wave: Wave | null; night: {
        labor: LaborSnapshot; reward: NightReward; tactic: string | null; extraSlots?: (string | null)[];
        /** 本场已开火扣次的弹种。缺项表示沿用旧守夜，或本村未获得过付费弹药。 */
        ammoSpent?: PaidAmmo[];
        /** 开战时冻结地图光照，旧存档缺项时沿用原夜景。 */
        mapLighting?: BattleLighting;
        /** 新开防守使用战前冻结的杂物掉落规则。 */
        lootRules?: import("../config/BattleLootConfig").BattleLootRule;
        expressDropRule?: typeof import("../config/XuyongExpressConfig").XUYONG_EXPRESS.dropRule;
        /** 本场空投规则及单件战斗道具。携带时冻结背包前值，实际使用才在胜败提交中扣一件。 */
        airdropRule?: AirdropRule;
        battleItem?: { id: BattleItemId; stock: number; reinforcement?: HeroChoice | null };
        /** 开战锁定是否启用竹蜻蜓，旧快照不重新抽取。 */
        bambooRule?: typeof BAMBOO_COPTER.rule;
        /** 新守村启用田螺嘲讽，已入战的快照沿用当时的选敌规则。 */
        snailTauntRules?: typeof SNAIL_TAUNT.rule;
        ammoHitBonusRules?: typeof TOWER_AMMO_HIT_BONUS.rule;
        paceRules?: typeof NIGHT_PACE.rules;
        /** 固化本夜统一移速、战技伤害以及宋磊和特浪·普的技能行为。 */
        combatRules?: PercentCombatRules;
        /** 本夜冻结的敌人生命成长规则。旧夜缺席时按旧公式重演。 */
        enemyHealthGrowth?: typeof ENDLESS_ENEMY_HEALTH.rule;
        /** 本夜的敌人基础移速版本，所有入场和增援共用。 */
        enemyMovementRules?: typeof REDUCED_ENEMY_MOVEMENT.rule;
        /** 冲锋规则随战前状态冻结；已开战的旧夜沿用原移动。 */
        lizardChargeRules?: typeof LIZARD_CHARGE.rule;
        /** 缺少标记的旧夜按原固定阵列重演，保留已记录操作的碰撞结果。 */
        dungRollRules?: typeof LAOTANER.scatter.rule;
        /** 新开守夜才启用南楼大叔的投掷与布偶，已有守夜依原快照重演。 */
        nanlouBossRules?: typeof NANLOU_BOSS.rule;
        /** 滨湖大耍的飞吻和移速按开战时冻结；此前的守夜续接原机制。 */
        princessBossRules?: typeof PRINCESS_BOSS.rule;
        /** 新开第三位首领的守夜启用扬泥；旧夜保留霜脊狼王的战斗规则。 */
        stumpBossRules?: typeof STUMP_BOSS.rule;
        /** 只在新开第 60 波轮换首领战启用。旧夜保留原扰阵规则。 */
        floatfaceBossRules?: typeof FLOATFACE_BOSS.rule;
        /** 只在启用突突老田的新守夜生效，旧夜保留原撞门规则。 */
        tractorBossRules?: typeof TRACTOR_BOSS.rule;
        /** 历史夜与单人阵容按原规则复演。 */
        activeHero?: HeroChoice;
        /** 多人阵容固定在开战快照中，重演保留招募名单与顺序。 */
        activeHeroes?: HeroChoice[];
        heroTeamRules?: typeof HERO_TEAM.rules;
        /** 开战冻结的整数攻击。周博 V4 用它换算暗影球的成长倍率。 */
        heroAttack?: Partial<Record<HeroChoice, number>>;
        zhizhuoWhirl?: ZhizhuoWhirlRules;
        songleiStrike?: typeof SONGLEI.singleStrike.rule;
        /** 二百的常态攻击和重棒按起战版本计算，历史场次没有此字段。 */
        erbaiCombat?: ErbaiCombatRule;
        heroSkills?: HeroSkillRules;
        xuchao?: XuchaoNight;
        longlongDance?: LonglongDanceRule;
        zhouboDemon?: ZhouboDemonRule;
        erjieCombat?: typeof ERJIE.rule | typeof ERJIE.legacy.rule;
        maguochengCombat?: MaguochengCombatRule;
        /** 只固化腰爆规则。额度来自 returnPoint.coins，已发射的组数随战斗演算，不写入中途存档。 */
        caodazhuangCombat?: typeof CAODAZHUANG.rule | typeof CAODAZHUANG.legacy.rule;
        sibeierPrayer?: typeof SIBEIER.rule;
        mingboCoins?: MingboCoinRule;
        handa?: typeof HANDA.rule;
        mengzhaoyiTotem?: MengzhaoyiTotemRule;
        heroFieldRules?: typeof HERO_FIELD.rules | typeof HERO_FIELD.stableRules | typeof HERO_FIELD.continuousRules |
            typeof HERO_FIELD.tacticalRules | typeof HERO_FIELD.skillTacticsRules;
        heroMovementRules?: typeof HERO_UNIFIED_WALK;
        heroRepositionRules?: typeof HERO_FIELD.repositionRules;
        /** 协同决策、特殊守村预判及分身选敌版本。不存在时保持开战时的调度。 */
        heroDecisionRules?: HeroDecisionRules;
        /** 当前夜采用四英平衡，旧夜无标记维持之前参数。 */
        heroBalance?: typeof HERO_BALANCE;
        /** 战前地图标记，旧夜无此字段。 */
        roadVersion?: RoadVersion;
        zhaoReturn?: ZhaoReturnMode;
        /** true 是路肩停车，ROUTE_HUNT 是沿路索敌。已开始的夜战保留其战前规则。 */
        deliveryPatrol?: true | typeof DELIVERY_PATROL_HUNT;
        /** 本夜纸袋每次落地都走加急结算。缺席的旧夜仍按原概率爆包。 */
        deliveryExpress?: typeof DELIVERY_EXPRESS.rule;
        /** 固定下车位置的战前规则，旧夜保留首次开战时的车位。 */
        deliveryRoadside?: DeliveryParkingRule;
        deliveryGateEntry?: typeof DELIVERY_GATE_ENTRY;
        /** 单英雄规则以前的战前快照。 */
        heroSortie?: true;
        deliveryHero?: true;
        /** 新夜使用延长出战与更慢的行走。旧夜读取原参数，保留本夜战前重放结果。 */
        extendedHeroSortie?: ExtendedHeroSortie;
        /** 新夜的怪物生命曲线与英雄移速。升级前正在打的夜战缺此标记，仍按原规则重放。 */
        reinforcedEnemies?: true;
        /** 新开的夜战使用五段散阵。缺标记的历史夜战按三段分布重演。 */
        spreadEnemyFormation?: true;
        /** 只回退本夜产生的库存、门血和任务变化。历史夜战可以没有这个记录。 */
        returnPoint?: NightReturnPoint;
        /** 历史字段名。标记现代交会判定与出征间隔；无标记的旧夜战沿用原接触规则。 */
        patrolSquad?: true;
        /** 新卡牌夜冻结对应星级。0 代表本夜无巡防，缺席沿用历史快照。 */
        patrolSkillStars?: number;
        patrolSpin?: true;
        patrolSpinEntry?: PatrolSpinEntry;
        /** 本夜实际出战的打法。历史夜战无此字段，按原有出征标记重演。 */
        patrolMode?: PatrolMode;
    } | null;
    rng: { world: number };
    stats: { births: number; retirees: number }; legacy: Legacy;
    /** Optional in existing saves. Stored with inventory so claiming is a single save transaction. */
    dailyTasks?: DailyTaskDay;
    /** 521 开机费、结果和奖励同笔保存。 */
    laohu521?: LaohuRound;
    /** speed 保留原存档字段以兼容旧档；读入会话和新开村均使用固定常速。 */
    settings: { speed: 2 | 3; music: boolean }; summary: string;
}
type NightReturnPoint = Pick<GameState, "coins" | "gate" | "dailyTasks">;

export function nightReturnPoint(s: GameState): NightReturnPoint {
    const { coins, gate, dailyTasks } = s;
    return { coins, gate, ...(dailyTasks ? { dailyTasks: clone(dailyTasks) } : {}) };
}
/** 装配资格用原有字段判断，购买补给后资格与等级均保留。 */
export function ownsTowerAmmo(s: GameState, kind: TowerKind): boolean {
    return kind === "ARROW" || kind === "STONE" || kind === "SLOW" && s.iceAmmoUnlocked === true ||
        (kind === "PIERCE" || kind === "PEA" || kind === "STARFRUIT" || kind === "POPCORN") && s.ammoLevels[kind] !== undefined;
}
export function clone<T>(v: T): T { return JSON.parse(JSON.stringify(v)); }
