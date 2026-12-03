import { FIXED_NIGHT, STRAIGHT_NIGHT, heroPressureScales, isStraightNight, usesFixedNightStats, usesHeroPressure, usesSlowSiege, usesWallApproach, SLOW_SIEGE, WALL_APPROACH, WAVE_PROGRESSION, WAVE, WAVE_RHYTHM, WaveRhythm } from "../config/DefenseConfig";
import { BOSS_INTERVAL_NIGHTS } from "../config/EnemyConfig";
import { CARD_BATTLE_BALANCE, BATTLE_BALANCE, balanceAtNight } from "../config/BattleBalanceConfig";
import { RULE } from "../config/RuleConfig";

export function waveDifficulty(day: number, rhythm: WaveRhythm = WAVE_RHYTHM.fixed) {
    const nightly = rhythm !== WAVE_RHYTHM.paired;
    const fixed = usesFixedNightStats(rhythm), straight = isStraightNight(rhythm);
    const arrivalScale = fixed || rhythm === WAVE_RHYTHM.extended ? WAVE_PROGRESSION.extendedArrivalScale : 1;
    const elapsedBands = (day - 1) / WAVE_PROGRESSION.nightsPerBand;
    const band = nightly ? elapsedBands : Math.floor(elapsedBands);
    const early = Math.min(band, WAVE_PROGRESSION.earlyBands);
    const later = band - early, middle = Math.min(later, WAVE_PROGRESSION.middleBands);
    const [earlyCount, middleCount, lateCount] = WAVE_PROGRESSION.countPerBand;
    const legacyCount = WAVE_PROGRESSION.initialCount + early * earlyCount + middle * middleCount + (later - middle) * lateCount * (nightly ? WAVE_PROGRESSION.nightsPerBand : 1);
    const healthBonus = early * WAVE_PROGRESSION.earlyHealth + later * WAVE_PROGRESSION.laterHealth;
    const window = WAVE.spawnWindowTicks;
    const baseTicks = Math.min(window.maximum, window.minimum + band * WAVE_PROGRESSION.windowTicksPerBand);
    // 排满正常窗口后续排整批。每批之间有短接续，同屏数量仍由战斗自然决定。
    const batchCount = Math.ceil(legacyCount / WAVE_PROGRESSION.batchSize);
    const extraTicks = Math.ceil(Math.max(0, legacyCount - WAVE_PROGRESSION.batchSize) * window.maximum / WAVE_PROGRESSION.batchSize);
    const { fromCount, fullCount, extraWindowScale } = WAVE_PROGRESSION.denseArrival;
    const densityBand = Math.min(1, Math.max(0, (legacyCount - fromCount) / (fullCount - fromCount)));
    const pacing = fixed ? 1 + Math.min(1, (day - 1) / (FIXED_NIGHT.fullWindowDay - 1)) * (FIXED_NIGHT.fullWindowScale - 1) : 1;
    const windowScale = WAVE_PROGRESSION.arrivalWindowScale * pacing * (1 + (nightly ? densityBand * extraWindowScale : 0));
    const normalTicks = Math.round((baseTicks + extraTicks) * windowScale) + (batchCount - 1) * WAVE_PROGRESSION.joinTicks;
    const pressure = Math.max(0, Math.min(1, (day - STRAIGHT_NIGHT.firstDenseDay) / (STRAIGHT_NIGHT.fullDenseDay - STRAIGHT_NIGHT.firstDenseDay)));
    const countScale = STRAIGHT_NIGHT.earlyCountScale + pressure * (STRAIGHT_NIGHT.fullCountScale - STRAIGHT_NIGHT.earlyCountScale);
    // 首个首领战需要照顾仅有数塔的新村。后续首领随着阵容成长使用同阶段的密度。
    const straightWindow = day === BOSS_INTERVAL_NIGHTS ? STRAIGHT_NIGHT.firstBossWindowScale
        : STRAIGHT_NIGHT.earlyWindowScale + pressure * (STRAIGHT_NIGHT.fullWindowScale - STRAIGHT_NIGHT.earlyWindowScale);
    const surge = usesHeroPressure(rhythm) ? heroPressureScales(day) : undefined;
    const formerCount = straight ? Math.round(Math.round(legacyCount * countScale) * (surge?.count ?? 1)) : legacyCount;
    const initialWindow = straight ? Math.round(Math.round(normalTicks * straightWindow) * (surge?.window ?? 1)) : normalTicks;
    const slow = usesSlowSiege(rhythm);
    const formerWindow = slow ? Math.round(initialWindow * SLOW_SIEGE.arrivalWindow) : initialWindow;
    const balance = rhythm === WAVE_RHYTHM.cardTuned ? CARD_BATTLE_BALANCE.wave : rhythm === WAVE_RHYTHM.rebalanced ? BATTLE_BALANCE.wave : null;
    const count = balance ? Math.round(formerCount * balanceAtNight(day, balance.count)) : formerCount;
    let baseSpawnTicks = formerWindow;
    if (balance) {
        const endOfCurve = balance.arrivalSeconds[balance.arrivalSeconds.length - 1][0];
        const tunedWindow = balanceAtNight(day, balance.arrivalSeconds) * RULE.battleSpeed / (RULE.step * arrivalScale);
        baseSpawnTicks = Math.round(day <= endOfCurve ? tunedWindow :
            Math.max(tunedWindow, formerWindow * balance.endlessWindowScale));
    }
    return {
        band, count, spawnTicks: baseSpawnTicks * arrivalScale, baseSpawnTicks, arrivalScale,
        bursts: !straight ? 0 : day < STRAIGHT_NIGHT.firstDenseDay ? STRAIGHT_NIGHT.earlyBatches : STRAIGHT_NIGHT.denseBatches,
        health: 1 + healthBonus, bossHealth: 1 + healthBonus * WAVE_PROGRESSION.bossGrowthShare,
        heavyHealth: Math.min(1, WAVE_PROGRESSION.earlyHeavyHealth + band * WAVE_PROGRESSION.heavyHealthPerBand),
        gate: (1 + early * WAVE_PROGRESSION.earlyGate + later * WAVE_PROGRESSION.laterGate) *
            (balance ? balanceAtNight(day, balance.gateImpact) : 1),
        speed: (1 + Math.min(WAVE_PROGRESSION.speedBonusMax, band * WAVE_PROGRESSION.speedPerBand)) *
            (usesWallApproach(rhythm) ? WALL_APPROACH.enemySpeed : 1) * (slow ? SLOW_SIEGE.enemySpeed : 1) *
            (balance ? balanceAtNight(day, balance.speed) : 1)
    };
}

/** 将敌人按连续次序分批。每批前段更密，短空档让玩家能辨认下一批。 */
export function burstArrivalTick(slot: number, count: number, window: number, batches: number) {
    if (slot === count - 1) return window;
    if (count < batches * 2) return slot * window / (count - 1);
    const batch = Math.floor(slot * batches / count);
    const first = Math.ceil(batch * count / batches), end = Math.ceil((batch + 1) * count / batches);
    const progress = (slot - first) / (end - first - 1);
    const active = window * (1 - STRAIGHT_NIGHT.pauseShare) / batches;
    const rest = window * STRAIGHT_NIGHT.pauseShare / (batches - 1);
    return batch * (active + rest) + active * (progress - STRAIGHT_NIGHT.frontLoad * progress * (1 - progress));
}

/** 将扩展后的最后入场时间按真实批次分配。相邻批次保留短间隔。 */
export function waveArrivalTick(slot: number, count: number, window: number) {
    const { batchSize, joinTicks } = WAVE_PROGRESSION;
    if (count <= batchSize) return slot * window / (count - 1);
    const batch = Math.floor(slot / batchSize);
    const joins = Math.ceil(count / batchSize) - 1;
    const pacedTicks = window - joins * joinTicks;
    return slot * pacedTicks / (count - 1) + batch * joinTicks;
}
