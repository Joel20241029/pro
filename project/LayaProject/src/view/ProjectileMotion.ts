import { battleActorScale, battleScreenY, projectBattlePoint } from "./BattleProjection";
import { BattleSimulation, Enemy, Shot } from "../game/BattleSimulation";
import { RULE, PADS, TOWERS } from "../game/GameConfig";
import { GroundPoint, towerLaunch } from "./VillageScene";
import { CombatPresentation } from "./CombatPresentation";
import { GameLayout } from "./GameLayout";
import { RAGE_VISUAL } from "./config/RageVisualConfig";
import { FEEDBACK, TOWER_IMPACT } from "./config/FeedbackConfig";
import { STARFRUIT_WHEEL } from "../config/DefenseConfig";

/**
 * 720 逻辑画布的投射物表现参数：高清图片恢复完整母画布（包含透明边）。
 * 沿用 128 px 弹体画布与原飞行时序；樱桃与核桃使用相同显示尺寸。
 * 核桃以弧线与自转表现重量，秋葵轻微抛弧。
 * flight/impact 为战斗秒，size/arc 为逻辑像素，spin 为每秒角度；只影响视觉，不参与命中、伤害或存档。
 */
export const PROJECTILE_STYLE = {
    ARROW: { frame: "fx_tower_cherry", size: 64.8, flight: .30, arc: 0, spin: 0, impact: .15 },
    STONE: { frame: "fx_tower_walnut", size: 64.8, flight: .50, arc: 48, spin: 360, impact: .2 },
    SLOW: { frame: "fx_tower_okra", size: 60, flight: .38, arc: 8, spin: 0, impact: .2 },
    // 春笋的全程按最大射程标定，近射按距离同比缩短，容量和逻辑伤害不受表现时序影响。
    PIERCE: { frame: "fx_tower_bamboo", size: 62, flight: .54, arc: 0, spin: 0, impact: .2 },
    // 圆形豌豆以中心接触，飞行时长覆盖五步的两段连发间隔，三枚可在弹道上前后排开。
    PEA: { frame: "fx_tower_pea", size: 51, flight: .66, arc: 0, spin: 0, impact: .15 },
    // 定稿玉米粒走短抛弧，金色尾迹由同一条弹道取样。
    POPCORN: { frame: "fx_tower_popcorn", size: 44, flight: .50, arc: 16, spin: 550, impact: .15 },
    // 按确认的整果与短拱呈现；飞行结束与轮的落地步对齐。
    STARFRUIT: { frame: "fx_tower_starfruit", size: 64, flight: STARFRUIT_WHEEL.flightSeconds, arc: 28, spin: 180, impact: .15 }
} as const;

/** 单独播放的弹道预览没有敌人模型时，沿用原来的 20 px 身体偏移。 */
const PREVIEW_TARGET_LIFT = 20;
/** 短距离弹道限制相对拱高，避免塔下的近目标也触发全高抛物线。只作用于显示。 */
const ARC_TO_DISTANCE = .35;
export interface ProjectilePose {
    shot: Shot; impacted: boolean; frame: string; x: number; y: number; rotation: number; size: number; alpha: number;
    from: GroundPoint;
    launchOffset: GroundPoint;
    depthScale: number;
    impactTick: number | null;
    impactTime: number | null;
    contact: boolean;
    impactFrame?: string;
    impactProgress?: number;
    impactAngle?: number;
    impactShift?: number;
    /** 范围命中锁定接触时的路面坐标，换屏时重新投影。 */
    impactGround?: GroundPoint;
    impactAt?: GroundPoint;
    bamboo?: {
        next: number;
        active: { fraction: number; started: number }[];
        visible: { x: number; y: number; depth: number; frame: string; progress: number }[];
        tailX: number;
        tailY: number;
    };
}

/** 已结算 Shot 的纯表现；保留自身引用直到命中淡出，不依赖 Shot 在逻辑队列中停留的五个 tick。 */
export class ProjectileMotion {
    poses: ProjectilePose[] = [];
    readonly arrivals: ProjectilePose[] = [];
    private battle: BattleSimulation | null = null;
    private seen = new WeakSet<Shot>();

    update(battle: BattleSimulation | null, layout?: GameLayout, pads: readonly GroundPoint[] = PADS, launch?: (tower: number) => GroundPoint, feedback?: CombatPresentation, bodyLift?: (enemy: Enemy) => number, towerScales?: readonly number[]) {
        this.arrivals.length = 0;
        if (battle !== this.battle) { this.battle = battle; this.poses = []; this.seen = new WeakSet<Shot>(); }
        if (!battle || battle.outcome && !feedback) { this.poses = []; return; }
        const tick = feedback ? feedback.presentationTick : battle.tick, now = feedback ? feedback.time : tick * RULE.step;
        for (const shot of [...battle.shots, ...(feedback ? feedback.shots.keys() : [])]) {
            if (this.seen.has(shot)) continue;
            this.seen.add(shot);
            const from = launch ? launch(shot.tower) : towerLaunch(shot.tower, shot.kind, pads), pad = pads[shot.tower];
            const scale = towerScales?.[shot.tower] ?? 1;
            this.poses.push({ shot, depthScale: 1, impacted: false, frame: "", x: 0, y: 0, rotation: 0, size: 0, alpha: 1, from,
                launchOffset: { x: (from.x - pad.x) / scale, y: (from.y - pad.y) / scale }, impactTick: null, impactTime: null, contact: false });
        }
        // 与现有战斗特效上限相同：拥挤时只保留最新装饰，始终不影响逻辑攻击。
        this.poses = this.poses.filter(p => {
            const style = PROJECTILE_STYLE[p.shot.kind];
            const impact = TOWER_IMPACT[p.shot.kind];
            const expired = p.impacted && now - p.impactTime! >= impact.frameCount / impact.fps &&
                (tick - p.impactTick!) * RULE.step >= (p.shot.empowered ? RAGE_VISUAL.hitSeconds : style.impact);
            if (expired) feedback?.discard(p.shot);
            return !expired;
        });
        while (this.poses.length > RULE.effectCap) { const removed = this.poses.shift()!; feedback?.discard(removed.shot); }
        for (const p of this.poses) {
            const shot = p.shot, style = PROJECTILE_STYLE[shot.kind], pad = pads[shot.tower];
            const bodySize = style.size * (shot.empowered ? RAGE_VISUAL.shotScale[shot.kind] : 1);
            // 固定发射瞬间相对塔位的偏移，后坐不拉动弹道，屏幕重排则跟随塔位整体移动。
            const towerScale = towerScales?.[shot.tower] ?? 1;
            const from = p.from = { x: pad.x + p.launchOffset.x * towerScale, y: pad.y + p.launchOffset.y * towerScale };
            if (shot.bamboo) {
                this.updateBamboo(p, shot.bamboo, pad, tick, now, layout, feedback);
                continue;
            }
            const fixed = shot.kind === "STARFRUIT";
            const at = feedback && !fixed ? feedback.target(shot) : shot;
            const enemy = bodyLift && feedback?.targetEnemy(shot);
            const lift = enemy ? bodyLift!(enemy) : PREVIEW_TARGET_LIFT;
            const ground = layout ? projectBattlePoint(layout, at) : at;
            const y = ground.y, scale = layout ? battleActorScale(layout, at.y) : 1;
            const event = feedback?.shots.get(shot);
            const recoil = event && !fixed ? feedback!.patrolRecoil(event.target, layout ? y - battleScreenY(layout, at.y - 1) : 1) : undefined;
            const air = event && !fixed ? feedback!.patrolAir(event.target) : undefined;
            const target = { x: ground.x + (recoil?.x ?? 0), y: y + (recoil?.y ?? 0) - lift * scale - (air?.lift ?? 0) };
            // step 完成后 tick 已加一；最后一次 step 新发射的弹道年龄为零。只读实际 tick，暂停/倍速天然同步。
            const age = (tick - shot.tick - 1) * RULE.step;
            const dx = target.x - from.x, dy = target.y - from.y;
            if (age < style.flight) {
                const t = age / style.flight;
                p.depthScale = 1;
                if (layout?.battlePerspective) {
                    const launchY = battle.road.pads[shot.tower].y;
                    p.depthScale = battleActorScale(layout, launchY + (at.y - launchY) * Math.max(0, t));
                }
                p.frame = style.frame; p.size = bodySize * p.depthScale; p.alpha = 1;
                const arc = Math.min(style.arc, Math.hypot(dx, dy) * ARC_TO_DISTANCE);
                p.x = from.x + dx * t; p.y = from.y + dy * t - 4 * arc * t * (1 - t);
                p.rotation = (shot.kind === "ARROW" || shot.kind === "PEA") ? Math.atan2(dy, dx) * 180 / Math.PI : age * style.spin;
            } else {
                if (!p.impacted) {
                    p.impacted = true; p.impactTick = tick; p.impactTime = now;
                    if (shot.kind === "STONE" || shot.kind === "SLOW") p.impactGround = { x: at.x, y: at.y };
                    this.arrivals.push(p); feedback?.impact(shot);
                }
                const impact = TOWER_IMPACT[shot.kind];
                const impactAge = now - p.impactTime!, impactIndex = Math.floor(impactAge * impact.fps);
                p.contact = !shot.missed && impactAge < FEEDBACK.contactSeconds;
                p.impactProgress = impactAge * impact.fps / impact.frameCount;
                p.impactFrame = shot.missed || impactIndex >= impact.frameCount ? undefined :
                    "core" in impact ? impact.core : `${impact.clip}_${impactIndex + 1}`;
                p.impactAngle = (shot.kind === "ARROW" || shot.kind === "PEA") ? Math.atan2(dy, dx) * 180 / Math.PI : 0;
                // 碎壳与黏液固定在接触地点。樱桃汁跟随身体落点及受击震动。
                p.impactShift = !p.impactGround && impactAge > 0 && event ? feedback!.hitShake(event.target) : 0;
                p.depthScale = layout ? battleActorScale(layout, p.impactGround?.y ?? at.y) : 1;
                if (p.impactGround) p.impactAt = layout ? projectBattlePoint(layout, p.impactGround) : p.impactGround;
                p.x = target.x; p.y = target.y;
                if (p.contact) {
                    // 首次落点必须实际显示弹体；按时间保持，抵御同帧refresh与update的两次render。
                    p.frame = style.frame; p.size = bodySize * scale; p.alpha = 1;
                    p.rotation = (shot.kind === "ARROW" || shot.kind === "PEA") ? Math.atan2(dy, dx) * 180 / Math.PI : style.flight * style.spin;
                } else if (shot.empowered && !shot.missed) {
                    const t = Math.min(1, (tick - p.impactTick!) * RULE.step / RAGE_VISUAL.hitSeconds);
                    p.frame = "fx_rage_hit"; p.rotation = 0;
                    p.size = RAGE_VISUAL.hitSize[shot.kind] * (.7 + .3 * t) * FEEDBACK.impactScale * p.depthScale;
                    p.alpha = 1 - t;
                }
            }
        }
    }

    private updateBamboo(p: ProjectilePose, path: NonNullable<Shot["bamboo"]>, pad: GroundPoint, tick: number,
        now: number, layout?: GameLayout, feedback?: CombatPresentation) {
        const state = p.bamboo ??= { next: 0, active: [], visible: [], tailX: p.from.x, tailY: p.from.y };
        const { shot, from } = p, style = PROJECTILE_STYLE.PIERCE, clip = TOWER_IMPACT.PIERCE;
        const end = layout ? projectBattlePoint(layout, path.end) : path.end;
        const dx = end.x - from.x, dy = end.y - PREVIEW_TARGET_LIFT - from.y;
        const distance = Math.hypot(path.end.x - pad.x, path.end.y - pad.y);
        const age = (tick - shot.tick - 1) * RULE.step;
        const flight = Math.max(RULE.step, distance / TOWERS.PIERCE.range * style.flight);
        const fraction = Math.min(1, Math.max(0, age / flight));
        const depth = (f: number) => layout ? battleActorScale(layout, pad.y + (path.end.y - pad.y) * f) : 1;
        const scale = p.depthScale = depth(fraction);
        p.x = from.x + dx * fraction; p.y = from.y + dy * fraction;
        p.rotation = Math.atan2(dy, dx) * 180 / Math.PI;
        p.frame = style.frame;
        p.size = style.size * scale * (shot.empowered ? RAGE_VISUAL.shotScale.PIERCE : 1);
        const tail = Math.max(0, fraction - .12);
        state.tailX = from.x + dx * tail; state.tailY = from.y + dy * tail;

        // 顺序补齐一帧内跨过的全部接触。受击与死亡沿用炮塔事件，命中伤害已在逻辑步结算。
        while (state.next < path.contacts.length && path.contacts[state.next].fraction <= fraction) {
            const contact = path.contacts[state.next++];
            state.active.push({ fraction: contact.fraction, started: now });
            feedback?.impact(shot, contact.seq);
        }
        if (fraction === 1 && !p.impacted) {
            p.impacted = true; p.impactTime = now; p.impactTick = tick;
            if (path.contacts[path.contacts.length - 1]?.fraction !== 1) state.active.push({ fraction: 1, started: now });
        }
        p.contact = p.impacted && now - p.impactTime! < FEEDBACK.contactSeconds;
        while (state.active.length && now - state.active[0].started >= clip.frameCount / clip.fps) state.active.shift();
        state.visible.length = 0;
        for (const hit of state.active) {
            state.visible.push({ x: from.x + dx * hit.fraction, y: from.y + dy * hit.fraction, depth: depth(hit.fraction),
                frame: clip.core, progress: (now - hit.started) * clip.fps / clip.frameCount });
        }
    }
}
