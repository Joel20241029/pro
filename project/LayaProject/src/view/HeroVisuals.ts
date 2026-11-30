import type { BattleSimulation, CombatFeedback } from "../game/BattleSimulation";
import type { GameLayout } from "./GameLayout";
import type { SpriteFrames } from "./SpriteFrames";
import type { WorldItem } from "./WorldInteraction";
import { HeroStroll } from "./HeroStroll";
import { HERO, SONGLEI } from "../config/HeroConfig";
import { WORLD_ART } from "./config/WorldArtConfig";
import { WalkAnimation } from "./WalkAnimation";

type HeroStrike = Extract<CombatFeedback, { type: "heroHit" }>;
export const HERO_ACTOR_ID = HERO.actorId;
/** 智卓沿原巡村站点走动，保持与大王的右侧路线分开。 */
const STROLL = [{ x: 454, y: 950 }, { x: 467, y: 884 }, { x: 360, y: 854 }, { x: 305, y: 901 }, { x: 360, y: 968 }] as const;
/** 宋磊在村内左侧绕行，避开右侧大王和城门中线。 */
const SONGLEI_STROLL = [{ x: 268, y: 920 }, { x: 224, y: 975 }, { x: 331, y: 982 }, { x: 313, y: 917 }] as const;
const AIM = { UP: -Math.PI / 2, RIGHT: 0, DOWN: Math.PI / 2, LEFT: Math.PI } as const;
/** 地图显示尺寸和挥击余光按渲染像素及表现秒计算，伤害仍由战斗接触帧决定。 */
const ART = {
    size: 127.5, armY: 30, shadowWidth: 16.875, shadowHeight: 4.92,
    arcRadius: 66, arcHeight: .72, arcTime: .19, arcSamples: 16, arcHalfSweep: 1.17, bladeWidth: 19
} as const;

export class HeroVisuals {
    readonly body = new Laya.Sprite();
    private shadow = new Laya.Sprite();
    private effects = new Laya.Sprite();
    private battle: BattleSimulation | null = null;
    private strikes: { hit: HeroStrike; since: number }[] = [];
    // 一次绘制可能汇集多个战斗步。命中反馈首次上屏时，整人和闪电/刀光使用同一次接触快照。
    private contact: { hit: HeroStrike; drawTick: number; since: number } | null = null;
    readonly stroll: HeroStroll;
    private readonly walk: WalkAnimation;

    constructor(world: Laya.Sprite, private art: SpriteFrames, private readonly model: typeof HERO | typeof SONGLEI = HERO) {
        this.stroll = new HeroStroll(model === SONGLEI ? SONGLEI_STROLL : STROLL);
        this.walk = new WalkAnimation(art);
        this.body.name = model.actorId;
        this.body.hitArea = new Laya.Rectangle();
        this.shadow.name = model === SONGLEI ? "HeroShadow:songlei" : "HeroShadow:zhizhuo";
        this.effects.name = model === SONGLEI ? "HeroElectricSwings" : "HeroBottleSwings";
        for (const node of [this.shadow, this.body, this.effects]) {
            node.mouseEnabled = node.visible = false;
            world.addChild(node);
        }
        this.shadow.graphics.drawEllipse(0, 1, ART.shadowWidth * WORLD_ART.heroScale, ART.shadowHeight * WORLD_ART.heroScale,
            "rgba(48,29,31,.38)", null, 0);
    }

    update(battle: BattleSimulation | null, layout: GameLayout, events: readonly CombatFeedback[], time = 0, day = false, pickable = false): WorldItem[] {
        if (this.battle !== battle) {
            this.strikes = [];
            this.contact = null;
            this.walk.reset();
        }
        this.battle = battle;
        const hero = battle?.hero?.actorId === this.model.actorId ? battle.hero : null;
        // 电棍命中只在受击怪物上播放闪电，挥空也不显示命中光效。
        if (this.contact?.drawTick !== battle?.tick) this.contact = null;
        if (hero) for (const hit of events) if (hit.type === "heroHit") {
            if (hit.hurt.length) this.contact = { hit, drawTick: battle!.tick, since: time };
            if (!hit.electric) this.strikes.push({ hit, since: time });
        }
        this.strikes = this.strikes.filter(strike => time - strike.since < ART.arcTime);
        const ready = this.art.ready("village");
        const show = !!hero && ready;
        const strolling = day && ready;
        // The simulation tick freezes on a win. Let the final contact finish on
        // the visual clock; the result screen keeps its original timing.
        const finishingStrike = battle?.outcome === "WIN" && this.contact !== null && time - this.contact.since < ART.arcTime;
        const nightPose = show && (finishingStrike || hero.phase !== "resting" && !battle!.outcome) ? hero : null;
        this.shadow.visible = this.body.visible = strolling || !!nightPose;
        this.body.mouseEnabled = strolling && pickable;
        this.effects.visible = show && this.strikes.length > 0;
        const depth: WorldItem[] = [];
        if (this.body.visible) {
            const contact = nightPose && this.contact?.hit;
            const direction = contact?.direction ?? nightPose?.direction ?? this.stroll.direction;
            const motion = contact ? "attack" : nightPose?.motion ?? (this.stroll.walking ? "walk" : "idle");
            // 智卓左右共用一套侧向整帧。真实方向仍用于脚步位移与命中特效。
            const mirror = this.model === HERO && direction === "LEFT";
            const root = `${this.model.spritePrefix}_${mirror ? "right" : direction.toLowerCase()}`;
            const combatPosition = contact?.at ?? nightPose?.position;
            const at = combatPosition ? { x: combatPosition.x, y: layout.worldY(combatPosition.y) }
                : this.stroll.position(layout);
            const villageWalk = strolling && !nightPose;
            const battleWidth = ART.size * WORLD_ART.heroScale;
            const width = villageWalk
                ? this.art.widthForVisibleHeight(this.model.spritePrefix + "_down_idle", WORLD_ART.villageActor.standingHeight)
                : battleWidth;
            const travel = villageWalk ? this.stroll.travel : undefined;
            const walkFrame = this.walk.frameAt(this.model.actorId, { ...at, direction, walking: motion === "walk", travel },
                root + "_walk", width, layout, time);
            const attackTime = contact ? HERO.attackSeconds * HERO.strikeFrames[contact.strike] / HERO.attackFrames : nightPose?.motionSeconds;
            const frame = motion === "attack" ? this.art.frameId(root + "_attack", attackTime!) : walkFrame;
            this.art.applyFrame(this.body, frame, width);
            this.body.scaleX = mirror ? -1 : 1;
            this.body.pos(at.x, at.y);
            if (strolling) this.body.getGraphicBounds(false, this.body.hitArea as Laya.Rectangle);
            this.shadow.scaleX = this.shadow.scaleY = width / battleWidth;
            this.shadow.pos(at.x, at.y);
            depth.push({ id: this.shadow.name, node: this.shadow, y: at.y - .01, ground: true },
                { id: this.body.name, node: this.body, y: at.y });
        } else this.walk.reset();
        const g = this.effects.graphics;
        g.clear();
        if (this.effects.visible) {
            let top = 0;
            for (const { hit, since } of this.strikes) {
                const progress = (time - since) / ART.arcTime, fade = 1 - progress * progress;
                const x = hit.at.x, y = layout.worldY(hit.at.y) - ART.armY * WORLD_ART.heroScale;
                const sweep = hit.strike === 0 ? 1 : -1;
                const angle = AIM[hit.direction] + sweep * (progress - .5) * .46;
                const radius = ART.arcRadius * (.82 + .36 * progress);
                const outer: number[] = [], inner: number[] = [];
                // 弧的内外边在两端合拢成尖，剑气随挥动向外展开并退光。
                for (let i = 0; i <= ART.arcSamples; i++) {
                    const t = i / ART.arcSamples, a = angle + sweep * (2 * t - 1) * ART.arcHalfSweep;
                    const dx = Math.cos(a), dy = Math.sin(a) * ART.arcHeight;
                    const width = ART.bladeWidth * Math.sin(Math.PI * t) ** 1.3 * (.55 + .45 * t);
                    outer.push(dx * radius, dy * radius);
                    inner.unshift(dx * (radius - width), dy * (radius - width));
                }
                const hue = hit.strike === 0 ? "255,180,44" : "255,219,75";
                // 外沿亮、内沿留金色；保持薄刃轮廓，从正背四向都能看出挥动。
                g.drawPoly(x, y, outer.concat(inner.slice(2, -2)), `rgba(${hue},${fade * .95})`);
                g.drawLines(x, y, outer.slice(2, -2), `rgba(255,249,199,${fade})`, 2.8 * fade);
                top = Math.max(top, layout.worldY(hit.at.y) + radius);
            }
            depth.push({ id: this.effects.name, y: top, node: this.effects });
        }
        return depth;
    }
}
