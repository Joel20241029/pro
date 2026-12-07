import { deliveryEnemySlow } from "./DeliverySortie";
import { enemyPoint, type BattleRoad, type RoadPoint } from "./BattleRoad";
import { RULE } from "./GameConfig";
import type { HeroDance } from "./HeroDance";
import type { HeroTarget } from "./HeroSortie";

export type FieldThreat = {
    target: HeroTarget;
    gateDamage: number;
    gateTick: number;
    at(tick: number): RoadPoint;
    progressAt(tick: number): number;
};

/** 当前战斗步已经移动过。按状态到期切段，预测之后每一步的位移和第一次触门。 */
export function fieldThreat(road: BattleRoad, target: HeroTarget, tick: number, thawAt: number, gateDamage: number, dance?: HeroDance): FieldThreat {
    const { enemy } = target;
    const stoppedUntil = Math.max(thawAt, enemy.paralyzedUntil ?? tick);
    const boundaries = [...new Set([tick + 1, stoppedUntil, tick + enemy.slowTicks,
        enemy.deliverySlowUntil ?? tick, enemy.deliveryRushSlowUntil ?? tick, dance?.startsAt ?? tick, dance?.endsAt ?? tick])].filter(t => t > tick).sort((a, b) => a - b);
    const segments: { from: number; until: number; progress: number; step: number }[] = [];
    let progress = enemy.progress, gateTick = progress >= road.length ? Math.max(tick, enemy.paralyzedUntil ?? tick) : Infinity;
    for (const [index, from] of boundaries.entries()) {
        const until = boundaries[index + 1] ?? Infinity;
        const step = from < stoppedUntil ? 0 : enemy.speed * RULE.step *
            (1 - Math.max(from < tick + enemy.slowTicks ? enemy.slow : 0, deliveryEnemySlow(enemy, from), dance?.at(from).enemySlow ?? 0));
        segments.push({ from, until, progress, step });
        if (step > 0) {
            const travel = Math.max(1, Math.ceil((road.length - progress) / step - 1e-9));
            if (travel <= until - from) gateTick = Math.min(gateTick, from + travel - 1);
            progress += (until - from) * step;
        }
    }
    const progressAt = (atTick: number) => {
        if (atTick <= tick) return enemy.progress;
        const phase = segments.find(s => atTick < s.until)!;
        return Math.min(road.length, phase.progress + (atTick - phase.from + 1) * phase.step);
    };
    return { target, gateDamage, gateTick, progressAt, at(atTick) {
        if (atTick <= tick) return target.at;
        return enemyPoint({ seq: enemy.seq, kind: enemy.kind, roadLane: enemy.roadLane, roadVersion: enemy.roadVersion,
            progress: progressAt(atTick) });
    } };
}
