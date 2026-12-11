import { LONGLONG as C } from "../config/LonglongHeroConfig";
import { RULE } from "../config/RuleConfig";
import type { BattleSimulation, CombatFeedback } from "../game/BattleSimulation";
import { battleActorScale, projectBattlePoint } from "./BattleProjection";
import { HERO_NIGHT_WALK_CYCLE_DISTANCE, WORLD_ART } from "./config/WorldArtConfig";
import type { GameLayout } from "./GameLayout";
import { heroAttachedScale, heroBodyAppearance, heroGateOpacity } from "./HeroWorldAppearance";
import { drawHeroGroundShadow } from "./HeroGroundShadow";
import { HeroStroll } from "./HeroStroll";
import type { SpriteFrames } from "./SpriteFrames";
import { WalkAnimation } from "./WalkAnimation";
import type { WorldItem } from "./WorldInteraction";

// 左侧空地的短环路。脚点由村庄导航避开建筑，点击使用精灵当前的可见轮廓。
const STROLL = [{ x: 330, y: 900 }, { x: 280, y: 926 }, { x: 355, y: 962 }, { x: 384, y: 908 }] as const;
// 飞行和热舞音符分别用窄屏实显定尺寸。热舞图标外移给角色肩部和摆手留空间。
const ART = { flightNoteSize: 28, danceNoteSize: 32, danceNoteOffset: 13, hitNoteSize: 12.8, noteLift: .40,
    beatSize: 31, warm: "#ffd982", violet: "#ce91fc", edge: "#58365f" } as const;
// 白天一秒一轮。历史守夜用龙龙原先的短步距离，新夜从共用步态定标读取。
const WALK_TRAVEL = { day: 42, night: 104 } as const;
// 168×152 画布的离手格，坐标相对定稿的脚底枢轴。背面取被遮挡的掌心旁边。
const RELEASE_HAND = { DOWN: { x: -2, y: -26 }, RIGHT: { x: 48, y: -56 }, UP: { x: 31, y: -55 } } as const;

export class LonglongVisuals {
    readonly body = new Laya.Sprite();
    readonly stroll = new HeroStroll(STROLL);
    private readonly shadow = new Laya.Sprite();
    private readonly music = new Laya.Sprite();
    private readonly danceFloor = new Laya.Sprite();
    private readonly walk: WalkAnimation;
    private previousBattle: BattleSimulation | null = null;
    private previousGround?: { x: number; y: number; layout: GameLayout };
    private travelDistance = 0;

    constructor(world: Laya.Sprite, private readonly art: SpriteFrames) {
        this.walk = new WalkAnimation(art);
        this.body.name = C.actorId;
        this.body.hitArea = new Laya.Rectangle();
        this.shadow.name = "HeroShadow:longlong";
        this.music.name = "LonglongNotes";
        this.danceFloor.name = "LonglongDanceFloor";
        this.shadow.graphics.drawEllipse(0, 1, 18, 5, "rgba(48,29,31,.38)", null, 0);
        for (const node of [this.danceFloor, this.shadow, this.body, this.music]) {
            node.visible = node.mouseEnabled = false;
            world.addChild(node);
        }
    }

    update(battle: BattleSimulation | null, layout: GameLayout, events: readonly CombatFeedback[], time = 0,
        day = false, pickable = false): WorldItem[] {
        if (battle !== this.previousBattle) {
            this.walk.reset();
            this.previousGround = undefined;
        }
        this.previousBattle = battle;
        const ready = this.art.ready("village");
        const hero = battle && !battle.outcome && battle.heroReady(C.actorId) && this.art.ready("night") ? battle.longlong : null;
        const gateOpacity = this.body.alpha = this.shadow.alpha = heroGateOpacity(layout, hero?.position);
        this.body.visible = this.shadow.visible = ready && (day || !!hero) && gateOpacity > 0;
        this.body.mouseEnabled = this.body.visible && day && pickable;
        this.music.visible = this.danceFloor.visible = false;
        if (!this.body.visible) {
            this.previousGround = undefined;
            this.walk.reset();
            return [];
        }

        const height = WORLD_ART.heroStandingHeight;
        const width = this.art.widthForVisibleHeight(C.portrait, height);
        const at = hero ? projectBattlePoint(layout, hero.position) : this.stroll.position(layout);
        const { frameScale: scale, multiplier, size } = heroBodyAppearance(layout, at.y, hero?.position);
        const dancing = hero?.motion === "dance";
        const direction = dancing ? "DOWN" : hero?.direction ?? this.stroll.direction;
        const mirror = direction === "LEFT";
        const root = C.spritePrefix + "_" + (mirror ? "right" : direction.toLowerCase());
        const walking = hero ? hero.motion === "walk" : this.stroll.walking;
        const ground = hero?.position ?? at;
        if (walking && this.previousGround?.layout === layout)
            this.travelDistance += Math.hypot(ground.x - this.previousGround.x, ground.y - this.previousGround.y);
        this.previousGround = { ...ground, layout };
        const nightStride = battle?.unifiedHeroMovement ? HERO_NIGHT_WALK_CYCLE_DISTANCE : WALK_TRAVEL.night;
        let frame = this.walk.frameAt(C.actorId, { ...at, direction, walking, travel: {
            distance: this.travelDistance, cycleDistance: hero ? nightStride : WALK_TRAVEL.day
        } }, root + "_walk", width, layout, time);
        if (dancing) {
            const clip = this.art.animation(C.spritePrefix + "_dance");
            const progress = hero.motionSeconds / (hero.dance.duration * RULE.step);
            frame = clip.frameIds[Math.min(clip.frameIds.length - 1, Math.floor(clip.frameIds.length * progress))];
        } else if (hero?.motion === "attack") {
            const clip = this.art.animation(root + "_attack");
            // 五格分成两格蓄力、离手格和两格收势，离手格与战斗生成弹体同一步。
            const tick = Math.round(hero.motionSeconds / RULE.step);
            const release = Math.round(C.note.windup / RULE.step);
            const finish = Math.round(C.note.pose / RULE.step);
            const contact = clip.contactFrame!;
            const recoveryStep = Math.ceil((finish - release) / (clip.frameIds.length - contact));
            const index = tick < release ? Math.min(contact - 1, Math.floor(tick / Math.floor(release / contact))) :
                contact + Math.floor((tick - release) / recoveryStep);
            frame = clip.frameIds[Math.min(clip.frameIds.length - 1, index)];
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
        if (!hero || !battle) return depth;

        this.music.graphics.clear();
        if (hero.note) {
            const { origin, aim, thrown, contact, direction: throwDirection } = hero.note;
            const t = Math.min(1, Math.max(0, (battle.tick - 1 - thrown) / (contact - thrown)));
            const point = { x: origin.x + (aim.x - origin.x) * t, y: origin.y + (aim.y - origin.y) * t };
            const note = projectBattlePoint(layout, point);
            const noteScale = battleActorScale(layout, point.y);
            const left = throwDirection === "LEFT";
            const hand = RELEASE_HAND[left ? "RIGHT" : throwDirection];
            const startScale = heroAttachedScale(layout, origin) * width / this.art.animation(
                C.spritePrefix + "_" + (left ? "right" : throwDirection.toLowerCase()) + "_attack").canvas.w;
            this.drawNote(note.x + (left ? -hand.x : hand.x) * startScale * (1 - t),
                note.y + hand.y * startScale * (1 - t) - height * (ART.noteLift * t + .14 * Math.sin(Math.PI * t)) * noteScale,
                ART.flightNoteSize * noteScale, ART.warm);
        }
        for (const event of events) if (event.type === "longlongHit") {
            const hit = projectBattlePoint(layout, event.at);
            this.drawNote(hit.x, hit.y - height * .48 * battleActorScale(layout, event.at.y), ART.hitNoteSize, ART.violet);
        }
        if (dancing) {
            const phase = hero.motionSeconds / battle.normalPace;
            const pulse = 1 + .13 * Math.sin(phase * Math.PI * 4);
            const span = ART.beatSize * scale * pulse;
            this.danceFloor.graphics.clear();
            this.danceFloor.graphics.drawEllipse(at.x, at.y, span, span * .30, "rgba(229,170,253,.20)", ART.violet, 2);
            this.danceFloor.visible = true;
            depth.push({ id: this.danceFloor.name, node: this.danceFloor, y: at.y - .1, ground: true });
            const noteOffset = span + ART.danceNoteOffset * scale;
            this.drawNote(at.x - noteOffset, at.y - height * .67 * scale, ART.danceNoteSize * scale, ART.violet);
            this.drawNote(at.x + noteOffset, at.y - height * (.47 + .08 * Math.cos(phase * 6)) * scale,
                ART.danceNoteSize * scale, ART.warm);
            if (phase < hero.dance.rules.seconds / 3)
                this.music.graphics.fillText(hero.dance.rules.name, at.x, at.y - (height + 24) * scale,
                    "bold 22px sans-serif", ART.warm, "center");
        }
        this.music.visible = !!hero.note || dancing || events.some(event => event.type === "longlongHit");
        if (this.music.visible) depth.push({ id: this.music.name, node: this.music, y: Infinity });
        return depth;
    }

    private drawNote(x: number, y: number, size: number, color: string) {
        const g = this.music.graphics, top = y - size * .76;
        g.drawEllipse(x - size * .13, y, size * .29, size * .19, color, ART.edge, 1.4);
        g.drawLine(x + size * .12, y, x + size * .12, top, ART.edge, size * .22);
        g.drawLine(x + size * .12, y, x + size * .12, top, color, size * .11);
        g.drawLine(x + size * .12, top, x + size * .53, top + size * .31, ART.edge, size * .22);
        g.drawLine(x + size * .12, top, x + size * .53, top + size * .31, color, size * .11);
    }
}
