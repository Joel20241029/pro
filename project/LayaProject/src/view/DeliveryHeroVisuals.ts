import { GARDEN } from "./config/VillageSceneConfig";
import { battleActorScale, battleCircleArc, drawBattleCircle, projectBattlePoint } from "./BattleProjection";
import { DELIVERY_HERO as C, DELIVERY_ROAD_CENTER_PARKING } from "../config/DeliveryHeroConfig";
import { RULE } from "../config/RuleConfig";
import type { BattleSimulation, CombatFeedback } from "../game/BattleSimulation";
import type { DeliverySortie } from "../game/DeliverySortie";
import { enemyPoint } from "../game/BattleRoad";
import type { GameLayout } from "./GameLayout";
import { applyHeroFrame, heroAttachedScale, heroBodyAppearance, heroGateOpacity } from "./HeroWorldAppearance";
import type { SpriteFrames } from "./SpriteFrames";
import { HeroStroll } from "./HeroStroll";
import type { WorldItem } from "./WorldInteraction";
import { WORLD_ART } from "./config/WorldArtConfig";
import { WalkAnimation } from "./WalkAnimation";
import { drawHeroGroundShadow, paintActorShadow } from "./HeroGroundShadow";

/** 路线沿村内右侧空地，与智卓的南侧停留点错开。显示尺寸仅影响地图表现。 */
const WALK = [{ x: 344, y: 860 }, { x: 404, y: 875 }, { x: 385, y: 949 }, { x: 328, y: 977 }] as const;
const LOOK = {
    width: 127.5, word: 138, seconds: .76,
    // 普通和加急外卖的飞行峰值放大两成，离手宽度仍跟随手持帧，保留峰值停顿，后半程尽快收至一半给交战区让位。
    bag: { peakWidth: 138, peakAt: .25, shrinkFrom: .46, shrinkTo: .64, landingScale: .50 }
} as const;
/** 定稿预演的加急纸袋放大系数，只用于飞行尺寸，不作用于手持帧。 */
const EXPRESS_BAG_SCALE = 1.36;
/** 加急纸袋落地先压扁再摊开。以落地点的远近倍率换算纸片与食物，范围边线独立使用本次结算半径。 */
const EXPRESS_LOOK = { seconds: .58, edgeSeconds: .33, stampSeconds: .17, flashSeconds: .085, wordDelay: .065,
    edgeSegments: 8, squashSeconds: .10, openingDelay: .035, openingSeconds: .32,
    flattenedWidth: 106, flapTravel: 43, flapRise: 20, scraps: 12 } as const;
/** 沿用原画中车胎 x=84 到人物着地鞋 x=110 的间隔。按 168 像素画布换算，避免停车时遮住人物。 */
/** 正、背面的骑姿比站姿头小，取同向站姿和骑姿的头宽比。仅用于电动车骑姿。 */
const RIDE_HEAD_SCALE = { ridingOut: 82 / 75, ridingBack: 91 / 78 } as const;
const PARKED_STANDING_GAP = (110 - 84) / 168;
/** 车胎位置沿用原路中车位的画布倍率，实显空车在原有村内车图基础上放大 30%。调大小时不移动落点。 */
const ROAD_PARKED_BIKE = { anchorScale: 1.30, displayScale: 1.30 } as const;
/** 松手原画映射到 LOOK.width 后的纸袋中心与宽度，已扣除提手偏移以对齐掌心。
 * 左向同步镜像右侧原画与飞行纸袋，共用出手尺寸和高度。 */
const RELEASE = {
    UP: { x: -24.08, y: -55.43, width: 18.89 }, DOWN: { x: 31.42, y: -26.48, width: 36.32 },
    RIGHT: { x: 40.43, y: -22.51, width: 20.8 }
} as const;
type Landing = { hit: Extract<CombatFeedback, { type: "deliveryHit" }>; time: number };
export const DELIVERY_SCOOTER_ID = "DeliveryParkedScooter";

export class DeliveryHeroVisuals {
    readonly body: Laya.Sprite;
    readonly stroll = new HeroStroll(WALK);
    readonly scooter: Laya.Sprite;
    private readonly parkedShadow: Laya.Sprite;
    private shadow: Laya.Sprite;
    private splash: Laya.Sprite;
    private word: Laya.Sprite;
    private expressAir: Laya.Sprite;
    private expressBag: Laya.Sprite;
    private expressWord = new Laya.Text();
    private battle: BattleSimulation | null = null;
    private landing: Landing | null = null;
    private readonly walk: WalkAnimation;

    constructor(world: Laya.Sprite, private readonly bag: Laya.Sprite, private art: SpriteFrames) {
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
        this.parkedShadow = create("ParkedBikeShadow");
        this.scooter = create(DELIVERY_SCOOTER_ID);
        this.scooter.hitArea = new Laya.Rectangle();
        this.shadow = create("DeliveryShadow");
        this.bag.name = "DeliveryBagFlight";
        this.bag.visible = this.bag.mouseEnabled = false;
        this.splash = create("DeliveryFoodSplash");
        this.word = create("DeliveryArrived");
        this.expressAir = create("DeliveryExpressAir");
        this.expressBag = create("DeliveryImpactBag");
        this.expressWord.name = "DeliveryExpressWord";
        this.expressWord.text = "加急！";
        this.expressWord.fontSize = 38;
        this.expressWord.bold = true;
        this.expressWord.color = "#ffdd82";
        this.expressWord.stroke = 5;
        this.expressWord.strokeColor = "#622d28";
        this.expressWord.visible = this.expressWord.mouseEnabled = false;
        world.addChild(this.expressWord);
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
        if (this.landing && clock - this.landing.time >= (this.landing.hit.express ? EXPRESS_LOOK.seconds : LOOK.seconds)) this.landing = null;
        const active = delivery && !battle?.outcome && delivery.phase !== "resting" ? delivery : null;
        const parkedSpot = active?.fixedParking ??
            (active?.phase === "fighting" || active?.phase === "walkingBack" ? active.parked : undefined);
        const width = this.art.ready("village")
            ? this.art.widthForVisibleHeight(C.spritePrefix + "_down_idle", WORLD_ART.heroStandingHeight) : 0;
        const poseScale = width / LOOK.width;
        const foot = active?.position;
        const { multiplier: separation } = foot ? heroBodyAppearance(layout, layout.worldY(foot.y), foot) : { multiplier: 1 };
        // 下车后脚留在车旁；走离车位过程中自然回到逻辑路径。纸袋起点共用该画面偏移。
        const seatGap = parkedSpot && active
            ? Math.max(0, width * PARKED_STANDING_GAP - Math.hypot(active.position.x - parkedSpot.x,
                active.position.y - parkedSpot.y) / 2) * separation // 离车走过两个侧跨距离后完成过渡。
            : 0;
        const strolling = day && this.art.ready("village");
        const depth: WorldItem[] = [];
        const gateOpacity = this.body.alpha = this.shadow.alpha = heroGateOpacity(layout, foot);
        this.body.visible = this.shadow.visible = (!!active || strolling) && gateOpacity > 0;
        this.body.mouseEnabled = strolling && pickable;
        if (this.body.visible) {
            const phase = active?.phase, riding = phase === "ridingOut" || phase === "ridingBack";
            const bodyWidth = riding ? width * RIDE_HEAD_SCALE[phase] : width;
            const direction = active?.direction ?? this.stroll.direction;
            const left = direction === "LEFT";
            const root = `${C.spritePrefix}_${left ? "right" : direction.toLowerCase()}`;
            const at = active ? projectBattlePoint(layout, { x: active.position.x + seatGap, y: active.position.y }) : this.stroll.position(layout);
            const { size } = heroBodyAppearance(layout, at.y, foot);
            const walking = active ? (active.phase === "fighting" || active.phase === "walkingBack") && active.walking
                : this.stroll.walking;
            const walkFrame = this.walk.frameAt(C.actorId, { ...at, direction, walking }, root + "_walk", bodyWidth, layout, clock);
            const usesBattlePose = active && !walking && (active.phase !== "fighting" || active.attackAt !== null);
            // 骑行帧固定从正面或背面取图，只有步行和出手的侧面需要翻转。
            const mirror = left && !riding;
            const frame = usesBattlePose ? this.battleFrame(active, root, tick, clock) : walkFrame;
            applyHeroFrame(this.art, this.body, frame, bodyWidth, size, mirror);
            this.body.pos(at.x, at.y);
            if (strolling) this.body.getGraphicBounds(false, this.body.hitArea as Laya.Rectangle);
            drawHeroGroundShadow(this.shadow, this.art, frame, at, bodyWidth * size, mirror);
            depth.push({ id: this.shadow.name, node: this.shadow, y: at.y - .02, ground: true },
                { id: this.body.name, node: this.body, y: at.y });
        } else this.walk.reset();
        const scooterOpacity = this.scooter.alpha = heroGateOpacity(layout, parkedSpot);
        this.parkedShadow.visible = this.scooter.visible = (strolling || !!parkedSpot) && scooterOpacity > 0;
        this.scooter.mouseEnabled = strolling && pickable;
        if (this.scooter.visible) {
            const spot = parkedSpot ?? GARDEN.scooter, at = projectBattlePoint(layout, spot);
            const { frameScale: scale, multiplier } = heroBodyAppearance(layout, at.y, parkedSpot);
            const vehicleWidth = this.art.widthForVisibleHeight(C.spritePrefix + "_down_idle", WORLD_ART.villageActor.standingHeight);
            const roadParking = parkedSpot && battle?.base?.night?.deliveryRoadside === DELIVERY_ROAD_CENTER_PARKING;
            // 同一车图从村内切到战场会沿用已绘制的大小。保持局部画布一致，以节点变换放大，重绘后也不跳变。
            const frameWidth = vehicleWidth * (roadParking ? heroBodyAppearance(layout, layout.worldY(C.garage.y)).frameScale : scale);
            this.art.applyFrame(this.scooter, "delivery_bike", frameWidth);
            const bikeScale = multiplier * (roadParking ? ROAD_PARKED_BIKE.displayScale : 1);
            this.scooter.scaleX = this.scooter.scaleY = bikeScale;
            if (roadParking) {
                // 保留原画面中车胎的落点。旧画布与村内车图的锚点差只用于显示，车影也跟随该落点。
                const offset = (vehicleWidth * scale * ROAD_PARKED_BIKE.anchorScale / frameWidth - 1) * multiplier;
                at.x -= this.scooter.pivotX * offset;
                at.y -= this.scooter.pivotY * offset;
            }
            this.scooter.pos(at.x, at.y);
            this.parkedShadow.alpha = scooterOpacity;
            this.parkedShadow.pos(at.x, at.y);
            paintActorShadow(this.parkedShadow, this.art, "delivery_bike", this.scooter.width * bikeScale, false);
            depth.push({ id: this.parkedShadow.name, node: this.parkedShadow, y: at.y - .02, ground: true });
            if (strolling) this.scooter.getGraphicBounds(false, this.scooter.hitArea as Laya.Rectangle);
            // 同一地面线先画停车层，再盖住靠近车的英雄边缘。
            depth.push({ id: this.scooter.name, node: this.scooter, y: this.scooter.y - .01 });
        }
        const flight = battle?.outcome ? null : delivery?.flight;
        this.bag.visible = !!flight;
        if (flight && delivery) {
            const p = Math.max(0, Math.min(1, (tick - flight.start) / (flight.landing - flight.start)));
            const facing = flight.direction === "LEFT" ? -1 : 1;
            const release = RELEASE[flight.direction === "LEFT" ? "RIGHT" : flight.direction];
            const startGround = projectBattlePoint(layout, { x: flight.from.x + seatGap, y: flight.from.y });
            const startScale = heroAttachedScale(layout, flight.from), endScale = battleActorScale(layout, flight.at.y);
            const start = { x: startGround.x + release.x * poseScale * startScale * facing,
                y: startGround.y + release.y * poseScale * startScale };
            const end = projectBattlePoint(layout, flight.at);
            this.bag.pos(start.x + (end.x - start.x) * p, start.y + (end.y - start.y) * p);
            const bag = LOOK.bag, growing = p <= bag.peakAt;
            const peakWidth = bag.peakWidth * endScale * (delivery.deliveryExpress ? EXPRESS_BAG_SCALE : 1);
            const phase = growing ? p / bag.peakAt : Math.max(0, Math.min(1, (p - bag.shrinkFrom) / (bag.shrinkTo - bag.shrinkFrom)));
            const eased = phase * phase * (3 - 2 * phase);
            const fromWidth = growing ? release.width * poseScale * startScale : peakWidth;
            const toWidth = growing ? peakWidth : peakWidth * bag.landingScale;
            const width = fromWidth + (toWidth - fromWidth) * eased;
            // 微信原生纹理会沿用同一贴图首次绘制的顶点。保持尺寸和枢轴固定，用节点变换缩放袋身。
            this.art.applyFrame(this.bag, "delivery_bag", bag.peakWidth);
            const scale = width / bag.peakWidth;
            this.bag.scale(facing * scale, scale);
        }
        const express = this.landing?.hit.express === true;
        this.word.visible = !!this.landing && !express;
        this.splash.visible = !!this.landing;
        this.expressAir.visible = express;
        this.expressBag.visible = false;
        this.expressWord.visible = false;
        if (express && this.landing) {
            this.drawExpress(layout, this.landing.hit, Math.max(0, clock - this.landing.time), depth);
        } else if (this.landing) {
            const { at, radius, rush } = this.landing.hit;
            const age = Math.max(0, clock - this.landing.time);
            const t = age / LOOK.seconds, { x, y } = projectBattlePoint(layout, at), expand = 1 - (1 - t) ** 3;
            const gold = (alpha: number) => `rgba(255,197,92,${alpha})`;
            const cream = (alpha: number) => `rgba(255,240,174,${alpha})`;
            const g = this.splash.graphics;
            g.clear();
            const r = radius * (.2 + .8 * expand);
            const floor = (layout.worldY(at.y + r) - layout.worldY(at.y - r)) / 2;
            drawBattleCircle(g, layout, at, r, gold((1 - t) * (rush ? .19 : .14)), cream((1 - t) * .48), 1.6);
            if (rush) {
                // 边界留在实际落点。扩散圈只负责表现爆开的速度。
                for (let i = 0; i < 12; i++) {
                    const points = battleCircleArc(layout, at, radius, 2, i * Math.PI / 6, .19);
                    g.drawLines(0, 0, points, gold((1 - t) ** 2 * .9), 2);
                }
            }
            const scraps = rush ? 8 : 4;
            for (let i = 0; i < scraps; i++) {
                const angle = Math.PI * 2 * i / scraps, scatter = r * (.43 + i % 3 * .10);
                g.drawEllipse(x + Math.cos(angle) * scatter,
                    y + Math.sin(angle) * floor * .63 - Math.sin(Math.PI * t) * (17 + i % 3 * 5),
                    1.5 + (1 - t) * (2 + i % 3), 1 + (1 - t) * 2, i % 2 ? gold(1 - t) : cream(1 - t), null, 0);
            }
            if (rush && t < .68) {
                const peel = t / .68, lift = Math.sin(peel * Math.PI) * 39, alpha = 1 - peel;
                for (const side of [-1, 1]) {
                    const px = x + side * (7 + 36 * peel), py = y - lift - 9;
                    g.drawPoly(px, py, [0, -9, side * 13, -13, side * 19, 0, side * 2, 6,
                        side * 4, -1, 0, -4], gold(alpha), `rgba(133,65,35,${alpha})`, 1.6);
                }
                g.drawPoly(x - 23 * peel, y - lift * 1.28 - 13, [-7, -3, 6, -5, 8, 2, -5, 4], cream(alpha));
            }
            this.art.applyFrame(this.word, "fx_delivery_arrived", rush ? LOOK.word : LOOK.word * .68);
            const scale = .72 + .38 * Math.sin(Math.min(1, t / .26) * Math.PI / 2) - .1 * t;
            this.word.scale(scale, scale);
            this.word.alpha = Math.min(rush ? 1 : .78, (1 - t) * 2.2);
            const halfWidth = this.word.width * scale / 2, halfHeight = this.word.height * scale / 2;
            this.word.pos(Math.max(halfWidth, Math.min(720 - halfWidth, x + 13)),
                Math.max(layout.mapTop + halfHeight, Math.min(layout.footerTop - halfHeight, y - 96 - 25 * t)));
            depth.push({ id: this.splash.name, node: this.splash, y: y + 1 }, { id: this.word.name, node: this.word, y: y + 124 });
        }
        return depth;
    }

    private drawExpress(layout: GameLayout, hit: Landing["hit"], age: number, depth: WorldItem[]) {
        const { at, radius } = hit, { x, y } = projectBattlePoint(layout, at);
        const scale = battleActorScale(layout, at.y);
        const look = EXPRESS_LOOK, ground = this.splash.graphics, air = this.expressAir.graphics;
        const rgba = (rgb: string, a: number) => `rgba(${rgb},${Math.max(0, Math.min(1, a))})`;
        ground.clear();
        air.clear();
        const edge = 1 - age / look.edgeSeconds;
        if (edge > 0) for (let i = 0; i < look.edgeSegments; i++) {
            // 半径与伤害使用同一个命中事件。留空的短线只标边界，不把道路涂成一整块。
            const angle = (i + .2) * Math.PI * 2 / look.edgeSegments;
            const points = battleCircleArc(layout, at, radius, 5, angle, Math.PI / look.edgeSegments);
            ground.drawLines(0, 0, points, rgba("105,67,35", .6 * edge), 4 * scale);
            ground.drawLines(0, 0, points, rgba("255,222,153", .85 * edge), 2 * scale);
        }
        const squash = age / look.squashSeconds;
        const bag = this.expressBag;
        bag.visible = squash < 1;
        if (bag.visible) {
            const flightWidth = LOOK.bag.peakWidth * EXPRESS_BAG_SCALE * LOOK.bag.landingScale;
            const width = flightWidth + (look.flattenedWidth - flightWidth) * squash;
            const heightScale = 1 - .72 * Math.sqrt(squash);
            this.art.applyFrame(bag, "delivery_bag", LOOK.bag.peakWidth);
            bag.scale(scale * width / LOOK.bag.peakWidth, scale * flightWidth / LOOK.bag.peakWidth * heightScale);
            bag.pos(x, y - 10 * scale * heightScale);
            bag.alpha = Math.min(1, (1 - squash) * 1.8);
            depth.push({ id: bag.name, node: bag, y: y + 125 });
        }
        const flash = 1 - age / look.flashSeconds;
        if (flash > 0)
            ground.drawEllipse(x, y, 35 * scale, 7 * scale, rgba("255,239,193", .7 * flash), null, 0);
        if (age >= look.openingDelay) {
            const open = Math.min(1, (age - look.openingDelay) / look.openingSeconds);
            const fan = 1 - (1 - open) ** 2;
            const fade = (look.seconds - age) / .17;
            for (const side of [-1, 1]) {
                const px = x + side * (10 + look.flapTravel * fan) * scale;
                const py = y - (2 + look.flapRise * Math.sin(Math.PI * open)) * scale;
                const flap = side * scale;
                air.drawPoly(px, py, [-19 * flap, 5 * scale, -15 * flap, -9 * scale, 11 * flap, -15 * scale,
                    31 * flap, -8 * scale, 24 * flap, 5 * scale, 7 * flap, 9 * scale],
                rgba("218,153,84", fade), rgba("110,63,32", fade), 2.5 * scale);
                air.drawLines(px, py, [-14 * flap, -8 * scale, 11 * flap, -13 * scale, 26 * flap, -8 * scale],
                    rgba("255,219,152", fade), 2.4 * scale);
                air.drawLines(px, py, [-18 * flap, 4 * scale, 3 * flap, 4 * scale, 24 * flap, -4 * scale],
                    rgba("149,88,47", .7 * fade), 1.5 * scale);
            }
        }
        const stamp = 1 - age / look.stampSeconds;
        if (stamp > 0) for (const enemy of hit.hurt) {
            const foot = enemyPoint(enemy), p = projectBattlePoint(layout, foot), size = battleActorScale(layout, foot.y);
            ground.drawEllipse(p.x, p.y, (16 - 5 * stamp) * size, (6 - 2 * stamp) * size,
                null, rgba("255,224,164", .8 * stamp), 1.6 * size);
        }
        for (let i = 0; i < look.scraps; i++) {
            const p = (age - look.openingDelay) / (.33 + .04 * (i % 3));
            if (p < 0 || p >= 1) continue;
            const a = (i + .18 * (i % 3)) * Math.PI * 2 / look.scraps;
            const distance = radius * (.12 + (.34 + .07 * (i % 4)) * (1 - (1 - p) ** 2));
            const spot = projectBattlePoint(layout, { x: at.x + Math.cos(a) * distance, y: at.y + Math.sin(a) * distance });
            const lift = (18 + 6 * (i % 4)) * Math.sin(Math.PI * p) * scale;
            const fade = (1 - p) * 2.5;
            if (i % 4 === 2)
                air.drawPoly(spot.x, spot.y - lift, [-6 * scale, scale, -2 * scale, -4 * scale,
                    5 * scale, -3 * scale, 4 * scale, 3 * scale, -scale, 5 * scale],
                rgba("161,194,86", fade), rgba("69,102,46", fade), scale);
            else air.drawEllipse(spot.x, spot.y - lift, 3 * scale, 1.7 * scale, rgba("255,239,199", fade), null, 0);
        }
        depth.push({ id: this.splash.name, node: this.splash, y, ground: true },
            { id: this.expressAir.name, node: this.expressAir, y: y + 124 });
        if (age >= look.wordDelay) {
            const width = this.expressWord.textWidth;
            this.expressWord.visible = true;
            this.expressWord.alpha = Math.min(1, (age - look.wordDelay) / .06, (look.seconds - age) / .13);
            this.expressWord.pos(Math.max(0, Math.min(720 - width, x + 29 * scale - width / 2)),
                Math.max(layout.mapTop + 4, y - (119 + 24 * age / look.seconds) * scale));
            depth.push({ id: this.expressWord.name, node: this.expressWord, y: Infinity });
        }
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
