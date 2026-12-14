import { XUYONG_EXPRESS as EVENT } from "../config/XuyongExpressConfig";
import { enemyPoint, type RoadPoint } from "./BattleRoad";
import type { CombatFeedback } from "./BattleSimulation";
import { defeatedEnemies } from "./DailyTaskCombat";
import { appearanceSeed } from "./EnemySeed";
import type { GameState } from "./GameState";
import { SeededRandom } from "./SeededRandom";

export interface ExpressDrop { seq: number; at: RoadPoint; }

/** 餐盒自动收集，掉落只属于当前战斗实例，赢下这一波才与收益一起提交。 */
export class XuyongExpressDrops {
    readonly drops = new Map<number, ExpressDrop>();
    private readonly seen = new Set<number>();
    private readonly seed: number;

    constructor(state: GameState) {
        this.seed = appearanceSeed(EVENT.seedDomain, state.rng.world, state.run, state.day);
    }

    observe(events: readonly CombatFeedback[]) {
        for (const event of events) for (const enemy of defeatedEnemies(event)) {
            if (this.seen.has(enemy.seq)) continue;
            this.seen.add(enemy.seq);
            const random = new SeededRandom(appearanceSeed(EVENT.seedDomain, this.seed, enemy.seq));
            if (random.range(100) < EVENT.killDropPercent) {
                this.drops.set(enemy.seq, { seq: enemy.seq, at: enemyPoint(enemy) });
            }
        }
    }
}
