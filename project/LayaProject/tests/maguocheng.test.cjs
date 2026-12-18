const assert = require('node:assert/strict');
const { test } = require('node:test');
const read = name => require(`${process.env.DAIDAI_TEST_BUILD}/${name}.js`);
const { MAGUOCHENG: hero, MAGUOCHENG_SLAM_RULES } = read('config/MaguochengHeroConfig');
const { BOSS_ROTATION } = read('config/EnemyConfig');
const { RULE } = read('config/RuleConfig');
const { BattleSimulation } = read('game/BattleSimulation');
const { roadFor, enemyPoint } = read('game/BattleRoad');
const { appearanceSeed } = read('game/EnemySeed');
const { heroCardPool } = read('game/HeroCollection');
const { MaguochengSortie, maguochengStopped } = read('game/MaguochengSortie');
const { SeededRandom } = read('game/SeededRandom');
const { grantTestHero, prepareTestOpening, setTestWave } = read('game/TestTools');
const { applyCommand, createGame } = read('game/VillageRules');
const { validateState } = read('storage/StateValidation');

const pace = 2.4;
const day = hero.recruitment.waves + 1;
const tick = seconds => Math.round(seconds * pace / RULE.step);
const chosenSeed = special => Array.from({ length: 500 }, (_, i) => i).find(seed =>
    (new SeededRandom(appearanceSeed(hero.slam.randomDomain, seed, day)).range(100) < hero.slam.chance) === special);

function encounter(special, health = 400, rule) {
    const road = roadFor(undefined);
    const actor = new MaguochengSortie(hero.damage, road, chosenSeed(special), day, 42, pace, rule);
    const enemy = (seq, progress, hp, kind = 'enemy_raider') => ({ seq, kind, hp, maxHp: hp, progress, walkDistance: 0 });
    const main = enemy(1, road.length - 24, health);
    const nearby = enemy(2, road.length - 40, 400);
    const chief = enemy(3, road.length - 64, 400, BOSS_ROTATION[0]);
    const distant = enemy(4, road.length - 300, 400);
    const targets = [main, nearby, chief, distant].map(e => ({ enemy: e, at: enemyPoint(e) }));
    const order = { at: actor.position, target: targets[0] };
    Object.assign(actor.position, { x: targets[0].at.x, y: targets[0].at.y + 20 });
    return { actor, main, nearby, chief, distant, targets, order };
}

test('Maguocheng ships six walk poses, four punch poses and a single flight pose for each independent direction', () => {
    const recipe = require('../../../res/source/asset_recipe.json');
    for (const dir of ['down', 'right', 'up']) {
        const prefix = 'hero_maguocheng_' + dir;
        const assets = recipe.assets.filter(asset => asset.id.startsWith(prefix + '_'));
        const walk = recipe.animations.animations.find(c => c.id === prefix + '_walk');
        const attack = recipe.animations.animations.find(c => c.id === prefix + '_attack');
        assert.equal(walk.frameIds.length, 6);
        assert.equal(walk.fps, 6);
        assert.equal(attack.frameIds.length, 4);
        assert.deepEqual(assets.filter(a => a.id.includes('_slam_pose')).map(a => a.id), [prefix + '_slam_pose']);
    }
    assert.deepEqual(recipe.animations.walkDirections.hero_maguocheng.LEFT, { clip: 'hero_maguocheng_right_walk', mirror: true });
    assert.deepEqual(hero.strike.contacts, [.16, .38]);
    assert.deepEqual(hero.strike.frameOrder, [0, 1, 0, 2, 3]);
});

test('Maguocheng unlocks in the regular pool and freezes the recruited actor in the night snapshot', () => {
    assert(!heroCardPool(hero.recruitment.waves - 1).some(entry => entry.actorId === hero.actorId));
    assert(heroCardPool(hero.recruitment.waves).some(entry => entry.actorId === hero.actorId));
    const state = createGame(42);
    setTestWave(state, day);
    prepareTestOpening(state);
    grantTestHero(state, hero.actorId);
    state.selectedHeroes = [hero.actorId];
    applyCommand(state, { type: 'NIGHT' });
    validateState(state);
    assert.equal(state.night.maguochengCombat, hero.slam.rule);
    assert.equal(new BattleSimulation(state).maguocheng.damage, hero.damage);
    assert.deepEqual(new BattleSimulation(state).maguocheng.fieldReach, { windup: 40, hit: 52 });
    for (const previous of ['MAGUOCHENG_COMBAT_V1', 'MAGUOCHENG_COMBAT_V2']) {
        state.night.maguochengCombat = previous;
        validateState(state);
        assert.deepEqual(new BattleSimulation(state).maguocheng.fieldReach, { windup: 46, hit: 64 });
    }
    delete state.night.maguochengCombat;
    assert.throws(() => new BattleSimulation(state), /马国成战前快照/);
});

test('punch windup, both contact ticks and the grab use the same reach as target planning', () => {
    for (const [rule, windup, hit] of [[hero.slam.rule, 40, 52], ['MAGUOCHENG_COMBAT_V2', 46, 64]]) {
        for (const special of [false, true]) for (const extra of [0, 1]) {
            const c = encounter(special, 400, rule);
            const actor = c.actor;
            const profile = read('game/HeroScheduler').fieldProfile(hero.actorId, actor);
            assert.deepEqual([profile.windup, profile.hit], [windup, hit]);
            const at = c.targets[0].at;
            actor.position.y = at.y + windup + 1;
            actor.advance(0, c.targets, c.order);
            assert.equal(actor.motion, 'idle');
            actor.position.y = at.y + windup;
            actor.advance(1, c.targets, c.order);
            assert.equal(actor.motion, special ? 'slam' : 'attack');
            c.targets[0].at = { x: actor.position.x, y: actor.position.y - hit - extra };
            if (special) {
                actor.advance(1 + tick(hero.slam.grab), c.targets, c.order);
                assert.equal(!!actor.heldTarget, !extra);
            } else for (const t of hero.strike.contacts) {
                assert.equal(!!actor.advance(1 + tick(t), c.targets, c.order), !extra);
            }
        }
    }
});

test('two punches contact the original target, with no retarget after the first kill', () => {
    for (const health of [400, 35]) {
        const c = encounter(false, health);
        const hits = [];
        for (let t = 0; t <= tick(hero.strike.end) - 1; t++) {
            const hit = c.actor.advance(t, c.targets, c.order);
            if (hit) hits.push(hit);
        }
        assert.deepEqual(hits.map(hit => hit.tick), health === 35 ? [tick(.16)] : [tick(.16), tick(.38)]);
        assert(hits.every(hit => hit.hurt.length === 1 && hit.hurt[0].seq === c.main.seq));
        assert.equal(c.nearby.hp, 400);
        assert.equal(c.main.hp, health === 35 ? 0 : 330);
    }
});

test('slam holds a real enemy and damages the original target and nearby enemies only on land', () => {
    const c = encounter(true);
    const hitAt = tick(hero.slam.land);
    for (let t = 0; t < hitAt; t++) {
        assert.equal(c.actor.advance(t, c.targets, c.order), null);
        assert.equal(c.main.hp, 400);
    }
    assert.equal(c.actor.heldTarget, c.main);
    assert(maguochengStopped(c.main, hitAt - 1));
    const event = c.actor.advance(hitAt, c.targets, c.order);
    assert(event.slam);
    assert.deepEqual(event.hurt.map(e => e.seq), [1, 2, 3]);
    assert.deepEqual([c.main.hp, c.nearby.hp, c.chief.hp, c.distant.hp], [260, 330, 330, 400]);
    assert(!c.main.maguochengHeld && !c.actor.heldTarget);
    assert(maguochengStopped(c.chief, hitAt + tick(hero.slam.bossStun) - 1));
    assert(!maguochengStopped(c.chief, hitAt + tick(hero.slam.bossStun)));
    assert(maguochengStopped(c.nearby, hitAt + tick(hero.slam.stun) - 1));
    assert(!maguochengStopped(c.nearby, hitAt + tick(hero.slam.stun)));
    assert.equal(c.actor.advance(hitAt + 1, c.targets, c.order), null);
});

test('new slam moves to the held target, expands reach and stuns longer while a V1 save replays as before', () => {
    for (const params of Object.values(MAGUOCHENG_SLAM_RULES)) {
        const c = encounter(true, 400, params.rule);
        const before = { ...c.actor.position };
        const center = c.targets[0].at;
        const edge = { ...c.nearby, seq: 5 };
        c.targets.push({ enemy: edge, at: { x: center.x + 115, y: center.y } });
        for (let t = 0; t < tick(params.land); t++) c.actor.advance(t, c.targets, c.order);
        const hit = c.actor.advance(tick(params.land), c.targets, c.order);
        const latest = params.rule !== 'MAGUOCHENG_COMBAT_V1';
        assert.deepEqual(hit.at, center);
        assert.deepEqual(c.actor.position, latest ? center : before);
        assert.equal(hit.hurt.some(e => e.seq === edge.seq), latest);
        assert.equal(c.nearby.maguochengStunnedUntil, tick(params.land) + tick(params.stun));
    }
});

test('interruption releases the grabbed enemy without damage', () => {
    const c = encounter(true);
    for (let t = 0; t <= tick(hero.slam.grab); t++) c.actor.advance(t, c.targets, c.order);
    assert(c.main.maguochengHeld);
    c.actor.advance(tick(hero.slam.grab) + 1, c.targets, { at: c.actor.position, charmed: true });
    assert(!c.main.maguochengHeld && !c.actor.heldTarget);
    assert.equal(c.main.hp, 400);
});

test('Maguocheng completes the village route on short, ordinary and tall screens', () => {
    global.Laya = { Sprite: class {}, Rectangle: class {} };
    const { MaguochengVisuals } = read('view/MaguochengVisuals');
    const { GameLayout } = read('view/GameLayout');
    const { layoutVillage, VillageNavigation } = read('view/VillageScene');
    const { centeredSixTowerRoad, legacyRoad, springRoad } = read('game/BattleRoad');
    for (const [width, height] of [[320, 568], [390, 844], [360, 880]]) {
        const layout = new GameLayout({ windowWidth: width, windowHeight: height, statusBarHeight: 20,
            safeArea: { left: 0, right: width, top: 20, bottom: height } },
        { width: 88, height: 32, top: 24, bottom: 56, left: width - 98, right: width - 10 });
        for (const road of [centeredSixTowerRoad, legacyRoad, springRoad]) {
            const { props, landscape, bounds } = layoutVillage(layout, road);
            const nav = new VillageNavigation(props, landscape, bounds);
            const { stroll } = new MaguochengVisuals({ addChild() {} }, {}, {});
            const directions = new Set();
            for (let i = 0; i < 450; i++) {
                stroll.advance(.05, layout, nav);
                assert(nav.walkable(stroll.position(layout)));
                if (stroll.walking) directions.add(stroll.direction);
            }
            assert.equal(directions.size, 4, [...directions].join(', '));
        }
    }
});
