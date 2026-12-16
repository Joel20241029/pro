import { SPREAD_STRAIGHT_ENTRY_Y, STRAIGHT_ROAD } from "../config/StraightRoadConfig";
import type { RoadPoint } from "../game/BattleRoad";
import type { GameLayout } from "./GameLayout";
import { LAYOUT } from "./config/HudConfig";

/** 六塔村庄昼夜共用的远近关系。宽度为逻辑像素，倍率乘在现有正立画幅上。 */
export const BATTLE_PERSPECTIVE = {
    farWidth: 180, nearWidth: 316,
    farActor: .82, nearActor: 1.10,
    towerFactors: [.77, .93, 1.10], leftColumns: [203, 181, 157],
    /** 墙后恢复原村道，使用地图坐标以免随短屏变化。 */
    villageBlendEnd: 900,
    terrainSlices: 16
} as const;

const { left, right, center, wallY } = STRAIGHT_ROAD;
const originalHalf = (right - left) / 2;
const blend = (from: number, to: number, t: number) => from + (to - from) * t;
const depth = (y: number) => Math.max(0, Math.min(1, (y - SPREAD_STRAIGHT_ENTRY_Y) / (wallY - SPREAD_STRAIGHT_ENTRY_Y)));
const villageBlend = (y: number) => Math.max(0, Math.min(1, (y - LAYOUT.referenceGate) / (BATTLE_PERSPECTIVE.villageBlendEnd - LAYOUT.referenceGate)));

/** 六塔土路的画面分段。沿入口到触门线的进深向外放宽两岸，既形成浅弯，又让原行军带落在土路内。 */
const TERRAIN_SHOULDERS = [
    { at: 0, left: 0, right: 0 },
    { at: .16, left: -20, right: 0 },
    { at: .43, left: 0, right: 35 },
    { at: .65, left: -15, right: 12 },
    { at: .83, left: -24, right: 24 },
    { at: .94, left: -18, right: 18 },
    // 最后一排至门前维持近景开口，进门才与墙脚贴合，不能在下排塔前提前收窄。
    { at: 1, left: 0, right: 0 },
] as const;
/** 原图中远离路沿的植被列。只在路肩与这两列之间分摊位移，外侧景物沿用原投影。 */
const TERRAIN_GRASS_ANCHORS = [160, LAYOUT.width - 160] as const;

function roadHalf(y: number) {
    const half = blend(BATTLE_PERSPECTIVE.farWidth, BATTLE_PERSPECTIVE.nearWidth, depth(y)) / 2;
    return blend(half, originalHalf, villageBlend(y));
}

/** 路心与屏幕左右边缘固定。道路和两侧草地各自线性换算，保持连续并能精确反算。 */
function mapX(x: number, sourceHalf: number, targetHalf: number) {
    const offset = x - center, distance = Math.abs(offset);
    const projected = distance <= sourceHalf ? distance * targetHalf / sourceHalf
        : targetHalf + (distance - sourceHalf) * (center - targetHalf) / (center - sourceHalf);
    return center + Math.sign(offset) * projected;
}

export function battleScreenX(layout: GameLayout, x: number, y: number) {
    return layout.battlePerspective ? mapX(x, originalHalf, roadHalf(y)) : x;
}

export function projectBattlePoint(layout: GameLayout, point: RoadPoint): RoadPoint {
    return { x: battleScreenX(layout, point.x, point.y), y: layout.worldY(point.y) };
}

export function unprojectBattlePoint(layout: GameLayout, point: RoadPoint): RoadPoint {
    const y = layout.referenceY(point.y);
    return { x: layout.battlePerspective ? mapX(point.x, roadHalf(y), originalHalf) : point.x, y };
}

/** 脚底确定大小，飞起、击飞和镜像在各精灵原本的局部变换内继续叠加。 */
export function battleActorScale(layout: GameLayout, y: number) {
    if (!layout.battlePerspective) return 1;
    return blend(blend(BATTLE_PERSPECTIVE.farActor, BATTLE_PERSPECTIVE.nearActor, depth(y)), 1, villageBlend(y));
}

/** 半径保留结算值，只把中心投影到屏幕；断边与倒数弧不能再跟随道路或城墙拉伸。 */
export function battleCircleArc(layout: GameLayout, at: RoadPoint, radius: number, segments: number, start: number, sweep: number) {
    const center = projectBattlePoint(layout, at);
    const points: number[] = [];
    for (let i = 0; i <= segments; i++) {
        const angle = start + sweep * i / segments;
        points.push(center.x + radius * Math.cos(angle), center.y + radius * Math.sin(angle));
    }
    return points;
}

/** 整圈与分段弧采用相同的中心和等比半径，角色的远近倍率不参与。 */
export function drawBattleCircle(graphics: Laya.Graphics, layout: GameLayout, at: RoadPoint, radius: number,
    fill: string | null, line: string, width: number) {
    const { x, y } = projectBattlePoint(layout, at);
    graphics.drawCircle(x, y, radius, fill, line, width);
}

/** 原地表按透视投影，再调整六塔土路的画面路肩。村内、城门接缝和动态物件沿用原投影。 */
export function drawBattleGround(graphics: Laya.Graphics, layout: GameLayout, texture: Laya.Texture,
    y0: number, y1: number, v0: number, v1: number, tint: string) {
    if (y1 <= y0) return;
    const { width } = LAYOUT, { uv } = texture;
    if (!layout.battlePerspective) {
        graphics.drawTexture(texture, 0, y0, width, y1 - y0, null, 1, tint, null,
            [uv[0], v0, uv[2], v0, uv[4], v1, uv[6], v1]);
        return;
    }
    const [leftGrass, rightGrass] = TERRAIN_GRASS_ANCHORS;
    const edges = [0, leftGrass, left, right, rightGrass, width], columns = edges.length;
    const vertices: number[] = [], uvs: number[] = [], indices: number[] = [];
    const slices = BATTLE_PERSPECTIVE.terrainSlices;
    const shoulderRows = TERRAIN_SHOULDERS.map(({ at }) => blend(SPREAD_STRAIGHT_ENTRY_Y, wallY, at));
    const breaks = [...shoulderRows, wallY, BATTLE_PERSPECTIVE.villageBlendEnd]
        .map(y => layout.worldY(y)).filter(y => y > y0 && y < y1);
    const rows = [...new Set([...Array.from({ length: slices + 1 }, (_, i) => blend(y0, y1, i / slices)), ...breaks])]
        .sort((a, b) => a - b);
    for (const [row, y] of rows.entries()) {
        const t = (y - y0) / (y1 - y0), referenceY = layout.referenceY(y);
        // 只改变土路纵向纹理采样。远处石子更密、近处更疏，首尾采样保持原接缝。
        const textureT = y0 === layout.mapTop && y1 === layout.gateY ? t + .1 * t * (1 - t) : t;
        const progress = depth(referenceY);
        const next = TERRAIN_SHOULDERS.findIndex(point => point.at > progress);
        let leftEdge = 0, rightEdge = 0;
        if (next > 0) {
            const from = TERRAIN_SHOULDERS[next - 1], to = TERRAIN_SHOULDERS[next];
            const p = (progress - from.at) / (to.at - from.at), eased = p * p * (3 - 2 * p);
            leftEdge = blend(from.left, to.left, eased);
            rightEdge = blend(from.right, to.right, eased);
        }
        for (let column = 0; column < columns; column++) {
            const x = edges[column];
            const offset = x === left ? leftEdge : x === right ? rightEdge : 0;
            vertices.push(battleScreenX(layout, x, referenceY) + offset, y);
            uvs.push(blend(uv[0], uv[2], x / width), blend(v0, v1, textureT));
            if (row < rows.length - 1 && column < columns - 1) {
                const i = row * columns + column;
                indices.push(i, i + 1, i + columns + 1, i, i + columns + 1, i + columns);
            }
        }
    }
    graphics.drawTriangles(texture, 0, 0, new Float32Array(vertices), new Float32Array(uvs), new Uint16Array(indices), null, 1, tint);
}
