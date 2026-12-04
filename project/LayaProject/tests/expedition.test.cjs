const assert = require('node:assert/strict');
const { test } = require('node:test');
const read = name => require(`${process.env.DAIDAI_TEST_BUILD}/${name}.js`);
const { GameSession } = read('game/GameSession');
const { SaveStore } = read('storage/SaveStore');
const { validateState } = read('storage/StateValidation');
const { createGame, applyCommand, finishNight, economy, person } = read('game/VillageRules');
const { clone, isExploring } = read('game/GameState');
const { generateWave } = read('game/WaveGenerator');
const { replacementOperators } = read('game/VillageJobs');
const { essenceTargets } = read('game/ShopRules');
const { expeditionClaimQuote, expeditionDeparturePreview, expeditionUnavailableReason, migrateLegacyExpedition } = read('game/Expedition');

function village(completed = 8, seed = 42) {
    const s = createGame(seed);
    s.completed = s.legacy.bestNight = completed;
    s.day = completed + 1;
    s.wave = generateWave(s);
    const traveler = s.people.find(p => !expeditionUnavailableReason(s, p.id)) ??
        s.people.find(p => p.id !== s.patrol.captain && !s.towers.some(tower => tower.operator === p.id));
    return { s, id: traveler.id };
}

function acknowledge(s) {
    return { type: 'ACK_EXPEDITION_REPORT', run: s.run, departedAfter: s.expedition.departedAfter, reportCount: s.expedition.reports.length };
}

function night(s, victory = true, readReport = true) {
    applyCommand(s, { type: 'NIGHT' });
    validateState(s);
    finishNight(s, victory ? s.gate : 0, s.towers.map(t => t.operator));
    validateState(s);
    if (victory) {
        if (readReport && s.expedition?.reportPending) applyCommand(s, acknowledge(s));
        while (s.choices.length) {
            const first = s.choices[0];
            applyCommand(s, { type: 'CHOOSE', value: first.kind === 'TRAVELER' ? 'decline' : first.options[0] });
        }
        applyCommand(s, { type: 'FINALIZE' });
        validateState(s);
    }
}

function storage(s) {
    const data = new Map();
    let interrupted = false;
    const port = { read: key => data.get(key) ?? null, remove: key => data.delete(key), write(key, value) {
        if (interrupted) throw new Error('保存中断');
        data.set(key, value);
    } };
    const save = new SaveStore(port);
    save.inspect(); save.prepare(s, 'NORMAL', true); save.commit();
    return {
        open(date = '2026-11-26') {
            const game = new GameSession(new SaveStore(port), () => date);
            game.load();
            assert(game.state);
            return game;
        },
        interrupt(value) { interrupted = value; }
    };
}

test('521 unlocks using this village and previews the actual departure and replacement', () => {
    const { s, id } = village(7);
    s.legacy.bestNight = 60;
    const start = { type: 'START_EXPEDITION', id, route: 'lobby' };
    assert.throws(() => applyCommand(s, start), /第 8 波/);
    night(s);
    assert.match(expeditionUnavailableReason(s, s.patrol.captain), /队长/);
    assert.match(expeditionUnavailableReason(s, s.towers.find(t => t.operator).operator), /驻塔/);
    const count = s.people.length, before = economy(s);
    const preview = expeditionDeparturePreview(s, id, 'lobby');
    applyCommand(s, start);
    const after = economy(s);
    assert.equal(s.people.length, count);
    assert.equal(after.sewing - before.sewing, preview.coins);
    assert(isExploring(s, id));
    assert(!replacementOperators(s, 0).some(p => p.id === id));
    assert(!essenceTargets(s).some(p => p.id === id));
    assert.throws(() => applyCommand(s, { type: 'JOB', id, job: 'SEWING' }), /未荣休的成年村民/);
    assert.throws(() => applyCommand(s, start), /已有村民/);
    validateState(s);
});

for (const [route, nights] of [['lobby', 3], ['overnight', 5]]) {
    test(`521 ${route} keeps age through return, draws once per win, and then resumes aging`, () => {
        const { s, id } = village();
        const originalAge = person(s, id).nights;
        applyCommand(s, { type: 'START_EXPEDITION', id, route });
        const replay = clone(s), noTrip = clone(s);
        delete noTrip.expedition;
        for (let i = 1; i <= nights; i++) {
            night(s); night(replay); night(noTrip);
            assert.deepEqual(replay.expedition, s.expedition);
            assert.equal(s.rng.world, noTrip.rng.world);
            assert.equal(s.expedition.reports.length, i);
            assert.equal(person(s, id).nights, originalAge);
            assert.equal(isExploring(s, id), i < nights);
        }
        assert.equal(s.expedition.remaining, true);
        assert.equal(new Set(s.expedition.reports.map(report => report.event)).size, nights);
        night(s);
        assert.equal(person(s, id).nights, originalAge - 1);
        assert.equal(s.expedition.reports.length, nights);
    });
}

test('521 night exit, loss and restarting never progress an active trip', () => {
    const { s, id } = village();
    applyCommand(s, { type: 'START_EXPEDITION', id, route: 'lobby' });
    night(s);
    const lost = clone(s);
    night(lost, false);
    assert.deepEqual(lost.expedition, s.expedition);
    const fixture = storage(s), game = fixture.open();
    game.command({ type: 'NIGHT' });
    const reloaded = fixture.open();
    assert.equal(reloaded.state.phase, 'NIGHT');
    assert(!reloaded.state.night.adults.includes(id));
    reloaded.pause('CHOICE');
    reloaded.abandonNight();
    assert.deepEqual(reloaded.state.expedition, s.expedition);
    reloaded.newVillage();
    assert.equal(fixture.open().state.expedition, undefined);
});

test('521 previous departures keep the route item and claim it atomically across retries', () => {
    const { s, id } = village();
    applyCommand(s, { type: 'START_EXPEDITION', id, route: 'lobby' });
    delete s.expedition.rewardRules;
    for (let i = 0; i < 3; i++) night(s);
    const fixture = storage(s), game = fixture.open(), wallet = game.state.coins;
    assert.equal(expeditionClaimQuote(game.state), 'gate_kit');
    fixture.interrupt(true);
    game.command({ type: 'CLAIM_EXPEDITION' });
    assert(game.saves.pending);
    assert.equal(game.state.expedition.remaining, true);
    assert.equal(game.villageItems.backpack().items.gate_kit, undefined);
    fixture.interrupt(false);
    game.retry();
    const reloaded = fixture.open();
    assert.equal(reloaded.state.expedition, undefined);
    assert.equal(reloaded.state.coins, wallet);
    assert.equal(reloaded.villageItems.backpack().items.gate_kit, 1);
    reloaded.command({ type: 'CLAIM_EXPEDITION' });
    assert.match(reloaded.error, /暂无/);
    assert.equal(reloaded.villageItems.backpack().items.gate_kit, 1);
});

test('521 new expeditions use the same three reward choices and route-specific coin ranges', () => {
    for (const [route, nights, mid, final] of [['lobby', 3, [4, 8], [20, 30]], ['overnight', 5, [6, 12], [40, 55]]]) {
        const rewards = new Set();
        let drops = 0, empty = 0;
        for (let seed = 1; seed <= 72; seed++) {
            const { s, id } = village(8, seed);
            applyCommand(s, { type: 'START_EXPEDITION', id, route });
            const legacyTrip = clone(s);
            delete legacyTrip.expedition.rewardRules;
            let earned = 0;
            for (let i = 1; i <= nights; i++) {
                night(s); night(legacyTrip);
                const { coins } = s.expedition.reports.at(-1);
                if (i === nights) assert.equal(coins, undefined);
                else if (coins === undefined) empty++;
                else { assert(coins >= mid[0] && coins <= mid[1]); drops++; earned += coins; }
                assert.equal(s.coins - legacyTrip.coins, earned);
            }
            const reward = expeditionClaimQuote(s);
            rewards.add(typeof reward === 'string' ? reward : 'coins');
            if (typeof reward !== 'string') assert(reward.coins >= final[0] && reward.coins <= final[1]);
        }
        assert.deepEqual(rewards, new Set(['gate_kit', 'patrol_ration', 'coins']));
        const dropRate = drops / (drops + empty);
        assert(dropRate > .2 && dropRate < .6, `${route} ${dropRate}`);
    }
});

test('521 mid-trip and final wallet awards survive save retry and reload without paying twice', () => {
    let s, id, expected;
    for (let seed = 1; seed <= 72; seed++) {
        ({ s, id } = village(8, seed));
        applyCommand(s, { type: 'START_EXPEDITION', id, route: 'lobby' });
        expected = clone(s);
        for (let i = 0; i < 3; i++) night(expected);
        if (expected.expedition.reports[0].coins && typeof expected.expedition.reward === 'object') break;
    }
    assert(expected.expedition.reports[0].coins && expected.expedition.reward.coins);
    const fixture = storage(s), game = fixture.open();
    game.command({ type: 'NIGHT' });
    const wallet = game.state.coins;
    const battle = game.battle;
    battle.outcome = 'WIN';
    fixture.interrupt(true);
    assert(game.collectBattleStep(battle, game.state));
    assert(game.saves.pending);
    assert.equal(fixture.open().state.coins, wallet);
    fixture.interrupt(false);
    game.retry();
    const result = fixture.open().state;
    assert.deepEqual(result.expedition.reports, expected.expedition.reports.slice(0, 1));
    const legacyTrip = clone(s);
    delete legacyTrip.expedition.rewardRules;
    night(legacyTrip);
    assert.equal(result.coins, legacyTrip.coins + expected.expedition.reports[0].coins);
    game.retry();
    assert.equal(fixture.open().state.coins, result.coins);

    const returned = storage(expected), claim = returned.open();
    returned.interrupt(true);
    claim.command({ type: 'CLAIM_EXPEDITION' });
    assert(claim.saves.pending);
    assert.deepEqual(expeditionClaimQuote(returned.open().state), expected.expedition.reward);
    returned.interrupt(false);
    claim.retry();
    const reloaded = returned.open();
    assert.equal(reloaded.state.expedition, undefined);
    assert.equal(reloaded.state.coins, expected.coins + expected.expedition.reward.coins);
    reloaded.command({ type: 'CLAIM_EXPEDITION' });
    assert.equal(returned.open().state.coins, reloaded.state.coins);
});

test('521 unread reports survive reload and retries, while a stale acknowledgement cannot consume the next report', () => {
    const { s, id } = village();
    applyCommand(s, { type: 'START_EXPEDITION', id, route: 'lobby' });
    night(s, true, false);
    const fixture = storage(s), game = fixture.open('2026-11-27');
    const first = acknowledge(game.state);
    assert.equal(game.state.expedition.reportPending, true);
    game.command({ type: 'NIGHT' });
    assert.match(game.error, /探索战报/);
    fixture.interrupt(true);
    game.command(first);
    assert(game.saves.pending);
    assert.equal(game.state.expedition.reportPending, true);
    fixture.interrupt(false);
    game.retry();
    assert.equal(fixture.open('2026-11-27').state.expedition.reportPending, undefined);

    const final = clone(game.state);
    night(final);
    night(final, true, false);
    const returned = storage(final).open();
    assert.throws(() => applyCommand(returned.state, first), /已处理/);
    assert.throws(() => applyCommand(returned.state, { type: 'CLAIM_EXPEDITION' }), /先查看探索战报/);
    const remaining = returned.state.expedition.remaining;
    returned.command(acknowledge(returned.state));
    assert.equal(returned.state.expedition.reportPending, undefined);
    assert.equal(returned.state.expedition.remaining, remaining);
});

test('521 legacy return migrates only unclaimed goods and pending narrative', () => {
    const v22 = { route: 'lobby', personId: '1:6', name: '小满', departedAfter: 8, reports: [
        { event: 'keyboard', wood: 4, food: 3 },
        { event: 'reconnect', wood: 6, food: 4 },
        { event: 'snacks', wood: 7, food: 5 }
    ], remaining: { wood: 11, food: 9 } };
    assert.deepEqual(migrateLegacyExpedition(v22, 11), { coins: 15 });
    const { trip, coins } = migrateLegacyExpedition({ ...v22, reportPending: true }, 11);
    assert.equal(coins, 15);
    assert(trip.reportPending && trip.rewardConverted);
    assert.equal(expeditionClaimQuote({ expedition: trip }), null);
    assert.deepEqual(trip.reports, v22.reports.map(({ event }) => ({ event })));
    const corrupt = structuredClone(v22);
    corrupt.reports[1].event = 'keyboard';
    assert.throws(() => migrateLegacyExpedition(corrupt, 11), /旧探索战报/);
});
