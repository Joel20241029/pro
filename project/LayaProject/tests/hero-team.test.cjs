const assert = require('node:assert/strict');
const { test } = require('node:test');
const read = name => require(`${process.env.DAIDAI_TEST_BUILD}/${name}.js`);
const { HERO, SONGLEI } = read('config/HeroConfig');
const { DELIVERY_HERO } = read('config/DeliveryHeroConfig');
const { ZHAO } = read('config/ZhaoHeroConfig');
const { ERNAN } = read('config/ErnanHeroConfig');
const { HERO_TEAM } = read('config/HeroTeamConfig');
const { RULE } = read('config/RuleConfig');
const { BattleSimulation, PATH_LENGTH } = read('game/BattleSimulation');
const { selectedHeroes } = read('game/HeroTeam');
const { createGame, applyCommand } = read('game/VillageRules');
const { generateWave } = read('game/WaveGenerator');
const { validateState } = read('storage/StateValidation');

function recruitedVillage() {
    const state = createGame(31);
    state.completed = state.legacy.bestNight = ERNAN.recruitment.waves;
    state.day = state.completed + 1;
    state.wave = generateWave(state);
    state.coins = DELIVERY_HERO.recruitment.coins + SONGLEI.recruitment.coins + ZHAO.recruitment.coins + ERNAN.recruitment.coins;
    for (const type of ['RECRUIT_DELIVERY', 'RECRUIT_SONGLEI', 'RECRUIT_ZHAO', 'RECRUIT_ERNAN'])
        applyCommand(state, { type });
    return state;
}

test('hero selection allows one to three distinct recruited members and snapshots their order independently', () => {
    const fresh = createGame(31);
    assert.deepEqual(selectedHeroes(fresh), [HERO.actorId]);
    for (const ids of [[], [HERO.actorId, HERO.actorId], [HERO.actorId, ZHAO.actorId], [HERO.actorId, ,]]) {
        assert.throws(() => applyCommand(fresh, { type: 'SET_HERO_TEAM', ids }), /请选择/);
        assert.equal(fresh.selectedHeroes, undefined);
    }
    const state = recruitedVillage();
    assert.throws(() => applyCommand(state, { type: 'SET_HERO_TEAM', ids: [HERO.actorId, SONGLEI.actorId, ZHAO.actorId, ERNAN.actorId] }), /请选择/);
    const ids = [ZHAO.actorId, DELIVERY_HERO.actorId, SONGLEI.actorId];
    applyCommand(state, { type: 'SET_HERO_TEAM', ids });
    assert.notEqual(state.selectedHeroes, ids);
    applyCommand(state, { type: 'NIGHT' });
    const saved = JSON.parse(JSON.stringify(state));
    validateState(saved);
    assert.deepEqual(saved.night.activeHeroes, ids);
    assert.equal(saved.night.heroTeamRules, HERO_TEAM.rules);
    assert.equal(saved.night.activeHero, undefined);
    assert.notEqual(state.night.activeHeroes, state.selectedHeroes);
    assert.throws(() => applyCommand(state, { type: 'SET_HERO_TEAM', ids: ids.slice(0, 2) }), /白天/);
    assert.throws(() => validateState({ ...saved, selectedHero: ERNAN.actorId }), /出战名单/);
    for (const update of [{ activeHero: HERO.actorId }, { heroTeamRules: undefined }, { zhaoReturn: undefined }, { deliveryPatrol: undefined }])
        assert.throws(() => validateState({ ...saved, night: { ...saved.night, ...update } }), /快照无效/);
});

test('legacy solo selection and a single-member new selection keep the same replay', () => {
    const old = recruitedVillage(), current = structuredClone(old);
    applyCommand(old, { type: 'SELECT_HERO', id: SONGLEI.actorId });
    applyCommand(current, { type: 'SET_HERO_TEAM', ids: [SONGLEI.actorId] });
    applyCommand(old, { type: 'NIGHT' });
    applyCommand(current, { type: 'NIGHT' });
    validateState(old);
    validateState(current);
    assert.deepEqual(current.night, old.night);
    const prior = new BattleSimulation(old), next = new BattleSimulation(current);
    assert(prior.heroReady(SONGLEI.actorId));
    assert.equal(prior.meleeHero(SONGLEI.actorId), prior.hero);
    assert.equal(prior.songLei, null);
    for (let step = 0; step < 1200 && !prior.outcome; step++) {
        prior.step();
        next.step();
        assert.deepEqual(next.feedback, prior.feedback);
    }
    assert.equal(next.outcome, prior.outcome);
});

function traceTeam(ids) {
    const state = recruitedVillage();
    applyCommand(state, { type: 'SET_HERO_TEAM', ids });
    applyCommand(state, { type: 'NIGHT' });
    const battle = new BattleSimulation(state);
    // Keep durable targets on the road so the assertions can observe several whole rotations.
    battle.enemies = [12, 48, 92, 135, 190].map((offset, index) => ({
        seq: index + 1000, kind: 'enemy_raider', appearanceSeed: index + 19,
        progress: PATH_LENGTH - offset, walkDistance: 0, maxHp: 100000, hp: 100000,
        speed: 0, slow: 0, slowTicks: 0, born: 0, summoned: 0
    }));
    battle.base.wave.entries = [];
    battle.base.towers.forEach(tower => tower.operator = null);
    const phases = () => ids.map(id => {
        if (!battle.heroReady(id)) return 'waiting';
        if (id === DELIVERY_HERO.actorId) return battle.delivery.phase;
        if (id === ZHAO.actorId) return battle.zhao.phase;
        if (id === ERNAN.actorId) return 'continuous';
        return battle.meleeHero(id).phase;
    });
    const timings = { depart: [], return: [], rest: [] }, sources = new Set(), events = new Set();
    let together = false;
    for (let step = 0; step < 2100; step++) {
        const before = phases();
        battle.step();
        const after = phases();
        together ||= after.every(phase => phase !== 'waiting' && phase !== 'resting');
        ids.forEach((id, index) => {
            if (before[index] === after[index]) return;
            if (before[index] === 'waiting' || before[index] === 'resting') timings.depart.push([id, step]);
            if (after[index] === 'resting') timings.rest.push([id, step]);
            if (after[index] === 'returning' || before[index] === 'fighting' && ['walkingBack', 'ridingBack'].includes(after[index]))
                timings.return.push([id, step]);
        });
        for (const event of battle.feedback) {
            events.add(event.type);
            if (event.type === 'heroHit') sources.add(event.actorId);
        }
    }
    assert(together, 'all three members must overlap in the field');
    assert.deepEqual(timings.depart.slice(0, ids.length), ids.map((id, index) => [id, Math.round(HERO_TEAM.entrySeconds * index / RULE.step)]));
    const gap = Math.ceil(HERO_TEAM.separationSeconds / RULE.step);
    for (const kind of ['depart', 'return', 'rest']) {
        assert(timings[kind].length > 2, `not enough ${kind} transitions`);
        assert(timings[kind].slice(1).every(([, tick], index) => tick - timings[kind][index][1] >= gap), `${kind} spacing`);
    }
    return { timings, sources, events };
}

test('two ranged heroes and the doctor act and rotate independently with one replay clock', () => {
    const ids = [ZHAO.actorId, DELIVERY_HERO.actorId, SONGLEI.actorId];
    const result = traceTeam(ids);
    assert.deepEqual(traceTeam(ids), result);
    assert.deepEqual([...result.sources], [SONGLEI.actorId]);
    for (const type of ['deliveryThrow', 'deliveryHit', 'zhaoLaunch', 'zhaoHit']) assert(result.events.has(type), type);
});

test('both close-range heroes emit separately attributed hits and Ernan never rotates off the field', () => {
    const result = traceTeam([HERO.actorId, SONGLEI.actorId, ERNAN.actorId]);
    assert.deepEqual(new Set(result.sources), new Set([HERO.actorId, SONGLEI.actorId]));
    assert(result.events.has('ernanHit'));
    assert.equal(result.timings.depart.filter(([id]) => id === ERNAN.actorId).length, 1);
    assert(![...result.timings.return, ...result.timings.rest].some(([id]) => id === ERNAN.actorId));
});
