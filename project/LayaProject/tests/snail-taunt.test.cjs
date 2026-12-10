const { test } = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const requireBuild = file => require(path.join(process.env.DAIDAI_TEST_BUILD, file));
const { SNAIL_TAUNT, enemyPreview } = requireBuild('config/EnemyConfig.js');
const { prepareTestOpening, setTestWave } = requireBuild('game/TestTools.js');
const { applyCommand, createGame } = requireBuild('game/VillageRules.js');
const { BattleSimulation } = requireBuild('game/BattleSimulation.js');
const { enemyPoint } = requireBuild('game/BattleRoad.js');
const { towerStats } = requireBuild('game/TowerStats.js');
const { validateCurrentSave } = requireBuild('storage/StateValidation.js');

function scenario(legacy = false) {
    const state = createGame(18);
    prepareTestOpening(state);
    setTestWave(state, 8);
    applyCommand(state, { type: 'NIGHT' });
    if (legacy) delete state.night.snailTauntRules;
    const battle = new BattleSimulation(state);
    battle.patrol = null;
    battle.cursor = state.wave.entries.length;
    return { state, battle };
}

function enemy(battle, seq, kind = SNAIL_TAUNT.kind, progress = 200) {
    return { seq, kind, progress, walkDistance: 0, appearanceSeed: seq, roadLane: 0, roadVersion: battle.base.night.roadVersion,
        hp: 5000, maxHp: 5000, speed: 0, slow: 0, slowTicks: 0 };
}

function towers(battle, snail, distances, staffed = distances.length) {
    const at = enemyPoint(snail), operator = battle.base.people[0].id;
    battle.road = { ...battle.road, pads: distances.map(distance => ({ x: at.x + distance, y: at.y })) };
    battle.base.towers = distances.map((_, i) => ({ kind: 'ARROW', level: 1, operator: i < staffed ? operator : null }));
    battle.charge = distances.map(() => 1);
}

const active = battle => battle.road.pads.map((_, i) => battle.snailTauntAt(i)?.enemy.seq ?? null);
const shots = battle => battle.feedback.filter(event => event.type === 'shot').map(event => event.target);

test('a snail takes only the nearest two staffed towers and wins their target priority', () => {
    const { battle } = scenario();
    const snail = enemy(battle, 1), leader = enemy(battle, 2, 'enemy_runner', 222);
    towers(battle, snail, [16, 45, 28, 64, 4], 4);
    battle.enemies = [leader, snail];
    battle.step();
    assert.deepEqual(active(battle), [1, null, 1, null, null]);
    assert.deepEqual(shots(battle), [1, 2, 1, 2]);
});

test('one eligible tower consumes the only cast and leaving range does not refill or retrigger it', () => {
    const { battle } = scenario(), snail = enemy(battle, 1);
    const range = towerStats(battle.base, 'ARROW', 1).range;
    towers(battle, snail, [range, range + 1]);
    battle.enemies = [snail];
    battle.step();
    assert.deepEqual(active(battle), [1, null]);
    const homes = battle.road.pads.map(p => ({ ...p }));
    battle.road.pads[1].x = homes[0].x;
    battle.step();
    assert.deepEqual(active(battle), [1, null]);
    const progress = snail.progress;
    snail.progress += range + 100;
    battle.step();
    assert.deepEqual(active(battle), [null, null]);
    snail.progress = progress;
    battle.step();
    assert.deepEqual(active(battle), [null, null]);
});

test('competition is deterministic and a snail killed by the first shot releases the other tower immediately', () => {
    const { battle } = scenario();
    const rear = enemy(battle, 1), front = enemy(battle, 2, SNAIL_TAUNT.kind, 215);
    const runner = enemy(battle, 3, 'enemy_runner', 225);
    front.hp = 1;
    towers(battle, front, [10, 12]);
    battle.enemies = [rear, front, runner];
    battle.step();
    assert.deepEqual(shots(battle), [2, 3]);
    assert.deepEqual(active(battle), [null, null]);
    battle.step();
    assert.deepEqual(active(battle), [1, 1]);
});

test('new rules are saved by the normal night command and existing nights retain original targeting', () => {
    const { state } = scenario();
    assert.equal(state.night.snailTauntRules, SNAIL_TAUNT.rule);
    validateCurrentSave(state);
    const legacy = scenario(true);
    validateCurrentSave(legacy.state);
    const { battle } = legacy, snail = enemy(battle, 1), leader = enemy(battle, 2, 'enemy_runner', 225);
    towers(battle, snail, [10, 15]);
    battle.enemies = [snail, leader];
    battle.step();
    assert.deepEqual(active(battle), [null, null]);
    assert.deepEqual(shots(battle), [2, 2]);
    assert.match(enemyPreview(SNAIL_TAUNT.kind, true).brief, /嘲讽/);
    assert.match(enemyPreview(SNAIL_TAUNT.kind, true, true, false).brief, /厚血/);
    legacy.state.night.snailTauntRules = 'unknown';
    assert.throws(() => validateCurrentSave(legacy.state), /田螺嘲讽快照无效/);
});
