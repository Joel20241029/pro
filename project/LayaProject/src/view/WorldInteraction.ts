import { ERJIE } from "../config/ErjieHeroConfig";
import { SIBEIER } from "../config/SibeierHeroConfig";
import { CAODAZHUANG } from "../config/CaodazhuangHeroConfig";
import { MAGUOCHENG } from "../config/MaguochengHeroConfig";
import { HANDA } from "../config/HandaHeroConfig";
import { MENGZHAOYI } from "../config/MengzhaoyiHeroConfig";
import { MINGBO } from "../config/MingboHeroConfig";
import { ZHOUBO } from "../config/ZhouboHeroConfig";
import { LONGLONG } from "../config/LonglongHeroConfig";
import { XUCHAO } from "../config/XuchaoHeroConfig";
import { ZHAIYI } from "../config/ZhaiyiHeroConfig";
import { ERBAI } from "../config/ErbaiHeroConfig";
import { ERNAN } from "../config/ErnanHeroConfig";
import { ZHAO } from "../config/ZhaoHeroConfig";
import { GameState } from "../game/GameState";
import { BuildingVisuals } from "./BuildingVisuals";
import { UiWidgets } from "./UiWidgets";
import { HERO_ACTOR_ID } from "./HeroVisuals";
import { DELIVERY_HERO } from "../config/DeliveryHeroConfig";
import { SONGLEI } from "../config/HeroConfig";
import { DELIVERY_SCOOTER_ID } from "./DeliveryHeroVisuals";

/** 同一份绘制深度同时用于地图点选；仅英雄和电动车响应，其他前景保留遮挡。 */
export interface WorldItem {
    id: string; y: number; node: Laya.Sprite;
    visual?: BuildingVisuals; ground?: boolean;
}
/** 地图点选及按下身份的唯一所有者；重开后不保留旧按下记录。 */
export class WorldInteraction {
    private pickDepth: WorldItem[] = [];
    private pressedTargets = new Map<number, { source: Laya.Sprite; sourceId: string; target: WorldItem }>();
    private pickPoint = new Laya.Point();
    private pickBounds = new Laya.Rectangle();
    constructor(private state: () => GameState | null) { }
    bind(clickNodes: Laya.Sprite[], ui: UiWidgets, committeeClicked?: (heroId?: string) => void,
        scooterClicked?: (node: Laya.Sprite) => void) {
        for (const node of clickNodes) {
            node.on(Laya.Event.MOUSE_DOWN, this, (event: Laya.Event) => {
                const target = this.pickAt(event.stageX, event.stageY);
                if (target) this.pressedTargets.set(event.touchId, { source: node, sourceId: node.name, target });
                else { this.pressedTargets.delete(event.touchId); Laya.InputManager.cancelClick(event.touchId); }
            });
            ui.bindClick(node, event => {
                const down = this.pressedTargets.get(event.touchId);
                this.pressedTargets.delete(event.touchId);
                const target = this.pickAt(event.stageX, event.stageY);
                if (!down || !target || !down.source.visible || down.source.name !== down.sourceId || target.id !== down.target.id || target.node !== down.target.node) return;
                if (target.id === DELIVERY_SCOOTER_ID) scooterClicked?.(target.node);
                else committeeClicked?.(target.id);
            });
            node.on(Laya.Event.MOUSE_OUT, this, (event?: Laya.Event) => {
                if (event) this.pressedTargets.delete(event.touchId);
            });
            node.on(Laya.Event.UNDISPLAY, this, () => {
                for (const [touchId, down] of this.pressedTargets)
                    if (down.source === node || down.target.node === node) {
                        Laya.InputManager.cancelClick(touchId); this.pressedTargets.delete(touchId);
                    }
            });
        }
    }
    /** 输入遍历不服从zIndex；逆序复用绘制深度，前景实体挡住后景，地面装饰不拦截点选。 */
    pickAt(stageX: number, stageY: number): WorldItem | null {
        const state = this.state();
        if (!state) return null;
        for (let i = this.pickDepth.length - 1; i >= 0; i--) {
            const item = this.pickDepth[i], node = item.node;
            if (item.ground || !node.visible || node.destroyed) continue;
            node.globalToLocal(this.pickPoint.setTo(stageX, stageY));
            // 英雄和电动车只取自身贴图，建筑包含自己的可见部件。
            const hero = state.phase === "DAY" && (item.id === HERO_ACTOR_ID || item.id === DELIVERY_HERO.actorId || item.id === SONGLEI.actorId ||
                item.id === ZHAO.actorId || item.id === ERNAN.actorId || item.id === ZHAIYI.actorId || item.id === ERBAI.actorId || item.id === XUCHAO.actorId || item.id === LONGLONG.actorId || item.id === ZHOUBO.actorId || item.id === MINGBO.actorId || item.id === ERJIE.actorId || item.id === MAGUOCHENG.actorId || item.id === MENGZHAOYI.actorId || item.id === HANDA.actorId || item.id === CAODAZHUANG.actorId || item.id === SIBEIER.actorId);
            const scooter = item.id === DELIVERY_SCOOTER_ID && state.phase === "DAY" && node.mouseEnabled;
            const singleImage = hero || scooter;
            const bounds = singleImage ? node.getGraphicBounds(false, this.pickBounds) : node.getSelfBounds(this.pickBounds, true);
            if (bounds.contains(this.pickPoint.x, this.pickPoint.y))
                return singleImage ? item : null;
        }
        return null;
    }
    /** 接收已按绘制顺序排列且已完成身份/可见性更新的节点，随后取消失效手势。 */
    update(depth: WorldItem[]) {
        this.pickDepth = depth;
        // 一帧内先隐藏再填充整个池，因此在最终可见性/身份确定后取消失效按下记录。
        for (const [touchId, down] of this.pressedTargets)
            if (!down.source.visible || down.source.name !== down.sourceId || !depth.some(p => p.id === down.target.id && p.node === down.target.node && p.node.visible)) {
                Laya.InputManager.cancelClick(touchId); this.pressedTargets.delete(touchId);
            }
    }
    clearDepth() { this.pickDepth = []; }
    cancelPresses() {
        for (const touchId of this.pressedTargets.keys()) Laya.InputManager.cancelClick(touchId);
        this.pressedTargets.clear();
    }
}
