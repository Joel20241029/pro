import { SEWING } from "../config/RuleConfig";
import { VILLAGER_QUALITY } from "../config/VillagerQuality";
import type { WaveRhythm } from "../config/DefenseConfig";
import { TowerKind } from "../game/GameConfig";
import { isWorkingAdult, Person, Tower } from "../game/GameState";
import { towerOperatorStats } from "../game/TowerStats";

export type WorkRole = "SEWING";
type Role = WorkRole | TowerKind;
/** 1.0.35 每个岗位只展示最合适的三位待安排者，避免所有合格条目都挂标签。 */
const RECOMMENDATION_LIMIT = 3;
/** 对应村务产出与战斗公式中生效的加成。实际调岗资格仍由原操作检查。 */
function roleBenefit(person: Person, role: Role, rhythm?: WaveRhythm) {
    const quality = VILLAGER_QUALITY[person.quality], traits = person.traits;
    if (role === "SEWING") return quality.sewingNight - VILLAGER_QUALITY.COMMON.sewingNight +
        (traits.includes("trait_crafty") ? SEWING.craftyBonus : 0);
    const tower = towerOperatorStats(person, rhythm);
    return tower.quality * tower.strength * tower.speed - 1;
}

export function recommendedPeople(candidates: readonly Person[], role: Role, towers: readonly Tower[], rhythm?: WaveRhythm): Person[] {
    const occupied = new Set(towers.map(tower => tower.operator));
    return candidates.filter(person => person.job === "WAITING" && isWorkingAdult(person) && !occupied.has(person.id))
        .map(person => ({ person, benefit: roleBenefit(person, role, rhythm) }))
        .filter(row => row.benefit > 0).sort((a, b) => b.benefit - a.benefit)
        .slice(0, RECOMMENDATION_LIMIT).map(row => row.person);
}
