import { battleActorScale, battleScreenY, projectBattlePoint } from "./BattleProjection";
import { ENEMIES } from "../config/EnemyConfig";
import { ZHAO } from "../config/ZhaoHeroConfig";
import { RULE } from "../config/RuleConfig";
import type { BattleSimulation, CombatFeedback, Enemy } from "../game/BattleSimulation";
import { enemyPoint } from "../game/BattleRoad";
import type { GameLayout } from "./GameLayout";
import { applyHeroFrame, heroAttachedScale, heroBodyAppearance, heroGateOpacity, heroShotDepth, projectHeroPoint } from "./HeroWorldAppearance";
import { HeroStroll } from "./HeroStroll";
import type { SpriteFrames } from "./SpriteFrames";
import type { WorldItem } from "./WorldInteraction";
import { displayedHeroDistance } from "../game/HeroWalkStep";
import { heroWheelFrame } from "./WalkAnimation";
import { WORLD_ART } from "./config/WorldArtConfig";
import { drawHeroGroundShadow } from "./HeroGroundShadow";

const STOPS = [{ x: 322, y: 926 }, { x: 394, y: 979 }, { x: 315, y: 1001 }, { x: 262, y: 947 }] as const;
/** 左右轮辐已有四相整帧。战斗光环尺寸只控制画面。 */
const FX = {
    // 二姐普通怪抛高约一个半身位，首领短促离地。按道路透视和屏顶可用空间限制高度。
    uppercutHeight: 1.5, bossUppercutHeight: .6,
    lift: 57, outletLift: 94, topPadding: 6, rampSeconds: .38, fallSeconds: .33, impactSeconds: .42,
    // 117×120 轮椅画幅以轮胎接地处为基准。正背用两轮轴心的中点，侧面取大轮轮毂。
    wheelHubY: 17, wheelHubX: { UP: 0, DOWN: 0, RIGHT: -9, LEFT: 9 },
    // 飞行中的三道震波弧线和描边放大两成，蓄力和击飞保持原样。
    flightScale: 2.04,
    purple: "#a171ff", core: "#f4e4ff", dim: "#634ba8", amber: "#ffc079"
} as const;

export function zhaoLiftHeight(enemy: Enemy, tick: number) {
    if (!enemy.zhaoLift) return 0;
    const { start, until, route } = enemy.zhaoLift;
    if (route?.stages) {
        const { riseEnd, descentAt } = route.stages;
        const ratio = Math.max(0, Math.min(1, (tick - start) / (riseEnd - start), (until - tick) / (until - descentAt)));
        return FX.outletLift * ratio * ratio * (3 - 2 * ratio);
    }
    const rising = Math.max(0, Math.min(1, (tick - start) * RULE.step / FX.rampSeconds));
    const falling = Math.max(0, Math.min(1, 1 - (until - tick) * RULE.step / FX.fallSeconds));
    return FX.lift * Math.sin(rising * Math.PI / 2) * (1 - falling * falling);
}

/** 按落点到地图画布顶边的空间限制抬升，整段使用同一上限。 */
export function zhaoLiftPose(enemy: Enemy, tick: number, layout: GameLayout) {
    if (enemy.zhaoLift?.uppercut) {
        const { start, until } = enemy.zhaoLift;
        const t = Math.max(0, Math.min(1, (tick - start) / (until - start)));
        const y = enemyPoint(enemy).y;
        const nominal = WORLD_ART.heroStandingHeight * battleActorScale(layout, y) *
            (ENEMIES[enemy.kind].boss ? FX.bossUppercutHeight : FX.uppercutHeight);
        return { lift: nominal * 4 * t * (1 - t), degrees: 0, ceiling: { nominal, space: battleScreenY(layout, y) - FX.topPadding } };
    }
    const lift = zhaoLiftHeight(enemy, tick);
    const route = enemy.zhaoLift?.route;
    if (!route?.stages) return { lift, degrees: 0 };
    const goalY = battleScreenY(layout, enemyPoint({ ...enemy, progress: route.to }).y);
    return { lift, degrees: 0, ceiling: { nominal: FX.outletLift, space: goalY - FX.topPadding } };
}

type Impact = { event: Extract<CombatFeedback, { type: "zhaoHit" | "zhaoFall" }>; start: number };

/** 轮椅侧面原画一轮四格，本体和复制体共用相同的里程采样。 */
export const ZHAO_WHEEL_PHASES = 4;

export class ZhaoVisuals {
    readonly stroll = new HeroStroll(STOPS);
    readonly body = new Laya.Sprite();
    private readonly shadow = new Laya.Sprite();
    private readonly effects = new Laya.Sprite();
    private readonly wave = new Laya.Sprite();
    private readonly impacts: Impact[] = [];
    private battle: BattleSimulation | null = null;

    constructor(world: Laya.Sprite, private readonly art: SpriteFrames) {
        this.body.name = ZHAO.actorId;
        this.body.hitArea = new Laya.Rectangle();
        this.shadow.name = "HeroShadow:zhaoliang";
        this.effects.name = "ZhaoGravityEffects";
        this.wave.name = "ZhaoGravityWave";
        for (const node of [this.shadow, this.body, this.effects, this.wave]) {
            node.visible = node.mouseEnabled = false;
            world.addChild(node);
        }
    }

    get hasImpact() { return this.impacts.length > 0; }

    update(battle: BattleSimulation | null, layout: GameLayout, events: readonly CombatFeedback[], clock: number,
        day: boolean, pickable: boolean): WorldItem[] {
        if (this.battle !== battle) {
            this.impacts.length = 0;
        }
        this.battle = battle;
        const zhao = battle?.heroReady(ZHAO.actorId) ? battle.zhao : null;
        const active = this.art.ready("night") && zhao && !battle.outcome && zhao.phase !== "resting" ? zhao : null;
        const strolling = day && this.art.ready("village");
        const gateOpacity = this.body.alpha = this.shadow.alpha = heroGateOpacity(layout, active?.position);
        this.body.visible = this.shadow.visible = (!!active || strolling) && gateOpacity > 0;
        this.body.mouseEnabled = strolling && pickable;
        this.effects.visible = !!zhao && this.art.ready("night");
        this.wave.visible = false;
        const depth: WorldItem[] = [];
        const g = this.effects.graphics;
        g.clear();
        const tick = Math.max(0, (battle?.tick ?? 0) - 1);
        const width = this.art.ready("village") ?
            this.art.widthForVisibleHeight(ZHAO.spritePrefix + "_down_idle", WORLD_ART.heroStandingHeight) : 0;
        const hubScale = width && width / this.art.contentBounds(ZHAO.spritePrefix + "_down_idle").sourceSize.w;
        if (this.body.visible) {
            const pos = active ? active.position : null;
            const at = pos ? projectHeroPoint(layout, pos) : this.stroll.position(layout);
            const { size } = heroBodyAppearance(layout, at.y, pos);
            const direction = (active?.direction ?? this.stroll.direction).toLowerCase();
            const side = direction === "left" || direction === "right";
            const mirror = direction === "left";
            const root = `${ZHAO.spritePrefix}_${mirror ? "right" : direction}`;
            const phase = heroWheelFrame(active ? displayedHeroDistance(active) : this.stroll.walkDistance, ZHAO_WHEEL_PHASES);
            let frame = root + (side ? `_roll_0${phase}` : "_idle");
            if (active && active.attackAt !== null) {
                if (side && (active.flight || tick > active.attackAt)) {
                    frame = root + `_attack_0${active.flight ? 2 + Number(tick > active.flight.start) : 1}`;
                }
                if (!active.flight) {
                    const progress = Math.min(1, (tick - active.attackAt) * RULE.step / ZHAO.windupSeconds);
                    const y = at.y - FX.wheelHubY * hubScale * size;
                    const hubX = at.x + FX.wheelHubX[active.direction] * hubScale * size;
                    g.drawCircle(hubX, y, 6 + 9 * progress, null, FX.purple, 2.5);
                    g.drawCircle(hubX, y, 2 + 2 * progress, FX.core);
                }
            }
            applyHeroFrame(this.art, this.body, frame, width, size, mirror);
            this.body.pos(at.x, at.y);
            drawHeroGroundShadow(this.shadow, this.art, frame, at, width * size, mirror);
            if (strolling) this.body.getGraphicBounds(false, this.body.hitArea as Laya.Rectangle);
            depth.push({ id: this.shadow.name, node: this.shadow, y: at.y - .01, ground: true },
                { id: ZHAO.actorId, node: this.body, y: at.y });
        }
        if (!this.effects.visible) return depth;
        const flight = zhao.flight;
        if (flight) {
            const p = Math.min(1, Math.max(0, (tick - flight.start) / (flight.landing - flight.start)));
            const from = projectHeroPoint(layout, flight.from), to = projectBattlePoint(layout, flight.at);
            const raised = from.y < layout.worldY(flight.from.y);
            const originScale = hubScale * heroAttachedScale(layout, flight.from);
            from.x += FX.wheelHubX[flight.direction] * originScale;
            from.y -= FX.wheelHubY * originScale;
            to.y -= ZHAO.launchHeight * battleActorScale(layout, flight.at.y);
            const dx = to.x - from.x, dy = to.y - from.y, length = Math.hypot(dx, dy) || 1;
            const ux = dx / length, uy = dy / length, x = from.x + dx * p, y = from.y + dy * p;
            const flightScale = FX.flightScale * battleActorScale(layout, flight.from.y + (flight.at.y - flight.from.y) * p);
            const wave = this.wave.graphics;
            this.wave.visible = true;
            wave.clear();
            // 门外起步时轮毂比原路口靠前。短途震波的两道尾弧收在半段航程内，避免末段缺弧或穿回轮毂。
            const trail = raised ? Math.min(24, length / (2 * flightScale)) : 24;
            for (const offset of [trail, trail / 2, 0]) {
                // 尾弧不能跑到蓄力点后面，波峰飞过对应距离再展开。
                if (offset * flightScale > length * p) continue;
                const shape: number[] = [];
                for (let i = -5; i <= 5; i++) {
                    const v = i / 5, forward = 15 * (1 - v * v) - offset, across = v * (offset ? 12 : 21);
                    shape.push((forward * ux - across * uy) * flightScale, (forward * uy + across * ux) * flightScale);
                }
                wave.drawLines(x, y, shape, offset ? FX.dim : FX.purple, (offset ? 2 : 8) * flightScale);
                if (!offset) wave.drawLines(x, y, shape, FX.core, 2.5 * flightScale);
            }
            // 侧背向的第一道弧线由轮椅遮挡，飞离后回到前景。落点提示和击飞特效始终留在原层。
            depth.push({ id: this.wave.name, node: this.wave,
                y: heroShotDepth(flight.direction !== "DOWN", p, this.body.y, layout.worldY(900)) });
        }
        const landingMarkers = new Set<number>();
        for (const e of battle.enemies) if (e.hp > 0 && e.zhaoLift && !e.zhaoLift.uppercut) {
            const point = enemyPoint(e), at = projectBattlePoint(layout, point), y = at.y, lift = zhaoLiftHeight(e, tick);
            const scale = battleActorScale(layout, point.y);
            if (e.zhaoLift.route && battle.zhaoReturnProtected(e)) {
                const route = e.zhaoLift.route, goal = enemyPoint({ ...e, progress: route.to });
                const marker = projectBattlePoint(layout, goal), markerScale = battleActorScale(layout, goal.y);
                g.drawEllipse(at.x, y, 16 * scale, 4 * scale, null, "rgba(196,151,241,.62)", 1.6);
                const lane = Math.round(goal.x / 12);
                if (!landingMarkers.has(lane)) {
                    landingMarkers.add(lane);
                    const descending = route.stages && tick >= route.stages.descentAt;
                    g.drawEllipse(marker.x, marker.y, (descending ? 18 : 12) * markerScale, (descending ? 6 : 4) * markerScale, null,
                        descending ? FX.amber : "rgba(203,169,253,.58)", 1.6);
                }
            } else if (!e.zhaoLift.route) {
                g.drawEllipse(at.x, y, 21 * scale, 5 * scale, null, FX.dim, 1.5);
                for (const offset of [8, 23]) {
                    g.drawEllipse(at.x, y - lift - offset * scale, (21 + offset / 6) * scale, 5 * scale, null, FX.purple, 3);
                    g.drawEllipse(at.x, y - lift - offset * scale, (20 + offset / 6) * scale, 4 * scale, null, FX.core, 1);
                }
            }
        }
        for (const event of events) {
            if (event.type === "zhaoHit" && event.hurt.length && !event.hurt.some(enemy => enemy.zhaoLift?.route) ||
                event.type === "zhaoFall")
                this.impacts.push({ event, start: clock });
        }
        while (this.impacts.length && clock - this.impacts[0].start >= FX.impactSeconds) this.impacts.shift();
        for (const { event, start } of this.impacts) {
            const delta = Math.max(0, (clock - start) / FX.impactSeconds);
            const fall = event.type === "zhaoFall", at = projectBattlePoint(layout, event.at);
            const scale = battleActorScale(layout, event.at.y), x = at.x, y = at.y - (fall ? 0 : ZHAO.launchHeight * scale);
            g.drawEllipse(x, y, (9 + delta * 31) * scale, ((fall ? 4 : 8) + delta * (fall ? 6 : 18)) * scale, null,
                fall ? FX.amber : FX.purple, 3 * (1 - delta));
            for (let i = 0; i < 6; i++) {
                const angle = i * Math.PI / 3;
                g.drawCircle(x + Math.cos(angle) * (9 + delta * 32), y + Math.sin(angle) * (fall ? 8 : 19) - (fall ? delta * 11 : 0),
                    (fall ? 3 : 2) * (1 - delta), fall ? FX.amber : FX.core);
            }
        }
        depth.push({ id: this.effects.name, node: this.effects, y: layout.worldY(900) });
        return depth;
    }
}
