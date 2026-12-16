const shadowTexture = require('./shadow-texture.cjs');
const assert = require('node:assert/strict');
const { test } = require('node:test');
const read = name => require(`${process.env.DAIDAI_TEST_BUILD}/${name}.js`);
const { HANDA } = read('config/HandaHeroConfig');
const { RULE } = read('config/RuleConfig');
const { HERO_CARD_ROSTER, HERO_CARDS } = read('config/HeroCardConfig');
const { BATTLE_LOOT, BATTLE_LOOT_V2 } = read('config/BattleLootConfig');
const { BattleLoot } = read('game/BattleLoot');
const { BattleSimulation } = read('game/BattleSimulation');
const { HandaSortie } = read('game/HandaSortie');
const { createGame, applyCommand } = read('game/VillageRules');
const { validateState } = read('storage/StateValidation');

function openNight(mode) {
    const s = createGame(283);
    s.heroCards.cards[HANDA.actorId] = HERO_CARDS.recruitCards;
    applyCommand(s, { type: 'SPEND_HERO_CARDS', id: HANDA.actorId, stars: 0, generation: 0 });
    applyCommand(s, { type: 'SET_HERO_TEAM', ids: [HANDA.actorId] });
    applyCommand(s, { type: 'NIGHT' });
    s.night.mapLighting = mode;
    validateState(s);
    return s;
}

const at = { x: 360, y: 480 };
const road = { endY: 800, length: 800, pointAt: () => at, roadFootprintBounds: () => ({ left: 0, right: 720 }) };
const target = (seq, hp, gap = 25) => ({ enemy: { seq, kind: 'enemy_boar', hp, progress: 0, born: 0 }, at: { x: at.x + gap, y: at.y } });

test('韩达四卡合成并冻结开战光照与等级，旧夜没有韩达规则也可读取', () => {
    assert.equal(HERO_CARD_ROSTER.find(hero => hero.actorId === HANDA.actorId).opensAfter, 24);
    const day = openNight('DAY'), night = openNight('NIGHT');
    assert.equal(night.night.handa, HANDA.rule);
    assert.equal(day.night.heroAttack[HANDA.actorId], 130);
    assert.equal(new BattleSimulation(day).handa.damage, 60);
    assert.equal(new BattleSimulation(night).handa.damage, 130);
    assert.equal(new BattleSimulation(day).handa.ranged, true);
    assert.equal(new BattleSimulation(night).handa.ranged, false);
    const missing = structuredClone(night);
    delete missing.night.handa;
    assert.throws(() => validateState(missing), /韩达昼夜快照/);

    const old = createGame(283);
    applyCommand(old, { type: 'NIGHT' });
    old.night.lootRules = BATTLE_LOOT_V2;
    validateState(old);
    assert.equal(new BattleSimulation(old).handa, null);
});

test('白天投掷等弹体命中后才扣血，即使敌人死亡也不生成分身', () => {
    const actor = new HandaSortie(130, true, road, 42, 2.4);
    Object.assign(actor.position, at);
    const enemy = target(1, 60, 95), order = { at, target: enemy, aim: enemy.at };
    const release = Math.round(HANDA.day.windup / RULE.step), arrival = release + Math.round(HANDA.day.flight / RULE.step);
    for (let tick = 0; tick < arrival; tick++) {
        assert.deepEqual(actor.advance(tick, [enemy], order), []);
        assert.equal(enemy.enemy.hp, 60);
        if (tick === release) assert.equal(actor.flight.seq, enemy.enemy.seq);
    }
    assert.equal(actor.advance(arrival, [enemy], order)[0].hurt[0].hp, 0);
    assert.equal(actor.copies.length, 0);
});

test('暗场先变身再贴身攻击，分身封顶，到期补位且分身最终一击不连锁', () => {
    const pace = 2.4, actor = new HandaSortie(130, false, road, 42, pace);
    Object.assign(actor.position, at);
    const first = target(1, 130, 83), hold = { at, target: first, aim: first.at };
    const transform = Math.round(HANDA.night.transform / RULE.step);
    const contact = Math.round(HANDA.night.windup / RULE.step);
    assert.equal(actor.fieldSpeed, 63);
    actor.advance(0, [first], hold);
    for (let tick = 1; tick < transform; tick++) assert.deepEqual(actor.advance(tick, [first], hold), []);
    assert.equal(first.enemy.hp, 130);

    function kill(enemy, tick) {
        for (const copy of actor.copies) copy.ready = Infinity;
        actor.advance(tick, [enemy], { at: { ...actor.position }, target: enemy, aim: enemy.at });
        for (let step = 1; step < contact; step++) assert.equal(actor.advance(tick + step, [enemy], undefined).length, 0);
        assert.equal(actor.advance(tick + contact, [enemy], undefined)[0].hurt[0].hp, 0);
    }
    const tickGap = Math.round(HANDA.night.interval / RULE.step);
    for (let i = 0; i < 6; i++) kill(i === 0 ? first : target(i + 1, 130), transform + i * tickGap);
    assert.equal(actor.copies.length, 5);
    const [copy] = actor.copies;
    assert.equal(copy.expires - copy.born, Math.round(HANDA.copy.seconds * pace / RULE.step));
    const prey = target(7, Math.floor(130 * HANDA.copy.damageRatio));
    Object.assign(copy.position, at);
    const last = transform + 6 * tickGap;
    copy.ready = last;
    actor.advance(last, [prey], undefined);
    const events = actor.advance(last + contact, [prey], undefined);
    assert.equal(events[0].copyId, copy.id);
    assert.equal(prey.enemy.hp, 0);
    assert.equal(actor.copies.length, 5);
    actor.advance(copy.expires, [], undefined);
    assert.equal(actor.copies.length, 4);
    kill(target(8, 130), copy.expires + 1);
    assert.equal(actor.copies.length, 5);
    assert(!actor.copies.includes(copy));
});

test('旧版战利品抽取沿用原角色名单，韩达只加入 V3 新场掉落', () => {
    const state = createGame(726);
    state.completed = 24;
    const old = new BattleLoot(state, BATTLE_LOOT_V2), current = new BattleLoot(state, BATTLE_LOOT.rule);
    const events = Array.from({ length: 3000 }, (_, i) => ({ type: 'handaHit', at, tick: 1, hurt: [target(i, 0).enemy] }));
    old.observe(events);
    current.observe(events);
    assert(old.drops.length > 0 && old.drops.every(drop => !drop.id.startsWith(HANDA.actorId)));
    assert(current.drops.some(drop => drop.id.startsWith(HANDA.actorId)));
    assert.equal(current.drops.length, old.drops.length);
});

test('实际战术调度完成明暗两场守夜，开战快照重演保持相同命中', () => {
    function run(state) {
        const sim = new BattleSimulation(state);
        const hits = [];
        let maxCopies = 0, release = null;
        for (let i = 0; i < 6000 && !sim.outcome; i++) {
            sim.step();
            for (const event of sim.feedback) {
                if (event.type !== 'handaHit') continue;
                const [enemy] = event.hurt;
                hits.push({ tick: event.tick, seq: enemy.seq, hp: enemy.hp, copy: event.copyId });
            }
            maxCopies = Math.max(maxCopies, sim.handa.copies.length);
            release ??= sim.handa.flight?.release ?? null;
        }
        return { outcome: sim.outcome, tick: sim.tick, transform: sim.handa.transformAt, hits, release, maxCopies };
    }

    for (const mode of ['DAY', 'NIGHT']) {
        const state = openNight(mode);
        const result = run(state);
        assert.equal(result.outcome, 'WIN');
        assert(result.hits.length > 0);
        assert.deepEqual(run(JSON.parse(JSON.stringify(state))), result);
        if (mode === 'DAY') {
            assert(result.hits[0].tick > result.release && result.release !== null);
            assert.equal(result.maxCopies, 0);
            assert.equal(result.transform, null);
        } else {
            assert(result.transform !== null && result.hits[0].tick > result.transform);
            assert.equal(result.release, null);
            assert.equal(result.maxCopies, HANDA.copy.limit);
            assert(result.hits.some(hit => hit.copy !== undefined));
        }
    }
});

test('村内实际巡逻路线在新旧地图与长短屏均可达，走过四个方向后正常站定', () => {
    global.Laya = { Sprite: class {}, Rectangle: class {} };
    const { HandaVisuals } = read('view/HandaVisuals');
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
            const { stroll } = new HandaVisuals({ addChild() {} }, {});
            const directions = new Set(), stops = new Set();
            for (let step = 0; step < 460; step++) {
                stroll.advance(.05, layout, nav);
                assert(nav.walkable(stroll.position(layout)));
                if (stroll.walking) directions.add(stroll.direction);
                if (stroll.standing) stops.add(JSON.stringify(stroll.position(layout)));
            }
            assert.deepEqual(directions, new Set(['RIGHT', 'DOWN', 'LEFT', 'UP']));
            assert.equal(stops.size, 4);
        }
    }
});

test('五个分身同处展开且补位稳定，跨步后的真实近战命中保留冲撞姿势', () => {
    global.Laya = {
        Rectangle: class {},
        Sprite: class {
            graphics = { drawTriangles() { return {}; }, drawTexture() {}, clear() {}, drawLine() {} };
            pos(x, y) { Object.assign(this, { x, y }); }
            scale(x, y) { Object.assign(this, { scaleX: x, scaleY: y }); }
        }
    };
    const { HandaVisuals } = read('view/HandaVisuals');
    const { GameLayout } = read('view/GameLayout');
    const layout = new GameLayout({ windowWidth:390, windowHeight:844, statusBarHeight:20 },
        { width:88, height:32, top:24, bottom:56, left:292, right:380 }).forBattlePerspective(true);
    const art = {
        ready: () => true,
        get: shadowTexture, widthForVisibleHeight: () => 144,
        applyFrame(node, frame) { node.frame = frame; },
        contentBounds: () => ({ rect:{w:96}, pivot:{x:72,y:133}, sourceSize:{w:144,h:144}, groundContact:{x:72,y:133} })
    };
    const view = new HandaVisuals({ addChild() {} }, art);
    const actor = new HandaSortie(130, false, road, 42, 2.4);
    Object.assign(actor.position, at);
    actor.transformAt = 0;
    const copy = id => ({ id, born:40, expires:300, ready:0, attack:null, direction:'RIGHT', position:{ ...at } });
    actor.copies.push(...[1, 2, 3, 4, 5].map(copy));
    const battle = { tick:101, handa:actor, heroReady:() => true };
    view.update(battle, layout, [], 1);
    const scene = () => view.pool.map(({body}) => ({ x:body.x, y:body.y }));
    const before = scene();
    for (const [i, p] of before.entries()) for (const q of before.slice(i + 1))
        assert(Math.hypot(p.x - q.x, p.y - q.y) > 26);
    actor.copies.shift();
    actor.copies.push(copy(6));
    view.update(battle, layout, [], 1);
    assert.deepEqual(scene(), before);

    const struck = actor.copies[0];
    const victim = target(31, 1, 40);
    const windup = Math.round(HANDA.night.windup / RULE.step);
    struck.attack = { start:100 - windup, point:victim.at };
    battle.tick += 3;
    view.update(battle, layout, [{ type:'handaHit', tick:100, copyId:struck.id, at:victim.at, hurt:[victim.enemy] }], 1.05);
    assert(view.pool[1].body.frame.endsWith('_right_rush'));
    assert(view.rushTrails.visible);
    assert(view.pool[0].body.frame.includes('_hover_'));
    view.update(battle, layout, [], 1.5);
    assert(view.pool[1].body.frame.includes('_hover_'));
    assert(!view.rushTrails.visible);
});
