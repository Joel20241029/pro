const { test } = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const build = process.env.DAIDAI_TEST_BUILD;
const { VillagerMotion } = require(path.join(build, 'view/VillagerMotion.js'));
const { createGame } = require(path.join(build, 'game/VillageRules.js'));

function advance(motion, seconds) {
    for (let tick = 0; tick < Math.ceil(seconds / .05); tick++) motion.update(.05);
}
test('a factory worker assigned to night watch returns indoors without appearing at dawn', () => {
    const state=createGame(8),motion=new VillagerMotion();
    motion.sync(state,state.towers); advance(motion,50);
    const guard=state.people.find(person => person.job === 'SEWING');
    state.towers[0].operator=guard.id; state.phase='NIGHT'; motion.sync(state,state.towers);
    const night={...motion.get(guard.id)};
    assert(night.insideTower && !night.insideFactory && !night.walking);
    assert(!motion.crossingGate(830));
    state.phase='DAWN'; motion.sync(state,state.towers);
    assert(!motion.visiblePeople.includes(guard));
    assert(!motion.crossingGate(830));
    state.phase='DAY'; motion.sync(state,state.towers);
    advance(motion,40);
    assert(!motion.visiblePeople.includes(guard));
});
test('retired machine, fabric and sewing parts stay out of the shipped atlas and animations', () => {
    const recipe = require('../../../res/source/asset_recipe.json');
    const atlas = require('../../../res/atlases/frames.json').frames;
    assert(!recipe.animations.animations.some(clip => /_sewing$|^motion_factory_cloth$/.test(clip.id)));
    assert(!Object.keys(atlas).some(id => /^sew_|^motion_factory_cloth_/.test(id)));
    assert(atlas.icon_coin && atlas.motion_factory_body);
});

test('day workers rotate through the factory and gate even at five adults without changing jobs, production or RNG', () => {
    const { VILLAGE_GATE, VILLAGE_STOPS } = require(path.join(build,'view/config/VillageSceneConfig.js'));
    for (const idle of [0, 2, 5, 6]) {
        const s=createGame(19), m=new VillagerMotion();
        s.people.forEach((p,i)=>p.job=i<idle?'WAITING':'SEWING');
        const original=JSON.stringify(s), outside=new Set(), returned=new Set(), active=new Set();
        m.sync(s,s.towers);
        for(let i=0;i<3000;i++){
            if(m.update(.05) || i%100===0) m.sync(s,s.towers);
            assert(m.visiblePeople.length<=5);
            const now=new Set();
            for(const p of m.visiblePeople){
                const pose=m.get(p.id);
                assert(m.navigation.walkable(pose));
                if(p.job==='SEWING' && !active.has(p.id)){
                    assert.equal(pose.x,VILLAGE_STOPS.factoryDoor[0].x);
                    assert.equal(pose.y,VILLAGE_STOPS.factoryDoor[0].y);
                }
                if(Math.abs(pose.y-VILLAGE_GATE.y)<1) {
                    assert(Math.abs(pose.x-VILLAGE_GATE.x)<4);
                    assert(m.crossingGate(VILLAGE_GATE.y));
                }
                if(pose.y < VILLAGE_GATE.y-60) outside.add(p.job);
                if(pose.y > VILLAGE_GATE.y+40 && outside.has(p.job)) returned.add(p.job);
                now.add(p.id);
            }
            active.clear();for(const id of now)active.add(id);
        }
        assert.deepEqual(outside,new Set(s.people.map(p=>p.job)));
        assert.deepEqual(returned,outside);
        assert.equal(JSON.stringify(s),original);
    }
});
test('an adult reassigned outside walks through the gate to work and night cancels walks',()=>{
    const s=createGame(24), m=new VillagerMotion();
    s.people.forEach(p=>p.job='WAITING'); m.sync(s,s.towers);
    let assigned;
    for(let i=0;i<1200;i++){
        if(m.update(.05))m.sync(s,s.towers);
        if(!assigned){
            assigned=m.visiblePeople.find(p=>m.get(p.id).y<740);
            if(assigned){
                assigned.job='SEWING';m.sync(s,s.towers);
                assert(m.get(assigned.id).walkingToWork);
            }
        }else if(!m.visiblePeople.includes(assigned))break;
    }
    assert(assigned&&!m.visiblePeople.includes(assigned));
    s.phase='NIGHT';m.sync(s,s.towers);
    advance(m,40);
    assert(!m.crossingGate(830));
    assert(m.visiblePeople.every(p=>m.get(p.id).insideTower||m.get(p.id).y>830));
});

test('a group leaving work has five distinct standing positions away from the village gate', () => {
    const { MOTION } = require(path.join(build,'view/config/VillageSceneConfig.js'));
    const state=createGame(43), motion=new VillagerMotion();
    state.people.forEach(p=>p.job='SEWING');
    motion.sync(state,state.towers);
    state.people.forEach(p=>p.job='WAITING');
    motion.sync(state,state.towers);
    const poses=motion.visiblePeople.map(p=>motion.get(p.id));
    assert.equal(poses.length,5);
    for(const [i,a] of poses.entries()) for(const b of poses.slice(i+1))
        assert(Math.hypot(a.x-b.x,a.y-b.y)>=MOTION.standingGap);
});
