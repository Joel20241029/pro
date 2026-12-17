import type { GameState } from "./GameState";
import { settlePopulation } from "./Population";
import { DEFEAT_GATE } from "../config/RuleConfig";
import { nightVictoryReward } from "./VillageQueries";
import { requireRule, earnCoins } from "./VillageStateOps";
import { advanceHeroAge } from "./HeroCollection";
import { generateWave } from "./WaveGenerator";

/** 退出或附加关失守时恢复战前村务。只有附加关可撤销已落盘的首发弹药扣次。 */
export function restoreNightStart(s: GameState) {
    const night = s.night!, back = night.returnPoint!;
    s.coins = back.coins;
    s.gate = back.gate;
    if (back.dailyTasks) s.dailyTasks = back.dailyTasks;
    else delete s.dailyTasks;
    if (s.wave?.special && night.ammoSpent?.length) {
        for (const kind of night.ammoSpent) s.ammoSupply![kind]++;
        night.ammoSpent = [];
    }
}

export function finishNight(s: GameState, gate: number, collected?: number, trial = false) {
    requireRule(s.phase === "NIGHT" && s.night, "本场防守已经结算");
    const special = s.wave?.special;
    if (special) {
        if (gate > 0) {
            earnCoins(s, nightVictoryReward(s, gate, collected).total);
            delete s.handaNightReady;
            s.gate = s.night.returnPoint!.gate;
            s.summary = "附加关挑战成功！";
        } else {
            restoreNightStart(s);
            s.summary = "挑战结束，本次未获得奖励\n连胜和资源已保留";
        }
        // 正式编队在排期时已推进过一次世界序列。旧档缺少排期前种子，用现有种子在副本中补排。
        s.wave = generateWave({ ...s, rng: { world: special.ordinarySeed ?? s.rng.world } });
        s.lastSpecialDay = s.day;
        s.phase = "DAY";
        s.night = null;
        return;
    }
    delete s.handaNightReady;
    if (gate <= 0) {
        // 正式失守不进入清晨，保留本波编队和世界种子。已开火弹药及已启用的夜景不返还。
        s.gate = DEFEAT_GATE;
        s.phase = "DAY";
        s.night = null;
        s.defeats++;
        s.summary = `第 ${s.day} 波失守，城门剩余 ${s.gate} 点耐久。` + advanceHeroAge(s);
        return;
    }
    s.gate = gate;
    earnCoins(s, nightVictoryReward(s, gate, collected).total);
    // 隔离试战和预演不产生正式村庄劳作记录。
    const events = trial ? undefined : settlePopulation(s, s.night.labor);
    s.completed++;
    s.day++;
    s.phase = "DAWN";
    s.wave = null;
    s.night = null;
    s.legacy.bestNight = Math.max(s.legacy.bestNight, s.completed);
    s.summary = "守村成功！";
    if (events) {
        const { grown, retired, departed, born } = events;
        if (grown) s.summary += `${grown} 个孩子成年。`;
        if (retired) s.summary += `${retired} 位村民荣休。`;
        if (departed) s.summary += `${departed} 位长辈安然辞世。`;
        if (born) s.summary += `迎来 ${born} 个孩子。`;
    }
    s.summary += advanceHeroAge(s);
}
