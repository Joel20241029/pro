const assert = require('node:assert/strict');
const { test } = require('node:test');
const read = name => require(`${process.env.DAIDAI_TEST_BUILD}/${name}.js`);
const { GameSession } = read('game/GameSession');
const { SaveStore } = read('storage/SaveStore');
const { createGame, applyCommand } = read('game/VillageRules');
const { clone } = read('game/GameState');
const { generateWave } = read('game/WaveGenerator');
const { prepareTestOpening } = read('game/TestTools');
const { heroAttackAt } = read('game/HeroTeam');
const { HERO } = read('config/HeroConfig');

const date = '2026-11-25';
function village(completed = 6) {
    const s = createGame(42);
    prepareTestOpening(s);
    s.completed = s.legacy.bestNight = completed;
    s.day = completed + 1;
    s.wave = generateWave(s);
    s.coins = 199;
    s.gate = 150;
    s.dailyTasks = { date, tasks: [{ kind: 'houseBuild', goal: 1, progress: 0, reward: 'gate_kit', claimed: false }] };
    return s;
}

function session(state) {
    const values = new Map();
    let fail = false;
    const port = {
        read: key => values.get(key) ?? null,
        write(key, value) {
            if (fail) throw new Error('写入中断');
            values.set(key, value);
        }
    };
    const store = new SaveStore(port);
    store.inspect();
    store.prepare(state, 'NORMAL', true);
    store.commit();
    const open = () => {
        const game = new GameSession(new SaveStore(port), () => date);
        game.load();
        return game;
    };
    return { game: open(), open, failWrites: value => { fail = value; } };
}

test('exiting after a cold read preserves wallet and tasks and keeps the same wave', () => {
    const f = session(village()), game = f.game;
    const before = clone(game.state);
    game.command({ type: 'NIGHT' });
    assert.equal(game.state.coins, before.coins);
    assert(game.state.night.reward.total > 0);
    assert.equal(game.state.dailyTasks.tasks[0].progress, 0);
    const restored = f.open();
    const battle = restored.battle;
    restored.abandonNight();
    assert.equal(restored.battle, battle);
    restored.pause('USER');
    restored.pause('CHOICE');
    restored.resume('CHOICE');
    assert(restored.pauses.has('USER') && restored.battle === battle);
    restored.resume('USER');
    restored.update(.2);
    assert(battle.tick > 0);
    restored.pause('CHOICE');
    restored.abandonNight();
    assert.deepEqual(restored.state, before);
    assert.deepEqual(f.open().state, before);
    assert.equal(restored.presentationBattle, null);
    assert.deepEqual(restored.takeCombatFeedback(), []);
    assert.equal(restored.pauses.size, 0);
    restored.command({ type: 'NIGHT' });
    assert.deepEqual(restored.battle.base.wave, battle.base.wave);
});

test('a failed card upgrade preserves inventory and stars until retry, and night exit keeps the upgrade', () => {
    const s = createGame(42), id = HERO.actorId;
    applyCommand(s, { type: 'DRAW_CARDS', size: 1, starter: true, previousSerial: 0 });
    applyCommand(s, { type: 'SPEND_HERO_CARDS', id, stars: 0, generation: 0 });
    applyCommand(s, { type: 'SET_HERO_TEAM', ids: [id] });
    s.heroCards.cards[id] = 2;
    const { game, open, failWrites } = session(s);
    failWrites(true);
    game.command({ type: 'SPEND_HERO_CARDS', id, stars: 1, generation: 1 });
    assert(game.saves.pending);
    assert.equal(game.state.heroCards.cards[id], 2);
    assert.equal(open().state.heroCards.living[id].stars, 1);
    failWrites(false);
    game.retry();
    assert.equal(open().state.heroCards.cards[id], 0);
    assert.equal(open().state.heroCards.living[id].stars, 2);
    game.command({ type: 'NIGHT' });
    const restored = open();
    assert.equal(restored.battle.hero.damage, heroAttackAt(id, 2, restored.state.wave.rhythm));
    restored.pause('CHOICE');
    restored.abandonNight();
    assert.equal(open().state.heroCards.cards[id], 0);
    assert.equal(open().state.heroCards.living[id].stars, 2);
});

test('withdrawing and re-entering the current wave keeps the planned enemies, RNG and unclaimed labor balance', () => {
    const day = village();
    day.population.pending = 39;
    day.population.credit = 2;
    const { game, open } = session(day);
    game.command({ type: 'NIGHT' });
    const snapshot = clone(game.state.night);
    const restored = open();
    restored.pause('CHOICE');
    restored.abandonNight();
    const back = open();
    assert.equal(back.state.phase, 'DAY');
    assert.deepEqual(back.state.rng, day.rng);
    assert.deepEqual(back.state.wave, day.wave);
    assert.deepEqual(back.state.population, day.population);
    back.command({ type: 'NIGHT' });
    assert.deepEqual(back.state.night, snapshot);
    assert.deepEqual(back.battle.base.wave, day.wave);
});

test('abandoning restores prepared items while retaining separately granted daily gifts', () => {
    const s = village(50);
    s.patrol.rationReady = s.patrol.radiusReady = true;
    const { game } = session(s);
    game.command({ type: 'NIGHT' });
    game.command({ type: 'DAILY_RATION', date });
    assert.equal(game.villageItems.backpack().items.gate_kit, 1);
    assert.equal(game.state.coins, s.coins);
    game.pause('CHOICE');
    game.abandonNight();
    assert.equal(game.state.coins, s.coins);
    assert.equal(game.villageItems.backpack().items.gate_kit, 1);
    assert.equal(game.state.gate, s.gate);
    assert.equal(game.state.legacy.lastRationDate, date);
    assert.equal(game.state.patrol.rationReady, true);
    assert.equal(game.state.patrol.radiusReady, true);
});

test('failed exit freezes the night and commits the same day on retry', () => {
    const { game, open, failWrites } = session(village());
    const before = clone(game.state);
    game.command({ type: 'NIGHT' });
    const battle = game.battle;
    game.pause('CHOICE');
    failWrites(true);
    game.abandonNight();
    const pending = game.saves.pending;
    assert(pending && game.pauses.has('SAVE_PENDING'));
    assert.equal(game.state.phase, 'NIGHT');
    assert.equal(game.battle, battle);
    game.abandonNight();
    assert.equal(game.saves.pending, pending);
    failWrites(false);
    game.retry();
    assert.deepEqual(game.state, before);
    assert.deepEqual(open().state, before);
    assert.equal(game.pauses.size, 0);
});

test('a cold-replayed coin night requires and retains an exact withdrawal snapshot', () => {
    const seed = village(), { game, open } = session(seed);
    game.command({ type: 'NIGHT' });
    const next = clone(game.state);
    delete next.night.returnPoint;
    assert.throws(() => read('storage/StateValidation').validateState(next));
    const restored = open();
    restored.pause('CHOICE'); restored.abandonNight();
    assert.equal(restored.state.phase, 'DAY');
    assert.equal(restored.state.coins, seed.coins);
});

test('restarting replays from tick zero with the original items, towers and labor snapshot', () => {
    const s = village(50);
    assert.equal(s.patrol.mode, 'spin');
    s.patrol.rationReady = s.patrol.radiusReady = true;
    const { game, open, failWrites } = session(s);
    game.command({ type: 'NIGHT' });
    game.command({ type: 'DAILY_RATION', date });
    const opening = clone(game.state), battle = game.battle;
    assert(opening.night.patrolRation && opening.night.patrolWideImpact);
    game.update(.25);
    game.pause('USER');
    game.pause('CHOICE');
    assert(opening.towers.some(t => t.kind));
    failWrites(true);
    game.abandonNight('RESTART', battle);
    const pending = game.saves.pending;
    assert(pending && game.pauses.has('CHOICE') && battle.tick > 0 && game.battle === battle);
    game.abandonNight('RESTART', battle);
    assert.equal(game.saves.pending, pending);
    failWrites(false);
    game.retry();
    assert.notEqual(game.battle, battle);
    assert.equal(game.battle.tick, 0);
    assert.deepEqual(game.state, opening);
    assert.deepEqual(open().state, opening);
    assert.deepEqual(game.battle.base.towers, opening.towers);
    assert.deepEqual(game.state.night.labor, opening.night.labor);
    assert.equal(game.villageItems.backpack().items.gate_kit, 1);
    assert.equal(game.pauses.size, 0);
    game.pause('CHOICE');
    const restarted = game.battle;
    game.abandonNight('RESTART', battle);
    assert.equal(game.battle, restarted);
});

test('restart is unavailable once the gate falls, including while defeat is waiting to save', () => {
    const { game, failWrites } = session(village());
    game.command({ type: 'NIGHT' });
    const battle = game.battle;
    battle.gate = 0;
    failWrites(true);
    game.update(.1);
    const pending = game.saves.pending;
    assert.equal(battle.outcome, 'LOSE');
    assert(pending);
    game.pause('CHOICE');
    game.abandonNight('RESTART', battle);
    assert.equal(game.saves.pending, pending);
    failWrites(false);
    game.retry();
    assert.equal(game.state.phase, 'GAME_OVER');
    game.abandonNight('RESTART', battle);
    assert.equal(game.state.phase, 'GAME_OVER');
});
