import { displayedHeroFoot } from "../game/HeroWalkStep";
import type { RoadPoint } from "../game/BattleRoad";
import { STRAIGHT_ROAD } from "../config/StraightRoadConfig";
import { WORLD_ART } from "./config/WorldArtConfig";
import { projectBattlePoint } from "./BattleProjection";
import type { GameLayout } from "./GameLayout";
import type { SpriteFrames } from "./SpriteFrames";

/** 现役六塔以守村路终点为出场线。排队、门内行程及传送回村期间都隐藏本体和斜影；
 * 不改战斗时钟与真实脚点，进入路面后接原来的行走、骑行或守位表现。 */
export function heroGateOpacity(layout: GameLayout, foot?: RoadPoint) {
    return layout.battlePerspective && foot && foot.y > STRAIGHT_ROAD.wallY ? 0 : 1;
}

/** 先取渲染帧插值后的英雄脚点，再与怪物及命中特效共用道路投影。 */
export function projectHeroPoint(layout: GameLayout, foot: RoadPoint) {
    return projectBattlePoint(layout, displayedHeroFoot(foot));
}

// 地图只投影英雄脚点。画幅、斜影和点击范围共用同一倍率，换场景和转向也不随景深缩放。
const HERO_APPEARANCE = { frameScale: WORLD_ART.heroMapScale, size: WORLD_ART.heroMapScale } as const;

export function heroBodyAppearance(_layout: GameLayout, _screenY: number, _foot?: RoadPoint) {
    return HERO_APPEARANCE;
}

/** Laya 会复用同一贴图的绘制顶点。画幅和足点只由原画决定，缩放和镜像始终走节点变换。 */
export function applyHeroFrame(art: SpriteFrames, body: Laya.Sprite, frame: string, baseWidth: number, size: number, mirror: boolean) {
    art.applyFrame(body, frame, baseWidth);
    body.scaleX = mirror ? -size : size;
    body.scaleY = size;
}

/** 手、轮毂及随本体移动的表现使用完整英雄倍率。目标落点和地面范围继续读取原战场投影。 */
export function heroAttachedScale(_layout: GameLayout, _foot: RoadPoint) {
    return WORLD_ART.heroMapScale;
}

/** 沿用飞蛋的出手遮挡。会穿过角色的弹体在前四成行程排到脚点之前，随后恢复各自的前景深度。 */
export function heroShotDepth(behindBody: boolean, travel: number, footY: number, foreground: number) {
    return behindBody && travel < .4 ? footY - .1 : foreground;
}
