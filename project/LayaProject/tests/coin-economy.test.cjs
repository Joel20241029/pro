const assert = require('node:assert/strict');
const { test } = require('node:test');
const read = file => require(`${process.env.DAIDAI_TEST_BUILD}/${file}.js`);
const { GameSession } = read('game/GameSession');
const { SaveStore } = read('storage/SaveStore');
const { createGame, applyCommand, economy, finishNight } = read('game/VillageRules');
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

test('daytime work never pays, and the locked victory reward survives write failure exactly once', () => {
    const fixture = openVillage(), game = fixture.open(), initial = game.state.coins;
    const forecast = economy(game.state);
    advance(game, 120000);
    assert.equal(game.state.coins, initial);
    assert.equal(game.state.population.pending, 0);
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
    assert.equal(game.state.population.pending, 18);
    advance(game, 60000);
    assert.equal(fixture.open().state.coins, initial + Math.floor(forecast.total * 1.5));
});

test('victory pays the locked amount once; losses preserve earlier wallet earnings', () => {
    const state = createGame(9);
    const forecast = economy(state), initial = state.coins;
    assert.deepEqual(forecast, { base: 46, boss: 0, total: 46 });
    applyCommand(state, { type: 'NIGHT' });
    assert.equal(state.coins, initial);
    assert.deepEqual(state.night.reward, forecast);
    const existingNight = structuredClone(state);
    existingNight.night.reward = { base: 30, boss: 0, total: 30 };
    const loaded = openVillage(existingNight).open().state;
    assert.deepEqual(economy(loaded), existingNight.night.reward);
    finishNight(loaded, 200);
    assert.equal(loaded.coins, initial + 45);
    const lost = structuredClone(state);
    finishNight(lost, 0);
    assert.equal(lost.coins, initial);
    assert.deepEqual(lost.population, state.population);
    finishNight(state, 200);
    assert.equal(state.coins, initial + Math.floor(forecast.total * 1.5));
    assert.equal(state.population.pending, 18);
    validateState(state);
});

test('victory grades use the final gate percent and credit the integer bonus with the frozen reward', () => {
    const state = createGame(42);
    applyCommand(state, { type: 'NIGHT' });
    state.night.reward = { base: 93, boss: 12, total: 105 };
    const { nightVictoryReward } = read('game/VillageQueries');
    for (const [gate, stars, bonus] of [[0, 0, 0], [99, 1, 0], [100, 2, 26], [159, 2, 26], [160, 3, 52], [200, 3, 52]]) {
        const candidate = structuredClone(state);
        if (stars > 0) {
            const result = nightVictoryReward(candidate, gate);
            assert.equal(result.stars, stars);
            assert.equal(result.bonus, bonus);
            assert.equal(result.total, 105 + bonus);
        }
        finishNight(candidate, gate);
        assert.equal(candidate.population.pending, stars ? 18 : 0);
        assert.equal(candidate.coins, state.coins + (stars ? 105 + bonus : 0));
    }
});

test('boss pay and labor income remain separate from base coins', () => {
    const state = createGame(11);
    state.day = 48; state.completed = 47; state.wave = generateWave(state);
    const normal = economy(state);
    assert(normal.boss > 0);
    assert.equal(normal.total, normal.base + normal.boss);
});
