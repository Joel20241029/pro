const { test } = require('node:test');
const assert = require('node:assert/strict');
const load = file => require(require('node:path').join(process.env.DAIDAI_TEST_BUILD, file));
const { BAMBOO_COPTER, ENEMIES, BUTTON_RABBIT_KIND } = load('config/EnemyConfig');
const { SPECIAL } = load('config/SpecialNightConfig');
const { RULE } = load('config/RuleConfig');
const { waveCopter } = load('game/EnemySeed');
const { prepareTestOpening, setTestWave } = load('game/TestTools');
const { applyCommand, createGame } = load('game/VillageRules');
const { BattleSimulation } = load('game/BattleSimulation');
const { enemyPoint } = load('game/BattleRoad');
const { fieldThreat } = load('game/FieldThreat');
const { specialWave } = load('game/SpecialWave');
const { waveDifficulty } = load('game/WaveDifficulty');
const { validateCurrentSave } = load('storage/StateValidation');
const { copterActionPose, flightSample } = load('view/BambooCopter');
const art = { enemyLayouts: require('../../../res/native/enemies.json').definitions };

function opening(day = 9, special) {
    const s = createGame(18);
    prepareTestOpening(s);
    setTestWave(s, day);
    if (special) Object.assign(s.wave, specialWave(day, { id: special, seed: 3829, rule: SPECIAL.rule }, waveDifficulty(day, s.wave.rhythm)));
    applyCommand(s, { type: 'NIGHT' });
    validateCurrentSave(s);
    return s;
}
function solo(kind = 'enemy_raider') {
    const s = opening();
    const slot = s.wave.entries.findIndex((_, i) => waveCopter(kind, s.rng.world, s.day, i));
    assert(slot >= 0);
    s.wave.entries = s.wave.entries.slice(0, slot + 1);
    Object.assign(s.wave.entries[slot], { tick: 0, kind });
    const b = new BattleSimulation(s);
    b.cursor = slot;
    b.base.towers.forEach(t => { t.kind = null; t.operator = null; });    b.patrol = null;
    b.step();
    const e = b.enemies[0];
    assert.equal(e.copter, 'air');
    return { b, e };
}
test('bamboo starts at wave nine, locks the rule in the opening, excludes special waves and old openings', () => {
    assert.equal(opening(8).night.bambooRule, undefined);
    const s = opening();
    assert.equal(s.night.bambooRule, BAMBOO_COPTER.rule);
    for (const id of ['SPLIT', 'GIANT', 'BOWLING']) assert.equal(opening(28, id).night.bambooRule, undefined);
    delete s.night.bambooRule;
    validateCurrentSave(s);
    const b = new BattleSimulation(s);
    for (let i = 0; i < 250; i++) { b.step(); assert(!b.enemies.some(e => e.copter)); }
    s.night.bambooRule = 'unknown';
    assert.throws(() => validateCurrentSave(s), /竹蜻蜓/);
});
test('boss escorts match the preview after reload while bosses, rabbits and summoned slimes stay on foot', () => {
    const s = opening(12);
    const expected = s.wave.entries.map((e, i) => waveCopter(e.kind, s.rng.world, s.day, i));
    assert(expected.some(Boolean));
    for (const kind of Object.keys(ENEMIES).filter(k => ENEMIES[k].boss || k === BUTTON_RABBIT_KIND))
        for (let i = 0; i < 256; i++) assert(!waveCopter(kind, 12, 12, i));
    const reloaded = JSON.parse(JSON.stringify(s));
    validateCurrentSave(reloaded);
    for (const state of [s, reloaded]) {
        state.wave.entries.forEach(e => e.tick = 0);
        const b = new BattleSimulation(state);
        b.step();
        assert.deepEqual(b.enemies.map(e => e.copter === 'air'), expected);
        b.queued.push({ kind: 'enemy_raider', appearanceSeed: b.enemies.find(e => e.copter).appearanceSeed, progress: 0 });
        b.step();
        assert.equal(b.enemies.at(-1).copter, undefined);
        b.spawn(BUTTON_RABBIT_KIND, 0, 12);
        assert.equal(b.enemies.at(-1).copter, undefined);
    }
});
test('all five kinds fall just once, stay targetable, stop for 0.6 seconds and resume on their original lane', () => {
    for (const kind of BAMBOO_COPTER.kinds) {
        const { b, e } = solo(kind);
        e.hp = e.maxHp / 2 + 1;
        b.step();
        assert.equal(e.copter, 'air');
        const { progress, roadLane, seq } = e;
        e.hp--;
        const stop = Math.round(.6 * b.normalPace / RULE.step);
        for (let i = 0; i < stop; i++) {
            b.step();
            assert.equal(e.progress, progress);
            assert.equal(e.copter.resume, stop + 2);
            assert(b.canHitEnemy(e));
            const threat = fieldThreat(b.road, { enemy: e, at: enemyPoint(e) }, b.tick - 1, 0, 1);
            assert.equal(threat.progressAt(e.copter.resume - 1), progress);
            assert(threat.progressAt(e.copter.resume) > progress);
        }
        b.step();
        assert(e.progress > progress);
        assert.equal(e.copter, undefined);
        e.hp = 1;
        b.step();
        assert.equal(e.copter, undefined);
        assert.equal(e.roadLane, roadLane);
        assert.equal(e.seq, seq);
    }
});
test('falling delays gate contact and preserves the remaining charge', () => {
    const { b, e } = solo('enemy_boar');
    e.lizardCharge = { start: 0, dash: 1, end: 10 };
    e.hp = 1;
    e.progress = b.road.length;
    const gate = b.gate;
    b.step();
    const end = e.copter.resume;
    assert.equal(e.lizardCharge.end, end + 9);
    while (b.tick < end) b.step();
    assert.equal(b.gate, gate);
    b.step();
    assert(b.gate < gate);
    assert.equal(b.feedback.filter(f => f.type === 'gate').length, 1);
});
test('tower damage triggers a fall, lethal hits give one kill and never respawn the target', () => {
    for (const fatal of [false, true]) {
        const { b, e } = solo();
        const at = enemyPoint(e);
        b.road = { ...b.road, pads: [at] };
        b.base.towers = [{ kind: 'ARROW', level: 1, operator: b.base.people[0].id }];
        b.charge = [1];
        e.hp = fatal ? 1 : e.maxHp / 2 + 1;
        b.step();
        if (!fatal) {
            assert.equal(typeof e.copter, 'object');
            assert.equal(b.enemies.length, 1);
            b.loot.observe(b.feedback);
            assert.equal(b.loot.killed.size, 0);
            b.charge = [1];
            e.hp = 1;
            b.step();
        }
        b.loot.observe(b.feedback);
        assert.equal(b.loot.killed.size, 1);
        assert.equal(b.enemies.length, 0);
        assert.equal(b.outcome, 'WIN');
    }
});
test('GIF flight loop is periodic, uses existing body frames and lands back at the foot anchor', () => {
    for (const [i, kind] of BAMBOO_COPTER.kinds.entries()) {
        const { b, e } = solo(kind);
        const start = flightSample(i, 0), end = flightSample(i, 1);
        for (const k of ['idx', 'x', 'bob', 'radians']) assert(Math.abs(start[k] - end[k]) < 1e-9);
        for (let tick = 0; tick < 200; tick++) {
            const p = copterActionPose(art, e, tick, b.normalPace);
            assert(art.enemyLayouts[kind].frames.some(f => f.body === p.body));
            assert(p.copter.lift > 0);
        }
        e.copter = { fall: 12, resume: 42 };
        const p = copterActionPose(art, e, 42, b.normalPace);
        assert(Math.abs(p.copter.lift) < 1e-9 && p.bodyShift === 0 && !p.body);
    }
});
