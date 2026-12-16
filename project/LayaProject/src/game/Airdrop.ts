import { AIRDROP as C, AIRDROP_V1 } from "../config/AirdropConfig";
import { RULE } from "../config/RuleConfig";
import { appearanceSeed } from "./EnemySeed";
import type { GameState } from "./GameState";
import { BASE_HERO_COMBAT, type HeroAttackBoost } from "./HeroDance";
import { SeededRandom } from "./SeededRandom";

/** 免费投放与主动呼叫各一次，重来从战前快照恢复机会。 */
export class Airdrop {
    private readonly rng: SeededRandom;
    readonly hz: number;
    readonly timing: typeof C | typeof AIRDROP_V1;
    private readonly freeAt: number;
    private freeIssued = false;
    start = -Infinity;
    collected = -Infinity;
    activeFrom = -Infinity;
    until = -Infinity;
    fromRight = false;
    supply?: typeof C.supplies[number];

    // 免费也可能抽到金伞，不能从效果反推是否花费道具。
    effect?: typeof C.supplies[number];

    constructor(state: GameState, pace: number) {
        this.timing = state.night!.airdropRule === AIRDROP_V1.rule ? AIRDROP_V1 : C;
        this.hz = pace / RULE.step;
        this.freeAt = Math.round(C.first * this.hz);
        this.rng = new SeededRandom(appearanceSeed(C.seedDomain, state.rng.world, state.run, state.day));
    }

    /** 开箱到分光这段尚未生效，但仍占用投放位置，不能被另一箱覆盖。 */
    busy(tick: number) {
        if (!this.supply) return false;
        return this.collected >= this.start ? tick < this.until : this.fallTime(tick) < C.fall;
    }

    advance(tick: number) {
        if (this.freeIssued || tick < this.freeAt || this.busy(tick)) return;
        this.freeIssued = true;
        this.start = tick;
        this.collected = -Infinity;
        this.fromRight = this.rng.range(2) === 1;
        let roll = this.rng.range(100);
        this.supply = C.supplies.find(item => (roll -= item.weight) < 0);
    }

    callPager(tick: number) {
        if (this.busy(tick)) return false;
        // 同步到达免费时点时优先投免费箱；付费呼叫不抽取免费箱的方向或奖励随机数。
        if (!this.freeIssued && tick >= this.freeAt) return false;
        this.start = tick;
        this.collected = -Infinity;
        this.fromRight = false;
        this.supply = C.frenzy;
        return true;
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
