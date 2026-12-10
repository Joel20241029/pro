const { test } = require('node:test');
const assert = require('node:assert/strict');
const read = name => require(`${process.env.DAIDAI_TEST_BUILD}/${name}.js`);
const { createGame, applyCommand, canMarry } = read('game/VillageRules');
const { cardDrawPool, cardDrawSerial } = read('game/CardDraw');
const { BattleSimulation } = read('game/BattleSimulation');
const { patrolSpinStats } = read('game/PatrolRules');
const { validateState } = read('storage/StateValidation');
const { CARD_DRAW } = read('config/CardDrawConfig');
const { DEFAULT_TACTIC, TACTICS } = read('config/TacticConfig');
const { WAVE_RHYTHM } = read('config/DefenseConfig');
const { generateWave } = read('game/WaveGenerator');
const { SaveStore } = read('storage/SaveStore');
const { GameSession } = read('game/GameSession');
const { HERO_CARD_ROSTER, HERO_CARDS } = read('config/HeroCardConfig');

function order(s, size, starter = false) {
    applyCommand(s, { type: 'DRAW_CARDS', size, starter, previousSerial: cardDrawSerial(s) });
}
const count = receipt => receipt.entries.reduce((sum, card) => sum + card.count, 0);

test('mixed ten-pull matches ten singles while honoring current receipts, tickets, and excluding learned tactics', () => {
    const village = createGame(213);
    const id = HERO_CARD_ROSTER[1].actorId;
    village.coins = 600;
    village.heroCards.tickets = 2;
    village.heroCards.cards[id] = 1;
    village.lastCardDraw = { serial: 7, size: 1, starter: false, entries: [{ id, count: 1 }] };
    // Simulate a valid existing save whose historical wish data is inert.
    village.heroCards.wish = id;
    village.heroCards.wishMisses = HERO_CARDS.wishPity - 1;
    const single = structuredClone(village);
    order(village, 10);
    for (let index = 0; index < 10; index++) order(single, 1);
    assert.equal(village.coins, 600 - CARD_DRAW.price * 8);
    assert.equal(village.coins, single.coins);
    assert.equal(village.heroCards.tickets, 0);
    assert.equal(village.lastCardDraw.serial, 8);
    assert.equal(village.heroCards.wishMisses, HERO_CARDS.wishPity - 1);
    assert(village.lastCardDraw.entries.some(card => card.id === 'rapid'));
    assert.equal(count(village.lastCardDraw), 10);
    for (const key of ['cards', 'rng', 'wishMisses', 'starter'])
        assert.deepEqual(village.heroCards[key], single.heroCards[key], key);
    assert.deepEqual(village.patrol, single.patrol);
    assert.deepEqual(village.tactics.learned, single.tactics.learned);
    assert(village.tactics.learned.length > 0);
    for (const learned of village.tactics.learned) assert(!cardDrawPool(village.completed, village.tactics.learned).includes(learned));
    assert(village.lastCardDraw.entries.every(card => cardDrawPool(village.completed).includes(card.id)));
    validateState(village);
});

test('one opening draw grants all three starter rewards and an invalid size or repeat is atomic', () => {
    const s = createGame(214), before = structuredClone(s);
    assert.throws(() => order(s, 2), /档位无效/);
    assert.throws(() => order(s, 10), /尔币不足/);
    assert.throws(() => order(s, 5, true), /无法抽卡/);
    assert.deepEqual(s, before);
    order(s, 1, true);
    assert.equal(s.coins, before.coins - CARD_DRAW.price);
    assert.equal(count(s.lastCardDraw), HERO_CARDS.recruitCards + 2);
    assert.deepEqual(s.lastCardDraw.entries.map(entry => entry.id), [HERO_CARD_ROSTER[0].actorId, DEFAULT_TACTIC, 'spin']);
    assert.deepEqual(s.tactics, { learned: [DEFAULT_TACTIC], equipped: null });
    assert.equal(s.patrol.mode, 'spin');
    assert(!s.heroCards.starter && !s.patrol.skillCards.starter);
    assert(s.patrol.skillCards.firstPaid);
    const granted = structuredClone(s);
    assert.throws(() => applyCommand(s, { type: 'DRAW_CARDS', size: 1, starter: true, previousSerial: 0 }), /状态已更新/);
    assert.throws(() => order(s, 1, true), /无法抽卡/);
    assert.deepEqual(s, granted);
    validateState(s);
});

test('new and legacy villages pay the same price for the opening draw, and a poor village can earn it in a night', () => {
    const s = createGame(223);
    s.coins = 0;
    assert.throws(() => order(s, 1, true), /尔币不足/);
    assert(s.heroCards.starter && s.patrol.skillCards.starter);
    delete s.openingGuide.firstDraw;
    const before = structuredClone(s);
    assert.throws(() => order(s, 1, true), /尔币不足/);
    assert.deepEqual(s, before);
    applyCommand(s, { type: 'NIGHT' });
    read('game/VillageRules').finishNight(s, s.gate, s.towers.map(tower => tower.operator));
    applyCommand(s, { type: 'FINALIZE' });
    const earned = s.coins;
    assert(earned >= CARD_DRAW.price);
    order(s, 1, true);
    assert.equal(s.coins, earned - CARD_DRAW.price);
    assert.equal(count(s.lastCardDraw), HERO_CARDS.recruitCards + 2);
    validateState(s);
});

test('a paid pull grants the rapid skill even with historical wish data, while a voucher retains the guarantee', () => {
    const s = createGame(217), id = HERO_CARD_ROSTER[1].actorId;
    s.coins = 500;
    s.heroCards.tickets = 1;
    s.heroCards.cards[id] = 1;
    s.heroCards.wish = id;
    s.heroCards.wishMisses = HERO_CARDS.wishPity - 1;
    assert.throws(() => applyCommand(s, { type: 'WISH_HERO', id }), /停用/);
    order(s, 1);
    assert.equal(s.coins, 500);
    assert(s.patrol.skillCards.firstPaid);
    order(s, 1);
    const rapid = s.lastCardDraw.entries[0];
    assert.equal(rapid.id, 'rapid');
    assert.equal(rapid.count, 1);
    assert(!s.patrol.skillCards.firstPaid);
    const equipped = s.patrol.mode;
    order(s, 1, true);
    assert.equal(s.patrol.mode, equipped);
    validateState(s);
});

test('no-skill villages run the first night without falling into legacy automatic patrol', () => {
    for (const seed of [1, 36, 245]) {
        const s = createGame(seed);
        assert.throws(() => applyCommand(s, { type: 'PATROL_MODE', mode: 'spin' }), /先抽到/);
        applyCommand(s, { type: 'NIGHT' });
        assert.equal(s.night.patrolSkillStars, 0);
        assert.equal(s.night.patrolMode, undefined);
        validateState(s);
        const battle = new BattleSimulation(s);
        assert.equal(battle.patrol, null);
        assert.deepEqual(battle.tactics, []);
        assert.equal(battle.bell(), false);
        for (let i = 0; i < 6000 && !battle.outcome; i++) battle.step();
        assert.equal(battle.outcome, 'WIN', `opening seed ${seed}`);
    }
});

test('repeat skill cards from the common pool upgrade the selected damage but preserve cooldown and magazine', () => {
    const s = createGame(215);
    s.coins = 1000;
    order(s, 1, true);
    order(s, 10);
    assert.equal(s.lastCardDraw.entries[0].id, 'rapid');
    assert(s.lastCardDraw.entries[0].learned);
    while (!Object.values(s.patrol.skillCards.skills).some(skill => skill.cards >= 2)) order(s, 5);
    const mode = Object.entries(s.patrol.skillCards.skills).find(([, skill]) => skill.cards >= 2)[0];
    applyCommand(s, { type: 'PATROL_MODE', mode });
    const before = structuredClone(s), cards = s.patrol.skillCards.skills[mode].cards;
    applyCommand(s, { type: 'PATROL_SKILL_UPGRADE', mode, stars: 1 });
    assert.throws(() => applyCommand(s, { type: 'PATROL_SKILL_UPGRADE', mode, stars: 1 }));
    assert.deepEqual(s.patrol.skillCards.skills[mode], { stars: 2, cards: cards - 2 });
    assert.deepEqual(s.patrol.skillCards.skills[mode === 'rapid' ? 'spin' : 'rapid'],
        before.patrol.skillCards.skills[mode === 'rapid' ? 'spin' : 'rapid']);
    for (const state of [before, s]) {
        applyCommand(state, { type: 'NIGHT' });
        validateState(state);
    }
    const a = new BattleSimulation(before).patrol, b = new BattleSimulation(s).patrol;
    assert.equal(s.night.patrolSkillStars, 2);
    assert.equal(b.stats.ticks, a.stats.ticks);
    assert(b.stats.damage > a.stats.damage);
    assert.equal(a.rapid?.capacity, b.rapid?.capacity);
    assert.equal(a.rapid?.reloadSeconds, b.rapid?.reloadSeconds);
    assert.equal(new BattleSimulation(structuredClone(s)).patrol.stats.damage, b.stats.damage);
});

test('legacy patrol and a current village with partial gift eligibility keep independently earned progress', () => {
    const s = createGame(216);
    delete s.openingGuide;
    delete s.patrol.skillCards;
    s.tactics = { learned: [DEFAULT_TACTIC], equipped: DEFAULT_TACTIC };
    applyCommand(s, { type: 'PATROL_MODE', mode: 'rapid' });
    const old = structuredClone(s);
    old.wave = generateWave(old, WAVE_RHYTHM.rebalanced);
    applyCommand(old, { type: 'NIGHT' });
    delete old.night.patrolUnstaffed;
    delete old.night.patrolSkillStars;
    old.patrol.captain = old.people.find(p => p.adult && !old.towers.some(t => t.operator === p.id)).id;
    validateState(old);
    assert.equal(new BattleSimulation(old).patrol.stats.damage,
        patrolSpinStats(old.patrol.level, old.people.find(p => p.id === old.patrol.captain), false, old.wave.rhythm).damage);
    order(s, 1, true);
    assert.equal(s.patrol.mode, 'rapid');
    assert.equal(s.patrol.skillCards, undefined);
    assert.equal(count(s.lastCardDraw), HERO_CARDS.recruitCards);
    validateState(s);
    const partial = createGame(215);
    delete partial.openingGuide;
    partial.tactics = { learned: [DEFAULT_TACTIC], equipped: DEFAULT_TACTIC };
    partial.heroCards.starter = false;
    partial.lastCardDraw = { serial: 4, size: 1, starter: true, entries: [{ id: HERO_CARD_ROSTER[0].actorId, count: 4 }] };
    order(partial, 1, true);
    assert.equal(partial.lastCardDraw.serial, 5);
    assert.deepEqual(partial.lastCardDraw.entries, [{ id: 'spin', count: 1, learned: true }]);
    validateState(partial);
});

test('opening milestones survive a cold load and finish only after recruitment and both loadout choices', () => {
    const data = new Map(), port = {
        read: key => data.get(key) ?? null, write: (key, value) => data.set(key, value), remove: key => data.delete(key)
    };
    const open = () => { const game = new GameSession(new SaveStore(port)); game.load(); return game; };
    let game = open();
    game.newVillage();
    game.command({ type: 'DRAW_CARDS', size: 1, starter: true, previousSerial: 0 });
    game = open();
    const id = HERO_CARD_ROSTER[0].actorId;
    assert.equal(game.state.heroCards.cards[id], HERO_CARDS.recruitCards);
    assert.equal(game.state.openingGuide.complete, undefined);
    game.command({ type: 'SPEND_HERO_CARDS', id, stars: 0, generation: 0 });
    game = open();
    assert(game.state.heroCards.living[id]);
    game.command({ type: 'SET_HERO_TEAM', ids: [id] });
    assert.equal(game.state.openingGuide.complete, undefined);
    game.command({ type: 'TACTIC_EQUIP', id: DEFAULT_TACTIC, slot: 0 });
    game = open();
    assert.equal(game.state.openingGuide.complete, true);
    assert.equal(game.state.tactics.equipped, DEFAULT_TACTIC);
    assert.equal(game.state.patrol.captain, null);
    game.command({ type: 'NIGHT' });
    game = open();
    assert.equal(game.state.night.patrolUnstaffed, true);
    assert(game.battle.patrol?.spin);
    assert.equal(game.battle.tactics[0].id, DEFAULT_TACTIC);
});

test('family action guidance records committed decisions and survives a save retry and reload', () => {
    const data = new Map();
    let failSave = false;
    const port = {
        read: key => data.get(key) ?? null,
        write(key, value) {
            if (failSave && key.startsWith('daidai_village.save.')) throw Error('write failed');
            data.set(key, value);
        },
        remove: key => data.delete(key)
    };
    const open = () => { const game = new GameSession(new SaveStore(port)); game.load(); return game; };
    const game = open();
    game.newVillage();
    const initialFamilies = game.state.families.length;
    const a = game.state.people.find(p => game.state.people.some(q => canMarry(game.state, p, q)));
    const b = game.state.people.find(q => canMarry(game.state, a, q));
    game.guides.mark('familyVisit');
    game.command({ type: 'FAMILY', a: a.id, b: a.id });
    assert.equal(game.guides.get('marriageAction'), 0);
    failSave = true;
    game.command({ type: 'FAMILY', a: a.id, b: b.id });
    assert(game.saves.pending);
    assert.equal(game.guides.get('marriageAction'), 0);
    failSave = false;
    game.retry();
    const reloaded = open();
    assert.equal(reloaded.guides.get('marriageAction'), 1);
    assert.equal(reloaded.guides.get('birthAction'), 0);
    assert.equal(reloaded.state.families.length, initialFamilies + 1);
});

test('drawing is the only acquisition path and a multi-draw never repeats a one-copy tactic', () => {
    const s = createGame(48);
    s.coins = 900;
    const id = TACTICS[2].id;
    assert.throws(() => applyCommand(s, { type: 'TACTIC_EQUIP', id, slot: 0 }), /先抽到/);
    assert.throws(() => applyCommand(s, { type: 'TACTIC_LEARN', id, slot: 0 }), /停用/);
    order(s, 10);
    const tactics = s.lastCardDraw.entries.filter(reward => TACTICS.some(t => t.id === reward.id));
    assert(tactics.length > 0);
    assert(tactics.every(r => r.count === 1 && r.learned));
    validateState(s);
});
