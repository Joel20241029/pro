const assert = require('node:assert/strict');
const { test } = require('node:test');
const path = require('node:path');
const read = file => require(path.join(process.env.DAIDAI_TEST_BUILD, file));
const { TRACTOR_BOSS: TRACTOR, enemyPreview } = read('config/EnemyConfig');
const { RULE } = read('config/RuleConfig');
const { BattleSimulation } = read('game/BattleSimulation');
const { createGame, applyCommand } = read('game/VillageRules');
const { prepareBossTrial, setTestWave } = read('game/TestTools');
const { validateState } = read('storage/StateValidation');
const { towerStats } = read('game/TowerStats');
const { tractorActionPose } = read('view/TractorVisuals');
const layouts = require('../../../res/native/enemies.json').definitions;
const { ENEMY_LOOKS } = read('view/config/EnemyVisualConfig');

function start(seed, protectedGate = false) {
    const state = createGame(seed);
    prepareBossTrial(state, TRACTOR.kind);
    state.selectedHeroes = [];
    applyCommand(state, { type: 'NIGHT' });
    validateState(state);
    const battle = new BattleSimulation(state, undefined, protectedGate);
    battle.step();
    return { state, battle, boss: battle.enemies[0] };
}

function reach(battle, predicate, limit = 900) {
    const until = battle.tick + limit;
    while (!predicate() && !battle.outcome && battle.tick < until) battle.step();
    assert(predicate(), `expected event by ${until}`);
}

function firstEffect(battle) {
    reach(battle, () => battle.tractorRumble.at(battle.tick - 1));
    return battle.tractorRumble.at(battle.tick - 1);
}

function gateSeed() {
    for (let seed = 1; seed < 30; seed++) {
        const trial = start(seed);
        const effect = firstEffect(trial.battle);
        if (effect.withheld) return [seed, trial, effect];
    }
    assert.fail('no deterministic gate roll');
}

test('new wave 48 preserves old stats and existing nights preserve old art and behavior', () => {
    const { state, battle, boss } = start(31);
    assert.equal(state.night.tractorBossRules, TRACTOR.rule);
    assert(Math.abs(boss.speed * battle.normalPace - TRACTOR.walkSpeed) < 1e-9);
    const legacy = structuredClone(state);
    delete legacy.night.tractorBossRules;
    validateState(legacy);
    const old = new BattleSimulation(legacy);
    old.step();
    const [tusk] = old.enemies;
    assert.equal(old.tractorRumble, undefined);
    assert.equal(tractorActionPose(tusk), undefined);
    assert.equal(tractorActionPose(boss).art, TRACTOR.art);
    assert.equal(boss.maxHp, tusk.maxHp);
    assert.equal(battle.gateImpact(boss), old.gateImpact(tusk));
    assert.equal(enemyPreview(TRACTOR.kind, false, true).name, '突突老田');
    assert.equal(enemyPreview(TRACTOR.kind, true, false).art, TRACTOR.art);
    assert.equal(enemyPreview(TRACTOR.kind, true, false).name, '突突老田');
    assert.equal(enemyPreview(TRACTOR.kind, true, false).brief, '厚血重撞');
    const wrong = createGame(31);
    setTestWave(wrong, 36);
    applyCommand(wrong, { type: 'NIGHT' });
    wrong.night.tractorBossRules = TRACTOR.rule;
    assert.throws(() => validateState(wrong), /突突老田快照无效/);
});

test('the cast holds travelled tire phase and hard control delays the release', () => {
    const { battle, boss } = start(2);
    const layout = layouts[TRACTOR.art];
    const stride = layout.stride * ENEMY_LOOKS[TRACTOR.art].size / layout.canvas;
    const frame = () => Math.floor(boss.walkDistance * layout.frames.length / stride) % layout.frames.length;
    const before = frame();
    reach(battle, () => frame() !== before);
    reach(battle, () => boss.tractor.elapsed !== undefined);
    const parked = frame(), distance = boss.walkDistance, elapsed = boss.tractor.elapsed;
    boss.paralyzedUntil = battle.tick + 23;
    for (let i = 0; i < 19; i++) battle.step();
    assert.equal(boss.tractor.elapsed, elapsed);
    assert.equal(boss.walkDistance, distance);
    const pulse = firstEffect(battle);
    assert.equal(frame(), parked);
    assert.equal(boss.walkDistance, distance);
    assert.equal(pulse.end - pulse.start, Math.round(TRACTOR.duration * battle.normalPace / RULE.step));
    reach(battle, () => frame() !== parked);
});

test('temporary gate deduction expires without restoring real hits or writing temporary damage', () => {
    const [, { battle }, effect] = gateSeed();
    const raw = battle.gate;
    assert.equal(effect.withheld, Math.floor(raw * TRACTOR.gateWithhold / 100));
    assert.equal(battle.effectiveGate, raw - effect.withheld);
    battle.spawn('enemy_raider', battle.road.length, 21);
    const hit = battle.enemies.at(-1);
    const cost = battle.gateImpact(hit);
    battle.step();
    assert.equal(battle.gate, raw - cost);
    assert.equal(battle.effectiveGate, raw - cost - effect.withheld);
    reach(battle, () => battle.tick > effect.end);
    assert.equal(battle.effectiveGate, raw - cost);
    assert.equal(battle.gate, raw - cost);
});

test('gate invulnerability blocks the deduction without suppressing the tractor cast', () => {
    const [seed] = gateSeed();
    const { battle } = start(seed, true);
    const raw = battle.gate, effect = firstEffect(battle);
    assert.equal(effect.withheld, 0);
    assert.equal(battle.effectiveGate, raw);
    assert(battle.tractorRumble.at(battle.tick - 1));
});

test('the effective gate can fall to an actual collision during the deduction', () => {
    const [, { battle }, effect] = gateSeed();
    battle.spawn('enemy_raider', battle.road.length, 8);
    const hit = battle.enemies.at(-1);
    battle.gate = effect.withheld + battle.gateImpact(hit);
    battle.step();
    assert.equal(battle.outcome, 'LOSE');
    assert.equal(battle.gate, 0);
});

for (const kind of ['ARROW', 'STONE', 'SLOW']) {
    test(`${kind} volleys lose damage during the rumble without losing the volley`, () => {
        function compare(active) {
            const { battle, boss } = start(2);
            const effect = firstEffect(battle);
            const index = battle.base.towers.findIndex(t => t.kind && t.operator);
            assert(index >= 0);
            battle.base.towers.forEach((tower, i) => {
                if (i === index) { tower.kind = kind; tower.level = 7; }
                else tower.operator = null;
            });
            const pad = battle.road.pads[index];
            const progress = Array.from({ length: Math.floor(battle.road.length) }, (_, step) => step)
                .find(step => battle.road.progressY(step) >= pad.y);
            assert(progress > 0);
            boss.progress = progress;
            boss.speed = 0;
            boss.hp = boss.maxHp;
            battle.tick = active ? effect.start + 1 : effect.end;
            battle.charge[index] = 1;
            const shots = battle.volleys;
            const operator = battle.base.people.find(p => p.id === battle.base.towers[index].operator);
            const baseDamage = towerStats(battle.base, kind, 7, operator).damage;
            battle.step();
            return { damage: boss.maxHp - boss.hp, baseDamage, volleys: battle.volleys - shots,
                slow: boss.slow, slowTicks: boss.slowTicks };
        }
        const normal = compare(false), reduced = compare(true);
        assert.equal(normal.volleys, 1);
        assert.equal(reduced.volleys, normal.volleys);
        assert(normal.damage > 1);
        assert.equal(normal.damage, Math.floor(normal.baseDamage));
        assert.equal(reduced.damage, Math.floor(normal.baseDamage * .75));
        assert.equal(reduced.slow, normal.slow);
        assert.equal(reduced.slowTicks, normal.slowTicks);
    });
}
