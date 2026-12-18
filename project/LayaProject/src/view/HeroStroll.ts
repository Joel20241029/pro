import { GARDEN, MOTION as VILLAGE, VILLAGE_GATE } from "./config/VillageSceneConfig";
import type { GameLayout } from "./GameLayout";
import type { GroundPoint, VillageNavigation } from "./VillageScene";
import { WalkDirection, walkDirection } from "./WalkDirection";

/** 白天人物沿现有村庄障碍图走动。逻辑像素与表现秒独立于存档和夜战。 */
const MOTION = { speed: 42, idleSeconds: 2.3 } as const;

/** 院内采用分行错开的足点。即使全员在场，也只在城墙内的石径两侧停靠。
 * 坐标沿用 720 村庄参考画布。只在到达和变更站点时比较距离，不参与战斗或存档。 */
const LAWN = [
    [266,872], [328,872], [390,872], [452,872],
    [255,920], [316,920], [377,920], [438,920], [499,920],
    [185,963], [247,963], [309,963], [371,963], [433,963], [495,963],
    [202,1009], [262,1009], [322,1009], [382,1009], [442,1009], [502,1009]
] as const;

export class HeroStroll {
    private stop: GroundPoint | null = null;
    private at: GroundPoint | null = null;
    private nextStop = 1;
    private path: GroundPoint[] = [];
    direction: WalkDirection = "DOWN";
    walkDistance = 0;
    private pause: number = MOTION.idleSeconds;

    constructor(private readonly points: readonly GroundPoint[]) {}

    get standing() { return this.pause > 0; }
    get walking() { return this.path.length > 0; }

    position(layout: GameLayout) {
        return this.at ?? { x: this.points[0].x, y: layout.worldY(this.points[0].y) };
    }

    /** 为在场英雄保留终点，路过的人只短时占用当前位置。偏好各自原来的活动区和邻近空位。 */
    settle(layout: GameLayout, navigation: VillageNavigation, group: HeroStroll[]) {
        if (this.at && (this.pause > 0 || this.walking)) return;
        const home = this.points[this.at ? this.nextStop : 0];
        let score = -Infinity;
        for (const [x, refY] of LAWN) {
            const y = layout.worldY(refY);
            const seat = { x, y };
            if (!navigation.walkable(seat)) continue;
            let gap = VILLAGE.standingGap * 1.25;
            const measure = (p: GroundPoint) => Math.hypot(p.x - x, (p.y - y) * 1.24);
            for (const other of group) {
                if (other === this || !other.at) continue;
                gap = Math.min(gap, measure(other.at));
                if (other.stop) gap = Math.min(gap, measure(other.stop));
            }
            gap = Math.min(gap, measure({x:GARDEN.scooter.x, y:layout.worldY(GARDEN.scooter.y)}) + 9);
            const trip = this.at ? measure(this.at) : 0;
            // 先看能否错开一张脸，再看走多远。鼓励换位，避免原地踏步。
            const rank = gap - Math.hypot(home.x - x, home.y - refY) * .038 -
                (this.at && trip < 45 ? 60 : trip * .046);
            if (rank > score) { this.stop = seat; score = rank; }
        }
        if (!this.at) {
            this.at = { ...this.stop! };
            this.pause += group.indexOf(this) * .37;
            this.faceGarden();
        }
    }

    private faceGarden() {
        const x = this.at!.x;
        this.direction = x < GARDEN.scooter.x ? "LEFT" : x > VILLAGE_GATE.x ? "RIGHT" : "DOWN";
    }

    reset() {
        this.at = this.stop = null;
        this.nextStop = 1;
        this.path = [];
        this.direction = "DOWN";
        this.walkDistance = 0;
        this.pause = MOTION.idleSeconds;
    }

    relayout(previous: GameLayout, next: GameLayout, navigation: VillageNavigation) {
        if (!this.at) return;
        this.stop = null;
        this.at = navigation.relocate({ x: this.at.x, y: next.worldY(previous.referenceY(this.at.y)) });
        this.path = [];
    }

    advance(delta: number, layout: GameLayout, navigation: VillageNavigation, group?: HeroStroll[]) {
        let at = this.at ??= this.position(layout);
        if (this.pause > 0) {
            this.pause = Math.max(0, this.pause - delta);
            return;
        }
        if (!this.path.length) {
            const goal = this.points[this.nextStop];
            const end = this.stop ?? { x: goal.x, y: layout.worldY(goal.y) };
            this.path = navigation.route(at, end);
            // 只在院内的直线行程加一个错身点。拐点两段均需通过原来的建筑占地检测。
            if (group && this.path.length === 1) {
                const vx = end.x - at.x, vy = end.y - at.y, span = Math.hypot(vx, vy);
                for (const other of group) {
                    if (other === this || !other.at || span < VILLAGE.standingGap) continue;
                    const t = ((other.at.x - at.x) * vx + (other.at.y - at.y) * vy) / (span * span);
                    if (t < .16 || t > .84 || Math.hypot(other.at.x - at.x - t * vx, other.at.y - at.y - t * vy) > 30) continue;
                    for (const side of [1, -1]) {
                        const mid = { x: other.at.x - vy / span * 40 * side, y: other.at.y + vx / span * 40 * side };
                        if (mid.y > layout.gateY + VILLAGE.yardClearance && mid.x >= GARDEN.pathLeft && mid.x <= GARDEN.pathRight &&
                            navigation.clear(at, mid) && navigation.clear(mid, end)) { this.path.unshift(mid); break; }
                    }
                    if (this.path.length > 1) break;
                }
            }
        }
        // 当前帧的剩余行程要跨过寻路拐点，只有走到最终停靠点才停下。
        let remaining = MOTION.speed * delta;
        while (remaining > 0 && this.path.length) {
            const goal = this.path[0], dx = goal.x - at.x, dy = goal.y - at.y;
            const distance = Math.hypot(dx, dy);
            if (distance > 0) this.direction = walkDirection(dx, dy, this.direction);
            this.walkDistance += Math.min(distance, remaining);
            if (distance > remaining) {
                at.x += dx * remaining / distance;
                at.y += dy * remaining / distance;
                return;
            }
            remaining -= distance;
            at = this.at = { ...this.path.shift()! };
            if (!this.path.length) {
                this.nextStop = (this.nextStop + 1) % this.points.length;
                if (this.stop) this.faceGarden();
                this.pause = MOTION.idleSeconds;
            }
        }
    }
}
