const { test } = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const read = name => require(path.join(process.env.DAIDAI_TEST_BUILD, name));
const { BATTLE_LOOT, BATTLE_LOOT_V1, battleLootItem } = read('config/BattleLootConfig');
const { BattleLoot } = read('game/BattleLoot');
const { GameSession } = read('game/GameSession');
const { createGame, applyCommand } = read('game/VillageRules');
const { setTestWave } = read('game/TestTools');
const { SaveStore } = read('storage/SaveStore');
const { validateState, validateCurrentSave } = read('storage/StateValidation');

const dead = seq => ({ seq, hp: 0, kind: 'enemy_raider', progress: 180, appearanceSeed: 0 });
const kills = (first, last) => ({ type: 'poison', hurt: Array.from({ length: last - first + 1 }, (_, i) => dead(first + i)) });
const quantity = inventory => Object.values(inventory || {}).reduce((sum, count) => sum + count, 0);

function session(seed = 7) {
    const values = new Map();
    const port = { read: key => values.get(key) ?? null, write: (key, value) => values.set(key, value), remove: key => values.delete(key) };
    const game = new GameSession(new SaveStore(port));
    game.load(); game.submit(createGame(seed), false, 'CLEAN_START'); game.pauses.clear();
    return { game, port };
}

test('a V1 fight keeps its original drop milestones', () => {
    const s = createGame(7), loot = new BattleLoot(s, BATTLE_LOOT_V1.rule), replay = new BattleLoot(s, BATTLE_LOOT_V1.rule);
    const before = JSON.stringify(s);
    const gates = Array.from({ length: 20 }, (_, i) => ({ type: 'gate', enemy: dead(200 + i) }));
    loot.observe([...gates, kills(1, 11), kills(1, 11)]);
    assert.equal(loot.drops.length, 0);
    loot.observe([{ type: 'blast', hurt: [dead(12)] }]);
    assert.equal(loot.drops.length, 1);
    loot.observe([{ type: 'poison', hurt: kills(13, 28).hurt }]);
    assert.equal(loot.drops.length, 2);
    loot.observe([kills(29, 105)]);
    replay.observe([kills(1, 105)]);
    assert.deepEqual(loot.drops, replay.drops);
    assert(loot.drops.length <= 3);
    assert(loot.drops.every(drop => battleLootItem(drop.id).name.includes('的') && Number.isFinite(drop.at.y)));
    assert.equal(JSON.stringify(s), before);
    setTestWave(s, 11);
    const late = new BattleLoot(s, BATTLE_LOOT_V1.rule);
    late.observe([kills(1, 15)]);
    assert.equal(late.drops.length, 0);
    late.observe([kills(16, 500)]);
    assert.equal(late.drops.length, 2);
});

test('new fights roll on real distinct kills with no cap and replay the same drops regardless of batching', () => {
    const s = createGame(7);
    const loot = new BattleLoot(s, BATTLE_LOOT.rule), replay = new BattleLoot(s, BATTLE_LOOT.rule);
    const before = structuredClone(s);
    const gates = Array.from({ length: 100 }, (_, i) => ({ type: 'gate', enemy: dead(i + 1) }));
    loot.observe(gates);
    assert.deepEqual(loot.drops, []);
    for (let i = 1; i <= 500; i++) loot.observe([kills(i, i), kills(i, i)]);
    replay.observe([kills(1, 500)]);
    assert.deepEqual(loot.drops, replay.drops);
    assert(loot.drops.length > 3 && loot.drops.length < 30);
    const beforeLateKills = loot.drops.length;
    loot.observe([kills(501, 900)]);
    assert(loot.drops.length > beforeLateKills);
    assert.deepEqual(s, before);
});

test('real battle pickup becomes inventory only on victory, and a retried sale credits the exact amount', () => {
    const { game, port } = session(1);
    game.command({ type: 'NIGHT' });
    assert.equal(game.battle.base.night.lootRules, BATTLE_LOOT.rule);
    const battle = game.battle;
    for (let i = 0; i < 5000 && game.battle; i++) {
        game.update(.25);
        if (game.battle) assert.equal(game.state.battleLoot, undefined);
    }
    assert.equal(battle.outcome, 'WIN');
    assert(battle.loot.drops.length > 0);
    assert.equal(quantity(game.state.battleLoot), battle.loot.drops.length);
    if (game.state.phase === 'DAWN') game.command({ type: 'FINALIZE' });
    assert.equal(game.state.phase, 'DAY');
    const stock = { ...game.state.battleLoot }, balance = game.state.coins, id = Object.keys(stock)[0];
    const commit = game.saves.commit;
    game.saves.commit = () => { throw new Error('simulated failure'); };
    game.sellBattleLoot(id);
    game.sellBattleLoot();
    assert.deepEqual(game.state.battleLoot, stock);
    assert.equal(game.state.coins, balance);
    game.saves.commit = commit;
    game.retry();
    assert.equal(game.state.coins, balance + BATTLE_LOOT.saleCoins);
    assert.equal(quantity(game.state.battleLoot), quantity(stock) - 1);
    game.sellBattleLoot();
    assert.equal(game.state.coins, balance + quantity(stock) * BATTLE_LOOT.saleCoins);
    const reloaded = new GameSession(new SaveStore(port)); reloaded.load();
    assert.equal(reloaded.state.battleLoot, undefined);
    assert.equal(reloaded.state.coins, game.state.coins);
});

test('restart drops the temporary bag, abandonment pays nothing, and old active battles keep their original rules', () => {
    const { game } = session();
    game.command({ type: 'NIGHT' });
    const battle = game.battle;
    battle.loot.observe([kills(1, 180)]);
    const expected = battle.loot.drops.slice();
    assert(expected.length >= 2);
    game.pause('CHOICE'); game.abandonNight('RESTART', battle);
    assert.equal(game.battle.loot.drops.length, 0);
    game.battle.loot.observe([kills(1, 180)]);
    assert.deepEqual(game.battle.loot.drops, expected);
    game.pause('CHOICE'); game.abandonNight('VILLAGE');
    assert.equal(game.state.battleLoot, undefined);
    assert.equal(game.state.phase, 'DAY');
    assert.equal(game.presentationBattle, null);
    const old = createGame(3); applyCommand(old, { type: 'NIGHT' });
    const { BattleSimulation } = read('game/BattleSimulation');
    old.night.lootRules = BATTLE_LOOT_V1.rule;
    validateCurrentSave(old);
    const oldBattle = new BattleSimulation(old);
    oldBattle.loot.observe([kills(1, 500)]);
    assert(oldBattle.loot.drops.length >= 2 && oldBattle.loot.drops.length <= 3);
    delete old.night.lootRules;
    validateState(old);
    assert.equal(new BattleSimulation(old).loot, undefined);
});
