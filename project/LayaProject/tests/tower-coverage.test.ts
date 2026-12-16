import { BattleSimulation, Enemy, Shot } from "../src/game/BattleSimulation";
import { ENEMIES, RULE, TowerKind } from "../src/game/GameConfig";
import { createGame, applyCommand } from "../src/game/VillageRules";
import { CENTERED_SIX_TOWER_PADS as PADS } from "../src/config/StraightRoadConfig";
import { FIXED_ENEMY_MOTION, QUICK_ENEMY_SPEED } from "../src/config/EnemyConfig";
import { grantTestSystems } from "../src/game/TestTools";
import { towerStats } from "../src/game/TowerStats";

let passed = 0;
function ok(value: unknown, reason: string): asserts value { if (!value) throw new Error(reason); }
function test(name: string, f: () => void) { f(); passed++; console.log("PASS", name); }
const kinds: TowerKind[] = ["ARROW", "STONE", "SLOW", "PEA", "PIERCE", "STARFRUIT", "POPCORN"];
/** 使用实际六塔直道。每次仅建设所测塔位，不选择英雄或手动施放战技。 */
function battleAt(index: number, kind: TowerKind) {
    const s = createGame(17);
    grantTestSystems(s);
    s.towers = PADS.map((_, i) => ({ kind: i === index ? kind : null, level: i === index ? 1 : 0 }));
    applyCommand(s, { type: "NIGHT" });
    // 只核验塔位射程，让单个测试靶走完整条路。
    delete s.night!.activeHero;
    s.wave = { ...s.wave!, budget: ENEMIES.enemy_raider.cost, affix: "NONE", entries: [{ kind: "enemy_raider", tick: 0, appearanceSeed: 1 }] };
    return new BattleSimulation(s);
}
/** 高耐久测试靶从入口完整走到城门，让后排塔也有目标；仅测试夹具增加 HP，不修改正式敌人数值。 */
function durableRunner(battle: BattleSimulation): Enemy {
    return { seq: 100, appearanceSeed: 1, kind: "enemy_runner", progress: 0, hp: 1000000, maxHp: 1000000, speed: QUICK_ENEMY_SPEED.enemy_runner / battle.normalPace * 1.1, roadVersion: battle.base.night!.roadVersion, roadLane: 0, slow: 0, slowTicks: 0, walkDistance: 0, born: 0, summoned: 0 };
}
function collectShots(battle: BattleSimulation): Shot[] {
    const shots: Shot[] = [];
    while (!battle.outcome && battle.tick < 6000) {
        const tick = battle.tick;
        battle.step();
        // 将相同的测试靶置于中线，避免随机靠边出生导致远端塔的正常射程不够。
        if (tick === 0) for (const enemy of battle.enemies) enemy.roadLane = 0;
        for (const shot of battle.shots.filter(s => s.tick === tick)) {
            const origin = battle.road.pads[shot.tower];
            ok(Math.hypot(shot.x - origin.x, shot.y - origin.y) <= towerStats(battle.base, shot.kind, 1).range + 1e-7, "unboosted shot exceeded its configured range");
            shots.push(shot);
        }
    }
    ok(battle.outcome !== null, "battle failed to terminate");
    return shots;
}

test("Every pad can fire all seven ammo types at a real enemy passing along the path", () => {
    for (let i = 0; i < PADS.length; i++) for (const kind of kinds) {
        const shots = collectShots(battleAt(i, kind));
        ok(shots.length > 0, `pad ${i} / ${kind} never fired`);
        ok(shots.every(s => s.tower === i && s.kind === kind), "a disabled tower fired");
    }
});

test("Every pad attacks even a durable FAST runner before it leaves that tower's range", () => {
    for (let i = 0; i < PADS.length; i++) for (const kind of kinds) {
        const battle = battleAt(i, kind); battle.base.wave!.entries = []; battle.enemies.push(durableRunner(battle));
        const shots = collectShots(battle);
        ok(shots.length > 0, `pad ${i} / ${kind} never fired on the fastest runner`);
    }
});

test("All six built towers participate when one durable enemy crosses the complete path", () => {
    const battle = battleAt(0, "ARROW");
    battle.base.towers = PADS.map((_, i) => ({ kind: kinds[i % kinds.length], level: 1 }));
    battle.base.wave!.entries = []; battle.enemies.push(durableRunner(battle));
    const shots = collectShots(battle), participating = new Set(shots.map(s => s.tower));
    ok(participating.size === PADS.length, `only ${participating.size} pads participated`);
});

test("Empty pads never shoot and an undefended enemy reaches the gate", () => {
    const battle = battleAt(0, "ARROW");
    battle.base.towers[0] = { kind: null, level: 0 };
    ok(collectShots(battle).length === 0, "an empty pad fired");
    ok(battle.gate === RULE.gateMax - FIXED_ENEMY_MOTION.enemy_raider.gate, "the enemy did not reach the gate");
});
console.log(`${passed} tower coverage checks passed`);
