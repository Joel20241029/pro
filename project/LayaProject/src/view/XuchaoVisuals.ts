import { XUCHAO as C } from "../config/XuchaoHeroConfig";
import { HERO_SKILLS } from "../config/HeroSkillConfig";
import { NIGHT_PACE } from "../config/RuleConfig";
import type { BattleSimulation, CombatFeedback, Enemy } from "../game/BattleSimulation";
import type { RoadPoint } from "../game/BattleRoad";
import type { XuchaoSortie } from "../game/XuchaoSortie";
import { EnemyVisuals } from "./EnemyVisuals";
import type { GameLayout } from "./GameLayout";
import { drawHeroGroundShadow } from "./HeroGroundShadow";
import { HeroStroll } from "./HeroStroll";
import type { SpriteFrames } from "./SpriteFrames";
import { WalkAnimation } from "./WalkAnimation";
import type { WorldItem } from "./WorldInteraction";
import { WORLD_ART } from "./config/WorldArtConfig";

/** 村内落脚沿南侧民居路线。特效按角色可见高度定位，动画宽度不参与命中判定。 */
const STROLL = [{ x: 489, y: 966 }, { x: 517, y: 1017 }, { x: 462, y: 1020 }] as const;
/** 秒杀字效参照淡紫儿命中飘字的画幅和抬升高度，贴图以字幅上沿中心定位。 */
const LOOK = { summonCycle: 1.25, intake: .28, textSeconds: .62, waveSize: 18, mouthHeight: .57, waveHeight: .52,
    textLift: 100, textFrame: "fx_telang_instant_kill", textWidth: 112, buffRing: 15, ghostLift: 26 } as const;
type Capture = { start: number; from: RoadPoint; to: RoadPoint; enemy: Enemy };

export class XuchaoVisuals {
    readonly body = new Laya.Sprite();
    readonly stroll = new HeroStroll(STROLL);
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
    private capture: Capture | null = null;

    constructor(world: Laya.Sprite, private readonly art: SpriteFrames) {
        this.walk = new WalkAnimation(art, WORLD_ART.villageActor.walkCycleSeconds);
        this.summonWalk = new WalkAnimation(art, LOOK.summonCycle);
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
            this.walk.reset();
            this.summonWalk.reset();
        }
        const hero = battle?.xuchao;
        for (const event of events) if (event.type === "xuchaoHit" && event.swallowed && hero)
            this.capture = { start: time, from: event.at, to: { ...hero.summon.position }, enemy: event.hurt[0] };
        const textDuration = battle?.strengthenedHeroSkills ? HERO_SKILLS.impactDuration * NIGHT_PACE.presentationRate : LOOK.textSeconds;
        if (this.capture && time - this.capture.start >= textDuration) this.capture = null;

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
        this.companionShadow.scale(grow, grow);
        const fullWidth = this.art.widthForVisibleHeight(C.summon.spritePrefix + "_down_idle", height * C.summon.heightScale);
        const buddy = this.draw(this.companion, this.companionShadow, this.summonWalk, C.summon.spritePrefix, fullWidth * grow, layout, time, hero!.summon);
        depth.push({ id: this.companionShadow.name, node: this.companionShadow, y: buddy.y - .01, ground: true },
            { id: this.companion.name, node: this.companion, y: buddy.y });

        const g = this.effects.graphics;
        g.clear();
        const wave = hero!.projectile;
        if (wave && !battle!.outcome) {
            const t = Math.max(0, Math.min(1, (tick - wave.start) / (wave.contact - wave.start)));
            const x = wave.origin.x + (wave.aim.x - wave.origin.x) * t;
            const y = layout.worldY(wave.origin.y + (wave.aim.y - wave.origin.y) * t) - height * LOOK.waveHeight;
            // 冷色光圈内保留深色轮廓，让能量球在草地和浅色怪物身上都能找到边界。
            g.drawCircle(x, y, LOOK.waveSize + 5, "rgba(73,231,202,.35)");
            g.drawCircle(x, y, LOOK.waveSize + 2, "#145361");
            g.drawCircle(x, y, LOOK.waveSize, "#48c7b6", "#ddfff3", 3);
            g.drawCircle(x - 3, y - 3, LOOK.waveSize * .48, "#ddfff3");
        }
        if (tick < hero!.buffUntil && !battle!.outcome) {
            const pulse = 1 + .10 * Math.sin(time * 12);
            g.drawEllipse(buddy.x, buddy.y - 3, LOOK.buffRing * pulse, 5, null, "#f2b84c", 1.6);
            if (battle!.strengthenedHeroSkills) {
                const chest = buddy.y - height / 3;
                g.drawEllipse(buddy.x, chest, height * .43 * pulse, height * .37, "rgba(245,178,38,.12)", "#efbe58", 3);
                g.drawLines(at.x, at.y - height * LOOK.waveHeight,
                    [0, 0, (buddy.x - at.x) / 2, (chest - at.y + height * LOOK.waveHeight) / 2 - 12,
                        buddy.x - at.x, chest - at.y + height * LOOK.waveHeight], "#ffd875", 3);
            }
        }
        this.effects.visible = !!wave || tick < hero!.buffUntil;
        if (this.effects.visible) depth.push({ id: this.effects.name, node: this.effects, y: Math.max(at.y, buddy.y) + .2 });

        const capture = this.capture;
        if (capture) {
            const age = time - capture.start;
            const t = Math.max(0, Math.min(1, age / LOOK.intake));
            if (t < 1) {
                const progress = t * t;
                const x = capture.from.x + (capture.to.x - capture.from.x) * progress;
                const y = layout.worldY(capture.from.y + (capture.to.y - capture.from.y) * progress)
                    - height * LOOK.mouthHeight * progress - LOOK.ghostLift * Math.sin(t * Math.PI);
                const { enemy } = capture;
                this.swallowed.draw(enemy.kind, enemy.appearanceSeed, enemy.walkDistance, false);
                const shrink = 1 - .92 * progress;
                this.ghost.scale(this.ghost.scaleX * shrink, this.ghost.scaleY * shrink).pos(x, y);
                this.ghost.alpha = 1 - progress;
                this.ghost.visible = true;
                depth.push({ id: "TelangSwallow", node: this.ghost, y: buddy.y + .25 });
            }
            this.art.applyFrame(this.text, LOOK.textFrame, LOOK.textWidth);
            this.text.visible = true;
            this.text.alpha = Math.min(1, (textDuration - age) / .2);
            this.text.pos(capture.from.x, Math.max(layout.mapTop, layout.worldY(capture.from.y) - LOOK.textLift - Math.min(age, LOOK.textSeconds) * 28));
            // 飘字绘制在战场实体上方，目标脚底深度只用于人物和吸入动作。
            depth.push({ id: this.text.name, node: this.text, y: Infinity });
        }
        return depth;
    }

    private draw(node: Laya.Sprite, shadow: Laya.Sprite, walk: WalkAnimation, prefix: string,
        width: number, layout: GameLayout, time: number, pose?: XuchaoSortie["owner"]) {
        const direction = pose?.direction ?? this.stroll.direction;
        const mirror = direction === "LEFT";
        const root = prefix + "_" + (mirror ? "right" : direction.toLowerCase());
        const at = pose ? { x: pose.position.x, y: layout.worldY(pose.position.y) } : this.stroll.position(layout);
        const attacking = pose?.motion === "attack";
        const attack = attacking ? this.art.animation(root + "_attack") : null;
        // 召唤物从挥拳切回走路时，步态时钟从相邻的过脚相位继续。
        const walking = pose ? pose.motion === "walk" : this.stroll.walking;
        const walkFrame = !attack || walk === this.summonWalk
            ? walk.frameAt(node.name, { ...at, direction, walking }, root + "_walk", width, layout, time)
            : undefined;
        const frame = attack
            ? attack.frameIds[Math.min(attack.frameIds.length - 1, Math.floor(pose!.motionSeconds * attack.fps))]
            : walkFrame!;
        this.art.applyFrame(node, frame, width);
        node.scaleX = mirror ? -1 : 1;
        node.pos(at.x, at.y);
        drawHeroGroundShadow(shadow, this.art, frame, at, width, mirror);
        return at;
    }
}
