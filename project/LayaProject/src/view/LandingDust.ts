import { battleActorScale, battleScreenX, projectBattlePoint } from "./BattleProjection";
import type { RoadPoint } from "../game/BattleRoad";
import type { GameLayout } from "./GameLayout";
import { LAYOUT } from "./config/HudConfig";

/** 淡紫儿命中落地的完整表现秒数，供复用该尘形的冲撞同步使用。 */
export const LANDING_DUST_SECONDS = .72;

// 单团尘云的手绘轮廓，按命中半径记录横向位置、地面纵深、扬起高度和两轴半径。
// 较高的中央烟柱和较低的两翼共用底部阴影；调整只影响守夜落地表现。
const DUST_CROWN = [
    { x: -.76, depth: .05, rise: .12, rx: .24, ry: .16 },
    { x: -.58, depth: -.02, rise: .29, rx: .27, ry: .22 },
    { x: -.35, depth: -.07, rise: .49, rx: .28, ry: .26 },
    { x: -.10, depth: -.05, rise: .63, rx: .31, ry: .29 },
    { x: .17, depth: -.08, rise: .76, rx: .25, ry: .25 },
    { x: .37, depth: -.03, rise: .48, rx: .29, ry: .24 },
    { x: .64, depth: .03, rise: .30, rx: .25, ry: .21 },
    { x: .81, depth: .08, rise: .11, rx: .19, ry: .14 }
] as const;
// 前沿是脚下扑向镜头的低矮土浪。两翼的碎尘可飘出伤害半径，中央压低，保留怪物头身轮廓。
const DUST_FRONT = [
    { x: -1.20, depth: .04, rise: .16, rx: .24, ry: .17 },
    { x: -.91, depth: .13, rise: .20, rx: .30, ry: .25 },
    { x: -.54, depth: .20, rise: .11, rx: .34, ry: .20 },
    { x: -.12, depth: .22, rise: .04, rx: .35, ry: .16 },
    { x: .30, depth: .19, rise: .08, rx: .32, ry: .19 },
    { x: .72, depth: .13, rise: .18, rx: .32, ry: .24 },
    { x: 1.11, depth: .08, rise: .24, rx: .28, ry: .21 }
] as const;
const bound = (value: number) => Math.max(0, Math.min(1, value));

/** 尘冠和低土浪分层。巡防沿用落地土屑，村民的冲撞只取尘云。 */
export function drawLandingDust(layout: GameLayout, dust: Laya.Sprite, front: Laya.Graphics, at: RoadPoint,
    t: number, r: number, chips: boolean) {
    const g = dust.graphics;
    const wave = 1 - (1 - t) ** 3;
    // 尘从足点急速摊开，中央随后抬起。半秒后各瓣随余势漂开、缩小、变淡。
    const spread = .16 + .84 * wave, rise = 1 - (1 - t) ** 2;
    const drift = bound((t - .48) / .52), size = (.32 + .72 * Math.sin(Math.min(1, t / .40) * Math.PI / 2)) * (1 - .56 * drift);
    dust.visible = true;
    dust.alpha = 1 - drift;
    g.save();
    g.clipRect(0, layout.mapTop, LAYOUT.width, layout.footerTop - layout.mapTop);
    const projected = projectBattlePoint(layout, at), foot = projected.y;
    const depthScale = battleActorScale(layout, at.y);
    g.drawEllipse(projected.x, foot + 4, r * .94 * spread, r * .12 * size, "rgba(91,58,41,.42)", null, 0);
    // 尘冠在角色背后升起；低矮前沿沿双脚外喷，并在后半段提早消散。
    // 两层沿用同一组绘图指令与表现时钟，每次落地各画一次。
    front.save();
    front.clipRect(0, layout.mapTop, LAYOUT.width, layout.footerTop - layout.mapTop);
    front.alpha(.92 * (1 - bound((t - .44) / .48)));
    for (const lobes of [DUST_CROWN, DUST_FRONT] as const) {
        const forward = lobes === DUST_FRONT, ink = forward ? front : g;
        const reach = forward ? .32 + .68 * (1 - (1 - t) ** 5) : spread;
        const breadth = forward ? Math.max(.57, size) : size;
        for (const shade of ["shadow", "body", "light"] as const) {
            for (const [i, lobe] of lobes.entries()) {
                const point = projectBattlePoint(layout, { x: at.x + r * lobe.x * (reach + .17 * drift), y: at.y + r * lobe.depth * reach });
                const x = point.x, y = point.y - r * lobe.rise * rise * depthScale - (forward ? 7 : 20) * drift;
                const rx = r * lobe.rx * breadth * depthScale, ry = r * lobe.ry * breadth * depthScale;
                if (shade === "shadow") ink.drawEllipse(x, y, rx, ry, forward ? "#9d643d" : "#997049", null, 0);
                else if (shade === "body") ink.drawEllipse(x - rx * .04, y - ry * .16, rx * .98, ry * .88,
                    forward ? "#e0aa73" : "#d5a571", null, 0);
                else if (i % 3 === 1 || i === lobes.length - 1) {
                    ink.drawCurves(x, y, [-rx * .76, -ry * .23, -rx * .56, -ry * .86, -rx * .12, -ry * .73,
                        rx * .18, -ry * .70, rx * .24, -ry * .49], forward ? "#ffe0a8" : "#f2d1a0", Math.max(1, ry * .16));
                }
            }
        }
    }
    // 五块小土屑先斜向迸出，再沿抛物线落回地面。
    if (chips) for (let i = 0; i < 5; i++) {
        const side = i % 2 ? -1 : 1, x = battleScreenX(layout, at.x + side * r * (.78 + i * .15) * spread, at.y);
        const y = foot + (i % 3) * 3 - r * (.45 + (i % 3) * .19) * Math.sin(t * Math.PI);
        const chip = r * (.029 + (i % 2) * .013) * (1 - .55 * t);
        front.drawPoly(x, y, [-chip, 0, 0, -chip * 1.3, chip, -chip * .3, chip * .6, chip], "#b98552", null, 0);
    }
    front.restore();
    g.restore();
}
