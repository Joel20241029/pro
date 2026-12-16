import { HERO } from "../config/HeroConfig";
import { MENGZHAOYI_SITE as SITE, MENGZHAOYI_TOTEM as TOTEM } from "../config/MengzhaoyiHeroConfig";
import type { BattleRoad, RoadPoint } from "./BattleRoad";

export type TotemOccupant = { at: RoadPoint; large: boolean };
const distance = (a: RoadPoint, b: RoadPoint) => Math.hypot(a.x - b.x, a.y - b.y);
const foot = { halfWidth: HERO.roadEdgeInset, back: 0, front: 0 };

export function findTotemSite(road: BattleRoad, origin: RoadPoint, side: number, occupants: readonly TotemOccupant[], deepSlant: boolean) {
    const { side: step, wideSide, edgeSide, slantX, slantY, sideRise, front, back, margin, clearance } = SITE;
    const offsets: [number, number][] = [[step, 0], [wideSide, 0], [step, -sideRise], [step, sideRise], [edgeSide, 0],
        [slantX, -slantY], [slantX, slantY], [0, front], [0, -back]];
    if (deepSlant) {
        // 净宽取最小横向距离，纵深取效果半径内可用的最大整数距离，给召唤队形留出斜向空地。
        const depth = Math.floor(Math.sqrt(TOTEM.radius ** 2 - clearance.lateral ** 2));
        offsets.push([clearance.lateral, -depth], [clearance.lateral, depth]);
    }
    for (const [dx, dy] of offsets) {
        for (const sign of dx ? [side, -side] : [1]) {
            const at = { x: origin.x + dx * sign, y: origin.y + dy };
            if (at.y < road.progressY(0) + margin || at.y > road.endY - margin) continue;
            const bounds = road.roadFootprintBounds(at.y, foot);
            if (at.x < bounds.left || at.x > bounds.right) continue;
            if (occupants.every(({ at: actor, large }) =>
                Math.abs(at.x - actor.x) >= (large ? clearance.largeLateral : clearance.lateral) ||
                at.y - actor.y >= clearance.behind || actor.y - at.y >= (large ? clearance.largeAhead : clearance.ahead)))
                return at;
        }
    }
}

function normalized(point: RoadPoint, center: RoadPoint) {
    return { x: (point.x - center.x) / SITE.ground.halfWidth, y: (point.y - center.y) / SITE.ground.halfDepth };
}

export function crossesTotem(from: RoadPoint, to: RoadPoint, center: RoadPoint) {
    const a = normalized(from, center), b = normalized(to, center);
    const dx = b.x - a.x, dy = b.y - a.y, square = dx * dx + dy * dy;
    const t = square > 0 ? Math.max(0, Math.min(1, -(a.x * dx + a.y * dy) / square)) : 0;
    return Math.hypot(a.x + dx * t, a.y + dy * t) < 1;
}

export function nextTotemWaypoint(road: BattleRoad, from: RoadPoint, goal: RoadPoint, center: RoadPoint) {
    if (!crossesTotem(from, goal, center)) return goal;
    return totemDetour(road, from, goal, center).waypoint;
}

/** 已确认直线路径穿过图腾时，寻路和出手预判共用同一条绕行路线。 */
export function totemDetour(road: BattleRoad, from: RoadPoint, goal: RoadPoint, center: RoadPoint) {
    const { halfWidth, halfDepth, orbit, sides } = SITE.ground;
    const vertices: RoadPoint[] = [];
    for (let i = 0; i < sides; i++) {
        const theta = i * Math.PI * 2 / sides;
        const at = { x: center.x + halfWidth * orbit * Math.cos(theta), y: center.y + halfDepth * orbit * Math.sin(theta) };
        if (!road.onBattleRoad(at)) continue;
        const bounds = road.roadFootprintBounds(at.y, foot);
        if (at.x >= bounds.left && at.x <= bounds.right) vertices.push(at);
    }
    if (crossesTotem(from, from, center)) {
        const waypoint = vertices.sort((a, b) => distance(from, a) - distance(from, b) || distance(a, goal) - distance(b, goal))[0] ?? from;
        return { waypoint, length: distance(from, waypoint) + distance(waypoint, goal) };
    }
    if (crossesTotem(goal, goal, center))
        goal = vertices.sort((a, b) => distance(a, goal) - distance(b, goal) || distance(from, a) - distance(from, b))[0] ?? from;
    if (!crossesTotem(from, goal, center)) return { waypoint: goal, length: distance(from, goal) };

    // 只有一个固定障碍。在可走的边缘点上找最短绕行，把第一个拐点交给已有移动执行器。
    const points = [from, goal, ...vertices], costs = points.map(() => Infinity), first: RoadPoint[] = [];
    const visited = new Set<number>();
    costs[0] = 0;
    for (let iteration = 0; iteration < points.length; iteration++) {
        let current = -1;
        for (let i = 0; i < points.length; i++)
            if (!visited.has(i) && (current < 0 || costs[i] < costs[current])) current = i;
        if (current < 0 || !Number.isFinite(costs[current])) break;
        if (current === 1) return { waypoint: first[current], length: costs[current] };
        visited.add(current);
        for (let i = 1; i < points.length; i++) {
            if (visited.has(i) || crossesTotem(points[current], points[i], center)) continue;
            const cost = costs[current] + distance(points[current], points[i]);
            if (cost < costs[i]) {
                costs[i] = cost;
                first[i] = current === 0 ? points[i] : first[current];
            }
        }
    }
    return { waypoint: from, length: Infinity };
}
