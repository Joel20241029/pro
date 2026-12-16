import { AIRDROP as C, AIRDROP_V1 } from "../config/AirdropConfig";
import { RULE } from "../config/RuleConfig";
import { appearanceSeed } from "./EnemySeed";
import type { GameState } from "./GameState";
import { BASE_HERO_COMBAT, type HeroAttackBoost } from "./HeroDance";
import { SeededRandom } from "./SeededRandom";

/** 一场战斗一个独立时间轴。开箱与否不影响下次投放，重来从相同战前种子开始。 */
export class Airdrop {
    private readonly rng: SeededRandom;
    readonly hz: number;
    readonly timing: typeof C | typeof AIRDROP_V1;
    private next: number;
    start = -Infinity;
    collected = -Infinity;
    activeFrom = -Infinity;
    until = -Infinity;
    fromRight = false;
    supply?: typeof C.supplies[number];

    // 金伞晚领时，下一位投放员可能已入场。上一箱的强化持续到原定结束时刻。
    effect?: typeof C.supplies[number];

    constructor(state: GameState, pace: number) {
        this.timing = state.night!.airdropRule === AIRDROP_V1.rule ? AIRDROP_V1 : C;
        this.hz = pace / RULE.step;
        this.next = Math.round(C.first * this.hz);
        this.rng = new SeededRandom(appearanceSeed(C.seedDomain, state.rng.world, state.run, state.day));
    }

    advance(tick: number) {
        if (tick < this.next) return;
        this.start = tick;
        this.collected = -Infinity;
        this.fromRight = this.rng.range(2) === 1;
        let roll = this.rng.range(100);
        this.supply = C.supplies.find(item => (roll -= item.weight) < 0);
        this.next = tick + Math.round((C.gapMin + this.rng.range(C.gapMax - C.gapMin + 1)) * this.hz);
    }

    fallTime(tick: number) { return (tick - this.start) / this.hz - C.carry; }

    canCollect(tick: number) {
        const falling = this.fallTime(tick);
        return !!this.supply && this.collected < this.start && falling >= 0 && falling < C.fall;
    }

    collect(tick: number) {
        if (!this.canCollect(tick)) return false;
        this.collected = tick;
        this.effect = this.supply;
        this.activeFrom = tick + Math.round((this.timing.open + this.timing.flight) * this.hz);
        this.until = this.activeFrom + Math.round(this.supply!.seconds * this.hz);
        return true;
    }

    active(tick: number) { return tick >= this.activeFrom && tick < this.until; }

    /** 起手时取当时的加成。韩达分身只取空投，不继承本体的舞蹈、图腾和光环。 */
    at(tick: number, base: HeroAttackBoost = BASE_HERO_COMBAT): HeroAttackBoost {
        if (!this.active(tick)) return base;
        const drop = this.effect!;
        return { ...base, airdrop: drop, attackSpeed: base.attackSpeed * (100 + drop.speed) / 100 };
    }
}
