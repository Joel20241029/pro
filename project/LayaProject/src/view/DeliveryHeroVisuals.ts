import { DELIVERY_HERO as C } from "../config/DeliveryHeroConfig";
import { RULE } from "../config/RuleConfig";
import type { BattleSimulation, CombatFeedback } from "../game/BattleSimulation";
import type { DeliverySortie } from "../game/DeliverySortie";
import type { GameLayout } from "./GameLayout";
import type { SpriteFrames } from "./SpriteFrames";
import { HeroStroll } from "./HeroStroll";
import type { WorldItem } from "./WorldInteraction";
import { WORLD_ART } from "./config/WorldArtConfig";
import { WalkAnimation } from "./WalkAnimation";
import { drawHeroGroundShadow } from "./HeroGroundShadow";

/** 路线沿村内右侧空地，与智卓的南侧停留点错开。显示尺寸仅影响地图表现。 */
const WALK = [{ x: 501, y: 860 }, { x: 548, y: 875 }, { x: 516, y: 949 }, { x: 498, y: 977 }] as const;
const LOOK = {
    // 纸袋松手后逐渐放大，飞行主体约为英雄站姿高度量级。松手帧继续读取 RELEASE 的手持比例。
    width: 127.5, bag: 106, word: 138, arc: 145, seconds: .76,
    // 尾迹采样同一段抛线，颜色和间距只影响纸袋可见性。
    trail: { points: 7, span: .42, width: 8, fade: .82 }
} as const;
/** 沿用原画中车胎 x=84 到人物着地鞋 x=110 的间隔。按 168 像素画布换算，避免停车时遮住人物。 */
/** 正、背面的骑姿比站姿头小，取同向站姿和骑姿的头宽比。仅用于电动车骑姿。 */
const RIDE_HEAD_SCALE = { ridingOut: 82 / 75, ridingBack: 91 / 78 } as const;
const PARKED_STANDING_GAP = (110 - 84) / 168;
/** 松手原画映射到 LOOK.width 后的纸袋中心与宽度，已扣除提手偏移以对齐掌心。
 * 左向同步镜像右侧原画与飞行纸袋，共用出手尺寸和高度。 */
const RELEASE = {
    UP: { x: -24.08, y: -55.43, width: 18.89 }, DOWN: { x: 31.42, y: -26.48, width: 36.32 },
    RIGHT: { x: 40.43, y: -22.51, width: 20.8 }
} as const;
type Landing = { hit: Extract<CombatFeedback, { type: "deliveryHit" }>; time: number };

export class DeliveryHeroVisuals {
    readonly body: Laya.Sprite;
    readonly stroll = new HeroStroll(WALK);
    private scooter: Laya.Sprite;
    private shadow: Laya.Sprite;
    private bag: Laya.Sprite;
    private bagTrail: Laya.Sprite;
    private splash: Laya.Sprite;
    private word: Laya.Sprite;
    private battle: BattleSimulation | null = null;
    private landing: Landing | null = null;
    private readonly walk: WalkAnimation;

    constructor(world: Laya.Sprite, private art: SpriteFrames) {
        this.walk = new WalkAnimation(art, WORLD_ART.villageActor.walkCycleSeconds);
        const create = (name: string) => {
            const node = new Laya.Sprite();
            node.name = name;
            node.visible = node.mouseEnabled = false;
            world.addChild(node);
            return node;
        };
        this.body = create(C.actorId);
        this.body.hitArea = new Laya.Rectangle();
        this.scooter = create("DeliveryParkedScooter");
        this.shadow = create("DeliveryShadow");
        this.shadow.graphics.drawEllipse(0, 1, 18, 5,
            "rgba(48,29,31,.38)", null, 0);
        this.bagTrail = create("DeliveryBagTrail");
        this.bag = create("DeliveryBag");
        this.splash = create("DeliveryFoodSplash");
        this.word = create("DeliveryArrived");
    }

    get hasImpact() { return this.landing !== null; }

    update(battle: BattleSimulation | null, layout: GameLayout, events: readonly CombatFeedback[], clock: number,
        nextTick: number, day: boolean, pickable: boolean): WorldItem[] {
        // BattleSimulation.step 在更新人物与外卖后递增 tick；当前画面对应刚处理完的那一步。
        const tick = Math.max(0, nextTick - 1);
        if (this.battle !== battle) this.walk.reset();
        if (this.battle !== battle) {
            this.landing = null;
            this.walk.reset();
        }
        this.battle = battle;
        const delivery = this.art.ready("night") && battle?.heroReady(C.actorId) ? battle.delivery : null;
        for (const hit of events) if (delivery && hit.type === "deliveryHit") this.landing = { hit, time: clock };
        if (this.landing && clock - this.landing.time >= LOOK.seconds) this.landing = null;
        const active = delivery && !battle?.outcome && delivery.phase !== "resting" ? delivery : null;
        const parkedSpot = active?.fixedParking ??
            (active?.phase === "fighting" || active?.phase === "walkingBack" ? active.parked : undefined);
        const width = this.art.ready("village")
            ? this.art.widthForVisibleHeight(C.spritePrefix + "_down_idle", WORLD_ART.villageActor.standingHeight) : 0;
        const poseScale = width / LOOK.width;
        // 下车后脚留在车旁；走离车位过程中自然回到逻辑路径。纸袋起点共用该画面偏移。
        const seatGap = parkedSpot && active
            ? Math.max(0, width * PARKED_STANDING_GAP - Math.hypot(active.position.x - parkedSpot.x,
                active.position.y - parkedSpot.y) / 2) // 离车走过两个侧跨距离后完成过渡。
            : 0;
        const strolling = day && this.art.ready("village");
        const depth: WorldItem[] = [];
        this.body.visible = this.shadow.visible = !!active || strolling;
        this.body.mouseEnabled = strolling && pickable;
        if (this.body.visible) {
            const riding = active?.phase === "ridingOut" || active?.phase === "ridingBack";
            const bodyWidth = riding ? width * RIDE_HEAD_SCALE[active.phase] : width;
            const direction = active?.direction ?? this.stroll.direction;
            const left = direction === "LEFT";
            const root = `${C.spritePrefix}_${left ? "right" : direction.toLowerCase()}`;
            const at = active ? { x: active.position.x + seatGap, y: layout.worldY(active.position.y) } : this.stroll.position(layout);
            const walking = active ? (active.phase === "fighting" || active.phase === "walkingBack") && active.walking
                : this.stroll.walking;
            const walkFrame = this.walk.frameAt(C.actorId, { ...at, direction, walking }, root + "_walk", bodyWidth, layout, clock);
            const usesBattlePose = active && !walking && (active.phase !== "fighting" || active.attackAt !== null);
            // 骑行帧固定从正面或背面取图，只有步行和出手的侧面需要翻转。
            const mirror = left && !riding;
            const frame = usesBattlePose ? this.battleFrame(active, root, tick, clock) : walkFrame;
            this.art.applyFrame(this.body, frame, bodyWidth);
            this.body.scaleX = mirror ? -1 : 1;
            this.body.pos(at.x, at.y);
            if (strolling) this.body.getGraphicBounds(false, this.body.hitArea as Laya.Rectangle);
            this.shadow.scaleX = this.shadow.scaleY = bodyWidth / LOOK.width;
            drawHeroGroundShadow(this.shadow, this.art, frame, at, bodyWidth, mirror);
            depth.push({ id: this.shadow.name, node: this.shadow, y: at.y - .02, ground: true },
                { id: this.body.name, node: this.body, y: at.y });
        } else this.walk.reset();
        this.scooter.visible = strolling || !!parkedSpot;
        if (this.scooter.visible) {
            this.art.applyFrame(this.scooter, "delivery_bike", width);
            const spot = parkedSpot ?? C.garage;
            this.scooter.pos(spot.x, layout.worldY(spot.y));
            // 同一地面线先画停车层，再盖住靠近车的英雄边缘。
            depth.push({ id: this.scooter.name, node: this.scooter, y: this.scooter.y - .01 });
        }
        const flight = battle?.outcome ? null : delivery?.flight;
        this.bag.visible = this.bagTrail.visible = !!flight;
        if (flight && delivery) {
            const p = Math.max(0, Math.min(1, (tick - flight.start) / (flight.landing - flight.start)));
            const facing = flight.direction === "LEFT" ? -1 : 1;
            const release = RELEASE[flight.direction === "LEFT" ? "RIGHT" : flight.direction];
            const start = { x: flight.from.x + seatGap + release.x * poseScale * facing,
                y: layout.worldY(flight.from.y) + release.y * poseScale };
            const end = { x: flight.at.x, y: layout.worldY(flight.at.y) - 12 };
            const { trail } = LOOK, g = this.bagTrail.graphics;
            g.clear();
            let x = start.x, y = start.y;
            for (let i = 0; i <= trail.points; i++) {
                const t = Math.max(0, p - trail.span * (1 - i / trail.points));
                const px = start.x + (end.x - start.x) * t;
                const py = start.y + (end.y - start.y) * t - LOOK.arc * 4 * t * (1 - t);
                if (i > 0 && t > 0)
                    g.drawLine(x, y, px, py, `rgba(255,224,152,${trail.fade * i / trail.points})`, trail.width * (.3 + .7 * i / trail.points));
                x = px;
                y = py;
            }
            const heldWidth = release.width * poseScale;
            const width = LOOK.bag + (heldWidth - LOOK.bag) * (1 - p) ** 3;
            this.art.applyFrame(this.bag, "delivery_bag", width);
            this.bag.scaleX = facing;
            this.bag.pos(x, y);
            this.bag.rotation = (end.x < start.x ? -1 : 1) * -285 * p;
            const depthY = layout.worldY(flight.at.y);
            depth.push({ id: this.bagTrail.name, node: this.bagTrail, y: depthY + 2 },
                { id: this.bag.name, node: this.bag, y: depthY + 3 });
        }
        this.word.visible = this.splash.visible = !!this.landing;
        if (this.landing) {
            const { at, radius } = this.landing.hit;
            const age = Math.max(0, clock - this.landing.time);
            const t = age / LOOK.seconds, x = at.x, y = layout.worldY(at.y), expand = 1 - (1 - t) ** 3;
            const gold = (alpha: number) => `rgba(255,197,92,${alpha})`;
            const cream = (alpha: number) => `rgba(255,240,174,${alpha})`;
            const g = this.splash.graphics;
            g.clear();
            const r = radius * (.2 + .8 * expand);
            g.drawEllipse(x, y, r, r * .32, gold((1 - t) * .38), cream(1 - t), 2.5);
            for (let i = 0; i < 9; i++) {
                const angle = Math.PI * 2 * i / 9, scatter = r * (.58 + i % 3 * .17);
                g.drawEllipse(x + Math.cos(angle) * scatter,
                    y + Math.sin(angle) * scatter * .34 - Math.sin(Math.PI * t) * (26 + i % 3 * 6),
                    2 + (1 - t) * (3 + i % 3), 2 + (1 - t) * 3, i % 2 ? gold(1 - t) : cream(1 - t), null, 0);
            }
            if (t < .65) {
                const lift = Math.sin(t / .65 * Math.PI) * 45;
                g.drawRoundRect(x + 18 * t - 15, y - lift - 12, 31, 17, 3, 3, 3, 3, "#ffb268", "#8d4734", 2);
                g.drawRoundRect(x - 31 * t - 13, y - lift * 1.17 - 17, 28, 8, 2, 2, 2, 2, "#fff1af", "#ad643c", 2);
            }
            this.art.applyFrame(this.word, "fx_delivery_arrived", LOOK.word);
            const scale = .72 + .38 * Math.sin(Math.min(1, t / .26) * Math.PI / 2) - .1 * t;
            this.word.scale(scale, scale);
            this.word.alpha = Math.min(1, (1 - t) * 2.5);
            const halfWidth = this.word.width * scale / 2, halfHeight = this.word.height * scale / 2;
            this.word.pos(Math.max(halfWidth, Math.min(720 - halfWidth, x + 13)),
                Math.max(layout.mapTop + halfHeight, Math.min(layout.footerTop - halfHeight, y - 96 - 25 * t)));
            depth.push({ id: this.splash.name, node: this.splash, y: y + 1 }, { id: this.word.name, node: this.word, y: y + 124 });
        }
        return depth;
    }

    private battleFrame(delivery: DeliverySortie, root: string, tick: number, clock: number) {
        if (delivery.phase === "ridingOut" || delivery.phase === "ridingBack") {
            const facing = delivery.phase === "ridingOut" ? "up" : "down";
            const { frameIds } = this.art.animation(`${C.spritePrefix}_${facing}_ride_cycle`);
            const phase = clock / WORLD_ART.villageActor.walkCycleSeconds % 1;
            return frameIds[Math.floor(phase * frameIds.length)];
        }
        if (delivery.phase !== "fighting") return root + "_idle";
        if (delivery.attackAt === null) return root + "_idle";
        const clip = this.art.animation(root + "_attack");
        const release = clip.contactFrame!;
        const flight = delivery.flight;
        // 袋子离手前只取持袋动作。按战斗步换帧，暂停、瞄准减速及目标丢失与模拟一致。
        if (!flight) {
            const windupTicks = Math.ceil(C.windupSeconds / RULE.step);
            const elapsed = Math.max(0, tick - delivery.attackAt);
            return clip.frameIds[Math.min(release - 1, Math.floor(elapsed * release / windupTicks))];
        }
        // flight 与空手帧在同一个战斗步出现，收势在真实落地前播完。
        const elapsed = Math.max(0, tick - flight.start);
        const recoveryFrames = clip.frameIds.length - release;
        const index = release + Math.floor(elapsed * recoveryFrames / (flight.landing - flight.start));
        return clip.frameIds[Math.min(index, clip.frameIds.length - 1)];
    }
}
