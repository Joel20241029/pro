const assert = require('node:assert/strict');
const { test } = require('node:test');
const read = name => require(`${process.env.DAIDAI_TEST_BUILD}/${name}.js`);
const { GameSession } = read('game/GameSession');
const { SaveStore } = read('storage/SaveStore');
const { createGame, applyCommand } = read('game/VillageRules');
const { clone } = read('game/GameState');
const { generateWave } = read('game/WaveGenerator');
const { KING_MERCY_TACTIC } = read('config/TacticConfig');
const { WAVE_RHYTHM } = read('config/DefenseConfig');
const { HERO } = read('config/HeroConfig');
const { PATROL_MODE } = read('config/PatrolConfig');

const date = '2026-11-25';
function village(completed = 6) {
    const s = createGame(42);
    s.completed = s.legacy.bestNight = completed;
    s.day = completed + 1;
    s.wave = generateWave(s);
    s.coins = 199;
    s.gate = 150;
    s.dailyTasks = { date, tasks: [{ kind: 'sewCoins', goal: 8, progress: 0, reward: 'gate_kit', claimed: false }] };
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
    assert.equal(restored.battle.hero.damage, 24);
    restored.pause('CHOICE');
    restored.abandonNight();
    assert.equal(open().state.heroCards.cards[id], 0);
    assert.equal(open().state.heroCards.living[id].stars, 2);
});

test('historic day or returned night keeps planned monsters and upgrades its wave without advancing RNG', () => {
    const { waveDifficulty } = read('game/WaveDifficulty');
    const { HERO_FIELD } = read('config/HeroTeamConfig');
    for (const prior of [WAVE_RHYTHM.heroPressure, WAVE_RHYTHM.wallApproach, WAVE_RHYTHM.slowSiege,
        WAVE_RHYTHM.sustainedCombat, WAVE_RHYTHM.highHealth, WAVE_RHYTHM.doubleHealth, WAVE_RHYTHM.increasedHealth]) {
        const day = village();
        delete day.heroCards;
        delete day.selectedHeroes;
        day.wave = generateWave(day, prior);
        const keys = wave => wave.entries.map(({kind, appearanceSeed}) => ({kind, appearanceSeed}));
        const assertUpgraded = state => {
            assert.equal(state.wave.rhythm, WAVE_RHYTHM.rebalanced);
            assert.deepEqual(keys(state.wave), keys(day.wave));
            assert.equal(state.wave.entries.at(-1).tick, waveDifficulty(day.day, WAVE_RHYTHM.rebalanced).spawnTicks);
            assert(state.wave.entries.at(-1).tick > day.wave.entries.at(-1).tick);
            assert.deepEqual(state.rng, day.rng);
        };
        assertUpgraded(session(day).game.state);
        const night = clone(day);
        applyCommand(night, { type: 'NIGHT' });
        if (prior === WAVE_RHYTHM.sustainedCombat) night.night.heroFieldRules = HERO_FIELD.stableRules;
        delete night.night.heroMovementRules;
        delete night.night.heroRepositionRules;
        const { game, open } = session(night);
        assert.deepEqual(game.state.wave, night.wave);
        assert.equal(game.state.night.heroFieldRules, night.night.heroFieldRules);
        game.pause('CHOICE');
        game.abandonNight();
        assertUpgraded(game.state);
        assert.deepEqual(open().state, game.state);
        game.command({ type: 'NIGHT' });
        assert.equal(game.battle.base.wave.rhythm, WAVE_RHYTHM.rebalanced);
        assert.equal(game.state.night.heroFieldRules, HERO_FIELD.skillTacticsRules);
    }
});

test('abandoning restores mercy and prepared items while retaining separately granted daily gifts', () => {
    const s = village(50);
    s.tactics.learned.push(KING_MERCY_TACTIC);
    s.tactics.equipped = KING_MERCY_TACTIC;
    s.tactics.mercyCooldown = { casts: 2, wavesLeft: 0 };
    s.patrol.rationReady = s.patrol.radiusReady = true;
    const { game } = session(s);
    game.command({ type: 'NIGHT' });
    game.command({ type: 'DAILY_RATION', date });
    assert.equal(game.villageItems.backpack().items.gate_kit, 1);
    assert.equal(game.state.coins, s.coins);
    game.pause('CHOICE');
    game.confirmMercy();
    assert.equal(game.state.night.mercySpent, true);
    assert.equal(game.state.tactics.mercyCooldown.casts, 3);
    game.pause('CHOICE');
    game.abandonNight();
    assert.equal(game.state.coins, s.coins);
    assert.equal(game.villageItems.backpack().items.gate_kit, 1);
    assert.equal(game.state.gate, s.gate);
    assert.equal(game.state.legacy.lastRationDate, date);
    assert.deepEqual(game.state.tactics.mercyCooldown, s.tactics.mercyCooldown);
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

test('restarting replays the same night from tick zero and rewinds repair, items and temporary tower changes', () => {
    const s = village(50);
    applyCommand(s, { type: 'DRAW_CARDS', size: 1, starter: true, previousSerial: 0 });
    applyCommand(s, { type: 'PATROL_MODE', mode: PATROL_MODE.spin });
    s.tactics.learned.push(KING_MERCY_TACTIC);
    s.tactics.equipped = KING_MERCY_TACTIC;
    s.tactics.mercyCooldown = { casts: 2, wavesLeft: 0 };
    s.rewardDie = 4;
    s.patrol.rationReady = s.patrol.radiusReady = true;
    const { game, open, failWrites } = session(s);
    game.command({ type: 'NIGHT' });
    game.command({ type: 'DAILY_RATION', date });
    const opening = clone(game.state), battle = game.battle;
    assert.equal(opening.night.rewardDie, 4);
    assert(opening.night.patrolRation && opening.night.patrolWideImpact);
    game.update(.25);
    game.pause('CHOICE');
    game.confirmMercy();
    assert.equal(game.state.night.mercySpent, true);
    assert(game.state.coins < opening.coins);
    game.pause('USER');
    game.pause('CHOICE');
    const tower = opening.towers.findIndex(t => t.operator);
    assert(game.reassign(tower, null));
    assert.equal(battle.operators[tower], null);
    failWrites(true);
    game.abandonNight('RESTART', battle);
    const pending = game.saves.pending;
    assert(pending && game.pauses.has('CHOICE') && battle.tick > 0 && game.battle === battle);
    assert.equal(open().state.night.mercySpent, true);
    game.abandonNight('RESTART', battle);
    assert.equal(game.saves.pending, pending);
    failWrites(false);
    game.retry();
    assert.notEqual(game.battle, battle);
    assert.equal(game.battle.tick, 0);
    assert.deepEqual(game.state, opening);
    assert.deepEqual(open().state, opening);
    assert.deepEqual(game.battle.operators, opening.towers.map(t => t.operator));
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
