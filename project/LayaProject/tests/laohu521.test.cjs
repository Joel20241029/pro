const assert = require("node:assert/strict");
const { test } = require("node:test");
const read = name => require(`${process.env.DAIDAI_TEST_BUILD}/${name}.js`);
const { LAOHU521 } = read("config/Laohu521Config");
const { createGame } = read("game/VillageRules");
const { generateWave } = read("game/WaveGenerator");
const { laohuCoins, newLaohuReceipt, playLaohu } = read("game/Laohu521");
const { SaveStore } = read("storage/SaveStore");
const { GameSession } = read("game/GameSession");
const { validateState } = read("storage/StateValidation");

function village() {
    const state = createGame(31);
    state.completed = state.legacy.bestNight = LAOHU521.unlockWaves;
    state.day = LAOHU521.unlockWaves + 1;
    state.wave = generateWave(state);
    return state;
}

test("all 125 middle rows pay exactly one tier, including non-adjacent pairs", () => {
    const frequencies = new Map();
    for (const a of LAOHU521.symbols)
        for (const b of LAOHU521.symbols)
            for (const c of LAOHU521.symbols) {
                const reward = laohuCoins([a, b, c]);
                const unique = new Set([a, b, c]).size;
                assert.equal(reward, unique === 3 ? 0 : unique === 2 ? 1 : a === "erbai" ? 60 : 16);
                frequencies.set(reward, (frequencies.get(reward) ?? 0) + 1);
            }
    assert.deepEqual([...frequencies].sort((a, b) => a[0] - b[0]), [[0, 60], [1, 60], [16, 4], [60, 1]]);
    assert.equal([...frequencies].reduce((sum, [reward, frequency]) => sum + reward * frequency, 0) / 125, 1.472);
    assert.equal(LAOHU521.price, 2);
});

test("every paid round draws three new values and charges exactly once, without a daily limit", () => {
    const state = village(), initial = state.coins;
    const choices = [
        [.8, .8, .8, .59], [.01, .21, .61], [.21, .21, .01], [.61, .41, .21]
    ];
    const expected = [
        ["erbai", "erbai", "erbai"], ["bra", "socks", "slippers"],
        ["socks", "socks", "bra"], ["slippers", "shorts", "socks"]
    ];
    for (const [i, values] of choices.entries()) {
        const before = state.laohu521;
        let used = 0;
        playLaohu(state, () => values[used++]);
        assert.equal(used, values.length);
        assert.deepEqual(state.laohu521, { kind: "paid", serial: i + 1, reels: expected[i], rewardRule: LAOHU521.rewardRule, cardCount: i === 0 ? 1 : 0 });
        assert(newLaohuReceipt(before, state.laohu521));
        assert(!newLaohuReceipt(state.laohu521, { ...state.laohu521 }));
    }
    assert.equal(state.coins, initial - 4 * LAOHU521.price + 60 + 1);
    assert.equal(state.heroCards.cards[LAOHU521.bonus.hero], 1);
});

test("blocked phase and insufficient balance leave the round, wallet, and RNG untouched", () => {
    const state = village();
    let draws = 0;
    const rng = () => { draws++; return .1; };
    const locked = village();
    locked.legacy.bestNight = LAOHU521.unlockWaves - 1;
    assert.throws(() => playLaohu(locked, rng), /第 5 波/);
    assert.throws(() => playLaohu({ ...state, phase: "NIGHT" }, rng), /回村/);
    state.coins = LAOHU521.price - 1;
    assert.throws(() => playLaohu(state, rng), /还缺 1/);
    assert.equal(draws, 0);
    assert.equal(state.laohu521, undefined);
    assert.equal(state.coins, LAOHU521.price - 1);
});

test("the current reward rule validates card drops and rejects incomplete receipts", () => {
    const state = village();
    for (const receipt of [
        { date: "2026-12-08", plays: 2, reels: ["socks", "socks", "erbai"], settled: false },
        { kind: "paid", serial: 15, reels: ["bra", "socks", "shorts"] }
    ]) assert.throws(() => validateState({ ...state, laohu521: receipt }), /521存档无效/);
    playLaohu(state, () => .22);
    assert.equal(state.laohu521.serial, 1);
    assert.equal(state.laohu521.rewardRule, LAOHU521.rewardRule);
    validateState(state);
    assert.throws(() => validateState({ ...state, laohu521: { ...state.laohu521, cardCount: 1 } }), /521存档无效/);
    const historical = {kind:"paid", serial:1, reels:["erbai","erbai","erbai"], rewardRule:LAOHU521.previousRewardRule};
    validateState({ ...state, laohu521: historical });
    assert.throws(() => validateState({ ...state, laohu521: { ...historical, cardCount:1 } }), /521存档无效/);
    assert.throws(() => validateState({ ...state, laohu521: { ...state.laohu521, rewardRule: "unknown" } }), /521存档无效/);
});

test("V1 and V2 receipts keep the original payout on reload, including no pair refund", () => {
    const state = village();
    for (const version of [{ rewardRule: "TRIPLES_ONLY_V1" }, { rewardRule: "TRIPLES_WITH_HERO_CARD_V2", cardCount: 0 }]) {
        for (const a of LAOHU521.symbols)
            for (const b of LAOHU521.symbols)
                for (const c of LAOHU521.symbols) {
                    const reels = [a, b, c];
                    const receipt = { kind: "paid", serial: 4, reels, ...version };
                    validateState({ ...state, laohu521: receipt });
                    assert.equal(laohuCoins(reels, receipt.rewardRule), a === b && b === c ? a === "erbai" ? 60 : 16 : 0);
                }
    }
    const oldCard = { kind: "paid", serial: 5, reels: ["erbai", "erbai", "erbai"], rewardRule: LAOHU521.triplesCardRule };
    validateState({ ...state, laohu521: { ...oldCard, cardCount: 1 } });
    assert.throws(() => validateState({ ...state, laohu521: oldCard }), /521存档无效/);
    assert.throws(() => validateState({ ...state, laohu521: { ...oldCard, reels: ["erbai", "socks", "erbai"], cardCount: 1 } }), /521存档无效/);
});

test("a jackpot at the 60 percent boundary keeps the coin payout without a card", () => {
    const state = village(), before = state.coins;
    const draws = [.82, .82, .82, .6];
    playLaohu(state, () => draws.shift());
    assert.equal(state.coins, before - LAOHU521.price + LAOHU521.reward.jackpot);
    assert.equal(state.laohu521.cardCount, 0);
    assert.equal(state.heroCards.cards[LAOHU521.bonus.hero], undefined);
});

for (const { name, draws, reels, coins, cards } of [
    { name: "jackpot", draws: [.83, .83, .83, .59], reels: ["erbai", "erbai", "erbai"], coins: 60, cards: 1 },
    { name: "non-adjacent Erbai pair", draws: [.83, .21, .83], reels: ["erbai", "socks", "erbai"], coins: 1, cards: 0 }
]) test(`failed save retries the same ${name} without a second draw, debit or payout`, t => {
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
    let used = 0;
    const random = t.mock.method(Math, "random", () => draws[used++]);
    fail = true;
    game.useLaohu521();
    game.useLaohu521();
    assert.equal(random.mock.calls.length, draws.length);
    assert.equal(game.state.coins, balance);
    assert.equal(game.state.heroCards.cards[LAOHU521.bonus.hero], undefined);
    assert.equal(game.guides.get("game521Start"), 0);
    fail = false;
    game.retry();
    assert.equal(random.mock.calls.length, draws.length);
    assert.deepEqual(game.state.laohu521, { kind: "paid", serial: 1, reels, rewardRule: LAOHU521.rewardRule, cardCount: cards });
    const reopened = open();
    assert.equal(reopened.state.coins, balance - LAOHU521.price + coins);
    assert.equal(reopened.state.heroCards.cards[LAOHU521.bonus.hero], cards || undefined);
    assert.deepEqual(reopened.state.laohu521, game.state.laohu521);
    assert.equal(reopened.guides.get("game521Start"), 1);
    assert.throws(() => validateState({ ...game.state, laohu521: { ...game.state.laohu521, serial: 0 } }), /521存档无效/);
});

test("the jackpot test opens before wave five only in test mode and retries the same transaction", t => {
    let fail = false;
    const slots = new Map(), port = {
        read: key => slots.get(key) ?? null,
        write(key, value) { if (fail) throw new Error("simulated storage failure"); slots.set(key, value); }
    };
    const store = new SaveStore(port), initial = createGame(31);
    store.inspect(); store.prepare(initial); store.commit();
    const open = enabled => { const game = new GameSession(new SaveStore(port), undefined, enabled); game.load(); return game; };
    const release = open(false), original = [...slots];
    release.useLaohu521(true);
    assert.deepEqual([...slots], original);
    assert.equal(release.state.laohu521, undefined);

    const trial = open(true);
    trial.pause("CHOICE");
    trial.useLaohu521();
    assert.match(trial.error, /第 5 波/);
    const rng = t.mock.method(Math, "random", () => 0);
    fail = true; trial.useLaohu521(true); trial.useLaohu521(true);
    assert(trial.saves.pending);
    assert.equal(trial.state.coins, initial.coins);
    assert.deepEqual([...slots], original);
    fail = false; trial.retry();
    assert.equal(rng.mock.calls.length, 1);
    assert.deepEqual(trial.state.laohu521.reels, ["erbai", "erbai", "erbai"]);
    assert.equal(trial.state.laohu521.serial, 1);
    assert.equal(trial.state.legacy.bestNight, 0);
    assert.deepEqual(trial.state.openingGuide, initial.openingGuide);
    assert.equal(trial.guides.get("game521Start"), 0);
    assert.equal(open(true).state.coins, initial.coins - LAOHU521.price + LAOHU521.reward.jackpot);
    assert.equal(open(true).state.heroCards.cards[LAOHU521.bonus.hero], 1);

    trial.state.coins = 0;
    trial.useLaohu521(true);
    assert.match(trial.error, /还缺 2/);
    assert.equal(trial.state.laohu521.serial, 1);
});
