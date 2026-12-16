const { test } = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const root = process.env.DAIDAI_TEST_BUILD;
if (!root) throw new Error('Set DAIDAI_TEST_BUILD to the compiled project');
const load = name => require(path.join(root, name));
const { RULE } = load('config/RuleConfig');
const { PATROL } = load('config/PatrolConfig');
const { WAVE } = load('config/DefenseConfig');
const { createGame, applyCommand, finishNight } = load('game/VillageRules');
const { patrolCost, patrolStats } = load('game/PatrolRules');
const { BattleSimulation } = load('game/BattleSimulation');
const { DailyTaskCombat } = load('game/DailyTaskCombat');
const { PATH_LENGTH, legacyRoad, onBattleRoad } = load('game/BattleRoad');
const { Patrol, patrolLanePoint } = load('game/Patrol');
const { generateWave } = load('game/WaveGenerator');
const { validateState } = load('storage/StateValidation');
const { SaveStore, canonical, crc32 } = load('storage/SaveStore');
const { GameSession } = load('game/GameSession');

const { learnPatrol } = require('./helpers/patrol-skills.cjs');

function unlocked() {
    const s = createGame(245);
    delete s.patrol.skillCards;
    s.completed = s.legacy.bestNight = 5;
    s.day = s.completed + 1;
    s.wave = generateWave(s);
    return s;
}

test('patrol has a captain on the first day, upgrade costs coins and a retired captain is replaced', () => {
    const s = createGame(245), coins = s.coins, cost = patrolCost(s);
    assert.equal(s.patrol.level, 1);
    assert.equal(s.patrol.captain, s.people[0].id);
    assert.deepEqual(s.patrol.skillCards.skills, {});
    const tower = s.towers[0], p = s.people.find(p => p.id === tower.operator);
    p.nights = 1;
    applyCommand(s, { type: 'PATROL_UPGRADE' });
    applyCommand(s, { type: 'PATROL_CAPTAIN', id: p.id });
    assert.equal(s.coins, coins - cost.coins);
    assert.equal(p.job, 'SEWING');
    assert(tower.operator && tower.operator !== p.id);
    validateState(s);
    learnPatrol(s);
    applyCommand(s, { type: 'NIGHT' });
    assert.equal(s.night.patrolSquad, true);
    finishNight(s, s.gate, s.towers.map(t => t.operator));
    assert.equal(s.patrol.level, 2);
    assert.equal(s.patrol.captain, s.people[1].id);
    assert.equal(s.patrol.mode, 'spin');
    validateState(s);
});

test('a v22 slot without a patrol house loads level one without rewriting its bytes', () => {
    const s = unlocked(), values = new Map();
    const port = { read: key => values.get(key) ?? null, write: (key, data) => values.set(key, data) };
    const saves = new SaveStore(port);
    saves.inspect(); saves.prepare(s); saves.commit();
    const [key] = values.keys(), old = JSON.parse(values.get(key));
    const { coins, factory, patrol, ...state } = old.payload;
    const legacyTrait = trait => trait === 'trait_crafty' ? 'trait_diligent' : trait;
    old.configVersion = 22;
    old.payload = { ...state, wood: coins, food: 0, farm: factory.level, logging: 1,
        people: state.people.map((person, index) => ({ ...person, job: index < 2 ? 'FARM' : index < 4 ? 'LOGGING' : 'WAITING',
            traits: person.traits.map(legacyTrait) })),
        legacy: { ...state.legacy, traits: state.legacy.traits.map(legacyTrait) } };
    delete old.checksum;
    old.checksum = crc32(canonical(old));
    const oldBytes = canonical(old); values.set(key, oldBytes);
    const inspection = new SaveStore(port).inspect();
    assert.equal(inspection.kind, 'ready');
    assert.deepEqual(inspection.state.patrol, { level: 1, captain: null });
    assert.equal(inspection.state.coins, s.coins);
    const game = new GameSession(new SaveStore(port));
    game.load();
    assert.deepEqual(game.state.patrol, s.patrol);
    assert.equal(game.state.coins, s.coins);
    assert.equal(values.get(key), oldBytes);
    const current = new SaveStore(port);
    current.inspect();
    applyCommand(s, { type: 'PATROL_UPGRADE' });
    applyCommand(s, { type: 'PATROL_CAPTAIN', id: s.people[0].id });
    current.prepare(s); current.commit();
    assert.deepEqual(new SaveStore(port).inspect().state.patrol, s.patrol);
});

test('a saved night without a captain replays unchanged until its next dawn', () => {
    const s = unlocked(), values = new Map();
    const port = { read: key => values.get(key) ?? null, write: (key, data) => values.set(key, data) };
    applyCommand(s, { type: 'NIGHT' });
    s.patrol.captain = null;
    delete s.night.patrolSquad;
    delete s.night.patrolMode;
    delete s.night.patrolSpin;
    delete s.night.patrolSpinEntry;
    const saves = new SaveStore(port); saves.inspect(); saves.prepare(s); saves.commit();
    const game = new GameSession(new SaveStore(port)); game.load();
    assert.deepEqual(game.state, s);
    assert.equal(game.battle.patrol, null);
    finishNight(s, s.gate, game.battle.operators);
    assert.equal(s.patrol.captain, s.people[0].id);
    validateState(s);
});

test('guard resolves before gate damage even if the monster reaches the gate on the same step', () => {
    const s = unlocked();
    s.wave = require(path.join(process.env.DAIDAI_TEST_BUILD, 'game/WaveGenerator')).generateWave(s, require(path.join(process.env.DAIDAI_TEST_BUILD, 'config/DefenseConfig')).WAVE_RHYTHM.fixed);
    applyCommand(s, { type: 'PATROL_CAPTAIN', id: s.people[0].id });
    applyCommand(s, { type: 'NIGHT' });
    delete s.night.patrolMode;
    delete s.night.patrolSpin;
    delete s.night.patrolSpinEntry; // exercise the original in-progress night rule
    const stats = new DailyTaskCombat(), battle = new BattleSimulation(s, stats);
    battle.tick = Math.round(PATROL.first / RULE.step);
    battle.base.towers.forEach(t => { t.operator = null; });
    battle.enemies.push({ seq: 9000, kind: 'enemy_runner', progress: PATH_LENGTH - 2, hp: 12, maxHp: 12, speed: 60,
        appearanceSeed: 0, walkDistance: 0, slow: 0, slowTicks: 0, born: 0, summoned: 0 });
    battle.step();
    assert.equal(battle.patrol.deployments, 1);
    assert.equal(battle.patrol.kills, 1);
    assert.equal(stats.totalKills, 1);
    assert.equal(stats.towers.size, 0);
    assert.equal(battle.gate, s.gate);
    assert.equal(battle.feedback.filter(e => e.type === 'patrol').length, 1);
    assert.equal(patrolStats(1, undefined, false).damage, 26);
    assert.equal(patrolStats(13, undefined, false).seconds, 4.5);
    assert.equal(s.night.patrolSquad, true);
});

test('each patrol unit hits one nearest overlapping live enemy regardless of lateral offset', () => {
    const s = unlocked();
    s.patrol = { level: 1, captain: s.people[0].id };
    const patrol = new Patrol(s), firstTick = Math.round(PATROL.first / RULE.step);
    const at = patrolLanePoint(PATH_LENGTH - PATROL.legacy.speed * RULE.step, 0, legacyRoad);
    const enemy = (seq, x) => ({
        enemy: { seq, kind: 'enemy_runner', hp: 1 },
        at: { x: at.x + x, y: at.y }
    });
    const outside = enemy(1, 30), farther = enemy(2, 14), closer = enemy(3, -8);
    const first = patrol.advance(firstTick, [outside, farther, closer]);
    assert.deepEqual(first.map(hit => hit.enemy.seq), [3]);
    assert.deepEqual([outside.enemy.hp, farther.enemy.hp, patrol.units.length], [1, 1, 0]);

    const gate = patrolLanePoint(PATH_LENGTH, 0, legacyRoad);
    patrol.units = [4, 5].map(index => ({ index, progress: PATH_LENGTH, lane: 0, speed: PATROL.legacy.speed, at: gate, distance: 0 }));
    const newCloser = enemy(6, -8);
    const second = patrol.advance(firstTick + 1, [closer, farther, newCloser, outside]);
    assert.deepEqual(second.map(hit => hit.enemy.seq), [6, 2]);
    assert.equal(outside.enemy.hp, 1);
    assert.equal(patrol.units.length, 0);
});

test('fixed reinforcements use slots in the band budget without changing the arrival window', () => {
    for (const day of [12, 13, 25, 48]) {
        const s = createGame(44);
        s.day = day;
        const before = structuredClone(s);
        const actual = generateWave(s);
        const { firstDay, secondDay } = PATROL.pressure;
        PATROL.pressure.firstDay = PATROL.pressure.secondDay = Infinity;
        try {
            const baseline = generateWave(before);
            assert.equal(actual.entries.length, baseline.entries.length);
            if (day === 12) assert.deepEqual(actual, baseline);
            else assert.notDeepEqual(actual.entries, baseline.entries);
            assert.equal(actual.entries.at(-1).tick, baseline.entries.at(-1).tick);
        } finally {
            Object.assign(PATROL.pressure, { firstDay, secondDay });
        }
    }
});

test('each departure sends one, upgrade only increases damage, and consecutive arrivals vary pace and lane', () => {
    const stats = [1, 2, 3, 4, 5].map(level => patrolStats(level));
    assert.deepEqual(PATROL.squad.speeds, [19, 21.5, 24.5, 27]);
    assert.equal(PATROL.legacy.speed, 46);
    assert.deepEqual(stats.map(s => s.damage), [16, 20, 24, 29, 35]);
    assert(stats.every(s => s.seconds === 7.5));
    const firstTick = Math.round(PATROL.first / RULE.step);
    for (const level of [1, 2, 3, 5, 40]) {
        const state = unlocked();
        state.patrol = { level, captain: state.people[2].id };
        state.night = { patrolSquad: true };
        const patrol = new Patrol(state), launches = [];
        for (let tick = firstTick; tick < firstTick + patrol.stats.ticks * 4; tick++) {
            const deployed = patrol.deployments;
            patrol.advance(tick, []);
            const added = patrol.deployments - deployed;
            assert.equal(added, Number((tick - firstTick) % patrol.stats.ticks === 0));
            if (added) launches.push({ tick, active: patrol.units.length, ...patrol.units.at(-1) });
            assert(patrol.units.length <= PATROL.squad.maxActive);
            assert(patrol.units.every(unit => onBattleRoad(unit.at)));
        }
        assert.deepEqual(launches.map(unit => unit.speed), PATROL.squad.speeds);
        assert.deepEqual(launches.map(unit => unit.lane), PATROL.squad.lanes);
        assert.equal(launches[1].active, 2, "the previous patrol can still be on the road");
    }
});

test('modern patrol damage follows the first Y crossing including an endpoint, and ignores X only in modern nights', () => {
    const state = unlocked();
    state.patrol = { level: 1, captain: state.people[0].id };
    const firstTick = Math.round(PATROL.first / RULE.step);
    const gate = patrolLanePoint(PATH_LENGTH, 0, legacyRoad);
    const enemy = (seq, fromY, toY) => ({ enemy: { seq, kind: 'enemy_runner', hp: 1 }, fromY, at: { x: gate.x + 32, y: toY } });
    const alreadyPassed = enemy(1, gate.y + 1, gate.y + 2);
    const first = enemy(2, gate.y, gate.y), later = enemy(3, gate.y - 2, gate.y);
    const stillAhead = enemy(4, gate.y - 10, gate.y - 10);
    const targets = [later, stillAhead, alreadyPassed, first];
    const old = new Patrol(state);
    assert.deepEqual(old.advance(firstTick, targets), []);
    state.night = { patrolSquad: true };
    const patrol = new Patrol(state);
    const hits = patrol.advance(firstTick, targets);
    assert.deepEqual(hits.map(hit => hit.enemy.seq), [2]);
    assert.equal(hits[0].at.x, first.at.x);
    assert.equal(later.enemy.hp, 1);
    assert.equal(patrol.units.length, 0);
    assert.deepEqual(patrol.advance(firstTick + 1, targets), []);
});

test('new spin uses only one actor at readiness, launch, landing and the next countdown', () => {
    const { PatrolSpin } = load('game/PatrolSpin');
    const at = { x: 40, y: 985 };
    const spin = new PatrolSpin({ damage: 16, ticks: 90 }, undefined, undefined, true, true);
    spin.advance(89, []);
    assert.equal(spin.actors.length, 0);
    spin.advance(90, []);
    assert(spin.ready && spin.gather());
    const [actor] = spin.actors;
    assert.equal(spin.deployments, 1);
    assert.equal(spin.actors.length, 1);
    assert(spin.throwAt(90, at, -1.25));
    assert.deepEqual(actor.at, spin.aimOrigin);
    const enemy = { seq: 1, kind: 'enemy_runner', hp: 40 };
    let tick = 90;
    while (spin.flying) {
        assert.deepEqual(spin.actors, [actor]);
        spin.advance(++tick, [{ enemy, at }]);
    }
    assert.equal(enemy.hp, 24);
    assert.deepEqual(spin.landing, { at, radius: spin.radius, actor: actor.index });
    assert.equal(spin.actors.length, 0);
    spin.advance(tick + 90, []);
    assert.equal(spin.actors.length, 1);
    assert.equal(spin.deployments, 2);
});

test('legacy patrol pairs stop recruiting when ready and deal flat damage to every live target within the landing circle', () => {
    const { PatrolSpin, patrolArc } = load('game/PatrolSpin');
    const seconds = PATROL.spin.interval, readyTicks = seconds / RULE.step;
    const spin = new PatrolSpin({ damage: 16, ticks: readyTicks });
    const at = { x: 40, y: 985 }; // deliberately off the road and in the village
    const enemy = (seq, offset, kind = 'enemy_runner', hp = 40) =>
        ({ enemy: { seq, kind, hp }, at: { x: at.x + offset, y: at.y } });
    const crowd = Array.from({ length: 50 }, (_, i) => enemy(10 + i, i - 25));
    const targets = [enemy(4, PATROL.spin.radius), enemy(3, 80, 'enemy_armored'), enemy(2, 12, 'enemy_commander'),
        enemy(1, 0), enemy(5, PATROL.spin.radius + 1), enemy(6, 0, 'enemy_runner', 0), ...crowd];
    const originalHealth = targets.map(target => target.enemy.hp);
    assert.equal(spin.throwAt(0, at), false);
    for (let t = 1; t <= 400; t++) {
        const count = spin.deployments;
        assert.deepEqual(spin.advance(t, targets), []);
        if (spin.deployments !== count) {
            assert.equal(spin.deployments, 2);
            assert.equal(spin.actors.length, 2);
            assert(spin.actors.every(actor => Math.abs(actor.at.x-PATROL.spin.house.x) <= PATROL.spin.exitOffset));
            assert(spin.actors[0].at.x !== spin.actors[1].at.x);
        }
        assert.equal(spin.ready, t >= readyTicks);
    }
    assert(spin.center.y > 830);
    assert.equal(spin.throwAt(400, { x: 721, y: 985 }), false);
    const angle = -1.25, release = spin.orbit(1, angle).at;
    assert.equal(spin.throwAt(400, at, angle), true);
    assert.deepEqual(spin.actors[1].at, release);
    assert.deepEqual(spin.aimOrigin, release);
    assert.deepEqual(spin.advance(400, targets), []);
    assert.deepEqual({ x: spin.actors[1].at.x, y: spin.actors[1].at.y }, release);
    assert(spin.advance(401, targets).length === 0 && spin.flightProgress(401) > 0);
    assert.equal(spin.throwAt(400, at), false);
    const mid = patrolArc(spin.aimOrigin, at, .5);
    assert(mid.lift > 0);
    let hit, tick = 400;
    while (spin.flying) {
        hit = spin.advance(++tick, targets);
        if (spin.flying) assert.deepEqual(targets.map(target => target.enemy.hp), originalHealth);
    }
    assert.deepEqual(hit.map(h => h.enemy.seq), [4, 3, 2, 1, ...crowd.map(target => target.enemy.seq)]);
    assert(hit.every(h => h.enemy.hp === 24));
    assert.deepEqual(spin.landing.at, at);
    assert.equal(targets[4].enemy.hp, 40);
    assert.equal(targets[5].enemy.hp, 0);
    assert.equal(spin.actors.length, 0);
    for (let step = 1; step <= 400; step++) {
        spin.advance(tick + step, []);
        assert.equal(spin.ready, step >= readyTicks);
    }
    assert.equal(spin.deployments, 4);
    assert.equal(spin.throwAt(tick + 400, { x: 700, y: 150 }), true);
    let emptyHits;
    for (let step = tick + 401; spin.flying; step++) emptyHits = spin.advance(step, []);
    assert.deepEqual(emptyHits, []);
    assert.deepEqual(spin.landing.at, { x: 700, y: 150 });
});

test('new nights save faster twin throws and older nights replay their own flight and formation', () => {
    const { PATROL_SPIN_COUNTDOWN, PATROL_SPIN_SOLO, PATROL_SPIN_TWIN, PATROL_SPIN_FAST_TWIN } = load('config/PatrolConfig');
    const s = unlocked();
    applyCommand(s, { type: 'NIGHT' });
    assert.equal(s.night.patrolSpinEntry, PATROL_SPIN_FAST_TWIN);
    validateState(s);
    const patrol = new Patrol(s), spin = patrol.spin, first = patrol.stats.ticks;
    assert(!spin.solo);
    assert(spin.fastFlight);
    const point = { x: 390, y: 340 };
    assert.equal(spin.secondsUntil(first - 1), RULE.step);
    spin.advance(first - 1, []);
    assert.equal(spin.actors.length, 0);
    assert(!spin.canGather);
    spin.advance(first, []);
    assert(spin.canGather && spin.ready);
    assert.deepEqual(spin.actors.map(actor => actor.at), [spin.orbit(0, 0).at, spin.orbit(1, 0).at]);
    assert(spin.throwAt(first, point, -1));
    const thrower = spin.orbit(0, -1).at;
    let now = first;
    while (spin.flying) {
        spin.advance(++now, []);
        if (spin.flying) assert.deepEqual(spin.actors[0].at, thrower);
    }
    assert.deepEqual(spin.landing.at, point);
    assert.equal(spin.actors.length, 0);
    spin.advance(now + first - 1, []);
    assert(!spin.canGather);
    spin.advance(now + first, []);
    assert.equal(spin.deployments, 4);
    assert(spin.ready);

    for (const [entry, expected] of [[PATROL_SPIN_FAST_TWIN, [24, 28, 32]], [PATROL_SPIN_TWIN, [34, 40, 45]]]) {
        s.night.patrolSpinEntry = entry;
        validateState(s);
        [0, 360, 720].forEach((distance, index) => {
            const throwSkill = new Patrol(s).spin;
            throwSkill.advance(first, []);
            assert.equal(throwSkill.actors.length, 2);
            const { x, y } = throwSkill.aimOrigin, at = { x, y: y - distance };
            const victim = { seq: 10, kind: 'enemy_raider', hp: 1000 };
            const targets = [{ enemy: victim, at }];
            assert(throwSkill.throwAt(first, at));
            const landing = first + expected[index];
            for (let tick = first; tick < landing; tick++) assert.deepEqual(throwSkill.advance(tick, targets), []);
            assert.equal(victim.hp, 1000);
            assert.equal(throwSkill.advance(landing, targets).length, 1);
            assert.equal(victim.hp, 1000 - patrol.stats.damage);
            assert.deepEqual(throwSkill.landing.at, at);
            assert.deepEqual(throwSkill.advance(landing + 1, targets), []);
        });
    }

    s.night.patrolSpinEntry = PATROL_SPIN_COUNTDOWN;
    validateState(s);
    const older = new Patrol(s).spin;
    older.advance(first, []);
    assert.equal(older.actors.length, 2);
    s.night.patrolSpinEntry = PATROL_SPIN_SOLO;
    validateState(s);
    const solo = new Patrol(s).spin;
    solo.advance(first, []);
    assert.equal(solo.actors.length, 1);

    delete s.night.patrolSpinEntry;
    validateState(s);
    const legacy = new Patrol(s).spin;
    legacy.advance(first - 1, []);
    assert(legacy.actors.length === 2 && !legacy.ready);
});

test('new patrol has a distinct save rule and continuous damage growth with bounded replenishment', () => {
    const { patrolSpinStats } = load('game/PatrolRules');
    const s = learnPatrol(createGame(245));
    applyCommand(s, { type: 'NIGHT' });
    validateState(s);
    assert.equal(s.night.patrolSpin, true);
    assert(new Patrol(s).spin);
    const common = patrolSpinStats(1), strongLegend = patrolSpinStats(1, { quality: 'LEGENDARY', traits: ['trait_strong', 'trait_crafty'] });
    assert.equal(common.seconds, 4.5);
    assert(strongLegend.damage > common.damage && strongLegend.ticks < common.ticks);
    assert(patrolSpinStats(1000).damage > patrolSpinStats(999).damage);
    assert(patrolSpinStats(1000, { quality: 'LEGENDARY', traits: ['trait_nimble', 'trait_crafty'] }).seconds >= PATROL.spin.minimum);
    delete s.night.patrolMode;
    delete s.night.patrolSpin;
    delete s.night.patrolSpinEntry;
    assert.equal(new Patrol(s).spin, null);
});

test('the walking pair can gather immediately without firing or restarting their recruitment', () => {
    const { PatrolSpin } = load('game/PatrolSpin');
    const spin = new PatrolSpin({ damage: 16, ticks: 90 });
    assert.equal(spin.gather(), false);
    for (let tick = 1; tick < 90; tick++) {
        spin.advance(tick, []);
        if (!spin.canGather) continue;
        assert(!spin.ready);
        assert(spin.gather());
        const slots = spin.actors.map(({ at }) => ({ ...at }));
        spin.advance(tick + 1, []);
        assert.deepEqual(spin.actors.map(({ at }) => at), slots);
        assert(slots.every(({ y }) => y === spin.center.y));
        assert(!spin.flying && spin.ready);
        assert(spin.throwAt(tick + 1, { x: 360, y: 210 }));
        assert(!spin.gather());
        return;
    }
    assert.fail("the pair should be selectable while leaving the booth");
});

test('the tutorial is completed only by a successful cast and survives a new village on the same device', () => {
    const { GameSession } = load('game/GameSession');
    const { clearVillageGuides } = load('storage/VillageGuides');
    const data = new Map();
    const port = { read: key => data.get(key) ?? null, write: (key,value) => data.set(key,value), remove: key => data.delete(key) };
    const session = new GameSession(new SaveStore(port));
    const state = learnPatrol(createGame(245));
    assert.equal(state.patrol.captain, null);
    applyCommand(state, { type: 'NIGHT' });
    session.battle = new BattleSimulation(state);
    const spin = session.battle.patrol.spin;
    while (!spin.canGather) session.battle.step();
    spin.gather();
    assert(!session.hasLaunchedPatrol);
    assert.equal(session.throwPatrol({ x: -99, y: 430 }, 0), false);
    assert(!session.hasLaunchedPatrol);
    assert(session.throwPatrol({ x: 360, y: 430 }, 0));
    assert(session.hasLaunchedPatrol);
    clearVillageGuides(port);
    const next = new GameSession(new SaveStore(port));
    assert(next.hasLaunchedPatrol);
});

test('patrol pull scales from the actual finger start to the screen edge and lands along the reverse aim ray', () => {
    const { patrolPull } = load('view/PatrolThrowCue');
    const { GameLayout } = load('view/GameLayout');
    const near = (a, b) => assert(Math.abs(a - b) < 1e-9, `${a} != ${b}`);
    for (const [windowWidth, windowHeight, safeBottom] of [[320, 568, 568], [390, 844, 810], [360, 880, 856]]) {
        const layout = new GameLayout({ windowWidth, windowHeight, statusBarHeight: 20,
            safeArea: { top: 20, bottom: safeBottom, left: 0, right: windowWidth } },
            { top: 24, bottom: 56, left: windowWidth - 98, right: windowWidth - 10, width: 88, height: 32 });
        const center = { x: 360, y: layout.worldY(PATROL.spin.center.y) };
        for (const delta of [-54, 14]) {
            const press = { x: 323, y: center.y + delta }, full = layout.height - press.y;
            const pull = (dx, dy) => patrolPull(press, { x: press.x + dx, y: press.y + dy }, center, layout);
            assert.equal(pull(3, 5), null);
            const half = pull(0, full / 2);
            near(half.power, .5);
            near(half.y, (center.y + layout.mapTop) / 2);
            near(half.x, center.x);
            assert(pull(0, layout.footerTop - press.y).y > layout.mapTop);
            assert(pull(0, full - 1).y > layout.mapTop);
            near(pull(0, full).power, 1);
            near(pull(0, full).y, layout.mapTop);
            near(pull(0, Math.round(layout.height) - press.y).y, layout.mapTop);
            const diagonal = pull(720 - press.x, 100);
            near(diagonal.power, 1);
            near(diagonal.x, 0);
            near((diagonal.y - center.y) / (diagonal.x - center.x), 100 / (720 - press.x));
            const horizontal = pull(-(press.x / 2), 0);
            near(horizontal.power, .5);
            near(horizontal.x, (center.x + 720) / 2);
            near(horizontal.y, center.y);
        }
    }
});

test('the wide-item radius includes the new boundary on every throw, without changing per-target damage', () => {
    const { PatrolSpin } = load('game/PatrolSpin');
    const center = { x: 360, y: 400 };
    for (const wide of [undefined, true]) {
        const spin = new PatrolSpin({ damage: 16, ticks: 90 }, wide);
        let tick = 0;
        for (let volley = 0; volley < 2; volley++) {
            while (!spin.ready && tick < 800) spin.advance(++tick, []);
            assert(spin.throwAt(tick, center, 0));
            const targets = [90, 91, 112.5, 112.51].map((dx, seq) =>
                ({enemy: {seq, hp: 100}, at: {x: center.x + dx, y: center.y}}));
            while (spin.flying) spin.advance(++tick, targets);
            assert.equal(spin.landing.radius, wide ? 112.5 : 90);
            assert.deepEqual(targets.map(t => t.enemy.hp), wide ? [84,84,84,100] : [84,100,100,100]);
        }
    }
});

test('one dust plume rises behind the actual hit group, disperses, and stays clipped at the map edge', () => {
    const { PatrolThrowCue } = load('view/PatrolThrowCue');
    const { GameLayout } = load('view/GameLayout');
    const layout = new GameLayout({ windowWidth: 390, windowHeight: 844, statusBarHeight: 20 }, { width: 0, height: 0 });
    const at = { x: 3, y: PATROL.spin.map.top }, landing = { type: 'patrolLanding', tick: 24, actor: 5, at, radius: PATROL.spin.radius };
    const clip = ['clipRect', 0, layout.mapTop, PATROL.spin.map.width, layout.footerTop - layout.mapTop];
    const draw = hits => {
        const previous = global.Laya;
        class Sprite {
            constructor() {
                this.calls = [];
                this.graphics = { clear: () => { this.calls.length = 0; } };
                this.graphics.drawTexture = (tex, x, y, w, h, matrix, alpha) => {
                    this.calls.push({ id: tex.id, ...matrix, alpha });
                };
                for (const name of ['save', 'clipRect', 'alpha', 'drawPoly', 'drawLines', 'drawCurves', 'drawCircle', 'drawEllipse', 'restore'])
                    this.graphics[name] = (...args) => this.calls.push([name, ...args]);
            }
            pos(x, y) { this.x = x; this.y = y; }
            addChild(child) { child.parent = this; return child; }
            on() {}
        }
        class Rectangle { setTo(x,y,width,height) { Object.assign(this,{x,y,width,height}); } }
        class Matrix { setTo(a,b,c,d,tx,ty) { Object.assign(this,{a,b,c,d,tx,ty}); } }
        global.Laya = { Sprite, Point: class {}, Rectangle, Matrix, Event: {} };
        try {
            const art = {
                ready: () => true, get: id => ({id,sourceWidth:144,sourceHeight:80}),
                contentBounds: () => ({pivot:{x:72,y:40}}), applyFrame(node,id) { node.texture = id; }
            };
            const cue = new PatrolThrowCue(new Sprite(), { patrolDragReady: false }, art);
            const { back, front } = cue.dust;
            const word = cue.word = { width: 173, height: 95, scale(x) { this.scaleX = x; }, pos(x,y) { this.x = x; this.y = y; } };
            const battle = {};
            cue.update(layout, battle, [...hits, landing], 1, false);
            const frames = [1, 1.28, 1.62].map(time => {
                cue.update(layout, battle, [], time, false);
                assert(cue.impact && word.visible);
                assert(word.x - word.width * word.scaleX / 2 >= 0);
                assert(word.y - word.height * word.scaleX / 2 >= layout.mapTop - 1e-6);
                if (cue.impact.hit) {
                    assert(back.zIndex < 0 && front.parent === cue.aim);
                    for (const node of [back, front]) {
                        assert(node.visible && !node.mouseEnabled);
                        const r = node.scrollRect;
                        assert.deepEqual([node.x+r.x, node.y+r.y, r.width, r.height], clip.slice(1));
                    }
                } else {
                    assert(!back.visible && !front.visible);
                    assert.deepEqual(cue.aim.calls.find(c => c[0] === 'clipRect'), clip);
                }
                return { ground: back.calls.slice(), overlay: (cue.impact.hit ? front : cue.aim).calls.slice() };
            });
            cue.update(layout, battle, [], 2, false);
            assert.equal(cue.impact, null);
            assert(!word.visible && !back.visible && !front.visible);
            assert.equal(back.calls.length + front.calls.length, 0);
            word.texture = null;
            cue.update(layout, {}, [...hits, landing], 3, false);
            assert.equal(word.texture, 'fx_patrol_bang');
            return frames;
        } finally { global.Laya = previous; }
    };
    const hit = { type: 'patrol', tick: 24, index: 5 };
    const frames = draw([hit]);
    assert.deepEqual(draw([hit, hit, hit]), frames);
    const [start, peak, tail] = frames;
    assert.equal(start.ground.filter(p => p.id === 'fx_spin_mud_dust_glint').length, 9);
    const rear = peak.ground.filter(p => p.id === 'fx_spin_mud_dust_rear');
    const front = peak.overlay.filter(p => p.id === 'fx_spin_mud_dust_front');
    const top = Math.min(...rear.map(p => p.ty));
    assert(top < -landing.radius * .3);
    assert(Math.min(...front.map(p => p.tx)) < at.x - landing.radius);
    assert(Math.max(...front.map(p => p.tx)) > at.x + landing.radius);
    assert(Math.min(...front.map(p => p.ty)) > top + landing.radius * .25);
    assert.equal(peak.overlay.filter(p => p.id === 'fx_spin_mud_dust_chip').length, 15);
    assert(tail.ground.length < peak.ground.length && tail.ground.every(p => p.alpha < .5));
    const [miss] = draw([{ ...hit, tick: 23 }, { ...hit, index: 6 }]);
    assert.equal(miss.ground.length, 0);
    assert.deepEqual(miss.overlay.find(c => c[0] === 'drawCircle').slice(1, 4),
        [at.x, layout.worldY(at.y), PATROL.spin.radius * .12]);
    assert(miss.overlay.some(c => c[0] === 'drawEllipse'));
});

test('held patrol aim runs at half the normal HUD rate, restores the fixed clock for either legacy save and resets on pause', () => {
    const { GameSession } = load('game/GameSession');
    for (const speed of [RULE.legacySlowSpeed, RULE.battleSpeed]) {
        const port = { read: () => null, write() {}, remove() {} };
        const game = new GameSession(new SaveStore(port));
        const state = learnPatrol(createGame(245));
        assert.equal(state.patrol.captain, null);
        applyCommand(state, { type: 'NIGHT' });
        delete state.night.paceRules; // This fixture predates NIGHT_PACE_V1.
        state.settings.speed = speed;
        game.state = state;
        game.battle = new BattleSimulation(state);
        const spin = game.battle.patrol.spin;
        while (!spin.canGather) game.battle.step();
        spin.gather();
        game.setPatrolAiming(true);
        const tick = game.battle.tick;
        assert.equal(game.battleSpeed, 1.5);
        game.update(2 * RULE.step);
        assert.equal(game.battle.tick - tick, 3);
        assert.equal(game.state.settings.speed, speed);
        game.setPatrolAiming(false);
        game.update(RULE.step);
        assert.equal(game.battle.tick - tick, 3 + RULE.battleSpeed);
        game.setPatrolAiming(true);
        assert(game.patrolAiming);
        game.pause('BACKGROUND');
        game.resume('BACKGROUND');
        assert(!game.patrolAiming);
        assert.equal(game.battleSpeed, RULE.battleSpeed);
    }
});
