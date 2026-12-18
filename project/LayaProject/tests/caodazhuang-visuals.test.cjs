const { test } = require('node:test');
const assert = require('node:assert/strict');
const read = path => require(process.env.DAIDAI_TEST_BUILD + '/' + path + '.js');
const { CaodazhuangVisuals } = read('view/CaodazhuangVisuals');
const { CaodazhuangSortie } = read('game/CaodazhuangSortie');
const { CAODAZHUANG: C } = read('config/CaodazhuangHeroConfig');
const { NIGHT_PACE, RULE } = read('config/RuleConfig');
const { WORLD_ART } = read('view/config/WorldArtConfig');
const { SpriteFrames } = read('view/SpriteFrames');
const { roadFor } = read('game/BattleRoad');
const shadowTexture = require('./shadow-texture.cjs');
const frames = require('../../../res/atlases/frames.json').frames;
const clips = new Map(require('../../../res/animations.json').animations.map(clip => [clip.id, clip]));
const art = {
    widthForVisibleHeight: SpriteFrames.prototype.widthForVisibleHeight,
    contentBounds: id => frames[id],
    ready: () => true,
    get(id) { assert(frames[id], id); return shadowTexture(id); },
    animation(id) { assert(clips.has(id), id); return clips.get(id); },
    applyFrame(sprite, id, width) { sprite.frame = id; sprite.width = width; }
};
class Sprite {
    stamps = [];
    graphics = {
        drawTriangles() { return {}; },
        clear: () => { this.stamps.length = 0; },
        drawTexture: texture => this.stamps.push(texture.id)
    };
    scale(scaleX, scaleY) { Object.assign(this, { scaleX, scaleY }); return this; }
    pos(x, y) { Object.assign(this, { x, y }); }
}
global.Laya = { Sprite, Rectangle: class {}, Matrix: class {
    setTo(...values) { assert(values.every(Number.isFinite)); }
} };
const layout = { worldY: y => y };
const pace = NIGHT_PACE.normal, seconds = tick => tick * RULE.step / pace;
const directions = { RIGHT: [1, 0], LEFT: [-1, 0], UP: [0, -1], DOWN: [0, 1] };

function scene() {
    const nodes = {}, speech = [];
    const world = { addChild(node) { nodes[node.name] = node; } };
    const tip = { show(line) { speech.push(line); }, hide() {}, advance() {} };
    const view = new CaodazhuangVisuals(world, art, tip);
    const hero = new CaodazhuangSortie(C.damage, roadFor(), 0, C.recruitment.waves + 1, 42, pace, 3);
    Object.assign(hero.position, { x: 360, y: 580 });
    const battle = { caodazhuang: hero, tick: 0, normalPace: pace, heroReady: () => true };
    return { view, hero, battle, speech, rear: nodes.CaodazhuangAura, front: nodes.CaodazhuangShots };
}

test('Caodazhuang uses a single registered canvas through six walk poses, both stops and the four attack frames', () => {
    for (const direction of Object.keys(directions)) {
        const { view, hero, battle } = scene();
        const step = t => view.update(battle, layout, [], t * NIGHT_PACE.presentationRate);
        const { body } = view;
        hero.direction = direction;
        const prefix = C.spritePrefix + '_' + (direction === 'LEFT' ? 'right' : direction.toLowerCase());
        const clip = art.animation(prefix + '_walk');
        const attack = art.animation(prefix + '_attack');
        assert.equal(clip.frameIds.length, 6);
        assert.equal(attack.frameIds.length, 4);
        assert.equal(attack.contactFrame, 2);
        for (const id of [...clip.frameIds, clip.restFrame, ...attack.frameIds]) {
            const f = art.contentBounds(id);
            assert.deepEqual(f.pivot, f.groundContact);
            assert.deepEqual(f.pivot, { x: 60, y: 100 });
            assert.deepEqual(f.sourceSize, { w: 120, h: 106 });
        }
        hero.motion = 'idle';
        step(0);
        const width = body.width;
        assert.equal(body.frame, prefix + '_idle');
        hero.motion = 'walk';
        const cycle = [];
        for (let i = 0; i < 12; i++) {
            hero.walkDistance = 42 * i / clip.frameIds.length;
            step(hero.walkDistance / 100.8);
            cycle.push(body.frame);
            assert.equal(body.width, width);
            assert.equal(body.scaleX, direction === 'LEFT' ? -WORLD_ART.heroMapScale : WORLD_ART.heroMapScale);
        }
        assert.deepEqual(cycle, [2, 3, 4, 5, 0, 1, 2, 3, 4, 5, 0, 1].map(i => clip.frameIds[i]));
        hero.motion = 'idle';
        step(2);
        assert([clip.frameIds[2], clip.frameIds[5]].includes(body.frame));
        step(2.11);
        assert.equal(body.frame, prefix + '_idle');
        hero.motion = 'attack';
        for (let i = 0; i < attack.frameIds.length; i++) {
            hero.attackFrame = i;
            step(2.2 + i / 10);
            assert.equal(body.frame, attack.frameIds[i]);
            assert.equal(body.width, width);
            assert.equal(body.y, hero.position.y);
        }
    }
});

test('Caodazhuang keeps shots behind the up pose, splits at contact, and clears the aura and speech on exit', () => {
    for (const [direction, [dx, dy]] of Object.entries(directions)) {
        const { view, hero, battle, rear, front, speech } = scene();
        hero.random.range = () => 0;
        const targets = [0, 1, 2, 3].map(seq => ({
            enemy: { seq, hp: 100000, progress: 10 },
            at: { x: hero.position.x + dx * 140 + dy * seq * 25, y: hero.position.y + dy * 140 + dx * seq * 25 }
        }));
        battle.enemies = targets.map(t => t.enemy);
        const order = { at: hero.position, target: targets[0] };
        let seen = 0, bursts = 0, splits = 0;
        for (let tick = 0; tick < 220; tick++) {
            const events = hero.advance(tick, targets, order);
            battle.tick = tick + 1;
            view.update(battle, layout, events, seconds(tick) * NIGHT_PACE.presentationRate, false, false, () => 35);
            if (tick === hero.burstEndsAt) assert.match(view.body.frame, /_attack_3$/);
            for (const shot of hero.projectiles) if (shot.thrown === tick && shot.kind !== 'split') {
                assert.equal(hero.direction, direction);
                assert.equal(hero.attackFrame, 2);
                const key = shot.kind === 'burst' ? 'fx_caodazhuang_bright' : 'fx_caodazhuang_kidney';
                assert((direction === 'UP' ? rear : front).stamps.includes(key));
                seen++;
            }
            for (const event of events) {
                if (event.kind === 'split') splits++;
                if (event.kind === 'burst') {
                    assert(front.stamps.includes('fx_caodazhuang_blast'));
                    assert(front.stamps.includes('fx_caodazhuang_ring'));
                    assert(front.stamps.includes('fx_caodazhuang_flare'));
                    bursts++;
                }
            }
        }
        assert(seen > bursts);
        assert.equal(bursts, 6);
        assert.equal(splits, 18);
        assert.deepEqual(speech, [C.burst.speech, C.burst.depletedSpeech]);
        view.update(null, layout, []);
        assert(!rear.visible && !front.visible && !view.body.visible && !view.hasImpact);
    }
});
