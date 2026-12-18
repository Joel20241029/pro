import { FEATURE_WINS, TaskKind } from "../config/DailyTaskConfig";
import { activeDailyTasks } from "../game/DailyTaskState";
import { BattleSimulation } from "../game/BattleSimulation";
import { TACTICS, TacticDefinition } from "../config/TacticConfig";
import { GameSession } from "../game/GameSession";
import { GameState } from "../game/GameState";
import { tacticRevealed } from "../game/Tactics";
import { nightVictoryReward } from "../game/VillageQueries";
import { itemDefinition } from "../config/ShopConfig";
import { GameHud } from "./GameHud";
import { FEEDBACK } from "./config/FeedbackConfig";
import { UiWidgets } from "./UiWidgets";
import { SIDE_FEATURES } from "./config/TacticUiConfig";
import { drawFeatureUnlock, drawNightResult, drawTacticUnlock, NightResult } from "./panels/NightResultPanel";
import { defeatReport, drawDefeat } from "./panels/DefeatPanel";
import { PanelContext } from "./panels/PanelContext";

/** 实时表现秒。首解锁先让玩家看清功能，再依次飞向左侧，落点稍微放大后回稳。 */
const MOTION = {
    // 道具和新战技保留加速放大、短停与曲线飞行，时间为实际表现秒。
    grow: .24, hold: .14, flight: .42, collectTail: .08,
    // 对应 1.0.34 的峰值约 96 和 122 像素的约 3.3 倍。
    gainPeak: 315, tacticPeak: 403,
    unlockNotice: .46, unlockSeconds: .62, popSeconds: .32,
    featureSize: 84
} as const;
const RAISED_FLIGHT_SECONDS = MOTION.grow + MOTION.hold + MOTION.flight;
/** 沿用 521 的金币簇。普通奖励四枚，大奖八枚，所有尔币飞向同一个资源栏落点。 */
const COIN_FLIGHT = { firstSlot: SIDE_FEATURES.length, normal: 4, jackpot: 8, size: 68, stagger: .065, travel: .58, tail: .45 } as const;
const coinArrival = (count: number) => COIN_FLIGHT.travel + (count - 1) * COIN_FLIGHT.stagger;
type FlightPoint = { x: number; y: number; size: number };
type CoinFlight = { source: FlightPoint; coins: number; count: number; elapsed: number };
type RewardFlight = { icon: string; source: FlightPoint; raised: FlightPoint; elapsed: number | null };
type DailyFlight = RewardFlight & { kind: TaskKind; date: string };
type Stage = "impact" | "summary" | "collect" | "unlock" | "tactic";

/** 结算、解锁与领取飞行只展示已提交的结果。 */
export class NightResultPresentation {
    readonly layer = new Laya.Sprite();
    private tiles: Laya.Sprite[] = [];
    private shownResults = new WeakSet<BattleSimulation>();
    private defeat: ReturnType<typeof defeatReport> | null = null;
    get hasDefeat() { return this.defeat !== null; }
    private result: NightResult | null = null;
    private featureUnlock = -1;
    private dailyFlight: DailyFlight | null = null;
    private coinFlights: CoinFlight[] = [];
    // 领取会销毁发起按钮。仅在等待本次提交期间保留起点和收款前余额，重试沿用原起点。
    private pendingClaim?: { source: FlightPoint; before: number; coins: number | "labor" };
    private victoryFlight: CoinFlight | null = null;
    private coinLanding = new Laya.Sprite();
    private coinAmount?: Laya.Sprite;
    private newTactic: TacticDefinition | null = null;
    private phase: Stage | null = null;
    private elapsed = 0;
    private box: Laya.Sprite | null = null;
    private sources: Laya.Sprite[] = [];
    private summaryMotion: ((elapsed: number) => boolean) | null = null;
    private point = new Laya.Point();
    shownFeatures: number = SIDE_FEATURES.length;
    get active() { return this.hasDefeat || this.phase !== null; }
    get revealingSideFeature() {
        return this.phase === "unlock" ? SIDE_FEATURES[this.featureUnlock]?.name
            : this.phase === "tactic" ? "TacticsButton" : undefined;
    }
    get revealingTactic() { return this.newTactic !== null; }
    get playingFinalImpact() { return this.phase === "impact"; }
    get heldCoins() {
        const pendingVictory = !this.victoryFlight && this.result &&
            (this.phase === "impact" || this.phase === "summary" || this.phase === "collect") ? this.result.total : 0;
        return this.coinFlights.reduce((sum, flight) => sum + (flight.elapsed < coinArrival(flight.count) ? flight.coins : 0), pendingVictory);
    }

    constructor(private ui: UiWidgets, private hud: GameHud, private refresh: () => void, private onCoinArrival?: () => void) {
        this.layer.name = "NightFlights"; this.layer.mouseEnabled = false;
        this.coinLanding.name = "CoinLanding";
        this.coinLanding.mouseEnabled = this.coinLanding.visible = false;
        this.layer.addChild(this.coinLanding);
    }

    reset() {
        this.dailyFlight = null;
        this.pendingClaim = undefined;
        this.coinFlights = [];
        this.victoryFlight = null;
        this.featureUnlock = -1;
        this.defeat = null;
        this.shownResults = new WeakSet(); this.result = null; this.phase = null; this.box = null; this.sources = []; this.newTactic = null;
        this.summaryMotion = null;
        this.hideFlights();
        this.shownFeatures = SIDE_FEATURES.length;
    }

    prepareClaim(icon: Laya.Sprite, before: number, coins: number | "labor") {
        this.pendingClaim = { source: this.center(icon), before, coins };
    }

    observe(game: GameSession, s: GameState | null, patrolImpactPlaying: boolean) {
        this.hideFlights();
        const claim = this.pendingClaim;
        if (claim && !game.saves.pending) {
            this.pendingClaim = undefined;
            const coins = claim.coins === "labor" ? game.takeLaborFeedback() : claim.coins;
            if (s && s.coins === claim.before + coins) this.launchCoins(claim.source, coins, false);
        }
        const flight = this.dailyFlight;
        if (flight && flight.elapsed === null && !game.saves.pending) {
            if (s && activeDailyTasks(s, flight.date)?.tasks.some(task => task.kind === flight.kind && task.claimed)) flight.elapsed = 0;
            else this.dailyFlight = null;
        }
        const battle = game.presentationBattle;
        if (!s || game.battle || game.saves.pending || !battle?.outcome || this.shownResults.has(battle) || battle.base.run !== s.run) return;
        const patrolImpact = patrolImpactPlaying || battle.feedback.some(event => event.type === "patrol" || event.type === "deliveryHit" || event.type === "zhaoFall" || event.type === "zhaoHit" || event.type === "ernanHit" || event.type === "zhaiyiHit" || event.type === "erbaiHit" || event.type === "mingboHit" ||
            event.type === "handaHit" || event.type === "mengzhaoyiHit" || event.type === "erjieHit" || event.type === "maguochengHit" || event.type === "sibeierHit" || event.type === "caodazhuangHit" ||
            event.type === "laotanerHit" || (event.type === "xuchaoHit" && event.source === "summon"));
        const challengeDone = !!battle.special && s.phase === "DAY" && s.day === battle.base.day &&
            s.lastSpecialDay === s.day && !s.wave?.special;
        if (battle.outcome === "LOSE") {
            if (challengeDone) {
                this.shownResults.add(battle);
                return s.summary;
            }
            if (battle.special || s.phase !== "DAY" || s.day !== battle.base.day || s.defeats !== battle.base.defeats + 1) return;
            this.shownResults.add(battle);
            this.defeat = defeatReport(battle, s);
            if (!patrolImpact) return;
            this.phase = "impact";
            this.elapsed = 0;
            return;
        }
        const committed = challengeDone || s.completed === battle.base.completed + 1 && (s.phase === "DAWN" || s.phase === "DAY");
        if (!committed) return;
        const reward = nightVictoryReward(battle.base, battle.gate, battle.special?.coins);
        this.shownResults.add(battle);
        const patrol = battle.patrol;
        // 只统计本场提交的正向流水，扣款可能发生在收款前或后，不能用钱包净差额代替。
        const pawnIncome = battle.mingbo?.coinChanges.reduce((sum, change) => sum + Math.max(0, change), 0) ?? 0;
        this.result = { night: battle.base.day, ...reward, pawnIncome,
            ordinaryTotal: reward.ordinaryTotal + pawnIncome, total: reward.total + pawnIncome,
            labor: challengeDone ? undefined : s.population.notice?.amount,
            patrol: patrol ? { deployments: patrol.deployments, kills: patrol.kills } : undefined };
        this.featureUnlock = SIDE_FEATURES.findIndex(feature => {
            const threshold = FEATURE_WINS[feature.panel];
            if (feature.panel === "chickenStreak" || feature.panel === "xuyongExpress" || feature.panel === "clinic") return battle.base.completed < threshold && threshold <= s.completed;
            return battle.base.legacy.bestNight < threshold && threshold <= s.legacy.bestNight;
        });
        this.newTactic = TACTICS.find(t => !tacticRevealed(battle.base, t.id) && tacticRevealed(s, t.id)) ?? null;
        this.shownFeatures = this.featureUnlock < 0 ? SIDE_FEATURES.length : this.featureUnlock;
        this.phase = "impact";
        this.elapsed = 0;
    }

    claimDaily(game: GameSession, kind: TaskKind, date: string, icon: Laya.Sprite) {
        if (this.dailyFlight || !game.state || game.saves.pending) return;
        const task = activeDailyTasks(game.state, date)?.tasks.find(t => t.kind === kind && !t.claimed);
        const box = icon.parent?.parent?.parent as Laya.Sprite | undefined;
        if (!task || !box) return;
        // Successful commits rebuild the panel and HUD. Snapshot the old source and use the live HUD target.
        this.dailyFlight = { kind, date, icon: itemDefinition(task.reward)!.icon, source: this.center(icon), raised: this.center(box), elapsed: null };
        game.claimTask(kind, date);
        if (this.dailyFlight?.elapsed === null && !game.saves.pending) this.dailyFlight = null;
    }

    collectCoins(icon: Laya.Sprite, coins: number, jackpot = false) {
        return this.launchCoins(this.center(icon), coins, jackpot);
    }

    private launchCoins(source: FlightPoint, coins: number, jackpot: boolean) {
        if (coins <= 0 || !this.hud.coinIcon) return null;
        const flight = { source, coins, count: jackpot ? COIN_FLIGHT.jackpot : COIN_FLIGHT.normal, elapsed: 0 };
        this.coinFlights.push(flight);
        return flight;
    }

    draw(ctx: PanelContext, safeHeight: number): boolean {
        if (this.phase === "impact") return true;
        const report = this.defeat;
        if (report && !ctx.game.state?.chickenStreak?.failed) {
            drawDefeat(ctx, report, retry => {
                if (this.defeat !== report || ctx.game.saves.pending || ctx.game.state?.phase !== "DAY") return;
                this.defeat = null;
                if (retry) ctx.open({ type: "start" });
                else this.refresh();
            }, safeHeight);
            return true;
        }
        if (!this.phase || !this.result) return false;
        if (this.phase === "unlock" || this.phase === "tactic") {
            const view = this.phase === "unlock" ? drawFeatureUnlock(ctx, this.featureUnlock) : drawTacticUnlock(ctx, this.newTactic!);
            this.box = view.box; this.sources = view.sources;
        } else {
            const view = drawNightResult(ctx, this.result, this.phase === "collect", () => {
                if (this.phase !== "summary") return;
                this.phase = "collect"; this.elapsed = 0; this.summaryMotion = null;
                this.refresh();
            }, safeHeight);
            this.box = view.box; this.sources = view.sources;
            if (view.animate(this.elapsed) && this.phase === "summary") this.summaryMotion = view.animate;
            else this.summaryMotion = null;
        }
        return true;
    }

    advance(seconds: number, patrolImpactPlaying = false, enemyDeathsPlaying = false, fieldLootPlaying = false, projectilesPlaying = false) {
        this.hideFlights();
        // 等结算面板完成布局，再从可见的币图标发射。短屏面板绘制时已滚到领奖行。
        if (this.phase === "collect" && !this.victoryFlight && this.box?.displayedInStage && this.box.mouseEnabled)
            this.victoryFlight = this.collectCoins(this.sources[0], this.result!.total);
        this.advanceCoins(seconds);
        const reward = this.dailyFlight;
        if (reward && reward.elapsed !== null) {
            const target = this.hud.featureTarget("BackpackButton");
            if (target && reward.elapsed < RAISED_FLIGHT_SECONDS) {
                this.raisedFlight(0, reward.icon, reward.source, target, reward.raised, MOTION.gainPeak, reward.elapsed);
                reward.elapsed += seconds;
            } else this.dailyFlight = null;
        }
        if (this.phase === "impact") {
            if (this.result) {
                if (patrolImpactPlaying || enemyDeathsPlaying || fieldLootPlaying || projectilesPlaying) this.elapsed = 0;
                else if ((this.elapsed += seconds) >= FEEDBACK.victoryClearSeconds) this.next("summary");
            } else {
                this.elapsed += seconds;
                if (!patrolImpactPlaying && !projectilesPlaying && this.elapsed >= FEEDBACK.finalImpactSeconds) this.next(null);
            }
            return;
        }
        if (!this.phase || !this.box?.displayedInStage || !this.box.mouseEnabled) return;
        if (this.phase === "summary") {
            if (this.summaryMotion && !this.summaryMotion(this.elapsed += seconds)) this.summaryMotion = null;
            return;
        }
        this.elapsed += seconds;
        if (this.phase === "collect") {
            const flight = this.victoryFlight;
            const tail = flight ? flight.elapsed - coinArrival(flight.count) : this.elapsed;
            if (tail >= MOTION.collectTail)
                this.next(this.featureUnlock >= 0 ? "unlock" : this.newTactic ? "tactic" : null);
            return;
        }
        if (this.phase === "tactic") {
            const target = this.hud.featureButtons.find(n => n.name === "TacticsButton");
            const age = this.elapsed - MOTION.unlockNotice;
            if (target && age >= 0) {
                const source = this.sources[0];
                source.visible = false;
                if (age < RAISED_FLIGHT_SECONDS) this.raisedFlight(0, this.newTactic!.icon, this.center(source), target, this.center(source), MOTION.tacticPeak, age);
                else {
                    if (this.hud.tacticBadge) this.hud.tacticBadge.visible = true;
                    this.pop(target, age - RAISED_FLIGHT_SECONDS);
                }
            }
            if (age >= RAISED_FLIGHT_SECONDS + MOTION.popSeconds) this.next(null);
            return;
        }
        const index = this.featureUnlock, feature = SIDE_FEATURES[index];
        const progress = (this.elapsed - MOTION.unlockNotice) / MOTION.unlockSeconds;
        const target = this.hud.featureButtons.find(button => button.name === feature.name);
        if (target && progress >= 0) {
            const source = this.sources[0];
            source.visible = false;
            if (progress < 1) this.fly(index, feature.icon, MOTION.featureSize, source, target, progress);
            else {
                target.visible = true; target.mouseEnabled = true;
                this.shownFeatures = index + 1;
                this.pop(target, (progress - 1) * MOTION.unlockSeconds);
            }
        }
        if (this.elapsed >= MOTION.unlockNotice + MOTION.unlockSeconds + MOTION.popSeconds)
            this.next(this.newTactic ? "tactic" : null);
    }

    private next(phase: Stage | null) {
        if (this.phase === "unlock") this.shownFeatures = SIDE_FEATURES.length;
        if (this.phase === "collect") this.victoryFlight = null;
        this.phase = phase; this.elapsed = 0;
        this.hideFlights(); this.box = null; this.sources = []; this.summaryMotion = null;
        if (phase === null) { this.result = null; this.newTactic = null; }
        this.refresh();
    }

    private tile(index: number, id: string, size: number) {
        let tile = this.tiles[index];
        if (tile?.name !== id || tile.width !== size) {
            tile?.destroy(true);
            tile = this.ui.image(this.layer, id, 0, 0, size);
            tile.name = id; tile.pivot(size / 2, size / 2); this.tiles[index] = tile;
        }
        tile.visible = true;
        this.layer.visible = true;
        return tile;
    }
    private center(node: Laya.Sprite) {
        node.localToGlobal(this.point.setTo(node.width / 2, node.height / 2), false, this.layer.parent as Laya.Sprite);
        return { x: this.point.x, y: this.point.y, size: Math.max(node.width, node.height) };
    }
    private pop(button: Laya.Sprite, elapsed: number) {
        const t = Math.min(1, elapsed / MOTION.popSeconds), scale = 1 + .26 * (1 - t) * Math.cos(t * Math.PI * 2);
        (button.getChildByName("buttonFace") as Laya.Sprite).scale(scale, scale);
    }
    private curve(tile: Laya.Sprite, from: {x: number; y: number}, to: {x: number; y: number}, t: number, side: number) {
        const arc = 2 * (1 - t) * t;
        tile.pos(from.x + (to.x - from.x) * t + arc * side * 88, from.y + (to.y - from.y) * t - arc * 84);
    }
    private fly(index: number, id: string, size: number, from: Laya.Sprite, to: Laya.Sprite, progress: number) {
        const tile = this.tile(index, id, size), t = progress * progress;
        this.curve(tile, this.center(from), this.center(to), t, index ? 1 : -1);
        tile.scale(.72 + .37 * t, .72 + .37 * t);
    }
    private raisedFlight(index: number, id: string, start: FlightPoint, to: Laya.Sprite, raised: { x: number; y: number }, peak: number, elapsed: number) {
        const tile = this.tile(index, id, peak);
        let scale: number;
        if (elapsed < MOTION.grow + MOTION.hold) {
            const t = Math.min(1, elapsed / MOTION.grow) ** 2;
            tile.pos(start.x + (raised.x - start.x) * t, start.y + (raised.y - start.y) * t);
            const initialScale = start.size / peak;
            scale = initialScale + (1 - initialScale) * t;
        } else {
            const t = ((elapsed - MOTION.grow - MOTION.hold) / MOTION.flight) ** 2;
            this.curve(tile, raised, this.center(to), t, index ? 1 : -1);
            const landingScale = Math.max(to.width, to.height) / peak;
            scale = 1 + (landingScale - 1) * t;
        }
        tile.scale(scale, scale);
    }

    private advanceCoins(seconds: number) {
        if (!this.coinFlights.length) return;
        let arrived = false;
        this.coinFlights = this.coinFlights.filter(flight => {
            const end = coinArrival(flight.count), before = flight.elapsed;
            flight.elapsed += seconds;
            if (before < end && flight.elapsed >= end) arrived = true;
            return flight.elapsed < end + COIN_FLIGHT.tail;
        });
        // 余额与音效都在最后一枚落下时更新。同帧抵达的多笔奖励只响一次。
        if (arrived) {
            this.onCoinArrival?.();
            this.refresh();
        }
        const icon = this.hud.coinIcon;
        if (!icon || !this.coinFlights.length) return;
        const target = this.center(icon);
        let slot = COIN_FLIGHT.firstSlot, landed: CoinFlight | undefined, arriving: CoinFlight | undefined;
        let shortestTail: number = COIN_FLIGHT.tail;
        for (const flight of this.coinFlights) {
            for (let i = 0; i < flight.count; i++, slot++) {
                const age = flight.elapsed - i * COIN_FLIGHT.stagger;
                if (age < 0 || age >= COIN_FLIGHT.travel) continue;
                const t = age / COIN_FLIGHT.travel, travel = t * t * (3 - 2 * t);
                const tile = this.tile(slot, "icon_coin", COIN_FLIGHT.size);
                this.curve(tile, flight.source, target, travel, (i % 4 - 1.5) * .54);
                const swell = Math.sin(Math.PI * t);
                const endpointSize = flight.source.size + (target.size - flight.source.size) * t;
                const size = (endpointSize + (COIN_FLIGHT.size - endpointSize) * swell) / COIN_FLIGHT.size;
                tile.scale(size, size);
                tile.rotation = (i % 2 ? 1 : -1) * 21 * swell;
            }
            // 重叠时币簇各自飞行，资源栏边只显示最近一笔已经飞完的加数。
            const tail = flight.elapsed - coinArrival(flight.count);
            if (tail >= 0 && tail < shortestTail) { landed = flight; shortestTail = tail; }
            else if (tail < 0 && flight.elapsed >= COIN_FLIGHT.travel) arriving = flight;
        }
        const landing = landed ?? arriving;
        if (!landing) return;
        const tail = landing.elapsed - coinArrival(landing.count), progress = Math.max(0, tail) / COIN_FLIGHT.tail;
        const ring = this.coinLanding;
        ring.pos(target.x, target.y); ring.visible = this.layer.visible = true;
        ring.alpha = 1 - progress;
        ring.graphics.clear();
        ring.graphics.drawCircle(0, 0, target.size * (.62 + .62 * progress), null, "#ffc357", 3);
        if (tail < 0) {
            if (this.coinAmount) this.coinAmount.visible = false;
            return;
        }
        const readout = icon.parent.parent as Laya.Sprite;
        const edge = readout.localToGlobal(this.point.setTo(readout.width, readout.height / 2), false, this.layer.parent as Laya.Sprite);
        const x = edge.x - target.x + 9, y = edge.y - target.y - 19 - 12 * progress;
        const amount = `+${landing.coins}`;
        // 常见金额沿用原徽标大小，长金额按字符数留宽，避免挤压币图标。
        const width = Math.max(99, amount.length * 14 + 32);
        ring.graphics.drawRoundRect(x, y, width, 38, 15, 15, 15, 15, "#fff0bb", "#c58c42", 2);
        if (this.coinAmount?.name !== amount) {
            this.coinAmount?.destroy(true);
            this.coinAmount = this.ui.iconValue(ring, "icon_coin", amount, 0, 0, width, 38, "#714321", 23).parent as Laya.Sprite;
            this.coinAmount.name = amount;
        }
        this.coinAmount.pos(x, y);
        this.coinAmount.visible = true;
    }

    hideFlights() {
        this.layer.visible = false;
        this.coinLanding.visible = false;
        this.tiles.forEach(tile => tile.visible = false);
    }
}
