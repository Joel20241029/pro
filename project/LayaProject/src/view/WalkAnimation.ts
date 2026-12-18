import { displayedHeroDistance } from "../game/HeroWalkStep";
import type { RoadPoint } from "../game/BattleRoad";
import { HERO_WALK_CYCLE_DISTANCE } from "./config/WorldArtConfig";
import { SpriteFrames } from "./SpriteFrames";
import type { WalkDirection } from "./WalkDirection";

type MappedWalker = {
    x: number; y: number; direction: WalkDirection; walking: boolean;
    travel?: { distance: number; cycleDistance: number };
};

/** 带表现时钟的角色停步时短暂停在过脚姿势，不改变移动或攻击计时。 */
const WALK_SETTLE_SECONDS = .10;

/** 沿用英雄逐步位移校验的地图距离精度。连续累加 2.1 后可能略低于整格边界，只在取帧时补偿。 */
const TRAVEL_TOLERANCE = 1e-8;

/** 守夜读取角色实际走过的路程，不把投影、传送或重绘当成走路。巡村也用实际里程，停靠和绕行不按钟表空走。 */
export function heroWalkTravel(actor: { readonly walkDistance: number; position: RoadPoint } | null | undefined,
    stroll?: { readonly walkDistance: number }) {
    const distance = actor ? displayedHeroDistance(actor) : stroll?.walkDistance;
    return distance === undefined ? undefined : { distance, cycleDistance: HERO_WALK_CYCLE_DISTANCE };
}

/** 车轮按里程逐格滚动，静止和暂停时保留当前帧。 */
export function heroWheelFrame(distance: number, frames: number) {
    return Math.floor((distance + TRAVEL_TOLERANCE) / HERO_WALK_CYCLE_DISTANCE * frames) % frames;
}

/** 显式路程优先于巡村时钟。未设置两者的行人沿用素材步幅。 */
export class WalkAnimation {
    private walkers = new Map<string, MappedWalker & { phase: number; space: object; clock?: number; stoppedAt?: number }>();
    constructor(private art: SpriteFrames, private readonly cycleSeconds?: number) {}

    frameAt(id: string, at: MappedWalker, clipId: string, displayWidth: number, space: object, heroClock?: number) {
        const clip = this.art.animation(clipId);
        if (!(clip.stridePixels > 0)) throw new Error("行走动画缺少完整周期步幅：" + clipId);
        const stride = at.travel?.cycleDistance ?? clip.stridePixels / clip.canvas.w * displayWidth;
        const previous = this.walkers.get(id);
        const vertical = at.direction === "UP" || at.direction === "DOWN";
        const axis = vertical ? "y" : "x";
        const sign = at.direction === "UP" || at.direction === "LEFT" ? -1 : 1;
        let moved = 0;
        if (at.travel && previous?.travel)
            moved = Math.max(0, at.travel.distance - previous.travel.distance);
        else if (!at.travel && !previous?.travel && at.walking && previous?.walking && previous.space === space)
            moved = sign * (at[axis] - previous[axis]);
        const count = clip.frameIds.length;
        const lastPhase = previous?.phase ?? 0;
        const passingPhase = lastPhase < .5 ? .25 : .75;
        const stoppedAt = !at.walking && heroClock !== undefined && previous?.space === space
            ? previous.walking ? heroClock : previous.stoppedAt : undefined;
        const leavingRest = at.walking && heroClock !== undefined && !previous?.walking;
        const advance = at.travel || this.cycleSeconds === undefined ? moved / stride :
            at.walking && previous?.walking && previous.space === space && heroClock !== undefined && previous.clock !== undefined
                ? Math.max(0, heroClock - previous.clock) / this.cycleSeconds : 0;
        const phase = ((((leavingRest ? passingPhase : lastPhase) + advance) % 1) + 1) % 1;
        this.walkers.set(id, { ...at, phase, space, clock: heroClock, stoppedAt });
        if (!at.walking) {
            if (stoppedAt !== undefined && heroClock! - stoppedAt < WALK_SETTLE_SECONDS) {
                const settlePhase = at.travel ? (phase < .5 ? .25 : .75) : passingPhase;
                return clip.frameIds[Math.round(settlePhase * count) % count];
            }
            return clip.restFrame;
        }
        const epsilon = at.travel ? TRAVEL_TOLERANCE / stride : 0;
        const sample = Math.round((phase + epsilon) * count);
        return clip.frameIds[sample % count];
    }

    reset() {
        this.walkers.clear();
    }
}
