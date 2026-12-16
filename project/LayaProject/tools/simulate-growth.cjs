// Simulate a fixed spending strategy with ordinary starter cards and six independent towers.
// DAIDAI_TEST_BUILD points to a CommonJS build in Downloads. No inventory or lifespan grants.
const root = process.env.DAIDAI_TEST_BUILD;
if (!root) throw new Error('Set DAIDAI_TEST_BUILD to the CommonJS project build under Downloads');
const { createGame, applyCommand, economy, finishNight, capacity } = require(root + '/game/VillageRules');
const { populationCounts } = require(root + '/game/Population');
const { earnCoins } = require(root + '/game/VillageStateOps');
const { ownsTowerAmmo } = require(root + '/game/GameState');
const { BattleSimulation } = require(root + '/game/BattleSimulation');
const { gateCapacity, repairCost, upgradeCost, residentialUpgradeReason } = require(root + '/game/Growth');
const { validateState } = require(root + '/storage/StateValidation');
const { TOWER_BUILD_COINS, STARTER_AMMO } = require(root + '/config/DefenseConfig');
const { RULE, ENEMIES } = require(root + '/game/GameConfig');
const { DEFAULT_TACTIC } = require(root + '/config/TacticConfig');
const { HERO } = require(root + '/config/HeroConfig');

// Exercise the actual opening commands so the session comparison can repeat the same sequence.
const opening = [
    { type: 'DRAW_CARDS', size: 1, starter: true, previousSerial: 0 },
    { type: 'SPEND_HERO_CARDS', id: HERO.actorId, stars: 0, generation: 0 },
    { type: 'SET_HERO_TEAM', ids: [HERO.actorId] },
    { type: 'TACTIC_EQUIP', id: DEFAULT_TACTIC }
];

function play(seed, nights = 300, verbose = false, options = {}) {
    const s = createGame(seed), log = [];
    let maxPeople = 0, maxEnemies = 0, upgrades = 0, leakNights = 0, totalBattleSeconds = 0, claimed = 0;
    for (const command of opening) applyCommand(s, command);
    for (let d = 0; d < nights; d++) {
        if (s.phase === 'DAWN') applyCommand(s, { type: 'FINALIZE' });
        // Model an explicit choice on each panel. Unclaimed net labor is not spendable.
        if (options.claimLabor !== false && s.population.pending) {
            claimed += s.population.pending;
            earnCoins(s, s.population.pending);
            s.population.pending = 0;
        }
        delete s.population.notice;
        const { total, workers, young, elder, net } = populationCounts(s);
        if (total >= capacity(s) - 1 && !residentialUpgradeReason(s)) {
            applyCommand(s, { type: 'BUILD', kind: 'HOUSE' });
            upgrades++;
        }
        for (const [index, tower] of s.towers.entries()) {
            if (!tower.kind && s.coins >= TOWER_BUILD_COINS)
                applyCommand(s, { type: 'TOWER', index, kind: STARTER_AMMO[0] });
            const kind = options.towerKind;
            if (tower.kind && kind && kind !== tower.kind && ownsTowerAmmo(s, kind))
                applyCommand(s, { type: 'TOWER', index, kind });
        }
        // Keep the prior square-root upgrade target. Spend on lower-level towers first.
        const target = Math.max(2, Math.ceil(Math.sqrt(s.day) * .9) + 1);
        for (const [index, tower] of [...s.towers.entries()].sort((a, b) => a[1].level - b[1].level)) {
            if (tower.kind && tower.level < target && s.coins >= upgradeCost('TOWER', tower.level).coins) {
                applyCommand(s, { type: 'UPGRADE', index });
                upgrades++;
            }
        }
        if ((s.gateLevel < Math.ceil(target / 2) || s.gateLevel < target && s.gate < gateCapacity(s) * .8) &&
            s.coins >= upgradeCost('GATE', s.gateLevel).coins) {
            applyCommand(s, { type: 'BUILD', kind: 'GATE' });
            upgrades++;
        }
        while (s.gate < gateCapacity(s) * .95 && s.coins >= repairCost(s)) applyCommand(s, { type: 'REPAIR' });
        const gateBefore = s.gate;
        validateState(s);
        applyCommand(s, { type: 'NIGHT' });
        const b = new BattleSimulation(s);
        while (!b.outcome && b.tick < 12000) {
            if (options.useSkill !== false && (b.enemies.some(e => ENEMIES[e.kind].boss) || b.enemies.length >= 10)) b.bell();
            b.step();
            b.feedback.length = 0;
            maxEnemies = Math.max(maxEnemies, b.enemies.length);
        }
        if (!b.outcome) throw new Error('battle did not finish');
        if (b.gate < gateBefore) leakNights++;
        totalBattleSeconds += b.tick * RULE.step;
        maxPeople = Math.max(maxPeople, total);
        const row = { day: s.day, coins: s.coins, pop: total, workers, children: young, elder, net, pending: s.population.pending,
            baseReward: economy(s).total, houses: s.houses, capacity: capacity(s), gateLevel: s.gateLevel,
            towers: s.towers.map(t => t.level), gate: b.gate, outcome: b.outcome };
        if (verbose || s.day % 50 === 0 || b.outcome === 'LOSE') log.push(row);
        finishNight(s, b.gate, b.special?.coins);
        validateState(s);
        if (b.outcome === 'LOSE') break;
    }
    const fought = s.completed + Number(s.phase === 'GAME_OVER');
    return { seed, completed: s.completed, births: s.stats.births, retired: s.stats.retirees, upgrades, maxPeople, maxEnemies,
        leakNights, claimed, pending: s.population.pending, averageBattleSeconds: fought ? totalBattleSeconds / fought : 0, log };
}

if (require.main === module) {
    for (const seed of [1, 2, 3, 11, 123]) console.log(JSON.stringify(play(seed, Number(process.argv[2] || 300), !!process.env.VERBOSE)));
}
module.exports = { play };
