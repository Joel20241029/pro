import { drawSpecial, specialWave } from "./SpecialWave";
import { appearanceSeed, APPEARANCE_DOMAIN } from "./EnemySeed";
import { BOSS_INTERVAL_NIGHTS, BOSS_ROTATION, GOUBULI } from "../config/EnemyConfig";
import { PATROL } from "../config/PatrolConfig";
import { CURRENT_WAVE_RHYTHM, WAVE_PROGRESSION, WAVE, WaveRhythm } from "../config/DefenseConfig";
import { ENEMIES, EnemyKind } from "./GameConfig";
import { GameState, Wave } from "./GameState";
import { SeededRandom } from "./SeededRandom";
import { burstArrivalTick, waveArrivalTick, waveDifficulty } from "./WaveDifficulty";
/** 只有正式清晨排期参加特殊抽签。试战和定向跳波仍要得到指定的普通编队。 */
export function planVillageNight(s: GameState): Wave {
    const special = drawSpecial(s);
    if (special) special.ordinarySeed = s.rng.world;
    const normal = generateWave(s);
    return special ? { ...normal, ...specialWave(s.day, special, waveDifficulty(s.day, CURRENT_WAVE_RHYTHM)) } : normal;
}

export function generateWave(s: GameState, rhythm: WaveRhythm = CURRENT_WAVE_RHYTHM): Wave {
    const rng = new SeededRandom(s.rng.world);
    const difficulty = waveDifficulty(s.day, rhythm);
    const affix: Wave["affix"] = s.day < WAVE.affixStartDay ? "NONE" : WAVE.affixes[rng.range(WAVE.affixes.length)];
    const kinds: EnemyKind[] = [];
    const candidates = (Object.keys(ENEMIES) as EnemyKind[]).filter(k => !ENEMIES[k].boss && ENEMIES[k].weight > 0 && ENEMIES[k].unlock <= s.day);
    const weights = candidates.map(k => {
        const weightPercent = k === "enemy_raider" ? 100 : Math.min(100 + WAVE_PROGRESSION.eliteWeightBonusMax,
            WAVE_PROGRESSION.eliteFirstWeightPercent + difficulty.band * WAVE_PROGRESSION.eliteWeightPerBand);
        // 使用整数权重，保证种子在真机和回放中一致。
        return Math.floor(ENEMIES[k].weight * weightPercent);
    });
    const support = WAVE.density * (s.day >= PATROL.pressure.secondDay ? 2 : s.day >= PATROL.pressure.firstDay ? 1 : 0);
    const bossWave = s.day % BOSS_INTERVAL_NIGHTS === 0;
    const weightTotal = weights.reduce((a, b) => a + b, 0);
    while (kinds.length < difficulty.count - support - Number(bossWave)) {
        let r = rng.range(weightTotal), index = 0;
        while (r >= weights[index])
            r -= weights[index++];
        const k = candidates[index];
        kinds.push(k);
    }
    const pressure = WAVE.qualityPressure;
    const extra = WAVE.density * Math.min(pressure.max, Math.max(0, Math.floor((s.day - pressure.after) / pressure.step)));
    for (let i = 0; i < extra; i++)
        kinds[Math.floor((i + 1) * kinds.length / (extra + 1))] = pressure.kinds[i % pressure.kinds.length];
    for (let i = 0; i < support; i++)
        kinds.splice(Math.floor((i + 1) * kinds.length / (support + 1)), 0, PATROL.pressure.kinds[Math.floor(i / WAVE.density)]);
    if (bossWave) {
        const index = (s.day / BOSS_INTERVAL_NIGHTS - 1) % BOSS_ROTATION.length;
        kinds.splice(Math.floor(kinds.length / 2), 0, BOSS_ROTATION[index]);
    }
    // 每个时段只替换一只史莱姆，保留出场序号、波次预算和原有随机流。特殊场由 specialWave 单独排布。
    if (!bossWave && s.day >= GOUBULI.bands[0].from) {
        const band = [...GOUBULI.bands].reverse().find(b => s.day >= b.from)!;
        const roll = appearanceSeed(APPEARANCE_DOMAIN.goubuli, s.rng.world, s.day);
        const count = band.min + roll % (band.max - band.min + 1);
        for (let i = 0; i < count; ++i) {
            const center = kinds.length * (i + .5) / count;
            let slot = -1;
            for (let k = 0; k < kinds.length; ++k) {
                if (kinds[k] !== GOUBULI.base || Math.floor(k * count / kinds.length) !== i) continue;
                if (slot < 0 || Math.abs(k - center) < Math.abs(slot - center)) slot = k;
            }
            if (slot >= 0) kinds[slot] = GOUBULI.kind;
        }
    }
    const entries = timeWave(kinds.map((kind, i) => ({
        kind, appearanceSeed: appearanceSeed(APPEARANCE_DOMAIN.wave, s.rng.world, s.day, i)
    })), affix, difficulty);
    const budget = entries.reduce((sum, { kind }) => sum + ENEMIES[kind].cost, 0);
    s.rng.world = rng.state;
    return { budget, affix, tier: s.tier, entries, ordinaryHealthPercent: WAVE_PROGRESSION.ordinaryHealthPercent, rhythm };
}

/** 分批及结队时间共用，白天可保留种类、外观种子和 RNG 单独重排时间。 */
function timeWave(planned: readonly Pick<Wave["entries"][number], "kind" | "appearanceSeed">[],
    affix: Wave["affix"], difficulty: ReturnType<typeof waveDifficulty>): Wave["entries"] {
    const grouped = affix === "GROUP";
    const arrival = (slot: number) => difficulty.bursts ? burstArrivalTick(slot, planned.length, difficulty.baseSpawnTicks, difficulty.bursts)
        : waveArrivalTick(slot, planned.length, difficulty.baseSpawnTicks);
    return planned.map((entry, i) => {
        const last = planned.length - 1;
        const groupStart = grouped ? Math.floor(i / WAVE.groupSize) * WAVE.groupSize : i;
        const groupTick = arrival(groupStart);
        const evenTick = arrival(i);
        const tick = i === last ? difficulty.spawnTicks : Math.floor(groupTick + (evenTick - groupTick) * WAVE.groupStagger) * difficulty.arrivalScale;
        return { ...entry, tick };
    });
}

export function refreshPlannedWave(s: GameState) {
    const wave = s.wave!;
    const rhythm = CURRENT_WAVE_RHYTHM;
    if (wave.special || wave.rhythm === rhythm) return;
    s.wave = { ...wave, rhythm, ordinaryHealthPercent: WAVE_PROGRESSION.ordinaryHealthPercent,
        entries: timeWave(wave.entries, wave.affix, waveDifficulty(s.day, rhythm)) };
}
