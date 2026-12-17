const shadowTexture = require('./shadow-texture.cjs');
const {test}=require('node:test'),assert=require('node:assert/strict'),path=require('node:path');
const built=process.env.DAIDAI_TEST_BUILD;
assert(built,'DAIDAI_TEST_BUILD must point to compiled src');
const {EnemyVisuals,enemyImpactLift}=require(path.join(built,'view/EnemyVisuals.js'));
const {ENEMY_LOOKS}=require(path.join(built,'view/config/EnemyVisualConfig.js'));
const {FEEDBACK,SHARED_HIT}=require(path.join(built,'view/config/FeedbackConfig.js'));
const definitions=require('../../../res/native/enemies.json').definitions;
const frames=require('../../../res/atlases/frames.json').frames;
class Sprite {
 constructor(){this.calls=[];this.children=[];this.graphics={clear:()=>this.calls.length=0,drawImage:(...args)=>this.calls.push(args),drawTexture:(...args)=>this.calls.push(args),drawTriangles:(...args)=>{this.calls.push(args);return args;},drawCircle(){},drawCurves(){},drawPoly(){},drawRoundRect(){},drawLines:(...args)=>this.calls.push(args)};}
 addChild(child){this.children.push(child);return child;}
 addChildAt(child,i){this.children.splice(i,0,child);return child;}
 getChildIndex(child){return this.children.indexOf(child);}
 toParentPoint(p){
  const a=this.rotation*Math.PI/180,x=p.x-this.pivotX,y=p.y-this.pivotY;
  return p.setTo(this.x+x*Math.cos(a)-y*Math.sin(a),this.y+x*Math.sin(a)+y*Math.cos(a));
 }
 scale(x,y){this.scaleX=x;this.scaleY=y;return this;}
 size(w,h){this.width=w;this.height=h;return this;}
 pivot(x,y){this.pivotX=x;this.pivotY=y;return this;}
 pos(x,y){this.x=x;this.y=y;return this;}
}
global.Laya={Sprite,Point:class{setTo(x,y){this.x=x;this.y=y;return this;}}};
function fixture(get=id=>id){
 const node=new Sprite(),art={enemyLayouts:definitions,get(id){const t=get(id);return typeof t==="string"?shadowTexture(t):t;},contentBounds:id=>{
  const f=frames[id];return f.rotated?{...f,rect:{...f.rect,w:f.rect.h,h:f.rect.w}}:f;
 },
  frameId:(id,age)=>`${id}_${1+Math.floor(age*FEEDBACK.impact.fps)}`,
  applyFrame:(sprite,id,size)=>{sprite.texture=id;sprite.size(size,size);}};
 const visual=new EnemyVisuals(node,art);
 return {node,art,visual,
  get casts(){return node.calls.filter(c=>c[8]==='#251b13')},
  get calls(){return [...node.calls.filter(c=>c[8]!=='#251b13'),...node.children[0].calls].map(([t,...a])=>[t.id??t,...a]);}};
}
test('all enemy walking poses render their original colors and size for every appearance seed',()=>{
 const f=fixture();let samples=0;
 for(const [kind,look] of Object.entries(ENEMY_LOOKS)){
  const def=definitions[kind];
  for(const seed of [0,1,8,24,0xffffffff])for(let frame=0;frame<def.frames.length;frame++){
   const distance=(frame+.01)/def.frames.length*def.stride*look.size/def.canvas;
   f.visual.draw(kind,seed,distance,false);samples++;
   assert.deepEqual(f.calls.map(call=>call[0]),[def.frames[frame].body]);
   assert.equal(f.node.scaleX,look.size/def.canvas);
   assert.equal(f.node.pivotX,48);assert.equal(f.node.pivotY,def.foot.y);
   assert.equal(f.casts.length,1);
   assert.equal(f.calls[0][5],'#ffffff');
   assert.deepEqual(def.frames[frame].parts,{});
  }
 }
 assert.equal(samples,57*5);
});
test('saved boss kinds always draw the current art and use its hit anchor',()=>{
 const f=fixture();
 for(const [kind,art] of [['enemy_tuskking','enemy_tractor'],['enemy_shaman','enemy_floatface']]){
  assert.equal(definitions[kind],undefined);
  const def=definitions[art],death={scaleY:.75,alpha:.5};
  f.visual.draw(kind,0,0,false,false,death);
  assert.deepEqual(f.calls.map(call=>call[0]),[def.frames[0].body]);
  assert.equal(f.casts.length,1);
  assert.equal(f.node.alpha,death.alpha);
  assert.equal(enemyImpactLift(f.art,{kind,walkDistance:0}),enemyImpactLift(f.art,{kind,walkDistance:0},{art}));
 }
});
test('tower fluff uses the inclusive battle radius, the roof transform, and one node per affected tower',()=>{
 const {TowerDisruptEffects}=require(path.join(built,'view/TowerDisruptEffects.js'));
 const {enemyDisruptsTower}=require(path.join(built,'game/BattleSimulation.js'));
 const {enemyPoint}=require(path.join(built,'game/BattleRoad.js'));
 const {COMBAT}=require(path.join(built,'config/DefenseConfig.js'));
 const {CATTAIL_KIND}=require(path.join(built,'config/EnemyConfig.js'));
 const oldLaya=global.Laya;
 global.Laya={Sprite:class extends Sprite {
  constructor(){super();this.graphics.drawEllipse=()=>{};this.graphics.drawLine=()=>{};}
 },Point:class {setTo(x,y){this.x=x;this.y=y;return this;}}};
 try {
  const world=new Sprite(),effects=new TowerDisruptEffects(world);
  const cattail={kind:CATTAIL_KIND,seq:1,hp:10,progress:100,roadLane:0},a=enemyPoint(cattail);
  const boundary={x:a.x+COMBAT.disruptRange,y:a.y},outside={x:boundary.x+.01,y:a.y};
  const shaman={...cattail,kind:'enemy_shaman',seq:2},other={...cattail,seq:3};
  assert(enemyDisruptsTower(cattail,boundary));
  assert(!enemyDisruptsTower(cattail,outside));
  assert(enemyDisruptsTower(shaman,boundary));
  const tower={kind:'ARROW'};
  const battle={tick:10,outcome:null,road:{pads:[boundary,outside,boundary,boundary]},
   base:{towers:[tower,tower,{kind:null},tower]},enemies:[cattail,shaman,other],snailTauntAt:()=>undefined};
  const host={node:{y:200,visible:true},visual:{bodyRegion:()=>({
   node:{localToGlobal:p=>p.setTo(210-p.x*2,130+p.y*2)},bounds:{x:0,y:-10,width:30}
  })}};
  const towers=[host,host,host,{...host,node:{...host.node,visible:false}}];
  const draw=()=>effects.update(battle,towers);
  assert.deepEqual(draw().map(item=>item.id),['TowerDisrupt:0']);
  const cloud=world.children[0];
  assert.equal(cloud.x,180);
  assert(cloud.y<110&&cloud.scaleX>0);
  assert.equal(cloud.mouseEnabled,false);
  const pose=()=>cloud.children.map(seed=>[seed.x,seed.y,seed.alpha]);
  const paused=pose();draw();assert.deepEqual(pose(),paused);
  battle.tick++;draw();assert.notDeepEqual(pose(),paused);
  cattail.hp=0;assert.equal(draw().length,1);
  other.progress=1e5;assert.equal(draw().length,0);
  assert(!cloud.visible);
  other.progress=100;draw();assert(cloud.visible);
  battle.snailTauntAt=index=>index===0?{startTick:battle.tick-1}:undefined;
  assert.deepEqual(draw().map(item=>item.id),['TowerDisrupt:0','TowerTaunt:0']);
  const mark=world.children[1];
  assert(mark.visible && mark.x>cloud.x && !mark.mouseEnabled);
  battle.outcome='WIN';assert.equal(draw().length,0);assert(!cloud.visible);
  assert(!mark.visible);
 } finally {global.Laya=oldLaya;}
});
test('okra slow and the other head statuses share a centered row across mirror, expiry and sprite reuse',()=>{
 const {node,visual}=fixture(),kind='enemy_tuskking';
 const marks=()=>node.children.slice(1).filter(child=>child.visible);
 const center=child=>Math.round((child.x-node.pivotX)*node.scaleX*2)/2+0;
 for(const mirror of [false,true]){
  visual.draw(kind,0,0,mirror,false,undefined,0,0,true,true);
  assert.deepEqual(Object.fromEntries(marks().map(child=>[child.name,center(child)])),{MindLockMark:-31,OkraSlowMark:-3,DragonPoisonMark:28});
  const ice=marks().find(m=>m.name==='MindLockMark');
  assert.deepEqual([ice.texture,ice.pivotX,ice.pivotY],['icon_slow',12,12]);
  assert(marks().every(m=>m.y===ice.y));
  const okra = marks().find(child=>child.name==='OkraSlowMark');
  assert.equal(okra.texture,'fx_okra_slow_mark');
  assert(okra.scaleX*node.scaleX>0);
  visual.draw(kind,0,0,mirror,false,undefined,0,undefined,true,true);
  assert.deepEqual(Object.fromEntries(marks().map(child=>[child.name,center(child)])),{OkraSlowMark:-17,DragonPoisonMark:14});
  visual.draw(kind,0,0,mirror,false,undefined,0,undefined,true);
  assert.deepEqual(marks().map(child=>[child.name,center(child)]),[['DragonPoisonMark',0]]);
 }
 visual.draw('enemy_raider',0,0,false);
 assert.deepEqual(marks(),[]);
});
test('the vertical electrical strike fades independently of paralysis and other enemy indicators',()=>{
 const {node,visual}=fixture(),kind='enemy_raider';
 const draw=(age,mirror=false)=>visual.draw(kind,0,0,mirror,false,undefined,0,undefined,true,
     true,undefined,undefined,undefined,{paralyzed:true,age});
 draw(0);
 const bolt=node.children.find(child=>child.name==='ElectricBatonImpact');
 const centerline=bolt.calls.at(-1)[2];
 const axisSpan=parity=>{
  const axis=centerline.filter((_,i)=>i%2===parity);
  return Math.max(...axis)-Math.min(...axis);
 };
 assert(axisSpan(1)>axisSpan(0)*2);
 assert.equal(bolt.x,node.pivotX);
 assert(bolt.y<node.pivotY);
 draw(FEEDBACK.electricImpactSeconds-.02,true);
 assert(bolt.visible&&bolt.alpha>0&&bolt.alpha<1);
 draw(FEEDBACK.electricImpactSeconds,true);
 assert(!bolt.visible);
 for(const name of ['OkraSlowMark','DragonPoisonMark','ParalysisMark'])
     assert(node.children.find(child=>child.name===name).visible);
 visual.draw(kind,0,0,false);
 assert(node.children.slice(1).every(child=>!child.visible));
});
test('the slam spiral keeps a separate slot and disappears independently of other statuses',()=>{
 const {node,visual}=fixture(), step=FEEDBACK.enemyStatus.size+FEEDBACK.enemyStatus.gap;
 const draw=(mirror,stunned)=>visual.draw('enemy_raider',0,0,mirror,false,undefined,0,undefined,false,false,
  undefined,undefined,undefined,{paralyzed:true},true,{weakened:true},false,undefined,1,undefined,undefined,stunned);
 const names=['ParalysisMark','ErnanSpiceMark','ZhaiyiWeaknessMark','MaguochengStunMark'];
 for (const mirror of [false,true]){
  draw(mirror,true);
  const marks=names.map(name=>node.children.find(child=>child.name===name));
  assert(marks.every(mark=>mark?.visible && mark.scaleX*node.scaleX>0));
  const slots=marks.map(mark=>Math.round((mark.x-marks[0].x)*node.scaleX)+0);
  assert.deepEqual(slots,[0,step,0,step]);
  assert.deepEqual([marks[1].texture,marks[1].pivotX,marks[1].pivotY],['loot_chili',12,12]);
  assert.equal(Math.round((marks[2].y-marks[0].y)*node.scaleY),FEEDBACK.enemyStatus.rowStep);
  assert(marks.at(-1).calls.length>0);
  draw(mirror,false);
  assert(marks.slice(0,3).every(mark=>mark.visible && mark.y===marks[0].y));
  assert(!marks.at(-1).visible);
 }
});
test('every active combination keeps upright, centered, non-overlapping rows across depth, group pop and pool reuse',()=>{
 const {node,visual}=fixture(),eps=1e-6;
 for(const mirror of [false,true])for(const depth of [.65,1])for(let mask=255;mask>=0;mask--){
  const has=n=>!!(mask & 1<<n);
  visual.draw('enemy_raider',0,0,mirror,true,undefined,0,has(0)?0:undefined,has(1),has(2),
   undefined,undefined,undefined,{paralyzed:has(3)},has(4),{weakened:has(5)},false,undefined,depth,
   undefined,undefined,has(6),has(7) ? (mirror ? .09 : 1) : undefined);
  const marks=node.children.filter(m=>m.visible&&m.name.endsWith('Mark'));
  assert.equal(marks.length,mask.toString(2).split('1').length-1);
  assert.equal(new Set(marks.map(m=>m.name)).size,marks.length);
  // 入群动效会上浮，按相对最底一排的距离分组，避免绝对坐标跨过取整边界。
  const rows=new Map(),bottom=Math.max(...marks.map(m=>m.y));
  for(const m of marks){
   const size=m.width*m.scaleY*node.scaleY, x=(m.x-node.pivotX)*node.scaleX;
   assert(Math.abs(m.scaleX*node.scaleX-m.scaleY*node.scaleY)<eps);
   const row=Math.round((bottom-m.y)*node.scaleY/FEEDBACK.enemyStatus.rowStep);
   if(!rows.has(row))rows.set(row,[]);
   rows.get(row).push([x-size/2,x+size/2]);
  }
  assert.equal(rows.size,marks.length>3?2:marks.length?1:0);
  for(const row of rows.values()){
   row.sort((a,b)=>a[0]-b[0]);
   assert(Math.abs(row[0][0]+row.at(-1)[1])<eps);
   for(let i=1;i<row.length;i++)assert(row[i][0]-row[i-1][1]>=FEEDBACK.enemyStatus.gap-eps);
  }
 }
 assert.equal(node.children.filter(m=>m.name.endsWith('Mark')).length,8);
});
test('lone chili follows the projected head during lift, tilt and return without inheriting rotation',()=>{
 const {node,visual}=fixture();
 for(const mirror of [true,false]){
  const draw=air=>visual.draw('enemy_raider',0,0,mirror,false,undefined,0,undefined,false,false,
    undefined,air,undefined,undefined,true);
  draw();const mark=node.children.find(m=>m.name==='ErnanSpiceMark'),x=mark.x,y=mark.y;
  draw({lift:40,degrees:0,ceiling:{nominal:50,space:200}});
  assert(Math.abs((y-mark.y)*node.scaleY-40)<1e-6);
  draw({lift:40,degrees:45});
  const head=node.children[0].toParentPoint(new Laya.Point().setTo(x,y+FEEDBACK.enemyStatus.lift/node.scaleY));
  assert(Math.abs(mark.x-head.x)<1e-6 && Math.abs(mark.x-x)>1);
  assert(Math.abs((head.y-mark.y)*node.scaleY-FEEDBACK.enemyStatus.lift)<1e-6);
  assert(mark.scaleX*node.scaleX>0 && !mark.rotation);
  draw();assert.deepEqual([mark.x,mark.y],[x,y]);
 }
});
test('patrol uses arrow impact frames and keeps their size as the target moves, mirrors and flattens',()=>{
 const {node,visual}=fixture(),kind='enemy_raider';
 visual.draw(kind,0,0,false,true,undefined,4,undefined,false,true,0);
 const impact=node.children.find(child=>child.name==='PatrolImpact'), body=node.children[0];
 assert(impact.visible&&node.children.find(child=>child.name==='OkraSlowMark').visible);
 assert.equal(impact.texture,'fx_impact_arrow_3');assert.equal(impact.alpha,1);
 const offset=()=>(impact.y-node.pivotY)*node.scaleY;
 const height=offset();
 assert(height<0);assert.equal(impact.x,node.pivotX+body.x);
 visual.draw(kind,0,0,true,false,{scaleY:.22,alpha:1},0,undefined,false,false,.11);
 assert(Math.abs(offset()-height*.22)<1e-9);assert.equal(impact.texture,'fx_impact_arrow_3');
 const progress=.11/FEEDBACK.patrolHit.seconds;
 assert(Math.abs(node.scaleY*impact.scaleY*impact.width-SHARED_HIT.size*1.48*(1-.24*progress*progress))<1e-9);
 assert(impact.alpha>0&&impact.alpha<1);
 visual.draw(kind,0,0,true);
 assert(!impact.visible);assert.equal(node.children.filter(child=>child.name==='PatrolImpact').length,1);
});
test('boar body registration keeps ground position stable when a mirrored node is reused for a slime',()=>{
 const f=fixture(),kind='enemy_boar',def=definitions[kind],seed=8;
 const step=def.stride*ENEMY_LOOKS[kind].size/def.canvas/def.frames.length;
 f.visual.draw(kind,seed,0,false);const foot=f.casts[0].slice(1,3);
 assert.equal(f.calls.find(c=>c[0]===def.frames[0].body)[1],0);
 f.visual.draw(kind,seed,step+.001,false);
 assert.equal(f.calls.find(c=>c[0]===def.frames[1].body)[1],0);
 assert.deepEqual(f.casts[0].slice(1,3),foot);
 f.visual.draw(kind,seed,step+.001,true,true,undefined,FEEDBACK.hitShake.pixels);
 assert(f.node.scaleX<0);assert.equal(f.calls[0][5],FEEDBACK.flashColor);assert.deepEqual(f.casts[0].slice(1,3),foot);
 assert(Math.abs(f.node.children[0].x*f.node.scaleX-FEEDBACK.hitShake.pixels)<1e-9);
 f.visual.draw('enemy_raider',8,0,false);
 assert.deepEqual(f.calls.map(c=>c[0]),['enemy_slime_walk_00']);assert(f.node.scaleX>0);
 assert.equal(f.node.children[0].x,0);
});
test('giant slime keeps side dust but never stacks contact shadows',()=>{
 const f=fixture(),kind='enemy_raider',def=definitions[kind];
 const dust=[];
 f.node.graphics.drawEllipse=(...args)=>dust.push(args);
 const step=def.stride*ENEMY_LOOKS[kind].size/def.canvas/def.frames.length;
 f.visual.draw(kind,0,step*1.1,false,...Array(20).fill(undefined),{giant:true});
 assert.equal(f.casts.length,1);
 assert.deepEqual(f.calls.map(c=>c[0]),[def.frames[1].body]);
 assert.equal(dust.length,2);
 assert(dust[0][0]<def.foot.x && dust[1][0]>def.foot.x);
});
test('ground shadow and feet share the same transform across movement, scale and mirror',()=>{
 const f=fixture();let samples=0;
 for(const [kind,def]of Object.entries(definitions))for(const mirror of [false,true])for(let i=0;i<def.frames.length;i++){
  const step=def.stride*ENEMY_LOOKS[kind].size/def.canvas;
  f.visual.draw(kind,8,(i+.01)*step/def.frames.length,mirror);
  assert.equal(f.casts.length,1);
  const cast=f.casts[0];
  assert.equal(cast[0].id,def.frames[i].body);
  assert.equal(cast[1],def.foot.x);assert.equal(cast[2],def.foot.y);
  assert((cast[3][0]-cast[3][6])*f.node.scaleX>0);
  assert.equal(cast[1],f.node.pivotX);assert.equal(cast[2],f.node.pivotY);
  assert.deepEqual(f.calls.map(c=>c[0]),[def.frames[i].body]);samples++;
 }
 assert.equal(samples,57*2);
});

test('rotated slime frames use cached explicit UVs and retain hit flash', () => {
 const kind='enemy_raider', def=definitions[kind], frame=def.frames[4];
 const rotated={rotate:true,sourceWidth:100,sourceHeight:100,width:70,height:84,offsetX:12,offsetY:9,
  uv:new Float32Array([.8,.2,.8,.7,.4,.7,.4,.2])};
 const f=fixture(id=>id===frame.body?rotated:id);
 const seed=24, scale=ENEMY_LOOKS[kind].size/def.canvas;
 const distance=(4.1/def.frames.length)*def.stride*scale;
 f.visual.draw(kind,seed,distance,false);
 const calls=f.calls.filter(args=>args[0]===rotated);
 assert.equal(calls.length,1);
 const [body]=calls;
 assert.deepEqual(body.slice(1,3),[frame.x,frame.y]);
 const unit=def.canvas/rotated.sourceWidth;
 assert.deepEqual(body[3],new Float32Array([12*unit,9*unit,82*unit,9*unit,82*unit,93*unit,12*unit,93*unit]));
 assert.deepEqual(body[4],rotated.uv);
 assert.deepEqual(Array.from(body[5]),[0,1,2,0,2,3]);
 assert.equal(body[8],'#ffffff');
 f.visual.draw(kind,seed,distance,true,true);
 const flashed=f.calls.find(args=>args[0]===rotated);
 assert.equal(flashed[3],body[3]);
 assert.equal(flashed[4],body[4]);
 assert.equal(flashed[8],FEEDBACK.flashColor);
 assert(f.node.scaleX<0);
});
