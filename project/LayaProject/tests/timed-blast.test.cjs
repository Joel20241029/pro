const { test } = require('node:test');
const assert = require('node:assert/strict');
const read = name => require(`${process.env.DAIDAI_TEST_BUILD}/${name}.js`);
const { BLAST_TACTIC, DEFAULT_TACTIC, DRAGON_POISON_TACTIC, TIMED_BLAST, tacticCooldownTicks, tacticDefinition } = read('config/TacticConfig');
const { BattleSimulation } = read('game/BattleSimulation');
const { enemyPoint, onBattleRoad, PATH_LENGTH } = read('game/BattleRoad');
const { createGame, applyCommand } = read('game/VillageRules');
const { isWorkingAdult } = read('game/GameState');
const { tacticRevealed } = read('game/Tactics');
const { GameSession } = read('game/GameSession');
const { SaveStore } = read('storage/SaveStore');
const { CombatPresentation } = read('view/CombatPresentation');
const { GameLayout } = read('view/GameLayout');
const { FEEDBACK } = read('view/config/FeedbackConfig');

function state(waves = 50) {
    const s = createGame(52);
    s.completed = s.legacy.bestNight = waves;
    s.day = waves + 1;
    s.coins = 200;
    return s;
}

function fight() {
    const s = state();
    s.wave = read('game/WaveGenerator').generateWave(s, read('config/DefenseConfig').WAVE_RHYTHM.fixed);
    s.tactics.extraSlots = [null, null];
    applyCommand(s, { type: 'TACTIC_LEARN', id: BLAST_TACTIC, slot: 1 });
    applyCommand(s, { type: 'NIGHT' });
    // Ensure a separate auto attack cannot kill the target before the timed blast.
    delete s.night.activeHero;
    const b = new BattleSimulation(s);
    b.base.wave.entries = [{ tick: 900, kind: 'enemy_raider', appearanceSeed: 3 }];
    b.base.towers.forEach(t => t.operator = null);
    return b;
}

const enemy = (seq, kind, progress, hp, speed = 0) => ({ seq, kind, progress, hp, maxHp: hp, speed,
    appearanceSeed: 42, born: 0, summoned: 0, slow: 0, slowTicks: 0, walkDistance: 0 });
const castPoint = enemyPoint(enemy(0, 'enemy_raider', 120, 1));

test('new blasts hurt healthy monsters by type and defeat only those whose remaining HP is exhausted', () => {
    const s = createGame(52);
    applyCommand(s, { type: 'NIGHT' });
    const old = structuredClone(s);
    delete old.night.combatRules;
    delete old.night.enemyMovementRules;
    for (const [snapshot, expected] of [[s, [45, 75, 0]], [old, [0, 0, 0]]]) {
        const battle = new BattleSimulation(snapshot);
        battle.enemies = ['enemy_raider', 'enemy_chief', 'enemy_armored'].map((kind, i) =>
            Object.assign(enemy(i + 1, kind, 120, 100), { roadVersion: s.night.roadVersion, roadLane: 0 }));
        battle.enemies[2].hp = 18;
        battle.detonate(enemyPoint(battle.enemies[0]));
        assert.deepEqual(battle.feedback[0].hurt.map(e => e.hp), expected);
    }
});

test('blast purchase uses twenty current wins and reordered learned skills remain visible on old saves', () => {
    const s = state(19), t = tacticDefinition(BLAST_TACTIC);
    assert.deepEqual([t.name, t.unlockWaves, t.coins, t.usesPerNight, t.ticks], ['脚下有惊喜', 20, 92, 2, 60]);
    assert.throws(() => applyCommand(s, { type: 'TACTIC_LEARN', id: BLAST_TACTIC }), /还需守住 1 波/);
    s.completed = 20; s.day = 21;
    applyCommand(s, { type: 'TACTIC_LEARN', id: BLAST_TACTIC });
    assert.equal(s.coins, 108);
    s.tactics.learned.push(DRAGON_POISON_TACTIC);
    assert(tacticRevealed(s, DRAGON_POISON_TACTIC));
    applyCommand(s, { type: 'TACTIC_EQUIP', id: DRAGON_POISON_TACTIC });
    assert.equal(s.tactics.equipped, DRAGON_POISON_TACTIC);
    assert(!tacticRevealed(state(20), DRAGON_POISON_TACTIC));
});

test('targeting can be cancelled and only a valid road click spends a cast', () => {
    const s = state();
    s.tactics.learned.push(BLAST_TACTIC);
    s.tactics.equipped = BLAST_TACTIC;
    const g = new GameSession(new SaveStore({ read: () => null, write() {} }));
    g.state = s;
    assert(s.people.some(isWorkingAdult));
    applyCommand(s, { type: 'NIGHT' });
    g.battle = new BattleSimulation(s);
    assert(!g.placeBlast(castPoint));
    g.bell(BLAST_TACTIC); assert(g.blastAiming);
    assert(!g.placeBlast({ x: 25, y: castPoint.y })); assert(g.blastAiming);
    assert(!g.placeBlast({ x: 360, y: Infinity }));
    g.bell(BLAST_TACTIC); assert(!g.blastAiming);
    g.bell(BLAST_TACTIC); g.pause('USER'); g.resume('USER'); assert(!g.blastAiming);
    g.bell(BLAST_TACTIC); assert(g.placeBlast(castPoint));
    assert.equal(g.battle.usesLeftFor(tacticDefinition(BLAST_TACTIC)), 1); assert(!g.blastAiming);
    g.pause('CHOICE'); g.update(.25); assert.equal(g.battle.bellTicks, 60);
    assert.deepEqual(g.battle.blastAt, castPoint);
});

test('on step sixty blast kills the entire circle, including armored enemies and bosses, while personal cooldown counts from placement', () => {
    const b = fight();
    assert(onBattleRoad(castPoint));
    assert(!b.bell(BLAST_TACTIC));
    const center = enemy(0, 'enemy_raider', 120, 900);
    const edge = enemy(1, 'enemy_raider', 38, 900);
    const expandedEdge = Array.from({ length: 35 }, (_, i) => enemy(i + 6, 'enemy_raider', 0, 900)).find(target => {
        const at = enemyPoint(target), distance = Math.hypot(at.x - castPoint.x, at.y - castPoint.y);
        return distance > 115 && distance <= TIMED_BLAST.radius;
    });
    assert(expandedEdge, 'an enemy stands inside the expanded radius only');
    const armored = enemy(3, 'enemy_armored', 120, 900);
    const boss = enemy(4, 'enemy_commander', 120, 1000);
    const outside = enemy(5, 'enemy_raider', 330, 900);
    const expandedFoot = enemyPoint(expandedEdge);
    const expandedDistance = Math.hypot(expandedFoot.x - castPoint.x, expandedFoot.y - castPoint.y);
    assert(expandedDistance > 115 && expandedDistance <= TIMED_BLAST.radius);
    const outsideFoot = enemyPoint(outside);
    assert(Math.hypot(outsideFoot.x - castPoint.x, outsideFoot.y - castPoint.y) > TIMED_BLAST.radius);
    b.enemies = [center, edge, expandedEdge, armored, boss, outside];
    const point = { ...castPoint };
    assert(b.bell(BLAST_TACTIC, point)); point.x = 0;
    assert(!b.canCast(DEFAULT_TACTIC));
    for (let i = 0; i < 59; i++) b.step();
    assert.equal(center.hp, 900);
    b.step();
    assert.deepEqual(b.enemies.map(e => [e.seq, e.hp]), [[outside.seq, outside.maxHp]]);
    const blast = b.feedback.find(e => e.type === 'blast');
    assert.deepEqual(blast.at, castPoint);
    assert.deepEqual(blast.hurt.map(e => [e.seq, e.hp]), [[0, 0], [1, 0], [expandedEdge.seq, 0], [3, 0], [4, 0]]);
    assert.equal(b.cooldownFor(DEFAULT_TACTIC), 0);
    assert(b.canCast(DEFAULT_TACTIC));
    assert(!b.bell(BLAST_TACTIC, castPoint));
});

test('blast includes the exact boundary and excludes the same enemy just outside', () => {
    for (const [extra, killed] of [[0, true], [.01, false]]) {
        const b = fight(), target = enemy(7, 'enemy_wolfking', 120, 10000);
        const foot = enemyPoint(target), spot = { x: foot.x, y: foot.y + TIMED_BLAST.radius + extra };
        // Inject the completed planting state to isolate the radius rule from road placement.
        assert(b.bell(BLAST_TACTIC, castPoint));
        b.blastAt = spot; b.bellTicks = 1;
        b.enemies = [target];
        b.step();
        assert.equal(b.enemies.length, killed ? 0 : 1);
        assert.equal(b.feedback.find(event => event.type === 'blast').hurt.length, killed ? 1 : 0);
    }
});

test('two bombs observe the exact personal cooldown and leave the heart usable', () => {
    const b = fight();
    b.base.wave.entries[0].tick = 5000;
    const blast = tacticDefinition(BLAST_TACTIC, b.base.wave.rhythm);
    const cooldown = tacticCooldownTicks(blast);
    assert(b.bell(BLAST_TACTIC, castPoint));
    assert.equal(b.usesLeftFor(blast), 1);
    while (b.bellTicks) b.step();
    assert(b.bell(DEFAULT_TACTIC));
    while (b.tick < cooldown - 1) b.step();
    assert(!b.bell(BLAST_TACTIC, castPoint));
    b.step();
    assert(b.bell(BLAST_TACTIC, castPoint));
    assert.equal(b.usesLeftFor(blast), 0);
    while (b.cooldownFor(BLAST_TACTIC)) b.step();
    assert(!b.bell(BLAST_TACTIC, castPoint));
    assert(b.canCast(DEFAULT_TACTIC));
});

test('the last-step blast hits a moving enemy before gate damage and survives as final visual feedback', () => {
    const b = fight();
    b.base.wave.entries = [];
    b.enemies = [enemy(0, 'enemy_raider', PATH_LENGTH - 60, 50, 20)];
    const at = enemyPoint(enemy(0, 'enemy_raider', PATH_LENGTH, 1));
    assert(b.bell(BLAST_TACTIC, at));
    const gate = b.gate;
    for (let i = 0; i < 60; i++) b.step();
    assert.equal(b.outcome, 'WIN');
    assert.equal(b.gate, gate);
    assert.deepEqual(b.feedback.map(e => e.type), ['blast']);
    const visuals = new CombatPresentation();
    visuals.sync(b, b.feedback);
    assert(visuals.deathPose(0)); assert(visuals.takeDefeatCue()); assert.equal(visuals.shots.size, 0);
});

test('blast throws only hit ordinary enemies outward and preserves the original combat feet', () => {
    const s = createGame(52);
    applyCommand(s, { type: 'NIGHT' });
    const b = new BattleSimulation(s), visuals = new CombatPresentation();
    const layout = new GameLayout({ windowWidth: 390, windowHeight: 844, statusBarHeight: 30 },
        { top: 35, bottom: 66, left: 300, right: 380, width: 80, height: 31 });
    layout.battlePerspective = true;
    const live = enemy(0, 'enemy_raider', 270, 50), defeated = enemy(1, 'enemy_raider', 310, 0);
    const outside = enemy(2, 'enemy_raider', 45, 50), boss = enemy(3, 'enemy_chief', 275, 50);
    b.enemies = [live, outside, boss];
    const at = { x: 360, y: enemyPoint(live).y - 20 }, original = enemyPoint(defeated);
    visuals.sync(b, [{ type: 'blast', at, hurt: [live, defeated, boss], tick: 0 }]);
    const spec = FEEDBACK.blastScatter;
    visuals.advance(spec.airSeconds / 2);
    assert(visuals.blastScatter(live.seq, layout).y > 0);
    assert.equal(visuals.blastScatter(live.seq, layout).air.lift, spec.lift);
    assert.equal(visuals.blastScatter(outside.seq, layout), undefined);
    assert.equal(visuals.blastScatter(boss.seq, layout), undefined);
    assert.deepEqual(visuals.deathPositions.get(defeated.seq), original);
    assert.deepEqual(visuals.deathPose(defeated.seq), { scaleY: 1, alpha: 1 });
    live.progress += 25;
    visuals.advance(spec.airSeconds / 2 + spec.settleSeconds / 2);
    assert.equal(visuals.blastScatter(live.seq, layout).air, undefined);
    assert(visuals.deathPose(defeated.seq).alpha < 1);
    visuals.advance(spec.settleSeconds);
    assert.equal(visuals.blastScatter(live.seq, layout), undefined);
    assert.equal(visuals.deathPose(defeated.seq), undefined);
    assert.equal(live.progress, 295);
    assert.deepEqual(visuals.deathPositions.get(defeated.seq), original);
});
