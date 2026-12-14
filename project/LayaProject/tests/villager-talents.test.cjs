const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const load = file => require(path.join(process.env.DAIDAI_TEST_BUILD, file));
const { createGame, applyCommand } = load('game/VillageRules');
const { VILLAGER_QUALITY } = load('config/VillagerQuality');
const { validateState } = load('storage/StateValidation');
const { towerStats } = load('game/TowerStats');
const { Patrol } = load('game/Patrol');
const { patrolRapidNumbers } = load('game/PatrolRapid');
const { patrolSpinStats } = load('game/PatrolRules');
const { PATROL } = load('config/PatrolConfig');

test('all four qualities inherit distinct parental talents before drawing outside their family', () => {
    const seen = new Set();
    for (let seed = 0; seed < 3000 && seen.size < 4; seed++) {
        const s = createGame(seed);
        s.completed = s.legacy.bestNight = 36; s.day = 37;
        s.people[0].traits = s.people[1].traits.slice();
        applyCommand(s, { type: 'BIRTH', family: s.families[0].id });
        const child = s.people.at(-1);
        assert(child.traits.includes('trait_crafty'));
        assert.equal(new Set(child.traits).size, VILLAGER_QUALITY[child.quality].traitCount);
        assert.equal(child.traits.length, new Set(child.traits).size);
        assert(child.traits.every(t => s.legacy.traits.includes(t)));
        seen.add(child.quality);
    }
    assert.equal(seen.size, 4);
});

test('multi-talent data rejects missing, extra, repeated or unknown traits', () => {
    for (const traits of [[], ['trait_crafty'], ['trait_strong', 'trait_strong'], ['trait_strong', 'unknown'], ['trait_strong', 'trait_nimble', 'trait_crafty']]) {
        const s = createGame(1);
        Object.assign(s.people[0], { origin: 'TRAVELER', quality: 'HERO', traits });
        assert.throws(() => validateState(s));
    }
    const s = createGame(1);
    Object.assign(s.people[0], { origin: 'TRAVELER', quality: 'HERO', traits: ['trait_strong','trait_nimble'] });
    validateState(s);
});

test('strong and nimble stack on every ammo without altering range or ice slow', () => {
    const s = createGame(1), person = s.people[0];
    const bonus = { ARROW: 1, STONE: 2, SLOW: 1 };
    for (const kind of Object.keys(bonus)) {
        person.traits = ['trait_crafty'];
        const normal = towerStats(s, kind, 1, person);
        person.traits = ['trait_strong','trait_nimble'];
        const both = towerStats(s, kind, 1, person);
        assert(Math.abs((both.damage - bonus[kind]) - (normal.damage - bonus[kind]) * 1.40) < 1e-10);
        assert.equal(both.speed, 1.32);
        assert.deepEqual([both.range,both.slow], [normal.range,normal.slow]);
    }
});

test('nimble rapid captain empties the actual magazine at normal cadence and retains the reload discount', () => {
    const s = require('./helpers/patrol-skills.cjs').learnPatrol(createGame(1));
    const captain = s.people.find(p => p.adult && !s.towers.some(t => t.operator === p.id));
    captain.traits = [];
    s.wave = load('game/WaveGenerator').generateWave(s, load('config/DefenseConfig').WAVE_RHYTHM.rebalanced);
    require('./helpers/patrol-skills.cjs').legacyRapidNight(s);
    delete s.night.patrolUnstaffed;
    s.patrol.captain = captain.id;
    const base = patrolSpinStats(1,captain,false,s.wave.rhythm), plain = new Patrol(s).rapid;
    captain.traits = ['trait_strong','trait_nimble'];
    const spin = patrolSpinStats(1,captain,false,s.wave.rhythm), rapid = new Patrol(s).rapid;
    assert(spin.damage > base.damage && spin.ticks < base.ticks);
    assert(rapid.damage > plain.damage);
    const spec = { ...PATROL.rapid, ...patrolRapidNumbers(s.wave.rhythm) };
    for (const gun of [plain,rapid]) {
        assert(gun.aim({x:0,y:-1}, spec.origin, spec.muzzleDistance));
        const tick = 1 / 60;
        for (let i = 0; i < (spec.firstShotDelaySeconds + (gun.capacity - 1) / spec.shotsPerSecond) * 60; i++) gun.advance(tick, []);
        assert.equal(gun.ammo, 0);
    }
    assert.equal(plain.reloadRemaining,3.6);
    assert.equal(rapid.reloadRemaining,2.7);
    rapid.advance(2.6,[]); assert.equal(rapid.ammo,0);
    rapid.advance(.1,[]); assert.equal(rapid.ammo,rapid.capacity);
    plain.advance(2.7,[]); assert.equal(plain.ammo,0);
});
