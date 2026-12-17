const { DEFAULT_TACTIC } = require(`${process.env.DAIDAI_TEST_BUILD}/config/TacticConfig.js`);
const assert = require('node:assert/strict');
const { test } = require('node:test');
const read = name => require(`${process.env.DAIDAI_TEST_BUILD}/${name}.js`);
const { HERO_CARDS } = read('config/HeroCardConfig');
const { HERO, SONGLEI } = read('config/HeroConfig');
const { ZHOUBO } = read('config/ZhouboHeroConfig');
const { heroCardCost, heroCardPool, heroCardSpendReady, heroEffectsUnlocked, heroInfoUnlocked } = read('game/HeroCollection');
const { DELIVERY_HERO } = read('config/DeliveryHeroConfig');
const { LIANG_ESSENCE } = read('config/ShopConfig');
const { CARD_DRAW } = read('config/CardDrawConfig');
const { createGame, applyCommand, finishNight } = read('game/VillageRules');
const { heroAttackAt, selectedHeroes } = read('game/HeroTeam');
const { BattleSimulation } = read('game/BattleSimulation');
const { GameSession } = read('game/GameSession');
const { generateWave } = read('game/WaveGenerator');
const { SaveStore } = read('storage/SaveStore');
const { validateState } = read('storage/StateValidation');
const { createLegacyHeroVillage } = require('./helpers/legacy-hero-village.cjs');
const id = HERO.actorId;
const starter = { type: 'DRAW_CARDS', size: 1, starter: true, previousSerial: 0 };
const combine = { type: 'SPEND_HERO_CARDS', id, stars: 0, generation: 0 };

test('activity heroes cost six to combine and one extra per upgrade, independent of the shop unlock', () => {
    const s = createGame(12);
    for (const actor of HERO_CARDS.eventHeroes.ids) {
        assert(!heroCardPool(23).some(hero => hero.actorId === actor));
        assert(heroCardPool(24).some(hero => hero.actorId === actor));
        assert.equal(heroCardCost(actor, 0), 6);
        assert.equal(heroCardCost(actor, 1), 3);
        assert.equal(heroCardCost(actor, 2), 4);
        const first = {...combine,id:actor};
        s.heroCards.cards[actor] = 5;
        assert(!heroCardSpendReady(s, actor));
        assert.throws(() => applyCommand(s, first), /同名英雄卡不足/);
        s.heroCards.cards[actor]++;
        applyCommand(s, first);
        assert.equal(s.heroCards.cards[actor], 0);
        s.heroCards.cards[actor] = 3;
        applyCommand(s, {...first, stars:1, generation:1});
        assert.equal(s.heroCards.living[actor].stars, 2);
        assert.equal(s.heroCards.cards[actor], 0);
    }
    assert.equal(heroCardCost(id, 0), 4);
    assert.equal(heroCardCost(id, 1), 2);
});

function fixture(state) {
    const items = new Map();
    let blocked = false;
    const port = { read: key => items.get(key) ?? null, write(key, value) {
        if (blocked) throw new Error('写入中断');
        items.set(key, value);
    } };
    const store = new SaveStore(port);
    store.inspect(); store.prepare(state); store.commit();
    const open = () => {
        const session = new GameSession(new SaveStore(port), () => '2026-12-02');
        session.load();
        return session;
    };
    return { game: open(), open, block: value => { blocked = value; } };
}

function win(state) {
    applyCommand(state, { type: 'NIGHT' });
    finishNight(state, state.gate);
    validateState(state);
    applyCommand(state, { type: 'FINALIZE' });
    delete state.population.notice;
}

test('first combat discovery requires actual entry and a committed result, and survives later generations', () => {
    const s = createGame(42), first = ZHOUBO.actorId;
    applyCommand(s, starter);
    applyCommand(s, combine);
    s.heroCards.cards[first] = HERO_CARDS.recruitCards;
    applyCommand(s, { ...combine, id: first });
    assert(heroInfoUnlocked(s, first) && !heroEffectsUnlocked(s, first));
    applyCommand(s, { type: 'SET_HERO_TEAM', ids: [first, id] });
    const { game, open, block } = fixture(s);
    game.command({ type: 'NIGHT' });
    game.update(.1);
    assert.deepEqual(game.battle.deployedHeroes, [first]);
    assert.equal(game.battle.zhoubo.transformedAt, null);
    game.pause('CHOICE');
    game.abandonNight('RESTART');
    assert.deepEqual(game.battle.deployedHeroes, []);
    assert(!heroEffectsUnlocked(open().state, first));
    game.update(.1);
    game.pause('CHOICE');
    game.abandonNight();
    assert(!heroEffectsUnlocked(open().state, first));

    game.command({ type: 'NIGHT' });
    const battle = game.battle;
    battle.cursor = game.state.wave.entries.length;
    block(true);
    game.update(.1);
    assert.equal(battle.outcome, 'WIN');
    assert(game.saves.pending);
    assert(!heroEffectsUnlocked(game.state, first));
    assert(!heroEffectsUnlocked(open().state, first));
    block(false);
    game.retry();
    const settled = open().state;
    assert(heroEffectsUnlocked(settled, first));
    assert(!heroEffectsUnlocked(settled, id));
    assert.match(settled.summary, /技能详情已解锁/);
    delete settled.heroCards.living[first];
    settled.selectedHeroes = [id];
    settled.heroCards.cards[first] = HERO_CARDS.recruitCards;
    applyCommand(settled, { ...combine, id: first, generation: 1 });
    assert(heroEffectsUnlocked(settled, first));
});

test('old synthesized heroes keep their effects while future first syntheses are hidden', () => {
    const s = createGame(42);
    applyCommand(s, starter);
    applyCommand(s, combine);
    delete s.heroCards.untried;
    assert(heroEffectsUnlocked(s, id));
    const fresh = SONGLEI.actorId;
    s.heroCards.cards[fresh] = HERO_CARDS.recruitCards;
    applyCommand(s, { ...combine, id: fresh });
    assert(heroEffectsUnlocked(s, id));
    assert(!heroEffectsUnlocked(s, fresh));
    validateState(s);
    s.heroCards.untried.push(fresh);
    assert.throws(() => validateState(s), /英雄卡与寿命存档无效/);
});

test('a new village starts hero-free, and the opening draw, combine, and optional lineup are different actions', () => {
    const s = createGame(36), world = structuredClone(s.rng);
    assert.deepEqual(selectedHeroes(s), []);
    assert.deepEqual(s.heroCards.living, {});
    assert.equal(s.heroCards.starter, true);
    const withoutHero = structuredClone(s);
    applyCommand(withoutHero, { type: 'NIGHT' });
    validateState(withoutHero);
    assert.equal(withoutHero.night.activeHero, undefined);
    const battle = new BattleSimulation(withoutHero);
    assert.equal(battle.scheduler, null);
    for (let i = 0; i < 6000 && !battle.outcome; i++) battle.step();
    assert.equal(battle.outcome, 'WIN');

    assert.throws(() => applyCommand(s, combine), /英雄卡不足/);
    applyCommand(s, starter);
    assert.throws(() => applyCommand(s, starter), /状态已更新/);
    assert.deepEqual(s.lastCardDraw, { serial: 1, size: 1, starter: true,
        entries: [{ id, count: HERO_CARDS.recruitCards, learned: true }, { id: DEFAULT_TACTIC, count: 1, learned: true }, { id: 'spin', count: 1, learned: true }] });
    assert.deepEqual(s.heroCards.living, {});
    assert.deepEqual(s.rng, world);
    applyCommand(s, combine);
    assert.throws(() => applyCommand(s, combine), /英雄已发生变化/);
    assert.equal(s.heroCards.cards[id], 0);
    assert.deepEqual(s.heroCards.living[id], { generation: 1, stars: 1, years: 30, lived: 0 });
    assert.throws(() => applyCommand(s, { type: 'UPGRADE_HERO', id, level: 1 }), /使用英雄卡/);
    applyCommand(s, { type: 'SET_HERO_TEAM', ids: [id] });
    applyCommand(s, { type: 'SET_HERO_TEAM', ids: [] });
    applyCommand(s, { type: 'SET_HERO_TEAM', ids: [id] });
    applyCommand(s, { type: 'NIGHT' });
    assert.deepEqual(s.night.heroAttack, { [id]: heroAttackAt(id, 1) });
    validateState(s);
});

test('card upgrades continue beyond star ten and preserve coins', () => {
    const s = createGame(2);
    applyCommand(s, starter);
    applyCommand(s, combine);
    const box = s.heroCards;
    box.cards[id] = 65;
    const coins = s.coins;
    for (let stars = 1; stars <= 10; stars++) applyCommand(s, { ...combine, stars, generation: 1 });
    assert.equal(s.coins, coins);
    assert.equal(box.cards[id], 0);
    assert.equal(box.living[id].stars, 11);
    assert.throws(() => applyCommand(s, { ...combine, stars: 11, generation: 1 }), /英雄卡不足/);
    applyCommand(s, { type: 'SET_HERO_TEAM', ids: [id] });
    applyCommand(s, { type: 'NIGHT' });
    assert.equal(s.night.heroAttack[id], heroAttackAt(id, 11));
    validateState(s);
});

test('a five-draw purchase charges exactly five draws once across a save retry', () => {
    const state = createGame(6);
    state.coins = 5 * CARD_DRAW.price;
    const { game, open, block } = fixture(state);
    const order = { type: 'DRAW_CARDS', size: 5, starter: false, previousSerial: 0 };
    block(true);
    game.command(order);
    assert(game.saves.pending);
    assert.equal(game.state.coins, state.coins);
    assert.equal(game.state.lastCardDraw, undefined);
    const pending = structuredClone(game.saves.pending.state);
    block(false);
    game.retry();
    assert.deepEqual(open().state.heroCards, pending.heroCards);
    assert.deepEqual(open().state.patrol, pending.patrol);
    assert.equal(open().state.coins, 0);
    assert.equal(pending.lastCardDraw.size, 5);
    assert.equal(pending.lastCardDraw.entries.reduce((total, card) => total + card.count, 0), 5);
    game.command(order);
    assert.deepEqual(open().state.lastCardDraw, pending.lastCardDraw);
    assert.deepEqual(open().state.heroCards, pending.heroCards);
    assert.deepEqual(open().state.patrol, pending.patrol);
});

test('winning or losing cannot award cards or advance the shop roll', () => {
    const s = createGame(8);
    s.heroCards.cards[DELIVERY_HERO.actorId] = 1;
    const before = structuredClone(s.heroCards);
    for (let night = 0; night < 3; night++) {
        win(s);
        assert.deepEqual(s.heroCards, before);
        assert.doesNotMatch(s.summary, /获得 .+卡 ×1/);
    }
    applyCommand(s, { type: 'NIGHT' });
    finishNight(s, 0);
    assert.equal(s.phase, 'DAY');
    assert.deepEqual(s.heroCards, before);
    validateState(s);
});

test('victories age active and benched heroes and leftover cards can recruit the next generation', () => {
    const s = createGame(10), bench = SONGLEI.actorId;
    applyCommand(s, starter);
    applyCommand(s, combine);
    applyCommand(s, { type: 'SET_HERO_TEAM', ids: [id] });
    s.heroCards.cards[bench] = HERO_CARDS.recruitCards;
    applyCommand(s, { ...combine, id: bench });
    s.heroCards.cards[id] = 2 + HERO_CARDS.recruitCards;
    applyCommand(s, { ...combine, stars: 1, generation: 1 });
    s.heroCards.living[id].years = HERO_CARDS.warningYears + 1;
    s.heroCards.living[bench].years = 1;
    win(s);
    assert.match(s.summary, /还剩 3 天寿命/);
    assert.equal(s.heroCards.living[bench], undefined);
    assert.equal(s.heroCards.generations[bench], 1);
    for (let i = 0; i < HERO_CARDS.warningYears; i++) win(s);
    assert.equal(s.heroCards.living[id], undefined);
    assert.equal(s.heroCards.generations[id], 1);
    assert(!('history' in s.heroCards));
    assert.deepEqual(selectedHeroes(s), []);
    assert(s.heroCards.cards[id] >= HERO_CARDS.recruitCards);
    applyCommand(s, { ...combine, generation: 1 });
    assert.deepEqual(s.heroCards.living[id], { generation: 2, stars: 1, years: 30, lived: 0 });
    validateState(s);
});

test('the same essence can extend an in-village hero beyond three uses and refuses a missing target', () => {
    const s = createGame(64);
    applyCommand(s, starter);
    applyCommand(s, combine);
    const { game, open } = fixture(s);
    game.villageItems.saveItems({ [LIANG_ESSENCE.id]: 8 });
    for (let i = 0; i < 4; i++) {
        const before = game.state.heroCards.living[id].years;
        game.useEssence(id);
        const extra = game.state.heroCards.living[id].years - before;
        assert(extra >= LIANG_ESSENCE.minNights && extra <= LIANG_ESSENCE.maxNights);
    }
    game.useEssence('missing');
    assert.match(game.error, /无法使用/);
    assert.equal(game.villageItems.backpack().items[LIANG_ESSENCE.id], 4);
    assert.deepEqual(open().state.heroCards, game.state.heroCards);
});

test('a retired pre-card payload cannot be written as a current village in either phase', () => {
    const s = createLegacyHeroVillage(52);
    s.completed = s.legacy.bestNight = DELIVERY_HERO.recruitment.waves;
    s.day = s.completed + 1;
    s.wave = generateWave(s);
    s.deliveryUnlocked = true;
    s.selectedHeroes = [DELIVERY_HERO.actorId, id];
    s.heroLevels = { [id]: 5 };
    assert.throws(() => fixture(s), /存档缺少当前版本的村庄数据/);
    applyCommand(s, { type: 'NIGHT' });
    assert.throws(() => fixture(s), /存档缺少当前版本的村庄数据/);
});

test('failed defense ages heroes without granting cards, abandonment does neither', () => {
    const s = createGame(12);
    applyCommand(s, starter);
    applyCommand(s, combine);
    const { game, open } = fixture(s);
    const before = structuredClone(game.state.heroCards);
    game.command({ type: 'NIGHT' });
    game.pause('CHOICE');
    game.abandonNight();
    assert.deepEqual(open().state.heroCards, before);
    const lost = structuredClone(game.state);
    applyCommand(lost, { type: 'NIGHT' });
    finishNight(lost, 0);
    assert.equal(lost.phase, 'DAY');
    assert.equal(lost.defeats, 1);
    for (const life of Object.values(before.living)) { life.lived++; life.years--; }
    assert.deepEqual(lost.heroCards, before);
    validateState(lost);
});

test('the first synthesis develops one photo fragment only after saving and never on draw or load', () => {
    const { game, open, block } = fixture(createGame(42));
    game.command(starter);
    assert.equal(game.takePhotoHero(), undefined);
    block(true);
    game.command(combine);
    assert(game.saves.pending);
    assert.equal(game.takePhotoHero(), undefined);
    block(false);
    game.retry();
    assert.equal(game.takePhotoHero(), id);
    assert.equal(game.takePhotoHero(), undefined);
    assert.equal(open().takePhotoHero(), undefined);
    const next = open();
    assert(heroInfoUnlocked(next.state, id));
    assert(!heroEffectsUnlocked(next.state, id));
    next.command(combine);
    assert.equal(next.takePhotoHero(), undefined);
});

test('the album tracks each hero, not star upgrades or another generation, and clears on a new village', () => {
    const s = createGame(42);
    applyCommand(s, starter);
    const { HERO_CARD_ROSTER } = read('config/HeroCardConfig');
    for (const { actorId } of HERO_CARD_ROSTER) s.heroCards.cards[actorId] = 12;
    const { game, open } = fixture(s);
    for (const { actorId } of HERO_CARD_ROSTER) {
        game.command({ ...combine, id: actorId });
        assert.equal(game.takePhotoHero(), actorId);
        game.command({ ...combine, id: actorId, stars: 1, generation: 1 });
        assert.equal(game.takePhotoHero(), undefined);
    }
    const old = open().state;
    assert(HERO_CARD_ROSTER.every(hero => heroInfoUnlocked(old, hero.actorId)));
    delete old.heroCards.living[id];
    assert(heroInfoUnlocked(old, id));
    const again = fixture(old).game;
    again.command({ ...combine, generation: 1 });
    assert.equal(again.state.heroCards.generations[id], 2);
    assert.equal(again.takePhotoHero(), undefined);
    again.newVillage();
    assert(!HERO_CARD_ROSTER.some(hero => heroInfoUnlocked(again.state, hero.actorId)));
});
