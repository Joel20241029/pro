import { ERJIE } from "../config/ErjieHeroConfig";
import { ENDLESS, GOLDEN_SUPPLY as GOLD } from "../config/EndlessConfig";
import { SIBEIER } from "../config/SibeierHeroConfig";
import { SibeierSortie, type SibeierHit, type SibeierCopy } from "./SibeierSortie";
import { tacticClock, type ExtraCast } from "./Tactics";
import { setHeroCombatRules } from "./HeroCombatRules";
import { XUCHAO_CALL, PAGER, REWIND, PERMIT } from "../config/ShopConfig";
import { Airdrop } from "./Airdrop";
import { AIRDROP, isAirdropRule } from "../config/AirdropConfig";
import { SPECIAL } from "../config/SpecialNightConfig";
import { SpecialBattle, SpecialSpawn, survivalTicks } from "./SpecialBattle";
import { MAGUOCHENG, MAGUOCHENG_SLAM_RULES } from "../config/MaguochengHeroConfig";
import { CAODAZHUANG } from "../config/CaodazhuangHeroConfig";
import { CaodazhuangSortie, type CaodazhuangHit } from "./CaodazhuangSortie";
import { ErjieSortie, type ErjieHit } from "./ErjieSortie";
import { MaguochengSortie, maguochengStopped, type MaguochengHit } from "./MaguochengSortie";
import { HandaSortie, type HandaHit } from "./HandaSortie";
import { isPaidAmmo, STARTER_AMMO } from "../config/DefenseConfig";
import { ammoRemaining } from "./AmmoSupply";
import { HANDA } from "../config/HandaHeroConfig";
import { MENGZHAOYI, MENGZHAOYI_TOTEM, validMengzhaoyiTotemRule } from "../config/MengzhaoyiHeroConfig";
import { isBattleLootRule } from "../config/BattleLootConfig";
import { BattleLoot } from "./BattleLoot";
import { XuyongExpressDrops } from "./XuyongExpressDrops";
import { XUYONG_EXPRESS } from "../config/XuyongExpressConfig";
import { MengzhaoyiSortie, type MengzhaoyiHit } from "./MengzhaoyiSortie";
import { isMingboCoinRule, MINGBO } from "../config/MingboHeroConfig";
import { MingboSortie, type MingboHit } from "./MingboSortie";
import { ZHOUBO, ZHOUBO_DEMON_RULES, ZHOUBO_TRANSFORM_TRIAL_CHANCE } from "../config/ZhouboHeroConfig";
import { ZhouboSortie, type ZhouboHit, type ZhouboBurn } from "./ZhouboSortie";
import { LONGLONG, LONGLONG_DANCE_RULES } from "../config/LonglongHeroConfig";
import { BASE_HERO_COMBAT, HeroDance, type HeroAttackBoostSource } from "./HeroDance";
import { LonglongSortie, type LonglongHit } from "./LonglongSortie";
import { XUCHAO, isXuchaoRules } from "../config/XuchaoHeroConfig";
import { XuchaoSortie, type XuchaoHit } from "./XuchaoSortie";
import { STRAIGHT_ROAD, STRAIGHT_ROAD_V1, STRAIGHT_ROAD_V2 } from "../config/StraightRoadConfig";
import { SeededRandom } from "./SeededRandom";
import { ZHAIYI } from "../config/ZhaiyiHeroConfig";
import { ERBAI } from "../config/ErbaiHeroConfig";
import { ErbaiSortie, erbaiDamage, type ErbaiHit, type ErbaiSwing } from "./ErbaiSortie";
import { ZhaiyiSortie, zhaiyiDamage, type ZhaiyiHit, type ZhaiyiAura } from "./ZhaiyiSortie";
import { ERNAN } from "../config/ErnanHeroConfig";
import { ErnanSortie, ernanDamage, spiced, type ErnanHit } from "./ErnanSortie";
import { HERO_BALANCE, ZHAO } from "../config/ZhaoHeroConfig";
import { appearanceSeed, APPEARANCE_DOMAIN, BATTLE_LIGHTING, waveCopter } from "./EnemySeed";
import { BAMBOO_PIERCE, PEA_BURST, POPCORN, STARFRUIT_WHEEL, COMBAT, EXPANDED_DEFENSE, expandedOrdinaryHealth, FIXED_NIGHT, isDenseWave, REINFORCED_NIGHT, HERO_PRESSURE, heroCombatMode, heroPressureAction, heroPressureScales, straightHeroEffects, type HeroCombatMode, usesFixedNightStats, usesHeroPressure, usesSlowSiege, usesSustainedCombat, usesWallApproach, slowSiegeHealth, sustainedCombatHealth, wallApproachHealth, WAVE, WAVE_RHYTHM, HIGH_HEALTH_NIGHT_SCALE, DOUBLE_HEALTH_NIGHT_SCALE, INCREASED_HEALTH_NIGHT_SCALE } from "../config/DefenseConfig";
import { GOUBULI, BUTTON_RABBIT_KIND, ENDLESS_ENEMY_HEALTH, endlessEnemyMaxHp, FIXED_ENEMY_MOTION, FLOATFACE_BOSS, HEAVY_ORDINARY, LIZARD_CHARGE, NANLOU_BOSS, PRINCESS_BOSS, QUICK_ENEMY_SPEED, REDUCED_ENEMY_MOVEMENT, BAMBOO_COPTER, SNAIL_TAUNT, STUMP_BOSS, TRACTOR_BOSS } from "../config/EnemyConfig";
import { NanlouToss, type NanlouBossState } from "./NanlouToss";
import { PrincessCharm, type PrincessCast } from "./PrincessCharm";
import { StumpMud, type StumpCast } from "./StumpMud";
import { FloatfaceShift, type FloatfaceCast } from "./FloatfaceShift";
import { TractorRumble, type TractorCast } from "./TractorRumble";
import { NIGHT_PACE, PERCENT_COMBAT_RULES_V1, nightPace, usesPercentCombat } from "../config/RuleConfig";
import { PATROL } from "../config/PatrolConfig";
import { HERO, HERO_UNIFIED_WALK, SONGLEI } from "../config/HeroConfig";
import { HERO_SKILLS, isHeroSkillRules, songleiChainChance, type HeroSkillClock } from "../config/HeroSkillConfig";
import { CARD_ERBAI_INTERVAL, HERO_FIELD, HERO_SKILL_TACTICS, HERO_TEAM, REBALANCED_ERBAI_INTERVAL, continuousHeroField, tacticalHeroField, usesTeamForecasts } from "../config/HeroTeamConfig";
import { DELIVERY_EXPRESS, DELIVERY_GATE_ENTRY, DELIVERY_HERO, DELIVERY_PATROL_HUNT } from "../config/DeliveryHeroConfig";
import { towerStats } from "./TowerStats";
import { CARD_BATTLE_BALANCE, BATTLE_BALANCE, balanceAtNight } from "../config/BattleBalanceConfig";
import { ENEMIES, EnemyKind, RULE, TowerKind } from "./GameConfig";
import { enemyPoint, isSixTowerRoad, roadFor, RoadPoint, spreadRoadLane, straightRoadLane, usesExpandedDefense, type BattleRoad, type EnemyRoadStep, type RoadVersion } from "./BattleRoad";
export { pointAt, PATH_LENGTH } from "./BattleRoad";
import { clone, GameState, type HeroChoice } from "./GameState";
import { HeroRotation } from "./HeroTeam";
import { HeroScheduler, type FieldActor, type FieldOrder } from "./HeroScheduler";
import { HeroFieldDirector } from "./HeroFieldDirector";
import type { FieldImpact } from "./HeroFieldTactics";
import type { FieldThreat } from "./FieldThreat";
import { waveDifficulty } from "./WaveDifficulty";
import { endlessStage, streamChiefs, streamEnemy } from "./Endless";
import { enemyPower, gateCapacity } from "./Growth";
import { GROUP_CHAT, LAOTANER, laotanerChargeTicks, PERCENT_TACTIC_DAMAGE, TacticDefinition, tacticCooldownTicks, tacticDefinition, tacticEffects } from "../config/TacticConfig";
import { LaotanerCharge, type LaotanerHit } from "./LaotanerCharge";
import { Patrol, PatrolTarget, type PatrolCollision } from "./Patrol";
import { HeroSortie, heroStrikeDamage, HeroHit, HeroTarget, paralyzed, type ZhizhuoWhirlEvent } from "./HeroSortie";
import { zhaoAirborne, zhaoReturnProgress, zhaoDamage, type ZhaoEvent, DeliverySortie, deliveryDamage, deliveryEnemySlow, DeliveryEvent } from "./DeliverySortie";
import type { DailyTaskCombat } from "./DailyTaskCombat";
/** 飞行物脱离敌人后独立结算。记录出手位置，投手死亡或被抓不改变已发射的包子。 */
export interface BunFlight {
    x: number; y: number; start: number; land: number; index: number;
}
export interface Enemy {
    steamer?: { fired: number; elapsed?: number; launched?: boolean; holdUntil?: number };
    seq: number;
    kind: EnemyKind;
    appearanceSeed: number;
    progress: number;
    /** 新夜由入场序号采样的横向位置，一生固定，受击快照会保留它。 */
    roadLane?: number;
    roadVersion?: RoadVersion;
    /** 累计实际二维路程；出生横向偏移不计，减速会同步放慢步态，不进入业务存档。 */
    walkDistance: number;
    /** 本场倒带路线，起止步为半开区间。保存实际起点，预判和移动都不累积浮点误差。 */
    rewind?: { start: number; end: number; origin: number; to: number };
    /** 冲锋只在本次出场尝试一次，时间点由战斗重演生成。 */
    lizardCharge?: { start: number; dash: number; end: number } | "spent";
    nanlou?: NanlouBossState;
    princess?: PrincessCast;
    stump?: StumpCast;
    floatface?: FloatfaceCast;
    tractor?: TractorCast;
    rabbitLandingThrough?: number;
    hp: number;
    maxHp: number;
    speed: number;
    /** 拉个群本轮起算血量。只标记本次选中的活怪，非伤害移除的生命同步从基数中扣除。 */
    groupStartHp?: number;
    /** 每只怪只挂一粒。换对象升温，避免回写已经发出的弹道快照。 */
    popcorn?: { until: number; hits: number; damage: number };
    slow: number;
    slowTicks: number;
    /** 外卖减速用独立截止步，可与冰塔计时重叠。 */
    deliverySlowUntil?: number;
    deliveryRushSlowUntil?: number;
    /** 麻痹截止战斗步；每次开战按战前快照重演，不单独存储。 */
    paralyzedUntil?: number;
    /** 抱起状态和落地控制在本场重演，独立于英雄的电击。 */
    maguochengHeld?: true;
    maguochengStunnedUntil?: number;
    hardControlReadyAt?: number;
    /** 仅赵靓回抛规则的敌人记录。召唤怪从召唤时的进度出场。 */
    spawnProgress?: number;
    /** 原地升拳与震波复用离地控制，升拳不会触发回抛、落地伤害和赵靓战绩。 */
    zhaoLift?: { uppercut?: true; start: number; until: number; damage: number; route?: {
        from: number; to: number; stages?: { riseEnd: number; descentAt: number }
    } };
    /** 仅本夜：加辣结束的战斗步。 */
    ernanSpiceUntil?: number;
    /** 本夜临时上限截止步，maxHp 保留出生基准。 */
    zhaiyiWeakness?: { until: number; percent?: number };
    born: number;
    summoned: number;
    /** 仅自然出场时挂载。击落后记录动画起点及恢复移动的首个逻辑步，落地后移除。 */
    copter?: "air" | { fall: number; resume: number };
    /** 特殊守村的战时标记，同步进入命中表现快照，不写入村庄。 */
    giant?: true; raging?: true; champion?: boolean; generation?: number; guide?: true; escorted?: number;
    bag?: number; crossTicks?: number; escaped?: true; knockedAt?: number; noKillCredit?: true;
}
/** 守夜攻速和塔顶受扰表现使用同一逻辑足点及范围。 */
export function enemyDisruptsTower(enemy: Enemy, tower: RoadPoint): boolean {
    if (enemy.hp <= 0 || enemy.floatface || !ENEMIES[enemy.kind].disrupt) return false;
    const foot = enemyPoint(enemy);
    return Math.hypot(foot.x - tower.x, foot.y - tower.y) <= COMBAT.disruptRange;
}
export interface Shot {
    tower: number;
    x: number;
    y: number;
    kind: TowerKind;
    tick: number;
    /** 发射当步的伤害强化快照；仅供弹体与命中表现，技能结束不能改写在途攻击。 */
    empowered: boolean;
    /** 春笋的逻辑终点和实际接触点比例随发射冻结；后续怪物移动不会改变弹道。 */
    bamboo?: { end: RoadPoint; contacts: { seq: number; fraction: number }[] };
    /** 只标记一轮三连发的第一枚，用于按轮统计任务。 */
    peaBurst?: true;
    /** 连发失去锁定目标时保留原瞄点，弹体没有命中表现。 */
    missed?: true;
}

interface PeaVolley {
    next: number;
    spacing: number;
    remaining: number;
    damage: number;
    range: number;
    empowered: boolean;
    aims: { seq: number; at: RoadPoint; lost: boolean }[];
}

interface StarfruitWheel {
    at: RoadPoint;
    landed: number;
    damage: number;
    nextPulse: number;
}

function bambooPath(from: RoadPoint, center: RoadPoint, target: Enemy, candidates: readonly Enemy[], range: number) {
    const dx = center.x - from.x, dy = center.y - from.y, first = Math.hypot(dx, dy);
    if (first === 0) return { end: center, hits: [{ enemy: target, fraction: 1 }] };
    const x = dx / first, y = dy / first, limit = Math.min(range, first + BAMBOO_PIERCE.afterFirst);
    const others = candidates.filter(enemy => enemy !== target).map(enemy => {
        const foot = enemyPoint(enemy), left = foot.x - from.x, top = foot.y - from.y;
        return { enemy, along: left * x + top * y, off: Math.abs(top * x - left * y) };
    }).filter(hit => hit.along > first && hit.along <= limit && hit.off <= BAMBOO_PIERCE.halfWidth)
        .sort((a, b) => a.along - b.along || a.enemy.seq - b.enemy.seq)
        .slice(0, BAMBOO_PIERCE.damage.length - 1);
    const end = others.length === BAMBOO_PIERCE.damage.length - 1 ? others[others.length - 1].along : limit;
    return { end: { x: from.x + x * end, y: from.y + y * end },
        hits: [{ enemy: target, fraction: first / end }, ...others.map(hit => ({ enemy: hit.enemy, fraction: hit.along / end }))] };
}
/** 只读表现事件：快照不参与伤害、索敌或存档；每步由 GameSession 收集。 */
export type CombatFeedback = LaotanerHit | { type: "shot"; shot: Shot; target: number; hurt: Enemy[]; slowed?: number[] } |
    { type: "bunGate"; index: number; blocked: boolean; shielded?: true; tick: number; x: number; y: number } |
    { type: "gate"; enemy: Enemy; blocked: boolean; shielded?: true; tick: number; x: number; y: number } |
    { type: "blast"; at: RoadPoint; hurt: Enemy[]; tick: number } |
    { type: "bowling"; hurt: Enemy[] } |
    { type: "poison"; hurt: Enemy[] } |
    { type: "groupShare"; hurt: Enemy[] } |
    { type: "popcornBurst"; source: Enemy; hurt: Enemy[] } |
    { type: "starfruitPulse"; hurt: Enemy[] } |
    { type: "patrolLanding"; at: RoadPoint; actor: number; tick: number; radius: number } |
    ({ type: "heroHit"; tick: number; actorId?: HeroChoice } & HeroHit) | ZhizhuoWhirlEvent |
    DeliveryEvent | ZhaoEvent | ErnanHit | ZhaiyiHit | ZhaiyiAura | ErbaiHit | ErbaiSwing | XuchaoHit | LonglongHit | ZhouboHit | ZhouboBurn | MingboHit | MengzhaoyiHit | HandaHit | ErjieHit | MaguochengHit | CaodazhuangHit | SibeierHit |
    ({ type: "patrol"; tick: number } & PatrolCollision);
export class BattleSimulation {
    readonly buns: BunFlight[] = [];
    readonly base: GameState;
    readonly airdrop?: Airdrop;
    /** 所有战斗道具共用一次释放机会，只有效果真正启动才占用；重开会重建战斗。 */
    private usedItem = false;
    /** 点竹匾只允许挑选第二招。成功施放后才记使用时刻，重开时由新战斗清空。 */
    private permitArmed = false;
    private permitAt?: number;
    get permitPending() { return this.permitArmed && this.bellTicks > 0 && !this.outcome; }
    get permitAge() {
        if (this.permitAt !== undefined && !this.outcome) return (this.tick - this.permitAt) * RULE.step / this.normalPace;
    }
    private rewindAt?: number;
    get rewindAge() {
        return this.rewindAt === undefined ? 0 : (this.tick - this.rewindAt) * RULE.step / this.normalPace;
    }
    get rewindPhase() {
        if (this.rewindAt === undefined || this.outcome) return;
        const age = this.rewindAge;
        if (age < REWIND.windup) return "windup";
        if (age < REWIND.windup + REWIND.reverse) return "reverse";
        if (age < REWIND.windup + REWIND.reverse + REWIND.release) return "release";
    }
    /** 援军箱没有免费来源。飞行员离手后可点开，落地才冻结本次支援的到期步。 */
    heroDrop?: { id: HeroChoice; start: number; release: number; autoOpen: number; at: RoadPoint; landed?: number; until?: number };
    private reserve?: { id: HeroChoice; actor: FieldActor; setActive(active: boolean): void };
    get heroChestReady() {
        const drop = this.heroDrop;
        return !this.outcome && !!drop && drop.landed === undefined && this.tick >= drop.release;
    }
    landReinforcement() {
        if (!this.heroChestReady) return false;
        const drop = this.heroDrop!, reserve = this.reserve!;
        drop.landed = this.tick;
        drop.until = this.tick + Math.round(XUCHAO_CALL.seconds * this.normalPace / RULE.step);
        reserve.setActive(true);
        (this.scheduler as HeroFieldDirector).landHero(drop.id, reserve.actor, drop.at);
        return true;
    }
    private advanceReinforcement() {
        const drop = this.heroDrop!;
        if (drop.landed === undefined && this.tick >= drop.autoOpen) this.landReinforcement();
        if (this.tick !== drop.until) return;
        const id = drop.id;
        (this.scheduler as HeroFieldDirector).dismissHero(id);
        this.floatfaceShift?.dismissHero(id);
        this.princessCharm?.dismissHero(id);
        this.sibeier?.dismissHero(id);
        if (id === MAGUOCHENG.actorId) this.maguocheng!.release();
        if (id === LONGLONG.actorId) this.dance!.stop(this.tick);
        // 结算仍需已发生的费用与收入，保留执行器但不再发出调度指令。
        this.reserve!.setActive(false);
    }
    get paidBurstCost() {
        return (this.reserve?.actor instanceof CaodazhuangSortie ? this.reserve.actor : this.caodazhuang)?.coinsSpent ?? 0;
    }
    get pawnChanges() {
        return (this.reserve?.actor instanceof MingboSortie ? this.reserve.actor : this.mingbo)?.coinChanges;
    }
    get battleItemUsed() { return this.usedItem; }
    private canRewind(e: Enemy) {
        return e.hp > 0 && e.progress > 0 && e.crossTicks === undefined && !e.maguochengHeld && !e.zhaoLift;
    }
    get battleItemReady() {
        if (this.outcome || this.usedItem) return false;
        const item = this.base.night!.battleItem;
        if (item?.id === XUCHAO_CALL.id) return true;
        if (item?.id === PERMIT.id) return !this.permitArmed && this.bellTicks > 0 && this.tactics.length > 1;
        if (item?.id === REWIND.id) return this.enemies.some(e => this.canRewind(e));
        return item?.id === PAGER.id && !!this.airdrop && !this.airdrop.busy(this.tick);
    }
    useBattleItem() {
        if (!this.battleItemReady) return false;
        const id = this.base.night!.battleItem!.id;
        if (id === PERMIT.id) {
            this.permitArmed = true;
            return true;
        }
        if (id === XUCHAO_CALL.id) {
            if (!this.reserve) return false;
            const hz = this.normalPace / RULE.step;
            const release = this.tick + Math.round(AIRDROP.carry * hz);
            const at = this.road.pointAt(this.road.length * XUCHAO_CALL.landingProgress);
            this.heroDrop = { id: this.reserve.id, start: this.tick, release, autoOpen: release + Math.round(AIRDROP.fall * hz),
                at: { x: at.x + XUCHAO_CALL.sideOffset, y: at.y } };
        } else if (id === REWIND.id) {
            this.rewindAt = this.tick;
            const hz = this.normalPace / RULE.step;
            const start = this.tick + Math.ceil(REWIND.windup * hz);
            const end = start + Math.round(REWIND.reverse * hz);
            // 点按时一次锁定本批目标。倒带只改路线进度，不回滚怪物状态或战斗时钟。
            for (const e of this.enemies) {
                if (!this.canRewind(e)) continue;
                const ratio = e.giant || ENEMIES[e.kind].boss ? REWIND.boss : REWIND.ordinary;
                const to = Math.max(0, e.progress - this.road.length * ratio);
                e.rewind = { start, end, origin: e.progress, to };
                if (e.lizardCharge) e.lizardCharge = "spent";
            }
        } else if (!this.airdrop!.callPager(this.tick)) return false;
        this.usedItem = true;
        return true;
    }
    readonly loot?: BattleLoot;
    readonly expressDrops?: XuyongExpressDrops;
    readonly tactics: readonly TacticDefinition[];
    readonly tacticNumbers: ReturnType<typeof tacticEffects>;
    /** 当前或最近一次发动的战技，供效果退场动画继续读取。 */
    tactic?: TacticDefinition;
    extraCast?: ExtraCast;
    enemies: Enemy[] = [];
    shots: Shot[] = [];
    /** 本场守夜是否已有防塔开火，供首夜提示使用，不随弹道表现的清理重置。 */
    towerHasFired = false;
    feedback: CombatFeedback[] = [];
    tick = 0;
    /** 累计有效齐射次数，仅供音效观察；分裂的三枚弹体仍计一次，不影响伤害或快照。 */
    volleys = 0;
    gate: number;
    private readonly personal = new Map<string, { uses: number; readyAt: number }>();
    bellTicks = 0;
    laotaner: LaotanerCharge | null = null;
    readonly patrol: Patrol | null;
    hero: HeroSortie | null;
    songLei: HeroSortie | null;
    delivery: DeliverySortie | null;
    zhao: DeliverySortie | null;
    ernan: ErnanSortie | null;
    zhaiyi: ZhaiyiSortie | null;
    erbai: ErbaiSortie | null;
    xuchao: XuchaoSortie | null;
    longlong: LonglongSortie | null;
    zhoubo: ZhouboSortie | null;
    mingbo: MingboSortie | null;
    erjie: ErjieSortie | null;
    maguocheng: MaguochengSortie | null;
    caodazhuang: CaodazhuangSortie | null;
    sibeier: SibeierSortie | null;
    handa: HandaSortie | null;
    mengzhaoyi: MengzhaoyiSortie | null;
    private readonly movingAllies: Pick<FieldActor, "position" | "fieldMoveScale">[] = [];
    readonly dance: HeroDance | null;
    blastAt: Readonly<RoadPoint> | null = null;
    /** 施放后保留至本夜结束。每只来敌从染毒的战斗步开始单独计时。 */
    private group?: { members: Enemy[]; interval: number };
    private poison: { targets: Map<number, { nextTick: number; lastTick: number }>; extraSeconds: number } | null = null;
    private readonly kernels = new Set<Enemy>();
    private readonly usedSnailTaunts = new Set<number>();
    private readonly tauntedTowers = new Map<number, { enemy: Enemy; startTick: number }>();
    outcome: "WIN" | "LOSE" | null = null;
    private readonly denseWave: boolean;
    private readonly fixedPace: boolean;
    private readonly waveDifficulty: ReturnType<typeof waveDifficulty> | null;
    private readonly olderEnemyPower: number;
    private readonly enemyHealthPercent: number;
    // 连续场使用绝对战斗步。空场、首领和隐藏难度变化都不会重建调度器。
    private nextEnemyAt = 0;
    private cursor = 0;
    private seq = 0;
    private charge: number[];
    private peaVolleys = new Map<number, PeaVolley>();
    /** 各塔共用两格。从直击触发时占用，到第十跳结算后立即释放。 */
    readonly starfruitWheels: StarfruitWheel[] = [];
    private readonly entranceRandom?: SeededRandom;
    private readonly ordinaryHealthScale: number;
    readonly scheduler: HeroScheduler | HeroFieldDirector | null;
    private readonly crowdHealth?: ReturnType<typeof heroPressureScales>;
    private readonly wallHealthScale: number;
    private readonly siegeHealthScale: number;
    private readonly sustainedHealthScale: number;
    private readonly heroCombat: HeroCombatMode;
    private readonly rebalanced: boolean;
    private queued: (SpecialSpawn & { copter?: true })[] = [];
    readonly special?: SpecialBattle;
    readonly road: BattleRoad;
    readonly normalPace: number;
    readonly fixedMovement: boolean;
    readonly unifiedHeroMovement: boolean;
    readonly strengthenedHeroSkills: boolean;
    private readonly protectZhaoReturn: boolean;
    private readonly percentCombat: boolean;
    private readonly lizardChargeTicks?: { windup: number; dash: number };
    readonly nanlouToss?: NanlouToss;
    readonly princessCharm?: PrincessCharm;
    readonly stumpMud?: StumpMud;
    readonly floatfaceShift?: FloatfaceShift;
    // 首次致命伤由护门抵消，波末提交使用记录。
    endlessRescued = false;
    readonly tractorRumble?: TractorRumble;
    constructor(state: GameState, private readonly tasks?: DailyTaskCombat, public testGateInvulnerable = false, zhouboTransformTrial = false) {
        if (state.phase !== "NIGHT" || !state.wave || !state.night)
            throw new Error("缺少已保存的战前状态");
        if (isBattleLootRule(state.night.lootRules)) this.loot = new BattleLoot(state, state.night.lootRules);
        if (state.night.expressDropRule === XUYONG_EXPRESS.dropRule) this.expressDrops = new XuyongExpressDrops(state);
        this.base = clone(state);
        const reserveId = state.night.battleItem?.id === XUCHAO_CALL.id ? state.night.battleItem.reinforcement : null;
        if (reserveId) {
            // 不改正式名单、开战存档和免费箱资格。独立运行副本允许空队仅靠援军参战。
            const night = state.night;
            const activeHeroes = [...(night.activeHeroes ?? (night.activeHero ? [night.activeHero] : [])), reserveId];
            state = { ...state, night: { ...night, activeHeroes, activeHero: undefined, heroTeamRules: HERO_TEAM.rules,
                heroAttack: { ...night.heroAttack }, heroFieldRules: HERO_FIELD.skillTacticsRules,
                heroMovementRules: HERO_UNIFIED_WALK, heroRepositionRules: HERO_FIELD.repositionRules,
                heroDecisionRules: HERO_FIELD.decisionRules } };
            setHeroCombatRules(state, [reserveId]);
        }
        const spent = state.night.ammoSpent;
        if (spent) for (const tower of this.base.towers) {
            const kind = tower.kind;
            if (isPaidAmmo(kind) && !spent.includes(kind) && ammoRemaining(state, kind) === 0) tower.kind = STARTER_AMMO[0];
        }
        this.normalPace = nightPace(state.night);
        if (isAirdropRule(state.night.airdropRule)) this.airdrop = new Airdrop(state, this.normalPace);
        if (state.night.lizardChargeRules === LIZARD_CHARGE.rule) this.lizardChargeTicks = {
            windup: Math.round(LIZARD_CHARGE.windupSeconds * this.normalPace / RULE.step),
            dash: Math.round((state.wave.special?.id === "BOWLING" ? SPECIAL.bowling.dash : LIZARD_CHARGE.dashSeconds) * this.normalPace / RULE.step)
        };
        this.percentCombat = usesPercentCombat(state.night);
        this.strengthenedHeroSkills = isHeroSkillRules(state.night.heroSkills);
        const skillClock: HeroSkillClock | undefined = this.strengthenedHeroSkills
            ? seconds => Math.round(seconds * this.normalPace / RULE.step) : undefined;
        this.fixedMovement = state.night.paceRules === NIGHT_PACE.rules;
        this.unifiedHeroMovement = state.night.heroMovementRules === HERO_UNIFIED_WALK;
        this.rebalanced = state.wave.rhythm === WAVE_RHYTHM.rebalanced || state.wave.rhythm === WAVE_RHYTHM.cardTuned;
        this.road = roadFor(state.night.roadVersion);
        if (state.night.nanlouBossRules === NANLOU_BOSS.rule) this.nanlouToss = new NanlouToss(this.normalPace, this.road);
        if (state.night.princessBossRules === PRINCESS_BOSS.rule) this.princessCharm = new PrincessCharm(this.normalPace, state.rng.world);
        if (state.night.stumpBossRules === STUMP_BOSS.rule) this.stumpMud = new StumpMud(this.normalPace);
        if (state.night.floatfaceBossRules === FLOATFACE_BOSS.rule) this.floatfaceShift = new FloatfaceShift(this.normalPace, state.rng.world, this.road);
        if (state.night.tractorBossRules === TRACTOR_BOSS.rule) this.tractorRumble = new TractorRumble(this.normalPace, state.rng.world);
        this.protectZhaoReturn = isSixTowerRoad(this.road);
        const expanded = usesExpandedDefense(state);
        if (expanded || state.night.roadVersion === STRAIGHT_ROAD_V2)
            this.entranceRandom = new SeededRandom(appearanceSeed(STRAIGHT_ROAD.laneSeed, state.rng.world, state.day));
        this.ordinaryHealthScale = expanded ? expandedOrdinaryHealth(state.day) : 1;
        const pressure = usesHeroPressure(state.wave.rhythm);
        this.crowdHealth = pressure ? heroPressureScales(state.day) : undefined;
        this.wallHealthScale = usesWallApproach(state.wave.rhythm) ? wallApproachHealth(state.day) : 1;
        this.siegeHealthScale = usesSlowSiege(state.wave.rhythm) ? slowSiegeHealth(state.day) : 1;
        this.sustainedHealthScale = usesSustainedCombat(state.wave.rhythm) ? sustainedCombatHealth(state.day) : 1;
        this.heroCombat = heroCombatMode(state.wave.rhythm);
        const fightScale = expanded ? EXPANDED_DEFENSE.sortieScale * (pressure ? HERO_PRESSURE.action.sortieScale : 1) : 1;
        this.charge = this.road.pads.map(() => 1);
        this.fixedPace = usesFixedNightStats(state.wave.rhythm);
        this.waveDifficulty = state.wave.rhythm === undefined ? null : waveDifficulty(state.day, state.wave.rhythm);
        this.denseWave = this.waveDifficulty !== null || isDenseWave(state.wave.ordinaryHealthPercent);
        if (state.wave.special) this.special = new SpecialBattle(state, this.waveDifficulty!.count);
        this.olderEnemyPower = enemyPower(state.day);
        this.enemyHealthPercent = state.night.reinforcedEnemies
            ? Math.min(REINFORCED_NIGHT.maximumHealthPercent, REINFORCED_NIGHT.initialHealthPercent + (state.day - 1) * REINFORCED_NIGHT.healthPercentPerNight)
            : 100;
        this.patrol = state.night.patrolSkillStars !== 0 ? new Patrol(this.base, this.road) : null;
        const night = state.night, team = night.heroTeamRules === HERO_TEAM.rules ? night.activeHeroes : undefined;
        const coordinated = usesTeamForecasts(night.heroDecisionRules) || night.heroDecisionRules === HERO_FIELD.initialDecisionRules;
        if (night.heroDecisionRules !== undefined && (!coordinated || !(night.activeHero || team?.length) ||
            night.heroFieldRules !== HERO_FIELD.skillTacticsRules || night.heroMovementRules !== HERO_UNIFIED_WALK ||
            night.heroRepositionRules !== HERO_FIELD.repositionRules)) throw new Error("本场英雄协同决策快照无效");
        const heroMovement = this.fixedMovement ? NIGHT_PACE.movementBasis / this.normalPace : undefined;
        const uniformWalkSpeed = this.unifiedHeroMovement ? HERO.steadyMovement.walk * heroMovement! : undefined;
        const movementFor = (originalSpeed: number) => uniformWalkSpeed === undefined ? heroMovement : uniformWalkSpeed / originalSpeed;
        const intense = this.heroCombat;
        const modern = night.activeHero !== undefined || !!team, balanced = night.heroBalance === HERO_BALANCE;
        // 旧双人测试快照由智卓出战。更早尚未启用英雄的夜战维持原样。
        const selected = night.activeHero ?? (night.heroSortie ? HERO.actorId : night.deliveryHero ? DELIVERY_HERO.actorId : undefined);
        const hasHero = (id: HeroChoice) => team ? team.includes(id) : selected === id;
        const rotation = team ? new HeroRotation() : undefined;
        const departure = (id: HeroChoice) => rotation ? {
            firstTick: Math.round(team!.indexOf(id) * HERO_TEAM.entrySeconds / RULE.step), rotation
        } : undefined;
        const tour = (id: keyof typeof HERO_TEAM.profiles) => {
            const timing = departure(id);
            return timing ? { ...timing, ...HERO_TEAM.profiles[id] } : undefined;
        };
        if (hasHero(SIBEIER.actorId) && (night.sibeierPrayer !== SIBEIER.rule ||
            night.heroFieldRules !== HERO_FIELD.skillTacticsRules || night.paceRules !== NIGHT_PACE.rules ||
            !night.heroAttack?.[SIBEIER.actorId] || uniformWalkSpeed === undefined)) throw new Error("缺少四辈儿的祈祷快照");
        // 只缓存本场可复制队友的构造参数。重新创建独立的职业执行器，绝不复制当前连招、临时增益和投射物。
        const copies = hasHero(SIBEIER.actorId) ? new Map<HeroChoice, () => SibeierCopy["actor"]>() : null;
        const talent = (id: HeroChoice) => state.endless?.boosts["talent:" + id] ?? 0;
        const deploy = <T extends SibeierCopy["actor"]>(id: HeroChoice, value: number, create: (damage: number, copy: boolean) => T) => {
            if (copies) {
                copies.set(id, () => {
                    const b = this.base.endless;
                    const power = b?.flow ? 1 + (b.boosts[SIBEIER.actorId] || 0) / 100 : 1;
                    return create(Math.round(value * night.heroAttack![SIBEIER.actorId]! * power / 100), true);
                });
            }
            return create(value, false);
        };
        const melee = (id: typeof HERO.actorId | typeof SONGLEI.actorId) => {
            const electric = id === SONGLEI.actorId;
            const singleStrike = electric && night.songleiStrike === SONGLEI.singleStrike.rule;
            const base = night.heroAttack?.[id] ?? heroStrikeDamage(state.day, state.wave.rhythm, modern, electric, balanced);
            // 实例的命中伤害同时供组队索敌读取。存档仍保留升星后的基础值。
            return deploy(id, singleStrike ? base * SONGLEI.singleStrike.damageMultiplier : base,
                damage => new HeroSortie(damage, night.reinforcedEnemies === true, night.extendedHeroSortie, modern, id, tour(id), this.road, intense, fightScale, heroMovement,
                id === HERO.actorId && night.zhizhuoWhirl !== undefined
                        ? { pace: this.normalPace, seed: state.rng.world, day: state.day, rules: night.zhizhuoWhirl, radiusBonus: talent(id) } : undefined,
                    skillClock, songleiChainChance(night.heroSkills) + talent(SONGLEI.actorId), electric && (singleStrike || this.percentCombat), singleStrike, uniformWalkSpeed));
        };
        // 保持旧夜读取单个近战实例的接口。组队时宋磊有独立的出战状态。
        this.hero = hasHero(HERO.actorId) ? melee(HERO.actorId) : !team && hasHero(SONGLEI.actorId) ? melee(SONGLEI.actorId) : null;
        this.songLei = team && hasHero(SONGLEI.actorId) ? melee(SONGLEI.actorId) : null;
        const deliveryExpress = night.deliveryExpress === DELIVERY_EXPRESS.rule;
        this.delivery = hasHero(DELIVERY_HERO.actorId)
            ? deploy(DELIVERY_HERO.actorId, night.heroAttack?.[DELIVERY_HERO.actorId] ??
                (deliveryExpress ? DELIVERY_EXPRESS.damage : deliveryDamage(state.day, state.wave.rhythm, modern, balanced)),
                damage => new DeliverySortie(damage, modern,
                night.deliveryPatrol, false, undefined, tour(DELIVERY_HERO.actorId), this.road, intense, fightScale,
                continuousHeroField(night.heroFieldRules), heroMovement, skillClock, uniformWalkSpeed, deliveryExpress,
                night.deliveryRoadside, night.deliveryGateEntry === DELIVERY_GATE_ENTRY)) : null;
        this.zhao = hasHero(ZHAO.actorId)
            ? deploy(ZHAO.actorId, night.heroAttack?.[ZHAO.actorId] ?? zhaoDamage(state.day, state.wave.rhythm),
                damage => new DeliverySortie(damage, true, DELIVERY_PATROL_HUNT, true, night.zhaoReturn, tour(ZHAO.actorId), this.road, intense, fightScale, false, heroMovement,
                skillClock, uniformWalkSpeed)) : null;
        this.ernan = hasHero(ERNAN.actorId)
            ? deploy(ERNAN.actorId, night.heroAttack?.[ERNAN.actorId] ?? ernanDamage(state.day, state.wave.rhythm),
                damage => new ErnanSortie(damage, departure(ERNAN.actorId), this.road, intense, movementFor(ERNAN.walkSpeed), skillClock)) : null;
        this.zhaiyi = hasHero(ZHAIYI.actorId)
            ? deploy(ZHAIYI.actorId, night.heroAttack?.[ZHAIYI.actorId] ?? zhaiyiDamage(state.day, state.wave.rhythm),
                damage => new ZhaiyiSortie(damage, tour(ZHAIYI.actorId), this.road, intense, fightScale, movementFor(ZHAIYI.walkSpeed), skillClock)) : null;
        this.erbai = hasHero(ERBAI.actorId)
            ? deploy(ERBAI.actorId, night.heroAttack?.[ERBAI.actorId] ?? erbaiDamage(state.day, state.wave.rhythm),
                damage => new ErbaiSortie(damage, this.road, tour(ERBAI.actorId), fightScale, heroPressureAction(intense)?.erbaiReach,
                state.wave.rhythm === WAVE_RHYTHM.cardTuned ? CARD_ERBAI_INTERVAL : this.rebalanced ? REBALANCED_ERBAI_INTERVAL : 1,
                movementFor(ERBAI.walkSpeed), skillClock, night.erbaiCombat)) : null;
        if (hasHero(XUCHAO.actorId) && (!isXuchaoRules(night.xuchao?.rules) ||
            !night.heroAttack?.[XUCHAO.actorId] || !continuousHeroField(night.heroFieldRules)))
            throw new Error(`缺少${XUCHAO.givenName}的战前快照`);
        this.xuchao = hasHero(XUCHAO.actorId)
            ? deploy(XUCHAO.actorId, night.heroAttack![XUCHAO.actorId]!,
                damage => new XuchaoSortie(damage, night.xuchao!, this.road, state.rng.world, state.day,
                heroMovement, skillClock, this.normalPace, night.combatRules === PERCENT_COMBAT_RULES_V1, uniformWalkSpeed))
            : null;
        const danceRule = night.longlongDance;
        if (hasHero(LONGLONG.actorId) && (!danceRule || !Object.prototype.hasOwnProperty.call(LONGLONG_DANCE_RULES, danceRule) ||
            !night.heroAttack?.[LONGLONG.actorId] || !tacticalHeroField(night.heroFieldRules)))
            throw new Error("缺少龙龙的战前快照");
        this.dance = hasHero(LONGLONG.actorId)
            ? new HeroDance(Math.round(LONGLONG_DANCE_RULES[danceRule!].seconds * this.normalPace / RULE.step), danceRule) : null;
        this.longlong = this.dance
            ? deploy(LONGLONG.actorId, night.heroAttack![LONGLONG.actorId]!,
                (damage, copy) => new LonglongSortie(damage, this.road, copy ? new HeroDance(this.dance!.duration, danceRule!) : this.dance!, state.rng.world, state.day, movementFor(this.dance!.rules.walkSpeed) ?? 1))
            : null;
        const zhouboRule = night.zhouboDemon;
        if (hasHero(ZHOUBO.actorId) && (!zhouboRule || !Object.prototype.hasOwnProperty.call(ZHOUBO_DEMON_RULES, zhouboRule) ||
            night.heroFieldRules !== HERO_FIELD.skillTacticsRules || night.paceRules !== NIGHT_PACE.rules ||
            !night.heroAttack?.[ZHOUBO.actorId])) throw new Error("缺少周博的战前快照");
        this.zhoubo = hasHero(ZHOUBO.actorId)
            ? deploy(ZHOUBO.actorId, night.heroAttack![ZHOUBO.actorId]!,
                (damage, copy) => new ZhouboSortie(damage, this.road, state.rng.world, state.day,
                this.normalPace, uniformWalkSpeed ?? HERO.steadyMovement.walk * NIGHT_PACE.movementBasis / this.normalPace,
                ZHOUBO_DEMON_RULES[zhouboRule!], copy ? undefined : this.dance ?? undefined,
                    zhouboTransformTrial ? ZHOUBO_TRANSFORM_TRIAL_CHANCE : ZHOUBO_DEMON_RULES[zhouboRule!].chancePercent + talent(ZHOUBO.actorId))) : null;
        if (hasHero(ERJIE.actorId) && ((night.erjieCombat !== ERJIE.rule && night.erjieCombat !== ERJIE.legacy.rule) || night.heroFieldRules !== HERO_FIELD.skillTacticsRules ||
            !night.heroAttack?.[ERJIE.actorId] || uniformWalkSpeed === undefined || night.paceRules !== NIGHT_PACE.rules))
            throw new Error("缺少二姐战前快照");
        this.erjie = hasHero(ERJIE.actorId) ? deploy(ERJIE.actorId, night.heroAttack![ERJIE.actorId]!,
            damage => new ErjieSortie(damage, this.road, state.rng.world, state.day, uniformWalkSpeed!, this.normalPace, night.erjieCombat === ERJIE.rule)) : null;
        if (hasHero(MAGUOCHENG.actorId) && ((!night.maguochengCombat || !Object.prototype.hasOwnProperty.call(MAGUOCHENG_SLAM_RULES, night.maguochengCombat)) ||
            night.heroFieldRules !== HERO_FIELD.skillTacticsRules || !night.heroAttack?.[MAGUOCHENG.actorId] ||
            uniformWalkSpeed === undefined)) throw new Error("缺少马国成战前快照");
        this.maguocheng = hasHero(MAGUOCHENG.actorId) ? deploy(MAGUOCHENG.actorId, night.heroAttack![MAGUOCHENG.actorId]!,
                damage => new MaguochengSortie(damage, this.road, state.rng.world, state.day, uniformWalkSpeed!, this.normalPace, night.maguochengCombat!)) : null;
        if (hasHero(CAODAZHUANG.actorId) && ((night.caodazhuangCombat !== CAODAZHUANG.rule && night.caodazhuangCombat !== CAODAZHUANG.legacy.rule) ||
            night.heroFieldRules !== HERO_FIELD.skillTacticsRules || night.paceRules !== NIGHT_PACE.rules ||
            !night.heroAttack?.[CAODAZHUANG.actorId] || uniformWalkSpeed === undefined ||
            night.returnPoint?.coins !== state.coins)) throw new Error("缺少曹大壮的战前快照");
        this.caodazhuang = hasHero(CAODAZHUANG.actorId) ? deploy(CAODAZHUANG.actorId, night.heroAttack![CAODAZHUANG.actorId]!,
                (damage, copy) => new CaodazhuangSortie(damage, this.road, state.rng.world, state.day, uniformWalkSpeed!, this.normalPace, copy ? 0 : night.returnPoint!.coins,
                    night.caodazhuangCombat!)) : null;
        if (hasHero(MINGBO.actorId) && (!isMingboCoinRule(night.mingboCoins) ||
            night.heroFieldRules !== HERO_FIELD.skillTacticsRules || night.paceRules !== NIGHT_PACE.rules ||
            !night.heroAttack?.[MINGBO.actorId] || uniformWalkSpeed === undefined)) throw new Error("缺少明波的战前快照");
        this.mingbo = hasHero(MINGBO.actorId)
            ? deploy(MINGBO.actorId, night.heroAttack![MINGBO.actorId]!,
                damage => new MingboSortie(damage, this.road, state.rng.world, state.day, uniformWalkSpeed!, night.mingboCoins!)) : null;
        if (hasHero(MENGZHAOYI.actorId) && (!validMengzhaoyiTotemRule(night.mengzhaoyiTotem) ||
            night.heroFieldRules !== HERO_FIELD.skillTacticsRules || night.paceRules !== NIGHT_PACE.rules ||
            !night.heroAttack?.[MENGZHAOYI.actorId] || uniformWalkSpeed === undefined)) throw new Error("缺少孟昭易图腾的战前快照");
        this.mengzhaoyi = hasHero(MENGZHAOYI.actorId) ? deploy(MENGZHAOYI.actorId, night.heroAttack![MENGZHAOYI.actorId]!,
                damage => new MengzhaoyiSortie(damage, this.road, state.rng.world, state.day, this.normalPace, uniformWalkSpeed!, night.mengzhaoyiTotem)) : null;
        if (hasHero(HANDA.actorId) && (night.handa !== HANDA.rule || !night.mapLighting ||
            night.heroFieldRules !== HERO_FIELD.skillTacticsRules || night.paceRules !== NIGHT_PACE.rules ||
            !night.heroAttack?.[HANDA.actorId] || uniformWalkSpeed === undefined)) throw new Error("缺少韩达的昼夜快照");
        this.handa = hasHero(HANDA.actorId) ? deploy(HANDA.actorId, night.heroAttack![HANDA.actorId]!,
            damage => new HandaSortie(Math.ceil(damage * (1 + talent(HANDA.actorId) / 100)), night.mapLighting === BATTLE_LIGHTING.day, this.road, uniformWalkSpeed!, this.normalPace)) : null;
        this.sibeier = copies ? new SibeierSortie(this.road, state.rng.world, state.day, this.normalPace, uniformWalkSpeed!, id => {
            const actor = copies.get(id)!();
            if (actor instanceof ZhouboSortie) actor.transformedAt = -Infinity;
            if (actor instanceof HandaSortie && !actor.ranged) actor.transformAt = -Infinity;
            return actor;
        }, this.base.endless?.boosts) : null;
        if (state.endless) this.refreshHeroTalents();
        const zhoubo = this.zhoubo;
        const teamBoost: HeroAttackBoostSource | undefined = zhoubo?.advanceSupport ? { at: tick => {
            const base = this.dance?.at(tick) ?? BASE_HERO_COMBAT;
            const attackAuraBonusPercent = this.zhoubo?.attackAuraBonusAt(tick) ?? 0;
            return attackAuraBonusPercent ? { ...base, attackAuraBonusPercent } : base;
        } } : this.dance ?? undefined;
        if (teamBoost) {
            for (const actor of [this.hero, this.songLei, this.ernan, this.erbai, this.zhaiyi, this.delivery, this.zhao, this.xuchao, this.mingbo, this.handa, this.erjie, this.maguocheng, this.caodazhuang]) {
                if (actor) actor.teamBoost = teamBoost;
            }
            if (this.xuchao) this.xuchao.summonFieldActor.teamBoost = teamBoost;
            // 追踪音符也要吃到本轮舞蹈伤害。先接入一次，再叠加图腾、空投和祈祷。
            if (this.longlong && (zhoubo?.advanceSupport || this.longlong.dance.beat)) this.longlong.teamBoost = teamBoost;
        }
        if (this.mengzhaoyi) {
            this.mengzhaoyi.teamBoost = teamBoost;
            const buff = MENGZHAOYI_TOTEM.buff;
            for (const actor of [this.hero, this.songLei, this.ernan, this.erbai, this.zhaiyi, this.delivery, this.zhao,
                this.xuchao, this.longlong, this.zhoubo, this.mingbo, this.mengzhaoyi, this.handa, this.erjie, this.maguocheng, this.caodazhuang]) {
                if (!actor) continue;
                this.movingAllies.push(actor);
                const previous = actor === zhoubo ? this.dance : actor.teamBoost;
                actor.teamBoost = { at: tick => {
                    const base = previous?.at(tick) ?? BASE_HERO_COMBAT;
                    return this.mengzhaoyi?.inTotem("buff", actor.position, tick) ? { ...base,
                        attackSpeed: base.attackSpeed * buff.attackSpeed, totemAttackSpeed: buff.attackSpeed,
                        totemDamageScale: buff.damage } : base;
                } };
            }
        }
        if (night.heroFieldRules !== undefined) {
            const slots = {
                [HERO.actorId]: "hero", [SONGLEI.actorId]: team ? "songLei" : "hero",
                [DELIVERY_HERO.actorId]: "delivery", [ZHAO.actorId]: "zhao", [ERNAN.actorId]: "ernan",
                [ZHAIYI.actorId]: "zhaiyi", [ERBAI.actorId]: "erbai", [XUCHAO.actorId]: "xuchao",
                [LONGLONG.actorId]: "longlong", [ZHOUBO.actorId]: "zhoubo", [MINGBO.actorId]: "mingbo",
                [MENGZHAOYI.actorId]: "mengzhaoyi", [HANDA.actorId]: "handa", [MAGUOCHENG.actorId]: "maguocheng", [ERJIE.actorId]: "erjie",
                [CAODAZHUANG.actorId]: "caodazhuang", [SIBEIER.actorId]: "sibeier"
            } as const;
            const roster = (team ?? [selected!]).map(id => [id, this[slots[id]]!] as [HeroChoice, FieldActor]);
            const drop = this.airdrop;
            if (drop) {
                // 队伍加成完成后再套空投，保留每位英雄自己的光环和图腾资格。
                for (const [, actor] of roster) {
                    const previous = actor.teamBoost ?? actor.dance;
                    actor.teamBoost = { at: tick => drop.at(tick, previous?.at(tick)) };
                    if (!this.mengzhaoyi) this.movingAllies.push(actor);
                }
                if (this.handa) this.handa.copySupply = drop;
                if (this.xuchao) {
                    const summon = this.xuchao.summonFieldActor, previous = summon.teamBoost;
                    summon.teamBoost = { at: tick => drop.at(tick, previous?.at(tick)) };
                }
            }
            const run = this.base.endless;
            if (run) for (const [id, actor] of roster) {
                const previous = actor.teamBoost ?? actor.dance;
                actor.teamBoost = {
                    at: tick => {
                        const base = previous?.at(tick) ?? BASE_HERO_COMBAT;
                        const perks = run.boosts;
                        const speed = 1 + (perks["speed:" + id] || 0) / 100;
                        const range = 1 + (perks["reach:" + id] || 0) / 100;
                        const power = run.flow ? 1 + ((perks[id] || 0) + (perks.all || 0)) / 100 : 1;
                        return { ...base, attackSpeed: base.attackSpeed * speed, range: base.range * range, damage: base.damage * power };
                    }
                };
                if (!this.movingAllies.includes(actor)) this.movingAllies.push(actor);
            }
            if (this.sibeier) for (const [id, actor] of roster) {
                if (id !== SIBEIER.actorId) this.sibeier.registerAlly(id, actor);
                if (!this.movingAllies.includes(actor)) this.movingAllies.push(actor);
            }
            if (reserveId) {
                // 缓存的同一实例保留完整技能与增益连接。离场前后不对战斗循环和渲染暴露。
                const key = slots[reserveId], actor = this[key]!;
                this.reserve = { id: reserveId, actor, setActive: active => {
                    (this[key] as FieldActor | null) = active ? actor : null;
                } };
                roster.pop(); // 临时席始终追加在正式队尾，落地才加入调度器。
                this.reserve.setActive(false);
            }
            this.scheduler = tacticalHeroField(night.heroFieldRules)
                ? new HeroFieldDirector(this.road, roster, this.normalPace, state.wave.rhythm, this.dance ?? undefined,
                    night.heroFieldRules === HERO_FIELD.skillTacticsRules, night.heroRepositionRules === HERO_FIELD.repositionRules,
                    night.heroDecisionRules)
                : new HeroScheduler(this.road, roster, fightScale, night.heroFieldRules !== HERO_FIELD.rules,
                    continuousHeroField(night.heroFieldRules), state.wave.rhythm);
        } else this.scheduler = null;
        this.tacticNumbers = tacticEffects(state.wave.rhythm);
        const loadout = [state.night.tactic, ...(state.night.extraSlots ?? [])];
        this.tactics = loadout.filter(id => id !== null).map(id =>
            ({ ...tacticDefinition(id, state.wave!.rhythm ?? WAVE_RHYTHM.fixed, this.normalPace, this.percentCombat) }));
        if (state.endless) for (const t of this.tactics) {
            t.cooldownSeconds *= 1 - (state.endless.boosts["cd:" + t.id] || 0) / 100;
            t.ticks = Math.round(t.ticks * (1 + (state.endless.boosts["time:" + t.id] || 0) / 100));
        }
        this.tactic = this.tactics[0];
        this.gate = state.gate;
        const flow = this.base.endless?.flow;
        if (flow) {
            for (const [id, uses] of Object.entries(flow.casts)) this.personal.set(id, { uses, readyAt: 0 });
            for (const kind of flow.active) this.spawn(kind, 0, appearanceSeed(ENDLESS.waveSeed, state.rng.world, flow.spawned, this.seq));
            if (flow.repeated && this.patrol?.spin) this.patrol.spin.repeats = 0;
        }
    }

    private refreshHeroTalents() {
        const b = this.base.endless!.boosts;
        const talent = (id: HeroChoice) => b["talent:" + id] || 0;
        // 从战前原值重算，避免反复取整导致重进前后伤害不同。
        if (this.base.endless!.flow) {
            if (this.xuchao) this.xuchao.setSummonDamage(Math.ceil(this.base.night!.xuchao!.summonDamage * (1 + talent(XUCHAO.actorId) / 100)));
            if (this.handa) this.handa.setNightDamage(Math.ceil(this.base.night!.heroAttack![HANDA.actorId]! * (1 + talent(HANDA.actorId) / 100)));
        }
        if (this.delivery) this.delivery.splashBonus = talent(DELIVERY_HERO.actorId);
        if (this.zhao) this.zhao.liftBonus = talent(ZHAO.actorId);
        if (this.ernan) this.ernan.spiceBonus = talent(ERNAN.actorId);
        if (this.zhaiyi) this.zhaiyi.auraBonus = talent(ZHAIYI.actorId);
        if (this.erbai) this.erbai.swingBonus = talent(ERBAI.actorId);
        if (this.longlong) this.longlong.danceBonus = talent(LONGLONG.actorId);
        if (this.mingbo) this.mingbo.gainBonus = talent(MINGBO.actorId);
        if (this.mengzhaoyi) this.mengzhaoyi.totemBonus = talent(MENGZHAOYI.actorId);
        if (this.erjie) this.erjie.uppercutBonus = talent(ERJIE.actorId);
        if (this.maguocheng) this.maguocheng.slamBonus = talent(MAGUOCHENG.actorId);
        if (this.caodazhuang) this.caodazhuang.burstBonus = talent(CAODAZHUANG.actorId);
        if (this.longlong) this.longlong.endlessReach = 1 + (b["reach:" + LONGLONG.actorId] || 0) / 100;
        this.refreshPunchTiming();
    }
    private refreshPunchTiming() {
        const b = this.base.endless!.boosts;
        // 正在播放的音符和连拳按起手时钟结算，下一次起手才采用新攻速。
        if (this.longlong && !this.longlong.fieldBusy(this.tick)) this.longlong.endlessSpeed = 1 + (b["speed:" + LONGLONG.actorId] || 0) / 100;
        if (this.erjie && !this.erjie.fieldBusy(this.tick)) this.erjie.endlessSpeed = 1 + (b["speed:" + ERJIE.actorId] || 0) / 100;
        if (this.maguocheng && !this.maguocheng.fieldBusy(this.tick)) this.maguocheng.endlessSpeed = 1 + (b["speed:" + MAGUOCHENG.actorId] || 0) / 100;
    }
    applyFlightUpgrade(id: string, amount: number) {
        const run = this.base.endless!, b = run.boosts;
        this.refreshHeroTalents();
        const scale = b[id] ? (100 + b[id]) / (100 + b[id] - amount) : 1;
        if (id === "talent:" + HERO.actorId) this.hero?.extendWhirl(scale);
        if (id === "talent:" + SONGLEI.actorId) this.songLei?.addChainChance(amount);
        if (id === "talent:" + ZHOUBO.actorId) this.zhoubo?.addTransformChance(amount);
        if (id === "repair" || id === "capacity") this.gate += amount;
        if (id === GOLD.repeat && this.patrol?.spin) this.patrol.spin.repeats = 1;
        if (id === "spin" || id === "spinRange" || id === "ready") this.patrol?.refreshSupply(this.base, this.tick);
        for (const t of this.tactics) {
            if (id === "cd:" + t.id || id === "time:" + t.id) {
                const def = tacticDefinition(t.id, this.base.wave!.rhythm ?? WAVE_RHYTHM.fixed, this.normalPace, this.percentCombat);
                t.cooldownSeconds = def.cooldownSeconds * (1 - (b["cd:" + t.id] || 0) / 100);
                t.ticks = Math.round(def.ticks * (1 + (b["time:" + t.id] || 0) / 100));
            }
        }
    }
    /** 补充限次技能并更新弹药预算。不打断正在施放的技能或重置冷却。 */
    recordEndlessUses() {
        const run = this.base.endless!, f = run.flow!;
        f.casts = {};
        for (const [id, clock] of this.personal) if (clock.uses) f.casts[id] = clock.uses;
        f.repeated = !!(run.boosts[GOLD.repeat] && this.patrol?.spin && !this.patrol.spin.repeats);
    }
    advanceEndlessTier() {
        for (const clock of this.personal.values()) clock.uses = 0;
        if (this.patrol?.spin) this.patrol.spin.repeats = this.base.endless!.boosts[GOLD.repeat] || 0;
    }
    meleeHero(id: HeroChoice) {
        return this.hero?.actorId === id ? this.hero : this.songLei?.actorId === id ? this.songLei : null;
    }
    get deployedHeroes() {
        // 首次合成的试用记录只产生于使用上阵调度的新夜；旧夜沿用已公开的英雄资料。
        const night = this.base.night!;
        const active = (night.activeHeroes ?? (night.activeHero ? [night.activeHero] : [])).filter(id => this.scheduler?.entered(id));
        if (this.heroDrop && this.scheduler?.entered(this.heroDrop.id)) active.push(this.heroDrop.id);
        return active;
    }
    heroReady(id: HeroChoice): boolean {
        if (this.scheduler) return this.scheduler.visible(id);
        if (id === DELIVERY_HERO.actorId) return this.delivery?.ready === true;
        if (id === ZHAO.actorId) return this.zhao?.ready === true;
        if (id === ZHAIYI.actorId) return this.zhaiyi?.ready === true;
        if (id === ERBAI.actorId) return this.erbai?.ready === true;
        if (id === ERNAN.actorId) return this.ernan?.ready === true;
        return this.meleeHero(id)?.ready === true;
    }
    /** 失败战报计入已经登场和待入场的增援，含首领召出的敌人。 */
    get totalEnemies() { return this.seq + this.pendingCount; }
    get pendingCount() { return this.base.wave!.entries.length - this.cursor + this.queued.length + (this.nanlouToss?.flights.length ?? 0); }
    get tacticCooldownTicks() { return this.tactics.length ? this.cooldownFor(this.tactics[0].id) : 0; }
    get canCastTactic() { return this.tactics.length > 0 && this.canCast(this.tactics[0].id); }
    get mindLocked() { return !this.outcome && !!tacticClock(this, "MIND_LOCK")?.bellTicks; }
    /** 入群横幅固定显示施放时的人数。常驻状态只显示还活着的成员。 */
    get groupJoined() { return this.group?.members.length; }
    get groupSize() { return this.group ? this.group.members.reduce((n, e) => n + Number(e.hp > 0), 0) : 0; }
    get groupAge() {
        if (this.group) {
            const clock = tacticClock(this, "DAMAGE_SHARE")!;
            return (clock.tactic!.ticks - clock.bellTicks) * RULE.step / this.normalPace;
        }
    }
    get wavePoisoned() { return this.poison !== null; }
    isPoisoned(seq: number) { return !this.outcome && !!this.poison?.targets.has(seq); }
    usesLeftFor(tactic: TacticDefinition) {
        return tactic.usesPerNight === undefined ? null : tactic.usesPerNight + (this.base.endless?.boosts[GOLD.cast + tactic.id] || 0) - (this.personal.get(tactic.id)?.uses ?? 0);
    }
    cooldownFor(id: string) { return Math.max(0, (this.personal.get(id)?.readyAt ?? 0) - this.tick); }
    canCast(id: string) {
        const tactic = this.tactics.find(t => t.id === id);
        if (!tactic || this.outcome || this.usesLeftFor(tactic) === 0 || this.cooldownFor(id) > 0) return false;
        if (this.bellTicks > 0 && (!this.permitPending || this.tactic?.id === id)) return false;
        if (tactic.effect !== "DAMAGE_SHARE") return true;
        let eligible = 0;
        for (const e of this.enemies) if (this.canHitEnemy(e) && ++eligible >= GROUP_CHAT.minReady) return true;
        return false;
    }
    /** 与扣血判定共用：最后一个有效步保护该步全部触门者，步末才减时。 */
    get gateProtected() { return !this.outcome && !!tacticClock(this, "GATE_INVULNERABLE")?.bellTicks; }
    /** 画面读取上个已处理的战斗步。胜利结算和修门仍使用真实耐久。 */
    get effectiveGate() { return Math.max(0, this.gateAt(this.tick - 1)); }
    private gateAt(tick: number) {
        return this.gate - (!this.outcome ? this.tractorRumble?.at(tick)?.withheld ?? 0 : 0);
    }
    bell(id = this.tactics[0]?.id, at?: RoadPoint) {
        if (!id || !this.canCast(id)) return false;
        const tactic = this.tactics.find(t => t.id === id)!;
        if (tactic.effect === "TIMED_BLAST" && (!at || !this.road.onBattleRoad(at))) return false;
        // 人数、冷却、次数和落点均有效后才扣本次机会。粪球使用当前夜规则和实际道路长度确定时长。
        const scatter = this.base.night!.dungRollRules === LAOTANER.scatter.rule;
        const bellTicks = tactic.effect === "LAOTANER_CHARGE" ? laotanerChargeTicks(this.road.length, this.normalPace, scatter) : tactic.ticks;
        if (this.permitPending) {
            this.extraCast = { tactic, bellTicks };
            this.permitArmed = false;
            this.usedItem = true;
            this.permitAt = this.tick;
        } else {
            this.tactic = tactic;
            this.bellTicks = bellTicks;
        }
        this.personal.set(id, { uses: (this.personal.get(id)?.uses ?? 0) + 1, readyAt: this.tick + tacticCooldownTicks(tactic, this.normalPace) });
        if (tactic.effect === "TIMED_BLAST") this.blastAt = { ...at! };
        if (tactic.effect === "LAOTANER_CHARGE") {
            const seed = scatter ? appearanceSeed(LAOTANER.scatter.seedDomain, this.base.rng.world, this.base.run, this.base.day, this.tick) : undefined;
            this.laotaner = new LaotanerCharge(this.road, this.tick, this.normalPace, seed);
        }
        if (tactic.effect === "DAMAGE_SHARE") {
            const pool = this.enemies.filter(e => this.canHitEnemy(e));
            const random = new SeededRandom(appearanceSeed(GROUP_CHAT.seedDomain, this.base.rng.world, this.base.run, this.base.day, this.tick));
            const limit = Math.min(pool.length, GROUP_CHAT.maxGroup);
            const members = limit <= GROUP_CHAT.minGroup ? pool :
                random.choices(pool, GROUP_CHAT.minGroup + random.range(limit - GROUP_CHAT.minGroup + 1));
            for (const e of members) e.groupStartHp = e.hp;
            this.group = { members, interval: tactic.ticks / GROUP_CHAT.rounds };
        }
        if (tactic.effect === "DRAGON_POISON") {
            this.poison = { targets: new Map(), extraSeconds: 0 };
            for (const enemy of this.enemies) if (this.canHitEnemy(enemy)) this.infect(enemy.seq);
        }
        this.tasks?.cast(id);
        return true;
    }
    /** 先汇总半秒内的实际掉血（保留阵亡者本轮的有效伤害），再扣除各自那份。
     * 统一在所有攻击后写血量和下轮基数，避免共享伤害回传，或多段小伤害逐次取整。 */
    private settleGroup(members: Enemy[]) {
        let total = 0;
        for (const e of members) total += e.groupStartHp! - Math.max(0, e.hp);
        const hurt: Enemy[] = [];
        for (const e of members) {
            if (this.canHitEnemy(e)) {
                const received = total - (e.groupStartHp! - e.hp);
                const percent = ENEMIES[e.kind].boss ? GROUP_CHAT.bossPercent : GROUP_CHAT.ordinaryPercent;
                const damage = Math.floor(received * percent / 100);
                if (damage > 0) {
                    e.hp = Math.max(0, e.hp - damage);
                    hurt.push({ ...e });
                }
            }
            e.groupStartHp = Math.max(0, e.hp);
        }
        if (hurt.length) this.feedback.push({ type: "groupShare", hurt });
    }
    private endGroup() {
        if (!this.group) return;
        for (const e of this.group.members) delete e.groupStartHp;
        this.group = undefined;
    }
    private infect(seq: number) {
        const spec = this.tacticNumbers.poison, poisonedAt = this.tick - 1;
        this.poison?.targets.set(seq, {
            nextTick: poisonedAt + spec.intervalTicks,
            lastTick: poisonedAt + spec.seconds * spec.intervalTicks
        });
    }
    /** 回送从抬起到落地前整段保护。静止击飞和旧夜回放沿用各自规则。 */
    zhaoReturnProtected(enemy: Enemy) {
        return this.protectZhaoReturn && enemy.zhaoLift?.route !== undefined && zhaoAirborne(enemy, this.tick);
    }
    private canHitEnemy(enemy: Enemy) { return enemy.hp > 0 && !enemy.maguochengHeld && !this.zhaoReturnProtected(enemy); }
    snailTauntAt(tower: number): Readonly<{ enemy: Enemy; startTick: number }> | undefined {
        const taunt = this.tauntedTowers.get(tower);
        if (taunt && this.canHitEnemy(taunt.enemy) && this.base.towers[tower].kind) return taunt;
    }
    private updateSnailTaunts() {
        if (this.base.night!.snailTauntRules !== SNAIL_TAUNT.rule) return;
        const snails = this.enemies.filter(e => e.kind === SNAIL_TAUNT.kind && this.canHitEnemy(e));
        if (!snails.length) { this.tauntedTowers.clear(); return; }
        const ranges = this.road.pads.map((_, index) => {
            const tower = this.base.towers[index];
            return tower.kind ? towerStats(this.base, tower.kind, tower.level).range : -1;
        });
        for (const [index, { enemy }] of this.tauntedTowers) {
            const from = this.road.pads[index], to = enemyPoint(enemy);
            if (!this.canHitEnemy(enemy) || Math.hypot(from.x - to.x, from.y - to.y) > ranges[index])
                this.tauntedTowers.delete(index);
        }
        snails.sort((a, b) => b.progress - a.progress || a.seq - b.seq);
        for (const enemy of snails) {
            if (this.usedSnailTaunts.has(enemy.seq)) continue;
            const to = enemyPoint(enemy);
            const targets = this.road.pads.map((from, index) => ({ index, distance: Math.hypot(from.x - to.x, from.y - to.y) }))
                .filter(({ index, distance }) => distance <= ranges[index] && !this.tauntedTowers.has(index))
                .sort((a, b) => a.distance - b.distance || a.index - b.index).slice(0, SNAIL_TAUNT.maxTowers);
            if (!targets.length) continue;
            this.usedSnailTaunts.add(enemy.seq);
            for (const { index } of targets) this.tauntedTowers.set(index, { enemy, startTick: this.tick });
        }
    }
    private tickPoison() {
        const poison = this.poison;
        if (!poison?.targets.size) return 0;
        const spec = this.tacticNumbers.poison, hurt: Enemy[] = [];
        let kills = 0;
        for (const enemy of this.enemies) {
            const timer = poison.targets.get(enemy.seq);
            if (!timer) continue;
            if (enemy.hp > 0 && this.tick === timer.nextTick) {
                timer.nextTick += spec.intervalTicks;
                if (this.canHitEnemy(enemy)) {
                    const permille = ENEMIES[enemy.kind].boss ? spec.bossPermille : spec.smallPermille;
                    const damage = Math.floor(enemy.maxHp * permille / 1000);
                    enemy.hp -= damage;
                    if (damage > 0) hurt.push({ ...enemy });
                }
            }
            if (enemy.hp <= 0) { kills++; poison.targets.delete(enemy.seq); }
        }
        if (hurt.length) this.feedback.push({ type: "poison", hurt });
        return kills;
    }
    private extendPoison(kills: number) {
        const poison = this.poison;
        if (!kills || !poison?.targets.size) return;
        const { intervalTicks, maxExtraSeconds } = this.tacticNumbers.poison;
        const extra = Math.min(kills, maxExtraSeconds - poison.extraSeconds);
        if (!extra) return;
        poison.extraSeconds += extra;
        for (const timer of poison.targets.values()) timer.lastTick += extra * intervalTicks;
        const clock = tacticClock(this, "DRAGON_POISON");
        if (clock?.bellTicks) clock.bellTicks += extra * intervalTicks;
    }
    private detonate(at: RoadPoint) {
        const hurt: Enemy[] = [];
        for (const e of this.enemies) {
            if (!this.canHitEnemy(e)) continue;
            const foot = enemyPoint(e), distance = Math.hypot(foot.x - at.x, foot.y - at.y);
            if (distance > this.tacticNumbers.blast.radius) continue;
            const percent = ENEMIES[e.kind].boss ? PERCENT_TACTIC_DAMAGE.blastBoss : PERCENT_TACTIC_DAMAGE.blastOrdinary;
            e.hp = this.percentCombat ? Math.max(0, e.hp - Math.floor(e.maxHp * percent / 100)) : 0;
            hurt.push({ ...e });
        }
        this.feedback.push({ type: "blast", at, hurt, tick: this.tick });
        this.blastAt = null;
    }

    private scheduledTacticDamage(threats: Iterable<FieldThreat>) {
        const impacts: FieldImpact[] = [], blastTick = this.tick + (this.blastAt ? tacticClock(this, "TIMED_BLAST")!.bellTicks : 0) - 1;
        for (const threat of threats) {
            const enemy = threat.target.enemy, boss = ENEMIES[enemy.kind].boss;
            const deadline = Math.min(threat.gateTick, (threat.exitTick ?? Infinity) - 1);
            if (this.blastAt && blastTick <= deadline) {
                const foot = threat.at(blastTick);
                if (Math.hypot(foot.x - this.blastAt.x, foot.y - this.blastAt.y) <= this.tacticNumbers.blast.radius) {
                    const percent = boss ? PERCENT_TACTIC_DAMAGE.blastBoss : PERCENT_TACTIC_DAMAGE.blastOrdinary;
                    impacts.push({ seq: enemy.seq, tick: blastTick, damage: this.percentCombat ? Math.floor(enemy.maxHp * percent / 100) : enemy.hp });
                }
            }
            const zhoubo = this.zhoubo;
            if (zhoubo && zhoubo.burnAt !== null && zhoubo.burnAt <= deadline)
                impacts.push({ seq: enemy.seq, tick: zhoubo.burnAt, damage: zhoubo.burnDamage(enemy) });
            const poison = this.poison?.targets.get(enemy.seq);
            if (poison && poison.nextTick <= poison.lastTick && poison.nextTick <= deadline) {
                const spec = this.tacticNumbers.poison, permille = boss ? spec.bossPermille : spec.smallPermille;
                impacts.push({ seq: enemy.seq, tick: poison.nextTick, damage: Math.floor(enemy.maxHp * permille / 1000) });
            }
        }
        return impacts;
    }

    private towerChargeSpeed(at: RoadPoint, tick: number) {
        let speed = 1;
        const boost = tacticClock(this, "ATTACK_SPEED");
        if (boost?.tactic?.effect === "ATTACK_SPEED" && tick < this.tick + boost.bellTicks) speed *= boost.tactic.multiplier;
        if (this.enemies.some(enemy => enemyDisruptsTower(enemy, at)))
            speed *= this.rebalanced ? BATTLE_BALANCE.wave.disruptRate : RULE.disruptSpeed;
        return speed;
    }

    private towerOpportunities(threat: FieldThreat, from: number, through: number) {
        through = Math.min(through, threat.gateTick - 1, (threat.exitTick ?? Infinity) - 1);
        if (through < from) return 0;
        let hits = 0;
        for (const [index, at] of this.road.pads.entries()) {
            const tower = this.base.towers[index];
            if (!tower.kind) continue;
            const stats = towerStats(this.base, tower.kind, tower.level);
            // 再等一发时用当前塔的状态。过战技结束点按无攻速战技估算。
            const gain = RULE.step * this.towerChargeSpeed(at, through) / stats.interval;
            const pea = this.peaVolleys.get(index);
            const chargeStart = pea ? pea.next + (pea.remaining - 1) * pea.spacing + 1 : this.tick;
            const first = chargeStart + Math.max(0, Math.ceil((1 - this.charge[index]) / gain) - 1);
            const cadence = Math.max(1, Math.ceil(1 / gain));
            const arrival = first + Math.max(0, Math.ceil((from - first) / cadence)) * cadence;
            for (let step = arrival; step <= through && step < arrival + cadence * HERO_SKILL_TACTICS.usefulTowerHits; step += cadence) {
                const point = threat.at(step);
                if (Math.hypot(point.x - at.x, point.y - at.y) <= stats.range) hits++;
                if (hits >= HERO_SKILL_TACTICS.usefulTowerHits) return hits;
            }
        }
        return hits;
    }
    private towerHit(enemy: Enemy, baseDamage: number, towerDamageScale: number, towerAuraBonus: number, direct?: TowerKind) {
        const spiceMultiplier = this.strengthenedHeroSkills ? 1 + HERO_SKILLS.ernan.damageBonus / 100
            : straightHeroEffects(this.heroCombat)?.spiceMultiplier ?? ERNAN.spice.multiplier;
        const damage = baseDamage * (spiced(enemy, this.tick) ? spiceMultiplier : 1) * towerDamageScale;
        const hit = Math.max(1, Math.floor(towerAuraBonus ? damage * (100 + towerAuraBonus) / 100 : damage));
        enemy.hp -= hit;
        if (direct && enemy.hp > 0) {
            const kernel = enemy.popcorn;
            if (kernel) enemy.popcorn = { ...kernel, hits: kernel.hits + 1 };
            else if (direct === "POPCORN") {
                enemy.popcorn = { hits: 0, until: this.tick + Math.round(POPCORN.seconds * this.normalPace / RULE.step),
                    damage: Math.max(1, Math.floor(hit * POPCORN.damageShare)) };
                this.kernels.add(enemy);
            }
        }
        return hit;
    }

    /** 齐射内先结算所有直击，随后再弹花。先摘除本轮应爆的玉米，避免同时触发的挂粒互相吞掉。 */
    private burstPopcorn() {
        if (!this.kernels.size) return;
        const ready: Enemy[] = [];
        for (const enemy of this.kernels) {
            if (enemy.hp > 0 && enemy.popcorn!.hits < POPCORN.hits) continue;
            if (!enemy.escaped) ready.push({ ...enemy });
            delete enemy.popcorn;
            this.kernels.delete(enemy);
        }
        for (const source of ready) {
            const origin = enemyPoint(source);
            const distance = (e: Enemy) => {
                const p = enemyPoint(e);
                return Math.hypot(p.x - origin.x, p.y - origin.y);
            };
            const targets = this.enemies.filter(e => e.seq !== source.seq && this.canHitEnemy(e) && distance(e) <= POPCORN.radius)
                .sort((a, b) => distance(a) - distance(b) || a.seq - b.seq).slice(0, POPCORN.targets);
            if (!targets.length) {
                const self = this.enemies.find(e => e.seq === source.seq && this.canHitEnemy(e));
                if (self) targets.push(self);
            }
            for (const target of targets) {
                target.hp -= source.popcorn!.damage;
                // 弹花本身不加热，致死也不引爆下一粒。
                if (target.hp <= 0 && this.kernels.delete(target)) delete target.popcorn;
            }
            this.feedback.push({ type: "popcornBurst", source, hurt: targets.map(e => ({ ...e })) });
        }
    }

    private pulseStarfruitWheels() {
        const spec = STARFRUIT_WHEEL;
        for (let i = 0; i < this.starfruitWheels.length; i++) {
            const wheel = this.starfruitWheels[i];
            // 逐跳从落地步换算，避免把每段取整的误差累积到最后一跳。
            const due = wheel.landed + Math.round(wheel.nextPulse * spec.pulseSeconds * this.normalPace / RULE.step);
            if (this.tick < due) continue;
            const hurt: Enemy[] = [];
            for (const enemy of this.enemies) {
                if (!this.canHitEnemy(enemy)) continue;
                const at = enemyPoint(enemy);
                if ((at.x - wheel.at.x) ** 2 + (at.y - wheel.at.y) ** 2 > spec.radius ** 2) continue;
                enemy.hp -= wheel.damage;
                hurt.push({ ...enemy });
            }
            if (hurt.length) this.feedback.push({ type: "starfruitPulse", hurt });
            if (wheel.nextPulse++ === spec.pulses) this.starfruitWheels.splice(i--, 1);
        }
    }

    private firePeas(tower: number, at: RoadPoint, volley: PeaVolley, towerDamageScale: number, towerAuraBonus: number, burstStart: boolean) {
        for (const [index, aim] of volley.aims.entries()) {
            const enemy = aim.lost ? undefined : this.enemies.find(target => target.seq === aim.seq);
            const point = enemy && this.canHitEnemy(enemy) ? enemyPoint(enemy) : undefined;
            const hit = !!point && Math.hypot(point.x - at.x, point.y - at.y) <= volley.range;
            if (hit) {
                aim.at = point!;
                this.towerHit(enemy!, volley.damage, towerDamageScale, towerAuraBonus, "PEA");
            } else aim.lost = true;
            const shot: Shot = { tower, ...aim.at, kind: "PEA", tick: this.tick, empowered: volley.empowered,
                ...(burstStart && index === 0 ? { peaBurst: true } : {}), ...(!hit ? { missed: true } : {}) };
            this.towerHasFired = true;
            this.shots.push(shot);
            this.feedback.push({ type: "shot", shot, target: aim.seq, hurt: hit ? [{ ...enemy! }] : [] });
        }
        this.burstPopcorn();
    }

    /** 移动前结算的伤害可当步停下，移动后受击则从下一步起算完整停顿。击杀仍走原结算。 */
    private knockDownCopter(e: Enemy, firstStoppedTick: number) {
        if (e.copter === "air" && e.hp > 0 && e.hp <= e.maxHp * BAMBOO_COPTER.healthFraction) {
            const ticks = Math.round(BAMBOO_COPTER.stopSeconds * this.normalPace / RULE.step);
            e.copter = { fall: this.tick, resume: firstStoppedTick + ticks };
            // 整段平移已有蓄力或冲锋的时钟，预判和实战共用恢复点，保留剩余时长。
            const charge = e.lizardCharge;
            if (charge && charge !== "spent")
                e.lizardCharge = { start: charge.start + ticks, dash: charge.dash + ticks, end: charge.end + ticks };
        }
    }
    private spawn(kind: EnemyKind, progress: number, seed: number, fixedLane?: number, generation?: number, copter?: true) {
        const rabbit = kind === BUTTON_RABBIT_KIND;
        const statKind = rabbit ? NANLOU_BOSS.fastestOrdinary : kind === GOUBULI.kind ? GOUBULI.base : kind;
        const nanlou = kind === NANLOU_BOSS.kind ? this.nanlouToss : undefined;
        const princess = kind === PRINCESS_BOSS.kind ? this.princessCharm : undefined;
        const stump = kind === STUMP_BOSS.kind ? this.stumpMud : undefined;
        const face = kind === FLOATFACE_BOSS.kind ? this.floatfaceShift : undefined;
        const tractor = kind === TRACTOR_BOSS.kind ? this.tractorRumble : undefined;
        const data = ENEMIES[kind === GOUBULI.kind ? GOUBULI.base : kind], { affix, ordinaryHealthPercent, rhythm } = this.base.wave!;
        const healthScale = data.boss ? 1 : ordinaryHealthPercent / 100;
        const difficulty = this.waveDifficulty;
        const power = difficulty ? (data.boss ? difficulty.bossHealth : difficulty.health) : this.olderEnemyPower;
        const speedScale = difficulty?.speed ?? 1;
        const heavyScale = difficulty && HEAVY_ORDINARY.has(kind) ? difficulty.heavyHealth : 1;
        const current = rhythm === WAVE_RHYTHM.cardTuned;
        const balance = current ? CARD_BATTLE_BALANCE.wave : this.rebalanced ? BATTLE_BALANCE.wave : null;
        const pressure = this.rebalanced ? BATTLE_BALANCE.patrol.pressure : PATROL.spin.pressure, day = this.base.day;
        const patrolHealth = !current && (this.patrol?.spin || this.patrol?.rapid) && !data.boss && day >= pressure.from
            ? 1 + pressure.start + (pressure.maximum - pressure.start) * Math.min(1, (day - pressure.from) / (pressure.full - pressure.from))
            : 1;
        const baseHp = this.fixedPace && !data.boss ? data.hp * (statKind === GOUBULI.base ? FIXED_NIGHT.raiderHealth : FIXED_NIGHT.otherOrdinaryHealth) : data.hp;
        const baseSpeed = this.fixedPace ? data.speed * FIXED_NIGHT.enemySpeed : data.speed;
        const heroPressure = !current && (this.base.night!.activeHero !== undefined || this.base.night!.activeHeroes?.length || this.hero) &&
            !data.boss ? 1 + HERO.ordinaryHealthBonus : 1;
        const affixHealth = affix === "FAST" ? balance?.fastHealth ?? COMBAT.fastHealth :
            affix === "STURDY" ? balance?.sturdyHealth ?? COMBAT.sturdyHealth : 1;
        const baselineHp = Math.ceil(baseHp * power * heavyScale * affixHealth * healthScale * patrolHealth * heroPressure);
        const reinforcedHp = Math.round(baselineHp * this.enemyHealthPercent / 100);
        const previousHp = data.boss ? Math.round(reinforcedHp * (this.crowdHealth?.boss ?? 1))
            : Math.round(Math.round(reinforcedHp * this.ordinaryHealthScale) * (this.crowdHealth?.health ?? 1));
        const siegeHp = data.boss ? previousHp : Math.round(Math.round(previousHp * this.wallHealthScale) * this.siegeHealthScale);
        const sustainedHp = data.boss ? siegeHp : Math.round(siegeHp * this.sustainedHealthScale);
        const increased = rhythm === WAVE_RHYTHM.increasedHealth;
        const doubled = increased || rhythm === WAVE_RHYTHM.doubleHealth;
        const highHp = rhythm === WAVE_RHYTHM.highHealth || doubled
            ? Math.round(sustainedHp * HIGH_HEALTH_NIGHT_SCALE) : sustainedHp;
        const doubleHp = doubled ? highHp * DOUBLE_HEALTH_NIGHT_SCALE : highHp;
        const stagedHealth = current && this.base.night!.enemyHealthGrowth === ENDLESS_ENEMY_HEALTH.rule;
        const scaledHp = stagedHealth ? endlessEnemyMaxHp(statKind, day, affixHealth, nanlou ? NANLOU_BOSS.debutHp : undefined) : balance ? Math.max(1, Math.round(sustainedHp * balanceAtNight(day,
            data.boss ? balance.bossHealth : balance.ordinaryHealth))) : increased ? doubleHp * INCREASED_HEALTH_NIGHT_SCALE : doubleHp;
        let maxHp = kind === GOUBULI.kind ? Math.max(1, Math.round(scaledHp * GOUBULI.hp)) : rabbit ? Math.max(1, Math.round(scaledHp * NANLOU_BOSS.rabbitHealthRatio)) : scaledHp;

        const index = this.base.endless?.won;
        const stage = this.base.endless && endlessStage(this.base.endless);
        if (index !== undefined) {
            const growth = ENDLESS.healthStart + index * ENDLESS.healthStep + index * index * ENDLESS.lateStep;
            maxHp = Math.max(1, Math.ceil(maxHp * growth * (stage === ENDLESS.stage.heavy ? ENDLESS.heavyScale : 1) * (data.boss && (this.base.endless?.flow ? this.base.endless.flow.chiefs * ENDLESS.boss : index + 1) % ENDLESS.gold === 0 ? ENDLESS.chiefScale : 1)));
        }
        const seq = this.seq++;
        const roadLane = fixedLane ?? (this.entranceRandom ? this.entranceRandom.next() / STRAIGHT_ROAD.seedSpan - .5
            : this.base.night!.roadVersion === STRAIGHT_ROAD_V1 ? straightRoadLane(this.base.rng.world, day, seq)
            : this.base.night!.spreadEnemyFormation ? spreadRoadLane(seq) : undefined);
        const affixSpeed = affix === "FAST" ? balance?.fastSpeed ?? COMBAT.fastSpeed :
            affix === "STURDY" ? balance?.sturdySpeed ?? COMBAT.sturdySpeed : 1;
        const speed = this.fixedMovement ? (this.percentCombat ? QUICK_ENEMY_SPEED[statKind] : FIXED_ENEMY_MOTION[statKind].speed) / this.normalPace
            : baseSpeed * speedScale * affixSpeed;
        const spawnSpeed = nanlou ? NANLOU_BOSS.walkSpeed / this.normalPace : princess ? PRINCESS_BOSS.walkSpeed / this.normalPace :
            stump ? STUMP_BOSS.walkSpeed / this.normalPace : face ? FLOATFACE_BOSS.walkSpeed / this.normalPace :
            tractor ? TRACTOR_BOSS.walkSpeed / this.normalPace :
            this.base.night!.enemyMovementRules === REDUCED_ENEMY_MOVEMENT.rule ? speed * REDUCED_ENEMY_MOVEMENT.speedScale : speed;
        this.enemies.push({ seq, kind, appearanceSeed: seed, progress, roadLane, roadVersion: this.base.night!.roadVersion,
            walkDistance: 0, hp: maxHp, maxHp, speed: (kind === GOUBULI.kind ? spawnSpeed * GOUBULI.speed : spawnSpeed)
                * (index === undefined ? 1 : Math.min(ENDLESS.speedMax, 1 + index * ENDLESS.speedStep)) * (stage === ENDLESS.stage.rush ? ENDLESS.rushScale : 1), slow: 0, slowTicks: 0, born: this.tick, summoned: 0
        });
        if (kind === GOUBULI.kind) this.enemies[this.enemies.length - 1].steamer = { fired: 0 };
        if (copter) this.enemies[this.enemies.length - 1].copter = "air";
        if (this.special) this.special.enter(this.enemies[this.enemies.length - 1], this.road.length, generation);
        if (nanlou) this.enemies[this.enemies.length - 1].nanlou = nanlou.bossAt(this.tick);
        if (princess) this.enemies[this.enemies.length - 1].princess = princess.bossAt(this.tick);
        if (stump) this.enemies[this.enemies.length - 1].stump = stump.bossAt(this.tick);
        if (face) this.enemies[this.enemies.length - 1].floatface = face.bossAt(this.tick);
        if (tractor) this.enemies[this.enemies.length - 1].tractor = tractor.bossAt(this.tick);
        if (rabbit) this.enemies[this.enemies.length - 1].rabbitLandingThrough = this.tick + this.nanlouToss!.settle;
        if (this.zhao?.returnToSpawn) this.enemies[this.enemies.length - 1].spawnProgress = progress;
        if (this.poison) this.infect(seq);
    }
    /** 每次停步由路程触发一次。控制暂停动作，抓举或回退打断蓄力，已离手的弹药不归还。 */
    private tossBun(e: Enemy, stopped: boolean) {
        const state = e.steamer!;
        if (e.rewind || e.maguochengHeld || e.zhaoLift) {
            delete state.elapsed;
            delete state.launched;
            delete state.holdUntil;
            return false;
        }
        const target = GOUBULI.targets[state.fired];
        if (state.elapsed === undefined) {
            if (!target || e.progress < this.road.length * target.progress || stopped) return false;
            state.elapsed = 0;
        }
        const hz = this.normalPace / RULE.step;
        const release = Math.round(GOUBULI.windup * hz);
        const resume = release + Math.round(GOUBULI.recovery * hz);
        if (!stopped) state.elapsed++;
        const elapsed = state.elapsed;
        if (elapsed === release && !state.launched) {
            state.launched = true;
            this.buns.push({ ...enemyPoint(e), start: this.tick, land: this.tick + Math.round(GOUBULI.flight * hz), index: state.fired++ });
        }
        state.holdUntil = this.tick + Math.max(0, resume - elapsed);
        if (elapsed >= release + Math.ceil(GOUBULI.close * hz)) {
            delete state.elapsed;
            delete state.launched;
            delete state.holdUntil;
        }
        return elapsed < resume;
    }
    step(realSeconds = RULE.step / this.normalPace) {
        if (this.outcome)
            return;
        this.feedback = [];
        for (const enemy of this.kernels) if (this.tick >= enemy.popcorn!.until) {
            delete enemy.popcorn;
            this.kernels.delete(enemy);
        }
        const scheduler = this.scheduler;
        const director = scheduler instanceof HeroFieldDirector ? scheduler : null;
        const charm = this.princessCharm;
        const face = this.floatfaceShift;
        face?.advance(this.tick, director, this.enemies);
        const active = charm || face ? this.deployedHeroes : [];
        charm?.land(this.tick, active);
        const held = (id: HeroChoice) => !!charm?.mark(id, this.tick) || face?.holds(id, this.tick) === true;
        const away = (id: HeroChoice) => held(id) || director?.returningFromTeleport(id) === true;
        if (this.mengzhaoyi?.awaitingTotemSite && director && !away(MENGZHAOYI.actorId)) {
            const companion = this.mengzhaoyi.reservesSummonSite ? this.xuchao?.summonSite :
                this.xuchao && this.xuchao.spawnProgress(this.tick) >= 1 ? this.xuchao.summonFieldActor.position : undefined;
            const occupied = director.totemOccupants(this.zhoubo?.transformedAt != null, companion);
            const parking = this.delivery?.fieldArrivalAt;
            if (parking) occupied.push({ at: parking, large: false });
            this.mengzhaoyi.placePendingTotem(this.tick, occupied);
        }
        const run = this.base.endless;
        if (run?.flow) {
            this.refreshPunchTiming();
            const f = run.flow;
            if (this.tick >= this.nextEnemyAt && this.enemies.length + this.queued.length < RULE.legacyEnemyCap) {
                if (run.won >= (f.chiefs + 1) * ENDLESS.boss && !f.active.length) {
                    f.active = streamChiefs(this.base, ++f.chiefs);
                    for (const kind of f.active) this.spawn(kind, 0, appearanceSeed(ENDLESS.waveSeed, run.seed, f.spawned, this.seq));
                }
                const entry = streamEnemy(this.base, run);
                const flies = Math.min(run.won + 1, this.base.completed + 1) >= BAMBOO_COPTER.firstWave && waveCopter(entry.kind, this.base.rng.world, run.won + 1, f.spawned);
                this.queued.push({ ...entry, progress: 0, copter: flies ? true : undefined });
                const interval = Math.max(ENDLESS.minInterval, ENDLESS.interval - Math.floor((run.won + 1) / 2));
                this.nextEnemyAt = this.tick + Math.round(interval * (endlessStage(run) === ENDLESS.stage.swarm ? ENDLESS.initial / (ENDLESS.initial + ENDLESS.extraEnemies) : 1));
            }
        }
        const entries = this.base.wave!.entries;
        while (this.cursor < entries.length && entries[this.cursor].tick <= this.tick) {
            const slot = this.cursor++, entry = entries[slot];
            const flies = this.base.night!.bambooRule === BAMBOO_COPTER.rule && !this.special &&
                waveCopter(entry.kind, this.base.rng.world, this.base.day, slot);
            this.queued.push({ ...entry, progress: 0, copter: flies ? true : undefined });
        }
        for (const e of this.enemies)
            if (!e.nanlou && ENEMIES[e.kind].summon && e.summoned < RULE.summonTicks.length && this.tick - e.born >= RULE.summonTicks[e.summoned]) {
                e.summoned++;
                for (let child = 0; child < 2; child++) this.queued.push({ kind: "enemy_raider", progress: e.progress, appearanceSeed: appearanceSeed(APPEARANCE_DOMAIN.summon, e.appearanceSeed, e.summoned, child) });
            }
        while (this.queued.length && (this.denseWave || this.enemies.length < RULE.legacyEnemyCap)) {
            const q = this.queued.shift()!;
            this.spawn(q.kind, q.progress, q.appearanceSeed, q.lane, q.generation, q.copter);
        }
        this.nanlouToss?.land(this.tick, flight => this.spawn(BUTTON_RABBIT_KIND, flight.progress, flight.seed, flight.lane));
        const existingSlow = new Set<number>();
        for (const e of this.enemies) if (e.slowTicks > 0) existingSlow.add(e.seq);
        const refreshed = new Set<number>();
        const special = this.special;
        special?.prepare(this.tick, this.enemies);
        const frozen = this.mindLocked || special?.frozen(this.tick);
        const bowling = special?.id === "BOWLING";
        const traceEnemies = !!this.laotaner || this.patrol?.rapid?.needsTargets;
        const traces: EnemyRoadStep[] = [];
        const patrolTargets: PatrolTarget[] = [];
        const heroTargets: HeroTarget[] = [];
        const needsHeroTargets = this.scheduler || this.hero?.phase === "sortie" || this.songLei?.phase === "sortie" ||
            this.delivery?.needsTargets || this.zhao?.needsTargets || this.ernan || this.zhaiyi || this.erbai;
        const danceSlow = this.dance?.at(this.tick).enemySlow ?? 0;
        for (const e of this.enemies) {
            // 抓举接管位置后永久退出本次倒带，落地时不能跳回旧轨迹。
            if (e.rewind && (this.tick >= e.rewind.end || e.maguochengHeld || e.zhaoLift)) delete e.rewind;
            let returned = false;
            if (e.zhaoLift && !zhaoAirborne(e, this.tick)) {
                const { damage, route, uppercut } = e.zhaoLift;
                delete e.zhaoLift;
                if (!uppercut && e.hp > 0) {
                    if (route) { e.progress = route.to; returned = true; }
                    e.hp -= damage;
                    this.feedback.push({ type: "zhaoFall", at: enemyPoint(e), hurt: [{ ...e }], tick: this.tick });
                    if (e.hp <= 0) continue;
                }
            }
            if (typeof e.copter === "object" && this.tick >= e.copter.resume) delete e.copter;
            if (e.copter === "air") this.knockDownCopter(e, this.tick);
            const carried = zhaoAirborne(e, this.tick) && e.zhaoLift?.route;
            if (carried) e.progress = zhaoReturnProgress(e.zhaoLift, this.tick);
            const startProgress = e.progress;
            const before = enemyPoint(e);
            const stopped = returned || frozen || paralyzed(e, this.tick) || maguochengStopped(e, this.tick) || zhaoAirborne(e, this.tick);
            let chargeSpeed = 1;
            const falling = typeof e.copter === "object";
            if (!e.rewind && !falling && this.lizardChargeTicks && e.kind === LIZARD_CHARGE.kind && e.hp > 0) {
                if (!e.lizardCharge && !stopped && e.progress >= this.road.length * (bowling ? SPECIAL.bowling.start : LIZARD_CHARGE.startFraction)) {
                    const dash = this.tick + this.lizardChargeTicks.windup;
                    e.lizardCharge = { start: this.tick, dash, end: dash + this.lizardChargeTicks.dash };
                }
                const charge = e.lizardCharge;
                if (charge && charge !== "spent") {
                    if (this.tick >= charge.end || (stopped && this.tick <= charge.dash)) e.lizardCharge = "spent";
                    else chargeSpeed = this.tick < charge.dash ? 0 : LIZARD_CHARGE.dashSpeedScale;
                }
            }
            const tossing = e.steamer && e.hp > 0 && this.tossBun(e, stopped);
            const throwing = e.nanlou && e.hp > 0 && this.nanlouToss!.step(e, this.tick, stopped, this.enemies);
            // 双王的魅惑和传送错开起手，不能串联锁住同一批英雄。
            const kissing = e.princess && e.hp > 0 && charm!.step(e, this.tick, stopped ||
                !!face && (!!face.marked || !!face.effect), active);
            const muddying = e.stump && e.hp > 0 && this.stumpMud!.step(e, this.tick, stopped);
            const shifting = e.floatface && e.hp > 0 && face!.step(e, this.tick, stopped ||
                !!charm && (charm.flights.length > 0 || active.some(id => !!charm.mark(id, this.tick)) ||
                    this.enemies.some(other => other.princess?.elapsed !== undefined)), director, active, this.mengzhaoyi?.totem?.at);
            const rumbling = e.tractor && e.hp > 0 && this.tractorRumble!.step(e, this.tick, stopped, this.gate,
                this.gateProtected || this.testGateInvulnerable);
            if (e.rewind) {
                const { start, end, origin, to } = e.rewind;
                if (this.tick >= start) e.progress = this.tick + 1 === end ? to :
                    origin + (to - origin) * (this.tick - start + 1) / (end - start);
            } else if (e.crossTicks !== undefined && !stopped) special!.cross(e);
            else if (!falling && !stopped && !tossing && !throwing && !kissing && !muddying && !shifting && !rumbling && this.tick >= (e.rabbitLandingThrough ?? this.tick))
                e.progress += e.speed * chargeSpeed * (special?.rushing ? SPECIAL.hold.rush : 1) * RULE.step * (1 - Math.max(e.slowTicks > 0 ? e.slow : 0,
                    deliveryEnemySlow(e, this.tick), danceSlow, this.mengzhaoyi?.slowAt(e, before, this.tick) ?? 0));
            const after = enemyPoint(e);
            e.walkDistance += (e.rewind ? -1 : 1) * Math.hypot(after.x - before.x, after.y - before.y);
            if (!this.canHitEnemy(e)) continue;
            if (this.patrol && !this.patrol.rapid) patrolTargets.push({ enemy: e, fromY: before.y, at: after });
            if (needsHeroTargets) heroTargets.push({ enemy: e, at: after });
            if (traceEnemies) {
                const end = e.progress >= this.road.length
                    ? Math.max(0, (this.road.length - startProgress) / (e.progress - startProgress || 1)) : 1;
                traces.push({ enemy: e, from: before, to: after, end });
            }
        }
        if (bowling) special.collide(this.tick, this.enemies, this.feedback, e => this.canHitEnemy(e));
        // 淡紫儿先于撞门扣血，同一战斗步只由仍存活的到门敌人伤害城门。
        if (this.patrol) for (const hit of this.patrol.advance(this.tick, patrolTargets, traces, realSeconds))
            this.feedback.push({ type: "patrol", tick: this.tick, ...hit });
        const landing = this.patrol?.spin?.landing;
        if (landing) this.feedback.push({ type: "patrolLanding", tick: this.tick, ...landing });
        if (this.laotaner) {
            this.feedback.push(...this.laotaner.advance(this.tick, traces));
            if (this.laotaner.finished) {
                this.laotaner = null;
                tacticClock(this, "LAOTANER_CHARGE")!.bellTicks = 0;
            }
        }
        const coverage = (target: HeroTarget) => this.road.pads.reduce((count, pad, i) => {
            const tower = this.base.towers[i];
            if (!tower.kind) return count;
            return count + Number(Math.hypot(pad.x - target.at.x, pad.y - target.at.y) <= towerStats(this.base, tower.kind, tower.level).range);
        }, 0);
        if (this.mengzhaoyi) {
            const wave = this.mengzhaoyi.advanceTotem(this.tick, heroTargets);
            if (wave) this.feedback.push(wave);
        }
        // 每步从基础速度重算，调度器预测与实际追击同步，离开图腾或补给到期立即还原。
        if (this.sibeier) this.sibeier.release(this.tick, director!, held);
        const move = this.base.endless ? 1 + (this.base.endless.boosts.move || 0) / 100 : this.airdrop?.active(this.tick) ? 1 + this.airdrop.effect!.movement / 100 : 1;
        for (const actor of this.movingAllies)
            actor.fieldMoveScale = move * (this.sibeier?.blessing?.actor === actor ? SIBEIER.prayer.movement : 1) *
                (this.mengzhaoyi?.inTotem("buff", actor.position, this.tick) ? MENGZHAOYI_TOTEM.buff.movement : 1);
        if (this.airdrop && this.xuchao) this.xuchao.summonFieldActor.fieldMoveScale = move;
        if (director) {
            if (this.xuchao && this.xuchao.spawnProgress(this.tick) >= 1) director.joinCompanion(this.xuchao.summonFieldActor);
            const frost = this.mengzhaoyi?.totem;
            director.prepare({ tick: this.tick, targets: heroTargets, gate: this.gateAt(this.tick), ...(charm || face ? { charmed: held } : {}),
                totemFoot: this.mengzhaoyi?.searchesTotemSite ? frost?.at : undefined,
                coldZone: frost?.kind === "slow" ? { ...frost, radius: MENGZHAOYI_TOTEM.radius,
                    strength: enemy => ENEMIES[enemy.kind].boss ? MENGZHAOYI_TOTEM.slow.boss : MENGZHAOYI_TOTEM.slow.ordinary } : undefined,
                special: director.coordinated ? special : undefined,
                thawAt: director.coordinated ? this.tick + (tacticClock(this, "MIND_LOCK")?.bellTicks ?? 0) :
                    frozen ? this.tick + this.bellTicks : this.tick,
                protectedThrough: this.testGateInvulnerable ? Infinity : this.gateProtected ? this.tick + tacticClock(this, "GATE_INVULNERABLE")!.bellTicks - 1 : -Infinity,
                gateDamage: ({ enemy }) => this.gateImpact(enemy), towerCoverage: coverage,
                ...(director.skillTactics ? {
                    towerHits: (threat: FieldThreat, from: number, through: number) => this.towerOpportunities(threat, from, through),
                    playerImpacts: (threats: Iterable<FieldThreat>) => this.scheduledTacticDamage(threats),
                    playerChanged: this.feedback.some(event => event.type === "patrol" || event.type === "zhaoFall" || event.type === "mengzhaoyiHit" || event.type === "laotanerHit"),
                    tacticStamp: `${this.bellTicks > 0 ? this.tactic?.id : ""}${this.extraCast?.bellTicks ? "+" + this.extraCast.tactic.id : ""}${charm || face ? "/" + active.filter(held).join(",") : ""}`,
                } : {}) });
        }
        const orderFor = (id: HeroChoice) => scheduler instanceof HeroScheduler
            ? scheduler.order(id, this.tick, heroTargets, coverage, frozen) : scheduler?.order(id, this.tick);
        const advance = <T>(id: HeroChoice, actor: { advance(tick: number, targets: readonly HeroTarget[], order?: FieldOrder): T }): T | null => {
            if (!actor) return null;
            const order = orderFor(id);
            if (scheduler && !order) return null;
            if (order && scheduler?.stable) order.steady = true;
            return actor.advance(this.tick, heroTargets, order);
        };
        if (this.sibeier) this.sibeier.advance(this.tick, orderFor(SIBEIER.actorId), director!, held);
        // 智卓和巡防共享真实移动足点。出手在撞门前，死去的敌人不会继续撞门。
        for (const hero of [this.hero, this.songLei]) {
            const hit = hero && advance(hero.actorId, hero);
            if (hit) this.feedback.push("type" in hit ? hit : { type: "heroHit", tick: this.tick, ...hit,
                ...(this.base.night!.activeHeroes || this.reserve ? { actorId: hero!.actorId } : {}) });
        }
        const ernanHit = advance(ERNAN.actorId, this.ernan);
        if (ernanHit) this.feedback.push(ernanHit);
        const erbaiHit = advance(ERBAI.actorId, this.erbai);
        if (erbaiHit) this.feedback.push(erbaiHit);
        if (this.erbai) for (const cue of this.erbai.swingCues)
            if (cue.tick === this.tick) this.feedback.push(cue);
        if (this.zhaiyi) {
            const hit = advance(ZHAIYI.actorId, this.zhaiyi);
            if (hit) this.feedback.push(hit);
            const aura = this.zhaiyi.pulseAura(heroTargets, this.tick, away(ZHAIYI.actorId));
            if (aura) this.feedback.push(aura);
        }
        for (const ranged of [this.delivery, this.zhao]) {
            const event = ranged && advance(ranged.gravity ? ZHAO.actorId : DELIVERY_HERO.actorId, ranged);
            if (event) this.feedback.push(event);
        }
        if (this.xuchao && (this.xuchao.usesFieldSummon || this.xuchao.spawnProgress(this.tick) >= 1)) {
            const order = orderFor(XUCHAO.actorId);
            if (order) this.feedback.push(...this.xuchao.advance(this.tick, heroTargets, order, director?.order(XUCHAO.summon.actorId, this.tick)));
        }
        if (this.longlong) {
            const order = orderFor(LONGLONG.actorId);
            const hit = order && this.longlong.advance(this.tick, heroTargets, order);
            if (hit) this.feedback.push(hit);
        }
        if (this.zhoubo) {
            const order = orderFor(ZHOUBO.actorId);
            const hit = order && this.zhoubo.advance(this.tick, heroTargets, order);
            if (hit) this.feedback.push(hit);
            const burn = this.zhoubo.burn(this.tick, this.enemies, enemy => this.canHitEnemy(enemy), away(ZHOUBO.actorId));
            if (burn) this.feedback.push(burn);
        }
        if (this.mingbo) {
            const order = orderFor(MINGBO.actorId);
            const hit = order && this.mingbo.advance(this.tick, heroTargets, order);
            if (hit) this.feedback.push(hit);
        }
        const eggHit = this.mengzhaoyi?.advance(this.tick, heroTargets, orderFor(MENGZHAOYI.actorId));
        if (eggHit) this.feedback.push(eggHit);
        if (this.handa) this.feedback.push(...this.handa.advance(this.tick, heroTargets, orderFor(HANDA.actorId),
            director?.coordinated ? director : undefined));
        if (this.caodazhuang) this.feedback.push(...this.caodazhuang.advance(this.tick, heroTargets, orderFor(CAODAZHUANG.actorId)));
        const maguochengHit = this.maguocheng?.advance(this.tick, heroTargets, orderFor(MAGUOCHENG.actorId));
        if (maguochengHit) this.feedback.push(maguochengHit);
        const erjieHit = this.erjie?.advance(this.tick, heroTargets, orderFor(ERJIE.actorId));
        if (erjieHit) this.feedback.push(erjieHit);
        if (this.sibeier?.copy) this.feedback.push(...this.sibeier.advanceCopy(this.tick, heroTargets, director!));
        // 读引爆这一战斗步的真实足点；同一步内先结算爆炸，再处理仍活着的触门敌人。
        if (this.blastAt && tacticClock(this, "TIMED_BLAST")!.bellTicks === 1) this.detonate(this.blastAt);
        let poisonedKills = this.tickPoison();
        this.pulseStarfruitWheels();
        this.burstPopcorn();
        special?.resolve(this.enemies, this.queued, this.tick);
        for (const e of this.enemies) {
            if (e.hp <= 0 && this.poison?.targets.delete(e.seq)) poisonedKills++;
            if (e.copter === "air") this.knockDownCopter(e, this.tick + 1);
            if (e.hp > 0 && !e.rewind && typeof e.copter !== "object" && e.progress >= this.road.length && !paralyzed(e, this.tick) && !maguochengStopped(e, this.tick) && !zhaoAirborne(e, this.tick)) {
                const shielded = this.gateProtected, blocked = shielded || this.testGateInvulnerable, at = enemyPoint(e);
                if (!blocked) this.gate -= this.gateImpact(e);
                if (e.guide) special!.guideLeft();
                // 撞门退场只保留本轮在路上已被打掉的血量。
                if (e.groupStartHp !== undefined) e.groupStartHp -= e.hp;
                e.hp = 0;
                this.poison?.targets.delete(e.seq);
                if (this.kernels.delete(e)) delete e.popcorn;
                // 快照记录逻辑坐标及当步保护状态；追帧、到期和窗口重排不能改写旧反馈。
                this.feedback.push({ type: "gate", enemy: { ...e }, blocked, ...(shielded ? { shielded: true } : {}), tick: this.tick, x: at.x, y: at.y });
            }
        }
        for (let i = this.buns.length - 1; i >= 0; --i) {
            const bun = this.buns[i];
            if (this.tick < bun.land) continue;
            this.buns.splice(i, 1);
            const shielded = this.gateProtected, blocked = shielded || this.testGateInvulnerable;
            if (!blocked) this.gate -= this.adjustImpact(GOUBULI.targets[bun.index].damage);
            this.feedback.push({ type: "bunGate", index: bun.index, blocked, ...(shielded ? { shielded: true } : {}),
                tick: this.tick, ...this.road.pointAt(this.road.length) });
        }
        this.enemies = this.enemies.filter(e => e.hp > 0);
        if (run?.boosts[GOLD.rescue] && !run.rescued && !this.endlessRescued && this.gateAt(this.tick) <= 0) {
            const max = gateCapacity(this.base);
            const held = this.gate - this.gateAt(this.tick);
            this.gate = Math.min(max, held + Math.ceil((max - (run.boosts.capacity || 0)) * GOLD.recoverPercent / 100));
            this.endlessRescued = true;
        }
        if (this.gateAt(this.tick) <= 0) {
            this.gate = 0;
            this.outcome = "LOSE";
            this.endGroup();
            return;
        }
        const towerAuraBonus = this.zhoubo?.attackAuraBonusAt(this.tick) ?? 0;
        const towerDamageScale = this.tractorRumble?.at(this.tick) ? (100 - TRACTOR_BOSS.towerReduction) / 100 : 1;
        this.updateSnailTaunts();
        for (let i = 0; i < this.road.pads.length; i++) {
            const tower = this.base.towers[i], at = this.road.pads[i], queuedPeas = this.peaVolleys.get(i);
            if (queuedPeas) {
                if (this.tick >= queuedPeas.next) {
                    this.firePeas(i, at, queuedPeas, towerDamageScale, towerAuraBonus, false);
                    queuedPeas.remaining--;
                    if (queuedPeas.remaining === 0) this.peaVolleys.delete(i);
                    else queuedPeas.next += queuedPeas.spacing;
                }
                continue; // 已开火的连发射完再恢复充能。
            }
            if (!tower.kind)
                continue;
            const stats = towerStats(this.base, tower.kind, tower.level);
            const speed = this.towerChargeSpeed(at, this.tick);
            this.charge[i] += RULE.step * speed / stats.interval;
            // 未充满时，无目标分支的封顶也不会改变充能。只有能开火的塔才需要测距和排序。
            if (this.charge[i] < 1)
                continue;
            const distance = (e: Enemy) => { const pos = enemyPoint(e); return Math.hypot(pos.x - at.x, pos.y - at.y); };
            const range = stats.range;
            const candidates = this.enemies.filter(e => this.canHitEnemy(e) && distance(e) <= range).sort((a, b) => b.progress - a.progress || a.seq - b.seq);
            if (!candidates.length) {
                this.charge[i] = Math.min(1, this.charge[i]);
                continue;
            }
            this.charge[i] -= 1;
            this.volleys++;
            const taunt = this.snailTauntAt(i);
            if (taunt) {
                const rank = candidates.indexOf(taunt.enemy);
                // 较早开火的炮塔可能已经击杀它，当前塔直接沿用自己的可命中候选。
                if (rank > 0) candidates.unshift(candidates.splice(rank, 1)[0]);
            }
            const split = tacticClock(this, "MULTI_TARGET"), rage = tacticClock(this, "ATTACK_DAMAGE");
            const targets = candidates.slice(0, (split?.bellTicks && split.tactic?.effect === "MULTI_TARGET" ? split.tactic.targets : 1) + (this.base.endless?.boosts[GOLD.volley] || 0));
            const empowered = !!rage?.bellTicks;
            const tacticDamage = empowered && rage.tactic?.effect === "ATTACK_DAMAGE" ? rage.tactic.multiplier : 1;
            if (tower.kind === "PEA") {
                const roll = appearanceSeed(PEA_BURST.seedDomain, this.base.rng.world, this.base.run, this.base.day, i, this.tick);
                const burst = roll % PEA_BURST.chanceScale < PEA_BURST.chance;
                const spacing = Math.max(1, Math.round(PEA_BURST.normalSeconds * this.normalPace / RULE.step));
                const pea: PeaVolley = { next: this.tick + spacing, spacing, remaining: PEA_BURST.rounds - 1, range,
                    damage: stats.damage * tacticDamage, empowered,
                    aims: targets.map(target => ({ seq: target.seq, at: enemyPoint(target), lost: false })) };
                this.firePeas(i, at, pea, towerDamageScale, towerAuraBonus, burst);
                if (burst) this.peaVolleys.set(i, pea);
                continue;
            }
            // 同轮齐射先冻结主目标和覆盖范围；不得因第一发击杀而漏发、补选或改变后续落点。
            const volley = targets.map(target => {
                const center = enemyPoint(target);
                const nearby = stats.splash === 0 ? [] : this.enemies.filter(e => {
                    if (!this.canHitEnemy(e)) return false;
                    const pos = enemyPoint(e);
                    return Math.hypot(pos.x - center.x, pos.y - center.y) <= stats.splash;
                });
                return { target, center, nearby, bamboo: tower.kind === "PIERCE" ? bambooPath(at, center, target, candidates, range) : undefined };
            });
            const claimed = new Set<Enemy>();
            for (const { target, center, nearby, bamboo } of volley) {
                // 石塔只在本塔本轮去重；各主目标预留给自己的弹体，致死/红闪反馈才与实际落点一致。
                // 一炮管三家照常冻结三个主目标。每发春笋独立贯穿，重叠弹道可重复命中存活的怪。
                const contacts = bamboo?.hits.map((hit, index) => ({ ...hit, index })).filter(hit => this.canHitEnemy(hit.enemy));
                const hurt = contacts ? contacts.map(hit => hit.enemy) : tower.kind === "STONE" ? nearby.filter(e => {
                    if (claimed.has(e) || e !== target && targets.includes(e)) return false;
                    claimed.add(e); return true;
                }) : [target];
                for (const [index, e] of hurt.entries()) {
                    const share = contacts ? BAMBOO_PIERCE.damage[contacts[index].index] : 1;
                    const damage = this.towerHit(e, stats.damage * share * tacticDamage, towerDamageScale, towerAuraBonus,
                        contacts || e === target ? tower.kind : undefined);
                    const wheel = STARFRUIT_WHEEL;
                    if (tower.kind === "STARFRUIT" && this.starfruitWheels.length < wheel.maxActive &&
                        appearanceSeed(wheel.seedDomain, this.base.rng.world, this.base.run, this.base.day, i, this.tick, e.seq) % wheel.chanceScale < wheel.chance) {
                        this.starfruitWheels.push({ at: center, landed: this.tick + Math.round(wheel.flightSeconds / RULE.step),
                            damage: Math.max(1, Math.floor(damage * wheel.damageShare)), nextPulse: 1 });
                    }
                }
                const slowed: number[] | undefined = tower.kind === "SLOW" ? [] : undefined;
                if (slowed) {
                    const strength = stats.slow;
                    for (const e of nearby)
                        if (!e.slowTicks || strength >= e.slow) {
                            e.slow = strength;
                            e.slowTicks = this.rebalanced ? BATTLE_BALANCE.tower.slowTicks : RULE.slowTicks;
                            refreshed.add(e.seq);
                            if (e.hp > 0) slowed.push(e.seq);
                        }
                }
                const shot: Shot = { tower: i, x: center.x, y: center.y, kind: tower.kind, tick: this.tick, empowered,
                    ...(bamboo && contacts ? { bamboo: { end: bamboo.end, contacts: contacts.map(({ enemy, fraction }) => ({ seq: enemy.seq, fraction })) } } : {}) };
                this.towerHasFired = true;
                this.shots.push(shot);
                this.feedback.push({ type: "shot", shot, target: target.seq, hurt: hurt.map(e => ({ ...e })), ...(slowed?.length ? { slowed } : {}) });
            }
            this.burstPopcorn();
        }
        // bellTicks 在步末递减。最后一步仍接收本步塔击，结完第十二轮才解除标记。
        if (this.group && (tacticClock(this, "DAMAGE_SHARE")!.bellTicks - 1) % this.group.interval === 0) {
            this.settleGroup(this.group.members);
            this.burstPopcorn();
        }
        const poison = this.poison;
        if (poison) {
            // 防塔收掉的中毒目标同样续时，最后一跳当步也可延长其余毒效。
            for (const e of this.enemies) if (e.hp <= 0 && poison.targets.delete(e.seq)) poisonedKills++;
            this.extendPoison(poisonedKills);
            for (const [seq, timer] of poison.targets) if (timer.lastTick <= this.tick) poison.targets.delete(seq);
        }
        special?.resolve(this.enemies, this.queued, this.tick);
        this.enemies = this.enemies.filter(e => {
            if (e.copter === "air") this.knockDownCopter(e, this.tick + 1);
            return e.hp > 0;
        });
        this.shots = this.shots.filter(s => this.tick - s.tick < COMBAT.shotLifetimeTicks).slice(-RULE.effectCap);
        if (special?.id === "HOLD") {
            // 最后一步先结算撞门，尚存城门才算守住。撤退者不进入击杀与战利品。
            if (this.tick + 1 >= survivalTicks) this.outcome = "WIN";
        } else if (!this.base.endless?.flow && !this.enemies.length && !this.buns.length && this.pendingCount === 0 && !this.patrol?.spin?.flying && !this.delivery?.flight &&
            !this.zhao?.flight && !this.zhoubo?.ball && !this.handa?.flight && !this.floatfaceShift?.effect)
            this.outcome = "WIN";
        for (const e of this.enemies)
            if (existingSlow.has(e.seq) && !refreshed.has(e.seq) && e.slowTicks > 0)
                e.slowTicks--;
        if (this.bellTicks > 0) this.bellTicks--;
        if (this.extraCast?.bellTicks) this.extraCast.bellTicks--;
        if (this.group && (this.outcome || !tacticClock(this, "DAMAGE_SHARE")!.bellTicks)) this.endGroup();
        // 最后一步的群伤、毒伤续时均结清后才换槽，不能把接手的战技再减一步。
        if (!this.bellTicks) {
            this.permitArmed = false;
            if (this.extraCast?.bellTicks) {
                this.tactic = this.extraCast.tactic;
                this.bellTicks = this.extraCast.bellTicks;
                this.extraCast = undefined;
            }
        }
        if (this.extraCast && !this.extraCast.bellTicks) this.extraCast = undefined;
        this.tasks?.observe(this.feedback);
        this.tick++;
        if (!this.outcome && this.heroDrop) this.advanceReinforcement();
        if (!this.outcome) this.airdrop?.advance(this.tick);
    }

    /** 调度预警和真实撞门共用扣血口径。 */
    private adjustImpact(damage: number) {
        const r = this.base.endless;
        return r ? Math.ceil(damage * (1 + r.won * ENDLESS.impactStep) * (1 - (r.boosts.guard || 0) / 100)) : damage;
    }
    private gateImpact(e: Enemy) { return this.adjustImpact(this.rawImpact(e)); }
    private rawImpact(e: Enemy) {
        if (e.kind === GOUBULI.kind) return GOUBULI.gate;
        if (e.kind === BUTTON_RABBIT_KIND) return FIXED_ENEMY_MOTION[NANLOU_BOSS.fastestOrdinary].gate;
        if (this.special?.id === "TWINS" && ENEMIES[e.kind].boss)
            return Math.ceil((e.nanlou ? NANLOU_BOSS.gate : FIXED_ENEMY_MOTION[e.kind].gate) * SPECIAL.twins.gate);
        if (e.giant) return SPECIAL.giant.gate;
        if (this.special?.id === "MIGRATION") return Math.ceil(FIXED_ENEMY_MOTION[e.kind].gate * SPECIAL.migration.gate);
        if (e.generation !== undefined) return Math.ceil(FIXED_ENEMY_MOTION[e.kind].gate * SPECIAL.split.gate[e.generation]);
        if (e.nanlou) return NANLOU_BOSS.gate;
        const enemy = ENEMIES[e.kind];
        const impact = this.denseWave && !enemy.boss ? WAVE.ordinaryGateScale * (this.fixedPace ? FIXED_NIGHT.ordinaryGateDamage : 1) : 1;
        return this.fixedMovement ? FIXED_ENEMY_MOTION[e.kind].gate
            : Math.ceil(enemy.gate * impact * (this.waveDifficulty?.gate ?? this.olderEnemyPower));
    }
}
