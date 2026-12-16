import type { RoadPoint } from "../game/BattleRoad";
import { STRAIGHT_ROAD } from "../config/StraightRoadConfig";
import { HUD, LAYOUT } from "./config/HudConfig";
import { battleActorScale, projectBattlePoint } from "./BattleProjection";
import { villageActorScale, type GameLayout } from "./GameLayout";
import type { SpriteFrames } from "./SpriteFrames";

/** 现役六塔以守村路终点为出场线。排队、门内行程及传送回村期间都隐藏本体和斜影；
 * 不改战斗时钟与真实脚点，进入路面后接原来的行走、骑行或守位表现。 */
export function heroGateOpacity(layout: GameLayout, foot?: RoadPoint) {
    return layout.battlePerspective && foot && foot.y > STRAIGHT_ROAD.wallY ? 0 : 1;
}

/** 门楼高度固定，守村路纵向随屏高变化。以门顶及半个气泡间距为脚底净空，
 * 从路口向前用两倍遮挡距离接回原投影。近端保留一半步幅，避免多人卡在同一条水平线上。
 * 只用于英雄、坐骑和随身表现，分裂弹、图腾、敌人落点及战斗判定仍取原坐标。 */
export function heroGateLift(layout: GameLayout, foot: RoadPoint) {
    if (!layout.battlePerspective || foot.y > STRAIGHT_ROAD.wallY) return 0;
    const entry = layout.worldY(STRAIGHT_ROAD.wallY);
    const clearance = HUD.gateAction.height + HUD.gateAction.tipGap / 2;
    return Math.max(0, entry - (layout.worldY(LAYOUT.referenceGate) - clearance) - (entry - layout.worldY(foot.y)) / 2);
}

export function projectHeroPoint(layout: GameLayout, foot: RoadPoint) {
    const at = projectBattlePoint(layout, foot);
    at.y -= heroGateLift(layout, foot);
    return at;
}

export function heroBodyAppearance(layout: GameLayout, screenY: number, foot?: RoadPoint) {
    // 村内散步与守村不再穿门切换倍率，守村首帧直接按门外脚点使用战斗透视。
    const size = foot ? battleActorScale(layout, foot.y) : villageActorScale(layout, screenY);
    return { frameScale: size, size };
}

/** Laya 会复用同一贴图的绘制顶点。画幅和足点只由原画决定，透视和镜像始终走节点变换。 */
export function applyHeroFrame(art: SpriteFrames, body: Laya.Sprite, frame: string, baseWidth: number, size: number, mirror: boolean) {
    art.applyFrame(body, frame, baseWidth);
    body.scaleX = mirror ? -size : size;
    body.scaleY = size;
}

/** 手、轮毂及随本体移动的表现使用完整英雄倍率。目标落点和地面范围继续读取原战场投影。 */
export function heroAttachedScale(layout: GameLayout, foot: RoadPoint) {
    return heroBodyAppearance(layout, layout.worldY(foot.y), foot).size;
}

/** 沿用飞蛋的出手遮挡。会穿过角色的弹体在前四成行程排到脚点之前，随后恢复各自的前景深度。 */
export function heroShotDepth(behindBody: boolean, travel: number, footY: number, foreground: number) {
    return behindBody && travel < .4 ? footY - .1 : foreground;
}
