import { drawTintedFrame, SpriteFrames } from "./SpriteFrames";
import { TOWER_IMPACT } from "./config/FeedbackConfig";

/** 复用弹道和敌人已有的命中节点。整幅爆点以中心为锚，碎屑只依赖原命中时钟，暂停、倍速和重绘不产生新粒子。 */
export function drawImpactBurst(node: Laya.Sprite, art: SpriteFrames, frame: string, width: number, progress: number, tint?: string) {
    const g = node.graphics;
    g.clear();
    const t = Math.min(1, Math.max(0, progress)), fade = 1 - t;
    const walnut = frame === TOWER_IMPACT.STONE.core, okra = frame === TOWER_IMPACT.SLOW.core;
    // 核心图先闪后收。豌豆染色使用恒定网格，旋转帧不会随透视缩放积累网格缓存。
    const size = width * (.65 + .35 * Math.sin(Math.min(1, t * 2.8) * Math.PI / 2) - .24 * t * t);
    let unit = width;
    if (tint) {
        const canvas = art.contentBounds(frame).sourceSize.w;
        node.texture = null;
        node.size(canvas, canvas).pivot(canvas / 2, canvas / 2).scale(size / canvas, size / canvas);
        drawTintedFrame(g, art.get(frame), 0, 0, canvas, canvas, tint);
        unit = width * canvas / size;
    } else art.applyFrame(node, frame, size);
    node.alpha = 1 - t * t;
    const center = node.width / 2, travel = 1 - fade * fade;
    if (walnut || okra) {
        // 半边各三片核桃壳或两滴黏液，固定着地点和抛物线。液滴在落地时收缩。
        const count = walnut ? 6 : 4;
        for (let i = 0; i < count; i++) {
            const side = i % 2 ? 1 : -1;
            const x = center + side * unit * (.06 + (.13 + (i * 7 % 5) * .027) * travel);
            const y = center + unit * (.045 + .045 * t - (.115 + (i * 5 % 7) * .018) * 4 * t * fade);
            const r = unit * (.012 + .005 * (i % 3)) * (1 - .52 * t);
            if (walnut) {
                const angle = side * (i + t * 5), dx = r * Math.cos(angle), dy = r * Math.sin(angle);
                g.drawPoly(x, y, [-dx, -dy, dy, -dx, dx, dy, -.4 * dy, .4 * dx], i % 3 ? "#d7882a" : "#ffd273", "#7b3e1b", r * .18);
            } else {
                g.drawCircle(x, y, r, "#92c720", "#477619", r * .17);
                g.drawCircle(x - r * .22, y - r * .34, r * .29, "#edffb4");
            }
        }
    } else {
        for (let i = 0; i < 5; i++) {
            const angle = i * (Math.PI * 2 / 5) - .43, radius = unit * (.08 + (.21 + i % 2 * .09) * travel);
            const x = Math.cos(angle), y = Math.sin(angle), r = unit * .024 * fade;
            g.drawPoly(center + x * radius, center + y * radius,
                [-2*x*r,-2*y*r, y*r*.5,-x*r*.5, x*r,y*r, -y*r*.5,x*r*.5], tint || "#ffda50", "#ad6217", r * .12);
        }
    }
}
