const { test } = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const build = process.env.DAIDAI_TEST_BUILD;
const { VillagerMotion } = require(path.join(build, 'view/VillagerMotion.js'));
const { VillageNavigation, VILLAGE_STOPS } = require(path.join(build, 'view/VillageScene.js'));
const { createGame } = require(path.join(build, 'game/VillageRules.js'));

function advance(motion, seconds) {
    for (let tick = 0; tick < Math.ceil(seconds / .05); tick++) motion.update(.05);
}
test('overnight tower guards leave their machines, then walk back through the gate during DAWN', () => {
    const state=createGame(8),motion=new VillagerMotion();
    motion.sync(state,state.towers); advance(motion,50);
    const guard=state.people.at(-1);
    state.towers[0].operator=guard.id; state.phase='NIGHT'; motion.sync(state,state.towers);
    assert(!motion.get(guard.id).insideFactory); advance(motion,42);
    const night={...motion.get(guard.id)};assert(night.insideTower);
    state.phase='DAWN'; motion.sync(state,state.towers);
    const start=motion.get(guard.id);
    assert.deepEqual([start.x,start.y],[night.x,night.y]);
    assert(!start.walking && start.insideTower && !start.insideFactory);
    let opened=false;
    for(let i=0;i<1200;i++){
        if(i===12){state.phase='DAY';motion.sync(state,state.towers);}
        motion.update(.05);opened ||= motion.crossingGate(830);
    }
    assert(opened); assert(motion.get(guard.id).walkDistance > night.walkDistance);
});
test('retired machine, fabric and sewing parts stay out of the shipped atlas and animations', () => {
    const recipe = require('../../../res/source/asset_recipe.json');
    const atlas = require('../../../res/atlases/frames.json').frames;
    assert(!recipe.animations.animations.some(clip => /_sewing$|^motion_factory_cloth$/.test(clip.id)));
    assert(!Object.keys(atlas).some(id => /^sew_|^motion_factory_cloth_/.test(id)));
    assert(atlas.icon_coin && atlas.motion_factory_body);
});
