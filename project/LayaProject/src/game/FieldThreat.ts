import { deliveryEnemySlow } from "./DeliverySortie";
import { enemyPoint, isStraightRoad, type BattleRoad, type RoadPoint } from "./BattleRoad";
import type { Enemy } from "./BattleSimulation";
import { RULE } from "./GameConfig";
import { LIZARD_CHARGE } from "../config/EnemyConfig";
import type { HeroDance } from "./HeroDance";
import type { HeroTarget } from "./HeroSortie";
import { crossingLane, crossingTicks, survivalTicks, type SpecialBattle } from "./SpecialBattle";

export type FieldThreat = {
    target: HeroTarget;
    gateDamage: number;
    gateTick: number;
    /** 此步起目标已逃跑或守村已经结束，不能再预约攻击。 */
    exitTick?: number;
    /** 横穿、冲刺或停步时，投掷物不能按匀速直行估算落点。 */
    specialMotion?: boolean;
    at(tick: number): RoadPoint;
    progressAt(tick: number): number;
};
export type FieldSlowZone = {
    at: RoadPoint; radius: number; start: number; end: number;
    strength(enemy: Enemy): number;
};

/** 当前战斗步已经移动过。按状态到期切段，预测之后每一步的位移和第一次触门。 */
export function fieldThreat(road: BattleRoad, target: HeroTarget, tick: number, thawAt: number, gateDamage: number,
    dance?: HeroDance, slowZone?: FieldSlowZone, special?: SpecialBattle): FieldThreat {
    const { enemy } = target;
    if (special?.id === "RICH" && enemy.crossTicks !== undefined) {
        const elapsed = enemy.crossTicks, progress = enemy.progress;
        const resumes = Math.max(tick + 1, thawAt, enemy.paralyzedUntil ?? tick, enemy.maguochengStunnedUntil ?? tick);
        const exitTick = resumes + crossingTicks - elapsed - 1;
        return { target, gateDamage: 0, gateTick: Infinity, exitTick, specialMotion: true, progressAt: () => progress,
            at(future) {
                if (future < resumes) return target.at;
                return enemyPoint({ seq: enemy.seq, kind: enemy.kind, progress, roadVersion: enemy.roadVersion,
                    roadLane: crossingLane(elapsed + Math.min(future, exitTick) - resumes + 1) });
            } };
    }
    const landedAt = typeof enemy.copter === "object" ? enemy.copter.resume : tick;
    const stoppedUntil = Math.max(landedAt, thawAt, enemy.steamer?.holdUntil ?? tick, enemy.paralyzedUntil ?? tick, enemy.maguochengStunnedUntil ?? tick, enemy.nanlou?.stoppedThrough ?? tick,
        enemy.princess?.stoppedThrough ?? tick, enemy.stump?.stoppedThrough ?? tick,
        enemy.floatface?.stoppedThrough ?? tick, enemy.tractor?.stoppedThrough ?? tick, enemy.rabbitLandingThrough ?? tick);
    const rewind = enemy.rewind;
    const activeCharge = enemy.lizardCharge;
    const charge = activeCharge && activeCharge !== "spent" && !(tick < activeCharge.dash && stoppedUntil > Math.max(tick + 1, landedAt))
        ? activeCharge : undefined;
    // 新夜直道的横位固定，求圆和这条兵线的交段。按进入、出圈两步重算，不把减速推到全程。
    const dx = slowZone ? slowZone.at.x - target.at.x : Infinity;
    const zone = slowZone && isStraightRoad(road) && Math.abs(dx) <= slowZone.radius ? slowZone : undefined;
    const half = zone ? Math.sqrt(zone.radius * zone.radius - dx * dx) : 0;
    const middle = zone ? enemy.progress + zone.at.y - target.at.y : 0;
    const enter = middle - half, exit = middle + half;
    const boundaries = [...new Set([tick + 1, rewind?.start ?? tick, rewind?.end ?? tick, stoppedUntil, tick + enemy.slowTicks,
        enemy.deliverySlowUntil ?? tick, enemy.deliveryRushSlowUntil ?? tick, dance?.startsAt ?? tick, dance?.endsAt ?? tick,
        zone?.start ?? tick, zone?.end ?? tick, charge?.dash ?? tick, charge?.end ?? tick])].filter(t => t > tick).sort((a, b) => a - b);
    const segments: { from: number; until: number; progress: number; step: number }[] = [];
    let progress = enemy.progress, gateTick = !rewind && progress >= road.length ? Math.max(landedAt, enemy.paralyzedUntil ?? tick, enemy.maguochengStunnedUntil ?? tick) : Infinity;
    for (const [index, first] of boundaries.entries()) {
        const boundary = boundaries[index + 1] ?? Infinity;
        for (let from = first; from < boundary;) {
            // 仅预判沿路的位置。到位后继续按当时的减速区和剩余控制时间估算首次撞门。
            if (rewind && from < rewind.end) {
                const step = from < rewind.start ? 0 : (rewind.to - rewind.origin) / (rewind.end - rewind.start);
                segments.push({ from, until: boundary, progress, step });
                progress = boundary === rewind.end ? rewind.to : progress + step * (boundary - from);
                break;
            }
            const active = zone && from >= zone.start && from < zone.end;
            const inCircle = active && progress >= enter - 1e-9 && progress <= exit + 1e-9;
            const chargeSpeed = !charge || from >= charge.end ? 1 : from < charge.dash ? 0 : LIZARD_CHARGE.dashSpeedScale;
            const phase = special?.movementPhase(from);
            const step = from < stoppedUntil ? 0 : enemy.speed * chargeSpeed * (phase?.scale ?? 1) * RULE.step *
                (1 - Math.max(from < tick + enemy.slowTicks ? enemy.slow : 0, deliveryEnemySlow(enemy, from),
                    dance?.at(from).enemySlow ?? 0, inCircle ? zone.strength(enemy) : 0));
            let until = enemy.speed > 0 ? Math.min(boundary, phase?.until ?? Infinity) : boundary;
            if (active && step > 0) {
                if (progress < enter - 1e-9) until = Math.min(until, from + Math.max(1, Math.ceil((enter - progress) / step - 1e-9)));
                else if (inCircle) until = Math.min(until, from + Math.max(1, Math.floor((exit - progress) / step + 1e-9) + 1));
            }
            // 红绿灯会无限循环，第一次到门之后的位置固定在终点。
            if (phase && (progress >= road.length || step > 0 && progress + (until - from) * step >= road.length))
                until = boundary;
            segments.push({ from, until, progress, step });
            if (step > 0) {
                const travel = Math.max(1, Math.ceil((road.length - progress) / step - 1e-9));
                if (travel <= until - from) gateTick = Math.min(gateTick, from + travel - 1);
                progress += (until - from) * step;
            }
            from = until;
        }
    }
    const progressAt = (atTick: number) => {
        if (atTick <= tick) return enemy.progress;
        const phase = segments.find(s => atTick < s.until)!;
        return Math.min(road.length, phase.progress + (atTick - phase.from + 1) * phase.step);
    };
    const exitTick = special?.id === "HOLD" ? survivalTicks : undefined;
    if (exitTick !== undefined && gateTick >= exitTick) { gateTick = Infinity; gateDamage = 0; }
    const specialMotion = !!enemy.steamer || !!rewind || landedAt > tick || special?.id === "LIGHTS" || special?.id === "HOLD" || special?.id === "TOUR";
    return { target, gateDamage, gateTick, exitTick, specialMotion, progressAt, at(atTick) {
        if (atTick <= tick) return target.at;
        return enemyPoint({ seq: enemy.seq, kind: enemy.kind, roadLane: enemy.roadLane, roadVersion: enemy.roadVersion,
            progress: progressAt(atTick) });
    } };
}
