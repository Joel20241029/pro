import { PATROL_SKILL_CARDS } from "../config/CardDrawConfig";
import { PATROL_MODE, type PatrolMode } from "../config/PatrolConfig";
import type { CardBatch } from "./CardDraw";
import type { GameState } from "./GameState";

export type PatrolSkill = { stars: number; cards: number };
export type PatrolCollection = {
    starter: boolean;
    firstPaid: boolean;
    /** 分池草稿存档可带原技能随机状态和回执。共池沿用英雄卡的随机流。 */
    rng?: number;
    skills: Partial<Record<PatrolMode, PatrolSkill>>;
    lastDraw?: CardBatch<PatrolMode>;
};

export function newPatrolCollection(starter: boolean): PatrolCollection {
    const initial = { stars: PATROL_SKILL_CARDS.initialStars, cards: 0 };
    return { starter, firstPaid: starter,
        // 旧村已能自由切换两种打法。第一次购买技能卡时保留两种已有打法。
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

