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
import { VillagerMotion } from "./VillagerMotion";
import { UiWidgets } from "./UiWidgets";
import { FACTORY_PROP, HERO_COMMITTEE_PROP, PATROL_PROP } from "./config/VillageSceneConfig";
import { HOUSE_TIP_NAMES } from "./config/AnchoredTipConfig";
import { HERO_ACTOR_ID } from "./HeroVisuals";
import { DELIVERY_HERO } from "../config/DeliveryHeroConfig";
import { SONGLEI } from "../config/HeroConfig";
import { DELIVERY_SCOOTER_ID } from "./DeliveryHeroVisuals";

/** 同一份绘制深度同时用于地图点选；人物身份随当前帧写入，不能绑定到精灵池下标。 */
export interface WorldItem {
    id: string; y: number; node: Laya.Sprite;
    visual?: BuildingVisuals; ground?: boolean; personId?: string;
}
/** 地图点选及按下身份的唯一所有者；读取当前状态/运动对象，重开后不保留旧村民引用。 */
export class WorldInteraction {
    private pickDepth: WorldItem[] = [];
    private pressedTargets = new Map<number, { source: Laya.Sprite; sourceId: string; target: WorldItem }>();
    private pickPoint = new Laya.Point();
    private pickBounds = new Laya.Rectangle();
    constructor(private state: () => GameState | null, private motion: () => VillagerMotion) { }
    bind(clickNodes: Laya.Sprite[], ui: UiWidgets, houseClicked: (name: string, visual: BuildingVisuals) => void, personClicked: (id: string) => void,
        patrolClicked?: () => void, committeeClicked?: (heroId?: string) => void, factoryClicked?: () => void,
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
                if (target.personId) personClicked(target.personId);
                else if (target.id === FACTORY_PROP) factoryClicked?.();
                else if (target.id === PATROL_PROP) patrolClicked?.();
                else if (target.id === HERO_COMMITTEE_PROP) committeeClicked?.();
                else if (target.id === DELIVERY_SCOOTER_ID) scooterClicked?.(target.node);
                else if (target.id === HERO_ACTOR_ID || target.id === DELIVERY_HERO.actorId || target.id === SONGLEI.actorId ||
                    target.id === ZHAO.actorId || target.id === ERNAN.actorId || target.id === ZHAIYI.actorId || target.id === ERBAI.actorId || target.id === XUCHAO.actorId || target.id === LONGLONG.actorId || target.id === ZHOUBO.actorId || target.id === MINGBO.actorId || target.id === MAGUOCHENG.actorId || target.id === MENGZHAOYI.actorId || target.id === HANDA.actorId)
                    committeeClicked?.(target.id);
                else houseClicked(HOUSE_TIP_NAMES[target.id], target.visual!);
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
            if (item.personId) {
                if (!state.people.some(p => p.id === item.personId) || !this.motion().visiblePeople.some(p => p.id === item.personId)) continue;
                const pose = this.motion().get(item.personId);
                if (pose.insideTower || pose.insideFactory) continue;
            }
            node.globalToLocal(this.pickPoint.setTo(stageX, stageY));
            // 人物只取自身贴图，红心不扩大点击范围；建筑/树木包含自己的可见部件。
            const hero = state.phase === "DAY" && (item.id === HERO_ACTOR_ID || item.id === DELIVERY_HERO.actorId || item.id === SONGLEI.actorId ||
                item.id === ZHAO.actorId || item.id === ERNAN.actorId || item.id === ZHAIYI.actorId || item.id === ERBAI.actorId || item.id === XUCHAO.actorId || item.id === LONGLONG.actorId || item.id === ZHOUBO.actorId || item.id === MINGBO.actorId || item.id === MAGUOCHENG.actorId || item.id === MENGZHAOYI.actorId || item.id === HANDA.actorId);
            const scooter = item.id === DELIVERY_SCOOTER_ID && state.phase === "DAY" && node.mouseEnabled;
            const singleImage = item.personId || hero || scooter || item.id === FACTORY_PROP || item.id === HERO_COMMITTEE_PROP;
            const bounds = singleImage ? node.getGraphicBounds(false, this.pickBounds) : node.getSelfBounds(this.pickBounds, true);
            if (bounds.contains(this.pickPoint.x, this.pickPoint.y))
                return item.personId || hero || scooter || HOUSE_TIP_NAMES[item.id] || item.id === FACTORY_PROP || item.id === HERO_COMMITTEE_PROP || item.id === PATROL_PROP && state.phase === "DAY" ? item : null;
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
