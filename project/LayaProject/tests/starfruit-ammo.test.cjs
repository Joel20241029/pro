const assert = require('node:assert/strict');
const { test } = require('node:test');
const read = name => require(`${process.env.DAIDAI_TEST_BUILD}/${name}.js`);
const { createGame, applyCommand } = read('game/VillageRules');
const { ownsTowerAmmo } = read('game/GameState');
const { prepareTestOpening } = read('game/TestTools');
const { STARFRUIT_WHEEL: wheel } = read('config/DefenseConfig');
const { RULE } = read('game/GameConfig');
const { STARFRUIT_AMMO_OFFER } = read('config/ShopConfig');
const { SPLIT_TACTIC, tacticDefinition } = read('config/TacticConfig');
const { SaveStore } = read('storage/SaveStore');
const { validateState } = read('storage/StateValidation');
const { GameSession } = read('game/GameSession');
const { ammoRemaining } = read('game/AmmoSupply');
const { BattleSimulation } = read('game/BattleSimulation');
const { enemyPoint } = read('game/BattleRoad');
const { appearanceSeed } = read('game/EnemySeed');
const { DailyTaskCombat, defeatedEnemies } = read('game/DailyTaskCombat');
const { CombatPresentation } = read('view/CombatPresentation');
const { ProjectileMotion } = read('view/ProjectileMotion');

function addEnemy(battle, y, hp = 10000) {
    battle.spawn('enemy_raider', y - battle.road.progressY(0), 17, 0);
    const enemy = battle.enemies.at(-1);
    Object.assign(enemy, { hp, maxHp: hp, speed: 0 });
    return enemy;
}

function fixture() {
    const state = createGame(42);
    state.ammoLevels.STARFRUIT = 1;
    state.ammoSupply = { PEA: 0, SLOW: 0, PIERCE: 0, STARFRUIT: 10 };
    state.towers[0].kind = 'STARFRUIT';
    applyCommand(state, { type: 'NIGHT' });
    const combat = new DailyTaskCombat(), battle = new BattleSimulation(state, combat);
    battle.road = { ...battle.road, pads: battle.road.pads.map(() => ({ x: 360, y: 470 })) };
    battle.cursor = battle.base.wave.entries.length;
    battle.patrol = null;
    for (const tower of battle.base.towers) Object.assign(tower, battle.base.towers[0]);
    battle.charge.fill(1);
    return { battle, combat };
}

function qualifies(battle, tower, tick, target, world) {
    return appearanceSeed(wheel.seedDomain, world, battle.base.run, battle.base.day, tower, tick, target.seq)
        % wheel.chanceScale < wheel.chance;
}

test('six towers and split keep all direct hits, share two wheels, deal ten independent pulses, and free the slots on time', () => {
    const { battle, combat } = fixture();
    const targets = [addEnemy(battle, 430), addEnemy(battle, 410), addEnemy(battle, 390)];
    const outside = addEnemy(battle, 275);
    const ending = Math.round(wheel.flightSeconds / RULE.step)
        + Math.round(wheel.pulses * wheel.pulseSeconds * battle.normalPace / RULE.step);
    const world = Array.from({ length: 1000 }, (_, i) => i + 1).find(seed =>
        targets.every(target => qualifies(battle, 0, 0, target, seed)) &&
        qualifies(battle, 0, ending, targets[0], seed));
    assert(world);
    battle.base.rng.world = world;
    battle.tactic = tacticDefinition(SPLIT_TACTIC);
    battle.bellTicks = 1;
    battle.step();
    const shots = battle.feedback.filter(event => event.type === 'shot');
    assert.equal(shots.length, 18);
    assert.deepEqual(shots.slice(0, 3).map(event => event.target), targets.map(enemy => enemy.seq));
    assert(shots.every(event => event.hurt.length === 1 && event.hurt[0].seq === event.target));
    const [first, second] = battle.starfruitWheels;
    assert.equal(battle.starfruitWheels.length, 2);
    assert.deepEqual([first.at, second.at], targets.slice(0, 2).map(enemyPoint));
    assert.equal(first.damage, Math.floor((10000 - shots[0].hurt[0].hp) * wheel.damageShare));
    const operator = battle.base.towers[0].operator;
    for (const tower of battle.base.towers) tower.operator = null;
    const before = targets.map(enemy => enemy.hp);
    const beats = [];
    const support = addEnemy(battle, 350, 1);
    const willBeKilled = new Set();
    while (battle.tick <= ending) {
        const tick = battle.tick;
        if (tick === ending) {
            battle.base.towers[0].operator = operator;
            battle.charge[0] = 1;
        }
        battle.step();
        const pulses = battle.feedback.filter(event => event.type === 'starfruitPulse');
        if (pulses.length) {
            assert.equal(pulses.length, 2);
            beats.push(tick);
            for (const event of pulses) for (const dead of defeatedEnemies(event)) willBeKilled.add(dead.seq);
        }
    }
    assert.deepEqual(beats, Array.from({ length: 10 }, (_, i) => first.landed + Math.round((i + 1) * .3 * battle.normalPace / RULE.step)));
    assert.equal((beats.at(-1) - first.landed) * RULE.step / battle.normalPace, 3);
    assert.equal(before[1] - targets[1].hp, 10 * (first.damage + second.damage));
    assert.equal(outside.hp, 10000);
    assert(willBeKilled.has(support.seq));
    assert.equal(combat.totalKills, 1);
    assert.equal(battle.starfruitWheels.length, 1);
    assert.equal(battle.starfruitWheels[0].landed, ending + Math.round(wheel.flightSeconds / RULE.step));
});

test('the projectile reaches the fixed ground point on the landing step and wheel hits use standard flash and defeat', () => {
    const { battle } = fixture();
    const enemy = addEnemy(battle, 425);
    for (const tower of battle.base.towers.slice(1)) tower.operator = null;
    battle.base.rng.world = Array.from({ length: 100 }, (_, i) => i + 1)
        .find(seed => qualifies(battle, 0, 0, enemy, seed));
    battle.step();
    const presentation = new CombatPresentation(), motion = new ProjectileMotion();
    presentation.sync(battle, battle.feedback);
    motion.update(battle, undefined, battle.road.pads, undefined, presentation);
    assert.equal(motion.poses[0].frame, 'fx_tower_starfruit');
    assert.equal(presentation.flashing(enemy.seq), false);
    const [active] = battle.starfruitWheels;
    battle.base.towers[0].operator = null;
    enemy.progress += 10;
    while (battle.tick <= active.landed) battle.step();
    motion.update(battle, undefined, battle.road.pads, undefined, presentation);
    assert.equal(motion.arrivals[0].x, active.at.x);
    assert.equal(motion.arrivals[0].impactFrame, 'fx_impact_arrow_1');
    enemy.hp = 1;
    while (!battle.outcome) battle.step();
    presentation.sync(battle, battle.feedback);
    assert.equal(battle.outcome, 'WIN');
    assert.equal(presentation.starfruitImpactAge(enemy.seq), 0);
    assert(presentation.flashing(enemy.seq));
    assert(presentation.deathPose(enemy.seq));
    presentation.advance(.23);
    assert.equal(presentation.starfruitImpactAge(enemy.seq), undefined);
});

test('legacy stock loads, the first refill unlocks and the two towers write one debit for a paid night', () => {
    const state = createGame(42);
    prepareTestOpening(state);
    state.selectedHeroes = [];
    state.coins = 500;
    state.legacy.lastRationDate = '2026-12-11';
    state.ammoSupply = { PEA: 0, SLOW: 0, PIERCE: 0 };
    validateState(state);
    assert.equal(ammoRemaining(state, 'STARFRUIT'), 0);
    assert.throws(() => validateState({ ...state, ammoLevels: { ...state.ammoLevels, STARFRUIT: 1 } }), /杨桃弹场次/);
    const disk = new Map();
    const port = { read: key => disk.get(key) ?? null, write: (key, value) => disk.set(key, value) };
    const save = new SaveStore(port);
    save.inspect();
    save.prepare(state, 'NORMAL', true);
    save.commit();
    const open = () => {
        const game = new GameSession(new SaveStore(port), () => state.legacy.lastRationDate);
        game.load();
        return game;
    };
    const game = open();
    assert.equal(ownsTowerAmmo(game.state, 'STARFRUIT'), false);
    game.buyItem(STARFRUIT_AMMO_OFFER.id);
    assert.equal(game.state.coins, 428);
    assert.equal(game.state.ammoSupply.STARFRUIT, 10);
    for (const index of [0, 1]) game.command({ type: 'TOWER', index, kind: 'STARFRUIT' });
    game.command({ type: 'UPGRADE_AMMO', kind: 'STARFRUIT', level: 1 });
    assert.equal(game.state.ammoLevels.STARFRUIT, 2);
    game.command({ type: 'NIGHT' });
    const b = game.battle;
    b.patrol = null;
    b.road = { ...b.road, pads: b.road.pads.map(() => ({ x: 360, y: 470 })) };
    b.cursor = b.base.wave.entries.length;
    addEnemy(b, 400);
    game.update(.2);
    assert.equal(game.takeCombatFeedback().filter(event => event.type === 'shot' && event.shot.kind === 'STARFRUIT').length, 2);
    for (let i = 0; i < 18; i++) game.update(.2);
    const saved = open();
    assert.equal(saved.state.ammoSupply.STARFRUIT, 9);
    assert.deepEqual(saved.state.night.ammoSpent, ['STARFRUIT']);
    assert.equal(saved.state.ammoLevels.STARFRUIT, 2);
    assert.equal(saved.battle.starfruitWheels.length, 0);
});
