import { SPRING_PADS, SPRING_PATH, SPRING_PROFILE, SPRING_ROAD_V2 } from "../config/SpringRoadConfig";
import { CENTERED_SIX_TOWER_PADS, EXPANDED_PADS, SHOULDER_PADS, SIX_TOWER_PADS, SPREAD_STRAIGHT_ENTRY_Y, SPREAD_STRAIGHT_PADS, STRAIGHT_PADS, STRAIGHT_ROAD, STRAIGHT_ROAD_V1, STRAIGHT_ROAD_V2, STRAIGHT_ROAD_V3, STRAIGHT_ROAD_V4, STRAIGHT_ROAD_V5, STRAIGHT_ROAD_V6, STRAIGHT_ROAD_V7 } from "../config/StraightRoadConfig";
import { PATH, PADS, isStraightNight } from '../config/DefenseConfig';
import type { GameState } from './GameState';
import type { Enemy } from './BattleSimulation';
import { ENEMIES, EnemyKind } from '../config/EnemyConfig';
import { ROAD_PROFILE } from '../config/RoadGeometry';
import { ROAD_MOVEMENT } from '../config/RoadMovementConfig';
import { appearanceSeed } from './EnemySeed';

type RoadFootprint = { halfWidth: number; back: number; front: number };
export interface RoadPoint { x: number; y: number; }
/** end 是仍在道路上的步长比例，触门后的路段不参与巡防扫掠。 */
export interface RoadStep { from: RoadPoint; to: RoadPoint; end: number; }
export interface EnemyRoadStep extends RoadStep { enemy: Enemy; }
/** 两者相对移动的最早接触步长。调用方按实际的触门或离场比例截断这个区间。 */
export function roadContactTime(unit: RoadStep, target: RoadStep, size: Readonly<RoadPoint>) {
    const x = (unit.from.x - target.from.x) / size.x, y = (unit.from.y - target.from.y) / size.y;
    const dx = ((unit.to.x - unit.from.x) / (unit.end || 1) - (target.to.x - target.from.x) / (target.end || 1)) / size.x;
    const dy = ((unit.to.y - unit.from.y) / (unit.end || 1) - (target.to.y - target.from.y) / (target.end || 1)) / size.y;
    const c = x * x + y * y - 1;
    if (c <= 0) return 0;
    const a = dx * dx + dy * dy, b = x * dx + y * dy, d = b * b - a * c;
    return a && b < 0 && d >= 0 ? c / (-b + Math.sqrt(d)) : Infinity;
}
type RoadRows = readonly (readonly [number, number, number])[];

function buildRoad(path: readonly RoadPoint[], profile: RoadRows, pads: readonly RoadPoint[]) {
    const lengths = path.slice(1).map((p, i) => Math.hypot(p.x - path[i].x, p.y - path[i].y));
    const length = lengths.reduce((a, b) => a + b, 0);
    const endY = path[path.length - 1].y;
    // 直道的两端路缘完全相同，任意脚深的交集均为整段宽度。曲线路面仍逐点采样。
    const uniformEdges = profile.length === 2 && profile[0][1] === profile[1][1] && profile[0][2] === profile[1][2];

    function progressY(progress: number) {
        let left = progress;
        for (let i = 0; i < lengths.length; i++) {
            if (left <= lengths[i])
                return path[i].y + (path[i + 1].y - path[i].y) * left / lengths[i];
            left -= lengths[i];
        }
        return endY;
    }

    /** 取脚部纵深内的路缘交集，保证整只脚落在路面内。 */
    function roadFootprintBounds(y: number, footprint: EnemyKind | RoadFootprint) {
        const size = typeof footprint === "string" ? (ENEMIES[footprint].boss ? ROAD_MOVEMENT.boss : ROAD_MOVEMENT.ordinary) : footprint;
        const top = y - size.back, bottom = y + size.front;
        const first = profile[0][0], step = profile[1][0] - first;
        if (!Number.isFinite(y) || top < first || bottom > profile[profile.length - 1][0]) throw new Error("怪物足点超出道路采样范围");
        let left = profile[0][1], right = profile[0][2];
        if (!uniformEdges) {
            left = -Infinity;
            right = Infinity;
            const sample = (at: number) => {
                const i = Math.min(Math.floor((at - first) / step), profile.length - 2), a = profile[i], b = profile[i + 1], t = (at - a[0]) / step;
                left = Math.max(left, a[1] + (b[1] - a[1]) * t);
                right = Math.min(right, a[2] + (b[2] - a[2]) * t);
            };
            sample(top); sample(bottom);
            for (let at = first + (Math.floor((top - first) / step) + 1) * step; at < bottom; at += step) sample(at);
        }
        left += size.halfWidth; right -= size.halfWidth;
        if (left > right) throw new Error("路面不足以容纳足部：" + (typeof footprint === "string" ? footprint : y));
        return { left, right };
    }

    function pointAt(progress: number) {
        const y = progressY(progress);
        const { left, right } = roadFootprintBounds(y, { halfWidth: 0, back: 0, front: 0 });
        return { x: (left + right) / 2, y };
    }

    /** 战技目标只允许当前怪物经过的纵向土路。 */
    function onBattleRoad(at: RoadPoint): boolean {
        if (!Number.isFinite(at.x) || !Number.isFinite(at.y) || at.y < path[0].y || at.y > endY) return false;
        const { left, right } = roadFootprintBounds(at.y, { halfWidth: 0, back: 0, front: 0 });
        return at.x >= left && at.x <= right;
    }

    return { length, pads, profile, endY, progressY, pointAt, onBattleRoad, roadFootprintBounds };
}

// 旧夜保留旧的进度轴、脚点、索敌塔位和道具目标。
export const legacyRoad = buildRoad(PATH, ROAD_PROFILE, PADS);
export const springRoad = buildRoad(SPRING_PATH, SPRING_PROFILE, SPRING_PADS);
export type RoadVersion = typeof SPRING_ROAD_V2 | typeof STRAIGHT_ROAD_V1 | typeof STRAIGHT_ROAD_V2 | typeof STRAIGHT_ROAD_V3 | typeof STRAIGHT_ROAD_V4 | typeof STRAIGHT_ROAD_V5 | typeof STRAIGHT_ROAD_V6 | typeof STRAIGHT_ROAD_V7;
const straight = STRAIGHT_ROAD;
function buildStraightRoad(entryY: number, pads: readonly RoadPoint[]) {
    return buildRoad([{ x: straight.center, y: entryY }, { x: straight.center, y: straight.wallY }],
        [[entryY - ROAD_MOVEMENT.boss.back, straight.left, straight.right],
            [straight.wallY + ROAD_MOVEMENT.boss.front, straight.left, straight.right]], pads);
}
export const straightRoad = buildStraightRoad(straight.entryY, STRAIGHT_PADS);
export const expandedRoad = { ...straightRoad, pads: EXPANDED_PADS };
export const shoulderRoad = { ...expandedRoad, pads: SHOULDER_PADS };
export const spreadStraightRoad = buildStraightRoad(SPREAD_STRAIGHT_ENTRY_Y, SPREAD_STRAIGHT_PADS);
export const sixTowerRoad = { ...spreadStraightRoad, pads: SIX_TOWER_PADS };
export const centeredSixTowerRoad = { ...spreadStraightRoad, pads: CENTERED_SIX_TOWER_PADS };
export type BattleRoad = ReturnType<typeof buildRoad>;
export const { length: PATH_LENGTH, pointAt, onBattleRoad, roadFootprintBounds } = legacyRoad;
export function roadFor(version?: RoadVersion): BattleRoad {
    if (version === STRAIGHT_ROAD_V7) return centeredSixTowerRoad;
    if (version === STRAIGHT_ROAD_V6) return sixTowerRoad;
    if (version === STRAIGHT_ROAD_V5) return spreadStraightRoad;
    if (version === STRAIGHT_ROAD_V4) return shoulderRoad;
    if (version === STRAIGHT_ROAD_V3) return expandedRoad;
    if (version === STRAIGHT_ROAD_V1 || version === STRAIGHT_ROAD_V2) return straightRoad;
    return version === SPRING_ROAD_V2 ? springRoad : legacyRoad;
}

export function isSixTowerRoad(road: BattleRoad) { return road === sixTowerRoad || road === centeredSixTowerRoad; }
export function isExpandedRoad(road: BattleRoad) { return road === expandedRoad || road === shoulderRoad || road === spreadStraightRoad || isSixTowerRoad(road); }
export function isStraightRoad(road: BattleRoad) { return road === straightRoad || isExpandedRoad(road); }

/** 白天预览下一场开战。已开夜始终使用本夜快照。 */
export function usesExpandedDefense(state: Pick<GameState, "wave" | "night">) {
    return state.night ? isExpandedRoad(roadFor(state.night.roadVersion)) : isStraightNight(state.wave?.rhythm);
}

export function straightRoadLane(worldSeed: number, day: number, seq: number) {
    return appearanceSeed(straight.laneSeed, worldSeed, day, seq) / straight.seedSpan - .5;
}

/** 新入场单怪预采样一个固定横位，无需为路径或表现消耗业务随机数。 */
export function spreadRoadLane(seq: number) {
    const { formation, spread, laneStep } = ROAD_MOVEMENT;
    const group = Math.floor(seq / formation.size), count = spread.laneBands.length;
    const lead = appearanceSeed(spread.seedDomain, group) % count;
    const roll = appearanceSeed(spread.seedDomain, seq, group) % formation.sampleSize;
    const offset = spread.offsets[roll < spread.mainWeight ? 0 : 1 + Math.floor((roll - spread.mainWeight) / spread.otherWeight)];
    const jitter = ((seq * laneStep + .5) % 1 - .5) * spread.laneJitter;
    return spread.laneBands[(lead + offset + count) % count] + jitter;
}

function originalRoadLane(seq: number) {
    const { laneBands, laneStep, laneJitter, formation } = ROAD_MOVEMENT;
    const group = Math.floor(seq / formation.size);
    const leadLane = appearanceSeed(formation.seedDomain, group) % laneBands.length;
    const roll = appearanceSeed(formation.seedDomain, seq, group) % formation.sampleSize;
    const laneOffset = roll < formation.mainWeight ? 0 : roll < formation.mainWeight + formation.secondWeight ? 1 : 2;
    const laneIndex = (leadLane + laneOffset) % laneBands.length;
    const phase = (seq * laneStep + .5) % 1 - .5;
    return laneBands[laneIndex] + phase * laneJitter;
}

/** 渲染与战斗共用足点。没有预采样横位的旧夜继续按原三条带重演。 */
export function enemyPoint(enemy: { seq: number; kind: EnemyKind; progress: number; roadLane?: number; roadVersion?: RoadVersion }) {
    const road = roadFor(enemy.roadVersion);
    const y = road.progressY(enemy.progress), bounds = road.roadFootprintBounds(y, enemy.kind);
    if (isStraightRoad(road)) {
        const lane = enemy.roadLane!;
        return { x: (bounds.left + bounds.right) / 2 + (bounds.right - bounds.left) * lane, y };
    }
    const lane = enemy.roadLane ?? originalRoadLane(enemy.seq);
    const t = Math.max(0, (y - ROAD_MOVEMENT.gatherY) / (road.endY - ROAD_MOVEMENT.gatherY));
    const gather = t * t * (3 - 2 * t);
    const width = bounds.right - bounds.left + 2 * ROAD_MOVEMENT.shoulderAllowance;
    return { x: (bounds.left + bounds.right) / 2 + width * lane * (1 - gather), y };
}
