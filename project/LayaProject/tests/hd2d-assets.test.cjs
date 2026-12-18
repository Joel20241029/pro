const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const recipe=require('../../../res/source/asset_recipe.json'),defs=require('../../../res/native/enemies.json').definitions;
const source=path.resolve(__dirname,'../../../res');
const {SHARED_HIT,TOWER_IMPACT,TOWER_HIT_DRAW_WIDTH}=require(path.join(process.env.DAIDAI_TEST_BUILD,'view/config/FeedbackConfig.js'));
const sha=file=>require('node:crypto').createHash('sha256').update(fs.readFileSync(path.join(source,file))).digest('hex');
test('village loads compact static portraits and collectible panel art from the approved source files',()=>{
 const {frames}=require('../../../res/atlases/frames.json');
 const manifest=require('../../../res/manifest.json');
 const images=recipe.assets.filter(a=>a.provenance.method==='staticPose'||a.mapping==='resident-panel');
 const panel=images.filter(a=>a.mapping==='resident-panel');
 const stills=images.filter(a=>a.provenance.method==='staticPose');
 assert.deepEqual(stills.map(a=>a.id).sort(),['hd_baby_idle_1','hd_blue_down_idle','hd_elder_chair','hd_elite_male_up_idle','hd_red_down_idle']);
 assert.equal(panel.length,11);
 for(const a of images){
  assert.equal(a.animation,null);
  assert.equal(sha(a.sourceSheet),a.provenance.sourceHash,a.id);
  const runtime=manifest.assets.find(item=>item.id===a.id);
  assert.equal(sha(a.path),runtime.sha256,a.id);
  assert.equal(runtime.atlasGroup,'characters');
  assert.deepEqual(frames[a.id].sourceSize,{w:a.width,h:a.height});
  if(a.provenance.method==='staticPose'){
   assert(fs.existsSync(path.join(source,a.provenance.authoringSheet)),a.id);
   if(!a.id.endsWith('_up_idle'))assert(Math.max(a.width,a.height)<=96,a.id);
  }
 }
 assert(!recipe.animations.animations.some(clip=>/^villager_/.test(clip.id)));
 const retired=/^(?:villager_|sew_|fx_quality_|fx_hearts$|portrait_hd_|hd_.*_work_|motion_factory_|yard_(?:factory|fan|vent|lamp|light)|icon_family$|icon_baby|ground_house_soil$)/;
 for(const id of [...recipe.assets.map(a=>a.id),...Object.keys(frames)]) assert(!retired.test(id),id);
 assert(frames.motion_house_body&&frames.icon_population&&frames.icon_heart&&frames.icon_coin);
 assert.equal(recipe.assets.find(a=>a.id==='icon_coin').sourceSheet,'source/rendered2d/production/ui/icons/icon_coin.png');
});
function sourceDigest(files){
 const {createHash}=require('node:crypto'),result=createHash('sha256');
 for(const name of [...files].sort()){
  result.update(name+'\0');
  result.update(createHash('sha256').update(fs.readFileSync(path.join(source,name))).digest());
 }
 return result.digest('hex');
}
test('each native enemy prefab owns one bottom-layer contact shadow and exports its actual layout',()=>{
 const exported=require('../../../res/native/enemies.json');
 assert.equal(exported.version,4);
 for(const [kind,d]of Object.entries(defs)){
  const prefab=JSON.parse(fs.readFileSync(path.join(source,'editor/BuildingWorkshop/assets/enemyAuthoring/prefabs',kind+'.lh')));
  const layers=prefab._$child,shadow=layers[0];assert.equal(shadow.name,'ContactShadow');
  assert.equal(layers.filter(c=>c.name==='ContactShadow').length,1);assert.equal(layers.length,d.frames.length+3);
  assert.equal(d.shadow.frame,'shadow_actor');
  for(const key of ['x','y','width','height','alpha'])assert.equal(d.shadow[key],shadow[key]);
  const texture=JSON.parse(fs.readFileSync(path.join(source,'editor/BuildingWorkshop/assets/enemyAuthoring/textures/shadow_actor.png.meta')));
  assert.equal(shadow.texture._$uuid,texture.uuid);
 }
});
test('HD replacement contains only selected source images; pixels and native prefab sources are traceable',()=>{
 const ids=new Set();
 for(const a of recipe.assets){
  assert(!ids.has(a.id));ids.add(a.id);
  assert.equal(typeof a.runtime,'boolean');
  assert(/^source\/(?:prologue|buildings\/stone-cannon|rendered2d\/production|activity\/(?:xuyong|ernan|clinic)|ui\/night-(?:victory|defeat))\//.test(a.sourceSheet),a.id);
  assert(fs.existsSync(path.join(source,a.sourceSheet)));assert.equal(a.sampling,'Lanczos');
  assert(a.provenance.sourceHash,a.id);
  if(!a.provenance.outputHash)assert.equal(sha(a.sourceSheet),a.provenance.sourceHash,a.id);
  if(a.category==='building-parts')assert.equal(a.bundle,'buildings');
 }
 const pose=recipe.assets.find(a=>a.id==='defeat_zhizhuo');
 assert(pose.runtime && pose.sourceSheet==='source/ui/night-defeat/defeat_zhizhuo.png');
 assert.equal(require('../../../res/atlases/frames.json').frames[pose.id].sourceSize.h,pose.height);
 assert(recipe.assets.some(a=>a.id==='icon_coin'&&a.runtime));
 assert.deepEqual(Object.keys(recipe.animations.walkDirections).sort(),['hero_caodazhuang','hero_erjie','hero_ernan','hero_handa','hero_longlong','hero_maguocheng','hero_mengzhaoyi','hero_mingbo','hero_sibeier']);
 assert(!('laborDirections' in recipe.animations));
 for(const [actor,directions] of Object.entries(recipe.animations.walkDirections)){
  assert.deepEqual(Object.keys(directions).sort(),['DOWN','LEFT','RIGHT','UP']);
  assert(actor.startsWith('hero_'));
  assert.equal(new Set(Object.values(directions).map(direction=>direction.clip)).size,3);
  for(const [direction,pose] of Object.entries(directions))assert.equal(pose.mirror,direction==='LEFT');
  assert.equal(directions.LEFT.clip,directions.RIGHT.clip);
 }
 assert(!recipe.assets.some(a=>a.category==='characters'&&/_(up|down)_(left|right)_/.test(a.id)));assert(!recipe.assets.some(a=>a.id.startsWith("emote_")));
 for (const asset of recipe.assets.filter(a=>a.nineSlice)) {
  const {width,height,nineSlice:g}=asset;
  assert(width>g.left+g.right && height>g.top+g.bottom);
  assert(g.scale>0 && g.scale<=.5, `不足 2 个纹理像素／逻辑像素：${asset.id}`);
 }
 const packed=require('../../../res/atlases/frames.json').frames;
 const blast=recipe.animations.animations.find(clip=>clip.id==='fx_timed_blast_cloud');
 assert.equal(blast.frameCount,6);assert.equal(blast.loop,false);
 assert.equal(blast.pivot.x,blast.canvas.w/2);
 for(const id of blast.frameIds){
  const asset=recipe.assets.find(frame=>frame.id===id);
  assert.equal(asset.bundle,'battle');assert.deepEqual(asset.pivot,blast.pivot);
  assert.deepEqual(packed[id].sourceSize,blast.canvas);
 }
 assert.deepEqual(TOWER_HIT_DRAW_WIDTH,{ARROW:400,STONE:440,SLOW:280,PIERCE:160,PEA:110,STARFRUIT:160,POPCORN:160});
 assert.equal(SHARED_HIT.size*SHARED_HIT.scale,300);
 for (const [kind,{clip:id,frameCount,fps}] of Object.entries(TOWER_IMPACT)){
  if(kind!=='ARROW'){
   const core=TOWER_IMPACT[kind].core;
   assert.deepEqual(packed[core].sourceSize,{w:192,h:192});
   assert.deepEqual(packed[core].pivot,{x:96,y:96});
   assert.equal(packed[core].page,'night_bursts_0');
   assert(!recipe.animations.animations.some(a=>a.id===core.slice(0,-2)));
   assert.deepEqual([frameCount,fps],kind==='STONE'?[8,28]:kind==='SLOW'?[8,30]:[5,kind==='PEA'?44:24]);
   continue;
  }
  const size=320;
  const clip=recipe.animations.animations.find(a=>a.id===id);assert.equal(clip.frameCount,frameCount);assert.equal(clip.fps,kind==='PEA' ? TOWER_IMPACT.PIERCE.fps : fps);assert.equal(clip.loop,false);
  assert.deepEqual(clip.canvas,{w:size,h:size});assert.deepEqual(clip.pivot,{x:size/2,y:size/2});
  for(const frame of clip.frameIds){const a=recipe.assets.find(asset=>asset.id===frame);assert(a.runtime);assert.equal(a.bundle,'battle');assert.equal(a.width,size);assert.equal(a.height,size);assert.deepEqual(packed[frame].sourceSize,{w:size,h:size});}
 }
 assert.equal(TOWER_IMPACT.PIERCE.core,SHARED_HIT.core);
 assert.equal(TOWER_IMPACT.PEA.core,SHARED_HIT.core);
 assert.equal(recipe.assets.find(a=>a.id==='fx_tower_pea').bundle,'battle');
 assert.equal(recipe.assets.find(a=>a.id==='cannon_ammo_pea').bundle,'base');
 assert.equal(recipe.assets.find(a=>a.id==='cannon_ammo_bamboo').bundle,'base');
 assert.equal(recipe.assets.find(a=>a.id==='fx_tower_bamboo').bundle,'battle');
 assert.equal(recipe.assets.find(a=>a.id==='icon_tactic_shield').bundle,'base');
 for(const id of ['fx_shield_dome','fx_shield_ring','fx_shield_hit']){
  assert(!recipe.assets.some(asset=>asset.id===id));assert(!(id in packed));
 }
 assert.equal(recipe.assets.find(a=>a.id==='icon_tactic_rage').bundle,'base');
 for(const id of ['fx_rage_orbit','fx_impact_stone_1','fx_impact_slow_1','fx_arrow','fx_stone','fx_ice','cannon_ammo_arrow','cannon_ammo_stone',
   ...Array.from({length:8},(_,i)=>['fx_tower_stone_impact_'+(i+1),'fx_tower_frost_impact_'+(i+1)]).flat()]){
  assert(!recipe.assets.some(a=>a.id===id));assert(!(id in packed));
 }
 for(const id of ['fx_rage_up','fx_rage_glow','fx_rage_hit'])assert.equal(recipe.assets.find(a=>a.id===id).bundle,'battle');
 assert(!recipe.assets.some(a=>/^fx_rage_ring_/.test(a.id)));
 assert(!recipe.assets.some(a=>a.tintLayer));assert(!recipe.assets.some(a=>/particle/.test(a.id)));
});
test('enemy walking frame counts, native ground points and the full source canvas agree',()=>{
 const {ENEMIES}=require(path.join(process.env.DAIDAI_TEST_BUILD,'config/EnemyConfig'));
 const {COMPACT_ENEMY_WALK, ENEMY_LOOKS}=require(path.join(process.env.DAIDAI_TEST_BUILD,'view/config/EnemyVisualConfig'));
 assert.equal(ENEMIES.enemy_raider.name,'田埂史莱姆');
 assert.deepEqual(defs.enemy_raider.frames.map(f=>f.body),Array.from({length:6},(_,i)=>'enemy_slime_walk_0'+i));
 for(const [kind, prefix, name, frames, resources] of [['enemy_runner','enemy_frog','跃露蛙',5,5], ['enemy_armored','enemy_snail','泥壳田螺',4,4], ['enemy_boar','enemy_taro','撞头芋',4,5]]){
  assert.equal(ENEMIES[kind].name,name);
  assert.deepEqual(defs[kind].frames.map(f=>f.body),Array.from({length:frames},(_,i)=>`${prefix}_walk_0${i}`));
  assert.equal(recipe.assets.filter(a=>a.id.startsWith(prefix+'_')).length,resources);
 }
 const dash=recipe.animations.animations.find(a=>a.id==='enemy_taro_dash');
 assert.deepEqual(dash.frameIds,['enemy_taro_walk_00','enemy_taro_walk_02']);
 assert(!recipe.assets.some(a=>/^enemy_(?:raider_walk_|runner_walk_|armored_walk_|boar_walk_|acc_|crab_|bell_|lizard_)/.test(a.id)));
 const packed=require('../../../res/atlases/frames.json').frames;
 const visibleHeight=(kind,id=defs[kind].frames[0].body)=>{
  const f=packed[id];return (f.rotated?f.rect.w:f.rect.h)*ENEMY_LOOKS[kind].size/f.sourceSize.h;
 };
 const slime=visibleHeight('enemy_raider'), frog=visibleHeight('enemy_runner'), snail=visibleHeight('enemy_armored'), taro=visibleHeight('enemy_boar');
 assert(Math.abs(frog-slime)<9 && snail>frog && taro>snail && taro<88);
 assert(visibleHeight('enemy_boar','enemy_taro_windup_00')<taro);
 const princess=visibleHeight('enemy_commander');
 assert(princess>taro*1.6 && princess<visibleHeight('enemy_chief'));
 assert.equal(Object.keys(defs).length,Object.keys(ENEMY_LOOKS).length);for(const [kind,d]of Object.entries(defs)){assert.equal(recipe.animations.enemyNativeFacing[kind],'DOWN');assert.equal(d.frames.length,COMPACT_ENEMY_WALK[kind]??(ENEMIES[kind].boss?8:6));assert.equal(d.frames.length/d.fps,kind==='enemy_chief'||kind==='enemy_wolfking'?1.5:kind==='enemy_commander'||kind==='enemy_floatface'||kind==='enemy_tractor'?1:kind==='enemy_button_rabbit'?4/9:2/3);assert(d.stride>0);
 const images=d.frames.map(f=>recipe.assets.find(a=>a.id===f.body));assert(images.every(Boolean));
 assert.equal(new Set(images.map(a=>a.provenance.sourceHash)).size,kind==='enemy_commander'?2:1);
 assert.equal(new Set(images.map(a=>a.provenance.outputHash)).size,images.length);
 for(const a of images){
  assert(a.provenance.fullCanvas);assert.equal(a.pivot.x/a.width,.5);assert(Math.abs(a.pivot.y/a.height-d.foot.y/d.canvas)<1e-12);
  const f=packed[a.id], w=f.rotated?f.rect.h:f.rect.w, h=f.rotated?f.rect.w:f.rect.h;
  // The atlas counts faint resampling pixels as content, including the soft fringe around the sole.
  assert(Math.min(f.trimOffset.x,f.trimOffset.y,f.sourceSize.w-f.trimOffset.x-w,f.sourceSize.h-f.trimOffset.y-h)>=1);
  assert.equal(f.pivot.x/f.sourceSize.w,a.pivot.x/a.width);
  assert(Math.abs(f.pivot.y/f.sourceSize.h-a.pivot.y/a.height)<1e-12);
  // Compare the packed frame's clearance in the original canvas units.
  const lift=(f.pivot.y-f.trimOffset.y-h)*a.height/f.sourceSize.h;
  if (/^enemy_frog_walk_0[23]$/.test(a.id)) assert(lift>1 && lift<14);
  else if (a.id==='enemy_stump_walk_00') assert(lift< -5 && lift> -14);
  else if (kind==='enemy_floatface') assert(lift-d.frames.find(pose=>pose.body===a.id).y*a.height/d.canvas>28);
  else assert(Math.abs(lift)<5);
 }}
});
test('compact boss frames preserve the master timing, pose origin and normalized stride',()=>{
 const frames=require('../../../res/atlases/frames.json').frames;
 const clips=require('../../../res/animations.json').animations;
 for(const id of ['enemy_floatface_walk','enemy_floatface_cast','enemy_tractor_walk']){
  const master=recipe.animations.animations.find(c=>c.id===id),clip=clips.find(c=>c.id===id);
  assert.deepEqual(master.canvas,{w:384,h:384});
  assert.deepEqual(clip.canvas,{w:320,h:320});
  assert.deepEqual(clip.frameIds,master.frameIds);
  assert.equal(clip.fps,master.fps);
  assert.equal(clip.restFrame,master.restFrame);
  if(master.stridePixels)assert.equal(clip.stridePixels/clip.canvas.w,master.stridePixels/master.canvas.w);
  for(const key of clip.frameIds){
   assert.deepEqual(frames[key].sourceSize,clip.canvas);
   assert.deepEqual(frames[key].pivot,clip.pivot);
   assert.equal(clip.pivot.x/clip.canvas.w,master.pivot.x/master.canvas.w);
   assert(Math.abs(clip.pivot.y/clip.canvas.h-master.pivot.y/master.canvas.h)<1e-12);
  }
 }
});
test('native ASTC formats isolate the map, prologue photo, desk and activity backdrops',async()=>{
 const {nativeResourcePlan}=await import('../../../res/tools/prepare-native-subpackages.mjs');
 for(const {page,astc} of nativeResourcePlan(source).filter(entry=>entry.page)){
  const expected=['chicken_streak_map','express_road','bbq_stall','clinic_room','prologue_desk'].includes(page.group)?[12,0x93bd]:
   ['terrain_straight','activity','bbq','prologue','night_bursts'].includes(page.group)?[10,0x93bb]:[8,0x93b7];
  assert.deepEqual([astc.block,astc.glInternalFormat],expected,page.id);
 }
});
test('native stages include an activity atlas category and audio remains in the main package',()=>{
 const manifest=require('../../../res/manifest.json'), ids=new Set(), all=new Set();
 assert.deepEqual(Object.keys(manifest.stages),['village','night']);
 for (const [stage,files] of Object.entries(manifest.stages)) {
  const table=JSON.parse(fs.readFileSync(path.join(source,'bundles',stage==='village'?'map':'enemies','frames.bin'), 'utf8'));
  assert.equal(table.stage,stage);
  for(const id of Object.keys(table.frames)){assert(!ids.has(id));ids.add(id);}
  for(const file of files){assert(!all.has(file));assert(fs.existsSync(path.join(source,file)));all.add(file);}
  assert(table.pages.every(page=>files.includes('bundles/'+page.runtimeFile)));
 }
 assert.deepEqual([...new Set([...all].map(file=>file.split('/')[1]))].sort(),['activity','buildings','characters','effects','enemies','map','prologue','ui']);
 const audio=manifest.audio.tracks.map(track=>'bundles/'+(track.bundle==='activity'?'activity/':'music/')+track.packageFile);
 assert.deepEqual(manifest.mainAudio,audio);
 const assets=path.join(__dirname,'../assets/resources');
 for(const file of audio){
  const relative=file.slice('bundles/'.length);
  assert(!all.has(file));
  assert(fs.readFileSync(path.join(source,file)).equals(fs.readFileSync(path.join(assets,relative))));
  assert(!fs.existsSync(path.join(assets,'gameplay',relative)));
  all.add(file);
 }
 assert.deepEqual([...all].sort(),[...manifest.runtimeWhitelist].sort());
 assert.deepEqual([...ids].sort(),recipe.assets.filter(a=>a.runtime).map(a=>a.id).sort());
});
test('AnySize pages end at the last padded slot and rotation preserves the logical crop',()=>{
 const atlas=require('../../../res/atlases/frames.json');
 const {padding,frames}=atlas;
 assert(Object.values(frames).some(frame=>frame.rotated));
 assert(atlas.pages.some(page=>!page.group.startsWith('terrain') && page.width!==page.height &&
  ((page.width & (page.width-1))!==0 || (page.height & (page.height-1))!==0)));
 for(const page of atlas.pages){
  const packed=Object.values(frames).filter(frame=>frame.page===page.id);
  assert.equal(page.width,Math.max(...packed.map(({rect})=>rect.x+rect.w+padding)));
  assert.equal(page.height,Math.max(...packed.map(({rect})=>rect.y+rect.h+padding)));
  if(!page.group.startsWith('terrain'))assert(Math.max(page.width,page.height)<=1024);
  for(const {rect,sourceSize,trimOffset,rotated,nineSlice} of packed){
   assert(!rotated || (!nineSlice && !page.group.startsWith('terrain')));
   assert(trimOffset.x+(rotated?rect.h:rect.w)<=sourceSize.w);
   assert(trimOffset.y+(rotated?rect.w:rect.h)<=sourceSize.h);
  }
 }
});
test('village publishes a single current terrain page',()=>{
 const {WORLD_ART}=require(path.join(process.env.DAIDAI_TEST_BUILD,'view/config/WorldArtConfig'));
 const table=JSON.parse(fs.readFileSync(path.join(source,'bundles/map/frames.bin'),'utf8'));
 const asset=recipe.assets.find(a=>a.id===WORLD_ART.terrain), frame=table.frames[asset.id];
 const sha=file=>require('node:crypto').createHash('sha256').update(fs.readFileSync(file)).digest('hex');
 assert.equal(asset.provenance.sourceHash,sha(path.join(source,asset.sourceSheet)));
 assert.equal(Object.values(table.frames).filter(f=>f.page===frame.page).length,1);
 assert.deepEqual(table.pages.filter(p=>p.id.startsWith('terrain')).map(p=>p.runtimeFile),['map/terrain_straight_0.jpg']);
 const jpg=fs.readFileSync(path.join(source,'bundles/map/terrain_straight_0.jpg'));
 assert.equal(jpg.readUInt16BE(0),0xffd8);
 for(const id of ['map_scene','map_scene_spring_road_v2','tag_recommended','hd_village_window_glow','deco_torch',
  'deco_tree_oak','deco_tree_pine','shadow_tree','deco_apple_pair','deco_pear_pair',
  'deco_blossom_ivory','deco_blossom_pink','deco_bush','deco_rocks'])
     assert(!table.frames[id] && !recipe.assets.some(entry=>entry.id===id),id);
 for(const entry of recipe.assets.filter(a=>!a.runtime))assert(!table.frames[entry.id],entry.id);
});
test('straight terrain keeps its wall alignment after adding ground-only display margins',()=>{
 const {WORLD_ART}=require(path.join(process.env.DAIDAI_TEST_BUILD,'view/config/WorldArtConfig'));
 const table=JSON.parse(fs.readFileSync(path.join(source,'bundles/map/frames.bin'),'utf8'));
 const frame=table.frames[WORLD_ART.terrain];
 const {north,south}=WORLD_ART.straightEdgeRows;
 assert.equal(frame.sourceSize.w,1072);
 assert.equal(frame.sourceSize.h-north-south,1467);
 assert.equal(frame.pivot.y-north,949);
 assert.deepEqual(frame.trimOffset,{x:0,y:0});
 assert.equal(table.pages.find(p=>p.id===frame.page).runtimeFile,'map/terrain_straight_0.jpg');
});
test('villager combat clips and pages stay out of both resource stages',()=>{
 const manifest=require('../../../res/manifest.json');
 assert(!recipe.animations.animations.some(clip=>/^villager_.*_strike_/.test(clip.id)));
 assert(!recipe.assets.some(asset=>asset.category==='characters'&&asset.bundle==='battle'&&asset.id.startsWith('villager_')));
 const zhizhuo=recipe.animations.animations.filter(clip=>clip.mapping==='zhizhuo');
 const required=new Set(zhizhuo.flatMap(clip=>[...clip.frameIds,clip.restFrame]));
 assert.deepEqual(new Set(recipe.assets.filter(asset=>asset.category==='characters'&&asset.bundle==='battle'&&asset.id.startsWith('hero_zhizhuo_')).map(asset=>asset.id)),required);
 assert(!manifest.runtimeWhitelist.some(file=>file.includes('night_characters')));
 assert(!manifest.runtimeWhitelist.includes('bundles/map/terrain_0.png'));
});
test('resizing preserves normalized feet and stride and hero portraits keep their original resolution',()=>{
 const byId=new Map(recipe.assets.map(a=>[a.id,a]));
 for(const a of recipe.assets){
  const original=a.provenance.normalizedCanvas;if(!original)continue;
  assert.equal(a.width/original.width,a.provenance.runtimeScale);
  assert(Math.abs(a.pivot.x/a.width-original.pivot.x/original.width)<1e-12);
  assert(Math.abs(a.pivot.y/a.height-original.pivot.y/original.height)<1e-12);
 }
 for(const clip of recipe.animations.animations){
  const a=byId.get(clip.frameIds[0]);assert.deepEqual(clip.canvas,{w:a.width,h:a.height});assert.deepEqual(clip.pivot,a.pivot);
  if(clip.mapping==='patrol'){
   assert.equal(clip.frameCount/clip.fps,1);
   assert(clip.stridePixels>0);
   assert.deepEqual(clip.pivot,{x:72,y:139.5});
   continue;
  }
  if(['zhizhuo','delivery','songlei'].includes(clip.mapping)&&!clip.id.endsWith('_ride_cycle')){
   if(clip.id.endsWith('_walk')) assert.equal(clip.frameCount/clip.fps,1,clip.id);
   else if(clip.mapping==='delivery') assert(Number.isInteger(clip.contactFrame)&&clip.contactFrame>0&&clip.contactFrame<clip.frameCount,clip.id);
   else if(clip.mapping==='songlei'&&clip.id.endsWith('_single_attack')){
    assert.equal(clip.frameCount,5,clip.id);
    assert.equal(clip.contactFrame,2,clip.id);
    assert.equal(clip.frameStartSeconds[clip.contactFrame],.25,clip.id);
   }else if(clip.mapping==='zhizhuo'&&clip.id.endsWith('_attack')){
    assert.equal(clip.frameCount,4,clip.id);
    assert.equal(clip.contactFrame,1,clip.id);
   }
   else assert.equal(clip.frameCount,8,clip.id);
   assert.equal(clip.pivot.x/clip.canvas.w,.5);
   // 智卓的正面卸力格在鞋底下方留出瓶底空间，足点仍与同向行走完全一致。
   if(clip.id==='hero_zhizhuo_down_attack'){
    assert.equal(clip.canvas.h,192);
    assert.deepEqual(clip.pivot,byId.get('hero_zhizhuo_down_idle').pivot);
   }else if(clip.mapping==='songlei'){
    assert.deepEqual(clip.canvas,{w:342,h:252});
    assert.deepEqual(clip.pivot,{x:171,y:234});
    assert.deepEqual(clip.pivot,byId.get(clip.restFrame).pivot);
   }else if(clip.mapping==='delivery'){
    assert.deepEqual(clip.canvas,{w:308,h:280});
    assert.deepEqual(clip.pivot,{x:154,y:258});
    assert.deepEqual(clip.pivot,byId.get('hero_delivery_down_idle').pivot);
   }else assert(Math.abs(clip.pivot.y/clip.canvas.h-134/144)<1e-12);
  }
  if(clip.stridePixels===undefined)continue;
  if(a.category==='enemies') { const d=defs[clip.mapping];assert(Math.abs(clip.stridePixels/clip.canvas.w-d.stride/d.canvas)<1e-12);continue; }
  assert.equal(clip.frameCount,clip.frameIds.length,clip.id);
  assert(clip.stridePixels>0&&clip.stridePixels<clip.canvas.w,clip.id);
 }
 const {frames}=require('../../../res/atlases/frames.json');
 const heroPortraits=recipe.assets.filter(a=>a.mapping==='hero_full_portraits');
 assert.equal(heroPortraits.length,13);
 assert.equal(new Set(heroPortraits.map(a=>frames[a.id].page)).size,heroPortraits.length);
 for(const a of heroPortraits){
  const {master,masterHash,masterRect}=a.provenance;
  assert.equal(Math.max(a.width,a.height),320);
  assert.equal(require('node:crypto').createHash('sha256').update(fs.readFileSync(path.join(source,master))).digest('hex'),masterHash);
  assert(masterRect.w>0&&masterRect.h>0);
 }
 assert(byId.has('hd_elder_chair'));
 assert(!recipe.assets.some(a=>/^hd_elder_(down|up|left|right)_/.test(a.id)));
});
test('enemy textures retain their sampling budget and ship without accessories',()=>{
 const {ENEMY_LOOKS,ENEMY_DISPLAY_GROWTH}=require(path.join(process.env.DAIDAI_TEST_BUILD,'view/config/EnemyVisualConfig'));
 const assets=new Map(recipe.assets.map(a=>[a.id,a])),sampling=1/ENEMY_DISPLAY_GROWTH;
 for(const [kind,look]of Object.entries(ENEMY_LOOKS))for(const frame of defs[kind].frames){
  assert(assets.get(frame.body).width>=look.size*sampling,frame.body);
  assert.deepEqual(frame.parts,{});
 }
});

test('actor texture budgets preserve normalized pivots, animation cadence and standalone portraits',()=>{
 const packed=require('../../../res/atlases/frames.json').frames;
 const clips=new Map(require('../../../res/animations.json').animations.map(clip=>[clip.id,clip]));
 for(const [id,width] of [['hd_blue_down_idle',64],['hd_red_down_idle',85],['hd_baby_idle_1',69],['hd_elder_chair',72],['hd_elite_male_up_idle',144]]){
  const source=recipe.assets.find(asset=>asset.id===id),frame=packed[id];
  assert.equal(frame.sourceSize.w,width,id);
  assert(Math.abs(frame.pivot.x/width-source.pivot.x/source.width)<1e-12,id);
  assert(Math.abs(frame.pivot.y/frame.sourceSize.h-source.pivot.y/source.height)<1e-12,id);
 }
 // 徐超母画布 288×244 等比减半，三向复用同一脚点。召唤同伴独立沿用旧尺寸。
 const heroWidths={zhizhuo:119,delivery:154,handa:154,songlei:171,zhaoliang:117,ernan:200,zhaiyi:152,erbai:220,xuchao:144,telang:165,mingbo:160};
 for(const source of recipe.assets){
  const actor=/^hero_([a-z]+)_/.exec(source.id)?.[1];
  if(!source.runtime||!heroWidths[actor])continue;
  // 双瓶旋转和侧向单瓶挥击共用宽画布，正面卸力也要保留瓶底以下的透明边。
  const wide=/^hero_zhizhuo_(spin_|right_attack_)/.test(source.id);
  const frame=packed[source.id],width=wide?170:heroWidths[actor];
  if(actor==='zhizhuo'||actor==='songlei'||actor==='zhaiyi'||actor==='xuchao'||actor==='delivery'||actor==='handa'){
   const visibleWidth=frame.rect[frame.rotated?'h':'w'];
   const visibleHeight=frame.rect[frame.rotated?'w':'h'];
   assert(frame.trimOffset.x>0&&frame.trimOffset.x+visibleWidth<frame.sourceSize.w,source.id);
   assert(frame.trimOffset.y>0&&frame.trimOffset.y+visibleHeight<frame.sourceSize.h,source.id);
   assert.equal(frame.groundContact.y,packed['hero_'+actor+'_down_idle'].groundContact.y,source.id);
  }
  assert.equal(frame.sourceSize.w,width,source.id);
  assert.equal(frame.sourceSize.h*source.width,source.height*width,source.id);
  for(const axis of ['x','y']){
   const dimension=axis==='x'?'w':'h', original=axis==='x'?source.width:source.height;
   assert(Math.abs(frame.pivot[axis]/frame.sourceSize[dimension]-source.pivot[axis]/original)<1e-12,source.id);
  }
  if(source.id.endsWith('_down_idle')){
   const visibleHeight=frame.rect[frame.rotated?'w':'h'];
   assert(visibleHeight>=96&&visibleHeight<=104,source.id);
   assert.equal(frame.standingWidthRatio!==undefined,source.width!==width,source.id);
  }
 }
 for(const original of recipe.animations.animations.filter(clip=>clip.id.startsWith('hero_'))){
  const next=clips.get(original.id);
  assert.deepEqual(next.frameIds,original.frameIds);
  assert.equal(next.fps,original.fps);
  if(next.id.includes('_walk')&&!/^hero_(ernan|erbai|zhaiyi|telang)_/.test(next.id)){
   const uniqueIds=new Set(next.frameIds);
   assert(uniqueIds.size>=4,next.id);
   const hashes=Array.from(uniqueIds,id=>sha(recipe.assets.find(a=>a.id===id).path));
   assert.equal(new Set(hashes).size,uniqueIds.size,next.id);
  }
  if(original.stridePixels!==undefined)
   assert(Math.abs(next.stridePixels/next.canvas.w-original.stridePixels/original.canvas.w)<1e-12,original.id);
 }
 const {rect}=packed.fx_caodazhuang_ring;
 assert(Math.abs(rect.w-rect.h)<=1);
});

test('village side buttons ship complete illustrated labels and an independent tools shortcut', () => {
 const { SIDE_FEATURES } = require(path.join(process.env.DAIDAI_TEST_BUILD, 'view/config/TacticUiConfig.js'));
 const { frames } = require('../../../res/atlases/frames.json');
 const expected = new Map([['settings','设置'],['test','测试'],['menu','功能'],['collapse','收起'],
  ...SIDE_FEATURES.map(item => [item.panel, item.title])]);
 const buttons = recipe.assets.filter(a=>a.category==='ui/side');
 assert.equal(buttons.length, expected.size);
 for (const [key, title] of expected) {
  const id = 'hud_side_' + key, a = buttons.find(asset=>asset.id===id);
  assert(a?.runtime && frames[id], id);
  assert.equal(a.label, title);
  assert.equal(a.width, a.height);
  assert.equal(sha(a.sourceSheet), a.provenance.outputHash);
  assert.equal(sha(a.provenance.source), a.provenance.sourceHash);
 }
});

test('the summer photo only ships its cut-out mount and the roster’s aligned fragments', () => {
 const { HERO_CARD_ROSTER } = require(path.join(process.env.DAIDAI_TEST_BUILD,'config/HeroCardConfig.js'));
 const { SUMMER_FRIENDS } = require(path.join(process.env.DAIDAI_TEST_BUILD,'view/config/SummerShotConfig.js'));
 const { frames } = require('../../../res/atlases/frames.json');
 assert.deepEqual(Object.keys(SUMMER_FRIENDS).sort(), HERO_CARD_ROSTER.map(h=>h.actorId).sort());
 assert(frames.prologue_mount && frames.prologue_scenery_fog && !frames.prologue_photo && !frames.prologue_haze);
 assert.deepEqual(frames.prologue_mount.sourceSize, { w: 868, h: 641 });
 assert.deepEqual(frames.prologue_scenery_fog.sourceSize, { w: 233, h: 172 });
 assert.notEqual(frames.prologue_mount.page, frames.prologue_scenery_fog.page);
 const keys=new Set();
 for(const {key,x,y} of Object.values(SUMMER_FRIENDS)) {
  assert(!keys.has(key)); keys.add(key);
  for(const stage of ['soft','mist','friend']) {
   const f=frames['prologue_'+stage+'_'+key];
   const {w,h}=f.sourceSize;
   const px=(x/868+.5)*w,py=(y/641+.5)*h;
   const dx=px-f.trimOffset.x,dy=py-f.trimOffset.y;
   assert(dx>0&&dy>0&&dx<(f.rotated?f.rect.h:f.rect.w)&&dy<(f.rotated?f.rect.w:f.rect.h),key);
  }
 }
});

test('clinic artwork stays in the village with four reactions for each random villager',()=>{
 const frames=JSON.parse(fs.readFileSync(path.join(source,'bundles/map/frames.bin'),'utf8')).frames;
 const clinic=recipe.assets.filter(a=>a.id.startsWith('clinic_'));
 assert.equal(clinic.length,10);
 for(const a of clinic){
  assert.equal(frames[a.id].page,a.id==='clinic_room'?'clinic_room_0':'clinic_0');
  assert.equal(a.animation,null);
  if(/^clinic_(male|female)_/.test(a.id))assert(frames[a.id].sourceSize.h>=300);
 }
 for(const actor of ['male','female'])for(const pose of ['idle','zap','happy','hot'])
  assert(frames['clinic_'+actor+'_'+pose]);
 assert(frames.hud_side_clinic);
});
