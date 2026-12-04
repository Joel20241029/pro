const { test } = require('node:test'), assert = require('node:assert/strict'), path = require('node:path');
const compiled = process.env.DAIDAI_TEST_BUILD;
if (!compiled) throw new Error('Set DAIDAI_TEST_BUILD to the compiled project under Downloads');
const { createGame, applyCommand, finishNight } = require(path.join(compiled, 'game/VillageRules.js'));
const { generateWave } = require(path.join(compiled, 'game/WaveGenerator.js'));
const { VILLAGER_NAMES } = require(path.join(compiled, 'config/VillagerConfig.js'));

for (const route of ['birth', 'traveler']) test(`${route}: all qualities and both sexes use the same names`, () => {
    const expected = VILLAGER_NAMES[route === 'birth' ? 'child' : 'traveler'];
    const seen = Object.fromEntries(["COMMON", "ELITE", "HERO", "LEGENDARY"].map(quality => [quality, { MALE: new Set(), FEMALE: new Set() }]));
    for (let i = 1; i <= 30000; i++) {
        const s = createGame(i * 99991);
        s.completed = s.legacy.bestNight = route === "birth" ? 30 : 31;
        s.day = s.completed + 1; s.wave = generateWave(s);
        let person;
        if (route === 'birth') {
            applyCommand(s, { type: 'BIRTH', family: s.families[0].id, carer: s.people[1].id });
            person = s.people[6]; assert.equal(s.people.length, 7);
        } else {

            applyCommand(s, { type: 'NIGHT' }); finishNight(s, 200, s.towers.map(t => t.operator));
            person = s.choices.find(q => q.kind === 'TRAVELER').person;
            assert.equal(s.people.length, 6);
        }
        if (route === 'birth') assert.match(person.name, /^小.\d+$/);
        const entry = route === 'birth' ? person.name[1] : person.name;
        assert(expected.includes(entry), person.name);
        seen[person.quality][person.sex].add(entry);
    }
    for (const quality of Object.values(seen)) for (const names of Object.values(quality)) assert.deepEqual([...names].sort(), [...expected].sort());
});
