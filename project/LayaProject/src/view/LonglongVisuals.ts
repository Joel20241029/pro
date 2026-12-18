import { LONGLONG as C } from "../config/LonglongHeroConfig";
import { RULE } from "../config/RuleConfig";
import type { RoadPoint } from "../game/BattleRoad";
import type { BattleSimulation, CombatFeedback } from "../game/BattleSimulation";
import { battleActorScale, projectBattlePoint } from "./BattleProjection";
import { LAYOUT } from "./config/HudConfig";
import { WORLD_ART } from "./config/WorldArtConfig";
import type { GameLayout } from "./GameLayout";
import { applyHeroFrame, heroAttachedScale, heroBodyAppearance, heroGateOpacity, heroShotDepth, projectHeroPoint } from "./HeroWorldAppearance";
import { drawHeroGroundShadow } from "./HeroGroundShadow";
import { HeroStroll } from "./HeroStroll";
import type { SpriteFrames } from "./SpriteFrames";
import { heroWalkTravel, WalkAnimation } from "./WalkAnimation";
import type { WorldItem } from "./WorldInteraction";

// 左侧空地的短环路。脚点由村庄导航避开建筑，点击使用精灵当前的可见轮廓。
const STROLL = [{ x: 330, y: 900 }, { x: 280, y: 926 }, { x: 355, y: 962 }, { x: 384, y: 908 }] as const;
// 宽度按旧线绘轮廓标定。环身大约放大三成半，飞行大约放大五成。符头锚点在左下，留出脸侧净空。
const ART = { basicWidth: 58, danceWidth: 45, flightWidth: 40, sideGap: 21, headOffset: .21, noteLift: .40,
    beatSize: 31, warm: "#ffbe28", violet: "#d563ff", edge: "#58204f", titleWidth: 144, titleGap: 35 } as const;
// 168×152 画布的离手格，坐标相对定稿的脚底枢轴。背面取被遮挡的掌心旁边。
const RELEASE_HAND = { DOWN: { x: -2, y: -26 }, RIGHT: { x: 50, y: -57 }, UP: { x: 32, y: -53 } } as const;
/** 舞池波峰放出左右音符。音符飞行时略收小，击中后散成短光点，下一拍前收净。 */
const BEAT_ART = { pulse: .13, leftHeight: .59, rightHeight: .43, bob: .08, swing: 6,
    sparkleSeconds: .13, hitHeight: .48 } as const;
// 用等弧长采样把弯曲程度与速度分开。尾迹最多保留约三分之一段航程，所有粒子共用战斗时钟。
const FLIGHT = { segments: 16, trail: 4, tailFraction: .40, initialSpeed: .46,
    basic: { outward: 27, lift: 38 }, dance: { outward: 50, lift: 54 } } as const;

export class LonglongVisuals {
    readonly body = new Laya.Sprite();
    readonly stroll = new HeroStroll(STROLL);
    private readonly shadow = new Laya.Sprite();
    private readonly music = new Laya.Sprite();
    private readonly flyingNote = new Laya.Sprite();
    private readonly basic = new Laya.Sprite();
    private readonly violet = new Laya.Sprite();
    private readonly gold = new Laya.Sprite();
    private readonly title = new Laya.Sprite();
    private readonly curve = Array.from({ length: FLIGHT.segments + 1 }, () => ({ x: 0, y: 0, distance: 0 }));
    private readonly danceFloor = new Laya.Sprite();
    private readonly walk: WalkAnimation;
    // 记录本场首次舞蹈的起始步，允许该段标题完整播放；后续舞蹈仅保留舞池和音符。
    private firstDanceStart?: number;
    private previousBattle: BattleSimulation | null = null;
    private sparkle?: { at: RoadPoint; tick: number; side?: -1 | 1 };

    constructor(world: Laya.Sprite, private readonly art: SpriteFrames) {
        this.walk = new WalkAnimation(art, WORLD_ART.villageActor.walkCycleSeconds);
        this.body.name = C.actorId;
        this.body.hitArea = new Laya.Rectangle();
        this.shadow.name = "HeroShadow:longlong";
        this.music.name = "LonglongNotes";
        this.flyingNote.name = "LonglongFlyingNote";
        this.danceFloor.name = "LonglongDanceFloor";
        this.flyingNote.addChild(this.basic);
        for (const part of [this.violet, this.gold, this.title]) this.music.addChild(part);
        for (const node of [this.danceFloor, this.shadow, this.body, this.music, this.flyingNote]) {
            node.visible = node.mouseEnabled = false;
            world.addChild(node);
        }
    }

    update(battle: BattleSimulation | null, layout: GameLayout, events: readonly CombatFeedback[], time = 0,
        day = false, pickable = false): WorldItem[] {
        if (battle !== this.previousBattle) {
            this.firstDanceStart = undefined;
            this.walk.reset();
            this.sparkle = undefined;
        }
        this.previousBattle = battle;
        const ready = this.art.ready("village");
        const hero = battle && !battle.outcome && battle.heroReady(C.actorId) && this.art.ready("night") ? battle.longlong : null;
        const gateOpacity = this.body.alpha = this.shadow.alpha = heroGateOpacity(layout, hero?.position);
        this.body.visible = this.shadow.visible = ready && (day || !!hero) && gateOpacity > 0;
        this.body.mouseEnabled = this.body.visible && day && pickable;
        this.flyingNote.visible = this.music.visible = this.danceFloor.visible = false;
        if (!this.body.visible) {
            this.walk.reset();
            this.sparkle = undefined;
            return [];
        }

        const height = WORLD_ART.heroStandingHeight;
        const width = this.art.widthForVisibleHeight(C.portrait, height);
        const at = hero ? projectHeroPoint(layout, hero.position) : this.stroll.position(layout);
        const { frameScale: scale, size } = heroBodyAppearance(layout, at.y, hero?.position);
        const dancing = hero?.motion === "dance";
        const direction = dancing ? "DOWN" : hero?.direction ?? this.stroll.direction;
        const mirror = direction === "LEFT";
        const root = C.spritePrefix + "_" + (mirror ? "right" : direction.toLowerCase());
        const walking = hero ? hero.motion === "walk" : this.stroll.walking;
        let frame = this.walk.frameAt(C.actorId, { ...at, direction, walking, travel: heroWalkTravel(hero, this.stroll) },
            root + "_walk", width, layout, time);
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
        applyHeroFrame(this.art, this.body, frame, width, size, mirror);
        this.body.pos(at.x, at.y);
        drawHeroGroundShadow(this.shadow, this.art, frame, at, width * size, mirror);
        if (day) this.body.getGraphicBounds(false, this.body.hitArea as Laya.Rectangle);
        const depth: WorldItem[] = [
            { id: this.shadow.name, node: this.shadow, y: at.y - .01, ground: true },
            { id: this.body.name, node: this.body, y: at.y },
        ];
        if (!hero || !battle) return depth;

        // 夜战资源释放时 SpriteFrames 会解绑纹理，下次出战再按图集的符头锚点绑定。
        if (!this.title.texture) {
            this.art.applyFrame(this.violet, "fx_longlong_violet", ART.danceWidth);
            this.art.applyFrame(this.gold, "fx_longlong_gold", ART.danceWidth);
            this.art.applyFrame(this.basic, "fx_longlong_gold", ART.basicWidth);
            this.art.applyFrame(this.title, "fx_longlong_title", ART.titleWidth);
        }
        this.title.visible = this.violet.visible = this.gold.visible = false;
        this.music.graphics.clear();
        this.flyingNote.graphics.clear();
        if (hero.note) {
            const { origin, aim, thrown, contact, direction: dir } = hero.note;
            const t = Math.min(1, Math.max(0, (battle.tick - 1 - thrown) / (contact - thrown)));
            const from = projectHeroPoint(layout, origin), to = projectBattlePoint(layout, aim);
            const startScale = heroAttachedScale(layout, origin), endScale = battleActorScale(layout, aim.y);
            const left = dir === "LEFT", key = left ? "RIGHT" : dir;
            const hand = RELEASE_HAND[key], unit = startScale * width / this.art.animation(C.spritePrefix + "_" + key.toLowerCase() + "_attack").canvas.w;
            from.x += (left ? -1 : 1) * hand.x * unit;
            from.y += hand.y * unit;
            to.y -= height * ART.noteLift * endScale;
            this.flyingNote.visible = true;
            this.fly(this.basic, this.flyingNote.graphics, from, to, battleActorScale(layout, origin.y), endScale, t, left ? -1 : 1);
            depth.push({ id: this.flyingNote.name, node: this.flyingNote,
                y: heroShotDepth(dir === "UP", t, at.y, Infinity) });
        }
        for (const event of events) if (event.type === "longlongHit")
            this.sparkle = { at: event.at, tick: event.tick, side: event.danceSide };
        const age = this.sparkle ? (battle.tick - 1 - this.sparkle.tick) * RULE.step / (battle.normalPace * BEAT_ART.sparkleSeconds) : 1;
        if (age >= 1) this.sparkle = undefined;
        if (dancing) {
            const phase = hero.motionSeconds / battle.normalPace;
            const beats = hero.dance.beat ? hero.motionSeconds / (hero.dance.beat.interval * RULE.step) : phase * 2;
            const pulse = 1 + BEAT_ART.pulse * Math.sin(beats * Math.PI * 2);
            const span = ART.beatSize * scale * pulse;
            this.danceFloor.graphics.clear();
            this.danceFloor.graphics.drawEllipse(at.x, at.y, span, span * .30, "rgba(229,170,253,.20)", ART.violet, 2);
            this.danceFloor.visible = true;
            depth.push({ id: this.danceFloor.name, node: this.danceFloor, y: at.y - .1, ground: true });
            for (const side of [-1, 1] as const) {
                if (hero.danceNote?.side === side) continue;
                const icon = side < 0 ? this.violet : this.gold;
                const growth = this.sparkle?.side === side ? Math.max(0, age) : 1;
                const anchor = this.orbit(at, side, phase, pulse, scale);
                icon.visible = growth > 0;
                icon.pos(anchor.x, anchor.y).scale(scale * growth, scale * growth);
            }
            this.firstDanceStart ??= hero.dance.startsAt;
            if (this.firstDanceStart === hero.dance.startsAt && phase < hero.dance.rules.seconds / 3) {
                // 沿用原来的显示时间。短促弹起后保持读字，末段收光，位置避开两侧音符。
                const pop = Math.min(1, phase / .18);
                const zoom = scale * (.82 + .18 * pop + .16 * Math.sin(pop * Math.PI));
                const half = this.title.width * zoom / 2;
                this.title.visible = true;
                this.title.alpha = Math.min(1, (hero.dance.rules.seconds / 3 - phase) / .16);
                this.title.scale(zoom, zoom).pos(Math.max(half, Math.min(LAYOUT.width - half, at.x)),
                    Math.max(layout.mapTop + this.title.height * zoom / 2, at.y - (height + ART.titleGap) * scale));
            }
        }
        if (hero.danceNote) {
            const { origin, aim, side, thrown, contact } = hero.danceNote;
            const fromScale = heroAttachedScale(layout, origin), toScale = battleActorScale(layout, aim.y);
            const phase = (thrown - hero.dance.startsAt) * RULE.step / battle.normalPace;
            const from = this.orbit(projectHeroPoint(layout, origin), side, phase, 1 + BEAT_ART.pulse, fromScale);
            const to = projectBattlePoint(layout, aim);
            to.y -= height * BEAT_ART.hitHeight * toScale;
            const t = Math.min(1, Math.max(0, (battle.tick - 1 - thrown) / (contact - thrown)));
            this.fly(side < 0 ? this.violet : this.gold, this.music.graphics, from, to, battleActorScale(layout, origin.y), toScale, t, side);
        }
        if (this.sparkle) {
            const { at: point, side } = this.sparkle;
            const hit = projectBattlePoint(layout, point), size = battleActorScale(layout, point.y);
            hit.y -= height * (side ? BEAT_ART.hitHeight : ART.noteLift) * size;
            const radius = (4 + 21 * age) * size;
            for (let i = 0; i < 5; i++) {
                const angle = Math.PI * 2 * i / 5 + (side === -1 ? -1 : 1) * (.45 + .35 * age);
                this.glint(this.music.graphics, hit.x + radius * Math.cos(angle), hit.y + radius * Math.sin(angle),
                    7 * size * (1 - age), i % 2 ? ART.warm : ART.violet);
            }
        }
        this.music.visible = dancing || !!hero.danceNote || !!this.sparkle;
        if (this.music.visible) depth.push({ id: this.music.name, node: this.music, y: Infinity });
        return depth;
    }

    /** 环身和发射共用符头坐标，离手帧不跳位。 */
    private orbit(at: RoadPoint, side: number, phase: number, pulse: number, scale: number) {
        const raised = side < 0 ? BEAT_ART.leftHeight : BEAT_ART.rightHeight + BEAT_ART.bob * Math.cos(phase * BEAT_ART.swing);
        return { x: at.x + (side * (ART.beatSize * pulse + ART.sideGap) - ART.danceWidth * ART.headOffset) * scale,
            y: at.y - WORLD_ART.heroStandingHeight * raised * scale };
    }

    /** 普攻使用原落点，舞步弹使用本步目标。按弧长加速，近身投掷也能先向外展开再回落。 */
    private fly(icon: Laya.Sprite, g: Laya.Graphics, from: RoadPoint, to: RoadPoint, start: number, end: number,
        t: number, side: -1 | 1) {
        const basic = icon === this.basic, shape = basic ? FLIGHT.basic : FLIGHT.dance;
        const curve = this.curve;
        curve[0].x = from.x;
        curve[0].y = from.y;
        for (let i = 1; i <= FLIGHT.segments; i++) {
            const u = i / FLIGHT.segments, arc = 4 * u * (1 - u) * start;
            const p = curve[i], prev = curve[i - 1];
            // 舞步先向外挑，再沿路面下探，最后横向切入。纵横同相时近身目标会让出弧与回弧重合。
            const across = basic ? u : u * u * u;
            const along = basic ? u : u * u * (2 - u);
            p.x = from.x + (to.x - from.x) * across + side * shape.outward * arc;
            p.y = from.y + (to.y - from.y) * along - shape.lift * arc * (basic ? 1 : 1 - u);
            p.distance = prev.distance + Math.hypot(p.x - prev.x, p.y - prev.y);
        }
        const color = icon === this.violet ? ART.violet : ART.warm;
        const size = start + (end - start) * t;
        // 沿同一条曲线由尾至头回采。星屑错开中心线，越早离手越小越淡，暂停重绘不累积。
        let segment = 1;
        for (let i: number = FLIGHT.trail; i >= 0; i--) {
            const u = t - i * FLIGHT.tailFraction / FLIGHT.trail;
            if (u < 0) continue;
            const distance = curve[FLIGHT.segments].distance * u * (FLIGHT.initialSpeed + (1 - FLIGHT.initialSpeed) * u);
            while (segment < FLIGHT.segments && curve[segment].distance < distance) segment++;
            const a = curve[segment - 1], b = curve[segment];
            const f = b.distance === a.distance ? 0 : (distance - a.distance) / (b.distance - a.distance);
            const x = a.x + (b.x - a.x) * f, y = a.y + (b.y - a.y) * f;
            if (i === 0) {
                const zoom = size * (basic ? 1 : 1 + (ART.flightWidth / ART.danceWidth - 1) * t);
                icon.visible = true;
                icon.pos(x, y).scale(basic && side < 0 ? -zoom : zoom, zoom);
                break;
            }
            const strength = 1 - i / (FLIGHT.trail + 1);
            const spread = size * (1 - strength) * 10;
            const px = x + spread * Math.sin(i * 2.4), py = y + spread * Math.cos(i * 2.4);
            g.save();
            g.alpha(Math.sqrt(strength));
            if (i % 3 === 0) this.glint(g, px, py, (5 + 6 * strength) * size, color);
            else g.drawCircle(px, py, (1.7 + 3.8 * strength) * size, color, ART.edge, 1.3 * size);
            g.restore();
        }
    }

    private glint(g: Laya.Graphics, x: number, y: number, radius: number, color: string) {
        const r = radius, d = r * .3;
        g.drawPoly(x, y, [0, -r, d, -d, r, 0, d, d, 0, r, -d, d, -r, 0, -d, -d], color, ART.edge, r * .15);
        g.drawCircle(x, y, d, "#fff7cb");
    }
}
