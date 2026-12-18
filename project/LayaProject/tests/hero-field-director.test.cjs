const assert = require('node:assert/strict');
const { test } = require('node:test');
const read = name => require(`${process.env.DAIDAI_TEST_BUILD}/${name}.js`);
const { SIBEIER } = read('config/SibeierHeroConfig');
const { MENGZHAOYI_TOTEM } = read('config/MengzhaoyiHeroConfig');
const { DELIVERY_GATE_ENTRY, DELIVERY_HERO, DELIVERY_ROADSIDE_PARKING, DELIVERY_ROAD_CENTER_PARKING } = read('config/DeliveryHeroConfig');
const { HeroFieldDirector } = read('game/HeroFieldDirector');
const { FieldDamageSchedule, HeroFieldTactics } = read('game/HeroFieldTactics');
const { fieldThreat } = read('game/FieldThreat');
const { SPECIAL } = read('config/SpecialNightConfig');
const { SpecialBattle, survivalTicks, crossingTicks } = read('game/SpecialBattle');
const { specialTicks } = read('game/SpecialWave');
const { MaguochengSortie } = read('game/MaguochengSortie');
const { MAGUOCHENG } = read('config/MaguochengHeroConfig');
const { centeredSixTowerRoad: road, enemyPoint } = read('game/BattleRoad');
const { HERO_BASE_DAMAGE, HERO_FIELD } = read('config/HeroTeamConfig');
const { HERO, HERO_UNIFIED_WALK } = read('config/HeroConfig');
const { ZHOUBO, ZHOUBO_DEMON } = read("config/ZhouboHeroConfig");
const { appearanceSeed } = read("game/EnemySeed");
const { SeededRandom } = read("game/SeededRandom");
const { XUCHAO } = read('config/XuchaoHeroConfig');
const { WAVE_RHYTHM, heroPressureAction } = read('config/DefenseConfig');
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
function setup(roster, skillTactics = false, reposition = false, decisionRules) {
    const field = new HeroFieldDirector(road, roster, pace, WAVE_RHYTHM.cardTuned, undefined, skillTactics, reposition, decisionRules);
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

test('team decision pairs a flexible rescuer with the one who can only cover the left lane', () => {
    const left = target(21, 65, -.35), right = target(22, 75, .35);
    for (const reverse of [false, true]) {
        const flexible = actor(yard(left.at.x), 60, undefined, .15);
        const local = actor(yard(left.at.x), 60, undefined, .15);
        local.rules.range = 85;
        const roster = [['Hero:delivery', flexible], ['Hero:zhaoliang', local]];
        const field = setup(reverse ? roster.reverse() : roster, true, true, HERO_FIELD.decisionRules);
        prepare(field, [left, right]);
        assert.equal(field.intents.get('Hero:zhaoliang')?.seq, 21);
        assert.equal(field.intents.get('Hero:delivery')?.seq, 22);
        assert([...field.intents.values()].every(i => i.rescue));
    }
});

test('team decision combines two hits only when there is remaining damage to deal', () => {
    for (const hp of [35, 70]) {
        const near = target(17, 65, 0, hp);
        const field = setup(['Hero:delivery', 'Hero:zhaoliang'].map(id => [id, actor(yard(near.at.x), 40, undefined, .15)]),
            true, true, HERO_FIELD.decisionRules);
        prepare(field, [near]);
        assert.equal([...field.intents.values()].filter(i => i.rescue).length, hp === 35 ? 1 : 2);
    }
});

for (const rule of [HERO_FIELD.forecastDecisionRules, HERO_FIELD.decisionRules])
test(`an uncovered gate threat keeps the third hero and copies off a crossing bag (${rule})`, () => {
    const special = eventBattle('RICH'), runner = target(SPECIAL.rich.runner - 1, 95);
    special.enter(runner.enemy, road.length);
    runner.at = enemyPoint(runner.enemy);
    const near = target(37, 60, 0, 300);
    const field = setup(['Hero:delivery', 'Hero:zhaoliang', 'Hero:ernan'].map(id =>
        [id, actor(yard(near.at.x), 40, undefined, .15)]), true, true, rule);
    prepare(field, [runner, near], { special });
    assert.equal(field.intents.size, 3);
    assert([...field.intents.values()].every(i => i.seq === near.enemy.seq));
    const copy = { position: runner.at, ready: tick, expires: tick + 100 };
    assert.equal(field.copyTarget(copy, tick, 160, 45, new Map())?.enemy.seq,
        rule === HERO_FIELD.decisionRules ? near.enemy.seq : undefined);
    near.enemy.hp = 0;
    prepare(field, [runner], { tick: tick + 1, special });
    assert.equal(field.copyTarget(copy, tick + 1, 160, 45, new Map())?.enemy.seq, runner.enemy.seq);
});

test('a copy respects previous claims and its own remaining lifetime', () => {
    const a = target(7, 145, -.05), b = target(8, 145, .05);
    const field = setup([['Hero:handa', actor(a.at, 40, { seq: 99, tick: tick + 1 })]], true, true, HERO_FIELD.decisionRules);
    prepare(field, [a, b]);
    const copy = { position: a.at, ready: tick, expires: tick + 100 };
    assert.equal(field.copyTarget(copy, tick, 170, 45, new Map())?.enemy.seq, a.enemy.seq);
    assert.equal(field.copyTarget(copy, tick, 170, 45, new Map([[7, 45]]))?.enemy.seq, b.enemy.seq);
    assert.equal(field.copyTarget(copy, tick, 170, 45, new Map([[7, 45], [8, 45]])), a);
    assert.equal(field.copyTarget({ ...copy, expires: tick + 1 }, tick, 170, 45, new Map()), undefined);
});

test('Ma reserves both remaining strikes with the same odd split as the actual attack', () => {
    const ma = new MaguochengSortie(41, road, 42, 28, 160, pace);
    const enemy = target(7, 80, 0, 60);
    Object.assign(ma.position, yard(enemy.at.x, 55));
    ma.skillReadyAt = tick + 100;
    ma.advance(tick, [enemy], { at: ma.position, target: enemy });
    const hits = ma.fieldTeamContacts(tick);
    assert.deepEqual(hits.map(h => h.damage), [21, 20]);
    assert.deepEqual(hits.map(h => h.tick), MAGUOCHENG.strike.contacts.map(s => tick + Math.round(s * pace / RULE.step)));
    ma.advance(hits[0].tick, [enemy], { at: ma.position });
    assert.equal(enemy.enemy.hp, 39);
    assert.deepEqual(ma.fieldTeamContacts(hits[0].tick + 1), hits.slice(1));
    ma.advance(hits[1].tick, [enemy], { at: ma.position });
    assert.equal(enemy.enemy.hp, 19);
    assert.deepEqual(ma.fieldTeamContacts(hits[1].tick + 1), []);
});

function eventBattle(id) {
    return new SpecialBattle({ wave: { special: { id }, entries: [] }, completed: 27 }, 0);
}

test('a crossing bag never threatens the gate and the courier leads along its actual lane until it exits', () => {
    const special = eventBattle('RICH'), runner = target(SPECIAL.rich.runner - 1, 95);
    special.enter(runner.enemy, road.length);
    runner.at = enemyPoint(runner.enemy);
    const forecast = fieldThreat(road, runner, tick, tick, 10, undefined, undefined, special);
    assert.equal(forecast.gateTick, Infinity);
    assert.equal(forecast.gateDamage, 0);
    assert.equal(forecast.exitTick, tick + crossingTicks);
    const courier = actor(runner.at, 45, { seq: runner.enemy.seq, tick: tick + 8 });
    courier.fieldTacticalContact = () => ({ seq: runner.enemy.seq, tick: tick + 8, release: tick });
    const field = setup([[DELIVERY_HERO.actorId, courier]], true, true, HERO_FIELD.decisionRules);
    prepare(field, [runner], { special });
    const order = field.order(DELIVERY_HERO.actorId, tick);
    assert.deepEqual(order.deliveryLanding, forecast.at(tick + Math.round(8 * DELIVERY_HERO.lead)));
    assert(order.deliveryLanding.x > runner.at.x);
    for (let i = 1; i <= 8; i++) {
        special.cross(runner.enemy);
        assert.deepEqual(forecast.at(tick + i), enemyPoint(runner.enemy));
    }
    assert(!field.tactics.viable(forecast, forecast.exitTick, DELIVERY_HERO.actorId));
});

test('forecast spans a red light, the final sprint and the survival deadline', () => {
    const t = target(13, 200);
    const red = specialTicks(SPECIAL.green), green = specialTicks(SPECIAL.green + SPECIAL.red);
    const paused = fieldThreat(road, t, red - 1, red - 1, 9, undefined, undefined, eventBattle('LIGHTS'));
    assert.equal(paused.progressAt(green - 1), t.enemy.progress);
    assert.equal(paused.progressAt(green), t.enemy.progress + t.enemy.speed * RULE.step);
    const rush = survivalTicks - specialTicks(SPECIAL.sprint);
    const sprint = fieldThreat(road, t, rush - 1, rush - 1, 9, undefined, undefined, eventBattle('HOLD'));
    assert.equal(sprint.progressAt(rush), t.enemy.progress + t.enemy.speed * RULE.step * SPECIAL.hold.rush);
    const late = fieldThreat(road, t, survivalTicks - 1, survivalTicks - 1, 9, undefined, undefined, eventBattle('HOLD'));
    assert.equal(late.gateDamage, 0);
    assert.equal(late.gateTick, Infinity);
    assert.equal(late.exitTick, survivalTicks);
});

test('V5 checks a damage reservation at the requested step and in engine order', () => {
    const enemy = target(10, 25, 0, 60);
    const threat = fieldThreat(road, enemy, tick, tick, 10);
    const schedule = new FieldDamageSchedule();
    schedule.reserve('Hero:longlong', [{ seq: 10, tick: tick + 2, damage: 40 }]);
    schedule.reserve('player', [{ seq: 10, tick: tick + 2, damage: 20 }]);
    assert.equal(schedule.remaining(threat, tick + 1), 60);
    assert.equal(schedule.remaining(threat, tick + 2, 'Hero:songlei'), 60);
    assert.equal(schedule.remaining(threat, tick + 2), 0);
});

test('V5 can use a previously thrown paper bag on side targets even when the main target misses the direct radius', () => {
    const fragile = target(10, 25, .2, 18), beside = target(11, 25, -.2, 18);
    const targets = [fragile, beside].map(t => fieldThreat(road, t, tick, tick, 10));
    const space = new HeroFieldTactics(tick, new Map(targets.map(t => [t.target.enemy.seq, t])), pace, heroPressureAction(WAVE_RHYTHM.cardTuned));
    const unit = actor(yard(360), 40);
    unit.rules.splashRatio = .5;
    unit.rules.radius = 15;
    space.reserveContact('Hero:delivery', unit, targets[0], { seq: 10, tick: tick + 1, point: targets[1].at(tick + 1), range: 28, damage: 40 });
    assert.equal(space.damage.remaining(targets[0], tick + 2), 18);
    assert.equal(space.damage.remaining(targets[1], tick + 2), 0);
    const afterDeath = new HeroFieldTactics(tick, new Map([[11, targets[1]]]), pace, heroPressureAction(WAVE_RHYTHM.cardTuned));
    afterDeath.reserveContact('Hero:delivery', unit, undefined, { seq: 10, tick: tick + 1, point: targets[1].at(tick + 1), range: 28, damage: 40 });
    assert.equal(afterDeath.damage.remaining(targets[1], tick + 2), 0);
});

test('V5 computes bottle splash using each target’s damage multiplier', () => {
    const targets = [target(10, 38, 0, 500, 0, { kind: 'enemy_chief' }), target(11, 32, 0, 76, 0)]
        .map(t => fieldThreat(road, t, tick, tick, 10));
    const action = heroPressureAction(WAVE_RHYTHM.cardTuned);
    const space = new HeroFieldTactics(tick, new Map(targets.map(t => [t.target.enemy.seq, t])), pace, action);
    const unit = actor(yard(360, 80), 100);
    unit.fieldTacticalDamage = (enemy, _tick, _boost, ratio = 1) => Math.floor((enemy.kind === 'enemy_chief' ? 160 : 100) * ratio);
    const result = space.assess('Hero:zhizhuo', unit, targets[0], unit.position, tick,
        { windup: 80, hit: 100, delay: 5, radius: 0, count: 2, sweep: .42 }, true);
    assert.deepEqual(result.hits.map(hit => hit.damage), [160, Math.floor(100 * action.meleeSideDamage)]);
});

test('V5 keeps Zhao’s windup reservation at legal cast distance outside the splash radius', () => {
    const targetPoint = target(16, 40, 0, 140, 0);
    const threat = fieldThreat(road, targetPoint, tick, tick, 10);
    const action = heroPressureAction(WAVE_RHYTHM.cardTuned);
    const space = new HeroFieldTactics(tick, new Map([[16, threat]]), pace, action);
    const unit = actor({ x: targetPoint.at.x, y: targetPoint.at.y - action.zhaoSplashRadius - 20 }, 160);
    const { DELIVERY_HERO } = read('config/DeliveryHeroConfig');
    space.reserveContact('Hero:zhaoliang', unit, threat, { seq: 16, tick: tick + 8, release: tick + 3,
        origin: unit.position, range: DELIVERY_HERO.directTolerance, damage: 160 });
    assert.equal(space.damage.remaining(threat, tick + 8), 0);
});

test('V5 uses actor-specific contact rules on the crossing step and preserves two-sided rescue', () => {
    const near = target(12, 10, 0, 20, 100);
    const threat = fieldThreat(road, near, tick, tick, 10);
    const space = new HeroFieldTactics(tick, new Map([[12, threat]]), pace, heroPressureAction(WAVE_RHYTHM.cardTuned));
    assert.equal(space.viable(threat, threat.gateTick, 'Hero:delivery'), false);
    assert.equal(space.viable(threat, threat.gateTick, 'Hero:zhaoliang'), false);
    assert.equal(space.viable(threat, threat.gateTick, 'Hero:longlong'), true);
    assert.equal(space.viable(threat, threat.gateTick, XUCHAO.actorId), true);

    const left = target(21, 65, -.35), right = target(22, 75, .35);
    const leftActor = actor(yard(left.at.x), 60, undefined, .15);
    const rightActor = actor(yard(right.at.x), 60, undefined, .15);
    leftActor.rules.range = rightActor.rules.range = 85;
    const field = setup([['Hero:delivery', leftActor], ['Hero:zhaoliang', rightActor]], true);
    prepare(field, [left, right]);
    assert.deepEqual([...field.intents].filter(([, i]) => i.rescue).map(([id, i]) => [id, i.seq]),
        [['Hero:delivery', 21], ['Hero:zhaoliang', 22]]);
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

test('new nights close on a lone distant enemy immediately, even during an empty planning interval', () => {
    const far = target(11, road.length - 1, -.2, 300, 12);
    for (const rule of [HERO_FIELD.forecastDecisionRules, HERO_FIELD.decisionRules]) {
        const hero = actor(yard(360)), field = setup([[HERO.actorId, hero]], true, true, rule);
        const idle = field.order(HERO.actorId, tick).at;
        prepare(field, [far]);
        assert.equal(field.intents.size, 0);
        assert.deepEqual(field.order(HERO.actorId, tick).at, rule === HERO_FIELD.decisionRules ? far.at : idle);
        const replan = tick + 10;
        prepare(field, [far], { tick: replan, thawAt: replan });
        assert.equal(field.intents.get(HERO.actorId)?.seq, rule === HERO_FIELD.decisionRules ? far.enemy.seq : undefined);
        far.enemy.hp = 0;
        prepare(field, [], { tick: replan + 1 });
        assert.equal(field.order(HERO.actorId, replan + 1).target, undefined);
        far.enemy.hp = far.enemy.maxHp;
    }
});

test('the last living enemy is still attacked after a teammate reserves lethal damage', () => {
    const lone = target(2, 110, 0, 1, 20);
    const ids = [HERO.actorId, DELIVERY_HERO.actorId, XUCHAO.actorId];
    const field = setup(ids.map(id => [id, actor(yard(360, 100))]), true, true, HERO_FIELD.decisionRules);
    const now = tick + 10;
    prepare(field, [lone], { tick: now, thawAt: now });
    assert.equal(field.intents.size, 1, 'the team schedule counts a kill only once');
    for (const id of ids) assert.equal(field.order(id, now).target, lone);
    const partner = actor(lone.at);
    field.joinCompanion(partner);
    assert.equal(field.order(XUCHAO.summon.actorId, now).target, lone);
    partner.fieldReadyAt = now + 1;
    assert.equal(field.order(XUCHAO.summon.actorId, now).target, undefined);
    Object.assign(partner.position, yard(360, 450));
    assert.deepEqual(field.order(XUCHAO.summon.actorId, now).at, lone.at, 'cooldown does not block pursuit');
});

test('a same-step kill, grab or lift redirects both the next hero and a prayer copy without another plan', () => {
    const hero = actor(yard(360, 100)), field = setup([[HERO.actorId, hero]], true, true, HERO_FIELD.decisionRules);
    const now = tick + 10, close = target(2, 110), other = target(3, 350), far = target(4, 540);
    const targets = [far, close, other];
    prepare(field, targets, { tick: now, thawAt: now });
    assert.equal(field.order(HERO.actorId, now).target, close);
    for (const effect of [{ hp: 0 }, { maguochengHeld: true }, { zhaoLift: { until: now + 1 } }]) {
        Object.assign(close.enemy, { hp: 32, maguochengHeld: false, zhaoLift: undefined }, effect);
        assert.deepEqual(field.order(HERO.actorId, now).at, other.at);
        assert.deepEqual(field.copyOrder(HERO.actorId, hero, targets, now).at, other.at);
    }
});

test('charm, an ongoing action and the priest patrol retain precedence over pursuit', () => {
    const far = target(2, 530), hero = actor(yard(360)), priest = actor(yard(300)), busy = actor(yard(270));
    const patrol = yard(350, 50);
    priest.fieldPatrolAt = () => patrol;
    busy.fieldBusy = () => true;
    const field = setup([[HERO.actorId, hero], ['Hero:sibeier', priest], [DELIVERY_HERO.actorId, busy]], true, true, HERO_FIELD.decisionRules);
    prepare(field, [far], { charmed: id => id === HERO.actorId });
    assert.equal(field.order(HERO.actorId, tick).charmed, true);
    assert.equal(field.order('Hero:sibeier', tick).at, patrol);
    assert.equal(field.order(DELIVERY_HERO.actorId, tick).at, busy.position);
});

test('Songlei closes on a paralyzed last enemy without hitting early and gives priority to a live alternative', () => {
    const id = 'Hero:songlei', hero = actor(yard(360, 100));
    const field = setup([[id, hero]], true, true, HERO_FIELD.decisionRules);
    const stunned = target(6, 250, 0, 100, 20, { paralyzedUntil: tick + 45 });
    const other = target(7, 480);
    prepare(field, [stunned, other]);
    assert.deepEqual(field.order(id, tick).at, other.at);
    other.enemy.hp = 0;
    assert.deepEqual(field.order(id, tick).at, stunned.at);
    Object.assign(hero.position, stunned.at);
    assert.deepEqual(field.order(id, tick), { at: hero.position, steady: true });
    assert.equal(field.copyOrder(id, hero, [stunned], tick).target, undefined);
    assert.equal(field.order(id, stunned.enemy.paralyzedUntil).target, stunned);
});

test('every damage hero starts closing immediately and keeps advancing to the first hit without walking back to a stale post', () => {
    for (const id of Object.keys(HERO_BASE_DAMAGE)) {
        if (id === 'Hero:sibeier') continue;
        const state = createGame(43);
        setTestWave(state, 36);
        grantTestHeroes(state);
        prepareTestOpening(state, id);
        applyCommand(state, { type: 'SET_HERO_TEAM', ids: [id] });
        applyCommand(state, { type: 'NIGHT' });
        state.wave.entries = [{ ...state.wave.entries[0], tick: 6000 }];
        state.towers.forEach(t => t.kind = null);
        const battle = new BattleSimulation(state, undefined, true);
        battle.patrol = null;
        battle.spawn('enemy_raider', 8, 21, 0);
        const enemy = battle.enemies[0], field = battle.scheduler, member = field.members[0];
        enemy.hp = enemy.maxHp = 100000;
        enemy.speed = 12;
        const order = field.order.bind(field);
        let advances = 0;
        field.order = (who, now) => {
            const result = order(who, now);
            const actor = member.actor;
            if (who === id && member.phase === 'active' && !actor.fieldBusy(now)) {
                const point = enemyPoint(enemy), d = gap(point, actor.position);
                if (d > field.attack(member, now).windup) {
                    assert(gap(point, result.at) < d, `${id} reversed or waited at tick ${now}`);
                    advances++;
                }
            }
            return result;
        };
        for (let t = 0; t < 420 && !battle.outcome && enemy.hp === enemy.maxHp; t++) battle.step();
        assert(advances > 0 && enemy.hp < enemy.maxHp, id);
    }
});

test('new nights replay actor positions, target reservations and feedback deterministically', () => {
    const state = createGame(43);
    setTestWave(state, 28);
    grantTestHeroes(state);
    prepareTestOpening(state, XUCHAO.actorId);
    applyCommand(state, { type: 'SET_HERO_TEAM', ids: [XUCHAO.actorId, 'Hero:ernan', 'Hero:erbai'] });
    applyCommand(state, { type: 'NIGHT' });
    validateState(state);
    assert.equal(state.night.heroFieldRules, HERO_FIELD.skillTacticsRules);
    assert.equal(state.night.heroDecisionRules, HERO_FIELD.decisionRules);
    for (const rules of [undefined, HERO_FIELD.initialDecisionRules, HERO_FIELD.forecastDecisionRules, HERO_FIELD.decisionRules]) {
        const snapshot = structuredClone(state);
        if (rules) snapshot.night.heroDecisionRules = rules;
        else delete snapshot.night.heroDecisionRules;
        validateState(snapshot);
        assert.equal(new BattleSimulation(snapshot).scheduler.coordinated, rules !== undefined);
    }
    for (const missing of ['heroDecisionRules', 'heroRepositionRules']) {
        const bad = structuredClone(state);
        if (missing === 'heroDecisionRules') bad.night.heroDecisionRules = 'unknown';
        else delete bad.night.heroRepositionRules;
        assert.throws(() => validateState(bad), /协同决策/);
        assert.throws(() => new BattleSimulation(bad), /协同决策/);
    }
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
    delete previous.night.heroMovementRules;
    delete previous.night.heroRepositionRules;
    delete previous.night.heroDecisionRules;
    validateState(previous);
    assert(!(new BattleSimulation(previous).scheduler instanceof HeroFieldDirector));
});

test('the courier parks in the road center in new nights and preserves old dismount rules in replays', () => {
    const state = createGame(42);
    const id = DELIVERY_HERO.actorId;
    setTestWave(state, 30);
    grantTestHeroes(state);
    prepareTestOpening(state, id);
    applyCommand(state, { type: 'SET_HERO_TEAM', ids: [id, 'Hero:mengzhaoyi'] });
    applyCommand(state, { type: 'NIGHT' });
    validateState(state);
    assert.equal(state.night.deliveryRoadside, DELIVERY_ROAD_CENTER_PARKING);
    assert.equal(state.night.deliveryGateEntry, DELIVERY_GATE_ENTRY);
    assert.throws(() => validateState({ ...state, night: { ...state.night, deliveryGateEntry: 'UNKNOWN' } }), /旭勇出场/);
    assert.throws(() => validateState({ ...state, night: { ...state.night, deliveryRoadside: DELIVERY_ROADSIDE_PARKING } }), /旭勇出场/);
    assert.throws(() => validateState({ ...state, night: { ...state.night, deliveryRoadside: 'UNKNOWN' } }));

    for (const [rule, gateEntry] of [[DELIVERY_ROAD_CENTER_PARKING, true], [DELIVERY_ROAD_CENTER_PARKING, false],
        [DELIVERY_ROADSIDE_PARKING, false], [undefined, false]]) {
        const saved = structuredClone(state);
        if (!gateEntry) delete saved.night.deliveryGateEntry;
        if (rule) saved.night.deliveryRoadside = rule;
        else delete saved.night.deliveryRoadside;
        validateState(saved);
        const battle = new BattleSimulation(saved, undefined, true);
        const replay = new BattleSimulation(JSON.parse(JSON.stringify(saved)), undefined, true);
        const { road } = battle;
        const gate = road.pointAt(road.length);
        const center = road.pointAt(road.length - DELIVERY_HERO.parkingLead);
        const { left } = road.roadFootprintBounds(center.y, { halfWidth: 0, back: 0, front: 0 });
        const shoulder = { x: left - DELIVERY_HERO.roadShoulder, y: center.y };
        const parking = rule === DELIVERY_ROAD_CENTER_PARKING ? center : rule ? shoulder : gate;
        assert.deepEqual(battle.delivery.fieldArrivalAt, rule ? parking : undefined);
        assert.deepEqual(battle.delivery.position, gateEntry ? gate : DELIVERY_HERO.garage);
        let passedGate = gateEntry, landedAfterParking = false;
        for (let n = 0; n < 1800 && !battle.outcome && !landedAfterParking; n++) {
            battle.step();
            replay.step();
            assert.deepEqual(battle.feedback, replay.feedback);
            assert.deepEqual(battle.delivery.position, replay.delivery.position);
            if (!passedGate && gap(battle.delivery.position, gate) < .01) {
                passedGate = true;
                assert.equal(battle.delivery.fixedParking, undefined);
                assert.equal(battle.delivery.phase, 'ridingOut');
            }
            if (battle.delivery.fixedParking) {
                assert(passedGate);
                assert.deepEqual(battle.delivery.fixedParking, parking);
            }
            landedAfterParking = !!battle.delivery.fixedParking && battle.feedback.some(event => event.type === 'deliveryHit');
        }
        assert(passedGate && landedAfterParking);
    }
});

test('the courier waits offscreen until his turn and starts on the road side of the closed gate', () => {
    const courier = DELIVERY_HERO.actorId;
    for (const ids of [[courier], ['Hero:mengzhaoyi', courier]]) {
        const state = createGame(42);
        setTestWave(state, 30);
        grantTestHeroes(state);
        prepareTestOpening(state, courier);
        applyCommand(state, { type: 'SET_HERO_TEAM', ids });
        applyCommand(state, { type: 'NIGHT' });
        const battle = new BattleSimulation(state, undefined, true), gate = battle.road.pointAt(battle.road.length);
        const entry = Math.round((ids.length - 1) * read('config/HeroTeamConfig').HERO_TEAM.entrySeconds / RULE.step);
        assert.deepEqual(battle.delivery.position, gate);
        for (let step = 0; step < entry; step++) {
            assert(!battle.heroReady(courier));
            battle.step();
            assert.deepEqual(battle.delivery.position, gate);
        }
        battle.step();
        assert(battle.heroReady(courier));
        assert.equal(battle.delivery.phase, 'ridingOut');
        assert.equal(battle.delivery.position.x, gate.x);
        assert(battle.delivery.position.y < gate.y);
        assert.equal(battle.delivery.direction, 'UP');
        assert(!battle.delivery.fixedParking);
    }
});

test('all six ranged heroes move on a real reposition order and resume fighting', () => {
    for (const id of ['Hero:delivery', 'Hero:zhaoliang', 'Hero:xuchao', 'Hero:longlong', 'Hero:zhoubo', 'Hero:mengzhaoyi']) {
        const state = createGame(42);
        setTestWave(state, 30);
        grantTestHeroes(state);
        prepareTestOpening(state, id);
        applyCommand(state, { type: 'SET_HERO_TEAM', ids: [id] });
        applyCommand(state, { type: 'NIGHT' });
        assert.equal(state.night.heroRepositionRules, HERO_FIELD.repositionRules);
        const battle = new BattleSimulation(state, undefined, true);
        const { actor } = battle.scheduler.members[0];
        let shiftedFrom, readyAfterShift;
        for (let i = 0; i < 3200 && !battle.outcome; i++) {
            const before = { ...actor.position };
            battle.step();
            if (!shiftedFrom && battle.scheduler.intents.get(id)?.shift && gap(before, actor.position) > 0) {
                shiftedFrom = before;
                readyAfterShift = actor.fieldReadyAt;
            }
            if (shiftedFrom && gap(shiftedFrom, actor.position) >= 14 && actor.fieldReadyAt > readyAfterShift) break;
        }
        assert(shiftedFrom && gap(shiftedFrom, actor.position) >= 14 && actor.fieldReadyAt > readyAfterShift, id);
    }
});

test('an uncovered gate threat replaces a ranged reposition with an immediate rescue', () => {
    const id = 'Hero:zhaoliang';
    const unit = actor(yard(360, 170), 60, undefined, .15);
    const field = setup([[id, unit]], true, true);
    prepare(field, [], { tick: 121 });
    const normal = target(25, 220, 0, 500, 0);
    prepare(field, [normal], { tick: 330, thawAt: 330 });
    assert(field.intents.get(id)?.shift);
    const leak = target(26, 30, 0, 20, 80);
    prepare(field, [normal, leak], { tick: 331, thawAt: 331, gate: 10 });
    assert.equal(field.intents.get(id)?.shift, undefined);
    assert.equal(field.intents.get(id)?.seq, 26);
    assert.equal(field.intents.get(id)?.rescue, true);
});

test('new nights move every hero and the independent summon at Zhizhuo’s actual speed', () => {
    const heroes = Object.keys(HERO_BASE_DAMAGE);
    const exact = (value, want) => Math.abs(value - want) < 1e-8;
    const sampled = new Set();
    for (let index = 0; index < heroes.length; index += 3) {
        const ids = heroes.slice(index, index + 3);
        const state = createGame(43);
        setTestWave(state, 36);
        grantTestHeroes(state);
        prepareTestOpening(state, ids[0]);
        applyCommand(state, { type: 'SET_HERO_TEAM', ids });
        applyCommand(state, { type: 'NIGHT' });
        // 韩达明场与普通英雄步速相同。暗场飞行与冲刺由韩达专项覆盖。
        if (ids.includes('Hero:handa')) state.night.mapLighting = 'DAY';
        assert.equal(state.night.heroMovementRules, HERO_UNIFIED_WALK);
        validateState(state);
        if (ids.includes(ZHOUBO.actorId)) {
            let world = 0;
            while (new SeededRandom(appearanceSeed(ZHOUBO_DEMON.randomDomain, world, state.day)).range(100) >= ZHOUBO_DEMON.chancePercent)
                world++;
            state.rng.world = world;
        }
        const b = new BattleSimulation(state, undefined, true);
        const maxStep = HERO.steadyMovement.walk * RULE.step;
        const travel = ({ id, actor }) => id === XUCHAO.summon.actorId ? b.xuchao.summon.walkDistance :
            (actor.owner ?? actor.main ?? actor).walkDistance;
        for (let n = 0; n < 1600 && !b.outcome; n++) {
            const before = new Map(b.scheduler.members.map(m => [m.id, { ...m.actor.position, distance: travel(m) }]));
            const startTick = b.tick;
            b.step();
            for (const { id, actor } of b.scheduler.members) {
                const buffed = before.has(id) && b.mengzhaoyi?.inTotem('buff', before.get(id), startTick);
                const speed = HERO.steadyMovement.walk * (buffed ? MENGZHAOYI_TOTEM.buff.movement : 1) *
                    (b.sibeier?.blessing?.actor === actor ? SIBEIER.prayer.movement : 1);
                assert(exact(actor.fieldSpeed, speed), id);
                if (!before.has(id)) continue;
                const moved = gap(before.get(id), actor.position);
                const walked = travel({ id, actor }) - before.get(id).distance;
                // 新的三人末组会触发横向坐摔。空中按起落点插值，起跳前和落地后仍逐步检查步速。
                if (actor === b.maguocheng && actor.motion === 'slam' && actor.attack?.landing) {
                    const elapsed = startTick - actor.attack.start;
                    const rise = Math.round(actor.slam.rise * b.normalPace / RULE.step);
                    const land = Math.round(actor.slam.land * b.normalPace / RULE.step);
                    if (elapsed > rise && elapsed <= land) {
                        assert(exact(walked, 0), id + " counted airborne displacement");
                        const { from, to } = actor.attack.landing;
                        const t = (elapsed - rise) / (land - rise);
                        const progress = t * t * (3 - 2 * t);
                        assert(exact(actor.position.y, from.y + (to.y - from.y) * progress));
                        assert(exact(actor.position.x, from.x + (to.x - from.x) * progress));
                        continue;
                    }
                }
                assert(moved - speed * RULE.step < 1e-8, `${id}: ${moved} exceeds ${speed * RULE.step}`);
                assert(exact(walked, moved), id + " tracked " + walked + " for " + moved);
                if (exact(moved, maxStep)) sampled.add(id);
            }
        }
        if (ids.includes(XUCHAO.actorId)) {
            delete state.night.heroMovementRules;
            delete state.night.heroRepositionRules;
            delete state.night.heroDecisionRules;
            validateState(state);
            const legacy = new BattleSimulation(state);
            assert.equal(legacy.xuchao.fieldSpeed, XUCHAO.walkSpeed);
            assert.equal(legacy.xuchao.summonFieldActor.fieldSpeed, XUCHAO.summon.walkSpeed);
        }
    }
    assert.deepEqual(sampled, new Set([...heroes, XUCHAO.summon.actorId]));
});
