import { PATROL_MODE } from "../config/PatrolConfig";
import { GameState } from "../game/GameState";
import { patrolSkillUpgradeReason, patrolUpgradeReason } from "../game/PatrolRules";
import { patrolSkillStars } from "../game/PatrolSkills";

/** 底栏、备战与详情共用实际可办的训练和升星条件，首抽前不提示升级。 */
export function patrolActionHints(state: GameState, blocked: boolean) {
    const ready = !blocked && state.phase === "DAY" && patrolSkillStars(state, PATROL_MODE.spin) > 0;
    return {
        upgrade: ready && patrolUpgradeReason(state) === null,
        skillUpgrade: ready && patrolSkillUpgradeReason(state, PATROL_MODE.spin) === null
    };
}
