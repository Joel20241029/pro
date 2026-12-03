const read = name => require(`${process.env.DAIDAI_TEST_BUILD}/${name}.js`);
const { applyCommand } = read('game/VillageRules');
const { cardDrawSerial } = read('game/CardDraw');
const { CARD_DRAW } = read('config/CardDrawConfig');

// Exercise existing combat and UI expectations after the relevant skills have been earned.
// Fixture funding preserves the balances established by each test.
function learnPatrol(state, rapid = false) {
    if (state.patrol.skillCards.starter)
        applyCommand(state, { type: 'DRAW_CARDS', size: 1, starter: true, previousSerial: cardDrawSerial(state) });
    if (rapid && !state.patrol.skillCards.skills.rapid) {
        const balance = state.coins;
        state.coins += CARD_DRAW.price;
        applyCommand(state, { type: 'DRAW_CARDS', size: 1, starter: false, previousSerial: cardDrawSerial(state) });
        state.coins = balance;
    }
    return state;
}

module.exports = { learnPatrol };
