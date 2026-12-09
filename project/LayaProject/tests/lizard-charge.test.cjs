const { test } = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const read = file => require(path.join(process.env.DAIDAI_TEST_BUILD, file));
const { createGame, applyCommand } = read('game/VillageRules');
const { generateWave } = read('game/WaveGenerator');
const { enemyPoint } = read('game/BattleRoad');
const { BattleSimulation } = read('game/BattleSimulation');
const { fieldThreat } = read('game/FieldThreat');
const { validateState } = read('storage/StateValidation');
const { LIZARD_CHARGE, FIXED_ENEMY_MOTION } = read('config/EnemyConfig');
const { RULE } = read('config/RuleConfig');

function night() {
    const state = createGame(7);
    state.day = 6;
    state.completed = state.legacy.bestNight = state.day - 1;
    state.wave = generateWave(state);
    applyCommand(state, { type: 'NIGHT' });
    return state;
}
function battle(state) {
    const sim = new BattleSimulation(state);
    sim.cursor = sim.base.wave.entries.length;
    sim.base.towers.forEach(tower => { tower.operator = null; });
    sim.spawn(LIZARD_CHARGE.kind, sim.road.length * LIZARD_CHARGE.startFraction, 7);
    return { sim, enemy: sim.enemies[0] };
}
const close = (actual, expected) => assert(Math.abs(actual - expected) < 1e-8, `${actual} != ${expected}`);

test('new snapshots arm one windup and dash, and the saved old night keeps uniform movement', () => {
    const state = night();
    validateState(state);
    assert.equal(state.night.lizardChargeRules, LIZARD_CHARGE.rule);
    const { sim, enemy } = battle(state);
    const beginning = enemy.progress;
    sim.step();
    const { dash, end } = enemy.lizardCharge;
    assert.equal(dash, Math.round(.7 * sim.normalPace / RULE.step));
    assert.equal(end - dash, Math.round(.55 * sim.normalPace / RULE.step));
    const at = enemyPoint(enemy);
    const threat = fieldThreat(sim.road, { enemy, at }, sim.tick - 1, sim.tick - 1, 7);
    for (; sim.tick < end + 2;) {
        const tick = sim.tick;
        sim.step();
        close(enemy.progress, threat.progressAt(tick));
        if (tick < dash) close(enemy.progress, beginning);
    }
    assert.equal(enemy.lizardCharge, 'spent');
    const gate = sim.gate;
    enemy.progress = sim.road.length - enemy.speed * RULE.step / 2;
    sim.step();
    assert.equal(sim.gate, gate - FIXED_ENEMY_MOTION[LIZARD_CHARGE.kind].gate);
    assert.equal(sim.enemies.length, 0);
    assert.equal(sim.outcome, 'WIN');

    delete state.night.lizardChargeRules;
    validateState(state);
    const old = battle(state);
    const progress = old.enemy.progress;
    old.sim.step();
    assert.equal(old.enemy.lizardCharge, undefined);
    close(old.enemy.progress - progress, old.enemy.speed * RULE.step);
});

test('hard control cancels windup and ordinary frost also slows a successful dash', () => {
    const interrupted = battle(night());
    interrupted.sim.step();
    interrupted.enemy.paralyzedUntil = 35;
    interrupted.sim.step();
    assert.equal(interrupted.enemy.lizardCharge, 'spent');
    const still = interrupted.enemy.progress;
    for (; interrupted.sim.tick <= interrupted.enemy.paralyzedUntil;) interrupted.sim.step();
    close(interrupted.enemy.progress - still, interrupted.enemy.speed * RULE.step);

    const { sim, enemy } = battle(night());
    sim.step();
    while (sim.tick < enemy.lizardCharge.dash) sim.step();
    enemy.slow = .5;
    enemy.slowTicks = 5;
    const progress = enemy.progress;
    sim.step();
    close(enemy.progress - progress, enemy.speed * RULE.step * LIZARD_CHARGE.dashSpeedScale * .5);
});
