const assert = require('node:assert/strict');
const { test } = require('node:test');
const read = name => require(`${process.env.DAIDAI_TEST_BUILD}/${name}.js`);
const { MINGBO, MINGBO_CONTACT_STEPS, MINGBO_KILL_COINS_RULE } = read('config/MingboHeroConfig');
const { RULE } = read('config/RuleConfig');
const { MingboSortie } = read('game/MingboSortie');
const { GameSession } = read('game/GameSession');
const { SaveStore } = read('storage/SaveStore');
const { createGame, applyCommand } = read('game/VillageRules');
const { validateState } = read('storage/StateValidation');
const { legacyRoad } = read('game/BattleRoad');
const { BattleSimulation } = read('game/BattleSimulation');
const { DailyTaskCombat } = read('game/DailyTaskCombat');
const { grantTestHero, prepareTestOpening } = read('game/TestTools');
const { generateWave } = read('game/WaveGenerator');

const date = '2026-12-08';
function strike(hp, rolls, moveTarget, coinRule = MINGBO.coins.rule) {
    const hero = new MingboSortie(MINGBO.damage, legacyRoad, 42, 25, 42, coinRule);
    const seq = 1, enemy = { seq, hp, kind: 'RAIDER' };
    const target = { enemy, at: { x: hero.position.x, y: hero.position.y - 30 } };
    const order = { at: { ...hero.position }, target };
    const args = [];
    hero.random.range = size => { args.push(size); return rolls.shift(); };
    const initial = 10;
    assert.equal(hero.advance(initial, [target], order), null);
    assert.equal(MINGBO_CONTACT_STEPS, 12);
    assert.equal(hero.fieldContact(initial).tick, initial + 12);
    for (let i = 1; i < 12; i++)
        assert.equal(hero.advance(initial + i, [target], order), null);
    assert.equal(enemy.hp, hp);
    moveTarget?.(target);
    const event = hero.advance(initial + 12, [target], order);
    assert.equal(hero.advance(initial + 13, [target], order), null);
    assert.equal(hero.fieldBusy(initial + 23), true);
    assert.equal(hero.fieldBusy(initial + 24), false);
    return { hero, event, args, enemy };
}

test('lethal and nonlethal contacts use the same single 25% trigger and exclusive outcomes', () => {
    for (const [roll, amount, expected] of [[0, 0, 3], [49, 2, 5], [50, 0, -1], [99, 2, -3]]) {
        for (const remaining of [0, 1]) {
            const { hero, event, args, enemy } = strike(MINGBO.damage + remaining, [24, roll, amount]);
            assert.equal(hero.fieldImpactDelay(), MINGBO_CONTACT_STEPS * RULE.step);
            assert.equal(enemy.hp, remaining);
            assert.deepEqual(args, [100, 100, 3]);
            assert.deepEqual(hero.coinChanges, [expected]);
            assert.equal(event.coins, expected);
            const tasks = new DailyTaskCombat();
            tasks.observe([event]);
            assert.equal(tasks.totalKills, remaining ? 0 : 1);
        }
    }
});

test('a hit at or above the 25% cutoff has no payout, and invalid contacts never roll', () => {
    for (const remaining of [0, 1]) {
        const { hero, event, args } = strike(MINGBO.damage + remaining, [25]);
        assert.equal(event.coins, undefined);
        assert.deepEqual(args, [100]);
        assert.deepEqual(hero.coinChanges, []);
    }
    for (const invalidate of [target => { target.enemy.hp = 0; }, target => { target.at.y -= 60; }]) {
        const { hero, event, args } = strike(MINGBO.damage, [], invalidate);
        assert.equal(event, null);
        assert.deepEqual(args, []);
        assert.deepEqual(hero.coinChanges, []);
    }
});

test('a V1 battle still rolls only on lethal hits and retains the old random draw sequence', () => {
    const survives = strike(MINGBO.damage + 1, [], undefined, MINGBO_KILL_COINS_RULE);
    assert.deepEqual(survives.args, []);
    assert.equal(survives.event.coins, undefined);
    const lethal = strike(MINGBO.damage, [50, 2], undefined, MINGBO_KILL_COINS_RULE);
    assert.deepEqual(lethal.args, [100, 3]);
    assert.equal(lethal.event.coins, -3);
});

function village() {
    const state = createGame(42);
    state.completed = state.legacy.bestNight = 24;
    state.day = 25;
    prepareTestOpening(state, MINGBO.actorId);
    grantTestHero(state, MINGBO.actorId);
    state.selectedHeroes = [MINGBO.actorId];
    state.wave = generateWave(state);
    state.coins = 2;
    return state;
}

function session(savedCoinRule) {
    const state = village();
    if (savedCoinRule) {
        applyCommand(state, { type: 'NIGHT' });
        state.night.mingboCoins = savedCoinRule;
    }
    const values = new Map();
    let fail = false;
    const port = {
        read: key => values.get(key) ?? null,
        write(key, value) {
            if (fail) throw new Error('test write interruption');
            values.set(key, value);
        }
    };
    const store = new SaveStore(port);
    store.inspect();
    store.prepare(state, 'NORMAL', true);
    store.commit();
    const game = new GameSession(store, () => date);
    game.load();
    if (!savedCoinRule) game.command({ type: 'NIGHT' });
    game.pauses.clear();
    return { game, failWrites(value) { fail = value; } };
}

test('only a win consumes the ledger in order from current balance and commits once even after a storage retry', () => {
    for (const outcome of ['WIN', 'LOSE']) {
        const { game, failWrites } = session(), battle = game.battle;
        const reward = outcome === 'WIN' ? Math.floor(game.state.night.reward.total * 1.5) : 0;
        // Use ordinary settlement with a remaining balance after the in-night cost.
        game.state.coins = 1;
        battle.mingbo.coinChanges.push(-3, 5, -2);
        battle.outcome = outcome;
        if (outcome === 'LOSE') battle.gate = 0;
        failWrites(true);
        assert(game.collectBattleStep(battle, game.state));
        assert(game.saves.pending);
        assert.equal(game.state.coins, 1);
        failWrites(false);
        game.retry();
        assert(!game.saves.pending);
        assert.equal(game.state.coins, outcome === 'WIN' ? 3 + reward : 1);
        if (outcome === 'WIN') assert.match(game.state.summary, /明波当铺结算，获得 5 尔币，扣除 3 尔币/);
        else assert.doesNotMatch(game.state.summary, /明波当铺结算/);
        game.retry();
        assert.equal(game.state.coins, outcome === 'WIN' ? 3 + reward : 1);
    }
});

test('abandon and restart discard both outcomes, and restarting retains the roster snapshot', () => {
    for (const destination of ['VILLAGE', 'RESTART']) {
        const { game } = session(), first = game.battle;
        first.mingbo.coinChanges.push(3, -1);
        game.pause('CHOICE');
        game.abandonNight(destination);
        assert.equal(game.state.coins, 2);
        assert.notEqual(game.battle, first);
        if (destination === 'RESTART') {
            assert.equal(game.state.night.mingboCoins, MINGBO.coins.rule);
            assert.deepEqual(game.battle.mingbo.coinChanges, []);
        } else assert.equal(game.battle, null);
    }
});

test('a stored V1 battle retains its coin rule after loading and restarting', () => {
    const { game } = session(MINGBO_KILL_COINS_RULE);
    const first = game.battle;
    assert.equal(first.mingbo.coinRule, MINGBO_KILL_COINS_RULE);
    game.pause('CHOICE');
    game.abandonNight('RESTART');
    assert.notEqual(game.battle, first);
    assert.equal(game.state.night.mingboCoins, MINGBO_KILL_COINS_RULE);
    assert.equal(game.battle.mingbo.coinRule, MINGBO_KILL_COINS_RULE);
});

test('new night snapshot supplies one scheduling actor, reaches actual contact and leaves old nights valid', () => {
    const state = village();
    applyCommand(state, { type: 'NIGHT' });
    validateState(state);
    assert.equal(state.night.mingboCoins, MINGBO.coins.rule);
    const broken = structuredClone(state);
    delete broken.night.mingboCoins;
    assert.throws(() => validateState(broken), /明波/);
    const resumed = structuredClone(state);
    resumed.night.mingboCoins = MINGBO_KILL_COINS_RULE;
    validateState(resumed);
    assert.equal(new BattleSimulation(resumed).mingbo.coinRule, MINGBO_KILL_COINS_RULE);
    const battle = new BattleSimulation(state);
    assert.equal(battle.mingbo.damage, state.night.heroAttack[MINGBO.actorId]);
    const samples = [];
    for (let n = 0; n < 4000 && !battle.outcome; n++) {
        for (const enemy of battle.enemies) enemy.hp = Math.min(enemy.hp, MINGBO.damage);
        battle.step();
        for (const event of battle.feedback) if (event.type === 'mingboHit' && event.coins !== undefined) {
            assert.equal(battle.mingbo.motionStep, MINGBO_CONTACT_STEPS);
            samples.push(event.coins);
        }
    }
    assert(battle.deployedHeroes.includes(MINGBO.actorId));
    assert(samples.length > 1, 'night should produce coin rolls from real axe contacts');
    assert.deepEqual(samples, battle.mingbo.coinChanges);
    const old = createGame(42);
    applyCommand(old, { type: 'NIGHT' });
    validateState(old);
    assert.equal(new BattleSimulation(old).mingbo, null);
});
