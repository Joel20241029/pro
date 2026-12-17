const { test } = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const read = id => require(path.join(process.env.DAIDAI_TEST_BUILD, id + '.js'));

class Sprite {
    graphics = { drawImage: id => this.layers.push(id), drawRect() {}, drawLine() {}, drawPoly() {}, drawTexture() {}, clear() {} };
    layers = [];
    visible = true;
    alpha = 1;
    handlers = {};
    addChild(child) { child.parent = this; return child; }
    size(width, height) { Object.assign(this, {width, height}); return this; }
    pos(x, y) { Object.assign(this, {x, y}); return this; }
    scale(x, y) { this.scaleX = x; this.scaleY = y; }
    on(type, owner, callback) { this.handlers[type] = callback.bind(owner); }
}
global.Laya = { Sprite, Text: class extends Sprite {}, Rectangle: class {},
    Event: {MOUSE_DOWN: 'down', MOUSE_OUT: 'out', CLICK: 'click'} };
const { SummerPhoto } = read('view/SummerPhoto');
const { HeroPhotoReveal } = read('view/HeroPhotoReveal');
const { HERO_CARD_ROSTER } = read('config/HeroCardConfig');
const { SUMMER_FRIENDS } = read('view/config/SummerShotConfig');
const { albumFaceAt } = read('view/VillageAlbum');
const { drawTestToolsPanel } = read('view/panels/TestToolsPanel');

test('album hit testing uses face positions, leaving corners and the inscription inactive', () => {
    for (const {actorId} of HERO_CARD_ROSTER) {
        const {x,y} = SUMMER_FRIENDS[actorId];
        for (const dx of [-26,0,26]) for (const dy of [-26,0,26])
            assert.equal(albumFaceAt(x + dx, y + dy), actorId);
    }
    for (const [x,y] of [[0,276],[-396,-280],[390,210],[-375,284]]) assert.equal(albumFaceAt(x,y), undefined);
});

test('static album shows the living and deceased together without revealing missing heroes or consuming cards', () => {
    const [a,b,c] = HERO_CARD_ROSTER.map(h => h.actorId);
    const state = {heroCards:{generations:{[a]:1},living:{[b]:{stars:1}},cards:{[c]:4}}};
    const before = JSON.stringify(state);
    const photo = new SummerPhoto({get:id=>id}, {state});
    assert.deepEqual(photo.layers.filter(key => key.startsWith('prologue_friend_')),
        [a,b].map(id => 'prologue_friend_' + SUMMER_FRIENDS[id].key));
    assert.equal(photo.developing.layers.length,0);
    assert.equal(photo.mist.layers.length,0);
    assert.equal(JSON.stringify(state),before);
});

test('each friend has two distinct lines by the end of the pullback, including previews after completion', () => {
    const generations = Object.fromEntries(HERO_CARD_ROSTER.map(h => [h.actorId, 1]));
    const lines = new Set();
    for (const {actorId} of HERO_CARD_ROSTER) {
        const shot = new HeroPhotoReveal({get: id => id}, {heroCards: {generations, living: {}}}, actorId, undefined, true);
        shot.resize({height: 900, safeTop: 48, safeBottom: 800});
        shot.advance(2.18);
        assert(shot.first.alpha > 0 && shot.second.alpha === 0);
        shot.advance(.36);
        for (const label of [shot.first, shot.second]) {
            assert(label.text.length && label.text.length * label.fontSize + 2 * label.stroke <= label.width);
            assert.equal(label.alpha, 1);
            lines.add(label.text);
        }
        assert(shot.prompt.y > shot.second.y + shot.second.height);
        assert(shot.caption.y + (shot.prompt.y + shot.prompt.height) * shot.caption.scaleY < 800);
        const tap = {touchId: 3, stopPropagation() {}};
        shot.node.handlers.down(tap);
        shot.node.handlers.click(tap);
        assert(shot.advance(.24));
    }
    assert.equal(lines.size, HERO_CARD_ROSTER.length * 2);
});

test('last unlock counts deceased friends and waits for two separate taps in any collection order', () => {
    const generations = Object.fromEntries(HERO_CARD_ROSTER.map(h => [h.actorId, 2]));
    for (const {actorId} of HERO_CARD_ROSTER) {
        const state = {heroCards: {generations: {...generations, [actorId]: 1}, living: {[actorId]: {stars: 1}}}};
        const shot = new HeroPhotoReveal({get: id => id}, state, actorId);
        shot.resize({height: 1280, safeTop: 60, safeBottom: 1220});
        const tap = {touchId: 1, stopPropagation() {}}, events = shot.node.handlers;
        shot.advance(60);
        assert(shot.prompt.visible && shot.personal.alpha === 1 && shot.reunion.every(line => !line.alpha));
        events.down(tap); events.click(tap);
        events.down(tap); events.click(tap);
        shot.advance(1);
        assert(!shot.prompt.visible && !shot.personal.alpha && !shot.reunion[2].alpha);
        events.down(tap);
        assert.equal(shot.advance(3600), false);
        events.click(tap);
        assert.equal(shot.fadeElapsed, undefined);
        assert(shot.prompt.visible && shot.reunion.every(line => line.alpha === 1));
        assert.equal(shot.reunion[2].text, '智卓，你看，兄弟们都回来了。');
        events.down(tap); events.click(tap);
        assert(shot.advance(.24));
    }
});

test('only the opening obscures the scenery, while a replay develops just its target over the clear mount', () => {
    const art = { get: id => id };
    const opening = new SummerPhoto(art);
    assert.deepEqual(opening.layers.slice(0, 3), ['prologue_edge', 'prologue_mount', 'prologue_scenery_fog']);
    assert.equal(opening.mist.layers.length, HERO_CARD_ROSTER.length);
    assert(!opening.layers.some(id => id.startsWith('prologue_friend_')));
    const [first, second] = HERO_CARD_ROSTER.map(h => h.actorId);
    const state = {heroCards: {generations: {[first]: 1, [second]: 1}, living: {}}};
    const reveal = new SummerPhoto(art, {state, id: second});
    assert(!reveal.layers.includes('prologue_scenery_fog'));
    assert.deepEqual(reveal.layers.slice(1, -2), Object.values(SUMMER_FRIENDS).map(f => 'prologue_soft_' + f.key));
    assert.deepEqual(reveal.layers.slice(-2), ['prologue_mount', 'prologue_friend_' + SUMMER_FRIENDS[first].key]);
    assert.deepEqual(reveal.developing.layers, ['prologue_friend_' + SUMMER_FRIENDS[second].key]);
    assert.equal(reveal.developing.alpha, 0);
});

test('the whole photo stays at full opacity until a new tap after the pullback, even across a resize', () => {
    const sounds = [], layout = { height: 1280, safeTop: 60, safeBottom: 1230 };
    const shot = new HeroPhotoReveal({get: id => id}, {}, HERO_CARD_ROSTER[0].actorId, cue => sounds.push(cue));
    const events = shot.node.handlers;
    let stopped = 0;
    const tap = { touchId: 1, stopPropagation() { stopped++; } };
    shot.resize(layout);
    shot.advance(1.4);
    assert(shot.camera.scaleX > 1);
    assert.equal(shot.prompt.visible, false);
    events.down(tap);
    events.click(tap);
    events.down(tap);
    assert.equal(shot.advance(1.2), false);
    events.click(tap);
    assert.equal(shot.advance(3600), false);
    assert.equal(shot.prompt.visible, true);
    assert.equal(shot.prompt.text, '轻点继续');
    assert.equal(shot.camera.scaleX, .74);
    assert.equal(shot.camera.x, 360);
    assert.equal(shot.paper.developing.alpha, 1);
    assert.equal(shot.caption.alpha, 1);
    events.down(tap);
    shot.resize({ height: 960, safeTop: 42, safeBottom: 930 });
    events.click(tap);
    assert(shot.caption.y + (shot.prompt.y + shot.prompt.height) * shot.caption.scaleY < 930);
    events.down(tap);
    events.out();
    events.click(tap);
    events.down(tap);
    events.click({...tap, touchId: 2});
    assert.equal(shot.advance(60), false);
    assert.equal(shot.node.alpha, 1);
    events.down(tap);
    events.click(tap);
    assert.equal(shot.advance(.12), false);
    assert(shot.node.alpha < 1 && shot.node.alpha > 0);
    events.down(tap);
    events.click(tap);
    assert.equal(shot.advance(.12), true);
    assert.equal(shot.node.alpha, 0);
    assert.deepEqual(sounds, ['reveal']);
    assert.equal(stopped, 7);
});

test('daytime photo previews use the same scrolled test panel without submitting a game command', () => {
    const panel = {type: 'testTools', scroll: 260}, buttons = [], requests = [];
    const game = {state: {phase: 'DAY', day: 1}, canUseTestTools: true, pauses: new Set(['CHOICE'])};
    const ctx = {game, current: panel, modal: () => new Sprite(), refresh() {
        requests.push(panel.photoTest);
        delete panel.photoTest;
    }, ui: { label() {}, buttonIcon() {}, button(parent, title, x, y, width, tap) {
        const b = {tap}; buttons.push(b); return b;
    }}};
    drawTestToolsPanel(ctx, game.state, panel, 1080);
    const targets = HERO_CARD_ROSTER.map(h => h.actorId);
    const ids = ['TestOpening', ...targets.map(id => 'TestPhoto:' + id)];
    for (const id of ids) buttons.find(b => b.name === id).tap();
    assert.deepEqual(requests, ['opening', ...targets]);
    assert.equal(panel.scroll, 260);
    assert.equal(ctx.current, panel);
    game.pauses.add('USER');
    buttons.find(b => b.name === 'TestOpening').tap();
    game.pauses.clear();
    game.state.phase = 'NIGHT';
    buttons.find(b => b.name === ids[1]).tap();
    assert.equal(requests.length, ids.length);
    buttons.length = 0;
    drawTestToolsPanel(ctx, game.state, panel, 1080);
    assert(!buttons.some(b => ids.includes(b.name)));
});
