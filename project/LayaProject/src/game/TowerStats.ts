import { AMMO_DAMAGE_PER_LEVEL, COMBAT, EXPANDED_DEFENSE, FIXED_NIGHT, STRAIGHT_NIGHT, TOWER_AMMO_HIT_BONUS, TOWERS, TowerKind, WAVE_RHYTHM, usesBalancedCombat, isStraightNight, type WaveRhythm } from "../config/DefenseConfig";
import { usesExpandedDefense } from "./BattleRoad";
import { VILLAGER_QUALITY } from "../config/VillagerQuality";
import { GameState, Person } from "./GameState";
import { levelPower } from "./Growth";
import { BATTLE_BALANCE } from "../config/BattleBalanceConfig";

/** 驻塔推荐与实战使用相同的品质和天赋倍率。 */
export function towerOperatorStats(p?: Person, rhythm?: WaveRhythm) {
    const balance = usesBalancedCombat(rhythm) ? BATTLE_BALANCE.tower : null;
    const speed = 1 + (p?.traits.includes("trait_nimble") ? balance?.nimble ?? COMBAT.nimbleSpeed : 0);
    const bonus = p?.traits.includes("trait_strong") ? balance?.strong ?? COMBAT.strongDamage : 0;
    const quality = p ? balance?.quality[p.quality] ?? VILLAGER_QUALITY[p.quality].damage : 1;
    return { speed, strength: 1 + bonus, quality };
}

/** 战斗与换装预览使用同一组常态属性。临时战技、饥饿、敌方干扰在实战中另行结算。 */
export function towerStats(s: GameState, kind: TowerKind, level: number, p?: Person) {
    const balance = usesBalancedCombat(s.wave?.rhythm) ? BATTLE_BALANCE.tower : null;
    const t = balance?.ammo[kind] ?? TOWERS[kind];
    const { speed, strength, quality } = towerOperatorStats(p, s.wave?.rhythm);
    const straight = isStraightNight(s.wave?.rhythm);
    const range = balance || kind === "PIERCE" || kind === "PEA" || kind === "STARFRUIT" || kind === "POPCORN" ? t.range : usesExpandedDefense(s) ? EXPANDED_DEFENSE.range[kind] : t.range + (straight ? STRAIGHT_NIGHT.towerRangeBonus : 0);
    const slow = kind === "SLOW" ? balance?.slow ?? COMBAT.slowBase : 0;
    const interval = straight ? t.interval / STRAIGHT_NIGHT.towerFireRate : s.wave?.rhythm === WAVE_RHYTHM.fixed ? t.interval / FIXED_NIGHT.towerFireRate : t.interval;
    const n = level - 1;
    const power = balance ? 1 + balance.levelPower.linear * n + balance.levelPower.quadratic * n * n : levelPower(level);
    const damage = t.damage * power * (1 + (balance?.ammoPerLevel ?? AMMO_DAMAGE_PER_LEVEL) * (s.ammoLevels[kind] - 1))
        * strength * quality * (straight ? STRAIGHT_NIGHT.towerDamage : 1);
    const extra = !s.night || s.night.ammoHitBonusRules === TOWER_AMMO_HIT_BONUS.rule
        ? TOWER_AMMO_HIT_BONUS.damage[kind] : 0;
    return { damage: damage + extra, speed, interval, range, slow, splash: t.splash };
}
