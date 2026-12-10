const { test } = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const build = process.env.DAIDAI_TEST_BUILD;
const { GameSession } = require(path.join(build, 'game/GameSession.js'));
const { SaveStore } = require(path.join(build, 'storage/SaveStore.js'));
const { CHICKEN_STREAK: event } = require(path.join(build, 'config/ChickenStreakConfig.js'));
const { createGame } = require(path.join(build, 'game/VillageRules.js'));
const { prepareTestOpening, setTestWave } = require(path.join(build, 'game/TestTools.js'));
const { validateState } = require(path.join(build, 'storage/StateValidation.js'));

function village(completed) {
    const state = createGame(13);
    prepareTestOpening(state);
    setTestWave(state, completed + 1);
    const values = new Map();
    let fail = false;
    const port = {
        read: key => values.get(key) ?? null,
        write: (key, value) => {
            if (fail && key.includes('save.')) throw new Error('storage unavailable');
            values.set(key, value);
        },
        remove: key => values.delete(key)
    };
    const save = new SaveStore(port);
    assert.equal(save.inspect().kind, 'new');
    save.prepare(state);
    save.commit();
    const open = (testTools = false) => {
        const game = new GameSession(new SaveStore(port), undefined, testTools);
        game.load();
        assert.equal(game.error, '');
        return game;
    };
    return { open, failWrites: value => { fail = value; } };
}

function join(game, random) {
    const original = Math.random;
    Math.random = () => random;
    try { game.joinChickenStreak(); }
    finally { Math.random = original; }
}

function battle(game) {
    game.command({ type: 'NIGHT' });
    assert(game.battle, game.error);
    return game.battle;
}

function win(game) {
    const simulation = battle(game);
    simulation.cursor = simulation.base.wave.entries.length;
    game.update(.1);
    assert.equal(simulation.outcome, 'WIN');
    if (game.state.phase === 'DAWN') game.command({ type: 'CHOOSE', value: 'decline' });
    assert.equal(game.state.phase, 'DAY', game.error);
}

test('chicken streak unlocks for the current village and stores the original random target on save retry', () => {
    const { open, failWrites } = village(event.unlockWaves - 1);
    const game = open();
    join(game, 0);
    assert.equal(game.state.chickenStreak, undefined);
    win(game);
    assert.equal(game.state.chickenStreak, undefined);
    const coins = game.state.coins;
    failWrites(true);
    join(game, 0);
    assert.equal(game.saves.pending.state.chickenStreak.target, event.minimumTarget);
    join(game, .99999);
    failWrites(false);
    game.retry();
    assert.deepEqual(open().state.chickenStreak, { target: event.minimumTarget, wins: 0, shown: 0 });
    assert.equal(game.state.coins, coins);
});

test('victories and shown progress persist, and wallet credit and claim are committed together once', () => {
    const { open, failWrites } = village(event.unlockWaves);
    let game = open();
    join(game, .99999);
    assert.equal(game.state.chickenStreak.target, event.maximumTarget);
    for (let i = 1; i <= event.maximumTarget; i++) {
        win(game);
        game = open();
        const streak = game.state.chickenStreak;
        assert.deepEqual(streak, { target: event.maximumTarget, shown: i - 1, wins: i });
        game.claimChickenStreak(streak);
        assert.equal(game.state.chickenStreak, streak);
        game.acknowledgeChickenStreak(streak);
        assert.equal(game.state.chickenStreak.shown, i);
    }
    const coins = game.state.coins;
    const streak = game.state.chickenStreak;
    failWrites(true);
    game.claimChickenStreak(streak);
    assert.equal(game.state.coins, coins);
    assert.deepEqual(open().state.chickenStreak, streak);
    failWrites(false);
    game.retry();
    game.claimChickenStreak(streak);
    assert.equal(open().state.chickenStreak, undefined);
    assert.equal(open().state.coins, coins + event.maximumTarget * event.coinsPerWave);
});

test('same-wave restart preserves progress, retreat clears the attempt, and a new village relocks', () => {
    const { open } = village(event.unlockWaves);
    let game = open();
    join(game, 0);
    win(game);
    game.acknowledgeChickenStreak(game.state.chickenStreak);
    const firstBattle = battle(game);
    game.pause('CHOICE');
    game.abandonNight('RESTART', firstBattle);
    assert.notEqual(game.battle, firstBattle);
    game = open();
    assert.deepEqual(game.state.chickenStreak, { target: event.minimumTarget, wins: 1, shown: 1 });
    game.pause('CHOICE');
    game.abandonNight('VILLAGE');
    assert.equal(game.state.phase, 'DAY');
    assert.equal(open().state.chickenStreak.failed, true);
    game.acknowledgeChickenStreak(game.state.chickenStreak);
    join(game, .99999);
    assert.equal(game.state.chickenStreak.target, event.maximumTarget);
    battle(game).gate = 0;
    game.update(.1);
    assert.equal(open().state.phase, 'GAME_OVER');
    assert.equal(open().state.chickenStreak.failed, true);
    game.newVillage();
    assert.equal(open().state.completed, 0);
    assert.equal(open().state.chickenStreak, undefined);
    join(game, 0);
    assert.equal(game.state.chickenStreak, undefined);
});

test('streak validation rejects invalid ranges, playback ahead of wins, and data below the unlock', () => {
    const { open } = village(event.unlockWaves + 1);
    const state = open().state;
    for (const streak of [
        { target: 6, wins: 0, shown: 0 }, { target: 13, wins: 0, shown: 0 },
        { target: 7, wins: 0, shown: 1 }, { target: 7, wins: 2, shown: 0 }
    ]) assert.throws(() => validateState({ ...state, chickenStreak: streak }), /鸡头连胜/);
    const below = village(event.unlockWaves - 1).open().state;
    assert.throws(() => validateState({ ...below, chickenStreak: { target: 7, wins: 0, shown: 0 } }), /鸡头连胜/);
});

test('a backwards test jump before unlock uses the isolated village and preserves the actual streak', () => {
    const { open } = village(event.unlockWaves);
    const game = open(true);
    join(game, 0);
    win(game);
    game.acknowledgeChickenStreak(game.state.chickenStreak);
    const streak = game.state.chickenStreak;
    game.pause('CHOICE');
    game.runTestAction({ type: 'wave', wave: event.unlockWaves });
    assert.equal(game.temporaryTestActive, true, game.error);
    assert.equal(game.state.chickenStreak, undefined);
    assert.deepEqual(open().state.chickenStreak, streak);
});
