import { HERO_CARD_ROSTER, HERO_CARDS } from "../config/HeroCardConfig";
import { HERO_TRAINING } from "../config/HeroTeamConfig";
import type { GameState, HeroChoice } from "./GameState";
import { heroAttackAt } from "./HeroTeam";
import { requireRule } from "./VillageStateOps";

export interface HeroLife { generation: number; stars: number; years: number; lived: number }
export interface HeroCollection {
    starter: boolean;
    cards: Partial<Record<HeroChoice, number>>;
    living: Partial<Record<HeroChoice, HeroLife>>;
    generations: Partial<Record<HeroChoice, number>>;
    /** 首次合成时登记，首次实际入场并结算后移除。 */
    untried?: HeroChoice[];
    rng: number;
    wish?: HeroChoice;
    wishMisses: number;
}

export function newHeroCollection(seed: number, starter: boolean): HeroCollection {
    return { starter, cards: {}, living: {}, generations: {},
        rng: (seed ^ HERO_CARDS.randomMask) >>> 0, wishMisses: 0 };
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

/** 名册报价、合成提示及实际扣卡使用同一个门槛。零星代表合成。 */
export function heroCardCost(id: HeroChoice, stars: number) {
    const { eventHeroes, recruitCards, starCardOffset } = HERO_CARDS;
    const fromEvent = eventHeroes.ids.some(hero => hero === id);
    if (stars === 0) return fromEvent ? eventHeroes.recruitCards : recruitCards;
    return stars + starCardOffset + (fromEvent ? eventHeroes.extraStarCards : 0);
}

/** 商城及活动都向自己的提交候选写入同名库存。 */
export function awardHeroCards(box: HeroCollection, id: HeroChoice, count: number) {
    const total = (box.cards[id] ?? 0) + count;
    requireRule(Number.isSafeInteger(total), "英雄卡已达安全数量");
    box.cards[id] = total;
}

export function heroCardSpendReady(state: GameState, id: HeroChoice) {
    const box = state.heroCards;
    if (!box) return false;
    const life = box.living[id], count = box.cards[id] ?? 0;
    if (count < heroCardCost(id, life?.stars ?? 0)) return false;
    return life ? Number.isSafeInteger(heroAttackAt(id, life.stars + 1, state.wave?.rhythm)) :
        Number.isSafeInteger((box.generations[id] ?? 0) + 1);
}

export function spendHeroCards(state: GameState, id: HeroChoice, stars: number, generation: number) {
    const collection = state.heroCards;
    requireRule(collection && heroCardId(id) && generation === (collection.generations[id] ?? 0), "英雄已发生变化");
    const box = collection!, life = box.living[id];
    requireRule(stars === (life?.stars ?? 0), "英雄星级已更新");
    const cost = heroCardCost(id, stars), count = box.cards[id] ?? 0;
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

/** 正式守村每次胜负均结算全体在世英雄。寿终仅撤下本代，卡片与显影进度仍在。 */
export function advanceHeroAge(state: GameState): string {
    const box = state.heroCards;
    if (!box) return "";
    const messages: string[] = [];
    for (const { actorId: id, name } of HERO_CARD_ROSTER) {
        const life = box.living[id];
        if (!life) continue;
        life.years--;
        life.lived++;
        if (life.years === 0) {
            delete box.living[id];
            state.selectedHeroes = state.selectedHeroes?.filter(hero => hero !== id) ?? [];
            messages.push(`${name}寿终，可以用同名卡合成下一代。`);
        } else if (life.years === HERO_CARDS.warningYears) messages.push(`${name}还剩 ${life.years} 天寿命。`);
    }
    return messages.length ? "\n" + messages.join("\n") : "";
}
