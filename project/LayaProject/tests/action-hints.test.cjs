const { test } = require('node:test'), assert = require('node:assert/strict'), path = require('node:path');
const compiled = process.env.DAIDAI_TEST_BUILD;
if (!compiled) throw new Error('Set DAIDAI_TEST_BUILD to the compiled project under Downloads');
const { actionHints, actionHintsBlocked, constructionHints, villageBuildingActionHints, towerActionHints, towerAmmoActionHints } = require(path.join(compiled, 'view/ActionHints.js'));
const { createGame, applyCommand } = require(path.join(compiled, 'game/VillageRules.js'));
const { RULE } = require(path.join(compiled, 'game/GameConfig.js'));
const { TOWER_BUILD_COINS } = require(path.join(compiled, 'config/DefenseConfig.js'));
const { ICE_AMMO_OFFER } = require(path.join(compiled, 'config/ShopConfig.js'));
const { FEATURE_WINS } = require(path.join(compiled, 'config/DailyTaskConfig.js'));
const { gateCapacity, upgradeCost, residentialCost } = require(path.join(compiled, 'game/Growth.js'));
const { GameSession } = require(path.join(compiled, 'game/GameSession.js'));
const { SaveStore } = require(path.join(compiled, 'storage/SaveStore.js'));
const hint = s => actionHints(s, false);
test('pending income and affordable housing independently enable the village reminder', () => {
    const s = createGame(1);
    assert.equal(hint(s).people, true);
    s.population.pending = 1;
    const before = JSON.stringify(s);
    for (let i = 0; i < 20; i++) {
        assert.deepEqual(hint(s), { people: true, gate: true });
        assert.equal(actionHints(s, true).people, false);
    }
    assert.equal(JSON.stringify(s), before);
    s.coins = 0;
    assert(hint(s).people);
    s.population.pending = 0;
    assert.equal(hint(s).people, false);
});
test('construction alerts for every affordable improvement and only marks damage that can be repaired', () => {
    const s = createGame(2);
    s.coins = 100;
    const repairs = () => constructionHints(s, false).REPAIR;
    assert.deepEqual(constructionHints(s, false), {
        REPAIR: false, HOUSE: true, GATE: true
    });
    s.gate = gateCapacity(s) - 1;
    s.coins = RULE.repairCost - 1; assert(!repairs());
    s.coins++; assert(repairs()); assert(hint(s).gate);
    applyCommand(s, { type: 'REPAIR' }); assert(!repairs());
    const cost = residentialCost(s.houses);
    s.coins = cost.coins - 1;
    assert(!constructionHints(s, false).HOUSE);
    s.coins++; assert(constructionHints(s, false).HOUSE);
    applyCommand(s, { type: 'BUILD', kind: 'HOUSE' });
    assert(!constructionHints(s, false).HOUSE);
    s.houses = 100;
    Object.assign(s, residentialCost(s.houses));
    assert(constructionHints(s, false).HOUSE, 'expansion beyond the old limit remains available');
    assert(!Object.values(constructionHints(s, true)).some(Boolean));
});
test('the house, committee and the spin footer have independent actionable red dots', () => {
    const { CARD_DRAW } = require(path.join(compiled, 'config/CardDrawConfig.js'));
    const s = createGame(3);
    const flags = () => villageBuildingActionHints(s, false);
    const { patrolActionHints } = require(path.join(compiled, 'view/PatrolActionHints.js'));
    const buttons = () => patrolActionHints(s, false);
    assert.deepEqual(buttons(), { upgrade: false, skillUpgrade: false });
    assert.deepEqual(flags(), { house: true, committee: true });
    assert.deepEqual(villageBuildingActionHints(s, true), { house: false, committee: false });
    s.coins = 0;
    const id = 'Hero:zhizhuo';
    assert.deepEqual(flags(), { house: false, committee: false });
    delete s.openingGuide.firstDraw;
    assert.deepEqual(flags(), { house: false, committee: false });
    s.coins = CARD_DRAW.price;
    assert(!buttons().upgrade && flags().committee, 'the opening purchase is now affordable');
    applyCommand(s, { type: 'DRAW_CARDS', size: 1, starter: true, previousSerial: 0 });
    assert.deepEqual(buttons(), { upgrade: false, skillUpgrade: false });
    assert(flags().committee, 'the unused first draw is ready to combine');
    applyCommand(s, { type: 'SPEND_HERO_CARDS', id, stars: 0, generation: 0 });
    assert(!flags().committee);
    s.heroCards.cards[id] = 2;
    assert(flags().committee, 'enough same-name cards for a star');
    s.heroCards.cards[id] = 0;
    s.heroCards.tickets = 1;
    assert(flags().committee, 'a regular invitation is ready');
    s.patrol.skillCards.skills.spin.cards = 2;
    assert.deepEqual(buttons(), { upgrade: false, skillUpgrade: true });
    s.coins = 100;
    assert.deepEqual(buttons(), { upgrade: true, skillUpgrade: true });
    assert.deepEqual(patrolActionHints(s, true), { upgrade: false, skillUpgrade: false });
    s.phase = 'NIGHT';
    assert.deepEqual(flags(), { house: false, committee: false });
});

test('towers alert only for build, upgrade and actionable ammo', () => {
    const s = createGame(1);
    const empty = s.towers.findIndex(t => !t.kind), tower = s.towers.findIndex(t => t.kind);
    const towerHints = index => towerActionHints(s, index, false);
    s.coins = TOWER_BUILD_COINS - 1;
    assert(!towerHints(empty).build);
    s.coins++; assert(towerHints(empty).build);
    s.coins = 0;
    assert(!towerHints(tower).ammo, 'ordinary swapping does not generate a reminder');
    Object.assign(s, upgradeCost('TOWER', s.towers[tower].level));
    assert(towerHints(tower).upgrade);
    s.coins = upgradeCost('AMMO', s.ammoLevels.ARROW).coins;
    assert(towerHints(tower).ammo);
    s.coins = 0;
    assert.deepEqual(towerHints(tower), { build: false, upgrade: false, ammo: false });
    s.legacy.bestNight = FEATURE_WINS.shop;
    s.coins = ICE_AMMO_OFFER.coins;
    s.ammoLevels.ARROW = s.ammoLevels.STONE = 10;
    assert(!Object.values(towerAmmoActionHints(s, 'SLOW', false)).some(Boolean));
    assert(!towerHints(tower).ammo, 'locked ammo is only promoted in the shop');
    s.iceAmmoUnlocked = true;
    assert(towerAmmoActionHints(s, 'SLOW', false).equip);
    assert(towerHints(tower).ammo);
    s.towers[tower].kind = 'SLOW';
    assert(!towerAmmoActionHints(s, 'SLOW', false).equip);
    assert(!Object.values(towerActionHints(s, tower, true)).some(Boolean));
});
test('loading, foreground confirmation, rewards and save-pending suppress hints; normal panels do not', () => {
    const values=new Map(),store=new SaveStore({read:k=>values.get(k)??null,write:(k,v)=>values.set(k,v)}),game=new GameSession(store);game.state=createGame(3);game.state.population.pending=1;
    for(const pause of ['BACKGROUND','WAIT_RESUME','DAILY_RATION','SAVE_PENDING','ASSETS','DISABLED']) {
        game.pause(pause);assert(actionHintsBlocked(game));assert.equal(actionHints(game.state,actionHintsBlocked(game)).people,false);game.resume(pause);
    }
    game.pause('CHOICE');assert.equal(actionHintsBlocked(game),false);assert(hint(game.state).people);
    game.dailyRationDate='2026-11-13';assert(actionHintsBlocked(game));game.dailyRationDate=null;
    store.inspect();store.prepare(game.state);assert(actionHintsBlocked(game));store.commit();assert.equal(actionHintsBlocked(game),false);
    for(const phase of ['NIGHT','DAWN','GAME_OVER']) {game.state.phase=phase;assert(!Object.values(hint(game.state)).some(Boolean));}
});
