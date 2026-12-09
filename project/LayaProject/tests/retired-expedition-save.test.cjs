const assert = require('node:assert/strict');
const { test } = require('node:test');
const load = name => require(`${process.env.DAIDAI_TEST_BUILD}/${name}.js`);
const { createGame, applyCommand, finishNight } = load('game/VillageRules');
const { GameSession } = load('game/GameSession');
const { isOnDutyAdult } = load('game/GameState');
const { prepareTestOpening } = load('game/TestTools');
const { prepareDailyTasks } = load('game/DailyTasks');
const { generateWave } = load('game/WaveGenerator');
const { SaveStore, canonical, crc32 } = load('storage/SaveStore');
const { validateState } = load('storage/StateValidation');
const { CONFIG_VERSION } = load('config/RuleConfig');
const oldNight = require('./fixtures/save-v22-night.json');

const [slotA, slotB] = ['daidai_village.save.a', 'daidai_village.save.b'];
const backpack = 'daidai_village.backpack';
const villageId = 'retirement-fixture';
const date = '2026-12-09';

function sealed(body) {
    return canonical({ ...body, checksum: crc32(canonical(body)) });
}

function oldSave(state, trip, extra = {}) {
    return sealed({ schemaVersion: 5, configVersion: CONFIG_VERSION, revision: 8, commitId: 'old-transaction',
        commitType: 'NORMAL', villageId, payload: { ...state, expedition: trip }, ...extra });
}

function village(completed) {
    const state = createGame(42);
    state.completed = state.legacy.bestNight = completed;
    state.day = completed + 1;
    state.wave = generateWave(state);
    prepareTestOpening(state);
    const member = state.people.find(person => person.adult && state.towers.every(tower => tower.operator !== person.id));
    assert(member);
    member.job = 'WAITING';
    prepareDailyTasks(state, date);
    validateState(state);
    return { state, member, trip: { route: 'lobby', personId: member.id, name: member.name, departedAfter: 8, reports: [] } };
}

function fixture(raw, other = null) {
    const values = new Map([[slotA, raw]]);
    if (other !== null) values.set(slotB, other);
    let fail;
    const port = {
        read: key => values.get(key) ?? null,
        write(key, data) {
            if (key === fail) throw Error('fixture write blocked');
            values.set(key, data);
        }
    };
    return {
        port, values, rejectWritesTo(key) { fail = key; },
        open() { const game = new GameSession(new SaveStore(port), () => date); game.load(); return game; },
        latest() { return [slotA, slotB].flatMap(key => {
            try { return [JSON.parse(values.get(key))]; } catch { return []; }
        }).sort((a, b) => b.revision - a.revision)[0]; }
    };
}

test('unfinished trip returns the villager and drops the report without changing jobs or repeating income', () => {
    const { state, member, trip } = village(9);
    trip.reports.push({ event: 'keyboard', coins: 6 });
    trip.reportPending = true;
    trip.rewardRules = 'EXPEDITION_REWARDS_V1';
    const save = fixture(oldSave(state, trip));
    const game = save.open();
    assert.deepEqual(game.state.people, state.people);
    assert.deepEqual(game.state.towers, state.towers);
    assert.equal(game.state.coins, state.coins);
    assert.equal(game.state.people.find(p => p.id === member.id).job, 'WAITING');
    assert(!Object.hasOwn(save.latest().payload, 'expedition'));
    assert.equal(save.latest().revision, 9);
    game.command({ type: 'NIGHT' });
    assert.equal(game.state.phase, 'NIGHT');
    assert(game.state.night.adults.includes(member.id));
});

test('a paused historical night keeps the absent villager out of that night and settles its original lifespan list', () => {
    const { state, member, trip } = village(8);
    applyCommand(state, { type: 'NIGHT' });
    state.night.adults = state.night.adults.filter(id => id !== member.id);
    const save = fixture(oldSave(state, trip));
    const game = save.open();
    assert.equal(game.state.night.legacyAbsentAdult, member.id);
    assert.deepEqual(game.state.night.adults, state.night.adults);
    assert.deepEqual(game.state.wave, state.wave);
    assert.equal(isOnDutyAdult(game.state, member), false);
    assert.deepEqual(save.open().state.night, game.state.night);
    const won = structuredClone(game.state);
    finishNight(won, won.gate, won.towers.map(tower => tower.operator));
    validateState(won);
    assert.equal(won.night, null);
    assert.equal(won.people.find(p => p.id === member.id).nights, member.nights);
    assert(isOnDutyAdult(won, member));
});

for (const [label, reward, count] of [['stored item', 'patrol_ration', 1], ['fixed route item', undefined, 1], ['stored coins', { coins: 26 }, 0]]) {
    test(`${label} settles once and updates an existing night rollback balance`, () => {
        const { state, trip } = village(11);
        applyCommand(state, { type: 'NIGHT' });
        trip.reports = [{event: 'keyboard'}, {event: 'reconnect'}, {event: 'snacks'}];
        trip.remaining = true;
        trip.noticed = true;
        if (reward !== undefined) {
            trip.rewardRules = 'EXPEDITION_REWARDS_V1';
            trip.reward = reward;
        }
        const save = fixture(oldSave(state, trip));
        const next = save.open().state;
        const coins = typeof reward === 'object' ? reward.coins : 0;
        assert.equal(next.coins, state.coins + coins);
        assert.equal(next.night.returnPoint.coins, state.night.returnPoint.coins + coins);
        const received = () => Object.values(JSON.parse(save.values.get(backpack) ?? '{"items":{}}').items);
        assert.deepEqual(received(), count ? [count] : []);
        assert.deepEqual(save.open().state, next);
        assert.deepEqual(received(), count ? [count] : []);
        assert(!Object.hasOwn(save.latest().payload, 'expedition'));
    });
}

test('interruption after the first slot and again before the backpack write resumes one item grant', () => {
    const { state, trip } = village(11);
    trip.reports = [{event: 'keyboard'}, {event: 'reconnect'}, {event: 'snacks'}];
    trip.remaining = true;
    trip.reportPending = true;
    const save = fixture(oldSave(state, trip));
    save.rejectWritesTo(slotA);
    assert.equal(save.open().state, null);
    assert(!save.values.has(backpack));
    assert(!Object.hasOwn(JSON.parse(save.values.get(slotB)).payload, 'expedition'));
    save.rejectWritesTo(backpack);
    assert.equal(save.open().state, null);
    assert.equal(save.values.get(slotA), save.values.get(slotB));
    save.rejectWritesTo(undefined);
    assert(save.open().state);
    assert(save.open().state);
    assert.deepEqual(JSON.parse(save.values.get(backpack)).items, { gate_kit: 1 });
});

test('a pending unrelated backpack transaction completes before the one-time retirement grant', () => {
    const { state, trip } = village(11);
    trip.reports = [{event: 'keyboard'}, {event: 'reconnect'}, {event: 'snacks'}];
    trip.remaining = true;
    const save = fixture(oldSave(state, trip, { backpackChange: { id: 'liang_essence', delta: 1, before: 0 } }));
    assert(save.open().state);
    assert(save.open().state);
    assert.deepEqual(JSON.parse(save.values.get(backpack)).items, { liang_essence: 1, gate_kit: 1 });
    assert.equal(save.latest().revision, 9);
});

test('a damaged second slot still requires the existing recovery confirmation', () => {
    const { state, trip } = village(8);
    const raw = oldSave(state, trip), save = fixture(raw, 'unreadable slot');
    const game = save.open();
    assert.equal(game.boot.kind, 'recover');
    assert.equal(save.values.get(slotA), raw);
    assert.equal(save.values.get(slotB), 'unreadable slot');
    game.recover();
    assert(game.state);
    assert.equal(save.latest().revision, 9);
    assert(!Object.hasOwn(save.latest().payload, 'expedition'));
});

test('V22 materials convert the unclaimed remainder once using the old wallet rate', () => {
    const { checksum, ...body } = structuredClone(oldNight);
    const state = body.payload;
    state.phase = 'DAY'; state.night = null; state.day = 12; state.completed = state.legacy.bestNight = 11;
    const member = state.people[0];
    state.expedition = { route: 'lobby', personId: member.id, name: member.name, departedAfter: 8,
        reports: [{ event: 'keyboard', wood: 4, food: 3 }, { event: 'reconnect', wood: 6, food: 4 },
            { event: 'snacks', wood: 7, food: 5 }], remaining: { wood: 11, food: 9 }, reportPending: true };
    const save = fixture(sealed(body));
    const next = save.open().state;
    assert.equal(next.coins, state.wood + Math.floor(state.food / 2) + 15);
    assert.equal(save.open().state.coins, next.coins);
    assert.equal(save.latest().configVersion, CONFIG_VERSION);
    assert(!Object.hasOwn(save.latest().payload, 'expedition'));
    assert(!save.values.has(backpack));
});

test('an out-of-range retired reward remains an invalid snapshot and issues nothing', () => {
    const { state, trip } = village(11);
    trip.reports = [{event: 'keyboard'}, {event: 'reconnect'}, {event: 'snacks'}];
    trip.remaining = true;
    trip.rewardRules = 'EXPEDITION_REWARDS_V1';
    trip.reward = { coins: 500 };
    const raw = oldSave(state, trip), save = fixture(raw);
    assert.equal(save.open().boot.kind, 'blocked');
    assert.equal(save.values.get(slotA), raw);
    assert.equal(save.values.get(slotB), undefined);
    assert(!save.values.has(backpack));
});
