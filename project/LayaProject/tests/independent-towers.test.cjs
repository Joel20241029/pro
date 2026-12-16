const { test } = require('node:test');
const assert = require('node:assert/strict');
const read = name => require(process.env.DAIDAI_TEST_BUILD + '/' + name + '.js');
const { createGame, applyCommand } = read('game/VillageRules');
const { prepareTestOpening } = read('game/TestTools');
const { towerStats } = read('game/TowerStats');
const { TOWER_BUILD_COINS, STRAIGHT_NIGHT, TOWER_AMMO_HIT_BONUS } = read('config/DefenseConfig');
const { BattleSimulation } = read('game/BattleSimulation');
const { validateCurrentSave } = read('storage/StateValidation');
const { SaveStore } = read('storage/SaveStore');

function childVillage(seed = 81) {
    const s = createGame(seed);
    prepareTestOpening(s);
    s.population.ages.fill(0);
    s.population.ages[0] = 2;
    s.coins = 1000;
    return s;
}

test('with children alone all six pads can build, swap and upgrade without changing the population', () => {
    const s = childVillage(), population = structuredClone(s.population);
    assert.deepEqual(s.towers.slice(0, 2), [{ kind: 'ARROW', level: 1 }, { kind: 'STONE', level: 1 }]);
    assert.equal(s.towers.length, 6);
    for (let index = 2; index < s.towers.length; index++) {
        const coins = s.coins;
        assert.deepEqual(s.towers[index], { kind: null, level: 0 });
        applyCommand(s, { type: 'TOWER', index, kind: 'ARROW' });
        assert.deepEqual(s.towers[index], { kind: 'ARROW', level: 1 });
        assert.equal(s.coins, coins - TOWER_BUILD_COINS);
        applyCommand(s, { type: 'UPGRADE', index });
        assert.deepEqual(s.towers[index], { kind: 'ARROW', level: 2 });
        const left = s.coins;
        applyCommand(s, { type: 'TOWER', index, kind: 'STONE' });
        assert.deepEqual(s.towers[index], { kind: 'STONE', level: 2 });
        assert.equal(s.coins, left);
    }
    assert.deepEqual(s.population, population);
    validateCurrentSave(s);
});

test('the two starter bonuses are part of ammo stats, applied before flat damage and shared by new towers', () => {
    const s = childVillage();
    applyCommand(s, { type: 'TOWER', index: 2, kind: 'ARROW' });
    applyCommand(s, { type: 'UPGRADE_AMMO', kind: 'STONE', level: 1 });
    const cherry = towerStats(s, 'ARROW', 1), walnut = towerStats(s, 'STONE', 1);
    assert.equal(cherry.interval, .75 / 1.32 / STRAIGHT_NIGHT.towerFireRate);
    assert.equal(cherry.damage, 13 * STRAIGHT_NIGHT.towerDamage + TOWER_AMMO_HIT_BONUS.damage.ARROW);
    assert.equal(walnut.damage, 24 * 1.40 * 1.10 * STRAIGHT_NIGHT.towerDamage + TOWER_AMMO_HIT_BONUS.damage.STONE);
    assert.equal(towerStats(s, 'SLOW', 1).damage, 6 * STRAIGHT_NIGHT.towerDamage + TOWER_AMMO_HIT_BONUS.damage.SLOW);
    applyCommand(s, { type: 'NIGHT' });
    const { base } = new BattleSimulation(s);
    assert.deepEqual(towerStats(base, base.towers[2].kind, base.towers[2].level), cherry);
    assert.deepEqual(towerStats(base, 'STONE', 1), walnut);
});

test('cold replay and replacing every working adult with children leave first-night shots and outcome intact', () => {
    const day = createGame(81);
    prepareTestOpening(day);
    const empty = childVillage();
    empty.coins = day.coins;
    for (const s of [day, empty]) applyCommand(s, { type: 'NIGHT' });
    const data = new Map(), port = { read: k => data.get(k) ?? null, write: (k,v) => data.set(k,v) };
    const store = new SaveStore(port);
    store.inspect(); store.prepare(empty); store.commit();
    const cold = new SaveStore(port).inspect().state;
    assert.deepEqual(cold.towers, day.towers);
    const replay = state => {
        const b = new BattleSimulation(state), shots = [];
        while (!b.outcome && b.tick < 10000) {
            b.step();
            for (const e of b.feedback) if (e.type === 'shot') shots.push([e.shot.tower, e.shot.tick, e.target]);
            b.feedback.length = 0;
        }
        assert(b.outcome);
        assert.deepEqual([...new Set(shots.map(s => s[0]))].sort(), [0,1]);
        return { gate: b.gate, outcome: b.outcome, shots };
    };
    assert.deepEqual(replay(day), replay(cold));
});

test('the built tower panel offers ammo and upgrade controls and the empty pad offers construction', () => {
    class Sprite {
        pos() { return this; }
        size(width, height) { Object.assign(this, { width, height }); return this; }
        addChild(n) { return n; }
    }
    global.Laya = { Sprite, Text: { SHRINK: 'shrink' }, OpenDataContextView: class {}, Texture2D: class {} };
    const { drawBuildingPanel } = read('view/panels/BuildingPanels');
    const state = childVillage();
    const game = { state, battle: null, pauses: new Set(), saves: { pending: false }, dailyRationDate: null };
    const buttons = [], view = {
        art: { panel() {} }, game, modal() { return new Sprite(); },
        ui: {
            image() {}, coinCost() {}, cellActionBadge() {}, actionBadge() {}, label() { return {}; },
            centerButton(parent, text) { buttons.push(text); },
            button(parent, text) { buttons.push(text); }
        }
    };
    drawBuildingPanel(view, state, { type: 'tower', index: 0 }, 1000);
    assert.deepEqual(buttons, ['换弹', '升级塔身']);
    buttons.length = 0;
    drawBuildingPanel(view, state, { type: 'tower', index: 2 }, 1000);
    assert.deepEqual(buttons, ['建造石炮塔']);
});
