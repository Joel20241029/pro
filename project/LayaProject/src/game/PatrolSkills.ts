import { PATROL_SKILL_CARDS } from "../config/CardDrawConfig";
import { PATROL_MODE, type PatrolMode } from "../config/PatrolConfig";
import { requireRule } from "./VillageStateOps";
import type { GameState } from "./GameState";

export type PatrolSkill = { stars: number; cards: number };
export type PatrolCollection = {
    starter: boolean;
    firstPaid: boolean;
    skills: Partial<Record<PatrolMode, PatrolSkill>>;
};

export function newPatrolCollection(starter: boolean): PatrolCollection {
    return { starter, firstPaid: starter,
        skills: starter ? {} : { [PATROL_MODE.spin]: { stars: PATROL_SKILL_CARDS.initialStars, cards: 0 } } };
}

export function patrolSkillStars(state: GameState, mode: PatrolMode) {
    const collection = state.patrol.skillCards;
    return collection ? collection.skills[mode]?.stars ?? 0 : PATROL_SKILL_CARDS.initialStars;
}

export function selectedPatrolMode(state: GameState): PatrolMode | undefined {
    if (!state.patrol.skillCards) return state.patrol.mode ?? PATROL_MODE.spin;
    return state.patrol.mode;
}

export function patrolStarCardCost(stars: number) {
    return stars + PATROL_SKILL_CARDS.starCardOffset;
}

/** 仅在原档校验后或旧场回村时转换。一次移除连发库存，存档重试和再次载入都不重复计卡。
 * 首张用于学会，后续每级按原同名卡费用递增。只有连发的村庄先用一张学会旋转。
 */
export function convertRapidCards(state: GameState) {
    const skills = state.patrol.skillCards?.skills;
    const rapid = skills?.rapid;
    if (!skills || !rapid || state.night) return;
    const first = PATROL_SKILL_CARDS.initialStars;
    const upgrades = rapid.stars - first;
    const spent = upgrades * (patrolStarCardCost(first) + patrolStarCardCost(rapid.stars - 1)) / 2;
    const spin = skills.spin;
    const cards = rapid.cards + spent + (spin ? spin.cards + 1 : 0);
    requireRule(Number.isSafeInteger(cards), "连发卡转换后超出安全数量");
    skills.spin = { stars: spin ? spin.stars : first, cards };
    delete skills.rapid;
    state.patrol.mode = PATROL_MODE.spin;

    // 最近一批抽卡跟随库存改名。同批两种卡合并计数，保留总张数和交易序号。
    const batch = state.lastCardDraw;
    const old = batch?.entries.find(card => card.id === PATROL_MODE.rapid);
    if (batch && old) {
        const current = batch.entries.find(card => card.id === PATROL_MODE.spin);
        if (current) {
            current.count += old.count;
            batch.entries = batch.entries.filter(card => card !== old);
        } else {
            old.id = PATROL_MODE.spin;
            if (spin) delete old.learned;
        }
    }
}
