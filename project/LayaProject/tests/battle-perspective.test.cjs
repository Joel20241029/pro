const assert = require("node:assert/strict");
const path = require("node:path");
const { test } = require("node:test");
const build = process.env.DAIDAI_TEST_BUILD;
const { GameLayout, villageActorScale } = require(path.join(build, "view/GameLayout"));
const { battleActorScale, battleCircleArc, drawBattleCircle, projectBattlePoint, unprojectBattlePoint } =
    require(path.join(build, "view/BattleProjection"));
const { layoutVillage, VillageNavigation } = require(path.join(build, "view/VillageScene"));
const { ProjectileMotion, PROJECTILE_STYLE } = require(path.join(build, "view/ProjectileMotion"));
const { rapidProjection, RAPID_ROOF_LIFT } = require(path.join(build, "view/PatrolThrowCue"));
const { centeredSixTowerRoad, sixTowerRoad } = require(path.join(build, "game/BattleRoad"));
const { PATROL } = require(path.join(build, "config/PatrolConfig"));
const { COMMITTEE_FLAG, FACTORY_PROP, FACTORY_YARD, HERO_COMMITTEE_PROP, HOUSE_PROP, PATROL_PROP, RESIDENT_ART_DEPTH, VILLAGE_BUILDING_HEIGHTS, VILLAGE_HOUSE_SCALE } =
    require(path.join(build, "view/config/VillageSceneConfig"));

const near = (actual, expected) => assert.ok(Math.abs(actual - expected) < 1e-8, `${actual} != ${expected}`);
function layout(width, height, perspective = true) {
    const screen = new GameLayout({ windowWidth: width, windowHeight: height, statusBarHeight: 30 },
        { width: 0, height: 0 });
    screen.battlePerspective = perspective;
    return screen;
}

test("road perspective remains invertible while range circles keep the same screen radius", () => {
    for (const [width, height] of [[320, 568], [375, 667], [390, 844], [430, 932]]) {
        const screen = layout(width, height);
        const edgeWidths = centeredSixTowerRoad.profile.slice(0, 2).map(([y, left, right]) =>
            projectBattlePoint(screen, { x: right, y }).x - projectBattlePoint(screen, { x: left, y }).x);
        assert.deepEqual(edgeWidths, [180, 316]);
        for (const y of [140, 198, 500, 790, 830, 865, 900, 1038]) {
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
    const old = layoutVillage(screen, sixTowerRoad);
    const flat = layoutVillage(layout(390, 844, false), centeredSixTowerRoad);
    assert.deepEqual(current.towerScales.filter((_, index) => index % 2 === 0),
        [.77, .93, 1.10].map(factor => flat.towerScale * factor));
    assert.ok(old.towerScales.every(scale => scale === old.towerScale));
    assert.deepEqual(current.pads.map(point => point.y), flat.pads.map(point => point.y));
    assert.deepEqual([198, 790, 900].map(y => battleActorScale(screen, y)), [.82, 1.10, 1]);
    assert.equal(battleActorScale(layout(390, 844, false), 198), 1);
});

test("village actors keep their perspective while the four buildings step forward and grow", () => {
    for (const [width, height] of [[320, 568], [375, 667], [390, 844], [430, 932]]) {
        const screen = layout(width, height);
        near(villageActorScale(screen, screen.gateY - 10), .96);
        near(villageActorScale(screen, (screen.gateY + screen.footerTop) / 2), 1);
        near(villageActorScale(screen, screen.footerTop + 10), 1.04);
        const residentFar = villageActorScale(screen, screen.worldY(858), RESIDENT_ART_DEPTH);
        const residentNear = villageActorScale(screen, screen.worldY(1018), RESIDENT_ART_DEPTH);
        assert.ok(residentNear / residentFar >= 1.26 && residentNear / residentFar <= 1.28);
        const { props, stops, landscape, bounds } = layoutVillage(screen, centeredSixTowerRoad);
        const houses = [PATROL_PROP, HERO_COMMITTEE_PROP, HOUSE_PROP, FACTORY_PROP].map(id => props.find(prop => prop.id === id));
        const gate = props.find(prop => prop.id === 'building:gate');
        for (let index = 0; index < houses.length; index++) {
            const house = houses[index], prior = houses[index - 1], above = houses[index - 2];
            assert.equal(house.x < gate.x, index % 2 === 0);
            if (prior) {
                assert.ok(house.y - prior.y >= 20);
                assert.ok(house.displayScale > prior.displayScale);
            }
            near(house.displayScale, house.visualScale);
            const extent = VILLAGE_BUILDING_HEIGHTS[house.id] - (house.id === HERO_COMMITTEE_PROP ? COMMITTEE_FLAG.y : 0);
            const gap = above ? VILLAGE_HOUSE_SCALE.rowGap : VILLAGE_HOUSE_SCALE.gateGap;
            assert.ok(house.y - extent * house.displayScale - (above ?? gate).y >= gap - 1e-8);
        }
        const factory = houses.at(-1);
        near(stops.factoryDoor[0].x, factory.displayX + FACTORY_YARD.doorOffsetX * factory.displayScale);
        const nav = new VillageNavigation(props, landscape, bounds);
        for (const points of Object.values(stops)) for (const at of points) {
            assert.ok(nav.walkable(at));
            assert.deepEqual(nav.route(stops.rest[0], at).at(-1), at);
        }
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
