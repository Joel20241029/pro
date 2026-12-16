import type { VillagerMotion } from "./VillagerMotion";
import { GARDEN, MOTION as VILLAGE, VILLAGE_GATE } from "./config/VillageSceneConfig";
import type { GameLayout } from "./GameLayout";
import type { GroundPoint, VillageNavigation } from "./VillageScene";
import { WalkDirection, walkDirection } from "./VillagerAppearance";

/** 白天人物沿现有村庄障碍图走动。逻辑像素与表现秒独立于存档和夜战。 */
const MOTION = { speed: 42, idleSeconds: 2.3 } as const;

/** 院内采用分行错开的足点。门洞和厂门只供通行，满员时允许少数人在两侧路肩巡视。
 * 坐标沿用 720 村庄参考画布。只在到达和变更站点时比较距离，不参与战斗或存档。 */
const LAWN = [
    [173,989], [410,953], [258,872], [149,906], [399,1006], [257,953], [323,994],
    [315,921], [399,880], [193,952], [264,1009], [129,860], [392,918], [320,867],
    [165,934], [421,987], [276,918], [322,968], [208,1008], [227,868], [364,960],
    [273,414], [450,504], [266,637], [447,345], [459,670], [278,553]
] as const;

export class HeroStroll {
    private stop: GroundPoint | null = null;
    private at: GroundPoint | null = null;
    private outing: GroundPoint | null = null;
    private returning = false;
    private nextStop = 1;
    private path: GroundPoint[] = [];
    direction: WalkDirection = "DOWN";
    private pause: number = MOTION.idleSeconds;

    constructor(private readonly points: readonly GroundPoint[]) {}

    get standing() { return this.pause > 0; }
    get walking() { return this.path.length > 0; }

    position(layout: GameLayout) {
        return this.at ?? { x: this.points[0].x, y: layout.worldY(this.points[0].y) };
    }

    /** 为在场英雄保留终点，路过的人只短时占用当前位置。偏好各自原来的活动区和邻近空位。 */
    settle(layout: GameLayout, navigation: VillageNavigation, group: HeroStroll[], motion: VillagerMotion) {
        if (this.at && (this.pause > 0 || this.walking || this.outing)) return;
        const home = this.points[this.at ? this.nextStop : 0];
        const outside = this.at && this.at.y < layout.gateY && !this.returning;
        // 人多时把部分英雄分到不同路肩，院子里给居民和进出工人留出空间。
        const patrol = group.indexOf(this) % 3 === 2 && group.length > 4;
        let score = -Infinity;
        for (const [x, refY] of LAWN) {
            const y = layout.worldY(refY), road = y < layout.gateY;
            const seat = { x, y };
            if (!navigation.walkable(seat)) continue;
            let gap = VILLAGE.standingGap * 1.25;
            const measure = (p: GroundPoint) => Math.hypot(p.x - x, (p.y - y) * 1.24);
            for (const other of group) {
                if (other === this || !other.at) continue;
                gap = Math.min(gap, measure(other.at));
                if (other.stop) gap = Math.min(gap, measure(other.stop));
            }
            for (const p of motion.visiblePeople) {
                const resident = motion.get(p.id);
                if (!resident.insideFactory && !resident.insideTower)
                    gap = Math.min(gap, measure(resident), measure(motion.destination(p.id)));
            }
            if (!road) gap = Math.min(gap, measure({x:GARDEN.scooter.x, y:layout.worldY(GARDEN.scooter.y)}) + 9);
            const trip = this.at ? measure(this.at) : 0;
            // 先看能否错开一张脸，再看走多远。短途散步，尽量不反复挤过门洞。
            const rank = gap - Math.hypot(home.x - x, home.y - refY) * .038 -
                (this.at && trip < 45 ? 60 : trip * .046) - (road ? (patrol ? -58 : outside ? 0 : 50) : outside ? 19 : 0);
            if (rank > score) { this.stop = seat; score = rank; }
        }
        if (!this.at) {
            this.at = { ...this.stop! };
            this.pause += group.indexOf(this) * .37;
            this.faceGarden(layout);
        }
    }

    private faceGarden(layout: GameLayout) {
        const p = this.at!;
        if (p.y < layout.gateY) this.direction = p.x < VILLAGE_GATE.x ? "RIGHT" : "LEFT";
        else this.direction = p.x < GARDEN.scooter.x ? "LEFT" : p.x > VILLAGE_GATE.x ? "RIGHT" : "DOWN";
    }

    get onOuting() { return !!this.outing || this.returning; }

    visitRoad(goal: GroundPoint) {
        this.outing = goal;
        this.stop = null;
        this.path = [];
    }

    reset() {
        this.outing = null;
        this.returning = false;
        this.at = this.stop = null;
        this.nextStop = 1;
        this.path = [];
        this.direction = "DOWN";
        this.pause = MOTION.idleSeconds;
    }

    relayout(previous: GameLayout, next: GameLayout, navigation: VillageNavigation) {
        if (!this.at) return;
        this.stop = null;
        this.at = navigation.relocate({ x: this.at.x, y: next.worldY(previous.referenceY(this.at.y)) });
        this.path = [];
    }

    advance(delta: number, layout: GameLayout, navigation: VillageNavigation, group?: HeroStroll[]) {
        const at = this.at ??= this.position(layout);
        if (this.pause > 0) {
            this.pause = Math.max(0, this.pause - delta);
            return;
        }
        if (!this.path.length) {
            const goal = this.outing ?? this.points[this.nextStop];
            const end = this.stop ?? { x: goal.x, y: layout.worldY(goal.y) };
            this.path = navigation.route(at, end);
            // 只在院内的直线行程加一个错身点。拐点两段均需通过原来的建筑占地检测。
            if (group && at.y > layout.gateY && end.y > layout.gateY && this.path.length === 1) {
                const vx = end.x - at.x, vy = end.y - at.y, span = Math.hypot(vx, vy);
                for (const other of group) {
                    if (other === this || !other.at || span < VILLAGE.standingGap) continue;
                    const t = ((other.at.x - at.x) * vx + (other.at.y - at.y) * vy) / (span * span);
                    if (t < .16 || t > .84 || Math.hypot(other.at.x - at.x - t * vx, other.at.y - at.y - t * vy) > 30) continue;
                    for (const side of [1, -1]) {
                        const mid = { x: other.at.x - vy / span * 40 * side, y: other.at.y + vx / span * 40 * side };
                        if (mid.y > layout.gateY + VILLAGE.gateApproachDepth && mid.x >= 135 && mid.x <= 427 &&
                            navigation.clear(at, mid) && navigation.clear(mid, end)) { this.path.unshift(mid); break; }
                    }
                    if (this.path.length > 1) break;
                }
            }
        }
        const goal = this.path[0], dx = goal.x - at.x, dy = goal.y - at.y;
        const distance = Math.hypot(dx, dy), step = MOTION.speed * delta;
        this.direction = walkDirection(dx, dy, this.direction);
        if (distance <= step) {
            this.at = this.path.shift()!;
            if (!this.path.length) {
                this.returning = !!this.outing;
                if (this.outing) this.outing = null;
                else this.nextStop = (this.nextStop + 1) % this.points.length;
                if (this.stop) this.faceGarden(layout);
                this.pause = MOTION.idleSeconds;
            }
        } else {
            at.x += dx * step / distance;
            at.y += dy * step / distance;
        }
    }
}
