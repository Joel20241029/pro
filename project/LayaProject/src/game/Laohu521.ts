import { LAOHU521, type LaohuSymbol } from "../config/Laohu521Config";
import type { GameState } from "./GameState";
import { awardHeroCards } from "./HeroCollection";
import { earnCoins, requireRule, spend } from "./VillageStateOps";

export type LaohuReels = readonly [LaohuSymbol, LaohuSymbol, LaohuSymbol];
/** 二百三连是最终大奖。判奖和测试工具用同一个图案。 */
const JACKPOT_SYMBOL: LaohuSymbol = "erbai";
export type LaohuRound = {
    kind: "paid";
    serial: number;
    reels: LaohuReels;
} & ({ rewardRule: typeof LAOHU521.previousRewardRule; cardCount?: never } |
    { rewardRule: typeof LAOHU521.triplesCardRule | typeof LAOHU521.rewardRule; cardCount: 0 | typeof LAOHU521.bonus.count });

export function isLaohuJackpot(reels: LaohuReels) {
    return reels.every(symbol => symbol === JACKPOT_SYMBOL);
}

/** 只供发起动作的面板识别相邻提交，活动内的刷新和旧局回放不视作新结果。 */
export function newLaohuReceipt(before: LaohuRound | undefined, after: LaohuRound | undefined) {
    return !!after && after.serial > (before?.serial ?? 0);
}

/** 新开局按当前配置结算。展示已支付的回执时传入当局规则，避免把旧局未中奖显示成返奖。 */
export function laohuCoins([left, middle, right]: LaohuReels, rule: LaohuRound["rewardRule"] = LAOHU521.rewardRule) {
    const { reward } = LAOHU521;
    if (left === middle && middle === right) return left === JACKPOT_SYMBOL ? reward.jackpot : reward.triple;
    const pair = left === middle || middle === right || left === right;
    return rule === LAOHU521.rewardRule && pair ? reward.pair : reward.distinct;
}

/** 大奖测试由 GameSession 核验环境权限，复用常规的单笔扣费与派奖。 */
export function playLaohu(state: GameState, random = Math.random, testJackpot = false) {
    requireRule(state.phase === "DAY" && (testJackpot || state.legacy.bestNight >= LAOHU521.unlockWaves),
        `守住第 ${LAOHU521.unlockWaves} 波后回村即可游玩`);
    const serial = (state.laohu521?.serial ?? 0) + 1;
    requireRule(Number.isSafeInteger(serial), "开机记录已达安全范围");
    const wallet = { coins: state.coins };
    spend(wallet, LAOHU521.price);
    const draw = () => LAOHU521.symbols[Math.floor(random() * LAOHU521.symbols.length)];
    const reels: LaohuReels = testJackpot ? [JACKPOT_SYMBOL, JACKPOT_SYMBOL, JACKPOT_SYMBOL] : [draw(), draw(), draw()];
    const { bonus } = LAOHU521;
    const cardCount = isLaohuJackpot(reels) && random() * 100 < bonus.chance ? bonus.count : 0;
    earnCoins(wallet, laohuCoins(reels));
    if (cardCount) awardHeroCards(state.heroCards!, bonus.hero, cardCount);
    state.coins = wallet.coins;
    state.laohu521 = { kind: "paid", serial, reels, rewardRule: LAOHU521.rewardRule, cardCount };
}
