import { HANDA as C } from "../config/HandaHeroConfig";
import { NIGHT_PACE, RULE } from "../config/RuleConfig";
import type { RoadPoint } from "../game/BattleRoad";
import type { BattleSimulation, CombatFeedback } from "../game/BattleSimulation";
import type { HandaSortie } from "../game/HandaSortie";
import { battleActorScale, projectBattlePoint } from "./BattleProjection";
import type { GameLayout } from "./GameLayout";
import { drawHeroGroundShadow } from "./HeroGroundShadow";
import { HeroStroll } from "./HeroStroll";
import { applyHeroFrame, heroBodyAppearance, heroGateOpacity, heroShotDepth, projectHeroPoint } from "./HeroWorldAppearance";
import type { SpriteFrames } from "./SpriteFrames";
import { heroWalkTravel, WalkAnimation } from "./WalkAnimation";
import type { WorldItem } from "./WorldInteraction";
import { WORLD_ART } from "./config/WorldArtConfig";

// 村内沿中间空地四向巡走，停靠点避开不同画幅下的建筑占地。
const route = [{ x: 323, y: 981 }, { x: 405, y: 981 }, { x: 405, y: 1018 }, { x: 323, y: 1018 }] as const;
const hover = [0, 1, 2, 1] as const;
// 人形扔出格以脚底为原点。按标准站姿量手指松开的位置，正侧面把投掷物靠手一端接到指尖。
const hand = { DOWN: [-30, -35], RIGHT: [43, -34], UP: [35, -34], LEFT: [-43, -34] } as const;
const flashSeconds = .24 * NIGHT_PACE.presentationRate;
// 展开半径按人形标准实显宽口径。只在分身互相靠近时拉开，出生从真实击杀点展开。
const spread = { horizontal: 76, vertical: 50, overlap: 96, birthSeconds: .22 } as const;
// 蓄势、冲撞和回弹的表现位移。颜色与粉色本体相接，不添加新的图页。
const rush = { windupPart: .42, pullback: 15, thrust: 39, recoil: 13, trail: 43,
    flashHold: .085 * NIGHT_PACE.presentationRate, colors: ["#fff0f6", "#ff9ac8", "#bd659d"] } as const;
const facing = { DOWN: { x: 0, y: 1 }, RIGHT: { x: 1, y: 0 }, UP: { x: 0, y: -1 }, LEFT: { x: -1, y: 0 } } as const;
const unit = (n: number) => Math.max(0, Math.min(1, n));
const smooth = (n: number) => unit(n) ** 2 * (3 - 2 * unit(n));
const gap = (a: RoadPoint, b: RoadPoint) => Math.hypot(a.x - b.x, a.y - b.y);
type Impact = { event: Extract<CombatFeedback, { type: "handaHit" }>; time: number };
type Pawn = HandaSortie["main"] | HandaSortie["copies"][number];

export class HandaVisuals {
    readonly body = new Laya.Sprite();
    readonly stroll = new HeroStroll(route);
    private readonly walk: WalkAnimation;
    private readonly shadow = new Laya.Sprite();
    private readonly bra = new Laya.Sprite();
    private readonly rushTrails = new Laya.Sprite();
    private readonly impacts = new Laya.Sprite();
    private readonly pool = Array.from({ length: C.copy.limit }, () => ({ body: new Laya.Sprite(), shadow: new Laya.Sprite() }));
    private readonly hits: Impact[] = [];
    private battle: BattleSimulation | null = null;

    constructor(world: Laya.Sprite, private readonly art: SpriteFrames) {
        this.walk = new WalkAnimation(art, WORLD_ART.villageActor.walkCycleSeconds);
        this.body.name = C.actorId;
        this.body.hitArea = new Laya.Rectangle();
        this.shadow.name = "HeroShadow:handa";
        this.bra.name = "HandaBra";
        this.rushTrails.name = "HandaRushTrails";
        this.impacts.name = "HandaImpacts";
        for (const [i, copy] of this.pool.entries()) {
            copy.body.name = `HandaCopy:${i}`;
            copy.shadow.name = `HandaCopyShadow:${i}`;
        }
        const nodes = [this.body, this.shadow, this.bra, this.rushTrails, this.impacts];
        for (const copy of this.pool) nodes.push(copy.body, copy.shadow);
        for (const node of nodes) {
            node.visible = node.mouseEnabled = false;
            world.addChild(node);
        }
    }

    get hasImpact() { return this.hits.length > 0; }

    update(battle: BattleSimulation | null, layout: GameLayout, events: readonly CombatFeedback[],
        time = 0, daytime = false, pickable = false): WorldItem[] {
        if (this.battle !== battle) {
            this.battle = battle;
            this.hits.length = 0;
            this.walk.reset();
        }
        for (const event of events) if (event.type === "handaHit") this.hits.push({ event, time });
        while (this.hits.length && time - this.hits[0].time >= flashSeconds) this.hits.shift();
        const depth: WorldItem[] = [];
        const actor = battle?.heroReady(C.actorId) ? battle.handa : null;
        // BattleSimulation 在一步结算完后递增时钟，表现读取刚结算的步。
        const tick = battle ? Math.max(0, battle.tick - 1) : 0;
        const lastImpact = actor && !!battle?.outcome && this.hits.length > 0;
        const active = actor && (!battle?.outcome || lastImpact) ? actor : null;
        const visible = this.art.ready("village") && (daytime || !!active);
        this.body.visible = this.shadow.visible = this.bra.visible = this.rushTrails.visible = this.impacts.visible = false;
        this.rushTrails.graphics.clear();
        this.body.mouseEnabled = false;
        for (const copy of this.pool) copy.body.visible = copy.shadow.visible = false;
        if (visible) {
            const position = active?.position;
            const at = position ? projectHeroPoint(layout, position) : this.stroll.position(layout);
            const opacity = heroGateOpacity(layout, position);
            this.body.visible = this.shadow.visible = opacity > 0;
            this.body.mouseEnabled = this.body.visible && daytime && pickable;
            this.body.alpha = this.shadow.alpha = opacity;
            const direction = active?.main.direction ?? this.stroll.direction;
            const mirror = direction === "LEFT";
            const heading = mirror ? "right" : direction.toLowerCase();
            const root = `${C.spritePrefix}_${heading}`;
            const size = heroBodyAppearance(layout, at.y, position);
            const width = this.art.widthForVisibleHeight(`${C.spritePrefix}_down_idle`, WORLD_ART.heroStandingHeight);
            const frameWidth = width * size.frameScale;
            const age = active?.attackAge(active.main, tick) ?? -1;
            const walking = active ? active.main.walking : this.stroll.walking;
            if (active && !active.ranged && active.transformAt !== null && !active.transforming(tick)) {
                this.drawPink(this.body, this.shadow, active, active.main, layout, at, 0, 0, tick, time, width, depth);
            } else {
                const walkFrame = this.walk.frameAt(C.actorId, { ...at, direction, walking, travel: heroWalkTravel(active?.main, this.stroll) },
                    root + "_walk", frameWidth, layout, time);
                let frame: string;
                if (active && active.transforming(tick)) {
                    const progress = (tick - active.transformAt!) * RULE.step / C.night.transform;
                    frame = `${C.spritePrefix}_transform_${Math.min(2, Math.floor(progress * 3))}`;
                } else if (age >= 0 && active) {
                    const release = Math.round(C.day.windup / RULE.step), pose = Math.round(C.day.pose / RULE.step);
                    const progress = (age - release) / (pose - release);
                    const index = age < release ? 0 : 1 + Math.min(2, Math.floor(progress * 3));
                    frame = this.art.animation(root + "_throw").frameIds[index];
                } else {
                    frame = walkFrame;
                }
                this.draw(this.body, this.shadow, frame, at, width, size.size, mirror && !active?.transforming(tick), depth);
            }
            if (daytime) this.body.getGraphicBounds(false, this.body.hitArea as Laya.Rectangle);
        }
        if (active && active.copies.length && this.art.ready("night")) {
            const width = this.art.widthForVisibleHeight(`${C.spritePrefix}_down_idle`, WORLD_ART.heroStandingHeight);
            const copies = active.copies.map(copy => ({ copy, at: projectHeroPoint(layout, copy.position) }));
            const main = projectHeroPoint(layout, active.position);
            for (const { copy, at } of copies) {
                // 分身等寿同序到期。按出生 ID 轮转槽，先到期的分身离开时其余分身不会换位。
                const slot = (copy.id - 1) % this.pool.length;
                const nodes = this.pool[slot];
                const nearest = copies.reduce((best, other) => other.copy === copy ? best : Math.min(best, gap(other.at, at)), gap(main, at));
                const scale = heroBodyAppearance(layout, at.y, copy.position).size;
                const born = smooth((tick - copy.born) * RULE.step / (spread.birthSeconds * NIGHT_PACE.normal));
                const separation = (1 - smooth(nearest / (spread.overlap * scale))) * born;
                const angle = slot * 2 * Math.PI / this.pool.length - Math.PI / 2;
                const side = Math.cos(angle) * spread.horizontal * scale * separation;
                const front = Math.sin(angle) * spread.vertical * scale * separation;
                nodes.body.visible = nodes.shadow.visible = true;
                nodes.body.alpha = nodes.shadow.alpha = 1;
                this.drawPink(nodes.body, nodes.shadow, active, copy, layout, at, side, front, tick, time, width, depth, copy.id);
            }
        }
        if (this.rushTrails.visible) depth.push({ id: this.rushTrails.name, node: this.rushTrails, y: Infinity });
        if (actor?.flight && this.art.ready("night")) {
            const shot = actor.flight;
            const from = projectHeroPoint(layout, shot.from), to = projectBattlePoint(layout, shot.point);
            const travel = (tick - shot.release) / (shot.contact - shot.release);
            const [hx, hy] = hand[shot.direction];
            const handScale = heroBodyAppearance(layout, from.y, shot.from).size;
            const scale = battleActorScale(layout, shot.from.y);
            const aim = facing[shot.direction];
            // 以出手时的宽度固定起点，后续旋转和弹体起伏不拖动离手点。
            const releaseWidth = 50 * 1.3;
            const x = from.x + hx * handScale + aim.x * releaseWidth * .30 * scale;
            const y = from.y + hy * handScale + aim.y * releaseWidth * .18 * scale;
            this.bra.visible = true;
            this.art.applyFrame(this.bra, "fx_handa_bra", (releaseWidth + 6 * 1.3 * Math.sin(travel * Math.PI) ** 2) * scale);
            this.bra.pos(x + (to.x - x) * travel, y + (to.y - 20 * scale - y) * travel - 64 * travel * (1 - travel) * scale);
            this.bra.rotation = 8 + 23 * Math.sin(travel * 2 * Math.PI) - 13 * travel;
            depth.push({ id: this.bra.name, node: this.bra,
                y: heroShotDepth(shot.direction === "UP", travel, this.body.y, Infinity) });
        }
        this.impacts.graphics.clear();
        for (const { event, time: atTime } of this.hits) {
            const at = projectBattlePoint(layout, event.at);
            const progress = (time - atTime) / flashSeconds;
            const radius = 5 + 22 * progress;
            for (let i = 0; i < 6; i++) {
                const angle = i * Math.PI / 3 + .22;
                const dx = Math.cos(angle), dy = Math.sin(angle) * .64;
                this.impacts.graphics.drawLine(at.x + radius * dx, at.y - 21 + radius * dy,
                    at.x + (radius + 10 * (1 - progress)) * dx, at.y - 21 + (radius + 10 * (1 - progress)) * dy,
                    i % 2 ? "#ff9cc1" : "#ffe1ed", 2);
            }
        }
        this.impacts.visible = this.hits.length > 0;
        if (this.impacts.visible) depth.push({ id: this.impacts.name, node: this.impacts, y: Infinity });
        return depth;
    }

    private drawPink(body: Laya.Sprite, shadow: Laya.Sprite, actor: HandaSortie, pawn: Pawn, layout: GameLayout,
        at: RoadPoint, side: number, front: number, tick: number, time: number, width: number, depth: WorldItem[], copyId?: number) {
        const mirror = pawn.direction === "LEFT", heading = mirror ? "right" : pawn.direction.toLowerCase();
        const size = heroBodyAppearance(layout, at.y, pawn.position);
        const age = actor.attackAge(pawn, tick);
        const contact = Math.round(C.night.windup / RULE.step);
        const recover = age > contact ? unit((age - contact) / (Math.round(C.night.pose / RULE.step) - contact)) : 0;
        const lead = age >= 0 ? unit(age / contact) : 0;
        const brace = lead < rush.windupPart ? smooth(lead / rush.windupPart) : 0;
        const launch = smooth((lead - rush.windupPart) / (1 - rush.windupPart));
        const lastHit = this.hits.find(hit => hit.event.copyId === copyId && time - hit.time < rush.flashHold);
        const touching = !!lastHit || age === contact;
        const striking = touching || (age >= 0 && age < contact && lead >= rush.windupPart);
        const travel = touching ? 1 : age < 0 ? 0 : (1 - recover) * launch;
        const stem = `${C.spritePrefix}_pink_${heading}`;
        const phase = (Math.floor(tick * RULE.step * 6) + (copyId ?? 0)) % hover.length;
        const frame = striking ? stem + "_rush" : `${stem}_hover_${hover[phase]}`;
        const target = lastHit?.event.at ?? pawn.attack?.point;
        const aim = target ? projectBattlePoint(layout, target) : at;
        const distance = gap(at, aim);
        const axis = distance > 1 ? { x: (aim.x - at.x) / distance, y: (aim.y - at.y) / distance } : facing[pawn.direction];
        const recoil = touching ? 0 : Math.sin(Math.PI * recover);
        const advance = Math.min(rush.thrust * size.size, distance * .82) * travel - (rush.pullback * brace + rush.recoil * recoil) * size.size;
        // 冲撞最后一段合入真实攻击点，余下少量侧向距离让同时命中的分身轮廓可分辨。
        const converge = 1 - travel * .82;
        const foot = { x: at.x + side * converge + axis.x * advance, y: at.y + front * converge + axis.y * advance };
        const stretch = 1 + .18 * travel - .13 * brace;
        const faceX = Math.abs(axis.x), faceY = Math.abs(axis.y);
        this.draw(body, shadow, frame, foot, width, size.size, mirror, depth,
            1 + (stretch - 1) * faceX, 1 + (stretch - 1) * faceY);
        if (body.visible && striking && (travel > .05 || touching)) {
            this.rushTrails.visible = true;
            const length = rush.trail * size.size * (.35 + .65 * travel);
            const cx = foot.x - axis.x * 23 * size.size, cy = foot.y - (53 + axis.y * 23) * size.size;
            for (const [i, color] of rush.colors.entries()) {
                const lane = (i - 1) * 10 * size.size;
                const x = cx - axis.y * lane, y = cy + axis.x * lane;
                const tail = length * (1 - .18 * i);
                this.rushTrails.graphics.drawLine(x, y, x - axis.x * tail, y - axis.y * tail, color, i === 0 ? 3 : 2);
            }
        }
    }

    private draw(body: Laya.Sprite, shadow: Laya.Sprite, frame: string, at: { x: number; y: number },
        width: number, scale: number, mirror: boolean, depth: WorldItem[], stretchX = 1, stretchY = 1) {
        applyHeroFrame(this.art, body, frame, width, scale, mirror);
        body.scaleX *= stretchX;
        body.scaleY *= stretchY;
        body.pos(at.x, at.y);
        drawHeroGroundShadow(shadow, this.art, frame, at, width * scale, mirror);
        depth.push({ id: shadow.name, node: shadow, y: at.y - .01, ground: true },
            { id: body.name, node: body, y: at.y });
    }
}
