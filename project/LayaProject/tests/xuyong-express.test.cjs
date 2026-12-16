const { test } = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const load = name => require(path.join(process.env.DAIDAI_TEST_BUILD, name + '.js'));
const { XUYONG_EXPRESS: event } = load('config/XuyongExpressConfig');
const { GameSession } = load('game/GameSession');
const { SaveStore } = load('storage/SaveStore');
const { createGame } = load('game/VillageRules');
const { prepareTestOpening, setTestWave } = load('game/TestTools');
const { XuyongExpressDrops } = load('game/XuyongExpressDrops');
const { appearanceSeed } = load('game/EnemySeed');
const { SeededRandom } = load('game/SeededRandom');

function village(completed, express) {
    const state = createGame(13);
    prepareTestOpening(state);
    setTestWave(state, completed + 1);
    if (express) state.xuyongExpress = express;
    const values = new Map();
    let fail = false;
    const port = {
        read: key => values.get(key) ?? null,
        write: (key, value) => {
            if (fail && key.includes('save.')) throw new Error('storage unavailable');
            values.set(key, value);
        },
        remove: key => values.delete(key)
    };
    const save = new SaveStore(port);
    assert.equal(save.inspect().kind, 'new');
    save.prepare(state);
    save.commit();
    const open = () => {
        const game = new GameSession(new SaveStore(port));
        game.load();
        assert.equal(game.error, '');
        return game;
    };
    return { open, failWrites: value => { fail = value; } };
}

function enterBattle(game) {
    game.command({ type: 'NIGHT' });
    assert(game.battle, game.error);
    return game.battle;
}

function finishWithFinalKill(game, battle) {
    const { rng, run, day } = battle.base;
    const seed = appearanceSeed(event.seedDomain, rng.world, run, day);
    // 用确实会掉餐盒的怪物序号，验证终局那一战斗步的击杀、掉落和保存顺序。
    const seq = Array.from({ length: 1000 }, (_, index) => index).find(index =>
        new SeededRandom(appearanceSeed(event.seedDomain, seed, index)).range(100) < event.killDropPercent);
    assert.notEqual(seq, undefined);
    battle.seq = seq;
    battle.spawn('enemy_raider', 90, 13);
    battle.enemies[0].hp = 1;
    battle.poison = { targets: new Map([[seq, { nextTick: battle.tick, lastTick: battle.tick }]]), extraSeconds: 0 };
    battle.cursor = battle.base.wave.entries.length;
    game.update(.1);
    assert.equal(battle.outcome, 'WIN');
    assert(battle.feedback.some(feedback => feedback.type === 'poison' && feedback.hurt[0].seq === seq));
    assert.equal(battle.expressDrops.drops.size, 1);
}

test('battle snapshots activate only after the current village clears wave 15', () => {
    const { open } = village(event.unlockWaves - 1);
    const game = open();
    const early = enterBattle(game);
    assert.equal(early.expressDrops, undefined);
    early.cursor = early.base.wave.entries.length;
    game.update(.1);
    assert.equal(game.state.completed, event.unlockWaves);
    assert.equal(game.state.population.notice.day, game.state.completed);
    game.dismissLabor(game.state.completed);
    const unlocked = enterBattle(game);
    assert.equal(unlocked.base.night.expressDropRule, event.dropRule);
    assert(unlocked.expressDrops);
});

test('express drops are deterministic, ignore escapes, and never count an enemy twice', () => {
    const game = village(event.unlockWaves).open();
    const battle = enterBattle(game);
    const first = battle.expressDrops, second = new XuyongExpressDrops(battle.base);
    const kind = battle.base.wave.entries[0].kind;
    const hurt = Array.from({ length: 1000 }, (_, seq) => ({ seq, kind, hp: 0, progress: 5 }));
    first.observe([{ type: 'gate', enemy: hurt[0] }]);
    assert.equal(first.drops.size, 0);
    first.observe([{ type: 'heroHit', hurt }]);
    first.observe([{ type: 'heroHit', hurt }]);
    for (const enemy of hurt.slice().reverse()) second.observe([{ type: 'heroHit', hurt: [enemy] }]);
    assert.deepEqual(Array.from(first.drops.keys()).sort(), Array.from(second.drops.keys()).sort());
    assert(first.drops.size > 0);
});

test('the final kill credits its box on victory without any input, including on save retry', () => {
    const { open, failWrites } = village(event.unlockWaves);
    const game = open(), battle = enterBattle(game);
    failWrites(true);
    finishWithFinalKill(game, battle);
    assert.equal(open().state.xuyongExpress, undefined);
    assert.equal(game.saves.pending.state.xuyongExpress.orders, 1);
    failWrites(false);
    game.retry();
    assert.equal(game.presentationBattle, battle);
    game.update(.1);
    assert.equal(open().state.xuyongExpress.orders, 1);
});

test('victory credits all dropped boxes once, in addition to existing orders', () => {
    const { open } = village(event.unlockWaves, { orders: 1, delivered: 3 });
    const game = open(), battle = enterBattle(game);
    for (const seq of [4, 7, 9]) battle.expressDrops.drops.set(seq, { seq, at: { x: 0, y: 0 } });
    battle.cursor = battle.base.wave.entries.length;
    game.update(.1);
    assert.equal(battle.outcome, 'WIN');
    assert.equal(game.state.completed, event.unlockWaves + 1);
    assert.deepEqual(open().state.xuyongExpress, { orders: 4, delivered: 3 });
});

test('retreat, retry of the wave and defeat do not add orders', () => {
    const game = village(event.unlockWaves, { orders: 1, delivered: 0 }).open();
    const first = enterBattle(game);
    first.expressDrops.drops.set(9, { seq: 9, at: { x: 0, y: 0 } });
    game.pause('CHOICE');
    game.abandonNight('RESTART', first);
    assert.notEqual(game.battle, first);
    assert.equal(game.battle.expressDrops.drops.size, 0);
    const second = game.battle;
    second.expressDrops.drops.set(9, { seq: 9, at: { x: 0, y: 0 } });
    game.pause('CHOICE');
    game.abandonNight('VILLAGE', second);
    assert.deepEqual(game.state.xuyongExpress, { orders: 1, delivered: 0 });
    const third = enterBattle(game);
    third.expressDrops.drops.set(10, { seq: 10, at: { x: 0, y: 0 } });
    third.gate = 0;
    game.update(.1);
    assert.equal(game.state.phase, 'GAME_OVER');
    assert.deepEqual(game.state.xuyongExpress, { orders: 1, delivered: 0 });
});

test('five sends debit boxes once, and the bonus card roll survives a failed save', t => {
    const { open, failWrites } = village(event.unlockWaves, { orders: 6, delivered: 0 });
    const game = open(), coins = game.state.coins;
    failWrites(true);
    assert.equal(game.sendExpressOrder(), true);
    assert.equal(open().guides.get('expressSend'), 0);
    failWrites(false);
    game.retry();
    assert.equal(open().guides.get('expressSend'), 1);
    for (let i = 1; i < 5; i++) assert.equal(game.sendExpressOrder(), true);
    assert.equal(game.sendExpressOrder(), false);
    assert.equal(game.state.coins, coins + 5 * event.tipCoins);
    assert.deepEqual(open().state.xuyongExpress, { orders: 1, delivered: 5 });

    const roll = t.mock.method(Math, 'random', () => .49);
    failWrites(true);
    assert.equal(game.claimExpressBonus(), true);
    assert.equal(game.claimExpressBonus(), false);
    assert.equal(open().guides.get('expressClaim'), 0);
    assert.equal(game.saves.pending.state.heroCards.cards[event.bonus.hero], 1);
    failWrites(false);
    game.retry();
    assert.equal(game.claimExpressBonus(), false);
    assert.equal(open().guides.get('expressClaim'), 1);
    assert.equal(roll.mock.calls.length, 1);
    assert.equal(open().state.coins, coins + 5 * event.tipCoins + event.bonusCoins);
    assert.equal(open().state.heroCards.cards[event.bonus.hero], 1);
    assert.deepEqual(open().state.xuyongExpress, { orders: 1, delivered: 0 });
});

test('50 percent cutoff awards only coins and a new village has fresh express progress', t => {
    const { open } = village(event.unlockWaves, { orders: 2, delivered: event.ordersPerBonus });
    const game = open(), coins = game.state.coins;
    t.mock.method(Math, 'random', () => .5);
    assert.equal(game.claimExpressBonus(), true);
    assert.equal(game.state.coins, coins + event.bonusCoins);
    assert.equal(game.state.heroCards.cards[event.bonus.hero], undefined);
    assert.equal(createGame(17).xuyongExpress, undefined);
});
