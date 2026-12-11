const assert = require('node:assert/strict');
const { test } = require('node:test');
const read = name => require(`${process.env.DAIDAI_TEST_BUILD}/${name}.js`);
const { createGame, applyCommand } = read('game/VillageRules');
const { ammoRemaining } = read('game/AmmoSupply');
const { GameSession } = read('game/GameSession');
const { SaveStore } = read('storage/SaveStore');
const { validateState } = read('storage/StateValidation');
const { prepareTestOpening } = read('game/TestTools');

function village(kinds = ['PEA', 'PEA'], supply = { PEA: 3, SLOW: 0, PIERCE: 0 }) {
    const state = createGame(42);
    prepareTestOpening(state);
    state.selectedHeroes = [];
    state.coins = 500;
    state.legacy.lastRationDate = '2026-12-10';
    state.ammoLevels.PEA = 3;
    state.ammoSupply = supply;
    if (kinds.includes('SLOW')) state.iceAmmoUnlocked = true;
    for (const [i, kind] of kinds.entries()) state.towers[i].kind = kind;
    return state;
}

function session(state) {
    const values = new Map();
    let fail = false, writes = 0;
    const port = {
        read: key => values.get(key) ?? null,
        write(key, value) {
            if (fail) throw Error('测试中断写入');
            values.set(key, value);
            if (key.startsWith('daidai_village.save.')) writes++;
        }
    };
    const store = new SaveStore(port);
    store.inspect();
    store.prepare(state, 'NORMAL', true);
    store.commit();
    const open = () => {
        const game = new GameSession(new SaveStore(port), () => state.legacy.lastRationDate);
        game.load();
        return game;
    };
    return { game: open(), open, failWrites: value => { fail = value; }, writes: () => writes };
}

function target(battle, hp = 10000) {
    battle.patrol = null;
    battle.enemies.length = 0;
    battle.cursor = battle.base.wave.entries.length;
    const pads = battle.road.pads.slice(0, 2);
    const distance = progress => {
        const point = battle.road.pointAt(progress);
        return Math.max(...pads.map(pad => Math.hypot(pad.x - point.x, pad.y - point.y)));
    };
    let closest = 0;
    for (let progress = 5; progress < battle.road.length; progress += 5)
        if (distance(progress) < distance(closest)) closest = progress;
    battle.spawn('enemy_raider', closest, 17, 0);
    Object.assign(battle.enemies[0], { hp, maxHp: hp, speed: 0 });
}

const shots = game => game.takeCombatFeedback().filter(event => event.type === 'shot').map(event => event.shot);
const leave = (game, destination = 'VILLAGE') => {
    game.pause('CHOICE');
    game.abandonNight(destination);
};

test('fixed per-projectile damage applies to previews and new fights, and old fights retain their damage on restart', () => {
    const { towerStats } = read('game/TowerStats');
    const { TOWER_AMMO_HIT_BONUS } = read('config/DefenseConfig');
    const state = village();
    Object.assign(state.ammoLevels, { SLOW: 1, PIERCE: 1 });
    const bonuses = { ARROW: 1, STONE: 2, SLOW: 1, PIERCE: 2, PEA: 1 };
    const damage = s => Object.keys(bonuses).map(kind => towerStats(s, kind, 3, s.people[0]).damage);
    const preview = damage(state);
    applyCommand(state, { type: 'NIGHT' });
    assert.equal(state.night.ammoHitBonusRules, TOWER_AMMO_HIT_BONUS.rule);
    assert.deepEqual(damage(state), preview);
    delete state.night.ammoHitBonusRules;
    const old = damage(state);
    assert.deepEqual(preview.map((d, i) => d - old[i]), Object.values(bonuses));
    const { game, open } = session(state);
    leave(game, 'RESTART');
    assert.equal(open().state.night.ammoHitBonusRules, undefined);
    assert.deepEqual(damage(game.battle.base), old);
    leave(game);
    game.command({ type: 'NIGHT' });
    assert.equal(open().state.night.ammoHitBonusRules, TOWER_AMMO_HIT_BONUS.rule);
    assert.deepEqual(damage(game.battle.base), preview);
});

test('two towers firing the same paid ammo share a single debit for the entire fight', () => {
    const { game, open } = session(village());
    game.command({ type: 'NIGHT' });
    assert.deepEqual(game.state.night.ammoSpent, []);
    assert.equal(ammoRemaining(game.state, 'PEA'), 3);
    const battle = game.battle;
    target(battle);
    game.update(.2);
    assert.deepEqual(shots(game).map(shot => shot.tower), [0, 1]);
    assert.equal(game.battle, battle);
    assert.deepEqual(game.state.night.ammoSpent, ['PEA']);
    assert.equal(ammoRemaining(open().state, 'PEA'), 2);
    for (let i = 0; i < 10; i++) game.update(.2);
    assert(shots(game).length > 0);
    assert.equal(ammoRemaining(game.state, 'PEA'), 2);
});

test('distinct first shots save together and a failed write retries the same candidate', () => {
    const f = session(village(['PEA', 'SLOW'], { PEA: 2, SLOW: 4, PIERCE: 0 }));
    const { game } = f;
    game.command({ type: 'NIGHT' });
    const battle = game.battle;
    target(battle);
    f.failWrites(true);
    game.update(.2);
    assert(game.pauses.has('SAVE_PENDING'));
    assert.deepEqual(shots(game).map(shot => shot.kind), ['PEA', 'SLOW']);
    assert.deepEqual(game.state.night.ammoSpent, []);
    assert.deepEqual(game.saves.pending.state.ammoSupply, { PEA: 1, SLOW: 3, PIERCE: 0 });
    const tick = battle.tick;
    game.update(.2);
    assert.equal(battle.tick, tick);
    assert.deepEqual(f.open().state.ammoSupply, { PEA: 2, SLOW: 4, PIERCE: 0 });
    f.failWrites(false);
    game.retry();
    assert.equal(game.battle, battle);
    assert.deepEqual(game.state.night.ammoSpent, ['PEA', 'SLOW']);
    assert.deepEqual(f.open().state.ammoSupply, { PEA: 1, SLOW: 3, PIERCE: 0 });
});

test('last use survives cold resume and restart, and a new fight needs explicit cherry fallback', () => {
    const f = session(village(undefined, { PEA: 1, SLOW: 0, PIERCE: 0 }));
    f.game.command({ type: 'NIGHT' });
    target(f.game.battle);
    f.game.update(.2);
    assert.equal(ammoRemaining(f.game.state, 'PEA'), 0);
    const game = f.open();
    assert.deepEqual(game.battle.base.towers.slice(0, 2).map(tower => tower.kind), ['PEA', 'PEA']);
    leave(game, 'RESTART');
    target(game.battle);
    game.update(.2);
    assert(shots(game).some(shot => shot.kind === 'PEA'));
    assert.equal(ammoRemaining(game.state, 'PEA'), 0);
    leave(game);
    assert.equal(game.state.phase, 'DAY');
    game.command({ type: 'NIGHT' });
    assert.equal(game.state.phase, 'DAY');
    assert.match(game.error, /确认本场用樱桃弹/);
    game.command({ type: 'NIGHT', useCherryForEmpty: true });
    assert.deepEqual(game.battle.base.towers.slice(0, 2).map(tower => tower.kind), ['ARROW', 'ARROW']);
    assert.equal(game.state.towers[0].kind, 'PEA');
    leave(game);
    game.buyItem('pea_ammo');
    assert.equal(game.state.coins, 464);
    assert.equal(game.state.ammoLevels.PEA, 3);
    assert.equal(ammoRemaining(game.state, 'PEA'), 10);
    assert(game.takePurchaseFeedback());
    game.buyItem('pea_ammo');
    assert.equal(game.state.coins, 464);
    game.command({ type: 'NIGHT' });
    assert.equal(game.battle.base.towers[0].kind, 'PEA');
});

test('a battle without a paid shot keeps stock and a terminal first shot saves stock with settlement', () => {
    const f = session(village(['PEA', 'STONE'], { PEA: 1, SLOW: 0, PIERCE: 0 }));
    const { game } = f;
    game.command({ type: 'NIGHT' });
    leave(game);
    assert.equal(ammoRemaining(game.state, 'PEA'), 1);
    game.command({ type: 'NIGHT' });
    target(game.battle, 1);
    const before = f.writes();
    game.update(.2);
    assert.equal(game.presentationBattle.outcome, 'WIN');
    assert.equal(ammoRemaining(f.open().state, 'PEA'), 0);
    assert.equal(f.writes() - before, game.state.phase === 'DAY' ? 2 : 1);
    assert.equal(game.state.towers[0].kind, 'PEA');
});

test('only owned legacy ammo receives stock, and the saved legacy night completes before deductions start', () => {
    const state = village(['PEA', 'SLOW']);
    delete state.ammoSupply;
    applyCommand(state, { type: 'NIGHT' });
    delete state.ammoSupply;
    delete state.night.ammoSpent;
    const f = session(state), { game } = f;
    target(game.battle);
    game.update(.2);
    assert.deepEqual([...new Set(shots(game).map(shot => shot.kind))], ['PEA', 'SLOW']);
    assert.equal(game.state.ammoSupply, undefined);
    leave(game, 'RESTART');
    assert.equal(game.state.night.ammoSpent, undefined);
    leave(game);
    assert.equal(ammoRemaining(game.state, 'PEA'), 20);
    assert.equal(ammoRemaining(game.state, 'SLOW'), 20);
    assert.equal(ammoRemaining(game.state, 'PIERCE'), 0);
    game.command({ type: 'NIGHT' });
    target(game.battle);
    game.update(.2);
    assert.deepEqual(f.open().state.ammoSupply, { PEA: 19, SLOW: 19, PIERCE: 0 });
});

test('invalid counters and spent markers fail save validation', () => {
    assert.throws(() => validateState(village(undefined, { PEA: -1, SLOW: 0, PIERCE: 0 })), /弹药场次无效/);
    assert.throws(() => validateState(village(undefined, { PEA: 3, SLOW: 1, PIERCE: 0 })), /弹药场次无效/);
    const state = village();
    applyCommand(state, { type: 'NIGHT' });
    state.night.ammoSpent = ['PEA', 'PEA'];
    assert.throws(() => validateState(state), /本场弹药扣次无效/);
});
