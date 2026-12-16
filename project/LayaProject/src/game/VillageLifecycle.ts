import type { GameState } from "./GameState";
import { settlePopulation, populationCounts } from "./Population";
import { nightVictoryReward } from "./VillageQueries";
import { requireRule, earnCoins } from "./VillageStateOps";
import { resolveHeroVictory } from "./HeroCollection";

export function finishNight(s: GameState, gate: number, collected?: number, trial = false) {
    requireRule(s.phase === "NIGHT" && s.night, "本场防守已经结算");
    s.gate = gate;
    if (gate <= 0) {
        s.phase = "GAME_OVER";
        s.wave = null;
        s.night = null;
        s.summary = `守住 ${s.completed} 波，村民 ${populationCounts(s).total} 人，迎来 ${s.stats.births} 个孩子，${s.stats.retirees} 位村民荣休。`;
        return;
    }
    earnCoins(s, nightVictoryReward(s, gate, collected).total);
    // 隔离试战和预演不产生正式村庄劳作记录。
    const events = trial ? undefined : settlePopulation(s, s.night.labor);
    s.completed++;
    if (s.wave?.special) s.lastSpecialDay = s.day;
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
    s.summary += resolveHeroVictory(s);
}
