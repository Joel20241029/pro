const { test } = require('node:test');
const assert = require('node:assert/strict');
const read = name => require(`${process.env.DAIDAI_TEST_BUILD}/${name}.js`);
const { DEFAULT_TACTIC, RAGE_TACTIC, SHIELD_TACTIC, MIND_LOCK_TACTIC, tacticCooldownTicks, tacticDefinition } = read('config/TacticConfig');
const { RULE } = read('config/RuleConfig');
const { createGame, applyCommand } = read('game/VillageRules');
const { generateWave } = read('game/WaveGenerator');
const { BattleSimulation } = read('game/BattleSimulation');
const { SaveStore } = read('storage/SaveStore');
const { GameSession } = read('game/GameSession');
const { validateState } = read('storage/StateValidation');

function village(waves) {
    const s = createGame(42);
    s.completed = s.legacy.bestNight = waves;
    s.day = waves + 1;
    s.wave = generateWave(s);
    s.coins = 200;
    return s;
}
const unlock = (s, slot) => applyCommand(s, { type: 'TACTIC_UNLOCK_SLOT', slot });
const learn = (s, id, slot) => applyCommand(s, { type: 'TACTIC_LEARN', id, slot });
const equip = (s, id, slot) => applyCommand(s, { type: 'TACTIC_EQUIP', id, slot });

test('slot thresholds, each exact cost, duplicate validation and compatibility with the saved night', () => {
    assert.throws(() => unlock(village(14), 1), /还需守住 1 波/);
    const middle = village(15);
    middle.coins = 104;
    assert.throws(() => unlock(middle, 1), /还缺 1 尔币/);
    assert.equal(middle.coins, 104);
    middle.coins = 105;
    unlock(middle, 1);
    assert.deepEqual([middle.coins, middle.tactics.extraSlots], [0, [null]]);
    assert.throws(() => unlock(middle, 1), /按顺序/);
    assert.throws(() => unlock(middle, 2), /还需守住 20 波/);
    applyCommand(middle, { type: 'NIGHT' });
    assert.equal(new BattleSimulation(middle).tactics.length, 1);

    const s = village(35);
    assert.throws(() => unlock(s, 2), /按顺序/);
    unlock(s, 1);
    s.coins = 209;
    assert.throws(() => unlock(s, 2), /还缺 1 尔币/);
    assert.equal(s.coins, 209);
    s.coins = 210;
    unlock(s, 2);
    assert.deepEqual([s.coins, s.tactics.extraSlots], [0, [null, null]]);
    assert.throws(() => equip(s, DEFAULT_TACTIC, 2), /已携带/);
    s.coins = tacticDefinition(RAGE_TACTIC).coins + tacticDefinition(SHIELD_TACTIC).coins;
    learn(s, RAGE_TACTIC, 1);
    learn(s, SHIELD_TACTIC, 2);
    applyCommand(s, { type: 'TACTIC_CLEAR_SLOT', slot: 1 });
    assert.deepEqual(s.tactics.extraSlots, [null, SHIELD_TACTIC]);
    assert(s.tactics.learned.includes(RAGE_TACTIC));
    equip(s, RAGE_TACTIC, 1);
    applyCommand(s, { type: 'NIGHT' });
    validateState(s);
    assert.notEqual(s.night.extraSlots, s.tactics.extraSlots);
    s.night.extraSlots[0] = null;
    assert.throws(() => validateState(s), /本夜战技槽/);
    s.night.extraSlots[0] = RAGE_TACTIC;
    const values = new Map();
    const port = { read: key => values.get(key) ?? null, write: (key, value) => values.set(key, value) };
    const store = new SaveStore(port);
    store.inspect(); store.prepare(s); store.commit();
    const game = new GameSession(new SaveStore(port));
    game.load();
    assert.equal(game.state.coins, 0);
    assert.deepEqual(game.battle.tactics.map(t => t.id), [DEFAULT_TACTIC, RAGE_TACTIC, SHIELD_TACTIC]);
    assert(game.battle.tactics.every(t => game.battle.usesLeftFor(t) === null));
    game.newVillage();
    assert.deepEqual(game.state.tactics, { learned: [DEFAULT_TACTIC], equipped: DEFAULT_TACTIC });
});

test('cooldown-only tactics recharge independently and can rotate beyond three total casts', () => {
    const s = village(50);
    s.tactics = { learned: [DEFAULT_TACTIC, SHIELD_TACTIC, MIND_LOCK_TACTIC], equipped: SHIELD_TACTIC, extraSlots: [MIND_LOCK_TACTIC, DEFAULT_TACTIC] };
    applyCommand(s, { type: 'NIGHT' });
    const b = new BattleSimulation(s);
    b.base.wave.entries = [{ kind: 'enemy_raider', tick: 5000, appearanceSeed: 10 }];
    assert(b.bell(SHIELD_TACTIC));
    assert(b.gateProtected);
    assert(!b.bell(MIND_LOCK_TACTIC));
    while (b.bellTicks) b.step();
    assert.equal(b.cooldownFor(MIND_LOCK_TACTIC), 0);
    assert.equal(b.cooldownFor(SHIELD_TACTIC), tacticCooldownTicks(tacticDefinition(SHIELD_TACTIC)) - b.tick);
    assert(b.bell(MIND_LOCK_TACTIC));
    assert(b.mindLocked);
    while (b.bellTicks) b.step();
    assert(!b.canCast(MIND_LOCK_TACTIC));
    assert(b.bell(DEFAULT_TACTIC));
    while (b.bellTicks || b.cooldownFor(SHIELD_TACTIC)) b.step();
    assert(b.bell(SHIELD_TACTIC));
    const fresh = new BattleSimulation(s);
    assert(fresh.canCast(DEFAULT_TACTIC));
});

test('ten-and-a-half-second hold stops walk and progress for live and newly spawned enemies while tower shots still land', () => {
    const s = village(50);
    learn(s, MIND_LOCK_TACTIC, 0);
    applyCommand(s, { type: 'NIGHT' });
    const b = new BattleSimulation(s);
    const boss = { seq: 999, kind: 'enemy_chief', appearanceSeed: 1, progress: 160, walkDistance: 45, hp: 4000, maxHp: 4000,
        speed: 45, slow: 0, slowTicks: 0, born: -60, summoned: 0 };
    b.enemies = [boss];
    b.base.wave.entries = [{ kind: 'enemy_raider', tick: 20, appearanceSeed: 2 }];
    const duration = tacticDefinition(MIND_LOCK_TACTIC).ticks;
    b.bell();
    for (let i = 0; i < duration; i++) b.step();
    assert.equal(duration * RULE.step, 10.5);
    assert.deepEqual([boss.progress, boss.walkDistance], [160, 45]);
    assert(boss.hp < boss.maxHp, 'towers continued firing');
    assert(boss.summoned > 0, 'boss still summons while rooted');
    assert.equal(b.enemies.find(e => e.appearanceSeed === 2).progress, 0);
    assert(!b.mindLocked);
    b.step();
    assert(boss.progress > 160);
    assert(b.enemies.find(e => e.appearanceSeed === 2).progress > 0);
});
