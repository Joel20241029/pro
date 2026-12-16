const { test } = require('node:test'), assert = require('node:assert/strict'), path = require('node:path');
const read = file => require(path.join(process.env.DAIDAI_TEST_BUILD, file));
const { createGame, applyCommand } = read('game/VillageRules');
const { generateWave } = read('game/WaveGenerator');
const { clone } = read('game/GameState');
const { BattleSimulation, PATH_LENGTH } = read('game/BattleSimulation');
const { enemyPoint } = read('game/BattleRoad');
const { GameSession } = read('game/GameSession');
const { SaveStore } = read('storage/SaveStore');
const { SHIELD_TACTIC, DEFAULT_TACTIC, TACTICS, tacticDefinition, validateTactics } = read('config/TacticConfig');
const { tacticUnavailableReason } = read('game/Tactics');
const { RULE, ENEMIES } = read('game/GameConfig');
const { FIXED_NIGHT, WAVE } = read('config/DefenseConfig');
const { waveDifficulty } = read('game/WaveDifficulty');
const { CombatPresentation } = read('view/CombatPresentation');
function learned() {
    const s = createGame(7); s.completed = 20; s.day = 21; s.legacy.bestNight = 20; s.coins = 90;
    s.wave = generateWave(s);
    s.tactics.learned.push(DEFAULT_TACTIC, SHIELD_TACTIC);
    applyCommand(s, { type: 'TACTIC_EQUIP', id: SHIELD_TACTIC }); return s;
}
function enemy(seq, kind = 'enemy_raider', progress = PATH_LENGTH - 1, speed = 40) {
    return { seq, kind, appearanceSeed: 87, progress, hp: 100000, speed, slow: 0, slowTicks: 0, walkDistance: 0, born: 0, summoned: 0 };
}
function battle(tactic = SHIELD_TACTIC) {
    const s = learned(); s.tactics.equipped = tactic;
    applyCommand(s, { type: 'NIGHT' }); delete s.night.roadVersion; const b = new BattleSimulation(s);
    b.base.towers.forEach(t => { t.kind = null; });
    b.cursor = b.base.wave.entries.length; b.seq = 100;
    b.enemies = [enemy(99, 'enemy_raider', 100, 0)]; return b;
}
function fixture() {
    const data = new Map(), port = { read: k => data.get(k) ?? null, write: (k,v) => data.set(k,v) };
    const saves = new SaveStore(port); saves.inspect(); saves.prepare(learned()); saves.commit();
    const reopen = () => { const g = new GameSession(new SaveStore(port)); g.load(); return g; };
    return { game: reopen(), reopen };
}
test('shield requires five current wins and one atomic 40-coin purchase', () => {
    const t = tacticDefinition(SHIELD_TACTIC);
    assert.deepEqual([t.name,t.unlockWaves,t.coins,t.ticks * RULE.step,t.effect], ['城门打烊',5,40,15,'GATE_INVULNERABLE']);
    assert(!('multiplier' in t));
    assert.throws(() => validateTactics(TACTICS.map(x => x.id === SHIELD_TACTIC ? {...x,multiplier:1} : x)));
    const s = createGame(7); s.day = 5; s.completed = 4; s.legacy.bestNight = 99;
    assert.equal(tacticUnavailableReason(s, SHIELD_TACTIC, 'LEARN'),'还需守住 1 波');
    const old = clone(s); assert.throws(() => applyCommand(s,{type:'TACTIC_LEARN',id:SHIELD_TACTIC})); assert.deepEqual(s,old);
    s.day = 6; s.completed = 5; s.coins = 39;
    assert.equal(tacticUnavailableReason(s,SHIELD_TACTIC,'LEARN'),'还缺 1 尔币');
    s.coins = 40; applyCommand(s,{type:'TACTIC_LEARN',id:SHIELD_TACTIC});
    assert.deepEqual([s.coins,s.tactics.equipped],[0,SHIELD_TACTIC]);
    assert.throws(() => applyCommand(s,{type:'TACTIC_LEARN',id:SHIELD_TACTIC}));
    applyCommand(s,{type:'TACTIC_EQUIP',id:DEFAULT_TACTIC}); applyCommand(s,{type:'TACTIC_EQUIP',id:SHIELD_TACTIC});
    assert.equal(s.coins, 0);
});
test('all five ordinary enemies and five bosses can be blocked at one HP without healing', () => {
    for (const kind of Object.keys(ENEMIES)) {
        const b = battle(); b.gate = 1; b.enemies.push(enemy(0,kind)); b.bell(); b.step();
        assert.equal(b.gate,1,kind); assert.equal(b.outcome,null); assert.equal(b.enemies.length,1);
        const e = b.feedback.find(e=>e.type==='gate'); assert(e.blocked); assert.equal(e.enemy.hp,0);
        assert.deepEqual([e.x,e.y],Object.values(enemyPoint(e.enemy))); assert.equal(e.tick,0);
    }
});
test('last protected tick blocks all simultaneous arrivals, next tick resumes exact damage', () => {
    const b = battle(); b.gate = 1000; b.bell(); b.bellTicks = 1;
    b.enemies.push(enemy(0),enemy(1,'enemy_commander')); b.step();
    assert.equal(b.gate,1000); assert.equal(b.bellTicks,0); assert(!b.gateProtected);
    const blocked = b.feedback.slice(); assert.equal(blocked.length,2); assert(blocked.every(e=>e.blocked));
    b.enemies.push(enemy(2)); b.step();
    assert.equal(b.gate,1000 - Math.ceil(ENEMIES.enemy_raider.gate * (WAVE.ordinaryGateScale * FIXED_NIGHT.ordinaryGateDamage) * waveDifficulty(b.base.day, b.base.wave.rhythm).gate));
    assert.equal(b.feedback[0].blocked,false); assert(blocked.every(e=>e.blocked));
});
test('unactivated shield and expired shield preserve lethal arrival and failure', () => {
    for (const mode of ['uncast','expired','heart']) {
        const b = battle(mode==='heart'?DEFAULT_TACTIC:SHIELD_TACTIC); b.gate=1; b.enemies.push(enemy(0));
        if(mode!=='uncast')b.bell(); if(mode==='expired')b.bellTicks=0;
        b.step(); assert.equal(b.gate,0); assert.equal(b.outcome,'LOSE'); assert.equal(b.feedback[0].blocked,false);
    }
});
test('shield lasts exactly 300 combat steps and cannot be refreshed', () => {
    const b = battle(); b.bell();
    for(let i=0;i<299;i++){assert(b.gateProtected);b.step();}
    assert.equal(b.bellTicks,1); b.step(); assert.equal(b.bellTicks,0); assert(!b.gateProtected);
    b.bell(); assert.equal(b.bellTicks,0); assert.equal(b.tick,300);
});
test('blocking a summoning chief preserves already spawned children, then stops future summons', () => {
    const b = battle(); b.tick=RULE.summonTicks[0]; b.enemies.push(enemy(0,'enemy_chief',PATH_LENGTH-3.5,100));
    b.bell(); b.step(); assert.equal(b.enemies.length,3); assert(!b.enemies.some(e=>e.kind==='enemy_chief'));
    const children=b.enemies.filter(e=>e.seq!==99); assert.equal(children.length,2); assert(children.every(e=>e.kind==='enemy_raider'));
    let blockedChildren = 0;
    for (let i = 0; i < 4 && b.enemies.length > 1; i++) {
        b.step();
        blockedChildren += b.feedback.filter(e=>e.type==='gate'&&e.blocked).length;
    }
    assert.equal(b.enemies.length,1); assert.equal(blockedChildren,2);
    while(b.tick<RULE.summonTicks.at(-1)+2)b.step(); assert.equal(b.pendingCount,0); assert.equal(b.enemies.length,1);
});
test('last blocked enemy wins immediately while its non-flashing death finishes visually', () => {
    const b = battle(); b.enemies=[enemy(0)]; b.gate=1; b.bell(); b.step();
    assert.equal(b.outcome,'WIN'); assert.equal(b.gate,1); assert(b.feedback[0].blocked);
    const presentation=new CombatPresentation(); presentation.sync(b,b.feedback);
    assert.equal(presentation.shots.size,0); assert.equal(presentation.deaths.size,1); assert(!presentation.flashing(0));
    presentation.advance(.87); assert.equal(presentation.deaths.size,0);
    const active=battle(); const e=enemy(0); active.enemies.push(e); active.bell(); active.step();
    presentation.sync(active,active.feedback); assert(presentation.deathPose(0)); assert(!presentation.flashes.has(0));
});
test('shield does not change tower damage, cadence or crowd-control', () => {
    for(const kind of ['ARROW','STONE','SLOW']) {
        const a=battle(),b=battle();
        for(const v of [a,b]){v.base.towers[0]={...v.base.towers[0],kind,level:1};v.enemies=[enemy(0,'enemy_armored',200,0)];}
        b.bell();
        for(let i=0;i<160;i++){a.step();b.step();assert.deepEqual(a.shots,b.shots);assert.deepEqual(a.enemies,b.enemies);}
    }
});
test('pause and resume keep the same shield; reopen restarts saved pre-night state', () => {
    const f=fixture(),g=f.game; g.command({type:'NIGHT'}); const b=g.battle; g.bell();
    const duration = tacticDefinition(SHIELD_TACTIC).ticks;
    g.pause('CHOICE');g.update(.1);assert.equal(b.bellTicks,duration);
    g.resume('CHOICE');g.update(.1);assert.equal(g.battle,b);assert.equal(b.bellTicks,duration - b.tick);
    g.bell();assert.equal(b.bellTicks,duration - b.tick); const reopened=f.reopen();
    assert.equal(reopened.battle.tactic.id,SHIELD_TACTIC);assert.equal(reopened.battle.bellTicks,0);assert.equal(reopened.battle.tick,0);
});
test('session settles final block without holding the night open for visual feedback', () => {
    const f=fixture(),g=f.game;g.command({type:'NIGHT'});const b=g.battle;
    b.base.towers.forEach(t=>{t.kind=null;});b.cursor=b.base.wave.entries.length;b.enemies=[enemy(0, 'enemy_raider', b.road.length - 1)];b.gate=1;g.bell();g.update(.05);
    assert.equal(g.battle,null);assert.equal(g.state.completed,21);assert.equal(g.state.gate,1);assert.equal(g.presentationBattle,b);
    const events=g.takeCombatFeedback();assert.equal(events.length,1);assert(events[0].blocked);assert.deepEqual(g.takeCombatFeedback(),[]);
});

class Sprite {
    constructor() {
        Object.assign(this, { children: [], x: 0, y: 0, alpha: 1, visible: true, scaleX: 1, scaleY: 1 });
        this.graphics = { drawPoly() {} };
    }
    addChild(node) { this.children.push(node); node.parent = this; return node; }
    pos(x, y) { this.x = x; this.y = y; return this; }
    scale(scaleX, scaleY) { this.scaleX = scaleX; this.scaleY = scaleY; return this; }
}
global.Laya = { Sprite, Point: class {
    setTo(x, y) { this.x = x; this.y = y; return this; }
} };
const { GateShieldEffects } = read('view/GateShieldEffects');
const { SHIELD_VISUAL } = read('view/config/ShieldVisualConfig');
const { prepareTestOpening, setTestWave } = read('game/TestTools');
function particleFixture() {
    const s = createGame(7);
    prepareTestOpening(s);
    setTestWave(s, 21);
    s.tactics.learned.push(SHIELD_TACTIC);
    s.tactics.extraSlots = [DEFAULT_TACTIC];
    s.tactics.equipped = SHIELD_TACTIC;
    applyCommand(s, { type: 'NIGHT' });
    const battle = new BattleSimulation(s);
    battle.cursor = s.wave.entries.length;
    battle.enemies = [enemy(100, 'enemy_raider', 100, 0)];
    const world = new Sprite(), visual = new GateShieldEffects(world);
    let offset = 0;
    const gate = { node: {y: 500}, visual: { bodyRegion: () => ({
        node: { localToGlobal: p => ({ x: p.x + 300, y: p.y + 400 + offset }) },
        bounds: { x: 0, y: 0, width: 100, height: 90 }
    }) } };
    const layout = { worldY: y => y + offset, gateY: 750, mapTop: 0, battlePerspective: true };
    return { battle, world, visual, gate, layout, offset: value => { offset = value; } };
}

test('shield particles reuse world nodes, follow the gate and stay still between battle steps', () => {
    const { battle, world, visual, gate, layout, offset } = particleFixture();
    assert(battle.bell(SHIELD_TACTIC));
    const depth = visual.update(battle, gate, layout, []);
    assert.equal(world.children.length, 2);
    assert(world.children.every(node => !node.mouseEnabled));
    assert(depth[0].y < gate.node.y && depth[1].y > gate.node.y);
    const nodes = world.children.flatMap(root => root.children);
    assert.equal(nodes.length, SHIELD_VISUAL.streams * SHIELD_VISUAL.streamLength + SHIELD_VISUAL.wispsCount + SHIELD_VISUAL.hitPool * SHIELD_VISUAL.sparksPerHit);
    const snapshot = () => nodes.map(({x, y, alpha, visible}) => [x, y, alpha, visible]);
    const original = snapshot();
    visual.update(battle, gate, layout, []);
    assert.deepEqual(snapshot(), original);
    battle.tick += 30;
    visual.update(battle, gate, layout, []);
    assert.notDeepEqual(snapshot(), original);
    const [back, front] = world.children, before = front.y;
    // A lead spark passes both sides of the gate over the course of a full orbit.
    const lead = front.children[0], orbit = Math.ceil(SHIELD_VISUAL.orbitSeconds * battle.normalPace / RULE.step);
    const samples = [];
    for (let i = 0; i < 4; i++) {
        battle.tick += Math.ceil(orbit / 4);
        visual.update(battle, gate, layout, []);
        samples.push(lead.x);
    }
    assert(Math.min(...samples) < -40 && Math.max(...samples) > 40);
    offset(80);
    visual.update(battle, gate, layout, []);
    assert.equal(front.y, before + 80);
    layout.gateY = 500;
    const high = Math.min(...front.children.filter(node => node.visible).map(node => node.y));
    visual.update(battle, gate, layout, []);
    assert(Math.min(...front.children.filter(node => node.visible).map(node => node.y)) > high);
    assert.equal(back.children.length + front.children.length, nodes.length);
    battle.outcome = 'WIN';
    assert.deepEqual(visual.update(battle, gate, layout, []), []);
    assert(nodes.every(node => !node.visible));
});

test('particles use actual shield blocks including expiry tick, ignore test protection, and finish during the next tactic', () => {
    const { battle, visual, gate, layout, world } = particleFixture();
    const approach = seq => ({...enemy(seq, 'enemy_runner', battle.road.length, 0), roadVersion: battle.base.night.roadVersion, roadLane: 0});
    const sparks = () => world.children[1].children.filter(n => n.name.startsWith('ShieldSpark:') && n.visible);
    battle.testGateInvulnerable = true;
    battle.enemies.push(approach(101));
    battle.step();
    const testHit = battle.feedback.find(event => event.type === 'gate');
    assert(testHit.blocked && !testHit.shielded);
    visual.update(battle, gate, layout, battle.feedback);
    assert.equal(sparks().length, 0);

    battle.testGateInvulnerable = false;
    assert(battle.bell(SHIELD_TACTIC));
    visual.update(battle, gate, layout, []);
    battle.bellTicks = 1;
    battle.enemies.push(...Array.from({length: 8}, (_, i) => approach(110 + i)));
    battle.step();
    const actual = battle.feedback.filter(event => event.type === 'gate');
    assert.equal(actual.length, 8);
    assert(actual.every(event => event.blocked && event.shielded));
    assert(!battle.gateProtected && battle.bell(DEFAULT_TACTIC));
    visual.update(battle, gate, layout, battle.feedback);
    assert.equal(sparks().length, SHIELD_VISUAL.hitPool * SHIELD_VISUAL.sparksPerHit);
    battle.tick += 90;
    assert.deepEqual(visual.update(battle, gate, layout, []), []);
    assert.equal(sparks().length, 0);
});
