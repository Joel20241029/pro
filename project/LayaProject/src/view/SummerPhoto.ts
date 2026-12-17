import { HERO_CARD_ROSTER } from "../config/HeroCardConfig";
import type { GameState, HeroChoice } from "../game/GameState";
import { heroInfoUnlocked } from "../game/HeroCollection";
import { SUMMER_FRIENDS } from "./config/SummerShotConfig";
import { drawTintedFrame, SpriteFrames } from "./SpriteFrames";

/** 开村与重聚使用同一张拼片相纸。所有裁片都按原相纸坐标绘制，只对父节点做推拉和旋转。 */
export class SummerPhoto extends Laya.Sprite {
    readonly mist = new Laya.Sprite();
    readonly developing = new Laya.Sprite();

    constructor(art: SpriteFrames, reveal?: { state: GameState; id?: HeroChoice }) {
        super();
        this.mouseEnabled = false;
        const piece = (layer: Laya.Sprite, id: string, offset = 0) =>
            drawTintedFrame(layer.graphics, art.get("prologue_" + id), -434, -320.5 + offset, 868, 641, "#ffffff");
        piece(this, "edge", 2.65);
        // 开场风景的失焦不参与人物调焦，直到片尾都只让相纸边和题字清晰。
        if (!reveal) {
            piece(this, "mount");
            piece(this, "scenery_fog");
        }
        for (const { key } of Object.values(SUMMER_FRIENDS)) {
            piece(this, "soft_" + key);
            if (!reveal) piece(this.mist, "mist_" + key);
        }
        if (reveal) {
            // 镂空风景盖住朦胧片向外延伸的边缘，已显影人物最后铺，避免邻片遮挡。
            piece(this, "mount");
            for (const { actorId } of HERO_CARD_ROSTER) {
                if (actorId !== reveal.id && heroInfoUnlocked(reveal.state, actorId))
                    piece(this, "friend_" + SUMMER_FRIENDS[actorId].key);
            }
            // 村牌和主动查看用静态合照，仅首次解锁和预览需要单独显影一人。
            if (reveal.id) {
                piece(this.developing, "friend_" + SUMMER_FRIENDS[reveal.id].key);
                this.developing.alpha = 0;
                this.addChild(this.developing);
            }
        } else this.addChild(this.mist);
    }
}
