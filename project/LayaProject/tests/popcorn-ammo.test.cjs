const assert = require('node:assert/strict');
const { test } = require('node:test');
const read = name => require(`${process.env.DAIDAI_TEST_BUILD}/${name}.js`);
const { createGame, applyCommand } = read('game/VillageRules');
const { ownsTowerAmmo } = read('game/GameState');
const { prepareTestOpening } = read('game/TestTools');
const { POPCORN } = read('config/DefenseConfig');
const { RULE } = read('game/GameConfig');
const { POPCORN_AMMO_OFFER } = read('config/ShopConfig');
const { SaveStore } = read('storage/SaveStore');
const { validateState } = read('storage/StateValidation');
const { GameSession } = read('game/GameSession');
const { ammoRemaining } = read('game/AmmoSupply');
const { BattleSimulation } = read('game/BattleSimulation');
const { enemyPoint } = read('game/BattleRoad');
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
    state.ammoLevels.POPCORN = 1;
    state.ammoSupply = { PEA: 0, SLOW: 0, PIERCE: 0, POPCORN: 10 };
    state.towers[0].kind = 'POPCORN';
    applyCommand(state, { type: 'NIGHT' });
    const combat = new DailyTaskCombat(), battle = new BattleSimulation(state, combat);
    battle.road = { ...battle.road, pads: battle.road.pads.map(() => ({ x: 360, y: 470 })) };
    battle.cursor = battle.base.wave.entries.length;
    battle.patrol = null;
    for (const tower of battle.base.towers) Object.assign(tower, battle.base.towers[0]);
    for (const tower of battle.base.towers.slice(1)) tower.operator = null;
    battle.charge.fill(1);
    return { battle, combat };
}

test('legacy stock loads, the first refill unlocks and the two towers write one debit for a paid night', () => {
    const state = createGame(42);
    prepareTestOpening(state);
    state.selectedHeroes = [];
    state.coins = 500;
    state.legacy.lastRationDate = '2026-12-11';
    state.ammoSupply = { PEA: 0, SLOW: 0, PIERCE: 0 };
    validateState(state);
    assert.equal(ammoRemaining(state, 'POPCORN'), 0);
    assert.throws(() => validateState({ ...state, ammoLevels: { ...state.ammoLevels, POPCORN: 1 } }), /爆米花弹场次/);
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
    assert.equal(ownsTowerAmmo(game.state, 'POPCORN'), false);
    game.buyItem(POPCORN_AMMO_OFFER.id);
    assert.equal(game.state.coins, 440);
    assert.equal(game.state.ammoSupply.POPCORN, 10);
    for (const index of [0, 1]) game.command({ type: 'TOWER', index, kind: 'POPCORN' });
    game.command({ type: 'UPGRADE_AMMO', kind: 'POPCORN', level: 1 });
    assert.equal(game.state.ammoLevels.POPCORN, 2);
    game.command({ type: 'NIGHT' });
    const b = game.battle;
    b.patrol = null;
    b.road = { ...b.road, pads: b.road.pads.map(() => ({ x: 360, y: 470 })) };
    b.cursor = b.base.wave.entries.length;
    addEnemy(b, 400);
    game.update(.2);
    assert.equal(game.takeCombatFeedback().filter(event => event.type === 'shot' && event.shot.kind === 'POPCORN').length, 2);
    for (let i = 0; i < 18; i++) game.update(.2);
    const saved = open();
    assert.equal(saved.state.ammoSupply.POPCORN, 9);
    assert.deepEqual(saved.state.night.ammoSpent, ['POPCORN']);
    assert.equal(saved.state.ammoLevels.POPCORN, 2);
    assert.equal(saved.battle.kernels.size, 0);
});

function fire(battle, kind) {
    battle.base.towers[0].kind = kind;
    battle.charge[0] = 1;
    battle.step();
    return battle.feedback.find(e => e.type === 'popcornBurst');
}

test('ordinary kernel pops on the fifth direct hit and selects the nearest three once', () => {
    const { battle } = fixture();
    const main = addEnemy(battle, 430);
    const neighbors = [300, 400, 270, 370, 320].map(y => addEnemy(battle, y));
    battle.step();
    const hit = 10000 - main.hp, first = battle.feedback[0].hurt[0];
    assert.equal(main.popcorn.hits, 0);
    assert.equal(main.popcorn.damage, Math.floor(hit * .6));
    assert.equal(fire(battle, 'ARROW'), undefined);
    assert.equal(main.popcorn.hits, 1);
    assert.equal(first.popcorn.hits, 0);
    assert.equal(fire(battle, 'POPCORN'), undefined);
    assert.equal(main.popcorn.hits, 2);
    assert.equal(fire(battle, 'ARROW'), undefined);
    assert.equal(main.popcorn.hits, 3);
    assert.equal(main.popcorn.until, first.popcorn.until);
    const event = fire(battle, 'POPCORN');
    assert.equal(main.popcorn, undefined);
    assert.deepEqual(event.hurt.map(e => e.seq), [1, 3, 4].map(i => neighbors[i].seq));
    assert.deepEqual(neighbors.map(e => 10000 - e.hp), [0, first.popcorn.damage, 0, first.popcorn.damage, first.popcorn.damage]);
});

test('splash never heats, expired kernels drop and a fresh kernel can hit its host once when alone', () => {
    const { battle } = fixture();
    const main = addEnemy(battle, 430);
    battle.step();
    const neighbor = addEnemy(battle, 440);
    const hp = main.hp;
    fire(battle, 'STONE');
    assert(main.hp < hp);
    assert.equal(main.popcorn.hits, 0);
    const until = main.popcorn.until;
    assert.equal(until, Math.round(POPCORN.seconds * battle.normalPace / RULE.step));
    battle.base.towers[0].operator = null;
    while (battle.tick < until) battle.step();
    assert(main.popcorn);
    battle.step();
    assert.equal(main.popcorn, undefined);
    neighbor.progress -= 200;
    battle.towerHit(main, 20, 1, 0, 'POPCORN');
    battle.towerHit(main, 10, 1, 0, 'PEA');
    battle.towerHit(main, 10, 1, 0, 'PIERCE');
    battle.towerHit(main, 10, 1, 0, 'ARROW');
    battle.towerHit(main, 10, 1, 0, 'POPCORN');
    const before = main.hp;
    battle.burstPopcorn();
    assert.equal(before - main.hp, 12);
    assert.equal(main.popcorn, undefined);
});

test('early knockout bursts, popcorn kills count once and cannot chain, a gate exit never bursts', () => {
    const { battle, combat } = fixture();
    const a = addEnemy(battle, 430), b = addEnemy(battle, 410), c = addEnemy(battle, 265);
    battle.step();
    battle.towerHit(b, 20, 1, 0, 'POPCORN');
    a.hp = b.hp = 1;
    const burst = fire(battle, 'ARROW');
    assert.deepEqual(defeatedEnemies(burst).map(e => e.seq), [b.seq]);
    assert.equal(combat.totalKills, 2);
    assert.equal(c.hp, 10000);
    assert.equal(battle.kernels.size, 0);
    battle.towerHit(c, 20, 1, 0, 'POPCORN');
    c.progress = battle.road.length;
    battle.step();
    assert(!battle.feedback.some(e => e.type === 'popcornBurst'));
    assert.equal(battle.kernels.size, 0);
});

test('display waits for projectile contact and uses the common yellow flash and death timeline only on arrival', () => {
    const { battle } = fixture();
    const e = addEnemy(battle, 430), other = addEnemy(battle, 400, 1);
    const fx = new CombatPresentation(), motion = new ProjectileMotion();
    battle.step();
    fx.sync(battle, battle.feedback);
    motion.update(battle, undefined, battle.road.pads, undefined, fx);
    assert.equal(motion.poses[0].frame, 'fx_tower_popcorn');
    assert.equal(fx.popcornMark(e), undefined);
    fx.impact(battle.feedback[0].shot);
    assert.equal(fx.popcornMark(e).hot, false);
    for (let hit = 2; hit < 5; hit++) {
        assert.equal(fire(battle, 'ARROW'), undefined);
        fx.sync(battle, battle.feedback);
        fx.impact(battle.feedback[0].shot);
        assert(fx.popcornMark(e).hot);
        assert.equal(fx.popcornBursts.length, 0);
    }
    fire(battle,'ARROW');
    fx.sync(battle,battle.feedback);
    fx.advance(1);
    assert(!fx.flashing(other.seq));
    assert.equal(fx.deathPose(other.seq), undefined);
    fx.impact(battle.feedback[0].shot);
    fx.advance(.72);
    assert(fx.flashing(other.seq));
    assert(fx.hitShake(other.seq));
    assert(fx.deathPose(other.seq));
    assert.equal(fx.starfruitImpactAge(other.seq), 0);
    assert.equal(fx.popcornBursts.length, 0);
    fx.sync(null, []);
    assert.equal(fx.deaths.size, 0);
});

test('all towers firing together can pop the kernel, a discarded trigger never strands the final defeat', () => {
    const { battle } = fixture(), fx = new CombatPresentation();
    const main = addEnemy(battle, 430), other = addEnemy(battle, 420, 1);
    for (const tower of battle.base.towers.slice(1, 5)) {
        tower.operator = battle.base.towers[0].operator;
        tower.kind = 'ARROW';
    }
    battle.step();
    const shots = battle.feedback.filter(e => e.type === 'shot');
    assert.equal(shots.length, 5);
    assert.equal(battle.feedback.at(-1).type, 'popcornBurst');
    fx.sync(battle, battle.feedback);
    fx.discard(shots[4].shot);
    fx.advance(.73);
    assert(fx.deathPose(other.seq));
    assert.equal(fx.popcornBursts.length, 0);
    assert.equal(fx.popcornMark(main), undefined);
});

test('a defeated carrier with no targets blooms once, expired or escaped carriers do not', () => {
    const { battle } = fixture();
    const host = addEnemy(battle, 430);
    battle.step();
    host.hp = 1;
    const event = fire(battle,'ARROW');
    assert.deepEqual(event.hurt, []);
    assert.equal(battle.outcome, 'WIN');
    const fx = new CombatPresentation();
    fx.sync(battle, battle.feedback);
    fx.impact(battle.feedback[0].shot);
    fx.advance(.3);
    assert.equal(fx.popcornBursts.length, 0);
    const { battle: next } = fixture();
    const left = addEnemy(next, 430);
    next.step();
    next.feedback = [];
    left.hp = 0;
    left.escaped = true;
    next.burstPopcorn();
    assert(!next.feedback.length && !next.kernels.size);
});
