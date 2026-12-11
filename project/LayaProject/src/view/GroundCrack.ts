import type { WalkDirection } from "./VillagerAppearance";

const CRACK_FACING = { RIGHT: [1, 0], LEFT: [-1, 0], DOWN: [0, 1], UP: [0, -1] } as const;
// 裂面由命中点起开，两根主裂纹各有几处分叉。使用固定形状，连续绘制时不随机变形。
const CRACK_CORE = [[-.48, .03], [-.27, -.07], [-.11, -.20], [.02, -.10], [.16, 0], [.36, -.10], [.50, .01],
    [.36, .06], [.19, .23], [.03, .13], [-.12, .04], [-.28, .12]] as const;
const CRACK_EDGES = [
    [[0, 0], [-.13, -.1], [-.35, .04], [-.52, .13], [-.67, .03], [-.84, .08], [-1, .02]],
    [[0, 0], [.18, .1], [.34, -.04], [.52, .05], [.67, -.09], [.84, .02], [1, -.07]],
    [[-.52, .13], [-.61, .31], [-.8, .30], [-.89, .55]],
    [[-.35, .04], [-.47, -.17], [-.58, -.19], [-.7, -.44]],
    [[.04, .08], [-.09, .23], [-.03, .41], [-.15, .60]],
    [[.34, -.04], [.44, -.23], [.60, -.28], [.69, -.52]],
    [[.52, .05], [.64, .19], [.78, .21], [.91, .46]],
] as const;
const CRACK_CHIPS = [[-.42, -.19], [.26, .23], [-.26, .24], [.56, -.19], [-.65, -.13]] as const;
/** 徐超召唤物和马国成共用原裂纹轮廓，调用方负责落点与显示宽度。 */
export const GROUND_CRACK = { seconds: .72, open: .14, fade: .39, groundRatio: .5 } as const;

export function drawGroundCrack(g: Laya.Graphics, center: { x: number; y: number }, direction: WalkDirection,
    age: number, halfWidth: number, scale: number) {
    const span = halfWidth * (1 - .78 * (1 - Math.min(1, age / GROUND_CRACK.open)) ** 2);
    const alpha = Math.min(1, (GROUND_CRACK.seconds - age) / GROUND_CRACK.fade);
    const [dx, dy] = CRACK_FACING[direction];
    const points = (path: readonly (readonly [number, number])[]) => {
        const projected: number[] = [];
        for (const [along, across] of path) projected.push((dx * along - dy * across) * span,
            (dy * along + dx * across) * span * GROUND_CRACK.groundRatio);
        return projected;
    };
    g.drawPoly(center.x, center.y, points(CRACK_CORE), `rgba(29,17,34,${alpha * .91})`);
    CRACK_EDGES.forEach((path, i) => {
        const edge = points(path), thickness = (i < 2 ? 4.4 : 2.1) * scale;
        g.drawLines(center.x, center.y, edge, `rgba(58,35,45,${alpha})`, thickness);
        g.drawLines(center.x, center.y - thickness * .37, edge, `rgba(229,168,95,${alpha * .71})`, scale);
    });
    const lift = Math.sin(Math.PI * Math.min(1, age / .36)) * 13 * scale;
    for (const [along, across] of CRACK_CHIPS) {
        const [x, y] = points([[along, across]]);
        g.drawPoly(center.x + x, center.y + y - lift, [-3 * scale, scale, 0, -2 * scale, 4 * scale, 0, scale, 3 * scale],
            `rgba(189,131,81,${alpha * .82})`);
    }
}
