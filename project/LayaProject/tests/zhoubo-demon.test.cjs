const assert = require("node:assert/strict");
const { test } = require("node:test");
const load = name => require(`${process.env.DAIDAI_TEST_BUILD}/${name}.js`);
const { ZHOUBO: C, ZHOUBO_DEMON: D, ZHOUBO_DEMON_RULES: rules } = load("config/ZhouboHeroConfig");
const { HERO } = load("config/HeroConfig");
const { LONGLONG } = load("config/LonglongHeroConfig");
const { XUCHAO } = load("config/XuchaoHeroConfig");
const { HERO_CARDS } = load("config/HeroCardConfig");
const { HERO_TEAM } = load("config/HeroTeamConfig");
const { RULE, NIGHT_PACE } = load("config/RuleConfig");
const { BattleSimulation } = load("game/BattleSimulation");
const { ZhouboSortie } = load("game/ZhouboSortie");
const { roadFor } = load("game/BattleRoad");
const { appearanceSeed } = load("game/EnemySeed");
const { SeededRandom } = load("game/SeededRandom");
const { createGame, applyCommand } = load("game/VillageRules");
const { heroCardPool } = load("game/HeroCollection");
const { generateWave } = load("game/WaveGenerator");
const { validateState } = load("storage/StateValidation");
const { GameSession } = load("game/GameSession");
const { HeroDance, boostedHeroDamage } = load("game/HeroDance");
const { towerStats } = load("game/TowerStats");
const { SaveStore } = load("storage/SaveStore");

const normal = NIGHT_PACE.normal;
const second = Math.round(normal / RULE.step);
const origin = { x: 360, y: 600 };
const wait = { at: origin };

function rng(seed, day) { return new SeededRandom(appearanceSeed(D.randomDomain, seed, day)); }
function findSeed(day, wanted) {
    for (let seed = 0; seed < 10000; seed++)
        if (rng(seed, day).range(100) === wanted) return seed;
    throw new Error("no matching test seed");
}
function actor(roll, damage = C.damage, spec = rules[D.rule], dance) {
    const result = new ZhouboSortie(damage, roadFor(), findSeed(25, roll), 25, normal, 42, spec, dance);
    Object.assign(result.position, origin);
    return result;
}
function freshNight(ids, roll) {
    const state = createGame(43);
    state.day = 25;
    state.legacy.bestNight = state.completed = 24;
    state.wave = generateWave(state);
    for (const id of ids) {
        state.heroCards.cards[id] = HERO_CARDS.recruitCards;
        applyCommand(state, { type: "SPEND_HERO_CARDS", id, stars: 0, generation: 0 });
    }
    if (roll !== undefined) state.rng.world = findSeed(state.day, roll);
    applyCommand(state, { type: "SET_HERO_TEAM", ids });
    applyCommand(state, { type: "NIGHT" });
    validateState(state);
    return state;
}

test("晚期卡池和开夜快照只给实际可出战的周博登记变身规则", () => {
    assert(!heroCardPool(23).some(card => card.actorId === C.actorId));
    assert(heroCardPool(24).some(card => card.actorId === C.actorId));
    const night = freshNight([C.actorId], 0);
    assert.equal(night.night.zhouboDemon, D.rule);
    assert.equal(night.night.heroAttack[C.actorId], 120);
    const newActor = new BattleSimulation(night).zhoubo;
    assert.equal(newActor.transformedAt, null);
    assert.equal(newActor.rules.radius, 86);
    assert.equal(newActor.fieldImpactDelay(), 15 * RULE.step);
    const legacy = freshNight([HERO.actorId]);
    assert.equal(legacy.night.zhouboDemon, undefined);
    assert.equal(new BattleSimulation(legacy).zhoubo, null);
    const missing = structuredClone(night);
    delete missing.night.zhouboDemon;
    assert.throws(() => validateState(missing), /周博/);
});

test("周博 V1 至 V3 旧夜沿用各自的伤害、半径和飞行时间，未知规则无法开战", () => {
    const old = freshNight([C.actorId], 0);
    for (const [rule, damage, radius, flight] of [["ZHOUBO_DEMON_V1", 70, 64, 10], ["ZHOUBO_DEMON_V2", 120, 86, 10],
        ["ZHOUBO_DEMON_V3", 120, 86, 8]]) {
        old.night.zhouboDemon = rule;
        old.night.heroAttack[C.actorId] = damage;
        const persisted = JSON.parse(JSON.stringify(old));
        validateState(persisted);
        const restored = new BattleSimulation(persisted).zhoubo;
        assert.equal(restored.damage, damage);
        assert.equal(restored.rules.radius, radius);
        assert.equal(restored.fieldImpactDelay(), (7 + flight) * RULE.step);
        assert.equal(restored.fieldTacticalDamage, undefined);
        assert.equal(restored.burnDamage({ kind: "enemy_raider", maxHp: 1000 }), 31);
        assert.equal(restored.burnDamage({ kind: "enemy_chief", maxHp: 1000 }), 14);
    }
    old.night.zhouboDemon = "toString";
    assert.throws(() => validateState(old), /周博/);
    assert.throws(() => new BattleSimulation(old), /周博/);
});

test("周博新夜每秒 4%，V1 至 V5 旧夜从存档续打仍为 2%", () => {
    for (const roll of [1, 2, 3, 4]) {
        const state = freshNight([C.actorId], roll);
        for (const rule of Object.keys(rules)) {
            const snapshot = structuredClone(state);
            snapshot.night.zhouboDemon = rule;
            validateState(snapshot);
            const hero = new BattleSimulation(snapshot).zhoubo;
            hero.advance(0, [], wait);
            hero.advance(second, [], wait);
            const threshold = rule === "ZHOUBO_DEMON_V6" ? 4 : 2;
            assert.equal(hero.transformedAt, roll < threshold ? second : null, rule);
        }
    }
});

test("周博朝前驻足，完整一秒后判定4%，成功后跨整场保持且停抽", () => {
    const yes = actor(3), no = actor(4);
    const arrival = 350;
    for (let tick = arrival; tick <= arrival + second; tick++) {
        yes.advance(tick, [], { at: { x: 400, y: 500 } });
        no.advance(tick, [], wait);
        assert.deepEqual(yes.position, origin);
        assert.equal(yes.direction, "DOWN");
        if (tick < arrival + second) assert.equal(yes.transformedAt, null);
    }
    const transform = arrival + second;
    assert.equal(yes.transformedAt, transform);
    assert.equal(yes.burnAt, transform + second);
    assert.equal(no.transformedAt, null);
    const random = yes.random.state;
    for (let i = transform + 1; i <= transform + 120 * second; i++) yes.advance(i, [], wait);
    assert.equal(yes.transformedAt, transform);
    assert.equal(yes.random.state, random);
});

test("晕停和播放倍率不改变抽签模拟步，同一开夜快照可重演", () => {
    const snapshot = freshNight([HERO.actorId, C.actorId], 0);
    const slow = new BattleSimulation(snapshot), fast = new BattleSimulation(JSON.parse(JSON.stringify(snapshot)));
    const entered = Math.round(HERO_TEAM.entrySeconds / RULE.step);
    for (let i = 0; i <= entered + 5 * second; i++) {
        slow.step(RULE.step / normal);
        fast.step(RULE.step / (normal * 2));
        assert.equal(slow.zhoubo.enteredAt, i < entered ? null : entered);
        assert.equal(slow.zhoubo.transformedAt, i < entered + second ? null : entered + second);
        assert.equal(slow.zhoubo.attackAuraBonusAt(i), i >= entered && i < entered + second ? 10 : 0);
        assert.equal(fast.zhoubo.transformedAt, slow.zhoubo.transformedAt);
        assert.equal(fast.gate, slow.gate);
        assert.deepEqual(fast.enemies, slow.enemies);
    }
    assert.equal(new BattleSimulation(snapshot).zhoubo.transformedAt, null);
});

test("普通周博给全图防御塔增伤，到变身当步停用，V4 旧夜从未获得光环", () => {
    const snapshot = freshNight([C.actorId], 0);
    for (const rule of [D.rule, "ZHOUBO_DEMON_V4"]) {
        snapshot.night.zhouboDemon = rule;
        validateState(snapshot);
        const battle = new BattleSimulation(snapshot);
        battle.base.towers.forEach((tower, index) => Object.assign(tower,
            index === 0 ? { kind: "ARROW", level: 1 } : { kind: null, level: 0 }));
        battle.cursor = snapshot.wave.entries.length;
        const progress = battle.road.pads[0].y - battle.road.pointAt(0).y;
        const enemy = { seq: 20, kind: "enemy_raider", hp: 100000, maxHp: 100000, appearanceSeed: 20,
            roadVersion: snapshot.night.roadVersion, roadLane: 0, progress, speed: 0, slow: 0, slowTicks: 0, walkDistance: 0, born: 0, summoned: 0 };
        battle.enemies.push(enemy);
        const baseDamage = towerStats(battle.base, "ARROW", 1).damage;
        for (let tick = 0; tick <= second; tick++) {
            const hp = enemy.hp;
            battle.charge[0] = 1;
            battle.step();
            assert.equal(battle.feedback.filter(event => event.type === "shot").length, 1);
            const percent = rule === D.rule && tick < second ? 110 : 100;
            assert.equal(hp - enemy.hp, Math.floor(baseDamage * percent / 100));
        }
        assert.equal(battle.zhoubo.transformedAt, second);
    }
});

test("音符出手时锁定光环，变身后落地仍增伤，召唤同伴和热舞按同一伤害倍率计算", () => {
    const battle = new BattleSimulation(freshNight([C.actorId, LONGLONG.actorId, XUCHAO.actorId], 0));
    battle.step();
    const longlong = battle.longlong, zhoubo = battle.zhoubo;
    Object.assign(longlong.position, origin);
    const target = { at: origin, enemy: { seq: 1, kind: "enemy_raider", maxHp: 1000, hp: 1000 } };
    const start = second - 1;
    const contact = start + Math.round(longlong.fieldImpactDelay() / RULE.step);
    const boosted = Math.floor(longlong.damage * 110 / 100);
    for (let tick = start; tick <= contact; tick++) {
        zhoubo.advanceSupport(tick);
        longlong.advance(tick, [target], { at: origin, target });
        if (tick < contact) assert.equal(longlong.fieldTacticalContact(tick).damage, boosted);
    }
    assert.equal(zhoubo.transformedAt, second);
    assert.equal(target.enemy.hp, 1000 - boosted);
    assert.equal(longlong.teamBoost.at(second).attackAuraBonusPercent, undefined);
    const companion = battle.xuchao.summonFieldActor;
    assert.equal(companion.teamBoost.at(start).attackAuraBonusPercent, 10);
    assert.equal(companion.teamBoost.at(second).attackAuraBonusPercent, undefined);
    battle.dance.startAfterHit(contact);
    assert.equal(boostedHeroDamage(200, { ...battle.dance.at(contact + 1), attackAuraBonusPercent: 10 }), 341);
});

test("暗影球锁定落点，圈内每只怪按自己的最大生命受伤，灼烧覆盖后入场怪物", () => {
    const hero = actor(0);
    const at = (seq, x, y, maxHp, hp = maxHp, kind = "enemy_raider") => ({ at: { x, y }, enemy: { seq, kind, hp, maxHp } });
    const first = at(1, 360, 500, 1000, 700), edge = at(2, 446, 500, 2000, 1600, "enemy_chief");
    const far = at(3, 447, 500, 1600), runner = at(5, 345, 500, 218), tiny = at(6, 350, 500, 1);
    const targets = [first, edge, far, runner, tiny];
    const windup = second + hero.transformTicks;
    const release = windup + Math.round(C.shot.windup / RULE.step);
    const landing = release + 8;
    assert.equal(landing, windup + Math.round(C.shot.pose / RULE.step));
    const aimed = { at: origin, target: first, aim: first.at };
    const walkAfter = { at: { x: origin.x, y: origin.y - 20 } };
    for (let tick = 0; tick <= landing; tick++) {
        const event = hero.advance(tick, targets, tick === landing ? walkAfter : tick >= windup ? aimed : wait);
        if (tick === windup) assert.equal(hero.fieldContact(tick).tick, landing);
        if (tick === release) {
            assert.equal(hero.ball.thrown, release);
            assert.equal(hero.ball.contact, landing);
        }
        if (tick < release) assert.equal(hero.ball, null);
        if (tick < landing) assert.equal(event, null);
        if (tick === landing) {
            assert.equal(event.radius, 86);
            assert.deepEqual(event.hurt.map(e => [e.seq, e.hp]), [[1, 400], [2, 1360], [5, 153]]);
            assert.equal(hero.ball, null);
            assert.equal(hero.motion, "walk");
        }
    }
    const entrant = at(4, 671, 180, 1000);
    const burn = hero.burn(second * 2, [...targets, entrant].map(t => t.enemy), e => e.hp > 0);
    assert.deepEqual(burn.hurt.map(e => [e.seq, e.hp]), [[1, 340], [2, 1300], [3, 1504], [5, 140], [4, 940]]);
    assert.equal(hero.burnAt, second * 3);
});

test("四星暗影球在起手时冻结热舞倍率，灼烧按自身比例结算", () => {
    const dance = new HeroDance(1);
    const hero = actor(0, 160, rules[D.rule], dance);
    const target = { at: { x: 360, y: 500 }, enemy: { seq: 1, kind: "enemy_raider", maxHp: 1000, hp: 1000 } };
    const windup = second + hero.transformTicks;
    const landing = windup + Math.round(hero.fieldImpactDelay() / RULE.step);
    dance.startAfterHit(windup - 1);
    for (let tick = 0; tick <= landing; tick++) {
        const event = hero.advance(tick, [target], tick >= windup ? { at: origin, target } : wait);
        if (tick === windup) assert.equal(hero.fieldContact(tick).boost.damage, 1.55);
        if (tick === landing) assert.equal(event.hurt[0].hp, 380);
    }
    assert.equal(dance.at(landing).damage, 1);
    assert.equal(hero.burnDamage(target.enemy), 60);
});

test("100% 周博试战沿用首个判定步，仅在独立测试村庄生效", () => {
    const values = new Map();
    const port = {
        read: key => values.get(key) ?? null,
        write: (key, value) => values.set(key, value),
        remove: key => values.delete(key)
    };
    const today = () => "2026-12-06";
    const game = new GameSession(new SaveStore(port), today, true);
    game.load();
    game.newVillage();
    const original = new Map(values);
    const start = () => {
        game.state.rng.world = findSeed(game.state.day, D.chancePercent);
        const oneRoll = rng(game.state.rng.world, game.state.day);
        oneRoll.range(100);
        game.command({ type: "NIGHT" });
        const battle = game.battle;
        assert(battle);
        assert.equal(battle.base.night.zhouboDemon, D.rule);
        assert(battle.testGateInvulnerable);
        for (let tick = 0; tick < second; tick++) battle.step();
        assert.equal(battle.zhoubo.transformedAt, null);
        battle.step();
        assert.equal(battle.zhoubo.random.state, oneRoll.state);
        return battle.zhoubo.transformedAt;
    };
    game.runTestAction({ type: "zhouboTransform" });
    assert(game.heroTrialActive);
    assert.deepEqual(game.state.selectedHeroes, [C.actorId]);
    assert.equal(start(), second);
    assert.deepEqual(values, original);
    game.runTestAction({ type: "return" });
    assert.equal(game.temporaryTestActive, false);
    assert.deepEqual(values, original);

    game.runTestAction({ type: "zhouboTransform" });
    game.runTestAction({ type: "hero", hero: C.actorId });
    assert.equal(start(), null);
    game.runTestAction({ type: "return" });
    assert.deepEqual(values, original);

    const release = new GameSession(new SaveStore(port), today, false);
    release.load();
    release.runTestAction({ type: "zhouboTransform" });
    assert.equal(release.temporaryTestActive, false);
    assert.deepEqual(values, original);
});
