const { test } = require('node:test');
const assert = require('node:assert/strict');
const read = name => require(process.env.DAIDAI_TEST_BUILD + '/' + name + '.js');
const { createGame, applyCommand, finishNight } = read('game/VillageRules');
const { GameSession } = read('game/GameSession');
const { SaveStore, canonical, crc32 } = read('storage/SaveStore');
const { validateCurrentSave } = read('storage/StateValidation');
const { learnPatrol, legacyRapidNight } = require('./helpers/patrol-skills.cjs');

// Use a real envelope header, then sign the pre-retirement payload without passing
// its inventory through the new save preparation a second time.
function historicalSlot(state) {
    const data = new Map();
    let fail = false;
    const port = {
        read: k => data.get(k) ?? null,
        write: (k, v) => {
            if (fail) throw Error('write interrupted');
            data.set(k, v);
        }
    };
    const store = new SaveStore(port);
    store.inspect();
    store.prepare(createGame(19));
    const { checksum, ...body } = JSON.parse(store.pending.raw);
    body.payload = state;
    const key = 'daidai_village.save.a';
    const raw = canonical({ ...body, checksum: crc32(canonical(body)) });
    data.set(key, raw);
    return { port, raw, key, interrupt: enabled => { fail = enabled; } };
}

test('signed day save converts spent and unspent cards exactly once, merging both entries without changing the serial', () => {
    const s = learnPatrol(createGame(19)), box = s.patrol.skillCards;
    s.patrol.level = 7;
    box.skills.spin = { stars: 4, cards: 6 };
    box.skills.rapid = { stars: 3, cards: 4 };
    s.patrol.mode = 'rapid';
    box.firstPaid = false;
    s.lastCardDraw = { serial: 12, size: 5, starter: false, entries: [{ id: 'rapid', count: 3 }, { id: 'spin', count: 2 }] };
    validateCurrentSave(s);
    const f = historicalSlot(s), store = new SaveStore(f.port);
    const loaded = store.inspect();
    assert.equal(loaded.kind, 'ready');
    assert.equal(f.port.read(f.key), f.raw);
    const expected = structuredClone(s);
    expected.patrol.mode = 'spin';
    expected.patrol.skillCards.skills = { spin: { stars: 4, cards: 6 + 1 + 2 + 3 + 4 } };
    expected.lastCardDraw.entries = [{ id: 'spin', count: 5 }];
    assert.deepEqual(loaded.state, expected);
    store.prepare(loaded.state);
    f.interrupt(true);
    assert.throws(() => store.commit(), /interrupted/);
    f.interrupt(false);
    store.commit();
    assert.deepEqual(new SaveStore(f.port).inspect().state, expected);
});

test('rapid-only history learns spin using one of its cards without consuming the pending starter or changing training', () => {
    const s = createGame(20);
    s.patrol.level = 5;
    s.patrol.skillCards.skills.rapid = { stars: 2, cards: 3 };
    s.patrol.mode = 'rapid';
    s.lastCardDraw = { serial: 1, size: 1, starter: false, entries: [{ id: 'rapid', count: 1, learned: true }] };
    validateCurrentSave(s);
    const { state } = new SaveStore(historicalSlot(s).port).inspect();
    assert.equal(state.patrol.level, 5);
    assert.deepEqual(state.patrol.skillCards.skills, { spin: { stars: 1, cards: 5 } });
    assert.equal(state.patrol.skillCards.starter, true);
    assert.equal(state.lastCardDraw.entries[0].id, 'spin');
    applyCommand(state, { type: 'DRAW_CARDS', size: 1, previousSerial: 1, starter: true });
    assert.equal(state.patrol.skillCards.skills.spin.cards, 6);
    validateCurrentSave(state);
});

test('reject malformed history before conversion, reject unsafe totals and never repair invalid checksums in place', () => {
    for (const cards of [-1, Number.MAX_SAFE_INTEGER, 2]) {
        const s = learnPatrol(createGame(21));
        s.patrol.skillCards.skills.rapid = { stars: 2, cards };
        const f = historicalSlot(s);
        if (cards === 2) f.port.write(f.key, f.raw.replace('"cards":2', '"cards":3'));
        const original = f.port.read(f.key);
        assert.equal(new SaveStore(f.port).inspect().kind, 'blocked');
        assert.equal(f.port.read(f.key), original);
    }
});

test('legacy night restarts unchanged, converts on return even after a write failure and starts the next night with spin', () => {
    const s = legacyRapidNight(learnPatrol(createGame(22)));
    const f = historicalSlot(s);
    const game = new GameSession(new SaveStore(f.port), () => '2026-12-14');
    game.load();
    assert(game.battle.patrol.rapid);
    game.pause('CHOICE');
    game.abandonNight('RESTART');
    assert(game.battle.patrol.rapid);
    assert.equal(game.state.patrol.skillCards.skills.spin.cards, 0);
    game.pause('CHOICE');
    f.interrupt(true);
    game.abandonNight();
    assert(game.saves.pending);
    assert.equal(game.state.patrol.mode, 'rapid');
    f.interrupt(false);
    game.retry();
    assert.equal(game.state.phase, 'DAY');
    assert.equal(game.state.patrol.mode, 'spin');
    assert.deepEqual(game.state.patrol.skillCards.skills, { spin: { stars: 1, cards: 1 } });
    game.command({ type: 'NIGHT' });
    assert(game.battle.patrol.spin && !game.battle.patrol.rapid);
    assert.equal(game.state.night.patrolSkillStars, 1);
    assert.deepEqual(new SaveStore(f.port).inspect().state, game.state);
});

test('a prior spin night also defers migration until settlement and cannot upgrade the retired skill', () => {
    const s = learnPatrol(createGame(23));
    s.patrol.skillCards.skills.rapid = { stars: 1, cards: 2 };
    assert.throws(() => applyCommand(s, { type: 'PATROL_SKILL_UPGRADE', mode: 'rapid', stars: 1 }), /停用/);
    applyCommand(s, { type: 'NIGHT' });
    const { state } = new SaveStore(historicalSlot(s).port).inspect();
    assert.deepEqual(state, s);
    finishNight(state, state.gate, state.towers.map(t => t.operator));
    assert.deepEqual(state.patrol.skillCards.skills, { spin: { stars: 1, cards: 3 } });
    validateCurrentSave(state);
});
