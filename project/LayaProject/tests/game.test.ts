import { NIGHT_PACE } from "../src/config/RuleConfig";
import { waveDifficulty } from "../src/game/WaveDifficulty";
import { createGame, applyCommand } from "../src/game/VillageRules";
import { SeededRandom } from "../src/game/SeededRandom";
import { BattleSimulation } from "../src/game/BattleSimulation";
import { GameSession } from "../src/game/GameSession";
import { generateWave } from "../src/game/WaveGenerator";
import { ENEMIES, RULE } from "../src/game/GameConfig";
import { canonical, crc32, SaveStore, StoragePort } from "../src/storage/SaveStore";
import { validateState } from "../src/storage/StateValidation";
let passed = 0;
function ok(v: unknown, message = "assertion failed"): asserts v { if (!v) throw new Error(message); }
function equal(a: unknown, b: unknown) { ok(JSON.stringify(a) === JSON.stringify(b), `${JSON.stringify(a)} != ${JSON.stringify(b)}`); }
function rejects(f: () => void) { let threw = false; try { f(); } catch { threw = true; } ok(threw, "expected rejection"); }
function test(name: string, f: () => void) { f(); passed++; console.log("PASS", name); }
class MemoryStore implements StoragePort {
    values = new Map<string, string>(); writes = 0; fail: "NONE" | "BEFORE" | "AFTER" | "READ" = "NONE";
    read(key: string) { if (this.fail === "READ") throw new Error("read failure"); return this.values.has(key) ? this.values.get(key)! : null; }
    write(key: string, raw: string) { if (this.fail === "BEFORE") throw new Error("quota failure"); this.writes++; this.values.set(key, raw); if (this.fail === "AFTER") throw new Error("write completed, callback lost"); }
}
test("LCG fixed vector, canonical UTF8 and CRC", () => {
    const r = new SeededRandom(1); equal(Array.from({ length: 5 }, () => r.next()), [1015568748, 1586005467, 2165703038, 3027450565, 217083232]);
    equal(crc32("123456789"), "cbf43926"); equal(canonical({ b: 2, a: "村" }), '{"a":"村","b":2}'); rejects(() => canonical({ a: undefined }));
});
test("Fixed founders and valid first night", () => { const s = createGame(1); validateState(s); equal(s.population.ages.reduce((n, count) => n + count, 0), 6); applyCommand(s, { type: "NIGHT" }); validateState(s); });
test("Wave budget and object limits over 10,000 days", () => {
    const s = createGame(11);
    for (let d = 1; d <= 1000; d++) { s.day = d; const w = generateWave(s); equal(w.entries.reduce((a, e) => a + ENEMIES[e.kind].cost, 0), w.budget); equal(w.entries.length, waveDifficulty(d, w.rhythm).count); equal(w.entries.filter(e => ENEMIES[e.kind].boss).length, d % 12 === 0 ? 1 : 0); }
});
test("Initial battle is winnable, replay is deterministic", () => {
    const s = createGame(7); applyCommand(s, { type: "NIGHT" }); const a = new BattleSimulation(s), b = new BattleSimulation(s);
    while (!a.outcome && a.tick < 6000) a.step(); while (!b.outcome && b.tick < 6000) b.step();
    equal(a.outcome, "WIN"); equal([a.tick, a.gate], [b.tick, b.gate]); equal(a.pendingCount, 0);
});
test("Gate arrival loss precedes a tower firing in same tick", () => {
    const s = createGame(1); applyCommand(s, { type: "NIGHT" }); const b = new BattleSimulation(s); b.gate = 1;
    b.enemies.push({ appearanceSeed: 1, seq: 100, kind: "enemy_raider", progress: b.road.length - .1, hp: 1, maxHp: 1, speed: 36, slow: 0, slowTicks: 0, walkDistance: 0, born: 0, summoned: 0 }); b.step(); equal(b.outcome, "LOSE"); equal(b.shots.length, 0);
});
test("Save write-before failure preserves candidate and retries once", () => {
    const m = new MemoryStore(), store = new SaveStore(m); equal(store.inspect().kind, "new"); store.prepare(createGame(1)); m.fail = "BEFORE"; rejects(() => store.commit()); const raw = store.pending!.raw; m.fail = "NONE"; store.commit(); equal(m.writes, 1); equal([...m.values.values()][0], raw); equal(new SaveStore(m).inspect().kind, "ready");
});
test("Save write-after failure is acknowledged without second write", () => {
    const m = new MemoryStore(), store = new SaveStore(m); store.inspect(); store.prepare(createGame(1)); m.fail = "AFTER"; rejects(() => store.commit()); m.fail = "NONE"; store.commit(); equal(m.writes, 1);
});
test("Read errors, corruption, future versions and conflicts stay distinct", () => {
    const m = new MemoryStore(), store = new SaveStore(m); store.inspect(); store.prepare(createGame(1)); store.commit();
    m.fail = "READ"; rejects(() => store.inspect()); m.fail = "NONE";
    m.values.set("daidai_village.save.b", "broken"); equal(store.inspect().kind, "recover");
    const { checksum, ...body } = JSON.parse(m.values.get("daidai_village.save.a")!);
    body.schemaVersion++;
    m.values.set("daidai_village.save.b", canonical({ ...body, checksum: crc32(canonical(body)) }));
    equal(store.inspect().kind, "incompatible");
});
test("Concurrent valid save is never overwritten", () => {
    const m = new MemoryStore(), a = new SaveStore(m), b = new SaveStore(m); a.inspect(); b.inspect(); a.prepare(createGame(1)); b.prepare(createGame(2)); b.commit(); const before = [...m.values.values()][0]; rejects(() => a.commit()); equal([...m.values.values()][0], before);
});
test("Night settings save keeps live battle; reload replays baseline", () => {
    const m = new MemoryStore(), g = new GameSession(new SaveStore(m)); g.load(); g.newVillage(); g.command({ type: "NIGHT" }); for (let i = 0; i < 100; i++) g.update(.05); const live = g.battle;
    g.command({ type: "MUSIC", enabled: false }); ok(g.battle === live); const reloaded = new GameSession(new SaveStore(m)); reloaded.load(); equal(reloaded.battle!.tick, 0); equal(reloaded.state!.settings.speed, RULE.battleSpeed);
});
test("Background/resume and panel pause cannot erase user pause", () => {
    const g = new GameSession(new SaveStore(new MemoryStore())); g.load(); g.newVillage(); g.enter(); g.claimDailyRation(); g.command({ type: "NIGHT" }); g.pause("USER"); g.hide(); g.show(); g.resume("CHOICE"); g.update(2); equal(g.battle!.tick, 0); g.resume("WAIT_RESUME"); g.update(2); equal(g.battle!.tick, 0); g.resume("USER"); g.update(.05); equal(g.battle!.tick, Math.floor(NIGHT_PACE.normal));
});
test("Repeated command errors each notify the Tip without changing saved business state", () => {
    const m = new MemoryStore(), g = new GameSession(new SaveStore(m)); g.load(); g.newVillage();
    g.state!.coins = 0; const before = JSON.stringify(g.state), revision = g.errorRevision, writes = m.writes;
    g.command({ type: "BUILD", kind: "HOUSE" }); const message = g.error;
    ok(message.length > 0); equal(g.errorRevision, revision + 1);
    g.command({ type: "BUILD", kind: "HOUSE" }); equal(g.error, message); equal(g.errorRevision, revision + 2);
    g.hide(); g.show(); equal(g.errorRevision, revision + 2);
    equal(JSON.stringify(g.state), before); equal(m.writes, writes);
});
console.log(`RESULT ${passed} checks passed`);
