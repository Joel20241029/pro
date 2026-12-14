const { test } = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const read = name => require(path.join(process.env.DAIDAI_TEST_BUILD, name));
const { GROUP_CHAT_TACTIC: id, DEFAULT_TACTIC, tacticDefinition, tacticCooldownTicks } = read('config/TacticConfig');
const { RULE, NIGHT_PACE } = read('config/RuleConfig');
const { createGame, applyCommand } = read('game/VillageRules');
const { prepareTestOpening, setTestWave } = read('game/TestTools');
const { validateState } = read('storage/StateValidation');
const { cardDrawPool, drawCardBatch } = read('game/CardDraw');
const { SeededRandom } = read('game/SeededRandom');
const { BattleSimulation } = read('game/BattleSimulation');
const { DailyTaskCombat, defeatedEnemies } = read('game/DailyTaskCombat');
const halfSecond = Math.round(.5 * NIGHT_PACE.normal / RULE.step);
const step = (b, n) => { for (let i = 0; i < n; ++i) b.step(); };
const shares = b => b.feedback.filter(event => event.type === 'groupShare');

function village(seed = 17) {
    const s = createGame(seed);
    prepareTestOpening(s);
    s.selectedHeroes = [];
    setTestWave(s, 18);
    return s;
}
function spawn(b, kind = 'enemy_raider', progress = 280, lane = 0) {
    b.spawn(kind, progress, b.enemies.length + 1, lane);
    return Object.assign(b.enemies.at(-1), { hp: 1000, maxHp: 1000, speed: 0 });
}
function battle(count, seed = 17, towers = false) {
    const s = village(seed);
    s.tactics.learned.push(id);
    applyCommand(s, {type: 'TACTIC_EQUIP', id, slot: 0});
    s.tactics.extraSlots = [DEFAULT_TACTIC];
    applyCommand(s, {type: 'NIGHT'});
    const b = new BattleSimulation(s, new DailyTaskCombat());
    b.base.wave.entries = [];
    b.patrol = null;
    if (!towers) b.base.towers.forEach(tower => tower.operator = null);
    for (let i = 0; i < count; i++) spawn(b);
    return b;
}

test('group chat joins the ordinary pool once, can be equipped and survives a night reload', () => {
    assert(cardDrawPool(0).includes(id));
    const s = village();
    assert(!s.tactics.learned.includes(id));
    s.patrol.skillCards.firstPaid = false;
    s.heroCards.tickets = 0;
    const pool = cardDrawPool(s.completed, s.tactics.learned);
    const seed = Array.from({length: 200}, (_, i) => i * 1234567 + 1)
        .find(v => pool[new SeededRandom(v).range(pool.length)] === id);
    assert(seed);
    s.heroCards.rng = seed;
    drawCardBatch(s, 1, false, 0);
    assert.deepEqual(s.lastCardDraw.entries, [{id, count: 1, learned: true}]);
    assert(!cardDrawPool(s.completed, s.tactics.learned).includes(id));
    applyCommand(s, {type: 'TACTIC_EQUIP', id, slot: 0});
    validateState(s);
    applyCommand(s, {type: 'NIGHT'});
    validateState(s);
    const b = new BattleSimulation(JSON.parse(JSON.stringify(s)));
    assert.equal(b.tactic.id, id);
    assert.equal(b.groupSize, 0);
});

test('group chat requires two hittable enemies without wasting cooldown, then takes all two to five', () => {
    for (let n = 2; n <= 5; n++) {
        const b = battle(0);
        assert(!b.bell(id));
        const first = spawn(b);
        assert(!b.bell(id));
        const held = spawn(b);
        held.maguochengHeld = true;
        assert(!b.bell(id));
        assert.equal(b.cooldownFor(id), 0);
        assert.equal(b.tasks.casts.size, 0);
        for (let i = 1; i < n; i++) spawn(b);
        assert(b.bell(id));
        assert.equal(b.groupSize, n);
        assert.equal(held.groupStartHp, undefined);
        assert.equal(first.groupStartHp, first.hp);
        assert.equal(b.tasks.casts.get(id), 1);
        assert(!b.bell(DEFAULT_TACTIC));
    }
});

test('group chat draws distinct reproducible targets, including both endpoints, without advancing world RNG', () => {
    const roll = seed => {
        const b = battle(27, seed);
        const rng = JSON.stringify(b.base.rng);
        assert(b.bell(id));
        const members = b.enemies.filter(e => e.groupStartHp !== undefined).map(e => e.seq);
        assert.equal(new Set(members).size, b.groupSize);
        assert(b.groupSize >= 5 && b.groupSize <= 20);
        assert.equal(JSON.stringify(b.base.rng), rng);
        return members;
    };
    assert.deepEqual(roll(42), roll(42));
    const counts = new Set(Array.from({length: 96}, (_, i) => roll(i + 1).length));
    assert(counts.has(5) && counts.has(20));
});

test('group chat shares 100% of other hits with ordinary enemies and bosses once per half second without recursion', () => {
    const b = battle(3);
    const [a, c, d] = b.enemies, boss = spawn(b, 'enemy_tuskking');
    assert(b.bell());
    a.hp -= 19;
    c.hp -= 60;
    step(b, halfSecond - 1);
    assert.equal(d.hp, 1000);
    assert.equal(shares(b).length, 0);
    a.hp -= 21;
    b.step();
    assert.deepEqual([a.hp, c.hp, d.hp, boss.hp], [900, 900, 900, 900]);
    assert.equal(shares(b).length, 1);
    assert.equal(new Set(shares(b)[0].hurt.map(e => e.seq)).size, 4);
    step(b, halfSecond);
    assert.equal(shares(b).length, 0);
    assert.deepEqual([a.hp, c.hp, d.hp, boss.hp], [900, 900, 900, 900]);
});

test('group chat ends on settlement twelve, releases the slot and can be cast again at 20 seconds', () => {
    const b = battle(2), [a, c] = b.enemies;
    const cooldown = tacticCooldownTicks(tacticDefinition(id), b.normalPace);
    assert.equal(cooldown, 40 * halfSecond);
    assert(b.bell());
    for (let round = 1; round <= 12; round++) {
        step(b, halfSecond - 1);
        assert.equal(b.groupSize, 2);
        a.hp -= 10;
        b.step();
        assert.equal(shares(b).length, 1);
        assert.equal(c.hp, 1000 - round * 10);
        assert.equal(a.hp, 1000 - round * 10);
    }
    assert.equal(b.bellTicks, 0);
    assert.equal(b.groupSize, 0);
    assert(b.canCast(DEFAULT_TACTIC));
    assert(!b.bell(id));
    a.hp -= 50;
    step(b, cooldown - b.tick - 1);
    assert.equal(c.hp, 880);
    assert(!b.bell(id));
    b.step();
    assert(b.bell(id));
    assert.equal(b.groupSize, 2);
});

test('group chat caps overkill, preserves the lethal contribution and ignores late spawns and gate removal', () => {
    const b = battle(3), [a, c, d] = b.enemies;
    a.hp = 40;
    assert(b.bell());
    const late = spawn(b);
    a.hp -= 800;
    c.hp -= 10;
    c.progress = b.road.length;
    step(b, halfSecond);
    assert.equal(d.hp, 950);
    assert.equal(late.hp, 1000);
    assert.equal(b.groupSize, 1);
    assert.equal(b.tasks.gateHits, 1);
    step(b, halfSecond);
    assert.equal(d.hp, 950);
});

test('group chat respects held immunity and a shared defeat only counts once for tasks and loot', () => {
    const b = battle(3), [a, c, d] = b.enemies;
    c.hp = 10;
    assert(b.bell());
    d.maguochengHeld = true;
    a.hp -= 40;
    step(b, halfSecond);
    const event = shares(b)[0];
    assert.deepEqual(defeatedEnemies(event).map(e => e.seq), [c.seq]);
    assert.equal(b.tasks.totalKills, 1);
    assert.equal(d.hp, 1000);
    delete d.maguochengHeld;
    step(b, halfSecond);
    assert.equal(d.hp, 1000);
    assert.equal(b.tasks.totalKills, 1);
});

test('group chat includes a real tower hit on the last step of the interval', () => {
    const b = battle(0, 17, true);
    const a = spawn(b, 'enemy_raider', 80, -.8);
    const c = spawn(b, 'enemy_raider', 500, .8);
    b.base.towers.slice(1).forEach(t => t.operator = null);
    assert(b.bell());
    b.charge[0] = -5;
    step(b, halfSecond - 1);
    b.charge[0] = 1;
    b.step();
    assert(b.feedback.some(e => e.type === 'shot' && e.target === a.seq));
    assert.equal(c.hp, a.hp);
    assert.equal(shares(b)[0].hurt.length, 1);
});
