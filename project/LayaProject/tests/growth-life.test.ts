import { createGame, applyCommand, economy, finishNight } from "../src/game/VillageRules";
import { clone } from "../src/game/GameState";
import { RULE } from "../src/game/GameConfig";
import { enemyPower, gateCapacity, sewingSlots, residentialCost, factoryContribution, upgradeCost } from "../src/game/Growth";
import { maleBirthProbability, nextSex, travelerDue } from "../src/game/Population";
import { SeededRandom } from "../src/game/SeededRandom";
import { validateState } from "../src/storage/StateValidation";
import { generateWave } from "../src/game/WaveGenerator";
import { waveDifficulty } from "../src/game/WaveDifficulty";
import { BattleSimulation } from "../src/game/BattleSimulation";
import { GameSession } from "../src/game/GameSession";
import { SaveStore } from "../src/storage/SaveStore";
import { CAMP_STOPS, distance, VillageNavigation, VILLAGE_STOPS } from "../src/view/VillageScene";
import { VillagerMotion } from "../src/view/VillagerMotion";
import { VillagerThoughts } from "../src/view/VillagerThoughts";
import { SPEECH, VILLAGER_LINES } from "../src/view/config/VillagerSpeechConfig";
let passed = 0;
function ok(value: unknown, message = "assertion failed"): asserts value { if (!value) throw new Error(message); }
function equal(a: unknown, b: unknown) { ok(JSON.stringify(a) === JSON.stringify(b), `${JSON.stringify(a)} != ${JSON.stringify(b)}`); }
function test(name: string, run: () => void) { run(); passed++; console.log("PASS", name); }

test("Higher factory levels increase output and slots for one coin payment", () => {
    const s = createGame(1); s.coins = 600; s.factory.level = 2;
    const before = economy(s), cost = upgradeCost("FACTORY", s.factory.level), coins = s.coins;
    const p = s.people[0], contribution = factoryContribution(s, p);
    applyCommand(s, { type: "BUILD", kind: "FACTORY" });
    equal([s.factory.level, s.coins], [3, coins - cost.coins]);
    equal(factoryContribution(s, p), contribution + 1); ok(economy(s).sewing > before.sewing);
    equal([sewingSlots(3), sewingSlots(5), sewingSlots(1000)], [10, 14, RULE.populationCap]); validateState(s);
    s.coins = 0; const denied = JSON.stringify(s);
    try { applyCommand(s, { type: "BUILD", kind: "FACTORY" }); throw new Error("must reject"); }
    catch (e) { ok(String(e).includes(`还缺 ${upgradeCost("FACTORY", s.factory.level).coins} 尔币`)); }
    equal(JSON.stringify(s), denied);
});
test("Housing quotes scale with level; gate upgrades preserve existing damage", () => {
    const s = createGame(1);
    let prior = 0;
    for (const level of [1, 2, 50, 100]) { const c = residentialCost(level); ok(c.coins > prior); prior = c.coins; }
    s.coins = 300; s.gate = 110;
    applyCommand(s, { type: "BUILD", kind: "GATE" }); equal([gateCapacity(s), s.gate], [300, 210]);
    applyCommand(s, { type: "REPAIR" }); equal(s.gate, 270); validateState(s);
});
test("Stopped upgrading loses against a late wave; large progress stays finite and bounded", () => {
    ok(Number.isFinite(waveDifficulty(1000000).spawnTicks));
    for (const day of [1000, 10000]) {
        const s = createGame(9); s.day = day; s.completed = day - 1; s.legacy.bestNight = s.completed; s.wave = generateWave(s);
        ok(Number.isFinite(enemyPower(day)) && enemyPower(day) > enemyPower(day - 1)); validateState(s);
        applyCommand(s, { type: "NIGHT" }); const b = new BattleSimulation(s);
        while (!b.outcome && b.tick < 6000) b.step(); equal(b.outcome, "LOSE"); ok(b.enemies.length <= s.wave!.entries.length && s.wave!.entries.length === waveDifficulty(day, s.wave!.rhythm).count);
        ok(b.enemies.every(e => Number.isSafeInteger(e.hp)));
    }
});
test("Sex sampling avoids low-bit locking for same/different parental traits and skill draws", () => {
    for (const draws of [3, 4, 7, 10]) {
        const rng = new SeededRandom(123), sexes = new Set<string>(), s = createGame(1);
        for (let birth = 0; birth < 60; birth++) { sexes.add(nextSex(s.people, rng)); for (let i = 1; i < draws; i++) rng.next(); }
        equal(sexes.size, 2);
    }
    const s = createGame(1), allWomen = s.people.map(p => ({ ...p, sex: "FEMALE" as const }));
    equal(maleBirthProbability(s.people), .5); equal(maleBirthProbability(allWomen), .75); ok(Math.abs(maleBirthProbability(allWomen, true) - .85) < 1e-10);
    const a = new SeededRandom(25), b = new SeededRandom(25); nextSex(allWomen, a); b.next(); equal(a.state, b.state);
    const rng = new SeededRandom(71); let males = 0;
    for (let i = 0; i < 10000; i++) if (nextSex(allWomen, rng) === "MALE") males++;
    ok(males > 7200 && males < 7800, `biased distribution: ${males}`);
});
test("Emergency traveler fills missing adults, respects cooldown/capacity and does not reroll on reload", () => {
    const s = createGame(3); s.people = s.people.filter(p => p.sex === "MALE"); s.families = []; s.towers.forEach(t => t.operator = null);
    applyCommand(s, { type: "NIGHT" }); finishNight(s, s.gate, s.towers.map(t => t.operator));
    const q = s.choices.find(q => q.kind === "TRAVELER"); ok(q && q.kind === "TRAVELER"); equal(q.person.sex, "FEMALE"); equal(s.lastTraveler, 1);
    const reload = clone(s); validateState(reload); equal(reload.choices, s.choices); equal(reload.rng, s.rng);
    applyCommand(s, { type: "CHOOSE", value: "decline" }); equal(s.lastTraveler, 1);
    s.completed = 3; s.day = 4; equal(travelerDue(s, 8), false);
    s.completed = 4; s.day = 5; equal(travelerDue(s, 8), true);
    s.lastTraveler = 7; s.completed = 8; s.day = 9; equal(travelerDue(s, 8), false);
    s.lastTraveler = null; s.day = 3; equal(travelerDue(s, s.people.length), false);
});
test("Both legacy speed settings run at the same fixed rate including low-frame-rate step budget", () => {
    const results: string[] = [];
    for (const speed of [2, 3] as const) {
        const values = new Map<string, string>(), game = new GameSession(new SaveStore({ read: key => values.get(key) ?? null, write: (key, value) => { values.set(key, value); } }));
        const store = game.saves; store.inspect(); const legacy = createGame(123); legacy.settings.speed = speed; store.prepare(legacy); store.commit(); game.load(); game.command({ type: "NIGHT" });
        const b = game.battle!; for (let i = 0; i < 120 / RULE.battleSpeed; i++) game.update(.05);
        equal(b.tick, 120); results.push(JSON.stringify({ gate: b.gate, enemies: b.enemies, operators: b.operators }));
        game.pause("USER"); game.update(100); equal(b.tick, 120); game.resume("USER"); game.update(.25); equal(b.tick, 120 + 5 * RULE.battleSpeed);
        const live = game.battle; game.command({ type: "MUSIC", enabled: false }); ok(game.battle === live); equal(game.state!.settings.music, false);
    }
    equal(results[0], results[1]);
});
test("Camp has 20 unique navigable stops; newborn stays still while parents work", () => {
    const nav = new VillageNavigation(); equal(new Set(CAMP_STOPS.map(p => `${p.x}:${p.y}`)).size, 20); ok(CAMP_STOPS.every(p => nav.walkable(p)));
    {
        const s = createGame(4); applyCommand(s, { type: "BIRTH", family: s.families[0].id });
        const motion = new VillagerMotion(nav); motion.sync(s, s.towers); const baby = s.people[s.people.length - 1], original = { ...motion.get(baby.id) };
        for (let i = 0; i < 500; i++) motion.update(.1);
        equal([motion.get(baby.id).x, motion.get(baby.id).y], [original.x, original.y]);
        applyCommand(s, { type: "DRAW_CARDS", size: 1, starter: true, previousSerial: 0 });
        applyCommand(s, { type: "NIGHT" }); motion.sync(s, s.towers); for (let i = 0; i < 2000; i++) motion.update(.1);
        s.people.forEach(p => {
            const pose = motion.get(p.id);
            if (!p.adult) ok(!pose.walking && pose.clip === "villager_baby_idle");
            if (s.towers.some(t => t.operator === p.id)) ok(pose.insideTower);
            else ok(VILLAGE_STOPS.nightRest.some(at => distance(at, pose) < .01));
        });
        const bed = { ...motion.get(baby.id) };
        motion.sync(s, s.towers); motion.update(2);
        equal([motion.get(baby.id).x, motion.get(baby.id).y], [bed.x, bed.y]);
    }
});
test("Thoughts use short configurable lines, skip hidden speakers and keep a village-wide cooldown", () => {
    const s = createGame(7), thoughts = new VillagerThoughts(); thoughts.sync(s); const before = JSON.stringify(s);
    thoughts.update(s, SPEECH.initialWait + .1, () => false); equal(thoughts.current, null); equal(JSON.stringify(s), before);
    const p = s.people[0]; p.nights = 2; thoughts.sync(s); thoughts.update(s, .1, () => true);
    ok(thoughts.current?.priority); equal(thoughts.current!.id, p.id);
    ok(VILLAGER_LINES.retire.some(line => line === thoughts.current!.text));
    thoughts.update(s, 0, () => true); equal(thoughts.current!.remaining, 2);
    s.people = s.people.filter(q => q.id !== p.id); thoughts.sync(s); equal(thoughts.current, null);
    thoughts.update(s, SPEECH.idleMin - .1, () => true); equal(thoughts.current, null);
});
test("Full camps with many babies keep individual seats and stable birth locations across repeated syncs", () => {
    for (const adults of [1, 4, 10]) {
        const s = createGame(4), template = s.people[0]; s.families = []; s.towers.forEach(t => t.operator = null); s.phase = "NIGHT";
        s.people = Array.from({ length: 20 }, (_, i) => ({ ...clone(template), id: `1:${20000 + i}`, adult: i < adults,
            job: "WAITING" as const, nights: i < adults ? 12 : 0, growth: 0 }));
        const motion = new VillagerMotion(); motion.sync(s, s.towers);
        const babies = s.people.filter(p => !p.adult).map(p => ({ id: p.id, x: motion.get(p.id).x, y: motion.get(p.id).y }));
        for (let i = 0; i < 800; i++) { if (i % 40 === 0) motion.sync(s, s.towers); motion.update(.1); }
        for (const baby of babies) equal([motion.get(baby.id).x, motion.get(baby.id).y], [baby.x, baby.y]);
        for (const p of s.people.filter(p => p.adult)) {
            const at = motion.get(p.id); ok(!at.walking && !at.animated && at.clip.endsWith("_walk"));
        }
        for (let i = 0; i < s.people.length; i++) for (let j = i + 1; j < s.people.length; j++) ok(distance(motion.get(s.people[i].id), motion.get(s.people[j].id)) >= 22, "camp occupants overlap");
    }
});
console.log(`RESULT ${passed} growth/life checks passed`);
