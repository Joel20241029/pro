const assert = require('node:assert/strict');
const { test } = require('node:test');
const path = require('node:path');
const load = name => require(path.join(process.env.DAIDAI_TEST_BUILD, name));
const { PRINCESS_BOSS } = load('config/EnemyConfig');
const { RULE } = load('config/RuleConfig');
const { BattleSimulation } = load('game/BattleSimulation');
const { createGame, applyCommand } = load('game/VillageRules');
const { setTestWave, grantTestHeroes, prepareTestOpening } = load('game/TestTools');
const { validateState } = load('storage/StateValidation');
const { enemyPoint } = load('game/BattleRoad');
const defaultTeam = ['Hero:zhizhuo', 'Hero:longlong', 'Hero:xuchao'];

function opening(seed, team = defaultTeam) {
    const state = createGame(seed);
    setTestWave(state, PRINCESS_BOSS.debutWave);
    state.wave.affix = 'NONE';
    grantTestHeroes(state);
    prepareTestOpening(state, team[0]);
    applyCommand(state, { type: 'SET_HERO_TEAM', ids: team });
    applyCommand(state, { type: 'NIGHT' });
    validateState(state);
    return state;
}

function field(state, active = 3, seed = 765) {
    const battle = new BattleSimulation(state);
    battle.cursor = battle.base.wave.entries.length;
    for (const tower of battle.base.towers) Object.assign(tower, { kind: null, operator: null, level: 0 });
    for (const [index, member] of (battle.scheduler?.members ?? []).entries()) {
        if (index < active) member.phase = 'active';
        Object.assign(member.actor.position, battle.road.pointAt(battle.road.length - 110 - 27 * index));
    }
    battle.spawn(PRINCESS_BOSS.kind, 110, seed);
    return battle;
}

test('princess is slow and targets distinct active heroes in a deterministic replay', () => {
    const counts = new Set();
    for (let seed = 1; seed <= 18; seed++) {
        const state = opening(seed);
        const old = structuredClone(state);
        delete old.night.princessBossRules;
        const previous = field(old);
        const a = field(state), b = field(structuredClone(state));
        assert.equal(a.enemies[0].maxHp, previous.enemies[0].maxHp);
        assert.equal(a.gateImpact(a.enemies[0]), previous.gateImpact(previous.enemies[0]));
        assert.equal(a.enemies[0].speed * a.normalPace, 18);
        assert.equal(previous.princessCharm, undefined);
        assert(previous.enemies[0].speed > a.enemies[0].speed);
        while (!a.princessCharm.flights.length && a.tick < 160) {
            a.step();
            b.step();
            assert.deepEqual(a.princessCharm.flights, b.princessCharm.flights);
        }
        const flights = a.princessCharm.flights;
        counts.add(flights.length);
        assert.equal(new Set(flights.map(kiss => kiss.hero)).size, flights.length);
        assert(flights.every(kiss => defaultTeam.includes(kiss.hero)));
        assert(Math.abs(flights[0].start * RULE.step / a.normalPace - 1.8) <= RULE.step);
    }
    assert.deepEqual([...counts].sort(), [1, 2, 3]);
    const empty = field(opening(4, []));
    for (let i = 0; i < 155; i++) empty.step();
    assert.equal(empty.enemies[0].princess.elapsed, undefined);
    assert.equal(empty.princessCharm.flights.length, 0);
});

test('hard control holds the boss windup; a kiss outlives the boss and freezes the hero for 2.5 seconds', () => {
    const battle = field(opening(8, ['Hero:zhizhuo']));
    const boss = battle.enemies[0], hero = battle.hero;
    while (boss.princess.elapsed === undefined && battle.tick < 100) battle.step();
    const { elapsed } = boss.princess, start = boss.progress;
    boss.paralyzedUntil = battle.tick + 22;
    for (let i = 0; i < 22; i++) battle.step();
    assert.equal(boss.princess.elapsed, elapsed);
    assert.equal(boss.progress, start);
    assert.equal(battle.princessCharm.flights.length, 0);
    while (!battle.princessCharm.flights.length && battle.tick < 180) battle.step();
    const [kiss] = battle.princessCharm.flights;
    assert.equal(kiss.hero, 'Hero:zhizhuo');
    battle.spawn('enemy_armored', battle.road.length - 100, 22);
    const ordinary = battle.enemies.at(-1);
    ordinary.hp = ordinary.maxHp = 60000;
    ordinary.speed = 0;
    boss.hp = 0;
    while (!battle.outcome && battle.tick < kiss.landing) battle.step();
    assert.equal(battle.tick, kiss.landing);
    assert(!battle.enemies.includes(boss));
    const position = { ...hero.position };
    hero.attackAt = battle.tick - hero.strikeTicks[0];
    hero.lockedTarget = ordinary.seq;
    battle.step();
    assert.equal(hero.attackAt, null);
    assert.equal(hero.motion, 'idle');
    const charm = battle.princessCharm.mark(hero.actorId, battle.tick - 1);
    assert.equal(charm.through - charm.hit, Math.round(2.5 * battle.normalPace / RULE.step));
    const hp = ordinary.hp;
    while (!battle.outcome && battle.tick < charm.through) {
        battle.step();
        assert.deepEqual(hero.position, position);
    }
    assert.equal(battle.tick, charm.through);
    assert.equal(ordinary.hp, hp);
    battle.step();
    assert.equal(battle.princessCharm.mark(hero.actorId, battle.tick - 1), undefined);
});

test('an already airborne attack survives charm, but an unreleased attack is canceled', () => {
    const battle = field(opening(12, ['Hero:longlong']));
    while (!battle.princessCharm.flights.length && battle.tick < 180) battle.step();
    const [kiss] = battle.princessCharm.flights;
    while (!battle.outcome && battle.tick < kiss.landing) battle.step();
    assert.equal(battle.tick, kiss.landing);
    const boss = battle.enemies[0], at = enemyPoint(boss), hero = battle.longlong;
    hero.note = { seq: boss.seq, contact: battle.tick, aim: at, damage: 29 };
    hero.attack = { release: battle.tick, finish: battle.tick + 4, seq: boss.seq, aim: at };
    const before = boss.hp;
    battle.step();
    assert.equal(boss.hp, before - 29);
    assert.equal(hero.note, null);
    assert.equal(hero.attack, null);
    assert.equal(hero.motion, 'idle');
});
