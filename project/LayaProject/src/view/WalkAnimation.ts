import { SpriteFrames } from "./SpriteFrames";
import type { WalkDirection } from "./VillagerAppearance";

type MappedWalker = {
    x: number; y: number; direction: WalkDirection; walking: boolean;
    travel?: { distance: number; cycleDistance: number };
};

/** 带表现时钟的角色停步时短暂停在过脚姿势，不改变移动或攻击计时。 */
const WALK_SETTLE_SECONDS = .10;

/** 按路程选择整帧。英雄显式指定周期时，改用可暂停的表现时钟，避免侧向短步幅加快动画。 */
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
        const advance = this.cycleSeconds === undefined ? moved / stride :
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
        const sample = Math.round(phase * count);
        return clip.frameIds[sample % count];
    }

    retain(ids: ReadonlySet<string>) {
        for (const id of this.walkers.keys()) if (!ids.has(id)) this.walkers.delete(id);
    }

    reset() {
        this.walkers.clear();
    }
}
