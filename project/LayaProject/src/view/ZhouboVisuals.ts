import { ZHOUBO as C } from "../config/ZhouboHeroConfig";
import { RULE } from "../config/RuleConfig";
import { enemyPoint } from "../game/BattleRoad";
import type { BattleSimulation, CombatFeedback } from "../game/BattleSimulation";
import type { AnchoredTip } from "./AnchoredTip";
import { battleActorScale, projectBattlePoint } from "./BattleProjection";
import { HERO_NIGHT_WALK_CYCLE_DISTANCE, WORLD_ART } from "./config/WorldArtConfig";
import type { GameLayout } from "./GameLayout";
import { heroAttachedScale, heroBodyAppearance, heroGateOpacity } from "./HeroWorldAppearance";
import { drawHeroGroundShadow } from "./HeroGroundShadow";
import { HeroStroll } from "./HeroStroll";
import type { SpriteFrames } from "./SpriteFrames";
import { WalkAnimation } from "./WalkAnimation";
import type { WorldItem } from "./WorldInteraction";

// 从村委会南侧空地巡走，实际路径仍由村庄导航避开建筑。
const STROLL = [{ x: 396, y: 963 }, { x: 457, y: 965 }, { x: 436, y: 1008 }, { x: 368, y: 1000 }] as const;
// 离手位置取调整头身比后第三格的双掌中点，以 240×180 母画布的统一脚点为原点。
const HAND = { DOWN: { x: 0, y: -60 }, RIGHT: { x: 62, y: -73 }, UP: { x: 0, y: -102 } } as const;
const ART = {
    // 恶魔地图整帧按 1.0.280 的尺寸放大 1.5 倍，脚点继续使用原画枢轴。
    demonScale: 1.86, villageStride: 42, firstSpeech: 1, speechEvery: 12,
    burnFxSeconds: .36, maxFlames: 18, violet: "#955be5", hot: "#dca0ff", pale: "#fff1f9",
    dark: "#301941", orange: "#fc9763"
} as const;
// 半径以同一深度的逻辑像素计。离手时容纳在掌间，飞行球芯放大到直径 54。
const SHADOW_BALL = { palmRadius: 12, flightRadius: 27, growthEnd: .35, tail: 58 } as const;
type BurnEffect = { event: Extract<CombatFeedback, { type: "zhouboBurn" }>; time: number };

export class ZhouboVisuals {
    readonly body = new Laya.Sprite();
    readonly stroll = new HeroStroll(STROLL);
    private readonly shadow = new Laya.Sprite();
    private readonly effects = new Laya.Sprite();
    private readonly walk: WalkAnimation;
    private readonly speechBounds = new Laya.Rectangle();
    private battle?: BattleSimulation;
    private travelled = 0;
    private previous?: { x: number; y: number; layout: GameLayout; demon: boolean };
    private speechIndex = -1;
    private previousTime = 0;
    private burns: BurnEffect[] = [];

    constructor(world: Laya.Sprite, private readonly art: SpriteFrames, private readonly tip: AnchoredTip) {
        this.walk = new WalkAnimation(art);
        this.body.name = C.actorId;
        this.body.hitArea = new Laya.Rectangle();
        this.shadow.name = "HeroShadow:zhoubo";
        this.effects.name = "HeroEffects:zhoubo";
        for (const node of [this.shadow, this.body, this.effects]) {
            node.visible = node.mouseEnabled = false;
            world.addChild(node);
        }
    }

    update(battle: BattleSimulation | null, layout: GameLayout, events: readonly CombatFeedback[], time = 0,
        day = false, pickable = false, showTip = true): WorldItem[] {
        if (this.battle !== battle) {
            this.walk.reset();
            this.previous = undefined;
            this.travelled = 0;
            this.speechIndex = -1;
            this.tip.hide();
            this.burns = [];
            this.previousTime = time;
        }
        this.battle = battle;
        const tipDelta = Math.max(0, time - this.previousTime);
        this.previousTime = time;
        const ready = this.art.ready("village");
        const hero = battle && !battle.outcome && this.art.ready("night") && battle.zhoubo?.enteredAt !== null ? battle.zhoubo : null;
        const gateOpacity = this.body.alpha = this.shadow.alpha = heroGateOpacity(layout, hero?.position);
        this.body.visible = this.shadow.visible = ready && (day || !!hero) && gateOpacity > 0;
        this.body.mouseEnabled = this.body.visible && day && pickable;
        const gfx = this.effects.graphics;
        this.effects.visible = false;
        gfx.clear();
        const depth: WorldItem[] = [];
        if (this.body.visible) {
            const demon = !!hero && hero.transformedAt !== null;
            const base = demon ? C.demonPrefix : C.spritePrefix;
            const height = WORLD_ART.heroStandingHeight * (demon ? ART.demonScale : 1);
            const width = this.art.widthForVisibleHeight(base + "_down_idle", height);
            const at = hero ? projectBattlePoint(layout, hero.position) : this.stroll.position(layout);
            const { frameScale: scale, multiplier, size } = heroBodyAppearance(layout, at.y, hero?.position);
            const direction = hero ? hero.direction : this.stroll.direction;
            const mirror = direction === "LEFT";
            const root = base + "_" + (mirror ? "right" : direction.toLowerCase());
            const walking = hero ? hero.motion === "walk" : this.stroll.walking;
            const ground = hero?.position ?? at;
            if (walking && this.previous?.layout === layout && this.previous.demon === demon)
                this.travelled += Math.hypot(ground.x - this.previous.x, ground.y - this.previous.y);
            this.previous = { ...ground, layout, demon };
            let frame = this.walk.frameAt(C.actorId, { ...at, direction, walking,
                travel: { distance: this.travelled, cycleDistance: hero ? HERO_NIGHT_WALK_CYCLE_DISTANCE : ART.villageStride }
            }, root + "_walk", width, layout, time);
            if (hero?.motion === "attack") {
                const clip = this.art.animation(root + "_attack");
                const release = Math.round(C.shot.windup / RULE.step), finish = Math.round(C.shot.pose / RULE.step);
                const index = hero.motionTicks < release ? Math.floor(hero.motionTicks * clip.contactFrame! / release)
                    : clip.contactFrame! + Math.floor((hero.motionTicks - release) * (clip.frameIds.length - clip.contactFrame!) / (finish - release));
                frame = clip.frameIds[Math.min(index, clip.frameIds.length - 1)];
            }
            this.art.applyFrame(this.body, frame, width * scale);
            this.body.scaleX = mirror ? -multiplier : multiplier;
            this.body.scaleY = multiplier;
            this.body.pos(at.x, at.y);
            this.shadow.scale(size, size);
            drawHeroGroundShadow(this.shadow, this.art, frame, at, width * size, mirror);
            this.body.getGraphicBounds(false, this.body.hitArea as Laya.Rectangle);
            depth.push({ id: this.shadow.name, node: this.shadow, y: at.y - .01, ground: true },
                { id: this.body.name, node: this.body, y: at.y });
            if (hero && battle && !demon && showTip) {
                const seconds = (battle.tick - hero.enteredAt!) * RULE.step / battle.normalPace;
                const index = Math.floor((seconds - ART.firstSpeech) / ART.speechEvery);
                if (index > this.speechIndex) {
                    this.speechIndex = index;
                    this.tip.show(C.speech[index % C.speech.length], () => ({
                        node: this.body, bounds: this.body.getGraphicBounds(false, this.speechBounds)
                    }));
                }
                this.tip.advance(tipDelta);
            } else this.tip.hide();
            if (hero && battle && demon) {
                const phase = (battle.tick - 1 - hero.transformedAt!) / hero.transformTicks;
                if (phase >= 0 && phase < 1) {
                    const spread = Math.sin(Math.PI * phase);
                    gfx.drawEllipse(at.x, at.y, (24 + 82 * phase) * scale, (7 + 18 * phase) * scale, null, ART.hot, 3);
                    gfx.drawEllipse(at.x, at.y - height * .35 * size, 39 * size * spread, height * .53 * size * spread,
                        "rgba(120,59,207,.43)", ART.violet, 3);
                    for (let i = 0; i < 8; i++) {
                        const angle = i * Math.PI / 4 + phase;
                        const x = at.x + Math.cos(angle) * (24 + phase * 53) * size;
                        const y = at.y + Math.sin(angle) * 18 * size - height * phase * size;
                        gfx.drawLine(x, y + 16 * size, x + 5 * size, y, i % 2 ? ART.violet : ART.pale, (2 + spread * 3) * size);
                    }
                    this.effects.visible = true;
                }
                if (hero.ball) {
                    const { origin, aim, thrown, contact, direction: release } = hero.ball;
                    const fraction = Math.max(0, Math.min(1, (battle.tick - 1 - thrown) / (contact - thrown)));
                    const ballScale = battleActorScale(layout, origin.y + (aim.y - origin.y) * fraction);
                    const facing = release === "LEFT" ? "RIGHT" : release;
                    const palm = HAND[facing], handScale = heroAttachedScale(layout, origin) * width /
                        this.art.animation(C.demonPrefix + "_" + facing.toLowerCase() + "_attack").canvas.w;
                    const start = projectBattlePoint(layout, origin), end = projectBattlePoint(layout, aim);
                    start.x += (release === "LEFT" ? -1 : 1) * palm.x * handScale;
                    start.y += palm.y * handScale;
                    // 先投影两个端点，球心和拖尾再沿屏幕上的同一直线移动。
                    const dx = end.x - start.x, dy = end.y - start.y;
                    const x = start.x + dx * fraction, y = start.y + dy * fraction;
                    const span = Math.hypot(dx, dy);
                    const growth = Math.min(1, fraction / SHADOW_BALL.growthEnd);
                    const radius = (SHADOW_BALL.palmRadius + (SHADOW_BALL.flightRadius - SHADOW_BALL.palmRadius) *
                        (1 - (1 - growth) ** 2)) * ballScale;
                    if (span > 0 && fraction > 0) {
                        const tail = Math.min(fraction, SHADOW_BALL.tail * ballScale / span);
                        gfx.drawLine(x - dx * tail, y - dy * tail, x, y, "rgba(149,91,229,.36)", radius * .95);
                        gfx.drawLine(x - dx * tail, y - dy * tail, x, y, ART.hot, radius * .24);
                    }
                    gfx.drawCircle(x, y, radius * 1.22, "rgba(149,91,229,.23)", null, 0);
                    gfx.drawCircle(x, y, radius, ART.dark, ART.violet, radius * .19);
                    gfx.drawCircle(x - radius * .24, y - radius * .24, radius * .34, ART.hot, ART.pale, ballScale);
                    this.effects.visible = true;
                }
            }
        } else {
            this.tip.hide();
            this.previous = undefined;
        }
        for (const event of events)
            if (event.type === "zhouboBurn") this.burns.push({ event, time });
        this.burns = this.burns.filter(burn => time - burn.time < ART.burnFxSeconds);
        for (const { event, time: started } of this.burns) {
            const life = 1 - (time - started) / ART.burnFxSeconds;
            for (const enemy of event.hurt.slice(0, ART.maxFlames)) {
                const p = projectBattlePoint(layout, enemyPoint(enemy));
                const scale = battleActorScale(layout, enemyPoint(enemy).y);
                const x = p.x, y = p.y - 17 * scale;
                gfx.drawPoly(0, 0, [x - 8 * scale, y, x - 3 * scale, y - 15 * scale * life, x + 1, y - 8 * scale,
                    x + 7 * scale, y - 20 * scale * life, x + 9 * scale, y], ART.violet, ART.orange, 1);
            }
            this.effects.visible = true;
        }
        if (this.effects.visible) depth.push({ id: this.effects.name, node: this.effects, y: layout.height + 1 });
        return depth;
    }
}
