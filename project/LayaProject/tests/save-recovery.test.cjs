const { test } = require('node:test'), assert = require('node:assert/strict'), path = require('node:path');
const compiled = process.env.DAIDAI_TEST_BUILD;
if (!compiled) throw new Error('Set DAIDAI_TEST_BUILD to the compiled project under Downloads');
const { SaveStore, canonical, crc32 } = require(path.join(compiled, 'storage/SaveStore.js'));
const { GameSession } = require(path.join(compiled, 'game/GameSession.js'));
const { createGame, applyCommand, finishNight } = require(path.join(compiled, 'game/VillageRules.js'));
const { AGE_COUNT, populationCounts } = require(path.join(compiled, 'game/Population.js'));
const { CONFIG_VERSION, RESIDENTIAL, POPULATION } = require(path.join(compiled, 'game/GameConfig.js'));
global.Laya = { Sprite: class {}, OpenDataContextView: class {}, Texture2D: class {} };
const { drawBoot } = require(path.join(compiled, 'view/panels/SessionPanels.js'));
const keys = ['daidai_village.save.a', 'daidai_village.save.b'];

// Pin the last pre-removal release and the current village format independently of the writer.
const { packVillage, unpackVillage } = require(path.join(compiled, 'storage/VillageSections.js'));
const currentSchema = 10, previousSchema = 9, previousRules = 25;
function envelope(configVersion, revision = 1, seed = 1, schemaVersion = currentSchema) {
    const body = { schemaVersion, configVersion, revision, commitId: `fixture:${seed}:${revision}`, commitType: 'NORMAL', payload: schemaVersion === currentSchema ? packVillage(createGame(seed)) : createGame(seed) };
    return canonical({ ...body, checksum: crc32(canonical(body)) });
}
class MemoryStore {
    constructor(slots) {
        this.values = new Map(slots.flatMap((raw, i) => raw === null ? [] : [[keys[i], raw]]));
        this.writes = []; this.attempts = 0; this.fail = null; this.readFailure = false; this.verifyFailure = null;
    }
    read(key) {
        if (this.readFailure) throw new Error('storage unavailable');
        if (this.verifyFailure && this.writes.length >= 2) {
            const mode = this.verifyFailure; this.verifyFailure = null;
            if (mode === 'throw') throw new Error('verification read failed');
            return 'unexpected read-back';
        }
        return this.values.get(key) ?? null;
    }
    write(key, raw) {
        const failure = ++this.attempts === this.fail?.attempt ? this.fail.mode : null;
        if (failure === 'before') throw new Error('write failed');
        this.values.set(key, raw); this.writes.push([key, raw]);
        if (failure === 'after') throw new Error('write completed but acknowledgement lost');
    }
}
function session(storage) { const game = new GameSession(new SaveStore(storage)); game.load(); return game; }
function assertNewVillage(game, storage) {
    assert.equal(game.boot, null); assert.equal(game.state.day, 1);
    assert.deepEqual(game.state.population, createGame(1).population);
    assert.equal(populationCounts(game.state).workers, POPULATION.founderWorkLeft.length);
    assert.equal(game.state.completed, 0); assert.equal(game.saves.pending, null);
    const raw = storage.values.get(keys[0]); assert.equal(storage.values.get(keys[1]), raw);
    assert.deepEqual(unpackVillage(JSON.parse(raw).payload), game.state); assert.equal(JSON.parse(raw).configVersion, CONFIG_VERSION);
    const writes = storage.writes.length, reopened = session(storage);
    assert.deepEqual(reopened.state, game.state); assert.equal(storage.writes.length, writes);
}

test('startup creates the first village once after both slots are confirmed empty', () => {
    const storage = new MemoryStore([null, null]);
    const game = new GameSession(new SaveStore(storage), () => '2026-12-07');
    game.loadOrCreateVillage();
    assert.equal(game.state.phase, 'DAY');
    assert.equal(JSON.parse(storage.read(keys[0])).revision, 1);
    assert.equal(storage.read(keys[1]), null);
    const village = structuredClone(game.state);
    game.loadOrCreateVillage();
    assert.deepEqual(game.state, village);
    assert.equal(storage.writes.length, 1);
    game.enter();
    assert.equal(game.dailyRationDate, '2026-12-07');
});

test('startup respects unreadable or recoverable slots and retries the exact first save', () => {
    const saved = envelope(CONFIG_VERSION);
    for (const [slots, kind] of [[[saved, 'broken'], 'recover'], [[null, 'broken'], 'blocked'],
        [[envelope(CONFIG_VERSION + 1), null], 'incompatible']]) {
        const storage = new MemoryStore(slots), game = new GameSession(new SaveStore(storage));
        game.loadOrCreateVillage();
        assert.equal(game.boot.kind, kind);
        assert.equal(storage.writes.length, 0);
    }
    const storage = new MemoryStore([null, null]), game = new GameSession(new SaveStore(storage));
    storage.readFailure = true;
    game.loadOrCreateVillage();
    assert.equal(game.boot.kind, 'blocked');
    assert.equal(storage.attempts, 0);
    storage.readFailure = false;
    storage.fail = { attempt: 1, mode: 'after' };
    game.loadOrCreateVillage();
    assert.equal(game.state, null);
    const candidate = game.saves.pending.raw;
    assert.equal(storage.read(keys[0]), candidate);
    game.retry();
    assert.equal(game.state.day, 1);
    assert.equal(game.saves.pending, null);
    assert.equal(storage.read(keys[0]), candidate);
    assert.equal(storage.writes.length, 1);
});

test('a prior annual-challenge save remains untouched until the player chooses to restart', () => {
    const raw = envelope(17, 5, 1, 3);
    const current = envelope(CONFIG_VERSION, 4);
    const storage = new MemoryStore([raw, current]), game = session(storage);
    assert.equal(game.boot.kind, 'incompatible');
    assert.equal(game.state, null);
    assert.equal(storage.writes.length, 0);
    assert.deepEqual(keys.map(k => storage.read(k)), [raw, current]);
    game.newVillage(true);
    assertNewVillage(game, storage);
    assert.equal(game.state.population.pending, 0);
});

test('device settings write independently of a running battle and village slots', () => {
    const body = JSON.parse(envelope(CONFIG_VERSION));
    delete body.checksum;
    body.payload.progress.data.settings = { speed: 3, music: false };
    const raw = canonical({ ...body, checksum: crc32(canonical(body)) });
    const storage = new MemoryStore([raw, null]), game = session(storage);
    assert.deepEqual(game.state.settings, { speed: 3, music: false });
    assert.equal(storage.writes.length, 0);
    game.command({ type: 'NIGHT' });
    const snapshot = keys.map(key => storage.read(key)), battle = game.battle;
    storage.fail = { attempt: storage.attempts + 1, mode: 'before' };
    game.command({ type: 'MUSIC', enabled: true });
    assert.equal(game.state.settings.music, false);
    assert.equal(game.saves.pending, null);
    assert(!game.pauses.has('SAVE_PENDING'));
    storage.fail = null;
    game.command({ type: 'MUSIC', enabled: true });
    assert.equal(game.battle, battle);
    assert.deepEqual(keys.map(key => storage.read(key)), snapshot);
    // Device settings remain independent of the values in the village snapshot.
    storage.values.set('daidai_village.device_settings', '{"speed":3,"music":true}');
    const reopened = session(storage);
    assert.deepEqual(reopened.state.settings, { speed: 3, music: true });
    reopened.newVillage();
    assert.deepEqual(reopened.state.settings, { speed: 3, music: true });
});

test('old/future config and schema mismatches preserve both original slots until explicit reset', () => {
    for (const raw of [envelope(20), envelope(21), envelope(CONFIG_VERSION + 1), envelope(CONFIG_VERSION, 1, 1, 5), envelope(CONFIG_VERSION, 1, 1, currentSchema + 1)]) {
        const storage = new MemoryStore([raw, raw]), game = session(storage);
        assert.equal(game.boot.kind, 'incompatible'); assert.equal(game.state, null);
        game.retry(); assert.equal(game.boot.kind, 'incompatible');
        assert.deepEqual([...storage.values.values()], [raw, raw]); assert.equal(storage.writes.length, 0);
    }
});

test('incompatible popup offers a working explicit reset instead of an ineffective reload action', () => {
    const storage = new MemoryStore([envelope(CONFIG_VERSION - 2), envelope(CONFIG_VERSION - 2)]), game = session(storage);
    const buttons = [], modals = [], labels = [], view = {};
    Object.assign(view, {
        game, modal(title, reason, close) { modals.push({ title, reason, close }); return { graphics: { drawRoundRect() {} } }; },
        ui: { image() {}, label(parent, text) { labels.push(text); return {}; }, centerButton(parent, text, y, action) { buttons.push({ text, action }); } }
    });
    drawBoot(view); assert.equal(modals[0].close, false); assert.match(labels[0], /替换旧进度/);
    assert.equal(buttons.length, 1); assert.equal(buttons[0].text, '重新开村');
    buttons[0].action(); assertNewVillage(game, storage);
});

test('confirmed reset handles both foreign, mixed, missing and corrupt slots and preserves other storage', () => {
    const foreign = envelope(CONFIG_VERSION - 2), current = envelope(CONFIG_VERSION, 100);
    for (const slots of [[foreign, foreign], [foreign, current], [current, foreign], [foreign, null], [null, foreign], [foreign, 'broken'], ['broken', foreign]]) {
        const storage = new MemoryStore(slots), game = session(storage);
        storage.values.set('ranking-independent-record', 'untouched'); game.newVillage(true);
        assertNewVillage(game, storage); assert.equal(storage.values.get('ranking-independent-record'), 'untouched');
        assert.equal(storage.writes.length, 2);
        game.command({ type: 'MUSIC', enabled: false }); assert.equal(storage.writes.length, 3);
        assert.equal(session(storage).state.settings.speed, 3);
    }
});

test('confirmed corrupt-save reset also replaces both slots and no longer asks for recovery on next startup', () => {
    const storage = new MemoryStore(['broken-a', 'broken-b']), game = session(storage);
    assert.equal(game.boot.kind, 'blocked'); assert.equal(game.boot.canReset, true); assert.equal(storage.writes.length, 0);
    game.newVillage(true); assertNewVillage(game, storage);
});

for (const attempt of [1, 2]) for (const mode of ['before', 'after']) {
    test(`reset write ${attempt} ${mode}-write failure retries the same candidate without duplicate village creation`, () => {
        const storage = new MemoryStore([envelope(CONFIG_VERSION - 2), envelope(CONFIG_VERSION - 2)]), game = session(storage);
        storage.fail = { attempt, mode }; game.newVillage(true);
        assert.equal(game.state, null); assert(game.pauses.has('SAVE_PENDING'));
        const pending = game.saves.pending, raw = pending.raw;
        game.newVillage(true); assert.equal(game.saves.pending, pending);
        storage.fail = null; game.retry(); assertNewVillage(game, storage);
        assert.equal(game.state, pending.state); assert.equal(storage.writes.length, 2);
        assert(storage.writes.every(([, value]) => value === raw)); assert.equal(game.pauses.has('SAVE_PENDING'), false);
    });
}

for (const mode of ['throw', 'mismatch']) {
    test(`reset final verification ${mode} keeps the pending candidate until both slots are verified`, () => {
        const storage = new MemoryStore([envelope(CONFIG_VERSION - 2), envelope(CONFIG_VERSION - 2)]), game = session(storage);
        storage.verifyFailure = mode; game.newVillage(true);
        assert.equal(game.state, null); assert(game.saves.pending); assert.equal(storage.writes.length, 2);
        const candidate = game.saves.pending.state;
        assert.deepEqual(session(storage).state, candidate);
        game.retry(); assert.equal(game.state, candidate); assert.equal(storage.writes.length, 2); assertNewVillage(game, storage);
    });
}

test('mixed-version reset interrupted between writes never resurrects the old high-revision village', () => {
    for (const foreignIndex of [0, 1]) {
        const slots = [envelope(CONFIG_VERSION, 100), envelope(CONFIG_VERSION, 100)]; slots[foreignIndex] = envelope(CONFIG_VERSION - 2);
        const storage = new MemoryStore(slots), game = session(storage);
        storage.fail = { attempt: 2, mode: 'before' }; game.newVillage(true);
        assert.equal(storage.writes[0][0], keys[1 - foreignIndex]);
        assert.equal(storage.values.get(keys[foreignIndex]), slots[foreignIndex]);
        const restarted = session(storage); assert.equal(restarted.state, null); assert.equal(restarted.boot.kind, 'incompatible');
        storage.fail = null; restarted.newVillage(true); assertNewVillage(restarted, storage);
    }
});

test('both foreign slots still require explicit reset after an interruption between writes', () => {
    const storage = new MemoryStore([envelope(CONFIG_VERSION - 2), envelope(CONFIG_VERSION - 2)]), game = session(storage);
    storage.fail = { attempt: 2, mode: 'before' }; game.newVillage(true);
    const restarted = session(storage); assert.equal(restarted.state, null); assert.equal(restarted.boot.kind, 'incompatible');
    assert.equal(storage.writes.length, 1);
});

test('reset refuses any concurrent slot change, including deletion or corruption, before either write', () => {
    for (const index of [0, 1]) for (const changed of [null, 'other-corruption', envelope(CONFIG_VERSION, 200, 9)]) {
        const storage = new MemoryStore([envelope(CONFIG_VERSION - 2), envelope(CONFIG_VERSION - 2)]), game = session(storage);
        if (changed === null) storage.values.delete(keys[index]); else storage.values.set(keys[index], changed);
        const before = [...storage.values]; game.newVillage(true);
        assert.equal(game.state, null); assert.match(game.error, /确认重开后发生变化/);
        assert.equal(storage.writes.length, 0); assert.deepEqual([...storage.values], before);
    }
});

test('pending reset retry refuses a new concurrent record after a partial write', () => {
    const storage = new MemoryStore([envelope(CONFIG_VERSION - 2), envelope(CONFIG_VERSION - 2)]), game = session(storage);
    storage.fail = { attempt: 2, mode: 'before' }; game.newVillage(true);
    const concurrent = envelope(CONFIG_VERSION, 200, 9); storage.values.set(keys[1], concurrent); storage.fail = null;
    game.retry(); assert.equal(game.state, null); assert.equal(storage.writes.length, 1); assert.equal(storage.values.get(keys[1]), concurrent);
});

test('reset cannot bypass unavailable reads, conflicting valid saves, or normal loaded progress', () => {
    const unreadable = new MemoryStore([null, null]); unreadable.readFailure = true;
    const conflict = new MemoryStore([envelope(CONFIG_VERSION, 10, 1), envelope(CONFIG_VERSION, 10, 2)]);
    const valid = new MemoryStore([envelope(CONFIG_VERSION), null]);
    for (const storage of [unreadable, conflict, valid, new MemoryStore([null, null])]) {
        const game = session(storage), original = game.state; game.newVillage(true);
        assert.equal(storage.writes.length, 0); assert.equal(game.state, original); assert.equal(game.saves.pending, null);
    }
});

test('temporary read failure still retries the existing progress without resetting it', () => {
    const storage = new MemoryStore([envelope(CONFIG_VERSION), null]); storage.readFailure = true;
    const game = session(storage); assert.equal(game.boot.kind, 'blocked'); assert.equal(game.boot.canReset, false);
    storage.readFailure = false; game.retry(); assert.equal(game.state.day, 1); assert.equal(storage.writes.length, 0);
});

test('explicit incompatible reset does not inherit stale in-memory legacy or history', () => {
    const storage = new MemoryStore([envelope(CONFIG_VERSION), null]), game = session(storage);
    game.state.legacy.bestNight = 99; game.state.legacy.births = 12;
    const foreign = envelope(CONFIG_VERSION - 2); storage.values.set(keys[0], foreign); storage.values.set(keys[1], foreign); game.load();
    assert.equal(game.boot.kind, 'incompatible'); game.newVillage(true); assertNewVillage(game, storage);
    assert.equal(game.state.legacy.bestNight, 0); assert.equal(game.state.legacy.births, 0);
    assert(!('history' in game.state)); assert(!('favorites' in game.state));
});

test('previous schema leaves the original village and inventory in place until an explicit restart', () => {
    const old = JSON.parse(envelope(CONFIG_VERSION, 8, 7, 5));
    delete old.checksum;
    old.payload.history = [];
    old.payload.favorites = [];
    old.payload.heroCards.history = [];
    const raw = canonical({ ...old, checksum: crc32(canonical(old)) });
    const memory = new MemoryStore([raw, raw]);
    const backpack = 'daidai_village.backpack';
    memory.values.set(backpack, JSON.stringify({ version: 1, villageId: null, items: { gate_kit: 3 } }));
    memory.remove = k => memory.values.delete(k);
    const before = [...memory.values], game = session(memory);
    assert.equal(game.boot.kind, 'incompatible');
    game.newVillage(); game.retry();
    assert.deepEqual([...memory.values], before);
    assert.equal(memory.writes.length, 0);
    game.newVillage(true);
    assertNewVillage(game, memory);
    assert.equal(JSON.parse(memory.read(keys[0])).schemaVersion, currentSchema);
    assert(!Object.hasOwn(game.state, 'history'));
    assert(!Object.hasOwn(game.state, 'favorites'));
    assert(!Object.hasOwn(game.state.heroCards, 'history'));
    assert.equal(memory.read(backpack), null);
});

test('inspection alone does not write or convert older envelopes', () => {
    const raw = envelope(22, 2, 1, 5), memory = new MemoryStore([raw, null]);
    const store = new SaveStore(memory);
    assert.equal(store.inspect().kind, 'incompatible');
    assert.equal(store.pending, null);
    assert.equal(memory.writes.length, 0);
    assert.deepEqual(keys.map(key => memory.read(key)), [raw, null]);
});

test('current battle snapshot and its return point survive a cold load', () => {
    const storage = new MemoryStore([null, null]), game = session(storage);
    game.newVillage();
    game.command({ type: 'NIGHT' });
    assert.equal(game.state.phase, 'NIGHT');
    const original = structuredClone(game.state.night), writes = storage.writes.length;
    const reopened = session(storage);
    assert.deepEqual(reopened.state.night, original);
    assert.equal(storage.writes.length, writes);
    reopened.pause('CHOICE');
    reopened.abandonNight('VILLAGE');
    assert.equal(reopened.state.phase, 'DAY');
    assert.equal(reopened.state.coins, original.returnPoint.coins);
});

test('startup replaces verified older villages, including an interrupted reset, without reading their inventory', () => {
    const old = envelope(previousRules, 47, 2, previousSchema);
    for (const slots of [[old, old], [null, old], [old, null], [old, envelope(previousRules, 48, 1, previousSchema)]]) {
        const storage = new MemoryStore(slots);
        storage.remove = key => storage.values.delete(key);
        const {VILLAGE_ITEM_KEYS} = require(path.join(compiled, 'storage/VillageItemStorage.js'));
        for (const key of Object.values(VILLAGE_ITEM_KEYS)) storage.values.set(key, 'obsolete');
        storage.values.set('ranking-independent-record', 'untouched');
        storage.fail = {attempt:2, mode:'before'};
        new GameSession(new SaveStore(storage)).loadOrCreateVillage();
        const first = storage.writes[0][1];
        const game = new GameSession(new SaveStore(storage));
        game.loadOrCreateVillage();
        assertNewVillage(game, storage);
        assert.equal(storage.read(keys[0]), first);
        assert.equal(JSON.parse(first).schemaVersion, currentSchema);
        assert.equal(storage.read('ranking-independent-record'), 'untouched');
        for (const key of Object.values(VILLAGE_ITEM_KEYS)) assert.equal(storage.read(key), null);
    }
    for (const second of ['broken', envelope(CONFIG_VERSION), envelope(CONFIG_VERSION, 1, 1, currentSchema + 1),
        envelope(previousRules, 47, 1, previousSchema), envelope(CONFIG_VERSION + 1, 1, 1, previousSchema)]) {
        const storage = new MemoryStore([old, second]);
        new GameSession(new SaveStore(storage)).loadOrCreateVillage();
        assert.equal(storage.writes.length, 0);
    }
});

test('invalid population groups, birth progress or labor balances cannot reach either slot', () => {
    const memory = new MemoryStore([null, null]), store = new SaveStore(memory);
    store.inspect();
    for (const change of [
        s => s.population.ages.pop(),
        s => s.population.ages.push(0),
        s => delete s.population.ages[0],
        s => s.population.ages[0] = -1,
        s => s.population.ages[0] = 1.2,
        s => s.population.ages[0] = RESIDENTIAL.initialCapacity,
        s => s.population.credit = POPULATION.birthThreshold,
        s => s.population.pending = -1,
        s => s.population.pending = Number.MAX_SAFE_INTEGER + 1,
        s => s.population.notice = { day: 0, amount: 0 },
        s => s.houses = Number.MAX_SAFE_INTEGER,
        s => s.houses = Number.MAX_SAFE_INTEGER - RESIDENTIAL.initialCapacity,
        s => s.population.ages[AGE_COUNT - 1] = Number.MAX_SAFE_INTEGER - 1,
        s => {
            const group = s.population.ages.findIndex(count => count > 0);
            s.population.ages[group] = Math.ceil(Number.MAX_SAFE_INTEGER / POPULATION.earn);
            s.houses = s.population.ages[group];
        }
    ]) {
        const s = createGame(1); change(s);
        assert.throws(() => store.prepare(s));
        assert.equal(store.pending, null);
    }
    assert.equal(memory.writes.length, 0);
});

test('housing and population above the former 107-person cap persist and remain bounded by actual housing', () => {
    const state = createGame(1), memory = new MemoryStore([null, null]), store = new SaveStore(memory);
    store.inspect();
    state.houses = 151;
    const cap = RESIDENTIAL.initialCapacity + (state.houses - 1) * RESIDENTIAL.capacityPerLevel;
    state.population.ages[0] = cap - populationCounts(state).total;
    assert(cap > 107);
    store.prepare(state); store.commit();
    const cold = new SaveStore(memory).inspect();
    assert.equal(cold.kind, 'ready');
    assert.equal(populationCounts(cold.state).total, cap);
    cold.state.population.ages[0]++;
    assert.throws(() => store.prepare(cold.state), /住房容量/);
    assert.equal(memory.writes.length, 1);
});

test('cold loads retain a winning notice independently of unclaimed income and never synthesize one for defeat', () => {
    const state = createGame(1), memory = new MemoryStore([null, null]), store = new SaveStore(memory);
    store.inspect();
    const { workers, total, net } = populationCounts(state);
    applyCommand(state, { type: 'NIGHT' });
    assert.deepEqual(state.night.labor, { workers, total });
    const brokenLabor = structuredClone(state); brokenLabor.night.labor.workers--;
    assert.throws(() => store.prepare(brokenLabor), /村民人数快照/);
    const brokenReward = structuredClone(state); brokenReward.night.reward.total += net;
    assert.throws(() => store.prepare(brokenReward), /尔币奖励/);
    finishNight(state, state.gate);
    assert.equal(state.phase, 'DAWN');
    const expected = { day: 1, amount: net };
    assert.deepEqual(state.population.notice, expected);
    store.prepare(state); store.commit();
    assert.deepEqual(new SaveStore(memory).inspect().state.population.notice, expected);
    applyCommand(state, { type: 'FINALIZE' });
    store.prepare(state); store.commit();
    const day = new SaveStore(memory).inspect().state;
    assert.deepEqual(day.population.notice, expected);
    assert.equal(day.population.pending, net);
    for (const malformed of [{ day: 2, amount: net }, { day: 1, amount: net + 1 }, { day: 1, amount: -1 }]) {
        day.population.notice = malformed;
        assert.throws(() => store.prepare(day), /村民结算提示/);
    }
    delete day.population.notice;
    store.prepare(day); store.commit();
    const closed = new SaveStore(memory).inspect().state;
    assert.equal(closed.population.pending, net);
    assert.equal(closed.population.notice, undefined);
    applyCommand(closed, { type: 'NIGHT' });
    closed.population.notice = expected;
    assert.throws(() => store.prepare(closed), /村民结算提示/);
    delete closed.population.notice;
    finishNight(closed, 0);
    store.prepare(closed); store.commit();
    const failed = new SaveStore(memory).inspect().state;
    assert.equal(failed.phase, 'DAY');
    assert.equal(failed.population.pending, net);
    assert.equal(failed.population.notice, undefined);
    assert.equal(failed.gate, 1);
    assert.equal(failed.defeats, 1);
    failed.population.notice = { ...expected, day: failed.day };
    assert.throws(() => store.prepare(failed), /村民结算提示/);
});

for (const mode of ['before', 'after']) for (const claim of [false, true]) {
    test(`labor ${claim ? 'claim' : 'dismissal'} survives ${mode}-write failure without a second wallet or popup change`, () => {
        const memory = new MemoryStore([null, null]), store = new SaveStore(memory);
        store.inspect();
        const state = createGame(1);
        applyCommand(state, { type: 'NIGHT' });
        finishNight(state, state.gate);
        store.prepare(state); store.commit();
        const game = session(memory);
        assert.equal(game.state.phase, 'DAY');
        const { coins, completed, population } = game.state;
        const action = () => claim ? game.claimLabor() : game.dismissLabor(completed);
        game.dismissLabor(completed + 1);
        assert.deepEqual(game.state.population, state.population);
        memory.fail = { attempt: memory.attempts + 1, mode };
        action();
        const candidate = game.saves.pending;
        assert(candidate);
        game.claimLabor();
        game.dismissLabor(completed);
        assert.equal(game.saves.pending, candidate);
        assert.equal(game.state.coins, coins);
        assert.deepEqual(game.state.population, state.population);
        assert.equal(game.takeLaborFeedback(), 0);
        assert.equal(game.guides.get('claim'), 0);
        const interrupted = session(memory);
        assert.deepEqual(interrupted.state, mode === 'after' ? candidate.state : game.state);
        memory.fail = null;
        game.retry();
        assert.equal(game.saves.pending, null);
        assert.equal(memory.writes.filter(([, raw]) => raw === candidate.raw).length, 1);
        assert.equal(game.takeLaborFeedback(), claim ? population.pending : 0);
        assert.equal(game.takeLaborFeedback(), 0);
        const cold = session(memory), count = memory.writes.length;
        assert.equal(cold.state.population.notice, undefined);
        assert.equal(cold.state.population.pending, claim ? 0 : population.pending);
        assert.equal(cold.state.coins, coins + (claim ? population.pending : 0));
        assert.equal(cold.guides.get('claim'), claim ? 1 : 0);
        cold.dismissLabor(completed);
        if (claim) cold.claimLabor();
        assert.equal(memory.writes.length, count);
    });
}
