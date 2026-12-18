import { AMMO_DAMAGE_PER_LEVEL, COMBAT, EXPANDED_DEFENSE, FIXED_NIGHT, STRAIGHT_NIGHT, TOWER_AMMO_HIT_BONUS, TOWERS, TowerKind, WAVE_RHYTHM, usesBalancedCombat, isStraightNight } from "../config/DefenseConfig";
import { usesExpandedDefense } from "./BattleRoad";
import { GameState } from "./GameState";
import { levelPower } from "./Growth";
import { BATTLE_BALANCE } from "../config/BattleBalanceConfig";

/** 战斗与换装预览使用同一组常态属性。临时战技和敌方干扰在实战中另行结算。 */
export function towerStats(s: GameState, kind: TowerKind, level: number) {
    const balance = usesBalancedCombat(s.wave?.rhythm) ? BATTLE_BALANCE.tower : null;
    const t = balance?.ammo[kind] ?? TOWERS[kind];
    const straight = isStraightNight(s.wave?.rhythm);
    const range = balance || kind === "PIERCE" || kind === "PEA" || kind === "STARFRUIT" || kind === "POPCORN" ? t.range : usesExpandedDefense(s) ? EXPANDED_DEFENSE.range[kind] : t.range + (straight ? STRAIGHT_NIGHT.towerRangeBonus : 0);
    const slow = kind === "SLOW" ? balance?.slow ?? COMBAT.slowBase : 0;
    const interval = straight ? t.interval / STRAIGHT_NIGHT.towerFireRate : s.wave?.rhythm === WAVE_RHYTHM.fixed ? t.interval / FIXED_NIGHT.towerFireRate : t.interval;
    const n = level - 1;
    const power = balance ? 1 + balance.levelPower.linear * n + balance.levelPower.quadratic * n * n : levelPower(level);
    const damage = t.damage * power * (1 + (balance?.ammoPerLevel ?? AMMO_DAMAGE_PER_LEVEL) * (s.ammoLevels[kind] - 1))
        * (straight ? STRAIGHT_NIGHT.towerDamage : 1);
    const extra = !s.night || s.night.ammoHitBonusRules === TOWER_AMMO_HIT_BONUS.rule
        ? TOWER_AMMO_HIT_BONUS.damage[kind] : 0;
    const b = s.endless?.boosts;
    if (b) return {
        damage: (damage + extra) * (1 + ((b.power || 0) + (b["hit:" + kind] || 0)) / 100), interval: interval / (1 + (b.haste || 0) / 100),
        range: range * (1 + (b.range || 0) / 100), slow, splash: t.splash
    };
    return { damage: damage + extra, interval, range, slow, splash: t.splash };
}
