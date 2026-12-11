import { battleActorScale, projectBattlePoint } from "./BattleProjection";
import type { BattleSimulation, CombatFeedback } from "../game/BattleSimulation";
import type { GameLayout } from "./GameLayout";
import { heroAttachedScale, heroBodyAppearance, heroGateOpacity } from "./HeroWorldAppearance";
import type { SpriteFrames } from "./SpriteFrames";
import type { WorldItem } from "./WorldInteraction";
import { HeroStroll } from "./HeroStroll";
import { HERO, SONGLEI, ZHIZHUO_WHIRL } from "../config/HeroConfig";
import { WORLD_ART } from "./config/WorldArtConfig";
import { WalkAnimation } from "./WalkAnimation";
import { drawHeroGroundShadow } from "./HeroGroundShadow";

type HeroStrike = Extract<CombatFeedback, { type: "heroHit" }>;
export const HERO_ACTOR_ID = HERO.actorId;
/** 智卓沿原巡村站点走动，保持与大王的右侧路线分开。 */
const STROLL = [{ x: 454, y: 950 }, { x: 467, y: 884 }, { x: 360, y: 854 }, { x: 305, y: 901 }, { x: 360, y: 968 }] as const;
/** 宋磊在村内左侧绕行，避开右侧大王和城门中线。 */
const SONGLEI_STROLL = [{ x: 268, y: 920 }, { x: 224, y: 975 }, { x: 331, y: 982 }, { x: 313, y: 917 }] as const;
const AIM = { UP: -Math.PI / 2, RIGHT: 0, DOWN: Math.PI / 2, LEFT: Math.PI } as const;
/** 旋风从入招方向依次转过四个正向。每向两帧，左向重复引用右侧原画。 */
const WHIRL_SLOT = { DOWN: 0, RIGHT: 1, UP: 2, LEFT: 3 } as const;
/** 地图显示尺寸和挥击余光按渲染像素及表现秒计算，伤害仍由战斗接触帧决定。 */
const ART = {
    size: 127.5, armY: 30, shadowWidth: 16.875, shadowHeight: 4.92,
    arcRadius: 66, arcHeight: .72, arcTime: .19, arcSamples: 16, arcHalfSweep: 1.17, bladeWidth: 19
} as const;
/** 风带从横持的瓶底起笔。加粗风带及外展的风尾，瓶影轨迹仍与手部对齐。 */
const WHIRL_ART = {
    lift: .40, reach: .62, ellipse: .36, ribbon: .30, sweep: 2.79, wakeSpread: .30,
    curls: 4, curlReach: 1.22, curlSpread: .24, flashTime: .10,
    bottle: "fx_zhizhuo_bottle_trail", bottleLength: .225, bottleWidth: .084, bottleGripOrbit: .42,
    bottleTrail: [1, .75, .57, .43, .32]
} as const;

export class HeroVisuals {
    readonly body = new Laya.Sprite();
    private shadow = new Laya.Sprite();
    private effects = new Laya.Sprite();
    private whirlBehind = new Laya.Sprite();
    private battle: BattleSimulation | null = null;
    private strikes: { hit: HeroStrike; since: number }[] = [];
    // 一次绘制可能汇集多个战斗步。命中反馈首次上屏时，整人和闪电/刀光使用同一次接触快照。
    private contact: { hit: HeroStrike; drawTick: number; since: number } | null = null;
    private whirlContactSince: number | null = null;
    readonly stroll: HeroStroll;
    private readonly walk: WalkAnimation;

    constructor(world: Laya.Sprite, private art: SpriteFrames, private readonly model: typeof HERO | typeof SONGLEI = HERO) {
        this.stroll = new HeroStroll(model === SONGLEI ? SONGLEI_STROLL : STROLL);
        this.walk = new WalkAnimation(art, WORLD_ART.villageActor.walkCycleSeconds);
        this.body.name = model.actorId;
        this.body.hitArea = new Laya.Rectangle();
        this.shadow.name = model === SONGLEI ? "HeroShadow:songlei" : "HeroShadow:zhizhuo";
        this.effects.name = model === SONGLEI ? "HeroElectricSwings" : "HeroBottleSwings";
        this.whirlBehind.name = "ZhizhuoWhirlBehind";
        for (const node of [this.shadow, this.whirlBehind, this.body, this.effects]) {
            node.mouseEnabled = node.visible = false;
            world.addChild(node);
        }
        this.shadow.graphics.drawEllipse(0, 1, ART.shadowWidth, ART.shadowHeight,
            "rgba(48,29,31,.38)", null, 0);
    }

    get hasWhirlImpact() { return this.whirlContactSince !== null; }

    update(battle: BattleSimulation | null, layout: GameLayout, events: readonly CombatFeedback[], time = 0, day = false, pickable = false): WorldItem[] {
        if (this.battle !== battle) {
            this.strikes = [];
            this.contact = null;
            this.whirlContactSince = null;
            this.walk.reset();
        }
        this.battle = battle;
        const hero = battle?.heroReady(this.model.actorId) ? battle.meleeHero(this.model.actorId) : null;
        // 电棍命中只在受击怪物上播放闪电，挥空也不显示命中光效。
        if (this.contact?.drawTick !== battle?.tick) this.contact = null;
        if (hero) for (const hit of events) if (hit.type === "heroHit" && (hit.actorId === undefined || hit.actorId === this.model.actorId)) {
            if (hit.hurt.length) this.contact = { hit, drawTick: battle!.tick, since: time };
            if (!hit.electric) this.strikes.push({ hit, since: time });
        }
        this.strikes = this.strikes.filter(strike => time - strike.since < ART.arcTime);
        if (this.whirlContactSince !== null && time - this.whirlContactSince >= ART.arcTime) this.whirlContactSince = null;
        if (hero && this.model === HERO && events.some(event => event.type === "zhizhuoWhirl" && event.hurt.length))
            this.whirlContactSince = time;
        const ready = this.art.ready("village");
        const show = !!hero && ready;
        const strolling = day && ready;
        // The simulation tick freezes on a win. Let the final contact finish on
        // the visual clock; the result screen keeps its original timing.
        const finishingStrike = battle?.outcome === "WIN" && this.contact !== null && time - this.contact.since < ART.arcTime;
        const finishingWhirl = battle?.outcome === "WIN" && hero?.motion === "whirl" && this.hasWhirlImpact;
        const nightPose = show && (finishingStrike || finishingWhirl || hero.phase !== "resting" && !battle!.outcome) ? hero : null;
        const spinning = nightPose?.motion === "whirl" && this.art.ready("night");
        const turns = spinning
            ? nightPose!.motionSeconds / battle!.normalPace / ZHIZHUO_WHIRL.turnSeconds
            : 0;
        const gateOpacity = this.body.alpha = this.shadow.alpha = heroGateOpacity(layout, nightPose?.position);
        this.shadow.visible = this.body.visible = (strolling || !!nightPose) && gateOpacity > 0;
        this.body.mouseEnabled = strolling && pickable;
        this.effects.visible = show && gateOpacity > 0 && (this.strikes.length > 0 || spinning);
        this.whirlBehind.visible = !!spinning && gateOpacity > 0;
        const depth: WorldItem[] = [];
        const width = ready ? this.art.widthForVisibleHeight(this.model.spritePrefix + "_down_idle", WORLD_ART.heroStandingHeight) : 0;
        const poseScale = width / ART.size;
        if (this.body.visible) {
            const contact = !spinning && nightPose && this.contact?.hit;
            const direction = contact?.direction ?? nightPose?.direction ?? this.stroll.direction;
            const motion = contact ? "attack" : nightPose?.motion ?? (this.stroll.walking ? "walk" : "idle");
            // 侧向动画只取右侧原画。命中与脚步位移读取真实方向。
            let mirror = !spinning && direction === "LEFT";
            const root = `${this.model.spritePrefix}_${mirror ? "right" : direction.toLowerCase()}`;
            const combatPosition = contact?.at ?? nightPose?.position;
            const at = combatPosition ? projectBattlePoint(layout, combatPosition)
                : this.stroll.position(layout);
            const attackTime = contact ? HERO.attackSeconds * HERO.strikeFrames[0] / HERO.attackFrames
                : nightPose?.motionSeconds;
            let frame: string;
            const { frameScale: scale, multiplier, size } = heroBodyAppearance(layout, at.y, combatPosition);
            let frameWidth = width * scale;
            if (spinning) {
                const { frameIds, canvas } = this.art.animation(this.model.spritePrefix + "_spin_loop");
                // 方向只由真实战斗步推进。末次命中停留在已经播到的那一格。
                const progress = turns * frameIds.length;
                const travelled = Math.floor(progress + Number.EPSILON * Math.max(1, progress));
                const posesPerDirection = frameIds.length / 4;
                const slot = (WHIRL_SLOT[direction] * posesPerDirection + travelled) % frameIds.length;
                frame = frameIds[slot];
                mirror = Math.floor(slot / posesPerDirection) === WHIRL_SLOT.LEFT;
                // 两瓶横向展开使用更宽的透明画布，角色高度和足底继续按待机原画计算。
                frameWidth *= canvas.w / canvas.h;
                this.walk.reset();
            } else {
                const walkFrame = this.walk.frameAt(this.model.actorId, { ...at, direction, walking: motion === "walk" },
                    root + "_walk", width, layout, time);
                const attackClip = this.model === HERO ? "_attack" : "_single_attack";
                frame = motion === "attack" ? this.art.frameId(root + attackClip, attackTime!) : walkFrame;
            }
            this.art.applyFrame(this.body, frame, frameWidth);
            this.body.scaleX = mirror ? -multiplier : multiplier;
            this.body.scaleY = multiplier;
            this.body.pos(at.x, at.y);
            if (strolling) this.body.getGraphicBounds(false, this.body.hitArea as Laya.Rectangle);
            this.shadow.scaleX = this.shadow.scaleY = poseScale * size;
            drawHeroGroundShadow(this.shadow, this.art, frame, at, frameWidth * multiplier, mirror);
            depth.push({ id: this.shadow.name, node: this.shadow, y: at.y - .01, ground: true },
                { id: this.body.name, node: this.body, y: at.y });
        } else this.walk.reset();
        const g = this.effects.graphics;
        g.clear();
        const behind = this.whirlBehind.graphics;
        behind.clear();
        if (this.effects.visible) {
            let top = 0;
            if (spinning) {
                const position = nightPose!.position;
                const { x, y: foot } = projectBattlePoint(layout, position);
                const width = poseScale * ART.size * battleActorScale(layout, position.y);
                const bodyWidth = poseScale * ART.size * heroAttachedScale(layout, position);
                const center = foot - bodyWidth * WHIRL_ART.lift;
                const radius = width * WHIRL_ART.reach * nightPose!.whirlRangeScale, height = radius * WHIRL_ART.ellipse;
                const sweep = turns * Math.PI * 2;
                const flash = this.whirlContactSince !== null && time - this.whirlContactSince < WHIRL_ART.flashTime;
                const energy = flash ? "#fff0b1" : "#ff8877";
                // 两道风各从一只瓶底拖出。弧线由宽变细，并随向后旋转向外抬升。
                for (const half of [0, 1]) {
                    const layer = half ? behind : g;
                    for (let side = 0; side < 2; side++) {
                        const front: number[] = [], back: number[] = [], core: number[] = [], inner: number[] = [];
                        for (let i = 0; i <= ART.arcSamples; i++) {
                            const t = i / ART.arcSamples, a = sweep + side * Math.PI - WHIRL_ART.sweep * t;
                            const cos = Math.cos(a), sin = Math.sin(a);
                            if ((sin < 0 ? 1 : 0) !== half) continue;
                            const coreX = cos * radius * (1 + WHIRL_ART.wakeSpread * t);
                            const coreY = sin * height - radius * .48 * t ** 1.5;
                            const sweepWidth = width * WHIRL_ART.ribbon * Math.sin(t * Math.PI) ** .75 * (1 - .55 * t);
                            front.push(coreX + cos * sweepWidth * .52, coreY + sweepWidth * .57);
                            back.unshift(coreX - cos * sweepWidth * .58, coreY - sweepWidth * .62);
                            core.push(coreX + cos * sweepWidth * .18, coreY + sweepWidth * .28);
                            inner.unshift(coreX - cos * sweepWidth * .33, coreY - sweepWidth * .12);
                        }
                        if (core.length >= 6) {
                            layer.drawPoly(x, center, front.concat(back), half ? "rgba(149,26,42,.59)" : "rgba(226,36,42,.85)");
                            layer.drawPoly(x, center, core.concat(inner), energy);
                        }
                    }
                }
                for (let i = 0; i < WHIRL_ART.curls; i++) {
                    const a = sweep + i * Math.PI * 2 / WHIRL_ART.curls - Math.PI / 5;
                    const layer = Math.sin(a) < 0 ? behind : g, air: number[] = [];
                    for (let p = 0; p <= ART.arcSamples; p++) {
                        const t = p / ART.arcSamples, bend = a + .76 * t;
                        const expanded = radius * (WHIRL_ART.curlReach + WHIRL_ART.curlSpread * Math.sin(t * Math.PI));
                        air.push(Math.cos(bend) * expanded, Math.sin(bend) * height - radius * (.09 + .39 * t * t));
                    }
                    layer.drawLines(x, center, air, i === 0 ? "rgba(255,171,139,.93)" : "rgba(240,65,62,.72)", radius * .055);
                }
                // 瓶影固定在近侧五个方向，用原瓶身保持各角度的完整长度和瓶颈形状。
                const trail = WHIRL_ART.bottleTrail, count = trail.length;
                const leading = Math.floor(turns * 2 * count) % count;
                const bottle = this.art.get(WHIRL_ART.bottle);
                const bottleLength = bodyWidth * WHIRL_ART.bottleLength, bottleWidth = bodyWidth * WHIRL_ART.bottleWidth;
                for (let i = 0; i < count; i++) {
                    const a = Math.PI * (1 - i / (count - 1)), cos = Math.cos(a), sin = Math.sin(a);
                    const grip = bodyWidth * WHIRL_ART.bottleGripOrbit;
                    const transform = new Laya.Matrix(cos, sin, -sin, cos, x + cos * grip, center + sin * height * .30);
                    g.drawTexture(bottle, 0, -bottleWidth / 2, bottleLength, bottleWidth, transform,
                        trail[(leading - i + count) % count]);
                }
                depth.push({ id: this.whirlBehind.name, y: foot - .005, node: this.whirlBehind });
                top = foot + height;
            }
            for (const { hit, since } of this.strikes) {
                const progress = (time - since) / ART.arcTime, fade = 1 - progress * progress;
                const at = projectBattlePoint(layout, hit.at), scale = battleActorScale(layout, hit.at.y);
                const x = at.x, y = at.y - ART.armY * poseScale * heroAttachedScale(layout, hit.at);
                const sweep = hit.strike === 0 ? 1 : -1;
                const angle = AIM[hit.direction] + sweep * (progress - .5) * .46;
                const radius = ART.arcRadius * (.82 + .36 * progress) * scale;
                const outer: number[] = [], inner: number[] = [];
                // 弧的内外边在两端合拢成尖，剑气随挥动向外展开并退光。
                for (let i = 0; i <= ART.arcSamples; i++) {
                    const t = i / ART.arcSamples, a = angle + sweep * (2 * t - 1) * ART.arcHalfSweep;
                    const dx = Math.cos(a), dy = Math.sin(a) * ART.arcHeight;
                    const width = ART.bladeWidth * scale * Math.sin(Math.PI * t) ** 1.3 * (.55 + .45 * t);
                    outer.push(dx * radius, dy * radius);
                    inner.unshift(dx * (radius - width), dy * (radius - width));
                }
                const hue = hit.strike === 0 ? "255,180,44" : "255,219,75";
                // 外沿亮、内沿留金色；保持薄刃轮廓，从正背四向都能看出挥动。
                g.drawPoly(x, y, outer.concat(inner.slice(2, -2)), `rgba(${hue},${fade * .95})`);
                g.drawLines(x, y, outer.slice(2, -2), `rgba(255,249,199,${fade})`, 2.8 * fade);
                top = Math.max(top, at.y + radius);
            }
            depth.push({ id: this.effects.name, y: top, node: this.effects });
        }
        return depth;
    }
}
