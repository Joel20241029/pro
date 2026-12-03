const { createLegacyHeroVillage } = require('./helpers/legacy-hero-village.cjs');
const assert = require('node:assert/strict');
const { test } = require('node:test');
const read = name => require(`${process.env.DAIDAI_TEST_BUILD}/${name}.js`);
const { ERNAN } = read('config/ErnanHeroConfig');
const { RULE } = read('config/RuleConfig');
const { ErnanSortie, spiced } = read('game/ErnanSortie');
const { pointAt, PATH_LENGTH } = read('game/BattleRoad');
const { BattleSimulation } = read('game/BattleSimulation');
const { applyCommand } = read('game/VillageRules');
const { generateWave } = read('game/WaveGenerator');
const { validateState } = read('storage/StateValidation');

test('Ernan is the only selected night hero, and recruitment and replay use the normal save', () => {
    const s = createLegacyHeroVillage(19);
    assert.throws(() => applyCommand(s, { type: 'RECRUIT_ERNAN' }), /20/);
    s.day = 21;
    s.completed = s.legacy.bestNight = 20;
    s.coins = ERNAN.recruitment.coins;
    s.wave = generateWave(s);
    applyCommand(s, { type: 'RECRUIT_ERNAN' });
    assert.equal(s.coins, 0);
    assert.throws(() => applyCommand(s, { type: 'RECRUIT_ERNAN' }), /已加入/);
    applyCommand(s, { type: 'SELECT_HERO', id: ERNAN.actorId });
    applyCommand(s, { type: 'NIGHT' });
    const restored = JSON.parse(JSON.stringify(s));
    validateState(restored);
    const b = new BattleSimulation(restored);
    assert(b.ernan);
    assert.equal(b.hero ?? b.zhao ?? b.delivery, null);
});

test('Ernan sweeps, keeps attacking late at night, and applies spice only once per hit to the living primary', () => {
    const make = () => {
        const sortie = new ErnanSortie(100);
        const origin = pointAt(PATH_LENGTH - 100);
        Object.assign(sortie.position, origin);
        const position = pointAt(PATH_LENGTH - 150);
        const enemies = Array.from({ length: 4 }, (_, i) => ({
            seq: i + 1, appearanceSeed: i + 42, hp: 50000, maxHp: 50000
        }));
        const targets = enemies.map((enemy, i) => ({ enemy, at: { x: position.x, y: position.y - i } }));
        const events = [];
        for (let tick = 0; tick < 2500; tick++) {
            const before = enemies.map(e => ({ hp: e.hp, spiced: spiced(e, tick), until: e.ernanSpiceUntil }));
            const event = sortie.advance(tick, targets);
            if (!event) continue;
            events.push(event);
            assert.equal(event.hurt.length, 3);
            for (const [i, enemy] of enemies.entries()) {
                assert.equal(before[i].hp - enemy.hp, [before[0].spiced ? Math.floor(100 * ERNAN.spice.multiplier) : 100, 45, 45, 0][i]);
                if (i > 0) assert.equal(enemy.ernanSpiceUntil, undefined);
            }
            if (enemies[0].ernanSpiceUntil !== before[0].until) {
                const until = enemies[0].ernanSpiceUntil;
                assert.equal(until - tick, 3 * RULE.battleSpeed / RULE.step);
                assert(spiced(enemies[0], until - 1));
                assert(!spiced(enemies[0], until));
            }
        }
        assert(events.some(e => e.tick > 2000));
        assert(events.some(e => e.hurt[0].ernanSpiceUntil !== undefined));
        return events;
    };
    assert.deepEqual(make(), make());
});
