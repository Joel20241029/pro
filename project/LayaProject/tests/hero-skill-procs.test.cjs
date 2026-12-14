const assert = require('node:assert/strict');
const { test } = require('node:test');
const load = name => require(`${process.env.DAIDAI_TEST_BUILD}/${name}.js`);
const { HERO_SKILLS: S, HERO_SKILL_RULES, HERO_SKILL_RULES_V1 } = load('config/HeroSkillConfig');
const { HERO, SONGLEI } = load('config/HeroConfig');
const { RULE, NIGHT_PACE, PERCENT_COMBAT_RULES_V1 } = load('config/RuleConfig');
const { appearanceSeed } = load('game/EnemySeed');
const { roadFor } = load('game/BattleRoad');
const { HeroSortie } = load('game/HeroSortie');
const { BattleSimulation } = load('game/BattleSimulation');
const { createGame, applyCommand } = load('game/VillageRules');
const { generateWave } = load('game/WaveGenerator');
const { validateState } = load('storage/StateValidation');
const { DeliverySortie, deliveryEnemySlow } = load('game/DeliverySortie');
const { DELIVERY_EXPRESS, DELIVERY_HERO } = load('config/DeliveryHeroConfig');
const { ZhaiyiSortie, effectiveEnemyMaxHp } = load('game/ZhaiyiSortie');
const { ErnanSortie } = load('game/ErnanSortie');
const { ErbaiSortie, erbaiAudience } = load('game/ErbaiSortie');
const { ERBAI, ERBAI_COMBAT } = load('config/ErbaiHeroConfig');
const { CARD_ERBAI_INTERVAL } = load('config/HeroTeamConfig');
const { XuchaoSortie } = load('game/XuchaoSortie');
const { XUCHAO_RULES } = load('config/XuchaoHeroConfig');
const { WAVE_RHYTHM } = load('config/DefenseConfig');
const { ZHAO_OUTLET_RETURN } = load('config/ZhaoHeroConfig');
const clock = seconds => Math.round(seconds * NIGHT_PACE.normal / RULE.step);
const mode = WAVE_RHYTHM.cardTuned;
const road = roadFor();
const origin = { x: 350, y: 600 };
const foe = (seq, x = 0, y = -18, kind = 'enemy_raider') => ({
    enemy: { seq, kind, hp: 1000, maxHp: 1000, progress: 10, appearanceSeed: 13 },
    at: { x: origin.x + x, y: origin.y + y }
});
function rollAt(enemy, domain, tick, value, ...extra) {
    const seed = Array.from({ length: 4096 }, (_, i) => i).find(i => appearanceSeed(domain, i, enemy.seq, tick, ...extra) % 100 === value);
    assert.notEqual(seed, undefined);
    enemy.appearanceSeed = seed;
}
const eye = target => ({ at: target.at, from: origin, seq: target.enemy.seq, start: 0, landing: 0, direction: 'UP' });

test('new express deliveries freeze their attack and every landing uses the full shared hit radius', () => {
    const id = DELIVERY_HERO.actorId;
    const state = createGame(43);
    state.day = 24;
    state.legacy.bestNight = state.completed = state.day - 1;
    state.wave = generateWave(state);
    state.heroCards.living[id] = { generation: 1, stars: 1, years: 30, lived: 0 };
    state.heroCards.generations[id] = 1;
    applyCommand(state, { type: 'SET_HERO_TEAM', ids: [id] });
    applyCommand(state, { type: 'NIGHT' });
    validateState(state);
    assert.equal(state.night.deliveryExpress, DELIVERY_EXPRESS.rule);
    assert.equal(state.night.heroAttack[id], 56);
    assert.throws(() => validateState({ ...state, night: { ...state.night, deliveryExpress: 'UNKNOWN' } }), /加急规则/);

    const battle = new BattleSimulation(state);
    const courier = battle.delivery, tick = 100;
    const at = eye(foe(1, 0, 0));
    const radius = 137.75;
    assert.equal(courier.rules.radius, radius);
    const [direct, boss, edge, outside] = [foe(1, 0, 0), foe(2, 44, 0, 'enemy_chief'),
        foe(3, radius, 0), foe(4, radius + .01, 0)];
    let hit = courier.land({ ...at, landing: tick }, [outside, edge, boss, direct], tick);
    assert.equal(hit.express, true);
    assert.equal(hit.radius, radius);
    assert.deepEqual(hit.hurt.map(e => e.seq), [1, 2, 3]);
    assert.deepEqual([direct.enemy.hp, boss.enemy.hp, edge.enemy.hp, outside.enemy.hp], [944, 962, 962, 1000]);
    assert.equal(deliveryEnemySlow(edge.enemy, tick + clock(3)), .35);
    assert.equal(deliveryEnemySlow(edge.enemy, tick + clock(3) + 1), 0);
    assert.equal(boss.enemy.deliveryRushSlowUntil, undefined);
    assert.equal(deliveryEnemySlow(boss.enemy, tick + 1), DELIVERY_HERO.patrol.slow);

    // 空场和外圈单怪都能爆开，且不会设置独立冷却。
    assert.deepEqual(courier.land({ ...at, landing: tick + 1 }, [], tick + 1).hurt, []);
    hit = courier.land({ ...at, landing: tick + 2 }, [edge], tick + 2);
    assert.equal(hit.rush, true);
    assert.equal(hit.hurt[0].hp, 924);
    const boost = { range: 1.4, damage: 1.55, attackSpeed: 1.38, enemySlow: .35 };
    const ring = foe(5, radius * boost.range - .01, 0);
    hit = courier.land({ ...at, landing: tick + 3, boost }, [ring], tick + 3);
    assert.equal(hit.radius, radius * boost.range);
    assert.equal(hit.hurt.length, 1);
    const group = Array.from({ length: 10 }, (_, i) => foe(10 + i, i + 1, 0));
    hit = courier.land({ ...at, landing: tick + 4 }, [direct, ...group], tick + 4);
    assert.deepEqual(hit.hurt.map(e => e.seq), [1, 10, 11, 12, 13, 14, 15, 16, 17]);

    delete state.night.deliveryExpress;
    delete state.night.deliveryRoadside;
    delete state.night.deliveryGateEntry;
    state.night.heroAttack[id] = 51;
    validateState(state);
    const legacy = new BattleSimulation(state).delivery;
    assert.equal(legacy.damage, 51);
    assert.equal(legacy.rules.radius, 95);
    assert.equal(legacy.land({ ...at, landing: tick }, [foe(6, 100, 0)], tick).rush, undefined);
});

test('new launch controls share a real four-second boss recovery, and normal lightning chains to two live enemies', () => {
    const tick = 96;
    const song = new HeroSortie(10, true, undefined, true, SONGLEI.actorId, undefined, road, mode, 1, 1, undefined, clock);
    Object.assign(song.position, origin);
    song.attackAt = tick - 1;
    const [first, second, third] = [foe(1), foe(2, -22), foe(3, 22)];
    rollAt(first.enemy, 0x50415241, tick, S.songlei.chance, 0);
    assert.equal(song.strike(tick, [first, second, third], 0).electricChain, undefined);
    rollAt(first.enemy, 0x50415241, tick + 1, S.songlei.chance - 1, 0);
    assert.equal(song.strike(tick + 1, [first, second, third], 0).electricChain.length, 3);
    assert.equal(first.enemy.paralyzedUntil - tick - 1, clock(S.songlei.duration));
    assert.equal(second.enemy.paralyzedUntil - tick - 1, clock(S.songlei.chainDuration));
    assert.equal(song.attackAt, tick - 1);

    const boss = foe(4, 0, -18, 'enemy_chief');
    rollAt(boss.enemy, 0x50415241, tick, S.songlei.chance - 1, 0);
    song.strike(tick, [boss], 0);
    assert.equal(boss.enemy.paralyzedUntil, tick + clock(S.songlei.bossDuration));
    const zhao = new DeliverySortie(10, true, true, true, ZHAO_OUTLET_RETURN, undefined, road, mode, 1, false, 1, clock);
    const ready = boss.enemy.hardControlReadyAt;
    assert.equal(ready, boss.enemy.paralyzedUntil + clock(S.bossControlRecovery));
    rollAt(boss.enemy, 0x5a48414f, ready - 1, S.zhao.bossChance - 1);
    zhao.land(eye(boss), [boss], ready - 1);
    assert.equal(boss.enemy.zhaoLift, undefined);
    rollAt(boss.enemy, 0x5a48414f, ready, S.zhao.bossChance - 1);
    zhao.land(eye(boss), [boss], ready);
    assert.equal(boss.enemy.zhaoLift.until, ready + 1 + clock(S.zhao.bossDuration));
    assert.equal(boss.enemy.hardControlReadyAt, boss.enemy.zhaoLift.until + clock(S.bossControlRecovery));
});

test('saved Songlei skill versions keep their own chance in solo and team battles', () => {
    const tick = 96;
    for (const ids of [[SONGLEI.actorId], [HERO.actorId, SONGLEI.actorId]]) {
        const state = createGame(43);
        state.day = 24;
        state.legacy.bestNight = state.completed = state.day - 1;
        state.wave = generateWave(state);
        for (const id of ids) {
            state.heroCards.living[id] = { generation: 1, stars: 1, years: 30, lived: 0 };
            state.heroCards.generations[id] = 1;
        }
        applyCommand(state, { type: 'SET_HERO_TEAM', ids });
        applyCommand(state, { type: 'NIGHT' });
        assert.equal(state.night.heroSkills, HERO_SKILL_RULES);
        delete state.night.combatRules;
        delete state.night.enemyMovementRules;
        delete state.night.lizardChargeRules;
        delete state.night.princessBossRules;
        delete state.night.songleiStrike;
        for (const [rules, cutoff] of [[HERO_SKILL_RULES, 35], [HERO_SKILL_RULES_V1, 70]]) {
            state.night.heroSkills = rules;
            validateState(state);
            const battle = new BattleSimulation(state);
            assert(battle.strengthenedHeroSkills);
            const song = battle.meleeHero(SONGLEI.actorId);
            Object.assign(song.position, origin);
            song.attackAt = tick - 1;
            song.lockedTarget = 1;
            for (const roll of [34, 35, 69, 70]) {
                const [main, neighbor] = [foe(1), foe(2, 22)];
                rollAt(main.enemy, 0x50415241, tick, roll, 0);
                const contact = song.strike(tick, [main, neighbor], 0);
                assert.equal(contact.electricChain?.length ?? 0, roll < cutoff ? 2 : 0);
                assert.equal(main.enemy.paralyzedUntil, roll < cutoff ? tick + clock(S.songlei.duration) : undefined);
                assert.equal(neighbor.enemy.paralyzedUntil, roll < cutoff ? tick + clock(S.songlei.chainDuration) : undefined);
            }
        }
    }
});

test('the new ground procs roll once and apply integer-second statuses to the intended targets', () => {
    const delivery = new DeliverySortie(10, true, true, false, undefined, undefined, road, mode, 1, false, 1, clock);
    const tick = clock(2);
    const primary = foe(11);
    rollAt(primary.enemy, 0x44525553, tick, S.delivery.chance - 1);
    const flight = { ...eye(primary), landing: tick };
    const outer = foe(12, delivery.rules.radius + 12);
    const bomb = delivery.land(flight, [primary, outer], tick);
    assert(bomb.rush);
    assert.equal(bomb.hurt.length, 2);
    assert.equal(deliveryEnemySlow(primary.enemy, tick + clock(S.delivery.duration)), S.delivery.slowPercent / 100);
    assert.equal(deliveryEnemySlow(primary.enemy, tick + clock(S.delivery.duration) + 1), 0);
    assert.equal(delivery.land(flight, [primary, outer], tick + 1).rush, undefined);

    const ernan = new ErnanSortie(12, undefined, road, mode, 1, clock);
    Object.assign(ernan.position, origin);
    const noodles = [foe(21), foe(22, 4), foe(23, -4), foe(24, 5)];
    rollAt(noodles[0].enemy, 0x45524e41, tick, S.ernan.chance - 1);
    assert(ernan.strike(tick, noodles).spiceApplied);
    assert.equal(noodles.filter(t => t.enemy.ernanSpiceUntil === tick + clock(S.ernan.duration)).length, S.ernan.targets);

    const zhaiyi = new ZhaiyiSortie(12, undefined, road, mode, 1, 1, clock);
    Object.assign(zhaiyi.position, origin);
    const sour = foe(31);
    rollAt(sour.enemy, 0x5a484142, tick, S.zhaiyi.auraChance - 1);
    const aura = zhaiyi.pulseAura([sour], tick);
    assert(aura.boosted);
    assert.equal(zhaiyi.auraRadius, S.zhaiyi.auraRadius);
    zhaiyi.pulseAura([sour], tick + clock(S.zhaiyi.auraDuration));
    assert.equal(zhaiyi.auraBoosted, false);
    zhaiyi.targetSeq = sour.enemy.seq;
    rollAt(sour.enemy, 0x5a484149, tick, S.zhaiyi.weaknessChance - 1);
    assert(zhaiyi.strike(tick, [sour]).weakened);
    assert.equal(effectiveEnemyMaxHp(sour.enemy, tick), 850);
    assert.equal(effectiveEnemyMaxHp(sour.enemy, tick + clock(S.zhaiyi.weaknessDuration)), 1000);
});

test('Songlei in current nights hurts only the locked target and cannot paralyze it twice', () => {
    const s = createGame(19), id = SONGLEI.actorId;
    s.heroCards.living[id] = { generation: 1, stars: 1, years: 30, lived: 0 };
    s.heroCards.generations[id] = 1;
    applyCommand(s, { type: 'SET_HERO_TEAM', ids: [id] });
    applyCommand(s, { type: 'NIGHT' });
    validateState(s);
    assert.equal(s.night.songleiStrike, SONGLEI.singleStrike.rule);
    const song = new BattleSimulation(s).meleeHero(id), tick = 96;
    const legacy = structuredClone(s);
    delete legacy.night.songleiStrike;
    validateState(legacy);
    const old = new BattleSimulation(legacy).meleeHero(id);
    assert.equal(old.strikeTicks.length, 2);
    assert.deepEqual(song.strikeTicks, [old.strikeTicks[0]]);
    assert.equal(song.attackTicks, old.attackTicks);
    assert.equal(song.damage, old.damage * 2);
    Object.assign(song.position, origin);
    const primary = foe(70), nearby = foe(71, 5);
    const miss = foe(72);
    song.lockedTarget = miss.enemy.seq;
    rollAt(miss.enemy, 0x50415241, tick, S.songlei.chance, 0);
    assert.equal(song.strike(tick, [miss], 0).electricChain, undefined);
    song.lockedTarget = primary.enemy.seq;
    rollAt(primary.enemy, 0x50415241, tick, S.songlei.chance - 1, 0);
    const first = song.strike(tick, [nearby, primary], 0);
    assert.deepEqual(first.hurt.map(e => e.seq), [primary.enemy.seq]);
    assert.deepEqual(first.electricChain, [primary.at]);
    assert.equal(nearby.enemy.hp, 1000);
    assert.equal(nearby.enemy.paralyzedUntil, undefined);
    const until = primary.enemy.paralyzedUntil;
    const before = primary.enemy.hp;
    rollAt(primary.enemy, 0x50415241, until + 1, 0, 0);
    const second = song.strike(until + 1, [nearby, primary], 0);
    assert.equal(second.electricChain, undefined);
    assert.equal(primary.enemy.paralyzedUntil, until);
    assert.equal(primary.enemy.hp, before - song.damage);
});

test('heavy blows honor their damage and target floor, devour honors probability and excludes bosses', () => {
    const tick = clock(5);
    const erbai = new ErbaiSortie(100, [], road, undefined, 1, 1, 1, true, 1, clock);
    Object.assign(erbai.position, origin);
    const targets = [foe(41), foe(42, -4), foe(43, 4)];
    erbai.targetSeq = targets[0].enemy.seq;
    erbai.attackAt = tick - 10;
    erbai.contactPending = true;
    rollAt(targets[0].enemy, 0x45524248, tick, S.erbai.chance - 1);
    const heavy = erbai.updateSwing(tick, targets);
    assert(heavy.heavy);
    assert.equal(heavy.hurt.length, S.erbai.targets);
    assert(heavy.hurt.every(e => e.hp === 1000 - (100 + S.erbai.damageBonus)));
    assert.equal(erbai.heavyReadyAt, tick + clock(S.erbai.cooldown));

    const caster = new XuchaoSortie(6, { rules: XUCHAO_RULES, summonDamage: 30 }, road, 7, 36, 1, clock);
    Object.assign(caster.owner.position, origin);
    Object.assign(caster.summon.position, origin);
    const meal = foe(51), boss = foe(52, 0, -18, 'enemy_chief');
    const blow = (target, at) => {
        caster.summonAttack = { start: at - 4, hit: at, finish: at + 7, seq: target.enemy.seq, aim: target.at };
        return caster.advanceSummon(at, [target], { at: origin }).swallowed;
    };
    caster.devourRandom.range = () => S.xuchao.devourChance;
    assert.equal(blow(meal, tick), false);
    caster.devourRandom.range = () => S.xuchao.devourChance - 1;
    assert.equal(blow(boss, tick + 1), false);
    assert.equal(blow(meal, tick + 1), true);
    assert.equal(caster.devourReadyAt, tick + 1 + clock(S.xuchao.devourCooldown));
});

test('new Erbai nights keep the capped audience and add faster four-target heavy swings', () => {
    const audience = difference => Array.from({ length: Math.abs(difference) },
        () => ({ sex: difference > 0 ? 'FEMALE' : 'MALE' }));
    for (const [difference, multiplier, targets] of [[-9, .8, 1], [0, 1, 1], [2, 1.1, 1], [3, 1.15, 2], [9, 1.25, 2]]) {
        assert.deepEqual(erbaiAudience(audience(difference), true, true), {
            difference, multiplier, targets
        });
    }
    const s = createGame(43);
    s.day = 25;
    s.legacy.bestNight = s.completed = 24;
    s.wave = generateWave(s);
    s.heroCards.living[ERBAI.actorId] = { generation: 1, stars: 1, years: 30, lived: 0 };
    s.heroCards.generations[ERBAI.actorId] = 1;
    applyCommand(s, { type: 'SET_HERO_TEAM', ids: [ERBAI.actorId] });
    applyCommand(s, { type: 'NIGHT' });
    assert.equal(s.night.erbaiAudience, ERBAI.audience.rule);
    assert.equal(s.night.erbaiCombat, ERBAI_COMBAT.rule);
    validateState(s);
    const live = new BattleSimulation(s).erbai;
    const before = structuredClone(s);
    delete before.night.erbaiCombat;
    validateState(before);
    const prior = new BattleSimulation(before).erbai;
    assert.equal(prior.damage, Math.round(198 * prior.audience.multiplier));
    assert.equal(live.damage, Math.round(260 * live.audience.multiplier));
    assert.equal(prior.intervalTicks, ERBAI.intervalSeconds * CARD_ERBAI_INTERVAL / RULE.step);
    assert.equal(live.intervalTicks, ERBAI.intervalSeconds * ERBAI_COMBAT.intervalScale / RULE.step);
    assert.deepEqual(prior.fieldErbaiHeavy, S.erbai);
    assert.deepEqual(live.fieldErbaiHeavy, ERBAI_COMBAT.heavy);
    delete before.night.erbaiAudience;
    validateState(before);
    assert.equal(new BattleSimulation(before).erbai.poseSpeed, Math.max(1, erbaiAudience(s.people, true).multiplier));

    const hero = new ErbaiSortie(198, audience(0), road, undefined, 1, 1, 1, true, 1, clock, true, ERBAI_COMBAT.rule);
    Object.assign(hero.position, origin);
    const strike = (tick, roll) => {
        const foes = [foe(41), foe(42, -4), foe(43, 4), foe(44, 8), foe(45, 0, 18)];
        hero.targetSeq = foes[0].enemy.seq;
        hero.attackAt = tick - 10;
        hero.contactPending = true;
        rollAt(foes[0].enemy, 0x45524248, tick, roll);
        return hero.updateSwing(tick, foes);
    };
    const tick = clock(5), proc = ERBAI_COMBAT.heavy.chance - 1;
    assert.equal(strike(tick - 1, proc + 1).heavy, undefined);
    const heavy = strike(tick, proc);
    assert(heavy.heavy);
    assert.deepEqual(heavy.hurt.map(e => [e.seq, e.hp]), [[41, 480], [42, 480], [43, 480], [44, 480]]);
    const ready = tick + clock(ERBAI_COMBAT.heavy.cooldown);
    assert.equal(strike(ready - 1, proc).heavy, undefined);
    assert(strike(ready, proc).heavy);
});

test('the 1.0.247 devour deals percentage damage and leaves the kill cue off even for low health', () => {
    const caster = new XuchaoSortie(6, { rules: XUCHAO_RULES, summonDamage: 30 }, road, 7, 36, 1, clock, NIGHT_PACE.normal, true);
    Object.assign(caster.summon.position, origin);
    caster.devourRandom.range = () => 0;
    const impact = (target, tick) => {
        caster.summonAttack = { start: tick - 4, hit: tick, finish: tick + 7, seq: target.enemy.seq, aim: target.at };
        return caster.advanceSummon(tick, [target], { at: origin });
    };
    const ordinary = foe(52), boss = foe(53, 0, -18, 'enemy_chief');
    assert.equal(impact(ordinary, 1).swallowed, false);
    assert.equal(ordinary.enemy.hp, 500);
    const ready = 1 + clock(S.xuchao.devourCooldown);
    assert.equal(impact(boss, ready).swallowed, false);
    assert.equal(boss.enemy.hp, 970);
    assert.equal(impact(ordinary, ready).swallowed, false);
    assert.equal(ordinary.enemy.hp, 0);
});

test('devour resumes its kill cue on new nights and old snapshots keep their own damage', () => {
    const { XUCHAO } = load('config/XuchaoHeroConfig'), state = createGame(43), id = XUCHAO.actorId;
    state.heroCards.living[id] = { generation: 1, stars: 1, years: 30, lived: 0 };
    state.heroCards.generations[id] = 1;
    applyCommand(state, { type: 'SET_HERO_TEAM', ids: [id] });
    applyCommand(state, { type: 'NIGHT' });
    const prior = structuredClone(state);
    prior.night.combatRules = PERCENT_COMBAT_RULES_V1;
    delete prior.night.enemyMovementRules;
    delete prior.night.lizardChargeRules;
    const { STRAIGHT_ROAD_V6 } = load('config/StraightRoadConfig');
    prior.night.roadVersion = STRAIGHT_ROAD_V6;
    for (const [snapshot, remaining] of [[state, 0], [prior, 500]]) {
        validateState(snapshot);
        const x = new BattleSimulation(snapshot).xuchao;
        Object.assign(x.summon.position, origin);
        x.devourRandom.range = () => 0;
        const hit = (target, tick) => {
            x.summonAttack = { start: tick - 4, hit: tick, finish: tick + 7, seq: target.enemy.seq, aim: target.at };
            return x.advanceSummon(tick, [target], { at: origin });
        };
        const monster = foe(91), boss = foe(92, 0, -18, 'enemy_chief');
        assert.equal(hit(boss, 1).swallowed, false);
        assert(boss.enemy.hp > 0);
        const result = hit(monster, 2);
        assert.equal(monster.enemy.hp, remaining);
        assert.equal(result.slam, true);
        assert.equal(result.swallowed, remaining === 0);
        assert.equal(x.devourReadyAt, 2 + clock(S.xuchao.devourCooldown));
    }
});
