const assert = require('node:assert/strict');
const { test } = require('node:test');
const read = name => require(`${process.env.DAIDAI_TEST_BUILD}/${name}.js`);
const { MINGBO, MINGBO_CONTACT_STEPS } = read('config/MingboHeroConfig');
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
function strike(hp, rolls, moveTarget) {
    const hero = new MingboSortie(MINGBO.damage, legacyRoad, 42, 25, 42);
    const seq = 1, enemy = { seq, hp, kind: 'RAIDER' };
    const target = { enemy, at: { x: hero.position.x, y: hero.position.y - 30 } };
    const order = { at: { ...hero.position }, target };
    const args = [];
    hero.random.range = size => { args.push(size); return rolls.shift(); };
    const initial = 10;
    assert.equal(hero.advance(initial, [target], order), null);
    assert.equal(hero.fieldContact(initial).tick, initial + MINGBO_CONTACT_STEPS);
    for (let i = 1; i < MINGBO_CONTACT_STEPS; i++)
        assert.equal(hero.advance(initial + i, [target], order), null);
    assert.equal(enemy.hp, hp);
    moveTarget?.(target);
    const event = hero.advance(initial + MINGBO_CONTACT_STEPS, [target], order);
    assert.equal(hero.advance(initial + MINGBO_CONTACT_STEPS + 1, [target], order), null);
    return { hero, event, args, enemy };
}

test('each lethal contact rolls one exclusive outcome, including both 50% boundaries and amount bounds', () => {
    for (const [roll, amount, expected] of [[0, 0, 3], [49, 2, 5], [50, 0, -1], [99, 2, -3]]) {
        const { hero, event, args, enemy } = strike(MINGBO.damage, [roll, amount]);
        assert.equal(hero.fieldImpactDelay(), MINGBO_CONTACT_STEPS * RULE.step);
        assert.equal(enemy.hp, 0);
        assert.deepEqual(args, [100, 3]);
        assert.deepEqual(hero.coinChanges, [expected]);
        assert.equal(event.coins, expected);
        const tasks = new DailyTaskCombat();
        tasks.observe([event]);
        assert.equal(tasks.totalKills, 1);
    }
});

test('a surviving enemy, a kill already credited elsewhere and an out-of-range target draw nothing', () => {
    const survives = strike(MINGBO.damage + 1, []);
    assert.equal(survives.event.coins, undefined);
    assert.deepEqual(survives.args, []);
    for (const invalidate of [target => { target.enemy.hp = 0; }, target => { target.at.y -= 60; }]) {
        const { hero, event, args } = strike(MINGBO.damage, [], invalidate);
        assert.equal(event, null);
        assert.deepEqual(args, []);
        assert.deepEqual(hero.coinChanges, []);
    }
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

function session() {
    const state = village();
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
    game.command({ type: 'NIGHT' });
    game.pauses.clear();
    return { game, failWrites(value) { fail = value; } };
}

test('every settlement consumes the ledger in order from current balance and commits once even after a storage retry', () => {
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
        assert.equal(game.state.coins, 3 + reward);
        assert.match(game.state.summary, /明波当铺结算，获得 5 尔币，扣除 3 尔币/);
        game.retry();
        assert.equal(game.state.coins, 3 + reward);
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

test('new night snapshot supplies one scheduling actor, reaches actual contact and leaves old nights valid', () => {
    const state = village();
    applyCommand(state, { type: 'NIGHT' });
    validateState(state);
    assert.equal(state.night.mingboCoins, MINGBO.coins.rule);
    const broken = structuredClone(state);
    delete broken.night.mingboCoins;
    assert.throws(() => validateState(broken), /明波/);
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
    assert(samples.length > 1, 'night should produce real lethal axe contacts');
    assert.deepEqual(samples, battle.mingbo.coinChanges);
    const old = createGame(42);
    applyCommand(old, { type: 'NIGHT' });
    validateState(old);
    assert.equal(new BattleSimulation(old).mingbo, null);
});
