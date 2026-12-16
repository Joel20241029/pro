const assert = require('node:assert/strict');
const { test } = require('node:test');
const path = require('node:path');
const read = file => require(path.join(process.env.DAIDAI_TEST_BUILD, file));
const { FLOATFACE_BOSS: FACE, enemyPreview } = read('config/EnemyConfig');
const { HERO } = read('config/HeroConfig');
const { ZHOUBO } = read('config/ZhouboHeroConfig');
const { BattleSimulation, enemyDisruptsTower } = read('game/BattleSimulation');
const { enemyPoint } = read('game/BattleRoad');
const { createGame, applyCommand } = read('game/VillageRules');
const { prepareBossTrial, setTestWave, grantTestHero } = read('game/TestTools');
const { validateState } = read('storage/StateValidation');

function setup(seed, id = HERO.actorId) {
    const state = createGame(seed);
    prepareBossTrial(state, FACE.kind);
    if (id) {
        grantTestHero(state, id);
        applyCommand(state, { type: 'SET_HERO_TEAM', ids: [id] });
    } else state.selectedHeroes = [];
    applyCommand(state, { type: 'NIGHT' });
    validateState(state);
    const battle = new BattleSimulation(state, undefined, true);
    battle.step();
    return { state, battle, boss: battle.enemies[0] };
}

function until(battle, condition, duration = 2200) {
    const max = battle.tick + duration;
    while (!condition() && !battle.outcome && battle.tick < max) battle.step();
    assert(condition(), `expected the event by tick ${max}, outcome=${battle.outcome}`);
}

function withDestination(home, id = HERO.actorId) {
    for (let seed = 1; seed < 24; seed++) {
        const trial = setup(seed, id);
        until(trial.battle, () => !!trial.battle.floatfaceShift.effect);
        if (trial.battle.floatfaceShift.effect.home === home) return trial;
    }
    assert.fail('no matching deterministic seed');
}

test('the new snapshot retains old stats but only the old shaman suppresses tower speed', () => {
    const { state, battle, boss } = setup(31);
    assert.equal(state.night.floatfaceBossRules, FACE.rule);
    assert(boss.floatface);
    assert(Math.abs(boss.speed * battle.normalPace - FACE.walkSpeed) < 1e-9);
    const old = structuredClone(state);
    delete old.night.floatfaceBossRules;
    validateState(old);
    const legacy = new BattleSimulation(old);
    legacy.step();
    const [shaman] = legacy.enemies;
    assert.equal(legacy.floatfaceShift, undefined);
    assert.equal(boss.maxHp, shaman.maxHp);
    assert.equal(battle.gateImpact(boss), legacy.gateImpact(shaman));
    assert(enemyDisruptsTower(shaman, enemyPoint(shaman)));
    assert.equal(enemyDisruptsTower(boss, enemyPoint(boss)), false);
    assert.equal(enemyPreview(FACE.kind, false).art, FACE.art);
    assert.equal(enemyPreview(FACE.kind, false).name, '歪门脸');
    assert.equal(enemyPreview(FACE.kind, false).brief, '扰乱攻速');
    assert.equal(enemyPreview(FACE.kind, true).name, '歪门脸');
    const wrong = createGame(31);
    setTestWave(wrong, 48);
    applyCommand(wrong, { type: 'NIGHT' });
    wrong.night.floatfaceBossRules = FACE.rule;
    assert.throws(() => validateState(wrong), /歪门脸快照无效/);
});

test('hard control freezes the windup and a released field shift survives the boss', () => {
    const { battle, boss } = withDestination(false);
    const fx = battle.floatfaceShift.effect;
    assert.equal(fx.hero, HERO.actorId);
    assert(battle.road.onBattleRoad(fx.target));
    assert(Math.hypot(fx.origin.x - fx.target.x, fx.origin.y - fx.target.y) >= FACE.shiftDistance);
    const already = new BattleSimulation(battle.base, undefined, true);
    until(already, () => already.floatfaceShift.marked === HERO.actorId);
    const target = already.enemies[0];
    const elapsed = target.floatface.elapsed, progress = target.progress;
    target.paralyzedUntil = already.tick + 17;
    for (let i = 0; i < 15; i++) already.step();
    assert.equal(target.floatface.elapsed, elapsed);
    assert.equal(target.progress, progress);
    assert.equal(already.floatfaceShift.effect, undefined);
    until(already, () => !!already.floatfaceShift.effect);
    assert.deepEqual(already.floatfaceShift.effect.target, fx.target);
    boss.hp = 0;
    until(battle, () => battle.tick > fx.land);
    assert(battle.deployedHeroes.includes(fx.hero));
    assert(Math.hypot(battle.hero.position.x - fx.target.x, battle.hero.position.y - fx.target.y) < 6);
});

for (const id of [HERO.actorId, ZHOUBO.actorId]) {
    test(`${id} reappears only outside the gate after the home teleport`, () => {
        const { battle } = withDestination(true, id);
        const effect = battle.floatfaceShift.effect;
        assert.equal(effect.target.y, HERO.gateY + FACE.homeDepth);
        until(battle, () => battle.tick > effect.land);
        assert(battle.scheduler.returningFromTeleport(id));
        assert.equal(battle.deployedHeroes.includes(id), false);
        const actor = id === HERO.actorId ? battle.hero : battle.zhoubo;
        assert(actor.position.y > HERO.gateY);
        const y = actor.position.y;
        for (let i = 0; i < 4; i++) battle.step();
        assert(actor.position.y < y);
        const { heroGateOpacity } = read('view/HeroWorldAppearance');
        const screen = { battlePerspective: true };
        until(battle, () => {
            if (actor.position.y <= battle.road.endY) return true;
            assert.equal(heroGateOpacity(screen, actor.position), 0);
            assert(battle.scheduler.returningFromTeleport(id));
            return false;
        });
        assert.equal(heroGateOpacity(screen, actor.position), 1);
        until(battle, () => battle.deployedHeroes.includes(id));
        assert.equal(battle.scheduler.returningFromTeleport(id), false);
        assert(actor.position.y <= battle.road.endY);
    });
}

test('no deployed heroes means the boss keeps floating and never starts a cast', () => {
    const { battle, boss } = setup(7, null);
    for (let i = 0; i < 480; i++) battle.step();
    assert(boss.progress > 0);
    assert.equal(battle.floatfaceShift.marked, undefined);
    assert.equal(battle.floatfaceShift.effect, undefined);
});
