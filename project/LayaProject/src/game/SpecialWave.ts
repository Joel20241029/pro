import { SPECIAL as S, SPECIAL_IDS, SPECIAL_NIGHTS, SpecialPlan } from "../config/SpecialNightConfig";
import { BOSS_INTERVAL_NIGHTS, BOSS_ROTATION, EnemyKind, ENEMIES } from "../config/EnemyConfig";
import { NIGHT_PACE, RULE } from "../config/RuleConfig";
import { appearanceSeed } from "./EnemySeed";
import { SeededRandom } from "./SeededRandom";
import type { GameState, Wave } from "./GameState";
import type { waveDifficulty } from "./WaveDifficulty";

/** 已排好的今晚不变。若今晚是特殊场，间隔从今晚算起。 */
export function incenseDay(s: GameState) {
    const last = s.wave?.special ? s.day : s.lastSpecialDay;
    const first = Math.max(s.day + 1, S.first, last === undefined ? S.first : last + S.gap);
    return first % BOSS_INTERVAL_NIGHTS === 0 ? first + 1 : first;
}

export function incenseChoices(s: GameState) {
    const day = incenseDay(s);
    const pool = SPECIAL_IDS.filter(id => SPECIAL_NIGHTS[id].first <= day);
    const dice = new SeededRandom(appearanceSeed(S.incenseSeed, s.rng.world, s.run, s.day, day));
    return dice.choices(pool, S.incenseChoices);
}

export function drawSpecial(s: GameState): SpecialPlan | undefined {
    if (s.day < S.first || !(s.day % BOSS_INTERVAL_NIGHTS) ||
        s.lastSpecialDay !== undefined && s.day - s.lastSpecialDay < S.gap) return;
    const dice = new SeededRandom(appearanceSeed(S.seedDomain, s.rng.world, s.run, s.day));
    if (s.reservedSpecial && s.day >= SPECIAL_NIGHTS[s.reservedSpecial].first)
        return { rule: S.rule, id: s.reservedSpecial, seed: dice.next() };
    if (dice.range(100) >= S.chance) return;
    const pool = SPECIAL_IDS.filter(id => s.day >= SPECIAL_NIGHTS[id].first);
    let ticket = dice.range(pool.reduce((sum, id) => sum + SPECIAL_NIGHTS[id].weight, 0));
    for (const id of pool) {
        ticket -= SPECIAL_NIGHTS[id].weight;
        if (ticket < 0) return { rule: S.rule, id, seed: dice.next() };
    }
    throw Error("特殊守村权重无效");
}

/** 候场序号从零开始。逃跑者、金袋和银袋优先级互斥，结算分母与出场标记共用。 */
export const bagType = (seq: number) => (seq + 1) % S.rich.runner === 0 ? 3 :
    (seq + 1) % S.rich.gold === 0 ? 2 : (seq + 1) % S.rich.silver === 0 ? 1 : 0;
export const specialTicks = (seconds: number) => Math.round(seconds * NIGHT_PACE.normal / RULE.step);
const ordinary: EnemyKind[] = ["enemy_raider", "enemy_runner", "enemy_raider", "enemy_armored", "enemy_boar", "enemy_disruptor"];
// 每组先放轻怪，随后冲锋。交替放田螺与第二只撞头芋，给阻挡和追尾留出机会。
const pins: EnemyKind[] = ["enemy_raider","enemy_raider","enemy_raider","enemy_runner","enemy_raider",
    "enemy_raider","enemy_raider","enemy_raider","enemy_raider","enemy_raider","enemy_boar","enemy_boar"];

/** 只生成首批真实进场单位，分裂子代与巨怪吐出的小怪在战斗中按击杀/血线生成。
 * 用同一函数复核读档，不放宽普通波的数量或出现时间上限。 */
export function specialEntries(day: number, plan: SpecialPlan, difficulty: ReturnType<typeof waveDifficulty>): Wave["entries"] {
    const { id, seed } = plan, { count, spawnTicks } = difficulty;
    const duration = id === "HOLD" ? specialTicks(S.survival) : spawnTicks;
    const entries: Wave["entries"] = [];
    const rng = new SeededRandom(seed);
    const add = (kind: EnemyKind, tick: number) => entries.push({ kind, tick: Math.floor(tick), appearanceSeed: rng.next() });
    const total = id === "MIGRATION" ? Math.round(count * S.migration.count) :
        id === "SPLIT" ? Math.ceil(count / S.split.family) : id === "TOUR" ? Math.round(count * S.tour.count) :
        id === "TWINS" ? Math.round(count * S.twins.escort) :
        id === "HOLD" ? Math.min(count, Math.round(S.survival * S.hold.countPerSecond)) : count;
    if (id === "GIANT") {
        add("enemy_raider", 0);
        return entries;
    }
    if (id === "TWINS") {
        const seen = BOSS_ROTATION.slice(0, Math.floor((day - 1) / BOSS_INTERVAL_NIGHTS));
        const [first, second] = rng.choices(seen, 2);
        add(first, specialTicks(S.twins.headStart));
        add(second, specialTicks(S.twins.headStart + S.twins.between));
    }
    const groups = Math.ceil(total / S.race.pack);
    for (let i = 0; i < total; i++) {
        const t = i / total, tick = duration * t;
        switch (id) {
            case "MIGRATION": {
                // 前五拨各留空档，最后一拨聚集约四分之一的队伍。
                const pack = Math.min(S.migration.packs - 1, Math.floor(t * (S.migration.packs + 1)));
                const within = (t * (S.migration.packs + 1) - pack) / (pack === S.migration.packs - 1 ? 2 : 1);
                add("enemy_raider", duration * (pack + .62 * within) / S.migration.packs); break;
            }
            case "RACE": {
                const lead = specialTicks(S.race.lead);
                add("enemy_runner", lead + (duration - lead) * Math.floor(i * groups / total) / (groups - 1)); break;
            }
            case "SPLIT": case "RICH": add("enemy_raider", tick); break;
            case "BOWLING": {
                const slot = i % S.bowling.pack, row = Math.floor(i / S.bowling.pack);
                const kind = slot === 0 && row % 3 === 1 ? "enemy_armored" :
                    slot === S.bowling.pack - 2 && row % 3 !== 2 ? "enemy_raider" : pins[slot];
                const step = Math.min(duration / total, specialTicks(S.bowling.spreadSeconds) / S.bowling.pack);
                add(kind, duration * row * S.bowling.pack / total + slot * step); break;
            }
            case "TOUR": add("enemy_armored", tick); break;
            case "HOLD": {
                const stage = Math.floor(t * S.survival / S.stage);
                const countKinds = [1, 3, 5, ordinary.length][stage];
                add(ordinary[i % countKinds], tick); break;
            }
            case "LIGHTS": case "TWINS": add(ordinary[rng.range(ordinary.length)], tick); break;
        }
    }
    if (id === "TWINS") entries.sort((a,b) => a.tick - b.tick);
    return entries;
}

export function specialWave(day: number, special: SpecialPlan, difficulty: ReturnType<typeof waveDifficulty>) {
    const entries = specialEntries(day, special, difficulty);
    return { special, entries, affix: "NONE" as const, budget: entries.reduce((sum,e) => sum + ENEMIES[e.kind].cost, 0) };
}
