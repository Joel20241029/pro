import { battleActorScale, battleScreenX, drawBattleCircle, projectBattlePoint, unprojectBattlePoint } from "./BattleProjection";
import { PATROL } from "../config/PatrolConfig";
import type { BattleSimulation, CombatFeedback } from "../game/BattleSimulation";
import type { RoadPoint } from "../game/BattleRoad";
import type { GameSession } from "../game/GameSession";
import { patrolArc } from "../game/PatrolSpin";
import type { GameLayout } from "./GameLayout";
import type { SpriteFrames } from "./SpriteFrames";
import { HUD } from "./config/HudConfig";
import { LandingDust, LANDING_DUST_SECONDS } from "./LandingDust";

// 矮寨门横梁距门脚约 53 逻辑像素，炮身转轴、射击起点和起手区均以这里为准。
export const RAPID_ROOF_LIFT = 53;
/** 触点和枪口先在画面中对齐，再转换成战斗使用的地图单位。 */
export function rapidProjection(layout: GameLayout, ux: number, uy: number) {
    const x = PATROL.rapid.origin.x, y = layout.gateY - RAPID_ROOF_LIFT;
    const origin = unprojectBattlePoint(layout, { x, y });
    const muzzle = unprojectBattlePoint(layout, { x: x + ux * PATROL.rapid.muzzleDistance, y: y + uy * PATROL.rapid.muzzleDistance });
    const dx = muzzle.x - origin.x, dy = muzzle.y - origin.y;
    const muzzleDistance = Math.hypot(dx, dy);
    return { origin, direction: { x: dx / muzzleDistance, y: dy / muzzleDistance }, muzzleDistance };
}

/** 枪管始终沿准星的画面方向，短屏的纵向比例在墙上方和墙下方各自求出。 */
export function rapidScreenDirection(layout: GameLayout, direction: RoadPoint) {
    const x = PATROL.rapid.origin.x, y = layout.gateY - RAPID_ROOF_LIFT;
    const origin = unprojectBattlePoint(layout, { x, y });
    const span = layout.battlePerspective ? PATROL.rapid.muzzleDistance : 1;
    const end = projectBattlePoint(layout, { x: origin.x + direction.x * span, y: origin.y + direction.y * span });
    return { x: end.x - x, y: end.y - y };
}

// 手势、箭头和轨迹共用逻辑屏幕像素，地图只在提交目标时换回参考坐标。
const LOOK = { dragThreshold: 12, arrowGap: 43, arrowMin: 66, arrowGrowth: 130,
    // 旋甩角色放大后，起手区仍覆盖头顶和两侧留白；松手后此矩形不再拦截屏幕。
    hitPaddingX: 76, hitAbove: 108, hitBelow: 35,
    // 门楼前保留炮架热区，炮架往下使用整幅画面，下方操作控件优先。
    rapidHalfWidth: 124, rapidAbove: 124,
    // 落地沿用 .72 表现秒；空砸沿用十颗小尘粒。群怪共用一团命中尘土。
    dustCount: 10, cueSeconds: LANDING_DUST_SECONDS, wordWidth: 173, hitWordScale: .66 } as const;
const bound = (value: number) => Math.max(0, Math.min(1, value));

/** 淡紫儿连发保留实心黄箭头。 */
export function drawPatrolAimArrow(g: Laya.Graphics, x: number, y: number, ux: number, uy: number, power: number, scale = 1) {
    const gap = LOOK.arrowGap, tip = gap + LOOK.arrowMin + power * LOOK.arrowGrowth;
    const neck = tip - (32 + 20 * power), head = 28 + 18 * power, shaft = 9 + 6 * power;
    const points = [[gap, -3], [neck, -shaft], [neck - 4, -head], [tip, 0],
        [neck - 4, head], [neck, shaft], [gap, 3]];
    const vertices: number[] = [];
    for (const [along, across] of points) vertices.push(scale * (along * ux - across * uy), scale * (along * uy + across * ux));
    g.drawPoly(x, y, vertices, "#ffbc35", "#5c2d44", 10 * scale);
    g.drawPoly(x, y, vertices, "#ffbc35", "#fff4cf", 5 * scale);
}

/** 每侧让出 25 逻辑像素，供最宽的两名待命的淡紫儿留出净空。仅影响画面足点和起手热区。 */
export const PATROL_WAITING_SPREAD = 25;

/** 将近屋的一段按当前屏幕上的房身足点平移，出屋后逐渐接回原集合区。空中和伤害坐标仍由战斗模拟给出。 */
export function patrolGroundPosition(layout: GameLayout, point: RoadPoint, booth?: RoadPoint, waitingSpread = 0): RoadPoint {
    const at = projectBattlePoint(layout, point);
    if (!booth) return { x: at.x + Math.sign(point.x - PATROL.spin.center.x) * waitingSpread, y: at.y };
    const { center, shoulder, house, houseExit } = PATROL.spin;
    const firstAssemblyX = center.x - shoulder;
    const weight = bound((firstAssemblyX - point.x) / (firstAssemblyX - houseExit.x));
    const anchor = projectBattlePoint(layout, house);
    return { x: at.x + (booth.x - anchor.x) * weight, y: at.y + (booth.y - anchor.y) * weight };
}

function edgeDistance(at: RoadPoint, ux: number, uy: number, top: number, bottom: number) {
    const side = ux === 0 ? Infinity : ((ux > 0 ? PATROL.spin.map.width : 0) - at.x) / ux;
    const vertical = uy === 0 ? Infinity : ((uy > 0 ? bottom : top) - at.y) / uy;
    return Math.min(side, vertical);
}

/** 手指拉到画面边缘为满力，从发射中心沿反向飞到可玩地图的边缘。 */
export function patrolPull(press: RoadPoint, touch: RoadPoint, center: RoadPoint,
    layout: Pick<GameLayout, "height" | "mapTop" | "footerTop">) {
    // Laya 的触点取整，画布底边可能是小数。把最后半个逻辑像素对齐到真实边界。
    const touchY = Math.abs(layout.height - touch.y) <= .5 ? layout.height : touch.y;
    const dx = touch.x - press.x, dy = touchY - press.y;
    const length = Math.hypot(dx, dy);
    if (length < LOOK.dragThreshold) return null;
    const ux = -dx / length, uy = -dy / length;
    // 力度包含底栏在内的整个触控画布，落点只使用可玩地图。
    const fullPull = edgeDistance(press, -ux, -uy, 0, layout.height);
    if (fullPull < LOOK.dragThreshold) return null;
    const power = bound(length / fullPull);
    const reach = power * edgeDistance(center, ux, uy, layout.mapTop, layout.footerTop);
    return { power, ux, uy, x: center.x + ux * reach, y: center.y + uy * reach };
}

/** 旋甩从待命的淡紫儿起手，机关枪从炮架及屏幕下方空白区起手。 */
export class PatrolThrowCue {
    private aim = new Laya.Sprite();
    private readonly dust = new LandingDust(this.art);
    private readonly mudAim = new Laya.Sprite();
    private readonly mudClip = new Laya.Rectangle();
    private readonly mudRing = new Laya.Sprite();
    private readonly swirl = new Laya.Sprite();
    private readonly sketchArrow = new Laya.Sprite();
    private touchRegion = new Laya.Rectangle();
    private rapidRearRegion = new Laya.Rectangle();
    private readonly hitArea: Laya.IHitArea = {
        contains: (x, y) => this.touchRegion.contains(x, y) || (!!this.battle?.patrol?.rapid &&
            this.rapidRearRegion.contains(x, y) && !this.overTacticButton(x, y))
    };
    private capture = new Laya.Sprite();
    private word?: Laya.Sprite;
    // 每个弹匣只在首次命中时弹字，空枪不消耗本轮反馈。
    private rapidWordMagazine = -1;
    private rapidWords: { node: Laya.Sprite; at: RoadPoint; started: number; side: number }[] = [];
    get hasRapidWords() { return this.rapidWords.some(word => word.node.visible); }
    private layout: GameLayout | null = null;
    private booth?: RoadPoint;
    private battle: BattleSimulation | null = null;
    private press: { id: number; x: number; y: number; dragged: boolean } | null = null;
    private preview: ReturnType<typeof patrolPull> = null;
    private touchSurface: EventTarget | null = null;
    private readonly onTouchCancel = (event: Event) => {
        const id = this.press?.id;
        const touches = (event as TouchEvent).changedTouches;
        if (id !== undefined && Array.from(touches).some(touch => touch.identifier === id)) this.cancel();
    };
    rapidAim: RoadPoint | null = null;
    private angle = 0;
    private orbitStarted = 0;
    impact: { at: RoadPoint; actor: number; radius: number; started: number; hit: boolean } | null = null;
    private readonly p = new Laya.Point();

    constructor(private world: Laya.Sprite, private game: GameSession, private art: SpriteFrames) {
        // 尘冠在所有角色后方；低矮土浪单独绘在瞄准层，密集怪群中也能看见着地的一瞬。
        this.dust.back.name = "PatrolLandingDust";
        this.dust.front.name = "PatrolLandingDustFront";
        this.dust.back.zIndex = -1;
        this.world.addChild(this.dust.back);
        this.aim.addChild(this.dust.front);
        this.aim.name = "PatrolThrowCue";
        this.aim.mouseEnabled = false;
        this.aim.hitArea = this.hitArea;
        this.mudAim.name = "PatrolMudAim";
        this.mudAim.visible = this.mudAim.mouseEnabled = false;
        this.aim.addChild(this.mudAim);
        for (const piece of [this.mudRing, this.swirl, this.sketchArrow]) {
            piece.mouseEnabled = false;
            this.mudAim.addChild(piece);
        }
        this.world.addChild(this.aim);
        // 与 HUD 同属画面根节点，起手区优先于地图上的建筑和英雄。
        this.aim.zIndex = 4;
        this.aim.stackingRoot = true;
        this.aim.on(Laya.Event.MOUSE_DOWN, this, this.down);
        // Laya 会沿按下时的目标派发拖拽，即使触点已经移动到 HUD 上。
        this.aim.on(Laya.Event.MOUSE_DRAG, this, this.move);
        this.aim.on(Laya.Event.MOUSE_UP, this, this.up);
        this.aim.on(Laya.Event.MOUSE_DRAG_END, this, this.dragEnd);
        this.capture.name = "PatrolDragCapture";
        this.capture.mouseEnabled = true;
        this.capture.zIndex = 100;
        this.capture.stackingRoot = true;
        this.capture.on(Laya.Event.MOUSE_UP, this, this.up);
        this.capture.on(Laya.Event.MOUSE_DOWN, this, (event: Laya.Event) => {
            Laya.InputManager.cancelClick(event.touchId);
            event.stopPropagation();
        });
    }

    private down(event: Laya.Event) {
        const spin = this.battle?.patrol?.spin, layout = this.layout;
        const rapid = this.battle?.patrol?.rapid;
        if (!layout || this.press || !(rapid ? this.game.patrolRapidReady : this.game.patrolDragReady)) return;
        const point = this.world.globalToLocal(this.p.setTo(event.stageX, event.stageY));
        if (rapid) this.placeRapidHitRegion(layout);
        else if (spin) this.placeHitRegion(layout, spin.actors, spin.countdownEntry && !spin.solo ? PATROL_WAITING_SPREAD : 0);
        if (!this.hitArea.contains(point.x, point.y, this.aim) || (!rapid && !spin?.gather())) return;
        this.press = { id: event.touchId, x: point.x, y: point.y, dragged: false };
        this.game.setPatrolAiming(true);
        const root = this.world.parent as Laya.Sprite;
        this.capture.size(root.width, root.height);
        // 连射时拦住空白区的第二个触点，战技和暂停仍在触摸层之上。
        this.capture.zIndex = rapid ? this.aim.zIndex : 100;
        if (rapid) root.addChildAt(this.capture, root.getChildIndex(this.aim) + 1);
        else root.addChild(this.capture);
        // 系统取消未移动的触点时，Laya 不会向起手节点派发拖拽结束。
        this.touchSurface = event.nativeEvent?.type === "touchstart" ? event.nativeEvent.target : null;
        this.touchSurface?.addEventListener("touchcancel", this.onTouchCancel);
        Laya.InputManager.cancelClick(event.touchId);
        event.stopPropagation();
    }
    private move(event: Laya.Event) {
        if (!this.press || event.touchId !== this.press.id) return;
        const rapid = this.battle?.patrol?.rapid;
        if (!this.game.patrolAiming || !(rapid ? this.game.patrolRapidReady : this.game.patrolDragReady) || event.nativeEvent?.type === "touchcancel") { this.cancel(); return; }
        const layout = this.layout!;
        const point = this.world.globalToLocal(this.p.setTo(event.stageX, event.stageY));
        if (rapid) {
            const dx = this.press.x - point.x, dy = this.press.y - point.y, distance = Math.hypot(dx, dy);
            // 扫过起点时没有稳定的方向，保留上一发朝向直到手指移出中心。
            if (distance >= LOOK.dragThreshold) {
                this.press.dragged = true;
                this.rapidAim = { x: dx / distance, y: dy / distance };
                const ray = rapidProjection(layout, this.rapidAim.x, this.rapidAim.y);
                this.game.aimPatrolRapid(ray.direction, ray.origin, ray.muzzleDistance);
            }
            Laya.InputManager.cancelClick(event.touchId);
            event.stopPropagation();
            return;
        }
        const center = this.battle!.patrol!.spin!.center;
        const preview = patrolPull(this.press, point, projectBattlePoint(layout, center), layout);
        if (preview && !this.preview) { this.orbitStarted = this.battle!.tick; this.angle = 0; }
        this.preview = preview;
        Laya.InputManager.cancelClick(event.touchId);
        event.stopPropagation();
    }
    private up(event: Laya.Event) {
        if (!this.press || event.touchId !== this.press.id) return;
        const rapid = this.battle?.patrol?.rapid;
        if (rapid) {
            const layout = this.layout!, press = this.press;
            const point = this.world.globalToLocal(this.p.setTo(event.stageX, event.stageY));
            const tap = !press.dragged && Math.hypot(point.x - press.x, point.y - press.y) < LOOK.dragThreshold &&
                this.hitArea.contains(point.x, point.y, this.aim) && event.nativeEvent?.type !== "touchcancel";
            this.cancel();
            if (tap) {
                const { x, y } = rapidScreenDirection(layout, rapid.direction);
                const length = Math.hypot(x, y), ray = rapidProjection(layout, x / length, y / length);
                this.game.firePatrolRapid(ray.direction, ray.origin, ray.muzzleDistance);
            }
            event.stopPropagation();
            return;
        }
        this.move(event);
        const at = this.landingTarget(), angle = this.angle;
        this.cancel();
        if (at) this.game.throwPatrol(at, angle);
    }
    private dragEnd(event: Laya.Event) {
        if (event.touchId !== this.press?.id) return;
        if (this.battle?.patrol?.rapid) this.cancel();
        else this.up(event);
    }
    private landingTarget(): RoadPoint | null {
        if (!this.preview) return null;
        const map = PATROL.spin.map;
        const point = unprojectBattlePoint(this.layout!, this.preview);
        return { x: Math.max(0, Math.min(map.width, point.x)), y: Math.max(map.top, Math.min(map.bottom, point.y)) };
    }
    get aimHorizontal() { return this.preview?.ux; }
    get orbitAngle() { return this.preview ? this.angle : null; }

    dispose() { this.cancel(); this.aim.destroy(true); this.dust.back.destroy(); }

    cancel() {
        if (!this.press) return;
        Laya.InputManager.cancelClick(this.press.id);
        this.press = this.preview = null;
        this.mudAim.visible = false;
        if (this.rapidAim) this.game.stopPatrolRapid();
        this.rapidAim = null;
        this.game.setPatrolAiming(false);
        this.capture.removeSelf();
        this.touchSurface?.removeEventListener("touchcancel", this.onTouchCancel);
        this.touchSurface = null;
    }

    private placeRapidHitRegion(layout: GameLayout) {
        const origin = PATROL.rapid.origin;
        const roofY = layout.gateY - RAPID_ROOF_LIFT, frontTop = Math.max(layout.mapTop, roofY - LOOK.rapidAbove);
        this.touchRegion.setTo(origin.x - LOOK.rapidHalfWidth, frontTop, LOOK.rapidHalfWidth * 2, roofY - frontTop);
        this.rapidRearRegion.setTo(0, roofY, PATROL.spin.map.width, layout.safeBottom - roofY);
    }

    private overTacticButton(x: number, y: number) {
        // 冷却中的战技也要预留。共用底栏实际排列，避免禁用按钮透给后方的机关枪。
        const row = HUD.night.rows[(this.battle?.tactics.length ?? 0) - 1];
        if (!row) return false;
        const top = this.layout!.footerTop + row.y;
        return y >= top && y <= top + row.size && row.centers.some(center => Math.abs(x - center) <= row.size / 2);
    }

    private placeHitRegion(layout: GameLayout, actors: readonly { at: RoadPoint }[], waitingSpread: number) {
        const [first, second] = actors;
        const a = patrolGroundPosition(layout, first.at, this.booth, waitingSpread);
        const b = second ? patrolGroundPosition(layout, second.at, this.booth, waitingSpread) : a;
        const left = Math.min(a.x, b.x), right = Math.max(a.x, b.x);
        const top = Math.min(a.y, b.y), bottom = Math.max(a.y, b.y);
        this.touchRegion.setTo(left - LOOK.hitPaddingX, top - LOOK.hitAbove,
            right - left + 2 * LOOK.hitPaddingX, bottom - top + LOOK.hitAbove + LOOK.hitBelow);
    }

    update(layout: GameLayout, battle: BattleSimulation | null, events: CombatFeedback[], time: number, blocked: boolean, booth?: RoadPoint) {
        this.layout = layout;
        this.booth = booth;
        const root = this.world.parent as Laya.Sprite | null;
        // 引擎按子节点顺序选触摸目标，zIndex 只改变绘制。机关枪层放在地图与 HUD 之间。
        if (root && (this.aim.parent === this.world || this.battle !== battle)) {
            if (battle?.patrol?.rapid) root.addChildAt(this.aim, root.getChildIndex(this.world) + 1);
            else root.addChild(this.aim);
        }
        if (battle !== this.battle) {
            this.battle = battle; this.impact = null; this.cancel();
            this.mudRing.texture = this.swirl.texture = this.sketchArrow.texture = null;
            this.rapidWordMagazine = -1;
            for (const word of this.rapidWords) word.node.visible = false;
        }
        for (const event of events) {
            if (event.type === "patrol" && battle?.patrol?.rapid && this.art.ready("night")) {
                const magazine = Math.floor(event.index / battle.patrol.rapid.capacity);
                if (magazine <= this.rapidWordMagazine) continue;
                this.rapidWordMagazine = magazine;
                let word = this.rapidWords.find(entry => !entry.node.visible);
                if (!word) {
                    const node = this.aim.addChild(new Laya.Sprite());
                    node.name = "PatrolRapidHitWord";
                    node.mouseEnabled = false;
                    this.art.applyFrame(node, "fx_patrol_uh", LOOK.wordWidth);
                    word = { node, at: event.at, started: time, side: 1 };
                    this.rapidWords.push(word);
                }
                word.at = event.at; word.started = time;
                word.side = event.index % 2 ? -1 : 1;
                word.node.visible = true;
            }
            if (event.type !== "patrolLanding") continue;
            // 追帧时同批可含不同战斗步。命中取这次旋甩的实际结算，怪物此时可能已经被击飞或移除。
            const hit = events.some(other => other.type === "patrol" && other.tick === event.tick && other.index === event.actor);
            this.impact = { at: event.at, actor: event.actor, radius: event.radius, started: time, hit };
        }
        const spin = battle?.patrol?.spin, rapid = battle?.patrol?.rapid;
        const obscured = battle && !battle.outcome && battle.stumpMud?.at(battle.tick - 1);
        // 泥圈与虚线从 HUD 下方经过，弱拉时不遮耐久。起手热区和持续拖拽仍由原节点捕获。
        this.aim.zIndex = rapid || obscured ? 2 : spin?.countdownEntry ? 2.75 : 4;
        const enabled = !blocked && (rapid ? this.game.patrolRapidReady : this.game.patrolDragReady);
        if (rapid && enabled) this.placeRapidHitRegion(layout);
        if (!enabled || (this.press && !this.game.patrolAiming)) this.cancel();
        this.aim.mouseEnabled = enabled || !!this.press;
        if (this.press && this.capture.parent) {
            const root = this.capture.parent as Laya.Sprite;
            this.capture.size(root.width, root.height);
        }
        const g = this.aim.graphics;
        g.clear();
        if (this.word) this.word.visible = false;
        for (const word of this.rapidWords) {
            if (!word.node.visible) continue;
            const t = bound((time - word.started) / .36), node = word.node;
            if (t >= 1) { node.visible = false; continue; }
            const scale = (.7 + .45 * Math.sin(Math.PI / 2 * bound(t / .22)) - .15 * bound((t - .22) / .3)) * LOOK.hitWordScale;
            node.scale(scale, scale);
            node.alpha = 1 - bound((t - .46) / .54);
            const w = node.width * scale / 2, h = node.height * scale / 2;
            node.pos(Math.max(w, Math.min(PATROL.spin.map.width - w, battleScreenX(layout, word.at.x, word.at.y) + word.side * (18 + 12 * t))),
                Math.max(layout.mapTop + h, Math.min(layout.footerTop - h, layout.worldY(word.at.y) - 22 - 26 * t)));
        }
        this.mudAim.visible = !!(enabled && spin && this.preview);
        if ((enabled || this.press) && spin) {
            const center = projectBattlePoint(layout, spin.center), { y } = center, radius = PATROL.spin.shoulder;
            this.placeHitRegion(layout, spin.actors,
                spin.countdownEntry && !spin.solo ? PATROL_WAITING_SPREAD : 0);
            if (this.preview) {
                const { power, ux, uy } = this.preview;
                this.angle -= (battle!.tick - this.orbitStarted) * (.23 + power * .24);
                this.orbitStarted = battle!.tick;
                // 泥圈原稿为 296 方画布，笔迹中线半径 114。只按命中半径缩放，不跟随怪物透视。
                const at = projectBattlePoint(layout, this.landingTarget()!);
                const top = layout.mapTop, ringY = at.y - top;
                this.mudAim.pos(0, top);
                this.mudClip.setTo(0, 0, PATROL.spin.map.width, layout.footerTop - top);
                this.mudAim.scrollRect = this.mudClip;
                if (!this.mudRing.texture) {
                    this.art.applyFrame(this.mudRing, "fx_spin_mud_ring", spin.radius * 296 / 114);
                    this.art.applyFrame(this.swirl, "fx_spin_mud_swirl", 48);
                    this.art.applyFrame(this.sketchArrow, "fx_spin_mud_arrow", 34);
                }
                // 读取双人旋转角，外圈慢转，中心转得更快。两者均不改变松手时的抛射角。
                const turn = this.angle * .12;
                this.mudRing.pos(at.x, ringY).rotation = turn * 180 / Math.PI;
                this.swirl.pos(at.x, ringY).rotation = this.mudRing.rotation * 2.5;
                // 箭头沿人物外缘指向落点。向上留出后排头顶，反向瞄准时让出脚下的文字。
                const reach = 130 + power * 2;
                this.sketchArrow.pos(center.x + ux * reach, y - top - 4 + uy * (uy < 0 ? reach : 10));
                this.sketchArrow.rotation = (Math.atan2(uy, ux) - .06) * 180 / Math.PI + 90;
                const ink = this.mudAim.graphics;
                ink.clear();
                // 粉笔短划留出城门耐久和落点范围。笔触偏移固定，拖动时不闪烁。
                const stop = Math.hypot(at.x - center.x, at.y - y) - spin.radius - 30;
                for (let d = 160; d < stop; d += 32) {
                    const py = y - 4 + uy * d;
                    if (Math.abs(py - layout.gateY + 34) < 83) continue;
                    const px = center.x + ux * d + 2 * Math.sin(d), lineY = py - top;
                    ink.drawLine(px - 6 * ux, lineY - 6 * uy, px + 6 * ux, lineY + 6 * uy, "rgba(117,62,24,.65)", 6);
                    ink.drawLine(px - 6 * ux, lineY - 6 * uy, px + 6 * ux, lineY + 6 * uy, "#fff3c3", 3.5);
                }
                // 两撮泥点错开甩出，随距离缩小。只消费表现角度，不占用战斗随机数。
                for (const angle of [turn, turn - 2.5]) {
                    const t = -angle % 1;
                    const distance = spin.radius * (1.06 + .33 * t);
                    const dx = at.x + distance * Math.cos(angle), dy = ringY + distance * Math.sin(angle);
                    ink.drawCircle(dx, dy, 4 * (1 - t), "#a75327", "#763816", 1 - t);
                    ink.drawCircle(dx - 6, dy - 5, 2.5 * (1 - t), "#ce7937");
                }
                // 两侧短笔触跟随旋转快慢，避开中间的鞋底与发射箭头。
                for (const side of [-1, 1]) {
                    const x = center.x + side * (radius + 35 + 4 * Math.sin(this.angle * 2));
                    g.drawLine(x, y - 8, x + side * 14, y - 13, "#fff2b7", 4);
                    g.drawLine(x, y + 1, x + side * 9, y + 2, "#ffdc79", 3);
                }
            } else if (spin.ready && !spin.countdownEntry) {
                g.drawEllipse(center.x, y + 3, radius + 20, 15, "rgba(255,196,112,.12)", "#ffd593", 2.5);
            }
        }
        const selected = spin?.destination;
        if (spin && selected) {
            const flight = spin.flightProgress(battle!.tick);
            for (let i = 1; i <= 6; i++) {
                const progress = flight - i * .045;
                if (progress <= 0) continue;
                const point = patrolArc(spin.aimOrigin, selected, progress);
                const at = projectBattlePoint(layout, point);
                g.drawCircle(at.x, at.y - point.lift - 13, (5 - i * .55) * battleActorScale(layout, point.y),
                    `rgba(255,210,171,${1 - i * .12})`);
            }
        }
        this.dust.clear();
        if (!this.impact) return;
        const age = time - this.impact.started;
        if (age >= LOOK.cueSeconds) { this.impact = null; return; }
        const t = bound(age / LOOK.cueSeconds), { at, hit, radius } = this.impact;
        const wave = 1 - (1 - t) ** 3;
        if (hit) {
            this.dust.draw(layout, at, t, radius, true);
        } else {
            g.save();
            g.clipRect(0, layout.mapTop, PATROL.spin.map.width, layout.footerTop - layout.mapTop);
            g.alpha(1 - t);
            drawBattleCircle(g, layout, at, radius * (.12 + .56 * wave), null, "#eabfa4", 3);
            for (let i = 0; i < LOOK.dustCount; i++) {
                const a = (i + .5) * Math.PI * 2 / LOOK.dustCount;
                const d = radius * (.14 + .40 * wave);
                const point = projectBattlePoint(layout, { x: at.x + Math.cos(a) * d, y: at.y + Math.sin(a) * d });
                const x = point.x, y = point.y - Math.sin(Math.PI * t) * (6 + i % 3 * 4);
                g.drawEllipse(x, y, 2 + (1 - t) * 5, 2 + (1 - t) * 3, i % 2 ? "#f7cb9a" : "#ddacbc", null, 0);
            }
            g.restore();
        }
        if (!this.art.ready("night")) return;
        if (!this.word) {
            this.word = this.aim.addChild(new Laya.Sprite());
            this.word.name = "PatrolBang";
            this.word.mouseEnabled = false;
        }
        if (!this.word.texture) this.art.applyFrame(this.word, "fx_patrol_bang", LOOK.wordWidth);
        const scale = (.7 + .45 * Math.sin(Math.PI / 2 * bound(t / .22)) - .15 * bound((t - .22) / .30)) * (hit ? LOOK.hitWordScale : .76);
        this.word.visible = true;
        this.word.scale(scale, scale);
        this.word.alpha = hit ? 1 - bound((t - .32) / .38) : 1 - bound((t - .62) / .31);
        const halfWidth = this.word.width * scale / 2, halfHeight = this.word.height * scale / 2;
        this.word.pos(Math.min(PATROL.spin.map.width - halfWidth, Math.max(halfWidth, battleScreenX(layout, at.x, at.y) + (hit ? 39 : 9))),
            Math.min(layout.footerTop - halfHeight, Math.max(layout.mapTop + halfHeight, layout.worldY(at.y) - (hit ? 100 : 72) - 28 * t)));
    }
}
