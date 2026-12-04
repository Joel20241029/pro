const assert = require("node:assert/strict");
const path = require("node:path");
const { test } = require("node:test");
const build = process.env.DAIDAI_TEST_BUILD;
const { GameLayout } = require(path.join(build, "view/GameLayout"));
const { battleActorScale, battleRangePoints, projectBattlePoint, unprojectBattlePoint } =
    require(path.join(build, "view/BattleProjection"));
const { layoutVillage } = require(path.join(build, "view/VillageScene"));
const { ProjectileMotion, PROJECTILE_STYLE } = require(path.join(build, "view/ProjectileMotion"));
const { rapidProjection, RAPID_ROOF_LIFT } = require(path.join(build, "view/PatrolThrowCue"));
const { centeredSixTowerRoad, sixTowerRoad } = require(path.join(build, "game/BattleRoad"));
const { PATROL } = require(path.join(build, "config/PatrolConfig"));

const near = (actual, expected) => assert.ok(Math.abs(actual - expected) < 1e-8, `${actual} != ${expected}`);
function layout(width, height, perspective = true) {
    const screen = new GameLayout({ windowWidth: width, windowHeight: height, statusBarHeight: 30 },
        { width: 0, height: 0 });
    screen.battlePerspective = perspective;
    return screen;
}

test("perspective aligns the road edges, range contour and inverse on tall and compact screens", () => {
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
        const target = { x: 310, y: 750 }, radius = 75;
        const ring = battleRangePoints(screen, target, radius, 48);
        for (let i = 0; i < ring.length; i += 2) {
            const point = unprojectBattlePoint(screen, { x: ring[i], y: ring[i + 1] });
            near(Math.hypot(point.x - target.x, point.y - target.y), radius);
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
