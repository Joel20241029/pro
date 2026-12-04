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

/** 将逻辑判定圆映射到地表，包含跨道路边缘、墙面分段和倒计时弧线的情况。 */
export function battleRangePoints(layout: GameLayout, at: RoadPoint, radius: number, segments: number,
    start = 0, sweep = Math.PI * 2) {
    const points: number[] = [];
    for (let i = 0; i <= segments; i++) {
        const angle = start + sweep * i / segments;
        const point = projectBattlePoint(layout, { x: at.x + radius * Math.cos(angle), y: at.y + radius * Math.sin(angle) });
        points.push(point.x, point.y);
    }
    return points;
}

/** 范围圈用 48 段描边；旧地图保留原椭圆。 */
const RANGE_SEGMENTS = 48;
export function drawBattleRange(graphics: Laya.Graphics, layout: GameLayout, at: RoadPoint, radius: number,
    fill: string | null, line: string, width: number, legacyCenter = false) {
    if (!layout.battlePerspective) {
        const top = layout.worldY(at.y - radius), bottom = layout.worldY(at.y + radius);
        graphics.drawEllipse(at.x, legacyCenter ? layout.worldY(at.y) : (top + bottom) / 2,
            radius, (bottom - top) / 2, fill, line, width);
        return;
    }
    const points = battleRangePoints(layout, at, radius, RANGE_SEGMENTS);
    if (fill) graphics.drawPoly(0, 0, points.slice(0, -2), fill, line, width);
    else graphics.drawLines(0, 0, points, line, width);
}

/** 原地表按同一横向映射投影。先在道路边缘切开，再沿纵向分段以贴合墙后过渡。 */
export function drawBattleGround(graphics: Laya.Graphics, layout: GameLayout, texture: Laya.Texture,
    y0: number, y1: number, v0: number, v1: number, tint: string) {
    if (y1 <= y0) return;
    const { width } = LAYOUT, { uv } = texture;
    if (!layout.battlePerspective) {
        graphics.drawTexture(texture, 0, y0, width, y1 - y0, null, 1, tint, null,
            [uv[0], v0, uv[2], v0, uv[4], v1, uv[6], v1]);
        return;
    }
    const edges = [0, left, right, width], columns = edges.length;
    const vertices: number[] = [], uvs: number[] = [], indices: number[] = [];
    const slices = BATTLE_PERSPECTIVE.terrainSlices;
    const breaks = [SPREAD_STRAIGHT_ENTRY_Y, wallY, BATTLE_PERSPECTIVE.villageBlendEnd]
        .map(y => layout.worldY(y)).filter(y => y > y0 && y < y1);
    const rows = [...new Set([...Array.from({ length: slices + 1 }, (_, i) => blend(y0, y1, i / slices)), ...breaks])]
        .sort((a, b) => a - b);
    for (const [row, y] of rows.entries()) {
        const t = (y - y0) / (y1 - y0), referenceY = layout.referenceY(y);
        for (let column = 0; column < columns; column++) {
            vertices.push(battleScreenX(layout, edges[column], referenceY), y);
            uvs.push(blend(uv[0], uv[2], edges[column] / width), blend(v0, v1, t));
            if (row < rows.length - 1 && column < columns - 1) {
                const i = row * columns + column;
                indices.push(i, i + 1, i + columns + 1, i, i + columns + 1, i + columns);
            }
        }
    }
    graphics.drawTriangles(texture, 0, 0, new Float32Array(vertices), new Float32Array(uvs), new Uint16Array(indices), null, 1, tint);
}
