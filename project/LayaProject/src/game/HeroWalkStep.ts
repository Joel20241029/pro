import type { BattleSimulation } from "./BattleSimulation";
import type { RoadPoint } from "./BattleRoad";

type Walker = { position: RoadPoint; walkDistance: number };
type Sample = { clock: HeroWalkStep; walker: Walker; x: number; y: number; distance: number };
/** 只登记演员持有的脚点，弹道、伤害、存档中的坐标副本不参与插值。 */
const samples = new WeakMap<RoadPoint, Sample>();

/** 常速每秒 48 个战斗步，地图每秒约 30 帧。保留最近一步的起点，让脚点和步态按同一时间显示。
 * 仅前台会话采样，战斗本身、预判和无尽断点仍只读整数步。 */
export class HeroWalkStep {
    phase = 0;

    capture(b: BattleSimulation) {
        this.phase = 0;
        const copy = b.sibeier?.copy?.actor;
        const twin = copy && ("owner" in copy ? copy.owner : "main" in copy ? copy.main : copy);
        for (const walker of [b.hero, b.songLei, b.delivery, b.zhao, b.ernan, b.zhaiyi, b.erbai, b.xuchao?.owner,
            b.xuchao?.summon, b.longlong, b.zhoubo, b.mingbo, b.erjie, b.maguocheng, b.caodazhuang, b.sibeier,
            b.handa?.main, b.mengzhaoyi, twin]) {
            if (!walker) continue;
            const foot = walker.position;
            const old = samples.get(foot);
            if (old) {
                old.x = foot.x;
                old.y = foot.y;
                old.distance = walker.walkDistance;
            } else samples.set(foot, { walker, clock: this, x: foot.x, y: foot.y, distance: walker.walkDistance });
        }
    }
}

function walkingStep(foot: RoadPoint) {
    const sample = samples.get(foot);
    if (!sample || sample.clock.phase >= 1) return;
    const distance = sample.walker.walkDistance - sample.distance;
    // 只平滑走路和车轮里程。传送、坐摔、出生换位没有对应的步幅，直接使用原有动作坐标。
    if (distance > 0 && Math.abs(distance - Math.hypot(foot.x - sample.x, foot.y - sample.y)) < 1e-8) return sample;
}

export function displayedHeroFoot(foot: RoadPoint): RoadPoint {
    const step = walkingStep(foot);
    if (!step) return foot;
    return { x: step.x + (foot.x - step.x) * step.clock.phase, y: step.y + (foot.y - step.y) * step.clock.phase };
}

export function displayedHeroDistance(actor: Walker) {
    const step = walkingStep(actor.position);
    return step ? step.distance + (actor.walkDistance - step.distance) * step.clock.phase : actor.walkDistance;
}
