// Builds the pre-card save shape so historical combat and recruitment tests
// exercise the original entry points and replay rules.
const { createGame } = require(`${process.env.DAIDAI_TEST_BUILD}/game/VillageRules.js`);

function createLegacyHeroVillage(...args) {
    const state = createGame(...args);
    delete state.heroCards;
    delete state.selectedHeroes;
    delete state.patrol.skillCards;
    return state;
}
module.exports = { createLegacyHeroVillage };
