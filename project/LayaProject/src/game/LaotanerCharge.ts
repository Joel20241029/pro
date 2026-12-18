import { SeededRandom } from "./SeededRandom";
import { ENEMIES } from "../config/EnemyConfig";
import { RULE } from "../config/RuleConfig";
import { LAOTANER } from "../config/TacticConfig";
import { roadContactTime, type BattleRoad, type EnemyRoadStep, type RoadPoint, type RoadStep } from "./BattleRoad";
import type { Enemy } from "./BattleSimulation";

export type LaotanerHit = { type: "laotanerHit"; tick: number; at: RoadPoint; hurt: Enemy[] };
type Runner = { index: number; start: number; lane: number; progress: number; position: RoadPoint; finished: boolean };

/** 粪球轨迹在施放时一次确定，不消耗出怪、英雄或村庄随机流。 */
export class LaotanerCharge {
    readonly runners: readonly Runner[];
    private readonly hitCounts = new Map<number, number>();
    private readonly entry: number;
    private readonly distancePerTick: number;
    private readonly entryShare: number;

    constructor(private readonly road: BattleRoad, readonly startTick: number, pace: number, seed?: number) {
        this.entry = road.length - LAOTANER.gateInset;
        this.distancePerTick = LAOTANER.speed * RULE.step / pace;
        const { lanes, groups, groupGap, laneDelay, scatter } = LAOTANER;
        const random = seed === undefined ? undefined : new SeededRandom(seed);
        this.entryShare = random ? scatter.entryShare : LAOTANER.entryLaneShare;
        const starts = random?.choices(lanes.map((_, i) => i * scatter.firstGap), lanes.length);
        this.runners = Array.from({ length: groups * lanes.length }, (_, index) => {
            const column = index % lanes.length, group = Math.floor(index / lanes.length);
            let lane: number = lanes[column], start: number;
            if (random && starts) {
                lane += (random.next() / 0x100000000 * 2 - 1) * scatter.laneJitter;
                if (group) starts[column] += scatter.gapMin + random.range(scatter.gapMax - scatter.gapMin + 1);
                start = startTick + starts[column];
            } else {
                start = startTick + Math.round((group * groupGap + laneDelay[column]) * pace / RULE.step);
            }
            return { index, start, lane, progress: this.entry, position: this.point(this.entry, lane), finished: false };
        });
    }

    get finished() { return this.runners.every(runner => runner.finished); }

    private point(progress: number, lane: number): RoadPoint {
        const y = this.road.progressY(progress), { left, right } = this.road.roadFootprintBounds(y, LAOTANER.foot);
        const t = Math.min(1, (this.entry - progress) / LAOTANER.spreadDistance);
        const share = this.entryShare + (1 - this.entryShare) * t * t * (3 - 2 * t);
        return { x: (left + right) / 2 + (right - left) * .5 * lane * share, y };
    }

    advance(tick: number, enemies: readonly EnemyRoadStep[]): LaotanerHit[] {
        const contacts: { runner: Runner; enemy: EnemyRoadStep; fraction: number }[] = [];
        const moved: { runner: Runner; step: RoadStep; progress: number }[] = [];
        for (const runner of this.runners) {
            if (runner.finished || tick < runner.start) continue;
            const progress = Math.max(0, runner.progress - this.distancePerTick);
            const step = { from: runner.position, to: this.point(progress, runner.lane),
                end: (runner.progress - progress) / this.distancePerTick };
            moved.push({ runner, step, progress });
            for (const enemy of enemies) {
                if (enemy.enemy.hp <= 0 || (this.hitCounts.get(enemy.enemy.seq) ?? 0) >= LAOTANER.targetLimit) continue;
                const shape = ENEMIES[enemy.enemy.kind].boss ? LAOTANER.bossContact : LAOTANER.ordinaryContact;
                const fraction = roadContactTime(step, enemy, shape);
                if (fraction <= Math.min(step.end, enemy.end)) contacts.push({ runner, enemy, fraction });
            }
        }
        contacts.sort((a, b) => a.fraction - b.fraction || a.runner.index - b.runner.index || a.enemy.enemy.seq - b.enemy.enemy.seq);
        const hits: LaotanerHit[] = [];
        for (const { runner, enemy: trace, fraction } of contacts) {
            const enemy = trace.enemy, count = this.hitCounts.get(enemy.seq) ?? 0;
            if (runner.finished || enemy.hp <= 0 || count >= LAOTANER.targetLimit) continue;
            const percent = ENEMIES[enemy.kind].boss ? LAOTANER.bossPercent : LAOTANER.ordinaryPercent;
            enemy.hp = Math.max(0, enemy.hp - Math.floor(enemy.maxHp * percent / 100));
            runner.finished = true;
            this.hitCounts.set(enemy.seq, count + 1);
            const t = trace.end > 0 ? fraction / trace.end : 0;
            const at = { x: trace.from.x + (trace.to.x - trace.from.x) * t, y: trace.from.y + (trace.to.y - trace.from.y) * t };
            hits.push({ type: "laotanerHit", tick, at, hurt: [{ ...enemy }] });
        }
        for (const { runner, step, progress } of moved) {
            runner.position = step.to;
            runner.progress = progress;
            if (progress === 0) runner.finished = true;
        }
        return hits;
    }
}
