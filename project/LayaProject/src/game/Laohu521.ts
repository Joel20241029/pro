import { LAOHU521, type LaohuSymbol } from "../config/Laohu521Config";
import type { GameState } from "./GameState";
import { earnCoins, requireRule, spend } from "./VillageStateOps";

export type LaohuReels = readonly [LaohuSymbol, LaohuSymbol, LaohuSymbol];
export type LaohuAction = { type: "start" } | { type: "claimLegacy" };
interface LegacyLaohuRound {
    date: string;
    plays: number;
    reels: LaohuReels;
    settled: boolean;
}
interface PaidLaohuRound {
    kind: "paid";
    serial: number;
    reels: LaohuReels;
}
export type LaohuRound = LegacyLaohuRound | PaidLaohuRound;

export function isPaidLaohu(receipt: LaohuRound | undefined): receipt is PaidLaohuRound {
    return !!receipt && "kind" in receipt && receipt.kind === "paid";
}

/** 只供发起动作的面板识别相邻提交，活动内的刷新和旧局回放不视作新结果。 */
export function newLaohuReceipt(before: LaohuRound | undefined, after: LaohuRound | undefined) {
    if (isPaidLaohu(after)) return !isPaidLaohu(before) || after.serial > before.serial;
    return !!after?.settled && !!before && !isPaidLaohu(before) && !before.settled &&
        after.date === before.date && after.plays === before.plays;
}

export function laohuCoins([left, middle, right]: LaohuReels) {
    const reward = LAOHU521.reward;
    if (left === middle && middle === right) return left === "erbai" ? reward.jackpot : reward.triple;
    return left === middle || middle === right || left === right ? reward.pair : reward.distinct;
}

export function playLaohu(state: GameState, action: LaohuAction, random = Math.random) {
    requireRule(state.phase === "DAY" && state.legacy.bestNight >= LAOHU521.unlockWaves,
        "请在首次守夜胜利后的白天游玩");
    const receipt = state.laohu521;
    if (action.type === "claimLegacy") {
        requireRule(receipt && !isPaidLaohu(receipt) && !receipt.settled, "上一局已经结算");
        earnCoins(state, laohuCoins(receipt.reels));
        state.laohu521 = { ...receipt, settled: true };
        return;
    }
    requireRule(!receipt || isPaidLaohu(receipt) || receipt.settled, "请先收下上一局");
    const serial = isPaidLaohu(receipt) ? receipt.serial + 1 : 1;
    requireRule(Number.isSafeInteger(serial), "开机记录已达安全范围");
    const wallet = { coins: state.coins };
    spend(wallet, LAOHU521.price);
    const draw = () => LAOHU521.symbols[Math.floor(random() * LAOHU521.symbols.length)];
    const reels: LaohuReels = [draw(), draw(), draw()];
    earnCoins(wallet, laohuCoins(reels));
    state.coins = wallet.coins;
    state.laohu521 = { kind: "paid", serial, reels };
}
