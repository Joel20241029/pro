import { battleActorScale, projectBattlePoint } from "./BattleProjection";
import { ZHAIYI } from "../config/ZhaiyiHeroConfig";
import { NIGHT_PACE, RULE } from "../config/RuleConfig";
import type { BattleSimulation, CombatFeedback } from "../game/BattleSimulation";
import type { GameLayout } from "./GameLayout";
import { applyHeroFrame, heroBodyAppearance, heroGateOpacity, heroGateLift, projectHeroPoint } from "./HeroWorldAppearance";
import { HeroStroll } from "./HeroStroll";
import type { SpriteFrames } from "./SpriteFrames";
import { heroWalkTravel, WalkAnimation } from "./WalkAnimation";
import { drawHeroGroundShadow } from "./HeroGroundShadow";
import type { WorldItem } from "./WorldInteraction";
import { WORLD_ART } from "./config/WorldArtConfig";

/** 白天沿村南空地行走，与二楠灶房路线分开。夜间足点由模拟给出。 */
const STROLL = [{ x: 336, y: 986 }, { x: 281, y: 960 }, { x: 315, y: 923 }] as const;
const CONTACT_VISIBLE_SECONDS = .13;
const LIVE_CONTACT_SECONDS = .05;
const STENCH_ART = WORLD_ART.zhaiyiStench;
/** 对应审定小样的六团常驻雾和四团强化雾。前两项是半径内方向，末项是相位或出场延时。 */
const DRIFT_PUFFS = [[-.85, -.12, 0], [-.52, .49, .16], [-.29, -.62, .37],
    [.18, .73, .54], [.43, -.37, .68], [.86, .20, .80]] as const;
const SPREAD_PUFFS = [[-1, -.17, 0], [.87, -.31, .10], [.64, .46, .19], [-.59, .56, .27]] as const;

/** 第五版预览在命中前八个战斗步的离地像素。只移动整幅人物，最高 18，落地时归零。 */
const SLAM_LIFT = [0, 0, 4.6, 12, 17.2, 18, 13.8, 7.5] as const;

/** 本体和四辈儿分身各记自己的下砸。战斗先结束硬直时只在原地补完收招，移动立即交还步态。 */
export class ZhaiyiSlam {
    private landing?: { root: string; tick: number };

    reset() { this.landing = undefined; }

    sample(art: SpriteFrames, root: string, tick: number, motion: string, seconds: number, contact = false) {
        const attacking = motion === "attack";
        if (!attacking && !contact && (motion !== "idle" || !this.landing || this.landing.root !== root || seconds === 0)) {
            this.reset();
            return;
        }
        const clipId = root + "_attack", clip = art.animation(clipId);
        const hit = clip.frameStartSeconds![clip.contactFrame!];
        // 前摇按本次攻击的实际步数取样。空挥也在相同一步接地，跨步收到命中时优先显示落地。
        if (attacking && !contact && seconds < ZHAIYI.contactSeconds) {
            this.reset();
            const step = Math.round(seconds / RULE.step);
            return { frame: art.frameId(clipId, hit * seconds / ZHAIYI.contactSeconds), lift: SLAM_LIFT[step] };
        }
        if (attacking || contact) {
            const since = Math.max(0, Math.round((seconds - ZHAIYI.contactSeconds) / RULE.step));
            this.landing = { root, tick: tick - since };
        }
        // 落地后按常速的画面秒数收回，暂停与倍速均由战斗步自然驱动。
        const elapsed = hit + (tick - this.landing!.tick) * RULE.step / NIGHT_PACE.normal;
        if (elapsed >= clip.frameIds.length / clip.fps) {
            this.reset();
            return;
        }
        return { frame: art.frameId(clipId, contact ? hit : elapsed), lift: 0 };
    }
}

export class ZhaiyiVisuals {
    readonly body = new Laya.Sprite();
    readonly stroll = new HeroStroll(STROLL);
    private readonly walk: WalkAnimation;
    private readonly slam = new ZhaiyiSlam();
    private readonly shadow = new Laya.Sprite();
    private readonly aura = new Laya.Sprite();
    private battle: BattleSimulation | null = null;
    private boostAt = -Infinity;
    private contact: { event: Extract<CombatFeedback, { type: "zhaiyiHit" }>; at: number } | null = null;

    constructor(world: Laya.Sprite, private readonly art: SpriteFrames) {
        this.walk = new WalkAnimation(art, WORLD_ART.villageActor.walkCycleSeconds);
        this.body.name = ZHAIYI.actorId;
        this.body.hitArea = new Laya.Rectangle();
        this.shadow.name = "HeroShadow:zhaiyi";
        this.aura.name = "ZhaiyiStenchAura";
        for (const node of [this.aura, this.shadow, this.body]) {
            node.mouseEnabled = node.visible = false;
            world.addChild(node);
        }
    }

    get hasImpact() { return this.contact !== null; }

    update(battle: BattleSimulation | null, layout: GameLayout, events: readonly CombatFeedback[],
        time = 0, day = false, pickable = false): WorldItem[] {
        if (this.battle !== battle) {
            this.battle = battle;
            this.walk.reset();
            this.slam.reset();
            this.contact = null;
            this.boostAt = -Infinity;
        }
        const hero = battle?.heroReady(ZHAIYI.actorId) ? battle.zhaiyi : null;
        if (this.contact && time - this.contact.at >= CONTACT_VISIBLE_SECONDS) this.contact = null;
        for (const event of events) {
            if (event.type === "zhaiyiHit" && event.hurt.length) this.contact = { event, at: time };
            if (event.type === "zhaiyiAura" && event.boosted) this.boostAt = time;
        }
        const active = hero && hero.phase !== "resting" && this.art.ready("night") && (!battle?.outcome || this.contact) ? hero : null;
        this.aura.visible = false;
        const depth: WorldItem[] = [];
        const gateOpacity = this.body.alpha = this.shadow.alpha = heroGateOpacity(layout, active?.position);
        this.body.visible = this.shadow.visible = (day || !!active) && this.art.ready("village") && gateOpacity > 0;
        this.body.mouseEnabled = this.body.visible && day && pickable;
        if (!this.body.visible) {
            this.walk.reset();
            this.slam.reset();
            return depth;
        }
        const width = this.art.widthForVisibleHeight(ZHAIYI.spritePrefix + "_down_idle", WORLD_ART.heroStandingHeight);
        const contact = active && this.contact && (battle?.outcome || time - this.contact.at < LIVE_CONTACT_SECONDS) ? this.contact.event : undefined;
        const direction = contact?.direction ?? active?.direction ?? this.stroll.direction;
        const mirror = direction === "LEFT";
        const root = ZHAIYI.spritePrefix + "_" + (mirror ? "right" : direction.toLowerCase());
        const position = contact?.at ?? active?.position;
        const at = position ? projectHeroPoint(layout, position) : this.stroll.position(layout);
        const { size } = heroBodyAppearance(layout, at.y, position);
        const walking = active ? !contact && active.motion === "walk" : this.stroll.walking;
        const walkFrame = this.walk.frameAt(ZHAIYI.actorId, { ...at, direction, walking, travel: heroWalkTravel(active) },
            root + "_walk", width, layout, time);
        const slam = active && this.slam.sample(this.art, root, battle!.tick, active.motion, active.motionSeconds, !!contact);
        const frame = slam ? slam.frame : walkFrame;
        const lift = slam ? slam.lift * size : 0;
        applyHeroFrame(this.art, this.body, frame, width, size, mirror);
        this.body.pos(at.x, at.y - lift);
        drawHeroGroundShadow(this.shadow, this.art, frame, at, width * size, mirror, lift);
        if (day) this.body.getGraphicBounds(false, this.body.hitArea as Laya.Rectangle);
        if (active?.auraActive && !battle?.outcome) {
            const radius = active.auraRadius;
            const { x, y } = active.position;
            const lift = heroGateLift(layout, active.position);
            const depthScale = battleActorScale(layout, y);
            const boost = active.auraBoosted;
            const texture = this.art.get(STENCH_ART.frame);
            const graphics = this.aura.graphics;
            this.aura.visible = true;
            graphics.clear();
            for (const [dx, dy, phase] of DRIFT_PUFFS) {
                const age = (time / STENCH_ART.driftSeconds + phase) % 1;
                const reach = .43 + .57 * age;
                const foot = projectBattlePoint(layout, { x: x + dx * radius * reach, y: y + dy * radius * reach });
                const width = (67 + 35 * age) * depthScale;
                const height = (48 + 18 * age) * depthScale;
                const alpha = (boost ? .76 : .64) * Math.min(1, age / .23, (1 - age) / .33);
                graphics.drawTexture(texture, foot.x - width / 2, foot.y - lift - height / 2 - (6 + 19 * age) * depthScale,
                    width, height, undefined, alpha);
            }
            if (boost) for (const [dx, dy, delay] of SPREAD_PUFFS) {
                const age = (time - this.boostAt - delay) / STENCH_ART.spreadSeconds;
                if (age <= 0 || age >= 1) continue;
                const reach = 1 - (1 - age) ** 2;
                const foot = projectBattlePoint(layout, { x: x + dx * radius * (.23 + .77 * reach),
                    y: y + dy * radius * (.22 + .32 * reach) });
                const width = (92 + 44 * age) * depthScale;
                const height = (54 + 19 * age) * depthScale;
                const alpha = .86 * Math.min(1, age / .21, (1 - age) / .64);
                graphics.drawTexture(texture, foot.x - width / 2, foot.y - lift - height / 2 - (8 + 15 * age) * depthScale,
                    width, height, undefined, alpha);
            }
            for (const side of [-1, 1]) {
                const age = (time / STENCH_ART.contactSeconds + (side === 1 ? .47 : 0)) % 1;
                const size = depthScale * (boost ? 1.18 : 1);
                const alpha = (boost ? .55 : .39) * Math.min(1, age / .19, (1 - age) / .37);
                graphics.drawCurves(at.x + side * 33 * size, at.y - (11 + 12 * age) * size,
                    [0, 0, -5 * size, -4 * size, 0, -9 * size, 5 * size, -13 * size, 0, -19 * size],
                    `rgba(171,196,115,${alpha})`, 1.6 * size);
            }
            depth.push({ id: this.aura.name, node: this.aura, y: at.y - .03, ground: true });
        }
        depth.push({ id: this.shadow.name, node: this.shadow, y: at.y - .01, ground: true },
            { id: this.body.name, node: this.body, y: at.y });
        return depth;
    }
}
