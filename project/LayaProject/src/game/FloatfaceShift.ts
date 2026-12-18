import { FLOATFACE_BOSS } from "../config/EnemyConfig";
import { HERO } from "../config/HeroConfig";
import { RULE } from "../config/RuleConfig";
import type { BattleRoad, RoadPoint } from "./BattleRoad";
import type { Enemy } from "./BattleSimulation";
import { appearanceSeed } from "./EnemySeed";
import type { HeroChoice } from "./GameState";
import type { HeroFieldDirector } from "./HeroFieldDirector";
import { SeededRandom } from "./SeededRandom";

export type FloatfaceCast = { nextAt: number; round: number; elapsed?: number; target?: HeroChoice; stoppedThrough?: number };
type Relocation = { hero: HeroChoice; origin: RoadPoint; target: RoadPoint; home: boolean;
    start: number; land: number; end: number };
const C = FLOATFACE_BOSS;

/** 点名和地面传送共享固定战斗步。已出手的传送独立于施法首领。 */
export class FloatfaceShift {
    readonly poseEnds: readonly number[];
    readonly vanishEnds: readonly number[];
    readonly arriveEnds: readonly number[];
    private readonly first: number;
    private readonly interval: number;
    private readonly release: number;
    private readonly home: RoadPoint;
    private warning?: { caster: number; hero: HeroChoice };
    private move?: Relocation;

    constructor(pace: number, private readonly seed: number, road: BattleRoad) {
        const ticks = (seconds: number) => Math.round(seconds * pace / RULE.step);
        const ends = (seconds: readonly number[]) => {
            let total = 0;
            return seconds.map(duration => ticks(total += duration));
        };
        this.poseEnds = ends(C.poseSeconds);
        this.vanishEnds = ends(C.vanishFrames);
        this.arriveEnds = ends(C.arriveFrames);
        this.first = ticks(C.firstMark);
        this.interval = ticks(C.interval);
        this.release = this.poseEnds[C.releaseFrame - 1];
        this.home = { x: road.pointAt(road.length).x, y: HERO.gateY + C.homeDepth };
    }

    bossAt(tick: number): FloatfaceCast { return { nextAt: tick + this.first, round: 0 }; }

    dismissHero(id: HeroChoice) {
        if (this.move?.hero === id) this.move = undefined;
        if (this.warning?.hero === id) this.warning = undefined;
    }
    get marked() { return this.warning?.hero; }
    get effect() { return this.move; }
    holds(id: HeroChoice, tick: number) {
        return this.move?.hero === id && tick >= this.move.start && tick < this.move.land;
    }

    advance(tick: number, director: HeroFieldDirector | null, enemies: readonly Enemy[]) {
        if (this.warning && !enemies.some(e => e.seq === this.warning!.caster && e.hp > 0)) this.warning = undefined;
        const move = this.move;
        if (move && tick === move.land) director?.relocate(move.hero, move.target, move.home);
        if (move && tick >= move.end) this.move = undefined;
    }

    step(enemy: Enemy, tick: number, stopped: boolean, director: HeroFieldDirector | null,
        active: readonly HeroChoice[], totem?: RoadPoint) {
        const cast = enemy.floatface!;
        if (cast.elapsed === undefined) {
            if (stopped || tick < cast.nextAt || !director || !active.length || this.move) return false;
            const rng = new SeededRandom(appearanceSeed(C.randomDomain, this.seed, enemy.appearanceSeed, cast.round));
            cast.target = active[rng.range(active.length)];
            cast.elapsed = 0;
            cast.nextAt = tick + this.interval;
            this.warning = { caster: enemy.seq, hero: cast.target };
        }
        const end = this.poseEnds[this.poseEnds.length - 1];
        if (cast.elapsed >= end) {
            delete cast.elapsed;
            delete cast.target;
            delete cast.stoppedThrough;
            cast.round++;
            return false;
        }
        cast.stoppedThrough = tick + end - cast.elapsed;
        if (stopped) {
            cast.nextAt++;
            return true;
        }
        if (cast.elapsed === this.release && cast.target !== undefined && director) {
            const hero = cast.target;
            const origin = director.activeFoot(hero);
            this.warning = undefined;
            if (origin) {
                const rng = new SeededRandom(appearanceSeed(C.randomDomain, this.seed, enemy.appearanceSeed, cast.round, this.release));
                const home = rng.range(100) < C.homeChance;
                const points = home ? [this.home] : director.relocationPoints(hero, origin, totem);
                if (points.length) {
                    const target = points[rng.range(points.length)];
                    const land = tick + this.vanishEnds[this.vanishEnds.length - 1];
                    this.move = { hero, origin, target, home, start: tick, land,
                        end: land + this.arriveEnds[this.arriveEnds.length - 1] };
                }
            }
        }
        cast.elapsed++;
        return true;
    }
}
