const assert = require('node:assert/strict');
const { test } = require('node:test');
const read = name => require(`${process.env.DAIDAI_TEST_BUILD}/${name}.js`);
const { MENGZHAOYI: C, MENGZHAOYI_TOTEM: T } = read('config/MengzhaoyiHeroConfig');
const { HERO, SONGLEI } = read('config/HeroConfig');
const { STRAIGHT_ROAD_V5 } = read('config/StraightRoadConfig');
const { ENEMIES, RULE } = read('game/GameConfig');
const { MengzhaoyiSortie } = read('game/MengzhaoyiSortie');
const { BattleSimulation } = read('game/BattleSimulation');
const { spreadStraightRoad, enemyPoint } = read('game/BattleRoad');
const { fieldThreat } = read('game/FieldThreat');
const { createGame, applyCommand } = read('game/VillageRules');
const { prepareTestOpening, grantTestHero } = read('game/TestTools');
const { generateWave } = read('game/WaveGenerator');
const { validateState } = read('storage/StateValidation');
const { HERO_CARD_ROSTER } = read('config/HeroCardConfig');
const { GameLayout } = read('view/GameLayout');
const { layoutVillage, VillageNavigation } = read('view/VillageScene');
const { MENGZHAOYI_STROLL } = read('view/MengzhaoyiVisuals');
const pace = 2.4;
const realTicks = seconds => Math.round(seconds * pace / RULE.step);

function target(seq, x, y, hp = 500, kind = 'enemy_raider') {
    return { enemy: { seq, hp, kind }, at: { x, y } };
}
function attempt(hero, tick, t, valid = true) {
    hero.advance(tick, [t], { at: hero.position, target: t });
    for (let i = 1; i < hero.fieldReleaseDelay; i++)
        assert.equal(hero.advance(tick + i, [t]), null);
    assert.equal(hero.egg, null);
    const release = tick + hero.fieldReleaseDelay;
    assert.equal(hero.advance(release, [t]), null);
    assert.equal(hero.egg.thrown, release);
    assert.equal(hero.motionTicks, hero.fieldReleaseDelay);
    assert.equal(hero.egg.direction, hero.direction);
    const contact = hero.egg.contact;
    if (!valid) t.at.x += C.shot.contactRadius + 1;
    return { hit: hero.advance(contact, [t]), contact };
}
function village(seed = 42, id = C.actorId, team = []) {
    const state = createGame(seed);
    state.completed = state.legacy.bestNight = C.recruitment.waves;
    state.day = state.completed + 1;
    prepareTestOpening(state, id);
    for (const hero of [id, ...team]) grantTestHero(state, hero);
    state.selectedHeroes = [id, ...team];
    state.wave = generateWave(state);
    return state;
}

test('egg release is frame-aligned and a landed hit rolls once only when no totem is present', () => {
    const hero = new MengzhaoyiSortie(C.damage, spreadStraightRoad, 11, 25, pace, 42);
    const rolls = [0, 2, 0, 1], calls = [];
    hero.random.range = max => { calls.push(max); return rolls.shift(); };
    const { x, y } = hero.position;
    assert.equal(attempt(hero, 2, target(1, x, y - 40), false).hit, null);
    assert.deepEqual(calls, []);
    const first = attempt(hero, 100, target(2, x + 30, y, C.damage));
    assert.equal(first.hit.hurt[0].hp, 0);
    assert.equal(hero.totem.kind, 'slow');
    assert.equal(hero.totem.start, first.contact + 1);
    assert.equal(hero.totem.end - hero.totem.start, realTicks(T.seconds));
    assert.deepEqual(calls, [100, 3]);
    const second = attempt(hero, 200, target(3, x - 35, y));
    assert.equal(second.hit.type, 'mengzhaoyiHit');
    assert.deepEqual(calls, [100, 3]);
    assert(hero.inTotem('slow', hero.totem.at, hero.totem.end - 1));
    hero.advanceTotem(hero.totem.end, []);
    assert.equal(hero.totem, null);
    assert(attempt(hero, 800, target(4, x, y + 36)).hit);
    assert.equal(hero.totem.kind, 'wave');
    assert.deepEqual(calls, [100, 3, 100, 3]);
});

test('chicken wave fires at the approved cadence and only hits two enemies in its actual route', () => {
    const hero = new MengzhaoyiSortie(80, spreadStraightRoad, 11, 25, pace, 42);
    const rolls = [0, 1];
    hero.random.range = () => rolls.shift();
    const { x, y } = hero.position;
    attempt(hero, 1, target(1, x + 30, y));
    const at = hero.totem.at;
    const targets = [target(2, at.x + 10, at.y), target(3, at.x + 50, at.y - 2),
        target(4, at.x + 80, at.y), target(5, at.x - 25, at.y), target(6, at.x + T.wave.range + 1, at.y)];
    const fire = hero.totem.start + realTicks(T.wave.firstPulse);
    hero.advanceTotem(fire - 1, targets);
    assert.equal(hero.wave, null);
    assert.equal(hero.advanceTotem(fire, targets), null);
    assert.deepEqual(hero.wave.targets, [2, 3]);
    assert.equal(hero.advanceTotem(hero.wave.contact - 1, targets), null);
    assert.deepEqual(hero.advanceTotem(hero.wave.contact, targets).hurt.map(e => e.hp), [460, 460]);
    assert.equal(targets[2].enemy.hp, 500);
    hero.advanceTotem(fire + realTicks(T.wave.interval), targets);
    assert(hero.wave);
});

test('new night roster persists its support snapshot, applies spatial buffs, and replays deterministically', () => {
    const state = village(42, C.actorId, [SONGLEI.actorId]);
    assert.equal(HERO_CARD_ROSTER.find(h => h.actorId === C.actorId).opensAfter, C.recruitment.waves);
    applyCommand(state, { type: 'NIGHT' });
    assert.equal(state.phase, 'NIGHT');
    validateState(state);
    assert.equal(state.night.mengzhaoyiTotem, T.rule);
    const broken = structuredClone(state);
    delete broken.night.mengzhaoyiTotem;
    assert.throws(() => validateState(broken), /孟昭易/);
    const fight = new BattleSimulation(state);
    const buffer = fight.mengzhaoyi, ally = fight.songLei;
    const baseSpeed = ally.fieldSpeed;
    buffer.totem = { kind: 'buff', at: { ...ally.position }, start: 0, end: 100 };
    fight.step();
    assert.equal(ally.fieldSpeed, baseSpeed * T.buff.movement);
    assert.equal(ally.teamBoost.at(1).attackSpeed, T.buff.attackSpeed);
    assert.equal(ally.teamBoost.at(1).totemDamageScale, T.buff.damage);
    buffer.totem.at.x += T.radius * 3;
    fight.step();
    assert.equal(ally.fieldSpeed, baseSpeed);
    assert.equal(ally.teamBoost.at(2).attackSpeed, 1);
    const record = battle => {
        const hits = [];
        for (let n = 0; n < 4500 && !battle.outcome; n++) {
            battle.step();
            hits.push(...battle.feedback.filter(event => event.type === 'mengzhaoyiHit'));
        }
        return { gate: battle.gate, hits };
    };
    const first = record(new BattleSimulation(state));
    assert(first.hits.some(event => event.source === 'egg'));
    assert.deepEqual(first, record(new BattleSimulation(structuredClone(state))));
    const other = village(42, HERO.actorId);
    applyCommand(other, { type: 'NIGHT' });
    validateState(other);
    assert.equal(new BattleSimulation(other).mengzhaoyi, null);
});

test('cold field distinguishes bosses, stops at the exact edge, and predicts the same path segments', () => {
    const hero = new MengzhaoyiSortie(80, spreadStraightRoad, 11, 25, pace, 42);
    const common = Object.keys(ENEMIES).find(id => !ENEMIES[id].boss);
    const boss = Object.keys(ENEMIES).find(id => ENEMIES[id].boss);
    const e = { seq: 1, hp: 500, kind: common, speed: 80, slowTicks: 0, progress: 50, roadLane: 0,
        roadVersion: STRAIGHT_ROAD_V5 };
    const at = enemyPoint(e), center = { x: at.x, y: at.y + T.radius + 8 };
    hero.totem = { kind: 'slow', at: center, start: 1, end: 320 };
    assert.equal(hero.slowAt(e, center, 1), T.slow.ordinary);
    assert.equal(hero.slowAt({ ...e, kind: boss }, center, 1), T.slow.boss);
    assert.equal(hero.slowAt(e, { x: center.x + T.radius + .1, y: center.y }, 1), 0);
    assert.equal(hero.slowAt(e, center, 320), 0);
    const threat = fieldThreat(spreadStraightRoad, { enemy: e, at }, 0, 0, 1, undefined,
        { ...hero.totem, radius: T.radius, strength: () => T.slow.ordinary });
    const sample = { ...e };
    for (let tick = 1; tick < 230 && sample.progress < spreadStraightRoad.length; tick++) {
        sample.progress += sample.speed * RULE.step * (1 - hero.slowAt(sample, enemyPoint(sample), tick));
        assert(Math.abs(threat.progressAt(tick) - Math.min(sample.progress, spreadStraightRoad.length)) < 1e-8);
    }
});

test('Mengzhaoyi patrols all four directions on unobstructed ground across village layouts', () => {
    const roads = read('game/BattleRoad');
    const maps = [roads.legacyRoad, roads.springRoad, roads.straightRoad, roads.spreadStraightRoad, roads.centeredSixTowerRoad];
    for (const [w, h] of [[320,568],[340,660],[390,844],[390,700],[442,960],[375,667],[375,812],[430,932],[768,1024]]) {
        const layout = new GameLayout({ windowWidth: w, windowHeight: h, statusBarHeight: 36,
            safeArea: { top: 36, bottom: h - 20, left: 0, right: w } },
        { width: 87, height: 30, left: w - 92, right: w - 5, top: 44, bottom: 74 });
        for (const road of maps) {
            const scene = layoutVillage(layout, road);
            const nav = new VillageNavigation(scene.props, scene.landscape, scene.bounds);
            const points = MENGZHAOYI_STROLL.map(p => ({ x: p.x, y: layout.worldY(p.y) }));
            const headings = [];
            for (const [i, from] of points.entries()) {
                const to = points[(i + 1) % points.length], dx = to.x - from.x, dy = to.y - from.y;
                assert(nav.clear(from, to), `${w}x${h} ${i}`);
                headings.push(Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 'RIGHT' : 'LEFT') : (dy > 0 ? 'DOWN' : 'UP'));
            }
            assert.deepEqual(headings, ['RIGHT', 'DOWN', 'LEFT', 'UP']);
        }
    }
});
