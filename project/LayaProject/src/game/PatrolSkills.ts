import { PATROL_SKILL_CARDS } from "../config/CardDrawConfig";
import { PATROL_MODE, type PatrolMode } from "../config/PatrolConfig";
import type { GameState } from "./GameState";

export type PatrolSkill = { stars: number; cards: number };
export type PatrolCollection = {
    starter: boolean;
    firstPaid: boolean;
    skills: Partial<Record<PatrolMode, PatrolSkill>>;
};

export function newPatrolCollection(starter: boolean): PatrolCollection {
    const initial = { stars: PATROL_SKILL_CARDS.initialStars, cards: 0 };
    return { starter, firstPaid: starter,
        // 直接初始化普通测试阵容时，两种打法均已习得。
        skills: starter ? {} : { [PATROL_MODE.spin]: { ...initial }, [PATROL_MODE.rapid]: { ...initial } } };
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

