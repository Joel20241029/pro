const {test}=require('node:test'),assert=require('node:assert/strict'),path=require('node:path');
const {WalkAnimation,heroWalkTravel,heroWheelFrame}=require(path.join(process.env.DAIDAI_TEST_BUILD,'view/WalkAnimation.js'));
const {HeroStroll}=require(path.join(process.env.DAIDAI_TEST_BUILD,'view/HeroStroll.js'));
const {walkDirection}=require(path.join(process.env.DAIDAI_TEST_BUILD,'view/WalkDirection.js'));
const {PATROL_SPIN_ACTOR_FRAME}=require(path.join(process.env.DAIDAI_TEST_BUILD,'config/PatrolConfig.js'));
const {RESOURCE_CONTRACT}=require(path.join(process.env.DAIDAI_TEST_BUILD,'config/ResourceManifest.js'));
const {RULE,NIGHT_PACE}=require(path.join(process.env.DAIDAI_TEST_BUILD,'config/RuleConfig.js'));
const {HERO_WALK_CYCLE_DISTANCE,WORLD_ART}=require(path.join(process.env.DAIDAI_TEST_BUILD,'view/config/WorldArtConfig.js'));
const recipe=require('../../../res/source/asset_recipe.json');
const clips=new Map(recipe.animations.animations.map(c=>[c.id,c]));
const art={animation:id=>clips.get(id)};
test('only hero walks supply full frames plus a separate rest pose',()=>{
 const walks=recipe.animations.animations.filter(c=>c.category==='characters'&&c.id.includes('_walk'));
 assert.equal(walks.length,54); assert(walks.every(c=>c.id.startsWith('hero_')));
 assert.deepEqual(recipe.animations.walkDirections.hero_erjie.LEFT, { clip:"hero_erjie_right_walk", mirror:true });
 assert.deepEqual(recipe.animations.walkDirections.hero_sibeier.LEFT, { clip:'hero_sibeier_right_walk', mirror:true });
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
 const down=clips.get('hero_zhizhuo_down_walk'),left=clips.get('hero_zhizhuo_right_walk');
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
 walk.reset();
 assert.equal(draw(200,50,left,'LEFT'),left.frameIds[0]);
});
test('heroes share one six-frame cycle independent of heading, width or waypoint bends',()=>{
 const walker=new WalkAnimation(art),space={};
 const headings=['down','right','up','left'];
 for(const [id,cycleDistance] of [['zhizhuo',42],['handa',40]]){
  const clipFor=direction=>'hero_'+id+'_'+(direction==='left'?'right':direction)+'_walk';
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
test('all hero walk clips take two steps in 42 map units at any clock speed, including copies and Telang',()=>{
 const period=WORLD_ART.villageActor.walkCycleSeconds;
 assert.equal(period,1);
 assert.equal(HERO_WALK_CYCLE_DISTANCE,42);
 const {HERO}=require(path.join(process.env.DAIDAI_TEST_BUILD,'config/HeroConfig.js'));
 const step=HERO.steadyMovement.walk*RULE.step;
 assert.equal(step/RULE.step*NIGHT_PACE.movementBasis,100.8);
 const space={};
 for(const clip of clips.values()){
  if(!clip.id.startsWith('hero_') || !clip.id.endsWith('_walk')) continue;
  const directions=clip.id.endsWith('_right_walk')?['RIGHT','LEFT']:[clip.id.endsWith('_up_walk')?'UP':'DOWN'];
  for(const direction of directions) for(const rate of [1,2,3]){
   const walk=new WalkAnimation(art,period), actor={walkDistance:0}, count=clip.frameIds.length;
   for(let i=0;i<=100;i++){
    if(i)actor.walkDistance+=step;
    const pose={x:i,y:0,direction,walking:true,travel:heroWalkTravel(actor)};
    const draw=()=>walk.frameAt('hero',pose,clip.id,84,space,i*RULE.step*rate);
    const expected=clip.frameIds[Math.round((.25+i/20)*count+1e-10)%count];
    assert.equal(draw(),expected,clip.id+' step '+i);
    pose.x+=300; // 传送或投影变化不能额外换脚。
    assert.equal(draw(),expected,clip.id+' redraw');
   }
  }
 }
});
test('wheel cycles use the same distance as two hero steps, including a stop and a wrap',()=>{
 let distance=0;
 for(let i=0;i<=100;i++,distance+=2.1)assert.equal(heroWheelFrame(distance,4),Math.floor(i/5)%4);
 assert.deepEqual([0,10.49,10.5,21,31.5,31.5,42].map(d=>heroWheelFrame(d,4)),[0,0,1,2,3,3,0]);
});
test('hero stopping uses the same passing foot throughout the settle window',()=>{
 const walker=new WalkAnimation(art),space={},clip=clips.get('hero_zhizhuo_down_walk');
 const draw=(distance,walking,clock)=>walker.frameAt('hero',{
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
 const id='hero_ernan_right_walk',c=clips.get(id),width=84,stride=c.stridePixels/c.canvas.w*width;
 for(const speed of [1,2,3]){
  const walk=new WalkAnimation(art),pose={x:220,y:175,direction:'LEFT',walking:true},space={};
  walk.frameAt('test',pose,id,width,space);
  for(let i=0;i<24/speed;i++){pose.x-=stride*.76/24*speed;walk.frameAt('test',pose,id,width,space);}
  assert.equal(walk.frameAt('test',pose,id,width,space),c.frameIds[Math.round(.76*c.frameIds.length)%c.frameIds.length]);
 }
});
test('only the patrol spin keeps a rear pose, rolling balls use their own sprites',()=>{
 assert.equal(PATROL_SPIN_ACTOR_FRAME,'hd_elite_male_up_idle');
 assert(RESOURCE_CONTRACT.village.frames.includes(PATROL_SPIN_ACTOR_FRAME));
 assert(RESOURCE_CONTRACT.village.frames.includes('fx_dung_roll_0'));
 for(const id of ['fx_dung_roll_1','fx_dung_roll_2','fx_dung_roll_3','fx_dung_burst']) assert(RESOURCE_CONTRACT.night.frames.includes(id),id);
 for(const stage of Object.values(RESOURCE_CONTRACT)) assert(!stage.clips.some(id=>/^(villager_|patrol_walk)/.test(id)));
 assert(!recipe.animations.walkDirections.blue && !recipe.animations.walkDirections.red);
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
test("Walking faces the actual travel axis, keeps hysteresis at the diagonal boundary and holds at rest", () => {
    for (const previous of ["UP", "DOWN", "LEFT", "RIGHT"]) {
        assert.equal(walkDirection(0, -4, previous), "UP"); assert.equal(walkDirection(0, 4, previous), "DOWN");
        assert.equal(walkDirection(-4, 0, previous), "LEFT"); assert.equal(walkDirection(4, 0, previous), "RIGHT");
        assert.equal(walkDirection(0, 0, previous), previous);
    }
    assert.equal(walkDirection(10, -10, "RIGHT"), "RIGHT");
    assert.equal(walkDirection(-10, -10, "UP"), "UP");
    assert.equal(walkDirection(-10, 10, "DOWN"), "DOWN");
    assert.equal(walkDirection(10, 10, "DOWN"), "DOWN");
    assert.equal(walkDirection(10, -11, "RIGHT"), "RIGHT");
    assert.equal(walkDirection(10, -13, "RIGHT"), "UP");
    assert.equal(walkDirection(11, -10, "UP"), "UP");
    assert.equal(walkDirection(13, -10, "UP"), "RIGHT");
});

test('village paths spend the remaining frame distance after each corner',()=>{
 const w=new HeroStroll([{x:0,y:0},{x:100,y:100}]),space={worldY:y=>y};
 const nav={route:()=>[{x:1,y:0},{x:1,y:2},{x:100,y:2}]};
 w.advance(3,space,nav);
 w.advance(.1,space,nav);
 assert(Math.abs(w.walkDistance-4.2)<1e-8);
 assert(Math.abs(w.position(space).x-2.2)<1e-8);
 assert.equal(w.position(space).y,2);
 assert.equal(heroWalkTravel(null,w).distance,w.walkDistance);
});
test('step interpolation keeps the same stride at 30/60/120 Hz and leaves teleports untouched',()=>{
 const {HeroWalkStep,displayedHeroFoot}=require(path.join(process.env.DAIDAI_TEST_BUILD,'game/HeroWalkStep.js'));
 for (const fps of [30,60,120])for(const multiplier of [1,1.2,1.4,2]){
   const clock=new HeroWalkStep(), actor={position:{x:0,y:0},walkDistance:0};
   const b={erjie:actor},speed=42*NIGHT_PACE.normal*multiplier,dt=RULE.step/NIGHT_PACE.normal;
   let time=0;
   for(let i=0;i<fps*3;i++){
      time+=1/fps;
      while(time+1e-10>=dt){
       clock.capture(b);actor.position.x+=speed*dt;actor.walkDistance+=speed*dt;time-=dt;
      }
      clock.phase=Math.max(0,time/dt);
      const want=speed*Math.max(0,(i+1)/fps-dt);
      assert(Math.abs(displayedHeroFoot(actor.position).x-want)<1e-7);
      assert(Math.abs(heroWalkTravel(actor).distance-want)<1e-7);
   }
   clock.capture(b);actor.position.y+=500;
   assert.deepEqual(displayedHeroFoot(actor.position),actor.position);
 }
});
