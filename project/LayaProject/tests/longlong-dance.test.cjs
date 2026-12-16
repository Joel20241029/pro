const assert = require("node:assert/strict");
const { test } = require("node:test");
const load = name => require(`${process.env.DAIDAI_TEST_BUILD}/${name}.js`);
const { LONGLONG: C, LONGLONG_DANCE: D, LONGLONG_DANCE_RULES: rules } = load("config/LonglongHeroConfig");
const { HERO, SONGLEI, ZHIZHUO_WHIRL } = load("config/HeroConfig");
const { HERO_SKILLS: S } = load("config/HeroSkillConfig");
const { ZHAIYI } = load("config/ZhaiyiHeroConfig");
const { ERBAI } = load("config/ErbaiHeroConfig");
const { ERNAN } = load("config/ErnanHeroConfig");
const { XUCHAO } = load("config/XuchaoHeroConfig");
const { DELIVERY_HERO } = load("config/DeliveryHeroConfig");
const { ZHAO } = load("config/ZhaoHeroConfig");
const { RULE, NIGHT_PACE } = load("config/RuleConfig");
const { heroCombatMode, heroPressureAction, straightHeroEffects, WAVE_RHYTHM } = load("config/DefenseConfig");
const { BattleSimulation } = load("game/BattleSimulation");
const { enemyPoint, roadFor } = load("game/BattleRoad");
const { createGame, applyCommand } = load("game/VillageRules");
const { heroCardCost, heroCardPool } = load("game/HeroCollection");
const { generateWave } = load("game/WaveGenerator");
const { HeroDance } = load("game/HeroDance");
const { LonglongSortie } = load("game/LonglongSortie");
const { fieldThreat } = load("game/FieldThreat");
const { appearanceSeed } = load("game/EnemySeed");
const { validateState } = load("storage/StateValidation");

const origin = { x: 360, y: 600 };
const near = (seq, gap, kind = "enemy_raider") => ({
    at: { x: origin.x, y: origin.y - gap },
    enemy: { seq, kind, hp: 10000, maxHp: 10000, progress: 100, appearanceSeed: 51 },
});
const order = target => ({ at: origin, target, aim: target?.at, steady: true });
const between = (base, boost) => base * (1 + boost) / 2;
const mode = heroCombatMode(WAVE_RHYTHM.cardTuned);
const action = heroPressureAction(mode);

function night(ids) {
    const state = createGame(43);
    state.day = C.recruitment.waves + 1;
    state.legacy.bestNight = state.completed = state.day - 1;
    state.wave = generateWave(state);
    for (const id of ids) {
        state.heroCards.cards[id] = heroCardCost(id, 0);
        applyCommand(state, { type: "SPEND_HERO_CARDS", id, stars: 0, generation: 0 });
    }
    applyCommand(state, { type: "SET_HERO_TEAM", ids });
    applyCommand(state, { type: "NIGHT" });
    validateState(state);
    return state;
}

function rollBelow(enemy, domain, tick, chance) {
    enemy.appearanceSeed = Array.from({ length: 2048 }, (_, seed) => seed)
        .find(seed => appearanceSeed(domain, seed, enemy.seq, tick) % 100 < chance);
    assert.notEqual(enemy.appearanceSeed, undefined);
}

test("recruitment opens at 24 wins and current nights freeze the Longlong rule with the hero's card attack", () => {
    assert(!heroCardPool(C.recruitment.waves - 1).some(card => card.actorId === C.actorId));
    assert(heroCardPool(C.recruitment.waves).some(card => card.actorId === C.actorId));
    const old = night([HERO.actorId]);
    assert.equal(old.night.longlongDance, undefined);
    assert.equal(new BattleSimulation(old).longlong, null);
    for (const ids of [[C.actorId], [HERO.actorId, C.actorId]]) {
        const state = night(ids);
        assert.equal(state.night.longlongDance, D.rule);
        const live = new BattleSimulation(state);
        assert.equal(live.longlong.damage, state.night.heroAttack[C.actorId]);
        assert.equal(live.dance.duration, Math.round(D.seconds * live.normalPace / RULE.step));
        assert.equal(live.longlong.fieldSpeed * live.normalPace, HERO.steadyMovement.walk * NIGHT_PACE.movementBasis);
        const restored = JSON.parse(JSON.stringify(state));
        validateState(restored);
        assert.equal(new BattleSimulation(restored).longlong.damage, live.longlong.damage);
        delete restored.night.heroMovementRules;
        delete restored.night.heroRepositionRules;
        delete restored.night.heroDecisionRules;
        assert.equal(new BattleSimulation(restored).longlong.fieldSpeed * live.normalPace, D.walkSpeed * NIGHT_PACE.movementBasis);
        for (const rule of ["LONGLONG_DANCE_V1", "LONGLONG_DANCE_V2"]) {
            restored.night.longlongDance = rule;
            validateState(restored);
            const legacy = new BattleSimulation(restored);
            assert.equal(legacy.dance.rules, rules[rule]);
            assert.equal(legacy.dance.duration, Math.round(rules[rule].seconds * legacy.normalPace / RULE.step));
            assert.equal(legacy.longlong.fieldSpeed * legacy.normalPace, 108 * NIGHT_PACE.movementBasis);
        }
        delete restored.night.longlongDance;
        assert.throws(() => validateState(restored), /热舞快照/);
    }
});

test("V3 旧夜舞中停投，舞后首次普攻可再次触发热舞", () => {
    const dance = new HeroDance(240, "LONGLONG_DANCE_V3");
    const hero = new LonglongSortie(C.damage, roadFor(), dance, 41, 25, 1);
    Object.assign(hero.position, origin);
    const target = near(1, 130);
    const rolls = [D.chance, D.chance - 1, 0];
    hero.random.range = () => rolls.shift();
    const hits = [];
    let firstDance, secondDance;
    for (let tick = 0; tick < 380; tick++) {
        const hit = hero.advance(tick, [target], order(target));
        if (hit) hits.push(tick);
        if (dance.active(tick)) {
            if (firstDance === undefined) firstDance = dance.startsAt;
            else if (dance.startsAt !== firstDance) secondDance = dance.startsAt;
            assert.equal(hero.motion, "dance");
            assert.equal(hero.note, null);
            assert(hero.fieldBusy(tick));
        }
    }
    assert.equal(firstDance, hits[1] + 1);
    assert.equal(secondDance, firstDance + dance.duration + Math.round(C.note.windup / RULE.step) + Math.round(C.note.flight / RULE.step) + 1);
    assert.equal(rolls.length, 0);
    assert.equal(target.enemy.hp, target.enemy.maxHp - 3 * C.damage);
});

test("热舞十拍交替追踪最接近村门的可攻击目标，追出射程后仍按出手伤害命中，不续舞", () => {
    const battle = new BattleSimulation(night([C.actorId]));
    const hero = battle.longlong, dance = hero.dance;
    assert.equal(dance.duration, 240);
    dance.startAfterHit(0);
    Object.assign(hero.position, origin);
    const back = near(1, 70), front = near(2, 250), tied = near(3, 160), far = near(4, 300);
    front.enemy.progress = tied.enemy.progress = 200;
    far.enemy.progress = 300;
    const targets = [far, back, tied, front];
    hero.random.range = () => assert.fail("舞步不抽取普通攻击的触发概率");
    const releases = [], hits = [];
    for (let tick = 1; tick <= dance.duration; tick++) {
        front.at = { x: origin.x, y: origin.y - (hero.danceNote ? 310 + tick : 250) };
        const hit = hero.advance(tick, targets, order(back));
        assert.equal(hero.motion, "dance");
        assert.equal(hero.note, null);
        const note = hero.danceNote;
        if (note) {
            assert.deepEqual(note.aim, front.at);
            assert.deepEqual(hero.fieldContact(tick), { seq: 2, tick: note.contact, damage: 27 });
            if (note.thrown === tick) releases.push([tick, note.side]);
        }
        if (hit) {
            assert.equal(hit.hurt[0].seq, 2);
            assert.deepEqual(hit.at, front.at);
            hits.push([hit.tick, hit.danceSide]);
        }
    }
    assert.deepEqual(releases, Array.from({ length: 10 }, (_, i) => [7 + 24 * i, i % 2 ? 1 : -1]));
    assert.deepEqual(hits, releases.map(([tick, side]) => [tick + 17, side]));
    assert.equal(front.enemy.hp, 10000 - 270);
    assert.equal(dance.endsAt, 241);
    assert.equal(hero.danceNote, null);
});

test("舞步锁定发射时的加成，失去目标不转火、空拍不补发，分身不能射出舞步音符", () => {
    const dance = new HeroDance(240);
    dance.startAfterHit(0);
    const hero = new LonglongSortie(C.damage, roadFor(), dance, 41, 25, 1);
    Object.assign(hero.position, origin);
    const a = near(1, 100), b = near(2, 80);
    const advance = (tick, targets, flags) => hero.advance(tick, targets, { ...order(a), ...flags });
    hero.teamBoost = { at: tick => ({ ...dance.at(tick), attackAuraBonusPercent: tick === 7 ? 10 : 0 }) };
    advance(7, [a, b]);
    assert.equal(hero.danceNote.damage, 29);
    assert.equal(advance(24, [a, b], { charmed: true }).hurt[0].hp, 10000 - 29);
    advance(31, [a, b]);
    a.enemy.zhaoLift = { until: 60 };
    advance(32, [a, b]);
    assert.equal(hero.danceNote, null);
    assert.equal(advance(48, [a, b]), null);
    advance(55, [a, b]);
    assert.equal(hero.danceNote.seq, 2);
    b.enemy.hp = 0;
    advance(56, [a, b]);
    assert.equal(hero.danceNote, null);
    advance(79, []);
    advance(80, [a]);
    assert.equal(hero.danceNote, null);
    advance(103, [a], { charmed: true });
    assert.equal(hero.danceNote, null);
    advance(127, [a], { returningFromTeleport: true });
    assert.equal(hero.danceNote, null);
    hero.basicOnly = true;
    advance(151, [a]);
    assert.equal(hero.danceNote, null);
    assert.equal(a.enemy.hp, 10000 - 29);
});

test("missed and already dead targets never roll the dance", () => {
    const dance = new HeroDance(154);
    const hero = new LonglongSortie(C.damage, roadFor(), dance, 41, 25, 1);
    Object.assign(hero.position, origin);
    const target = near(1, 130);
    hero.random.range = () => assert.fail("miss and dead target must not roll");
    for (let tick = 0; tick < 70; tick++) {
        if (tick === 10) target.at.y -= C.note.contactRadius + 1;
        if (tick === 60) target.enemy.hp = 0;
        assert.equal(hero.advance(tick, [target], order(target)), null);
    }
    assert.equal(dance.endsAt, 0);
});

test("whole-field slow applies on the first active step to a boss and newly spawned mobs, with stronger slow taking precedence", () => {
    const battle = new BattleSimulation(night([C.actorId]), undefined, true);
    battle.dance.startAfterHit(0);
    battle.spawn("enemy_chief", 10, 41);
    const boss = battle.enemies.at(-1), initial = boss.progress;
    battle.step();
    assert(Math.abs(boss.progress - initial - boss.speed * RULE.step) < 1e-8);
    battle.spawn("enemy_raider", 10, 42);
    const newEnemy = battle.enemies.at(-1);
    newEnemy.slow = .35;
    newEnemy.slowTicks = 2;
    let before = boss.progress;
    battle.step();
    assert(Math.abs(boss.progress - before - boss.speed * RULE.step * (1 - D.enemySlow)) < 1e-8);
    assert(Math.abs(newEnemy.progress - 10 - newEnemy.speed * RULE.step * .65) < 1e-8);
    const now = battle.tick - 1;
    const threat = fieldThreat(battle.road, { enemy: boss, at: enemyPoint(boss) }, now, now, 1, battle.dance);
    const end = battle.dance.endsAt;
    battle.tick = end;
    before = boss.progress;
    battle.step();
    assert(Math.abs(boss.progress - before - boss.speed * RULE.step) < 1e-8);
    assert.deepEqual(threat.at(end), enemyPoint({ ...boss, progress:
        Math.min(battle.road.length, before + (end - now - 1) * boss.speed * RULE.step * (1 - D.enemySlow) + boss.speed * RULE.step) }));
});

test("delivery rush and Zhao's chance lift reach targets in the added band and keep buffed damage after landing", () => {
    const saved = night([C.actorId, DELIVERY_HERO.actorId, ZHAO.actorId]);
    delete saved.night.deliveryExpress;
    delete saved.night.deliveryRoadside;
    delete saved.night.deliveryGateEntry;
    saved.night.heroAttack[DELIVERY_HERO.actorId] = 51;
    const battle = new BattleSimulation(saved);
    const { delivery, zhao, dance } = battle, tick = 30;
    dance.startAfterHit(0);
    const boost = dance.at(1);
    const victim = near(1, 25);
    const formerRadius = delivery.rules.radius * (100 + S.delivery.radiusBonus) / 100;
    const outside = near(2, 25 + between(formerRadius, D.range));
    rollBelow(victim.enemy, 0x44525553, tick, S.delivery.chance);
    const flight = { at: victim.at, from: origin, seq: victim.enemy.seq, landing: tick, start: 0, direction: "UP", boost };
    const rush = delivery.land(flight, [victim, outside], tick);
    assert(rush.rush);
    assert(Math.abs(rush.radius - formerRadius * D.range) < 1e-8);
    assert(rush.hurt.some(enemy => enemy.seq === outside.enemy.seq));

    const main = near(3, 25);
    const extra = near(4, 25 + between(action.zhaoSplashRadius, D.range));
    const out = near(5, 26 + action.zhaoSplashRadius * D.range);
    const after = dance.endsAt + 1;
    rollBelow(main.enemy, 0x5a48414f, after, S.zhao.chance);
    zhao.land({ ...flight, seq: main.enemy.seq, at: main.at, landing: after }, [main, extra, out], after);
    assert(extra.enemy.zhaoLift);
    assert.equal(out.enemy.zhaoLift, undefined);
    assert.equal(main.enemy.hp, main.enemy.maxHp - zhao.damage * Math.round(D.damage * 100) / 100);
    const fallRatio = straightHeroEffects(mode).fallRatio;
    assert.equal(main.enemy.zhaoLift.damage, Math.floor(zhao.damage * Math.round(D.damage * 100) / 100 * fallRatio));
});

test("whirl and the aura use current dance radius per pulse and shrink at expiry", () => {
    const battle = new BattleSimulation(night([C.actorId, HERO.actorId, ZHAIYI.actorId]));
    const { dance, hero, zhaiyi } = battle;
    Object.assign(hero.position, origin);
    Object.assign(zhaiyi.position, origin);
    zhaiyi.started = true;
    dance.startAfterHit(0);
    const edge = near(2, between(ZHIZHUO_WHIRL.hitRadius, D.range));
    hero.whirlAt = 1;
    assert.equal(hero.advanceWhirl(1, [edge]).hurt.length, 1);
    const end = dance.endsAt;
    hero.whirlAt = end;
    assert.equal(hero.advanceWhirl(end, [edge]).hurt.length, 0);
    zhaiyi.auraBoostedUntil = end + 10;
    zhaiyi.nextAuraRollAt = end + 10;
    const auraEdge = near(3, between(S.zhaiyi.auraRadius, D.range));
    const pulse = Math.round(S.zhaiyi.auraRollInterval * battle.normalPace / RULE.step);
    for (let t = 1; t <= pulse; t++) zhaiyi.pulseAura([auraEdge], t);
    assert(auraEdge.enemy.hp < auraEdge.enemy.maxHp - 390);
    assert.equal(zhaiyi.auraRadius, S.zhaiyi.auraRadius * D.range);
    zhaiyi.pulseAura([auraEdge], end);
    assert.equal(zhaiyi.auraRadius, S.zhaiyi.auraRadius);
    assert.equal(zhaiyi.isAuraContact(auraEdge.enemy.seq), false);
});

test("main melee ranges and cadence grow together, and the summon can punch in the added band", () => {
    const battle = new BattleSimulation(night([C.actorId, ERNAN.actorId, ERBAI.actorId]));
    battle.dance.startAfterHit(0);
    for (const [actor, base, hit] of [[battle.ernan, ERNAN.windupRange * action.noodleReach, ERNAN.hitRange * action.noodleReach],
        [battle.erbai, ERBAI.windupRange * action.erbaiReach, ERBAI.hitRange * action.erbaiReach]]) {
        Object.assign(actor.position, origin);
        const target = near(9, between(base, D.range));
        actor.advance(1, [target], order(target));
        assert.equal(actor.motion, "attack");
        const booked = actor.fieldContact(1);
        assert.equal(booked.range, hit * D.range);
        assert.equal(booked.damage, actor.damage * Math.round(D.damage * 100) / 100);
        target.at.y = origin.y - between(hit, D.range);
        for (let t = 2; t <= booked.tick; t++) actor.advance(t, [target], order(target));
        assert(target.enemy.hp < target.enemy.maxHp);
    }
    const pair = new BattleSimulation(night([C.actorId, XUCHAO.actorId, SONGLEI.actorId]));
    pair.dance.startAfterHit(0);
    const caster = pair.xuchao;
    Object.assign(caster.summon.position, origin);
    const target = near(10, between(XUCHAO.summon.reach, D.range), "enemy_chief");
    caster.advanceSummon(1, [target], order(target), order(target));
    const pending = caster.summonFieldActor.fieldContact(1);
    assert.equal(pending.range, XUCHAO.summon.reach * D.range);
    const punch = caster.advanceSummon(pending.tick, [target], order(target), order(target));
    assert(punch.hurt.length);
    assert.equal(target.enemy.maxHp - target.enemy.hp, Math.floor(pair.base.night.xuchao.summonDamage * Math.round(D.damage * 100) / 100));
});
