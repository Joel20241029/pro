// Builds the pre-card save shape so historical combat and recruitment tests
// exercise the original entry points and replay rules.
const { createGame } = require(`${process.env.DAIDAI_TEST_BUILD}/game/VillageRules.js`);
const { DEFAULT_TACTIC } = require(`${process.env.DAIDAI_TEST_BUILD}/config/TacticConfig.js`);
const { STRAIGHT_PADS } = require(`${process.env.DAIDAI_TEST_BUILD}/config/StraightRoadConfig.js`);

function createLegacyHeroVillage(...args) {
    const state = createGame(...args);
    delete state.openingGuide;
    state.tactics = { learned: [DEFAULT_TACTIC], equipped: DEFAULT_TACTIC };
    delete state.heroCards;
    delete state.selectedHeroes;
    delete state.patrol.skillCards;
    delete state.towerLayout;
    while (state.towers.length < STRAIGHT_PADS.length) state.towers.push({ kind: null, level: 0 });
    return state;
}
module.exports = { createLegacyHeroVillage };
