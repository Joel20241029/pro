import { XUCHAO } from "../config/XuchaoHeroConfig";
import { HeroWalkStep } from "./HeroWalkStep";
import { MAGUOCHENG } from "../config/MaguochengHeroConfig";
import { CAODAZHUANG } from "../config/CaodazhuangHeroConfig";
import { ERJIE } from "../config/ErjieHeroConfig";
import { beginEndless, endlessField, nextFlight, supplyChoices, supplyPool, selectSupply, Supply } from "./Endless";
import { ENDLESS } from "../config/EndlessConfig";
import { CLINIC } from "../config/ClinicConfig";
import { clinicDay, ClinicRound, createClinicPatient, issueClinicTicket } from "./Clinic";
import { SIBEIER } from "../config/SibeierHeroConfig";
import { SONGLEI } from "../config/HeroConfig";
import { BBQ, BarbecueRound } from "./Barbecue";
import { ERNAN } from "../config/ErnanHeroConfig";
import { AIRDROP } from "../config/AirdropConfig";
import { SPECIAL } from "../config/SpecialNightConfig";
import { ZHOUBO } from "../config/ZhouboHeroConfig";
import { BATTLE_LOOT, battleLootItem } from "../config/BattleLootConfig";
import { CHICKEN_STREAK } from "../config/ChickenStreakConfig";
import { XUYONG_EXPRESS as EXPRESS } from "../config/XuyongExpressConfig";
import { awardHeroCards, heroCardId, heroInfoUnlocked, revealHeroEffects } from "./HeroCollection";
import { BattleSimulation, CombatFeedback } from "./BattleSimulation";
import { clone, GameState, type HeroChoice, type ChickenStreak } from "./GameState";
import { AMMO_SUPPLY, isPaidAmmo, STARTER_AMMO } from "../config/DefenseConfig";
import { ammoRemaining, initialAmmoSupply } from "./AmmoSupply";
import { RULE } from "./GameConfig";
import { nightPace } from "../config/RuleConfig";
import { applyCommand, Command, createGame, finishNight } from "./VillageRules";
import { restoreNightStart } from "./VillageLifecycle";
import { LoadResult, SaveMode, SaveStore, type StoragePort } from "../storage/SaveStore";
import { validateState } from "../storage/StateValidation";
import { DeviceSettings } from "../storage/DeviceSettings";
import { BackpackChange, VillageItemStorage } from "../storage/VillageItemStorage";
import { VillageGuides, type GuideTrack } from "../storage/VillageGuides";
import { hasPermitPair } from "./Tactics";
import { reinforcementForNight } from "./HeroTeam";
import { XUCHAO_CALL, PAGER, REWIND, PERMIT, ItemId, ITEMS, LIANG_ESSENCE, SHOP_PRODUCTS, HORN, INCENSE, ENVELOPE, HANDA_NIGHT } from "../config/ShopConfig";
import { heroEssenceTargets, gateKitUnavailable, shopOffer, villageItemUnavailable, type VillageItemUse } from "./ShopRules";
import { incenseChoices, incenseDay } from "./SpecialWave";
import { DAILY_GIFT_ITEM, dailyGiftAvailable, localGiftDate, validGiftDate } from "./DailyRation";
import { BLAST_TACTIC, LAOTANER_TACTIC } from "../config/TacticConfig";
import { gateCapacity, gateRepairQuote } from "./Growth";
import { refreshPlannedWave } from "./WaveGenerator";
import { earnCoins, spend, requireRule } from "./VillageStateOps";

import { DAILY_TASKS, featureUnlocked, TaskKind } from "../config/DailyTaskConfig";
import { DailyTaskCombat } from "./DailyTaskCombat";
import { activeDailyTasks, claimDailyTask, favorTargets } from "./DailyTaskState";
import { creditTaskCommand, creditTaskVictory, dailyTasksNeedRefresh, generateDailyTasks, prepareDailyTasks } from "./DailyTasks";
import { playLaohu } from "./Laohu521";
import type { RoadPoint } from "./BattleRoad";
import { PATROL } from "../config/PatrolConfig";
import { adaptTemporaryTestWave, grantTestHero, grantTestHeroes, grantTestSkills, grantTestSystems, prepareBossTrial, prepareTestOpening, setTestWave,
    TEST_COIN_AMOUNTS, TEST_SYSTEM_WAVE, TEST_WAVES, type TestAction } from "./TestTools";
export type Pause = "USER" | "BACKGROUND" | "WAIT_RESUME" | "CHOICE" | "SAVE_PENDING" | "DISABLED" | "DAILY_RATION" | "ASSETS";
/** 体验版一键验收用目标关卡和资源。只写测试村庄的双槽。 */
const TEST_ENTRY = { day: 30, resources: 500 } as const;
/** 设备存储中的 521 展示自然日，与每日村礼同一日历，重开村庄不重置频次。 */
const DAILY_521_EXPOSURE_KEY = "daidai_village.game521_exposure_date";
/** 自动任务预演每帧至多占用约 4 毫秒。步数上限也约束时钟回拨或低精度设备上的单帧工作。 */
const DAILY_TASK_FRAME = { milliseconds: 4, steps: 96 } as const;
/** 动作引导在与按钮对应的村务提交成功后结束。查看、取消和保存重试不写完成。 */
const GUIDE_COMMANDS: Partial<Record<Command["type"], GuideTrack>> = {
    NIGHT: "nightAction", TOWER: "buildAction", UPGRADE: "buildAction",
    PATROL_SKILL_UPGRADE: "starAction",
    TACTIC_EQUIP: "extraSlotAction"
};
export interface EssenceFeedback { person: string; nights: number; }
export class GameSession {
    state: GameState | null = null; battle: BattleSimulation | null = null;
    /** 仅供最终弹道/死亡演出；结算与保存不等待它，新夜/新村/成功读档即清理，不写入存档。 */
    private finishedBattle: BattleSimulation | null = null;
    private taskCombat: DailyTaskCombat | null = null;
    private nextTaskClockCheck = 0;
    private dailyTaskRefresh?: {
        state: GameState; date: string; saves: SaveStore;
        work: ReturnType<typeof generateDailyTasks>; completed?: GameState["dailyTasks"];
    };
    private aimingBlastIn: BattleSimulation | null = null;
    private aimingPatrolIn: BattleSimulation | null = null;
    get presentationBattle() { return this.battle ?? this.finishedBattle; }
    /** 只放掉已落盘且由表现层确认播完的战斗。活动战斗、待重试存档继续持有该对象。 */
    releaseFinishedBattle(battle: BattleSimulation): boolean {
        if (this.saves.pending || this.battle || this.finishedBattle !== battle) return false;
        this.finishedBattle = null;
        this.combatFeedback = [];
        return true;
    }
    /** 跨一帧多个逻辑步的表现信箱；换战斗时清空，结算不等待动画。 */
    private combatFeedback: CombatFeedback[] = [];
    onPatrolLanding?: () => void;
    onPatrolRapidFire?: () => void;
    onDungSound?: (impact: boolean) => void;
    onHeroHit?: () => void;
    onDeliveryHit?: () => void;
    takeCombatFeedback(): CombatFeedback[] { const events = this.combatFeedback; this.combatFeedback = []; return events; }
    readonly pauses = new Set<Pause>(); boot: LoadResult | null = null;
    // 正式村庄只存 DAY 断点。展示层读取 NIGHT 副本，任何战斗中途事件都不能向正式档提交副本。
    private endlessVillage: GameState | null = null;
    endlessDraft: GameState | null = null;
    endlessPicker = false;
    endlessReview = false;
    endlessElapsed = 0;
    endlessLast?: Supply;
    endlessAgain = false;
    // 冷启动时记录本次模拟的起点。存档只提交新的掉落，不回放已经提交过的交易或击杀。
    private streamStart = { kills: 0, seconds: 0, coins: 0, drops: 0, chiefKills: 0 };
    get endless() { return this.endlessVillage?.endless?.flow && this.battle ? this.battle.base.endless : this.endlessVillage?.endless; }
    get flightBox() { return this.endless?.step === "fight" ? this.endless.flow?.boxes[0] : undefined; }
    get endlessGold() { return this.endless?.flow ? this.flightBox?.kind === "gold" : !!this.endless && this.endless.won % ENDLESS.gold === 0; }
    get endlessBlocked() { return !!this.endless && (this.endless.step !== "fight" || (!!this.endlessLast && !this.endless.flow) || this.endlessReview || this.endlessPicker); }
    get endlessOptions() { return this.endless ? supplyChoices(this.endlessVillage!, this.endless) : []; }
    get pendingStreamLoot() {
        return this.endless?.flow && this.battle?.loot ? this.battle.loot.drops.length - this.streamStart.drops : 0;
    }
    get endlessUpgrades() {
        const r = this.endless;
        return !r ? [] : supplyPool(this.endlessVillage!, r).filter(x => r.boosts[x.id]);
    }
    prepareEndless() {
        if (this.state?.phase !== "DAY" || this.saves.pending || this.endless || this.temporaryTestActive || this.state.legacy.bestNight < ENDLESS.unlock) return;
        const draft = this.endlessDraft = clone(this.state);
        draft.gate = gateCapacity(draft);
        delete draft.wave!.special;
    }
    startEndless() {
        if (!this.endlessDraft || !this.state || this.endless || this.saves.pending || this.pauses.has("ASSETS")) return;
        const next = clone(this.state);
        try {
            next.endless = beginEndless(this.endlessDraft, Date.now());
            this.endlessDraft = null;
            this.resume("CHOICE");
            this.submit(next);
        } catch (error) { this.error = String(error); this.changed(); }
    }
    private enterEndless(village: GameState) {
        const r = village.endless!;
        const field = endlessField(village, r);
        applyCommand(field, { type: "NIGHT", useCherryForEmpty: true });
        const night = field.night!;
        delete night.expressDropRule; delete night.airdropRule;
        if (r.flow) {
            this.endlessLast = undefined;
            this.streamStart = { kills: r.kills, seconds: r.seconds, coins: r.coins, drops: 0, chiefKills: 0 };
            night.ammoSpent = r.flow.spent.slice();
        }
        if (!r.flow) for (const id of r.team) if (night.heroAttack?.[id]) {
            const scale = 1 + ((r.boosts[id] || 0) + (id === SIBEIER.actorId ? 0 : r.boosts.all || 0)) / 100;
            if (id === XUCHAO.actorId && night.xuchao)
                night.xuchao.summonDamage = Math.ceil(night.xuchao.summonDamage * scale * (1 + (r.boosts["talent:" + id] || 0) / 100));
            night.heroAttack[id] = Math.ceil(night.heroAttack[id]! * scale);
        }
        this.endlessVillage = village;
        this.endlessPicker = this.endlessReview = false;
        this.endlessElapsed = 0;
        this.state = field; this.boot = null; this.error = "";
        this.finishedBattle = null; this.taskCombat = null; this.dailyTaskRefresh = undefined;
        this.pauses.delete("USER"); this.pauses.delete("CHOICE"); this.pauses.delete("SAVE_PENDING");
        this.battleSaveMode = false; this.accumulator = this.specialIntroLeft = 0;
        this.combatFeedback = []; this.aimingBlastIn = this.aimingPatrolIn = null;
        this.battle = new BattleSimulation(field);
        this.changed();
    }
    openEndlessDrop() {
        if (this.flightBox) {
            if (this.endlessBlocked || this.endlessLast || this.saves.pending || this.pauses.size || this.blastAiming || this.patrolAiming ||
                this.endlessElapsed < ENDLESS.fly || !this.endlessOptions.length) return;
            this.stopPatrolRapid();
            this.endlessPicker = true;
            this.changed();
            return;
        }
        if (this.endless?.step !== "drop" || this.saves.pending || this.endlessPicker) return;
        const choices = this.endlessOptions;
        if (choices.length === 1) this.chooseEndless(choices[0].id);
        else { this.endlessPicker = true; this.changed(); }
    }
    chooseEndless(id: string) {
        const current = this.endless;
        if (current?.flow) {
            if (!this.endlessPicker || this.pauses.size || this.saves.pending || !this.flightBox || !this.endlessOptions.some(a => a.id === id)) return;
            const battle = this.battle!;
            this.endlessLast = selectSupply(this.endlessVillage!, current, id);
            battle.applyFlightUpgrade(id, this.endlessLast.amount);
            if (id.startsWith("ammo:")) for (const [index, t] of this.endlessVillage!.towers.entries()) {
                if (t.kind && id === "ammo:" + t.kind) battle.base.towers[index].kind = t.kind;
            }
            this.state!.ammoSupply = clone(current.ammo);
            this.state!.endless = clone(current);
            this.endlessElapsed = 0;
            this.endlessPicker = false;
            while (current.flow.boxes.length && !this.endlessOptions.length) current.flow.boxes.shift();
            this.saveStream(battle, false);
            return;
        }
        if (this.endless?.step !== "drop" || this.saves.pending || !this.endlessOptions.some(a => a.id === id)) return;
        const next = clone(this.endlessVillage!);
        this.endlessLast = selectSupply(next, next.endless!, id);
        this.submit(next);
    }
    leaveEndless(again: boolean) {
        if (this.endless?.step !== "result" || this.saves.pending) return;
        const next = clone(this.endlessVillage!);
        delete next.endless;
        this.endlessAgain = again;
        this.submit(next);
    }
    /** 连续战斗的自动存档和选择共用一次事务，重试只提交原候选，绝不重建场上对象。 */
    private saveStream(battle: BattleSimulation, finished: boolean) {
        const village = clone(this.endlessVillage!), r = battle.base.endless!, f = r.flow!, start = this.streamStart;
        const drops = battle.loot!.drops;
        for (let i = start.drops; i < drops.length; i++) {
            const { id } = drops[i], inventory = village.battleLoot ??= {};
            inventory[id] = (inventory[id] || 0) + 1;
            r.loot[id] = (r.loot[id] || 0) + 1;
        }
        start.drops = drops.length;
        r.seconds = start.seconds + Math.round(battle.tick * RULE.step / battle.normalPace);
        r.coins = Math.max(0, start.coins - battle.paidBurstCost);
        for (const change of battle.pawnChanges ?? []) r.coins = Math.max(0, r.coins + change);
        if (battle.endlessRescued) r.rescued = true;
        f.spent = this.state!.night!.ammoSpent!.slice();
        battle.recordEndlessUses();
        if (r.kills > (village.legacy.endlessKillBest?.kills ?? 0)) {
            r.record = true;
            village.legacy.endlessKillBest = { kills: r.kills, team: r.team.slice() };
        }
        if (finished) {
            r.step = "result";
            this.endlessLast = undefined;
            this.endlessPicker = false;
        }
        village.endless = clone(r);
        this.submit(village, finished ? false : "ENDLESS_CHECKPOINT");
    }
    private advanceStream(battle: BattleSimulation, finished: boolean) {
        const r = battle.base.endless!, f = r.flow!, start = this.streamStart, loot = battle.loot!, state = this.state!;
        const oldTier = r.won, previous = f.boxes[0];
        r.kills = start.kills + loot.killCount;
        r.gate = Math.max(0, battle.gate);
        r.ammo = state.ammoSupply!;
        r.won = Math.floor(r.kills / ENDLESS.killsPerTier);
        if (battle.endlessRescued) r.rescued = true;
        if (r.won !== oldTier) {
            battle.advanceEndlessTier();
            state.night!.ammoSpent = [];
            for (const [i, t] of this.endlessVillage!.towers.entries()) if (t.kind && isPaidAmmo(t.kind))
                battle.base.towers[i].kind = ammoRemaining(state, t.kind) > 0 ? t.kind : STARTER_AMMO[0];
        }
        if (battle.paidBurstCost && !battle.pawnChanges?.length) r.coins = Math.max(0, start.coins - battle.paidBurstCost);
        if (f.active.length) f.active = battle.enemies.filter(e => f.active.includes(e.kind) && e.hp > 0).map(e => e.kind);
        if (loot.chiefKills > start.chiefKills) {
            start.chiefKills = loot.chiefKills;
            const kind = f.chiefs * ENDLESS.boss % ENDLESS.gold === 0 ? "gold" : "chief";
            if (!f.boxes.some(box => box.kind === kind)) f.boxes.unshift({ kind, at: r.kills });
        }
        if (r.kills >= f.next) {
            if (!f.boxes.some(box => box.kind === "normal")) f.boxes.push({ at: f.next, kind: "normal" });
            f.next = nextFlight(r.seed, r.kills);
        }
        if (f.boxes[0] !== previous && !this.endlessLast) {
            while (f.boxes.length && !this.endlessOptions.length) f.boxes.shift();
            this.endlessElapsed = 0;
        }
        if (finished || oldTier !== r.won) {
            this.saveStream(battle, finished);
            return true;
        }
        if (previous !== f.boxes[0]) this.changed();
        return false;
    }
    private finishEndless(battle: BattleSimulation, won: boolean) {
        if (battle.base.endless?.flow) { this.advanceStream(battle, true); return; }
        const next = clone(this.endlessVillage!), r = next.endless!;
        r.kills += battle.loot!.killCount;
        r.seconds += Math.round(battle.tick * RULE.step / battle.normalPace);
        if (battle.endlessRescued) r.rescued = true;
        if (won) {
            r.won++;
            r.gate = battle.effectiveGate;
            r.coins -= battle.paidBurstCost;
            for (const change of battle.pawnChanges ?? []) r.coins = Math.max(0, r.coins + change);
            r.ammo = clone(this.state!.ammoSupply!);
            for (const { id } of battle.loot!.drops) {
                const items = next.battleLoot ??= {};
                items[id] = (items[id] || 0) + 1;
                r.loot[id] = (r.loot[id] || 0) + 1;
            }
            if (r.won > (next.legacy.endlessBest?.waves ?? 0)) {
                r.record = true;
                next.legacy.endlessBest = { waves: r.won, team: r.team.slice() };
            }
            r.step = "drop";
            // 所有可用强化均达上限时直接进入下一波，不生成空选择页。
            if (!supplyChoices(next, r).length) r.step = "fight";
        } else r.step = "result";
        this.submit(next);
    }
    private currentError = "";
    /** 仅供表现层识别新提示；同文案再次报错也递增，不写入存档或参与业务判断。 */
    errorRevision = 0;
    get error() { return this.currentError; }
    set error(value: string) { this.currentError = value; if (value) this.errorRevision++; }
    changed = () => {}; private accumulator = 0;
    private readonly heroStep = new HeroWalkStep();
    /** 开场只消耗前台时间，不进战斗步、重演和预演。 */
    specialIntroLeft = 0;
    /** 保存成功时决定复用旧战斗、从战前快照重来，或按常规换场。保存重试使用同一模式。 */
    private battleSaveMode: boolean | "RESTART_NIGHT" | "AMMO_SPEND" | "ENDLESS_CHECKPOINT" = false;
    /** 供表现层识别已保存的新村；同 run 的纯净开局也递增，普通进度保存不递增。 */
    private currentVillageRevision = 0;
    get villageRevision() { return this.currentVillageRevision; }
    /** 只消费已提交的开村事件。试战返回也会重置场景，不能用场景版本单独判断。 */
    private villageOpening = false;
    takeVillageOpening() {
        const pending = this.villageOpening;
        this.villageOpening = false;
        return pending;
    }
    /** 标记当前候选为开村操作；提交失败后重试也要在成功时清理旧村表现。 */
    private pendingNewVillage = false;
    /** 只在进入/返回/重开时更新；不会在常驻跨午夜时自动打断游戏。 */
    private visitDate: string | null = null;
    dailyRationDate: string | null = null;
    private daily521ExposureChecked?: { port: StoragePort; date: string; shown?: boolean };
    /** 气泡沿用每日展示的读回结果，检查过日期本身不代表已经展示。 */
    daily521Shown(date: string) {
        const checked = this.daily521ExposureChecked;
        return checked?.port === this.saves.port && checked.date === date && checked.shown === true;
    }
    private temporaryTest: {
        saves: SaveStore; settings: DeviceSettings; heroTrial: boolean; zhouboTransform: boolean;
        bossTrial?: { gateInvulnerable: boolean };
    } | null = null;
    private mainDeviceSettings = new DeviceSettings(this.mainSaves.port);
    private get deviceSettings() { return this.temporaryTest?.settings ?? this.mainDeviceSettings; }
    get saves() { return this.temporaryTest?.saves ?? this.mainSaves; }
    /** 村庄辅助数据和双槽同时切换，临时测试的道具及引导不写回原村庄。 */
    readonly villagePort: StoragePort = {
        read: key => this.saves.port.read(key),
        write: (key, value) => this.saves.port.write(key, value),
        remove: key => this.saves.port.remove?.(key)
    };
    readonly villageItems = new VillageItemStorage(this.villagePort, () => this.saves.villageId);
    readonly guides = new VillageGuides(this.villagePort, () => this.saves.villageId);
    get temporaryTestActive() { return this.temporaryTest !== null; }
    get heroTrialActive() { return this.temporaryTest?.heroTrial === true; }
    get bossTrialActive() { return this.temporaryTest?.bossTrial !== undefined; }
    private manualTestGateInvulnerable = false;
    get testGateInvulnerable() {
        return this.heroTrialActive || (this.temporaryTest?.bossTrial?.gateInvulnerable ?? this.manualTestGateInvulnerable);
    }
    private pendingGuide?: GuideTrack;
    private recordedGuides = new Set<GuideTrack>();
    // 只在合成命令成功提交时交给表现层一次，重试沿用同一笔候选，普通读档不补播。
    private pendingPhotoHero?: HeroChoice;
    private photoHero?: HeroChoice;
    takePhotoHero() {
        const id = this.photoHero;
        this.photoHero = undefined;
        return id;
    }
    private pendingEssence: EssenceFeedback | undefined;
    private essenceFeedback: EssenceFeedback | undefined;
    private purchaseFeedback = false;
    private usedItem?: string;
    takeUsedItem() { const result = this.usedItem; this.usedItem = undefined; return result; }
    private laborFeedback = 0;
    takeLaborFeedback() { const amount = this.laborFeedback; this.laborFeedback = 0; return amount; }
    takeEssenceFeedback() { const result = this.essenceFeedback; this.essenceFeedback = undefined; return result; }
    takePurchaseFeedback() { const result = this.purchaseFeedback; this.purchaseFeedback = false; return result; }
    constructor(private readonly mainSaves: SaveStore, private today = () => localGiftDate(new Date()), readonly testEntryEnabled = false) {}
    get taskDate() { return this.today(); }
    enter() { this.visitDate = this.today(); this.checkDailyRation(); this.queueDailyTaskRefresh(this.visitDate); this.changed(); }

    private queueDailyTaskRefresh(date = this.taskDate) {
        const state = this.state, saves = this.saves;
        if (this.endless || !state || !dailyTasksNeedRefresh(state, date)) {
            this.dailyTaskRefresh = undefined;
            return false;
        }
        const pending = this.dailyTaskRefresh;
        if (pending?.state !== state || pending.date !== date || pending.saves !== saves)
            this.dailyTaskRefresh = { state, date, saves, work: generateDailyTasks(state, date) };
        return true;
    }
    /** 仅供尚未应用操作的村庄副本使用。跳关和试战已改过输入，仍独立预演。 */
    private prepareCommandTasks(next: GameState, date: string) {
        if (!dailyTasksNeedRefresh(next, date)) return;
        const pending = this.dailyTaskRefresh;
        if (!pending || pending.state !== this.state || pending.date !== date || pending.saves !== this.saves) {
            prepareDailyTasks(next, date);
            return;
        }
        // 保持同步结算和首次操作计入任务的顺序。操作被拒绝时，后台仍可提交未计进度的结果。
        if (!pending.completed) {
            try {
                prepareDailyTasks(next, date, pending.work);
                pending.completed = next.dailyTasks;
            } catch (error) {
                // 生成器抛错后已经关闭，不把它留给下一帧。
                pending.work = generateDailyTasks(pending.state, date);
                throw error;
            }
        }
        if (pending.completed) next.dailyTasks = clone(pending.completed);
    }
    private advanceDailyTaskRefresh() {
        if (this.saves.pending || this.pauses.has("BACKGROUND") || this.pauses.has("DISABLED") || this.pauses.has("ASSETS")) return;
        if (!this.queueDailyTaskRefresh()) return;
        const pending = this.dailyTaskRefresh!;
        const deadline = Date.now() + DAILY_TASK_FRAME.milliseconds;
        try {
            for (let step = 0; step < DAILY_TASK_FRAME.steps; step++) {
                const result = pending.completed ? { done: true, value: pending.completed } : pending.work.next();
                if (result.done) {
                    this.dailyTaskRefresh = undefined;
                    // 可跨日、开新夜或切换试战村庄。只将结果交给发起预演的日期、已提交状态和存档作用域。
                    if (result.value && this.state === pending.state && this.saves === pending.saves && this.taskDate === pending.date)
                        this.submit({ ...pending.state, dailyTasks: result.value });
                    return;
                }
                if (Date.now() >= deadline) break;
            }
        } catch (error) {
            this.dailyTaskRefresh = undefined;
            this.nextTaskClockCheck = Date.now() + DAILY_TASKS.clockCheckMs;
            this.error = error instanceof Error ? error.message : String(error);
            this.changed();
        }
    }
    claimTask(kind: TaskKind, issuedDate: string) {
        if (!this.state || this.saves.pending || this.pauses.has("BACKGROUND") || this.pauses.has("DISABLED") || this.pauses.has("ASSETS")) return;
        if (this.queueDailyTaskRefresh()) { this.changed(); return; }
        const next = clone(this.state);
        try {
            const id = claimDailyTask(next, kind, issuedDate, this.taskDate);
            this.submit(next, false, undefined, { id, delta: 1, before: this.villageItems.backpack().items[id] ?? 0 });
        } catch (e) { this.error = e instanceof Error ? e.message : String(e); this.changed(); }
    }
    /** 与状态接受共用调度：清晨/失败/启动/保存先完成，安全时才暂停领取。 */
    private checkDailyRation() {
        if (this.endless) return;
        const s = this.state;
        if (!s || this.saves.pending) return;
        if (this.dailyRationDate !== null && s.legacy.lastRationDate !== null && s.legacy.lastRationDate >= this.dailyRationDate) {
            this.dailyRationDate = null; this.resume("DAILY_RATION"); this.resume("WAIT_RESUME");
        }
        if (this.visitDate === null || (s.phase !== "DAY" && s.phase !== "NIGHT")) return;
        if (dailyGiftAvailable(s, this.visitDate)) {
            this.dailyRationDate = this.visitDate; this.pause("DAILY_RATION");
        } else { this.dailyRationDate = null; this.resume("DAILY_RATION"); }
    }
    claimDailyRation() {
        if (!this.state || this.dailyRationDate === null || this.saves.pending || this.pauses.has("BACKGROUND") || this.pauses.has("DISABLED")) return;
        // 确认时再次核对日期；道具和领取日共用同一保存候选。
        this.visitDate = this.today();
        if (!dailyGiftAvailable(this.state, this.visitDate)) { this.checkDailyRation(); this.changed(); return; }
        this.dailyRationDate = this.visitDate;
        this.command({ type: "DAILY_RATION", date: this.visitDate });
    }
    /** 视图已空闲时留下一次展示记录。用村礼已提交的日期判定资格。 */
    takeDaily521Exposure() {
        const s = this.state, date = this.visitDate;
        if (!date || s?.phase !== "DAY" || s.legacy.lastRationDate !== date ||
            !featureUnlocked(s.legacy.bestNight, "laohu521") || s.openingGuide && !s.openingGuide.complete ||
            this.saves.pending || this.dailyRationDate !== null || this.pauses.size) return false;
        const port = this.saves.port;
        if (this.daily521ExposureChecked?.port === port && this.daily521ExposureChecked.date === date) return false;
        this.daily521ExposureChecked = { port, date };
        try {
            if (date !== this.taskDate) return false;
            const shown = port.read(DAILY_521_EXPOSURE_KEY);
            this.daily521ExposureChecked.shown = shown === date;
            if (shown !== null && (!validGiftDate(shown) || shown >= date)) return false;
            port.write(DAILY_521_EXPOSURE_KEY, date);
            this.daily521ExposureChecked.shown = port.read(DAILY_521_EXPOSURE_KEY) === date;
            return this.daily521ExposureChecked.shown;
        } catch (error) {
            console.warn("[521] 无法核对每日展示记录", error);
            return false;
        }
    }
    loadOrCreateVillage() {
        this.load();
        // 已验证的旧格式直接用新村覆盖。读取失败、混合版本和坏档保留保护流程。
        if (!this.state && this.boot?.kind === "new") this.newVillage();
        else if (!this.state && this.boot?.kind === "incompatible" && this.boot.obsolete) this.newVillage(true);
    }
    load() {
        if (this.saves.pending) { this.retry(); return; }
        try {
            this.boot = this.saves.inspect(); this.error = "";
            if (this.boot.kind === "ready") { this.finishedBattle = null; this.combatFeedback = []; this.accept(this.boot.state); }
            else if (this.boot.kind === "complete-clean-start" || this.boot.kind === "complete-backpack-change") {
                this.pendingNewVillage = this.boot.kind === "complete-clean-start"; this.pauses.add("SAVE_PENDING"); this.retry();
            } else this.changed();
        }
        catch (e) { this.error = String(e); this.boot = { kind: "blocked", reason: "微信存档暂时读取失败。请重试，未新建或覆盖进度。", canReset: false }; this.changed(); }
    }
    recover() {
        if (this.boot?.kind !== "recover") return;
        this.finishedBattle = null; this.combatFeedback = []; this.accept(this.boot.state);
    }
    newVillage(reset = false) {
        if (this.saves.pending) return;
        if (reset) {
            if (!(this.boot?.kind === "incompatible" || (this.boot?.kind === "blocked" && this.boot.canReset))) return;
        } else if (this.state ? this.boot !== null : this.boot?.kind !== "new") return;
        if (this.visitDate !== null) this.visitDate = this.today();
        // 首次开村写普通档，已有村庄的重开同时覆盖两个存档槽。
        const mode: SaveMode = reset ? "RESET" : this.state ? "CLEAN_START" : "NORMAL";
        this.submit(createGame(Date.now() >>> 0), false, mode);
    }
    private accept(s: GameState, newVillage = false) {
        const settings = this.deviceSettings.resolve(s.settings);
        if (s.settings.music !== settings.music || s.settings.speed !== settings.speed) s = { ...s, settings };
        if (s.endless) { this.enterEndless(s); return; }
        this.endlessVillage = null;
        this.endlessLast = undefined;
        if (newVillage) this.endlessDraft = null;
        // 附加关结算也直接回到白天，保留最后一击与奖励演出，主动回村才清除。
        const abandonedNight = this.state?.phase === "NIGHT" && s.phase === "DAY" && !this.finishedBattle;
        const sameNight = !newVillage && (this.battleSaveMode === true || this.battleSaveMode === "AMMO_SPEND") &&
            this.battle !== null && s.phase === "NIGHT";
        if (newVillage) {
            this.currentVillageRevision++;
            // 试战用 CLEAN_START 在内存里复制村庄，进出试战都不算重新开村。
            this.villageOpening = !this.temporaryTestActive;
            // 前后台、等待恢复和禁用来自应用生命周期；清除旧村自身的暂停。
            this.pauses.delete("USER"); this.pauses.delete("CHOICE"); this.pauses.delete("DAILY_RATION");
            this.dailyRationDate = null;
            this.aimingBlastIn = null;
            this.nextTaskClockCheck = 0;
        }
        if (abandonedNight || this.battleSaveMode === "RESTART_NIGHT") {
            this.pauses.delete("USER");
            this.pauses.delete("CHOICE");
            this.aimingBlastIn = this.aimingPatrolIn = null;
        }
        this.state = s; this.boot = null; this.error = ""; this.pauses.delete("SAVE_PENDING");
        if (!sameNight) {
            // 清晨递归FINALIZE及结算保存重试保留尚未消费的最终事件；不能把最后一击清掉。
            if (newVillage || abandonedNight || s.phase === "NIGHT") { this.finishedBattle = null; this.combatFeedback = []; }
            this.taskCombat = s.phase === "NIGHT" && s.dailyTasks?.tasks.length ? new DailyTaskCombat() : null;
            this.battle = s.phase === "NIGHT" ? new BattleSimulation(s, this.taskCombat ?? undefined,
                this.testEntryEnabled && this.testGateInvulnerable,
                this.testEntryEnabled && this.temporaryTest?.zhouboTransform === true) : null; this.accumulator = 0;
            if (this.battle?.airdrop && !this.recordedGuides.has("airdrop")) {
                try { if (this.guides.get("airdrop")) this.recordedGuides.add("airdrop"); }
                catch (error) { console.warn("[村庄引导] 无法读取进度", error); }
            }
            this.specialIntroLeft = this.battle?.special ? SPECIAL.intro : 0;
        }
        this.battleSaveMode = false;
        if (s.phase === "DAWN") { this.command({ type: "FINALIZE" }); return; }
        this.checkDailyRation();
        this.queueDailyTaskRefresh();
        this.changed();
    }
    private recordGuide(guide: GuideTrack) {
        if (this.recordedGuides.has(guide)) return;
        try { this.guides.mark(guide); this.recordedGuides.add(guide); }
        catch (error) { console.warn("[村庄引导] 无法记录操作结果", error); }
    }
    private submit(next: GameState, battleMode: typeof this.battleSaveMode = false, start?: SaveMode, backpack?: BackpackChange, essence?: EssenceFeedback, guide?: GuideTrack, photoHero?: HeroChoice) {
        if (next.endless && next.phase !== "DAY") throw Error("禁止保存无尽战斗副本");
        try {
            if (start !== undefined) next.settings = this.deviceSettings.resolve(next.settings);
            this.saves.prepare(next, start, start !== undefined, backpack); this.battleSaveMode = battleMode; this.pendingNewVillage = start !== undefined;
            this.pendingEssence = essence; this.pendingGuide = guide; this.pendingPhotoHero = photoHero;
            if (battleMode !== "AMMO_SPEND" && battleMode !== "ENDLESS_CHECKPOINT") this.stopPatrolRapid();
            this.pauses.add("SAVE_PENDING"); this.retry();
        } catch (e) { this.error = e instanceof Error ? e.message : String(e); this.changed(); }
    }
    retry() {
        if (!this.saves.pending) { this.load(); return; }
        try {
            const purchase = this.saves.pending.backpack?.change.delta === 1 && !!this.state && this.state.coins > this.saves.pending.state.coins;
            const change = this.saves.pending.backpack?.change;
            const state = this.saves.commit(), newVillage = this.pendingNewVillage;
            this.usedItem = change?.delta === -1 ? change.id : undefined;
            this.photoHero = this.pendingPhotoHero; this.pendingPhotoHero = undefined;
            this.essenceFeedback = this.pendingEssence; this.pendingEssence = undefined;
            this.purchaseFeedback = purchase || !!(this.state?.phase === "DAY" && !newVillage && SHOP_PRODUCTS.some(({ ammo }) =>
                ammo && ammoRemaining(state, ammo) > ammoRemaining(this.state!, ammo)));
            if (newVillage) { this.recordedGuides.clear(); this.laborFeedback = 0; }
            if (this.pendingGuide === "claim" && this.state) this.laborFeedback = this.state.population.pending;
            if (this.pendingGuide) this.recordGuide(this.pendingGuide);
            this.pendingGuide = undefined;
            this.pendingNewVillage = false;
            if (this.battleSaveMode === "ENDLESS_CHECKPOINT") {
                this.battleSaveMode = false;
                this.endlessVillage = state;
                this.state!.legacy = clone(state.legacy);
                this.state!.endless = clone(state.endless!);
                this.pauses.delete("SAVE_PENDING");
                this.error = "";
                this.changed();
                return;
            }
            this.accept(state, newVillage);
        } catch (e) { this.error = e instanceof Error ? e.message : String(e); this.changed(); }
    }
    buyItem(id: ItemId) {
        const state = this.state;
        if (!state || this.saves.pending || this.pauses.has("BACKGROUND") || this.pauses.has("DISABLED")) return;
        try {
            const { product, affordable } = shopOffer(state, id);
            if (product.ammo && ammoRemaining(state, product.ammo) > 0) throw new Error(ITEMS[id].name + "还有剩余场次");
            if (!affordable) throw new Error("尔币不足");
            this.villageItems.shop();
            const next = { ...state };
            spend(next, product.coins);
            if (product.ammo) {
                next.ammoSupply = { ...initialAmmoSupply(state), [product.ammo]: AMMO_SUPPLY.pack };
                if (product.ammo === "SLOW") next.iceAmmoUnlocked = true;
                else next.ammoLevels = { ...next.ammoLevels, [product.ammo]: next.ammoLevels[product.ammo] ?? 1 };
                this.submit(next);
                return;
            }
            const count = this.villageItems.backpack().items[id] ?? 0;
            this.submit(next, false, undefined, { id, delta: 1, before: count });
        } catch (e) { this.error = e instanceof Error ? e.message : String(e); this.changed(); }
    }
    sellBattleLoot(id?: string) {
        const state = this.state;
        if (state?.phase !== "DAY" || !state.battleLoot || this.saves.pending ||
            this.pauses.has("BACKGROUND") || this.pauses.has("DISABLED") || this.pauses.has("WAIT_RESUME") ||
            this.pauses.has("DAILY_RATION") || this.pauses.has("ASSETS")) return;
        const inventory = { ...state.battleLoot };
        let quantity: number;
        if (id === undefined) quantity = Object.values(inventory).reduce((sum, count) => sum + count, 0);
        else {
            if (!battleLootItem(id) || !inventory[id]) return;
            quantity = 1;
            if (--inventory[id] === 0) delete inventory[id];
        }
        if (!quantity) return;
        const next = { ...state };
        if (id === undefined || !Object.keys(inventory).length) delete next.battleLoot;
        else next.battleLoot = inventory;
        try {
            earnCoins(next, quantity * BATTLE_LOOT.saleCoins);
            this.submit(next);
        } catch (error) { this.error = error instanceof Error ? error.message : String(error); this.changed(); }
    }
    useGateKit() {
        const state = this.state;
        if (!state || this.saves.pending || this.pauses.has("BACKGROUND") || this.pauses.has("DISABLED")) return;
        try {
            const reason = gateKitUnavailable(state), id = DAILY_GIFT_ITEM;
            requireRule(!reason, reason!);
            const count = this.villageItems.backpack().items[id] ?? 0;
            requireRule(count > 0, "背包里没有修门工具");
            const next = clone(state), quote = gateRepairQuote(state), date = this.taskDate;
            this.prepareCommandTasks(next, date);
            next.gate = Math.min(quote.maximum, state.gate + quote.perRepair);
            creditTaskCommand(state, next, { type: "REPAIR" }, date);
            this.submit(next, false, undefined, { id, delta: -1, before: count }, undefined, "gateKitAction");
        } catch (e) { this.error = e instanceof Error ? e.message : String(e); this.changed(); }
    }
    useVillageItem(use: VillageItemUse) {
        const state = this.state;
        if (!state || this.saves.pending || [...this.pauses].some(reason => reason !== "CHOICE")) return;
        try {
            const date = this.taskDate, id = use.id;
            const reason = villageItemUnavailable(state, id, date);
            requireRule(!reason, reason!);
            const count = this.villageItems.backpack().items[id] ?? 0;
            requireRule(count > 0, "背包中没有这件道具");
            const next = clone(state);
            switch (use.id) {
                case HANDA_NIGHT.id:
                    next.handaNightReady = true;
                    break;
                case HORN.id:
                    // 首个成年年龄格拥有完整劳作期。外来人口不计入本村出生数。
                    next.population.ages[RULE.growNights]++;
                    break;
                case INCENSE.id:
                    requireRule(use.day === incenseDay(state) && incenseChoices(state).includes(use.special), "可预约的特殊守村已变化");
                    next.reservedSpecial = use.special;
                    break;
                case ENVELOPE.id: {
                    const day = activeDailyTasks(next, date);
                    requireRule(day && use.date === date, "这项每日任务已刷新");
                    const task = favorTargets(day).find(t => t.kind === use.kind);
                    requireRule(task, "任务已变化，请重新选择");
                    task.favor = true;
                    task.progress = 0;
                    break;
                }
                default: throw new Error("无法使用此道具");
            }
            this.submit(next, false, undefined, { id, delta: -1, before: count });
        } catch (e) { this.error = e instanceof Error ? e.message : String(e); this.changed(); }
    }
    useEssence(person: string) {
        const state = this.state;
        if (!state || this.saves.pending || this.pauses.has("BACKGROUND") || this.pauses.has("DISABLED")) return;
        try {
            if (!heroCardId(person) || !heroEssenceTargets(state).some(hero => hero.actorId === person))
                throw new Error("当前英雄无法使用道具");
            const count = this.villageItems.backpack().items[LIANG_ESSENCE.id] ?? 0;
            if (!count) throw new Error("背包里没有靓哥的精华");
            // 只在确认后抽一次，重试使用存档候选，不推进排波随机序列。
            const nights = LIANG_ESSENCE.minNights + Math.floor(Math.random() * (LIANG_ESSENCE.maxNights - LIANG_ESSENCE.minNights + 1));
            const next = clone(state);
            const life = next.heroCards!.living[person]!;
            requireRule(Number.isSafeInteger(life.years + nights), "寿命已达安全范围");
            life.years += nights;
            this.submit(next, false, undefined, { id: LIANG_ESSENCE.id, delta: -1, before: count }, { person, nights }, "essenceAction");
        } catch (e) { this.error = e instanceof Error ? e.message : String(e); this.changed(); }
    }
    useLaohu521(testJackpot = false) {
        const state = this.state;
        if (!state || this.saves.pending || [...this.pauses].some(reason => reason !== "CHOICE")) return;
        if (testJackpot && !this.canUseTestTools) return;
        try {
            const next = clone(state);
            playLaohu(next, Math.random, testJackpot);
            this.submit(next, false, undefined, undefined, undefined, testJackpot ? undefined : "game521Start");
        } catch (e) { this.error = e instanceof Error ? e.message : String(e); this.changed(); }
    }
    /** 关闭只确认这一次胜利弹窗，未领收益跨波、跨日保留。 */
    dismissLabor(day: number) {
        const s = this.state;
        if (s?.phase !== "DAY" || s.population.notice?.day !== day || this.saves.pending ||
            [...this.pauses].some(p => p !== "CHOICE")) return;
        const next = clone(s);
        delete next.population.notice;
        this.submit(next);
    }
    /** 钱包、余额和本次弹窗回执同笔落盘。重试只提交原候选，不能再领取一次。 */
    claimLabor() {
        const s = this.state;
        if (s?.phase !== "DAY" || !s.population.pending || this.saves.pending ||
            [...this.pauses].some(p => p !== "CHOICE")) return;
        try {
            const next = clone(s);
            earnCoins(next, next.population.pending);
            next.population.pending = 0;
            delete next.population.notice;
            this.submit(next, false, undefined, undefined, undefined, "claim");
        } catch (error) { this.error = error instanceof Error ? error.message : String(error); this.changed(); }
    }
    startClinic() {
        const s = this.state, date = this.taskDate;
        if (s?.phase !== "DAY" || s.completed < CLINIC.unlockWaves || s.openingGuide && !s.openingGuide.complete ||
            this.temporaryTestActive || this.saves.pending || [...this.pauses].some(p => p !== "CHOICE")) return;
        const day = clinicDay(s, date);
        if (day.date !== date || !day.remaining || day.patient) return;
        this.submit({ ...s, clinic: { ...day, remaining: day.remaining - 1, patient: createClinicPatient() } });
    }
    dischargeClinic(round: ClinicRound) {
        const s = this.state, result = round.result;
        if (!round.next || s?.phase !== "DAY" || !s.clinic?.patient || s.clinic.patient !== round.patient ||
            this.temporaryTestActive || this.saves.pending || [...this.pauses].some(p => p !== "CHOICE")) return;
        if (!result) {
            this.submit({ ...s, clinic: { ...s.clinic, patient: round.next } });
            return;
        }
        // 同一笔提交清除患者并入账。跨日时保留原发号日期，今日额度由 clinicDay 计算。
        const next = { ...s, clinic: { ...s.clinic } };
        delete next.clinic.patient;
        earnCoins(next, result.fee);
        this.submit(next);
    }
    joinChickenStreak() {
        const state = this.state;
        if (state?.phase !== "DAY" || state.chickenStreak || this.saves.pending || !featureUnlocked(state.completed, "chickenStreak") ||
            state.openingGuide && !state.openingGuide.complete || [...this.pauses].some(reason => reason !== "CHOICE")) return;
        const { minimumTarget, maximumTarget } = CHICKEN_STREAK;
        const target = minimumTarget + Math.floor(Math.random() * (maximumTarget - minimumTarget + 1));
        this.submit({ ...state, chickenStreak: { target, wins: 0, shown: 0 } });
    }
    acknowledgeChickenStreak(observed: ChickenStreak) {
        const state = this.state;
        if (!state || state.chickenStreak !== observed || this.saves.pending || [...this.pauses].some(reason => reason !== "CHOICE")) return;
        if (state.phase !== "DAY") return;
        const next = { ...state };
        if (observed.failed) delete next.chickenStreak;
        else if (observed.shown < observed.wins) next.chickenStreak = { ...observed, shown: observed.wins };
        else return;
        this.submit(next);
    }
    resolveBarbecue(observed: GameState["bbq"], round: BarbecueRound | null) {
        const state = this.state;
        if (!observed || state?.phase !== "DAY" || state.bbq !== observed || this.saves.pending ||
            [...this.pauses].some(reason => reason !== "CHOICE") || round && !round.finished) return;
        const next = clone(state);
        if (round?.won) awardHeroCards(next.heroCards!, ERNAN.actorId, BBQ.reward);
        if (round && !round.won && !observed.retry) next.bbq = { retry: true };
        else delete next.bbq;
        this.submit(next);
    }
    claimChickenStreak(observed: ChickenStreak) {
        const state = this.state;
        if (state?.phase !== "DAY" || state.chickenStreak !== observed || observed.failed || observed.shown !== observed.target ||
            this.saves.pending || [...this.pauses].some(reason => reason !== "CHOICE")) return;
        try {
            const next = clone(state);
            earnCoins(next, observed.target * CHICKEN_STREAK.coinsPerWave);
            const { bonus } = CHICKEN_STREAK;
            if (Math.random() * 100 < bonus.chance) awardHeroCards(next.heroCards!, bonus.hero, bonus.count);
            delete next.chickenStreak;
            this.submit(next);
        } catch (e) { this.error = e instanceof Error ? e.message : String(e); this.changed(); }
    }
    sendExpressOrder() {
        const state = this.state, progress = state?.xuyongExpress;
        if (state?.phase !== "DAY" || !progress?.orders || progress.delivered >= EXPRESS.ordersPerBonus ||
            this.saves.pending || [...this.pauses].some(reason => reason !== "CHOICE")) return false;
        const next = clone(state);
        next.xuyongExpress = { orders: progress.orders - 1, delivered: progress.delivered + 1 };
        earnCoins(next, EXPRESS.tipCoins);
        this.submit(next, false, undefined, undefined, undefined, "expressSend");
        return true;
    }
    claimExpressBonus() {
        const state = this.state, progress = state?.xuyongExpress;
        if (state?.phase !== "DAY" || progress?.delivered !== EXPRESS.ordersPerBonus ||
            this.saves.pending || [...this.pauses].some(reason => reason !== "CHOICE")) return false;
        const next = clone(state);
        next.xuyongExpress = { orders: progress.orders, delivered: 0 };
        earnCoins(next, EXPRESS.bonusCoins);
        if (Math.random() * 100 < EXPRESS.bonus.percent) awardHeroCards(next.heroCards!, EXPRESS.bonus.hero, EXPRESS.bonus.count);
        this.submit(next, false, undefined, undefined, undefined, "expressClaim");
        return true;
    }
    jumpToTestNight() {
        const state = this.state;
        if (!this.testEntryEnabled || state?.phase !== "DAY" || this.saves.pending || this.pauses.size || this.dailyRationDate !== null) return;
        const next = clone(state), collection = next.heroCards!;
        // 测试跳关保留失守计龄，只限制已经历的胜利次数。
        const earliest = 1 + Math.max(0, ...Object.values(collection.living).map(hero => hero.lived - next.defeats));
        setTestWave(next, Math.max(TEST_ENTRY.day, earliest));
        next.coins = TEST_ENTRY.resources;
        try { grantTestHeroes(next); }
        catch (error) { this.error = error instanceof Error ? error.message : String(error); this.changed(); return; }
        prepareDailyTasks(next, this.taskDate);
        this.submit(next);
    }
    get canUseTestTools() {
        return this.testEntryEnabled && !!this.state && !this.saves.pending && this.dailyRationDate === null &&
            [...this.pauses].every(reason => reason === "CHOICE" || reason === "USER");
    }
    runTestAction(action: TestAction) {
        const state = this.state;
        if (!state || !this.canUseTestTools) return;
        if (action.type === "return" && this.temporaryTest) {
            if (!this.heroTrialActive && !this.bossTrialActive) this.manualTestGateInvulnerable = false;
            this.temporaryTest = null;
            this.pauses.delete("USER");
            this.currentVillageRevision++;
            this.recordedGuides.clear();
            this.finishedBattle = null;
            this.combatFeedback = [];
            this.load();
            return;
        }
        if (action.type === "gate" && (state.phase === "DAY" || state.phase === "NIGHT")) {
            if (this.heroTrialActive) return;
            const bossTrial = this.temporaryTest?.bossTrial;
            if (bossTrial) bossTrial.gateInvulnerable = !bossTrial.gateInvulnerable;
            else this.manualTestGateInvulnerable = !this.manualTestGateInvulnerable;
            if (this.battle) this.battle.testGateInvulnerable = this.testGateInvulnerable;
            this.changed();
            return;
        }
        if (action.type === "repair" && state.phase === "NIGHT" && this.battle && !this.battle.outcome) {
            this.battle.gate = gateCapacity(state);
            this.changed();
            return;
        }
        if (state.phase !== "DAY") return;
        const zhouboTransform = action.type === "zhouboTransform";
        const heroTrial = action.type === "hero" || zhouboTransform;
        if ((action.type === "boss" && this.temporaryTestActive) ||
            (this.bossTrialActive && (action.type === "wave" || heroTrial))) return;
        const next = clone(state);
        try {
            let temporary = false;
            switch (action.type) {
                case "coins":
                    requireRule(TEST_COIN_AMOUNTS.some(amount => action.amount === amount) &&
                        Number.isSafeInteger(next.coins + action.amount), "余额达到测试上限");
                    next.coins += action.amount;
                    break;
                case "wave":
                    requireRule(TEST_WAVES.some(wave => action.wave === wave), "测试波次无效");
                    setTestWave(next, action.wave);
                    if (action.wave < state.day) {
                        try { validateState(next); }
                        catch { adaptTemporaryTestWave(next); validateState(next); temporary = !this.temporaryTest; }
                    }
                    break;
                case "boss":
                    prepareBossTrial(next, action.kind);
                    if (next.day < state.day) {
                        try { validateState(next); }
                        catch { adaptTemporaryTestWave(next); validateState(next); }
                    }
                    temporary = true;
                    break;
                case "skills": grantTestSkills(next); break;
                case "heroes": grantTestHeroes(next); break;
                case "systems":
                    if (next.day < TEST_SYSTEM_WAVE) setTestWave(next, TEST_SYSTEM_WAVE);
                    grantTestSystems(next);
                    break;
                case "prepare": prepareTestOpening(next); break;
                case "zhouboTransform":
                case "hero": {
                    const hero = action.type === "hero" ? action.hero : ZHOUBO.actorId;
                    requireRule(heroCardId(hero), "测试英雄不存在");
                    grantTestHero(next, hero);
                    prepareTestOpening(next, hero);
                    // 辅助单独试战配一名陪练，正式村庄不会自动换队。
                    const ids = [hero];
                    if (hero === SIBEIER.actorId) {
                        grantTestHero(next, SONGLEI.actorId);
                        ids.push(SONGLEI.actorId);
                    }
                    applyCommand(next, { type: "SET_HERO_TEAM", ids });
                    // 保留阵位数组形状，让寻路、备战和战斗共用同一份无塔村庄副本。
                    next.towers = next.towers.map<GameState["towers"][number]>(() => ({ kind: null, level: 0 }));
                    temporary = !this.temporaryTest;
                    break;
                }
                case "repair": next.gate = gateCapacity(next); break;
                default: return;
            }
            prepareDailyTasks(next, this.taskDate);
            if (temporary) {
                // 仅在隔离试战副本中移除，回到正式村庄仍可享受已激活的夜景。
                delete next.handaNightReady;
                validateState(next);
                const values = new Map<string, string>();
                const port: StoragePort = { read: key => values.get(key) ?? null,
                    write: (key, value) => { values.set(key, value); }, remove: key => { values.delete(key); } };
                const saves = new SaveStore(port);
                saves.inspect();
                const settings = new DeviceSettings(port);
                settings.write(next.settings);
                this.temporaryTest = { saves, settings, heroTrial, zhouboTransform };
                if (action.type === "boss") this.temporaryTest.bossTrial = { gateInvulnerable: false };
                this.submit(next, false, "CLEAN_START");
            } else {
                if (heroTrial && this.temporaryTest) {
                    this.temporaryTest.heroTrial = true;
                    this.temporaryTest.zhouboTransform = zhouboTransform;
                }
                this.submit(next);
            }
        } catch (error) { this.error = error instanceof Error ? error.message : String(error); this.changed(); }
    }
    command(c: Command) {
        if (!this.state || this.saves.pending || (c.type === "NIGHT" && this.pauses.has("ASSETS"))) return;
        try {
            if (this.endless && c.type !== "MUSIC") return;
            if (this.endlessDraft && c.type !== "MUSIC" && c.type !== "DAILY_RATION") {
                requireRule(c.type === "SET_HERO_TEAM" || c.type === "TACTIC_EQUIP" || c.type === "TACTIC_CLEAR_SLOT",
                    "请回村后调整永久养成");
                applyCommand(this.endlessDraft, c);
                this.error = ""; this.changed(); return;
            }
            if (c.type === "NIGHT" && this.state.population.notice) return;
            if (c.type === "TOWER" && this.heroTrialActive) throw new Error("英雄试战中无法建塔");
            if (c.type === "SET_HERO_TEAM" && this.heroTrialActive) throw new Error("请从测试工具选择试战英雄");
            const before = this.state, next = clone(before), date = this.taskDate;
            if (c.type !== "MUSIC" && c.type !== "DAILY_RATION") this.prepareCommandTasks(next, date);
            const gift = c.type === "DAILY_RATION" ? DAILY_GIFT_ITEM : null;
            applyCommand(next, c);
            if (c.type === "NIGHT" && c.battleItem !== undefined) {
                if (c.battleItem === XUCHAO_CALL.id) {
                    requireRule(next.completed >= XUCHAO_CALL.unlockWaves, `守住第 ${XUCHAO_CALL.unlockWaves} 波后才能携带徐超的召唤`);
                } else if (c.battleItem === PERMIT.id) {
                    requireRule(next.completed >= PERMIT.unlockWaves, `守住第 ${PERMIT.unlockWaves} 波后才能携带特批条`);
                    requireRule(hasPermitPair(next), "需装配两种不同战技才能携带特批条");
                } else if (c.battleItem === REWIND.id) requireRule(next.completed >= REWIND.unlockWaves,
                    `守住第 ${REWIND.unlockWaves} 波后才能携带旧磁带`);
                else requireRule(c.battleItem === PAGER.id && next.night?.airdropRule === AIRDROP.rule,
                    `守住第 ${AIRDROP.unlockWaves} 波后，带英雄出战才能携带 BP 机`);
                const stock = this.villageItems.backpack().items[c.battleItem];
                requireRule(stock > 0, c.battleItem === XUCHAO_CALL.id ? "背包里没有徐超的召唤" : c.battleItem === PERMIT.id ? "背包里没有特批条" : c.battleItem === REWIND.id ? "背包里没有旧磁带" : "背包里没有 BP 机");
                next.night!.battleItem = { id: c.battleItem, stock,
                    ...(c.battleItem === XUCHAO_CALL.id ? { reinforcement: reinforcementForNight(next) } : {}) };
                if (next.night!.battleItem.reinforcement === MAGUOCHENG.actorId) next.night!.maguochengCombat = MAGUOCHENG.slam.rule;
                if (next.night!.battleItem.reinforcement === CAODAZHUANG.actorId) next.night!.caodazhuangCombat = CAODAZHUANG.rule;
                if (next.night!.battleItem.reinforcement === ERJIE.actorId) next.night!.erjieCombat = ERJIE.rule;
            }
            creditTaskCommand(before, next, c, date);
            if (c.type === "MUSIC") {
                this.deviceSettings.write(next.settings);
                this.state = next; this.error = ""; this.changed();
                return;
            }
            const backpack = typeof gift === "string"
                ? { id: gift, delta: 1 as const, before: this.villageItems.backpack().items[gift] ?? 0 } : undefined;
            const photoHero = c.type === "SPEND_HERO_CARDS" && !this.temporaryTestActive && !heroInfoUnlocked(before, c.id)
                && heroInfoUnlocked(next, c.id) ? c.id : undefined;
            const nonGuideAction = c.type === "TACTIC_EQUIP" && !c.slot;
            this.submit(next, next.phase === "NIGHT" && before.phase === "NIGHT", undefined, backpack, undefined,
                nonGuideAction ? undefined : GUIDE_COMMANDS[c.type], photoHero);
        }
        catch (e) { this.error = e instanceof Error ? e.message : String(e); this.changed(); }
    }
    abandonNight(destination: "VILLAGE" | "RESTART" = "VILLAGE", expectedBattle = this.battle) {
        const { state, battle } = this;
        if (state?.phase !== "NIGHT" || !state.night?.returnPoint || !battle || battle !== expectedBattle || battle.outcome || this.saves.pending ||
            !this.pauses.has("CHOICE") || [...this.pauses].some(reason => reason !== "CHOICE" && reason !== "USER")) return;
        if (this.endless) {
            if (destination === "VILLAGE" && this.endless.step === "fight") this.finishEndless(battle, false);
            return;
        }
        const next = clone(state);
        restoreNightStart(next);
        if (destination === "RESTART") {
            this.submit(next, "RESTART_NIGHT");
            return;
        }
        next.night = null;
        next.phase = "DAY";
        refreshPlannedWave(next);
        if (!next.wave?.special && next.chickenStreak && next.chickenStreak.wins < next.chickenStreak.target) next.chickenStreak.failed = true;
        // SaveStore publishes the state only after the same candidate has committed, including retries.
        this.submit(next);
    }
    pause(reason: Pause) { this.stopPatrolRapid(); this.pauses.add(reason); this.accumulator = 0; this.aimingBlastIn = this.aimingPatrolIn = null; }
    resume(reason: Pause) { this.pauses.delete(reason); this.accumulator = 0; }
    hide = () => {
        this.pause("BACKGROUND");
        this.changed();
    };
    show = () => { this.resume("BACKGROUND"); this.pause("WAIT_RESUME"); this.enter(); };
    get canRingBell() { return this.canCast(this.battle?.tactics[0]?.id); }
    canCast(id?: string) { return !this.endlessBlocked && !this.specialIntroLeft && this.state?.phase === "NIGHT" && id !== undefined && this.battle?.canCast(id) === true && !this.pauses.size && !this.saves.pending; }
    get blastAiming() { return this.aimingBlastIn !== null && this.aimingBlastIn === this.battle && this.canCast(BLAST_TACTIC); }
    bell(id = this.battle?.tactics[0]?.id) {
        if (!this.canCast(id)) return;
        const aim = id === BLAST_TACTIC && !this.blastAiming;
        if (aim) this.stopPatrolRapid();
        this.aimingBlastIn = aim ? this.battle : null;
        if (id !== BLAST_TACTIC && this.battle.bell(id)) {
            if (id === LAOTANER_TACTIC) this.onDungSound?.(false);
            this.recordCastGuides();
        }
        this.changed();
    }
    get patrolRapidReady() {
        const battle = this.battle;
        return !this.endlessBlocked && !this.specialIntroLeft && !!battle?.patrol?.rapid?.ammo && !battle.outcome && !this.blastAiming &&
            !this.pauses.size && !this.saves.pending;
    }
    aimPatrolRapid(direction: RoadPoint, origin: RoadPoint = PATROL.rapid.origin, muzzleDistance: number = PATROL.rapid.muzzleDistance) {
        return this.patrolRapidReady && this.battle!.patrol!.rapid!.aim(direction, origin, muzzleDistance);
    }
    firePatrolRapid(direction: RoadPoint, origin: RoadPoint, muzzleDistance: number) {
        return this.patrolRapidReady && this.battle!.patrol!.rapid!.fireOnce(direction, origin, muzzleDistance);
    }
    stopPatrolRapid() {
        if (this.battle?.patrol?.rapid) {
            this.battle.patrol.rapid.stop();
            this.aimingPatrolIn = null;
        }
    }
    get patrolDragReady() {
        const battle = this.battle;
        return !this.endlessBlocked && !this.specialIntroLeft && !!battle?.patrol?.spin?.canGather && !battle.outcome && !this.blastAiming &&
            !this.pauses.size && !this.saves.pending;
    }
    setPatrolAiming(active: boolean) {
        this.aimingPatrolIn = active && (this.patrolDragReady || this.patrolRapidReady) ? this.battle : null;
    }
    get patrolAiming() {
        return !!this.aimingPatrolIn && this.aimingPatrolIn === this.battle && (this.patrolDragReady || this.patrolRapidReady);
    }
    get canUseBattleItem() {
        return !!this.battle?.battleItemReady && !this.specialIntroLeft && !this.pauses.size &&
            !this.saves.pending && !this.patrolAiming && !this.blastAiming;
    }
    useBattleItem(expected: BattleSimulation) {
        if (expected !== this.battle || !this.canUseBattleItem) return false;
        if (!expected.useBattleItem()) {
            if (expected.base.night!.battleItem?.id === XUCHAO_CALL.id) {
                this.error = "英雄不足，没有可支援的在世英雄";
                this.changed();
            }
            return false;
        }
        const id = expected.base.night!.battleItem!.id;
        if (id === XUCHAO_CALL.id) this.recordGuide("callHero");
        else if (id !== PERMIT.id) this.recordGuide(id === REWIND.id ? "rewindTape" : "callPager");
        this.changed();
        return true;
    }
    get canOpenHeroChest() {
        return !!this.battle?.heroChestReady && !this.specialIntroLeft && !this.pauses.size &&
            !this.saves.pending && !this.patrolAiming && !this.blastAiming;
    }
    openHeroChest() {
        if (!this.canOpenHeroChest || !this.battle!.landReinforcement()) return false;
        this.changed();
        return true;
    }
    get canCollectAirdrop() {
        const battle = this.battle;
        return !!battle?.airdrop && !battle.outcome && !this.specialIntroLeft && !this.pauses.size &&
            !this.saves.pending && !this.patrolAiming && !this.blastAiming && battle.airdrop.canCollect(battle.tick);
    }
    get teachingAirdrop() {
        return this.canCollectAirdrop && !this.recordedGuides.has("airdrop") &&
            this.battle!.airdrop!.fallTime(this.battle!.tick) >= AIRDROP.guideDelay;
    }
    collectAirdrop() {
        if (!this.canCollectAirdrop || !this.battle!.airdrop!.collect(this.battle!.tick)) return false;
        this.recordGuide("airdrop");
        this.changed();
        return true;
    }
    get battleSpeed() {
        const pace = this.battle?.normalPace ?? nightPace(null);
        if (this.patrolAiming) return pace * PATROL.spin.aimSpeedRatio;
        return this.teachingAirdrop ? pace * AIRDROP.guideSpeed : pace;
    }
    get hasFiredPatrolRapid() { return this.deviceSettings.hasFiredPatrolRapid; }
    get hasLaunchedPatrol() { return this.deviceSettings.hasLaunchedPatrol; }
    throwPatrol(at: RoadPoint, angle: number) {
        if (!this.patrolDragReady || !this.battle!.patrol!.spin!.throwAt(this.battle!.tick, at, angle)) return false;
        this.deviceSettings.markPatrolLaunched();
        return true;
    }
    /** 点竹匾或进入瞄准不算完成特批教学。普通点击和埋弹落地共用成功入口。 */
    private recordCastGuides() {
        this.recordGuide("castAction");
        if (this.battle!.extraCast) this.recordGuide("usePermit");
    }
    placeBlast(at: RoadPoint) {
        if (!this.blastAiming || !this.battle?.bell(BLAST_TACTIC, at)) return false;
        this.recordCastGuides();
        this.aimingBlastIn = null;
        this.changed();
        return true;
    }
    update(delta: number) {
        if (this.state?.phase === "DAY") {
            const now = Date.now();
            if (this.dailyTaskRefresh || now >= this.nextTaskClockCheck) {
                this.nextTaskClockCheck = now + DAILY_TASKS.clockCheckMs;
                this.advanceDailyTaskRefresh();
            }
            return;
        }
        if (this.saves.pending || !this.state) return;
        const realDelta = Math.min(RULE.frameCap, Math.max(0, delta));
        if (this.pauses.size || !this.battle || this.battle.outcome) return;
        // 累积现实秒。打空弹仓可以在同一帧恢复战场常速，机关枪始终按实际经过的时间推进。
        if (this.endless?.flow && !this.endlessReview && !this.endlessPicker && this.endless.step === "fight" && (this.endlessLast || this.flightBox)) {
            this.endlessElapsed += realDelta;
            if (this.endlessLast && this.endlessElapsed >= ENDLESS.reward) {
                this.endlessLast = undefined;
                this.endlessElapsed = 0;
                this.changed();
            }
        }
        if (this.endlessBlocked) {
            if (!this.endlessReview && !this.endless?.flow) this.endlessElapsed += realDelta;
            if (this.endlessLast && this.endlessElapsed >= ENDLESS.reward) { this.endlessLast = undefined; this.changed(); }
            return;
        }
        if (this.specialIntroLeft > 0) {
            this.specialIntroLeft = Math.max(0, this.specialIntroLeft - realDelta);
            return;
        }
        this.accumulator += realDelta;
        for (let steps = 0; steps < RULE.maxSteps; steps++) {
            const realStep = RULE.step / this.battleSpeed;
            if (this.accumulator + 1e-9 < realStep) break;
            this.accumulator -= realStep;
            const battle = this.battle;
            const rapid = battle.patrol?.rapid;
            const previousShots = rapid?.shotsFired;
            const aimingSecond = this.aimingBlastIn === battle && battle.permitPending;
            this.heroStep.capture(battle);
            battle.step(realStep);
            // 首招先结束，特批瞄准不能变成一次普通埋弹。
            if (aimingSecond && !battle.permitPending) this.aimingBlastIn = null;
            if (rapid && !rapid.ammo) this.aimingPatrolIn = null;
            if (rapid && previousShots !== undefined && rapid.shotsFired > previousShots) {
                this.onPatrolRapidFire?.();
                if (previousShots === 0) this.deviceSettings.markPatrolRapidFired();
            }
            if (this.collectBattleStep(battle, this.state)) break;
        }
        // 暂停会清空累积时间。未推进下一步前保持原相位，避免恢复时倒走。
        this.heroStep.phase = Math.min(1, Math.max(this.heroStep.phase, this.accumulator * this.battleSpeed / RULE.step));
    }
    /** 即时战技和普通战斗步共用入口。试战的击杀不进入正式杂物流程。 */
    private captureCombatFeedback(events: readonly CombatFeedback[]) {
        this.combatFeedback.push(...events);
        this.battle?.loot?.observe(events, this.temporaryTestActive);
        if (!this.temporaryTest) this.battle?.expressDrops?.observe(events);
    }
    /** 普通战斗步、连点倒计时与达标引爆共用反馈、胜负与保存结果。 */
    private collectBattleStep(battle: BattleSimulation, state: GameState) {
        this.captureCombatFeedback(battle.feedback);
        // 每批人只产生一个落地事件，包括空砸；在本步结算换场前交付音效，表现信箱仍保留完整事件。
        if (this.onPatrolLanding && battle.feedback.some(event => event.type === "patrolLanding")) this.onPatrolLanding();
        if (this.onDungSound && battle.feedback.some(event => event.type === "laotanerHit")) this.onDungSound(true);
        if (this.onHeroHit && battle.feedback.some(event => (event.type === "heroHit" || event.type === "zhizhuoWhirl" ||
            event.type === "sibeierHit" || event.type === "caodazhuangHit" ||
            event.type === "ernanHit" || event.type === "zhaiyiHit" || event.type === "erbaiHit" || event.type === "xuchaoHit" || event.type === "longlongHit" || event.type === "zhouboHit" || event.type === "mingboHit" || event.type === "erjieHit" || event.type === "maguochengHit" || event.type === "handaHit" || event.type === "mengzhaoyiHit") &&
            event.hurt.length)) this.onHeroHit();
        if (this.onDeliveryHit && battle.feedback.some(event => event.type === "deliveryHit")) this.onDeliveryHit();
        const spent = state.night?.ammoSpent;
        let ammoDebit: GameState | undefined;
        if (spent) for (const event of battle.feedback) {
            if (event.type !== "shot") continue;
            const kind = event.shot.kind;
            if (!isPaidAmmo(kind) || (ammoDebit?.night?.ammoSpent ?? spent).includes(kind) || ammoRemaining(state, kind) === 0)
                continue;
            ammoDebit ??= clone(state);
            ammoDebit.ammoSupply![kind] = ammoRemaining(ammoDebit, kind) - 1;
            ammoDebit.night!.ammoSpent!.push(kind);
        }
        if (this.endless) {
            if (ammoDebit) this.state = ammoDebit;
            if (battle.base.endless?.flow) return this.advanceStream(battle, !!battle.outcome);
            if (!battle.outcome) return false;
            this.finishEndless(battle, battle.outcome === "WIN");
            return true;
        }
        if (!battle.outcome) {
            if (!ammoDebit) return false;
            this.submit(ammoDebit, "AMMO_SPEND");
            return true;
        }
        this.finishBattle(battle, ammoDebit ?? clone(state));
        return true;
    }
    /** 末击的弹药消耗与本场收益共用同一份候选存档。 */
    private finishBattle(battle: BattleSimulation, next: GameState) {
        this.finishedBattle = battle;
        // 附加关失守不提交英雄开销、战斗道具、掉落或任务，也不触发村破。
        if (battle.special && battle.outcome === "LOSE") {
            finishNight(next, battle.gate);
            this.submit(next);
            return;
        }
        if (this.taskCombat) creditTaskVictory(next, this.taskDate, battle, this.taskCombat);
        const appeared = battle.deployedHeroes;
        if (battle.heroDrop?.landed !== undefined && !appeared.includes(battle.heroDrop.id)) appeared.push(battle.heroDrop.id);
        const discovery = revealHeroEffects(next, appeared);
        // 正式失守撤销本场英雄尔币收支。胜利先结算连发，再结算明波，均随同一份候选保存。
        const won = battle.outcome === "WIN";
        const kidneyCost = won ? battle.paidBurstCost : 0;
        if (kidneyCost) spend(next, kidneyCost);
        let gained = 0, lost = 0;
        for (const change of won ? battle.pawnChanges ?? [] : []) {
            if (change > 0) {
                earnCoins(next, change);
                gained += change;
            } else {
                const debit = Math.min(next.coins, -change);
                spend(next, debit);
                lost += debit;
            }
        }
        // 只在胜败候选中提交开战时的前值。撤回、同波重来和读档不在战中消费背包。
        const item = battle.battleItemUsed ? next.night!.battleItem : undefined;
        const consumed = item && { id: item.id, delta: -1 as const, before: item.stock };
        finishNight(next, battle.gate, battle.special?.coins, this.temporaryTestActive);
        if (!battle.special && !this.temporaryTestActive) issueClinicTicket(next, this.taskDate);
        if (!battle.special && battle.outcome === "WIN" && !this.temporaryTest && next.completed % BBQ.interval === 0)
            next.bbq = { retry: false };
        const streak = battle.special ? undefined : next.chickenStreak;
        if (streak && !streak.failed && streak.wins < streak.target) {
            if (battle.outcome === "LOSE") streak.failed = true;
            else if (!this.temporaryTest) streak.wins++;
        }
        if (battle.outcome === "WIN" && battle.loot?.drops.length) {
            const inventory = next.battleLoot ??= {};
            for (const { id } of battle.loot.drops) inventory[id] = (inventory[id] ?? 0) + 1;
            next.summary += `\n本场捡到 ${battle.loot.drops.length} 件杂物，可到背包的「杂物」页出售。`;
        }
        const orders = battle.expressDrops?.drops.size ?? 0;
        if (battle.outcome === "WIN" && orders) {
            const progress = next.xuyongExpress ??= { orders: 0, delivered: 0 };
            progress.orders += orders;
            next.summary += `\n收集 ${orders} 份青绿外卖，可到「旭勇宅急送」派送。`;
        }
        if (won && battle.pawnChanges?.length) next.summary += `明波当铺结算，获得 ${gained} 尔币，扣除 ${lost} 尔币。`;
        next.summary += discovery;
        this.submit(next, false, undefined, consumed);
    }
}
