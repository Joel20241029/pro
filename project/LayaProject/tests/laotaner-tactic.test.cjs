const assert = require('node:assert/strict');
const path = require('node:path');
const { test } = require('node:test');
const build = process.env.DAIDAI_TEST_BUILD;
const read = name => require(path.join(build, name));
const { LAOTANER, LAOTANER_TACTIC, DEFAULT_TACTIC, TACTICS, tacticCooldownTicks, tacticDefinition } = read('config/TacticConfig');
const { NIGHT_PACE, RULE } = read('config/RuleConfig');
const { STRAIGHT_ROAD_V7 } = read('config/StraightRoadConfig');
const { cardDrawPool, drawCardBatch } = read('game/CardDraw');
const { createGame, applyCommand } = read('game/VillageRules');
const { prepareTestOpening, setTestWave } = read('game/TestTools');
const { SeededRandom } = read('game/SeededRandom');
const { BattleSimulation } = read('game/BattleSimulation');
const { LaotanerCharge } = read('game/LaotanerCharge');
const { centeredSixTowerRoad } = read('game/BattleRoad');
const { defeatedEnemies, DailyTaskCombat } = read('game/DailyTaskCombat');
const { CombatPresentation } = read('view/CombatPresentation');
const { validateState } = read('storage/StateValidation');
const ticks = seconds => Math.round(seconds * NIGHT_PACE.normal / RULE.step);

function waveState({ equipped = true } = {}) {
    const state = createGame(17);
    prepareTestOpening(state);
    state.selectedHeroes = [];
    setTestWave(state, LAOTANER.unlockWaves + 1);
    if (equipped) {
        state.tactics.learned.push(LAOTANER_TACTIC);
        applyCommand(state, { type: 'TACTIC_EQUIP', id: LAOTANER_TACTIC, slot: 0 });
    }
    return state;
}

test('the card joins the shared pool at thirty wins and can be drawn, equipped and saved', () => {
    const oldTactics = TACTICS.filter(t => t.id !== LAOTANER_TACTIC);
    for (const t of oldTactics) assert(cardDrawPool(0).includes(t.id));
    assert(!cardDrawPool(LAOTANER.unlockWaves - 1).includes(LAOTANER_TACTIC));
    assert(cardDrawPool(LAOTANER.unlockWaves).includes(LAOTANER_TACTIC));
    assert(!cardDrawPool(LAOTANER.unlockWaves, [LAOTANER_TACTIC]).includes(LAOTANER_TACTIC));
    const state = waveState({equipped:false});
    state.patrol.skillCards.firstPaid = false;
    const pool = cardDrawPool(state.completed, state.tactics.learned);
    const seed = Array.from({length:200}, (_, i) => i * 1234567 + 1)
        .find(value => pool[new SeededRandom(value).range(pool.length)] === LAOTANER_TACTIC);
    assert(seed);
    state.heroCards.rng = seed;
    drawCardBatch(state, 1, false, 0);
    assert.deepEqual(state.lastCardDraw.entries, [{id: LAOTANER_TACTIC, count: 1, learned: true}]);
    applyCommand(state, {type:'TACTIC_EQUIP', id:LAOTANER_TACTIC, slot:0});
    validateState(state);
    applyCommand(state, {type:'NIGHT'});
    validateState(state);
    const replay = new BattleSimulation(JSON.parse(JSON.stringify(state)));
    assert.equal(replay.tactics[0].id, LAOTANER_TACTIC);
    assert.equal(replay.laotaner, null);
});

test('twelve original road runners stagger and deal exact maximum-life damage at most three times to each target', () => {
    const squad = new LaotanerCharge(centeredSixTowerRoad, 0, NIGHT_PACE.normal);
    assert.equal(squad.runners.length, 12);
    const start = centeredSixTowerRoad.pointAt(centeredSixTowerRoad.length - LAOTANER.gateInset);
    assert.equal(squad.runners[0].position.y, start.y);
    assert(squad.runners[3].start > squad.runners[0].start);
    const traces = [
        {seq:1, kind:'enemy_raider', x:286}, {seq:2,kind:'enemy_tuskking',x:360}, {seq:3,kind:'enemy_armored',x:434},
    ].map(({seq,kind,x}) => {
        const at = {x, y:540};
        return {enemy:{seq,kind,hp:1003,maxHp:1003},from:at,to:at,end:1};
    });
    const hits = [];
    for (let tick = 0; tick < ticks(4); tick++) hits.push(...squad.advance(tick,traces));
    assert(squad.finished);
    assert.equal(hits.length, 9);
    assert.deepEqual(traces.map(trace => trace.enemy.hp), [703,853,703]);
    assert(hits.every(event => event.at.y === 540 && event.hurt.length === 1));
    assert.deepEqual([...new Set(hits.map(event => event.hurt[0].seq))], [3, 2, 1]);
});

test('cooldown is personal, starts on cast, and an empty road releases the shared tactic slot', () => {
    const state = waveState();
    state.tactics.extraSlots = [DEFAULT_TACTIC];
    applyCommand(state, { type: 'NIGHT' });
    const combat = new BattleSimulation(state);
    combat.base.wave.entries = [{ tick: ticks(60), kind:'enemy_raider', appearanceSeed:11 }];
    const before = structuredClone(combat.base.population);
    assert(combat.bell(LAOTANER_TACTIC));
    const lanes = combat.laotaner.runners.map(r => r.lane);
    assert(!combat.bell(DEFAULT_TACTIC));
    const cooldown = tacticCooldownTicks(tacticDefinition(LAOTANER_TACTIC), combat.normalPace);
    assert.equal(combat.cooldownFor(LAOTANER_TACTIC), cooldown);
    while (combat.laotaner) combat.step();
    assert.deepEqual(combat.base.population, before);
    assert.equal(combat.bellTicks,0);
    assert(combat.canCast(DEFAULT_TACTIC));
    assert(!combat.canCast(LAOTANER_TACTIC));
    while (combat.tick < cooldown - 1) combat.step();
    assert.equal(combat.cooldownFor(LAOTANER_TACTIC),1);
    assert(!combat.bell(LAOTANER_TACTIC));
    combat.step();
    assert(combat.bell(LAOTANER_TACTIC));
    assert.notDeepEqual(combat.laotaner.runners.map(r => r.lane), lanes);
});

test('a real collision can finish the wave, owns the kill once and uses the yellow melee feedback', () => {
    const state = waveState();
    applyCommand(state, { type: 'NIGHT' });
    const tasks = new DailyTaskCombat();
    const combat = new BattleSimulation(state, tasks);
    combat.patrol = null;
    combat.base.wave.entries = [];
    combat.base.towers.forEach(tower => tower.kind = null);
    combat.spawn('enemy_raider',340,13,0);
    const enemy = combat.enemies[0];
    Object.assign(enemy,{hp:7,maxHp:100,speed:0,roadVersion:STRAIGHT_ROAD_V7});
    const gate = combat.gate;
    assert(combat.bell(LAOTANER_TACTIC));
    while (!combat.outcome && combat.tick < ticks(4)) combat.step();
    assert.equal(combat.outcome,'WIN');
    assert.equal(combat.gate,gate);
    assert.equal(tasks.totalKills,1);
    const hit = combat.feedback.find(event => event.type==='laotanerHit');
    assert.equal(defeatedEnemies(hit).length,1);
    assert.equal(hit.hurt[0].seq,enemy.seq);
    const visuals = new CombatPresentation();
    visuals.sync(combat,[hit]);
    assert(visuals.deathPose(enemy.seq));
    visuals.advance(.06);
    assert(visuals.heroImpact(enemy.seq,1).y<0);
});

test('simultaneous charge hits keep separate light dust, reuse cleared layers and never draw full landing debris', () => {
    const { LaotanerVisuals } = read('view/LaotanerVisuals');
    const { GameLayout } = read('view/GameLayout');
    const { LANDING_DUST_SECONDS } = read('view/LandingDust');
    const previous = global.Laya;
    class Sprite {
        constructor() {
            this.draws = [];
            this.graphics = {
                clear: () => { this.draws.length = 0; },
                drawCircle: () => {},
                drawTexture: (tex, x, y, w, h, matrix) => this.draws.push({ tex, matrix })
            };
        }
        addChild(child) { return child; }
        pos(x,y) { this.x = x; this.y = y; return this; }
        scale() { return this; }
    }
    class Matrix { setTo(a,b,c,d,tx,ty) { Object.assign(this,{a,b,c,d,tx,ty}); } }
    class Rectangle { setTo(x,y,width,height) { Object.assign(this,{x,y,width,height}); } }
    global.Laya = { Sprite, Matrix, Rectangle };
    try {
        const layout = new GameLayout({ windowWidth:320, windowHeight:568, statusBarHeight:20 }, { width:0, height:0 });
        const visuals = new LaotanerVisuals(new Sprite(), {
            ready: () => true, get: id => ({ id, sourceWidth:144, sourceHeight:80 }),
            contentBounds: () => ({ pivot:{ x:72, y:40 } })
        });
        const battle = { tick: 30 };
        const hit = (x,kind) => ({ type:'laotanerHit', at:{ x, y:500 }, hurt:[{kind}] });
        visuals.update(battle, layout, [hit(180,'enemy_raider'), hit(540,'enemy_chief')], 0);
        const items = visuals.update(battle, layout, [], .24);
        const bursts = items.filter(item => item.id.startsWith('DungBurst:'));
        assert.equal(bursts.length, 2);
        assert(bursts.every(({node}) => node.visible && node.draws[0].tex.id === 'fx_dung_burst'));
        const layers = items.filter(item => item.ground).map(item => item.node);
        assert.equal(layers.length,4);
        assert(layers.every(layer => layer.visible && !layer.mouseEnabled && layer.draws.length === 2));
        const draws = layers.flatMap(layer => layer.draws);
        assert(draws.every(d => /^fx_spin_mud_dust_(rear|front)$/.test(d.tex.id)));
        assert.equal(new Set(draws.map(d => d.matrix)).size, 8);
        assert(draws.slice(0,4).every(d => d.matrix.tx < 360));
        assert(draws.slice(4).every(d => d.matrix.tx > 360));
        assert(Math.abs(draws[4].matrix.a) > Math.abs(draws[0].matrix.a));
        visuals.update(battle, layout, [], LANDING_DUST_SECONDS);
        assert(!visuals.hasImpact && layers.every(layer => !layer.visible && !layer.draws.length));
        assert(bursts.every(({ node }) => !node.visible));
        const reused = visuals.update(battle, layout, [hit(360,'enemy_raider')], 1);
        assert.equal(reused.find(item => item.ground).node,layers[0]);
        visuals.update(null, layout, [], 1.1);
        assert(!visuals.hasImpact && layers.every(layer => !layer.visible));
    } finally { global.Laya = previous; }
});

test('rolling balls use an independent per-cast seed, including zero, and preserve lane coverage', () => {
    const formations = new Set();
    for (let seed = 0; seed < 256; seed++) {
        const {runners} = new LaotanerCharge(centeredSixTowerRoad, 55, NIGHT_PACE.normal, seed);
        assert.equal(runners.length, 12);
        assert.equal(Math.min(...runners.map(r => r.start)), 55);
        assert(Math.max(...runners.map(r => r.start)) <= 55 + ticks(.75));
        for (const lane of LAOTANER.lanes) {
            const group = runners.filter(r => Math.abs(r.lane - lane) <= LAOTANER.scatter.laneJitter);
            assert.equal(group.length, 4);
            assert(group.every((r,i) => !i || r.start - group[i-1].start >= LAOTANER.scatter.gapMin));
        }
        formations.add(JSON.stringify(runners.map(r => [r.start, r.lane])));
    }
    assert.equal(formations.size, 256);
});

test('new night replays scattered casts, legacy night keeps fixed lanes, and unknown rules fail validation', () => {
    const state = waveState();
    applyCommand(state, {type:'NIGHT'});
    assert.equal(state.night.dungRollRules, LAOTANER.scatter.rule);
    const cast = s => {
        const b = new BattleSimulation(s);
        const rng = structuredClone(b.base.rng);
        assert(b.bell(LAOTANER_TACTIC));
        assert.deepEqual(b.base.rng, rng);
        return b.laotaner.runners;
    };
    const current = cast(state);
    assert.deepEqual(current, cast(JSON.parse(JSON.stringify(state))));
    delete state.night.dungRollRules;
    validateState(state);
    const legacy = cast(state);
    assert.deepEqual(legacy, new LaotanerCharge(centeredSixTowerRoad, 0, NIGHT_PACE.normal).runners);
    assert.notDeepEqual(current, legacy);
    state.night.dungRollRules = 'UNKNOWN';
    assert.throws(() => validateState(state), /粪球出击规则无效/);
});

test('scatter marker is scoped to nights with the tactic in a main or secondary slot', () => {
    const state = waveState();
    state.tactics.equipped = DEFAULT_TACTIC;
    const plain = structuredClone(state);
    applyCommand(plain, {type:'NIGHT'});
    assert.equal(plain.night.dungRollRules, undefined);
    state.tactics.extraSlots = [LAOTANER_TACTIC];
    applyCommand(state, {type:'NIGHT'});
    validateState(state);
    assert.equal(state.night.dungRollRules, LAOTANER.scatter.rule);
    const battle = new BattleSimulation(state);
    assert(battle.bell(LAOTANER_TACTIC));
    assert.equal(battle.laotaner.runners.length, 12);
});
