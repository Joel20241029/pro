const { createLegacyHeroVillage } = require('./helpers/legacy-hero-village.cjs');
const assert = require('node:assert/strict');
const { test } = require('node:test');
const read = name => require(`${process.env.DAIDAI_TEST_BUILD}/${name}.js`);
const { ZHAIYI: C } = read('config/ZhaiyiHeroConfig');
const { RULE } = read('config/RuleConfig');
const { HERO, SONGLEI } = read('config/HeroConfig');
const { ZhaiyiSortie, effectiveEnemyMaxHp } = read('game/ZhaiyiSortie');
const { appearanceSeed } = read('game/EnemySeed');
const { pointAt, PATH_LENGTH, BattleSimulation } = read('game/BattleSimulation');
const { applyCommand } = read('game/VillageRules');
const { generateWave } = read('game/WaveGenerator');
const { validateState } = read('storage/StateValidation');
const ticks = seconds => Math.round(seconds / RULE.step);

function enemy(kind = 'enemy_raider') {
    return { seq: 101, kind, appearanceSeed: 17, hp: 1000, maxHp: 1000,
        progress: PATH_LENGTH - 80, walkDistance: 0, speed: 0, slow: 0, slowTicks: 0, born: 0, summoned: 0 };
}

test('recruits Zhaiyi at the configured milestone and preserves single and triple lineup snapshots', () => {
    for (const ids of [[C.actorId], [HERO.actorId, SONGLEI.actorId, C.actorId]]) {
        const state = createLegacyHeroVillage(19);
        assert.throws(() => applyCommand(state, { type: 'RECRUIT_ZHAIYI' }), /22/);
        state.completed = state.legacy.bestNight = 22;
        state.day = 23;
        state.coins = 400;
        state.wave = generateWave(state);
        applyCommand(state, { type: 'RECRUIT_SONGLEI' });
        const before = state.coins;
        applyCommand(state, { type: 'RECRUIT_ZHAIYI' });
        assert.equal(state.coins, before - C.recruitment.coins);
        assert.throws(() => applyCommand(state, { type: 'RECRUIT_ZHAIYI' }), /已加入/);
        applyCommand(state, { type: 'SET_HERO_TEAM', ids });
        applyCommand(state, { type: 'NIGHT' });
        const restored = JSON.parse(JSON.stringify(state));
        validateState(restored);
        delete restored.night.heroFieldRules;
        const battle = new BattleSimulation(restored);
        assert(battle.zhaiyi);
        assert.equal(battle.heroReady(C.actorId), ids.length === 1);
        battle.enemies = [{...enemy(), progress: battle.road.length - 80, roadVersion: restored.night.roadVersion, roadLane: 0}];
        battle.enemies[0].maxHp = battle.enemies[0].hp = 1000000;
        battle.base.wave.entries = [];
        battle.base.towers.forEach(tower => tower.operator = null);
        const feedback = new Set();
        let seenReturning = false, seenRest = false;
        for (let tick = 0; tick < 1200; tick++) {
            battle.step();
            battle.feedback.forEach(event => feedback.add(event.type));
            seenReturning ||= battle.zhaiyi.phase === 'returning';
            seenRest ||= battle.zhaiyi.phase === 'resting';
        }
        assert(feedback.has('zhaiyiHit') && feedback.has('zhaiyiAura'));
        assert(seenReturning && seenRest);
    }
});

test('aura charges only during continuous range contact and uses the original enemy maximum', () => {
    const actor = new ZhaiyiSortie(20), victim = enemy();
    Object.assign(actor.position, pointAt(PATH_LENGTH - 100));
    actor.position.x = 300;
    const near = { enemy: victim, at: { ...actor.position, x: actor.position.x + C.aura.radius } };
    const far = { ...near, at: { ...near.at, x: near.at.x + 1 } };
    victim.hp = 850;
    victim.zhaiyiWeakness = { until: 300 };
    const interval = ticks(C.aura.seconds);
    assert.equal(actor.isAuraContact(victim.seq), false);
    for (let i = 1; i < interval; i++) {
        assert.equal(actor.pulseAura([near]), null);
        assert.equal(actor.isAuraContact(victim.seq), true);
    }
    assert.equal(actor.pulseAura([far]), null);
    assert.equal(actor.isAuraContact(victim.seq), false);
    assert.equal(victim.zhaiyiWeakness.until, 300);
    for (let i = 1; i < interval; i++) assert.equal(actor.pulseAura([near]), null);
    assert.equal(actor.pulseAura([near]).hurt[0].hp, 840);
    assert.equal(effectiveEnemyMaxHp(victim, 150), 900);
    assert.equal(effectiveEnemyMaxHp(victim, 300), 1000);
    assert.equal(victim.hp, 840);
    actor.advance(interval, [], { at: actor.position, retreat: true });
    assert.equal(actor.isAuraContact(victim.seq), false);
    assert.equal(actor.pulseAura([near]), null);
});

test('a successful smash clamps immediately, refreshes without stacking, and uses reduced boss pressure', () => {
    const bossKind = Object.entries(read('config/EnemyConfig').ENEMIES).find(([, def]) => def.boss)[0];
    for (const [kind, lowered] of [['enemy_raider', 900], [bossKind, 970]]) {
        const actor = new ZhaiyiSortie(20), victim = enemy(kind);
        Object.assign(actor.position, pointAt(PATH_LENGTH - 100));
        const target = { enemy: victim, at: { x: actor.position.x, y: actor.position.y - 24 } };
        const strikeTick = ticks(C.contactSeconds);
        const secondStrike = ticks(C.intervalSeconds) + strikeTick;
        while (![strikeTick, secondStrike].every(t => appearanceSeed(0x5a484149, victim.appearanceSeed, victim.seq, t) % 100 < 20))
            victim.appearanceSeed++;
        for (let tick = 0; tick <= secondStrike; tick++) {
            const hit = actor.advance(tick, [target]);
            if (tick === strikeTick || tick === secondStrike) {
                assert(hit?.weakened);
                assert.equal(victim.maxHp, 1000);
                assert.equal(effectiveEnemyMaxHp(victim, tick), lowered);
                assert.equal(victim.hp, lowered - (tick === secondStrike ? 20 : 0));
                assert.equal(victim.zhaiyiWeakness.until, tick + ticks(C.weakness.seconds));
            }
        }
        assert.equal(effectiveEnemyMaxHp(victim, victim.zhaiyiWeakness.until), 1000);
        assert.equal(victim.hp, lowered - 20);
    }
});
