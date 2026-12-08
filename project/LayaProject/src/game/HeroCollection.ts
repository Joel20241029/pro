import { HERO_CARD_ROSTER, HERO_CARDS } from "../config/HeroCardConfig";
import { HERO_TRAINING } from "../config/HeroTeamConfig";
import type { CardBatch } from "./CardDraw";
import type { GameState, HeroChoice } from "./GameState";
import { heroAttackAt, heroAvailable, selectedHeroes } from "./HeroTeam";
import { requireRule } from "./VillageStateOps";

export interface HeroLife { generation: number; stars: number; years: number; lived: number }
export interface HeroAncestor { id: HeroChoice; generation: number; stars: number; wave: number }
export interface HeroDrawReceipt { id: HeroChoice; count: number; serial: number }
export interface HeroCollection {
    starter: boolean;
    tickets: number;
    cards: Partial<Record<HeroChoice, number>>;
    living: Partial<Record<HeroChoice, HeroLife>>;
    generations: Partial<Record<HeroChoice, number>>;
    /** 首次合成时登记，首次实际入场并结算后移除。旧档里已经合成的英雄沿用已公开的资料。 */
    untried?: HeroChoice[];
    history: HeroAncestor[];
    rng: number;
    /** 旧档的胜波未掉卡计数，读档时保留，守夜结算已不更新。 */
    misses: number;
    wish?: HeroChoice;
    wishMisses: number;
    lastDraw?: HeroDrawReceipt;
    lastBatch?: CardBatch<HeroChoice>;
}

export function newHeroCollection(seed: number, starter: boolean): HeroCollection {
    return { starter, tickets: 0, cards: {}, living: {}, generations: {}, history: [],
        rng: (seed ^ HERO_CARDS.randomMask) >>> 0, misses: 0, wishMisses: 0 };
}

export function migrateHeroCollection(state: GameState) {
    if (state.heroCards || (state.phase !== "DAY" && state.phase !== "DAWN")) return;
    const collection = newHeroCollection(state.rng.world, false);
    for (const hero of HERO_CARD_ROSTER) {
        if (!heroAvailable(state, hero.actorId)) continue;
        collection.generations[hero.actorId] = 1;
        collection.living[hero.actorId] = { generation: 1,
            stars: state.heroLevels?.[hero.actorId] ?? HERO_TRAINING.initialLevel, years: HERO_CARDS.startingYears, lived: 0 };
    }
    state.selectedHeroes = [...selectedHeroes(state)];
    delete state.selectedHero;
    delete state.heroLevels;
    state.heroCards = collection;
}

export function heroIsElder(life: HeroLife) {
    return life.years <= HERO_CARDS.elderYears || life.lived >= HERO_CARDS.startingYears - HERO_CARDS.elderYears;
}

export function heroCardId(id: unknown): id is HeroChoice {
    return HERO_CARD_ROSTER.some(hero => hero.actorId === id);
}

export function heroDiscovered(state: GameState, id: HeroChoice) {
    const collection = state.heroCards;
    return !!collection && ((collection.cards[id] ?? 0) > 0 || !!collection.living[id] || (collection.generations[id] ?? 0) > 0);
}

/** 首次合成后的代数持续保留，英雄寿终也不会重新锁住已经解锁的资料。 */
export function heroInfoUnlocked(state: GameState, id: HeroChoice) {
    const collection = state.heroCards;
    return !!collection && (!!collection.living[id] || (collection.generations[id] ?? 0) > 0);
}

export function heroEffectsUnlocked(state: GameState, id: HeroChoice) {
    return heroInfoUnlocked(state, id) && !state.heroCards?.untried?.includes(id);
}

export function revealHeroEffects(state: GameState, deployed: readonly HeroChoice[]): string {
    const box = state.heroCards;
    if (!box?.untried?.length) return "";
    const revealed = box.untried.filter(id => deployed.includes(id));
    if (!revealed.length) return "";
    box.untried = box.untried.filter(id => !revealed.includes(id));
    return HERO_CARD_ROSTER.filter(hero => revealed.includes(hero.actorId)).map(hero => `\n${hero.name}的技能详情已解锁。`).join("");
}

export function heroCardPool(completed: number) {
    return HERO_CARD_ROSTER.filter(hero => completed >= hero.opensAfter);
}

export function heroStarCardCost(stars: number) { return stars + HERO_CARDS.starCardOffset; }

export function heroCardSpendReady(state: GameState, id: HeroChoice) {
    const box = state.heroCards;
    if (!box) return false;
    const life = box.living[id], count = box.cards[id] ?? 0;
    if (!life) return count >= HERO_CARDS.recruitCards && Number.isSafeInteger((box.generations[id] ?? 0) + 1);
    return count >= heroStarCardCost(life.stars) && Number.isSafeInteger(heroAttackAt(id, life.stars + 1, state.wave?.rhythm));
}

export function spendHeroCards(state: GameState, id: HeroChoice, stars: number, generation: number) {
    const collection = state.heroCards;
    requireRule(collection && heroCardId(id) && generation === (collection.generations[id] ?? 0), "英雄已发生变化");
    const box = collection!, life = box.living[id];
    requireRule(stars === (life?.stars ?? 0), "英雄星级已更新");
    const cost = life ? heroStarCardCost(life.stars) : HERO_CARDS.recruitCards, count = box.cards[id] ?? 0;
    requireRule(count >= cost, "同名英雄卡不足");
    if (life) {
        const next = life.stars + 1;
        requireRule(Number.isSafeInteger(next) && Number.isSafeInteger(heroAttackAt(id, next)), "英雄攻击已达安全范围");
        life.stars = next;
    } else {
        const next = generation + 1;
        requireRule(Number.isSafeInteger(next), "英雄代数已达安全范围");
        if (generation === 0) (box.untried ??= []).push(id);
        box.generations[id] = next;
        box.living[id] = { generation: next, stars: HERO_TRAINING.initialLevel, years: HERO_CARDS.startingYears, lived: 0 };
    }
    box.cards[id] = count - cost;
}

export function resolveHeroVictory(state: GameState): string {
    const box = state.heroCards;
    if (!box) return "";
    const messages: string[] = [];
    for (const { actorId: id, name } of HERO_CARD_ROSTER) {
        const life = box.living[id];
        if (!life) continue;
        life.years--;
        life.lived++;
        if (life.years === 0) {
            box.history.push({ id, generation: life.generation, stars: life.stars, wave: state.completed });
            delete box.living[id];
            state.selectedHeroes = state.selectedHeroes?.filter(hero => hero !== id) ?? [];
            messages.push(`${name}寿终，已记入家谱。`);
        } else if (life.years === HERO_CARDS.warningYears) messages.push(`${name}还剩 ${life.years} 夜寿命。`);
    }
    box.history = box.history.slice(-HERO_CARDS.historyLimit);
    return messages.length ? "\n" + messages.join("\n") : "";
}
