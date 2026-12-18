const assert = require('node:assert/strict');
const { test } = require('node:test');
const read = name => require(`${process.env.DAIDAI_TEST_BUILD}/${name}.js`);
const { CAODAZHUANG: hero } = read('config/CaodazhuangHeroConfig');
const { MINGBO } = read('config/MingboHeroConfig');
const { NIGHT_PACE, RULE } = read('config/RuleConfig');
const { BattleSimulation } = read('game/BattleSimulation');
const { roadFor } = read('game/BattleRoad');
const { CaodazhuangSortie } = read('game/CaodazhuangSortie');
const { DailyTaskCombat } = read('game/DailyTaskCombat');
const { appearanceSeed } = read('game/EnemySeed');
const { GameSession } = read('game/GameSession');
const { heroCardPool, awardHeroCards, spendHeroCards } = read('game/HeroCollection');
const { BASE_HERO_COMBAT } = read('game/HeroDance');
const { SeededRandom } = read('game/SeededRandom');
const { prepareTestOpening, grantTestHero, setTestWave } = read('game/TestTools');
const { nightVictoryReward } = read('game/VillageQueries');
const { applyCommand, createGame } = read('game/VillageRules');
const { SaveStore } = read('storage/SaveStore');
const { validateState } = read('storage/StateValidation');

const day = 25;
const ticks = seconds => Math.round(seconds * NIGHT_PACE.normal / RULE.step);

// Use the actor's real stream. The next eligible hit must also roll a success to exercise cooldown.
function seedFor(first) {
    for (let seed = 1; seed < 50000; seed++) {
        const rng = new SeededRandom(appearanceSeed(hero.burst.randomDomain, seed, day));
        if (rng.range(100) === first && rng.range(100) < 12) return seed;
    }
    assert.fail('could not find a deterministic burst seed');
}

function encounter(coins, roll = 11) {
    const actor = new CaodazhuangSortie(hero.damage, roadFor(undefined), seedFor(roll), day, 42, NIGHT_PACE.normal, coins);
    const targets = [0, 20, -50, 160, 161].map((dx, i) => ({
        enemy: { seq: i + 1, kind: 'enemy_raider', hp: 10000, maxHp: 10000 },
        at: { x: actor.position.x + dx, y: actor.position.y - 100 }
    }));
    const hits = [], shots = [], payments = [];
    let tick = 0;
    function advance(list = targets) {
        const before = actor.coinsSpent;
        const events = actor.advance(tick, list, { at: actor.position, target: list[0] });
        hits.push(...events);
        for (const shot of actor.projectiles) if (shot.thrown === tick) shots.push(shot);
        if (before !== actor.coinsSpent) {
            assert.equal(actor.coinsSpent, before + 1);
            payments.push(tick);
        }
        tick++;
        return events;
    }
    return { actor, targets, hits, shots, payments, advance, get tick() { return tick; } };
}

test('Cao enters the regular pool at 24 victories, costs four cards and freezes one-star damage at departure', () => {
    const inPool = wins => heroCardPool(wins).some(entry => entry.actorId === hero.actorId);
    assert.equal(inPool(23), false);
    assert.equal(inPool(24), true);
    const state = createGame(4);
    setTestWave(state, day);
    prepareTestOpening(state);
    awardHeroCards(state.heroCards, hero.actorId, 3);
    assert.throws(() => spendHeroCards(state, hero.actorId, 0, 0), /不足/);
    awardHeroCards(state.heroCards, hero.actorId, 1);
    spendHeroCards(state, hero.actorId, 0, 0);
    assert.equal(state.heroCards.cards[hero.actorId], 0);
    state.selectedHeroes = [hero.actorId];
    applyCommand(state, { type: 'NIGHT' });
    validateState(state);
    assert.equal(state.night.caodazhuangCombat, hero.rule);
    assert.equal(state.night.heroAttack[hero.actorId], 120);
    assert.equal(new BattleSimulation(state).caodazhuang.damage, 120);
    assert.deepEqual(new BattleSimulation(state).caodazhuang.fieldReach, { windup: 175, hit: 175 });
    state.night.caodazhuangCombat = 'CAODAZHUANG_BURST_V1';
    assert.deepEqual(new BattleSimulation(state).caodazhuang.fieldReach, { windup: 205, hit: 205 });
    // An existing wave keeps the damage recorded before the one-star increase.
    state.night.heroAttack[hero.actorId] = 90;
    validateState(state);
    assert.equal(new BattleSimulation(state).caodazhuang.damage, 90);
    delete state.night.caodazhuangCombat;
    assert.throws(() => validateState(state));
    assert.throws(() => new BattleSimulation(state));
});

test('planned reach, basic aim and burst aim share the night snapshot without cancelling tracked shots', () => {
    for (const [rule, range] of [[hero.rule, 175], [hero.legacy.rule, 205]]) {
        const a = new CaodazhuangSortie(hero.damage, roadFor(undefined), seedFor(11), day, 42, NIGHT_PACE.normal, 10, rule);
        const p = read('game/HeroScheduler').fieldProfile(hero.actorId, a);
        assert.deepEqual([p.windup, p.hit], [range, range]);
        const t = { enemy: { seq: 1, kind: 'enemy_raider', hp: 10000, maxHp: 10000 },
            at: { x: a.position.x, y: a.position.y - range - 1 } };
        const order = { at: a.position, target: t };
        a.advance(0, [t], order);
        assert.equal(a.motion, 'idle');
        t.at.y++;
        a.advance(1, [t], order);
        assert.equal(a.motion, 'attack');
        t.at.y--;
        const contact = 1 + ticks(hero.shot.windup) + ticks(hero.shot.flight);
        for (let i = 2; i <= contact; i++) a.advance(i, [t], order);
        assert.equal(t.enemy.hp, 10000 - hero.damage);
        const first = a.burstStartedAt + ticks(hero.burst.firstRelease);
        assert(Number.isFinite(first));
        for (let i = contact + 1; i <= first; i++) a.advance(i, [t], order);
        assert.equal(a.projectiles.length, 0);
        t.at.y++;
        for (let i = first + 1; i <= first + ticks(hero.burst.seconds / hero.burst.maximum); i++) a.advance(i, [t], order);
        assert.equal(a.projectiles[0].kind, 'burst');
    }
});

test('only real single-target contacts roll below 12, and an empty wallet never disables ordinary attacks', () => {
    assert.equal(hero.shot.range, 175);
    for (const [coins, roll, triggers] of [[10, 11, true], [10, 12, false], [0, 11, false]]) {
        const c = encounter(coins, roll);
        while (!c.hits.length && c.tick < ticks(1)) c.advance();
        assert.deepEqual(c.hits.map(hit => hit.kind), ['normal']);
        assert.deepEqual(c.targets.map(t => t.enemy.hp), [9880, 10000, 10000, 10000, 10000]);
        assert.equal(Number.isFinite(c.actor.burstStartedAt), triggers);
        assert.equal(c.actor.coinsSpent, 0);
        if (!coins) {
            while (c.tick < ticks(6)) c.advance();
            assert(c.hits.length >= 5);
            assert(c.hits.every(hit => hit.kind === 'normal'));
            assert.equal(c.actor.coinsSpent, 0);
        }
    }
    const c = encounter(10);
    while (!c.shots.length && c.tick < ticks(1)) c.advance();
    assert.equal(c.shots.length, 1);
    c.targets[0].enemy.hp = 0;
    while (c.tick <= c.shots[0].contact) c.advance();
    assert.equal(c.hits.length, 0);
    assert(!Number.isFinite(c.actor.burstStartedAt));
});

test('5s burst fires at 4Hz, charges on each second release, and fans out once to three other targets within 160', () => {
    for (const [coins, count] of [[3, 6], [12, 20]]) {
        const c = encounter(coins);
        while (c.tick < ticks(7)) c.advance();
        const main = c.shots.filter(p => p.kind === 'burst');
        assert.equal(main.length, count);
        assert.equal(c.actor.burstEndsAt - c.actor.burstStartedAt, ticks(count / 4));
        assert.deepEqual(main.map(p => p.thrown), main.map((_, i) => main[0].thrown + i * ticks(.25)));
        assert.deepEqual(c.payments, main.filter((_, i) => i % 2).map(p => p.thrown));
        assert.equal(c.actor.coinsSpent, count / 2);
        assert.equal(c.hits.filter(hit => hit.kind === 'burst').length, count);
        assert.equal(c.shots.filter(p => p.kind === 'split').length, count * 3);
        const secondary = c.hits.filter(hit => hit.kind === 'split').flatMap(hit => hit.hurt);
        assert.equal(secondary.length, count * 3);
        for (const target of c.targets.slice(1, 4)) {
            assert.equal(secondary.filter(e => e.seq === target.enemy.seq).length, count);
            assert.equal(target.enemy.hp, 10000 - count * 60);
        }
        assert.equal(c.targets[4].enemy.hp, 10000);
        const normal = c.hits.filter(hit => hit.kind === 'normal');
        assert.equal(c.targets[0].enemy.hp, 10000 - (normal.length + count) * 120);
        assert(normal.length > 1, 'normal attacks resume after burst');
    }
});

test('a lone burst shot is free, still lands and does not pause the five second clock when targets disappear', () => {
    const c = encounter(12);
    const single = c.targets.slice(0, 1);
    while (!c.shots.some(p => p.kind === 'burst') && c.tick < ticks(2)) c.advance(single);
    const shot = c.shots.find(p => p.kind === 'burst');
    assert(shot);
    // The first shot is already airborne. Keep its locked target alive but beyond the next volley's range.
    single[0].at.y -= 300;
    const end = c.actor.burstStartedAt + ticks(5);
    while (c.tick <= end) {
        const live = c.tick <= shot.contact ? single : [];
        c.advance(live);
    }
    assert.equal(c.actor.burstSecondsLeft(end), 0);
    assert.deepEqual(c.shots.map(p => p.kind), ['normal', 'burst']);
    assert.deepEqual(c.hits.map(p => p.kind), ['normal', 'burst']);
    assert.equal(c.actor.coinsSpent, 0);
});

test('crowded explosions keep only three distinct neighbours and inherit parent damage when a boost expires in flight', () => {
    const c = encounter(1);
    const main = c.targets[0];
    for (const dx of [70, 80, 90]) c.targets.push({
        enemy: { ...main.enemy, seq: c.targets.length + 1 },
        at: { x: main.at.x + dx, y: main.at.y }
    });
    c.actor.teamBoost = { at: () => ({ ...BASE_HERO_COMBAT, airdrop: { speed: 0, damage: 40 } }) };
    while (c.tick < ticks(2) && !c.shots.some(p => p.kind === 'burst')) c.advance();
    c.actor.teamBoost = undefined;
    while (c.tick < ticks(3)) c.advance();
    const fan = c.shots.filter(p => p.kind === 'split');
    assert.deepEqual(fan.map(p => p.seq), [2, 3, 6, 2, 3, 6]);
    assert.deepEqual(fan.map(p => p.damage), [84, 84, 84, 60, 60, 60]);
    assert.equal(c.actor.coinsSpent, 1);
});

test('burst cooldown starts at the end and is ten seconds at normal speed', () => {
    const c = encounter(20);
    while (c.tick < ticks(2)) c.advance();
    const start = c.actor.burstStartedAt;
    assert(Number.isFinite(start));
    const earliest = start + ticks(5 + 10);
    while (c.tick < earliest) c.advance();
    assert.equal(c.actor.burstStartedAt, start);
    assert.equal(c.actor.coinsSpent, 10);
    while (c.tick < earliest + ticks(2)) c.advance();
    assert(c.actor.burstStartedAt >= earliest);
});

test('lethal burst and split hits credit daily kills only once each, without chaining', () => {
    const c = encounter(1), tasks = new DailyTaskCombat();
    // Only the primary is in direct range. Neighbours are reachable solely through its explosion.
    for (const target of c.targets) target.at.y = c.actor.position.y - hero.shot.range;
    c.targets[0].enemy.hp = 240;
    for (const other of c.targets.slice(1)) other.enemy.hp = 60;
    while (c.tick < ticks(2)) tasks.observe(c.advance());
    assert.equal(tasks.totalKills, 4);
    assert.equal(c.targets[4].enemy.hp, 60);
    assert.equal(c.shots.filter(shot => shot.kind === 'split').length, 3);
});

function session(coins) {
    // Seed 4 gives Cao a successful first roll on wave 25, without modifying the actor or the wave.
    const state = createGame(4);
    setTestWave(state, day);
    prepareTestOpening(state, hero.actorId);
    grantTestHero(state, MINGBO.actorId);
    state.selectedHeroes = [hero.actorId, MINGBO.actorId];
    state.coins = coins;
    const values = new Map();
    let blocked = false;
    const store = new SaveStore({
        read: key => values.get(key) ?? null,
        write(key, value) {
            if (blocked) throw new Error('simulated interrupted write');
            values.set(key, value);
        }
    });
    store.inspect();
    store.prepare(state, 'NORMAL', true);
    store.commit();
    const game = new GameSession(store, () => '2026-12-16');
    game.load();
    game.command({ type: 'NIGHT' });
    game.pauses.clear();
    assert(game.battle, game.error);
    return { game, blockWrites(value) { blocked = value; } };
}

function firstPair(game) {
    const battle = game.battle, records = [];
    assert.equal(battle.caodazhuang.coinsSpent, 0);
    while (!battle.outcome && battle.tick < ticks(30) && !battle.caodazhuang.coinsSpent) {
        battle.step();
        for (const event of battle.feedback) if (event.type === 'caodazhuangHit')
            records.push([event.tick, event.kind, event.hurt.map(e => [e.seq, e.hp])]);
        game.collectBattleStep(battle, game.state);
    }
    assert(battle.deployedHeroes.includes(hero.actorId));
    assert(records.some(([, kind]) => kind === 'normal'));
    assert.equal(battle.caodazhuang.coinsSpent, 1);
    assert.equal(game.state.coins, game.state.night.returnPoint.coins);
    return [records, battle.tick];
}

test('same-night load and restart replay the same debit; leaving for the village drops the whole ledger', () => {
    const { game } = session(3);
    const trace = firstPair(game);
    game.load();
    assert.deepEqual(firstPair(game), trace);
    game.pauses.clear();
    game.pause('CHOICE');
    game.abandonNight('RESTART');
    assert.deepEqual(firstPair(game), trace);
    game.pauses.clear();
    game.pause('CHOICE');
    game.abandonNight('VILLAGE');
    assert.equal(game.battle, null);
    assert.equal(game.state.coins, 3);
    game.load();
    assert.equal(game.state.coins, 3);
    assert.equal(game.state.phase, 'DAY');
});

test('unsettled Mingbo winnings cannot fund a burst when the opening balance is zero', () => {
    const { game } = session(0), battle = game.battle;
    battle.mingbo.coinChanges.push(5);
    let contacts = 0;
    while (!battle.outcome && battle.tick < ticks(30) && contacts < 3) {
        battle.step();
        for (const event of battle.feedback) if (event.type === 'caodazhuangHit') {
            assert.equal(event.kind, 'normal');
            contacts++;
        }
    }
    assert.equal(contacts, 3);
    assert(!Number.isFinite(battle.caodazhuang.burstStartedAt));
    assert.equal(battle.caodazhuang.coinsSpent, 0);
});

test('replaying a spent pair from the saved night charges nothing on defeat', () => {
    const { game } = session(3);
    firstPair(game);
    game.load();
    firstPair(game);
    const battle = game.battle;
    battle.mingbo.coinChanges.length = 0;
    battle.gate = 0;
    battle.outcome = 'LOSE';
    assert(game.collectBattleStep(battle, game.state));
    assert.equal(game.state.coins, 3);
    game.load();
    assert.equal(game.state.coins, 3);
});

test('wins debit Cao before Mingbo and defeats cancel both, exactly once across an interrupted save and reload', () => {
    for (const outcome of ['WIN', 'LOSE']) {
        const { game, blockWrites } = session(1);
        firstPair(game);
        const battle = game.battle;
        // After Cao spends the last coin, Mingbo cannot spend it a second time or fund Cao's shot retroactively.
        battle.mingbo.coinChanges.splice(0, battle.mingbo.coinChanges.length, -3, 5, -2);
        const reward = outcome === 'WIN' ? nightVictoryReward(game.state, battle.gate).total : 0;
        battle.outcome = outcome;
        if (outcome === 'LOSE') battle.gate = 0;
        blockWrites(true);
        assert(game.collectBattleStep(battle, game.state));
        assert(game.saves.pending);
        assert.equal(game.state.coins, 1);
        blockWrites(false);
        game.retry();
        assert(!game.saves.pending);
        assert.equal(game.state.coins, outcome === 'WIN' ? 3 + reward : 1);
        if (outcome === 'WIN') assert.match(game.state.summary, /明波当铺结算，获得 5 .*扣除 2 /);
        else assert.doesNotMatch(game.state.summary, /明波当铺结算/);
        game.retry();
        game.load();
        assert.equal(game.state.coins, outcome === 'WIN' ? 3 + reward : 1);
        assert.equal(game.battle, null);
    }
});
