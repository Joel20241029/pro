import { drawGroundCrack, GROUND_CRACK } from "./GroundCrack";
import { battleActorScale, projectBattlePoint } from "./BattleProjection";
import { XUCHAO as C } from "../config/XuchaoHeroConfig";
import { HERO_SKILLS } from "../config/HeroSkillConfig";
import { NIGHT_PACE } from "../config/RuleConfig";
import type { BattleSimulation, CombatFeedback, Enemy } from "../game/BattleSimulation";
import type { RoadPoint } from "../game/BattleRoad";
import type { XuchaoSortie } from "../game/XuchaoSortie";
import { EnemyVisuals } from "./EnemyVisuals";
import type { GameLayout } from "./GameLayout";
import { applyHeroFrame, heroAttachedScale, heroBodyAppearance, heroGateOpacity, heroShotDepth, heroGateLift, projectHeroPoint } from "./HeroWorldAppearance";
import { drawHeroGroundShadow } from "./HeroGroundShadow";
import { HeroStroll } from "./HeroStroll";
import type { SpriteFrames } from "./SpriteFrames";
import { heroWalkTravel, WalkAnimation } from "./WalkAnimation";
import type { WorldItem } from "./WorldInteraction";
import { WORLD_ART } from "./config/WorldArtConfig";

/** 南侧巡村偏好站点沿庭院步道排布，避开右侧菜畦。 */
export const XUCHAO_STROLL = [{ x: 312, y: 966 }, { x: 314, y: 1017 }, { x: 260, y: 1020 }] as const;
/** 秒杀字效参照淡紫儿命中飘字的画幅和抬升高度，贴图以字幅上沿中心定位。 */
// 双锤站姿嘴部在足点上方约六成身高，吸入终点随战场透视缩放。
const LOOK = { intake: .28, textSeconds: .62, waveSize: 18, mouthHeight: .59, waveHeight: .52,
    textLift: 100, textFrame: "fx_telang_instant_kill", textWidth: 112, ghostLift: 26,
    intakeTextDelay: .23 } as const;
// 165×120 的普攻第三格，相对足点的掌心。正面和侧面让发光球芯贴在掌外，背面由人物遮住内侧。
const PALM = { DOWN: [-17, -30], RIGHT: [25, -30], LEFT: [-25, -30], UP: [23, -33] } as const;
/** 约 0.9 个常速实秒。近一个渲染间隔保留双锤接触格；裂面以右向命中格实宽定标。 */
const CRACK = { ...GROUND_CRACK, contactHold: .04, width: 1.7,
    reference: "hero_telang_right_slam_2" } as const;
/** 审定单锤前摇分 70/120 毫秒，双锤分 120/190 毫秒。命中与收锤按原战斗窗口同比缩放。 */
const HAMMER = { raise: 70 / 190, liftBoth: 120 / 310, singleRecovery: .5, knee: 150 / 350, waist: 250 / 350 } as const;
type Capture = { start: number; from: RoadPoint; to: RoadPoint; enemy: Enemy };
type HammerHit = Extract<CombatFeedback, { type: "xuchaoHit" }>;
type GroundImpact = { at: RoadPoint; direction: HammerHit["direction"]; since: number };

export class XuchaoVisuals {
    readonly body = new Laya.Sprite();
    readonly stroll = new HeroStroll(XUCHAO_STROLL);
    readonly companion = new Laya.Sprite();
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
    private hammerCue?: { tick: number; since: number; slam: boolean; direction: HammerHit["direction"] };
    private capture: Capture | null = null;

    constructor(world: Laya.Sprite, private readonly art: SpriteFrames) {
        this.walk = new WalkAnimation(art, WORLD_ART.villageActor.walkCycleSeconds);
        this.summonWalk = new WalkAnimation(art);
        this.body.name = C.actorId;
        this.body.hitArea = new Laya.Rectangle();
        this.companion.name = C.summon.name;
        this.shadow.name = "HeroShadow:xuchao";
        this.companionShadow.name = "HeroShadow:telang";
        // 同伴和徐超共用普通英雄身高与脚下投影。
        this.effects.name = "XuchaoEffects";
        this.ground.name = "TelangGroundCrack";
        this.text.name = "TelangInstantKill";
        for (const node of [this.shadow, this.body, this.companionShadow, this.companion, this.ghost, this.effects, this.ground, this.text]) {
            node.visible = node.mouseEnabled = false;
            world.addChild(node);
        }
        this.swallowed = new EnemyVisuals(this.ghost, art);
    }

    get hasImpact() { return !!this.hammerCue || this.capture !== null || this.groundImpacts.size > 0; }

    update(battle: BattleSimulation | null, layout: GameLayout, events: readonly CombatFeedback[], time: number,
        day = false, pickable = false): WorldItem[] {
        if (this.battle !== battle) {
            this.battle = battle;
            this.capture = null;
            this.groundImpacts.clear();
            this.hammerCue = undefined;
            this.walk.reset();
            this.summonWalk.reset();
        }
        const hero = battle?.xuchao;
        for (const event of events) if (event.type === "xuchaoHit" && event.source === "summon" && hero && event.hurt.length) {
            const enemy = event.hurt[0];
            this.hammerCue = { tick: event.tick, since: time, slam: event.slam, direction: event.direction };
            if (event.slam) this.groundImpacts.set(enemy.seq, { at: event.at, direction: event.direction, since: time });
            if (event.swallowed) this.capture = { start: time, from: event.at, to: { ...hero.summon.position }, enemy };
        }
        if (this.hammerCue && time - this.hammerCue.since >= CRACK.contactHold) this.hammerCue = undefined;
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
        const companionHeight = height;
        const fullWidth = this.art.widthForVisibleHeight(C.summon.spritePrefix + "_down_idle", companionHeight);
        // 一次渲染跨过整个攻击时仍补画命中格，后一次挥锤开始后不再覆盖。
        const cue = this.hammerCue, strikeTick = hero!.summonContactTick;
        const showContact = cue && (cue.tick === strikeTick || strikeTick === undefined);
        const pose = showContact ? { ...hero!.summon, direction: cue.direction, motion: "attack" as const,
            motionSeconds: C.summon.windup } : hero!.summon;
        const buddy = this.draw(this.companion, this.companionShadow, this.summonWalk, C.summon.spritePrefix,
            fullWidth, layout, time, pose, showContact ? cue.slam : hero!.summonSlam);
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
            // 模拟已递增一步，发射当帧应显示在手掌上。召唤物仍按自己的攻击时钟播放。
            const t = Math.max(0, Math.min(1, (tick - 1 - wave.start) / (wave.contact - wave.start)));
            const point = { x: wave.origin.x + (wave.aim.x - wave.origin.x) * t, y: wave.origin.y + (wave.aim.y - wave.origin.y) * t };
            const at = projectBattlePoint(layout, point), depthScale = battleActorScale(layout, point.y);
            at.y -= heroGateLift(layout, wave.origin) * (1 - t);
            const [hx, hy] = PALM[wave.direction];
            const originScale = heroAttachedScale(layout, wave.origin);
            const handScale = originScale * width / this.art.contentBounds(C.spritePrefix + "_down_idle").sourceSize.w;
            const side = wave.direction === "LEFT" ? -1 : wave.direction === "RIGHT" ? 1 : 0;
            const reach = LOOK.waveSize * originScale;
            const x = at.x + (hx * handScale + side * reach) * (1 - t);
            const y = at.y + (hy * handScale + (wave.direction === "DOWN" ? reach : 0)) * (1 - t)
                - height * LOOK.waveHeight * depthScale * t;
            const scale = depthScale * 1.3;
            // 冷色光圈内保留深色轮廓，让能量球在草地和浅色怪物身上都能找到边界。
            g.drawCircle(x, y, (LOOK.waveSize + 5) * scale, "rgba(73,231,202,.35)");
            g.drawCircle(x, y, (LOOK.waveSize + 2) * scale, "#145361");
            g.drawCircle(x, y, LOOK.waveSize * scale, "#48c7b6", "#ddfff3", 3);
            g.drawCircle(x - 3, y - 3, LOOK.waveSize * .48 * scale, "#ddfff3");
            this.effects.visible = true;
            depth.push({ id: this.effects.name, node: this.effects,
                y: heroShotDepth(wave.direction === "UP", t, this.body.y, Math.max(at.y, buddy.y) + .2) });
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
                at.y -= heroGateLift(layout, capture.to) * progress;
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
            drawGroundCrack(g, center, direction, age, halfWidth * scale, scale);
            groundY = Math.min(groundY, center.y);
        }
        return groundY;
    }

    private draw(node: Laya.Sprite, shadow: Laya.Sprite, walk: WalkAnimation, prefix: string,
        width: number, layout: GameLayout, time: number, pose?: XuchaoSortie["owner"], slam = false) {
        const direction = pose?.direction ?? this.stroll.direction;
        const mirror = direction === "LEFT";
        const root = prefix + "_" + (mirror ? "right" : direction.toLowerCase());
        const at = pose ? projectHeroPoint(layout, pose.position) : this.stroll.position(layout);
        const size = pose && node !== this.body ? battleActorScale(layout, pose.position.y)
            : heroBodyAppearance(layout, at.y, pose?.position).size;
        const attacking = pose?.motion === "attack";
        const attack = attacking ? this.art.animation(root + (slam ? "_slam" : "_attack")) : null;
        // 攻击期间登记停步，收招后从相邻过脚相位起步，避免累加攻击经过的时间。
        const walking = pose ? pose.motion === "walk" : this.stroll.walking;
        let frame = walk.frameAt(node.name, { ...at, direction, walking, travel: heroWalkTravel(pose) },
            root + "_walk", width, layout, time);
        if (attack && node === this.companion) {
            const elapsed = pose!.motionSeconds;
            if (elapsed < C.summon.windup) {
                const raise = slam ? HAMMER.liftBoth : HAMMER.raise;
                frame = attack.frameIds[elapsed < C.summon.windup * raise ? 0 : 1];
            } else {
                const recovery = (elapsed - C.summon.windup) / (C.summon.pose - C.summon.windup);
                const offset = slam ? recovery < HAMMER.knee ? 0 : recovery < HAMMER.waist ? 1 : 2
                    : recovery < HAMMER.singleRecovery ? 0 : 1;
                frame = attack.frameIds[attack.contactFrame! + offset];
            }
        } else if (attack) {
            frame = attack.frameIds[Math.min(attack.frameIds.length - 1, Math.floor(pose!.motionSeconds * attack.fps))];
        }
        applyHeroFrame(this.art, node, frame, width, size, mirror);
        node.pos(at.x, at.y);
        drawHeroGroundShadow(shadow, this.art, frame, at, width * size, mirror);
        return at;
    }
}
