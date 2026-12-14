import { CARD_DRAW, PATROL_SKILL_CARDS, type DrawCount } from "../config/CardDrawConfig";
import { DEFAULT_TACTIC, LAOTANER_TACTIC, TACTICS } from "../config/TacticConfig";
import { HERO_CARDS } from "../config/HeroCardConfig";
import { HERO } from "../config/HeroConfig";
import { PATROL_MODE, type PatrolMode } from "../config/PatrolConfig";
import type { GameState, HeroChoice } from "./GameState";
import { awardHeroCards, heroCardId, heroCardPool, heroDiscovered } from "./HeroCollection";
import { newPatrolCollection, selectedPatrolMode } from "./PatrolSkills";
import { SeededRandom } from "./SeededRandom";
import { requireRule, spend } from "./VillageStateOps";

// 战技目录从配置读入，历史英雄和淡紫儿标识保持原样。
export type CardId = HeroChoice | PatrolMode | string;

export function isTacticCard(id: unknown): id is string {
    return TACTICS.some(tactic => tactic.id === id);
}
export type CardReward<Id extends string = CardId> = { id: Id; count: number; learned?: true };
export type CardBatch<Id extends string = CardId> = {
    serial: number; size: DrawCount; starter: boolean; entries: CardReward<Id>[];
};

export function cardDrawPool(completed: number, learned: readonly string[] = []): CardId[] {
    return [...heroCardPool(completed).map(card => card.actorId), PATROL_MODE.spin,
        ...TACTICS.filter(tactic => !learned.includes(tactic.id) &&
            (tactic.id !== LAOTANER_TACTIC || completed >= tactic.unlockWaves)).map(tactic => tactic.id)];
}

export function cardDrawSerial(state: GameState) {
    return state.lastCardDraw?.serial ?? 0;
}

export function openingDrawPending(state: GameState) {
    return !!(state.heroCards?.starter || state.patrol.skillCards?.starter);
}

export function cardDrawQuote(state: GameState, size: DrawCount, starter: boolean) {
    const tickets = starter ? 0 : Math.min(size, state.heroCards?.tickets ?? 0);
    const coins = (size - tickets) * CARD_DRAW.price;
    const opening = openingDrawPending(state);
    const ready = state.phase === "DAY" && !!state.heroCards && (!starter || size === CARD_DRAW.single && opening) &&
        state.coins >= coins && Number.isSafeInteger(cardDrawSerial(state) + 1);
    return { tickets, coins, ready };
}

export function drawCardBatch(state: GameState, size: DrawCount, starter: boolean, previousSerial: number) {
    requireRule(CARD_DRAW.sizes.includes(size) && typeof starter === "boolean", "抽卡档位无效");
    requireRule(cardDrawSerial(state) === previousSerial, "彩蛋券状态已更新");
    requireRule(!starter || size === CARD_DRAW.single, "当前无法抽卡");
    const quote = cardDrawQuote(state, size, starter);
    requireRule(quote.ready, state.coins < quote.coins ? "尔币不足" : "当前无法抽卡");
    const heroes = { ...state.heroCards!, cards: { ...state.heroCards!.cards } };
    const oldSkills = state.patrol.skillCards ?? newPatrolCollection(false);
    const patrol = { ...oldSkills, skills: { ...oldSkills.skills } };
    const entries: CardReward[] = [];
    const tactics = state.tactics.learned.slice();
    let learnMode = selectedPatrolMode(state), patrolChanged = false;

    const award = (id: CardId, count: number) => {
        const existing = entries.find(entry => entry.id === id);
        let learned: boolean;
        if (heroCardId(id)) {
            learned = !heroDiscovered(state, id);
            awardHeroCards(heroes, id, count);
        } else if (id === PATROL_MODE.spin) {
            const skill = patrol.skills[id];
            learned = !skill;
            if (skill) {
                requireRule(Number.isSafeInteger(skill.cards + count), "技能卡已达安全数量");
                patrol.skills[id] = { ...skill, cards: skill.cards + count };
            } else {
                patrol.skills[id] = { stars: PATROL_SKILL_CARDS.initialStars, cards: count - 1 };
                learnMode ??= id;
            }
            patrolChanged = true;
        } else {
            requireRule(isTacticCard(id) && !tactics.includes(id), "战技卡已学会或无效");
            tactics.push(id);
            learned = true;
        }
        if (existing) existing.count += count;
        else entries.push({ id, count, ...(learned ? { learned: true as const } : {}) });
    };

    if (starter) {
        if (heroes.starter) {
            award(HERO.actorId, HERO_CARDS.recruitCards);
            // 新村在同一笔首抽里领取三类奖励。旧村已有的默认战技继续有效。
            if (!tactics.includes(DEFAULT_TACTIC)) award(DEFAULT_TACTIC, CARD_DRAW.single);
            heroes.starter = false;
        }
        if (patrol.starter) {
            award(PATROL_MODE.spin, CARD_DRAW.single);
            patrol.starter = false;
        }
    } else {
        const random = new SeededRandom(heroes.rng);
        for (let index = 0; index < size; index++) {
            let id: CardId;
            if (index >= quote.tickets && patrol.firstPaid) {
                // 保留首抽后首次使用尔币的指定技能卡，抵扣券不消耗这次机会。
                id = PATROL_MODE.spin;
                patrol.firstPaid = false;
                patrolChanged = true;
            } else {
                const pool = cardDrawPool(state.completed, tactics);
                id = pool[random.range(pool.length)];
            }
            award(id, CARD_DRAW.single);
        }
        heroes.rng = random.state;
        heroes.tickets -= quote.tickets;
    }

    spend(state, quote.coins);
    state.heroCards = heroes;
    state.tactics.learned = tactics;
    if (patrolChanged) {
        state.patrol.skillCards = patrol;
        state.patrol.mode = learnMode;
    }
    state.lastCardDraw = { serial: previousSerial + 1, size, starter, entries };
}
