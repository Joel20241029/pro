const assert = require('node:assert/strict');
const { test } = require('node:test');
const load = name => require(`${process.env.DAIDAI_TEST_BUILD}/${name}.js`);
const { XUCHAO: C, XUCHAO_DEVOUR, XUCHAO_FIELD_SUMMON, XUCHAO_RULES, XUCHAO_PREVIOUS_RULES, XUCHAO_LEGACY_RULES, XUCHAO_SHORT_COOLDOWN_RULES } = load('config/XuchaoHeroConfig');
const { HERO } = load('config/HeroConfig');
const { ENEMIES, RULE } = load('game/GameConfig');
const { createGame, applyCommand } = load('game/VillageRules');
const { heroCardPool } = load('game/HeroCollection');
const { generateWave } = load('game/WaveGenerator');
const { BattleSimulation } = load('game/BattleSimulation');
const { validateState } = load('storage/StateValidation');
const { XuchaoSortie } = load('game/XuchaoSortie');
const { DailyTaskCombat } = load('game/DailyTaskCombat');
const { roadFor } = load('game/BattleRoad');
const { prepareTestOpening } = load('game/TestTools');
const { NIGHT_PACE } = load('config/RuleConfig');

const fresh = () => {
    const state = createGame(43);
    state.day = C.recruitment.waves + 1;
    state.legacy.bestNight = state.completed = state.day - 1;
    state.wave = generateWave(state);
    return state;
};

test('徐超复用招募与队伍席位，只有出战新夜保存同伴伤害', () => {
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
    assert.equal(state.night.xuchao.arrival, XUCHAO_FIELD_SUMMON);
    assert(state.night.xuchao.summonDamage > C.summon.damage);
    assert(new BattleSimulation(state).xuchao);
    for (const rules of [XUCHAO_LEGACY_RULES, XUCHAO_SHORT_COOLDOWN_RULES]) {
        const previousNight = structuredClone(state);
        delete previousNight.night.xuchao.arrival;
        previousNight.night.xuchao.rules = rules;
        validateState(previousNight);
        assert(new BattleSimulation(previousNight).xuchao);
    }
    const unknownNight = structuredClone(state);
    unknownNight.night.xuchao.rules = 'XUCHAO_UNKNOWN';
    assert.throws(() => validateState(unknownNight), /徐超/);
    assert.throws(() => new BattleSimulation(unknownNight), /徐超/);
    const unknownArrival = structuredClone(state);
    unknownArrival.night.xuchao.arrival = 'FIELD_SUMMON_UNKNOWN';
    assert.throws(() => validateState(unknownArrival), /徐超/);
    const invalid = structuredClone(state);
    delete invalid.night.xuchao;
    assert.throws(() => validateState(invalid), /徐超/);
    const old = fresh();
    applyCommand(old, { type: 'SET_HERO_TEAM', ids: [] });
    applyCommand(old, { type: 'NIGHT' });
    validateState(old);
    assert.equal(old.night.xuchao, undefined);
    assert.equal(new BattleSimulation(old).xuchao, null);
});

test('徐超按席位离村，站稳后用两秒召唤，演出中两人保持待机', () => {
    for (const ids of [[C.actorId], [HERO.actorId, C.actorId]]) {
        const state = fresh();
        for (const id of ids) {
            state.heroCards.living[id] = { generation: 1, stars: 2, years: 30, lived: 0 };
            state.heroCards.generations[id] = 1;
        }
        applyCommand(state, { type: 'SET_HERO_TEAM', ids });
        applyCommand(state, { type: 'NIGHT' });
        const battle = new BattleSimulation(state, undefined, true), caster = battle.xuchao;
        if (ids.length > 1) assert.equal(battle.scheduler.visible(C.actorId), false);
        let walkedUnaccompanied = false;
        for (let i = 0; i < 400 && caster.summonAt === undefined; i++) {
            battle.step();
            assert.equal(caster.spawnProgress(battle.tick), 0);
            walkedUnaccompanied ||= caster.owner.motion === 'walk';
        }
        assert(walkedUnaccompanied);
        assert(battle.road.onBattleRoad(caster.position));
        assert.deepEqual(caster.summon.position, { x: caster.position.x + C.summon.fieldArrival.sideGap, y: caster.position.y });
        const start = battle.tick, anchor = { ...caster.position }, duration = Math.round(2 * battle.normalPace / RULE.step);
        for (let i = 0; i < duration; i++) {
            battle.step();
            assert.equal(caster.owner.motion, 'idle');
            assert.equal(caster.summon.motion, 'idle');
            assert.deepEqual(caster.position, anchor);
            assert.equal(caster.projectile, null);
            assert(!battle.feedback.some(event => event.type === 'xuchaoHit'));
        }
        assert.equal(battle.tick, start + duration);
        assert.equal(caster.spawnProgress(battle.tick), 1);
        battle.step();
        assert(caster.owner.motion !== 'idle' || caster.summon.motion !== 'idle');

        delete state.night.xuchao.arrival;
        const previous = new BattleSimulation(state, undefined, true);
        previous.step();
        assert.deepEqual(previous.xuchao.position, HERO.restPoint);
        assert(previous.xuchao.spawnProgress(previous.tick) > 0);
    }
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
    const later = start + Math.ceil((XUCHAO_DEVOUR[XUCHAO_RULES].cooldown + C.summon.interval) / RULE.step);
    for (let tick = later; tick < later + 30; tick++) hits.push(...caster.advance(tick, [boss], { at, target: boss }));
    assert(hits.some(e => e.source === 'summon'));
    assert(hits.some(e => e.source === 'wave'));
    assert(hits.every(e => !e.swallowed));
    assert.equal(rolls, 1);
    assert(boss.enemy.hp > 0);
    assert(boss.enemy.hp < 1000);
});

test('吞噬按新旧守夜快照读取概率和冷却，命中阈值和冷却恢复时刻准确', () => {
    const road = roadFor();
    const at = road.pointAt(road.length - 75);
    const start = Math.round(C.summon.spawnSeconds / RULE.step);
    for (const [rules, chance, seconds] of [[XUCHAO_RULES, 30, 5], [XUCHAO_PREVIOUS_RULES, 30, 5], [XUCHAO_SHORT_COOLDOWN_RULES, 3, 5], [XUCHAO_LEGACY_RULES, 3, 30]]) {
        const caster = new XuchaoSortie(C.damage, { rules, summonDamage: C.summon.damage }, road, 1, 25);
        let rolls = 0;
        let roll = chance;
        caster.devourRandom.range = limit => { assert.equal(limit, 100); rolls++; return roll; };
        Object.assign(caster.owner.position, at);
        Object.assign(caster.summon.position, at);
        const contact = tick => {
            const enemy = { seq: tick, kind: 'enemy_raider', hp: 1000 };
            const target = { at, enemy };
            caster.summonAttack = { start: tick - 1, hit: tick, finish: tick + 1, seq: enemy.seq, aim: at };
            return caster.advance(tick, [target], { at }).find(e => e.source === 'summon');
        };
        assert.equal(contact(start).swallowed, false);
        roll = chance - 1;
        assert.equal(contact(start + 1).swallowed, true);
        const ready = start + 1 + Math.round(seconds / RULE.step);
        assert.equal(contact(ready - 1).swallowed, false);
        assert.equal(rolls, 2);
        assert.equal(contact(ready).swallowed, true);
        assert.equal(rolls, 3);
    }
});

test('徐超新夜保存18点攻击，V3战场召唤存档保留旧伤害和强化节奏', () => {
    const state = fresh();
    prepareTestOpening(state, C.actorId);
    applyCommand(state, { type: 'NIGHT' });
    validateState(state);
    assert.equal(state.night.heroAttack[C.actorId], 18);
    assert.equal(state.night.xuchao.rules, XUCHAO_RULES);
    assert.equal(state.night.xuchao.summonDamage, 48);
    assert.equal(new BattleSimulation(state).xuchao.damage, 18);

    const prior = structuredClone(state);
    prior.night.heroAttack[C.actorId] = 6;
    prior.night.xuchao.rules = XUCHAO_PREVIOUS_RULES;
    validateState(prior);
    assert.equal(new BattleSimulation(prior).xuchao.damage, 6);
    const forbidden = structuredClone(prior);
    forbidden.night.xuchao.rules = XUCHAO_SHORT_COOLDOWN_RULES;
    assert.throws(() => validateState(forbidden), /召唤规则/);

    const road = roadFor(), at = road.pointAt(road.length - 75);
    const clock = seconds => Math.round(seconds * NIGHT_PACE.normal / RULE.step);
    const kind = Object.keys(ENEMIES).find(id => ENEMIES[id].boss);
    for (const [wave, rule, useClock, damage, gap] of [[6, XUCHAO_PREVIOUS_RULES, clock, 72, 32],
        [18, XUCHAO_RULES, clock, 96, 24], [6, XUCHAO_PREVIOUS_RULES, undefined, 60, 38]]) {
        const caster = new XuchaoSortie(wave, { rules: rule, summonDamage: 48 }, road, 1, 25, 1, useClock);
        Object.assign(caster.owner.position, at);
        Object.assign(caster.summon.position, at);
        caster.buffRandom.range = () => 0;
        const enemy = { seq: 1, kind, hp: 1000 };
        const target = { at, enemy }, order = { at, target };
        const punches = [];
        for (let tick = 24; tick < 24 + 96; tick++) {
            let hp = enemy.hp;
            for (const hit of caster.advance(tick, [target], order)) {
                if (hit.source === 'wave') assert.equal(hp - hit.hurt[0].hp, wave);
                else if (tick < caster.buffUntil) {
                    assert.equal(hp - hit.hurt[0].hp, damage);
                    punches.push(tick);
                }
                hp = hit.hurt[0].hp;
            }
        }
        assert(punches.length >= 2);
        assert(punches.slice(1).every((tick, i) => tick - punches[i] === gap));
    }
});

test('特浪·普预判双锤不消费吞噬流，空挥、首领、冷却和加速沿用命中规则', () => {
    const { SeededRandom } = load('game/SeededRandom');
    const boss = Object.keys(ENEMIES).find(k => ENEMIES[k].boss);
    const road = roadFor(), at = road.pointAt(road.length - 75);
    for (const mode of ['hit', 'miss', 'boss', 'cooldown', 'ready']) for (const buffed of [true, false]) {
        for (let seed = 0; seed < 60; seed++) {
            const caster = new XuchaoSortie(C.damage, { rules: XUCHAO_RULES, summonDamage: C.summon.damage }, road, seed, 25);
            Object.assign(caster.summon.position, at);
            const enemy = { seq: 1, kind: mode === 'boss' ? boss : 'enemy_raider', hp: 1000, maxHp: 1000 };
            const target = { at: { ...at }, enemy };
            const before = caster.devourRandom.state, control = new SeededRandom(before);
            const tick = 100;
            if (buffed) caster.buffUntil = tick + 80;
            const hit = tick + Math.round(C.summon.windup / (buffed ? C.buff.speed : 1) / RULE.step);
            if (mode === 'cooldown' || mode === 'ready') caster.devourReadyAt = hit + Number(mode === 'cooldown');
            const slam = mode !== 'cooldown' && mode !== 'boss' && control.range(100) < XUCHAO_DEVOUR[XUCHAO_RULES].chance;
            caster.startSummonStrike(tick, target);
            assert.equal(caster.summonContactTick, hit);
            assert.equal(caster.summonSlam, slam);
            assert.equal(caster.devourRandom.state, before);
            if (mode === 'miss') target.at.x += C.summon.reach + 1;
            const result = caster.advanceSummon(hit, [target], { at });
            assert.equal(caster.summon.motionSeconds, C.summon.windup);
            if (mode === 'miss') {
                assert.equal(result, null);
                assert.equal(enemy.hp, 1000);
                assert.equal(caster.devourRandom.state, before);
            } else {
                assert.equal(result.slam, slam);
                assert.equal(result.swallowed, slam);
                assert.equal(caster.devourRandom.state, control.state);
            }
        }
    }
});
