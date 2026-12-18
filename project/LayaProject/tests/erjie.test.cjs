const assert = require('node:assert/strict');
const { test } = require('node:test');
const read = name => require(`${process.env.DAIDAI_TEST_BUILD}/${name}.js`);
const { ERJIE: hero } = read('config/ErjieHeroConfig');
const { BOSS_ROTATION } = read('config/EnemyConfig');
const { RULE } = read('config/RuleConfig');
const { BattleSimulation } = read('game/BattleSimulation');
const { roadFor, enemyPoint } = read('game/BattleRoad');
const { appearanceSeed } = read('game/EnemySeed');
const { heroCardPool } = read('game/HeroCollection');
const { ErjieSortie } = read('game/ErjieSortie');
const { SeededRandom } = read('game/SeededRandom');
const { grantTestHero, prepareTestOpening, setTestWave } = read('game/TestTools');
const { applyCommand, createGame } = read('game/VillageRules');
const { validateState } = read('storage/StateValidation');

const pace = 2.4;
const day = hero.recruitment.waves + 1;
const tick = seconds => Math.round(seconds * pace / RULE.step);
const chosenSeed = special => Array.from({ length: 500 }, (_, i) => i).find(seed =>
    (new SeededRandom(appearanceSeed(hero.uppercut.randomDomain, seed, day)).range(100) < hero.uppercut.chance) === special);

function encounter(special, health = 400, groupLift = true) {
    const road = roadFor(undefined);
    const actor = new ErjieSortie(hero.damage, road, chosenSeed(special), day, 42, pace, groupLift);
    const enemy = (seq, progress, hp, kind = 'enemy_raider') => ({ seq, kind, hp, maxHp: hp, progress, walkDistance: 0 });
    const main = enemy(1, road.length - 24, health);
    const nearby = enemy(2, road.length - 40, 400);
    const chief = enemy(3, road.length - 64, 400, BOSS_ROTATION[0]);
    const distant = enemy(4, road.length - 300, 400);
    const targets = [main, nearby, chief, distant].map(e => ({ enemy: e, at: enemyPoint(e) }));
    const order = { at: actor.position, target: targets[0] };
    Object.assign(actor.position, { x: targets[0].at.x, y: targets[0].at.y + 20 });
    return { actor, main, nearby, chief, distant, targets, order };
}

test('Erjie unlocks in the regular pool and freezes the recruited actor in the night snapshot', () => {
    assert(!heroCardPool(hero.recruitment.waves - 1).some(entry => entry.actorId === hero.actorId));
    assert(heroCardPool(hero.recruitment.waves).some(entry => entry.actorId === hero.actorId));
    const state = createGame(42);
    setTestWave(state, day);
    prepareTestOpening(state);
    grantTestHero(state, hero.actorId);
    state.selectedHeroes = [hero.actorId];
    applyCommand(state, { type: 'NIGHT' });
    validateState(state);
    assert.equal(state.night.erjieCombat, hero.rule);
    assert.equal(new BattleSimulation(state).erjie.damage, hero.damage);
    delete state.night.erjieCombat;
    assert.throws(() => new BattleSimulation(state), /二姐战前快照/);
});

test('two punches contact the original target, with no retarget after the first kill', () => {
    for (const health of [400, 35]) {
        const c = encounter(false, health);
        const hits = [];
        for (let t = 0; t <= tick(hero.strike.end) - 1; t++) {
            const hit = c.actor.advance(t, c.targets, c.order);
            if (hit) hits.push(hit);
        }
        assert.deepEqual(hits.map(hit => hit.tick), health === 35 ? [tick(.16)] : [tick(.16), tick(.38)]);
        assert(hits.every(hit => hit.hurt.length === 1 && hit.hurt[0].seq === c.main.seq));
        assert.equal(c.nearby.hp, 400);
        assert.equal(c.main.hp, health === 35 ? 0 : 330);
    }
});

test('uppercut hits once and lifts common enemies for 1.2s and bosses for 0.4s', () => {
    for (const boss of [false, true]) {
        const c = encounter(true);
        if (boss) c.main.kind = BOSS_ROTATION[0];
        const hits = [];
        for (let t = 0; t <= tick(hero.uppercut.end); ++t) {
            const hit = c.actor.advance(t, c.targets, c.order);
            if (hit) hits.push(hit);
        }
        assert.deepEqual(hits.map(h => [h.tick, h.uppercut]), [[tick(hero.uppercut.rise), true]]);
        assert.deepEqual([c.main.hp, c.nearby.hp, c.chief.hp, c.distant.hp], [260, 330, 330, 400]);
        assert.equal(c.actor.fieldSkillReadyAt, 0);
        for (const [enemy, seconds] of [[c.main,boss ? .4 : 1.2], [c.nearby,1.2], [c.chief,.4]]) {
            assert.equal(enemy.zhaoLift.until - enemy.zhaoLift.start,tick(seconds));
            assert.equal(enemy.zhaoLift.damage,0);
            assert.equal(enemy.zhaoLift.uppercut,true);
        }
        assert(!c.targets.some(t => t.enemy.maguochengHeld || t.enemy.maguochengStunnedUntil));
    }
});

test('Erjie copy cannot uppercut and accelerated punches stay on the two contact frames', () => {
    const c = encounter(true);
    c.actor.basicOnly = true;
    c.actor.endlessSpeed = 2;
    const frames = [];
    for (let t = 0; t < tick(hero.strike.end); ++t) {
        const hit = c.actor.advance(t, c.targets, c.order);
        if (hit) frames.push([t, c.actor.punchFrame]);
    }
    assert.deepEqual(frames, [[tick(.08), 0], [tick(.19), 1]]);
    assert.equal(c.nearby.hp, 400);
});

test('Erjie needs only one guard, six steps, two punches and three uppercut poses per original facing', () => {
    const {animations,walkDirections} = require('../../../res/animations.json');
    const {frames} = require('../../../res/atlases/frames.json');
    for (const d of ['down','up','right']) {
        const base = 'hero_erjie_' + d + '_';
        const ids = Object.keys(frames).filter(id => id.startsWith(base));
        assert.equal(ids.length,12);
        for (const [action, n] of [['walk',6],['attack',2],['uppercut',3]]) {
            const clip = animations.find(c => c.id === base + action);
            assert.equal(new Set(clip.frameIds).size,n);
            assert(clip.frameIds.every(id => ids.includes(id)));
            assert.deepEqual(clip.pivot,{x:56,y:96});
        }
    }
    assert.deepEqual(walkDirections.hero_erjie.LEFT, {clip:'hero_erjie_right_walk',mirror:true});
    assert(!Object.keys(frames).some(id => id.startsWith('hero_erjie_left_')));
});

test('all survivors within 140 lift, excluding carried, airborne or already defeated targets', () => {
    const c = encounter(true), center = c.targets[0].at;
    const add = (x, extra={}) => {
        const enemy = {...c.nearby,seq:c.targets.length+1,...extra};
        c.targets.push({enemy,at:{...center,x:center.x+x}});
        return enemy;
    };
    const many = Array.from({length:20}, (_,i)=>add(140-i));
    const beyond=add(141), held=add(40,{maguochengHeld:true}), dying=add(20,{hp:70});
    const flying=add(20,{zhaoLift:{start:0,until:100,damage:12}}), tape=add(25,{rewind:{end:100}});
    c.actor.advance(0,c.targets,c.order);
    c.actor.advance(tick(.23),c.targets,c.order);
    assert(many.every(e=>e.zhaoLift?.uppercut && e.hp===330));
    assert.equal(beyond.hp,400);assert.equal(held.hp,400);assert.equal(dying.zhaoLift,undefined);
    assert.equal(flying.zhaoLift.damage,12);assert.equal(tape.rewind,undefined);
});

test('no separate cooldown on consecutive procs, with the old night retaining 5 seconds and radius 100',()=>{
    for(const group of [true,false]){
        const c=encounter(true,1000,group);
        c.actor.random.range=()=>0;
        const edge={...c.nearby,seq:88};
        c.targets.push({enemy:edge,at:{...c.targets[0].at,x:c.targets[0].at.x+110}});
        const hit=[];
        for(let t=0;t<=tick(1.8);t++){
            const h=c.actor.advance(t,c.targets,c.order);
            if(h)hit.push(h.uppercut);
        }
        assert.equal(edge.hp,group?260:400);
        assert.equal(c.actor.fieldSkillReadyAt,group?0:tick(5));
        assert.deepEqual(hit,group?[true,true]:[true,false,false]);
    }
});

test('both punches and uppercut share the village chief’s impact and recoil',()=>{
    const {CombatPresentation}=read('view/CombatPresentation');
    const c=encounter(true);
    function show(type, uppercut){
        const view=new CombatPresentation();
        view.sync({enemies:[c.main]},[{type,uppercut,at:c.actor.position,hurt:[c.main],direction:'UP'}]);
        view.advance(.065);
        return [view.heroImpact(1,1),view.flashing(1)];
    }
    const chief=show('heroHit',false);
    assert(chief[0] && chief[1]);
    for(const up of [false,true])assert.deepEqual(show('erjieHit',up),chief);
});

test('airborne enemies cannot advance or hit the gate, stay targetable by towers and land without a Zhao fall',()=>{
    const s=createGame(53);setTestWave(s,day);prepareTestOpening(s);applyCommand(s,{type:'NIGHT'});
    const b=new BattleSimulation(s);
    while(!b.enemies.length && b.tick<300)b.step();
    const e=b.enemies[0], hp=e.hp,gate=b.gate;
    e.progress=b.road.length;
    e.zhaoLift={uppercut:true,start:b.tick,until:b.tick+tick(.4),damage:0};
    assert(b.canHitEnemy(e));
    for(let i=0;i<tick(.4);i++){b.step();assert.equal(b.gate,gate);assert.equal(e.progress,b.road.length);assert.equal(e.hp,hp)}
    e.progress=b.road.length/2;
    b.step();
    assert.equal(e.zhaoLift,undefined);assert.equal(e.hp,hp);assert(e.progress>b.road.length/2);
    assert(!b.feedback.some(e=>e.type==='zhaoFall'));
});

test('a staffed tower actually shoots a lifted target and the height follows the attack clock',()=>{
    const {zhaoLiftPose}=read('view/ZhaoVisuals');
    const s=createGame(31);
    applyCommand(s,{type:'NIGHT'});s.wave.entries=[];
    const b=new BattleSimulation(s),until=tick(1.2);
    const e={seq:1,kind:'enemy_raider',appearanceSeed:1,progress:b.road.pads[0].y-b.road.pointAt(0).y,
        speed:22,hp:500,maxHp:500,born:0,slow:0,slowTicks:0,summoned:0,walkDistance:0,
        roadVersion:s.night.roadVersion,roadLane:0,zhaoLift:{uppercut:true,start:0,until,damage:0}};
    b.enemies=[e];b.step();
    assert(b.feedback.some(h=>h.type==='shot' && h.target===1));assert(e.hp<500);
    const layout={battlePerspective:true,worldY:y=>y},pose=t=>zhaoLiftPose(e,t,layout);
    assert.equal(pose(0).lift,0);assert.equal(pose(until).lift,0);
    assert(pose(until/2).lift>110 && pose(until/2).ceiling.space>0);
    e.kind=BOSS_ROTATION[0];assert(pose(until/2).lift<70);
});
