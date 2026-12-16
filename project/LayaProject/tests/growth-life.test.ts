import { NIGHT_PACE } from "../src/config/RuleConfig";
import { createGame, applyCommand } from "../src/game/VillageRules";
import { RULE } from "../src/game/GameConfig";
import { enemyPower, gateCapacity, residentialCost } from "../src/game/Growth";
import { validateState } from "../src/storage/StateValidation";
import { generateWave } from "../src/game/WaveGenerator";
import { waveDifficulty } from "../src/game/WaveDifficulty";
import { BattleSimulation } from "../src/game/BattleSimulation";
import { GameSession } from "../src/game/GameSession";
import { SaveStore } from "../src/storage/SaveStore";
let passed = 0;
function ok(value: unknown, message = "assertion failed"): asserts value { if (!value) throw new Error(message); }
function equal(a: unknown, b: unknown) { ok(JSON.stringify(a) === JSON.stringify(b), `${JSON.stringify(a)} != ${JSON.stringify(b)}`); }
function test(name: string, run: () => void) { run(); passed++; console.log("PASS", name); }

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
test("Current saves replay a fixed rate including low-frame-rate step budget", () => {
    const results: string[] = [];
    for (const music of [false, true]) {
        const values = new Map<string, string>(), game = new GameSession(new SaveStore({ read: key => values.get(key) ?? null, write: (key, value) => { values.set(key, value); } }));
        const store = game.saves; store.inspect(); const state = createGame(123); state.settings.music = music; store.prepare(state); store.commit(); game.load(); game.command({ type: "NIGHT" });
        const b = game.battle!; for (let i = 0; i < 120 / NIGHT_PACE.normal; i++) game.update(.05);
        equal(b.tick, 120); results.push(JSON.stringify({ gate: b.gate, enemies: b.enemies }));
        game.pause("USER"); game.update(100); equal(b.tick, 120); game.resume("USER"); game.update(.25); equal(b.tick, 120 + 5 * NIGHT_PACE.normal);
        const live = game.battle; game.command({ type: "MUSIC", enabled: false }); ok(game.battle === live); equal(game.state!.settings.music, false);
    }
    equal(results[0], results[1]);
});
console.log(`RESULT ${passed} growth/life checks passed`);
