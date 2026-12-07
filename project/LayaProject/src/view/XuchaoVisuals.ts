import { battleActorScale, projectBattlePoint } from "./BattleProjection";
import { XUCHAO as C } from "../config/XuchaoHeroConfig";
import { HERO_SKILLS } from "../config/HeroSkillConfig";
import { NIGHT_PACE } from "../config/RuleConfig";
import type { BattleSimulation, CombatFeedback, Enemy } from "../game/BattleSimulation";
import type { RoadPoint } from "../game/BattleRoad";
import type { XuchaoSortie } from "../game/XuchaoSortie";
import { EnemyVisuals } from "./EnemyVisuals";
import { villageActorScale, type GameLayout } from "./GameLayout";
import { drawHeroGroundShadow } from "./HeroGroundShadow";
import { HeroStroll } from "./HeroStroll";
import type { SpriteFrames } from "./SpriteFrames";
import { WalkAnimation } from "./WalkAnimation";
import type { WorldItem } from "./WorldInteraction";
import { HERO_NIGHT_WALK_CYCLE_DISTANCE, WORLD_ART } from "./config/WorldArtConfig";

/** 南侧巡村站点靠电子厂西边。中间一站保留跨屏的厂房占地净空。 */
export const XUCHAO_STROLL = [{ x: 489, y: 966 }, { x: 490, y: 1017 }, { x: 462, y: 1020 }] as const;
/** 秒杀字效参照淡紫儿命中飘字的画幅和抬升高度，贴图以字幅上沿中心定位。 */
const LOOK = { intake: .28, textSeconds: .62, waveSize: 18, mouthHeight: .57, waveHeight: .52,
    textLift: 100, textFrame: "fx_telang_instant_kill", textWidth: 112, buffRing: 15, ghostLift: 26,
    intakeTextDelay: .23, fistFlash: .16 } as const;
/** 旧夜高速追击按每 156 地图单位取一轮六帧。统一移速后由共用步态定标。 */
const SUMMON_RUN_STRIDE = 156;
type Capture = { start: number; from: RoadPoint; to: RoadPoint; enemy: Enemy };

export class XuchaoVisuals {
    readonly body = new Laya.Sprite();
    readonly stroll = new HeroStroll(XUCHAO_STROLL);
    private readonly companion = new Laya.Sprite();
    private readonly shadow = new Laya.Sprite();
    private readonly companionShadow = new Laya.Sprite();
    private readonly effects = new Laya.Sprite();
    private readonly ghost = new Laya.Sprite();
    private readonly text = new Laya.Sprite();
    private readonly swallowed: EnemyVisuals;
    private readonly walk: WalkAnimation;
    private readonly summonWalk: WalkAnimation;
    private battle: BattleSimulation | null = null;
    private empoweredHit: { at: RoadPoint; since: number } | null = null;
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
        this.companionShadow.graphics.drawEllipse(0, 1, 20, 6, "rgba(48,29,31,.38)", null, 0);
        this.effects.name = "XuchaoEffects";
        this.text.name = "TelangInstantKill";
        for (const node of [this.shadow, this.body, this.companionShadow, this.companion, this.ghost, this.effects, this.text]) {
            node.visible = node.mouseEnabled = false;
            world.addChild(node);
        }
        this.swallowed = new EnemyVisuals(this.ghost, art);
    }

    get hasImpact() { return this.capture !== null; }

    update(battle: BattleSimulation | null, layout: GameLayout, events: readonly CombatFeedback[], time: number,
        day = false, pickable = false): WorldItem[] {
        if (this.battle !== battle) {
            this.battle = battle;
            this.capture = null;
            this.empoweredHit = null;
            this.walk.reset();
            this.summonWalk.reset();
        }
        const hero = battle?.xuchao;
        for (const event of events) if (event.type === "xuchaoHit" && event.source === "summon" && hero) {
            if (event.swallowed) this.capture = { start: time, from: event.at, to: { ...hero.summon.position }, enemy: event.hurt[0] };
            else if (event.tick < hero.buffUntil) this.empoweredHit = { at: event.at, since: time };
        }
        const textDuration = battle?.strengthenedHeroSkills ? HERO_SKILLS.impactDuration * NIGHT_PACE.presentationRate : LOOK.textSeconds;
        if (this.capture && time - this.capture.start >= textDuration) this.capture = null;
        if (this.empoweredHit && time - this.empoweredHit.since >= LOOK.fistFlash) this.empoweredHit = null;

        const night = !!hero && this.art.ready("night") && (!battle!.outcome || !!this.capture) &&
            (!hero.usesFieldSummon || !!battle!.scheduler?.visible(C.actorId));
        this.body.visible = this.shadow.visible = this.art.ready("village") && (day || night);
        this.body.mouseEnabled = this.body.visible && day && pickable;
        this.companion.visible = this.companionShadow.visible = night;
        this.ghost.visible = this.text.visible = this.effects.visible = false;
        if (!this.body.visible) return [];

        const height = WORLD_ART.villageActor.standingHeight;
        const width = this.art.widthForVisibleHeight(C.spritePrefix + "_down_idle", height);
        const at = night ? this.draw(this.body, this.shadow, this.walk, C.spritePrefix, width, layout, time, hero!.owner)
            : this.draw(this.body, this.shadow, this.walk, C.spritePrefix, width, layout, time);
        if (day) this.body.getGraphicBounds(false, this.body.hitArea as Laya.Rectangle);
        const depth: WorldItem[] = [
            { id: this.shadow.name, node: this.shadow, y: at.y - .01, ground: true },
            { id: this.body.name, node: this.body, y: at.y }
        ];

        if (!night) return depth;
        const tick = battle!.tick;
        const scale = hero!.spawnProgress(tick);
        const grow = hero!.usesFieldSummon ? scale * scale * (3 - 2 * scale) : .06 + .94 * (1 - (1 - scale) ** 3);
        this.companion.visible = this.companionShadow.visible = grow > 0;
        if (!this.companion.visible) return depth;
        const fullWidth = this.art.widthForVisibleHeight(C.summon.spritePrefix + "_down_idle", height * C.summon.heightScale);
        const buddyScale = battleActorScale(layout, hero!.summon.position.y);
        const stride = battle!.unifiedHeroMovement ? HERO_NIGHT_WALK_CYCLE_DISTANCE : SUMMON_RUN_STRIDE;
        const buddy = this.draw(this.companion, this.companionShadow, this.summonWalk, C.summon.spritePrefix, fullWidth * grow, layout, time, hero!.summon, grow, stride);
        depth.push({ id: this.companionShadow.name, node: this.companionShadow, y: buddy.y - .01, ground: true },
            { id: this.companion.name, node: this.companion, y: buddy.y });

        const g = this.effects.graphics;
        g.clear();
        if (hero!.usesFieldSummon && scale < 1) {
            const pulse = Math.sin(Math.PI * scale), span = (12 + scale * 18) * buddyScale;
            g.drawEllipse(buddy.x, buddy.y, span, span * .29, null, `rgba(122,232,206,${pulse * .7})`, 2);
            g.drawEllipse(buddy.x, buddy.y, span * .58, span * .16, `rgba(82,172,156,${pulse * .24})`, null, 0);
        }
        const wave = hero!.projectile;
        if (wave && !battle!.outcome) {
            const t = Math.max(0, Math.min(1, (tick - wave.start) / (wave.contact - wave.start)));
            const point = { x: wave.origin.x + (wave.aim.x - wave.origin.x) * t, y: wave.origin.y + (wave.aim.y - wave.origin.y) * t };
            const at = projectBattlePoint(layout, point), scale = battleActorScale(layout, point.y);
            const x = at.x, y = at.y - height * LOOK.waveHeight * scale;
            // 冷色光圈内保留深色轮廓，让能量球在草地和浅色怪物身上都能找到边界。
            g.drawCircle(x, y, (LOOK.waveSize + 5) * scale, "rgba(73,231,202,.35)");
            g.drawCircle(x, y, (LOOK.waveSize + 2) * scale, "#145361");
            g.drawCircle(x, y, LOOK.waveSize * scale, "#48c7b6", "#ddfff3", 3);
            g.drawCircle(x - 3, y - 3, LOOK.waveSize * .48 * scale, "#ddfff3");
        }
        if (tick < hero!.buffUntil && !battle!.outcome) {
            const pulse = 1 + .10 * Math.sin(time * 12);
            g.drawEllipse(buddy.x, buddy.y - 3, LOOK.buffRing * pulse * buddyScale, 5 * buddyScale, null, "#f2b84c", 1.6);
            if (battle!.strengthenedHeroSkills) {
                const chest = buddy.y - height * buddyScale / 3;
                g.drawEllipse(buddy.x, chest, height * .43 * pulse * buddyScale, height * .37 * buddyScale, "rgba(245,178,38,.12)", "#efbe58", 3);
            }
        }
        if (this.empoweredHit) {
            const { at: hit, since } = this.empoweredHit, t = (time - since) / LOOK.fistFlash;
            const at = projectBattlePoint(layout, hit), scale = battleActorScale(layout, hit.y);
            const x = at.x, y = at.y - height * .33 * scale;
            for (const side of [-1, 1]) {
                const reach = (6 + t * 12) * scale;
                g.drawLine(x + side * reach, y - 2, x + side * (reach + 7), y - 9,
                    `rgba(255,213,114,${1 - t})`, 2.6);
            }
        }
        this.effects.visible = !!wave || tick < hero!.buffUntil || !!this.empoweredHit || hero!.usesFieldSummon && scale < 1;
        if (this.effects.visible) depth.push({ id: this.effects.name, node: this.effects, y: Math.max(at.y, buddy.y) + .2 });

        const capture = this.capture;
        if (capture) {
            const age = time - capture.start;
            const t = Math.max(0, Math.min(1, age / LOOK.intake));
            if (t < 1) {
                const progress = t * t;
                const point = { x: capture.from.x + (capture.to.x - capture.from.x) * progress,
                    y: capture.from.y + (capture.to.y - capture.from.y) * progress };
                const at = projectBattlePoint(layout, point), scale = battleActorScale(layout, point.y);
                const y = at.y - height * LOOK.mouthHeight * progress * scale - LOOK.ghostLift * Math.sin(t * Math.PI);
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

    private draw(node: Laya.Sprite, shadow: Laya.Sprite, walk: WalkAnimation, prefix: string,
        width: number, layout: GameLayout, time: number, pose?: XuchaoSortie["owner"], growth = 1, summonStride?: number) {
        const direction = pose?.direction ?? this.stroll.direction;
        const mirror = direction === "LEFT";
        const root = prefix + "_" + (mirror ? "right" : direction.toLowerCase());
        const at = pose ? projectBattlePoint(layout, pose.position) : this.stroll.position(layout);
        const scale = pose ? battleActorScale(layout, pose.position.y) : villageActorScale(layout, at.y);
        const attacking = pose?.motion === "attack";
        const attack = attacking ? this.art.animation(root + "_attack") : null;
        // 召唤物从挥拳切回走路时，步态时钟从相邻的过脚相位继续。
        const walking = pose ? pose.motion === "walk" : this.stroll.walking;
        const summonTravel = pose && summonStride !== undefined ? { distance: pose.walkDistance, cycleDistance: summonStride } : undefined;
        const walkFrame = !attack || summonTravel
            ? walk.frameAt(node.name, { ...at, direction, walking, travel: summonTravel }, root + "_walk", width, layout, time)
            : undefined;
        const frame = attack
            ? attack.frameIds[Math.min(attack.frameIds.length - 1, Math.floor(pose!.motionSeconds * attack.fps))]
            : walkFrame!;
        this.art.applyFrame(node, frame, width * scale);
        node.scaleX = mirror ? -1 : 1;
        node.pos(at.x, at.y);
        shadow.scale(growth * scale, growth * scale);
        drawHeroGroundShadow(shadow, this.art, frame, at, width * scale, mirror);
        return at;
    }
}
