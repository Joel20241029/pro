import { FEEDBACK, TOWER_IMPACT, TOWER_IMPACT_SCALE } from "./config/FeedbackConfig";
import { Enemy } from "../game/BattleSimulation";
import { EnemyKind } from "../config/EnemyConfig";
import { SpriteFrames } from "./SpriteFrames";
import { ENEMY_LOOKS, type EnemyArtKind } from "./config/EnemyVisualConfig";
import { SPICED_TOWER_FLASH, type ZhouLoveCue } from "./CombatPresentation";
import { DRAGON_POISON } from "../config/TacticConfig";
import { drawUiGlyph } from "./UiGlyphs";
import { WORLD_ART } from "./config/WorldArtConfig";
import { LIZARD_CHARGE } from "../config/EnemyConfig";
import { RULE } from "../config/RuleConfig";
/** 留诊只摆动身体，脚底阴影、受击点与头顶的状态符号保留同一地图锚点。 */
const MIND_VISUAL = { sway: 2.5, cycle: .55, markSize: 24, violet: "#6739a2", light: "#f3dcff" } as const;
/** 主闪电从怪物头侧劈向躯干。电弧和主脉在同一逻辑画布内绘制。 */
const ELECTRIC_VISUAL = { markSize: 24, fill: "#4c3274", outline: "#c0a9ff", core: "#fff8d9" } as const;
/** 下砸压血的头标沿用原怪物状态栏尺寸。臭雾改在足点表现。 */
const ZHAIYI_STATUS = { radius: 11, weakness: "#633c32", arrow: "#ffd1a0" } as const;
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
export type EnemyActionPose = { body?: string; dash?: boolean; art?: EnemyArtKind; bodyShift?: number };
/** 少量贴地砂尘只跟随冲锋动作，坐标为现行96单位怪物画布。 */
const LIZARD_DUST = { fill: "rgba(248,206,136,.66)", shadow: "rgba(192,129,56,.36)", gap: 34, lift: 8, trailLift: 53 } as const;
export function enemyImpactLift(art: SpriteFrames, enemy: Enemy, action?: EnemyActionPose): number {
    const kind = action?.art ?? enemy.kind;
    const definition = art.enemyLayouts[kind];
    const scale = ENEMY_LOOKS[kind].size / definition.canvas;
    const index = Math.floor(enemy.walkDistance / (definition.stride * scale) * definition.frames.length) % definition.frames.length;
    const frame = definition.frames[index], bounds = art.contentBounds(action?.body ?? frame.body);
    const bodyY = frame.y + (bounds.trimOffset.y + bounds.rect.h * BODY_CONTACT_RATIO) * definition.canvas / bounds.sourceSize.h;
    return (definition.foot.y - bodyY) * scale;
}
const ROTATED_QUAD = new Uint16Array([0, 1, 2, 0, 2, 3]);
const rotatedMeshes = new WeakMap<Laya.Texture, Map<string, { vertices: Float32Array; uv: Float32Array }>>();
/** 一个敌人一个复用容器；阴影和帧序列共用源画布、脚底与父变换。
 * 每个池位只在换帧/换身份时重绘，绝不逐步创建纹理或滤镜。
 */
export class EnemyVisuals {
    private key = "";
    private body = new Laya.Sprite();
    private mark?: Laya.Sprite;
    private loveCue?: Laya.Sprite;
    private poisonMark?: Laya.Sprite;
    private frostMark?: Laya.Sprite;
    private burstImpact?: Laya.Sprite;
    private patrolImpact?: Laya.Sprite;
    private heroImpact?: Laya.Sprite;
    private spiceMark?: Laya.Sprite;
    private deliveryTracks?: Laya.Sprite;
    private spiceFlash?: Laya.Sprite;
    private paralysisMark?: Laya.Sprite;
    private stenchPuff?: Laya.Sprite;
    private weaknessMark?: Laya.Sprite;
    private statusHead?: Laya.Point;
    private electricImpact?: Laya.Sprite;
    private lizardDust?: Laya.Sprite;
    constructor(readonly node: Laya.Sprite, private art: SpriteFrames) {
        this.body.name = "EnemyBody"; this.body.mouseEnabled = false;
        node.addChild(this.body);
    }
    draw(kind: EnemyKind, seed: number, walkDistance: number, mirror: boolean, flashing = false, death?: { scaleY: number; alpha: number }, shake = 0, mindTime?: number, love?: ZhouLoveCue, poisoned = false, burstAge?: number, frosted = false, patrolImpactAge?: number, patrolAir?: { lift: number; degrees: number; ceiling?: { nominal: number; space: number } }, heroImpactAge?: number, electric?: { paralyzed: boolean; age?: number }, spiced = false,
        zhaiyi?: { stenchTime?: number; weakened: boolean }, deliverySlow = false, spiceFlashAge?: number, depthScale = 1, action?: EnemyActionPose) {
        const artKind = action?.art ?? kind;
        const definition = this.art.enemyLayouts[artKind], look = ENEMY_LOOKS[artKind];
        if (!definition) throw new Error("未声明的怪物布局：" + kind);
        const baseScale = look.size / definition.canvas, scale = baseScale * depthScale;
        const index = Math.floor(walkDistance / (definition.stride * baseScale) * definition.frames.length) % definition.frames.length;
        const walking = definition.frames[index];
        const frame = action?.body ? { ...walking, body: action.body } : walking;
        const key = `${artKind}:${frame.body}:${flashing}`;
        // 复用节点必须在缓存提前返回前恢复透明度/高度，尸体不能污染下一个活怪。
        this.node.scale(mirror ? -scale : scale, scale * (death ? death.scaleY : 1));
        this.node.alpha = death ? death.alpha : 1;
        const phase = mindTime === undefined ? 0 : mindTime / MIND_VISUAL.cycle * Math.PI * 2 + seed % 7;
        const bodyShift = (shake + (mindTime === undefined ? 0 : MIND_VISUAL.sway * Math.sin(phase))) / (mirror ? -scale : scale) +
            (action?.bodyShift ?? 0);
        const canvas = definition.canvas;
        if (kind === LIZARD_CHARGE.kind && action && !death && !patrolAir) {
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
        const zhaiyiCount = Number(weakened);
        const statusCount = Number(mindTime !== undefined) + Number(frosted) + Number(poisoned) + Number(electric?.paralyzed === true) + Number(spiced) + zhaiyiCount;
        const statusStep = FEEDBACK.enemyStatus.spacing / (mirror ? -scale : scale);
        const bounds = statusCount || love || burstAge !== undefined || patrolImpactAge !== undefined || patrolAir ||
            heroImpactAge !== undefined || electric?.age !== undefined || spiceFlashAge !== undefined
            ? this.art.contentBounds(frame.body) : null;
        const spriteUnit = bounds ? canvas / bounds.sourceSize.h : 0;
        const headY = frame.y + (bounds ? bounds.trimOffset.y * spriteUnit : 0);
        const impactY = headY + (bounds ? bounds.rect.h * BODY_CONTACT_RATIO * spriteUnit : 0);
        const cap = patrolAir?.ceiling;
        const headHeight = (definition.foot.y - headY) * scale;
        const factor = cap ? Math.max(0, Math.min(1, (cap.space - headHeight) / cap.nominal)) : 1;
        const lift = (patrolAir?.lift ?? 0) * factor / scale;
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
        } else {
            this.body.pivot(0, 0);
            this.body.pos(bodyShift, 0);
            this.body.rotation = 0;
        }
        // 击飞时把身体变换后的头点投到父容器，状态图标保持正立。
        const statusHead = patrolAir && zhaiyiCount
            ? this.body.toParentPoint((this.statusHead ??= new Laya.Point()).setTo(definition.foot.x, headY)) : null;
        const statusX = (statusHead?.x ?? definition.foot.x) - (statusCount - 1) * statusStep / 2;
        const statusY = (statusHead?.y ?? headY) - FEEDBACK.enemyStatus.lift / scale;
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
        if (mindTime !== undefined) {
            if (!this.mark) {
                this.mark = new Laya.Sprite();
                this.mark.name = "MindLockMark"; this.mark.mouseEnabled = false;
                const g = this.mark.graphics;
                g.drawCircle(0, 0, MIND_VISUAL.markSize / 2, MIND_VISUAL.violet, MIND_VISUAL.light, 1.5);
                g.drawCurves(0, 0, [1, 4, -6, 4, -5, -2, -3, -7, 3, -6, 8, -3, 4, 2, 0, 4, -1, 0, 0, -2, 2, -1], MIND_VISUAL.light, 1.8);
                this.mark.size(MIND_VISUAL.markSize, MIND_VISUAL.markSize);
                this.node.addChild(this.mark);
            }
            this.mark.visible = true;
            this.mark.pos(statusX, statusY);
            this.mark.scale((mirror ? -1 : 1) / scale, 1 / scale);
            this.mark.rotation = Math.sin(phase) * 12;
        } else if (this.mark) this.mark.visible = false;
        if (frosted) {
            if (!this.frostMark) {
                this.frostMark = new Laya.Sprite();
                this.frostMark.name = "FrostMark";
                this.frostMark.mouseEnabled = false;
                const { size, alpha } = FEEDBACK.frostMark;
                this.art.applyFrame(this.frostMark, "icon_slow", size);
                this.frostMark.pivot(size / 2, this.frostMark.height / 2);
                this.frostMark.alpha = alpha;
                this.node.addChild(this.frostMark);
            }
            this.frostMark.visible = true;
            this.frostMark.pos(statusX + Number(mindTime !== undefined) * statusStep, statusY);
            this.frostMark.scale((mirror ? -1 : 1) / scale, 1 / scale);
        } else if (this.frostMark) this.frostMark.visible = false;
        if (poisoned) {
            const { size } = FEEDBACK.poisonMark;
            if (!this.poisonMark) {
                this.poisonMark = new Laya.Sprite();
                this.poisonMark.name = "DragonPoisonMark";
                this.poisonMark.mouseEnabled = false;
                this.poisonMark.pivot(size / 2, size);
                drawUiGlyph(this.poisonMark, DRAGON_POISON.icon, size, size);
                this.node.addChild(this.poisonMark);
            }
            this.poisonMark.visible = true;
            this.poisonMark.pos(statusX + (Number(mindTime !== undefined) + Number(frosted)) * statusStep, statusY + size / 2 / scale);
            this.poisonMark.scale((mirror ? -1 : 1) / scale, 1 / scale);
        } else if (this.poisonMark) this.poisonMark.visible = false;
        if (electric?.paralyzed) {
            if (!this.paralysisMark) {
                const mark = this.paralysisMark = new Laya.Sprite();
                mark.name = "ParalysisMark";
                mark.mouseEnabled = false;
                mark.graphics.drawCircle(0, 0, ELECTRIC_VISUAL.markSize / 2, ELECTRIC_VISUAL.fill, ELECTRIC_VISUAL.outline, 1.5);
                mark.graphics.drawPoly(0, 0, [1, -9, -6, 1, -1, 1, -3, 9, 7, -2, 2, -2, 4, -9], ELECTRIC_VISUAL.core);
                this.node.addChild(mark);
            }
            this.paralysisMark.visible = true;
            this.paralysisMark.pos(statusX + (statusCount - 1 - Number(spiced) - zhaiyiCount) * statusStep, statusY);
            this.paralysisMark.scale((mirror ? -1 : 1) / scale, 1 / scale);
        } else if (this.paralysisMark) this.paralysisMark.visible = false;
        if (spiced) {
            if (!this.spiceMark) {
                const mark = this.spiceMark = new Laya.Sprite();
                mark.name = "ErnanSpiceMark";
                mark.mouseEnabled = false;
                mark.graphics.drawCircle(0, 0, 11, "#fff0d0", "#a96e4c", 1);
                mark.graphics.drawLines(0, 0, [4, -4, 6, -7, 8, -6], "#42713b", 2);
                mark.graphics.drawPoly(0, 0, [4, -5, 6, -2, 4, 2, 0, 5, -7, 6, -3, 2, 0, 1, 1, -3],
                    "#db4833", "#943526", 1);
                this.node.addChild(mark);
            }
            this.spiceMark.visible = true;
            this.spiceMark.pos(statusX + (statusCount - 1 - zhaiyiCount) * statusStep, statusY);
            this.spiceMark.scale((mirror ? -1 : 1) / scale, 1 / scale);
        } else if (this.spiceMark) this.spiceMark.visible = false;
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
        if (weakened) {
            if (!this.weaknessMark) {
                const mark = this.weaknessMark = new Laya.Sprite();
                mark.name = "ZhaiyiWeaknessMark";
                mark.mouseEnabled = false;
                mark.graphics.drawCircle(0, 0, ZHAIYI_STATUS.radius, ZHAIYI_STATUS.weakness, ZHAIYI_STATUS.arrow, 1.5);
                mark.graphics.drawLines(0, 0, [0, -6, 0, 5, -5, 0, 0, 5, 5, 0], ZHAIYI_STATUS.arrow, 2);
                this.node.addChild(mark);
            }
            this.weaknessMark.visible = true;
            this.weaknessMark.pos(statusX + (statusCount - 1) * statusStep, statusY);
            this.weaknessMark.scale((mirror ? -1 : 1) / scale, 1 / scale);
        } else if (this.weaknessMark) this.weaknessMark.visible = false;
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
        if (love && (love.cleared || !death)) {
            if (!this.loveCue) {
                this.loveCue = new Laya.Sprite();
                this.loveCue.mouseEnabled = false;
                this.node.addChild(this.loveCue);
            }
            const cue = this.loveCue, g = cue.graphics;
            cue.visible = true;
            cue.scale((mirror ? -1 : 1) / scale, 1 / (scale * (death?.scaleY ?? 1)));
            if (love.cleared) {
                cue.name = "ZhouLoveArrowImpact";
                g.clear();
                this.art.applyFrame(cue, this.art.frameId("fx_impact_arrow", love.age), TOWER_IMPACT.ARROW.size);
                cue.pos(definition.foot.x + bodyShift, definition.foot.y + (impactY - definition.foot.y) / (death?.scaleY ?? 1));
                cue.alpha = 1;
            } else {
                cue.name = "ZhouLoveHealMark";
                cue.texture = null; cue.pivot(0, 0); g.clear();
                const { seconds, lift, size, red, stroke } = FEEDBACK.loveHeal, t = love.age / seconds;
                const arm = size * .36;
                g.drawLine(-arm, 0, arm, 0, red, stroke);
                g.drawLine(0, -arm, 0, arm, red, stroke);
                cue.pos(definition.foot.x, headY - (size * .6 + t * lift) / scale);
                cue.alpha = Math.min(1, (1 - t) * 4);
            }
        } else if (this.loveCue) this.loveCue.visible = false;
        if (burstAge !== undefined) {
            if (!this.burstImpact) {
                this.burstImpact = new Laya.Sprite();
                this.burstImpact.name = "TacticBurstImpact";
                this.burstImpact.mouseEnabled = false;
                this.node.addChild(this.burstImpact);
            }
            const impact = this.burstImpact, squash = death?.scaleY ?? 1;
            this.art.applyFrame(impact, this.art.frameId("fx_impact_stone", burstAge), look.size * FEEDBACK.tacticBurst.bodySizeScale * FEEDBACK.impactScale);
            // 与周博受击共用身体中部位置；爆裂不随死亡的压扁动画收缩。
            impact.pos(definition.foot.x + bodyShift, definition.foot.y + (impactY - definition.foot.y) / squash);
            impact.scale((mirror ? -1 : 1) / scale, 1 / (scale * squash));
            impact.visible = true;
        } else if (this.burstImpact) this.burstImpact.visible = false;
        if (patrolImpactAge !== undefined) {
            if (!this.patrolImpact) {
                this.patrolImpact = new Laya.Sprite();
                this.patrolImpact.name = "PatrolImpact";
                this.patrolImpact.mouseEnabled = false;
                this.node.addChild(this.patrolImpact);
            }
            const impact = this.patrolImpact;
            const hit = FEEDBACK.patrolHit, progress = patrolImpactAge / hit.seconds;
            this.art.applyFrame(impact, this.art.frameId("fx_impact_arrow", progress * FEEDBACK.impact.frameCount / FEEDBACK.impact.fps),
                TOWER_IMPACT.ARROW.size * hit.frameSizeScale);
            // 落点随身体抖动和压扁，命中帧本身维持屏幕比例。
            impact.pos(definition.foot.x + bodyShift, impactY - lift);
            impact.scale((mirror ? -1 : 1) / scale, 1 / (scale * (death?.scaleY ?? 1)));
            impact.visible = true;
        } else if (this.patrolImpact) this.patrolImpact.visible = false;
        if (heroImpactAge !== undefined) {
            if (!this.heroImpact) {
                this.heroImpact = new Laya.Sprite();
                this.heroImpact.name = "HeroArrowImpact";
                this.heroImpact.mouseEnabled = false;
                this.node.addChild(this.heroImpact);
            }
            const impact = this.heroImpact, squash = death?.scaleY ?? 1, arrow = TOWER_IMPACT.ARROW;
            this.art.applyFrame(impact, this.art.frameId(arrow.clip, heroImpactAge), arrow.size * TOWER_IMPACT_SCALE);
            impact.pos(definition.foot.x + bodyShift, impactY - lift);
            impact.scale((mirror ? -1 : 1) / scale, 1 / (scale * squash));
            impact.visible = true;
        } else if (this.heroImpact) this.heroImpact.visible = false;
        if (key === this.key) return;
        this.key = key;
        this.node.size(canvas, canvas).pivot(definition.foot.x, definition.foot.y);
        this.node.graphics.clear();
        this.body.size(canvas, canvas);
        this.body.graphics.clear();
        // 固定底层阴影与身体同根，drawTexture 恢复裁边，阴影不参与受击红闪。
        const shadow = definition.shadow;
        this.node.graphics.drawTexture(this.art.get(shadow.frame), shadow.x, shadow.y, shadow.width, shadow.height, null, shadow.alpha);
        this.drawPart(frame.body, frame.x, frame.y, canvas, canvas, flashing ? FEEDBACK.flashColor : "#ffffff");
    }
    /** 只对旋转帧显式提交 UV，保持未旋转帧原有的批处理方式。 */
    private drawPart(id: string, x: number, y: number, width: number, height: number, tint: string) {
        const texture = this.art.get(id), graphics = this.body.graphics;
        if (!texture.rotate) {
            graphics.drawImage(texture, x, y, width, height, tint);
            return;
        }
        let bySize = rotatedMeshes.get(texture);
        if (!bySize) {
            bySize = new Map();
            rotatedMeshes.set(texture, bySize);
        }
        const size = `${width}:${height}`;
        let mesh = bySize.get(size);
        if (!mesh) {
            const scaleX = width / texture.sourceWidth, scaleY = height / texture.sourceHeight;
            const left = texture.offsetX * scaleX, top = texture.offsetY * scaleY;
            const right = left + texture.width * scaleX, bottom = top + texture.height * scaleY;
            mesh = {
                vertices: new Float32Array([left, top, right, top, right, bottom, left, bottom]),
                uv: new Float32Array(texture.uv)
            };
            bySize.set(size, mesh);
        }
        graphics.drawTriangles(texture, x, y, mesh.vertices, mesh.uv, ROTATED_QUAD, null, 1, tint);
    }

}
