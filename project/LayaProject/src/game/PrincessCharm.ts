import { PRINCESS_BOSS } from "../config/EnemyConfig";
import { HERO_TEAM } from "../config/HeroTeamConfig";
import { RULE } from "../config/RuleConfig";
import { enemyPoint, type RoadPoint } from "./BattleRoad";
import type { Enemy } from "./BattleSimulation";
import { appearanceSeed } from "./EnemySeed";
import type { HeroChoice } from "./GameState";
import { SeededRandom } from "./SeededRandom";

export type PrincessCast = { nextAt: number; round: number; elapsed?: number; stoppedThrough?: number };
export type PrincessKiss = { hero: HeroChoice; origin: RoadPoint; start: number; landing: number };

/** Each cast uses its own deterministic random domain. A released kiss outlives the caster. */
export class PrincessCharm {
    readonly poseEnds: readonly number[];
    private readonly windup: number;
    private readonly flight: number;
    private readonly stagger: number;
    private readonly first: number;
    private readonly interval: number;
    private readonly hold: number;
    private pending: PrincessKiss[] = [];
    private readonly marked = new Map<HeroChoice, { hit: number; through: number }>();

    constructor(pace: number, private readonly worldSeed: number) {
        const ticks = (seconds: number) => Math.round(seconds * pace / RULE.step);
        const { poseSeconds, windup, flight, stagger, firstRelease, interval, hold } = PRINCESS_BOSS;
        let age = 0;
        this.poseEnds = poseSeconds.map(seconds => ticks(age += seconds));
        this.windup = ticks(windup);
        this.flight = ticks(flight);
        this.stagger = ticks(stagger);
        this.first = ticks(firstRelease);
        this.interval = ticks(interval);
        this.hold = ticks(hold);
    }

    dismissHero(id: HeroChoice) {
        this.marked.delete(id);
        this.pending = this.pending.filter(kiss => kiss.hero !== id);
    }
    get flights(): readonly PrincessKiss[] { return this.pending; }
    mark(hero: HeroChoice, tick: number) {
        const effect = this.marked.get(hero);
        return effect && tick < effect.through ? effect : undefined;
    }

    bossAt(tick: number): PrincessCast { return { nextAt: tick + this.first - this.windup, round: 0 }; }

    land(tick: number, active: readonly HeroChoice[]) {
        for (const [hero, effect] of this.marked)
            if (tick >= effect.through || !active.includes(hero)) this.marked.delete(hero);
        this.pending = this.pending.filter(kiss => {
            if (tick < kiss.landing) return true;
            if (active.includes(kiss.hero) && !this.mark(kiss.hero, tick))
                this.marked.set(kiss.hero, { hit: tick, through: tick + this.hold });
            return false;
        });
    }

    step(enemy: Enemy, tick: number, stopped: boolean, active: readonly HeroChoice[]) {
        const cast = enemy.princess!;
        if (cast.elapsed === undefined) {
            if (stopped || tick < cast.nextAt || !active.some(id => !this.mark(id, tick))) return false;
            cast.elapsed = 0;
            cast.nextAt = tick + this.interval;
        }
        const end = this.poseEnds[this.poseEnds.length - 1];
        if (cast.elapsed >= end) {
            delete cast.elapsed;
            delete cast.stoppedThrough;
            cast.round++;
            return false;
        }
        cast.stoppedThrough = tick + end - cast.elapsed;
        if (stopped) {
            cast.nextAt++;
            return true;
        }
        if (cast.elapsed === this.windup) {
            const candidates = active.filter(id => !this.mark(id, tick) && !this.pending.some(kiss => kiss.hero === id));
            if (candidates.length) {
                const rng = new SeededRandom(appearanceSeed(PRINCESS_BOSS.randomDomain, this.worldSeed, enemy.appearanceSeed, cast.round));
                const count = 1 + rng.range(Math.min(HERO_TEAM.limit, candidates.length));
                const origin = enemyPoint(enemy);
                for (const [index, hero] of rng.choices(candidates, count).entries()) {
                    this.pending.push({ hero, origin, start: tick, landing: tick + this.flight + index * this.stagger });
                }
            }
        }
        cast.elapsed++;
        return true;
    }
}
