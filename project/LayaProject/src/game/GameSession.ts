import { ZHOUBO } from "../config/ZhouboHeroConfig";
import { heroCardId, migrateHeroCollection, revealHeroEffects } from "./HeroCollection";
import { summarizeFullHouseVisit } from "./VillageLifecycle";
import { BattleSimulation, CombatFeedback } from "./BattleSimulation";
import { clone, GameState, ownsTowerAmmo } from "./GameState";
import { RULE } from "./GameConfig";
import { nightPace } from "../config/RuleConfig";
import { applyCommand, Command, createGame, finishNight } from "./VillageRules";
import { migrateTowerLayout } from "./TowerLayout";
import { LoadResult, SaveMode, SaveStore, type StoragePort } from "../storage/SaveStore";
import { validateState } from "../storage/StateValidation";
import { DeviceSettings } from "../storage/DeviceSettings";
import { BackpackChange, VillageItemStorage } from "../storage/VillageItemStorage";
import { VillageGuides, type GuideTrack } from "../storage/VillageGuides";
import { ICE_AMMO_OFFER, ItemId, ITEMS, LIANG_ESSENCE, LIANG_INDULGENCE, PatrolItemId, YUEXIU_DICE } from "../config/ShopConfig";
import { essenceTargets, heroEssenceTargets, gateKitUnavailable, patrolItemUnavailable, rewardDiceUnavailable, shopOffer } from "./ShopRules";
import { DAILY_GIFT_ITEM, dailyGiftAvailable, localGiftDate } from "./DailyRation";
import { BLAST_TACTIC, KING_MERCY, KING_MERCY_TACTIC } from "../config/TacticConfig";
import { gateCapacity, gateRepairQuote } from "./Growth";
import { generateWave, refreshPlannedWave } from "./WaveGenerator";
import { earnCoins, spend, requireRule } from "./VillageStateOps";
import { mercyOffering } from "./Tactics";

import { DAILY_TASKS, TaskKind } from "../config/DailyTaskConfig";
import { DailyTaskCombat } from "./DailyTaskCombat";
import { claimDailyTask } from "./DailyTaskState";
import { creditTaskCommand, creditTaskVictory, dailyTasksNeedRefresh, prepareDailyTasks } from "./DailyTasks";
import { playLaohu, type LaohuAction } from "./Laohu521";
import type { RoadPoint } from "./BattleRoad";
import { PATROL } from "../config/PatrolConfig";
import { autoAssignNightDuties } from "./VillageJobs";
import { adaptTemporaryTestWave, grantTestHero, grantTestHeroes, grantTestSkills, grantTestSystems, prepareBossTrial, prepareTestOpening, setTestWave,
    TEST_COIN_AMOUNTS, TEST_SYSTEM_WAVE, TEST_WAVES, type TestAction } from "./TestTools";
export type Pause = "USER" | "BACKGROUND" | "WAIT_RESUME" | "CHOICE" | "SAVE_PENDING" | "DISABLED" | "DAILY_RATION" | "ASSETS";
/** 体验版一键验收用目标关卡和资源。只写测试村庄的双槽。 */
const TEST_ENTRY = { day: 30, resources: 500 } as const;
/** 动作引导在与按钮对应的村务提交成功后结束。查看、取消和保存重试不写完成。 */
const GUIDE_COMMANDS: Partial<Record<Command["type"], GuideTrack>> = {
    NIGHT: "nightAction", TOWER: "buildAction", UPGRADE: "buildAction", FAMILY: "marriageAction",
    BIRTH: "birthAction", JOB: "workerAction", OPERATOR: "workerAction", PATROL_SKILL_UPGRADE: "starAction",
    TACTIC_EQUIP: "extraSlotAction"
};
export interface EssenceFeedback { person: string; nights: number; }
export class GameSession {
    state: GameState | null = null; battle: BattleSimulation | null = null;
    /** 仅供最终弹道/死亡演出；结算与保存不等待它，新夜/新村/成功读档即清理，不写入存档。 */
    private finishedBattle: BattleSimulation | null = null;
    private taskCombat: DailyTaskCombat | null = null;
    private nextTaskClockCheck = 0;
    private aimingBlastIn: BattleSimulation | null = null;
    private aimingPatrolIn: BattleSimulation | null = null;
    get presentationBattle() { return this.battle ?? this.finishedBattle; }
    /** 跨一帧多个逻辑步的表现信箱；换战斗时清空，结算不等待动画。 */
    private combatFeedback: CombatFeedback[] = [];
    onPatrolLanding?: () => void;
    onPatrolRapidFire?: () => void;
    onHeroHit?: () => void;
    onDeliveryHit?: () => void;
    takeCombatFeedback(): CombatFeedback[] { const events = this.combatFeedback; this.combatFeedback = []; return events; }
    readonly pauses = new Set<Pause>(); boot: LoadResult | null = null;
    private currentError = "";
    /** 仅供表现层识别新提示；同文案再次报错也递增，不写入存档或参与业务判断。 */
    errorRevision = 0;
    get error() { return this.currentError; }
    set error(value: string) { this.currentError = value; if (value) this.errorRevision++; }
    changed = () => {}; private accumulator = 0;
    /** 保存成功时决定复用旧战斗、从战前快照重来，或按常规换场。保存重试使用同一模式。 */
    private battleSaveMode: boolean | "RESTART_NIGHT" = false;
    /** 供表现层识别已保存的新村；同 run 的纯净开局也递增，普通进度保存不递增。 */
    private currentVillageRevision = 0;
    get villageRevision() { return this.currentVillageRevision; }
    /** 标记当前候选为开村操作；提交失败后重试也要在成功时清理旧村表现。 */
    private pendingNewVillage = false;
    /** 只在进入/返回/重开时更新；不会在常驻跨午夜时自动打断游戏。 */
    private visitDate: string | null = null;
    dailyRationDate: string | null = null;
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
    private pendingEssence: EssenceFeedback | undefined;
    private essenceFeedback: EssenceFeedback | undefined;
    private purchaseFeedback = false;
    takeEssenceFeedback() { const result = this.essenceFeedback; this.essenceFeedback = undefined; return result; }
    takePurchaseFeedback() { const result = this.purchaseFeedback; this.purchaseFeedback = false; return result; }
    constructor(private readonly mainSaves: SaveStore, private today = () => localGiftDate(new Date()), readonly testEntryEnabled = false) {}
    get taskDate() { return this.today(); }
    enter() { this.visitDate = this.today(); this.checkDailyRation(); if (!this.refreshDailyTasks()) this.changed(); }

    private refreshDailyTasks() {
        const state = this.state;
        if (!state || this.saves.pending || this.pauses.has("BACKGROUND") || this.pauses.has("DISABLED")) return false;
        const date = this.taskDate;
        if (!dailyTasksNeedRefresh(state, date)) return false;
        const next = clone(state);
        prepareDailyTasks(next, date);
        this.submit(next);
        return true;
    }
    claimTask(kind: TaskKind, issuedDate: string) {
        if (!this.state || this.saves.pending || this.pauses.has("BACKGROUND") || this.pauses.has("DISABLED") || this.pauses.has("ASSETS")) return;
        if (this.refreshDailyTasks()) return;
        const next = clone(this.state);
        try {
            const id = claimDailyTask(next, kind, issuedDate, this.taskDate);
            this.submit(next, false, undefined, { id, delta: 1, before: this.villageItems.backpack().items[id] ?? 0 });
        } catch (e) { this.error = e instanceof Error ? e.message : String(e); this.changed(); }
    }
    /** 与状态接受共用调度：清晨/失败/启动/保存先完成，安全时才暂停领取。 */
    private checkDailyRation() {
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
    loadOrCreateVillage() {
        this.load();
        // 两个存档槽均为空时才自动开村。恢复、异版和损坏存档仍由玩家处理。
        if (!this.state && this.boot?.kind === "new") this.newVillage();
    }
    load(allowRecovery = false) {
        if (this.saves.pending) { this.retry(); return; }
        try {
            this.boot = this.saves.inspect(allowRecovery); this.error = "";
            if (this.boot.kind === "ready") { this.finishedBattle = null; this.combatFeedback = []; this.accept(this.boot.state); this.refreshDailyTasks(); }
            else if (this.boot.kind === "complete-clean-start" || this.boot.kind === "complete-backpack-change" ||
                this.boot.kind === "complete-save-migration") {
                this.pendingNewVillage = this.boot.kind === "complete-clean-start"; this.pauses.add("SAVE_PENDING"); this.retry();
            } else this.changed();
        }
        catch (e) { this.error = String(e); this.boot = { kind: "blocked", reason: "微信存档暂时读取失败。请重试，未新建或覆盖进度。", canReset: false }; this.changed(); }
    }
    recover() {
        if (this.boot?.kind !== "recover") return;
        if (this.boot.migrateOnRecovery) { this.load(true); return; }
        this.finishedBattle = null; this.combatFeedback = []; this.accept(this.boot.state); this.refreshDailyTasks();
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
        if (!s.heroCards && (s.phase === "DAY" || s.phase === "DAWN")) {
            s = clone(s);
            migrateHeroCollection(s);
        }
        // 旧村白天或清晨释放队长；已开打的夜战按旧岗位重放到结算。
        if ((s.phase === "DAY" || s.phase === "DAWN") && s.patrol.captain !== null) {
            s = clone(s);
            autoAssignNightDuties(s);
        }
        // 已落盘的清晨待办也使用相同的客满简报规则。
        if (s.phase === "DAWN" && s.choices[0]?.kind === "TRAVELER") {
            s = { ...s };
            summarizeFullHouseVisit(s);
        }
        const settings = this.deviceSettings.resolve(s.settings);
        if (s.settings.music !== settings.music || s.settings.speed !== settings.speed) s = { ...s, settings };
        const abandonedNight = this.state?.phase === "NIGHT" && s.phase === "DAY";
        const sameNight = !newVillage && this.battleSaveMode === true && this.battle !== null && s.phase === "NIGHT";
        const mercyAccepted = sameNight && !this.state?.night?.mercySpent && s.night?.mercySpent === true;
        if (newVillage) {
            this.currentVillageRevision++;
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
        } else if (mercyAccepted && this.battle) {
            const before = this.battle.feedback.length;
            this.battle.applyPaidMercy();
            this.combatFeedback.push(...this.battle.feedback.slice(before));
            this.resume("CHOICE");
        }
        this.battleSaveMode = false;
        if (s.phase === "DAWN" && s.choices.length === 0) { this.command({ type: "FINALIZE" }); return; }
        this.checkDailyRation();
        this.changed();
    }
    private recordGuide(guide: GuideTrack) {
        if (this.recordedGuides.has(guide)) return;
        try { this.guides.mark(guide); this.recordedGuides.add(guide); }
        catch (error) { console.warn("[村庄引导] 无法记录操作结果", error); }
    }
    private submit(next: GameState, battleMode: typeof this.battleSaveMode = false, start?: SaveMode, backpack?: BackpackChange, essence?: EssenceFeedback, guide?: GuideTrack) {
        try {
            if (start !== undefined) next.settings = this.deviceSettings.resolve(next.settings);
            this.saves.prepare(next, start, start !== undefined, backpack); this.battleSaveMode = battleMode; this.pendingNewVillage = start !== undefined;
            this.pendingEssence = essence; this.pendingGuide = guide;
            this.stopPatrolRapid();
            this.pauses.add("SAVE_PENDING"); this.retry();
        } catch (e) { this.error = e instanceof Error ? e.message : String(e); this.changed(); }
    }
    retry() {
        if (!this.saves.pending) { this.load(); return; }
        try {
            const { reloadAfterCommit } = this.saves.pending;
            const migrated = this.boot?.kind === "complete-save-migration";
            const purchase = this.saves.pending.backpack?.change.delta === 1 && !!this.state && this.state.coins > this.saves.pending.state.coins;
            const state = this.saves.commit(), newVillage = this.pendingNewVillage;
            this.essenceFeedback = this.pendingEssence; this.pendingEssence = undefined;
            this.purchaseFeedback = purchase || !!(this.state && !newVillage && !ownsTowerAmmo(this.state, "SLOW") && state.iceAmmoUnlocked);
            if (newVillage) this.recordedGuides.clear();
            if (this.pendingGuide) this.recordGuide(this.pendingGuide);
            this.pendingGuide = undefined;
            this.pendingNewVillage = false;
            if (reloadAfterCommit) { this.load(); return; }
            this.accept(state, newVillage);
            if (migrated) this.refreshDailyTasks();
        } catch (e) { this.error = e instanceof Error ? e.message : String(e); this.changed(); }
    }
    buyItem(id: ItemId) {
        const state = this.state;
        if (!state || this.saves.pending || this.pauses.has("BACKGROUND") || this.pauses.has("DISABLED")) return;
        try {
            const { product, affordable } = shopOffer(state, id);
            if (id === ICE_AMMO_OFFER.id && ownsTowerAmmo(state, "SLOW")) throw new Error("冰弹已拥有");
            if (!affordable) throw new Error("尔币不足");
            this.villageItems.shop();
            const next = { ...state };
            spend(next, product.coins);
            if (id === ICE_AMMO_OFFER.id) {
                this.submit({ ...next, iceAmmoUnlocked: true });
                return;
            }
            const count = this.villageItems.backpack().items[id] ?? 0;
            this.submit(next, false, undefined, { id, delta: 1, before: count });
        } catch (e) { this.error = e instanceof Error ? e.message : String(e); this.changed(); }
    }
    useGateKit() {
        const state = this.state;
        if (!state || this.saves.pending || this.pauses.has("BACKGROUND") || this.pauses.has("DISABLED")) return;
        try {
            const reason = gateKitUnavailable(state), id = DAILY_GIFT_ITEM;
            requireRule(!reason, reason!);
            const count = this.villageItems.backpack().items[id] ?? 0;
            requireRule(count > 0, "背包里没有修门工具");
            const next = clone(state), quote = gateRepairQuote(state);
            next.gate = Math.min(quote.maximum, state.gate + quote.perRepair);
            creditTaskCommand(state, next, { type: "REPAIR" }, this.taskDate);
            this.submit(next, false, undefined, { id, delta: -1, before: count }, undefined, "backpackAction");
        } catch (e) { this.error = e instanceof Error ? e.message : String(e); this.changed(); }
    }
    useEssence(person: string) {
        const state = this.state;
        if (!state || this.saves.pending || this.pauses.has("BACKGROUND") || this.pauses.has("DISABLED")) return;
        try {
            const heroId = heroCardId(person) ? person : undefined;
            if (heroId ? !heroEssenceTargets(state).some(hero => hero.actorId === heroId)
                : !essenceTargets(state).some(p => p.id === person)) throw new Error("此人当前无法使用道具");
            const count = this.villageItems.backpack().items[LIANG_ESSENCE.id] ?? 0;
            if (!count) throw new Error("背包里没有靓哥的精华");
            // 只在确认后抽一次，重试使用存档候选，不推进既有的家庭与世界随机序列。
            const nights = LIANG_ESSENCE.minNights + Math.floor(Math.random() * (LIANG_ESSENCE.maxNights - LIANG_ESSENCE.minNights + 1));
            const next = clone(state);
            if (heroId) {
                const life = next.heroCards!.living[heroId]!;
                requireRule(Number.isSafeInteger(life.years + nights), "寿命已达安全范围");
                life.years += nights;
            } else {
                const target = next.people.find(p => p.id === person)!;
                target.nights += nights;
                target.retirementDelayUses = (target.retirementDelayUses ?? 0) + 1;
            }
            this.submit(next, false, undefined, { id: LIANG_ESSENCE.id, delta: -1, before: count }, { person, nights }, "essenceAction");
        } catch (e) { this.error = e instanceof Error ? e.message : String(e); this.changed(); }
    }
    usePatrolItem(id: PatrolItemId) {
        const state = this.state;
        if (!state || this.saves.pending || this.pauses.has("BACKGROUND") || this.pauses.has("DISABLED")) return;
        try {
            const reason = patrolItemUnavailable(state, id);
            if (reason) throw new Error(reason);
            const count = this.villageItems.backpack().items[id] ?? 0;
            if (!count) throw new Error(`背包里没有「${ITEMS[id].name}」`);
            const next = clone(state);
            if (id === LIANG_INDULGENCE.id) next.patrol.radiusReady = true;
            else next.patrol.rationReady = true;
            this.submit(next, false, undefined, { id, delta: -1, before: count }, undefined, "backpackAction");
        } catch (e) { this.error = e instanceof Error ? e.message : String(e); this.changed(); }
    }
    useLaohu521(action: LaohuAction) {
        const state = this.state;
        if (!state || this.saves.pending || [...this.pauses].some(reason => reason !== "CHOICE")) return;
        try {
            const next = clone(state);
            playLaohu(next, action);
            this.submit(next, false, undefined, undefined, undefined, action.type === "start" ? "game521Start" : undefined);
        } catch (e) { this.error = e instanceof Error ? e.message : String(e); this.changed(); }
    }
    rollRewardDice() {
        const state = this.state;
        if (!state || this.saves.pending || this.pauses.has("BACKGROUND") || this.pauses.has("DISABLED")) return;
        try {
            const reason = rewardDiceUnavailable(state), id = YUEXIU_DICE.id;
            if (reason) throw new Error(reason);
            const count = this.villageItems.backpack().items[id] ?? 0;
            if (!count) throw new Error("背包里没有「越秀路六家」");
            // 和道具扣除一起提交，动画和存档重试都读取同一颗骰子的结果。
            const rewardDie = 1 + Math.floor(Math.random() * YUEXIU_DICE.faces);
            this.submit({ ...state, rewardDie }, false, undefined, { id, delta: -1, before: count });
        } catch (e) { this.error = e instanceof Error ? e.message : String(e); this.changed(); }
    }
    jumpToTestNight() {
        const state = this.state;
        if (!this.testEntryEnabled || state?.phase !== "DAY" || this.saves.pending || this.pauses.size || this.dailyRationDate !== null) return;
        const next = clone(state), collection = next.heroCards!;
        // 测试跳关不能跳到已有英雄家谱或已守护年数之前，否则原记录无法通过校验。
        const earliest = 1 + Math.max(0, ...collection.history.map(hero => hero.wave),
            ...Object.values(collection.living).map(hero => hero.lived));
        const day = Math.max(TEST_ENTRY.day, earliest), completed = day - 1;
        const offset = completed - state.completed;
        next.day = day; next.completed = completed;
        next.legacy.bestNight = Math.max(next.legacy.bestNight, completed);
        next.coins = TEST_ENTRY.resources;
        try { grantTestHeroes(next); }
        catch (error) { this.error = error instanceof Error ? error.message : String(error); this.changed(); return; }
        next.factory = { ...next.factory, batches: 0, earned: 0, elapsedMs: 0 };
        if (offset !== 0) {
            // 对齐依赖波数的记录，保留家族和探索的相对进度。
            if (next.lastTraveler !== null) next.lastTraveler = Math.max(1, next.lastTraveler + offset);
            for (const family of next.families)
                if (family.lastBirth !== null) family.lastBirth = Math.max(0, family.lastBirth + offset);
            next.wave = generateWave(next);
        }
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
                    applyCommand(next, { type: "SET_HERO_TEAM", ids: [hero] });
                    // 保留阵位数组形状，让寻路、驻塔校验、备战和战斗共用同一份无塔村庄副本。
                    next.towers = next.towers.map<GameState["towers"][number]>(() => ({ kind: null, level: 0, operator: null }));
                    temporary = !this.temporaryTest;
                    break;
                }
                case "repair": next.gate = gateCapacity(next); break;
                default: return;
            }
            prepareDailyTasks(next, this.taskDate);
            if (temporary) {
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
            if (c.type === "TOWER" && this.heroTrialActive) throw new Error("英雄试战中无法建塔");
            if (c.type === "SET_HERO_TEAM" && this.heroTrialActive) throw new Error("请从测试工具选择试战英雄");
            const before = this.state, next = clone(before), date = this.taskDate;
            if (c.type !== "MUSIC") prepareDailyTasks(next, date);
            const gift = c.type === "DAILY_RATION" ? DAILY_GIFT_ITEM : null;
            applyCommand(next, c);
            if (before.phase !== "DAY" && next.phase === "DAY") prepareDailyTasks(next, date);
            creditTaskCommand(before, next, c, date);
            if (c.type === "MUSIC") {
                this.deviceSettings.write(next.settings);
                this.state = next; this.error = ""; this.changed();
                return;
            }
            const backpack = typeof gift === "string"
                ? { id: gift, delta: 1 as const, before: this.villageItems.backpack().items[gift] ?? 0 } : undefined;
            const nonGuideAction = (c.type === "JOB" && c.job !== "SEWING") ||
                (c.type === "OPERATOR" && c.id === null) || (c.type === "TACTIC_EQUIP" && !c.slot);
            this.submit(next, next.phase === "NIGHT" && before.phase === "NIGHT", undefined, backpack, undefined,
                nonGuideAction ? undefined : GUIDE_COMMANDS[c.type]);
        }
        catch (e) { this.error = e instanceof Error ? e.message : String(e); this.changed(); }
    }
    abandonNight(destination: "VILLAGE" | "RESTART" = "VILLAGE", expectedBattle = this.battle) {
        const { state, battle } = this;
        if (state?.phase !== "NIGHT" || !state.night?.returnPoint || !battle || battle !== expectedBattle || battle.outcome || this.saves.pending ||
            !this.pauses.has("CHOICE") || [...this.pauses].some(reason => reason !== "CHOICE" && reason !== "USER")) return;
        const next = clone(state), night = next.night!, back = night.returnPoint!;
        next.coins = back.coins;
        next.gate = back.gate;
        if (back.dailyTasks) next.dailyTasks = back.dailyTasks;
        else delete next.dailyTasks;
        if (back.mercyCooldown) next.tactics.mercyCooldown = back.mercyCooldown;
        else delete next.tactics.mercyCooldown;
        if (destination === "RESTART") {
            delete night.mercySpent;
            this.submit(next, "RESTART_NIGHT");
            return;
        }
        if (night.patrolRation) next.patrol.rationReady = true;
        if (night.patrolWideImpact) next.patrol.radiusReady = true;
        if (night.rewardDie !== undefined) next.rewardDie = night.rewardDie;
        next.night = null;
        next.phase = "DAY";
        if (!next.towerLayout) {
            migrateTowerLayout(next);
            autoAssignNightDuties(next);
        }
        migrateHeroCollection(next);
        refreshPlannedWave(next);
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
    canCast(id?: string) { return this.state?.phase === "NIGHT" && id !== undefined && this.battle?.canCast(id) === true && !this.pauses.size && !this.saves.pending; }
    get blastAiming() { return this.aimingBlastIn !== null && this.aimingBlastIn === this.battle && this.canCast(BLAST_TACTIC); }
    bell(id = this.battle?.tactics[0]?.id) {
        if (id === KING_MERCY_TACTIC || !this.canCast(id)) return;
        const aim = id === BLAST_TACTIC && !this.blastAiming;
        if (aim) this.stopPatrolRapid();
        this.aimingBlastIn = aim ? this.battle : null;
        if (id !== BLAST_TACTIC) {
            const beforeCast = this.battle.feedback.length;
            if (this.battle.bell(id)) this.recordGuide("castAction");
            if (this.battle.handSpeed) this.stopPatrolRapid();
            // 瞬发战技在点击当下产生反馈，不能等下一步清空信箱再收集。
            this.combatFeedback.push(...this.battle.feedback.slice(beforeCast));
        }
        this.changed();
    }
    confirmMercy() {
        const { state, battle } = this;
        if (state?.phase !== "NIGHT" || !state.night || state.night.mercySpent || this.saves.pending ||
            !this.pauses.has("CHOICE") || this.pauses.size !== 1 || !battle?.canCast(KING_MERCY_TACTIC)) return;
        const cost = mercyOffering(state);
        if (cost.reason) { this.error = cost.reason; this.changed(); return; }
        const next = clone(state), casts = (state.tactics.mercyCooldown?.casts ?? 0) + 1;
        spend(next, cost.coins);
        next.gate = gateCapacity(state);
        next.night!.mercySpent = true;
        next.tactics.mercyCooldown = { casts, wavesLeft: KING_MERCY.baseCooldownWaves + casts };
        this.submit(next, true);
    }
    get patrolRapidReady() {
        const battle = this.battle;
        return !!battle?.patrol?.rapid?.ammo && !battle.outcome && !battle.handSpeed && !this.blastAiming &&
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
        return !!battle?.patrol?.spin?.canGather && !battle.outcome && !battle.handSpeed && !this.blastAiming &&
            !this.pauses.size && !this.saves.pending;
    }
    setPatrolAiming(active: boolean) {
        this.aimingPatrolIn = active && (this.patrolDragReady || this.patrolRapidReady) ? this.battle : null;
    }
    get patrolAiming() {
        return !!this.aimingPatrolIn && this.aimingPatrolIn === this.battle && (this.patrolDragReady || this.patrolRapidReady);
    }
    get battleSpeed() {
        const pace = this.battle?.normalPace ?? nightPace(null);
        return this.patrolAiming ? pace * PATROL.spin.aimSpeedRatio : pace;
    }
    get hasFiredPatrolRapid() { return this.deviceSettings.hasFiredPatrolRapid; }
    get hasLaunchedPatrol() { return this.deviceSettings.hasLaunchedPatrol; }
    throwPatrol(at: RoadPoint, angle: number) {
        if (!this.patrolDragReady || !this.battle!.patrol!.spin!.throwAt(this.battle!.tick, at, angle)) return false;
        this.deviceSettings.markPatrolLaunched();
        return true;
    }
    placeBlast(at: RoadPoint) {
        if (!this.blastAiming || !this.battle?.bell(BLAST_TACTIC, at)) return false;
        this.recordGuide("castAction");
        this.aimingBlastIn = null;
        this.changed();
        return true;
    }
    tapHandSpeed() {
        const { battle, state } = this;
        if (this.pauses.size || this.saves.pending || !state || !battle?.tapHandSpeed()) return false;
        if (!battle.handSpeed && !this.collectBattleStep(battle, state)) this.changed();
        return true;
    }
    reassign(index: number, id: string | null) {
        // 夜间调任允许手动暂停或面板临时暂停；关闭面板只解除 CHOICE，其余暂停仍由各自流程管理。
        if (this.pauses.has("ASSETS") || !this.battle || (!this.pauses.has("USER") && !this.pauses.has("CHOICE")) || this.saves.pending) return false;
        try { this.battle.reassign(index, id); this.error = ""; this.changed(); return true; }
        catch (e) { this.error = String(e); this.changed(); return false; }
    }
    update(delta: number) {
        const now = Date.now();
        if (this.state?.phase === "DAY" && now >= this.nextTaskClockCheck) {
            this.nextTaskClockCheck = now + DAILY_TASKS.clockCheckMs;
            this.refreshDailyTasks();
        }
        if (this.saves.pending || !this.state) return;
        const realDelta = Math.min(RULE.frameCap, Math.max(0, delta));
        if (this.state.phase === "DAY") return;
        if (this.pauses.size || !this.battle || this.battle.outcome) return;
        if (this.battle.handSpeed) {
            const battle = this.battle;
            battle.step(realDelta);
            this.collectBattleStep(battle, this.state);
            return;
        }
        // 累积现实秒。打空弹仓可以在同一帧恢复战场常速，机关枪始终按实际经过的时间推进。
        this.accumulator += realDelta;
        for (let steps = 0; steps < RULE.maxSteps; steps++) {
            const realStep = RULE.step / this.battleSpeed;
            if (this.accumulator + 1e-9 < realStep) break;
            this.accumulator -= realStep;
            const battle = this.battle;
            const rapid = battle.patrol?.rapid;
            const previousShots = rapid?.shotsFired;
            battle.step(realStep);
            if (rapid && !rapid.ammo) this.aimingPatrolIn = null;
            if (rapid && previousShots !== undefined && rapid.shotsFired > previousShots) {
                this.onPatrolRapidFire?.();
                if (previousShots === 0) this.deviceSettings.markPatrolRapidFired();
            }
            if (this.collectBattleStep(battle, this.state)) break;
        }
    }
    /** 普通战斗步、连点倒计时与达标引爆共用反馈、胜负与保存结果。 */
    private collectBattleStep(battle: BattleSimulation, state: GameState) {
        this.combatFeedback.push(...battle.feedback);
        // 每批人只产生一个落地事件，包括空砸；在本步结算换场前交付音效，表现信箱仍保留完整事件。
        if (this.onPatrolLanding && battle.feedback.some(event => event.type === "patrolLanding")) this.onPatrolLanding();
        if (this.onHeroHit && battle.feedback.some(event => (event.type === "heroHit" || event.type === "zhizhuoWhirl" ||
            event.type === "ernanHit" || event.type === "zhaiyiHit" || event.type === "erbaiHit" || event.type === "xuchaoHit" || event.type === "longlongHit" || event.type === "zhouboHit" || event.type === "mingboHit" || event.type === "mengzhaoyiHit") &&
            event.hurt.length)) this.onHeroHit();
        if (this.onDeliveryHit && battle.feedback.some(event => event.type === "deliveryHit")) this.onDeliveryHit();
        if (!battle.outcome) return false;
        this.finishedBattle = battle;
        const next = clone(state);
        if (this.taskCombat) creditTaskVictory(next, this.taskDate, battle, this.taskCombat);
        next.patrol.captain = battle.base.patrol.captain;
        const discovery = revealHeroEffects(next, battle.deployedHeroes);
        let gained = 0, lost = 0;
        for (const change of battle.mingbo?.coinChanges ?? []) {
            if (change > 0) {
                earnCoins(next, change);
                gained += change;
            } else {
                const debit = Math.min(next.coins, -change);
                spend(next, debit);
                lost += debit;
            }
        }
        finishNight(next, battle.gate, battle.operators, battle.base.towers);
        if (battle.mingbo?.coinChanges.length) next.summary += `明波当铺结算，获得 ${gained} 尔币，扣除 ${lost} 尔币。`;
        next.summary += discovery;
        this.submit(next);
        return true;
    }
}
