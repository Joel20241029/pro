const { createLegacyHeroVillage } = require('./helpers/legacy-hero-village.cjs');
const { test } = require("node:test");
const assert = require("node:assert/strict");
const read = name => require(`${process.env.DAIDAI_TEST_BUILD}/${name}.js`);
const { ZHAO, HERO_BALANCE, HERO_TUNING } = read("config/ZhaoHeroConfig");
const { SONGLEI } = read("config/HeroConfig");
const { RULE } = read("config/RuleConfig");
const { BattleSimulation, pointAt, PATH_LENGTH } = read("game/BattleSimulation");
const { DeliverySortie, zhaoAirborne } = read("game/DeliverySortie");
const { DELIVERY_PATROL_HUNT } = read("config/DeliveryHeroConfig");
const { heroStrikeDamage } = read("game/HeroSortie");
const { generateWave } = read("game/WaveGenerator");
const { applyCommand } = read("game/VillageRules");
const { validateState } = read("storage/StateValidation");

function village(day) {
    const s = createLegacyHeroVillage(31);
    s.completed = s.legacy.bestNight = day - 1;
    s.day = day;
    s.wave = generateWave(s);
    s.coins = ZHAO.recruitment.coins;
    return s;
}

function enemy(seq, progress, seed, hp = 100) {
    return { seq, kind: "enemy_raider", appearanceSeed: seed, progress, speed: 22, hp, maxHp: 100,
        born: 0, slow: 0, slowTicks: 0, summoned: 0, walkDistance: 0 };
}

test('new Zhao return protects against aimed and splash attacks until the landing step', () => {
    const { createGame } = read('game/VillageRules');
    const { enemyPoint } = read('game/BattleRoad');
    const s = createGame(31);
    applyCommand(s, { type: 'NIGHT' });
    s.wave.entries = [];
    const battle = new BattleSimulation(s);
    const at = battle.road.pads[0].y - battle.road.pointAt(0).y;
    const spawn = (seq, progress) => Object.assign(enemy(seq, progress, seq, 250), { speed: 0, maxHp: 250,
        roadVersion: s.night.roadVersion, roadLane: 0 });
    const returning = spawn(1, at + 1), ground = spawn(2, at);
    ground.hp = 100;
    returning.zhaoLift = { start: 0, until: 2, damage: 9, route: { from: at + 1, to: at } };
    battle.enemies = [returning, ground];
    battle.poison = { targets: new Map([[1, { nextTick: 0, lastTick: 500 }]]), extraSeconds: 0 };
    battle.step();
    assert(battle.feedback.some(event => event.type === 'shot' && event.target === ground.seq));
    assert(battle.feedback.filter(event => event.type === 'shot').every(event => event.hurt.every(e => e.seq !== returning.seq)));
    assert.equal(returning.hp, 250);
    assert(battle.poison.targets.get(1).nextTick > 0);
    battle.detonate(enemyPoint(returning));
    assert.equal(ground.hp, 0);
    assert.equal(returning.hp, 250);
    battle.step();
    assert.equal(battle.outcome, null);
    battle.step();
    assert.equal(battle.zhaoReturnProtected(returning), false);
    const landing = battle.feedback.find(event => event.type === 'zhaoFall');
    assert.equal(landing.hurt[0].hp, 241);
    const before = returning.hp;
    battle.detonate(enemyPoint(returning));
    assert.equal(returning.hp, Math.max(0, before - Math.floor(returning.maxHp * 55 / 100)));
});

test("Zhao recruits once, saves the selected hero, and leaves old night damage intact", () => {
    const s = village(ZHAO.recruitment.waves + 1);
    assert.throws(() => applyCommand(s, { type: "SELECT_HERO", id: ZHAO.actorId }), /尚未加入/);
    applyCommand(s, { type: "RECRUIT_ZHAO" });
    assert.equal(s.coins, 0);
    assert.throws(() => applyCommand(s, { type: "RECRUIT_ZHAO" }), /已加入/);
    applyCommand(s, { type: "SELECT_HERO", id: ZHAO.actorId });
    applyCommand(s, { type: "NIGHT" });
    const stored = JSON.parse(JSON.stringify(s));
    validateState(stored);
    assert.equal(stored.night.heroBalance, HERO_BALANCE);
    const battle = new BattleSimulation(stored);
    assert(battle.zhao && !battle.hero && !battle.delivery);
    const old = village(20);
    old.songLeiUnlocked = true;
    applyCommand(old, { type: "SELECT_HERO", id: SONGLEI.actorId });
    applyCommand(old, { type: "NIGHT" });
    delete old.night.heroBalance;
    validateState(old);
    assert.equal(new BattleSimulation(old).hero.damage, heroStrikeDamage(old.day, old.wave.rhythm, true, true, false));
    assert.notEqual(HERO_TUNING.electric, SONGLEI.damage);
});

test("the ranged hero skips suspended targets and moves toward the next shot", () => {
    const sortie = new DeliverySortie(12, true, DELIVERY_PATROL_HUNT, true);
    const p = PATH_LENGTH - 116;
    Object.assign(sortie.position, pointAt(p));
    Object.assign(sortie, { phase: "fighting", footGoal: sortie.position.y });
    const suspended = enemy(1, p + 12, 111);
    suspended.zhaoLift = { start: 0, until: 999, damage: 5 };
    const available = enemy(2, p + 24, 123);
    const targets = [suspended, available].map(e => ({ enemy: e, at: pointAt(e.progress) }));
    const seen = [];
    for (let tick = 0; tick < Math.ceil(RULE.battleSpeed / RULE.step); tick++) {
        const hit = sortie.advance(tick, targets);
        if (hit) seen.push(hit);
    }
    assert.equal(suspended.hp, 100);
    const launch = seen.find(e => e.type === "zhaoLaunch");
    assert.equal(launch.flight.seq, available.seq);
    assert.equal(seen.find(e => e.type === "zhaoHit").hurt[0].seq, available.seq);
    assert(sortie.walkDistance > 0);
});

test("lift blocks progress and landing damages one time before gate resolution", () => {
    const s = village(ZHAO.recruitment.waves + 1);
    applyCommand(s, { type: "NIGHT" });
    s.wave.entries = [];
    s.patrol.captain = null;
    s.towers.forEach(tower => tower.operator = null);
    const battle = new BattleSimulation(s);
    const p = battle.road.length - .01;
    const first = enemy(1, p, 88, 4);
    first.zhaoLift = { start: 0, until: battle.tick + 2, damage: 6 };
    const other = enemy(2, p - 100, 12);
    battle.enemies = [first, other].map(e => Object.assign(e, {roadVersion: s.night.roadVersion, roadLane: 0}));
    const gate = battle.gate;
    let falls = 0;
    while (battle.tick <= 3 && !battle.outcome) {
        if (zhaoAirborne(first, battle.tick)) assert.equal(first.progress, p);
        battle.step();
        falls += battle.feedback.filter(event => event.type === "zhaoFall").length;
    }
    assert.equal(falls, 1);
    assert.equal(battle.gate, gate);
    assert(other.progress > p - 100);
    assert(!battle.enemies.includes(first));
});

test("returned enemies travel to their own entry lane and fall once, old Zhao nights hold still", () => {
    const { ZHAO_RETURN, ZHAO_SLOW_RETURN, ZHAO_OUTLET_RETURN } = read("config/ZhaoHeroConfig");
    const { enemyPoint } = read("game/BattleRoad");
    const { zhaoReturnProgress } = read("game/DeliverySortie");
    for (const mode of [undefined, ZHAO_RETURN, ZHAO_SLOW_RETURN]) {
        const modern = mode !== undefined;
        const s = village(19);
        applyCommand(s, { type: "RECRUIT_ZHAO" });
        applyCommand(s, { type: "SELECT_HERO", id: ZHAO.actorId });
        applyCommand(s, { type: "NIGHT" });
        assert.equal(s.night.zhaoReturn, ZHAO_OUTLET_RETURN);
        if (mode) s.night.zhaoReturn = mode;
        else delete s.night.zhaoReturn;
        validateState(s);
        s.wave.entries = [];
        s.patrol.captain = null;
        s.towers.forEach(tower => tower.operator = null);
        const battle = new BattleSimulation(s);
        assert.equal(battle.zhao.returnToSpawn, modern);
        battle.spawn("enemy_raider", 0, 19);
        battle.spawn("enemy_raider", 91, 21);
        assert.deepEqual(battle.enemies.map(e => e.spawnProgress), modern ? [0, 91] : [undefined, undefined]);
        const subject = battle.enemies[1], enter = enemyPoint(subject);
        subject.progress += 210;
        const launched = subject.progress;
        const oldWalk = subject.walkDistance;
        subject.zhaoLift = { start: 0, until: 7, damage: 4 };
        if (modern) subject.zhaoLift.route = { from: launched, to: subject.spawnProgress };
        const hp = subject.hp;
        let landing;
        for (let tick = 0; tick <= 7; tick++) {
            battle.step();
            landing ??= battle.feedback.find(event => event.type === "zhaoFall");
            if (modern) {
                if (tick < 7) assert.equal(subject.progress, zhaoReturnProgress(subject.zhaoLift, tick));
                assert.equal(subject.walkDistance, oldWalk);
            } else if (tick < 7) assert.equal(subject.progress, launched);
        }
        assert.equal(subject.hp, hp - 4);
        assert.deepEqual(landing.at, modern ? enter : enemyPoint({ ...subject, progress: launched }));
        const landed = subject.progress;
        battle.step();
        assert.equal(battle.feedback.filter(event => event.type === "zhaoFall").length, 0);
        assert(subject.progress > landed);
    }
});

test("only the new night marker extends the ordinary and boss return durations", () => {
    const { ZHAO_RETURN, ZHAO_SLOW_RETURN, ZHAO_OUTLET_RETURN } = read("config/ZhaoHeroConfig");
    const { appearanceSeed } = read("game/EnemySeed");
    const tick = 41, progress = 150;
    const point = pointAt(progress);
    let seed = 1;
    while (appearanceSeed(0x5a48414f, seed, 7, tick) % 100 >= ZHAO.lift.chancePercent) seed++;
    for (const mode of [undefined, ZHAO_RETURN, ZHAO_SLOW_RETURN, ZHAO_OUTLET_RETURN]) {
        for (const kind of ["enemy_raider", "enemy_chief"]) {
            const sortie = new DeliverySortie(12, true, DELIVERY_PATROL_HUNT, true, mode);
            const subject = { ...enemy(7, progress, seed), kind, spawnProgress: 60 };
            sortie.flight = { at: point, from: point, seq: 7, start: tick - 8, landing: tick, direction: "UP" };
            const result = sortie.advance(tick, [{ enemy: subject, at: point }]);
            const seconds = mode === ZHAO_SLOW_RETURN || mode === ZHAO_OUTLET_RETURN ? (kind === "enemy_chief" ? 3.6 : 6)
                : (kind === "enemy_chief" ? 1.2 : 3.6);
            assert.equal(result.type, "zhaoHit");
            assert.equal(subject.zhaoLift.until, tick + 1 + Math.ceil(seconds / RULE.step));
            if (mode === ZHAO_OUTLET_RETURN) {
                const { zhaoReturnProgress } = read("game/DeliverySortie");
                const { zhaoLiftHeight } = read("view/ZhaoVisuals");
                const lift = subject.zhaoLift, { riseEnd, descentAt } = lift.route.stages;
                const middle = Math.floor((riseEnd + descentAt) / 2);
                assert.equal(lift.route.to, 0, "even a summoned enemy returns to the map entrance");
                assert.equal(zhaoReturnProgress(lift, riseEnd), progress);
                assert(zhaoReturnProgress(lift, middle) > 0 && zhaoReturnProgress(lift, middle) < progress);
                assert.equal(zhaoReturnProgress(lift, descentAt), 0);
                assert.equal(zhaoReturnProgress(lift, lift.until - 1), 0);
                assert.equal(zhaoLiftHeight(subject, tick), 0);
                assert(zhaoLiftHeight(subject, riseEnd) > 57);
                assert.equal(zhaoLiftHeight(subject, middle), zhaoLiftHeight(subject, riseEnd));
                assert.equal(zhaoLiftHeight(subject, descentAt), zhaoLiftHeight(subject, riseEnd));
                assert(zhaoLiftHeight(subject, lift.until - 1) < zhaoLiftHeight(subject, descentAt));
                assert.equal(zhaoLiftHeight(subject, lift.until), 0);
            } else assert.deepEqual(subject.zhaoLift.route, mode ? { from: progress, to: 60 } : undefined);
        }
    }
});
