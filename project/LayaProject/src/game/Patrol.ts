import { GOLDEN_SUPPLY as GOLD } from "../config/EndlessConfig";
import { PATROL, PATROL_MODE, PATROL_SPIN_FAST_TWIN, PATROL_SPIN_SOLO, isPatrolSpinEntry } from "../config/PatrolConfig";
import { RULE } from "../config/RuleConfig";
import { ENEMIES } from "../config/EnemyConfig";
import { roadFor, type BattleRoad, type EnemyRoadStep, type RoadPoint } from "./BattleRoad";
import { GameState } from "./GameState";
import { patrolSpinStats, patrolStats } from "./PatrolRules";
import { PatrolRapid, patrolRapidNumbers } from "./PatrolRapid";
import { PatrolSpin } from "./PatrolSpin";
import type { Enemy } from "./BattleSimulation";

export interface PatrolCollision { enemy: Enemy; index: number; at: RoadPoint; dx: number; dy: number; }

/** 旧巡卫以脚底为准分道，与地图投影共用原有道路范围。 */
export function patrolLanePoint(progress: number, lane: number, road: BattleRoad): RoadPoint {
    const { y } = road.pointAt(progress);
    const { left, right } = road.roadFootprintBounds(y, PATROL.roadFootprint);
    return { x: (left + right) / 2 + (right - left) * lane, y };
}

export interface PatrolTarget { enemy: Enemy; fromY: number; at: RoadPoint; }

interface PatrolUnit {
    index: number; progress: number; lane: number; speed: number; at: RoadPoint; distance: number;
}

/** 巡卫是夜战临时单位。碰撞坐标与显示脚底共用；夜战冷启动按战前快照重放。 */
export class Patrol {
    units: PatrolUnit[] = [];
    readonly stats: ReturnType<typeof patrolStats>;
    private readonly squad: boolean;
    readonly rapid: PatrolRapid | null;
    readonly spin: PatrolSpin | null;
    private due = Math.round(PATROL.first / RULE.step);
    deployments = 0;
    kills = 0;

    constructor(state: GameState, private readonly road: BattleRoad = roadFor(state.night?.roadVersion)) {
        this.squad = state.night?.patrolSquad === true;
        const rapid = state.night?.patrolMode === PATROL_MODE.rapid;
        const rhythm = state.wave?.rhythm;
        this.stats = state.night?.patrolSpin || rapid ? patrolSpinStats(state.patrol.level, rhythm, state.night?.patrolSkillStars)
            : patrolStats(state.patrol.level, this.squad, rhythm);
        const b = state.endless?.boosts;
        if (b) this.stats = {
            ...this.stats, damage: Math.ceil(this.stats.damage * (1 + (b.spin || 0) / 100)),
            ticks: Math.ceil(this.stats.ticks / (1 + (b.ready || 0) / 100))
        };
        this.rapid = rapid ? new PatrolRapid(this.stats.damage, state.patrol.level, patrolRapidNumbers(rhythm).reloadSeconds, rhythm) : null;
        this.spin = state.night?.patrolSpin ? new PatrolSpin(this.stats, rhythm,
            isPatrolSpinEntry(state.night.patrolSpinEntry),
            state.night.patrolSpinEntry === PATROL_SPIN_SOLO,
            state.night.patrolSpinEntry === PATROL_SPIN_FAST_TWIN, b?.spinRange, b?.[GOLD.repeat]) : null;
    }

    refreshSupply(state: GameState, tick: number) {
        if (!this.spin) return;
        const base = patrolSpinStats(state.patrol.level, state.wave?.rhythm, state.night?.patrolSkillStars);
        const perks = state.endless!.boosts;
        const ticks = Math.ceil(base.ticks / (1 + (perks.ready || 0) / 100));
        this.spin.refreshClock(tick, ticks / this.stats.ticks, perks.spinRange || 0);
        this.stats.damage = Math.ceil(base.damage * (1 + (perks.spin || 0) / 100));
        this.stats.ticks = ticks;
    }

    secondsUntil(tick: number) { return this.rapid?.reloadRemaining ?? this.spin?.secondsUntil(tick) ?? Math.max(0, this.due - tick) * RULE.step; }

    advance(tick: number, targets: readonly PatrolTarget[], traces: readonly EnemyRoadStep[] = [], realSeconds = RULE.step / RULE.battleSpeed): PatrolCollision[] {
        if (this.rapid) {
            const hits = this.rapid.advance(realSeconds, traces);
            this.deployments = this.rapid.shotsFired;
            this.kills += hits.filter(hit => hit.enemy.hp <= 0).length;
            return hits;
        }
        if (this.spin) {
            const hits = this.spin.advance(tick, targets);
            this.deployments = this.spin.deployments;
            this.kills += hits.filter(hit => hit.enemy.hp <= 0).length;
            return hits;
        }
        const activeLimit = this.squad ? PATROL.squad.maxActive : PATROL.legacy.maxActive;
        if (tick >= this.due && this.units.length < activeLimit) {
            // 相邻出征轮换速度和路径，夜战重放不消耗村庄随机源。
            const index = this.deployments++;
            const lanes = this.squad ? PATROL.squad.lanes : PATROL.legacy.lanes;
            const lane = lanes[index % lanes.length], speed = this.squad ? PATROL.squad.speeds[index % PATROL.squad.speeds.length] : PATROL.legacy.speed;
            this.units.push({ index, progress: this.road.length, lane, speed, at: patrolLanePoint(this.road.length, 0, this.road), distance: 0 });
            this.due = tick + this.stats.ticks;
        }
        const hits: PatrolCollision[] = [];
        const active: PatrolUnit[] = [];
        for (const unit of this.units) {
            const from = unit.at;
            unit.progress = Math.max(0, unit.progress - unit.speed * RULE.step);
            // 出门统一从中间开始，走过一段后才分到不同的路面位置。
            unit.at = patrolLanePoint(unit.progress, unit.lane * Math.min(1, (this.road.length - unit.progress) / PATROL.spreadDistance), this.road);
            unit.distance += Math.hypot(unit.at.x - from.x, unit.at.y - from.y);
            let contact: PatrolTarget | null = null, first = Infinity;
            for (const target of targets) {
                const enemy = target.enemy;
                if (enemy.hp <= 0) continue;
                let order: number;
                if (this.squad) {
                    // 双方上一战斗步和本步都处在道路上。相对 Y 交错时按遇见先后结算，横向错开仍命中。
                    const startGap = from.y - target.fromY, endGap = unit.at.y - target.at.y;
                    if (startGap < 0 || endGap > 0) continue;
                    order = startGap === 0 ? 0 : startGap / (startGap - endGap);
                } else {
                    // 未标记的旧夜战沿用脚底椭圆与距离排序。
                    const radius = ENEMIES[enemy.kind].boss ? PATROL.legacyContact.boss : PATROL.legacyContact.ordinary;
                    const x = unit.at.x - target.at.x, y = unit.at.y - target.at.y;
                    if ((x / radius.x) ** 2 + (y / radius.y) ** 2 > 1) continue;
                    order = x * x + y * y;
                }
                if (order < first || order === first && contact && enemy.seq < contact.enemy.seq) {
                    contact = target;
                    first = order;
                }
            }
            if (!contact) {
                if (unit.progress > 0) active.push(unit);
                continue;
            }
            const enemy = contact.enemy;
            enemy.hp -= Math.max(1, Math.floor(this.stats.damage));
            if (enemy.hp <= 0) this.kills++;
            hits.push({ enemy: { ...enemy }, index: unit.index, at: this.squad ? contact.at : unit.at,
                dx: unit.at.x - from.x, dy: unit.at.y - from.y });
        }
        this.units = active;
        return hits;
    }
}
