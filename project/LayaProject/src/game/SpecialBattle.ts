import { SPECIAL as S, type SpecialId } from "../config/SpecialNightConfig";
import { ENEMIES, type EnemyKind } from "../config/EnemyConfig";
import { WIN_REWARD } from "../config/RuleConfig";
import type { GameState } from "./GameState";
import type { CombatFeedback, Enemy } from "./BattleSimulation";
import { enemyPoint } from "./BattleRoad";
import { appearanceSeed } from "./EnemySeed";
import { bagType, specialTicks } from "./SpecialWave";

export type SpecialSpawn = { kind: EnemyKind; progress: number; appearanceSeed: number; generation?: number; lane?: number };
export const survivalTicks = specialTicks(S.survival);
const cycle = specialTicks(S.green + S.red);
// 预判与实际运动共用灯色切换、末段冲刺和横穿用时，修改特殊场配置时两条路径同步。
const greenTicks = specialTicks(S.green), rushAt = survivalTicks - specialTicks(S.sprint);
export const crossingTicks = specialTicks(S.rich.cross);
const laneLimit = .48; // 横穿、分裂使用路面归一化宽度，给脚底留出少量边距。
export const crossingLane = (elapsed: number) => laneLimit * (elapsed / crossingTicks * 2 - 1);
const lane = (x: number) => Math.max(-laneLimit, Math.min(laneLimit, x));

/** 本夜临时状态，只在固定战斗步变化。战中重开和任务预演从同一排期重新演算。 */
export class SpecialBattle {
    readonly id: SpecialId;
    private readonly entries: NonNullable<GameState["wave"]>["entries"];
    private readonly rawPay: number;
    private bagTotal = 0;
    private bags = 0;
    readonly coinBursts: { x: number; y: number; tick: number }[] = [];
    private splitRound = 0;
    private guide?: Enemy;
    private stoppedUntil = 0;
    private raceGroup = 0;
    private readonly knocked = new Map<number, Set<number>>();
    hits = 0;
    fullAt?: number;
    red = false;
    rushing = false;
    lightLeft = 0;
    constructor(state: GameState, private readonly standardCount: number) {
        this.id = state.wave!.special!.id;
        this.entries = state.wave!.entries;
        this.rawPay = WIN_REWARD.base + WIN_REWARD.perWave * state.completed;
        if (this.id === "RICH") for (let i = 0; i < this.entries.length; i++) this.bagTotal += S.rich.values[bagType(i)];
    }

    get coins() { return this.bagTotal ? Math.floor(this.rawPay * this.bags / this.bagTotal) : 0; }
    guideLeft() { this.guide = undefined; }
    get tourGuide() { return this.guide; }
    get nextStart() { return this.entries[this.raceGroup]?.tick; }
    get lastStart() { return this.entries[this.entries.length - 1].tick; }

    enter(e: Enemy, length: number, generation?: number) {
        const n = e.seq;
        let hp = 1, speed = 1;
        // 扩编与分裂不能把按击杀计的任务、餐盒和战利品变成多倍收益。
        if (n >= this.standardCount && (this.id === "MIGRATION" || this.id === "SPLIT")) e.noKillCredit = true;
        switch (this.id) {
            case "MIGRATION": hp = S.migration.hp; break;
            case "RACE":
                e.champion = this.entries[n].tick === this.lastStart;
                this.raceGroup++;
                e.roadLane = lane((n % S.race.pack + .5) / S.race.pack - .5);
                hp = S.race.hp; speed = e.champion ? S.race.goldSpeed : S.race.speed;
                break;
            case "GIANT":
                if (n === 0) { e.giant = true; hp = this.standardCount * S.giant.hpPerEnemy; speed = S.giant.speed; }
                else hp = S.giant.childHP;
                break;
            case "SPLIT":
                e.generation = generation ?? 0;
                hp = S.split.hp[e.generation]; speed = S.split.speed[e.generation];
                break;
            case "BOWLING":
                // 冲锋线和球瓶取同一侧，下一列左右互换。
                if (e.kind === "enemy_raider") speed = S.bowling.pinSpeed;
                e.roadLane = (Math.floor(n / S.bowling.pack) % 2 ? -.19 : .19) + (n % 3 - 1) * .07;
                break;
            case "TOUR":
                hp = S.tour.hp; speed = S.tour.speed;
                if (n === Math.floor(this.entries.length / 3)) { this.guide = e; e.guide = true; }
                break;
            case "LIGHTS": speed = S.lights.speed; break;
            case "RICH":
                e.bag = bagType(n); hp = S.rich.hp[e.bag];
                if (e.bag === 3) { e.progress = length * S.rich.at; e.roadLane = -laneLimit; e.crossTicks = 0; }
                break;
            case "TWINS": if (ENEMIES[e.kind].boss) hp = S.twins.hp; break;
        }
        e.hp = e.maxHp = Math.max(1, Math.round(e.hp * hp));
        e.speed *= speed;
    }

    prepare(tick: number, enemies: Enemy[]) {
        if (this.id === "LIGHTS") {
            const at = tick % cycle;
            this.red = at >= greenTicks;
            this.lightLeft = (this.red ? cycle : greenTicks) - at;
        }
        if (this.id === "HOLD") this.rushing = tick >= rushAt;
        if (this.id !== "TOUR") return;
        const guide = this.guide;
        // 护盾增减等比例调整剩余耐久，不计治疗或共享伤害，堵住反复出入范围刷伤害。
        for (const e of enemies) {
            const near = !!guide && e !== guide && Math.abs(e.progress - guide.progress) <= S.tour.radius;
            if (near === !!e.escorted) continue;
            const old = e.hp;
            if (near) { e.escorted = e.maxHp; e.maxHp = Math.round(e.maxHp * S.tour.armor); e.hp = Math.round(old * S.tour.armor); }
            else { e.maxHp = e.escorted!; delete e.escorted; e.hp = Math.max(1, Math.round(old / S.tour.armor)); }
            if (e.groupStartHp !== undefined) e.groupStartHp += e.hp - old;
        }
    }
    frozen(tick: number) { return this.red || tick < this.stoppedUntil; }

    /** 只读取已发生的停步和公开倒计时，不提前触发导游死亡、碰撞或随机事件。 */
    movementPhase(tick: number) {
        if (this.id === "LIGHTS") {
            const at = tick % cycle;
            return { scale: at < greenTicks ? 1 : 0, until: tick - at + (at < greenTicks ? greenTicks : cycle) };
        }
        if (tick < this.stoppedUntil) return { scale: 0, until: this.stoppedUntil };
        if (this.id === "HOLD" && tick < rushAt) return { scale: 1, until: rushAt };
        return { scale: this.id === "HOLD" ? S.hold.rush : 1, until: Infinity };
    }

    /** 横穿者到达路缘后自行离场，既不撞门也不算击杀。 */
    cross(e: Enemy) {
        e.crossTicks!++;
        e.roadLane = crossingLane(e.crossTicks!);
        if (e.crossTicks! >= crossingTicks) {
            if (e.groupStartHp !== undefined) e.groupStartHp -= e.hp;
            e.escaped = true;
            e.hp = 0;
        }
    }

    /** 怪物互撞在移动后、英雄及防塔攻击前结算。不能碰撞处于抓取、飞行或免伤中的目标。 */
    collide(tick: number, enemies: Enemy[], feedback: CombatFeedback[], hittable: (enemy: Enemy) => boolean) {
        const until = tick + specialTicks(S.bowling.stun);
        for (const e of enemies) {
            const charge = e.lizardCharge;
            if (!charge || charge === "spent" || tick < charge.dash || tick >= charge.end || !hittable(e)) continue;
            let seen = this.knocked.get(e.seq);
            if (!seen) this.knocked.set(e.seq, seen = new Set());
            const at = enemyPoint(e);
            for (const other of enemies) {
                if (other === e || seen.has(other.seq) || !hittable(other) || Math.abs(other.progress - e.progress) > S.bowling.width) continue;
                const point = enemyPoint(other);
                if (Math.hypot(at.x - point.x, at.y - point.y) > S.bowling.width) continue;
                seen.add(other.seq);
                this.hits++;
                if (seen.size === S.bowling.full) this.fullAt = tick;
                const crash = other.kind === "enemy_armored" || other.kind === "enemy_boar";
                other.knockedAt = tick;
                other.paralyzedUntil = Math.max(other.paralyzedUntil ?? 0, until);
                if (crash) {
                    e.lizardCharge = "spent";
                    e.paralyzedUntil = until;
                    if (other.kind === "enemy_boar") {
                        other.lizardCharge = "spent";
                        for (const near of enemies) if (hittable(near) && Math.abs(near.progress - e.progress) < S.bowling.width)
                            near.paralyzedUntil = Math.max(near.paralyzedUntil ?? 0, until);
                    }
                } else {
                    other.hp -= Math.ceil(other.maxHp * S.bowling.impact);
                    other.roadLane = lane(other.roadLane! + (point.x < at.x ? -1 : 1) * S.split.spread);
                }
                feedback.push({ type: "bowling", hurt: [{ ...other }] });
                if (crash) break;
            }
        }
    }

    /** 两个伤害阶段各在移除死怪前调用。撞门、逃跑均不触发。子代下步入场，排队期间不判胜。 */
    resolve(enemies: Enemy[], queue: SpecialSpawn[], tick: number) {
        for (const e of enemies) {
            if (e.escaped) continue;
            if (e.giant) {
                const ratio = e.hp / e.maxHp;
                while (this.splitRound < S.giant.thresholds.length && ratio <= S.giant.thresholds[this.splitRound]) {
                    const n = Math.ceil(this.standardCount * S.giant.batch);
                    this.splitRound++;
                    for (let i = 0; i < n; i++) queue.push({ kind: "enemy_raider", progress: e.progress,
                        appearanceSeed: appearanceSeed(S.seedDomain, e.appearanceSeed, this.splitRound, i), lane: lane((i+.5)/n-.5) });
                }
                if (ratio <= S.giant.rage && !e.raging) { e.raging = true; e.speed *= S.giant.rush; }
            }
            if (e.hp > 0) continue;
            if (e.generation !== undefined && e.generation < S.split.hp.length - 1) {
                for (const side of [-1, 1]) queue.push({ kind: e.kind, progress: e.progress,
                    appearanceSeed: appearanceSeed(S.seedDomain, e.appearanceSeed, side),
                    generation: e.generation + 1, lane: lane(e.roadLane! + side * S.split.spread) });
            }
            if (e.bag !== undefined) {
                this.bags += S.rich.values[e.bag];
                this.coinBursts.push({ ...enemyPoint(e), tick });
            }
            if (e.guide) { this.guide = undefined; this.stoppedUntil = tick + specialTicks(S.tour.pause); }
            if (e.lizardCharge) this.knocked.delete(e.seq);
        }
    }
}
