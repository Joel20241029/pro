import { centeredSixTowerRoad, isExpandedRoad, isSixTowerRoad, isStraightRoad, legacyRoad, spreadStraightRoad, springRoad, type BattleRoad } from "../game/BattleRoad";
import { STRAIGHT_ROAD } from "../config/StraightRoadConfig";
import { PADS, TowerKind } from "../game/GameConfig";
import { GameLayout } from "./GameLayout";
import { BATTLE_PERSPECTIVE } from "./BattleProjection";
import { WORLD_ART } from "./config/WorldArtConfig";
import { COMPACT_VILLAGE } from "./config/HudConfig";
import { PATROL } from "../config/PatrolConfig";
import { FACTORY_PROP, FACTORY_YARD, GARDEN, VILLAGE_GATE } from "./config/VillageSceneConfig";
import { GroundPoint, Footprint, TOWER_VIEW, TOWER_SCREEN_LAYOUTS, VILLAGE_PROPS, STRAIGHT_TOWER_PROPS, LANDSCAPE_FOOTPRINTS, BAKED_TREE_FOOTPRINTS, MOTION, CAMP_STOPS, VILLAGE_STOPS } from "./config/VillageSceneConfig";
export { GroundPoint, Footprint, VillageProp, TOWER_VIEW, VILLAGE_PROPS, LANDSCAPE_FOOTPRINTS, MOTION, CAMP_STOPS, WEDDING, VILLAGE_STOPS } from "./config/VillageSceneConfig";
export function towerLaunch(index: number, _kind: TowerKind, pads: readonly GroundPoint[] = PADS): GroundPoint {
    const pad = pads[index], at = TOWER_VIEW.muzzle, scale = TOWER_VIEW.size / TOWER_VIEW.canvas;
    const facing = pad.x < STRAIGHT_ROAD.center ? 1 : -1;
    return { x: pad.x + (at.x - TOWER_VIEW.canvas / 2) * scale * facing, y: pad.y + TOWER_VIEW.top + at.y * scale };
}
/** 工厂门槛和导航共用画面脚点，屋顶和菜圃按门内净高安排。 */
export function layoutVillage(layout: GameLayout, road: BattleRoad = legacyRoad) {
    const point = (p: GroundPoint): GroundPoint => ({ x: p.x, y: layout.worldY(p.y) });
    const battleHeight = layout.gateY - layout.mapTop;
    const authored = TOWER_SCREEN_LAYOUTS.reduce((best, candidate) =>
        Math.abs(candidate.height - battleHeight) < Math.abs(best.height - battleHeight) ? candidate : best);
    const sixTowers = isSixTowerRoad(road);
    const revised = road === springRoad, straight = isStraightRoad(road), expanded = isExpandedRoad(road), spreadRows = road === spreadStraightRoad || sixTowers;
    const straightRowGap = straight ? layout.worldY(road.pads[2].y) - layout.worldY(road.pads[0].y) : 0;
    const labels = TOWER_VIEW.straightLabels, reserve = TOWER_VIEW.spreadLabelClearance;
    const straightLabelTopGap = spreadRows ? reserve.footGap : labels.topGap;
    const rowGap = spreadRows ? reserve.nextTowerGap : labels.rowGap;
    const towerRise = spreadRows ? reserve.maximumRise : TOWER_VIEW.size;
    const compactLabelsAt = (gap: number) => spreadRows
        ? gap - straightLabelTopGap - rowGap - labels.normalHeight < towerRise * reserve.scaleForTwoLines
        : gap < labels.compactRowGap;
    let compactTowerLabels = straight && compactLabelsAt(straightRowGap);
    let straightLabelHeight = compactTowerLabels ? labels.compactHeight : labels.normalHeight;
    let towerScaleLimit = authored.scale;
    if (sixTowers) {
        const oldGap = point(spreadStraightRoad.pads[2]).y - point(spreadStraightRoad.pads[0]).y;
        const oldLabelHeight = compactLabelsAt(oldGap) ? labels.compactHeight : labels.normalHeight;
        const oldScale = Math.min(authored.scale, (oldGap - oldLabelHeight - straightLabelTopGap - rowGap) / towerRise);
        towerScaleLimit = oldScale * TOWER_VIEW.sixTowerScale;
    }
    const rowScale = (straightRowGap - straightLabelHeight - straightLabelTopGap - rowGap) / towerRise;
    const topScale = sixTowers ? (point(road.pads[0]).y - layout.mapTop - TOWER_VIEW.hudEdgePadding) / TOWER_VIEW.hudClearance : towerScaleLimit;
    let towerScale = straight ? Math.min(towerScaleLimit, rowScale, topScale) : authored.scale;
    const footShift = TOWER_VIEW.top + TOWER_VIEW.size * 15 / 16;
    let sixTowerRows: readonly number[] | undefined;
    if (sixTowers) {
        const centered = road === centeredSixTowerRoad;
        const preferred = towerScale * TOWER_VIEW.sixTowerDisplayBoost *
            (centered ? TOWER_VIEW.centeredRows.scale * (layout.battlePerspective ? COMPACT_VILLAGE.towerBoost : 1) : 1);
        const sign = WORLD_ART.friendshipSign;
        const lowerClearance = centered ? sign.height + sign.fenceGap + sign.captionGap : TOWER_VIEW.sixTowerGateCaptionGap;
        const rowFactors = centered ? BATTLE_PERSPECTIVE.towerFactors : [1, 1, 1];
        const headroom = rowFactors[0] * TOWER_VIEW.hudClearance;
        const middleRise = rowFactors[1] * towerRise, lastRise = rowFactors[2] * towerRise;
        const hudGap = TOWER_VIEW.hudEdgePadding + (centered ? TOWER_VIEW.centeredRows.topHudGap : 0);
        const fixedSpace = hudGap + labels.normalHeight + straightLabelTopGap + lowerClearance;
        const scaleFor = (labelHeight: number) => (battleHeight - fixedSpace - 2 * (labelHeight + straightLabelTopGap + rowGap)) /
            (headroom + footShift + middleRise + lastRise);
        if (!centered && preferred > scaleFor(straightLabelHeight)) {
            compactTowerLabels = true;
            straightLabelHeight = labels.compactHeight;
        }
        towerScale = Math.min(preferred, scaleFor(straightLabelHeight));
        const minY = layout.mapTop + hudGap + towerScale * headroom;
        const maxY = layout.gateY - fixedSpace + hudGap - towerScale * footShift;
        const captionSpace = straightLabelHeight + straightLabelTopGap + rowGap;
        const middleGap = middleRise * towerScale + captionSpace, lastGap = lastRise * towerScale + captionSpace;
        const lift = centered ? TOWER_VIEW.centeredRows.lift : [0, 0, 0];
        const first = Math.max(minY, Math.min(point(road.pads[0]).y - lift[0], maxY - middleGap - lastGap));
        const middle = Math.max(first + middleGap, Math.min(point(road.pads[2]).y - lift[1], maxY - lastGap));
        const last = Math.max(middle + lastGap, Math.min(point(road.pads[4]).y - lift[2], maxY));
        const ratio = TOWER_VIEW.centeredRows.farGapRatio;
        const depthMiddle = first + (last - first) * ratio / (1 + ratio);
        sixTowerRows = [first, centered ? Math.max(first + middleGap, Math.min(depthMiddle, last - lastGap)) : middle, last];
    }
    const towerFootOffset = footShift * towerScale;
    const roadEdge = (y: number, onLeft: boolean) => {
        const foot = y + towerFootOffset;
        const top = layout.referenceY(foot - TOWER_VIEW.footprintDepth);
        const bottom = layout.referenceY(foot);
        const samples = road.profile.filter(([row], i) =>
            (i === 0 || road.profile[i - 1][0] <= bottom) &&
            (i === road.profile.length - 1 || road.profile[i + 1][0] >= top));
        return onLeft ? Math.min(...samples.map(([, left]) => left)) : Math.max(...samples.map(([, , right]) => right));
    };
    const perspective = layout.battlePerspective && road === centeredSixTowerRoad;
    const pads = straight ? road.pads.map((p, index) => {
        const row = Math.floor(index / 2);
        const left = BATTLE_PERSPECTIVE.leftColumns[row];
        const x = perspective ? (p.x < STRAIGHT_ROAD.center ? left : STRAIGHT_ROAD.center * 2 - left) : p.x;
        return sixTowerRows ? { x, y: sixTowerRows[row] } : point(p);
    }) : revised
        ? road.pads.map((p, i) => point(i === road.pads.length - 1 ? { x: p.x, y: TOWER_VIEW.springSixthDisplayY } : p)) : authored.points.map(([baseX, refY], index) => {
        const minY = layout.mapTop + TOWER_VIEW.hudClearance * towerScale + TOWER_VIEW.hudEdgePadding;
        const y = Math.max(layout.worldY(refY), minY);
        const onLeft = TOWER_VIEW.facing[index] > 0;
        const clearance = index === 0 ? TOWER_VIEW.upperLeftRoadClearance
            : index === 1 ? TOWER_VIEW.upperRightRoadClearance
            : index === 4 ? TOWER_VIEW.lowerRightRoadClearance
            : index === 5 ? TOWER_VIEW.lowerLeftSixthClearance
            : index === 2 && authored === TOWER_SCREEN_LAYOUTS[0] ? TOWER_VIEW.compactLowerLeftRoadClearance
            : TOWER_VIEW.roadClearance;
        const edgeGap = TOWER_VIEW.footprintWidth / 2 + clearance;
        const edge = roadEdge(y, onLeft);
        const x = onLeft ? Math.min(baseX, edge - edgeGap) : Math.max(baseX, edge + edgeGap);
        if (index === 3 || index === 4) {
            const liftedY = Math.max(layout.worldY(refY - authored.rightTowerLift[index - 3]), minY);
            return { x: x + roadEdge(liftedY, onLeft) - edge, y: liftedY };
        }
        return { x, y };
    });
    const towerScales = pads.map((_, i) => towerScale * (perspective ? BATTLE_PERSPECTIVE.towerFactors[Math.floor(i / 2)] : 1));
    const gateFoot = layout.worldY(VILLAGE_GATE.y);
    const bounds = { ...MOTION.bounds, top: layout.worldY(MOTION.bounds.top), bottom: layout.footerTop - 14 };
    const legacyBooth = point(PATROL.spin.house);
    const yardHeight = layout.footerTop - gateFoot;
    const f = FACTORY_YARD, short = yardHeight < f.shortHeight;
    const factoryHeight = short ? f.lowHeight : f.height;
    const factoryScale = Math.min((short ? f.shortWidth : f.maxWidth) / f.width,
        (yardHeight - f.frontGap - 4) / factoryHeight);
    const factoryWidth = factoryScale * f.width, factoryFoot = layout.footerTop - f.frontGap;
    const sourceProps = straight ? [...VILLAGE_PROPS, ...STRAIGHT_TOWER_PROPS] : VILLAGE_PROPS;
    const props = sourceProps.filter(p => !p.id.startsWith("tower:") || pads[Number(p.id.split(":")[1])]).map(p => {
        if (p.id === FACTORY_PROP) {
            const x = f.right - factoryWidth / 2, y = factoryFoot;
            return { ...p, frame: short ? f.lowFrame : p.frame, x, y, displayX: x,
                visualScale: factoryScale, displayScale: factoryScale,
                footprint: { left: f.right - factoryWidth + 6, right: f.right - 6, top: y - 30, bottom: y } };
        }
        const tower = p.id.startsWith("tower:") ? Number(p.id.split(":")[1]) : -1;
        const at = tower < 0 ? point(p) : { x: pads[tower].x, y: pads[tower].y + towerFootOffset };
        const visualScale = perspective && tower >= 0 ? towerScales[tower] : 1;
        return { ...p, ...at, visualScale, displayScale: visualScale, displayX: at.x,
            footprint: p.footprint ? {
                left: at.x + (p.footprint.left - p.x) * visualScale,
                right: at.x + (p.footprint.right - p.x) * visualScale,
                top: at.y + (p.footprint.top - p.y) * visualScale,
                bottom: at.y + p.footprint.bottom - p.y
            } : null };
    });
    const { peach, patch } = GARDEN;
    const peachScale = Math.min(peach.maxWidth / peach.width, (yardHeight - 10) / peach.height);
    // 较矮的村庄把菜圃移到左坡上方，给天窗、风扇和厂房旁的提示留空。
    const roofSpace = factoryFoot - factoryHeight * factoryScale - gateFoot;
    const sidePatch = roofSpace < 58;
    const patchScale = sidePatch ? .28 : Math.min(.45, (roofSpace - 9) / patch.height);
    const yardDecor = [
        { id: "yard:peach", frame: peach.frame, width: peach.width, displayScale: peachScale,
            x: peach.width * peachScale / 2, y: gateFoot + 6 + peach.height * peachScale },
        { id: "yard:patch", frame: patch.frame, width: patch.width, displayScale: patchScale,
            x: sidePatch ? f.right - factoryWidth - 11 : 625, y: gateFoot + 3 + patch.height * patchScale }
    ];
    const campCenter = { x: 360, y: 964 };
    const campOrder = CAMP_STOPS.map((_, i) => i).sort((a, b) => distance(CAMP_STOPS[a], campCenter) - distance(CAMP_STOPS[b], campCenter));
    const lawn = (p: GroundPoint) => ({ x: GARDEN.pathLeft + (p.x - 244) * (GARDEN.pathRight - GARDEN.pathLeft) / (472 - 244),
        y: Math.min(bounds.bottom, layout.worldY(p.y)) });
    const camp = campOrder.map(i => lawn(CAMP_STOPS[i]));
    const nightCamp = campOrder.map(i => {
        const at = VILLAGE_STOPS.nightRest[i];
        return { x: at.x, y: Math.min(bounds.bottom, layout.worldY(at.y)) };
    });
    const factory = props.find(p => p.id === FACTORY_PROP)!;
    const stops = {
        residenceDoor: VILLAGE_STOPS.residenceDoor.map(point),
        outings: VILLAGE_STOPS.outings.map(point), homes: VILLAGE_STOPS.homes.map(point),
        factoryDoor: [{ x: factory.x + f.doorOffsetX * factoryScale, y: factory.y + f.doorClearance }],
        rest: camp, nightRest: nightCamp, waiting: VILLAGE_STOPS.waiting.map(point),
        wedding: VILLAGE_STOPS.wedding.map(point),
        towers: pads.map(p => ({
            x: Math.max(LANDSCAPE_FOOTPRINTS[0].right + MOTION.clearance + MOTION.cornerGap, Math.min(p.x, LANDSCAPE_FOOTPRINTS[1].left - MOTION.clearance - MOTION.cornerGap)),
            y: Math.min(p.y + 54, layout.gateY - 27)
        }))
    };
    const landscape = LANDSCAPE_FOOTPRINTS.map((r, i) => ({ ...r,
        top: i < 2 ? layout.worldY(r.top) : layout.gateY - (830 - r.top), bottom: layout.worldY(r.bottom)
    }));
    // 补齐屋后禁行区，导航自然绕过左墙角再沿门前走，草地阴影仍只按窄墙基绘制。
    landscape.push({ left: f.right - factoryWidth - 8, right: 720, top: gateFoot, bottom: factoryFoot });
    for (const r of straight ? [] : BAKED_TREE_FOOTPRINTS) {
        const bottom = layout.worldY(r.bottom);
        landscape.push({ ...r, top: bottom - (r.bottom - r.top), bottom });
    }
    const towerFacing = pads.map((pad, i) => straight ? pad.x < STRAIGHT_ROAD.center ? 1 : -1 : TOWER_VIEW.facing[i]);
    return { props, yardDecor, legacyBooth, pads, stops, landscape, bounds, towerScale, towerScales, towerFootOffset, towerFacing, revised, straight, expanded, spreadRows, perspective,
        compactTowerLabels, straightLabelHeight, straightLabelTopGap, labelsBelowLastRow: road === centeredSixTowerRoad };
}
export interface DepthKey {
    id: string;
    y: number;
}
/** 同一逻辑足底用类型前缀+稳定 ID 打破平局；动画帧、精灵池下标、镜像不参与排序。 */
export function compareDepth(a: DepthKey, b: DepthKey): number {
    return a.y - b.y || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0);
}
export function distance(a: GroundPoint, b: GroundPoint): number { return Math.hypot(b.x - a.x, b.y - a.y); }
/** 固定小地图的可见性图：只在改变目的地时寻路，障碍角点及静态边一次构建，最多 20 名行人复用。 */
export class VillageNavigation {
    readonly obstacles: Footprint[];
    private corners: GroundPoint[] = [];
    private readonly gate?: GroundPoint;
    private edges: {
        to: number;
        cost: number;
    }[][] = [];
    constructor(props = VILLAGE_PROPS, landscape = [...LANDSCAPE_FOOTPRINTS, ...BAKED_TREE_FOOTPRINTS], readonly bounds: Footprint = MOTION.bounds) {
        const gate = props.find(p => p.id === VILLAGE_GATE.id);
        if (gate) this.gate = { x: gate.x, y: gate.y };
        // 可开合的双扇门可穿行。门柱已计入两侧城墙的碰撞块。
        this.obstacles = [...props.filter(p => p.footprint && p.id !== "building:gate").map(p => p.footprint!), ...landscape].map(r => ({
            left: r.left - MOTION.clearance, top: r.top - MOTION.clearance,
            right: r.right + MOTION.clearance, bottom: r.bottom + MOTION.clearance
        }));
        for (const r of this.obstacles) {
            const gap = MOTION.cornerGap;
            for (const p of [{ x: r.left - gap, y: r.top - gap }, { x: r.right + gap, y: r.top - gap }, { x: r.left - gap, y: r.bottom + gap }, { x: r.right + gap, y: r.bottom + gap }]) {
                if (this.walkable(p))
                    this.corners.push(p);
            }
        }
        this.edges = this.corners.map((): {
            to: number;
            cost: number;
        }[] => []);
        for (let i = 0; i < this.corners.length; i++)
            for (let j = i + 1; j < this.corners.length; j++) {
                if (!this.clear(this.corners[i], this.corners[j]))
                    continue;
                const cost = distance(this.corners[i], this.corners[j]);
                this.edges[i].push({ to: j, cost });
                this.edges[j].push({ to: i, cost });
            }
    }
    walkable(p: GroundPoint): boolean {
        const b = this.bounds;
        return p.x >= b.left && p.x <= b.right && p.y >= b.top && p.y <= b.bottom &&
            !this.obstacles.some(r => p.x >= r.left && p.x <= r.right && p.y >= r.top && p.y <= r.bottom);
    }
    /** 仅窗口重排使用：行人映射后若与新底座相交，移到最近的可行走边缘，不改变业务或目的地。 */
    relocate(p: GroundPoint): GroundPoint {
        const b = this.bounds, at = { x: Math.max(b.left, Math.min(b.right, p.x)), y: Math.max(b.top, Math.min(b.bottom, p.y)) };
        if (this.walkable(at))
            return at;
        const candidates = this.corners.slice();
        for (const r of this.obstacles) {
            candidates.push({ x: r.left - MOTION.cornerGap, y: at.y }, { x: r.right + MOTION.cornerGap, y: at.y }, { x: at.x, y: r.top - MOTION.cornerGap }, { x: at.x, y: r.bottom + MOTION.cornerGap });
        }
        const nearest = candidates.filter(q => this.walkable(q)).sort((a, c) => distance(at, a) - distance(at, c))[0];
        if (!nearest)
            throw new Error("窗口重排后没有可行走位置");
        return { ...nearest };
    }
    clear(a: GroundPoint, b: GroundPoint): boolean {
        if (!this.walkable(a) || !this.walkable(b))
            return false;
        // 线段与轴对齐矩形的 slab 相交，拐角也视为占地，避免靠采样漏掉窄墙。
        for (const r of this.obstacles) {
            let enter = 0, leave = 1;
            for (const [start, delta, low, high] of [[a.x, b.x - a.x, r.left, r.right], [a.y, b.y - a.y, r.top, r.bottom]]) {
                if (delta === 0) {
                    if (start < low || start > high) {
                        enter = 2;
                        break;
                    }
                }
                else {
                    const t1 = (low - start) / delta, t2 = (high - start) / delta;
                    enter = Math.max(enter, Math.min(t1, t2));
                    leave = Math.min(leave, Math.max(t1, t2));
                }
            }
            if (enter <= leave)
                return false;
        }
        return true;
    }
    route(start: GroundPoint, goal: GroundPoint): GroundPoint[] {
        if (!this.walkable(start) || !this.walkable(goal))
            throw new Error("村民站点落入建筑占地，请检查地图配置");
        // 穿墙时取门洞中心为必经点，避免最短路径贴着门柱走。分段后一端就在门心。
        const gate = this.gate;
        if (gate && (start.y - gate.y) * (goal.y - gate.y) < 0)
            return this.route(start, gate).concat(this.route(gate, goal));
        if (this.clear(start, goal))
            return [{ ...goal }];
        const n = this.corners.length, points = [...this.corners, start, goal];
        const edges = this.edges.map(e => e.slice());
        edges.push([], []);
        for (const end of [n, n + 1])
            for (let i = 0; i < n; i++) {
                if (!this.clear(points[end], points[i]))
                    continue;
                const cost = distance(points[end], points[i]);
                edges[end].push({ to: i, cost });
                edges[i].push({ to: end, cost });
            }
        const costs = points.map(() => Infinity), previous = points.map(() => -1), visited = new Set<number>();
        costs[n] = 0;
        while (visited.size < points.length) {
            let current = -1;
            for (let i = 0; i < points.length; i++)
                if (!visited.has(i) && (current < 0 || costs[i] < costs[current]))
                    current = i;
            if (current < 0 || !Number.isFinite(costs[current]))
                break;
            if (current === n + 1) {
                const route: GroundPoint[] = [];
                for (let at = current; at !== n; at = previous[at])
                    route.unshift({ ...points[at] });
                return route;
            }
            visited.add(current);
            for (const e of edges[current])
                if (costs[current] + e.cost < costs[e.to]) {
                    costs[e.to] = costs[current] + e.cost;
                    previous[e.to] = current;
                }
        }
        throw new Error("村民目标不可达，请检查地图通路");
    }
}
