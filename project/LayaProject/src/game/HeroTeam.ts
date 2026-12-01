import { ZHAIYI } from "../config/ZhaiyiHeroConfig";
import { DELIVERY_HERO } from "../config/DeliveryHeroConfig";
import { ERNAN } from "../config/ErnanHeroConfig";
import { HERO, SONGLEI } from "../config/HeroConfig";
import { HERO_TEAM } from "../config/HeroTeamConfig";
import { RULE } from "../config/RuleConfig";
import { ZHAO } from "../config/ZhaoHeroConfig";
import type { GameState, HeroChoice } from "./GameState";

export function heroAvailable(state: GameState, id: unknown): id is HeroChoice {
    return id === HERO.actorId || id === DELIVERY_HERO.actorId && state.deliveryUnlocked === true ||
        id === SONGLEI.actorId && state.songLeiUnlocked === true || id === ZHAO.actorId && state.zhaoUnlocked === true ||
        id === ERNAN.actorId && state.ernanUnlocked === true || id === ZHAIYI.actorId && state.zhaiyiUnlocked === true;
}

/** 旧村只有单选字段。没有单选记录的开局沿用免费英雄。 */
export function selectedHeroes(state: GameState): readonly HeroChoice[] {
    return state.selectedHeroes ?? [state.selectedHero ?? HERO.actorId];
}

export function validHeroTeam(state: GameState, value: unknown, minimum = 1): value is HeroChoice[] {
    if (!Array.isArray(value) || value.length < minimum || value.length > HERO_TEAM.limit ||
        new Set(value).size !== value.length) return false;
    // Array.every 会跳过稀疏项。逐槽验证，确保命令和存档都没有空槽或未招募者。
    for (const id of value) if (!heroAvailable(state, id)) return false;
    return true;
}

type Transition = "depart" | "return" | "rest";
export type HeroDeparture = { firstTick: number; rotation: HeroRotation };
export type HeroTour = HeroDeparture & { fightSeconds: number; restSeconds: number };

/** 同步模拟中的进退冲突由一场战斗独立仲裁，不改变英雄或怪物的全局战斗步。 */
export class HeroRotation {
    private readonly last: Record<Transition, number> = {
        depart: -Infinity, return: -Infinity, rest: -Infinity
    };
    private readonly gap = Math.ceil(HERO_TEAM.separationSeconds / RULE.step);

    allow(kind: Transition, tick: number): boolean {
        if (tick - this.last[kind] < this.gap) return false;
        this.last[kind] = tick;
        return true;
    }
}
