const {test}=require('node:test'),assert=require('node:assert/strict'),path=require('node:path');
const {WalkAnimation}=require(path.join(process.env.DAIDAI_TEST_BUILD,'view/WalkAnimation.js'));
const {HeroStroll}=require(path.join(process.env.DAIDAI_TEST_BUILD,'view/HeroStroll.js'));
const {VillagerMotion}=require(path.join(process.env.DAIDAI_TEST_BUILD,'view/VillagerMotion.js'));
const {applyCommand,createGame,finishNight}=require(path.join(process.env.DAIDAI_TEST_BUILD,'game/VillageRules.js'));
const {villagerModel}=require(path.join(process.env.DAIDAI_TEST_BUILD,'view/VillagerAppearance.js'));
const {SaveStore}=require(path.join(process.env.DAIDAI_TEST_BUILD,'storage/SaveStore.js'));
const {PATROL_ACTOR_FRAMES}=require(path.join(process.env.DAIDAI_TEST_BUILD,'config/PatrolConfig.js'));
const {RESOURCE_CONTRACT}=require(path.join(process.env.DAIDAI_TEST_BUILD,'config/ResourceManifest.js'));
const {NIGHT_PACE}=require(path.join(process.env.DAIDAI_TEST_BUILD,'config/RuleConfig.js'));
const {HERO_NIGHT_WALK_CYCLE_DISTANCE,WORLD_ART}=require(path.join(process.env.DAIDAI_TEST_BUILD,'view/config/WorldArtConfig.js'));
const recipe=require('../../../res/source/asset_recipe.json');
const clips=new Map(recipe.animations.animations.map(c=>[c.id,c]));
const art={animation:id=>clips.get(id)};
test('every village and hero walk supplies distinct full frames plus a separate rest pose',()=>{
 const walks=recipe.animations.animations.filter(c=>c.category==='characters'&&c.id.includes('_walk'));
 assert.equal(walks.length,56);
 assert.deepEqual(recipe.animations.walkDirections.hero_caodazhuang.LEFT, { clip:'hero_caodazhuang_right_walk', mirror:true });
 assert(walks.some(c=>c.id==='hero_zhaiyi_right_walk'));
 for (const stage of Object.values(RESOURCE_CONTRACT)) {
  assert(![...stage.frames,...stage.clips].some(id=>/^hero_.+_left(?:_|$)/.test(id)));
 }
 assert.deepEqual(recipe.animations.walkDirections.hero_ernan.LEFT, { clip:'hero_ernan_right_walk', mirror:true });
  assert.deepEqual(recipe.animations.walkDirections.hero_longlong.LEFT, { clip:'hero_longlong_right_walk', mirror:true });
  assert.deepEqual(recipe.animations.walkDirections.hero_mengzhaoyi.LEFT, { clip:'hero_mengzhaoyi_right_walk', mirror:true });
  assert.deepEqual(recipe.animations.walkDirections.hero_handa.LEFT, { clip:'hero_handa_right_walk', mirror:true });
 for(const c of walks){
  assert.equal(c.frameCount,6,c.id);
  assert.equal(c.frameIds.length/c.fps,c.id.startsWith("hero_telang_") ? .54 : 1);assert(!c.frameIds.includes(c.restFrame));assert(c.stridePixels>0);
  const frames=c.frameIds.map(id=>recipe.assets.find(a=>a.id===id));
  const uniqueFrames=new Set(c.frameIds).size;
  assert.equal(uniqueFrames,c.frameCount,c.id);
  // 直接导入的整帧登记源散帧指纹，经过转换的帧登记输出指纹。
  assert.equal(new Set(frames.map(a=>a.provenance.outputHash ?? a.provenance.sourceHash)).size,uniqueFrames,c.id);
  assert(frames.every(a=>a.width===c.canvas.w && a.pivot.y===frames[0].pivot.y));
 }
});
test('all actor gait cycles follow travelled distance across frame boundaries and wrap',()=>{
 for (const c of [...clips.values()].filter(clip=>clip.category==='characters'&&clip.id.includes('_walk'))) {
  const id=c.id;
  const direction=(/_(up|down|left|right)(?:_walk)?$/.exec(id)?.[1]??'up').toUpperCase();
  const width=84,stride=c.stridePixels/c.canvas.w*width,walk=new WalkAnimation(art),space={};
  const vertical=direction==='UP'||direction==='DOWN',sign=direction==='UP'||direction==='LEFT'?-1:1;
  const count=c.frameIds.length, samples=count*64;
  for(let i=0;i<=samples*2;i++){
   // Avoid exact 0.5 ties so floating-point rounding of cumulative distance cannot pick either neighbor.
   const phase=(i+(i===0?0:.01))/samples,axis=92+sign*phase*stride;
   const pose={direction,walking:true,x:vertical?230:axis,y:vertical?axis:230};
   const frame=walk.frameAt('test',pose,id,width,space);
   assert.equal(frame,c.frameIds[Math.round(phase*count)%count],id);
  }
 }
});
test('turning, stopping, resizing and walking backwards preserve the anatomical step',()=>{
 const width=84,space={},walk=new WalkAnimation(art);
 const down=clips.get('villager_blue_walk_down'),left=clips.get('villager_blue_walk_left');
 const stride=c=>c.stridePixels/c.canvas.w*width;
 const poseAt=(c,phase)=>c.frameIds[Math.round(phase*c.frameIds.length)%c.frameIds.length];
 const draw=(x,y,c,direction,walking=true,layout=space,displayWidth=width)=>
  walk.frameAt('test',{x,y,direction,walking},c.id,displayWidth,layout);
 const phase=.26,turnedAt=100+stride(down)*phase;
 assert.equal(draw(80,100,down,'DOWN'),down.frameIds[0]);
 assert.equal(draw(80,turnedAt,down,'DOWN'),poseAt(down,phase));
 assert.equal(draw(80,turnedAt,left,'LEFT'),poseAt(left,phase));
 assert.equal(draw(80,turnedAt,left,'LEFT',false),left.restFrame);
 assert.equal(draw(82,100,left,'LEFT'),poseAt(left,phase));
 const resized={};
 assert.equal(draw(200,50,left,'LEFT',true,resized,width*1.25),poseAt(left,phase));
 const step=1/left.frameIds.length;
 assert.equal(draw(200+stride(left)*1.25*step,50,left,'LEFT',true,resized,width*1.25),poseAt(left,phase-step));
 walk.retain(new Set());
 assert.equal(draw(200,50,left,'LEFT'),left.frameIds[0]);
});
test('village actors share one six-frame cycle independent of heading, width or waypoint bends',()=>{
 const walker=new WalkAnimation(art),space={};
 const headings=['down','right','up','left'];
 for(const [id,cycleDistance] of [['blue',40],['red',40],['zhizhuo',42]]){
  const clipFor=direction=>id==='zhizhuo' ? 'hero_zhizhuo_'+(direction==='left'?'right':direction)+'_walk'
   : 'villager_'+id+'_walk_'+direction;
  for(let i=0;i<=6;i++){
   const direction=headings[i%headings.length], clip=clips.get(clipFor(direction));
   const pose={x:220+i*2,y:900+i*3,direction:direction.toUpperCase(),walking:true,
    travel:{distance:i/6*cycleDistance,cycleDistance}};
   assert.equal(walker.frameAt(id,pose,clip.id,i%2?113:150,space),clip.frameIds[i%6],id+direction);
  }
 }
});
test('a stroll completes its final partial step and relocates on screen resize',()=>{
 const walker=new HeroStroll([{x:100,y:200},{x:113,y:200}]);
 const base={worldY:y=>y,referenceY:y=>y};
 const shifted={worldY:y=>y+100,referenceY:y=>y-100};
 const navigation={route:(_from,to)=>[to],relocate:p=>p};
 walker.advance(3,base,navigation);
 walker.advance(.2,base,navigation);
 walker.advance(.2,base,navigation);
 assert.deepEqual(walker.position(base),{x:113,y:200});
 assert.equal(walker.walking,false);
 walker.relayout(base,shifted,navigation);
 assert.deepEqual(walker.position(shifted),{x:113,y:300});
});
test('distance-driven night walkers retain their own cadence across two cycles and a pause',()=>{
 const period=WORLD_ART.villageActor.walkCycleSeconds;
 for(const prefix of ['longlong','telang']) for(const dir of ['down','up','right','left']){
  const clip=clips.get('hero_'+prefix+'_'+(dir==='left'?'right':dir)+'_walk');
  const seconds=prefix==='telang' ? .54 : period/NIGHT_PACE.presentationRate;
  const stride=HERO_NIGHT_WALK_CYCLE_DISTANCE*seconds*NIGHT_PACE.presentationRate/period;
  const clockWalk=new WalkAnimation(art,seconds*NIGHT_PACE.presentationRate),distanceWalk=new WalkAnimation(art),space={};
  for(let i=0;i<=96;i++){
   const elapsed=(i+Number(i>0)*.01)/48*seconds;
   const distance=elapsed*NIGHT_PACE.presentationRate/period*HERO_NIGHT_WALK_CYCLE_DISTANCE;
   const pose={x:0,y:0,direction:dir.toUpperCase(),walking:true};
   const render=()=>distanceWalk.frameAt(prefix,{...pose,travel:{distance,cycleDistance:stride}},clip.id,84,space,elapsed*NIGHT_PACE.presentationRate);
   const expected=clockWalk.frameAt('clock',pose,clip.id,84,space,elapsed*NIGHT_PACE.presentationRate);
   assert.equal(render(),expected,clip.id);
   assert.equal(render(),expected,clip.id+' pause');
  }
 }
});
test('an old one-win baby still uses the cradle and becomes an adult in place after the second win',()=>{
 const initial=createGame(3);
 applyCommand(initial,{type:'BIRTH',family:initial.families[0].id});
 const id=initial.people.at(-1).id;
 const win=state=>{
  applyCommand(state,{type:'NIGHT'});
  finishNight(state,state.gate,state.towers.map(tower=>tower.operator));
  while(state.choices.length) applyCommand(state,{type:'CHOOSE',value:'decline'});
  applyCommand(state,{type:'FINALIZE'});
 };
 assert.equal(villagerModel(initial.people.at(-1)),'baby');
 win(initial);
 const bytes=new Map(),port={read:key=>bytes.get(key)??null,write:(key,value)=>void bytes.set(key,value)};
 const writer=new SaveStore(port);
 writer.inspect();writer.prepare(initial);writer.commit();
 const loaded=new SaveStore(port).inspect();
 assert.equal(loaded.kind,'ready');
 const state=loaded.state,person=()=>state.people.find(person=>person.id===id);
 assert.deepEqual([person().adult,person().growth,villagerModel(person())],[false,1,'baby']);
 const motion=new VillagerMotion();motion.sync(state,state.towers);
 applyCommand(state,{type:'NIGHT'});
 motion.sync(state,state.towers);
 const {x,y}=motion.get(id);
 for(let i=0;i<50;i++) motion.update(.1);
 assert.deepEqual([motion.get(id).x,motion.get(id).y,motion.get(id).clip],[x,y,'villager_baby_idle']);
 finishNight(state,state.gate,state.towers.map(tower=>tower.operator));
 motion.sync(state,state.towers);
 assert.deepEqual([person().adult,person().growth],[true,2]);
 assert.deepEqual([motion.get(id).x,motion.get(id).y],[x,y]);
 assert.match(motion.get(id).clip,/_walk$/);
});
test('village stopping uses the same passing foot throughout the settle window',()=>{
 const walker=new WalkAnimation(art),space={},clip=clips.get('villager_blue_walk_down');
 const draw=(distance,walking,clock)=>walker.frameAt('resident',{
  x:300,y:850,direction:'DOWN',walking,travel:{distance,cycleDistance:40}
 },clip.id,113,space,clock);
 draw(0,false,0);
 draw(0,true,.01);
 draw(9.6,true,.25);
 assert.equal(draw(10.4,false,.27),clip.frameIds[5]);
 assert.equal(draw(10.4,false,.32),clip.frameIds[5]);
 assert.equal(draw(10.4,false,.4),clip.restFrame);
});
test('1x/2x/3x movement advances the same phase for the same total travel, without another time multiplier',()=>{
 const id='villager_red_walk_left',c=clips.get(id),width=84,stride=c.stridePixels/c.canvas.w*width;
 for(const speed of [1,2,3]){
  const walk=new WalkAnimation(art),pose={x:220,y:175,direction:'LEFT',walking:true},space={};
  walk.frameAt('test',pose,id,width,space);
  for(let i=0;i<24/speed;i++){pose.x-=stride*.76/24*speed;walk.frameAt('test',pose,id,width,space);}
  assert.equal(walk.frameAt('test',pose,id,width,space),c.frameIds[Math.round(.76*c.frameIds.length)%c.frameIds.length]);
 }
});
test('patrol actors reuse the village idle frames and do not ship dedicated character art',()=>{
 assert.deepEqual(PATROL_ACTOR_FRAMES,['hd_red_down_idle','hd_blue_down_idle']);
 assert(RESOURCE_CONTRACT.village.frames.every(id=>!id.startsWith('patrol_walk')));
 assert(RESOURCE_CONTRACT.village.clips.every(id=>!id.startsWith('patrol_walk')));
 for(const id of PATROL_ACTOR_FRAMES) {
  assert(RESOURCE_CONTRACT.village.frames.includes(id),id);
  assert(id.startsWith('hd_')&&id.endsWith('_down_idle'),id);
 }
});
test('hero gait takes one visual second at any speed or heading and holds through pause and rest',()=>{
 for(const role of ['zhizhuo','songlei','delivery','ernan','zhaiyi']) {
  const walker=new WalkAnimation(art,1),space={},width=153;
  const right=clips.get('hero_'+role+'_right_walk');
  const down=clips.get('hero_'+role+'_down_walk');
  const draw=(clip,direction,x,y,walking,clock)=>walker.frameAt(role,{x,y,direction,walking},clip.id,width,space,clock);
  const frame=(clip,phase)=>clip.frameIds[Math.round(phase*clip.frameCount)%clip.frameCount];
  assert.equal(draw(right,'RIGHT',0,0,true,1),frame(right,.25));
  assert.equal(draw(right,'RIGHT',100,0,true,1.25),frame(right,.5));
  assert.equal(draw(down,'DOWN',100,2,true,1.5),frame(down,.75));
  assert.equal(draw(down,'DOWN',100,58,true,1.5),frame(down,.75));
  assert.equal(draw(down,'DOWN',100,59,true,2),frame(down,.25));
  assert.equal(draw(down,'DOWN',100,59,false,2.05),frame(down,.25));
  assert.equal(draw(down,'DOWN',100,59,false,2.2),down.restFrame);
 }
});
test('motion distance counts each route segment, stays frozen when paused, and never changes game data',()=>{
 const s=createGame(17),motion=new VillagerMotion();
 s.people.slice(0,4).forEach(p=>p.job='WAITING'); motion.sync(s,s.towers);
 const before=JSON.stringify(s), people=motion.visiblePeople;
 let moving=0,stopped=0;
 for(let i=0;i<1000;i++){
  const old=people.map(p=>({...motion.get(p.id)}));if(motion.update(.05))motion.sync(s,s.towers);
  people.forEach((p,j)=>{const a=old[j],b=motion.get(p.id),delta=b.walkDistance-a.walkDistance;
   assert(delta>=0);assert(delta+1e-7>=Math.hypot(a.x-b.x,a.y-b.y));
   if(delta>0)moving++;else stopped++;
  });
 }
 const saved=people.map(p=>motion.get(p.id).walkDistance);motion.update(0);motion.sync(s,s.towers);
 assert.deepEqual(people.map(p=>motion.get(p.id).walkDistance),saved);assert(moving&&stopped);assert.equal(JSON.stringify(s),before);
});
