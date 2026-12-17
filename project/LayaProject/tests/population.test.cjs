const { test } = require('node:test');
const assert = require('node:assert/strict');
const read = file => require(`${process.env.DAIDAI_TEST_BUILD}/${file}.js`);
const { createGame, applyCommand, capacity, finishNight } = read('game/VillageRules');
const { residentialCost } = read('game/Growth');
const { RULE } = read('config/RuleConfig');
const { populationCounts, populationHint, settlePopulation } = read('game/Population');
const { validateState } = read('storage/StateValidation');
const { SaveStore } = read('storage/SaveStore');
const { GameSession } = read('game/GameSession');

function win(s) {
    if (s.wave.special) {
        const before = structuredClone(s.population);
        applyCommand(s, { type: 'NIGHT' });
        finishNight(s, s.gate, 0);
        validateState(s);
        assert.deepEqual(s.population, before);
        assert.equal(s.wave.special, undefined);
    }
    applyCommand(s, { type: 'NIGHT' });
    finishNight(s, s.gate, 0);
    validateState(s);
    applyCommand(s, { type: 'FINALIZE' });
    assert.equal(s.population.notice.day, s.completed);
    delete s.population.notice;
}

test('四胜后劳作、长幼、生活费与待领金额精确对应面板，结算只用开战人数', () => {
    const s = createGame(42);
    assert.deepEqual(populationCounts(s), { workers: 6, young: 0, elder: 0, total: 6, production: 24, expense: 6, net: 18 });
    assert.equal(capacity(s), 8);
    for (const [balance, births, credit] of [[18, 0, 3], [36, 1, 2], [53, 2, 1], [69, 2, 0]]) {
        win(s);
        assert.deepEqual([s.population.pending, s.stats.births, s.population.credit], [balance, births, credit]);
        assert.throws(() => finishNight(s, 200), /已经结算/);
    }
    assert.deepEqual(populationCounts(s), { workers: 6, young: 1, elder: 1, total: 8, production: 24, expense: 8, net: 16 });
    assert.equal(s.stats.retirees, 1);
    assert.match(populationHint(s), /1 波.*1 个孩子成年/);
    for (const key of ['people', 'families', 'factory', 'choices']) assert(!Object.hasOwn(s, key));
    assert.deepEqual(Object.keys(s.rng), ['world']);
});

test('劳作无随机抽取，满员丢弃完整出生名额，老人离村当夜可用其空床', () => {
    const s = createGame(16);
    const rng = structuredClone(s.rng);
    const ages = s.population.ages;
    ages.fill(0);
    ages[RULE.growNights] = 7;
    ages[ages.length - 1] = 1;
    s.population.credit = 3;
    const events = settlePopulation(s, populationCounts(s));
    assert.deepEqual(events, { grown: 0, retired: 0, departed: 1, born: 1 });
    assert.equal(s.population.credit, 2);
    assert.equal(settlePopulation(s, populationCounts(s)).born, 0);
    assert.equal(s.population.credit, 1);
    assert.equal(populationCounts(s).total, 8);
    assert.deepEqual(s.rng, rng);
});

test('生活费超过本夜产出不倒扣钱包与往期余额，孩子两夜成年、劳作十二夜、养老三夜', () => {
    const s = createGame(38);
    s.population.ages.fill(0);
    s.population.ages[0] = 1;
    s.population.pending = 12;
    for (let i = 0; i < 17; i++) {
        const { young, workers, elder } = populationCounts(s);
        assert.deepEqual([young, workers, elder], i < 2 ? [1,0,0] : i < 14 ? [0,1,0] : [0,0,1]);
        settlePopulation(s, populationCounts(s));
    }
    assert.equal(s.coins, RULE.initialCoins);
    assert.equal(s.population.pending, 12 + 12 * 3);
    assert.equal(populationCounts(s).total, 0);
    assert.equal(s.stats.retirees, 1);
});

test('扩建按次收款，连续四百夜的人口越过 107 后仍可增长，存档只占固定 17 个年龄段', () => {
    const s = createGame(7);
    for (let level = 1; level <= 400; level++) {
        const coins = 35 + 2 * (level - 1);
        assert.deepEqual(residentialCost(s.houses), { coins });
        s.coins = coins - 1;
        assert.throws(() => applyCommand(s, { type: 'BUILD', kind: 'HOUSE' }), /还缺/);
        assert.equal(s.houses, level);
        s.coins = coins;
        applyCommand(s, { type: 'BUILD', kind: 'HOUSE' });
        assert.equal(s.coins, 0);
        assert.equal(capacity(s), 8 + level);
        win(s);
        if (level === 150) assert(populationCounts(s).total > 107);
        assert(populationCounts(s).total <= capacity(s));
    }
    assert(populationCounts(s).total >= 400);
    assert.equal(s.population.ages.length, 17);
    const map = new Map(), port = { read: k => map.get(k) ?? null, write: (k,v) => map.set(k,v) };
    const store = new SaveStore(port);
    store.inspect();
    store.prepare(s);
    store.commit();
    const game = new GameSession(new SaveStore(port));
    game.load();
    assert.deepEqual(game.state.population, s.population);
    const wallet = game.state.coins;
    game.claimLabor();
    assert.equal(game.state.coins, wallet + s.population.pending);
    assert.equal(game.state.population.pending, 0);
    assert.equal(game.takeLaborFeedback(), s.population.pending);
    game.claimLabor();
    assert.equal(game.takeLaborFeedback(), 0);
});

test('失守不老化、不生育、不发劳作奖励或提示，重开保留历史最高波次', () => {
    const s = createGame(1);
    win(s);
    win(s);
    const before = structuredClone(s.population);
    applyCommand(s, { type: 'NIGHT' });
    finishNight(s, 0);
    validateState(s);
    assert.deepEqual(s.population, before);
    assert(!s.population.notice);
    const next = createGame(2, s.legacy);
    win(next);
    assert.equal(next.population.pending, 18);
    assert.equal(next.legacy.bestNight, 2);
});
