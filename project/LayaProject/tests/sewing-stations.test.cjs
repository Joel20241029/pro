const { test } = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const build = process.env.DAIDAI_TEST_BUILD;
const { VillagerMotion } = require(path.join(build, 'view/VillagerMotion.js'));
const { createGame } = require(path.join(build, 'game/VillageRules.js'));

function advance(motion, seconds) {
    for (let tick = 0; tick < Math.ceil(seconds / .05); tick++) motion.update(.05);
}
test('a factory worker assigned to night watch goes from tower to village without a gate walk', () => {
    const state=createGame(8),motion=new VillagerMotion();
    motion.sync(state,state.towers); advance(motion,50);
    const guard=state.people.find(person => person.job === 'SEWING');
    state.towers[0].operator=guard.id; state.phase='NIGHT'; motion.sync(state,state.towers);
    const night={...motion.get(guard.id)};
    assert(night.insideTower && !night.insideFactory && !night.walking);
    assert(!motion.crossingGate(830));
    state.phase='DAWN'; motion.sync(state,state.towers);
    const start=motion.get(guard.id);
    assert(start.y > 830 && !start.walking && !start.insideTower && !start.insideFactory);
    assert.equal(start.walkDistance, night.walkDistance);
    assert(!motion.crossingGate(830));
    state.phase='DAY'; motion.sync(state,state.towers);
    let resumedWork = false;
    for(let i=0;i<800;i++) {
        motion.update(.05);
        resumedWork ||= motion.get(guard.id).insideFactory;
    }
    assert(resumedWork);
});
test('retired machine, fabric and sewing parts stay out of the shipped atlas and animations', () => {
    const recipe = require('../../../res/source/asset_recipe.json');
    const atlas = require('../../../res/atlases/frames.json').frames;
    assert(!recipe.animations.animations.some(clip => /_sewing$|^motion_factory_cloth$/.test(clip.id)));
    assert(!Object.keys(atlas).some(id => /^sew_|^motion_factory_cloth_/.test(id)));
    assert(atlas.icon_coin && atlas.motion_factory_body);
});
