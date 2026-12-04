const assert = require('node:assert/strict');
const { test } = require('node:test');
const read = name => require(`${process.env.DAIDAI_TEST_BUILD}/${name}.js`);
const { HeroFieldDirector } = read('game/HeroFieldDirector');
const { fieldThreat } = read('game/FieldThreat');
const { centeredSixTowerRoad: road, enemyPoint } = read('game/BattleRoad');
const { HERO_FIELD } = read('config/HeroTeamConfig');
const { XUCHAO } = read('config/XuchaoHeroConfig');
const { WAVE_RHYTHM } = read('config/DefenseConfig');
const { RULE } = read('game/GameConfig');
const { BattleSimulation } = read('game/BattleSimulation');
const { applyCommand, createGame } = read('game/VillageRules');
const { setTestWave, grantTestHeroes, prepareTestOpening } = read('game/TestTools');
const { validateState } = read('storage/StateValidation');

const pace = 2.4;
const tick = 120;
const yard = (x, depth = 36) => ({ x, y: road.endY - depth });
const gap = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
function target(seq, back, lane = 0, hp = 32, speed = 100, extra = {}) {
    const enemy = { seq, kind: 'enemy_raider', appearanceSeed: 20 + seq, progress: road.length - back,
        roadVersion: 'STRAIGHT_ROAD_V7', roadLane: lane, hp, maxHp: hp, speed,
        slow: 0, slowTicks: 0, born: 0, summoned: 0, walkDistance: 0, ...extra };
    return { enemy, at: enemyPoint(enemy) };
}
function actor(position, damage = 60, contact = undefined, delay = .3) {
    return { position: { ...position }, damage, fieldSpeed: 160, fieldReadyAt: 0,
        fieldBusy: () => !!contact, fieldContact: () => contact, fieldImpactDelay: () => delay,
        rules: { range: 250, radius: 62, splashTargets: 4 }, audience: { targets: 2 }, poseSpeed: 1, auraRadius: 120 };
}
function setup(roster) {
    const field = new HeroFieldDirector(road, roster, pace, WAVE_RHYTHM.cardTuned);
    const positions = roster.map(([, unit]) => ({ ...unit.position }));
    for (const [, unit] of roster) Object.assign(unit.position, road.pointAt(road.length));
    prepare(field, [], { tick: 119 });
    for (const [index, [, unit]] of roster.entries()) Object.assign(unit.position, positions[index]);
    return field;
}
function prepare(field, targets, frame = {}) {
    field.prepare({ tick, targets, thawAt: tick, protectedThrough: -Infinity, gate: 30,
        gateDamage: () => 20, towerCoverage: () => 1, ...frame });
}

test('gate forecast counts freezes, paralysis and expiring slows on the correct future steps', () => {
    const enemy = target(1, 10, 0, 12, 100, { slow: .6, slowTicks: 5, paralyzedUntil: tick + 3 });
    const predicted = fieldThreat(road, enemy, tick, tick + 2, 9);
    assert.equal(predicted.gateTick, tick + 6);
    assert.equal(predicted.at(tick + 2).y, enemy.at.y);
    assert(predicted.at(tick + 3).y > enemy.at.y);
    const crossing = target(2, 0);
    assert.equal(fieldThreat(road, crossing, tick, tick + 9, 9).gateTick, tick);
});

test('a lethal direct hit assigns only one rescuer, while two lanes can ask for different heroes', () => {
    const left = target(1, 90, -.35), right = target(2, 94, .35);
    const a = actor(yard(left.at.x)), b = actor(yard(right.at.x)), c = actor(yard(360, 120));
    a.rules.range = b.rules.range = 100;
    const field = setup([['Hero:zhaoliang', a], ['Hero:delivery', b], ['Hero:ernan', c]]);
    prepare(field, [left]);
    assert.deepEqual([...field.intents].filter(([, i]) => i.rescue).map(([id]) => id), ['Hero:zhaoliang']);
    prepare(field, [left, right], { tick: tick + 1 });
    assert.deepEqual([...field.intents].filter(([, i]) => i.rescue).map(([id, i]) => [id, i.seq]),
        [['Hero:zhaoliang', 1], ['Hero:delivery', 2]]);
    assert.equal(field.intents.get('Hero:ernan')?.rescue ?? false, false);
});

test('protection covers its final step, but launch delay and already committed attacks still matter', () => {
    const near = target(1, 20, 0, 32, 100);
    const bound = tick + 4;
    const delayed = actor(yard(360), 99, undefined, 1);
    const busy = actor(yard(360), 99, { seq: 1, tick: tick + 2 });
    const quick = actor(yard(360), 60, undefined, .1);
    const field = setup([['Hero:zhaoliang', delayed], ['Hero:delivery', busy], ['Hero:ernan', quick]]);
    prepare(field, [near], { protectedThrough: bound });
    assert(![...field.intents.values()].some(i => i.rescue));
    prepare(field, [near], { protectedThrough: bound - 1 });
    assert(![...field.intents.values()].some(i => i.rescue), 'waits for the lethal confirmed landing');
    busy.fieldContact = () => ({ seq: 1, tick: tick + 2, point: { x: near.at.x + 100, y: near.at.y } });
    prepare(field, [near], { tick: tick + 1, protectedThrough: bound - 1, gate: 15 });
    assert.equal(field.intents.get('Hero:ernan')?.rescue, true);
    assert.equal(field.intents.has('Hero:zhaoliang'), false, 'windup cannot beat the gate');
    near.enemy.hp = 0;
    assert.equal(field.order('Hero:ernan', tick + 1).target, undefined, 'same-step kill invalidates the order');
});

test('summoned partner has its own idle point, cooldown and reachable rescue outside the owner radius', () => {
    const owner = actor(yard(200, 260), 20);
    const partner = actor(yard(480), 60);
    const field = setup([[XUCHAO.actorId, owner]]);
    assert.equal(field.order(XUCHAO.summon.actorId, tick), undefined);
    field.joinCompanion(partner);
    prepare(field, []);
    const ownerPost = field.order(XUCHAO.actorId, tick).at, partnerPost = field.order(XUCHAO.summon.actorId, tick).at;
    assert(gap(ownerPost, partnerPost) >= XUCHAO.summon.fieldArrival.sideGap);
    const lone = target(3, 49, .42);
    partner.position.x = lone.at.x;
    assert(gap(owner.position, lone.at) > XUCHAO.summon.leash);
    prepare(field, [lone], { tick: tick + 1 });
    assert.equal(field.intents.get(XUCHAO.summon.actorId)?.rescue, true);
    assert.equal(field.intents.get(XUCHAO.actorId)?.rescue ?? false, false);
});

test('new nights replay actor positions, target reservations and feedback deterministically', () => {
    const state = createGame(43);
    setTestWave(state, 28);
    grantTestHeroes(state);
    prepareTestOpening(state, XUCHAO.actorId);
    applyCommand(state, { type: 'SET_HERO_TEAM', ids: [XUCHAO.actorId, 'Hero:ernan', 'Hero:erbai'] });
    applyCommand(state, { type: 'NIGHT' });
    validateState(state);
    assert.equal(state.night.heroFieldRules, HERO_FIELD.tacticalRules);
    const a = new BattleSimulation(state), b = new BattleSimulation(JSON.parse(JSON.stringify(state)));
    assert(a.scheduler instanceof HeroFieldDirector);
    for (let n = 0; n < 1300 && !a.outcome; n++) {
        a.step(); b.step();
        assert.deepEqual(a.feedback, b.feedback);
        assert.deepEqual(a.xuchao.owner, b.xuchao.owner);
        assert.deepEqual(a.xuchao.summon, b.xuchao.summon);
        assert.deepEqual(a.scheduler.intents, b.scheduler.intents);
    }
    const previous = structuredClone(state);
    previous.night.heroFieldRules = HERO_FIELD.continuousRules;
    validateState(previous);
    assert(!(new BattleSimulation(previous).scheduler instanceof HeroFieldDirector));
});
