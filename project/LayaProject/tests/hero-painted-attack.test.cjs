const shadowTexture = require('./shadow-texture.cjs');
const { test } = require('node:test');
const assert = require('node:assert/strict');
const read = path => require(`${process.env.DAIDAI_TEST_BUILD}/${path}.js`);
const { DeliveryHeroVisuals } = read('view/DeliveryHeroVisuals');
const { SpriteFrames } = read('view/SpriteFrames');
const { WORLD_ART } = read('view/config/WorldArtConfig');
const { DeliverySortie } = read('game/DeliverySortie');
const { projectBattlePoint } = read('view/BattleProjection');
const { GameLayout } = read('view/GameLayout');
const { HeroSortie } = read('game/HeroSortie');
const { HERO, SONGLEI, ZHIZHUO_WHIRL } = read('config/HeroConfig');
const { HERO_SKILL_RULES, HERO_SKILLS } = read('config/HeroSkillConfig');
const { RULE } = read('config/RuleConfig');
const clips = new Map(require('../../../res/animations.json').animations.map(clip => [clip.id, clip]));
const frames = require("../../../res/atlases/frames.json").frames;
const art = {
    widthForVisibleHeight: SpriteFrames.prototype.widthForVisibleHeight,
    contentBounds: id => {
        const f = frames[id];
        return f.rotated ? { ...f, rect: { ...f.rect, w: f.rect.h, h: f.rect.w } } : f;
    },
    ready: () => true,
    get: id => { assert(frames[id], id); return shadowTexture(id); },
    animation: id => { assert(clips.has(id), id); return clips.get(id); },
    frameId: SpriteFrames.prototype.frameId,
    applyFrame: (sprite, id, width) => { sprite.frame = id; sprite.width = width; }
};
const directions = { up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] };

test('龙龙普攻和舞步共用符头锚点，弧线加速、暂停不积尾、目标失效清场', t => {
    const { LonglongVisuals } = read('view/LonglongVisuals');
    const { HeroDance } = read('game/HeroDance');
    const previous = global.Laya;
    t.after(() => { global.Laya = previous; });
    class Sprite {
        graphics = { specks: [], clear() { this.specks = []; }, save() {}, restore() {}, alpha() {},
            drawCircle(...args) { this.specks.push(args); }, drawPoly() {}, drawTriangles() { return {}; }, drawEllipse() {} };
        pos(x, y) { this.x = x; this.y = y; return this; }
        scale(x, y) { this.scaleX = x; this.scaleY = y; return this; }
        size(w, h) { this.width = w; this.height = h; return this; }
        pivot(x, y) { this.pivotX = x; this.pivotY = y; return this; }
        addChild() {}
    }
    global.Laya = { Sprite, Rectangle: class {} };
    const view = new LonglongVisuals(new Sprite(), { ...art, layouts: new Map(Object.entries(frames)),
        applyFrame: SpriteFrames.prototype.applyFrame });
    const layout = { mapTop: 0, worldY: y => y };
    const origin = { x: 360, y: 640 }, aim = { x: 360, y: 800 };
    const dance = new HeroDance(240);
    const hero = { position: origin, motion: 'idle', direction: 'LEFT', motionSeconds: 0, walkDistance: 0, dance };
    const battle = { longlong: hero, heroReady: () => true, normalPace: 240 * RULE.step / 5, tick: 1 };
    const draw = tick => {
        battle.tick = tick + 1;
        hero.motionSeconds = tick * RULE.step;
        view.update(battle, layout, []);
    };
    hero.note = { origin, aim, direction: 'LEFT', thrown: 0, contact: 10 };
    draw(0);
    assert(view.basic.scaleX < 0 && view.basic.x < origin.x);
    assert.equal(view.basic.texture.id, 'fx_longlong_gold');
    draw(7);
    assert.equal(view.flyingNote.graphics.specks.length, 4);
    hero.note = null;
    dance.startAfterHit(10);
    hero.motion = 'dance';
    draw(11);
    assert.equal(view.flyingNote.graphics.specks.length, 0);
    assert(view.title.visible && view.title.texture.id === 'fx_longlong_title');
    const shot = { origin, aim, side: -1, thrown: 17, contact: 34 };
    hero.danceNote = shot;
    const points = [];
    for (let tick = shot.thrown; tick < shot.contact; tick++) {
        draw(tick);
        const v = view.violet;
        assert(v.visible && v.texture.id === 'fx_longlong_violet');
        points.push([v.x, v.y]);
        const frozen = structuredClone(view.music.graphics.specks);
        draw(tick);
        assert.deepEqual([v.x, v.y], points.at(-1));
        assert.deepEqual(view.music.graphics.specks, frozen);
    }
    const distance = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
    assert(Math.min(...points.map(p => p[0])) < points[0][0] - 20);
    assert(distance(points.at(-1), points.at(-4)) > 1.6 * distance(points[0], points[3]));
    hero.danceNote = null;
    draw(34);
    assert.equal(view.music.graphics.specks.length, 0);
    assert(view.violet.visible && view.gold.visible);
    assert(view.title.visible, "title remains visible across the opening beats");
    hero.motion = 'idle';
    draw(251);
    assert(!view.music.visible && !view.title.visible && !view.danceFloor.visible);
    assert(dance.startAfterHit(260));
    hero.motion = 'dance';
    hero.motionSeconds = RULE.step;
    battle.tick = dance.startsAt + 2;
    view.update(battle, layout, []);
    assert(view.danceFloor.visible && view.violet.visible && view.gold.visible);
    assert(!view.title.visible, 'second dance keeps notes but skips title');
    view.update({ ...battle }, layout, []);
    assert(view.title.visible, 'a new battle shows its first dance title');
});

test('Zhizhuo cards unlock his full portrait after synthesis, and saved nights keep their whirlwind rules', () => {
    const { cardDrawArt } = read('view/panels/CardDrawCards');
    const fullPortrait = `portrait_${HERO.spritePrefix}_full`;
    assert.equal(art.contentBounds(fullPortrait).sourceSize.h, 320);

    const { createGame, applyCommand } = read('game/VillageRules');
    const { generateWave } = read('game/WaveGenerator');
    const { BattleSimulation } = read('game/BattleSimulation');
    const { validateState } = read('storage/StateValidation');
    const state = createGame(43);
    assert.equal(cardDrawArt(state, HERO.actorId).portrait, HERO.portrait);
    assert.equal(cardDrawArt(state, HERO.actorId).name, '未合成英雄');
    assert.equal(cardDrawArt(state, SONGLEI.actorId).portrait, SONGLEI.portrait);
    state.day = 24;
    state.legacy.bestNight = state.completed = state.day - 1;
    state.wave = generateWave(state);
    state.heroCards.living[HERO.actorId] = { generation: 1, stars: 1, years: 30, lived: 0 };
    state.heroCards.generations[HERO.actorId] = 1;
    assert.equal(cardDrawArt(state, HERO.actorId).portrait, fullPortrait);
    assert.equal(cardDrawArt(state, HERO.actorId).name, HERO.name);
    applyCommand(state, { type: 'SET_HERO_TEAM', ids: [HERO.actorId] });
    applyCommand(state, { type: 'NIGHT' });
    validateState(state);
    assert.equal(state.night.zhizhuoWhirl, ZHIZHUO_WHIRL.rules);
    assert.equal(state.night.heroSkills, HERO_SKILL_RULES);
    assert(new BattleSimulation(state).strengthenedHeroSkills);
    assert.equal(new BattleSimulation(state).hero.whirl.rules, ZHIZHUO_WHIRL.rules);
    assert.equal(new BattleSimulation(state).hero.whirl.radius, 72);
    const invalid = structuredClone(state);
    invalid.night.heroSkills = 'UNKNOWN_SKILL_RULES';
    assert.throws(() => validateState(invalid), /英雄技能快照/);
    state.night.zhizhuoWhirl = ZHIZHUO_WHIRL.closeRules;
    validateState(state);
    assert.equal(new BattleSimulation(state).hero.whirl.radius, 56);
    delete state.night.heroSkills;
    state.night.zhizhuoWhirl = ZHIZHUO_WHIRL.legacyRules;
    validateState(state);
    assert.equal(new BattleSimulation(state).strengthenedHeroSkills, false);
    assert.equal(new BattleSimulation(state).hero.whirl.rules, ZHIZHUO_WHIRL.legacyRules);
    delete state.night.zhizhuoWhirl;
    validateState(state);
    assert.equal(new BattleSimulation(state).hero.whirl, undefined);
    state.night.zhizhuoWhirl = 'UNKNOWN_WHIRL';
    assert.throws(() => validateState(state), /智卓旋风快照/);
});

test('the painted throw hands the bag to one upright projectile that moves straight to the hit point in all four directions', () => {
    class Sprite {
        rotation = 0;
        graphics = { drawTriangles() { return {}; }, drawTexture() {}, drawEllipse() {}, clear() {} };
        pos(x, y) { this.x = x; this.y = y; }
        scale(x, y) { this.scaleX = x; this.scaleY = y; }
    }
    global.Laya = { Sprite, Text: class extends Sprite {}, Rectangle: class {} };
    const layout = { worldY: y => y };
    for (const [direction, [dx, dy]] of Object.entries(directions)) {
        const nodes = new Map();
        const bag = new Sprite();
        const view = new DeliveryHeroVisuals({ addChild: child => nodes.set(child.name, child) }, bag, art);
        assert(!nodes.has(bag.name), 'the projectile is owned by the battle foreground');
        const hero = new DeliverySortie(1);
        hero.phase = 'fighting';
        const target = { enemy: { seq: 1, kind: 'enemy_raider', hp: 10, progress: 100, speed: 0 },
            at: { x: hero.position.x + dx * 20, y: hero.position.y + dy * 20 } };
        const mirror = direction === 'left';
        const count = dx === 0 ? 6 : 8;
        const root = 'hero_delivery_' + (mirror ? 'right' : direction);
        const clip = art.animation(root + '_attack');
        assert.equal(clip.frameIds.length, count);
        assert.equal(clip.contactFrame, count / 2);
        assert.equal(clip.restFrame, root + '_windup');
        assert.equal(clip.frameIds[clip.contactFrame], root + '_throw');
        assert.equal(clip.frameIds[count - 1], root + '_recover');
        const battle = { delivery: hero, outcome: null, heroReady: () => true };
        const seen = [], flightWidths = [];
        let releasePoint, baseWidth;
        for (let tick = 0; tick < 40; tick++) {
            const event = hero.advance(tick, [target]);
            const layers = view.update(battle, layout, [], 0, tick + 1, false, false);
            assert.equal(bag.visible, Boolean(hero.flight));
            if (hero.attackAt !== null && seen.at(-1) !== view.body.frame) seen.push(view.body.frame);
            if (event?.type === 'deliveryThrow') {
                releasePoint = { x: bag.x, y: bag.y };
                baseWidth = bag.width;
                assert.equal(view.body.frame, clip.frameIds[clip.contactFrame]);
                assert.equal(view.body.scaleX, mirror ? -WORLD_ART.heroMapScale : WORLD_ART.heroMapScale);
                assert.equal(Math.sign(bag.scaleX), Math.sign(view.body.scaleX));
                assert.equal(hero.flight.direction, direction.toUpperCase());
                // Independent measurements from the release-pose hand and the transparent projectile's handle.
                const hands = { up: [-73, -90], down: [57, -60],
                    left: [-79, -68], right: [79, -68] };
                const [handX, handY] = hands[direction];
                assert(Math.abs(bag.x - bag.scaleX * bag.width * 10.875/59 - view.body.x - handX*view.body.width*WORLD_ART.heroMapScale/308)<.25);
                assert(Math.abs(bag.y - bag.width * bag.scaleY * 20.635/59 - hero.position.y - handY*view.body.width*WORLD_ART.heroMapScale/308)<.25);
            }
            if (hero.flight) {
                const { start, landing, at } = hero.flight;
                const p = (tick - start) / (landing - start);
                assert(Math.abs(bag.x - (releasePoint.x + (at.x - releasePoint.x) * p)) < 1e-8, `${direction}: linear flight x`);
                assert(Math.abs(bag.y - (releasePoint.y + (at.y - releasePoint.y) * p)) < 1e-8, `${direction}: linear flight y`);
                assert.equal(bag.rotation, 0, `${direction}: the parcel holds its starting angle`);
                assert.equal(Math.sign(bag.scaleX), mirror ? -1 : 1);
                assert.equal(Math.abs(bag.scaleX), bag.scaleY, `${direction}: the node scales uniformly`);
                assert.equal(bag.width, baseWidth, `${direction}: the texture geometry stays fixed`);
                assert(!layers.some(layer => layer.node === bag), 'the projectile bypasses actor depth sorting');
                flightWidths.push(bag.width * bag.scaleY);
            }
            if (event?.type === 'deliveryHit') {
                assert.equal(view.body.frame, root + '_idle');
                assert.equal(view.body.scaleX, mirror ? -WORLD_ART.heroMapScale : WORLD_ART.heroMapScale);
                break;
            }
        }
        assert.deepEqual(seen, clip.frameIds, direction);
        const peak = Math.max(...flightWidths), peakStep = flightWidths.indexOf(peak);
        assert(peakStep > 0 && peakStep <= flightWidths.length * .4, 'paper bag reaches full size early in flight');
        assert(flightWidths.filter(width => width === peak).length >= 2, 'paper bag holds full size before shrinking');
        const afterPeak = flightWidths.slice(peakStep + 1);
        assert(afterPeak.every((width, index) => width <= (index ? afterPeak[index - 1] : peak)), 'paper bag does not grow again before landing');
        assert.equal(flightWidths.at(-1), peak * .5, 'last visible paper bag is half its peak width');
        assert.equal(flightWidths.at(-2), flightWidths.at(-1), 'paper bag stays small for the final visible steps');
    }
});

test('four directional painted melee clips show their contact poses on simulated hits', () => {
    const { HeroVisuals } = read('view/HeroVisuals');
    class Sprite {
        graphics = { drawTriangles() { return {}; }, drawTexture() {}, drawEllipse() {}, clear() {}, drawPoly() {}, drawLines() {} };
        pos(x, y) { this.x = x; this.y = y; }
    }
    global.Laya = { Sprite, Rectangle: class {} };
    const layout = { worldY: y => y };
    const world = { addChild() {} };
    assert.equal(clips.has('hero_zhizhuo_left_attack'), false);
    assert.equal(clips.has('hero_zhizhuo_left_walk'), false);
    for (const model of [HERO, SONGLEI]) for (const [direction, [dx, dy]] of Object.entries(directions)) {
        const hero = new HeroSortie(1, true, undefined, true, model.actorId);
        // Keep the target alive long enough to observe both simulated impacts.
        hero.position.y = 650;
        const enemy = { seq: 1, kind: 'enemy_raider', hp: 200, progress: 100, appearanceSeed: 17 };
        const target = { enemy, at: { x: hero.position.x + dx * 10, y: hero.position.y + dy * 10 } };
        const mirror = direction === 'left';
        const id = model.spritePrefix + '_' + (mirror ? 'right' : direction) + (model === HERO ? '_attack' : '_single_attack');
        const clip = art.animation(id);
        const view = new HeroVisuals(world, art, model);
        assert.equal(clip.frameIds.length, model === HERO ? 4 : 5);
        const landed = new Set();
        for (let tick = 0; tick < Math.round(HERO.extendedSortieSeconds / RULE.step) && landed.size < 2; tick++) {
            const hit = hero.advance(tick, [target]);
            if (!hit) continue;
            assert.equal(hero.direction, direction.toUpperCase());
            view.update({ hero, tick, outcome: null, heroReady: () => true, meleeHero: () => hero }, layout, [{ ...hit, type: 'heroHit' }], tick * RULE.step);
            assert.equal(view.body.frame, clip.frameIds[clip.contactFrame]);
            assert.equal(view.body.scaleX, mirror ? -WORLD_ART.heroMapScale : WORLD_ART.heroMapScale);
            landed.add(hit.strike);
        }
        assert.deepEqual([...landed], [0, 1], id);
    }
});

test('智卓和四辈儿的复制体每走 42 单位换两步，传送不计步，四向挥瓶不改变人物倍率和阴影足点', () => {
    const { HeroVisuals } = read('view/HeroVisuals');
    const { SibeierCopyVisuals } = read('view/SibeierCopyVisuals');
    class Sprite {
        graphics = { drawTriangles() { return {}; }, clear() {} };
        pos(x, y) { this.x = x; this.y = y; }
    }
    global.Laya = { Sprite, Rectangle: class {} };
    const layout = { worldY: y => y };
    for (const [direction, [dx, dy]] of Object.entries(directions)) {
        const nodes = new Map(), world = { addChild: node => nodes.set(node.name, node) };
        const view = new HeroVisuals(world, art), twin = new SibeierCopyVisuals(world, art);
        const hero = new HeroSortie(1, true, undefined, true, HERO.actorId, undefined, read('game/BattleRoad').centeredSixTowerRoad);
        const battle = { outcome: null, tick: 0, heroReady: () => true, meleeHero: () => hero };
        const copy = { id: HERO.actorId, actor: hero, born: 0, until: 120 };
        const root = 'hero_zhizhuo_' + (direction === 'left' ? 'right' : direction);
        const walk = art.animation(root + '_walk'), attack = art.animation(root + '_attack');
        const width = art.widthForVisibleHeight('hero_zhizhuo_down_idle', WORLD_ART.heroStandingHeight);
        const render = (expected, tick) => {
            battle.tick = tick;
            view.update(battle, layout, [], tick * RULE.step);
            twin.update(copy, tick, layout, []);
            for (const body of [view.body, nodes.get('SibeierDouble')]) {
                assert.equal(body.frame, expected);
                assert.equal(body.scaleX, direction === 'left' ? -WORLD_ART.heroMapScale : WORLD_ART.heroMapScale);
                assert(Math.abs(body.width / frames[expected].sourceSize.w - width / walk.canvas.w) < 1e-10);
            }
            for (const shadow of [nodes.get('HeroShadow:zhizhuo'), nodes.get('SibeierDoubleShadow')]) {
                const idle = frames[root + '_idle'];
                assert(Math.abs(shadow.y - hero.position.y - (idle.groundContact.y - idle.pivot.y) * width * WORLD_ART.heroMapScale / walk.canvas.w) < 1e-10);
            }
        };
        Object.assign(hero.position, { x: 360, y: 560 });
        hero.direction = direction.toUpperCase();
        hero.motion = 'walk';
        render(walk.frameIds[2], 0);
        // 一次可走到下一格，里程只能计到实际落点。
        hero.fieldMoveScale = 8 / (hero.fieldSpeed * RULE.step);
        const sequence = [];
        for (let step = 1; step <= 6; step++) {
            hero.advance(step, [], { at: { x: hero.position.x + dx * 7, y: hero.position.y + dy * 7 }, steady: true });
            assert.equal(hero.walkDistance, step * 7);
            render(walk.frameIds[(step + 2) % 6], step * 2);
            sequence.push(view.body.frame);
        }
        assert.equal(new Set(sequence).size, 6);
        hero.position.y -= 80;
        render(sequence.at(-1), 12);
        render(sequence.at(-1), 36);
        hero.motion = 'attack';
        for (const [index, frame] of attack.frameIds.entries()) {
            hero.motionSeconds = index / attack.fps;
            render(frame, 37 + index);
        }
        hero.motion = 'walk';
        render(walk.frameIds[2], 42);
        twin.update(copy, copy.until, layout, []);
        assert(!nodes.get('SibeierDouble').visible && !nodes.get('SibeierDoubleShadow').visible);
    }
});

test('Songlei uses the one-strike contact cel in each direction and mirrors the right frame on the left', () => {
    const { HeroVisuals } = read('view/HeroVisuals');
    class Sprite {
        graphics = { drawTriangles() { return {}; }, drawTexture() {}, drawEllipse() {}, clear() {} };
        pos(x, y) { this.x = x; this.y = y; }
    }
    global.Laya = { Sprite, Rectangle: class {} };
    for (const [direction, [dx, dy]] of Object.entries(directions)) {
        const mirror = direction === 'left', root = SONGLEI.spritePrefix + '_' + (mirror ? 'right' : direction);
        const hero = new HeroSortie(2, true, undefined, true, SONGLEI.actorId, undefined, undefined, false,
            1, undefined, undefined, () => 96, 0, true, true);
        hero.position.y = 650;
        const view = new HeroVisuals({ addChild() {} }, art, SONGLEI);
        const target = { enemy: { seq: 1, kind: 'enemy_raider', hp: 200, progress: 100, appearanceSeed: 17 },
            at: { x: hero.position.x + dx * 10, y: hero.position.y + dy * 10 } };
        const clip = art.animation(root + '_single_attack');
        assert.equal(clip.frameIds.length, 5);
        assert.equal(clip.contactFrame, 2);
        assert.equal(clip.fps, 5);
        let count = 0;
        for (let tick = 0; tick < hero.attackTicks; tick++) {
            const hit = hero.advance(tick, [target]);
            if (!hit) continue;
            view.update({ tick, outcome: null, heroReady: () => true, meleeHero: () => hero }, { worldY: y => y },
                [{ ...hit, type: 'heroHit' }], tick * RULE.step);
            assert.equal(view.body.frame, clip.frameIds[clip.contactFrame]);
            assert.equal(view.body.scaleX, mirror ? -WORLD_ART.heroMapScale : WORLD_ART.heroMapScale);
            assert.deepEqual(hit.hurt.map(e => e.hp), [198]);
            count++;
        }
        assert.equal(count, 1);
    }
});

for (const [rules, radius] of [[ZHIZHUO_WHIRL.closeRules, 56], [ZHIZHUO_WHIRL.rules, 72]])
test(`Zhizhuo ${rules} hits its exact edge and never adds a seventh unique target in the same whirl`, () => {
    const hero = new HeroSortie(13, true, undefined, true, HERO.actorId, undefined, undefined, false, 1, undefined,
        { pace: 2.4, seed: 3, day: 1, rules }, seconds => Math.round(seconds * 2.4 / RULE.step));
    const candidate = (seq, distance, kind = 'enemy_raider') => ({
        at: { x: hero.position.x + distance, y: hero.position.y }, enemy: { seq, hp: 1000, kind },
    });
    const first = [candidate(1, 8, 'enemy_chief'), candidate(2, 11), candidate(3, 14), candidate(4, 22),
        candidate(5, radius), candidate(6, radius + 1)];
    hero.whirlAt = 0;
    const pulse = hero.whirl.pulse;
    assert.deepEqual(hero.advance(pulse, first).hurt.map(e => e.seq), [1, 2, 3, 4, 5]);
    const newcomers = [candidate(7, 7), candidate(8, 8), candidate(9, 8)];
    assert.deepEqual(hero.advance(2 * pulse, [...newcomers, first[3]]).hurt.map(e => e.seq), [7, 4]);
    assert.deepEqual(hero.advance(3 * pulse, [...first, ...newcomers.slice(1)]).hurt.map(e => e.seq), [1, 2, 3, 4, 5]);
});

test('V4 changes the whirlwind hit radius while drawing the original V3 effect at each depth', () => {
    const { HeroVisuals } = read('view/HeroVisuals');
    const { GameLayout } = read('view/GameLayout');
    const { HeroDance } = read('game/HeroDance');
    class Sprite {
        marks = [];
        graphics = { drawTriangles() { return {}; },
            drawEllipse() {}, clear: () => { this.marks.length = 0; },
            drawPoly: (...args) => this.marks.push(args), drawLines: (...args) => this.marks.push(args),
            drawTexture: (...args) => this.marks.push(args)
        };
        pos(x, y) { this.x = x; this.y = y; }
    }
    global.Laya = { Sprite, Rectangle: class {}, Matrix: class {} };
    const normalPace = 2.4;
    const clock = seconds => Math.round(seconds * normalPace / RULE.step);
    for (const [width, height] of [[375, 667], [390, 844]]) {
        const layout = new GameLayout({ windowWidth: width, windowHeight: height, statusBarHeight: 30 }, { width: 0, height: 0 });
        layout.battlePerspective = true;
        for (const [x, y] of [[360, 280], [298, 500], [433, 740]]) {
            const hero = new HeroSortie(13, true, undefined, true, HERO.actorId, undefined, undefined, false, 1, undefined,
                { pace: normalPace, seed: 3, day: 1, rules: ZHIZHUO_WHIRL.rules }, clock);
            Object.assign(hero.position, { x, y });
            hero.motion = "whirl";
            const dance = hero.teamBoost = new HeroDance(clock(4));
            dance.startAfterHit(clock(1));
            const nodes = new Map();
            const view = new HeroVisuals({ addChild(node) { nodes.set(node.name, node); } }, art);
            const battle = { hero, tick: 0, normalPace, outcome: null, heroReady: () => true, meleeHero: () => hero };
            for (const tick of [0, dance.startsAt, dance.endsAt]) {
                const radius = 72 * dance.at(tick).range;
                // 每个方向单独判定，避免不同目标的六个名额影响范围边界。
                for (const [dx, dy] of [...Object.values(directions), [.6, .8], [-.6, -.8]]) {
                    const target = (seq, distance) => ({ enemy: { seq, kind: 'enemy_raider', hp: 1000 },
                        at: { x: x + dx * distance, y: y + dy * distance } });
                    hero.whirlAt = tick;
                    const inside = target(1, radius - .5), outside = target(2, radius + .5);
                    assert.deepEqual(hero.advanceWhirl(tick, [inside, outside]).hurt.map(enemy => enemy.seq), [1]);
                    assert.equal(outside.enemy.hp, 1000);
                }
                view.update(battle, layout, [], tick * RULE.step, false);
                const wind = () => [view.effects.marks, nodes.get('ZhizhuoWhirlBehind').marks];
                const original = wind().map(marks => [...marks]);
                assert(original.every(marks => marks.length > 0));
                hero.whirl.rules = ZHIZHUO_WHIRL.closeRules;
                hero.whirl.radius = ZHIZHUO_WHIRL.closeRadius;
                view.update(battle, layout, [], tick * RULE.step, false);
                assert.deepEqual(wind(), original);
                hero.whirl.rules = ZHIZHUO_WHIRL.rules;
                hero.whirl.radius = ZHIZHUO_WHIRL.hitRadius;
            }
        }
    }
});

for (const [rules, enhanced] of [[ZHIZHUO_WHIRL.legacyRules, false], [ZHIZHUO_WHIRL.wideRules, false], [ZHIZHUO_WHIRL.wideRules, true]])
test(`Zhizhuo ${enhanced ? HERO_SKILL_RULES : rules} sweeps the intended targets and rotates through four orthogonal poses`, () => {
    const { HeroVisuals } = read('view/HeroVisuals');
    class Sprite {
        textures = [];
        graphics = { drawTriangles() { return {}; },
            drawEllipse() {}, clear: () => { this.textures.length = 0; }, drawPoly() {}, drawLines() {},
            drawTexture: (...parameters) => this.textures.push(parameters)
        };
        pos(x, y) { this.x = x; this.y = y; }
    }
    global.Laya = { Sprite, Rectangle: class {}, Matrix: class {
        constructor(a, b, c, d, tx, ty) { Object.assign(this, { a, b, c, d, tx, ty }); }
    } };
    const nodes = new Map();
    const world = { addChild(node) { nodes.set(node.name, node); } }, layout = { worldY: y => y }, normalPace = 2.4;
    const clock = seconds => Math.round(seconds * normalPace / RULE.step);
    const duration = clock(enhanced ? HERO_SKILLS.zhizhuo.duration : ZHIZHUO_WHIRL.duration);
    const cooldown = clock(enhanced ? HERO_SKILLS.zhizhuo.cooldown : ZHIZHUO_WHIRL.cooldown);
    const expectedPulses = Array.from({length: duration / 12}, (_, index) => (index + 1) * 12);
    const spin = art.animation('hero_zhizhuo_spin_loop');
    assert.equal(spin.fps, spin.frameIds.length / ZHIZHUO_WHIRL.turnSeconds);
    assert.deepEqual(spin.frameIds, ['down', 'right', 'up', 'right'].flatMap(direction =>
        [0, 1].map(pose => 'hero_zhizhuo_spin_' + direction + '_' + pose)));
    for (const [direction, [dx, dy]] of Object.entries(directions)) {
        const hero = new HeroSortie(13, true, undefined, true, HERO.actorId, undefined, undefined, false, 1, undefined,
            { pace: normalPace, seed: 3, day: 1, rules }, enhanced ? clock : undefined);
        hero.whirl.random.range = () => 0;
        hero.position.y = 650;
        const anchor = { ...hero.position };
        const make = (seq, x, y, extra = {}) => ({ enemy: { seq, kind: 'enemy_raider', hp: 1000, progress: 10, ...extra },
            at: { x: anchor.x + x, y: anchor.y + y } });
        const primary = make(1, dx * 10, dy * 10);
        const boss = make(3, 24, 0, { kind: 'enemy_chief' });
        const air = make(2, -8, 0, { zhaoLift: { until: 1000 } });
        const side = make(5, -24, 0), rear = make(4, 0, 24), fifth = make(6, 0, -60), far = make(7, 0, -111),
            edge = make(8, 96, 0), dead = make(9, 3, 0, { hp: 0 }), newEdge = make(10, 110, 0);
        const unordered = [far, fifth, side, edge, dead, rear, boss, air, primary, newEdge];
        const legacy = rules === ZHIZHUO_WHIRL.legacyRules;
        const view = new HeroVisuals(world, art);
        const battle = { hero, tick: 0, normalPace, outcome: null, heroReady: () => true, meleeHero: () => hero };
        const rotation = ['down', 'right', 'up', 'left'];
        const hits = [], pulses = [];
        let start;
        for (let tick = 0; tick <= duration + 100; tick++) {
            battle.tick = tick;
            const event = hero.advance(tick, start === undefined ? [primary] : unordered);
            if (event?.phase === 'start') start = tick;
            const feedback = event ? [event.type ? event : { ...event, type: 'heroHit' }] : [];
            view.update(battle, layout, feedback, tick * RULE.step / normalPace);
            if (event && !event.type) {
                hits.push(tick);
                assert.equal(view.body.frame, 'hero_zhizhuo_' + (direction === 'left' ? 'right' : direction) + '_attack_1');
                assert.equal(primary.enemy.hp, 974);
            }
            if (start !== undefined) {
                const elapsed = tick - start;
                const turnTicks = 12;
                const index = (rotation.indexOf(direction) * 2 + Math.floor(elapsed * spin.frameIds.length / turnTicks)) % spin.frameIds.length;
                assert.equal(view.body.frame, spin.frameIds[index]);
                assert.equal(view.body.scaleX, index >= 6 ? -WORLD_ART.heroMapScale : WORLD_ART.heroMapScale);
                assert.deepEqual(hero.position, anchor);
                const ghosts = nodes.get('HeroBottleSwings').textures;
                assert.equal(ghosts.length, 2);
                assert(ghosts.every(([texture,,,length]) => texture.id === 'fx_zhizhuo_bottle_trail' && length === ghosts[0][3]));
                assert(ghosts.every((ghost, i) => i === 0 || ghost[5].tx > ghosts[i - 1][5].tx));
                if (event?.phase === 'pulse') {
                    pulses.push(elapsed);
                    assert.deepEqual(event.hurt.map(enemy => enemy.seq), enhanced ? [1, 3, 4, 5, 6, 8, 10]
                        : legacy ? [1, 3, 4, 5] : [1, 3, 4, 5, 6, 8]);
                }
                if (elapsed === duration) break;
            }
        }
        assert.equal(hits.length, 1);
        assert.deepEqual(pulses, expectedPulses);
        assert.equal(hero.whirlReadyAt, start + duration + cooldown);
        assert.equal(boss.enemy.hp, 1000 - expectedPulses.length * Math.floor(13 * ZHIZHUO_WHIRL.damageMultiplier * HERO.duel.bossMultiplier));
        for (const target of [air, far]) assert.equal(target.enemy.hp, 1000);
        assert.equal(dead.enemy.hp, 0);
        for (const target of [fifth, edge])
            assert.equal(target.enemy.hp, legacy ? 1000 : 1000 - expectedPulses.length * Math.floor(13 * ZHIZHUO_WHIRL.damageMultiplier));
    }
});

test('the courier keeps the windup side when a target crosses the release diagonal', () => {
    const hero = new DeliverySortie(1);
    hero.phase = 'fighting';
    const target = { enemy: { seq: 1, kind: 'enemy_raider', hp: 10, progress: 100, speed: 0 },
        at: { x: hero.position.x + 20, y: hero.position.y + 19 } };
    hero.advance(0, [target]);
    assert.equal(hero.direction, 'RIGHT');
    target.at.y = hero.position.y + 21;
    for (let tick = 1; tick <= 25; tick++) {
        const event = hero.advance(tick, [target]);
        if (event?.type !== 'deliveryThrow') continue;
        assert.equal(hero.direction, 'RIGHT');
        assert.equal(event.flight.direction, 'RIGHT');
        assert.equal(event.flight.at.y, target.at.y);
        return;
    }
    assert.fail('the aimed target stayed in range but the throw never released');
});

test('express landing opens a wider paper bag while its ground marks use the hit radius', () => {
    class Sprite {
        lines = [];
        polygons = [];
        circles = [];
        graphics = { drawTriangles() { return {}; }, drawTexture() {},
            clear: () => { this.lines.length = this.polygons.length = this.circles.length = 0; },
            drawEllipse() {},
            drawCircle: (x, y, radius) => this.circles.push([x, y, radius]),
            drawLines: (_x, _y, points) => this.lines.push(points),
            drawPoly: (x, y, points) => this.polygons.push([x, y, points])
        };
        pos(x, y) { this.x = x; this.y = y; }
        scale(x, y) { this.scaleX = x; this.scaleY = y; }
    }
    global.Laya = { Sprite, Text: class extends Sprite { textWidth = 80; }, Rectangle: class {} };
    const nodes = new Map();
    const view = new DeliveryHeroVisuals({ addChild: node => nodes.set(node.name, node) }, new Sprite(), art);
    const delivery = new DeliverySortie(56);
    delivery.phase = 'fighting';
    const battle = { delivery, outcome: null, heroReady: () => true };
    const layout = new GameLayout({ windowWidth: 390, windowHeight: 844, statusBarHeight: 30 }, { width: 0, height: 0 });
    layout.battlePerspective = true;
    const landing = { type: 'deliveryHit', express: true, at: { x: 359, y: 785 }, radius: 137.75, hurt: [] };
    const impactBag = nodes.get('DeliveryImpactBag'), ground = nodes.get('DeliveryFoodSplash'), air = nodes.get('DeliveryExpressAir');
    view.update(battle, layout, [landing], 0, 1, false, false);
    const impactWidth = impactBag.width * impactBag.scaleX;
    assert(impactBag.visible);
    assert.deepEqual(ground.polygons, []);
    assert.equal(ground.lines.length, 16);
    const center = projectBattlePoint(layout, landing.at);
    for (const path of ground.lines) for (let i = 0; i < path.length; i += 2)
        assert(Math.abs(Math.hypot(path[i] - center.x, path[i + 1] - center.y) - landing.radius) < 1e-8);
    view.update(battle, layout, [], .16, 2, false, false);
    assert(!impactBag.visible);
    assert(air.polygons.length >= 2);
    const [left, right] = air.polygons.slice(0, 2);
    assert(right[0] + Math.max(...right[2].filter((_, i) => i % 2 === 0)) -
        left[0] - Math.min(...left[2].filter((_, i) => i % 2 === 0)) > impactWidth);
    view.update(battle, layout, [], 1, 3, false, false);
    assert(!ground.visible && !air.visible && !impactBag.visible);
    view.update(battle, layout, [{ ...landing, express: undefined, rush: true }], 1.2, 4, false, false);
    const [[x, y, r]] = ground.circles;
    assert.deepEqual({ x, y }, center);
    assert(Math.abs(r - landing.radius * .2) < 1e-8);
    assert.equal(ground.lines.length, 12);
    for (const arc of ground.lines) for (let i = 0; i < arc.length; i += 2)
        assert(Math.abs(Math.hypot(arc[i] - center.x, arc[i + 1] - center.y) - landing.radius) < 1e-8);
});

test('seat changes switch directly between riding and standing by the same bike', () => {
    class Sprite {
        graphics = { drawTriangles() { return {}; }, drawTexture() {}, drawEllipse() {}, clear() {} };
        addChild() {}
        pos(x, y) { this.x = x; this.y = y; }
    }
    global.Laya = { Sprite, Text: class extends Sprite {}, Rectangle: class {} };
    const hero = new DeliverySortie(1);
    Object.assign(hero.position, hero.parked);
    const nodes = new Map(), layout = { worldY: y => y };
    const view = new DeliveryHeroVisuals({ addChild: p => nodes.set(p.name, p) }, new Sprite(), art);
    const battle = { delivery: hero, outcome: null, heroReady: () => true };
    const bike = nodes.get('DeliveryParkedScooter');
    const draw = (phase, tick, clock = 0) => {
        hero.phase = phase;
        view.update(battle, layout, [], clock, tick + 1, false, false);
        assert.equal(view.body.y, hero.position.y);
        assert.equal(view.body.scaleY, WORLD_ART.heroMapScale);
    };
    draw('ridingOut', 0);
    assert.equal(view.body.frame, 'hero_delivery_up_ride');
    assert.equal(view.body.x, hero.parked.x);
    assert.equal(bike.visible, false);
    draw('fighting', 1);
    assert.equal(view.body.frame, 'hero_delivery_up_idle');
    assert.equal(bike.visible, true);
    // 空车沿用原车图的 168/137，骑行和下车共用定稿站姿 308/184，英雄倍率只作用于人物节点。
    assert(Math.abs(bike.width - WORLD_ART.villageActor.standingHeight * 168 / 137) < 1e-9);
    assert(Math.abs(view.body.width - WORLD_ART.heroStandingHeight * 308 / 184) < 1e-9);
    assert.deepEqual([bike.x, bike.y], [hero.parked.x, hero.parked.y]);
    const stoodBeside = view.body.x;
    assert(stoodBeside > bike.x);
    draw('walkingBack', 2);
    assert.equal(bike.visible, true);
    assert.equal(view.body.x, stoodBeside);
    assert.equal(view.body.frame, 'hero_delivery_up_idle');
    draw('ridingBack', 3);
    const ride = art.animation('hero_delivery_down_ride_cycle');
    assert.equal(view.body.frame, ride.frameIds[0]);
    draw('ridingBack', 45, .26);
    assert.equal(view.body.frame, ride.frameIds[0]);
    hero.walkDistance = 42 / ride.frameIds.length;
    draw('ridingBack', 75, 1.26);
    assert.equal(view.body.frame, ride.frameIds[1]);
    assert.equal(view.body.x, hero.parked.x);
    assert.equal(bike.visible, false);
});

test('the continuous-night scooter stays at the first dismount through walking, throwing and later travel', () => {
    class Sprite {
        graphics = { drawTriangles() { return {}; }, drawTexture() {}, drawEllipse() {}, clear() {}, drawLine() {} };
        addChild() {}
        pos(x, y) { this.x = x; this.y = y; }
        scale(x, y) { this.scaleX = x; this.scaleY = y; }
        getGraphicBounds() {}
    }
    global.Laya = { Sprite, Text: class extends Sprite {}, Rectangle: class {} };
    const { legacyRoad } = read('game/BattleRoad');
    const { GARDEN } = read('view/config/VillageSceneConfig');
    const hero = new DeliverySortie(1, true, undefined, false, undefined, undefined, legacyRoad, false, 1, true);
    const spot = legacyRoad.pointAt(legacyRoad.length);
    Object.assign(hero.position, spot);
    const nodes = new Map(), layout = { worldY: y => y };
    const view = new DeliveryHeroVisuals({ addChild: p => nodes.set(p.name, p) }, new Sprite(), art);
    const battle = { delivery: hero, outcome: null, heroReady: () => true };
    const bike = nodes.get('DeliveryParkedScooter');
    const draw = tick => view.update(battle, layout, [], tick * RULE.step, tick + 1, false, false);
    draw(0);
    assert.equal(view.body.frame, 'hero_delivery_up_ride');
    assert.equal(bike.visible, false);
    const at = { x: spot.x, y: spot.y - 75 };
    const target = { enemy: { seq: 1, kind: 'enemy_raider', hp: 10, progress: 100, speed: 0 }, at };
    let thrown = false;
    for (let tick = 1; tick <= 100; tick++) {
        const event = hero.advance(tick, [target], { at, target: thrown ? undefined : target });
        draw(tick);
        assert.equal(bike.visible, true);
        assert.deepEqual({ x: bike.x, y: bike.y }, spot);
        assert(!view.body.frame.includes('_ride'));
        if (event?.type === 'deliveryThrow') thrown = true;
    }
    assert(thrown);
    assert.equal(view.body.y, at.y);
    hero.advance(101, [], { at: spot, travel: true, retreat: true });
    draw(101);
    assert(hero.walking && view.body.frame.includes('_walk'));
    assert.deepEqual({ x: bike.x, y: bike.y }, spot);
    battle.outcome = 'WIN';
    draw(102);
    assert.equal(bike.visible, false);
    view.update(null, layout, [], 0, 0, true, false);
    assert.equal(bike.visible, true);
    assert.deepEqual({ x: bike.x, y: bike.y }, GARDEN.scooter);
});

test('hero ground shadow follows painted contact under different scales and mirroring', () => {
    const { drawHeroGroundShadow } = read('view/HeroGroundShadow');
    const point = { graphics: { clear() {}, drawTexture() {}, drawTriangles() { return {}; } }, pos(x, y) { this.x = x; this.y = y; } };
    for (const [id, originalWidth, standingHeight, originalOffset] of [
        // 宋磊按正面站姿的非零轮廓定标，背向两次抬脚沿用背向站姿鞋底中点。
        ['hero_songlei_up_walk_0', 342, 184, .5], ['hero_songlei_up_walk_3', 342, 184, .5],
        ['hero_songlei_right_single_attack_2', 342, 184, -6], ['hero_delivery_right_walk_0', 308, 184, 0],
        // 智卓双瓶定稿按 152 定标。侧身站姿末七行鞋底中心在 x=88.5，较角色轴线偏右 4.5 像素。
        ['hero_zhizhuo_right_idle', 168, 152, 4.5], ['hero_zhaoliang_right_roll_00', 156, 133, -1.5],
        ['hero_ernan_down_idle', 200, 96, 0]
    ]) {
        const { sourceSize, pivot, groundContact } = art.contentBounds(id);
        const idle = id.split('_').slice(0, 2).join('_') + '_down_idle';
        const width = art.widthForVisibleHeight(idle, 96);
        assert(Math.abs(width / originalWidth - 96 / standingHeight) < 1e-12, id);
        assert(Math.abs((groundContact.x - pivot.x) / sourceSize.w - originalOffset / originalWidth) < 1e-12, id);
        for (const mirror of [true, false]) {
            drawHeroGroundShadow(point, art, id, { x: 100, y: 160 }, width, mirror);
            assert(Math.abs(point.x - (100 + originalOffset * 96 / standingHeight * (mirror ? -1 : 1))) < 1e-12, id);
            assert(Math.abs(point.y - (160 + (groundContact.y - pivot.y) * width / sourceSize.w)) < 1e-12, id);
        }
    }
});

test('Song Lei and his copy use the approved strike timing including the recovery boundary', () => {
    for (const direction of ['up', 'down', 'right']) {
        const id = 'hero_songlei_' + direction + '_single_attack';
        const clip = art.animation(id);
        // 1.1.0206 的四个切换时点保持原位，新增格仅补起手。
        const starts = [0, .15, .25, .44, .58];
        assert.deepEqual(clip.frameStartSeconds, starts);
        assert.equal(clip.frameIds.at(-1), clip.restFrame);
        for (const [i, time] of starts.entries()) {
            if (i) assert.equal(art.frameId(id, time - .001), clip.frameIds[i - 1]);
            assert.equal(art.frameId(id, time), clip.frameIds[i]);
            assert.equal(art.frameId(id, time, false), clip.restFrame);
        }
    }
});

test('batched simulation ticks still show the doctor contacting the enemy on the first rendered lightning frame', () => {
    const { HeroVisuals } = read('view/HeroVisuals');
    class Sprite {
        graphics = { drawTriangles() { return {}; }, drawTexture() {}, drawEllipse() {}, clear() {} };
        pos(x, y) { this.x = x; this.y = y; }
    }
    global.Laya = { Sprite, Rectangle: class {} };
    const hero = new HeroSortie(1, true, undefined, true, SONGLEI.actorId);
    hero.position.y = 650;
    const target = { enemy: { seq: 1, kind: 'enemy_raider', hp: 300, progress: 100, appearanceSeed: 17 },
        at: { x: hero.position.x + 10, y: hero.position.y } };
    const battle = { hero, outcome: null, tick: 0, heroReady: () => true, meleeHero: () => hero };
    const view = new HeroVisuals({ addChild() {} }, art, SONGLEI);
    const layout = { worldY: y => y };
    let stunned = false;
    for (let tick = 0; tick < 1000; tick++) {
        const hit = hero.advance(tick, [target]);
        if (!hit || !target.enemy.paralyzedUntil) continue;
        const event = { ...hit, type: 'heroHit', tick };
        hero.advance(tick + 1, [target]);
        assert.equal(hero.motion, 'idle');
        battle.tick = tick + 2;
        const clip = art.animation('hero_songlei_right_single_attack');
        const contact = clip.frameIds[clip.contactFrame];
        view.update(battle, layout, [event]);
        assert.equal(view.body.frame, contact);
        view.update(battle, layout, []);
        assert.equal(view.body.frame, contact, 'a duplicate render in the same battle tick keeps the pose');
        hero.advance(tick + 2, [target]);
        battle.tick++;
        view.update(battle, layout, []);
        assert.equal(view.body.frame, 'hero_songlei_right_idle');
        stunned = true;
        break;
    }
    assert(stunned);
});

test('a winning melee contact shows the real final pose, then clears on the presentation clock', () => {
    const { HeroVisuals } = read('view/HeroVisuals');
    class Sprite {
        graphics = { drawTriangles() { return {}; }, drawTexture() {}, drawEllipse() {}, clear() {}, drawPoly() {}, drawLines() {} };
        pos(x, y) { this.x = x; this.y = y; }
    }
    global.Laya = { Sprite, Rectangle: class {} };
    const layout = { worldY: y => y };
    for (const model of [HERO, SONGLEI]) {
        const hero = new HeroSortie(1, true, undefined, true, model.actorId);
        const view = new HeroVisuals({ addChild() {} }, art, model);
        // The view sees an event and a frozen simulation tick on the same render.
        const battle = { hero, outcome: 'WIN', tick: 12, heroReady: () => true, meleeHero: () => hero };
        const at = { x: 302, y: 650 };
        const hit = { type: 'heroHit', strike: 1, direction: 'LEFT', at, hurt: [{ hp: 0 }],
            electric: model === SONGLEI, tick: 11 };
        view.update(battle, layout, [], 0);
        assert.equal(view.body.visible, false);
        view.update(battle, layout, [hit], 1);
        const clip = art.animation(model.spritePrefix + (model === HERO ? '_right_attack' : '_right_single_attack'));
        assert.equal(view.body.visible, true);
        assert.equal(view.body.frame, clip.frameIds[clip.contactFrame]);
        assert.equal(view.body.scaleX, -WORLD_ART.heroMapScale);
        assert.deepEqual([view.body.x, view.body.y], [at.x, at.y]);
        view.update(battle, layout, [], 1.05);
        assert.equal(view.body.visible, true);
        view.update(battle, layout, [], 1.25);
        assert.equal(view.body.visible, false);
    }
});

test('Xuchao resumes from the matching passing pose after attacking and stands still without a late step', () => {
    const { XuchaoVisuals } = read('view/XuchaoVisuals');
    class Sprite {
        graphics = { drawTriangles() { return {}; }, drawTexture() {}, drawEllipse() {}, clear() {} };
        addChild() {}
        pos(x, y) { this.x = x; this.y = y; }
        scale(x, y) { this.scaleX = x; this.scaleY = y; }
    }
    global.Laya = { Sprite, Rectangle: class {} };
    const layout = { worldY: y => y };
    for (const direction of Object.keys(directions)) {
        const axis = direction === 'left' ? 'right' : direction;
        const walk = clips.get(`hero_xuchao_${axis}_walk`);
        const attack = clips.get(`hero_xuchao_${axis}_attack`);
        for (const half of [0, .5]) for (const next of ['walk', 'idle']) {
            const view = new XuchaoVisuals({ addChild() {} }, art);
            const owner = { position: { x: 325, y: 550 }, direction: direction.toUpperCase(), walkDistance: 0 };
            const battle = { xuchao: { owner, spawnProgress: () => 0 }, outcome: null };
            const draw = (at, motion, motionSeconds, expected) => {
                Object.assign(owner, { motion, motionSeconds });
                view.update(battle, layout, [], at);
                assert.equal(view.body.frame, expected);
                assert.equal(view.body.scaleX, direction === 'left' ? -WORLD_ART.heroMapScale : WORLD_ART.heroMapScale);
                assert.deepEqual([view.body.x, view.body.y], [325, 550]);
            };
            const passing = walk.frameIds[half ? 5 : 2];
            draw(0, 'walk', 0, walk.frameIds[2]);
            owner.walkDistance = 42 * half;
            draw(half, 'walk', 0, passing);
            draw(half + .02, 'attack', 0, attack.frameIds[0]);
            draw(half + .37, 'attack', .35, attack.frameIds[2]);
            draw(half + .72, 'attack', .70, attack.frameIds[3]);
            const resumed = next === 'walk' ? passing : walk.restFrame;
            draw(half + .77, next, 0, resumed);
            draw(half + .77, next, 0, resumed);
        }
    }
});

test('four-way launches stay on Xu Chao’s palm and Zhao’s wheel hub through turns and depth changes', () => {
    const { XuchaoVisuals } = read('view/XuchaoVisuals');
    const { ZhaoVisuals } = read('view/ZhaoVisuals');
    class Sprite {
        circles = [];
        lines = [];
        graphics = { drawTriangles() { return {}; }, clear: () => { this.circles = []; this.lines = []; },
            drawCircle: (...args) => this.circles.push(args), drawLines: (...args) => this.lines.push(args) };
        addChild() {}
        pos(x, y) { this.x = x; this.y = y; }
    }
    global.Laya = { Sprite, Rectangle: class {} };
    const world = { addChild() {} };
    const layout = new GameLayout({ windowWidth: 320, windowHeight: 568, statusBarHeight: 20 }, { width: 0, height: 0 });
    layout.battlePerspective = true;
    for (const y of [350, 780]) for (const [axis, [dx, dy]] of Object.entries(directions)) {
        const direction = axis.toUpperCase(), position = { x: 360, y }, aim = { x: 360 + 160 * dx, y: y + 160 * dy };
        const zhao = { position, direction, phase: 'fighting', attackAt: 10 };
        const battle = { zhao, tick: 20, enemies: [], heroReady: () => true };
        const chair = new ZhaoVisuals(world, art);
        chair.update(battle, layout, [], 1);
        const hub = chair.effects.circles[0].slice(0, 2);
        assert.equal(Math.sign(hub[0] - chair.body.x) + dx, 0);
        zhao.flight = { from: position, at: aim, direction, start: 20, landing: 30 };
        battle.tick++;
        chair.update(battle, layout, [], 1);
        const [waveX, waveY] = chair.wave.lines[0];
        assert(Math.hypot(waveX - hub[0], waveY - hub[1]) < 1e-8);
        assert.equal(chair.wave.lines.length, 2, 'first crest has an outline and core but no trailing arcs');
        battle.tick += 7;
        chair.update(battle, layout, [], 1);
        assert.equal(chair.wave.lines.length, 4);

        const owner = { position, direction, motion: 'attack', motionSeconds: .35, walkDistance: 0 };
        const caster = new XuchaoVisuals(world, art);
        const xuchao = { owner, summon: { ...owner, motion: 'idle' }, spawnProgress: () => 1,
            projectile: { origin: position, aim, direction, start: 20, contact: 31 } };
        const step = { xuchao, tick: 21 };
        const depth = caster.update(step, layout, [], 1);
        const [x, h, radius] = caster.effects.circles[2];
        const unit = Math.abs(caster.body.scaleX);
        const [palmX, palmY] = { up: [34,-53.5], down: [-18,-33.5], right: [36,-36], left: [-36,-36] }[axis];
        const pixel = caster.body.width * unit / frames[caster.body.frame].sourceSize.w;
        assert(Math.hypot(x - caster.body.x - palmX * pixel, h - caster.body.y - palmY * pixel) < radius);
        assert.equal(depth.find(it => it.node === caster.effects).y < caster.body.y, axis === 'up');
        step.tick += 5;
        caster.update(step, layout, [], 1);
        const inFlight = caster.effects.circles[2].slice();
        owner.direction = direction === 'DOWN' ? 'LEFT' : 'DOWN';
        caster.update(step, layout, [], 1);
        assert.deepEqual(caster.effects.circles[2], inFlight);
    }
});

test('Telang separates single taps from double slams, including mirrored and batched hits', () => {
    const { XuchaoVisuals } = read('view/XuchaoVisuals');
    const { battleActorScale } = read('view/BattleProjection');
    const { XUCHAO } = read('config/XuchaoHeroConfig');
    class Sprite {
        polygons = [];
        lines = [];
        graphics = { drawTriangles() { return {}; }, drawTexture() {}, drawEllipse() {}, drawCircle() {}, clear: () => { this.polygons = []; this.lines = []; },
            drawPoly: (...args) => this.polygons.push(args), drawLines: (...args) => this.lines.push(args) };
        addChild() {}
        pos(x, y) { this.x = x; this.y = y; }
        scale(x, y) { this.scaleX = x; this.scaleY = y; }
    }
    global.Laya = { Sprite, Rectangle: class {} };
    for (const vertical of [.72, 1.08]) for (const [direction, [dx, dy]] of Object.entries(directions)) {
        const nodes = new Map();
        const view = new XuchaoVisuals({ addChild: n => nodes.set(n.name, n) }, art);
        const layout = { battlePerspective: true, worldY: y => y * vertical };
        const hero = { owner: { position: { x: 325, y: 550 }, direction: 'RIGHT', motion: 'idle', walkDistance: 0 },
            summon: { position: { x: 395, y: 490 }, direction: direction.toUpperCase(), motion: 'idle', walkDistance: 0 },
            usesFieldSummon: true, spawnProgress: () => .03, projectile: null, buffUntil: 113 };
        const battle = { xuchao: hero, scheduler: { visible: () => true }, unifiedHeroMovement: true, tick: 91 };
        const ground = nodes.get('TelangGroundCrack'), buddy = nodes.get(XUCHAO.summon.name);
        view.update(battle, layout, [], .1);
        const spawnWidth = buddy.width;
        hero.spawnProgress = () => 1;
        view.update(battle, layout, [], .2);
        assert.equal(buddy.width, spawnWidth);
        assert(!ground.visible && !nodes.get('XuchaoEffects').visible);
        const at = { x: 395 + dx * 42, y: 490 + dy * 42 };
        const hit = { type: 'xuchaoHit', source: 'summon', slam: true, swallowed: false, at,
            hurt: [{ seq: 51, hp: 0 }], tick: 95, direction: direction.toUpperCase() };
        view.update(battle, layout, [{ ...hit, source: 'wave' }], .4);
        assert(!view.hasImpact);
        const prefix = 'hero_telang_' + (direction === 'left' ? 'right' : direction);
        const basic = clips.get(prefix + '_attack');
        assert.equal(basic.frameIds[0], prefix + '_idle');
        hero.summonContactTick = 92;
        Object.assign(hero.summon, { motion: 'attack', motionSeconds: .2 });
        view.update(battle, layout, [], .41);
        assert.equal(buddy.frame, basic.frameIds[1]);
        view.update(battle, layout, [{ ...hit, tick: 92, slam: false }], .42);
        assert.equal(buddy.frame, basic.frameIds[2]);
        assert(!ground.visible);
        hero.summon.motionSeconds = .6;
        view.update(battle, layout, [], .47);
        assert.equal(buddy.frame, basic.frameIds[3]);
        hero.summonSlam = true;
        hero.summonContactTick = hit.tick;
        Object.assign(hero.summon, { motion: 'attack', motionSeconds: .28 });
        const layer = view.update(battle, layout, [hit], .5).find(n => n.node === ground);
        const clip = clips.get(prefix + '_slam');
        assert.equal(buddy.frame, clip.frameIds[clip.contactFrame]);
        const depth = battleActorScale(layout, hero.summon.position.y);
        assert.equal(buddy.width, spawnWidth);
        assert.equal(buddy.scaleX, direction === 'left' ? -depth : depth);
        assert.equal(buddy.scaleY, depth);
        assert(layer.ground && layer.y < buddy.y);
        const projected = projectBattlePoint(layout, at);
        assert.deepEqual(ground.polygons[0].slice(0, 2), [projected.x, projected.y]);
        const first = JSON.stringify(ground.lines);
        view.update(battle, layout, [], .5);
        assert.equal(first, JSON.stringify(ground.lines));
        hero.summon.motionSeconds = .5;
        view.update(battle, layout, [], .65);
        assert.equal(buddy.frame, clip.frameIds[3]);
        hero.summon.motionSeconds = .65;
        view.update(battle, layout, [], .7);
        assert.equal(buddy.frame, clip.frameIds[4]);
        assert.notEqual(first, JSON.stringify(ground.lines));
        const count = ground.lines.length;
        battle.outcome = 'WIN';
        hero.summonContactTick = undefined;
        hero.summon.motion = 'idle';
        view.update(battle, layout, [{ ...hit, tick: 111 }], .85);
        assert(ground.visible && view.hasImpact);
        assert.equal(ground.lines.length, count, 'same target refreshes the crack');
        assert.equal(buddy.frame, clip.frameIds[clip.contactFrame], 'batched final hit still draws the contact pose');
        view.update(battle, layout, [], 1.65);
        assert(!ground.visible && !view.hasImpact);
    }
});

test('Erbai shows one non-mirrored quip per successful swing roll and keeps the pause clock', () => {
    const { ErbaiVisuals } = read('view/ErbaiVisuals');
    const { appearanceSeed } = read('game/EnemySeed');
    class Sprite {
        children = [];
        graphics = { drawTriangles() { return {}; }, drawTexture() {}, drawEllipse() {}, drawPoly() {}, drawLine() {}, clear() {} };
        addChild(child) { this.children.push(child); }
        pos(x,y) { this.x=x; this.y=y; }
        scale(x,y) { this.scaleX=x; this.scaleY=y; }
    }
    class Text extends Sprite {
        get textWidth() { return this.text.length * this.fontSize; }
        get textHeight() { return this.fontSize; }
    }
    global.Laya={Sprite,Text,Rectangle:class {}};
    const words=['卡哇伊！','伊古伊古！','呀咩爹！','咕噜噶冷！'];
    const nodes=new Map();
    const view=new ErbaiVisuals({addChild:n=>nodes.set(n.name,n)},art);
    const hero={position:{x:10,y:430},direction:'LEFT',phase:'sortie',motion:'idle',audience:{difference:2}};
    const battle={base:{day:25,rng:{world:42}},heroReady:()=>true,erbai:hero};
    const layout={worldY:y=>y,mapTop:0};
    const word=nodes.get('ErbaiAttackQuip');
    let tick=100, seq=0, time=0;
    for(const phrase of words) {
        seq++;
        do {tick++;} while ((appearanceSeed(0x51455242,42,25,tick,seq)%40)>=12 ||
            words[appearanceSeed(0x51455242,42,25,tick,seq)%4]!==phrase);
        const cue={type:'erbaiSwing',tick,sequence:seq,at:hero.position};
        view.update(battle,layout,[cue],time);
        const layers=view.update(battle,layout,[],time+.10);
        assert.equal(layers.filter(x=>x.id===word.name).length,1);
        assert.equal(word.children[1].text,phrase);
        assert.equal(view.body.scaleX, -WORLD_ART.heroMapScale);
        assert(word.scaleX>0 && word.x>=word.children[1].textWidth*word.scaleX/2);
        assert(word.y < view.body.y);
        const pose=[word.x,word.y,word.alpha,word.scaleX];
        view.update(battle,layout,[cue],time+.10);
        assert.deepEqual([word.x,word.y,word.alpha,word.scaleX],pose);
        view.update(battle,layout,[],time+.70);
        assert(!word.visible);
        time++;
    }
    seq++;
    do {tick++;} while (appearanceSeed(0x51455242,42,25,tick,seq)%40<12);
    view.update(battle,layout,[{type:'erbaiSwing',tick,sequence:seq,at:hero.position}],time);
    assert(!word.visible);
    view.update(null,layout,[],time+.21);
    assert(!word.visible);
});

test('ground light stays on the right across mirrors, lift, landing and night', () => {
    const { drawHeroGroundShadow } = read('view/HeroGroundShadow');
    const node = { pos(x,y){ this.x=x;this.y=y; }, graphics: {
        clear(){ this.cast = this.foot = null; },
        drawTriangles(...args){ this.cast = args; return this.cast; }, drawTexture(...args){ this.foot = args; }
    } };
    const light = { ...art, darkGround: false };
    const frame = "hero_zhizhuo_right_idle";
    for (const mirror of [false,true]) {
        drawHeroGroundShadow(node, light, frame, {x:300,y:520}, 96, mirror);
        const [, , , vertices, , , , opacity] = node.graphics.cast;
        const x = node.x, y = node.y;
        assert(vertices[0] > vertices[6] && vertices[1] > vertices[7]);
        assert.equal(node.graphics.foot, null);
        drawHeroGroundShadow(node, light, frame, {x:300,y:520}, 96, mirror, 140);
        assert.equal(node.x,x); assert.equal(node.y,y);
        assert(node.graphics.cast[7] < opacity);
        light.darkGround = true;
        drawHeroGroundShadow(node, light, frame, {x:300,y:520}, 96, mirror);
        assert(node.graphics.cast[7] < opacity);
        light.darkGround = false;
        drawHeroGroundShadow(node, light, frame, {x:300,y:520}, 96, mirror);
        assert.equal(node.graphics.cast[7],opacity);
    }
});

test('hero poses only cast their silhouette and reuse it when only position changes', () => {
    const { drawHeroGroundShadow } = read('view/HeroGroundShadow');
    const node = { pos(x, y) { this.x = x; this.y = y; }, graphics: {
        clear() { this.cast = this.foot = null; },
        drawTriangles(...args) { this.cast = args; return args; },
        drawTexture(...args) { this.foot = args; }
    } };
    let checked = 0;
    for (const clip of clips.values()) {
        if (!clip.id.startsWith('hero_') || clip.frameIds.length < 2 ||
            !clip.frameIds.every(id => frames[id].groundContact)) continue;
        for (const id of clip.frameIds) {
            drawHeroGroundShadow(node, art, id, { x: 300, y: 480 }, frames[id].sourceSize.w);
            const { colors } = node.graphics.cast;
            assert(colors[3] < colors[15] && colors[0] < 1 && colors[1] < 1 && colors[2] < 1);
            assert.equal(node.graphics.cast[0].id, id);
            assert.equal(node.graphics.foot, null, id);
        }
        checked++;
    }
    assert(checked > 0);
    const id = 'hero_zhizhuo_down_idle';
    // 真实 SpriteFrames 布局表按帧返回同一对象，测试图集对旋转帧则会临时解旋。
    const idle = art.contentBounds(id);
    const stable = { ...art, contentBounds: frame => frame === id ? idle : art.contentBounds(frame) };
    const pose = (x, lift) => drawHeroGroundShadow(node, stable, id, { x, y: 480 }, 96, false, lift);
    pose(300, 0);
    const { cast } = node.graphics;
    pose(320, 0);
    assert.equal(node.graphics.cast, cast);
    pose(320, 120);
    assert(node.graphics.cast[7] < cast[7]);
    pose(320, 0);
    assert.equal(node.graphics.cast[7], cast[7]);
    assert.equal(node.graphics.foot, null);
});

test('Zhaiyi and his double share six slam poses, grounded shadows and interruptible recovery', () => {
    const { ZhaiyiVisuals } = read('view/ZhaiyiVisuals');
    const { SibeierCopyVisuals } = read('view/SibeierCopyVisuals');
    const { ZHAIYI } = read('config/ZhaiyiHeroConfig');
    class Sprite {
        graphics = { drawTriangles() { return {}; }, clear() {} };
        pos(x, y) { this.x = x; this.y = y; }
    }
    global.Laya = { Sprite, Rectangle: class {} };
    const layout = { worldY: y => y };
    for (const heading of Object.keys(directions)) {
        const nodes = new Map(), world = { addChild(child) { nodes.set(child.name, child); } };
        const view = new ZhaiyiVisuals(world, art), twin = new SibeierCopyVisuals(world, art);
        const actor = { direction: heading.toUpperCase(), position: { x: 360, y: 460 }, phase: 'sortie', walkDistance: 0 };
        const battle = { tick: 0, heroReady: () => true, zhaiyi: actor };
        const copy = { actor, id: ZHAIYI.actorId, until: 100 };
        const root = 'hero_zhaiyi_' + (heading === 'left' ? 'right' : heading);
        const clip = art.animation(root + '_attack');
        assert.deepEqual(clip.frameStartSeconds, [0, .08, .17, .29, .36, .43]);
        assert.equal(clip.contactFrame, 2);
        const hit = Math.round(ZHAIYI.contactSeconds / RULE.step);
        const end = Math.round(ZHAIYI.poseSeconds / RULE.step);
        const expectedLift = [0, 0, 4.6, 12, 17.2, 18, 13.8, 7.5];
        assert.equal(hit, expectedLift.length);
        const draw = events => {
            view.update(battle, layout, events, battle.tick / 48);
            twin.update(copy, battle.tick, layout, []);
        };
        const seen = [];
        for (let i = 0; i <= 24; i++) {
            battle.tick = i;
            actor.motion = i < end ? 'attack' : 'idle';
            actor.motionSeconds = Math.min(i, end - 1) * RULE.step;
            draw(i === hit ? [{ type: 'zhaiyiHit', hurt: [{}], at: actor.position, direction: actor.direction }] : []);
            const id = view.body.frame;
            draw([]); // 暂停止步时重绘，不能重播或移影。
            for (const [body, shadow] of [[view.body, nodes.get('HeroShadow:zhaiyi')],
                [nodes.get('SibeierDouble'), nodes.get('SibeierDoubleShadow')]]) {
                assert.equal(body.frame, id);
                assert.equal(body.scaleX < 0, heading === 'left');
                assert.equal(shadow.x, 360);
                assert.equal(shadow.y, 460);
                assert(Math.abs((shadow.y - body.y) / body.scaleY - (expectedLift[i] ?? 0)) < 1e-6);
            }
            if (seen.at(-1) !== id) seen.push(id);
            if (i === hit) assert.equal(id, clip.frameIds[clip.contactFrame]);
        }
        assert.deepEqual(seen, [...clip.frameIds, root + '_idle']);
        Object.assign(actor, { motion: 'attack', motionSeconds: ZHAIYI.contactSeconds });
        battle.tick = 40;
        draw([]);
        Object.assign(actor, { motion: 'walk', walkDistance: 2.1 });
        battle.tick += end - hit;
        draw([]);
        assert.equal(view.body.frame, root + '_walk_2');
        assert.equal(nodes.get('SibeierDouble').frame, view.body.frame);
        twin.update(undefined, 100, layout, []);
        assert(!nodes.get('SibeierDoubleShadow').visible);
    }
});
