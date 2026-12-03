const assert = require('node:assert/strict');
const { test } = require('node:test');
const load = name => require(`${process.env.DAIDAI_TEST_BUILD}/${name}.js`);
const { XUCHAO: C, XUCHAO_RULES, XUCHAO_LEGACY_RULES } = load('config/XuchaoHeroConfig');
const { ENEMIES, RULE } = load('game/GameConfig');
const { createGame, applyCommand } = load('game/VillageRules');
const { heroCardPool } = load('game/HeroCollection');
const { generateWave } = load('game/WaveGenerator');
const { BattleSimulation } = load('game/BattleSimulation');
const { validateState } = load('storage/StateValidation');
const { XuchaoSortie } = load('game/XuchaoSortie');
const { DailyTaskCombat } = load('game/DailyTaskCombat');
const { roadFor } = load('game/BattleRoad');

const fresh = () => {
    const state = createGame(43);
    state.day = C.recruitment.waves + 1;
    state.legacy.bestNight = state.completed = state.day - 1;
    state.wave = generateWave(state);
    return state;
};

test('点徐超复用招募与队伍席位，只有出战新夜保存同伴伤害', () => {
    assert(!heroCardPool(C.recruitment.waves - 1).some(card => card.actorId === C.actorId));
    assert(heroCardPool(C.recruitment.waves).some(card => card.actorId === C.actorId));
    const state = fresh();
    state.heroCards.living[C.actorId] = { generation: 1, stars: 2, years: 30, lived: 0 };
    state.heroCards.generations[C.actorId] = 1;
    applyCommand(state, { type: 'SET_HERO_TEAM', ids: [C.actorId] });
    applyCommand(state, { type: 'NIGHT' });
    validateState(state);
    assert.equal(state.night.activeHero, C.actorId);
    assert.equal(state.night.xuchao.rules, XUCHAO_RULES);
    assert(state.night.xuchao.summonDamage > C.summon.damage);
    assert(new BattleSimulation(state).xuchao);
    const previousNight = structuredClone(state);
    previousNight.night.xuchao.rules = XUCHAO_LEGACY_RULES;
    validateState(previousNight);
    assert(new BattleSimulation(previousNight).xuchao);
    const unknownNight = structuredClone(state);
    unknownNight.night.xuchao.rules = 'XUCHAO_UNKNOWN';
    assert.throws(() => validateState(unknownNight), /点徐超/);
    assert.throws(() => new BattleSimulation(unknownNight), /点徐超/);
    const invalid = structuredClone(state);
    delete invalid.night.xuchao;
    assert.throws(() => validateState(invalid), /点徐超/);
    const old = fresh();
    applyCommand(old, { type: 'SET_HERO_TEAM', ids: [] });
    applyCommand(old, { type: 'NIGHT' });
    validateState(old);
    assert.equal(old.night.xuchao, undefined);
    assert.equal(new BattleSimulation(old).xuchao, null);
});

test('入场不移动或攻击，发射触发强化，吞噬只结算一次且 Boss 免疫', () => {
    const road = roadFor();
    const caster = new XuchaoSortie(C.damage, { rules: XUCHAO_RULES, summonDamage: C.summon.damage }, road, 1, 25);
    caster.buffRandom.range = () => 0;
    let rolls = 0;
    caster.devourRandom.range = () => { rolls++; return 0; };
    const start = Math.round(C.summon.spawnSeconds / RULE.step);
    const at = road.pointAt(road.length - 75);
    const bossKind = Object.keys(ENEMIES).find(k => ENEMIES[k].boss);
    const target = (seq, kind) => ({ at: { ...at, x: at.x - 20 }, enemy: { seq, kind, hp: 1000, progress: 0 } });
    const enemy = target(1, 'enemy_raider');
    const before = structuredClone(caster.position);
    assert.deepEqual(caster.advance(start - 1, [enemy], { at, target: enemy }), []);
    assert.deepEqual(caster.position, before);
    Object.assign(caster.owner.position, at);
    Object.assign(caster.summon.position, at);
    const order = { at, target: enemy };
    let hits = [];
    for (let tick = start; tick < start + 35; tick++) hits.push(...caster.advance(tick, [enemy], order));
    assert.equal(hits.filter(e => e.swallowed).length, 1);
    assert.equal(enemy.enemy.hp, 0);
    assert.equal(rolls, 1);
    const tasks = new DailyTaskCombat();
    tasks.observe(hits);
    assert.equal(tasks.totalKills, 1);
    assert(caster.buffUntil > start);
    const boss = target(2, bossKind);
    hits = [];
    const later = start + Math.ceil((C.summon.devourCooldown + C.summon.interval) / RULE.step);
    for (let tick = later; tick < later + 30; tick++) hits.push(...caster.advance(tick, [boss], { at, target: boss }));
    assert(hits.some(e => e.source === 'summon'));
    assert(hits.some(e => e.source === 'wave'));
    assert(hits.every(e => !e.swallowed));
    assert.equal(rolls, 1);
    assert(boss.enemy.hp > 0);
    assert(boss.enemy.hp < 1000);
});

test('新夜吞噬在第 5 秒恢复判定，已开始的旧夜仍为 30 秒', () => {
    const road = roadFor();
    const at = road.pointAt(road.length - 75);
    const start = Math.round(C.summon.spawnSeconds / RULE.step);
    for (const [rules, seconds] of [[XUCHAO_RULES, 5], [XUCHAO_LEGACY_RULES, 30]]) {
        const caster = new XuchaoSortie(C.damage, { rules, summonDamage: C.summon.damage }, road, 1, 25);
        let rolls = 0;
        caster.devourRandom.range = () => { rolls++; return 0; };
        Object.assign(caster.owner.position, at);
        Object.assign(caster.summon.position, at);
        const contact = tick => {
            const enemy = { seq: tick, kind: 'enemy_raider', hp: 1000 };
            const target = { at, enemy };
            caster.summonAttack = { start: tick - 1, hit: tick, finish: tick + 1, seq: enemy.seq, aim: at };
            return caster.advance(tick, [target], { at }).find(e => e.source === 'summon');
        };
        const ready = start + Math.round(seconds / RULE.step);
        assert.equal(contact(start).swallowed, true);
        assert.equal(contact(ready - 1).swallowed, false);
        assert.equal(rolls, 1);
        assert.equal(contact(ready).swallowed, true);
        assert.equal(rolls, 2);
    }
});
