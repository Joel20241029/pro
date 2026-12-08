import { PATROL_MODE } from "../config/PatrolConfig";
import { CARD_DRAW } from "../config/CardDrawConfig";
import { GameState } from "../game/GameState";
import { cardDrawQuote } from "../game/CardDraw";
import { patrolSkillUpgradeReason, patrolUpgradeReason } from "../game/PatrolRules";
import { patrolSkillStars } from "../game/PatrolSkills";

/** 建设和巡防弹窗共用的可办状态。抽卡红点提示首抽和现成的升星材料。 */
export function patrolActionHints(state: GameState, blocked: boolean) {
    const ready = !blocked && state.phase === "DAY";
    return {
        upgrade: ready && patrolUpgradeReason(state) === null,
        openingDraw: ready && !!state.patrol.skillCards?.starter && cardDrawQuote(state, CARD_DRAW.single, true).ready,
        skillUpgrade: ready && Object.values(PATROL_MODE).some(mode => patrolSkillUpgradeReason(state, mode) === null),
        activateBuff: ready && state.patrol.mode === PATROL_MODE.rapid &&
            patrolSkillStars(state, PATROL_MODE.spin) > 0 && !!(state.patrol.rationReady || state.patrol.radiusReady)
    };
}
