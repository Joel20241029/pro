const assert = require('node:assert/strict');
const { test } = require('node:test');
const path = require('node:path');
const load = name => require(path.join(process.env.DAIDAI_TEST_BUILD, name));
const { STUMP_BOSS } = load('config/EnemyConfig');
const { RULE } = load('config/RuleConfig');
const { BattleSimulation } = load('game/BattleSimulation');
const { StumpMud } = load('game/StumpMud');
const { createGame, applyCommand } = load('game/VillageRules');
const { setTestWave } = load('game/TestTools');
const { validateState } = load('storage/StateValidation');
const { StumpMudVisuals } = load('view/StumpMudVisuals');
const { LAYOUT } = load('view/config/HudConfig');

function stateAt(day = STUMP_BOSS.debutWave) {
    const state = createGame(130);
    setTestWave(state, day);
    state.wave.affix = 'NONE';
    applyCommand(state, { type: 'NIGHT' });
    validateState(state);
    return state;
}

function bossBattle(state) {
    const battle = new BattleSimulation(state);
    battle.cursor = battle.base.wave.entries.length;
    for (const tower of battle.base.towers) Object.assign(tower, { kind: null, level: 0, operator: null });
    battle.spawn(STUMP_BOSS.kind, 65, 84);
    return battle;
}

function stepTo(battle, tick) {
    while (battle.tick < tick && !battle.outcome) battle.step();
    assert.equal(battle.tick, tick);
}

test('stump rules are frozen only for new matching nights, and casting stops its slower movement', () => {
    const state = stateAt();
    assert.equal(state.night.stumpBossRules, STUMP_BOSS.rule);
    const wrongDay = stateAt(1);
    assert.equal(wrongDay.night.stumpBossRules, undefined);
    wrongDay.night.stumpBossRules = STUMP_BOSS.rule;
    assert.throws(() => validateState(wrongDay), /泥根桩快照无效/);
    const previous = structuredClone(state);
    delete previous.night.stumpBossRules;
    validateState(previous);
    const a = bossBattle(state), b = bossBattle(previous);
    const boss = a.enemies[0];
    const ticks = seconds => Math.round(seconds * a.normalPace / RULE.step);
    assert.equal(boss.speed * a.normalPace, 12);
    assert(b.enemies[0].speed > boss.speed);
    assert.equal(b.enemies[0].maxHp, boss.maxHp);
    assert.equal(a.gateImpact(boss), b.gateImpact(b.enemies[0]));
    const castAt = boss.stump.nextAt;
    assert.equal(b.stumpMud, undefined);
    stepTo(a, castAt);
    assert(boss.progress > 65);
    const beforeCast = boss.progress;
    stepTo(a, ticks(2.4) + 1);
    assert.equal(boss.progress, beforeCast);
    const first = a.stumpMud.at(a.tick - 1);
    assert.equal(first.starts, ticks(2.4));
    assert.equal(first.lands - first.starts, ticks(.35));
    assert.equal(first.expires - first.lands, ticks(3));
    assert.equal(a.stumpMud.at(first.expires), undefined);
    stepTo(a, first.starts + ticks(8) + 1);
    const second = a.stumpMud.at(a.tick - 1);
    assert.equal(second.round, 1);
    assert.equal(second.starts - first.starts, ticks(8));
});

test('hard control pauses the windup and released mud completes without adding a pending enemy', () => {
    const a = bossBattle(stateAt());
    const boss = a.enemies[0];
    stepTo(a, boss.stump.nextAt + 3);
    const before = boss.stump.elapsed;
    const pauseSteps = 14;
    boss.paralyzedUntil = a.tick + pauseSteps;
    stepTo(a, a.tick + pauseSteps);
    assert.equal(boss.stump.elapsed, before);
    assert.equal(a.stumpMud.at(a.tick - 1), undefined);
    const release = Math.round(2.4 * a.normalPace / RULE.step) + pauseSteps;
    stepTo(a, release + 1);
    const air = a.stumpMud.at(release);
    assert(air && release < air.lands);
    assert.equal(a.pendingCount, 0);
    boss.hp = 0;
    a.step();
    assert.equal(a.outcome, 'WIN');
    assert.equal(a.stumpMud.at(release), air);
});

test('the fixed mud layer covers the battlefield and village, lets taps through and fades on the battle clock', () => {
    const before = global.Laya;
    class Sprite {
        children = [];
        addChild(child) { this.children.push(child); return child; }
        pos(x, y) { this.x = x; this.y = y; }
    }
    global.Laya = { Sprite, Rectangle: class { setTo(x, y, width, height) { Object.assign(this,{x,y,width,height}); } } };
    try {
        const art = { ready: () => true, applyFrame: (sprite, frame, width) => Object.assign(sprite,{frame,width}) };
        const visual = new StumpMudVisuals(art);
        const mud = new StumpMud(1);
        const boss = { kind: STUMP_BOSS.kind, seq: 1, stump: mud.bossAt(0), progress: 100 };
        for (let i = 0; i <= 48; i++) mud.step(boss, i, false);
        const splash = mud.at(48);
        const battle = { tick: splash.lands + 1, stumpMud: mud };
        for (const gateY of [450, 730]) {
            const layout = { safeTop: 37, safeBottom: gateY + 440, gateY, resourcesX: 50, rightInset: 16 };
            visual.update(battle, layout);
            assert.equal(visual.node.mouseEnabled, false);
            assert.equal(visual.node.mouseThrough, true);
            assert(visual.node.children.every(child => !child.mouseEnabled));
            assert(visual.node.scrollRect.width < LAYOUT.width);
            assert.equal(visual.node.y, layout.safeTop);
            assert.equal(visual.node.y + visual.node.scrollRect.height, layout.safeBottom);
            assert(visual.node.children.some(child => visual.node.y + child.y > gateY));
            assert(visual.node.visible);
        }
        const layout = { safeTop: 37, safeBottom: 1065, gateY: 625, resourcesX: 50, rightInset: 16 };
        visual.update(battle,layout);
        const old = visual.node.children.map(child => [child.x,child.y,child.alpha]);
        visual.update(battle,layout);
        assert.deepEqual(visual.node.children.map(child => [child.x,child.y,child.alpha]),old);
        battle.tick += 25;
        visual.update(battle,layout);
        assert(visual.node.children.every((child,index) => child.y > old[index][1] && child.alpha < old[index][2]));
        battle.tick = splash.expires + 1;
        visual.update(battle,layout);
        assert.equal(visual.node.visible,false);
        visual.update(null,layout);
        assert.equal(visual.node.visible,false);
    } finally { global.Laya = before; }
});
