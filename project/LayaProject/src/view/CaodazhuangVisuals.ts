import { CAODAZHUANG as C } from "../config/CaodazhuangHeroConfig";
import { NIGHT_PACE, RULE } from "../config/RuleConfig";
import type { RoadPoint } from "../game/BattleRoad";
import type { BattleSimulation, CombatFeedback, Enemy } from "../game/BattleSimulation";
import type { CaodazhuangShot } from "../game/CaodazhuangSortie";
import type { AnchoredTip } from "./AnchoredTip";
import { battleActorScale, projectBattlePoint } from "./BattleProjection";
import { WORLD_ART } from "./config/WorldArtConfig";
import type { GameLayout } from "./GameLayout";
import { drawHeroGroundShadow } from "./HeroGroundShadow";
import { HeroStroll } from "./HeroStroll";
import { applyHeroFrame, heroAttachedScale, heroBodyAppearance, heroGateOpacity, projectHeroPoint } from "./HeroWorldAppearance";
import type { SpriteFrames } from "./SpriteFrames";
import { heroWalkTravel, WalkAnimation } from "./WalkAnimation";
import type { WorldItem } from "./WorldInteraction";

// 庭院内绕行，出村目的地仍由全体英雄轮值。
const STROLL = [{ x: 410, y: 924 }, { x: 355, y: 971 }, { x: 302, y: 917 }, { x: 369, y: 889 }] as const;
// 720 逻辑宽中最长一句八字，复用带屏幕边界约束的对白组件。
export const CAODAZHUANG_TIP = { width: 274, height: 60, font: 28, seconds: 1.45 } as const;
// 定稿 20 fps，人物可见高 176。弧度、光带、离手点和火星半径同倍率转换，命中高度取怪物当前帧。
const FPS = 20, HEIGHT = 176, POP_FRAMES = 7;
// 以定稿脚点 (240,400) 和 414 像素站高换算 attack_2 的弹弓叉口；背向从身体后方离手。
export const CAODAZHUANG_RELEASE = { UP: [-.072, -.324], DOWN: [.072, -.324], RIGHT: [.283, -.406], LEFT: [-.283, -.406] } as const;
// attack_1 拉弦时弹体在皮兜内，按同一站高量取。背向由身体遮住。
const DRAW_POUCH = { DOWN: [-.130, -.287], RIGHT: [-.043, -.302], LEFT: [.043, -.302] } as const;
const SPLIT_BEND = [-30, -24, 36] as const;
const ART = {
    plain: "fx_caodazhuang_kidney", bright: "fx_caodazhuang_bright", blast: "fx_caodazhuang_blast", flare: "fx_caodazhuang_flare",
    ring: "fx_caodazhuang_ring", star: "fx_rage_hit", glow: "fx_rage_glow", glint: "fx_spin_mud_dust_glint"
} as const;
type Pop = { at: RoadPoint; tick: number; lift: number; hot: boolean; major: boolean; started: number };

export class CaodazhuangVisuals {
    readonly body = new Laya.Sprite();
    readonly stroll = new HeroStroll(STROLL);
    private readonly walk = new WalkAnimation(this.art, WORLD_ART.villageActor.walkCycleSeconds);
    private readonly shadow = new Laya.Sprite();
    private readonly rear = new Laya.Sprite();
    private readonly front = new Laya.Sprite();
    private readonly transforms: Laya.Matrix[] = [];
    private used = 0;
    private readonly bounds = new Laya.Rectangle();
    private battle: BattleSimulation | null = null;
    private readonly pops: Pop[] = [];
    private speakingAt = -Infinity;
    private speechAge = 0;

    constructor(world: Laya.Sprite, private readonly art: SpriteFrames, private readonly tip: AnchoredTip) {
        this.body.name = C.actorId;
        this.body.hitArea = new Laya.Rectangle();
        this.shadow.name = "HeroShadow:caodazhuang";
        this.rear.name = "CaodazhuangAura";
        this.front.name = "CaodazhuangShots";
        for (const node of [this.shadow, this.rear, this.body, this.front]) {
            node.visible = node.mouseEnabled = false;
            world.addChild(node);
        }
    }
    get hasImpact() { return !!this.pops.length; }

    update(battle: BattleSimulation | null, layout: GameLayout, events: readonly CombatFeedback[], time = 0,
        day = false, pickable = false, impactLift?: (enemy: Enemy) => number): WorldItem[] {
        if (this.battle !== battle) {
            this.battle = battle;
            this.walk.reset();
            this.pops.length = 0;
            this.speakingAt = -Infinity;
            this.tip.hide();
        }
        for (const layer of [this.front, this.rear]) if (layer.visible) {
            layer.graphics.clear();
            layer.visible = false;
        }
        this.used = 0;
        const actor = battle?.caodazhuang;
        const hero = actor && battle.heroReady(C.actorId) && !battle.outcome && this.art.ready("night") ? actor : null;
        const opacity = this.body.alpha = this.shadow.alpha = heroGateOpacity(layout, hero?.position);
        this.body.visible = this.shadow.visible = (day || !!hero) && this.art.ready("village") && opacity > 0;
        this.body.mouseEnabled = this.body.visible && day && pickable;
        const depth: WorldItem[] = [];
        const tick = battle ? battle.tick - 1 : 0;
        const dt = battle ? RULE.step / battle.normalPace : 0;
        if (this.body.visible) {
            // 最后一发离手后仍有一格收招。仅借用紧接的普攻准备或原地停顿，绝不打断走路或下一发拉弓。
            const followThrough = hero && hero.motion !== "walk" && hero.attackFrame === 0 &&
                tick >= hero.burstEndsAt && (tick - hero.burstEndsAt) * dt < C.shot.draw &&
                hero.projectiles.find(s => s.kind === "burst" && (hero.burstEndsAt - s.thrown) * dt < C.burst.seconds / C.burst.maximum);
            const direction = followThrough ? followThrough.direction : hero?.direction ?? this.stroll.direction;
            const left = direction === "LEFT";
            const root = C.spritePrefix + "_" + (left ? "right" : direction.toLowerCase());
            const at = hero ? projectHeroPoint(layout, hero.position) : this.stroll.position(layout);
            const { frameScale, size } = heroBodyAppearance(layout, at.y, hero?.position);
            const width = this.art.widthForVisibleHeight(C.spritePrefix + "_down_idle", WORLD_ART.heroStandingHeight);
            const walking = hero ? hero.motion === "walk" : this.stroll.walking;
            const walkFrame = this.walk.frameAt(C.actorId, { ...at, direction, walking, travel: heroWalkTravel(hero, this.stroll) },
                root + "_walk", width * frameScale, layout, hero ? time / NIGHT_PACE.presentationRate : time);
            const attack = hero?.motion === "attack";
            const frame = followThrough || attack ? this.art.animation(root + "_attack").frameIds[followThrough ? 3 : hero.attackFrame] : walkFrame;
            applyHeroFrame(this.art, this.body, frame, width, size, left);
            this.body.pos(at.x, at.y);
            drawHeroGroundShadow(this.shadow, this.art, frame, at, width * size, left);
            if (day) this.body.getGraphicBounds(false, this.body.hitArea as Laya.Rectangle);
            depth.push({ id: this.shadow.name, node: this.shadow, y: at.y - .02, ground: true }, { id: this.body.name, node: this.body, y: at.y });
            if (hero) {
                const height = WORLD_ART.heroStandingHeight * size;
                const elapsed = (tick - hero.burstStartedAt) * dt, remaining = (hero.burstEndsAt - tick) * dt;
                if (elapsed >= 0 && remaining > -.25) this.aura(at, height / HEIGHT, elapsed * FPS, remaining * FPS);
                if (attack && hero.attackFrame === 1 && direction !== "UP") {
                    const [x, y] = DRAW_POUCH[direction];
                    this.place(this.front, remaining > 0 ? ART.bright : ART.plain, at.x + height * x,
                        at.y + height * y, height * .115, 1, -.15);
                }
                const empty = hero.depletedAt > hero.burstStartedAt && (tick - hero.depletedAt) * dt >= .30;
                const start = empty ? hero.depletedAt : hero.burstStartedAt;
                const age = (tick - start) * dt - (empty ? .30 : 0);
                const duration = empty ? CAODAZHUANG_TIP.seconds : .90;
                if (age >= 0 && age < duration) {
                    if (this.speakingAt !== start) {
                        this.speakingAt = start;
                        this.speechAge = 0;
                        this.tip.show(empty ? C.burst.depletedSpeech : C.burst.speech,
                            () => ({ node: this.body, bounds: this.body.getGraphicBounds(false, this.bounds) }));
                    }
                    this.tip.advance((age - this.speechAge) * CAODAZHUANG_TIP.seconds / duration);
                    this.speechAge = age;
                } else this.tip.hide();
            }
        } else this.walk.reset();
        if (!hero) this.tip.hide();
        if (!actor || !this.art.ready("night")) return depth;

        // 死亡怪可能已经离开存活列表。命中瞬间固化它的高度，飞行小腰子由同一次腰爆的中心出发。
        for (const event of events) if (event.type === "caodazhuangHit") {
            const age = (event.tick - actor.burstStartedAt) * dt - C.shot.flight;
            const interval = C.burst.seconds / C.burst.maximum;
            const major = age < interval || (event.tick - actor.burstEndsAt) * dt > C.shot.flight - interval;
            this.pops.push({ at: event.at, tick: event.tick, lift: impactLift(event.hurt[0]),
                hot: event.kind === "burst", major, started: time });
        }
        for (let i = this.pops.length - 1; i >= 0; --i) {
            const pop = this.pops[i], f = Math.floor((time - pop.started) * FPS / NIGHT_PACE.presentationRate);
            if (f >= POP_FRAMES) {
                if (!pop.hot || battle.outcome || !actor.projectiles.some(s => s.kind === "split" && s.thrown === pop.tick))
                    this.pops.splice(i, 1);
                continue;
            }
            const point = projectBattlePoint(layout, pop.at), scale = battleActorScale(layout, pop.at.y);
            this.impact(point.x, point.y - pop.lift * scale, f, scale * WORLD_ART.heroStandingHeight / HEIGHT, pop);
        }
        if (!battle.outcome) for (const shot of actor.projectiles) {
            const target = battle.enemies.find(e => e.seq === shot.seq);
            if (target) this.flight(shot, tick, layout, impactLift(target));
        }
        if (this.rear.visible) depth.push({ id: this.rear.name, node: this.rear, y: this.body.y - .01 });
        if (this.front.visible) depth.push({ id: this.front.name, node: this.front, y: Infinity });
        return depth;
    }

    // 与落地尘土一样，每个 Graphics 命令独占矩阵，同次清屏后复用。
    private place(layer: Laya.Sprite, id: string, x: number, y: number, width: number, alpha = 1, angle = 0, anchorX = .5) {
        if (width <= 0 || alpha <= .001) return;
        const tex = this.art.get(id), unit = width / tex.sourceWidth;
        const m = this.transforms[this.used++] ??= new Laya.Matrix();
        const c = Math.cos(angle) * unit, s = Math.sin(angle) * unit;
        m.setTo(c, s, -s, c, x, y);
        layer.graphics.drawTexture(tex, -anchorX * tex.sourceWidth, -.5 * tex.sourceHeight, tex.sourceWidth, tex.sourceHeight, m, alpha);
        layer.visible = true;
    }

    private aura(at: RoadPoint, z: number, elapsed: number, left: number) {
        const alpha = Math.min(1, (elapsed + 4) / 5, (left + 5) / 6);
        this.place(this.rear, ART.glow, at.x, at.y - 50*z, 242*z, .72*alpha);
        if (elapsed < 9) this.place(this.rear, ART.ring, at.x, at.y - 74*z, (92 + 19*elapsed)*z, .93*(1-elapsed/9), .04);
        for (let i = 0; i < 2; i++) {
            const a = elapsed*.26 + i*Math.PI;
            this.place(this.rear, ART.glint, at.x + Math.cos(a)*68*z, at.y + (-78 + Math.sin(a)*72)*z, 44*z,
                alpha*(.77 + .12*Math.sin(a)), a + Math.PI/2);
        }
        for (let j = 0; j < 6; j++) {
            const t = ((elapsed + 56 + j*11) % 27) / 27, a = j*2.09 + .2*elapsed;
            const x = at.x + Math.sign(Math.cos(a))*(53 + 22*Math.sin(j*7 + t*2))*z;
            this.place(this.rear, ART.star, x, at.y - 170*t*z, (13 + j%3*4)*z, Math.sin(t*Math.PI)*alpha, .13*elapsed + j);
        }
    }

    private flight(shot: CaodazhuangShot, tick: number, layout: GameLayout, lift: number) {
        const t = (tick - shot.thrown) / (shot.contact - shot.thrown);
        if (t < 0 || t >= 1) return;
        const child = shot.kind === "split", hot = shot.kind !== "normal";
        const origin = child ? projectBattlePoint(layout, shot.origin) : projectHeroPoint(layout, shot.origin);
        const target = projectBattlePoint(layout, shot.aim);
        const startScale = battleActorScale(layout, shot.origin.y);
        const endScale = battleActorScale(layout, shot.aim.y), height = WORLD_ART.heroStandingHeight;
        const z = height / HEIGHT * (startScale + t*(endScale - startScale));
        if (child) {
            const pop = this.pops.find(p => p.hot && p.tick === shot.thrown);
            if (pop) origin.y -= pop.lift * startScale;
        } else {
            const [x, y] = CAODAZHUANG_RELEASE[shot.direction];
            const handHeight = height * heroAttachedScale(layout, shot.origin);
            origin.x += x * handHeight;
            origin.y += y * handHeight;
        }
        target.y -= lift * endScale;
        const dx = target.x - origin.x, dy = target.y - origin.y, length = Math.hypot(dx, dy);
        if (!length) return;
        // 背向时先画弹体、再画人物。四向都使用同一离手节拍，弧线随方向翻转。
        const layer = !child && shot.direction === "UP" ? this.rear : this.front;
        const bend = (child ? SPLIT_BEND[shot.branch] : (hot ? -11 : -27) * (dx < 0 ? -1 : 1)) * z;
        const size = z * (child ? 28 : hot ? 43 : 37);
        const bx = -dy / length * bend * 4, by = dx / length * bend * 4;
        const x = origin.x + dx*t + bx*t*(1-t), y = origin.y + dy*t + by*t*(1-t);
        const angle = Math.atan2(dy + by*(1 - 2*t), dx + bx*(1 - 2*t));
        if (hot) {
            if (!child && tick - shot.thrown < (shot.contact - shot.thrown)/7)
                this.place(layer, ART.star, origin.x, origin.y, 37*z, .96, .31);
            for (let k = 4; k > 0; --k) {
                const u = t - k*.105;
                if (u < 0) continue;
                this.place(layer, ART.star, origin.x + dx*u + bx*u*(1-u), origin.y + dy*u + by*u*(1-u) + Math.sin(k*7)*size*.26,
                    size*(.41-k*.06), .92-k*.13, u*3);
            }
            this.place(layer, ART.flare, x, y, Math.min(size*(child ? 2.4 : 3.35), length*t + size*.3), .98, angle, .88);
        } else if (t > .1) this.place(layer, ART.glint, x, y, Math.min(length*t, size*1.93), .97, angle, .97);
        // 普攻、连发和分裂弹同放大五成，保留原来的弧线、拖尾长度和火星间距。
        this.place(layer, hot && !child ? ART.bright : ART.plain, x, y, size * 1.5, 1, t*(hot ? 6.45 : 4.8));
    }

    private impact(x: number, y: number, f: number, z: number, pop: Pop) {
        // 所有实际受击均由 EnemyVisuals 播放通用黄闪与抖动，这里只补星芒和腰爆层。
        if (!pop.hot) {
            if (f < 3) this.place(this.front, ART.star, x, y, z * [38, 48, 33][f], .92 - f*.14, .31 + f*.2);
            return;
        }
        const t = f / POP_FRAMES;
        this.place(this.front, ART.glow, x, y, 155*z, .67*(1-t));
        if (f < 4) this.place(this.front, ART.blast, x, y, z*[85,145,155,160][f], [.98,1,.63,.19][f], -.12+.07*f);
        if (!pop.major && f < 6) this.place(this.front, ART.ring, x, y, (50+f*22)*z, (1-t)*.86);
        for (let i = 0; i < 4; i++) {
            const theta = i*Math.PI/2 + .34 + f*.07, dist = z*(31 + 58*(1-(1-t)**2))*(i%2 ? .79 : 1.1);
            this.place(this.front, i%2 ? ART.star : ART.glint, x + dist*Math.cos(theta), y + dist*Math.sin(theta) + t*t*13*z,
                z*(i%2 ? 19 : 29)*(1-.5*t), 1-t, theta + t*.2);
        }
        if (pop.major) this.place(this.front, ART.ring, x, y, (95 + f*30)*z, .78*(1-t));
    }
}
