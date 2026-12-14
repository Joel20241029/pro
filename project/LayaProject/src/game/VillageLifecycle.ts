import { QUALITY_CHANCE_SCALE, rollVillagerQuality, VILLAGER_QUALITY } from "../config/VillagerQuality";
import { ADULT_APPEARANCE, RULE, TRAIT_POOL, VILLAGER_NAMES } from "./GameConfig";
import { GameState, Person } from "./GameState";
import { SeededRandom } from "./SeededRandom";
import { nextSex, travelerDue } from "./Population";
import { person, capacity, nightVictoryReward } from "./VillageQueries";
import { autoAssignJobs, autoAssignNightDuties } from "./VillageJobs";
import { requireRule, newId, earnCoins } from "./VillageStateOps";
import { convertRapidCards } from "./PatrolSkills";
import { resolveHeroVictory } from "./HeroCollection";
/** 客满的定期来访已按原规则抽人并记入间隔，只把无法接纳的待办换成清晨消息。 */
export function summarizeFullHouseVisit(s: GameState) {
    if (s.choices[0]?.kind !== "TRAVELER" || s.people.length < capacity(s)) return;
    s.choices = s.choices.slice(1);
    s.summary += "有旅人经过，村中客满。";
}

export function finishNight(s: GameState, gate: number, operators: (string | null)[], liveTowers?: GameState["towers"], collected?: number) {
    requireRule(s.phase === "NIGHT" && s.night, "本场防守已经结算");
    s.gate = gate;
    s.towers.forEach((t, i) => {
        t.operator = operators[i];
        if (liveTowers?.[i].heldVacant) t.heldVacant = true;
        else if (liveTowers || t.operator !== null) delete t.heldVacant;
    });
    if (gate <= 0) {
        s.phase = "GAME_OVER";
        s.wave = null;
        s.night = null;
        convertRapidCards(s);
        s.summary = `守住 ${s.completed} 波，传承至第 ${s.stats.generation} 代，迎来 ${s.stats.births} 个孩子，${s.stats.retirees} 位村民荣休。`;
        return;
    }
    if (s.night.reward) earnCoins(s, nightVictoryReward(s, gate, collected).total);
    s.factory = { ...s.factory, batches: 0, earned: 0, elapsedMs: 0 };
    const world = new SeededRandom(s.rng.world);
    // 只递减入夜时已经在养老的人，新荣休者从下一夜开始计时，失败夜已在上方返回。
    for (const id of s.night.elders)
        person(s, id).elderNights--;
    const departed = s.night.elders.map(id => person(s, id)).filter(p => p.elderNights === 0), departedIds = departed.map(p => p.id);
    for (const id of s.night.adults)
        person(s, id).nights--;
    const grown: Person[] = [];
    for (const p of s.people) {
        if (!p.adult && ++p.growth >= RULE.growNights) {
            p.adult = true;
            p.nights = VILLAGER_QUALITY[p.quality].adultNights;
            p.job = "WAITING";
            grown.push(p);
        }
    }
    const retired = s.night.adults.map(id => person(s, id)).filter(p => p.nights === 0), retiredIds = retired.map(p => p.id);
    for (const p of retired) {
        p.elderNights = VILLAGER_QUALITY[p.quality].elderNights;
        p.job = "WAITING";
    }
    s.towers.forEach(t => {
        if (t.operator && retiredIds.includes(t.operator))
            t.operator = null;
    });
    if (s.patrol.captain && retiredIds.includes(s.patrol.captain)) s.patrol.captain = null;
    // 老人在村时保留婚姻和亲缘；寿终才腾出人口并解除婚姻。
    s.people = s.people.filter(p => !departedIds.includes(p.id));
    for (const p of s.people)
        p.ancestors = p.ancestors.filter(id => !departedIds.includes(id));
    s.families = s.families.filter(f => !f.partners.some(id => departedIds.includes(id)));
    autoAssignJobs(s);
    autoAssignNightDuties(s);
    s.stats.retirees += retired.length;
    s.legacy.retirees += retired.length;
    s.completed++;
    if (s.wave?.special) s.lastSpecialDay = s.day;
    s.day++;
    s.phase = "DAWN";
    s.wave = null;
    s.night = null;
    convertRapidCards(s);
    s.legacy.bestNight = Math.max(s.legacy.bestNight, s.completed);
    s.choices = [];
    if (travelerDue(s, capacity(s))) {
        s.lastTraveler = s.completed;
        const sex = nextSex(s.people, world, true);
        // 沿用先抽姓名、再抽品质的顺序，保持世界随机流。
        const name = VILLAGER_NAMES.traveler[world.range(VILLAGER_NAMES.traveler.length)];
        const quality = rollVillagerQuality(world.range(QUALITY_CHANCE_SCALE), s.completed, "traveler");
        const traveler: Person = { id: newId(s), name, sex, origin: "TRAVELER", quality, appearance: ADULT_APPEARANCE[sex], traits: world.choices(TRAIT_POOL, VILLAGER_QUALITY[quality].traitCount), generation: 1, parents: [], ancestors: [], adult: true, nights: VILLAGER_QUALITY[quality].adultNights, elderNights: 0, growth: 0, job: "WAITING" };
        s.choices.push({ kind: "TRAVELER", person: traveler });
    }
    s.rng.world = world.state;
    s.summary = `守村成功！${grown.length ? `${grown.length} 个孩子成年。` : ""}${retired.length ? `${retired.length} 位村民荣休，留村养老。` : ""}${departed.length ? `${departed.length} 位长辈安然辞世。` : ""}`;
    s.summary += resolveHeroVictory(s);
    summarizeFullHouseVisit(s);
}
