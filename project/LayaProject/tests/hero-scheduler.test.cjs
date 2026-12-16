const { createLegacyHeroVillage } = require('./helpers/legacy-hero-village.cjs');
const assert = require('node:assert/strict');
const { test } = require('node:test');
const read = name => require(`${process.env.DAIDAI_TEST_BUILD}/${name}.js`);
const { BattleSimulation } = read('game/BattleSimulation');
const { applyCommand } = read('game/VillageRules');
const { generateWave } = read('game/WaveGenerator');
const { HeroScheduler, fieldTour } = read('game/HeroScheduler');
const { enemyPoint, spreadStraightRoad } = read('game/BattleRoad');
const { HERO_FIELD } = read('config/HeroTeamConfig');
const road = spreadStraightRoad;
const enemy = (seq, back, lane = 0, hp = 100000) => ({
    seq, kind: 'enemy_raider', appearanceSeed: 20 + seq, progress: road.length - back,
    roadVersion: 'STRAIGHT_ROAD_V5', roadLane: lane, hp, maxHp: hp, speed: 0,
    slow: 0, slowTicks: 0, born: 0, summoned: 0, walkDistance: 0,
});
const target = e => ({ enemy: e, at: enemyPoint(e) });

test('a committed lethal hit frees the other hero while a projected miss leaves the threat open', () => {
    const act = (x, contact) => ({ position: {x, y:road.endY - 30}, damage: 20, fieldSpeed: 60, fieldReadyAt: 0,
        fieldBusy: () => !!contact, fieldContact: () => contact, rules: {range:220,radius:95,splashTargets:8} });
    const weak = target(enemy(1, 20, 0, 12)), alternative = target(enemy(2, 65, .1, 30));
    for (const [impactX, result] of [[weak.at.x, 2], [weak.at.x + 70, 1]]) {
        const delivery = act(360, {seq:1,tick:90,point:{x:impactX,y:weak.at.y}});
        const hero = act(360);
        const scheduler = new HeroScheduler(road, [['Hero:delivery', delivery], ['Hero:zhizhuo', hero]], 1);
        scheduler.order('Hero:delivery', 0, [], () => 0, false);
        Object.assign(delivery.position, road.pointAt(road.length));
        scheduler.order('Hero:delivery', 1, [], () => 0, false);
        scheduler.order('Hero:zhizhuo', 60, [], () => 0, false);
        Object.assign(hero.position, road.pointAt(road.length));
        const order = scheduler.order('Hero:zhizhuo', 61, [weak,alternative], () => 0, false);
        const recipients = scheduler.members.find(m => m.id === 'Hero:zhizhuo');
        assert(order && recipients.target === result);
    }
});

function fieldBattle(ids, rules = HERO_FIELD.stableRules) {
    const state = createLegacyHeroVillage(17);
    state.day = 30;
    state.completed = state.legacy.bestNight = 29;
    Object.assign(state, {deliveryUnlocked:true, songLeiUnlocked:true, zhaoUnlocked:true,
        ernanUnlocked:true, zhaiyiUnlocked:true, erbaiUnlocked:true});
    state.wave = generateWave(state);
    applyCommand(state, {type:'SET_HERO_TEAM', ids:ids.map(id=>'Hero:'+id)});
    applyCommand(state, {type:'NIGHT'});
    assert.equal(state.night.heroFieldRules, HERO_FIELD.skillTacticsRules);
    state.night.heroFieldRules = rules;
    delete state.night.heroMovementRules;
    delete state.night.heroRepositionRules;
    delete state.night.heroDecisionRules;
    delete state.night.deliveryRoadside;
    delete state.night.deliveryGateEntry;
    const battle = new BattleSimulation(state);
    battle.enemies = [20,55,100,125,160,190,210].map((back, i) => enemy(i+100, back, (i % 3 - 1) * .18));
    battle.base.wave.entries = [];
    battle.base.towers.forEach(t => t.operator = null);
    battle.patrol = null;
    return battle;
}

test('all seven hero kits act, rest visibly outside and return to fighting, including Ernan', () => {
    for (const [ids, expected] of [
        [['zhizhuo','songlei','delivery'], ['heroHit','deliveryHit']],
        [['zhaoliang','ernan','zhaiyi'], ['zhaoHit','ernanHit','zhaiyiHit','zhaiyiAura']],
        [['erbai'], ['erbaiHit']],
    ]) {
        const b = fieldBattle(ids);
        const actual = new Set(), melee = new Set(), rested = new Set(), resumed = new Set();
        const points = new Map();
        for (let i = 0; i < 2800; i++) {
            b.step();
            for (const m of b.scheduler.members) {
                if (b.scheduler.resting(m.id)) {
                    rested.add(m.id);
                    points.set(m.id, JSON.stringify(m.actor.position));
                    assert(b.heroReady(m.id));
                    assert(m.actor.position.y > road.endY);
                    assert(m.actor.position.y < 830);
                    assert([274,360,446].includes(m.actor.position.x));
                    assert.equal(m.actor.fieldBusy(b.tick), false);
                    if (m.id === 'Hero:zhaiyi') assert(!m.actor.auraActive);
                } else if (rested.has(m.id)) resumed.add(m.id);
            }
            for (const event of b.feedback) if (event.hurt?.length) {
                actual.add(event.type);
                if (event.type === 'heroHit') melee.add(event.actorId);
            }
        }
        assert.equal(rested.size, ids.length, JSON.stringify([...rested]));
        assert.equal(resumed.size, ids.length, JSON.stringify([...resumed]));
        assert.equal(new Set(points.values()).size, ids.length);
        expected.forEach(type => assert(actual.has(type), type));
        if (ids.includes('songlei')) assert.deepEqual(melee, new Set(['Hero:zhizhuo','Hero:songlei']));
    }
    assert(fieldTour('Hero:ernan', true, 2.124).restSeconds < fieldTour('Hero:zhaoliang', true, 2.124).restSeconds);
});

test('all seven heroes keep attacking past the initial sortie without withdrawing', () => {
    const enter = new Map(), hit = new Map();
    const actorIds = {
        deliveryHit: 'Hero:delivery', zhaoHit: 'Hero:zhaoliang', ernanHit: 'Hero:ernan',
        zhaiyiHit: 'Hero:zhaiyi', erbaiHit: 'Hero:erbai',
    };
    for (const ids of [['zhizhuo','songlei','delivery'], ['zhaoliang','ernan','zhaiyi'], ['erbai']]) {
        const b = fieldBattle(ids, HERO_FIELD.continuousRules);
        const mouth = b.road.pointAt(b.road.length);
        let rode = false, walked = false;
        const nearby = b.enemies;
        if (b.delivery) b.enemies = [enemy(1, road.length - 20)];
        assert(b.scheduler.stable);
        for (let i = 0; i < 2800; i++) {
            if (b.delivery && i === 250) b.enemies = nearby;
            // 赵靓能把静止靶送回入口。更换一批靶，避免入口的静止靶占满候选。
            if (i === 1000 || i === 2000)
                b.enemies = [35, 70, 110, 170].map((back, n) => enemy(i + n, back, (n % 3 - 1) * .18));
            b.step();
            if (b.delivery) {
                if (b.delivery.fixedParking) {
                    assert.deepEqual(b.delivery.fixedParking, mouth);
                    assert.equal(b.delivery.phase, 'fighting');
                    if (b.delivery.walking) walked = true;
                } else {
                    assert.equal(b.delivery.phase, 'ridingOut');
                    rode ||= b.delivery.walking;
                }
            }
            for (const m of b.scheduler.members) {
                assert.notEqual(m.phase, 'retreating');
                assert.equal(b.scheduler.resting(m.id), false);
                if (m.phase !== 'waiting' && !enter.has(m.id)) enter.set(m.id, b.tick);
            }
            for (const event of b.feedback) if (event.hurt?.length) {
                const id = event.type === 'heroHit' ? event.actorId : actorIds[event.type];
                if (id) hit.set(id, b.tick);
            }
        }
        if (b.delivery) assert(rode && walked);
        for (const [i, id] of ids.entries()) {
            const actor = 'Hero:' + id;
            if (i) assert(enter.get(actor) > enter.get('Hero:' + ids[i - 1]), actor);
            assert(hit.get(actor) > 2000, actor);
        }
    }
});

test('the stable scheduler holds a waypoint across moving scores and immediately drops a dead target', () => {
    const position = road.pointAt(road.length);
    const actor = { position, damage: 20, fieldSpeed: 60, fieldReadyAt: 0,
        fieldBusy: () => false, fieldContact: () => undefined };
    const id = 'Hero:zhizhuo';
    const scheduler = new HeroScheduler(road, [[id,actor]], 1, true);
    const primary = target(enemy(1, 120)), backup = target(enemy(2, 145, .18));
    const left = {x:330,y:700}, right = {x:390,y:700};
    let reassigned = false;
    scheduler.choose = () => reassigned ? {target:backup,at:right,aim:backup.at,score:10} :
        {target:primary,at:left,aim:primary.at,score:6};
    const command = tick => scheduler.order(id, tick, [primary,backup], () => 0, false);
    assert.deepEqual(command(0).at,left);
    reassigned = true;
    assert.deepEqual(command(1).at,left);
    primary.enemy.hp = 0;
    assert.deepEqual(command(2).at,right);
});

test('an intercept with a real flight window can interrupt a ranged movement commitment', () => {
    const actor = { position: road.pointAt(road.length), damage: 20, fieldSpeed: 60, fieldReadyAt: 0,
        fieldBusy: () => false, fieldContact: () => undefined, rules: {range:220,radius:95,splashTargets:8} };
    const id = 'Hero:zhaoliang';
    const scheduler = new HeroScheduler(road, [[id,actor]], 1, true);
    const primary = target(enemy(1, 150));
    const urgent = target({...enemy(2,60,.18),speed:50});
    const safe = {x:330,y:700}, intercept = {x:390,y:730};
    scheduler.choose = (_m,_tick,targets) => targets.includes(urgent)
        ? {target:urgent,at:intercept,aim:urgent.at,score:10}
        : {target:primary,at:safe,aim:primary.at,score:6};
    assert.deepEqual(scheduler.order(id,0,[primary],() => 0, false).at,safe);
    assert.deepEqual(scheduler.order(id,1,[primary,urgent],() => 0, false).at,intercept);
});
