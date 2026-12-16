import { POPULATION, RULE } from "../config/RuleConfig";
import type { GameState, LaborSnapshot, VillagePopulation } from "./GameState";
import { capacity } from "./VillageQueries";
import { requireRule } from "./VillageStateOps";

/** 年龄从 0 开始，守住一夜向右移一格。校验和结算共用相同的幼年、劳作、养老边界。 */
const RETIRE_AT = RULE.growNights + RULE.adultNights;
export const AGE_COUNT = RETIRE_AT + RULE.elderNights;

export function initialPopulation(): VillagePopulation {
    const ages: number[] = Array(AGE_COUNT).fill(0);
    for (const left of POPULATION.founderWorkLeft) ages[RETIRE_AT - left]++;
    return { ages, credit: 0, pending: 0 };
}

/** 当夜生活费从同夜产出扣除，不动钱包和往期未领取收入。 */
export function laborIncome({ workers, total }: LaborSnapshot) {
    const production = workers * POPULATION.earn, expense = total * POPULATION.upkeep;
    return { production, expense, net: Math.max(0, production - expense) };
}

export function populationCounts(s: GameState) {
    let workers = 0, young = 0, elder = 0;
    const { ages } = s.population;
    for (let i = 0; i < AGE_COUNT; i++) {
        if (i < RULE.growNights) young += ages[i];
        else if (i < RETIRE_AT) workers += ages[i];
        else elder += ages[i];
    }
    const total = young + workers + elder;
    return { workers, young, elder, total, ...laborIncome({ workers, total }) };
}

/** 入夜人数决定配对；当夜离村的长辈先腾出床位。满员时只留不足一次出生的余数。 */
function births(s: GameState, { workers, total }: LaborSnapshot) {
    const credit = s.population.credit + Math.floor(workers / POPULATION.pairSize);
    const available = capacity(s) - total + s.population.ages[AGE_COUNT - 1];
    return { born: Math.min(available, Math.floor(credit / POPULATION.birthThreshold)), credit: credit % POPULATION.birthThreshold };
}

export function populationHint(s: GameState) {
    const { ages } = s.population;
    for (let i = RULE.growNights - 1; i >= 0; i--) {
        if (ages[i]) return `再守住 ${RULE.growNights - i} 波，就有 ${ages[i]} 个孩子成年`;
    }
    const count = populationCounts(s);
    const { born } = births(s, count);
    if (born) return `再守住 1 波，村里将迎来 ${born} 个孩子`;
    const retiring = ages[RETIRE_AT - 1];
    if (retiring) return `再守住 1 波，就有 ${retiring} 位村民退休`;
    if (count.total === capacity(s)) return "村里住满了，扩建能添新床位";
    return "村民自动劳作，守住后可领取收益";
}

/** 仅在正式胜利候选上推进。未领余额和本次展示记录随同胜利一次提交。 */
export function settlePopulation(s: GameState, labor: LaborSnapshot) {
    const { ages, pending } = s.population;
    const { net } = laborIncome(labor);
    requireRule(Number.isSafeInteger(pending + net), "待领收益已达安全范围");
    const grown = ages[RULE.growNights - 1], retired = ages[RETIRE_AT - 1], departed = ages[AGE_COUNT - 1];
    const { born, credit } = births(s, labor);
    ages.pop();
    ages.unshift(born);
    s.population.credit = credit;
    s.population.pending += net;
    s.population.notice = { day: s.day, amount: net };
    s.stats.births += born;
    s.legacy.births += born;
    s.stats.retirees += retired;
    s.legacy.retirees += retired;
    return { grown, retired, departed, born };
}
