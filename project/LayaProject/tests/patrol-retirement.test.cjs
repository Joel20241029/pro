const { test } = require('node:test');
const assert = require('node:assert/strict');
const read = name => require(process.env.DAIDAI_TEST_BUILD + '/' + name + '.js');
const { createGame, applyCommand } = read('game/VillageRules');
const { validateCurrentSave } = read('storage/StateValidation');
const { learnPatrol, legacyRapidNight } = require('./helpers/patrol-skills.cjs');

test('a new village only accepts spin for its learned skills and selected mode', () => {
    const s = learnPatrol(createGame(19));
    validateCurrentSave(s);
    const invalid = structuredClone(s);
    invalid.patrol.mode = 'rapid';
    assert.throws(() => validateCurrentSave(invalid), /淡紫儿打法无效/);
    const retired = structuredClone(s);
    retired.patrol.skillCards.skills.rapid = { stars: 3, cards: 4 };
    assert.throws(() => validateCurrentSave(retired), /淡紫儿技能卡存档无效/);
});

test('the removed mode cannot be loaded as a current night or reintroduced in a card receipt', () => {
    const s = learnPatrol(createGame(19));
    const receipt = structuredClone(s);
    receipt.lastCardDraw = { serial: 12, size: 5, starter: false, entries: [{ id: 'rapid', count: 3 }, { id: 'spin', count: 2 }] };
    assert.throws(() => validateCurrentSave(receipt), /抽卡回执无效/);
    const old = legacyRapidNight(structuredClone(s));
    assert.throws(() => validateCurrentSave(old), /淡紫儿打法无效/);
    applyCommand(s, { type: 'NIGHT' });
    validateCurrentSave(s);
    s.night.patrolMode = 'rapid';
    assert.throws(() => validateCurrentSave(s), /淡紫儿技能快照无效/);
});
