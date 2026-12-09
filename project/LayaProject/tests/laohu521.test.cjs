const assert = require("node:assert/strict");
const { test } = require("node:test");
const read = name => require(`${process.env.DAIDAI_TEST_BUILD}/${name}.js`);
const { LAOHU521 } = read("config/Laohu521Config");
const { createGame } = read("game/VillageRules");
const { generateWave } = read("game/WaveGenerator");
const { laohuCoins, laohuReceiptCoins, newLaohuReceipt, playLaohu } = read("game/Laohu521");
const { SaveStore } = read("storage/SaveStore");
const { GameSession } = read("game/GameSession");
const { validateState } = read("storage/StateValidation");

function village() {
    const state = createGame(31);
    state.completed = state.legacy.bestNight = 1;
    state.day = 2;
    state.wave = generateWave(state);
    return state;
}

test("only triples win and the one-coin price is close to the expected return", () => {
    const frequencies = new Map();
    for (const a of LAOHU521.symbols)
        for (const b of LAOHU521.symbols)
            for (const c of LAOHU521.symbols) {
                const reward = laohuCoins([a, b, c]);
                frequencies.set(reward, (frequencies.get(reward) ?? 0) + 1);
            }
    assert.deepEqual([...frequencies].sort((a, b) => a[0] - b[0]), [[0, 120], [16, 4], [60, 1]]);
    assert.equal([...frequencies].reduce((sum, [reward, frequency]) => sum + reward * frequency, 0) / 125, .992);
    assert.equal(LAOHU521.price, 1);
});

test("every paid round draws three new values and charges exactly once, without a daily limit", () => {
    const state = village(), initial = state.coins;
    const choices = [
        [.8, .8, .8], [.01, .21, .61], [.21, .21, .01], [.61, .41, .21]
    ];
    const expected = [
        ["erbai", "erbai", "erbai"], ["bra", "socks", "slippers"],
        ["socks", "socks", "bra"], ["slippers", "shorts", "socks"]
    ];
    for (const [i, values] of choices.entries()) {
        const before = state.laohu521;
        let used = 0;
        playLaohu(state, { type: "start" }, () => values[used++]);
        assert.equal(used, 3);
        assert.deepEqual(state.laohu521, { kind: "paid", serial: i + 1, reels: expected[i], rewardRule: LAOHU521.rewardRule });
        assert(newLaohuReceipt(before, state.laohu521));
        assert(!newLaohuReceipt(state.laohu521, { ...state.laohu521 }));
    }
    assert.equal(state.coins, initial - 4 * LAOHU521.price + 60);
});

test("blocked phase and insufficient balance leave the round, wallet, and RNG untouched", () => {
    const state = village();
    let draws = 0;
    const rng = () => { draws++; return .1; };
    assert.throws(() => playLaohu(createGame(2), { type: "start" }, rng), /首次守夜/);
    assert.throws(() => playLaohu({ ...state, phase: "NIGHT" }, { type: "start" }, rng), /白天/);
    state.coins = LAOHU521.price - 1;
    assert.throws(() => playLaohu(state, { type: "start" }, rng), /还缺 1/);
    assert.equal(draws, 0);
    assert.equal(state.laohu521, undefined);
    assert.equal(state.coins, LAOHU521.price - 1);
});

test("one pending legacy free round can be claimed, and settled old saves can start a paid round", () => {
    const state = village(), initial = state.coins;
    const legacy = { date: "2026-12-08", plays: 2, reels: ["socks", "socks", "erbai"], settled: false };
    state.laohu521 = legacy;
    validateState(state);
    assert.throws(() => playLaohu(state, { type: "start" }), /上一局/);
    playLaohu(state, { type: "claimLegacy" });
    assert.equal(state.coins, initial + 15);
    assert(newLaohuReceipt(legacy, state.laohu521));
    assert.throws(() => playLaohu(state, { type: "claimLegacy" }), /已经结算/);
    playLaohu(state, { type: "start" }, () => .22);
    assert.equal(state.laohu521.serial, 1);
    assert.equal(state.coins, initial + 15 - LAOHU521.price + 16);
    validateState(state);
});

test("old paid receipts keep their original payout, new receipts use triples only", () => {
    const state = village();
    const old = { kind: "paid", serial: 15, reels: ["bra", "socks", "shorts"] };
    state.laohu521 = old;
    validateState(state);
    assert.equal(laohuReceiptCoins(old), 5);
    assert.equal(laohuReceiptCoins({ ...old, reels: ["bra", "socks", "bra"] }), 15);
    assert.equal(laohuReceiptCoins({ ...old, reels: ["bra", "bra", "bra"] }), 30);
    const next = { ...old, rewardRule: LAOHU521.rewardRule };
    assert.equal(laohuReceiptCoins(next), 0);
    assert.equal(laohuReceiptCoins({ ...next, reels: ["bra", "socks", "bra"] }), 0);
    assert.equal(laohuReceiptCoins({ ...next, reels: ["bra", "bra", "bra"] }), 16);
    assert.throws(() => validateState({ ...state, laohu521: { ...old, rewardRule: "unknown" } }), /521存档无效/);
});

test("failed save retries the same paid receipt, without a second draw or debit", t => {
    const original = village(), balance = original.coins;
    let fail = false;
    const slots = new Map();
    const port = {
        read: key => slots.get(key) ?? null,
        write: (key, value) => {
            if (fail) throw new Error("simulated storage failure");
            slots.set(key, value);
        }
    };
    const store = new SaveStore(port);
    store.inspect(); store.prepare(original); store.commit();
    const open = () => { const game = new GameSession(new SaveStore(port)); game.load(); return game; };
    const game = open();
    const random = t.mock.method(Math, "random", () => .83);
    fail = true;
    game.useLaohu521({ type: "start" });
    game.useLaohu521({ type: "start" });
    assert.equal(random.mock.calls.length, 3);
    assert.equal(game.state.coins, balance);
    assert.equal(game.guides.get("game521Start"), 0);
    fail = false;
    game.retry();
    assert.equal(random.mock.calls.length, 3);
    assert.deepEqual(game.state.laohu521, { kind: "paid", serial: 1, reels: ["erbai", "erbai", "erbai"], rewardRule: LAOHU521.rewardRule });
    const reopened = open();
    assert.equal(reopened.state.coins, balance - LAOHU521.price + 60);
    assert.equal(reopened.guides.get("game521Start"), 1);
    assert.throws(() => validateState({ ...game.state, laohu521: { ...game.state.laohu521, serial: 0 } }), /521存档无效/);
});
