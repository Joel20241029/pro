import { MENGZHAOYI as C, MENGZHAOYI_TOTEM as T } from "../config/MengzhaoyiHeroConfig";
import { RULE } from "../config/RuleConfig";
import { enemyPoint } from "../game/BattleRoad";
import type { BattleSimulation, CombatFeedback } from "../game/BattleSimulation";
import { battleActorScale, drawBattleCircle, projectBattlePoint } from "./BattleProjection";
import { HERO_NIGHT_WALK_CYCLE_DISTANCE, WORLD_ART } from "./config/WorldArtConfig";
import type { GameLayout } from "./GameLayout";
import { heroAttachedScale, heroBodyAppearance, heroGateOpacity } from "./HeroWorldAppearance";
import { drawHeroGroundShadow } from "./HeroGroundShadow";
import { HeroStroll } from "./HeroStroll";
import type { SpriteFrames } from "./SpriteFrames";
import { WalkAnimation } from "./WalkAnimation";
import type { WorldItem } from "./WorldInteraction";

// 明亮草地短巡路，位置和露鞋比例按最终正、右、背整帧取样。出手偏移按 256×240 源画幅标记。
export const MENGZHAOYI_STROLL = [{ x: 450, y: 930 }, { x: 494, y: 934 }, { x: 492, y: 974 }, { x: 448, y: 972 }] as const;
const RELEASE = { DOWN: { x: -46, y: -60 }, RIGHT: { x: 53, y: -59 }, UP: { x: 25, y: -68 } } as const;
const ART = { sourceWidth: 256, villageStride: 42, eggSize: 24, totemSize: 68, cycle: 1.4,
    eggHeight: .36, lift: .16, headWaveSize: 24, impactSize: 8 } as const;
const ROOSTER_HEAD = [-12, 5, -11, -3, -8, -5, -9, -10, -5, -12, -1, -9, 1, -12, 5, -10, 4, -5,
    8, -4, 12, -1, 7, 2, 7, 7, 1, 10, -6, 8, -12, 5];
const mix = (a: number, b: number, t: number) => a + (b - a) * t;
const progress = (tick: number, start: number, end: number) => Math.min(1, Math.max(0, (tick - start) / (end - start)));

export class MengzhaoyiVisuals {
    readonly body = new Laya.Sprite();
    readonly stroll = new HeroStroll(MENGZHAOYI_STROLL);
    private readonly shadow = new Laya.Sprite();
    private readonly egg = new Laya.Sprite();
    private readonly totem = new Laya.Sprite();
    private readonly range = new Laya.Sprite();
    private readonly wave = new Laya.Sprite();
    private readonly impacts = new Laya.Sprite();
    private readonly walk: WalkAnimation;
    private lastBattle: BattleSimulation | null = null;
    private ground?: { x: number; y: number; layout: GameLayout };
    private distance = 0;

    constructor(world: Laya.Sprite, private readonly art: SpriteFrames) {
        this.walk = new WalkAnimation(art);
        this.body.name = C.actorId;
        this.body.hitArea = new Laya.Rectangle();
        this.shadow.name = "MengzhaoyiShadow";
        this.shadow.graphics.drawEllipse(0, 1, 18, 5, "rgba(48,29,31,.38)", null, 0);
        this.egg.name = "MengzhaoyiEgg";
        this.totem.name = "MengzhaoyiTotem";
        this.range.name = "MengzhaoyiTotemRange";
        this.wave.name = "MengzhaoyiRoosterWave";
        this.impacts.name = "MengzhaoyiImpacts";
        for (const node of [this.range, this.shadow, this.totem, this.body, this.egg, this.wave, this.impacts]) {
            node.visible = node.mouseEnabled = false;
            world.addChild(node);
        }
    }

    update(battle: BattleSimulation | null, layout: GameLayout, events: readonly CombatFeedback[], time = 0,
        day = false, pickable = false): WorldItem[] {
        if (battle !== this.lastBattle) {
            this.walk.reset();
            this.ground = undefined;
            this.distance = 0;
            this.lastBattle = battle;
        }
        const actor = battle && !battle.outcome && battle.heroReady(C.actorId) && this.art.ready("night") ? battle.mengzhaoyi : null;
        const gateOpacity = this.body.alpha = this.shadow.alpha = heroGateOpacity(layout, actor?.position);
        this.body.visible = this.shadow.visible = this.art.ready("village") && (day || !!actor) && gateOpacity > 0;
        this.body.mouseEnabled = this.body.visible && day && pickable;
        this.egg.visible = this.totem.visible = this.wave.visible = this.range.visible = this.impacts.visible = false;
        if (!this.body.visible) {
            this.ground = undefined;
            return [];
        }
        const height = WORLD_ART.heroStandingHeight;
        const width = this.art.widthForVisibleHeight(C.portrait, height);
        const at = actor ? projectBattlePoint(layout, actor.position) : this.stroll.position(layout);
        const { frameScale: scale, multiplier, size } = heroBodyAppearance(layout, at.y, actor?.position);
        const direction = actor?.direction ?? this.stroll.direction;
        const mirror = direction === "LEFT";
        const root = C.spritePrefix + "_" + (mirror ? "right" : direction.toLowerCase());
        const walking = actor ? actor.motion === "walk" : this.stroll.walking;
        const ground = actor?.position ?? at;
        if (walking && this.ground?.layout === layout)
            this.distance += Math.hypot(ground.x - this.ground.x, ground.y - this.ground.y);
        this.ground = { ...ground, layout };
        let frame = this.walk.frameAt(C.actorId, { ...at, direction, walking, travel: {
            distance: this.distance, cycleDistance: actor ? HERO_NIGHT_WALK_CYCLE_DISTANCE : ART.villageStride
        } }, root + "_walk", width, layout, time);
        if (actor?.motion === "attack") {
            const clip = this.art.animation(root + "_attack"), tick = actor.motionTicks;
            const contact = clip.contactFrame!;
            // 起手两格比例沿用定稿 140:180。在战斗释放步切到第 3 格，最后约 200ms 收势。
            const liftEnd = Math.round(actor.fieldReleaseDelay * 140 / (140 + 180));
            const settle = actor.fieldReleaseDelay + (actor.poseTicks - actor.fieldReleaseDelay) * 140 / (140 + 200);
            frame = clip.frameIds[tick < liftEnd ? 0 : tick < actor.fieldReleaseDelay ? 1 : tick < settle ? contact : contact + 1];
        }
        this.art.applyFrame(this.body, frame, width * scale);
        this.body.scaleX = mirror ? -multiplier : multiplier;
        this.body.scaleY = multiplier;
        this.body.pos(at.x, at.y);
        this.shadow.scale(size, size);
        drawHeroGroundShadow(this.shadow, this.art, frame, at, width * size, mirror);
        if (day) this.body.getGraphicBounds(false, this.body.hitArea as Laya.Rectangle);
        const depth: WorldItem[] = [
            { id: this.shadow.name, node: this.shadow, y: at.y - .01, ground: true },
            { id: this.body.name, node: this.body, y: at.y },
        ];
        if (!actor || !battle) return depth;

        const tick = battle.tick - 1;
        if (actor.egg) {
            const { origin, aim, thrown, contact, direction: flying } = actor.egg;
            const t = progress(tick, thrown, contact);
            const point = { x: mix(origin.x, aim.x, t), y: mix(origin.y, aim.y, t) };
            const egg = projectBattlePoint(layout, point), eggScale = battleActorScale(layout, point.y);
            const left = flying === "LEFT", hand = RELEASE[left ? "RIGHT" : flying];
            const handScale = heroAttachedScale(layout, origin) * width / ART.sourceWidth;
            this.art.applyFrame(this.egg, "fx_mengzhaoyi_egg", ART.eggSize * eggScale);
            this.egg.pos(egg.x + (left ? -hand.x : hand.x) * handScale * (1 - t),
                egg.y + hand.y * handScale * (1 - t) - height * (ART.eggHeight * t + ART.lift * Math.sin(Math.PI * t)) * eggScale);
            this.egg.visible = true;
            depth.push({ id: this.egg.name, node: this.egg, y: flying === "UP" && t < .4 ? at.y - .1 : Infinity });
        }
        const totem = actor.totem;
        if (totem && tick >= totem.start && tick < totem.end) {
            const foot = projectBattlePoint(layout, totem.at), size = ART.totemSize * battleActorScale(layout, totem.at.y);
            const clip = this.art.animation("fx_mengzhaoyi_totem_" + totem.kind);
            const age = (tick - totem.start) * RULE.step / battle.normalPace, phase = (age % ART.cycle) / ART.cycle;
            this.art.applyFrame(this.totem, clip.frameIds[Math.floor(phase * clip.frameIds.length)], size);
            this.totem.scaleX = actor.wave && actor.wave.aim.x < totem.at.x ? -1 : 1;
            this.totem.pos(foot.x, foot.y);
            this.totem.visible = true;
            depth.push({ id: this.totem.name, node: this.totem, y: foot.y });
            if (totem.kind !== "wave") {
                const buff = totem.kind === "buff", color = buff ? "#92e273" : "#80ddfb";
                this.range.graphics.clear();
                drawBattleCircle(this.range.graphics, layout, totem.at, T.radius, buff ? "rgba(116,212,82,.14)" : "rgba(97,196,251,.17)", color, 1.6);
                drawBattleCircle(this.range.graphics, layout, totem.at, T.radius * (.35 + .64 * phase), null, color, 1.2);
                this.range.visible = true;
                depth.push({ id: this.range.name, node: this.range, y: foot.y, ground: true });
            }
        }
        if (actor.wave) {
            const wave = actor.wave, t = progress(tick, wave.start, wave.contact);
            const from = projectBattlePoint(layout, wave.from), aim = projectBattlePoint(layout, wave.aim);
            const facing = Math.atan2((aim.y - height * .34) - (from.y - ART.totemSize * .63), aim.x - from.x);
            this.wave.graphics.clear();
            this.wave.graphics.drawLines(0, 0, ROOSTER_HEAD, "#b85017", 4);
            this.wave.graphics.drawLines(0, 0, ROOSTER_HEAD, "#ffcf72", 2);
            this.wave.graphics.drawCircle(2, -1, 1.4, "#fff0ad");
            this.wave.rotation = facing * 180 / Math.PI;
            const expand = ART.headWaveSize / 24 * mix(.78, 1.15, t);
            this.wave.scale(expand, expand);
            this.wave.pos(mix(from.x + 12 * Math.sign(aim.x - from.x), aim.x, t),
                mix(from.y - ART.totemSize * .63, aim.y - height * .34, t));
            this.wave.visible = true;
            depth.push({ id: this.wave.name, node: this.wave, y: Infinity });
        }
        this.impacts.graphics.clear();
        for (const event of events) if (event.type === "mengzhaoyiHit") {
            const tint = event.source === "egg" ? "#fff1bd" : "#ffc461";
            for (const enemy of event.hurt) {
                const foot = projectBattlePoint(layout, enemyPoint(enemy));
                this.impacts.graphics.drawCircle(foot.x, foot.y - height * .34, ART.impactSize, "rgba(255,217,124,.25)", tint, 2);
            }
            this.impacts.visible = true;
        }
        if (this.impacts.visible) depth.push({ id: this.impacts.name, node: this.impacts, y: Infinity });
        return depth;
    }
}
