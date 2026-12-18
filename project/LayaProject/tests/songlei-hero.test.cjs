const { createLegacyHeroVillage } = require('./helpers/legacy-hero-village.cjs');
const { test } = require('node:test');
const assert = require('node:assert/strict');
const read = name => require(`${process.env.DAIDAI_TEST_BUILD}/${name}.js`);
const { HERO, SONGLEI, SLOWER_HERO_SORTIE } = read('config/HeroConfig');
const { HERO_SKILLS } = read('config/HeroSkillConfig');
const { RULE } = read('config/RuleConfig');
const { RESOURCE_CONTRACT } = read('config/ResourceManifest');
const { BattleSimulation, PATH_LENGTH, pointAt } = read('game/BattleSimulation');
const { HeroSortie, paralyzed } = read('game/HeroSortie');
const { generateWave } = read('game/WaveGenerator');
const { applyCommand } = read('game/VillageRules');
const { validateState } = read('storage/StateValidation');
const { appearanceSeed } = read('game/EnemySeed');
const { CombatPresentation } = read('view/CombatPresentation');
const { FEEDBACK } = read('view/config/FeedbackConfig');

const recruit = { type: 'RECRUIT_SONGLEI' };
const select = { type: 'SELECT_HERO', id: SONGLEI.actorId };
const hitTick = Math.ceil(Math.round(SONGLEI.interval / RULE.step) / HERO.attackFrames);

function eligible() {
    const state = createLegacyHeroVillage(31);
    state.completed = state.legacy.bestNight = SONGLEI.recruitment.waves;
    state.day = state.completed + 1;
    state.wave = generateWave(state);
    state.coins = SONGLEI.recruitment.coins;
    return state;
}

function monster(seq, progress, seed, kind = 'enemy_raider') {
    return { seq, kind, appearanceSeed: seed, progress, hp: 160, maxHp: 160, speed: 0,
        walkDistance: 0, slow: 0, slowTicks: 0, born: 0, summoned: 0 };
}

test('Song Lei unlocks once, validates with old villages, and is the only hero in his night replay', () => {
    const old = createLegacyHeroVillage(12);
    validateState(old);
    assert.throws(() => applyCommand(old, recruit), /守住/);
    assert.throws(() => applyCommand(old, select), /尚未加入/);
    const s = eligible();
    s.coins--;
    assert.throws(() => applyCommand(s, recruit), /尔币不足/);
    assert.equal(s.coins, SONGLEI.recruitment.coins - 1);
    s.coins++;
    applyCommand(s, recruit);
    assert.deepEqual([s.coins, s.songLeiUnlocked, s.selectedHero], [0, true, undefined]);
    assert.throws(() => applyCommand(s, recruit), /已加入/);
    applyCommand(s, select);
    applyCommand(s, { type: 'NIGHT' });
    const restored = JSON.parse(JSON.stringify(s));
    validateState(restored);
    const battle = new BattleSimulation(restored);
    assert.equal(battle.hero.actorId, SONGLEI.actorId);
    assert.equal(battle.delivery, null);
    assert.throws(() => applyCommand(restored, { type: 'SELECT_HERO', id: HERO.actorId }), /备战/);
    delete restored.songLeiUnlocked;
    assert.throws(() => validateState(restored), /出战英雄/);
});

test('electrical hit tries the furthest-progress living target and switches on proc', () => {
    let ordinaryProcs = 0;
    for (let seed = 1; seed <= 400; seed++) {
        const sortie = new HeroSortie(9, true, SLOWER_HERO_SORTIE, true, SONGLEI.actorId);
        const progress = PATH_LENGTH - 80;
        const at = pointAt(progress);
        Object.assign(sortie.position, at);
        const early = monster(1, progress, seed + 600);
        const nearGate = monster(2, progress + 30, seed);
        const candidates = [{ enemy: early, at }, { enemy: nearGate, at: pointAt(nearGate.progress) }];
        const strikes = [];
        for (let tick = 0; tick <= hitTick; tick++) {
            const hit = sortie.advance(tick, candidates);
            if (hit) strikes.push(hit);
        }
        assert.equal(strikes.length, 1);
        assert.deepEqual(strikes[0].hurt.map(e => e.seq), [nearGate.seq]);
        assert.equal(strikes[0].electric, true);
        assert.equal(early.hp, early.maxHp);
        if (!paralyzed(nearGate, hitTick)) continue;
        ordinaryProcs++;
        assert.equal(nearGate.paralyzedUntil, hitTick + Math.round(SONGLEI.paralysis.seconds / RULE.step));
        const after = [];
        for (let tick = hitTick + 1; tick <= hitTick * 5; tick++) {
            const hit = sortie.advance(tick, candidates);
            if (hit?.hurt.length) after.push(hit.hurt[0].seq);
        }
        assert.equal(after[0], early.seq);
    }
    assert(ordinaryProcs > 90 && ordinaryProcs < 150, `Unexpected proc rate: ${ordinaryProcs}/400`);
});

test('an enemy paralyzed on the crossing step waits at the gate while its neighbor moves', () => {
    assert.equal(SONGLEI.paralysis.seconds / RULE.battleSpeed, 2.4);
    assert.equal(SONGLEI.paralysis.bossSeconds / RULE.battleSpeed, 1);
    const s = eligible();
    applyCommand(s, recruit); applyCommand(s, select); applyCommand(s, { type: 'NIGHT' }); delete s.night.roadVersion; delete s.night.heroFieldRules;
    delete s.night.heroDecisionRules;
    s.wave.entries = [];
    s.towers.forEach(tower => tower.kind = null);
    const battle = new BattleSimulation(s);
    Object.assign(battle.hero.position, pointAt(PATH_LENGTH - 20));
    const crossingTick = battle.hero.strikeTicks[0];
    let seed = 1;
    while (appearanceSeed(0x50415241, seed, 8, crossingTick, 0) % 100 >= HERO_SKILLS.songlei.chance) seed++;
    const speed = 20;
    const atGate = { ...monster(8, PATH_LENGTH - (crossingTick + 1) * speed * RULE.step + .01, seed), speed };
    const second = { ...monster(9, PATH_LENGTH - 180, 89), speed: 13 };
    battle.enemies = [atGate, second];
    const before = battle.gate;
    while (battle.tick <= crossingTick) battle.step();
    assert(paralyzed(atGate, battle.tick));
    assert.equal(battle.gate, before);
    const progress = atGate.progress, neighbor = second.progress, until = atGate.paralyzedUntil;
    while (battle.tick < until) battle.step();
    assert.equal(atGate.progress, progress);
    assert(second.progress > neighbor);
    battle.step();
    assert(battle.gate < before);
    assert(!battle.enemies.includes(atGate));

    let legacySeed = 1;
    while (appearanceSeed(0x50415241, legacySeed, 8, hitTick, 0) % 100 >= SONGLEI.paralysis.chancePercent) legacySeed++;
    const boss = monster(8, PATH_LENGTH - 40, legacySeed, 'enemy_chief');
    const hero = new HeroSortie(9, true, SLOWER_HERO_SORTIE, true, SONGLEI.actorId);
    const point = pointAt(boss.progress);
    Object.assign(hero.position, point);
    for (let tick = 0; tick <= hitTick; tick++) hero.advance(tick, [{ enemy: boss, at: point }]);
    assert.equal(boss.paralyzedUntil, hitTick + Math.round(SONGLEI.paralysis.bossSeconds / RULE.step));
});

test('only electric contact is retained for the lightning lifespan without monster recoil', () => {
    const feedback = new CombatPresentation();
    const at = pointAt(PATH_LENGTH - 60), first = monster(1, PATH_LENGTH - 45, 21);
    const second = monster(2, PATH_LENGTH - 55, 22);
    feedback.sync({ enemies: [first, second] }, [
        { type: 'heroHit', at, hurt: [first], direction: 'DOWN', strike: 0, electric: true },
        { type: 'heroHit', at, hurt: [second], direction: 'DOWN', strike: 1 }
    ]);
    feedback.advance(FEEDBACK.electricImpactSeconds - .02);
    const impact = feedback.heroImpact(first.seq, 1.1);
    assert.equal(impact.electric, true);
    assert.equal(impact.age, FEEDBACK.electricImpactSeconds - .02);
    assert.equal(Math.hypot(impact.x, impact.y), 0);
    assert.equal(feedback.heroImpact(second.seq, 1.1), undefined);
    feedback.advance(.03);
    assert.equal(feedback.heroImpact(first.seq, 1.1), undefined);
});

test('Song Lei uses three baked directions and keeps his prep portrait in the village contract', () => {
    const { village } = RESOURCE_CONTRACT;
    for (const direction of ['down', 'up', 'right']) {
        const root = `hero_songlei_${direction}`;
        assert(village.frames.includes(root + '_idle'));
        for (const [action, count] of [['walk', 6], ['single_attack', 5]]) {
            const clip = require('../../../res/animations.json').animations.find(c => c.id === root + '_' + action);
            const order = Array.from({ length: count }, (_, i) => root + '_' + action + '_' + i);
            if (action === 'single_attack') order[count - 1] = root + '_idle';
            assert.deepEqual(clip.frameIds, order);
            assert(order.every(id => village.frames.includes(id)));
            assert.equal(clip.restFrame, root + '_idle');
            assert.equal(clip.fps, count);
            if (action === 'single_attack') assert.equal(clip.contactFrame, 2);
        }
        for (const action of ['walk', 'single_attack']) assert(village.clips.includes(`${root}_${action}`));
        assert(!village.frames.some(frame => frame.startsWith(`${root}_attack_`)));
        assert(!village.clips.includes(`${root}_attack`));
    }
    assert(![...village.frames, ...village.clips].some(id => id.startsWith('hero_songlei_left_')));
    assert(village.frames.includes(SONGLEI.portrait));
});
