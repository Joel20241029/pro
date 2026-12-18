const assert = require("node:assert/strict");
const path = require("node:path");
const { test } = require("node:test");
const build = process.env.DAIDAI_TEST_BUILD;
const { GameLayout, villageActorScale } = require(path.join(build, "view/GameLayout"));
const { COMPACT_VILLAGE, HUD } = require(path.join(build, "view/config/HudConfig"));
const { applyHeroFrame, heroAttachedScale, heroBodyAppearance, heroGateOpacity, projectHeroPoint } = require(path.join(build, "view/HeroWorldAppearance"));
const { battleActorScale, battleCircleArc, drawBattleCircle, drawBattleGround, projectBattlePoint, unprojectBattlePoint } =
    require(path.join(build, "view/BattleProjection"));
const { layoutVillage, VillageNavigation } = require(path.join(build, "view/VillageScene"));
const { ProjectileMotion, PROJECTILE_STYLE } = require(path.join(build, "view/ProjectileMotion"));
const { rapidProjection, rapidScreenDirection, RAPID_ROOF_LIFT } = require(path.join(build, "view/PatrolThrowCue"));
const { centeredSixTowerRoad, sixTowerRoad } = require(path.join(build, "game/BattleRoad"));
const { STRAIGHT_ROAD, SPREAD_STRAIGHT_ENTRY_Y } = require(path.join(build, "config/StraightRoadConfig"));
const { PATROL } = require(path.join(build, "config/PatrolConfig"));
const { GARDEN } =
    require(path.join(build, "view/config/VillageSceneConfig"));

const near = (actual, expected) => assert.ok(Math.abs(actual - expected) < 1e-8, `${actual} != ${expected}`);
function layout(width, height, perspective = true) {
    const screen = new GameLayout({ windowWidth: width, windowHeight: height, statusBarHeight: 30 },
        { width: 0, height: 0 });
    screen.battlePerspective = perspective;
    return screen;
}

test("painted shoulders wander outside the unchanged battle route and meet the original gate and village", () => {
    const texture = { uv: [0, 0, 1, 0, 1, 1, 0, 1] };
    const anchors = [0, 160, STRAIGHT_ROAD.left, STRAIGHT_ROAD.right, 560, 720];
    for (const [width, height] of [[375, 667], [390, 844]]) {
        const screen = layout(width, height);
        let farBend = false, midBend = false;
        const graphics = { drawTriangles: (_texture, _x, _y, vertices, uvs) => {
            const stride = anchors.length * 2;
            for (let start = 0; start < vertices.length; start += stride) {
                const y = screen.referenceY(vertices[start + 1]);
                const offsets = anchors.map((x, i) => vertices[start + i * 2] - projectBattlePoint(screen, { x, y }).x);
                const equal = offset => assert(Math.abs(offset) < .001);
                for (const i of [0, 1, 4, 5]) equal(offsets[i]);
                for (let x = start + 2; x < start + stride; x += 2) {
                    assert(vertices[x] > vertices[x - 2]);
                    assert(uvs[x] > uvs[x - 2]);
                }
                if (y < SPREAD_STRAIGHT_ENTRY_Y + .001 || y > STRAIGHT_ROAD.wallY - .001) offsets.forEach(equal);
                assert(offsets[2] < .001 && offsets[3] > -.001);
                farBend ||= y < 350 && offsets[2] < -12;
                midBend ||= y >= 350 && y < 550 && offsets[3] > 25;
            }
        } };
        const { mapTop, gateY, footerTop } = screen;
        drawBattleGround(graphics, screen, texture, 0, mapTop, 0, .1, "#fff");
        drawBattleGround(graphics, screen, texture, mapTop, gateY, .1, .7, "#fff");
        drawBattleGround(graphics, screen, texture, gateY, footerTop, .7, 1, "#fff");
        assert(farBend && midBend);
    }
    let flat = 0;
    drawBattleGround({ drawTexture: () => flat++ }, layout(375, 667, false), texture, 10, 60, .1, .7, "#fff");
    assert.equal(flat, 1);
});

test("road perspective remains invertible while range circles keep the same screen radius", () => {
    for (const [width, height] of [[320, 568], [375, 667], [390, 844], [430, 932]]) {
        const screen = layout(width, height);
        const edgeWidths = centeredSixTowerRoad.profile.slice(0, 2).map(([y, left, right]) =>
            projectBattlePoint(screen, { x: right, y }).x - projectBattlePoint(screen, { x: left, y }).x);
        assert.deepEqual(edgeWidths, [180, 316]);
        for (const y of [140, 198, 500, 789, 790, 791, 810, 829, 830, 865, 900, 1038]) {
            for (const x of [0, 42, 180, 235.9, 236, 360, 484, 484.1, 540, 720]) {
                const original = { x, y }, point = unprojectBattlePoint(screen, projectBattlePoint(screen, original));
                near(point.x, x);
                near(point.y, y);
            }
        }
        const radius = 137.75;
        for (const activeLayout of [screen, layout(width, height, false)]) {
            for (const target of [{ x: 310, y: 375 }, { x: 484, y: 760 }, { x: 360, y: 830 }, { x: 230, y: 865 }]) {
                const center = projectBattlePoint(activeLayout, target);
                const graphics = { drawCircle: (x, y, r) => assert.deepEqual([x, y, r], [center.x, center.y, radius]) };
                drawBattleCircle(graphics, activeLayout, target, radius, null, "#fff", 3);
                for (const sweep of [2 * Math.PI, Math.PI * .76]) {
                    const ring = battleCircleArc(activeLayout, target, radius, 48, -Math.PI / 2, sweep);
                    near(ring[0], center.x);
                    near(ring[1], center.y - radius);
                    for (let i = 0; i < ring.length; i += 2)
                        near(Math.hypot(ring[i] - center.x, ring[i + 1] - center.y), radius);
                }
            }
        }
        for (const [ux, uy] of [[0, -1], [-.8, -.6], [1, 0], [.6, .8]]) {
            const ray = rapidProjection(screen, ux, uy);
            const facing = rapidScreenDirection(screen, ray.direction);
            near(facing.x / Math.hypot(facing.x, facing.y), ux);
            near(facing.y / Math.hypot(facing.x, facing.y), uy);
            const muzzle = projectBattlePoint(screen, { x: ray.origin.x + ray.direction.x * ray.muzzleDistance,
                y: ray.origin.y + ray.direction.y * ray.muzzleDistance });
            near(muzzle.x, PATROL.rapid.origin.x + ux * PATROL.rapid.muzzleDistance);
            near(muzzle.y, screen.gateY - RAPID_ROOF_LIFT + uy * PATROL.rapid.muzzleDistance);
        }
    }
});

test("six tower rows and actors read far to near while earlier layouts keep their original tower scale", () => {
    const screen = layout(390, 844);
    const current = layoutVillage(screen, centeredSixTowerRoad);
    const standard = screen.forBattlePerspective(false);
    const old = layoutVillage(standard, sixTowerRoad);
    const flat = layoutVillage(standard, centeredSixTowerRoad);
    assert.deepEqual(current.towerScales.filter((_, index) => index % 2 === 0),
        [.77, .93, 1.10].map(factor => current.towerScale * factor));
    assert.ok(old.towerScales.every(scale => scale === old.towerScale));
    assert(current.towerScale > flat.towerScale);
    assert(screen.gateY > standard.gateY && screen.footerTop === standard.footerTop);
    const original = standard.worldY(948);
    near(standard.referenceY(original), 948);
    near(screen.referenceY(screen.worldY(standard.referenceY(original))), 948);
    assert.deepEqual([198, 790, 900].map(y => battleActorScale(screen, y)), [.82, 1.10, 1]);
    assert.equal(battleActorScale(layout(390, 844, false), 198), 1);
});

test("villager perspective and the garden borders remain readable on short screens", () => {
    for (const [width, height] of [[320, 568], [375, 667], [390, 844], [430, 932]]) {
        const screen = layout(width, height);
        near(villageActorScale(screen, screen.gateY - 10), .96 * COMPACT_VILLAGE.actorScale);
        near(villageActorScale(screen, (screen.gateY + screen.footerTop) / 2), COMPACT_VILLAGE.actorScale);
        near(villageActorScale(screen, screen.footerTop + 10), 1.04 * COMPACT_VILLAGE.actorScale);
        assert(screen.footerTop - screen.gateY >= COMPACT_VILLAGE.minimumVillageHeight);
        const { props, landscape, bounds, yardDecor } = layoutVillage(screen, centeredSixTowerRoad);
        assert(!props.some(p => p.id === 'building:patrol'));
        assert.deepEqual(props.filter(p=>p.id.startsWith('building:')).map(p=>p.id), ['building:gate']);
        assert.deepEqual(yardDecor.filter(p=>p.night).map(p=>p.frame), ['yard_rail','yard_persimmon']);
        const nav = new VillageNavigation(props, landscape, bounds);
        for (const p of yardDecor) {
            const radius = p.width * p.displayScale / 2;
            assert(p.x + radius <= 720 && p.x >= radius, p.id);
            assert(p.west ? p.x + radius < GARDEN.pathLeft : p.x - radius > GARDEN.pathRight, p.id);
            assert(p.y < screen.footerTop && p.y - p.height * p.displayScale > screen.gateY, p.id);
            if (p.frame === 'yard_grill') assert(nav.walkable(p), 'garden art has no hidden building collision');
        }
        assert(!nav.clear({x: 360, y: screen.gateY - 40}, {x: 360, y: screen.gateY + 40}));
        for (const x of [274, 309, 411, 446])
            assert(!nav.clear({x, y: screen.gateY - 40}, {x, y: screen.gateY + 40}));
    }
});

test("heroes retain village midground size on cached frames, turns and attacks at every depth", () => {
    for (const screen of [layout(390, 844), layout(320, 568)]) {
        const body = {};
        // The sprite renderer can keep the first quad until its texture changes.
        const art = { applyFrame(node, frame, width) {
            if (frame !== node.frame) node.quad = width;
            node.frame = frame;
        } };
        const width = 120;
        for (const y of [960, 870, 790, 786, 759, 540, 300, 540, 759, 790, 960]) {
            const foot = y <= 790 ? {x: 360, y} : undefined;
            const appearance = heroBodyAppearance(screen, screen.worldY(y), foot);
            const expected = 1.092;
            near(appearance.frameScale, expected);
            near(appearance.size, expected);
            applyHeroFrame(art, body, "back", width, appearance.size, false);
            near(body.quad * body.scaleX, width * expected);
            near(body.quad * body.scaleY, width * expected);
        }
        const nearGate = heroAttachedScale(screen, { x: 360, y: 759 });
        for (const frame of ["back", "side", "attack", "side"]) {
            applyHeroFrame(art, body, frame, width, nearGate, frame === "side");
            near(body.scaleX, frame === "side" ? -nearGate : nearGate);
            near(body.quad * body.scaleY, width * nearGate);
        }
    }
});

test("hero attachment scale stays fixed from the first visible foot to the far end", () => {
    for (const screen of [layout(390, 844), layout(320, 568)]) {
        near(heroGateOpacity(screen), 1);
        for (const x of [315, 360, 405]) {
            for (const y of [900, 852, 830, 813, 799, 790.01])
                near(heroGateOpacity(screen, {x, y}), 0);
            for (const y of [790, 789, 780, 759, 742, 545, 335]) {
                near(heroGateOpacity(screen, {x, y}), 1);
                near(heroAttachedScale(screen, {x, y}), 1.092);
            }
        }
    }
});

test("the gate hides only the feet at contact and heroes move continuously onto the road", () => {
    for (const screen of [layout(320, 490), layout(320, 568), layout(390, 844), layout(430, 932)]) {
        const entry = { x: STRAIGHT_ROAD.center, y: centeredSixTowerRoad.endY };
        let previous = projectHeroPoint(screen, entry);
        const roof = screen.gateY - HUD.gateAction.height;
        assert(previous.y > roof && previous.y < roof + 24);
        near(previous.y, projectBattlePoint(screen, entry).y);
        for (let y = entry.y - 1; y >= 300; --y) {
            const point = { x: entry.x, y };
            const at = projectHeroPoint(screen, point), ground = projectBattlePoint(screen, point);
            near(at.x, ground.x);
            const step = previous.y - at.y;
            const roadStep = screen.worldY(y + 1) - screen.worldY(y);
            assert(step >= roadStep / 2 - 1e-6 && step <= roadStep + 1e-6);
            previous = at;
        }
        near(previous.y, screen.worldY(300));
        const standard = screen.forBattlePerspective(false);
        assert.deepEqual(projectHeroPoint(standard, entry), projectBattlePoint(standard, entry));
    }
});

test("a flying arrow launches from the visible tower and contacts the projected enemy at its body height", () => {
    const screen = layout(390, 844);
    const scene = layoutVillage(screen, centeredSixTowerRoad);
    const aim = { x: 418, y: 405 }, pad = scene.pads[2];
    const muzzle = { x: pad.x + 27, y: pad.y - 46 };
    const shot = { ...aim, kind: "ARROW", tower: 2, tick: 0 };
    const battle = { tick: 1, road: centeredSixTowerRoad, shots: [shot], outcome: null };
    const motion = new ProjectileMotion();
    motion.update(battle, screen, scene.pads, () => muzzle, undefined, undefined, scene.towerScales);
    const pose = motion.poses[0];
    near(pose.x, muzzle.x);
    near(pose.y, muzzle.y);
    near(pose.size, PROJECTILE_STYLE.ARROW.size * battleActorScale(screen, centeredSixTowerRoad.pads[2].y));
    battle.tick = 50;
    motion.update(battle, screen, scene.pads, () => muzzle, undefined, undefined, scene.towerScales);
    const target = projectBattlePoint(screen, aim), scale = battleActorScale(screen, aim.y);
    assert.equal(pose.contact, true);
    near(pose.x, target.x);
    near(pose.y, target.y - 20 * scale);
});

test("village road opens toward the last tower pair on short and tall screens", () => {
    for (const [w,h] of [[320,568], [390,844], [393,960]]) {
        const screen = layout(w,h), rows = [];
        const graphics = { drawTriangles(_texture, _x, _y, vertices) {
            for (let i=0; i<vertices.length; i+=12) {
                const y = screen.referenceY(vertices[i+1]);
                rows.push({ t:(y-SPREAD_STRAIGHT_ENTRY_Y)/(STRAIGHT_ROAD.wallY-SPREAD_STRAIGHT_ENTRY_Y),
                    width:vertices[i+6]-vertices[i+4] });
            }
        } };
        drawBattleGround(graphics, screen, {uv:[0,0,1,0,1,1,0,1]}, screen.mapTop, screen.gateY, .1, .7, "#fff");
        const span = t => rows.find(r => Math.abs(t-r.t)<.001).width;
        assert(span(.16)<span(.43) && span(.43)<span(.65) && span(.65)<span(.83));
        assert(span(.94)>span(.65));
    }
});

test("every vertical road step projects to equal travel from the closed gate through the first tower row",()=>{
    for (const screen of [layout(320,490), layout(390,844),layout(430,932)]) {
        const foot=y=>projectHeroPoint(screen,{x:360,y}).y;
        const step=foot(STRAIGHT_ROAD.wallY)-foot(STRAIGHT_ROAD.wallY-1);
        for(let y=STRAIGHT_ROAD.wallY-1;y>=SPREAD_STRAIGHT_ENTRY_Y;y--)near(foot(y)-foot(y-1),step);
    }
});

test("contact actors stay on the same side of their target from the first tower to the gate", () => {
    for (const [w, h] of [[320, 490], [320, 568], [390, 844], [430, 932]]) {
        const screen = layout(w, h);
        for (const y of [300, 450, 575, 650, 710, 750, STRAIGHT_ROAD.wallY]) {
            const at = projectHeroPoint(screen, { x: 360, y });
            for (const distance of [40, 52, 78, 175]) {
                const target = projectBattlePoint(screen, { x: 360, y: y - distance });
                assert(at.y > target.y);
            }
            const side = projectBattlePoint(screen, { x: 400, y });
            near(at.y, side.y);
            assert(at.x < side.x);
        }
    }
});
