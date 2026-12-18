const { test } = require("node:test");
const assert = require("node:assert/strict");
const path = require("node:path");
const root = process.env.DAIDAI_TEST_BUILD;
const { GameLayout } = require(path.join(root, "view/GameLayout"));
const { PatrolThrowCue, rapidProjection, RAPID_ROOF_LIFT } = require(path.join(root, "view/PatrolThrowCue"));
const { PATROL } = require(path.join(root, "config/PatrolConfig"));

test("the editable roof muzzle and the battle projectile launch at the same pixel on short and tall screens", () => {
    for (const height of [600, 844, 960]) {
        const layout = new GameLayout({ windowHeight: height, windowWidth: 390, statusBarHeight: 22 }, { width: 0, height: 0 });
        for (const [ux, uy] of [[0, -1], [-.8, -.6], [1,0], [.6,.8]]) {
            const { origin, direction, muzzleDistance } = rapidProjection(layout, ux, uy);
            assert(Math.abs(Math.hypot(direction.x, direction.y) - 1) < 1e-9);
            assert(Math.abs(origin.x + direction.x * muzzleDistance - (PATROL.rapid.origin.x + ux * PATROL.rapid.muzzleDistance)) < 1e-9);
            assert(Math.abs(layout.worldY(origin.y + direction.y * muzzleDistance) - (layout.gateY - RAPID_ROOF_LIFT + uy * PATROL.rapid.muzzleDistance)) < 1e-9);
        }
    }
});

test("the lower area accepts a tap or drag while the tactic button, cancellation, and reload block fire", () => {
    const old = global.Laya;
    class Point { setTo(x, y) { this.x = x; this.y = y; return this; } }
    class Rect { setTo(x, y, w, h) { Object.assign(this, { x, y, w, h }); } contains(x,y) { return this.x<=x && x<=this.x+this.w && this.y<=y && y<=this.y+this.h; } }
    class Sprite {
        constructor() { this.graphics = { clear() {} }; this.width = 720; this.height = 1200; }
        on() {}
        scale(x,y) { this.scaleX=x; this.scaleY=y; }
        pos(x,y) { this.x=x; this.y=y; }
        size(width, height) { this.width=width; this.height=height; }
        addChild(node) { node.parent = this; return node; }
        addChildAt(node) { return this.addChild(node); }
        getChildIndex() { return 0; }
        removeSelf() { this.parent = null; }
        globalToLocal(point) { return point; }
    }
    global.Laya = { Sprite, Point, Rectangle: Rect, Event: {}, InputManager: { cancelClick() {} } };
    try {
        const roots = new Sprite(), world = roots.addChild(new Sprite()), aims = [], taps = [];
        let stops = 0, slow = false;
        const game = { patrolRapidReady: true, aimPatrolRapid(...args) { aims.push(args); return true; },
            firePatrolRapid(...args) { taps.push(args); return true; },
            stopPatrolRapid() { stops++; }, setPatrolAiming(active) { slow = active; }, get patrolAiming() { return slow; } };
        const art = { ready: () => true, applyFrame() { assert.fail("rapid hit should not request a text texture"); } };
        const cue = new PatrolThrowCue(world, game, art), battle = { patrol: { rapid: { capacity: PATROL.rapid.capacity, direction: {x: 0, y: -1} } }, tactics: [{}] };
        const layout = new GameLayout({ windowWidth: 390, windowHeight: 844, statusBarHeight: 22 }, { width: 0, height: 0 });
        const cy = layout.gateY - RAPID_ROOF_LIFT;
        const ev = (x, y, id=1) => ({ stageX:x, stageY:y, touchId:id, stopPropagation(){} });
        cue.update(layout, battle, [], 0, false);
        cue.down(ev(100, cy-1));
        assert.equal(cue.press, null);
        cue.down(ev(530, cy-40));
        assert.equal(cue.press, null, "the wider region is behind the gun");
        cue.down(ev(360, layout.footerTop+80));
        assert.equal(cue.press, null, "even a disabled tactic button is excluded");
        cue.down(ev(20, layout.footerTop+125));
        cue.up(ev(20, layout.footerTop+125));
        assert.equal(taps.length, 1);
        assert.deepEqual(taps[0][0], {x: 0, y: -1});
        cue.down(ev(290, layout.footerTop+80));
        cue.up(ev(299, layout.footerTop+80));
        assert.equal(taps.length, 1, "release over a protected button cannot fire");
        cue.down(ev(530, cy+165));
        assert.equal(slow,true);
        cue.move(ev(530, cy+169));
        assert.equal(aims.length, 0);
        cue.move(ev(530, cy+200));
        assert.deepEqual(aims[0][0], { x:0, y:-1 });
        cue.move(ev(500, cy+50, 9));
        assert.equal(aims.length, 1);
        cue.move(ev(530, cy+165));
        assert.equal(stops, 0);
        assert.deepEqual(cue.rapidAim, { x:0, y:-1 });
        cue.move(ev(680, layout.height-5));
        assert(aims[1][0].x<0 && aims[1][0].y<0);
        cue.up(ev(680, layout.height-5));
        assert.equal(taps.length, 1, "releasing a real drag is not a second trigger");
        assert.equal(stops, 1);
        assert.equal(slow,false);
        assert.equal(cue.press, null);
        cue.down(ev(360, cy));
        cue.move(ev(355, cy+80));
        cue.move({...ev(355,cy+80),nativeEvent:{type:"touchcancel"}});
        assert.equal(stops, 2);
        cue.down(ev(360, cy));
        cue.move(ev(370,cy+80));
        game.patrolRapidReady = false;
        cue.update(layout, battle, [], 1, false);
        assert.equal(stops, 3);
        game.patrolRapidReady = true;
        cue.update(layout, battle, [], 6, false);
        cue.move(ev(390, cy+80));
        assert.equal(aims.length, 4, "refill needs a fresh gesture");
        assert.equal(cue.hasRapidImpact, false);
        const hit = (index, hp) => ({type:"patrol", index, enemy:{hp}, at:{x:355,y:504}});
        cue.update(layout, battle, [hit(0, 15), hit(1, 0)], 7, false);
        assert.equal(cue.hasRapidImpact, true);
        cue.update(layout, battle, [hit(2, 0)], 7.35, false);
        assert.equal(cue.hasRapidImpact, true);
        cue.update(layout, battle, [], 7.36, false);
        assert.equal(cue.hasRapidImpact, false, "another hit must not extend the 0.36 s window");
        cue.update(layout, battle, [], 7.4, false);
        assert.equal(cue.hasRapidImpact,false);
        cue.update(layout, battle, [hit(2,0)], 8, false);
        assert.equal(cue.hasRapidImpact, false, "later hits do not restart the window");
        cue.update(layout, battle, [hit(PATROL.rapid.capacity + 1, 5)], 12, false);
        assert.equal(cue.hasRapidImpact, true, "first hit after a missed shot in the next magazine");
        cue.update(layout, null, [], 12, false);
        assert.equal(cue.hasRapidImpact,false);
    } finally { global.Laya=old; }
});
