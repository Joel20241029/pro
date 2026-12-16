import type { RoadPoint } from "../game/BattleRoad";
import { HERO } from "../config/HeroConfig";
import { STRAIGHT_ROAD } from "../config/StraightRoadConfig";
import { battleActorScale } from "./BattleProjection";
import { villageActorScale, type GameLayout } from "./GameLayout";
import type { SpriteFrames } from "./SpriteFrames";

/** 居中六塔的门洞以拱门足线为基准。遮挡外各用 14 个地图像素显隐，出门后 54 个地图像素接回原战斗透视。 */
const GATE_OCCLUSION = { halfWidth: 24, roadDepth: 17, villageDepth: 12, fadeDepth: 14, scaleDepth: 54 } as const;
const smoothStep = (value: number) => {
    const t = Math.max(0, Math.min(1, value));
    return t * t * (3 - 2 * t);
};

export function heroGateOpacity(layout: GameLayout, foot?: RoadPoint) {
    if (!foot || !layout.battlePerspective) return 1;
    const { halfWidth, roadDepth, villageDepth, fadeDepth } = GATE_OCCLUSION;
    const distance = Math.max(Math.abs(foot.x - STRAIGHT_ROAD.center) - halfWidth,
        HERO.gateY - roadDepth - foot.y, foot.y - HERO.gateY - villageDepth);
    return smoothStep(distance / fadeDepth);
}

export function heroBodyAppearance(layout: GameLayout, screenY: number, foot?: RoadPoint) {
    // 白天巡走只记录屏幕足点。走到门外后换算回守村路的纵坐标，沿用战斗的透视和门槛过渡。
    const y = foot ? foot.y : layout.battlePerspective && screenY < layout.gateY ? layout.referenceY(screenY) : undefined;
    if (y === undefined || layout.battlePerspective && y > HERO.gateY) {
        const frameScale = villageActorScale(layout, screenY);
        return { frameScale, multiplier: 1, size: frameScale };
    }
    const frameScale = battleActorScale(layout, y);
    const { roadDepth, scaleDepth } = GATE_OCCLUSION;
    const opening = HERO.gateY - roadDepth;
    if (!layout.battlePerspective || y <= opening - scaleDepth) return { frameScale, multiplier: 1, size: frameScale };
    const villageScale = villageActorScale(layout, layout.gateY);
    const size = villageScale + (frameScale - villageScale) * smoothStep((opening - y) / scaleDepth);
    // 局部过渡通过精灵变换应用，沿用原始图集足点。
    return { frameScale, multiplier: size / frameScale, size };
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
