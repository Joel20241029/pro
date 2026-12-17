import { drawImpactBurst } from "./ImpactBurst";
import { BambooCopter, type copterActionPose } from "./BambooCopter";
import { castSilhouette } from "./HeroGroundShadow";
import { SPECIAL, type SpecialId } from "../config/SpecialNightConfig";
import { FEEDBACK, SHARED_HIT, TOWER_HIT_DRAW_WIDTH } from "./config/FeedbackConfig";
import { Enemy } from "../game/BattleSimulation";
import { drawSteamer, STEAMER, type SteamerPose } from "./GoubuliVisuals";
import { GOUBULI, enemyArt, LIZARD_CHARGE, type EnemyKind } from "../config/EnemyConfig";
import { drawTintedFrame, SpriteFrames } from "./SpriteFrames";
import { ENEMY_LOOKS, type EnemyArtKind } from "./config/EnemyVisualConfig";
import { SPICED_TOWER_FLASH } from "./CombatPresentation";
import { DRAGON_POISON, GROUP_CHAT, MIND_LOCK_TACTIC, tacticDefinition } from "../config/TacticConfig";
import { drawUiGlyph } from "./UiGlyphs";
import { WORLD_ART } from "./config/WorldArtConfig";
import { RULE } from "../config/RuleConfig";
/** 罚站用战技冰晶，摇摆节奏仍按战斗时钟。图标只在池位首次显示时挂载。 */
const MIND_VISUAL = { sway: 2.5, cycle: .55, frame: tacticDefinition(MIND_LOCK_TACTIC).icon } as const;
/** 主闪电从怪物头侧劈向躯干。电弧和主脉在同一逻辑画布内绘制。 */
const ELECTRIC_VISUAL = { fill: "#4c3274", outline: "#c0a9ff", core: "#fff8d9" } as const;
/** 眩晕用直径24的紫色旋涡，和计分金星、闪电麻痹分开辨识。 */
const SLAM_STUN_MARK = { fill: "#654398", outline: "#ebd7ff", swirl: "#fff0dc",
    path: [1, 1, 3, 0, 2, -3, -1, -4, -4, -2, -5, 1, -3, 5, 1, 7, 6, 5, 8, 1, 7, -4, 3, -8, -3, -8] } as const;
/** 下砸压血的头标沿用原怪物状态栏尺寸。臭雾改在足点表现。 */
const ZHAIYI_STATUS = { weakness: "#633c32", arrow: "#ffd1a0" } as const;
const ELECTRIC_BOLT = [-14, -38, 12, -22, -4, -13, 10, -2, -11, 23] as const;
const ELECTRIC_BRANCHES = [
    [12, -22, 25, -17, 17, -10, 28, -1],
    [-4, -13, -19, -10, -15, -1, -27, 8]
] as const;
/** Laya 的批量图片路径会忽略旋转帧的顶点顺序。地图怪物使用同一组双三角形索引还原这类帧。 */
/** 躯干落点取在有效高度中线略下的位置，与巡防命中共用。 */
const BODY_CONTACT_RATIO = .56;
/** 撞头芋的蓄力和冲锋共用地面锚点。冲锋复用两张蹬地帧，按战斗时钟播放。 */
export function lizardActionPose(art: SpriteFrames, enemy: Enemy, tick: number, normalPace: number) {
    const charge = enemy.lizardCharge;
    if (!charge || charge === "spent" || tick < charge.start || tick >= charge.end || enemy.hp <= 0) return undefined;
    if (tick < charge.dash) return { dash: false, body: "enemy_taro_windup_00" };
    return { dash: true, body: art.frameId("enemy_taro_dash", (tick - charge.dash) * RULE.step / normalPace) };
}
export type EnemyActionPose = { steamer?: SteamerPose; body?: string; dash?: boolean; art?: EnemyArtKind; bodyShift?: number; copter?: NonNullable<ReturnType<typeof copterActionPose>>["copter"] };
/** 少量贴地砂尘只跟随冲锋动作，坐标为现行96单位怪物画布。 */
const LIZARD_DUST = { fill: "rgba(248,206,136,.66)", shadow: "rgba(192,129,56,.36)", gap: 34, lift: 8, trailLift: 53 } as const;
/** 怪物身体、初次命中和弹花弧线使用同一特殊波缩放，避免巨怪的挂粒从身体中间弹开。 */
export function enemyDisplayScale(e: Enemy, special?: SpecialId) {
    return e.giant ? SPECIAL.giant.scale * (.76 + .24 * Math.max(0, e.hp) / e.maxHp) :
        e.generation !== undefined ? SPECIAL.split.size[e.generation] : e.guide ? 1.5 :
        e.champion || special === "TOUR" ? 1.19 : 1;
}
// 倒带会让从半路入场的怪物走过负距离。正模使行走、命中和脚下投影始终指向同一帧。
function walkIndex(distance: number, stride: number, count: number) {
    const index = Math.floor(distance / stride * count) % count;
    return index < 0 ? index + count : index;
}
export function enemyImpactLift(art: SpriteFrames, enemy: Enemy, action?: EnemyActionPose, contactRatio = BODY_CONTACT_RATIO): number {
    const kind = action?.art ?? enemyArt(enemy.kind);
    if (kind === GOUBULI.kind) return STEAMER.unit * STEAMER.size / STEAMER.canvas *
        (STEAMER.contact + (BODY_CONTACT_RATIO - contactRatio) * 342);
    const definition = art.enemyLayouts[kind];
    const scale = ENEMY_LOOKS[kind].size / definition.canvas;
    const index = walkIndex(enemy.walkDistance, definition.stride * scale, definition.frames.length);
    const frame = definition.frames[index], bounds = art.contentBounds(action?.body ?? frame.body);
    const bodyY = frame.y + (bounds.trimOffset.y + bounds.rect.h * contactRatio) * definition.canvas / bounds.sourceSize.h;
    return (definition.foot.y - bodyY + (action?.copter?.lift ?? 0)) * scale;
}
/** 一个敌人一个复用容器；阴影和帧序列共用源画布、脚底与父变换。
 * 每个池位只在换帧/换身份时重绘，绝不逐步创建纹理或滤镜。
 */
export class EnemyVisuals {
    private key = "";
    private body = new Laya.Sprite();
    private rewindMark?: Laya.Sprite;
    private echo?: Laya.Sprite;
    private rotor?: BambooCopter;
    private mark?: Laya.Sprite;
    private guest?: Laya.Sprite;
    private guestBadge = "";
    private kernel?: Laya.Sprite;
    private kernelLift = 0;
    private poisonMark?: Laya.Sprite;
    groupMark?: Laya.Sprite;
    private groupBurst?: Laya.Sprite;
    private okraSlowMark?: Laya.Sprite;
    private patrolImpact?: Laya.Sprite;
    private heroImpact?: Laya.Sprite;
    private spiceMark?: Laya.Sprite;
    private deliveryTracks?: Laya.Sprite;
    private spiceFlash?: Laya.Sprite;
    private paralysisMark?: Laya.Sprite;
    private slamStunMark?: Laya.Sprite;
    private stenchPuff?: Laya.Sprite;
    private weaknessMark?: Laya.Sprite;
    private statusHead?: Laya.Point;
    private readonly activeMarks: Laya.Sprite[] = [];
    private electricImpact?: Laya.Sprite;
    private lizardDust?: Laya.Sprite;
    constructor(readonly node: Laya.Sprite, private art: SpriteFrames) {
        this.body.name = "EnemyBody"; this.body.mouseEnabled = false;
        node.addChild(this.body);
    }
    draw(kind: EnemyKind, seed: number, walkDistance: number, mirror: boolean, flashing = false, death?: { scaleY: number; alpha: number }, shake = 0, mindTime?: number, poisoned = false, okraSlowed = false, patrolImpactAge?: number, patrolAir?: { lift: number; degrees: number; ceiling?: { nominal: number; space: number } }, heroImpactAge?: number, electric?: { paralyzed: boolean; age?: number }, spiced = false,
        zhaiyi?: { stenchTime?: number; weakened: boolean }, deliverySlow = false, spiceFlashAge?: number, depthScale = 1, action?: EnemyActionPose, starfruitImpactAge?: number, slamStunned = false, groupAge?: number, popcorn?: { age: number; hot: boolean }, guest?: Enemy,
        groupIndex = 0, rewindAge?: number, trail = false) {
        const artKind = action?.art ?? enemyArt(kind);
        const steamer = action?.steamer;
        const layout = this.art.enemyLayouts[artKind];
        const definition = artKind === GOUBULI.kind ? STEAMER : layout;
        const look = artKind === GOUBULI.kind ? STEAMER : ENEMY_LOOKS[artKind];
        if (!definition) throw new Error("未声明的怪物布局：" + kind);
        const baseScale = look.size / definition.canvas, scale = baseScale * depthScale;
        const index = steamer ? steamer.step : walkIndex(walkDistance, layout.stride * baseScale, layout.frames.length);
        const walking = steamer ? STEAMER.anchor : layout.frames[index];
        const frame = action?.body ? { ...walking, body: action.body } : walking;

        // 复用节点必须在缓存提前返回前恢复透明度/高度，尸体不能污染下一个活怪。
        this.node.scale(mirror ? -scale : scale, scale * (death ? death.scaleY : 1));
        this.node.alpha = death ? death.alpha : 1;
        const phase = mindTime === undefined ? 0 : mindTime / MIND_VISUAL.cycle * Math.PI * 2 + seed % 7;
        const bodyShift = (shake + (mindTime === undefined ? 0 : MIND_VISUAL.sway * Math.sin(phase))) / (mirror ? -scale : scale) +
            (action?.bodyShift ?? 0);
        const canvas = definition.canvas;
        const flight = action?.copter;
        if (flight) (this.rotor ??= new BambooCopter(this.body)).draw(flight);
        else if (this.rotor) this.rotor.node.visible = false;
        if (kind === LIZARD_CHARGE.kind && action?.dash !== undefined && !death && !patrolAir) {
            if (!this.lizardDust) {
                this.lizardDust = new Laya.Sprite();
                this.lizardDust.name = "LizardChargeDust";
                this.lizardDust.mouseEnabled = false;
                this.node.addChildAt(this.lizardDust, 0);
            }
            const dust = this.lizardDust, look = LIZARD_DUST;
            dust.visible = true;
            dust.pos(definition.foot.x, definition.foot.y);
            dust.graphics.clear();
            if (action.dash) {
                dust.graphics.drawEllipse(0, -look.trailLift, 9, 6, look.shadow, null, 0);
                dust.graphics.drawEllipse(-5, -look.trailLift + 5, 7, 4, look.fill, null, 0);
            } else {
                dust.graphics.drawEllipse(-look.gap, -look.lift, 6, 3, look.fill, null, 0);
                dust.graphics.drawEllipse(look.gap, -look.lift, 6, 3, look.fill, null, 0);
            }
        } else if (this.lizardDust) this.lizardDust.visible = false;
        const stenchTime = death ? undefined : zhaiyi?.stenchTime, weakened = !death && zhaiyi?.weakened === true;
        const inGroup = groupAge !== undefined && !death;
        const badge = !guest || death ? "" : guest.guide ? "guide" : guest.champion ? "champion" : guest.escorted ? "escorted" :
            guest.bag !== undefined ? "bag" + guest.bag : "";
        const rewinding = rewindAge !== undefined && !death;
        const hasStatus = rewinding || !!badge || !!popcorn || mindTime !== undefined || okraSlowed || poisoned || inGroup ||
            electric?.paralyzed || spiced || weakened || slamStunned;
        const bounds = hasStatus || patrolImpactAge !== undefined || patrolAir ||
            heroImpactAge !== undefined || starfruitImpactAge !== undefined || electric?.age !== undefined || spiceFlashAge !== undefined
            ? this.art.contentBounds(action?.body ?? frame.body) : null;
        const spriteUnit = bounds ? canvas / bounds.sourceSize.h : 0;
        const headY = steamer ? definition.foot.y - 586 * STEAMER.unit : frame.y + (bounds ? bounds.trimOffset.y * spriteUnit : 0);
        const impactY = steamer ? definition.foot.y - STEAMER.contact * STEAMER.unit : headY + (bounds ? bounds.rect.h * BODY_CONTACT_RATIO * spriteUnit : 0);
        const cap = patrolAir?.ceiling;
        const headHeight = (definition.foot.y - headY) * scale;
        const factor = cap ? Math.max(0, Math.min(1, (cap.space - headHeight) / cap.nominal)) : 1;
        const lift = patrolAir ? patrolAir.lift * factor / scale : flight?.lift ?? 0;
        // 只转身体，根节点的阴影和地面深度不离开脚点轨迹。
        if (cap) {
            // 回抛不转身体，直接沿原脚点抬升，换帧时也没有旋转轴偏移。
            this.body.pivot(0, 0);
            this.body.pos(bodyShift, -lift);
            this.body.rotation = 0;
        } else if (patrolAir) {
            this.body.pivot(definition.foot.x, impactY);
            this.body.pos(definition.foot.x + bodyShift, impactY - lift);
            this.body.rotation = (mirror ? -1 : 1) * patrolAir.degrees;
        } else if (flight) {
            this.body.pivot(flight.mountX, flight.mountY);
            this.body.pos(flight.mountX + bodyShift, flight.mountY - lift);
            this.body.rotation = flight.degrees;
        } else {
            this.body.pivot(0, 0);
            this.body.pos(bodyShift, 0);
            this.body.rotation = 0;
        }
        if (!death && deliverySlow && !patrolAir) {
            if (!this.deliveryTracks) {
                const tracks = this.deliveryTracks = new Laya.Sprite();
                tracks.name = "DeliverySlowTracks";
                tracks.mouseEnabled = false;
                tracks.graphics.drawEllipse(-7, 2, 9, 2.8, "rgba(108,62,35,.68)", "#e9b776", 1);
                tracks.graphics.drawEllipse(7, 5, 7, 2.2, "rgba(108,62,35,.60)", "#e9b776", 1);
                this.node.addChildAt(tracks, 0);
            }
            this.deliveryTracks.visible = true;
            this.deliveryTracks.pos(definition.foot.x, definition.foot.y);
            this.deliveryTracks.scale(1 / scale, 1 / scale);
        } else if (this.deliveryTracks) this.deliveryTracks.visible = false;
        const style = FEEDBACK.enemyStatus, marks = this.activeMarks;
        marks.length = 0;
        if (rewinding) {
            if (!this.rewindMark) {
                const arrow = this.rewindMark = this.node.addChild(new Laya.Sprite());
                arrow.name = "RewindArrows";
                arrow.size(37, 26).pivot(18.5, 13);
                arrow.mouseEnabled = false;
                for (const x of [2, 18]) {
                    arrow.graphics.drawPoly(x, 2, [15,0,0,11,15,22], "#ffbe22", "#703415", 3);
                    arrow.graphics.drawLine(x+5,12,x+13,6,"#fff6a1",3);
                }
            }
            this.rewindMark.alpha = .83 + .17 * Math.cos(rewindAge * 21);
            marks.push(this.rewindMark);
        } else if (this.rewindMark) this.rewindMark.visible = false;

        // 仅在移动期间画两帧淡影，空中小怪使用实际离地高度，复用容器不保留上一个目标的痕迹。
        if (rewinding && trail) {
            const echo = this.echo ??= this.node.addChildAt(new Laya.Sprite(), 0);
            echo.mouseEnabled = false;
            echo.name = "RewindTrail";
            echo.visible = true;
            echo.pos(bodyShift, -lift);
            const g = echo.graphics, tex = this.art.get(frame.body);
            g.clear();
            for (let i = 2; i > 0; i--)
                if (steamer) drawSteamer(g, this.art, steamer, STEAMER.foot.x, STEAMER.foot.y + canvas * i * .15, STEAMER.unit,
                    i === 1 ? "#ffdf9955" : "#ffb56326", false);
                else drawTintedFrame(g, tex, frame.x, frame.y + canvas * i * .15, canvas, canvas, i === 1 ? "#ffdf9955" : "#ffb56326");
            if (!flight && !patrolAir) for (const side of [-1,1]) {
                const time = (rewindAge * 4 + seed % 7 / 7 + side * .13 + 1) % 1;
                g.drawEllipse(definition.foot.x + side * canvas * (.09 + time * .17),
                    definition.foot.y + canvas * time * .11, 8 * (1-time), 5 * (1-time), "#ffdf9e9e", null, 0);
            }
        } else if (this.echo) this.echo.visible = false;
        let groupZoom = 1, groupLift = 0;
        if (inGroup) {
            const { size, flashScale, popSeconds, peak, lift } = FEEDBACK.groupMark;
            if (!this.groupMark) {
                this.groupMark = new Laya.Sprite();
                this.groupMark.name = "GroupChatMark";
                this.groupMark.mouseEnabled = false;
                this.groupMark.size(size, size).pivot(size / 2, size / 2);
                // 光圈和四个闪点只画一次，节点复用时只更新透明度和缩放。
                const burst = this.groupBurst = this.groupMark.addChild(new Laya.Sprite());
                burst.pos(size / 2, size / 2);
                burst.mouseEnabled = false;
                burst.graphics.drawCircle(0, 0, 20, null, "#158456", 4);
                burst.graphics.drawCircle(0, 0, 20, null, "#d9ff9a", 2.6);
                for (const [x, y] of [[-21, -15], [20, -16], [21, 14], [-20, 16]])
                    burst.graphics.drawPoly(x, y, [0,-5, 1.5,-1.5, 4,0, 1.5,1.5, 0,5, -1.5,1.5, -4,0, -1.5,-1.5], "#fff8aa", "#248457", 1);
                drawUiGlyph(this.groupMark, GROUP_CHAT.icon, size, size);
                // 先按同一个头顶状态行排版。地图在脚点定位后把群标单独提到前景。
                this.node.addChildAt(this.groupMark, this.node.getChildIndex(this.body) + 1);
            }
            // 入群时按顺序分批起跳，链环当帧就出现。
            const stagger = (groupIndex % 5) * .023;
            const t = Math.max(0, Math.min(1, (groupAge - stagger) / (popSeconds - stagger)));
            const pop = Math.sin(Math.PI * (1 - (1 - t) ** 3));
            groupZoom = t < 1 ? 1 + (peak - 1) * pop : flashing ? flashScale : 1;
            groupLift = lift * pop;
            const burst = this.groupBurst!;
            burst.visible = t > 0 && t < .72;
            if (burst.visible) {
                const radius = (.70 + 1.12 * (1 - (1 - t) ** 2)) / groupZoom;
                burst.scale(radius, radius);
                burst.alpha = (1 - (t / .72) ** 2) * .85;
            }
            marks.push(this.groupMark);
        } else if (this.groupMark) this.groupMark.visible = false;
        if (mindTime !== undefined) {
            if (!this.mark) {
                this.mark = new Laya.Sprite();
                this.mark.name = "MindLockMark"; this.mark.mouseEnabled = false;
                this.art.applyFrame(this.mark, MIND_VISUAL.frame, style.size);
                this.mark.pivot(style.size / 2, this.mark.height / 2);
                this.node.addChild(this.mark);
            }
            marks.push(this.mark);
            this.mark.rotation = Math.sin(phase) * 12;
        } else if (this.mark) this.mark.visible = false;
        if (okraSlowed) {
            if (!this.okraSlowMark) {
                this.okraSlowMark = new Laya.Sprite();
                this.okraSlowMark.name = "OkraSlowMark";
                this.okraSlowMark.mouseEnabled = false;
                const { alpha, frame } = FEEDBACK.okraSlowMark;
                this.art.applyFrame(this.okraSlowMark, frame, style.size);
                this.okraSlowMark.pivot(style.size / 2, this.okraSlowMark.height / 2);
                this.okraSlowMark.alpha = alpha;
                this.node.addChild(this.okraSlowMark);
            }
            marks.push(this.okraSlowMark);
        } else if (this.okraSlowMark) this.okraSlowMark.visible = false;
        if (poisoned) {
            const { size } = FEEDBACK.poisonMark;
            if (!this.poisonMark) {
                this.poisonMark = new Laya.Sprite();
                this.poisonMark.name = "DragonPoisonMark";
                this.poisonMark.mouseEnabled = false;
                this.poisonMark.size(size, size).pivot(size / 2, size / 2);
                drawUiGlyph(this.poisonMark, DRAGON_POISON.icon, size, size);
                this.node.addChild(this.poisonMark);
            }
            marks.push(this.poisonMark);
        } else if (this.poisonMark) this.poisonMark.visible = false;
        if (electric?.paralyzed) {
            if (!this.paralysisMark) {
                const mark = this.paralysisMark = new Laya.Sprite();
                mark.name = "ParalysisMark";
                mark.mouseEnabled = false;
                mark.size(style.size, style.size);
                mark.graphics.drawCircle(0, 0, style.size / 2, ELECTRIC_VISUAL.fill, ELECTRIC_VISUAL.outline, 1.5);
                mark.graphics.drawPoly(0, 0, [1, -9, -6, 1, -1, 1, -3, 9, 7, -2, 2, -2, 4, -9], ELECTRIC_VISUAL.core);
                this.node.addChild(mark);
            }
            marks.push(this.paralysisMark);
        } else if (this.paralysisMark) this.paralysisMark.visible = false;
        if (spiced) {
            if (!this.spiceMark) {
                const mark = this.spiceMark = new Laya.Sprite();
                mark.name = "ErnanSpiceMark";
                mark.mouseEnabled = false;
                this.art.applyFrame(mark, style.spiceFrame, style.size);
                mark.pivot(style.size / 2, mark.height / 2);
                this.node.addChild(mark);
            }
            marks.push(this.spiceMark);
        } else if (this.spiceMark) this.spiceMark.visible = false;
        if (weakened) {
            if (!this.weaknessMark) {
                const mark = this.weaknessMark = new Laya.Sprite();
                mark.name = "ZhaiyiWeaknessMark";
                mark.mouseEnabled = false;
                mark.size(style.size, style.size);
                mark.graphics.drawCircle(0, 0, style.size / 2, ZHAIYI_STATUS.weakness, ZHAIYI_STATUS.arrow, 1.5);
                mark.graphics.drawLines(0, 0, [0, -6, 0, 5, -5, 0, 0, 5, 5, 0], ZHAIYI_STATUS.arrow, 2);
                this.node.addChild(mark);
            }
            marks.push(this.weaknessMark);
        } else if (this.weaknessMark) this.weaknessMark.visible = false;
        if (slamStunned) {
            if (!this.slamStunMark) {
                const mark = this.slamStunMark = new Laya.Sprite();
                mark.name = "MaguochengStunMark";
                mark.mouseEnabled = false;
                const { fill, outline, swirl, path } = SLAM_STUN_MARK;
                mark.size(style.size, style.size);
                mark.graphics.drawCircle(0, 0, style.size / 2, fill, outline, 1.5);
                mark.graphics.drawLines(0, 0, [...path], swirl, 2);
                this.node.addChild(mark);
            }
            marks.push(this.slamStunMark);
        } else if (this.slamStunMark) this.slamStunMark.visible = false;
        if (popcorn && popcorn.age >= FEEDBACK.contactSeconds) {
            if (!this.kernel) {
                this.kernel = this.node.addChild(new Laya.Sprite());
                this.kernel.mouseEnabled = false;
                this.kernel.name = "PopcornKernel";
            }
            const { hot, age } = popcorn, rise = Math.min(1, Math.max(0, age - FEEDBACK.contactSeconds) / .24);
            const size = (hot ? 38 : 32) + Math.sin(rise * Math.PI) * 8 + (hot ? 2 * Math.sin(age * 22) : 0);
            this.art.applyFrame(this.kernel, hot ? "fx_popcorn_hot" : "fx_tower_popcorn", size);
            const spark = this.kernel.graphics;
            spark.clear();
            if (hot) {
                for (let j = 0; j < 3; j++) {
                    const a = j * Math.PI * 2 / 3 + age * 3;
                    const x = size / 2 + 23 * Math.cos(a), y = size / 2 + 22 * Math.sin(a);
                    const r = 3 + Math.sin(age * 15 + j);
                    spark.drawPoly(x, y, [0,-r, 1,-1, r,0, 1,1, 0,r, -1,1, -r,0, -1,-1], "#fffcdc", "#ec8f17", 1);
                }
            }
            this.kernelLift = 9 * Math.sin(rise * Math.PI) - 50 * (1 - rise) ** 3;
            this.kernel.rotation = hot ? 14 * Math.sin(age * 50) : 10 * Math.cos(age * 14);
            marks.push(this.kernel);
        } else if (this.kernel) this.kernel.visible = false;
        if (badge) {
            const mark = this.guest ??= this.node.addChild(new Laya.Sprite());
            mark.visible = true;
            if (badge !== this.guestBadge) {
                this.guestBadge = badge;
                const size = badge === "guide" ? 39 : badge === "bag0" || badge === "escorted" ? 23 : 32;
                mark.name = "SpecialMark:" + badge;
                mark.size(size,size).pivot(size/2,size/2); mark.mouseEnabled = false;
                const g = mark.graphics;
                g.clear();
                const dark = "#532b29", gold = "#ffda58";
                if (badge === "guide") {
                    g.drawLine(7,2,7,38,dark,6); g.drawLine(7,2,7,38,gold,2);
                    g.drawPoly(7,4,[0,0,30,4,22,12,30,21,0,18],"#fa5142",dark,2);
                    g.drawCircle(18,14,4,gold);
                } else if (badge === "champion") {
                    g.drawPoly(1,3,[0,3,9,10,15,0,21,10,30,3,27,22,3,22],gold,dark,2);
                    g.drawCircle(16,17,3,"#ff593a");
                } else if (badge === "escorted") {
                    g.drawPoly(1,1,[10,0,20,4,17,15,10,21,3,15,0,4],"#80cffa","#40416b",2);
                    g.drawLine(11,5,11,16,"#fffbdc",3);
                } else {
                    const tint = ["#daa168","#d0e6ff","#ffcb22","#ff8651"][guest!.bag!];
                    const r = size/2;
                    g.drawPoly(r,1,[-r*.6,0,r*.6,0,r*.25,r*.55,-r*.25,r*.55],tint,dark,2);
                    g.drawEllipse(r,r*1.22,r*.86,r*.7,tint,dark,2);
                    g.drawCircle(r,r*1.22,r*.36,gold,dark,1);
                    g.drawLine(r-2,r*1.22,r+2,r*1.22,dark,2);
                }
            }
            marks.push(mark);
        } else if (this.guest) this.guest.visible = false;
        if (marks.length) {
            // 只投影头点，图标本身不继承击飞旋转、左右翻转或远近缩放。
            const aboveRotor = flight && flight.drop < .6;
            const head = patrolAir || flight
                ? this.body.toParentPoint((this.statusHead ??= new Laya.Point()).setTo(
                    aboveRotor ? flight.mountX : definition.foot.x,
                    aboveRotor ? flight.mountY - (flight.stem + 18 * flight.k) * flight.unit : headY)) : null;
            this.layoutMarks(head?.x ?? definition.foot.x, head?.y ?? headY, scale, mirror, groupZoom, groupLift);
        }
        if (spiceFlashAge !== undefined && spiceFlashAge < SPICED_TOWER_FLASH) {
            if (!this.spiceFlash) {
                const flash = this.spiceFlash = new Laya.Sprite();
                flash.name = "ErnanTowerSpiceFlash";
                flash.mouseEnabled = false;
                for (const side of [-1, 1])
                    flash.graphics.drawLines(0, 0, [side * 7, -1, side * 13, -7, side * 19, -13],
                        side === 1 ? "#ffe1a0" : "#ff954c", 2.3);
                this.node.addChild(flash);
            }
            const t = spiceFlashAge / SPICED_TOWER_FLASH, size = (.82 + t * .40) / scale;
            this.spiceFlash.pos(definition.foot.x + bodyShift, impactY - lift);
            this.spiceFlash.scale((mirror ? -1 : 1) * size, size);
            this.spiceFlash.alpha = 1 - t;
            this.spiceFlash.visible = true;
        } else if (this.spiceFlash) this.spiceFlash.visible = false;
        if (stenchTime !== undefined) {
            if (!this.stenchPuff) {
                const puff = this.stenchPuff = new Laya.Sprite();
                puff.name = "ZhaiyiStenchPuff";
                puff.mouseEnabled = false;
                const size = WORLD_ART.zhaiyiStench.contactWidth;
                puff.graphics.drawTexture(this.art.get(WORLD_ART.zhaiyiStench.frame), -size / 2, -size * .50, size, size * .84);
                this.node.addChild(puff);
            }
            const age = (stenchTime / WORLD_ART.zhaiyiStench.contactSeconds + (seed >>> 0) % 7 / 7) % 1;
            const size = (.82 + .34 * age) / scale;
            this.stenchPuff.visible = true;
            this.stenchPuff.pos(definition.foot.x, definition.foot.y - (3 + 16 * age) / scale);
            this.stenchPuff.scale(mirror ? -size : size, size);
            this.stenchPuff.alpha = .27 + .53 * Math.min(1, age / .17, (1 - age) / .43);
        } else if (this.stenchPuff) this.stenchPuff.visible = false;
        if (electric?.age !== undefined && electric.age < FEEDBACK.electricImpactSeconds) {
            if (!this.electricImpact) {
                const impact = this.electricImpact = new Laya.Sprite();
                impact.name = "ElectricBatonImpact";
                impact.mouseEnabled = false;
                for (const points of ELECTRIC_BRANCHES) {
                    impact.graphics.drawLines(0, 0, [...points], "#46358c", 5);
                    impact.graphics.drawLines(0, 0, [...points], "#8ceeff", 2.5);
                }
                impact.graphics.drawLines(0, 0, [...ELECTRIC_BOLT], "#46358c", 9);
                impact.graphics.drawLines(0, 0, [...ELECTRIC_BOLT], "#81dfff", 6);
                impact.graphics.drawLines(0, 0, [...ELECTRIC_BOLT], ELECTRIC_VISUAL.core, 3.4);
                this.node.addChild(impact);
            }
            const age = electric.age / FEEDBACK.electricImpactSeconds;
            const impact = this.electricImpact, squash = death?.scaleY ?? 1;
            const size = (.85 + age * .32) / scale;
            impact.visible = true;
            impact.pos(definition.foot.x, impactY);
            impact.scale((mirror ? -1 : 1) * size, size / Math.max(.20, squash));
            impact.rotation = Math.floor(age * 4) % 2 ? -8 : 6;
            impact.alpha = 1 - age * age;
        } else if (this.electricImpact) this.electricImpact.visible = false;
        if (patrolImpactAge !== undefined) {
            if (!this.patrolImpact) {
                this.patrolImpact = new Laya.Sprite();
                this.patrolImpact.name = "PatrolImpact";
                this.patrolImpact.mouseEnabled = false;
                this.node.addChild(this.patrolImpact);
            }
            const impact = this.patrolImpact;
            const hit = FEEDBACK.patrolHit, progress = patrolImpactAge / hit.seconds;
            drawImpactBurst(impact, this.art, SHARED_HIT.core, SHARED_HIT.size * hit.frameSizeScale, progress);
            // 落点随身体抖动和压扁，命中帧本身维持屏幕比例。
            impact.pos(definition.foot.x + bodyShift, impactY - lift);
            impact.scale((mirror ? -1 : 1) / scale, 1 / (scale * (death?.scaleY ?? 1)));
            impact.visible = true;
        } else if (this.patrolImpact) this.patrolImpact.visible = false;
        const sharedHitAge = starfruitImpactAge ?? heroImpactAge;
        if (sharedHitAge !== undefined) {
            if (!this.heroImpact) {
                this.heroImpact = new Laya.Sprite();
                this.heroImpact.name = "HeroArrowImpact";
                this.heroImpact.mouseEnabled = false;
                this.node.addChild(this.heroImpact);
            }
            const impact = this.heroImpact, squash = death?.scaleY ?? 1, shared = SHARED_HIT;
            const width = starfruitImpactAge === undefined ? shared.size * shared.scale : TOWER_HIT_DRAW_WIDTH.STARFRUIT;
            drawImpactBurst(impact, this.art, shared.core, width, sharedHitAge * FEEDBACK.impact.fps / FEEDBACK.impact.frameCount);
            impact.pos(definition.foot.x + bodyShift, impactY - lift);
            impact.scale((mirror ? -1 : 1) / scale, 1 / (scale * squash));
            impact.visible = true;
        } else if (this.heroImpact) this.heroImpact.visible = false;
        // 高度分档只影响地影，镜像、昼夜、闪白及复用状态都参与缓存判定。
        const heightBand = Math.max(0, Math.min(12, Math.round(lift / canvas * 12)));
        const key = `${artKind}:${frame.body}:${flashing}:${mirror}:${heightBand}:${this.art.darkGround}:${!!guest?.giant}`;
        const poseKey = steamer ? key + ":" + index + ":" + steamer.fired + ":" + steamer.time : key;
        if (poseKey === this.key) return;
        this.key = poseKey;
        this.node.size(canvas, canvas).pivot(definition.foot.x, definition.foot.y);
        this.node.graphics.clear();
        this.body.size(canvas, canvas);
        this.body.graphics.clear();
        // 小怪和首领只保留按当前帧绘制的斜影，受击红闪只作用于身体。
        const strength = (1 - heightBand / 16) * (this.art.darkGround ? .5 : 1);
        const foot = definition.foot, texture = this.art.get(frame.body);
        if (steamer) {
            const width = 562 * STEAMER.unit;
            castSilhouette(this.node.graphics, texture, foot.x, foot.y, width, texture.sourceWidth / 2,
                texture.sourceHeight * 1.23, .23 * strength, false, mirror);
            drawSteamer(this.body.graphics, this.art, steamer, foot.x, foot.y, STEAMER.unit, flashing ? FEEDBACK.flashColor : "#ffffff");
            return;
        }
        const unit = texture.sourceWidth / canvas;
        castSilhouette(this.node.graphics, texture, foot.x, foot.y, canvas,
            (foot.x - frame.x) * unit, (foot.y - frame.y) * unit, .23 * strength, false, mirror);
        if (guest?.giant && !heightBand) {
            // 六帧史莱姆每半个步周期压地一次，尘土只画在后层的两侧，随帧缓存，不改变脚点。
            const ground = this.node.graphics, w = layout.shadow.width;
            const step = index % 3;
            if (step && layout.frames.length === 6) for (const side of [-1, 1]) {
                const x = foot.x + side * w * (.39 + .09 * step);
                ground.drawEllipse(x, foot.y - w * .025 * step, w * .082, w * .032,
                    step === 1 ? "rgba(248,195,116,.56)" : "rgba(244,179,104,.28)", null, 0);
                ground.drawCircle(x + side * w * .07, foot.y - w * .072, w * .018, "rgba(255,222,154,.45)");
            }
        }
        drawTintedFrame(this.body.graphics, texture, frame.x, frame.y, canvas, canvas, flashing ? FEEDBACK.flashColor : "#ffffff");
    }

    /** 每种状态每帧至多入列一次。上排优先放会向上弹出的群标，按当帧宽度给邻标让位。 */
    private layoutMarks(x: number, y: number, scale: number, mirror: boolean, groupZoom: number, groupLift: number) {
        const marks = this.activeMarks, style = FEEDBACK.enemyStatus;
        const upper = marks.length > style.singleRowLimit ? Math.floor(marks.length / 2) : 0;
        const unitX = (mirror ? -1 : 1) / scale;
        for (let first = 0; first < marks.length;) {
            const end = first < upper ? upper : marks.length;
            const rowY = style.lift + (first < upper ? style.rowStep : 0);
            let width = (end - first - 1) * style.gap;
            for (let i = first; i < end; i++) {
                const mark = marks[i];
                width += mark.width * (mark === this.groupMark ? groupZoom : 1);
            }
            let left = -width / 2;
            for (let i = first; i < end; i++) {
                const mark = marks[i], group = mark === this.groupMark;
                const zoom = group ? groupZoom : 1;
                const size = mark.width * zoom;
                mark.visible = true;
                mark.pos(x + (left + size / 2) * unitX, y - (rowY + (group ? groupLift : mark === this.kernel ? this.kernelLift : 0)) / scale);
                mark.scale(unitX * zoom, zoom / scale);
                left += size + style.gap;
            }
            first = end;
        }
    }
}
