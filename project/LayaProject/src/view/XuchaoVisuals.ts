import { battleActorScale, projectBattlePoint } from "./BattleProjection";
import { XUCHAO as C } from "../config/XuchaoHeroConfig";
import { HERO_SKILLS } from "../config/HeroSkillConfig";
import { NIGHT_PACE } from "../config/RuleConfig";
import type { BattleSimulation, CombatFeedback, Enemy } from "../game/BattleSimulation";
import type { RoadPoint } from "../game/BattleRoad";
import type { XuchaoSortie } from "../game/XuchaoSortie";
import { EnemyVisuals } from "./EnemyVisuals";
import type { GameLayout } from "./GameLayout";
import { heroBodyAppearance, heroGateOpacity } from "./HeroWorldAppearance";
import { drawHeroGroundShadow } from "./HeroGroundShadow";
import { HeroStroll } from "./HeroStroll";
import type { SpriteFrames } from "./SpriteFrames";
import { WalkAnimation } from "./WalkAnimation";
import type { WorldItem } from "./WorldInteraction";
import { HERO_NIGHT_WALK_CYCLE_DISTANCE, WORLD_ART } from "./config/WorldArtConfig";

/** 南侧巡村站点靠电子厂西边。中间一站保留跨屏的厂房占地净空。 */
export const XUCHAO_STROLL = [{ x: 489, y: 966 }, { x: 490, y: 1017 }, { x: 462, y: 1020 }] as const;
/** 秒杀字效参照淡紫儿命中飘字的画幅和抬升高度，贴图以字幅上沿中心定位。 */
// 原吸入终点是基础站姿高度的 57%，按当时同伴身高 120% 换成同伴自己的高度比例。
const LOOK = { intake: .28, textSeconds: .62, waveSize: 18, mouthHeight: .475, waveHeight: .52,
    textLift: 100, textFrame: "fx_telang_instant_kill", textWidth: 112, ghostLift: 26,
    intakeTextDelay: .23 } as const;
/** 约 0.9 个常速实秒。近一个渲染间隔保留拳头接触格；裂面以右向命中格实宽定标。 */
const CRACK = { seconds: .72, open: .14, fade: .39, contactHold: .04, width: 1.7, groundRatio: .5,
    reference: "hero_telang_right_attack_2" } as const;
const CRACK_FACING = { RIGHT: [1, 0], LEFT: [-1, 0], DOWN: [0, 1], UP: [0, -1] } as const;
// 裂面由命中点起开，两根主裂纹各有几处分叉。使用固定形状，连续绘制时不随机变形。
const CRACK_CORE = [[-.48, .03], [-.27, -.07], [-.11, -.20], [.02, -.10], [.16, 0], [.36, -.10], [.50, .01],
    [.36, .06], [.19, .23], [.03, .13], [-.12, .04], [-.28, .12]] as const;
const CRACK_EDGES = [
    [[0, 0], [-.13, -.1], [-.35, .04], [-.52, .13], [-.67, .03], [-.84, .08], [-1, .02]],
    [[0, 0], [.18, .1], [.34, -.04], [.52, .05], [.67, -.09], [.84, .02], [1, -.07]],
    [[-.52, .13], [-.61, .31], [-.8, .30], [-.89, .55]],
    [[-.35, .04], [-.47, -.17], [-.58, -.19], [-.7, -.44]],
    [[.04, .08], [-.09, .23], [-.03, .41], [-.15, .60]],
    [[.34, -.04], [.44, -.23], [.60, -.28], [.69, -.52]],
    [[.52, .05], [.64, .19], [.78, .21], [.91, .46]],
] as const;
const CRACK_CHIPS = [[-.42, -.19], [.26, .23], [-.26, .24], [.56, -.19], [-.65, -.13]] as const;
/** 旧夜高速追击按每 156 地图单位取一轮六帧。统一移速后由共用步态定标。 */
const SUMMON_RUN_STRIDE = 156;
type Capture = { start: number; from: RoadPoint; to: RoadPoint; enemy: Enemy };
type FistHit = Extract<CombatFeedback, { type: "xuchaoHit" }>;
type GroundImpact = { at: RoadPoint; direction: FistHit["direction"]; since: number };

export class XuchaoVisuals {
    readonly body = new Laya.Sprite();
    readonly stroll = new HeroStroll(XUCHAO_STROLL);
    private readonly companion = new Laya.Sprite();
    private readonly shadow = new Laya.Sprite();
    private readonly companionShadow = new Laya.Sprite();
    private readonly effects = new Laya.Sprite();
    private readonly ground = new Laya.Sprite();
    private readonly ghost = new Laya.Sprite();
    private readonly text = new Laya.Sprite();
    private readonly swallowed: EnemyVisuals;
    private readonly walk: WalkAnimation;
    private readonly summonWalk: WalkAnimation;
    private battle: BattleSimulation | null = null;
    private readonly groundImpacts = new Map<number, GroundImpact>();
    private fistCue?: { tick: number; since: number; direction: FistHit["direction"] };
    private capture: Capture | null = null;

    constructor(world: Laya.Sprite, private readonly art: SpriteFrames) {
        this.walk = new WalkAnimation(art, WORLD_ART.villageActor.walkCycleSeconds);
        this.summonWalk = new WalkAnimation(art);
        this.body.name = C.actorId;
        this.body.hitArea = new Laya.Rectangle();
        this.companion.name = C.summon.name;
        this.shadow.name = "HeroShadow:xuchao";
        this.companionShadow.name = "HeroShadow:telang";
        this.shadow.graphics.drawEllipse(0, 1, 16, 5, "rgba(48,29,31,.38)", null, 0);
        // 同伴阴影从原 20×6 半轴等比扩大 1.3 倍，脚下偏移沿用原锚点。
        this.companionShadow.graphics.drawEllipse(0, 1, 26, 7.8, "rgba(48,29,31,.38)", null, 0);
        this.effects.name = "XuchaoEffects";
        this.ground.name = "TelangGroundCrack";
        this.text.name = "TelangInstantKill";
        for (const node of [this.shadow, this.body, this.companionShadow, this.companion, this.ghost, this.effects, this.ground, this.text]) {
            node.visible = node.mouseEnabled = false;
            world.addChild(node);
        }
        this.swallowed = new EnemyVisuals(this.ghost, art);
    }

    get hasImpact() { return this.capture !== null || this.groundImpacts.size > 0; }

    update(battle: BattleSimulation | null, layout: GameLayout, events: readonly CombatFeedback[], time: number,
        day = false, pickable = false): WorldItem[] {
        if (this.battle !== battle) {
            this.battle = battle;
            this.capture = null;
            this.groundImpacts.clear();
            this.fistCue = undefined;
            this.walk.reset();
            this.summonWalk.reset();
        }
        const hero = battle?.xuchao;
        for (const event of events) if (event.type === "xuchaoHit" && event.source === "summon" && hero && event.hurt.length) {
            const enemy = event.hurt[0];
            this.fistCue = { tick: event.tick, since: time, direction: event.direction };
            this.groundImpacts.set(enemy.seq, { at: event.at, direction: event.direction, since: time });
            if (event.swallowed) this.capture = { start: time, from: event.at, to: { ...hero.summon.position }, enemy };
        }
        const textDuration = battle?.strengthenedHeroSkills ? HERO_SKILLS.impactDuration * NIGHT_PACE.presentationRate : LOOK.textSeconds;
        if (this.capture && time - this.capture.start >= textDuration) this.capture = null;
        for (const [seq, impact] of this.groundImpacts)
            if (time - impact.since >= CRACK.seconds) this.groundImpacts.delete(seq);

        const night = !!hero && this.art.ready("night") && (!battle!.outcome || this.hasImpact) &&
            (!hero.usesFieldSummon || !!battle!.scheduler?.visible(C.actorId));
        const ownerVisible = this.art.ready("village") && (day || night);
        const gateOpacity = this.body.alpha = this.shadow.alpha = heroGateOpacity(layout, night ? hero!.owner.position : undefined);
        this.body.visible = this.shadow.visible = ownerVisible && gateOpacity > 0;
        this.body.mouseEnabled = this.body.visible && day && pickable;
        this.companion.visible = this.companionShadow.visible = night;
        this.ghost.visible = this.text.visible = this.effects.visible = this.ground.visible = false;
        if (!ownerVisible) { this.companion.visible = this.companionShadow.visible = false; return []; }

        const height = WORLD_ART.heroStandingHeight;
        const width = this.art.widthForVisibleHeight(C.spritePrefix + "_down_idle", height);
        const depth: WorldItem[] = [];
        if (this.body.visible) {
            const at = this.draw(this.body, this.shadow, this.walk, C.spritePrefix, width, layout, time, night ? hero!.owner : undefined);
            if (day) this.body.getGraphicBounds(false, this.body.hitArea as Laya.Rectangle);
            depth.push({ id: this.shadow.name, node: this.shadow, y: at.y - .01, ground: true },
                { id: this.body.name, node: this.body, y: at.y });
        }

        if (!night) return depth;
        const tick = battle!.tick;
        this.companion.visible = this.companionShadow.visible = hero!.spawnProgress(tick) > 0;
        if (!this.companion.visible) return depth;
        const companionHeight = WORLD_ART.villageActor.standingHeight * C.summon.heightScale;
        const fullWidth = this.art.widthForVisibleHeight(C.summon.spritePrefix + "_down_idle", companionHeight);
        const stride = battle!.unifiedHeroMovement ? HERO_NIGHT_WALK_CYCLE_DISTANCE : SUMMON_RUN_STRIDE;
        const cue = this.fistCue, strikeTick = hero!.summonContactTick;
        const fistContact = !!cue && cue.tick === strikeTick;
        // 批量推进可能跨过接触甚至整个收拳。没有更新的出拳接管时，补画实际事件的接触姿势。
        const showContact = cue && (fistContact || strikeTick === undefined) && time - cue.since < CRACK.contactHold;
        const pose = showContact ? { ...hero!.summon, direction: cue.direction, motion: "attack" as const, motionSeconds: 0 } : hero!.summon;
        const buddy = this.draw(this.companion, this.companionShadow, this.summonWalk, C.summon.spritePrefix,
            fullWidth, layout, time, pose, stride, fistContact || !!showContact);
        depth.push({ id: this.companionShadow.name, node: this.companionShadow, y: buddy.y - .01, ground: true },
            { id: this.companion.name, node: this.companion, y: buddy.y });

        if (this.groundImpacts.size) {
            this.ground.visible = true;
            depth.push({ id: this.ground.name, node: this.ground,
                y: this.drawCracks(layout, fullWidth, buddy.y, time) - .04, ground: true });
        }
        const wave = hero!.projectile;
        if (wave && !battle!.outcome) {
            const g = this.effects.graphics;
            g.clear();
            const t = Math.max(0, Math.min(1, (tick - wave.start) / (wave.contact - wave.start)));
            const point = { x: wave.origin.x + (wave.aim.x - wave.origin.x) * t, y: wave.origin.y + (wave.aim.y - wave.origin.y) * t };
            const at = projectBattlePoint(layout, point), scale = battleActorScale(layout, point.y);
            const x = at.x, y = at.y - height * LOOK.waveHeight * scale;
            // 冷色光圈内保留深色轮廓，让能量球在草地和浅色怪物身上都能找到边界。
            g.drawCircle(x, y, (LOOK.waveSize + 5) * scale, "rgba(73,231,202,.35)");
            g.drawCircle(x, y, (LOOK.waveSize + 2) * scale, "#145361");
            g.drawCircle(x, y, LOOK.waveSize * scale, "#48c7b6", "#ddfff3", 3);
            g.drawCircle(x - 3, y - 3, LOOK.waveSize * .48 * scale, "#ddfff3");
            this.effects.visible = true;
            depth.push({ id: this.effects.name, node: this.effects, y: Math.max(at.y, buddy.y) + .2 });
        }

        const capture = this.capture;
        if (capture) {
            const age = time - capture.start;
            const t = Math.max(0, Math.min(1, age / LOOK.intake));
            if (t < 1) {
                const progress = t * t;
                const point = { x: capture.from.x + (capture.to.x - capture.from.x) * progress,
                    y: capture.from.y + (capture.to.y - capture.from.y) * progress };
                const at = projectBattlePoint(layout, point), scale = battleActorScale(layout, point.y);
                const y = at.y - companionHeight * LOOK.mouthHeight * progress * scale - LOOK.ghostLift * Math.sin(t * Math.PI);
                const { enemy } = capture;
                this.swallowed.draw(enemy.kind, enemy.appearanceSeed, enemy.walkDistance, false);
                const shrink = (1 - .92 * progress) * scale;
                this.ghost.scale(this.ghost.scaleX * shrink, this.ghost.scaleY * shrink).pos(at.x, y);
                this.ghost.alpha = 1 - progress;
                this.ghost.visible = true;
                depth.push({ id: "TelangSwallow", node: this.ghost, y: buddy.y + .25 });
            }
            this.art.applyFrame(this.text, LOOK.textFrame, LOOK.textWidth);
            this.text.visible = age >= LOOK.intakeTextDelay;
            this.text.alpha = Math.max(0, Math.min(1, (age - LOOK.intakeTextDelay) / .08, (textDuration - age) / .2));
            const rise = Math.max(0, Math.min(age - LOOK.intakeTextDelay, LOOK.textSeconds));
            const textScale = .8 + .2 * Math.min(1, rise / .1);
            this.text.scale(textScale, textScale);
            const at = projectBattlePoint(layout, capture.from);
            this.text.pos(at.x, Math.max(layout.mapTop, at.y - LOOK.textLift - rise * 28));
            // 飘字绘制在战场实体上方，目标脚底深度只用于人物和吸入动作。
            depth.push({ id: this.text.name, node: this.text, y: Infinity });
        }
        return depth;
    }

    private drawCracks(layout: GameLayout, fullWidth: number, groundY: number, time: number) {
        const g = this.ground.graphics;
        g.clear();
        const { rect, sourceSize } = this.art.contentBounds(CRACK.reference);
        const halfWidth = fullWidth * rect.w / sourceSize.w * CRACK.width * .5;
        for (const { at, direction, since } of this.groundImpacts.values()) {
            const age = time - since;
            const center = projectBattlePoint(layout, at);
            const scale = battleActorScale(layout, at.y);
            const span = halfWidth * scale * (1 - .78 * (1 - Math.min(1, age / CRACK.open)) ** 2);
            const alpha = Math.min(1, (CRACK.seconds - age) / CRACK.fade);
            const [dx, dy] = CRACK_FACING[direction];
            const points = (path: readonly (readonly [number, number])[]) => {
                const projected: number[] = [];
                for (const [along, across] of path) projected.push((dx * along - dy * across) * span,
                    (dy * along + dx * across) * span * CRACK.groundRatio);
                return projected;
            };
            g.drawPoly(center.x, center.y, points(CRACK_CORE), `rgba(29,17,34,${alpha * .91})`);
            CRACK_EDGES.forEach((path, i) => {
                const edge = points(path), thickness = (i < 2 ? 4.4 : 2.1) * scale;
                g.drawLines(center.x, center.y, edge, `rgba(58,35,45,${alpha})`, thickness);
                g.drawLines(center.x, center.y - thickness * .37, edge, `rgba(229,168,95,${alpha * .71})`, scale);
            });
            const lift = Math.sin(Math.PI * Math.min(1, age / .36)) * 13 * scale;
            for (const [along, across] of CRACK_CHIPS) {
                const [x, y] = points([[along, across]]);
                g.drawPoly(center.x + x, center.y + y - lift, [-3 * scale, scale, 0, -2 * scale, 4 * scale, 0, scale, 3 * scale],
                    `rgba(189,131,81,${alpha * .82})`);
            }
            groundY = Math.min(groundY, center.y);
        }
        return groundY;
    }

    private draw(node: Laya.Sprite, shadow: Laya.Sprite, walk: WalkAnimation, prefix: string,
        width: number, layout: GameLayout, time: number, pose?: XuchaoSortie["owner"], summonStride?: number, fistContact = false) {
        const direction = pose?.direction ?? this.stroll.direction;
        const mirror = direction === "LEFT";
        const root = prefix + "_" + (mirror ? "right" : direction.toLowerCase());
        const at = pose ? projectBattlePoint(layout, pose.position) : this.stroll.position(layout);
        const original = pose && node !== this.body ? battleActorScale(layout, pose.position.y) : undefined;
        const { frameScale: scale, multiplier, size } = original === undefined ? heroBodyAppearance(layout, at.y, pose?.position)
            : { frameScale: original, multiplier: 1, size: original };
        const attacking = pose?.motion === "attack";
        const attack = attacking ? this.art.animation(root + "_attack") : null;
        // 召唤物从挥拳切回走路时，步态时钟从相邻的过脚相位继续。
        const walking = pose ? pose.motion === "walk" : this.stroll.walking;
        const summonTravel = pose && summonStride !== undefined ? { distance: pose.walkDistance, cycleDistance: summonStride } : undefined;
        const walkFrame = !attack || summonTravel
            ? walk.frameAt(node.name, { ...at, direction, walking, travel: summonTravel }, root + "_walk", width, layout, time)
            : undefined;
        let frame = walkFrame!;
        if (attack) {
            const sample = Math.min(attack.frameIds.length - 1, Math.floor(pose!.motionSeconds * attack.fps));
            // 龙龙攻速叠加后，战斗步取整可能把接触拍选到前一格。同一拳内不退回预备格。
            frame = attack.frameIds[fistContact && attack.contactFrame !== undefined ? Math.max(sample, attack.contactFrame) : sample];
        }
        this.art.applyFrame(node, frame, width * scale);
        node.scaleX = mirror ? -multiplier : multiplier;
        node.scaleY = multiplier;
        node.pos(at.x, at.y);
        shadow.scale(size, size);
        drawHeroGroundShadow(shadow, this.art, frame, at, width * size, mirror);
        return at;
    }
}
