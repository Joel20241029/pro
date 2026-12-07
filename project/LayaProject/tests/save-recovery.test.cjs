const { test } = require('node:test'), assert = require('node:assert/strict'), path = require('node:path');
const compiled = process.env.DAIDAI_TEST_BUILD;
if (!compiled) throw new Error('Set DAIDAI_TEST_BUILD to the compiled project under Downloads');
const { SaveStore, canonical, crc32 } = require(path.join(compiled, 'storage/SaveStore.js'));
const { GameSession } = require(path.join(compiled, 'game/GameSession.js'));
const { createGame, applyCommand } = require(path.join(compiled, 'game/VillageRules.js'));
const { CONFIG_VERSION } = require(path.join(compiled, 'game/GameConfig.js'));
const { LEGACY_TOWER_SLOT_COUNT, WAVE_RHYTHM } = require(path.join(compiled, 'config/DefenseConfig.js'));
const { STRAIGHT_ROAD_V6 } = require(path.join(compiled, 'config/StraightRoadConfig.js'));
const { waveDifficulty } = require(path.join(compiled, 'game/WaveDifficulty.js'));
global.Laya = { Sprite: class {}, OpenDataContextView: class {}, Texture2D: class {} };
const { drawBoot } = require(path.join(compiled, 'view/panels/SessionPanels.js'));
const keys = ['daidai_village.save.a', 'daidai_village.save.b'];
const recordedLegacyNight = require('./fixtures/save-v22-night.json');

function envelope(configVersion, revision = 1, seed = 1, schemaVersion = 5) {
    const body = { schemaVersion, configVersion, revision, commitId: `fixture:${seed}:${revision}`, commitType: 'NORMAL', payload: createGame(seed) };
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
    assert.equal(game.boot, null); assert.equal(game.state.day, 1); assert.equal(game.state.people.length, 6);
    assert.equal(game.state.completed, 0); assert.equal(game.saves.pending, null);
    const raw = storage.values.get(keys[0]); assert.equal(storage.values.get(keys[1]), raw);
    assert.deepEqual(JSON.parse(raw).payload, game.state); assert.equal(JSON.parse(raw).configVersion, CONFIG_VERSION);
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

test('five-slot day saves use six pads but an old active night keeps its original numbering', () => {
    for (const phase of ['DAY', 'NIGHT']) {
        const payload = createGame(7);
        delete payload.towerLayout;
        const { generateWave } = require(path.join(process.env.DAIDAI_TEST_BUILD, 'game/WaveGenerator'));
        payload.wave = generateWave(payload, WAVE_RHYTHM.fixed);
        payload.towers[0].level = 4;
        if (phase === 'NIGHT') applyCommand(payload, { type: 'NIGHT' });
        payload.towers.length = LEGACY_TOWER_SLOT_COUNT;
        const body = { schemaVersion: 5, configVersion: CONFIG_VERSION, revision: 2,
            commitId: `legacy-five:${phase}`, commitType: 'NORMAL', villageId: 'existing-village', payload };
        const raw = canonical({ ...body, checksum: crc32(canonical(body)) });
        const storage = new MemoryStore([raw, null]), store = new SaveStore(storage);
        const loaded = store.inspect();
        assert.equal(loaded.kind, 'ready');
        const wave = loaded.state.wave;
        const signature = entries => entries.map(({kind, appearanceSeed}) => [kind, appearanceSeed]);
        if (phase === 'DAY') {
            assert.equal(wave.rhythm, WAVE_RHYTHM.cardTuned);
            assert.deepEqual(signature(wave.entries), signature(payload.wave.entries));
        } else assert.deepEqual(wave, payload.wave);
        const empty = { kind: null, level: 0, operator: null };
        const towers = phase === 'DAY' ? [...payload.towers.slice(0, 4), empty, payload.towers[4]]
            : [...payload.towers, empty, empty, empty];
        assert.deepEqual(loaded.state, { ...payload, wave, towers, ...(phase === 'DAY' ? { towerLayout: STRAIGHT_ROAD_V6 } : {}) });
        assert.equal(store.villageId, 'existing-village');
        assert.equal(storage.writes.length, 0);
        assert.equal(storage.read(keys[0]), raw);
        store.prepare(loaded.state); store.commit();
        assert.equal(storage.read(keys[0]), raw);
        assert.deepEqual(JSON.parse(storage.read(keys[1])).payload, loaded.state);
        assert.deepEqual(new SaveStore(storage).inspect(), loaded);
    }
});

test('eight-tower save keeps the side and staff, fills a same-side vacancy, and refunds only overflow once', () => {
    const { TOWER_BUILD_COINS } = require(path.join(compiled, 'config/DefenseConfig'));
    const { upgradeCost } = require(path.join(compiled, 'game/Growth'));
    const payload = createGame(42);
    delete payload.towerLayout;
    const vacant = { kind: null, level: 0, operator: null };
    payload.towers = payload.towers.map((t, i) => i === 2 ? vacant : t.kind ? t : { kind: 'ARROW', level: i, operator: null });
    const moved = { kind: 'STONE', level: 3, operator: payload.people[4].id };
    const surplus = { kind: 'ARROW', level: 5, operator: null };
    payload.towers.push(moved, surplus);
    const body = { ...JSON.parse(envelope(CONFIG_VERSION)), payload };
    delete body.checksum;
    const raw = canonical({ ...body, checksum: crc32(canonical(body)) });
    const storage = new MemoryStore([raw, null]), store = new SaveStore(storage);
    const loaded = store.inspect();
    assert.equal(loaded.kind, 'ready');
    const expectedRefund = TOWER_BUILD_COINS + [1, 2, 3, 4].reduce((sum, level) => sum + upgradeCost('TOWER', level).coins, 0);
    assert.equal(loaded.state.coins, payload.coins + expectedRefund);
    assert.deepEqual(loaded.state.towers, [payload.towers[0], payload.towers[1], moved, payload.towers[3], payload.towers[5], payload.towers[4]]);
    assert.equal(loaded.state.towerLayout, STRAIGHT_ROAD_V6);
    store.prepare(loaded.state); store.commit();
    assert.deepEqual(new SaveStore(storage).inspect().state, loaded.state);
    assert.equal(storage.read(keys[0]), raw);
});

test('a resumed eight-tower night waits for victory or retreat before migrating the village', () => {
    const { finishNight } = require(path.join(compiled, 'game/VillageRules'));
    const payload = createGame(43);
    delete payload.towerLayout;
    payload.towers.push({ kind: 'ARROW', level: 3, operator: payload.people[4].id }, { kind: null, level: 0, operator: null });
    applyCommand(payload, { type: 'NIGHT' });
    const body = { ...JSON.parse(envelope(CONFIG_VERSION)), payload };
    delete body.checksum;
    const raw = canonical({ ...body, checksum: crc32(canonical(body)) });
    const storage = new MemoryStore([raw, null]), game = session(storage);
    assert.equal(game.battle.road.pads.length, 8);
    assert.equal(game.state.towerLayout, undefined);
    const won = structuredClone(game.state);
    finishNight(won, game.battle.gate, game.battle.operators, game.battle.base.towers);
    assert.equal(won.phase, 'DAWN');
    assert.equal(won.towerLayout, STRAIGHT_ROAD_V6);
    assert.equal(won.towers[2].level, 3);
    game.pause('CHOICE');
    game.abandonNight();
    assert.equal(game.state.phase, 'DAY');
    assert.equal(game.state.towerLayout, STRAIGHT_ROAD_V6);
    assert.equal(session(storage).state.towers[2].level, 3);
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
    assert(game.state.people.every(p => p.quality === 'COMMON'));
});

test('device settings inherit legacy values and write independently of a running battle and village slots', () => {
    const body = JSON.parse(envelope(CONFIG_VERSION));
    delete body.checksum;
    body.payload.settings = { speed: 2, music: false };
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
    // Newer device settings may add fields that the village checksum cannot serialize.
    storage.values.set('daidai_village.device_settings', '{"speed":2,"music":true,"interfaceScale":1.5}');
    const reopened = session(storage);
    assert.deepEqual(reopened.state.settings, { speed: 3, music: true });
    reopened.newVillage();
    assert.deepEqual(reopened.state.settings, { speed: 3, music: true });
});

test('old/future config and schema mismatches preserve both original slots until explicit reset', () => {
    for (const raw of [envelope(20), envelope(21), envelope(CONFIG_VERSION + 1), envelope(CONFIG_VERSION, 1, 1, 4), envelope(CONFIG_VERSION, 1, 1, 6)]) {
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
    assert.equal(game.state.legacy.bestNight, 0); assert.equal(game.state.legacy.births, 0); assert.deepEqual(game.state.history, []);
});

function legacyEnvelope(edit) {
    const { checksum, ...body } = structuredClone(recordedLegacyNight);
    edit(body.payload, body);
    return canonical({ ...body, checksum: crc32(canonical(body)) });
}

test('v22 migration rolls back the recorded night once and preserves both slots until a new save', () => {
    const { payload } = recordedLegacyNight;
    const raw = canonical(recordedLegacyNight), memory = new MemoryStore([raw, null]);
    const store = new SaveStore(memory), loaded = store.inspect();
    assert.equal(loaded.kind, 'ready');
    assert.equal(loaded.state.phase, 'DAY');
    assert.equal(loaded.state.night, null);
    const back = payload.night.returnPoint;
    assert.equal(loaded.state.coins, back.wood + Math.floor(back.food / 2));
    assert.equal(loaded.state.gate, back.gate);
    assert.equal(loaded.state.rewardDie, 6);
    assert.equal(loaded.state.patrol.rationReady, true);
    assert.equal(loaded.state.patrol.radiusReady, true);
    assert.equal(loaded.state.wave.rhythm, WAVE_RHYTHM.cardTuned);
    assert.equal(loaded.state.wave.entries.length, payload.wave.entries.length);
    assert.deepEqual(loaded.state.rng, payload.rng);
    assert.equal(memory.writes.length, 0);
    assert.equal(memory.read(keys[0]), raw);

    store.prepare({ ...loaded.state, coins: loaded.state.coins + 7 });
    store.commit();
    const latest = JSON.parse(memory.read(keys[1]));
    assert.equal(latest.configVersion, CONFIG_VERSION);
    assert.equal(latest.villageId, recordedLegacyNight.villageId);
    assert.equal(latest.revision, recordedLegacyNight.revision + 1);
    assert.equal(memory.read(keys[0]), raw);
    assert.equal(new SaveStore(memory).inspect().state.coins, loaded.state.coins + 7);
});

test('v22 historical night without a trustworthy rollback keeps its battle and receives no second reward', () => {
    const raw = legacyEnvelope(legacy => { delete legacy.night.returnPoint; legacy.night.hungry = true; });
    const { payload } = recordedLegacyNight;
    const loaded = new SaveStore(new MemoryStore([raw, null])).inspect();
    assert.equal(loaded.kind, 'ready');
    assert.equal(loaded.state.phase, 'NIGHT');
    assert.equal(loaded.state.night.reward, undefined);
    assert.equal(loaded.state.night.hungry, true);
    assert.equal(loaded.state.coins, payload.wood + Math.floor(payload.food / 2));
    assert.deepEqual(loaded.state.wave, payload.wave);
});

test('v22 pending backpack transaction completes with the original operation identifier exactly once', () => {
    const backpack = 'daidai_village.backpack';
    const raw = legacyEnvelope((legacy, envelope) => {
        legacy.phase = 'DAY'; legacy.night = null;
        envelope.backpackChange = { id: 'liang_essence', delta: 1, before: 0 };
    });
    const memory = new MemoryStore([raw, raw]), store = new SaveStore(memory);
    assert.equal(store.inspect().kind, 'complete-backpack-change');
    assert.equal(store.pending.raw, raw);
    assert.equal(store.pending.backpack.operation, recordedLegacyNight.commitId);
    store.commit();
    assert.equal(new SaveStore(memory).inspect().kind, 'ready');
    assert.deepEqual(JSON.parse(memory.read(backpack)).items, { liang_essence: 1 });
    assert.equal(JSON.parse(memory.read(backpack)).lastAppliedOperation, recordedLegacyNight.commitId);
    assert.deepEqual(memory.writes.map(([key]) => key), [backpack]);
    assert.deepEqual(keys.map(key => memory.read(key)), [raw, raw]);
});

test('v22 checksum failure preserves the original slot before inspecting economy fields', () => {
    const tampered = structuredClone(recordedLegacyNight);
    tampered.payload.wood++;
    const raw = canonical(tampered), memory = new MemoryStore([raw, null]);
    assert.equal(new SaveStore(memory).inspect().kind, 'blocked');
    assert.equal(memory.writes.length, 0);
    assert.equal(memory.read(keys[0]), raw);
});

test('v22 dawn migration filters retired village policies and preserves pending travelers', () => {
    const options = ['policy_harvest', 'policy_logging', 'policy_prepare'];
    const policy = { kind: 'POLICY', options };
    const dawn = (choices) => legacyEnvelope(legacy => {
        legacy.phase = 'DAWN'; legacy.day = 5; legacy.completed = legacy.legacy.bestNight = 4;
        legacy.wave = null; legacy.night = null; legacy.policy = null;
        legacy.choices = choices(legacy);
    });
    const raw = dawn(legacy => [policy, { kind: 'TRAVELER', person: {
        ...legacy.people[0], id: `${legacy.run}:${legacy.nextPerson++}`, name: '旅人', origin: 'TRAVELER',
        quality: 'LEGENDARY', job: 'WAITING', nights: 22, traits: ['trait_diligent', 'trait_woodwise', 'trait_frugal']
    } }]);
    const memory = new MemoryStore([raw, null]);
    const pending = session(memory);
    assert.equal(pending.state.phase, 'DAWN');
    assert.equal(pending.state.choices.length, 1);
    assert.equal(pending.state.choices[0].person.name, '旅人');
    assert.deepEqual(new Set(pending.state.choices[0].person.traits), new Set(['trait_crafty', 'trait_strong', 'trait_nimble']));
    assert.equal(memory.writes.length, 0);
    assert.equal(memory.values.get(keys[0]), raw);
    pending.command({ type: 'CHOOSE', value: 'decline' });
    assert.equal(pending.state.phase, 'DAY');
    assert(!Object.hasOwn(pending.state, 'policy'));
    assert(!Object.hasOwn(JSON.parse(memory.values.get(keys[1])).payload, 'policy'));

    const onlyPolicy = new MemoryStore([dawn(() => [policy]), null]);
    const skipped = session(onlyPolicy);
    assert.equal(skipped.state.phase, 'DAY');
    assert.equal(skipped.state.day, 5);
    const malformed = dawn(() => [{ ...policy, options: [options[0], options[0], 'other'] }]);
    assert.equal(new SaveStore(new MemoryStore([malformed, null])).inspect().kind, 'blocked');
});
