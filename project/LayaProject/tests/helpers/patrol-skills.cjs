const read = name => require(`${process.env.DAIDAI_TEST_BUILD}/${name}.js`);
const { applyCommand } = read('game/VillageRules');
const { cardDrawSerial } = read('game/CardDraw');

// Exercise existing combat and UI expectations after the relevant skills have been earned.
// Fixture funding preserves the balances established by each test.
function learnPatrol(state) {
    if (state.patrol.skillCards.starter)
        applyCommand(state, { type: 'DRAW_CARDS', size: 1, starter: true, previousSerial: cardDrawSerial(state) });
    return state;
}

// Represent a night already committed by the previous release. The current day
// command cannot create this snapshot.
function legacyRapidNight(state) {
    applyCommand(state, { type: 'NIGHT' });
    const { patrol, night } = state;
    if (patrol.skillCards) patrol.skillCards.skills.rapid = { stars: 1, cards: 0 };
    patrol.mode = night.patrolMode = 'rapid';
    delete night.patrolSpin;
    delete night.patrolSpinEntry;
    return state;
}

module.exports = { learnPatrol, legacyRapidNight };
