const assert = require('node:assert/strict');
const { test } = require('node:test');
const read = file => require(`${process.env.DAIDAI_TEST_BUILD}/${file}.js`);
const { GameSession } = read('game/GameSession');
const { SaveStore } = read('storage/SaveStore');
const { createGame, applyCommand, economy, finishNight } = read('game/VillageRules');
const { sewingDayCap, sewingSlots, factoryContribution, upgradeCost } = read('game/Growth');
const { SEWING } = read('config/RuleConfig');
const { VILLAGER_QUALITY } = read('config/VillagerQuality');
const { generateWave } = read('game/WaveGenerator');
const { validateState } = read('storage/StateValidation');

function openVillage(initial = createGame(42)) {
    let fail = false;
    const values = new Map();
    const port = { read: key => values.get(key) ?? null, write(key, value) {
        if (fail) throw new Error('模拟写入中断');
        values.set(key, value);
    } };
    const store = new SaveStore(port);
    store.inspect();
    store.prepare(initial, 'NORMAL', true);
    store.commit();
    const open = () => {
        const game = new GameSession(new SaveStore(port), () => '2026-11-27');
        game.load();
        return game;
    };
    return { open, failWrites: enabled => { fail = enabled; } };
}
function advance(game, ms) {
    for (let elapsed = 0; elapsed < ms; elapsed += 250) game.update(.25);
}

test('factory raises jobs and victory contributions without replacing the current staff', () => {
    const s = createGame(5), p = s.people[0];
    const crew = s.people.filter(q => q.job === 'SEWING');
    assert.equal(crew.length, 6);
    assert.equal(sewingSlots(s.factory.level), 6);
    assert.equal(factoryContribution(s, p), 3);
    s.coins = 500;
    const price = upgradeCost('FACTORY', s.factory.level).coins;
    applyCommand(s, { type: 'BUILD', kind: 'FACTORY' });
    assert.equal(s.coins, 500 - price);
    assert.equal(sewingSlots(s.factory.level), 8);
    assert.equal(factoryContribution(s, p), 3);
    applyCommand(s, { type: 'BUILD', kind: 'FACTORY' });
    assert.equal(factoryContribution(s, p), 4);
    assert.deepEqual(s.people.filter(q => q.job === 'SEWING'), crew);
    const yields = Object.keys(VILLAGER_QUALITY).map(quality => factoryContribution(s, { ...p, quality }));
    assert.deepEqual(yields, [4, 5, 6, 7]);
    validateState(s);
});

test('daytime work never pays, and the locked victory reward survives write failure exactly once', () => {
    const fixture = openVillage(), game = fixture.open(), initial = game.state.coins;
    const forecast = economy(game.state);
    advance(game, SEWING.batchMs * SEWING.maxBatches);
    assert.equal(game.state.coins, initial);
    assert.equal(game.state.factory.batches, 0);
    game.command({ type: 'NIGHT' });
    assert.deepEqual(game.state.night.reward, forecast);
    fixture.failWrites(true);
    const battle = game.battle;
    battle.cursor = battle.base.wave.entries.length;
    game.update(.25);
    assert.equal(battle.outcome, 'WIN');
    assert(game.saves.pending);
    assert.equal(game.state.coins, initial);
    fixture.failWrites(false);
    game.retry();
    assert.equal(game.state.coins, initial + Math.floor(forecast.total * 1.5));
    advance(game, SEWING.batchMs * 2);
    assert.equal(fixture.open().state.coins, initial + Math.floor(forecast.total * 1.5));
});

test('legacy daytime earnings stay in the wallet; reloads and retreat never restart old batches', () => {
    const legacy = createGame(42), originalBalance = legacy.coins;
    const paid = sewingDayCap(legacy);
    legacy.coins += paid;
    legacy.factory = { level: 1, batches: 1, earned: paid, elapsedMs: 5000 };
    const fixture = openVillage(legacy), first = fixture.open();
    advance(first, SEWING.batchMs * 2);
    first.hide();
    const reloaded = fixture.open();
    assert.deepEqual(reloaded.state.factory, legacy.factory);
    reloaded.command({ type: 'NIGHT' });
    reloaded.pause('CHOICE');
    reloaded.abandonNight();
    assert.equal(reloaded.state.phase, 'DAY');
    advance(reloaded, SEWING.batchMs);
    assert.equal(reloaded.state.coins, originalBalance + paid);
    assert.deepEqual(reloaded.state.factory, legacy.factory);
});

test('victory pays the locked amount once; losses preserve earlier wallet earnings', () => {
    const state = createGame(9);
    state.factory.earned = sewingDayCap(state);
    state.factory.batches = 1;
    const forecast = economy(state), initial = state.coins;
    assert.deepEqual(forecast, { base: 46, sewing: 14, boss: 0, total: 60 });
    applyCommand(state, { type: 'NIGHT' });
    assert.equal(state.coins, initial);
    assert.deepEqual(state.night.reward, forecast);
    const existingNight = structuredClone(state);
    existingNight.night.reward = { base: 30, sewing: 14, boss: 0, total: 44 };
    const loaded = openVillage(existingNight).open().state;
    assert.deepEqual(economy(loaded), existingNight.night.reward);
    finishNight(loaded, 200, loaded.towers.map(t => t.operator));
    assert.equal(loaded.coins, initial + 66);
    const lost = structuredClone(state);
    finishNight(lost, 0, lost.towers.map(t => t.operator));
    assert.equal(lost.coins, initial);
    assert.equal(lost.factory.earned, sewingDayCap(lost));
    finishNight(state, 200, state.towers.map(t => t.operator));
    assert.equal(state.coins, initial + Math.floor(forecast.total * 1.5));
    assert.deepEqual(state.factory, { level: 1, batches: 0, earned: 0, elapsedMs: 0 });
    validateState(state);
});

test('victory grades use the final gate percent and credit the integer bonus with the frozen reward', () => {
    const state = createGame(42);
    applyCommand(state, { type: 'NIGHT' });
    state.night.reward = { base: 83, sewing: 10, boss: 12, total: 105 };
    const { nightVictoryReward } = read('game/VillageQueries');
    for (const [gate, stars, bonus] of [[0, 0, 0], [99, 1, 0], [100, 2, 26], [159, 2, 26], [160, 3, 52], [200, 3, 52]]) {
        const candidate = structuredClone(state);
        if (stars > 0) {
            const result = nightVictoryReward(candidate, gate);
            assert.equal(result.stars, stars);
            assert.equal(result.bonus, bonus);
            assert.equal(result.total, 105 + bonus);
        }
        finishNight(candidate, gate, candidate.towers.map(t => t.operator));
        assert.equal(candidate.coins, state.coins + (stars ? 105 + bonus : 0));
    }
});

test('boss pay remains separate and the dice can only stake up to 80 base coins', () => {
    const state = createGame(11);
    state.day = 48; state.completed = 47; state.wave = generateWave(state);
    const normal = economy(state);
    assert(normal.boss > 0);
    state.rewardDie = 6;
    const doubled = economy(state);
    state.rewardDie = 1;
    const halved = economy(state);
    assert.equal(doubled.total - normal.total, 80);
    assert.equal(normal.total - halved.total, 40);
    assert.equal(doubled.sewing, halved.sewing);
    assert.equal(doubled.boss, halved.boss);
});
