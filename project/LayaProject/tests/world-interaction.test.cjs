const { test } = require('node:test'), assert = require('node:assert/strict'), path = require('node:path');
const build = process.env.DAIDAI_TEST_BUILD;
class Point { constructor(x = 0, y = 0) { this.setTo(x, y); } setTo(x, y) { this.x = x; this.y = y; return this; } }
class Rectangle {
    constructor(x = 0, y = 0, width = 0, height = 0) { this.setTo(x, y, width, height); }
    setTo(x, y, width, height) { Object.assign(this, { x, y, width, height }); return this; }
    contains(x, y) { return x >= this.x && y >= this.y && x < this.x + this.width && y < this.y + this.height; }
}
class Sprite {
    constructor() {
        this.x = this.y = this.pivotX = this.pivotY = this.width = this.height = 0;
        this.scaleX = this.scaleY = this.alpha = 1; this.visible = true; this.name = '';
        this.children = []; this.events = {}; this.graphics = { drawTexture() {}, drawTriangles() { return {}; }, clear() {}, drawCircle() {}, drawEllipse() {}, drawPoly() {}, drawLine() {}, drawLines() {}, drawRect() {}, drawRoundRect() {} };
    }
    pos(x, y) { this.x = x; this.y = y; return this; }
    size(width, height) { this.width = width; this.height = height; return this; }
    pivot(x, y) { this.pivotX = x; this.pivotY = y; return this; }
    scale(x, y) { this.scaleX = x; this.scaleY = y; return this; }
    addChild(node) { this.children.push(node); node.parent = this; return node; }
    getChildByName(name) { return this.children.find(node => node.name === name); }
    removeSelf() { if (this.parent) this.parent.children = this.parent.children.filter(node => node !== this); this.parent = null; return this; }
    destroy() { this.removeSelf(); this.events = {}; }
    on(type, caller, fn) { (this.events[type] ||= []).push(fn.bind(caller)); }
    event(type, value) { for (const fn of this.events[type] || []) fn(value); }
    getGraphicBounds(_real, out = new Rectangle()) { return out.setTo(8, 4, this.width - 16, this.height - 8); }
    getSelfBounds(out = new Rectangle()) { return this.getGraphicBounds(false, out); }
    localToGlobal(point, copy = false, relative) {
        const result = copy ? new Point(point.x, point.y) : point;
        for (let node = this; node && node !== relative; node = node.parent) {
            result.x = (result.x - node.pivotX) * node.scaleX + node.x;
            result.y = (result.y - node.pivotY) * node.scaleY + node.y;
        }
        return result;
    }
    globalToLocal(point) {
        const chain = []; for (let node = this; node; node = node.parent) chain.push(node);
        for (const node of chain.reverse()) {
            point.x = (point.x - node.x) / node.scaleX + node.pivotX;
            point.y = (point.y - node.y) / node.scaleY + node.pivotY;
        }
        return point;
    }
}
class Text extends Sprite {}
const cancelled = [];
global.Laya = { Sprite, Text, Point, Rectangle, ColorFilter: class { gray() { return this; } }, timer: { currFrame: 0 }, Event: { MOUSE_DOWN: 'down', MOUSE_UP: 'up', MOUSE_OUT: 'out', CLICK: 'click', UNDISPLAY: 'undisplay' }, InputManager: { cancelClick: id => cancelled.push(id) } };
const { WorldInteraction } = require(path.join(build, 'view/WorldInteraction.js'));
const { HERO_ACTOR_ID } = require(path.join(build, 'view/HeroVisuals.js'));
const { DELIVERY_SCOOTER_ID } = require(path.join(build, 'view/DeliveryHeroVisuals.js'));
const { DELIVERY_HERO } = require(path.join(build, 'config/DeliveryHeroConfig.js'));
function setup() {
    cancelled.length = 0;
    const state = { phase:'DAY' }, world = new Sprite().pos(120, 20).scale(.5, .5), opened = [];
    const interaction = new WorldInteraction(() => state);
    const item = (id, x) => {
        const node = world.addChild(new Sprite()).size(80, 90).pivot(40, 88).pos(x, 915);
        node.name = id;
        node.mouseEnabled = true;
        return {node, id, y:node.y};
    };
    const rear = item(HERO_ACTOR_ID,300), front = item(DELIVERY_HERO.actorId,300), scooter = item(DELIVERY_SCOOTER_ID,180);
    rear.node.scaleX = -1;
    const ui = { bindClick(node,fn) { node.on('click', null,fn); } };
    interaction.bind([rear.node, front.node, scooter.node],ui,id=>opened.push(id),node=>opened.push(node.name));
    interaction.update([rear, front, scooter]);
    return {state, opened, interaction, item, rear, front, scooter};
}
function eventFor(item, touchId) {
    const node = item.node, at = node.localToGlobal(new Point(node.width / 2, node.height / 2));
    return {touchId, stageX:at.x, stageY:at.y};
}
function tap(item, id = 3) {
    const e = eventFor(item,id);
    item.node.event('down', e); item.node.event('click',e);
}
test('daytime picking uses the top visible hero and works through non-interactive garden art', () => {
    const {rear,front,scooter,opened,interaction,item}=setup();
    tap(rear);
    front.node.visible=false;
    const patch=item('yard:patch',300);
    interaction.update([rear,front,scooter,{...patch,ground:true}]);
    tap(rear); tap(scooter);
    assert.deepEqual(opened,[front.id,rear.id,scooter.id]);
    interaction.update([rear,item('building:gate',300)]);
    tap(rear);
    assert.equal(opened.length,3);
});
test('scooter click respects visibility, mouse input and current day phase', () => {
    const {state,rear,scooter,opened}=setup();
    scooter.node.mouseEnabled=false; tap(scooter);
    scooter.node.mouseEnabled=true; scooter.node.visible=false; tap(scooter);
    scooter.node.visible=true; state.phase='NIGHT'; tap(rear); tap(scooter);
    assert.deepEqual(opened,[]);
});
test('changing depth or resetting during a gesture cancels pending touches independently', () => {
    const {rear,front,scooter,opened,interaction}=setup();
    const a=eventFor(rear,2),b=eventFor(scooter,5);
    rear.node.event('down',a); scooter.node.event('down',b);
    interaction.update([rear,scooter]);
    rear.node.event('click',a); scooter.node.event('click',b);
    assert.deepEqual(opened,[scooter.id]); assert.deepEqual(cancelled,[2]);
    interaction.update([rear,front,scooter]);
    rear.node.event('down',a); scooter.node.event('down',b);
    interaction.cancelPresses(); interaction.clearDepth();
    assert.deepEqual(cancelled,[2,2,5]);
    assert.equal(interaction.pickAt(a.stageX,a.stageY),null);
});
